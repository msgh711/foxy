import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { candidateStatus } from "./schema";

export const submit = mutation({
  args: {
    roleId: v.id("roles"),
    name: v.string(),
    email: v.string(),
    githubUrl: v.string(),
    cvText: v.string(),
  },
  handler: async (ctx, args) => {
    const candidateId = await ctx.db.insert("candidates", {
      ...args,
      status: "submitted",
      statusDetail: "Application received",
      createdAt: Date.now(),
    });
    await ctx.db.insert("activity", {
      candidateId,
      stage: "submitted",
      message: `${args.name} submitted a CV and ${args.githubUrl}`,
      createdAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.evidence.analyze, { candidateId });
    return candidateId;
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const candidates = await ctx.db.query("candidates").order("desc").collect();
    return await Promise.all(
      candidates.map(async (c) => {
        const report = await ctx.db
          .query("reports")
          .withIndex("by_candidate", (q) => q.eq("candidateId", c._id))
          .first();
        const assessments = await ctx.db
          .query("assessments")
          .withIndex("by_candidate", (q) => q.eq("candidateId", c._id))
          .collect();
        return { ...c, report, assessments };
      }),
    );
  },
});

/** Everything the recruiter dashboard renders for one candidate, live. */
export const profile = query({
  args: { candidateId: v.id("candidates") },
  handler: async (ctx, { candidateId }) => {
    const candidate = await ctx.db.get(candidateId);
    if (!candidate) return null;
    const role = await ctx.db.get(candidate.roleId);
    const byCandidate = (q: { eq: (f: "candidateId", v: Id<"candidates">) => unknown }) =>
      q.eq("candidateId", candidateId);

    const [claims, evidence, webProfiles, assessments, activity] =
      await Promise.all([
        ctx.db
          .query("claims")
          .withIndex("by_candidate", byCandidate as never)
          .collect(),
        ctx.db
          .query("evidence")
          .withIndex("by_candidate", byCandidate as never)
          .collect(),
        ctx.db
          .query("webProfiles")
          .withIndex("by_candidate", byCandidate as never)
          .collect(),
        ctx.db
          .query("assessments")
          .withIndex("by_candidate", byCandidate as never)
          .collect(),
        ctx.db
          .query("activity")
          .withIndex("by_candidate", byCandidate as never)
          .collect(),
      ]);

    const interview = await ctx.db
      .query("interviews")
      .withIndex("by_candidate", (q) => q.eq("candidateId", candidateId))
      .first();

    let questions: Doc<"questions">[] = [];
    let answers: Doc<"answers">[] = [];
    if (interview) {
      questions = await ctx.db
        .query("questions")
        .withIndex("by_interview_order", (q) =>
          q.eq("interviewId", interview._id),
        )
        .collect();
      answers = await ctx.db
        .query("answers")
        .withIndex("by_interview", (q) => q.eq("interviewId", interview._id))
        .collect();
    }

    const report = await ctx.db
      .query("reports")
      .withIndex("by_candidate", (q) => q.eq("candidateId", candidateId))
      .first();

    return {
      candidate,
      role,
      claims,
      evidence,
      webProfiles,
      interview,
      questions: questions.sort((a, b) => a.order - b.order),
      answers,
      assessments,
      report,
      activity: activity.sort((a, b) => a.createdAt - b.createdAt),
    };
  },
});

export const getInternal = internalQuery({
  args: { candidateId: v.id("candidates") },
  handler: async (ctx, { candidateId }) => {
    const candidate = await ctx.db.get(candidateId);
    if (!candidate) throw new Error("candidate not found");
    const role = await ctx.db.get(candidate.roleId);
    if (!role) throw new Error("role not found");
    return { candidate, role };
  },
});

export const setStatus = internalMutation({
  args: {
    candidateId: v.id("candidates"),
    status: candidateStatus,
    statusDetail: v.string(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { candidateId, status, statusDetail, error }) => {
    await ctx.db.patch(candidateId, { status, statusDetail, error });
    await ctx.db.insert("activity", {
      candidateId,
      stage: status,
      message: statusDetail,
      createdAt: Date.now(),
    });
  },
});
