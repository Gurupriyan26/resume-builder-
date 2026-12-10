"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FileCheck,
  FileUp,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import { CANDIDATE_CATEGORY_LABELS, DashboardStats } from "@/lib/types";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .dashboard()
      .then(setStats)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Dashboard Overview"
      subtitle="Multi-candidate ATS resume automation, scoring, and shortlisting hub"
    >
      {loading ? (
        <div className="text-sm text-slate-500">Loading dashboard metrics...</div>
      ) : error ? (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : stats ? (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  Candidates Processed
                </span>
                <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
                {stats.total_candidates_processed}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Independent isolated profiles</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Resumes Generated</span>
                <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <FileCheck className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
                {stats.resumes_generated}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">ATS-formatted saved versions</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Pending Review</span>
                <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
                {stats.resumes_pending_review}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Awaiting review or generation</p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Avg. Est. ATS Score</span>
                <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-3xl font-bold text-slate-900 tabular-nums">
                  {stats.average_compatibility_score}
                </span>
                <span className="text-xs font-semibold text-slate-400">/ 100</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Target 95%+ via AI Coach</p>
            </div>
          </div>

          {/* Quick Workflow Hero */}
          <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-semibold text-blue-200 mb-2">
                <Sparkles className="h-3 w-3" /> Instant ATS Pipeline
              </div>
              <h2 className="text-lg font-bold">
                Convert an existing PDF/DOCX resume to ATS format in one click
              </h2>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                Upload a candidate&apos;s resume directly to auto-extract verified details, generate a
                single-column ATS resume, score it, and get AI Shortlisting Coach ideas to reach 95%+.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <Link
                href="/builder"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 text-xs sm:text-sm font-semibold hover:bg-blue-50 transition-colors"
              >
                <FileUp className="h-4 w-4 text-indigo-600" />
                Upload Resume → ATS Format
              </Link>
              <Link
                href="/candidates?new=1"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 text-white text-xs sm:text-sm font-semibold hover:bg-white/15 transition-colors"
              >
                <UserPlus className="h-4 w-4" />
                Add Candidate Manually
              </Link>
            </div>
          </div>

          {/* Two-column Bottom Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Candidates Needing Improvements */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span className="h-7 w-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  Candidates Needing Improvements
                </h2>
                <Link
                  href="/candidates"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  View all →
                </Link>
              </div>
              {stats.candidates_needing_improvements.length === 0 ? (
                <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  No candidates currently flagged below 75/100.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {stats.candidates_needing_improvements.map((c) => (
                    <div key={c.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                          {c.full_name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/candidates/${c.id}`}
                            className="text-sm font-semibold text-slate-900 hover:text-indigo-600 truncate block"
                          >
                            {c.full_name}
                          </Link>
                          <div className="text-xs text-slate-500 truncate">
                            {c.target_job_role || "Target role not set"} ·{" "}
                            {CANDIDATE_CATEGORY_LABELS[c.candidate_category] || c.candidate_category}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {c.latest_ats_score !== null && c.latest_ats_score !== undefined ? (
                          <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold tabular-nums">
                            {c.latest_ats_score}/100
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                            No score
                          </span>
                        )}
                        <Link
                          href={`/ats?candidateId=${c.id}`}
                          className="p-2 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                          title="Optimize in ATS Analyzer"
                        >
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Candidate Activity */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900 mb-4">
                Recent Candidate Activity
              </h2>
              {stats.recent_activity.length === 0 ? (
                <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  No recent activity yet. Upload a resume or add your first candidate to begin.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {stats.recent_activity.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-indigo-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800">
                            {act.action} —{" "}
                            {act.candidate_id ? (
                              <Link
                                href={`/candidates/${act.candidate_id}`}
                                className="text-indigo-600 hover:underline"
                              >
                                {act.candidate_name}
                              </Link>
                            ) : (
                              <span>{act.candidate_name}</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{act.details}</p>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
                        {act.created_at ? new Date(act.created_at).toLocaleDateString() : ""}
                      </span>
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
