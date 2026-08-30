import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { arr, bool, enumOf, jsonCompletion, num, obj, str } from "./lib/llm";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
} from "./_generated/server";

const MAX_FOLLOWUPS = 3;

const probeReasonValidator = v.union(
  v.literal("verify_supported_claim"),
  v.literal("probe_weak_evidence"),
  v.literal("challenge_unsupported_claim"),
);

type GeneratedQuestions = {
  questions: Array<{
    competency_key: string;
    text: string;
    grounded_in: string;
    probe_reason:
      | "verify_supported_claim"
      | "probe_weak_evidence"
      | "challenge_unsupported_claim";
  }>;
};

const QUESTIONS_SCHEMA = obj({
  questions: arr(
    obj({
      competency_key: str,
      text: str,
      grounded_in: str,
      probe_reason: enumOf([
        "verify_supported_claim",
        "probe_weak_evidence",
        "challenge_unsupported_claim",
      ]),
    }),
  ),
});

/**
 * Stage 2: build a personalised question set grounded in the candidate's own
 * claims and the evidence (or absence of evidence) behind them.
 */
export const generate = internalAction({
  args: { candidateId: v.id("candidates") },
  handler: async (ctx, { candidateId }) => {
    const { candidate, role } = await ctx.runQuery(
      internal.candidates.getInternal,
      { candidateId },
    );
    await ctx.runMutation(internal.candidates.setStatus, {
      candidateId,
      status: "generating_interview",
      statusDetail: "Writing questions grounded in the evidence map",
    });

    const map = await ctx.runQuery(internal.interview.evidenceMap, {
      candidateId,
    });

    let generated: GeneratedQuestions;
    try {
      generated = await jsonCompletion<GeneratedQuestions>({
        schemaName: "interview_questions",
        schema: QUESTIONS_SCHEMA,
        temperature: 0.4,
        system: [
          "You are a senior full-stack engineer running a screening interview.",
          "Write 6 spoken questions, at most one per competency, that can each be answered in 60-90 seconds out loud.",
          "Ground every question in the candidate's own claims and the evidence map. Reference their actual repositories by name when evidence exists.",
          "Where a claim has weak or no supporting evidence, do not accuse — ask a concrete question that only someone who has really done the work could answer.",
          "grounded_in must state the claim and the evidence status the question is testing.",
          "Never ask for code to be written or dictated. No trivia, no algorithm puzzles.",
        ].join("\n"),
        user: JSON.stringify({
          role: { title: role.title, competencies: role.competencies },
          cv: candidate.cvText,
          claims: map.claims,
          evidence: map.evidence,
        }),
      });
    } catch {
      generated = { questions: fallbackQuestions(map.evidence) };
    }

    await ctx.runMutation(internal.interview.createInterview, {
      candidateId,
      roleId: role._id,
      questions: generated.questions.map((q, i) => ({
        competencyKey: q.competency_key,
        text: q.text,
        groundedIn: q.grounded_in,
        probeReason: q.probe_reason,
        order: (i + 1) * 100,
      })),
    });

    await ctx.runMutation(internal.candidates.setStatus, {
      candidateId,
      status: "interview_ready",
      statusDetail: `${generated.questions.length} evidence-grounded questions ready`,
    });
  },
});

/**
 * Question bank used when no LLM key is configured. Each competency has a
 * supported variant and a harder variant used when the public work does not
 * back the claim up, so the claim -> challenge story still holds offline.
 */
const FALLBACK_QUESTIONS: Record<
  string,
  { supported: string; challenge: string }
