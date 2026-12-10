"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import AppShell from "@/components/AppShell";
import ScoreBreakdown from "@/components/ScoreBreakdown";
import { api } from "@/lib/api";
import { CandidateDetail, CandidateSummary, ResumeVersion } from "@/lib/types";

function AtsContent() {
  const searchParams = useSearchParams();
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [candidateId, setCandidateId] = useState(searchParams.get("candidateId") || "");
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [versionId, setVersionId] = useState(searchParams.get("versionId") || "");
  const [beforeScore, setBeforeScore] = useState<number | null>(null);
  const [improving, setImproving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.listCandidates().then((list) => {
      setCandidates(list);
      if (!candidateId && list.length > 0) {
        setCandidateId(list[0].id);
      }
    });
  }, [candidateId]);

  useEffect(() => {
    if (!candidateId) return;
    api.getCandidate(candidateId).then((c) => {
      setCandidate(c);
      setBeforeScore(null);
      if (c.resume_versions.length > 0) {
        const requested = searchParams.get("versionId");
        const exists = c.resume_versions.some((v) => v.id === requested);
        setVersionId(exists && requested ? requested : c.resume_versions[0].id);
      } else {
        setVersionId("");
      }
    });
  }, [candidateId, searchParams]);

  const activeVersion: ResumeVersion | undefined = candidate?.resume_versions.find(
    (v) => v.id === versionId
  );
  const activeReport = activeVersion?.ats_reports?.[0];

  const handleImprove = async () => {
    if (!activeVersion) return;
    setError("");
    setImproving(true);
    try {
      const res = await api.improveResume(activeVersion.id);
      setBeforeScore(res.before_score);
      const refreshed = await api.getCandidate(candidateId);
      setCandidate(refreshed);
      setVersionId(res.improved_version.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to improve resume");
    } finally {
      setImproving(false);
    }
  };

  return (
    <AppShell
      title="ATS Compatibility Score Analyzer"
      subtitle="Transparent 100-point weighted evaluation and one-click resume improvement"
    >
      <div className="space-y-6">
        {/* Candidate & Version Picker */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Candidate
              </label>
              <select
                value={candidateId}
                onChange={(e) => setCandidateId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Resume Version
              </label>
              <select
                value={versionId}
                onChange={(e) => {
                  setVersionId(e.target.value);
                  setBeforeScore(null);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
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
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleImprove}
                disabled={improving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {improving ? "Improving Resume..." : "Improve My Resume"}
              </button>
              <Link
                href={`/preview?candidateId=${candidateId}&versionId=${activeVersion.id}`}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Preview & Export <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {activeReport ? (
          <ScoreBreakdown report={activeReport} beforeScore={beforeScore} />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">
              No ATS report found for this candidate yet. Generate a resume first.
            </p>
            <Link
              href={candidateId ? `/builder?candidateId=${candidateId}` : "/builder"}
              className="mt-3 inline-flex px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium"
            >
              Go to Resume Builder
            </Link>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function AtsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading ATS Analyzer...</div>}>
      <AtsContent />
    </Suspense>
  );
}
