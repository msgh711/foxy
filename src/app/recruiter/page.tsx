"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { DecisionPill, Panel, VerdictBadge, competencyLabel } from "@/components/ui";

export default function RecruiterPage() {
  const router = useRouter();
  const candidates = useQuery(api.candidates.list);
  const seed = useMutation(api.demo.seed);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pipeline</h1>
          <p className="mt-1 text-sm subtle">
            Full-Stack Software Engineer · verdicts update live as candidates
            are interviewed.
          </p>
        </div>
        <button
          className="btn-ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const id = await seed({});
              router.push(`/recruiter/${id}`);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Seeding…" : "Add demo candidate"}
        </button>
      </div>

      {candidates === undefined && <p className="subtle">Loading…</p>}
      {candidates?.length === 0 && (
        <Panel>
          <p className="text-sm subtle">
            No candidates yet. Add the demo candidate, or submit one from the{" "}
            <Link href="/apply" className="text-[var(--accent)] hover:underline">
              candidate form
            </Link>
            .
          </p>
        </Panel>
      )}

      <div className="grid gap-4">
        {candidates?.map((c) => (
          <Link
            key={c._id}
            href={`/recruiter/${c._id}`}
            className="panel block p-5 transition hover:border-[var(--accent)]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">{c.name}</h2>
                <p className="mt-0.5 text-xs subtle">{c.githubUrl}</p>
              </div>
              {c.report ? (
                <DecisionPill decision={c.report.decision} />
              ) : (
                <span className="rounded-md border border-[var(--line)] px-2 py-1 text-[11px] subtle">
                  {c.statusDetail}
                </span>
              )}
            </div>
            {c.assessments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {c.assessments.map((a) => (
                  <span key={a._id} className="flex items-center gap-1.5">
                    <span className="text-[11px] subtle">
                      {competencyLabel(a.competencyKey)}
                    </span>
                    <VerdictBadge verdict={a.verdict} />
                  </span>
                ))}
              </div>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
