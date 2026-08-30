import { v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation } from "./_generated/server";
import { FULL_STACK_COMPETENCIES } from "./roles";

/**
 * Synthetic demo candidate. The CV deliberately over-claims relative to the
 * public work so the evidence map shows a visible contrast: strong frontend
 * signal, thin backend/database signal, and no infrastructure signal at all.
 */
export const DEMO_CANDIDATE = {
  name: "Sam Rivera",
  email: "sam.rivera@example.com",
  githubUrl: "https://github.com/gaearon",
  cvText: `SAM RIVERA — Senior Full-Stack Engineer (synthetic demo profile)
sam.rivera@example.com

SUMMARY
Full-stack engineer with 6 years building product from the browser to the database.
Comfortable owning a feature end to end and shipping it to production.

EXPERIENCE
Senior Frontend Engineer, Northwind Labs (2021 - present)
- Led the rebuild of the customer dashboard in React and TypeScript, cutting first
  paint from 4.1s to 1.3s.
- Designed the shared component library and its state management conventions.
- Introduced React Testing Library across the frontend and raised coverage to 78%.

Full-Stack Engineer, Halcyon (2019 - 2021)
- Built and scaled Node.js REST APIs handling 40k requests/minute.
- Owned the PostgreSQL schema, wrote the migration tooling and tuned slow queries
  with composite indexes.
- Containerised every service with Docker and ran the deployment pipeline.
- Ran our production workloads on AWS: ECS, Lambda, RDS and S3, including
  autoscaling and cost optimisation.

SKILLS
React, TypeScript, JavaScript, Node.js, Express, REST, GraphQL, PostgreSQL,
Redis, Jest, React Testing Library, Docker, Kubernetes, AWS (ECS, Lambda, RDS, S3),
CI/CD, Terraform`,
};

export const seed = mutation({
  args: { githubUrl: v.optional(v.string()) },
  handler: async (ctx, { githubUrl }) => {
    let role = await ctx.db.query("roles").first();
    if (!role) {
      const roleId = await ctx.db.insert("roles", {
        title: "Full-Stack Software Engineer",
        description:
          "Builds and ships production web products end to end: React frontends, typed API layers, relational data, and the deployment path around them.",
        competencies: FULL_STACK_COMPETENCIES,
        createdAt: Date.now(),
      });
      role = await ctx.db.get(roleId);
    }
    if (!role) throw new Error("failed to create role");

    const candidateId = await ctx.db.insert("candidates", {
      roleId: role._id,
      name: DEMO_CANDIDATE.name,
      email: DEMO_CANDIDATE.email,
      githubUrl: githubUrl ?? DEMO_CANDIDATE.githubUrl,
      cvText: DEMO_CANDIDATE.cvText,
      status: "submitted",
      statusDetail: "Application received",
      createdAt: Date.now(),
    });
    await ctx.db.insert("activity", {
      candidateId,
      stage: "submitted",
      message: `${DEMO_CANDIDATE.name} submitted a CV and ${githubUrl ?? DEMO_CANDIDATE.githubUrl}`,
      createdAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.evidence.analyze, { candidateId });
    return candidateId;
  },
});
