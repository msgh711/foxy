import { ContextDev } from "@context-dot-dev/convex";
import { v } from "convex/values";
import { components } from "./_generated/api";
import { action, internalAction } from "./_generated/server";

export const contextDev = new ContextDev(components.contextDev);

/**
 * JSON Schema handed to Context.dev's extraction crawler. It is intentionally
 * evidence-shaped: we want repositories, the technologies they demonstrate and
 * the signals that let us grade how strongly a skill is actually demonstrated.
 */
export const DEVELOPER_EVIDENCE_SCHEMA = {
  type: "object",
  properties: {
    handle: { type: "string", description: "The developer's account handle." },
    display_name: { type: "string" },
    bio: { type: "string" },
    repositories: {
      type: "array",
      description: "Public repositories owned or prominently contributed to.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          url: { type: "string" },
          description: { type: "string" },
          primary_language: { type: "string" },
          topics: { type: "array", items: { type: "string" } },
          stars: { type: "integer" },
          last_updated: { type: "string" },
        },
        required: [
          "name",
          "url",
          "description",
          "primary_language",
          "topics",
          "stars",
          "last_updated",
        ],
        additionalProperties: false,
      },
    },
    languages: {
      type: "array",
      description: "Programming languages visible across the public work.",
      items: { type: "string" },
    },
    technologies: {
      type: "array",
      description:
        "Frameworks, libraries, databases, infrastructure and tooling named anywhere in the public work.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          where_seen: {
            type: "string",
            description: "Repository name, README section or page it came from.",
          },
        },
        required: ["name", "where_seen"],
        additionalProperties: false,
      },
    },
    pinned_project_summaries: {
      type: "array",
      items: { type: "string" },
    },
  },
  required: [
    "handle",
    "display_name",
    "bio",
    "repositories",
    "languages",
    "technologies",
    "pinned_project_summaries",
  ],
  additionalProperties: false,
} as const;

export type DeveloperEvidence = {
  handle?: string;
  display_name?: string;
  bio?: string;
  repositories?: Array<{
    name?: string;
    url?: string;
    description?: string;
    primary_language?: string;
    topics?: string[];
    stars?: number;
    last_updated?: string;
  }>;
  languages?: string[];
  technologies?: Array<{ name?: string; where_seen?: string }>;
  pinned_project_summaries?: string[];
};

/**
 * Crawls a candidate's public developer profile and returns structured
 * evidence. Runs in an action because it makes external HTTP requests.
 */
export const extractDeveloperEvidence = internalAction({
  args: { url: v.string() },
  handler: async (ctx, { url }) => {
    const result = await contextDev.extract(ctx, {
      body: {
        url,
        maxPages: 10,
        factCheck: true,
        followSubdomains: false,
        instructions:
          "This is a software engineer's public profile. Enumerate their repositories and every technology, framework, database and infrastructure tool that is actually evidenced by the pages you read. Do not infer technologies that are not visible. Prefer repositories the person owns or clearly authored.",
        schema: DEVELOPER_EVIDENCE_SCHEMA as unknown as Record<string, unknown>,
      },
    });
    return {
      url: result.url,
      urlsAnalyzed: result.urls_analyzed ?? [],
      data: result.data as DeveloperEvidence,
    };
  },
});

/** Exposed for manual smoke-testing: `npx convex run context:smokeTest`. */
export const smokeTest = action({
  args: { url: v.optional(v.string()) },
  handler: async (ctx, { url }) => {
    const res = await contextDev.scrapeMarkdown(ctx, {
      params: { url: url ?? "https://www.context.dev" },
    });
    return res.markdown.slice(0, 400);
  },
});
