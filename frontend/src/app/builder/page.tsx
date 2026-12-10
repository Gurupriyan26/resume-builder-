"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, CheckCircle2, FileUp, SearchCheck, Sparkles, UserCheck } from "lucide-react";
import AppShell from "@/components/AppShell";
import { api } from "@/lib/api";
import {
  CANDIDATE_CATEGORY_LABELS,
  CandidateDetail,
  CandidateSummary,
  JobDescriptionAnalysis,
  PagePreference,
  TemplateName,
} from "@/lib/types";

function BuilderContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialCandidateId = searchParams.get("candidateId") || "";

  const [mode, setMode] = useState<"upload" | "saved">(initialCandidateId ? "saved" : "upload");
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [selectedId, setSelectedId] = useState(initialCandidateId);
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [templateName, setTemplateName] = useState<TemplateName>("classic_ats");
  const [pagePref, setPagePref] = useState<PagePreference>("one_page");
  const [title, setTitle] = useState("");

  const [jdAnalysis, setJdAnalysis] = useState<JobDescriptionAnalysis | null>(null);
  const [selectedMissingSkills, setSelectedMissingSkills] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.listCandidates().then((list) => {
      setCandidates(list);
      if (!selectedId && list.length > 0) {
        setSelectedId(list[0].id);
      }
    });
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId || mode !== "saved") return;
    api.getCandidate(selectedId).then((c) => {
      setCandidate(c);
      setTargetRole(c.target_job_role || "");
      setJdAnalysis(null);
      setSelectedMissingSkills([]);
    });
  }, [selectedId, mode]);

  const handleQuickConvert = async () => {
    if (!uploadFile) {
      setError("Please select a PDF or DOCX resume file first.");
      return;
    }
    setError("");
    setGenerating(true);
    try {
      const res = await api.uploadAndGenerate({
        file: uploadFile,
        target_job_role: targetRole,
        job_description: jobDescription,
        template_name: templateName,
        page_preference: pagePref,
      });
      router.push(`/preview?candidateId=${res.candidate_id}&versionId=${res.resume_version.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to convert resume");
    } finally {
      setGenerating(false);
    }
  };

  const handleAnalyzeJd = async () => {
    if (!selectedId || !jobDescription.trim()) {
      setError("Please select a candidate and paste a target job description first.");
      return;
    }
    setError("");
    setAnalyzing(true);
    try {
      const res = await api.analyzeJd({
        candidate_id: selectedId,
        target_job_role: targetRole,
        job_description: jobDescription,
      });
      setJdAnalysis(res.jd_analysis);
      setSelectedMissingSkills([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "JD analysis failed");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmSkills = async () => {
    if (!selectedId || selectedMissingSkills.length === 0) return;
    setConfirming(true);
    try {
      const updated = await api.confirmSkills(selectedId, selectedMissingSkills);
      setCandidate(updated);
      setSelectedMissingSkills([]);
      if (jobDescription.trim()) {
        const res = await api.analyzeJd({
          candidate_id: selectedId,
          target_job_role: targetRole,
          job_description: jobDescription,
        });
        setJdAnalysis(res.jd_analysis);
      }
    } finally {
      setConfirming(false);
    }
  };

  const handleGenerateFromSaved = async () => {
    if (!selectedId) return;
    setError("");
    setGenerating(true);
    try {
      const res = await api.generateResume({
        candidate_id: selectedId,
        target_job_role: targetRole,
        job_description: jobDescription,
        template_name: templateName,
        page_preference: pagePref,
        title,
      });
      router.push(`/preview?candidateId=${selectedId}&versionId=${res.resume_version.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resume generation failed");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <AppShell
      title="AI Resume Builder"
      subtitle="Upload an existing resume for instant ATS formatting, or build from a saved candidate profile"
    >
      <div className="space-y-6">
        {/* Mode Switcher */}
        <div className="inline-flex rounded-2xl border border-slate-200/80 bg-white p-1.5 gap-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => {
              setMode("upload");
              setError("");
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              mode === "upload"
                ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <FileUp className="h-4 w-4" />
            Upload Resume → Instant ATS Resume
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("saved");
              setError("");
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              mode === "saved"
                ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <UserCheck className="h-4 w-4" />
            Build from Saved Candidate ({candidates.length})
          </button>
        </div>

        {mode === "upload" ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Upload Existing Resume (PDF or DOCX) → Get ATS Format Resume Immediately
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                No manual form required first. Upload the candidate&apos;s PDF/DOCX resume and we will
                extract the details automatically, format it into a clean single-column ATS resume,
                calculate the Estimated ATS Score, and open the preview &amp; PDF/DOCX download page.
              </p>
            </div>

            <label className="block rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/40 p-6 text-center cursor-pointer hover:bg-blue-50/70 transition-colors">
              <FileUp className="h-7 w-7 text-blue-600 mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-900">
                {uploadFile ? uploadFile.name : "Click to choose a PDF or DOCX resume"}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {uploadFile
                  ? `${Math.round(uploadFile.size / 1024)} KB selected`
                  : "Supports .pdf and .docx files"}
              </div>
              <input
                type="file"
                accept=".pdf,.docx"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Job Role (optional)
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g., Backend Python Developer"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ATS Template
                </label>
                <select
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value as TemplateName)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="classic_ats">Classic ATS (Single-Column)</option>
                  <option value="modern_minimal">Modern Minimal ATS</option>
                  <option value="executive_single">Executive Single-Column</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Page Format
                </label>
                <select
                  value={pagePref}
                  onChange={(e) => setPagePref(e.target.value as PagePreference)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="one_page">1-Page Resume</option>
                  <option value="two_page">2-Page Resume</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target Job Description (optional — paste for keyword matching &amp; ATS scoring)
              </label>
              <textarea
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Optional: paste the job description here to match keywords and score against it..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleQuickConvert}
                disabled={generating || !uploadFile}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-sm font-semibold shadow-sm hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {generating
                  ? "Extracting & Generating ATS Resume..."
                  : "Convert Resume to ATS Format"}
              </button>
            </div>
          </div>
        ) : candidates.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">
              No saved candidates yet. Use &quot;Upload Resume → Instant ATS Resume&quot; above, or
              create a candidate profile manually.
            </p>
            <Link
              href="/candidates?new=1"
              className="mt-3 inline-flex px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium"
            >
              + Create Candidate Profile
            </Link>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">
                1. Candidate Selection &amp; Resume Format
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select Candidate
                  </label>
                  <select
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    {candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} ({CANDIDATE_CATEGORY_LABELS[c.candidate_category]})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Job Role
                  </label>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g., Backend Python Developer"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ATS Template
                  </label>
                  <select
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value as TemplateName)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="classic_ats">Classic ATS (Single-Column)</option>
                    <option value="modern_minimal">Modern Minimal ATS</option>
                    <option value="executive_single">Executive Single-Column</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Page Length
                  </label>
                  <select
                    value={pagePref}
                    onChange={(e) => setPagePref(e.target.value as PagePreference)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="one_page">1-Page Resume</option>
                    <option value="two_page">2-Page Resume</option>
                  </select>
                </div>
              </div>

              {candidate && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong>Verified Skills:</strong>{" "}
                    {candidate.technical_skills.length > 0
                      ? candidate.technical_skills.join(", ")
                      : "None listed yet"}
                  </div>
                  <Link
                    href={`/candidates/${candidate.id}`}
                    className="text-blue-600 font-medium hover:underline"
                  >
                    Edit Candidate Profile
                  </Link>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    2. Target Job Description &amp; Skill Matching
                  </h2>
                  <p className="text-xs text-slate-500">
                    Missing skills are never added automatically unless the candidate confirms having them.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAnalyzeJd}
                  disabled={analyzing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-blue-300 bg-blue-50 text-blue-700 text-xs font-medium hover:bg-blue-100 disabled:opacity-60"
                >
                  <SearchCheck className="h-4 w-4" />
                  {analyzing ? "Analyzing JD..." : "Analyze Job Description"}
                </button>
              </div>

              <textarea
                rows={6}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the complete target job description here (optional)..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm"
              />

              {jdAnalysis && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
                  <div className="text-xs text-slate-700">
                    <strong>Experience Requirements:</strong> {jdAnalysis.experience_requirements}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs font-semibold text-emerald-700 mb-1.5 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Matching Verified Skills
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {jdAnalysis.matching_skills.length === 0 ? (
                          <span className="text-xs text-slate-500">No direct matches detected</span>
                        ) : (
                          jdAnalysis.matching_skills.map((s) => (
                            <span
                              key={s}
                              className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs"
                            >
                              {s}
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-amber-800 mb-1.5">
                        Missing Skills (Confirm Only If Candidate Actually Has Them)
                      </div>
                      {jdAnalysis.missing_skills.length === 0 ? (
                        <span className="text-xs text-slate-500">No missing skills detected</span>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {jdAnalysis.missing_skills.map((s) => {
                              const checked = selectedMissingSkills.includes(s);
                              return (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() =>
                                    setSelectedMissingSkills((prev) =>
                                      checked ? prev.filter((x) => x !== s) : [...prev, s]
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border transition-colors ${
                                    checked
                                      ? "bg-blue-600 text-white border-blue-600"
                                      : "bg-white text-slate-700 border-slate-300 hover:border-blue-400"
                                  }`}
                                >
                                  {checked && <Check className="h-3 w-3" />}
                                  {s}
                                </button>
                              );
                            })}
                          </div>
                          {selectedMissingSkills.length > 0 && (
                            <button
                              type="button"
                              onClick={handleConfirmSkills}
                              disabled={confirming}
                              className="px-3 py-1 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                            >
                              {confirming
                                ? "Adding..."
                                : `Confirm & Add ${selectedMissingSkills.length} Verified Skill(s)`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end pt-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Resume Version Title (optional)
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Python Backend - Acme Corp"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleGenerateFromSaved}
                    disabled={generating}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4" />
                    {generating
                      ? "Generating Resume & ATS Score..."
                      : "Generate ATS Resume & Preview"}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function BuilderPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading builder...</div>}>
      <BuilderContent />
    </Suspense>
  );
}