> = {
  react: {
    supported:
      "Talk me through a React screen you built that got slow. How did you find the cause and what did you change?",
    challenge:
      "Describe how you decide what belongs in component state versus somewhere shared, and a time that decision turned out wrong.",
  },
  typescript: {
    supported:
      "Where have you used TypeScript's type system to stop a class of bug at the boundary between your frontend and your API?",
    challenge:
      "When have you had to reach for a generic or a union type, and what did the type actually prevent?",
  },
  backend_apis: {
    supported:
      "Take one API you built end to end: how did you structure authentication and error handling, and what did you get wrong first?",
    challenge:
      "Walk me through what happens to a request in an API you built, from the first line of the handler to the response.",
  },
  databases: {
    supported:
      "Tell me about a slow query you fixed. How did you diagnose it and what did the schema look like before and after?",
    challenge:
      "Describe a schema you designed: the tables, why you indexed what you indexed, and how you migrated it safely.",
  },
  testing: {
    supported:
      "What do you actually test and what do you deliberately not test? Give me an example where that call saved or cost you.",
    challenge:
      "Describe the last regression that reached production on a project of yours and what test you added afterwards.",
  },
  cloud_devops: {
    supported:
      "Walk me through how one of your services gets from a commit to running in production, including what you do when it fails.",
    challenge:
      "Your CV lists cloud and container work, but I could not find it in your public projects. Pick one service you ran and describe exactly how you configured and deployed it.",
  },
};

function fallbackQuestions(
  evidence: Doc<"evidence">[],
): GeneratedQuestions["questions"] {
  return evidence.slice(0, 6).map((e) => {
    const unsupported = e.strength === "none" || e.strength === "weak";
    const bank = FALLBACK_QUESTIONS[e.competencyKey];
    const text = bank
      ? unsupported
        ? bank.challenge
        : bank.supported
      : `Walk me through the most complex thing you built with ${e.competencyKey.replace(/_/g, " ")} and the trade-offs you made.`;
    return {
      competency_key: e.competencyKey,
      text,
      grounded_in: `Evidence strength: ${e.strength}. ${e.rationale}`,
      probe_reason:
        e.strength === "none"
          ? ("challenge_unsupported_claim" as const)
          : e.strength === "weak"
            ? ("probe_weak_evidence" as const)
            : ("verify_supported_claim" as const),
    };
  });
}

export const evidenceMap = internalQuery({
  args: { candidateId: v.id("candidates") },
  handler: async (
    ctx,
    { candidateId },
  ): Promise<{ claims: Doc<"claims">[]; evidence: Doc<"evidence">[] }> => {
    const claims = await ctx.db
      .query("claims")
      .withIndex("by_candidate", (q) => q.eq("candidateId", candidateId))
      .collect();
    const evidence = await ctx.db
      .query("evidence")
      .withIndex("by_candidate", (q) => q.eq("candidateId", candidateId))
      .collect();
    return { claims, evidence };
  },
});

export const createInterview = internalMutation({
  args: {
    candidateId: v.id("candidates"),
    roleId: v.id("roles"),
    questions: v.array(
      v.object({
        competencyKey: v.string(),
        text: v.string(),
        groundedIn: v.string(),
        probeReason: probeReasonValidator,
        order: v.number(),
      }),
    ),
  },
  handler: async (ctx, { candidateId, roleId, questions }) => {
    const now = Date.now();
    const interviewId = await ctx.db.insert("interviews", {
      candidateId,
      roleId,
      status: "pending",
      createdAt: now,
    });
    let first: Id<"questions"> | undefined;
    for (const q of questions) {
      const id = await ctx.db.insert("questions", {
        interviewId,
        candidateId,
        kind: "primary",
        answered: false,
        createdAt: now,
        ...q,
      });
      first ??= id;
    }
    await ctx.db.patch(interviewId, { currentQuestionId: first });
    return interviewId;
  },
});

export const start = mutation({
  args: { interviewId: v.id("interviews") },
  handler: async (ctx, { interviewId }) => {
    const interview = await ctx.db.get(interviewId);
    if (!interview) throw new Error("interview not found");
    if (interview.status === "pending") {
      await ctx.db.patch(interviewId, {
        status: "in_progress",
        startedAt: Date.now(),
      });
    }
    await ctx.db.patch(interview.candidateId, {
      status: "interviewing",
      statusDetail: "Interview in progress",
    });
    await ctx.db.insert("activity", {
      candidateId: interview.candidateId,
      stage: "interviewing",
      message: "Candidate started the voice interview",
      createdAt: Date.now(),
    });
    return interviewId;
  },
});

