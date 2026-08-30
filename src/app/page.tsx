import Link from "next/link";

const STEPS = [
  {
    n: "01",
    t: "Claim",
    d: "The CV is parsed into explicit, per-competency claims. “Ran production workloads on AWS” becomes a testable statement, not a bullet point.",
  },
  {
    n: "02",
    t: "Evidence",
    d: "Context.dev crawls the candidate's public work and returns structured repositories and technologies. Every claim is graded strong, weak, or unsupported.",
  },
  {
    n: "03",
    t: "Challenge",
    d: "A voice interview asks about their actual repositories, and probes hardest exactly where the evidence is thinnest. Adaptive follow-ups drill into vague answers.",
  },
  {
    n: "04",
    t: "Verdict",
    d: "Each competency lands on verified, partially verified, unverified, or needs human review — with the evidence and the quote behind it.",
  },
];

export default function Home() {
  return (
    <div className="space-y-14">
      <section className="pt-8">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
          Evidence-backed technical vetting
        </p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          A résumé tells you what someone claims.
          <br />
          <span className="subtle">Foxy tells you what they can defend.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed subtle">
          Foxy reads a candidate&apos;s CV, inspects their real public work, and
          then interviews them about that exact work by voice. Recruiters watch
          competency verdicts land live and get a report where every judgement
          links back to a repository or a quote.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/apply" className="btn-primary">
            Run the demo candidate
          </Link>
          <Link href="/recruiter" className="btn-ghost">
            Open recruiter dashboard
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s) => (
          <div key={s.n} className="panel p-5">
            <div className="mb-3 flex items-baseline gap-2">
              <span className="font-mono text-xs text-[var(--accent)]">{s.n}</span>
              <h3 className="text-base font-semibold">{s.t}</h3>
            </div>
            <p className="text-sm leading-relaxed subtle">{s.d}</p>
          </div>
        ))}
      </section>

      <section className="panel p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider subtle">
          Worked example
        </h2>
        <div className="grid gap-4 md:grid-cols-4">
          <div>
            <p className="label">CV claim</p>
            <p className="text-sm">
              “Ran our production workloads on AWS: ECS, Lambda, RDS and S3.”
            </p>
          </div>
          <div>
            <p className="label">Public evidence</p>
            <p className="text-sm text-rose-300">
              No repository, config or deployment artefact referencing AWS.
            </p>
          </div>
          <div>
            <p className="label">Interview probe</p>
            <p className="text-sm">
              “Walk me through how you got a container from your laptop into ECS
              — what did the task definition and the rollout look like?”
            </p>
          </div>
          <div>
            <p className="label">Verdict</p>
            <p className="text-sm text-rose-300">
              Cloud &amp; DevOps: unverified — claim unsupported by public work
              and the answer stayed generic.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
