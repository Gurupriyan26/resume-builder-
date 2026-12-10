"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BarChart3, Briefcase, Download, Edit3, Save } from "lucide-react";
import AppShell from "@/components/AppShell";
import ResumePaper from "@/components/ResumePaper";
import { api } from "@/lib/api";
import {
  CandidateDetail,
  CandidateSummary,
  PagePreference,
  ResumeContent,
  TemplateName,
} from "@/lib/types";

function PreviewContent() {
  const searchParams = useSearchParams();
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [candidateId, setCandidateId] = useState(searchParams.get("candidateId") || "");
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [versionId, setVersionId] = useState(searchParams.get("versionId") || "");

  const [templateName, setTemplateName] = useState<TemplateName>("classic_ats");
  const [pagePref, setPagePref] = useState<PagePreference>("one_page");
  const [draftContent, setDraftContent] = useState<ResumeContent | null>(null);
  const [editable, setEditable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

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
        const target =
          (req && c.resume_versions.find((v) => v.id === req)) || c.resume_versions[0];
        setVersionId(target.id);
        setTemplateName(target.template_name || "classic_ats");
        setPagePref(target.page_preference || "one_page");
        setDraftContent(target.content_json);
      } else {
        setVersionId("");
        setDraftContent(null);
      }
    });
  }, [candidateId, searchParams]);

  const activeVersion = candidate?.resume_versions.find((v) => v.id === versionId);

  const handleVersionChange = (newVerId: string) => {
    setVersionId(newVerId);
    const v = candidate?.resume_versions.find((item) => item.id === newVerId);
    if (v) {
      setTemplateName(v.template_name || "classic_ats");
      setPagePref(v.page_preference || "one_page");
      setDraftContent(v.content_json);
    }
    setNotice("");
  };

  const handleSaveEdits = async () => {
    if (!activeVersion || !draftContent) return;
    setSaving(true);
    setNotice("");
    try {
      await api.updateResumeVersion(activeVersion.id, {
        template_name: templateName,
        page_preference: pagePref,
        content_json: draftContent,
      });
      const refreshed = await api.getCandidate(candidateId);
      setCandidate(refreshed);
      setEditable(false);
      setNotice("Manual edits saved and Estimated ATS Score updated.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (fmt: "pdf" | "docx") => {
    if (!activeVersion) return;
    await api.downloadExport(
      activeVersion.id,
      fmt,
      templateName,
      pagePref,
      draftContent?.full_name || candidate?.full_name || "Candidate"
    );
  };

  return (
    <AppShell
      title="Editable Resume Preview & Export"
      subtitle="Switch single-column ATS templates, edit manually, and export consistent PDF & DOCX files"
    >
      <div className="space-y-5">
        {/* Controls */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4 no-print">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
                onChange={(e) => handleVersionChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-slate-50/70"
              >
                {candidate?.resume_versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} (v{v.version_number})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                ATS Template
              </label>
              <select
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value as TemplateName)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-slate-50/70"
              >
                <option value="classic_ats">Classic ATS</option>
                <option value="modern_minimal">Modern Minimal ATS</option>
                <option value="executive_single">Executive Single-Column</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Page Format
              </label>
              <select
                value={pagePref}
                onChange={(e) => setPagePref(e.target.value as PagePreference)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-slate-50/70"
              >
                <option value="one_page">1-Page Resume</option>
                <option value="two_page">2-Page Resume</option>
              </select>
            </div>
          </div>

          {activeVersion && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditable((e) => !e)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    editable
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {editable ? "Done Editing Preview" : "Edit Resume Manually"}
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdits}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save Changes & Update Score"}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeVersion.ats_reports?.[0] && (
                  <Link
                    href={`/ats?candidateId=${candidateId}&versionId=${activeVersion.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Est. ATS Score: {activeVersion.ats_reports[0].overall_score}/100
                  </Link>
                )}
                <Link
                  href={`/naukri?candidateId=${candidateId}&versionId=${activeVersion.id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  Naukri Profile
                </Link>
                <button
                  type="button"
                  onClick={() => handleDownload("pdf")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold shadow-sm hover:from-indigo-700 hover:to-blue-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload("docx")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download DOCX
                </button>
              </div>
            </div>
          )}
        </div>

        {candidate?.missing_info_questions && candidate.missing_info_questions.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              <strong>Optional Review:</strong> Some details (
              {candidate.missing_info_questions.length} item(s)) were not found in the uploaded
              resume and were left blank instead of invented.
            </span>
            <Link
              href={`/candidates/${candidate.id}`}
              className="font-semibold text-amber-900 underline"
            >
              Review &amp; Fill Missing Details
            </Link>
          </div>
        )}

        {notice && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800">
            {notice}
          </div>
        )}

        {draftContent ? (
          <div className="rounded-2xl bg-slate-200/70 border border-slate-300/60 p-4 sm:p-8">
            <ResumePaper
              content={draftContent}
              templateName={templateName}
              pagePreference={pagePref}
              editable={editable}
              onChange={setDraftContent}
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-sm">
            <p className="text-sm text-slate-600">
              No resume version selected. Generate a resume first to preview and export.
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

export default function PreviewPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading Preview...</div>}>
      <PreviewContent />
    </Suspense>
  );
}
