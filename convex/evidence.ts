import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { DeveloperEvidence } from "./context";
import { arr, enumOf, jsonCompletion, obj, str } from "./lib/llm";
import { internalAction, internalMutation } from "./_generated/server";
import { evidenceStrength } from "./schema";

type ClaimEvidence = {
  claims: Array<{ competency_key: string; text: string; quote: string }>;
  evidence: Array<{
    competency_key: string;
    strength: "strong" | "moderate" | "weak" | "none";
    rationale: string;
    items: Array<{ title: string; url: string; detail: string }>;
  }>;
};

const CLAIM_EVIDENCE_SCHEMA = obj({
  claims: arr(
    obj({
      competency_key: str,
      text: str,
      quote: str,
    }),
  ),
  evidence: arr(
    obj({
      competency_key: str,
      strength: enumOf(["strong", "moderate", "weak", "none"]),
      rationale: str,
      items: arr(obj({ title: str, url: str, detail: str })),
    }),
  ),
});

/**
 * Stage 1 of the pipeline: turn a CV plus public web evidence into a
 * claim -> evidence map, one row per role competency.
 */
export const analyze = internalAction({
  args: { candidateId: v.id("candidates") },
  handler: async (ctx, { candidateId }) => {
    const { candidate, role } = await ctx.runQuery(
      internal.candidates.getInternal,
      { candidateId },
    );

    await ctx.runMutation(internal.candidates.setStatus, {
      candidateId,
      status: "analyzing_evidence",
      statusDetail: `Crawling ${candidate.githubUrl} with Context.dev`,
    });

    let web: DeveloperEvidence = {};
    try {
      const extracted = await ctx.runAction(
        internal.context.extractDeveloperEvidence,
        { url: candidate.githubUrl },
      );
      web = extracted.data ?? {};
      await ctx.runMutation(internal.evidence.saveWebProfile, {
        candidateId,
        provider: "context.dev/web/extract",
        url: extracted.url,
        urlsAnalyzed: extracted.urlsAnalyzed,
        data: extracted.data,
      });
      await ctx.runMutation(internal.candidates.setStatus, {
        candidateId,
        status: "analyzing_evidence",
        statusDetail: `Context.dev read ${extracted.urlsAnalyzed.length} pages and found ${extracted.data?.repositories?.length ?? 0} repositories`,
      });
    } catch (err) {
      await ctx.runMutation(internal.candidates.setStatus, {
        candidateId,
        status: "analyzing_evidence",
        statusDetail:
          "Context.dev crawl failed; grading the CV without web evidence",
        error: String(err),
      });
    }

    const mapped = await buildClaimEvidenceMap({
      cvText: candidate.cvText,
      competencies: role.competencies,
      web,
    });

    await ctx.runMutation(internal.evidence.saveClaimEvidence, {
      candidateId,
      claims: mapped.claims.map((c) => ({
        competencyKey: c.competency_key,
        text: c.text,
        quote: c.quote,
      })),
      evidence: mapped.evidence.map((e) => ({
        competencyKey: e.competency_key,
        strength: e.strength,
        rationale: e.rationale,
        items: e.items,
        sourceUrls: [candidate.githubUrl],
      })),
    });

    await ctx.runMutation(internal.candidates.setStatus, {
      candidateId,
      status: "evidence_ready",
      statusDetail: "Evidence map built from CV claims and public repositories",
    });

    await ctx.scheduler.runAfter(0, internal.interview.generate, {
      candidateId,
    });
  },
});

async function buildClaimEvidenceMap(input: {
  cvText: string;
  competencies: Array<{ key: string; label: string; description: string }>;
  web: DeveloperEvidence;
}): Promise<ClaimEvidence> {
  const keys = input.competencies.map((c) => c.key);
  try {
    const result = await jsonCompletion<ClaimEvidence>({
      schemaName: "claim_evidence_map",
      schema: CLAIM_EVIDENCE_SCHEMA,
      system: [
        "You are a technical hiring analyst. You separate what a CV CLAIMS from what public work actually EVIDENCES.",
        "Grade evidence strictly and never invent repositories or URLs — only cite items present in the supplied web evidence.",
        "strength meanings: strong = multiple substantial repositories or clear sustained use; moderate = at least one real project using it; weak = only a passing mention, config file, or tutorial-sized usage; none = no supporting artefact at all.",
        `Return exactly one evidence entry for each of these competency keys: ${keys.join(", ")}. Claims may be zero or more per competency.`,
      ].join("\n"),
      user: JSON.stringify({
        competencies: input.competencies,
        cv: input.cvText,
        public_web_evidence: input.web,
      }),
    });
    return normalise(result, keys);
  } catch {
    return heuristicMap(input.cvText, keys, input.web);
  }
}

function normalise(result: ClaimEvidence, keys: string[]): ClaimEvidence {
  const evidence = keys.map(
    (key) =>
      result.evidence.find((e) => e.competency_key === key) ?? {
        competency_key: key,
        strength: "none" as const,
        rationale: "No evidence returned for this competency.",
        items: [],
      },
  );
  return {
    claims: result.claims.filter((c) => keys.includes(c.competency_key)),
    evidence,
  };
}

