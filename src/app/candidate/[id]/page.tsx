"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { EvidenceMap } from "@/components/EvidenceMap";
import { Panel, PipelineProgress, competencyLabel } from "@/components/ui";
import { useListener, useSpeaker } from "@/components/useSpeech";

export default function CandidatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const candidateId = id as Id<"candidates">;
  const data = useQuery(api.candidates.profile, { candidateId });

  if (data === undefined) return <p className="subtle">Loading…</p>;
  if (data === null) return <p className="subtle">Candidate not found.</p>;

  const { candidate, claims, evidence, interview, questions } = data;
  const current = questions.find((q) => q._id === interview?.currentQuestionId);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {candidate.name}
        </h1>
        <p className="mt-1 text-sm subtle">
          {data.role?.title} ·{" "}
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

      <Panel title="Progress">
        <PipelineProgress
          status={candidate.status}
          detail={candidate.statusDetail}
        />
      </Panel>

      {candidate.status === "complete" ? (
        <Panel title="Interview complete">
          <p className="text-sm">
            Thanks — your interview has been scored and sent to the recruiter.
          </p>
          <Link
            href={`/recruiter/${candidate._id}`}
            className="btn-ghost mt-4"
          >
            View the vetting report
          </Link>
        </Panel>
      ) : interview && current ? (
        <InterviewRoom
          key={current._id}
          questionId={current._id}
          questionText={current.text}
          competencyKey={current.competencyKey}
          kind={current.kind}
          groundedIn={current.groundedIn}
          index={questions.filter((q) => q.answered).length + 1}
          total={questions.length}
          started={interview.status === "in_progress"}
          interviewId={interview._id}
        />
      ) : candidate.status === "scoring" ? (
        <Panel title="Scoring">
          <p className="text-sm subtle">
            Combining your answers with the evidence map to produce the report…
          </p>
        </Panel>
      ) : (
        <Panel title="Analysing your public work">
          <p className="text-sm subtle">
            Context.dev is reading {candidate.githubUrl} and turning it into
            structured evidence. Your interview questions will be written from
            what it finds.
          </p>
        </Panel>
      )}

      <Panel title="Your evidence map">
        <EvidenceMap claims={claims} evidence={evidence} />
      </Panel>
    </div>
  );
}

function InterviewRoom({
  questionId,
  questionText,
  competencyKey,
  kind,
  groundedIn,
  index,
  total,
  started,
  interviewId,
}: {
  questionId: Id<"questions">;
  questionText: string;
  competencyKey: string;
  kind: "primary" | "followup";
  groundedIn: string;
  index: number;
  total: number;
  started: boolean;
  interviewId: Id<"interviews">;
}) {
  const startInterview = useMutation(api.interview.start);
  const submitAnswer = useAction(api.interview.answer);
  const speaker = useSpeaker();
  const listener = useListener();
  const [submitting, setSubmitting] = useState(false);
  const [usedVoice, setUsedVoice] = useState(false);
  const spokenFor = useRef<string | null>(null);

  useEffect(() => {
    if (!started) return;
    if (spokenFor.current === questionId) return;
    spokenFor.current = questionId;
    void speaker.speak(questionText);
  }, [started, questionId, questionText, speaker]);

  async function onSubmit() {
    const transcript = listener.transcript.trim();
    if (!transcript) return;
    listener.stop();
    speaker.stop();
    setSubmitting(true);
    try {
      await submitAnswer({
        questionId,
        transcript,
        inputMode: usedVoice ? "voice" : "text",
      });
      listener.reset();
    } finally {
      setSubmitting(false);
    }
  }

  if (!started) {
    return (
      <Panel title="Interview ready">
        <p className="text-sm subtle">
          {total} questions, written from your own claims and repositories. The
          interviewer speaks each question out loud; answer by voice or by
          typing. Expect one or two follow-ups.
        </p>
        <button
          className="btn-primary mt-4"
          onClick={() => void startInterview({ interviewId })}
        >
          Start interview
        </button>
      </Panel>
    );
  }

  return (
    <Panel
      title={`Question ${index} of ${total}`}
      right={
        <span className="rounded-md border border-[var(--line)] px-2 py-0.5 text-[11px] subtle">
          {competencyLabel(competencyKey)}
          {kind === "followup" && " · follow-up"}
        </span>
      }
    >
      <div className="rounded-lg border border-[var(--line)] bg-[var(--panel-2)] p-4">
        <div className="flex items-start gap-3">
          <span
            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${speaker.speaking ? "animate-pulse bg-[var(--accent)]" : "bg-[var(--line)]"}`}
          />
          <p className="text-[15px] leading-relaxed">{questionText}</p>
        </div>
        <p className="mt-3 text-xs subtle">Grounded in: {groundedIn}</p>
        <button
          className="btn-ghost mt-3 !px-2 !py-1 text-xs"
          onClick={() => void speaker.speak(questionText)}
        >
          Replay question
        </button>
      </div>

      <div className="mt-4">
        <div className="mb-2 flex items-center gap-2">
          <button
            className={listener.listening ? "btn-ghost" : "btn-primary"}
            onClick={() => {
              if (listener.listening) {
                listener.stop();
              } else {
                setUsedVoice(true);
                speaker.stop();
                listener.start();
              }
            }}
            disabled={!listener.supported}
          >
            <span
              className={`h-2 w-2 rounded-full ${listener.listening ? "animate-pulse bg-rose-400" : "bg-current"}`}
            />
            {listener.listening ? "Stop recording" : "Answer by voice"}
          </button>
          <button
            className="btn-primary"
            onClick={() => void onSubmit()}
            disabled={submitting || listener.transcript.trim().length === 0}
          >
            {submitting ? "Scoring…" : "Submit answer"}
          </button>
        </div>

        <textarea
          className="field h-36 resize-y text-sm leading-relaxed"
          placeholder={
            listener.supported
              ? "Your spoken answer appears here — you can edit it, or just type instead."
              : "This browser has no speech recognition. Type your answer."
          }
          value={listener.transcript}
          onChange={(e) => listener.setTranscript(e.target.value)}
        />
        {listener.error && (
          <p className="mt-2 text-xs text-amber-300">{listener.error}</p>
        )}
      </div>
    </Panel>
  );
}