type AnswerGrade = {
  depth: number;
  specificity: number;
  consistent_with_evidence: boolean;
  note: string;
  followup_needed: boolean;
  followup_question: string;
};

const GRADE_SCHEMA = obj({
  depth: num,
  specificity: num,
  consistent_with_evidence: bool,
  note: str,
  followup_needed: bool,
  followup_question: str,
});

/**
 * Stage 3: record an answer, grade it live, and decide whether to drill in.
 */
export const answer = action({
  args: {
    questionId: v.id("questions"),
    transcript: v.string(),
    inputMode: v.union(v.literal("voice"), v.literal("text")),
  },
  handler: async (
    ctx,
    { questionId, transcript, inputMode },
  ): Promise<AnswerResult> => {
    const ctxData: QuestionContext = await ctx.runQuery(
      internal.interview.questionContext,
      { questionId },
    );

    let grade: AnswerGrade;
    try {
      grade = await jsonCompletion<AnswerGrade>({
        schemaName: "answer_grade",
        schema: GRADE_SCHEMA,
        system: [
          "You grade a single spoken interview answer from a full-stack engineer.",
          "depth and specificity are 0-10. Specificity is high only when the answer names concrete decisions, tools, failures or numbers rather than generalities.",
          "consistent_with_evidence is false when the answer contradicts, or is conspicuously vaguer than, what the public evidence shows.",
          `Set followup_needed true only when one more question would meaningfully change the verdict, and there is room for it (at most ${MAX_FOLLOWUPS} follow-ups in the whole interview).`,
          "followup_question must be a single spoken question that drills into the weakest part of the answer. Empty string when not needed.",
          "note is one sentence a recruiter can read at a glance.",
        ].join("\n"),
        user: JSON.stringify({
          question: ctxData.question.text,
          grounded_in: ctxData.question.groundedIn,
          probe_reason: ctxData.question.probeReason,
          evidence_for_competency: ctxData.evidence,
          followups_used: ctxData.followupsUsed,
          followups_allowed: MAX_FOLLOWUPS,
          answer: transcript,
        }),
      });
    } catch {
      grade = heuristicGrade(transcript, ctxData);
    }

    const addFollowup: boolean =
      grade.followup_needed &&
      grade.followup_question.trim().length > 0 &&
      ctxData.followupsUsed < MAX_FOLLOWUPS;

    return await ctx.runMutation(internal.interview.recordAnswer, {
      questionId,
      transcript,
      inputMode,
      signal: {
        depth: grade.depth,
        specificity: grade.specificity,
        consistentWithEvidence: grade.consistent_with_evidence,
        note: grade.note,
      },
      followupText: addFollowup ? grade.followup_question : undefined,
    });
  },
});

/**
 * Offline grader. Depth comes from how much the answer says, specificity from
 * how concrete it is; a thin answer to an unsupported claim earns a probe.
 */
function heuristicGrade(
  transcript: string,
  ctxData: QuestionContext,
): AnswerGrade {
  const words = transcript.trim().split(/\s+/).filter(Boolean).length;
  const concrete = (
    transcript.match(
      /\d|because|instead|latency|index|deploy|error|test|cache|schema|version/gi,
    ) ?? []
  ).length;
  const depth = Math.max(1, Math.min(10, Math.round(words / 14)));
  const specificity = Math.max(1, Math.min(10, concrete));
  const strength = ctxData.evidence?.strength ?? "none";
  const unsupported = strength === "none" || strength === "weak";
  const thin = depth < 6 || specificity < 4;

  const followupNeeded =
    ctxData.question.kind === "primary" &&
    ctxData.followupsUsed < MAX_FOLLOWUPS &&
    unsupported &&
    thin;

  return {
    depth,
    specificity,
    consistent_with_evidence: !(unsupported && thin),
    note: unsupported
      ? `Public evidence here is ${strength}; the answer was ${thin ? "thin on specifics" : "specific and self-consistent"}.`
      : `Answer is ${thin ? "vaguer than the public work suggests" : "consistent with the public work"}.`,
    followup_needed: followupNeeded,
    followup_question: followupNeeded
      ? "Give me one concrete example: the actual service or tool, the configuration you chose, and what broke the first time."
      : "",
  };
}

