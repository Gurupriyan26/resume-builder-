"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FileCheck,
  FileText,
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
      subtitle="Personal multi-candidate resume creation, ATS scoring, and review pipeline"
    >
      {loading ? (
        <div className="text-sm text-slate-500">Loading dashboard metrics...</div>
      ) : error ? (
        <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : stats ? (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Total Candidates Processed
                </span>
                <Users className="h-4 w-4 text-blue-600" />
              </div>
              <div className="mt-2 text-3xl font-bold text-slate-900">
                {stats.total_candidates_processed}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Resumes Generated</span>
                <FileCheck className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-3xl font-bold text-slate-900">
                {stats.resumes_generated}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Resumes Pending Review
                </span>
                <Clock className="h-4 w-4 text-amber-600" />
              </div>
              <div className="mt-2 text-3xl font-bold text-slate-900">
                {stats.resumes_pending_review}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Avg. Estimated ATS Score
                </span>
                <TrendingUp className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="mt-2 text-3xl font-bold text-slate-900">
                {stats.average_compatibility_score}
                <span className="text-sm font-normal text-slate-500">/100</span>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Start Candidate Workflow</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add candidate details or upload a PDF/DOCX resume, paste a target job description, and generate an ATS-checked resume.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/candidates?new=1"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs sm:text-sm font-medium hover:bg-blue-700"
              >
                <UserPlus className="h-4 w-4" />
                Create Candidate Profile
              </Link>
              <Link
                href="/builder"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs sm:text-sm font-medium hover:bg-slate-50"
              >
                <FileText className="h-4 w-4" />
                Open Resume Builder
              </Link>
            </div>
          </div>

          {/* Two-column Bottom Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Candidates Needing Improvements */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  Candidates Needing Improvements
                </h2>
                <Link href="/candidates" className="text-xs font-medium text-blue-600 hover:underline">
                  View all
                </Link>
              </div>
              {stats.candidates_needing_improvements.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No candidates flagged for improvements yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {stats.candidates_needing_improvements.map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/candidates/${c.id}`}
                          className="text-sm font-medium text-slate-900 hover:text-blue-600 truncate block"
                        >
                          {c.full_name}
                        </Link>
                        <div className="text-xs text-slate-500 truncate">
                          {c.target_job_role || "Target role not set"} ·{" "}
                          {CANDIDATE_CATEGORY_LABELS[c.candidate_category] || c.candidate_category}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {c.latest_ats_score !== null && c.latest_ats_score !== undefined ? (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                            {c.latest_ats_score}/100
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs">
                            No score
                          </span>
                        )}
                        <Link
                          href={`/ats?candidateId=${c.id}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Review ATS improvements"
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
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">
                Recent Candidate Activity
              </h2>
              {stats.recent_activity.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No recent activity yet. Add your first candidate to get started.
                </p>
              ) : (
                <div className="space-y-3">
                  {stats.recent_activity.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5 last:border-0"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800">
                          {act.action} —{" "}
                          {act.candidate_id ? (
                            <Link
                              href={`/candidates/${act.candidate_id}`}
                              className="text-blue-600 hover:underline"
                            >
                              {act.candidate_name}
                            </Link>
                          ) : (
                            <span>{act.candidate_name}</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{act.details}</p>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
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
