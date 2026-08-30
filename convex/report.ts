import { v } from "convex/values";
import { internal } from "./_generated/api";
import { arr, enumOf, jsonCompletion, num, obj, str } from "./lib/llm";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { evidenceStrength, verdict } from "./schema";

type FinalReport = {
  assessments: Array<{
    competency_key: string;
    verdict:
      | "verified"
      | "partially_verified"
      | "unverified"
      | "needs_human_review";
    confidence: number;
    reasoning: string;
    supporting_quotes: string[];
  }>;
  decision: "advance" | "human_review" | "do_not_advance";
  headline: string;
  summary: string;
  strengths: string[];
  risks: string[];
};

const REPORT_SCHEMA = obj({
  assessments: arr(
    obj({
      competency_key: str,
      verdict: enumOf([
        "verified",
        "partially_verified",
        "unverified",
        "needs_human_review",
      ]),
      confidence: num,
      reasoning: str,
      supporting_quotes: arr(str),
    }),
  ),
  decision: enumOf(["advance", "human_review", "do_not_advance"]),
  headline: str,
  summary: str,
  strengths: arr(str),
  risks: arr(str),
});

/**
 * Stage 4: fuse evidence strength with interview performance into a
 * per-competency verdict and an overall recommendation.
 */
export const finalize = internalAction({
  args: { interviewId: v.id("interviews") },
  handler: async (ctx, { interviewId }) => {
    const data: TranscriptData = await ctx.runQuery(
      internal.report.transcript,
      { interviewId },
    );

    let report: FinalReport;
    try {
      report = await jsonCompletion<FinalReport>({
        schemaName: "vetting_report",
        schema: REPORT_SCHEMA,
        system: [
          "You produce an evidence-backed technical vetting report. Every verdict must be justified by BOTH the public evidence and what the candidate said.",
          "verified: the claim is supported by public work AND the answer demonstrated real understanding.",
          "partially_verified: one side is solid and the other is thin.",
          "unverified: the claim has no supporting public work and the answer did not demonstrate real hands-on depth.",
          "needs_human_review: signals conflict, or the answer was too short to judge.",
          "confidence is 0-1. supporting_quotes must be short verbatim fragments from the candidate's answers.",
          "decision: advance when the competencies critical to the role are verified; do_not_advance when several are unverified; human_review otherwise.",
          "summary is 2-4 sentences written for a recruiter who is not an engineer.",
          "Return one assessment per competency supplied.",
        ].join("\n"),
        user: JSON.stringify(data),
      });
    } catch {
      report = heuristicReport(data);
    }

    await ctx.runMutation(internal.report.save, {
      interviewId,
      candidateId: data.candidateId,
      assessments: report.assessments.map((a) => ({
        competencyKey: a.competency_key,
        verdict: a.verdict,
        confidence: a.confidence,
        reasoning: a.reasoning,
        supportingQuotes: a.supporting_quotes,
        evidenceStrength:
          data.evidence.find((e) => e.competencyKey === a.competency_key)
            ?.strength ?? "none",
      })),
      decision: report.decision,
      headline: report.headline,
      summary: report.summary,
      strengths: report.strengths,
      risks: report.risks,
    });
  },
});

type TranscriptData = Awaited<ReturnType<typeof loadTranscript>>;

/**
 * Deterministic scoring used when no LLM key is configured. It fuses the same
 * two signals the model is asked to fuse: how strongly the public work backs
 * the claim, and how deep and specific the spoken answer was.
 */
function heuristicReport(data: TranscriptData): FinalReport {
  const label = (key: string) =>
    data.competencies.find((c) => c.key === key)?.label ?? key;

  const assessments = data.competencies.map((c) => {
    const ev = data.evidence.find((e) => e.competencyKey === c.key);
    const turns = data.turns.filter(
      (t) => t.competencyKey === c.key && t.transcript.trim().length > 0,
    );
    const score = (pick: (s: NonNullable<(typeof turns)[number]["signal"]>) => number) =>
      turns.reduce((sum, t) => sum + (t.signal ? pick(t.signal) : 0), 0) /
      Math.max(1, turns.length);
    const depth = score((s) => s.depth);
    const specificity = score((s) => s.specificity);
    const answered = turns.length > 0;
    const backed = ev?.strength === "strong" || ev?.strength === "moderate";
    const convincing = depth >= 6 && specificity >= 4;

    const verdictValue: FinalReport["assessments"][number]["verdict"] = !answered
      ? "needs_human_review"
      : backed && convincing
        ? "verified"
        : !backed && !convincing
          ? "unverified"
          : "partially_verified";

    const confidence = !answered
      ? 0.2
      : Math.min(0.9, 0.35 + (backed ? 0.25 : 0) + (depth / 10) * 0.3);

    return {
      competency_key: c.key,
      verdict: verdictValue,
      confidence: Number(confidence.toFixed(2)),
      reasoning: `Public evidence: ${ev?.strength ?? "none"} — ${ev?.rationale ?? "nothing found"} Interview: depth ${depth.toFixed(1)}/10, specificity ${specificity.toFixed(1)}/10.`,
      supporting_quotes: turns
        .slice(0, 2)
        .map((t) => t.transcript.trim().slice(0, 180)),
    };
  });

  const by = (v: string) => assessments.filter((a) => a.verdict === v);
  const verified = by("verified");
  const unverified = by("unverified");
  const decision: FinalReport["decision"] =
    unverified.length === 0 && verified.length >= 4
      ? "advance"
      : unverified.length >= 3
        ? "do_not_advance"
        : "human_review";

  const headline =
    decision === "advance"
      ? `${data.candidateName}'s core claims hold up against their public work`
      : decision === "do_not_advance"
        ? `${data.candidateName} could not substantiate most claimed competencies`
        : `${data.candidateName} is strong in ${verified.length} areas but ${unverified.length} claim${unverified.length === 1 ? "" : "s"} went unverified`;

  return {
    assessments,
    decision,
    headline,
    summary: [
      `${data.candidateName} applied for ${data.role}.`,
      verified.length
        ? `The interview confirmed ${verified.map((a) => label(a.competency_key)).join(", ")} — these are backed by public work and by answers with real detail.`
        : "No competency was fully confirmed by both public work and the interview.",
      unverified.length
        ? `${unverified.map((a) => label(a.competency_key)).join(", ")} could not be verified: nothing in the public work supports the claim and the answers stayed general.`
        : "Nothing was left completely unverified.",
    ].join(" "),
    strengths: verified.map(
      (a) => `${label(a.competency_key)} — evidence and interview agree`,
    ),
    risks: [...unverified, ...by("needs_human_review")].map(
      (a) => `${label(a.competency_key)} — claimed but not demonstrated`,
    ),
  };
}

