"use client";

import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import Link from "next/link";
import { use } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import type {
  AnswerEvaluation,
  CandidateIntelligence,
  CompetencyEvidence,
  EvidenceStrength,
  InterviewQuestion,
  ProjectEvidence,
  Recommendation,
  TechnicalAssessment,
  VerificationStatus,
} from "@/lib/intelligence/types";

type Tone = "verified" | "partial" | "review" | "unknown";

const statusTone: Record<VerificationStatus, Tone> = {
  verified: "verified",
  partially_verified: "partial",
  unverified: "unknown",
  needs_human_review: "review",
};

const strengthTone: Record<EvidenceStrength, Tone> = {
  strong: "verified",
  moderate: "partial",
  weak: "unknown",
  none: "unknown",
};

const recommendationLabel: Record<Recommendation, string> = {
  advance: "Advance",
  human_review: "Human review",
  do_not_advance: "Do not advance",
};

function label(value: string) {
  return value.replaceAll("_", " ");
}

function InvestigationSection({ verdictStatus, competency, evidence, rationale }: { verdictStatus: VerificationStatus; competency: string; evidence: ProjectEvidence[]; rationale: string }) {
  return (
    <div className="investigation-section">
      <h2>Trace</h2>
      {evidence.length === 0 ? (
        <p className="trace-empty">No public artefact links this claim to {competency}. Foxy treats this as an open question, not as a false claim — the interview probes it directly.</p>
      ) : (
        <div className="trace">
          {evidence.map((project) => (
            <div className={`trace-node ${strengthTone[project.strength]}`} key={project.id}>
              <div className={`evidence-card ${strengthTone[project.strength] === "verified" ? "verified" : ""}`}>
                <div className="evidence-card-body">
                  <div className="evidence-card-head">
                    <span className={`source-anchor ${strengthTone[project.strength]}`} />
                    <span className="meta">{label(project.source.sourceType)}</span>
                    <span className={`strength strength-${project.strength}`}>{project.strength}</span>
                  </div>
                  <a href={project.url} target="_blank" rel="noreferrer">{project.url}</a>
                  <p>{project.description}</p>
                  {project.signals.length > 0 && <p className="interpretation">{project.signals.join(" · ")}</p>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <h2>Verdict</h2>
      <div className="verdict-block">
        <span className={`status status-${verdictStatus}`}><i className="status-dot" />{label(verdictStatus)}</span>
        <p>{rationale}</p>
      </div>
    </div>
  );
}

function Report({ applicationId }: { applicationId: Id<"applications"> }) {
  const report = useQuery(api.applications.applicationReport, { applicationId });

  if (report === undefined) return <main className="auth-loading">Loading investigation…</main>;
  if (report === null) return <main className="auth-loading">This application no longer exists.</main>;

  const intelligence = report.intelligence as CandidateIntelligence | null;
  const assessment = report.result as TechnicalAssessment | null;
  const questions = report.questions as InterviewQuestion[];
  const answers = report.answers as Array<{ questionId: string; transcript: string; evaluation: AnswerEvaluation; createdAt: number }>;
  const competencyEvidence = new Map<string, CompetencyEvidence>((intelligence?.competencies ?? []).map((item) => [item.competency.id, item]));
  const recommendation: Recommendation | null = assessment?.recommendation ?? null;

  return (
    <main className="recruiter-shell">
      <header>
        <Link className="brand" href="/recruiter"><span className="brand-mark">F</span><span>Foxy</span><span className="brand-mode">Investigation</span></Link>
        <div>
          <span className="meta">{report.applicationId}</span>
          <Link className="text-button" href="/recruiter">Back to pipeline</Link>
        </div>
      </header>

      <div className="report-layout">
        <section className="report-hero">
          <div>
            <span className="role-type">{report.job.title}</span>
            <h1>{report.candidate?.name ?? "Invite pending"}</h1>
            <p>{assessment?.summary ?? `This interview is ${label(report.status)}. The investigation updates live as evidence and answers arrive.`}</p>
            {recommendation && <div className={`recommendation recommendation-${recommendation}`}><span className="status-dot" />{recommendationLabel[recommendation]}</div>}
          </div>
          <div className="overall-score">
            <strong>{assessment ? assessment.overallScore : "—"}</strong>
            <span>Overall score</span>
          </div>
        </section>

        <div className="report-body">
          <div>
            <div className="investigation">
              {(assessment?.competencies ?? []).map((verdict) => {
                const mapped = competencyEvidence.get(verdict.competencyId);
                const claims = mapped?.claims ?? [];
                return (
                  <article className="investigation-card" key={verdict.competencyId}>
                    <header>
                      <div>
                        <h3>{verdict.competencyName}</h3>
                        <span className="meta">{verdict.mustHave ? "Must have" : "Nice to have"} · confidence {Math.round(verdict.confidence * 100)}%</span>
                      </div>
                      <strong>{verdict.score}</strong>
                    </header>
                    <div className="investigation-section">
                      <h2>Claim</h2>
                      {claims.length === 0
                        ? <p className="trace-empty">No explicit claim for this competency in the CV.</p>
                        : claims.map((claim) => <p className="claim-block" key={claim.id}>{claim.statement}</p>)}
                    </div>
                    <InvestigationSection
                      verdictStatus={verdict.status}
                      competency={verdict.competencyName}
                      evidence={mapped?.evidence ?? []}
                      rationale={verdict.rationale}
                    />
                  </article>
                );
              })}
              {!assessment && intelligence && (intelligence.competencies ?? []).map((item) => (
                <article className="investigation-card" key={item.competency.id}>
                  <header>
                    <div>
                      <h3>{item.competency.name}</h3>
                      <span className="meta">Evidence mapped · interview pending</span>
                    </div>
                    <span className={`strength strength-${item.strength}`}>{item.strength}</span>
                  </header>
                  <div className="investigation-section">
                    <h2>Claim</h2>
                    {item.claims.length === 0
                      ? <p className="trace-empty">No explicit claim for this competency in the CV.</p>
                      : item.claims.map((claim) => <p className="claim-block" key={claim.id}>{claim.statement}</p>)}
                  </div>
                  <InvestigationSection verdictStatus={item.status} competency={item.competency.name} evidence={item.evidence} rationale={item.rationale} />
                </article>
              ))}
              {!assessment && !intelligence && <p className="trace-empty">Foxy has not extracted public evidence for this candidate yet.</p>}
            </div>

            {answers.length > 0 && (
              <section className="transcript-section">
                <h2>Transcript</h2>
                {answers.map((answer) => {
                  const question = questions.find((item) => item.id === answer.questionId);
                  const evaluation = answer.evaluation;
                  return (
                    <article className="transcript-turn" key={answer.questionId}>
                      <div className="message message-foxy">
                        <span>F</span>
                        <div>
                          <small>{label(question?.kind ?? "question")}</small>
                          <p>{question?.prompt ?? answer.questionId}</p>
                        </div>
                      </div>
                      <div className="message message-candidate"><p>{answer.transcript}</p></div>
                      <div className="evidence-card">
                        <div className="evidence-card-body">
                          <div className="evidence-card-head">
                            <span className={`source-anchor ${statusTone[evaluation.status]}`} />
                            <span className="meta">Evaluation · score {evaluation.questionScore}</span>
                            <span className={`status status-${evaluation.status}`}>{label(evaluation.status)}</span>
                          </div>
                          <p>{evaluation.rationale}</p>
                          {evaluation.missingSignals.length > 0 && <p className="interpretation">Missing: {evaluation.missingSignals.join(", ")}</p>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            )}
          </div>

          <aside className="report-notes">
            <div>
              <h2>Status</h2>
              <p><span className={`application-status status-${report.status}`} />{label(report.status)}</p>
              {report.error && <p className="auth-error">{report.error}</p>}
              <p className="meta">Updated {new Date(report.updatedAt).toLocaleString()}</p>
            </div>
            {assessment && assessment.strengths.length > 0 && (
              <div>
                <h2>Strengths</h2>
                {assessment.strengths.map((item) => <p key={item}>{item}</p>)}
              </div>
            )}
            {assessment && assessment.risks.length > 0 && (
              <div>
                <h2>Risks</h2>
                {assessment.risks.map((item) => <p key={item}>{item}</p>)}
              </div>
            )}
            {intelligence && (
              <div>
                <h2>Sources analysed</h2>
                {intelligence.webEvidence.analyzedUrls.map((url) => <p key={url}><a className="source-link" href={url} target="_blank" rel="noreferrer">{url}</a></p>)}
                <p className="meta">Provider {intelligence.webEvidence.provider}</p>
              </div>
            )}
            {report.recordings.length > 0 && (
              <div>
                <h2>Proctoring</h2>
                <div className="recording-links">
                  {report.recordings.map((recording) => recording.url ? <a key={recording.type} href={recording.url} target="_blank" rel="noreferrer">{recording.type}</a> : null)}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}

export default function ReportPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = use(params);
  return (
    <>
      <AuthLoading><main className="auth-loading">Connecting to Convex…</main></AuthLoading>
      <Unauthenticated><main className="auth-loading">Sign in to view this investigation.</main></Unauthenticated>
      <Authenticated><Report applicationId={applicationId as Id<"applications">} /></Authenticated>
    </>
  );
}
