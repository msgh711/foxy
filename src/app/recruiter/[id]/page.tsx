"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { use } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { EvidenceMap } from "@/components/EvidenceMap";
import {
  DecisionPill,
  EvidenceBadge,
  Panel,
  PipelineProgress,
  VerdictBadge,
  competencyLabel,
} from "@/components/ui";

const PROBE_LABEL: Record<string, string> = {
  verify_supported_claim: "Verifying a supported claim",
  probe_weak_evidence: "Probing weak evidence",
  challenge_unsupported_claim: "Challenging an unsupported claim",
};

export default function RecruiterCandidatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const data = useQuery(api.candidates.profile, {
    candidateId: id as Id<"candidates">,
  });

  if (data === undefined) return <p className="subtle">Loading…</p>;
  if (data === null) return <p className="subtle">Candidate not found.</p>;

  const {
    candidate,
    role,
    claims,
    evidence,
    questions,
    answers,
    assessments,
    report,
    activity,
    webProfiles,
  } = data;

  const answerFor = (questionId: string) =>
    answers.find((a) => a.questionId === questionId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/recruiter" className="text-xs subtle hover:underline">
            ← Pipeline
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {candidate.name}
          </h1>
          <p className="mt-1 text-sm subtle">
            {role?.title} ·{" "}
            <a
              href={candidate.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[var(--accent)] hover:underline"
            >
              {candidate.githubUrl}
            </a>
          </p>
        </div>
        {report && <DecisionPill decision={report.decision} />}
      </div>

      <Panel title="Pipeline">
        <PipelineProgress
          status={candidate.status}
          detail={candidate.statusDetail}
        />
      </Panel>

      {report && (
        <Panel title="Vetting report">
          <h3 className="text-base font-semibold">{report.headline}</h3>
          <p className="mt-2 text-sm leading-relaxed subtle">{report.summary}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="label">Strengths</p>
              <ul className="space-y-1 text-sm">
                {report.strengths.map((s, i) => (
                  <li key={i} className="text-emerald-300">
                    {s}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="label">Risks</p>
              <ul className="space-y-1 text-sm">
                {report.risks.map((s, i) => (
                  <li key={i} className="text-rose-300">
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-6">
          <Panel title="Competency verdicts">
            {assessments.length === 0 ? (
              <p className="text-sm subtle">
                Verdicts appear once the interview is scored.
              </p>
            ) : (
              <div className="space-y-3">
                {assessments.map((a) => (
                  <div
                    key={a._id}
                    className="rounded-lg border border-[var(--line)] bg-[var(--panel-2)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">
                        {competencyLabel(a.competencyKey)}
                      </h3>
                      <div className="flex items-center gap-2">
                        <EvidenceBadge strength={a.evidenceStrength} />
                        <VerdictBadge verdict={a.verdict} />
                      </div>
                    </div>
                    <p className="mt-2 text-sm subtle">{a.reasoning}</p>
                    {a.supportingQuotes.length > 0 && (
                      <ul className="mt-2 space-y-1 border-l-2 border-[var(--line)] pl-3">
                        {a.supportingQuotes.map((q, i) => (
                          <li key={i} className="text-xs italic subtle">
                            “{q}”
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-2 text-[11px] subtle">
                      Confidence {Math.round(a.confidence * 100)}%
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Live transcript">
            {questions.length === 0 ? (
              <p className="text-sm subtle">
                Questions appear once the evidence map is built.
              </p>
            ) : (
              <ol className="space-y-4">
                {questions.map((q) => {
                  const a = answerFor(q._id);
                  return (
                    <li
                      key={q._id}
                      className={`rounded-lg border p-4 ${
                        q.answered
                          ? "border-[var(--line)] bg-[var(--panel-2)]"
                          : "border-[var(--accent)]/40 bg-[var(--accent)]/5"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-[var(--line)] px-1.5 py-0.5 text-[10px] uppercase tracking-wide subtle">
                          {competencyLabel(q.competencyKey)}
                        </span>
                        {q.kind === "followup" && (
                          <span className="rounded border border-[var(--accent)]/50 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[var(--accent)]">
                            adaptive follow-up
                          </span>
                        )}
                        <span className="text-[10px] uppercase tracking-wide subtle">
                          {PROBE_LABEL[q.probeReason] ?? q.probeReason}
                        </span>
                      </div>
                      <p className="mt-2 text-sm">{q.text}</p>
                      <p className="mt-1 text-[11px] subtle">
                        Grounded in: {q.groundedIn}
                      </p>
                      {a ? (
                        <div className="mt-3 border-l-2 border-[var(--accent)]/50 pl-3">
                          <p className="text-sm leading-relaxed">
                            {a.transcript}
                          </p>
                          {a.signal && (
                            <p className="mt-1.5 text-[11px] subtle">
                              depth {a.signal.depth}/10 · specificity{" "}
                              {a.signal.specificity}/10 ·{" "}
                              {a.signal.consistentWithEvidence
                                ? "consistent with evidence"
                                : "inconsistent with evidence"}{" "}
                              — {a.signal.note}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-3 text-xs subtle">Awaiting answer…</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Claim → evidence map">
            <EvidenceMap claims={claims} evidence={evidence} />
          </Panel>

          <Panel title="Context.dev source">
            {webProfiles.length === 0 ? (
              <p className="text-sm subtle">No crawl recorded yet.</p>
            ) : (
              webProfiles.map((w) => (
                <div key={w._id} className="text-sm">
                  <p className="subtle">
                    {w.provider} · {w.urlsAnalyzed.length} pages analysed
                  </p>
                  <ul className="mt-2 space-y-0.5">
                    {w.urlsAnalyzed.slice(0, 8).map((u) => (
                      <li key={u} className="truncate text-xs subtle">
                        {u}
                      </li>
                    ))}
                  </ul>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs text-[var(--accent)]">
                      Raw structured extraction
                    </summary>
                    <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-black/40 p-3 text-[10px] leading-relaxed">
                      {JSON.stringify(w.data, null, 2)}
                    </pre>
                  </details>
                </div>
              ))
            )}
          </Panel>

          <Panel title="Activity">
            <ol className="space-y-2">
              {activity.map((a) => (
                <li key={a._id} className="flex gap-3 text-xs">
                  <span className="subtle tabular-nums">
                    {new Date(a.createdAt).toLocaleTimeString()}
                  </span>
                  <span>{a.message}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