async function loadTranscript(
  ctx: { db: import("./_generated/server").QueryCtx["db"] },
  interviewId: import("./_generated/dataModel").Id<"interviews">,
) {
  const interview = await ctx.db.get(interviewId);
  if (!interview) throw new Error("interview not found");
  const candidate = await ctx.db.get(interview.candidateId);
  const role = await ctx.db.get(interview.roleId);
  if (!candidate || !role) throw new Error("candidate or role missing");

  const questions = (
    await ctx.db
      .query("questions")
      .withIndex("by_interview_order", (q) => q.eq("interviewId", interviewId))
      .collect()
  ).sort((a, b) => a.order - b.order);
  const answers = await ctx.db
    .query("answers")
    .withIndex("by_interview", (q) => q.eq("interviewId", interviewId))
    .collect();
  const evidence = await ctx.db
    .query("evidence")
    .withIndex("by_candidate", (q) => q.eq("candidateId", interview.candidateId))
    .collect();
  const claims = await ctx.db
    .query("claims")
    .withIndex("by_candidate", (q) => q.eq("candidateId", interview.candidateId))
    .collect();

  const turns = questions.map((q) => {
    const a = answers.find((x) => x.questionId === q._id);
    return {
      competencyKey: q.competencyKey,
      kind: q.kind,
      question: q.text,
      groundedIn: q.groundedIn,
      transcript: a?.transcript ?? "",
      signal: a?.signal,
    };
  });

  return {
    candidateId: interview.candidateId,
    candidateName: candidate.name,
    role: role.title,
    competencies: role.competencies,
    claims: claims.map((c) => ({ competencyKey: c.competencyKey, text: c.text })),
    evidence: evidence.map((e) => ({
      competencyKey: e.competencyKey,
      strength: e.strength,
      rationale: e.rationale,
      items: e.items,
    })),
    turns,
  };
}

export const transcript = internalQuery({
  args: { interviewId: v.id("interviews") },
  handler: (ctx, { interviewId }) => loadTranscript(ctx, interviewId),
});

export const save = internalMutation({
  args: {
    interviewId: v.id("interviews"),
    candidateId: v.id("candidates"),
    assessments: v.array(
      v.object({
        competencyKey: v.string(),
        verdict,
        confidence: v.number(),
        reasoning: v.string(),
        supportingQuotes: v.array(v.string()),
        evidenceStrength,
      }),
    ),
    decision: v.union(
      v.literal("advance"),
      v.literal("human_review"),
      v.literal("do_not_advance"),
    ),
    headline: v.string(),
    summary: v.string(),
    strengths: v.array(v.string()),
    risks: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    for (const a of args.assessments) {
      await ctx.db.insert("assessments", {
        candidateId: args.candidateId,
        interviewId: args.interviewId,
        createdAt: now,
        ...a,
      });
    }
    await ctx.db.insert("reports", {
      candidateId: args.candidateId,
      interviewId: args.interviewId,
      decision: args.decision,
      headline: args.headline,
      summary: args.summary,
      strengths: args.strengths,
      risks: args.risks,
      createdAt: now,
    });
    await ctx.db.patch(args.candidateId, {
      status: "complete",
      statusDetail: `Vetting report ready — ${args.decision.replace(/_/g, " ")}`,
    });
    await ctx.db.insert("activity", {
      candidateId: args.candidateId,
      stage: "complete",
      message: `Report generated: ${args.decision.replace(/_/g, " ")}`,
      createdAt: now,
    });
  },
});
