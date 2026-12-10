"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bot,
  Check,
  Lightbulb,
  Send,
  Sparkles,
  Target,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import ScoreBreakdown from "@/components/ScoreBreakdown";
import { api } from "@/lib/api";
import {
  CandidateDetail,
  CandidateSummary,
  ResumeVersion,
  ShortlistingCoachResponse,
} from "@/lib/types";

function AtsContent() {
  const searchParams = useSearchParams();
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [candidateId, setCandidateId] = useState(searchParams.get("candidateId") || "");
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [versionId, setVersionId] = useState(searchParams.get("versionId") || "");
  const [beforeScore, setBeforeScore] = useState<number | null>(null);

  const [customInstruction, setCustomInstruction] = useState("");
  const [jdOverride, setJdOverride] = useState("");
  const [selectedSkillsToConfirm, setSelectedSkillsToConfirm] = useState<string[]>([]);
  const [confirmingSkills, setConfirmingSkills] = useState(false);

  const [coachQuestion, setCoachQuestion] = useState("");
  const [coachData, setCoachData] = useState<ShortlistingCoachResponse | null>(null);
  const [coaching, setCoaching] = useState(false);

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
      setCoachData(null);
      setSelectedSkillsToConfirm([]);
      if (c.resume_versions.length > 0) {
        const requested = searchParams.get("versionId");
        const target =
          (requested && c.resume_versions.find((v) => v.id === requested)) ||
          c.resume_versions[0];
        setVersionId(target.id);
        setJdOverride(target.job_description || "");
      } else {
        setVersionId("");
        setJdOverride("");
      }
    });
  }, [candidateId, searchParams]);

  const activeVersion: ResumeVersion | undefined = candidate?.resume_versions.find(
    (v) => v.id === versionId
  );
  const activeReport = activeVersion?.ats_reports?.[0];

  const handleImprove = async (instructionOverride?: string) => {
    if (!activeVersion) return;
    setError("");
    setImproving(true);
    try {
      const res = await api.improveResume(activeVersion.id, {
        job_description: jdOverride !== activeVersion.job_description ? jdOverride : undefined,
        custom_instruction:
          instructionOverride !== undefined ? instructionOverride : customInstruction,
      });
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

  const handleConfirmSkillsAndOptimize = async () => {
    if (!candidateId || selectedSkillsToConfirm.length === 0 || !activeVersion) return;
    setError("");
    setConfirmingSkills(true);
    try {
      await api.confirmSkills(candidateId, selectedSkillsToConfirm);
      setSelectedSkillsToConfirm([]);
      await handleImprove();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to confirm skills");
    } finally {
      setConfirmingSkills(false);
    }
  };

  const handleAskCoach = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeVersion) return;
    setError("");
    setCoaching(true);
    try {
      const res = await api.coachResume(activeVersion.id, {
        question: coachQuestion,
        job_description: jdOverride,
        target_job_role: activeVersion.target_job_role,
      });
      setCoachData(res.coach);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get AI shortlisting ideas");
    } finally {
      setCoaching(false);
    }
  };

  return (
    <AppShell
      title="ATS Compatibility Score Analyzer & 95%+ Shortlisting Coach"
      subtitle="Transparent 100-point rubric, AI shortlisting ideas, and one-click optimization toward 95%+"
    >
      <div className="space-y-6">
        {/* Candidate & Version Picker */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Candidate</label>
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
                  const nextId = e.target.value;
                  setVersionId(nextId);
                  setBeforeScore(null);
                  setCoachData(null);
                  const found = candidate?.resume_versions.find((v) => v.id === nextId);
                  setJdOverride(found?.job_description || "");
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
                onClick={() => handleImprove()}
                disabled={improving}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs sm:text-sm font-semibold shadow-sm hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {improving ? "Optimizing Resume..." : "Improve My Resume (Target 95%+)"}
              </button>
              <Link
                href={`/preview?candidateId=${candidateId}&versionId=${activeVersion.id}`}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Preview &amp; Export <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {activeReport && activeVersion ? (
          <>
            {/* 95%+ Target Readiness + Quick Confirm Missing Keywords */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-blue-600" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      95%+ Shortlist Readiness Target
                    </h2>
                    <p className="text-xs text-slate-500">
                      {activeReport.overall_score >= 95
                        ? "Target achieved! Your Estimated ATS Score is 95%+."
                        : `${95 - activeReport.overall_score} more point(s) needed to reach 95%. Confirm genuine missing skills below or apply AI Coach instructions.`}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    activeReport.overall_score >= 95
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {activeReport.overall_score >= 95
                    ? "95%+ Target Reached"
                    : `${activeReport.overall_score} / 95 Target`}
                </span>
              </div>

              {activeReport.missing_keywords.length > 0 && (
                <div className="rounded-lg bg-amber-50/70 border border-amber-200 p-3 space-y-2">
                  <div className="text-xs font-semibold text-amber-900">
                    Missing JD Keywords — Confirm ONLY if the candidate genuinely has these skills:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeReport.missing_keywords.map((kw) => {
                      const selected = selectedSkillsToConfirm.includes(kw);
                      return (
                        <button
                          key={kw}
                          type="button"
                          onClick={() =>
                            setSelectedSkillsToConfirm((prev) =>
                              selected ? prev.filter((k) => k !== kw) : [...prev, kw]
                            )
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                            selected
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-white text-slate-700 border-slate-300 hover:border-blue-400"
                          }`}
                        >
                          {selected && <Check className="h-3 w-3" />}
                          {kw}
                        </button>
                      );
                    })}
                  </div>
                  {selectedSkillsToConfirm.length > 0 && (
                    <button
                      type="button"
                      onClick={handleConfirmSkillsAndOptimize}
                      disabled={confirmingSkills || improving}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {confirmingSkills
                        ? "Confirming & Optimizing..."
                        : `Confirm ${selectedSkillsToConfirm.length} Skill(s) & Re-Optimize Resume`}
                    </button>
                  )}
                </div>
              )}

              {/* Optional JD + Custom AI Instruction */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Job Description (optional — update &amp; re-optimize anytime)
                  </label>
                  <textarea
                    rows={2}
                    value={jdOverride}
                    onChange={(e) => setJdOverride(e.target.value)}
                    placeholder="Paste target job description here..."
                    className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Custom AI Optimization Instruction (applied when you click Improve My Resume)
                  </label>
                  <textarea
                    rows={2}
                    value={customInstruction}
                    onChange={(e) => setCustomInstruction(e.target.value)}
                    placeholder="e.g., Sharpen headline for backend API roles and emphasize FastAPI project architecture"
                    className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* AI Shortlisting Coach (LLM Ideas) */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Bot className="h-4 w-4 text-indigo-600" />
                    AI Shortlisting Coach (LLM Ideas to Get Shortlisted &amp; Hit 95%+)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Get tailored ideas, 95%+ score gap advice, and truthful bullet rewrites from your configured AI model.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAskCoach()}
                  disabled={coaching}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-60 shrink-0"
                >
                  <Lightbulb className="h-4 w-4" />
                  {coaching ? "Thinking..." : "Get AI Shortlisting Ideas"}
                </button>
              </div>

              <form onSubmit={handleAskCoach} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={coachQuestion}
                  onChange={(e) => setCoachQuestion(e.target.value)}
                  placeholder="Ask AI anything (e.g., 'What changes will get this resume shortlisted for Python backend roles?')"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={coaching}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-indigo-300 bg-white text-indigo-700 text-xs font-medium hover:bg-indigo-50 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  Ask AI Coach
                </button>
              </form>

              {coachData && (
                <div className="space-y-4 pt-2">
                  {coachData.custom_answer && (
                    <div className="rounded-lg bg-white border border-indigo-200 p-3 text-sm text-slate-800">
                      <div className="text-xs font-semibold text-indigo-700 mb-1">AI Answer</div>
                      {coachData.custom_answer}
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="rounded-lg bg-white border border-slate-200 p-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-700 mb-2">
                        Shortlisting Ideas
                      </h3>
                      <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700">
                        {coachData.shortlisting_ideas.map((idea, i) => (
                          <li key={i}>{idea}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-lg bg-white border border-slate-200 p-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-700 mb-2">
                        Changes to Reach 95%+
                      </h3>
                      <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700">
                        {coachData.changes_to_reach_95.map((chg, i) => (
                          <li key={i}>{chg}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-lg bg-white border border-slate-200 p-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">
                        Suggested Truthful Bullet Rewrites
                      </h3>
                      <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700">
                        {coachData.suggested_bullet_rewrites.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                      {coachData.suggested_bullet_rewrites.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleImprove(
                              `Incorporate these framing ideas truthfully: ${coachData.shortlisting_ideas.join(" ")}`
                            )
                          }
                          disabled={improving}
                          className="mt-3 w-full px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-60"
                        >
                          {improving ? "Applying..." : "Apply AI Ideas & Re-Optimize Resume"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <ScoreBreakdown report={activeReport} beforeScore={beforeScore} />
          </>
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
