"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Info, Sparkles, TrendingUp } from "lucide-react";
import { AtsReport } from "@/lib/types";

export default function ScoreBreakdown({
  report,
  beforeScore,
}: {
  report: AtsReport;
  beforeScore?: number | null;
}) {
  const score = report.overall_score;
  const strokeColor =
    score >= 85 ? "#059669" : score >= 65 ? "#d97706" : "#dc2626";
  const badgeClasses =
    score >= 85
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : score >= 65
      ? "text-amber-700 bg-amber-50 border-amber-200"
      : "text-red-700 bg-red-50 border-red-200";

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div className="space-y-6">
      {/* Top Score Ring & Breakdown */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-5">
            <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">{score}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  / 100
                </span>
              </div>
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                <Info className="h-3.5 w-3.5" />
                Estimated ATS Compatibility Score
              </span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <span className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badgeClasses}`}>
                  {score >= 95
                    ? "Shortlist Ready (95%+)"
                    : score >= 80
                    ? "Strong Match"
                    : score >= 60
                    ? "Needs Refinement"
                    : "Low Alignment"}
                </span>
                {beforeScore !== undefined && beforeScore !== null && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-700">
                    <TrendingUp className="h-3.5 w-3.5" />
                    {beforeScore} → {score} ({score - beforeScore >= 0 ? "+" : ""}
                    {score - beforeScore} pts)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-2 max-w-md">{report.disclaimer}</p>
            </div>
          </div>
        </div>

        {/* Weighted Category Bars */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
          {Object.entries(report.category_scores || {}).map(([key, item]) => {
            const pct = item.max_score > 0 ? Math.round((item.score / item.max_score) * 100) : 0;
            const barColor =
              pct >= 85 ? "bg-emerald-500" : pct >= 60 ? "bg-indigo-600" : "bg-amber-500";
            return (
              <div
                key={key}
                className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-4"
              >
                <div className="flex items-center justify-between text-xs font-semibold mb-2">
                  <span className="text-slate-800">{item.label}</span>
                  <span className="text-slate-900 tabular-nums">
                    {item.score} / {item.max_score} pts
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                  {item.explanation}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Keywords & Unhighlighted Skills */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> Matching Keywords ({report.matching_keywords.length})
          </h4>
          {report.matching_keywords.length === 0 ? (
            <p className="text-xs text-slate-500">No job-description keywords matched yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {report.matching_keywords.map((kw) => (
                <span
                  key={kw}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-xs font-medium"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <h4 className="text-xs font-bold uppercase tracking-wider text-red-700 mb-3 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" /> Missing Keywords ({report.missing_keywords.length})
          </h4>
          {report.missing_keywords.length === 0 ? (
            <p className="text-xs text-slate-500">No missing JD keywords detected.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {report.missing_keywords.map((kw) => (
                <span
                  key={kw}
                  className="px-2.5 py-1 rounded-lg bg-red-50 text-red-800 border border-red-200/80 text-xs font-medium"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-3">
            Verified Skills Not Highlighted ({report.unhighlighted_skills.length})
          </h4>
          {report.unhighlighted_skills.length === 0 ? (
            <p className="text-xs text-slate-500">All verified technical skills are highlighted.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {report.unhighlighted_skills.map((sk) => (
                <span
                  key={sk}
                  className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-medium"
                >
                  {sk}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* What Should Be Improved? */}
      <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/50 to-blue-50/40 p-6">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <Sparkles className="h-4 w-4 text-indigo-600" />
          What Should Be Improved?
        </h3>
        <ul className="space-y-2 text-xs sm:text-sm text-slate-700 list-disc list-inside">
          {report.what_should_be_improved.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>

        {(report.formatting_issues.length > 0 ||
          report.missing_sections.length > 0 ||
          report.experience_improvements.length > 0) && (
          <div className="mt-5 pt-4 border-t border-indigo-200/60 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-xl bg-white/80 p-3.5 border border-slate-200/70">
              <div className="font-bold text-slate-800 mb-1.5">Formatting Issues</div>
              {report.formatting_issues.length === 0 ? (
                <p className="text-slate-500">None detected</p>
              ) : (
                <ul className="list-disc list-inside text-slate-600 space-y-1">
                  {report.formatting_issues.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl bg-white/80 p-3.5 border border-slate-200/70">
              <div className="font-bold text-slate-800 mb-1.5">Missing Resume Sections</div>
              {report.missing_sections.length === 0 ? (
                <p className="text-slate-500">All standard sections present</p>
              ) : (
                <ul className="list-disc list-inside text-slate-600 space-y-1">
                  {report.missing_sections.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl bg-white/80 p-3.5 border border-slate-200/70">
              <div className="font-bold text-slate-800 mb-1.5">Experience Description Tips</div>
              {report.experience_improvements.length === 0 ? (
                <p className="text-slate-500">Action-oriented bullets look strong</p>
              ) : (
                <ul className="list-disc list-inside text-slate-600 space-y-1">
                  {report.experience_improvements.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
