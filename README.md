# Foxy — evidence-backed technical vetting

A résumé tells you what an engineer *claims*, not whether they understand it. Foxy
reads a candidate's CV, inspects their public work, interviews them out loud about
the exact things they claim, and hands the recruiter a transparent verdict.

```
Claim  →  Evidence  →  Challenge  →  Verification
```

## The journey

1. **Recruiter role** — one frozen role, Full-Stack Software Engineer, with six
   competencies: React/Frontend, TypeScript, Backend & APIs, Databases, Testing,
   Cloud & DevOps.
2. **Candidate submits** a CV and a public profile URL (`/apply`).
3. **Context.dev crawls** the profile and returns structured evidence:
   repositories, languages, technologies and the pages it read.
4. **Evidence map** — every competency is graded `strong | moderate | weak | none`
   with the actual repositories cited.
5. **Interview** — six spoken questions grounded in that map. Where a claim has no
   public backing, the question is harder, and a thin answer triggers an adaptive
   follow-up.
6. **Report** — per-competency `verified | partially_verified | unverified |
   needs_human_review` with confidence, reasoning and verbatim quotes, plus an
   overall `advance | human_review | do_not_advance`.

Every stage streams live into the recruiter dashboard while it happens.

## Partner technologies

**Convex** is the whole backend. The schema (`convex/schema.ts`) models roles,
candidates, claims, evidence, web profiles, interviews, questions, answers,
assessments, reports and an activity log. The pipeline is a chain of scheduled
Convex actions — `candidates.submit → evidence.analyze → interview.generate →
interview.answer → report.finalize` — and both UIs are built entirely on live
`useQuery` subscriptions, so the recruiter watches the evidence map, transcript
and verdicts appear without a refresh.

**Context.dev** supplies the evidence. `convex/context.ts` registers the official
Convex component and runs a structured extraction against the candidate's public
profile with an evidence-shaped JSON schema (repositories, languages,
technologies and where each was seen). That extraction is what turns a CV bullet
into a graded claim: the recruiter dashboard shows the pages Context.dev read and
the raw structured payload behind every verdict.

**Devin** wrote this. The Convex schema and pipeline, the Context.dev extraction
schema and integration, the interview and scoring engines, the fallback logic and
the entire frontend were implemented by Devin during the event.

## Running it

```bash
npm install
npx convex dev          # local Convex deployment + codegen
npm run dev             # http://localhost:3000
```

Required Convex environment variable:

```bash
npx convex env set CONTEXT_DEV_API_KEY ctxt_secret_...
npx convex env set OPENAI_API_KEY sk-...   # optional, see below
```

Then open `/recruiter` and click **Seed demo candidate**, or submit your own at
`/apply`.

### Without an OpenAI key

The LLM improves question phrasing and grading, but nothing depends on it. With no
`OPENAI_API_KEY` configured, Foxy falls back to deterministic logic at every
stage: evidence is mapped from Context.dev repositories/technologies, questions
come from a per-competency bank with a harder variant for unsupported claims,
answers are graded on depth and specificity, and the report is composed from those
two signals. The full demo runs offline.

### End-to-end check

```bash
node scripts/e2e.mjs
```

Seeds the synthetic candidate, answers every question (detailed where the public
work backs the claim, vague where it does not) and prints the resulting report.

## Demo candidate

Sam Rivera is synthetic. The CV claims React, TypeScript, Node APIs, PostgreSQL,
testing, Docker and AWS; the public profile backs React and TypeScript strongly,
barely touches CI/CD, and says nothing about databases or AWS. Foxy probes those
gaps harder and marks them unverified — the contrast is the point.
