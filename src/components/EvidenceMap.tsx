"use client";

import type { Doc } from "../../convex/_generated/dataModel";
import { EvidenceBadge, competencyLabel } from "./ui";

export function EvidenceMap({
  claims,
  evidence,
  compact = false,
}: {
  claims: Doc<"claims">[];
  evidence: Doc<"evidence">[];
  compact?: boolean;
}) {
  if (evidence.length === 0) {
    return (
      <p className="text-sm subtle">
        Waiting for Context.dev to return structured evidence…
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {evidence.map((e) => {
        const related = claims.filter((c) => c.competencyKey === e.competencyKey);
        return (
          <div
            key={e._id}
            className="rounded-lg border border-[var(--line)] bg-[var(--panel-2)] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                {competencyLabel(e.competencyKey)}
              </h3>
              <EvidenceBadge strength={e.strength} />
            </div>

            {related.length > 0 && (
              <div className="mt-3">
                <p className="label">Claimed</p>
                <ul className="space-y-1">
                  {related.map((c) => (
                    <li key={c._id} className="text-sm">
                      {c.text}
                      {c.quote && (
                        <span className="subtle"> — “{c.quote}”</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-3">
              <p className="label">Found in public work</p>
              <p className="text-sm subtle">{e.rationale}</p>
              {!compact && e.items.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {e.items.map((item, i) => (
                    <li key={i} className="text-sm">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--accent)] hover:underline"
                      >
                        {item.title}
                      </a>
                      <span className="subtle"> — {item.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