const KEYWORDS: Record<string, string[]> = {
  react: ["react", "next.js", "nextjs", "jsx", "redux", "frontend"],
  typescript: ["typescript", "tsx", ".ts"],
  backend_apis: [
    "node",
    "express",
    "nest",
    "fastify",
    "api",
    "rest",
    "graphql",
    "server",
  ],
  databases: [
    "postgres",
    "mysql",
    "mongo",
    "sqlite",
    "sql",
    "prisma",
    "redis",
    "database",
  ],
  testing: ["jest", "vitest", "cypress", "playwright", "testing", "test"],
  cloud_devops: [
    "aws",
    "docker",
    "kubernetes",
    "terraform",
    "ci/cd",
    "github actions",
    "gcp",
    "azure",
    "deploy",
  ],
};

/**
 * Keyword fallback so the demo still runs without an LLM key. It cites the
 * actual CV sentence for each claim and the actual Context.dev repositories,
 * languages and technologies that support (or fail to support) it.
 */
function heuristicMap(
  cvText: string,
  keys: string[],
  web: DeveloperEvidence,
): ClaimEvidence {
  const sentences = cvText
    .split(/\n|(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const claims = keys.flatMap((key) => {
    const words = KEYWORDS[key] ?? [];
    const sentence = sentences.find((s) =>
      words.some((w) => s.toLowerCase().includes(w)),
    );
    if (!sentence) return [];
    const matched = words.filter((w) => sentence.toLowerCase().includes(w));
    return [
      {
        competency_key: key,
        text: `CV claims ${matched.join(", ")}`,
        quote: sentence,
      },
    ];
  });

  const repos = web.repositories ?? [];
  const languages = web.languages ?? [];
  const technologies = web.technologies ?? [];

  const evidence = keys.map((key) => {
    const words = KEYWORDS[key] ?? [];
    const matches = (haystack: string) =>
      words.some((w) => haystack.toLowerCase().includes(w));

    const repoItems = repos
      .filter((r) =>
        matches(
          [r.name, r.description, r.primary_language, ...(r.topics ?? [])]
            .filter(Boolean)
            .join(" "),
        ),
      )
      .map((r) => ({
        title: r.name ?? "repository",
        url: r.url ?? "",
        detail: [r.primary_language, r.description].filter(Boolean).join(" — "),
      }));

    const techItems = technologies
      .filter((t) => matches(t.name ?? ""))
      .map((t) => ({
        title: t.name ?? "technology",
        url: "",
        detail: t.where_seen ? `Seen in ${t.where_seen}` : "Named in public work",
      }));

    const languageHits = languages.filter((l) => matches(l));
    const items = [...repoItems, ...techItems].slice(0, 6);

    const strength =
      repoItems.length >= 2 || (repoItems.length >= 1 && languageHits.length)
        ? ("strong" as const)
        : repoItems.length === 1
          ? ("moderate" as const)
          : techItems.length || languageHits.length
            ? ("weak" as const)
            : ("none" as const);

    const rationale =
      strength === "none"
        ? "No repository, language or technology in the public profile supports this claim."
        : [
            repoItems.length
              ? `${repoItems.length} public ${repoItems.length === 1 ? "repository" : "repositories"} (${repoItems.map((i) => i.title).join(", ")})`
              : null,
            languageHits.length ? `languages ${languageHits.join(", ")}` : null,
            techItems.length
              ? `technologies ${techItems.map((i) => i.title).join(", ")}`
              : null,
          ]
            .filter(Boolean)
            .join("; ") + " support this claim.";

    return { competency_key: key, strength, rationale, items };
  });

  return { claims, evidence };
}

export const saveWebProfile = internalMutation({
  args: {
    candidateId: v.id("candidates"),
    provider: v.string(),
    url: v.string(),
    urlsAnalyzed: v.array(v.string()),
    data: v.any(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("webProfiles", { ...args, createdAt: Date.now() });
  },
});

export const saveClaimEvidence = internalMutation({
  args: {
    candidateId: v.id("candidates"),
    claims: v.array(
      v.object({ competencyKey: v.string(), text: v.string(), quote: v.string() }),
    ),
    evidence: v.array(
      v.object({
        competencyKey: v.string(),
        strength: evidenceStrength,
        rationale: v.string(),
        items: v.array(
          v.object({ title: v.string(), url: v.string(), detail: v.string() }),
        ),
        sourceUrls: v.array(v.string()),
      }),
    ),
  },
  handler: async (ctx, { candidateId, claims, evidence }) => {
    const now = Date.now();
    for (const claim of claims) {
      await ctx.db.insert("claims", { candidateId, ...claim, createdAt: now });
    }
    for (const item of evidence) {
      await ctx.db.insert("evidence", {
        candidateId,
        ...item,
        createdAt: now,
      });
    }
  },
});
