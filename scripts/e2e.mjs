/**
 * End-to-end smoke run against a local Convex deployment: seeds the synthetic
 * candidate, waits for the Context.dev evidence pass, answers every question
 * (deliberately vague on unsupported claims) and prints the final report.
 *
 * Usage: node scripts/e2e.mjs
 */
import { ConvexHttpClient } from "convex/browser";
import { anyApi as api } from "convex/server";

const client = new ConvexHttpClient(
  process.env.NEXT_PUBLIC_CONVEX_URL ?? "http://127.0.0.1:3210",
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DETAILED =
  "We had a dashboard that took about four seconds to paint because we were refetching the whole board on every keystroke. I profiled it, found the list was re-rendering 300 rows, memoised the row component and moved the filter into a debounced query, and we got it to roughly 1.2 seconds. The tricky part was the cache: we kept a stale entry after a delete, so I added an explicit invalidation on the mutation and a test for it.";
const VAGUE =
  "Yeah, I have worked with that quite a bit. We used it on most of our projects and it worked well for us.";

const UNSUPPORTED = new Set(["cloud_devops", "databases", "testing"]);

async function waitFor(candidateId, predicate, label) {
  for (let i = 0; i < 60; i++) {
    const profile = await client.query(api.candidates.profile, { candidateId });
    if (predicate(profile)) return profile;
    await sleep(2000);
  }
  throw new Error(`timed out waiting for ${label}`);
}

const candidateId = await client.mutation(api.demo.seed, {});
console.log("candidate:", candidateId);

let profile = await waitFor(
  candidateId,
  (p) => p.candidate.status === "interview_ready",
  "interview_ready",
);
console.log("\nEVIDENCE MAP");
for (const e of profile.evidence) {
  console.log(` ${e.competencyKey.padEnd(14)} ${e.strength.padEnd(9)} ${e.rationale}`);
}

await client.mutation(api.interview.start, { interviewId: profile.interview._id });

for (let i = 0; i < 12; i++) {
  profile = await client.query(api.candidates.profile, { candidateId });
  const next = profile.questions.find((q) => !q.answered);
  if (!next) break;
  const transcript = UNSUPPORTED.has(next.competencyKey) ? VAGUE : DETAILED;
  console.log(`\nQ[${next.kind}/${next.competencyKey}] ${next.text}`);
  await client.action(api.interview.answer, {
    questionId: next._id,
    transcript,
    inputMode: "text",
  });
}

profile = await waitFor(
  candidateId,
  (p) => p.candidate.status === "complete",
  "report",
);
console.log("\nREPORT", profile.report.decision.toUpperCase());
console.log(profile.report.headline);
console.log(profile.report.summary);
for (const a of profile.assessments) {
  console.log(
    ` ${a.competencyKey.padEnd(14)} ${a.verdict.padEnd(20)} conf ${a.confidence}`,
  );
}
