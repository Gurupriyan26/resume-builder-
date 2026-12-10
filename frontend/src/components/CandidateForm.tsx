"use client";

import React, { useState } from "react";
import { AlertCircle, FileUp, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import {
  CANDIDATE_CATEGORY_LABELS,
  CandidateCategory,
  CandidateProfile,
  EXPERIENCE_LEVELS,
  ProjectItem,
} from "@/lib/types";

export const EMPTY_CANDIDATE: CandidateProfile = {
  full_name: "",
  email: "",
  phone: "",
  current_location: "",
  career_objective: "",
  educational_qualification: "",
  college_university: "",
  graduation_year: "",
  previous_company: "",
  previous_designation: "",
  total_work_experience: "",
  employment_dates: "",
  career_gap_details: "",
  technical_skills: [],
  soft_skills: [],
  certifications: [],
  internship_experience: "",
  projects: [],
  achievements: [],
  target_job_role: "",
  candidate_category: "fresher",
  experience_level: "Fresher",
  missing_info_questions: [],
  status: "pending_review",
};

function splitCsv(val: string): string[] {
  return val
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitLines(val: string): string[] {
  return val
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function CandidateForm({
  initialData,
  candidateId,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialData?: CandidateProfile;
  candidateId?: string;
  submitLabel: string;
  onSubmit: (data: CandidateProfile) => Promise<void>;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState<CandidateProfile>(initialData || EMPTY_CANDIDATE);
  const [techInput, setTechInput] = useState((initialData?.technical_skills || []).join(", "));
  const [softInput, setSoftInput] = useState((initialData?.soft_skills || []).join(", "));
  const [certInput, setCertInput] = useState((initialData?.certifications || []).join("\n"));
  const [achInput, setAchInput] = useState((initialData?.achievements || []).join("\n"));

  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadNotice, setUploadNotice] = useState("");
  const [error, setError] = useState("");

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadNotice("");
    setExtracting(true);
    try {
      const res = candidateId
        ? await api.uploadToCandidate(candidateId, file)
        : await api.extractUpload(file);
      const ext = res.extracted_profile;
      setForm((prev) => ({
        ...prev,
        full_name: ext.full_name || prev.full_name,
        email: ext.email || prev.email,
        phone: ext.phone || prev.phone,
        current_location: ext.current_location || prev.current_location,
        career_objective: ext.career_objective || prev.career_objective,
        educational_qualification: ext.educational_qualification || prev.educational_qualification,
        college_university: ext.college_university || prev.college_university,
        graduation_year: ext.graduation_year || prev.graduation_year,
        previous_company: ext.previous_company || prev.previous_company,
        previous_designation: ext.previous_designation || prev.previous_designation,
        total_work_experience: ext.total_work_experience || prev.total_work_experience,
        employment_dates: ext.employment_dates || prev.employment_dates,
        career_gap_details: ext.career_gap_details || prev.career_gap_details,
        technical_skills: ext.technical_skills?.length ? ext.technical_skills : prev.technical_skills,
        soft_skills: ext.soft_skills?.length ? ext.soft_skills : prev.soft_skills,
        certifications: ext.certifications?.length ? ext.certifications : prev.certifications,
        internship_experience: ext.internship_experience || prev.internship_experience,
        projects: ext.projects?.length ? ext.projects : prev.projects,
        achievements: ext.achievements?.length ? ext.achievements : prev.achievements,
        target_job_role: ext.target_job_role || prev.target_job_role,
        candidate_category: ext.candidate_category || prev.candidate_category,
        experience_level: ext.experience_level || prev.experience_level,
        missing_info_questions: ext.missing_info_questions || [],
      }));
      if (ext.technical_skills?.length) setTechInput(ext.technical_skills.join(", "));
      if (ext.soft_skills?.length) setSoftInput(ext.soft_skills.join(", "));
      if (ext.certifications?.length) setCertInput(ext.certifications.join("\n"));
      if (ext.achievements?.length) setAchInput(ext.achievements.join("\n"));
      setUploadNotice(
        `Extracted information from ${file.name}. Review and edit every field below before saving.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract resume");
    } finally {
      setExtracting(false);
    }
  };

  const addProject = () => {
    setForm((prev) => ({
      ...prev,
      projects: [...prev.projects, { name: "", description: "", tech_stack: [] }],
    }));
  };

  const updateProject = (idx: number, patch: Partial<ProjectItem>) => {
    setForm((prev) => ({
      ...prev,
      projects: prev.projects.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    }));
  };

  const removeProject = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.full_name.trim()) {
      setError("Full name is required.");
      return;
    }
    setSaving(true);
    try {
      const payload: CandidateProfile = {
        ...form,
        technical_skills: splitCsv(techInput),
        soft_skills: splitCsv(softInput),
        certifications: splitLines(certInput),
        achievements: splitLines(achInput),
        projects: form.projects.filter((p) => p.name.trim() || p.description.trim()),
      };
      await onSubmit(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save candidate");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Upload & Auto-Extract Box */}
      <div className="rounded-xl border border-dashed border-blue-300 bg-blue-50/50 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileUp className="h-4 w-4 text-blue-600" />
              Upload Existing Resume (PDF or DOCX)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Automatically extracts available candidate details without inventing missing facts.
            </p>
          </div>
          <label className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-white border border-blue-300 text-xs font-medium text-blue-700 hover:bg-blue-50 cursor-pointer shrink-0">
            {extracting ? "Extracting..." : "Choose PDF / DOCX"}
            <input
              type="file"
              accept=".pdf,.docx"
              onChange={handleFileUpload}
              disabled={extracting}
              className="hidden"
            />
          </label>
        </div>
        {uploadNotice && (
          <p className="mt-2 text-xs text-emerald-700 font-medium">{uploadNotice}</p>
        )}
      </div>

      {/* Missing Info Clarification Prompts */}
      {form.missing_info_questions && form.missing_info_questions.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            Missing Information — Clarification Needed (Not Invented)
          </div>
          <ul className="mt-2 list-disc list-inside space-y-1 text-xs text-amber-800">
            {form.missing_info_questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Category & Target Role */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Candidate Category *
          </label>
          <select
            value={form.candidate_category}
            onChange={(e) =>
              setForm({ ...form, candidate_category: e.target.value as CandidateCategory })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {Object.entries(CANDIDATE_CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Experience Level
          </label>
          <select
            value={form.experience_level}
            onChange={(e) => setForm({ ...form, experience_level: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {EXPERIENCE_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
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
            value={form.target_job_role}
            onChange={(e) => setForm({ ...form, target_job_role: e.target.value })}
            placeholder="e.g., Full Stack Python Developer"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Personal Details */}
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Personal Details
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current Location</label>
            <input
              type="text"
              value={form.current_location}
              onChange={(e) => setForm({ ...form, current_location: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="mt-3">
          <label className="block text-xs font-medium text-slate-700 mb-1">Career Objective</label>
          <textarea
            rows={2}
            value={form.career_objective}
            onChange={(e) => setForm({ ...form, career_objective: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Education */}
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Education
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Educational Qualification
            </label>
            <input
              type="text"
              value={form.educational_qualification}
              onChange={(e) => setForm({ ...form, educational_qualification: e.target.value })}
              placeholder="e.g., B.Tech Computer Science"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              College / University
            </label>
            <input
              type="text"
              value={form.college_university}
              onChange={(e) => setForm({ ...form, college_university: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Graduation Year</label>
            <input
              type="text"
              value={form.graduation_year}
              onChange={(e) => setForm({ ...form, graduation_year: e.target.value })}
              placeholder="e.g., 2024"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Work Experience & Career Gap */}
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Work Experience & Career Timeline
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Previous Company</label>
            <input
              type="text"
              value={form.previous_company}
              onChange={(e) => setForm({ ...form, previous_company: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Previous Designation
            </label>
            <input
              type="text"
              value={form.previous_designation}
              onChange={(e) => setForm({ ...form, previous_designation: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Total Work Experience
            </label>
            <input
              type="text"
              value={form.total_work_experience}
              onChange={(e) => setForm({ ...form, total_work_experience: e.target.value })}
              placeholder="e.g., 2.5 years or Fresher"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Employment Dates</label>
            <input
              type="text"
              value={form.employment_dates}
              onChange={(e) => setForm({ ...form, employment_dates: e.target.value })}
              placeholder="e.g., Jun 2021 - Aug 2024"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="mt-3">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Career Gap Details (if applicable — presented honestly)
          </label>
          <textarea
            rows={2}
            value={form.career_gap_details}
            onChange={(e) => setForm({ ...form, career_gap_details: e.target.value })}
            placeholder="e.g., Sep 2024 - Present: Completed Python & FastAPI certification and built portfolio projects."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Skills, Certifications & Internships */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Technical Skills (comma-separated)
          </label>
          <textarea
            rows={2}
            value={techInput}
            onChange={(e) => setTechInput(e.target.value)}
            placeholder="Python, FastAPI, React, PostgreSQL, Docker"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Soft Skills (comma-separated)
          </label>
          <textarea
            rows={2}
            value={softInput}
            onChange={(e) => setSoftInput(e.target.value)}
            placeholder="Communication, Problem Solving, Team Collaboration"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Certifications (one per line)
          </label>
          <textarea
            rows={3}
            value={certInput}
            onChange={(e) => setCertInput(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Internship Experience
          </label>
          <textarea
            rows={3}
            value={form.internship_experience}
            onChange={(e) => setForm({ ...form, internship_experience: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Projects */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Projects
          </h4>
          <button
            type="button"
            onClick={addProject}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Project
          </button>
        </div>
        {form.projects.length === 0 ? (
          <p className="text-xs text-slate-500">No projects added yet.</p>
        ) : (
          <div className="space-y-3">
            {form.projects.map((proj, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={proj.name}
                    onChange={(e) => updateProject(idx, { name: e.target.value })}
                    placeholder="Project Title"
                    className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeProject(idx)}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    title="Remove project"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={proj.description}
                  onChange={(e) => updateProject(idx, { description: e.target.value })}
                  placeholder="Project description (verified work only)"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
                <input
                  type="text"
                  value={(proj.tech_stack || []).join(", ")}
                  onChange={(e) => updateProject(idx, { tech_stack: splitCsv(e.target.value) })}
                  placeholder="Tech stack (comma-separated)"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Achievements */}
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          Verified Achievements (one per line — leave blank if none)
        </label>
        <textarea
          rows={2}
          value={achInput}
          onChange={(e) => setAchInput(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 rounded-lg bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
