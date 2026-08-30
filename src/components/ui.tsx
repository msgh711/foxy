import type { ReactNode } from "react";

export const COMPETENCY_LABELS: Record<string, string> = {
  react: "React / Frontend",
  typescript: "TypeScript",
  backend_apis: "Backend & APIs",
  databases: "Databases",
  testing: "Testing",
  cloud_devops: "Cloud & DevOps",
};

export function competencyLabel(key: string) {
  return COMPETENCY_LABELS[key] ?? key.replace(/_/g, " ");
}

const STRENGTH_STYLE: Record<string, string> = {
  strong: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  moderate: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  weak: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  none: "border-rose-500/40 bg-rose-500/10 text-rose-300",
};

const STRENGTH_LABEL: Record<string, string> = {
  strong: "Strong evidence",
  moderate: "Some evidence",
  weak: "Weak evidence",
  none: "No evidence",
};

export function EvidenceBadge({ strength }: { strength: string }) {
  return (
    <span
      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${STRENGTH_STYLE[strength] ?? STRENGTH_STYLE.none}`}
    >
      {STRENGTH_LABEL[strength] ?? strength}
    </span>
  );
}

const VERDICT_STYLE: Record<string, string> = {
  verified: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  partially_verified: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  unverified: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  needs_human_review: "border-amber-500/40 bg-amber-500/10 text-amber-300",
};

const VERDICT_LABEL: Record<string, string> = {
  verified: "Verified",
  partially_verified: "Partially verified",
  unverified: "Unverified",
  needs_human_review: "Needs human review",
};

export function VerdictBadge({ verdict }: { verdict: string }) {
  return (
    <span
      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${VERDICT_STYLE[verdict] ?? VERDICT_STYLE.needs_human_review}`}
    >
      {VERDICT_LABEL[verdict] ?? verdict}
    </span>
  );
}

const DECISION_STYLE: Record<string, string> = {
  advance: "border-emerald-500/50 bg-emerald-500/15 text-emerald-200",
  human_review: "border-amber-500/50 bg-amber-500/15 text-amber-200",
  do_not_advance: "border-rose-500/50 bg-rose-500/15 text-rose-200",
};

const DECISION_LABEL: Record<string, string> = {
  advance: "Advance",
  human_review: "Human review",
  do_not_advance: "Do not advance",
};

export function DecisionPill({ decision }: { decision: string }) {
  return (
    <span
      className={`rounded-lg border px-3 py-1 text-sm font-semibold ${DECISION_STYLE[decision] ?? DECISION_STYLE.human_review}`}
    >
      {DECISION_LABEL[decision] ?? decision}
    </span>
  );
}

export function Panel({
  title,
  right,
  children,
  className = "",
}: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel p-5 ${className}`}>
      {(title || right) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && (
            <h2 className="text-xs font-semibold uppercase tracking-wider subtle">
              {title}
            </h2>
          )}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export const PIPELINE_STAGES = [
  { key: "submitted", label: "Submitted" },
  { key: "analyzing_evidence", label: "Analysing evidence" },
  { key: "evidence_ready", label: "Evidence map" },
  { key: "generating_interview", label: "Generating interview" },
  { key: "interview_ready", label: "Interview ready" },
  { key: "interviewing", label: "Interviewing" },
  { key: "scoring", label: "Scoring" },
  { key: "complete", label: "Report" },
];

export function PipelineProgress({
  status,
  detail,
}: {
  status: string;
  detail?: string;
}) {
  const index = PIPELINE_STAGES.findIndex((s) => s.key === status);
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {PIPELINE_STAGES.map((s, i) => {
          const done = index > i;
          const active = index === i;
          return (
            <span
              key={s.key}
              className={`rounded-md border px-2 py-1 text-[11px] ${
                active
                  ? "animate-pulse border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                  : done
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-[var(--line)] text-[var(--muted)]"
              }`}
            >
              {s.label}
            </span>
          );
        })}
      </div>
      {detail && <p className="mt-3 text-sm subtle">{detail}</p>}
    </div>
  );
}
