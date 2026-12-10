"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Copy, RefreshCw } from "lucide-react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import { CandidateDetail, CandidateSummary, NaukriProfile } from "@/lib/types";

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
          {label}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
            copied
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" /> Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" /> Copy
            </>
          )}
        </button>
      </div>
      <div className="text-sm text-slate-800 whitespace-pre-wrap bg-slate-50/90 rounded-xl p-3.5 border border-slate-200/60 leading-relaxed">
        {value || "—"}
      </div>
    </div>
  );
}

function NaukriContent() {
  const searchParams = useSearchParams();
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [candidateId, setCandidateId] = useState(searchParams.get("candidateId") || "");
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [versionId, setVersionId] = useState(searchParams.get("versionId") || "");
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    api.listCandidates().then((list) => {
      setCandidates(list);
      if (!candidateId && list.length > 0) setCandidateId(list[0].id);
    });
  }, [candidateId]);

  useEffect(() => {
    if (!candidateId) return;
    api.getCandidate(candidateId).then((c) => {
      setCandidate(c);
      if (c.resume_versions.length > 0) {
        const req = searchParams.get("versionId");
        setVersionId(
          req && c.resume_versions.some((v) => v.id === req) ? req : c.resume_versions[0].id
        );
      } else {
        setVersionId("");
      }
    });
  }, [candidateId, searchParams]);

  const activeVersion = candidate?.resume_versions.find((v) => v.id === versionId);
  const naukri = activeVersion?.naukri_profile_json as NaukriProfile | undefined;

  const handleRegenerate = async () => {
    if (!activeVersion) return;
    setRegenerating(true);
    try {
      await api.regenerateNaukri(activeVersion.id);
      const refreshed = await api.getCandidate(candidateId);
      setCandidate(refreshed);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <AppShell
      title="Naukri Profile Generator"
      subtitle="Copy-ready Naukri resume headline, summary, skills, employment, projects, and preferences"
    >
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Candidate
              </label>
              <select
                value={candidateId}
                onChange={(e) => setCandidateId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-slate-50/70"
              >
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Resume Version
              </label>
              <select
                value={versionId}
                onChange={(e) => setVersionId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-slate-50/70"
              >
                {candidate?.resume_versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} (v{v.version_number})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeVersion && (
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={regenerating}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${regenerating ? "animate-spin" : ""}`} />
              {regenerating ? "Regenerating..." : "Regenerate Naukri Fields"}
            </button>
          )}
        </div>

        {naukri ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CopyField label="Naukri Resume Headline" value={naukri.resume_headline || ""} />
            <CopyField label="Profile Summary" value={naukri.profile_summary || ""} />
            <CopyField label="Key Skills" value={(naukri.key_skills || []).join(", ")} />
            <CopyField label="IT Skills" value={(naukri.it_skills || []).join(", ")} />
            <CopyField label="Employment Details" value={naukri.employment_details || ""} />
            <CopyField
              label="Project Descriptions"
              value={(naukri.project_descriptions || []).join("\n\n")}
            />
            <CopyField
              label="Preferred Job Roles"
              value={(naukri.preferred_job_roles || []).join(", ")}
            />
            <CopyField
              label="Preferred Locations"
              value={(naukri.preferred_locations || []).join(", ")}
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-sm">
            <p className="text-sm text-slate-600">
              Generate a resume for this candidate first to populate Naukri profile fields.
            </p>
            <Link
              href={candidateId ? `/builder?candidateId=${candidateId}` : "/builder"}
              className="mt-4 inline-flex px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              Go to Resume Builder
            </Link>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function NaukriPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading Naukri Generator...</div>}>
      <NaukriContent />
    </Suspense>
  );
}
