"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, FileText, Trash2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import CandidateForm from "@/components/CandidateForm";
import { api } from "@/lib/api";
import { CandidateDetail, CandidateProfile } from "@/lib/types";

export default function CandidateDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getCandidate(params.id);
      setCandidate(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load candidate");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpdate = async (payload: CandidateProfile) => {
    setSavedNotice("");
    const updated = await api.updateCandidate(params.id, payload);
    setCandidate(updated);
    setSavedNotice("Candidate profile updated.");
  };

  const handleDelete = async () => {
    if (!candidate) return;
    if (!window.confirm(`Delete ${candidate.full_name} and all uploaded files?`)) return;
    await api.deleteCandidate(candidate.id);
    router.push("/candidates");
  };

  return (
    <AppShell
      title={candidate ? candidate.full_name : "Candidate Profile"}
      subtitle="Review extracted information, edit profile, and inspect resume versions & ATS reports"
    >
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/candidates"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Candidates
        </Link>
        {candidate && (
          <div className="flex items-center gap-2">
            <Link
              href={`/builder?candidateId=${candidate.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
            >
              <FileText className="h-3.5 w-3.5" /> Generate New Resume
            </Link>
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading candidate profile...</div>
      ) : error ? (
        <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : candidate ? (
        <div className="space-y-6">
          {savedNotice && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
              {savedNotice}
            </div>
          )}

          {/* Profile Form */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <CandidateForm
              initialData={candidate}
              candidateId={candidate.id}
              submitLabel="Save Profile Changes"
              onSubmit={handleUpdate}
            />
          </div>

          {/* Resume Versions & ATS History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Previous Generated Resumes ({candidate.resume_versions.length})
              </h3>
              {candidate.resume_versions.length === 0 ? (
                <p className="text-xs text-slate-500">No resumes generated yet for this candidate.</p>
              ) : (
                <div className="space-y-2.5">
                  {candidate.resume_versions.map((rv) => {
                    const latestReport = rv.ats_reports?.[0];
                    return (
                      <div
                        key={rv.id}
                        className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {rv.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            v{rv.version_number} · {rv.template_name} · {rv.page_preference}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {latestReport && (
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-semibold">
                              {latestReport.overall_score}/100
                            </span>
                          )}
                          <Link
                            href={`/preview?candidateId=${candidate.id}&versionId=${rv.id}`}
                            className="text-xs font-medium text-blue-600 hover:underline"
                          >
                            Preview
                          </Link>
                          <Link
                            href={`/ats?candidateId=${candidate.id}&versionId=${rv.id}`}
                            className="text-xs font-medium text-slate-600 hover:underline"
                          >
                            ATS
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Uploaded Source Resumes ({candidate.uploaded_resumes.length})
              </h3>
              {candidate.uploaded_resumes.length === 0 ? (
                <p className="text-xs text-slate-500">No PDF or DOCX resumes uploaded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {candidate.uploaded_resumes.map((u) => (
                    <div key={u.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="text-xs font-semibold text-slate-800">
                        {u.filename} ({u.file_type.toUpperCase()})
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-3">
                        {u.extracted_text || "No text extracted."}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
