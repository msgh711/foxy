import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const FULL_STACK_COMPETENCIES = [
  {
    key: "react",
    label: "React / Frontend",
    description:
      "Component design, state management, rendering behaviour, performance.",
  },
  {
    key: "typescript",
    label: "TypeScript",
    description: "Type modelling, generics, narrowing, safe API boundaries.",
  },
  {
    key: "backend_apis",
    label: "Backend & APIs",
    description:
      "HTTP/API design, authentication, error handling, service structure.",
  },
  {
    key: "databases",
    label: "Databases",
    description: "Schema design, querying, indexing, transactions, migrations.",
  },
  {
    key: "testing",
    label: "Testing",
    description: "Unit/integration strategy, test design, CI, regression risk.",
  },
  {
    key: "cloud_devops",
    label: "Cloud & DevOps",
    description: "Containers, deployment, cloud services, observability.",
  },
];

export const list = query({
  args: {},
  handler: async (ctx) => ctx.db.query("roles").collect(),
});

export const get = query({
  args: { roleId: v.id("roles") },
  handler: async (ctx, { roleId }) => ctx.db.get(roleId),
});

/**
 * Returns the demo Full-Stack Engineer role, creating it on first call.
 */
export const ensureDefault = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("roles").first();
    if (existing) return existing._id;
    return await ctx.db.insert("roles", {
      title: "Full-Stack Software Engineer",
      description:
        "Builds and ships production web products end to end: React frontends, typed API layers, relational data, and the deployment path around them.",
      competencies: FULL_STACK_COMPETENCIES,
      createdAt: Date.now(),
    });
  },
});
