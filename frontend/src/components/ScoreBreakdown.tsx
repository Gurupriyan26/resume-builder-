"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Info, Sparkles } from "lucide-react";
import { AtsReport } from "@/lib/types";

export default function ScoreBreakdown({
  report,
  beforeScore,
}: {
  report: AtsReport;
  beforeScore?: number | null;
}) {
  const scoreColor =
    report.overall_score >= 80
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : report.overall_score >= 60
      ? "text-amber-700 bg-amber-50 border-amber-200"
      : "text-red-700 bg-red-50 border-red-200";

  return (
    <div className="space-y-6">
      {/* Top Score & Disclaimer */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 uppercase tracking-wider">
              <Info className="h-3.5 w-3.5 text-blue-600" />
              Estimated ATS Compatibility Score
            </span>
            <div className="mt-2 flex items-baseline gap-3">
              <span className={`text-4xl font-bold px-3 py-1 rounded-xl border ${scoreColor}`}>
                {report.overall_score}/100
              </span>
              {beforeScore !== undefined && beforeScore !== null && (
                <div className="text-sm font-medium text-slate-700">
                  Before: <span className="text-slate-500">{beforeScore}</span> → After:{" "}
                  <span className="text-emerald-700 font-semibold">{report.overall_score}</span>{" "}
                  <span className="text-xs text-emerald-700">
                    ({report.overall_score - beforeScore >= 0 ? "+" : ""}
                    {report.overall_score - beforeScore} pts)
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="max-w-md rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
            {report.disclaimer}
          </div>
        </div>

        {/* Weighted Breakdown */}
        <div className="mt-6 space-y-4">
          {Object.entries(report.category_scores || {}).map(([key, item]) => {
            const pct = item.max_score > 0 ? Math.round((item.score / item.max_score) * 100) : 0;
            return (
              <div key={key}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="font-medium text-slate-800">{item.label}</span>
                  <span className="font-semibold text-slate-900">
                    {item.score} / {item.max_score} pts
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1">{item.explanation}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Keywords & Unhighlighted Skills */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-700 mb-2 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> Matching Keywords
          </h4>
          {report.matching_keywords.length === 0 ? (
            <p className="text-xs text-slate-500">No job-description keywords matched yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {report.matching_keywords.map((kw) => (
                <span
                  key={kw}
                  className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-red-700 mb-2 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" /> Missing Keywords
          </h4>
          {report.missing_keywords.length === 0 ? (
            <p className="text-xs text-slate-500">No missing JD keywords detected.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {report.missing_keywords.map((kw) => (
                <span
                  key={kw}
                  className="px-2 py-0.5 rounded-md bg-red-50 text-red-800 border border-red-200 text-xs"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-700 mb-2">
            Verified Skills Not Highlighted
          </h4>
          {report.unhighlighted_skills.length === 0 ? (
            <p className="text-xs text-slate-500">All verified technical skills are highlighted.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {report.unhighlighted_skills.map((sk) => (
                <span
                  key={sk}
                  className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-xs"
                >
                  {sk}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* What Should Be Improved? */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-5">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
          <Sparkles className="h-4 w-4 text-blue-600" />
          What Should Be Improved?
        </h3>
        <ul className="space-y-2 text-sm text-slate-700 list-disc list-inside">
          {report.what_should_be_improved.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>

        {(report.formatting_issues.length > 0 ||
          report.missing_sections.length > 0 ||
          report.experience_improvements.length > 0) && (
          <div className="mt-4 pt-4 border-t border-blue-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="font-semibold text-slate-800 mb-1">Formatting Issues</div>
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
            <div>
              <div className="font-semibold text-slate-800 mb-1">Missing Resume Sections</div>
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
            <div>
              <div className="font-semibold text-slate-800 mb-1">Experience Description Tips</div>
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
