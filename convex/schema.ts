import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const evidenceStrength = v.union(
  v.literal("strong"),
  v.literal("moderate"),
  v.literal("weak"),
  v.literal("none"),
);

export const verdict = v.union(
  v.literal("verified"),
  v.literal("partially_verified"),
  v.literal("unverified"),
  v.literal("needs_human_review"),
);

export const candidateStatus = v.union(
  v.literal("submitted"),
  v.literal("analyzing_evidence"),
  v.literal("evidence_ready"),
  v.literal("generating_interview"),
  v.literal("interview_ready"),
  v.literal("interviewing"),
  v.literal("scoring"),
  v.literal("complete"),
  v.literal("failed"),
);

export default defineSchema({
  roles: defineTable({
    title: v.string(),
    description: v.string(),
    competencies: v.array(
      v.object({
        key: v.string(),
        label: v.string(),
        description: v.string(),
      }),
    ),
    createdAt: v.number(),
  }),

  candidates: defineTable({
    roleId: v.id("roles"),
    name: v.string(),
    email: v.string(),
    githubUrl: v.string(),
    cvText: v.string(),
    status: candidateStatus,
    statusDetail: v.string(),
    error: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_role", ["roleId"]),

  // A claim is something the CV asserts, mapped onto a role competency.
  claims: defineTable({
    candidateId: v.id("candidates"),
    competencyKey: v.string(),
    text: v.string(),
    quote: v.string(),
    createdAt: v.number(),
  }).index("by_candidate", ["candidateId"]),

  // Evidence found on the public web (Context.dev) supporting or failing to
  // support a claim.
  evidence: defineTable({
    candidateId: v.id("candidates"),
    competencyKey: v.string(),
    strength: evidenceStrength,
    rationale: v.string(),
    items: v.array(
      v.object({
        title: v.string(),
        url: v.string(),
        detail: v.string(),
      }),
    ),
    sourceUrls: v.array(v.string()),
    createdAt: v.number(),
  }).index("by_candidate", ["candidateId"]),

  // Raw Context.dev extraction, kept so the recruiter can audit the source.
  webProfiles: defineTable({
    candidateId: v.id("candidates"),
    provider: v.string(),
    url: v.string(),
    urlsAnalyzed: v.array(v.string()),
    data: v.any(),
    createdAt: v.number(),
  }).index("by_candidate", ["candidateId"]),

  interviews: defineTable({
    candidateId: v.id("candidates"),
    roleId: v.id("roles"),
    status: v.union(
      v.literal("pending"),
      v.literal("in_progress"),
      v.literal("complete"),
    ),
    currentQuestionId: v.optional(v.id("questions")),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_candidate", ["candidateId"]),

  questions: defineTable({
    interviewId: v.id("interviews"),
    candidateId: v.id("candidates"),
    competencyKey: v.string(),
    order: v.number(),
    kind: v.union(v.literal("primary"), v.literal("followup")),
    parentQuestionId: v.optional(v.id("questions")),
    text: v.string(),
    // Why this question exists: the claim + evidence it is probing.
    groundedIn: v.string(),
    probeReason: v.union(
      v.literal("verify_supported_claim"),
      v.literal("probe_weak_evidence"),
      v.literal("challenge_unsupported_claim"),
    ),
    answered: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_interview", ["interviewId"])
    .index("by_interview_order", ["interviewId", "order"]),

  answers: defineTable({
    interviewId: v.id("interviews"),
    questionId: v.id("questions"),
    candidateId: v.id("candidates"),
    transcript: v.string(),
    inputMode: v.union(v.literal("voice"), v.literal("text")),
    // Per-answer grading, streamed to the recruiter dashboard live.
    signal: v.optional(
      v.object({
        depth: v.number(),
        specificity: v.number(),
        consistentWithEvidence: v.boolean(),
        note: v.string(),
      }),
    ),
    createdAt: v.number(),
  })
    .index("by_interview", ["interviewId"])
    .index("by_question", ["questionId"]),

  assessments: defineTable({
    candidateId: v.id("candidates"),
    interviewId: v.id("interviews"),
    competencyKey: v.string(),
    verdict,
    confidence: v.number(),
    reasoning: v.string(),
    evidenceStrength,
    supportingQuotes: v.array(v.string()),
    createdAt: v.number(),
  })
    .index("by_candidate", ["candidateId"])
    .index("by_interview", ["interviewId"]),

  reports: defineTable({
    candidateId: v.id("candidates"),
    interviewId: v.id("interviews"),
    decision: v.union(
      v.literal("advance"),
      v.literal("human_review"),
      v.literal("do_not_advance"),
    ),
    headline: v.string(),
    summary: v.string(),
    strengths: v.array(v.string()),
    risks: v.array(v.string()),
    createdAt: v.number(),
  }).index("by_candidate", ["candidateId"]),

  activity: defineTable({
    candidateId: v.id("candidates"),
    stage: v.string(),
    message: v.string(),
    createdAt: v.number(),
  }).index("by_candidate", ["candidateId"]),
});
