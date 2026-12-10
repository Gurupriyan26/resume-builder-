"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FilePlus2, Search, Trash2, UserPlus } from "lucide-react";
import AppShell from "@/components/AppShell";
import CandidateForm from "@/components/CandidateForm";
import { api } from "@/lib/api";
import {
  CANDIDATE_CATEGORY_LABELS,
  CandidateProfile,
  CandidateSummary,
  EXPERIENCE_LEVELS,
} from "@/lib/types";

function CandidatesContent() {
  const searchParams = useSearchParams();
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewForm, setShowNewForm] = useState(searchParams.get("new") === "1");

  const [search, setSearch] = useState("");
  const [expFilter, setExpFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<CandidateSummary | null>(null);
  const [error, setError] = useState("");

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await api.listCandidates({
        search: search || undefined,
        experience_level: expFilter || undefined,
        target_job_role: roleFilter || undefined,
      });
      setCandidates(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load candidates");
    } finally {
      setLoading(false);
    }
  }, [search, expFilter, roleFilter]);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates]);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setShowNewForm(true);
    }
  }, [searchParams]);

  const handleCreate = async (data: CandidateProfile) => {
    await api.createCandidate(data);
    setShowNewForm(false);
    await loadCandidates();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await api.deleteCandidate(deleteTarget.id);
    setDeleteTarget(null);
    await loadCandidates();
  };

  return (
    <AppShell
      title="Candidate Management"
      subtitle="Manage independent candidate profiles, upload source resumes, and inspect saved versions"
    >
      <div className="space-y-6">
        {/* Top Controls */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by candidate name..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <select
              value={expFilter}
              onChange={(e) => setExpFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm"
            >
              <option value="">All Experience Levels</option>
              {EXPERIENCE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              placeholder="Filter by target job role..."
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold shadow-sm hover:from-indigo-700 hover:to-blue-700 shrink-0"
          >
            <UserPlus className="h-4 w-4" />
            {showNewForm ? "Hide New Candidate Form" : "Add Candidate"}
          </button>
        </div>

        {/* Add Candidate Form */}
        {showNewForm && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4">
              Create New Candidate Profile
            </h2>
            <CandidateForm
              submitLabel="Save Candidate Profile"
              onSubmit={handleCreate}
              onCancel={() => setShowNewForm(false)}
            />
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Candidate List */}
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading candidates...</div>
          ) : candidates.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-600">No candidates found matching your filters.</p>
              <button
                type="button"
                onClick={() => setShowNewForm(true)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
              >
                <UserPlus className="h-4 w-4" /> Add Your First Candidate
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-5">Candidate</th>
                    <th className="py-3.5 px-4">Category &amp; Level</th>
                    <th className="py-3.5 px-4">Target Role</th>
                    <th className="py-3.5 px-4">Versions</th>
                    <th className="py-3.5 px-4">Est. ATS Score</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {candidates.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                            {c.full_name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <Link
                              href={`/candidates/${c.id}`}
                              className="font-semibold text-slate-900 hover:text-indigo-600"
                            >
                              {c.full_name}
                            </Link>
                            <div className="text-xs text-slate-500">
                              {[c.email, c.current_location].filter(Boolean).join(" · ") ||
                                "No contact info"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-semibold text-slate-800">
                          {CANDIDATE_CATEGORY_LABELS[c.candidate_category] || c.candidate_category}
                        </div>
                        <div className="text-xs text-slate-500">{c.experience_level}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-700">
                        {c.target_job_role || "—"}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-700 tabular-nums">
                        {c.resume_count}
                      </td>
                      <td className="py-3.5 px-4">
                        {c.latest_ats_score !== null && c.latest_ats_score !== undefined ? (
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${
                              c.latest_ats_score >= 95
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : c.latest_ats_score >= 75
                                ? "bg-blue-50 text-blue-700 border border-blue-200"
                                : "bg-amber-50 text-amber-800 border border-amber-200"
                            }`}
                          >
                            {c.latest_ats_score}/100
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/builder?candidateId=${c.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                          >
                            <FilePlus2 className="h-3.5 w-3.5" />
                            Build Resume
                          </Link>
                          <Link
                            href={`/candidates/${c.id}`}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Profile
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50"
                            title="Delete candidate"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Delete Candidate Profile?</h3>
            <p className="text-sm text-slate-600 mt-2">
              This will permanently delete <strong>{deleteTarget.full_name}</strong>, all uploaded
              PDF/DOCX files, generated resume versions, and ATS compatibility reports.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-red-600 text-sm font-semibold text-white hover:bg-red-700"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function CandidatesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
      <CandidatesContent />
    </Suspense>
  );
}
