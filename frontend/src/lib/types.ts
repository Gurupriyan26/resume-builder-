export type CandidateCategory =
  | "fresher"
  | "experienced_it"
  | "career_gap"
  | "non_it_to_it"
  | "it_switch"
  | "returning_to_work";

export const CANDIDATE_CATEGORY_LABELS: Record<CandidateCategory, string> = {
  fresher: "Fresher",
  experienced_it: "Experienced IT Professional",
  career_gap: "Career-Gap Candidate",
  non_it_to_it: "Non-IT to IT Career Switcher",
  it_switch: "IT-to-IT Switcher",
  returning_to_work: "Returning to Work After Break",
};

export const EXPERIENCE_LEVELS = [
  "Fresher",
  "Junior (1-3 yrs)",
  "Mid-Level (3-6 yrs)",
  "Senior (6+ yrs)",
];

export type TemplateName = "classic_ats" | "modern_minimal" | "executive_single";
export type PagePreference = "one_page" | "two_page";

export interface ProjectItem {
  name: string;
  description: string;
  tech_stack: string[];
}

export interface ExperienceEntry {
  company: string;
  role: string;
  dates: string;
  location: string;
  bullets: string[];
}

export interface ProjectResumeEntry {
  name: string;
  role_or_context: string;
  technologies: string[];
  bullets: string[];
}

export interface EducationEntry {
  degree: string;
  institution: string;
  graduation_year: string;
  details: string;
}

export interface ResumeContent {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  professional_headline: string;
  professional_summary: string;
  technical_skills: Record<string, string[]>;
  soft_skills: string[];
  professional_experience: ExperienceEntry[];
  project_experience: ProjectResumeEntry[];
  education: EducationEntry[];
  certifications: string[];
  internships: string[];
  achievements: string[];
  career_gap_note: string;
}

export interface JobDescriptionAnalysis {
  target_role: string;
  required_skills: string[];
  preferred_skills: string[];
  experience_requirements: string;
  matching_skills: string[];
  missing_skills: string[];
  suggested_improvements: string[];
}

export interface NaukriProfile {
  resume_headline: string;
  profile_summary: string;
  key_skills: string[];
  it_skills: string[];
  employment_details: string;
  project_descriptions: string[];
  preferred_job_roles: string[];
  preferred_locations: string[];
}

export interface CategoryScoreItem {
  score: number;
  max_score: number;
  label: string;
  explanation: string;
}

export interface AtsReport {
  id: string;
  candidate_id: string;
  resume_version_id: string;
  overall_score: number;
  category_scores: Record<string, CategoryScoreItem>;
  matching_keywords: string[];
  missing_keywords: string[];
  unhighlighted_skills: string[];
  formatting_issues: string[];
  missing_sections: string[];
  experience_improvements: string[];
  recommendations: string[];
  what_should_be_improved: string[];
  disclaimer: string;
  created_at: string;
}

export interface ResumeVersion {
  id: string;
  candidate_id: string;
  version_number: number;
  title: string;
  template_name: TemplateName;
  page_preference: PagePreference;
  target_job_role: string;
  job_description: string;
  jd_analysis: JobDescriptionAnalysis;
  content_json: ResumeContent;
  naukri_profile_json: NaukriProfile;
  parent_version_id?: string | null;
  created_at: string;
  updated_at: string;
  ats_reports: AtsReport[];
}

export interface UploadedResume {
  id: string;
  candidate_id: string;
  filename: string;
  file_type: string;
  extracted_text: string;
  uploaded_at: string;
}

export interface CandidateProfile {
  id?: string;
  full_name: string;
  email: string;
  phone: string;
  current_location: string;
  career_objective: string;
  educational_qualification: string;
  college_university: string;
  graduation_year: string;
  previous_company: string;
  previous_designation: string;
  total_work_experience: string;
  employment_dates: string;
  career_gap_details: string;
  technical_skills: string[];
  soft_skills: string[];
  certifications: string[];
  internship_experience: string;
  projects: ProjectItem[];
  achievements: string[];
  target_job_role: string;
  candidate_category: CandidateCategory;
  experience_level: string;
  missing_info_questions: string[];
  status: string;
}

export interface CandidateSummary extends CandidateProfile {
  id: string;
  created_at: string;
  updated_at: string;
  resume_count: number;
  latest_ats_score?: number | null;
}

export interface CandidateDetail extends CandidateProfile {
  id: string;
  created_at: string;
  updated_at: string;
  uploaded_resumes: UploadedResume[];
  resume_versions: ResumeVersion[];
  ats_reports: AtsReport[];
}

export interface ActivityLogItem {
  id: string;
  candidate_id?: string | null;
  candidate_name: string;
  action: string;
  details: string;
  created_at: string;
}

export interface DashboardStats {
  total_candidates_processed: number;
  resumes_generated: number;
  resumes_pending_review: number;
  average_compatibility_score: number;
  candidates_needing_improvements: CandidateSummary[];
  recent_activity: ActivityLogItem[];
  ai_mode: string;
}

export interface ShortlistingCoachResponse {
  shortlisting_ideas: string[];
  changes_to_reach_95: string[];
  suggested_bullet_rewrites: string[];
  custom_answer: string;
}

export interface AssistantMessage {
  role: "user" | "assistant";
  content: string;
  action_executed?: string;
  ats_score?: number | null;
  navigate_to?: string | null;
  quick_ideas?: string[];
  recommended_changes?: string[];
}

export interface AssistantChatResponse {
  action_executed: string;
  reply: string;
  quick_ideas: string[];
  recommended_changes: string[];
  candidate_id?: string | null;
  resume_version_id?: string | null;
  ats_score?: number | null;
  navigate_to?: string | null;
  ai_mode: string;
}
