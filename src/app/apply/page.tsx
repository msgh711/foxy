"use client";

import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { Panel } from "@/components/ui";

const DEMO_CV = `SAM RIVERA — Senior Full-Stack Engineer (synthetic demo profile)
sam.rivera@example.com

SUMMARY
Full-stack engineer with 6 years building product from the browser to the database.

EXPERIENCE
Senior Frontend Engineer, Northwind Labs (2021 - present)
- Led the rebuild of the customer dashboard in React and TypeScript, cutting first
  paint from 4.1s to 1.3s.
- Designed the shared component library and its state management conventions.
- Introduced React Testing Library across the frontend and raised coverage to 78%.

Full-Stack Engineer, Halcyon (2019 - 2021)
- Built and scaled Node.js REST APIs handling 40k requests/minute.
- Owned the PostgreSQL schema and tuned slow queries with composite indexes.
- Containerised every service with Docker and ran the deployment pipeline.
- Ran our production workloads on AWS: ECS, Lambda, RDS and S3.

SKILLS
React, TypeScript, Node.js, Express, GraphQL, PostgreSQL, Redis, Jest,
React Testing Library, Docker, Kubernetes, AWS (ECS, Lambda, RDS, S3), Terraform`;

export default function ApplyPage() {
  const router = useRouter();
  const ensureRole = useMutation(api.roles.ensureDefault);
  const submit = useMutation(api.candidates.submit);

  const [name, setName] = useState("Sam Rivera");
  const [email, setEmail] = useState("sam.rivera@example.com");
  const [githubUrl, setGithubUrl] = useState("https://github.com/gaearon");
  const [cvText, setCvText] = useState(DEMO_CV);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const roleId = await ensureRole({});
      const candidateId = await submit({
        roleId,
        name,
        email,
        githubUrl,
        cvText,
      });
      router.push(`/candidate/${candidateId}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Full-Stack Software Engineer
        </h1>
        <p className="mt-2 text-sm subtle">
          Submit your CV and a link to your public work. Foxy reads both, then
          interviews you about what it finds. Use synthetic data only.
        </p>
      </div>

      <Panel>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="name">
                Full name
              </label>
              <input
                id="name"
                className="field"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                className="field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="github">
              Public work URL (GitHub profile or portfolio)
            </label>
            <input
              id="github"
              className="field"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              required
            />
            <p className="mt-1.5 text-xs subtle">
              Context.dev crawls this URL and extracts repositories and
              technologies as structured evidence.
            </p>
          </div>
          <div>
            <label className="label" htmlFor="cv">
              CV text
            </label>
            <textarea
              id="cv"
              className="field h-64 resize-y font-mono text-xs leading-relaxed"
              value={cvText}
              onChange={(e) => setCvText(e.target.value)}
              required
            />
          </div>
          <div className="flex items-center gap-3">
            <button className="btn-primary" disabled={busy} type="submit">
              {busy ? "Submitting…" : "Submit application"}
            </button>
            <span className="text-xs subtle">
              Analysis takes about a minute — you can watch it happen.
            </span>
          </div>
        </form>
      </Panel>
    </div>
  );
}