export type QuestionContext = {
  question: Doc<"questions">;
  evidence: Doc<"evidence"> | undefined;
  followupsUsed: number;
};

export const questionContext = internalQuery({
  args: { questionId: v.id("questions") },
  handler: async (ctx, { questionId }): Promise<QuestionContext> => {
    const question = await ctx.db.get(questionId);
    if (!question) throw new Error("question not found");
    const all = await ctx.db
      .query("questions")
      .withIndex("by_interview", (q) => q.eq("interviewId", question.interviewId))
      .collect();
    const evidence = (
      await ctx.db
        .query("evidence")
        .withIndex("by_candidate", (q) => q.eq("candidateId", question.candidateId))
        .collect()
    ).find((e) => e.competencyKey === question.competencyKey);
    return {
      question,
      evidence,
      followupsUsed: all.filter((q) => q.kind === "followup").length,
    };
  },
});

export type AnswerResult = {
  done: boolean;
  nextQuestionId: Id<"questions"> | null;
};

export const recordAnswer = internalMutation({
  args: {
    questionId: v.id("questions"),
    transcript: v.string(),
    inputMode: v.union(v.literal("voice"), v.literal("text")),
    signal: v.object({
      depth: v.number(),
      specificity: v.number(),
      consistentWithEvidence: v.boolean(),
      note: v.string(),
    }),
    followupText: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<AnswerResult> => {
    const question = await ctx.db.get(args.questionId);
    if (!question) throw new Error("question not found");
    const now = Date.now();

    await ctx.db.insert("answers", {
      interviewId: question.interviewId,
      questionId: args.questionId,
      candidateId: question.candidateId,
      transcript: args.transcript,
      inputMode: args.inputMode,
      signal: args.signal,
      createdAt: now,
    });
    await ctx.db.patch(args.questionId, { answered: true });

    if (args.followupText) {
      await ctx.db.insert("questions", {
        interviewId: question.interviewId,
        candidateId: question.candidateId,
        competencyKey: question.competencyKey,
        order: question.order + 1,
        kind: "followup",
        parentQuestionId: args.questionId,
        text: args.followupText,
        groundedIn: `Adaptive follow-up: ${args.signal.note}`,
        probeReason: question.probeReason,
        answered: false,
        createdAt: now,
      });
      await ctx.db.insert("activity", {
        candidateId: question.candidateId,
        stage: "interviewing",
        message: `Adaptive follow-up triggered on ${question.competencyKey}`,
        createdAt: now,
      });
    }

    const remaining = (
      await ctx.db
        .query("questions")
        .withIndex("by_interview_order", (q) =>
          q.eq("interviewId", question.interviewId),
        )
        .collect()
    )
      .filter((q) => !q.answered)
      .sort((a, b) => a.order - b.order);

    if (remaining.length > 0) {
      await ctx.db.patch(question.interviewId, {
        currentQuestionId: remaining[0]._id,
      });
      return { done: false, nextQuestionId: remaining[0]._id };
    }

    await ctx.db.patch(question.interviewId, {
      status: "complete",
      completedAt: now,
      currentQuestionId: undefined,
    });
    await ctx.db.patch(question.candidateId, {
      status: "scoring",
      statusDetail: "Interview complete — scoring competencies",
    });
    await ctx.scheduler.runAfter(0, internal.report.finalize, {
      interviewId: question.interviewId,
    });
    return { done: true, nextQuestionId: null as Id<"questions"> | null };
  },
});

export type InterviewQuestion = Doc<"questions">;
