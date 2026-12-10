"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Download, Edit3, Save } from "lucide-react";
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
      setNotice("Manual edits saved and ATS compatibility score updated.");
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
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 no-print">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                onChange={(e) => handleVersionChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {candidate?.resume_versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} (v{v.version_number})
                  </option>
                ))}
              </select>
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
                <option value="classic_ats">Classic ATS</option>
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

          {activeVersion && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditable((e) => !e)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                    editable
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-300 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {editable ? "Done Editing Preview" : "Edit Resume Manually"}
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdits}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save Changes & Update Score"}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload("pdf")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload("docx")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download DOCX
                </button>
              </div>
            </div>
          )}
        </div>

        {notice && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
            {notice}
          </div>
        )}

        {draftContent ? (
          <ResumePaper
            content={draftContent}
            templateName={templateName}
            pagePreference={pagePref}
            editable={editable}
            onChange={setDraftContent}
          />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">
              No resume version selected. Generate a resume first to preview and export.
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

export default function PreviewPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading Preview...</div>}>
      <PreviewContent />
    </Suspense>
  );
}
