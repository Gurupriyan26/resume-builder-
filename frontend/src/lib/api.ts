import {
  AssistantChatResponse,
  CandidateDetail,
  CandidateProfile,
  CandidateSummary,
  DashboardStats,
  JobDescriptionAnalysis,
  NaukriProfile,
  PagePreference,
  ResumeContent,
  ResumeVersion,
  ShortlistingCoachResponse,
  TemplateName,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

const TOKEN_KEY = "ai_resume_token";
const USER_KEY = "ai_resume_user";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getUsername(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(USER_KEY);
}

export function setAuthSession(token: string, username: string) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, username);
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && typeof window !== "undefined") {
    clearAuthSession();
    if (!window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errJson = await res.json();
      detail = errJson.detail || detail;
    } catch {
      // ignore non-json error
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  login: (username: string, password: string) =>
    apiRequest<{ access_token: string; username: string; ai_mode: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  me: () => apiRequest<{ username: string; ai_mode: string }>("/api/auth/me"),

  dashboard: () => apiRequest<DashboardStats>("/api/dashboard"),

  listCandidates: (params?: {
    search?: string;
    experience_level?: string;
    target_job_role?: string;
    category?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.experience_level) q.set("experience_level", params.experience_level);
    if (params?.target_job_role) q.set("target_job_role", params.target_job_role);
    if (params?.category) q.set("category", params.category);
    const qs = q.toString();
    return apiRequest<CandidateSummary[]>(`/api/candidates${qs ? `?${qs}` : ""}`);
  },

  getCandidate: (id: string) => apiRequest<CandidateDetail>(`/api/candidates/${id}`),

  createCandidate: (data: CandidateProfile) =>
    apiRequest<CandidateDetail>("/api/candidates", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateCandidate: (id: string, data: Partial<CandidateProfile>) =>
    apiRequest<CandidateDetail>(`/api/candidates/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteCandidate: (id: string) =>
    apiRequest<void>(`/api/candidates/${id}`, {
      method: "DELETE",
    }),

  confirmSkills: (id: string, skills: string[]) =>
    apiRequest<CandidateDetail>(`/api/candidates/${id}/confirm-skills`, {
      method: "POST",
      body: JSON.stringify({ skills }),
    }),

  extractUpload: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiRequest<{
      filename: string;
      file_type: string;
      raw_text: string;
      extracted_profile: CandidateProfile;
      ai_mode: string;
    }>("/api/candidates/extract-upload", {
      method: "POST",
      body: fd,
    });
  },

  uploadToCandidate: (candidateId: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiRequest<{
      uploaded_resume: { id: string; filename: string; file_type: string; extracted_text: string };
      extracted_profile: CandidateProfile;
      ai_mode: string;
    }>(`/api/candidates/${candidateId}/upload`, {
      method: "POST",
      body: fd,
    });
  },

  analyzeJd: (payload: { candidate_id: string; target_job_role: string; job_description: string }) =>
    apiRequest<{ jd_analysis: JobDescriptionAnalysis; ai_mode: string }>("/api/resumes/analyze-jd", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  uploadAndGenerate: (payload: {
    file: File;
    target_job_role?: string;
    job_description?: string;
    template_name?: TemplateName;
    page_preference?: PagePreference;
  }) => {
    const fd = new FormData();
    fd.append("file", payload.file);
    fd.append("target_job_role", payload.target_job_role || "");
    fd.append("job_description", payload.job_description || "");
    fd.append("template_name", payload.template_name || "classic_ats");
    fd.append("page_preference", payload.page_preference || "one_page");
    return apiRequest<{
      candidate_id: string;
      resume_version: ResumeVersion;
      ats_report: string;
      missing_info_questions: string[];
      ai_mode: string;
    }>("/api/resumes/upload-and-generate", {
      method: "POST",
      body: fd,
    });
  },

  generateResume: (payload: {
    candidate_id: string;
    target_job_role: string;
    job_description: string;
    template_name: TemplateName;
    page_preference: PagePreference;
    title?: string;
  }) =>
    apiRequest<{ resume_version: ResumeVersion; ats_report: string; ai_mode: string }>(
      "/api/resumes/generate",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  getResumeVersion: (versionId: string) =>
    apiRequest<ResumeVersion>(`/api/resumes/${versionId}`),

  updateResumeVersion: (
    versionId: string,
    payload: {
      title?: string;
      template_name?: TemplateName;
      page_preference?: PagePreference;
      content_json?: ResumeContent;
    }
  ) =>
    apiRequest<ResumeVersion>(`/api/resumes/${versionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  improveResume: (
    versionId: string,
    payload?: { target_job_role?: string; job_description?: string; custom_instruction?: string }
  ) =>
    apiRequest<{
      before_score: number;
      after_score: number;
      before_report: { overall_score: number; category_scores: Record<string, { score: number; max_score: number; label: string }> };
      improved_version: ResumeVersion;
      ai_mode: string;
    }>(`/api/resumes/${versionId}/improve`, {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),

  coachResume: (
    versionId: string,
    payload?: { question?: string; target_job_role?: string; job_description?: string }
  ) =>
    apiRequest<{ coach: ShortlistingCoachResponse; ai_mode: string }>(
      `/api/resumes/${versionId}/coach`,
      {
        method: "POST",
        body: JSON.stringify(payload || {}),
      }
    ),

  assistantChat: (payload: {
    candidate_id?: string;
    resume_version_id?: string;
    target_job_role?: string;
    job_description?: string;
    messages: { role: "user" | "assistant"; content: string }[];
  }) =>
    apiRequest<AssistantChatResponse>("/api/resumes/assistant-chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  regenerateNaukri: (versionId: string) =>
    apiRequest<{ naukri_profile: NaukriProfile; ai_mode: string }>(`/api/resumes/${versionId}/naukri`, {
      method: "POST",
    }),

  downloadExport: async (
    versionId: string,
    format: "pdf" | "docx",
    templateName?: TemplateName,
    pagePreference?: PagePreference,
    filenameHint?: string
  ) => {
    const token = getToken();
    const q = new URLSearchParams();
    if (templateName) q.set("template_name", templateName);
    if (pagePreference) q.set("page_preference", pagePreference);
    const qs = q.toString();

    const res = await fetch(
      `${API_BASE}/api/resumes/${versionId}/export/${format}${qs ? `?${qs}` : ""}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (!res.ok) {
      throw new Error(`Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(filenameHint || "Candidate").replace(/\s+/g, "_")}_ATS_Resume.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
