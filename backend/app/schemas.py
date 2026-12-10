from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


CandidateCategory = Literal[
    "fresher",
    "experienced_it",
    "career_gap",
    "non_it_to_it",
    "it_switch",
    "returning_to_work",
]

TemplateName = Literal["classic_ats", "modern_minimal", "executive_single"]
PagePreference = Literal["one_page", "two_page"]


class ProjectItem(BaseModel):
    name: str = ""
    description: str = ""
    tech_stack: List[str] = Field(default_factory=list)


class CandidateBase(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=200)
    email: str = ""
    phone: str = ""
    current_location: str = ""
    career_objective: str = ""

    educational_qualification: str = ""
    college_university: str = ""
    graduation_year: str = ""

    previous_company: str = ""
    previous_designation: str = ""
    total_work_experience: str = ""
    employment_dates: str = ""
    career_gap_details: str = ""

    technical_skills: List[str] = Field(default_factory=list)
    soft_skills: List[str] = Field(default_factory=list)
    certifications: List[str] = Field(default_factory=list)
    internship_experience: str = ""
    projects: List[ProjectItem] = Field(default_factory=list)
    achievements: List[str] = Field(default_factory=list)

    target_job_role: str = ""
    candidate_category: CandidateCategory = "fresher"
    experience_level: str = "Fresher"
    missing_info_questions: List[str] = Field(default_factory=list)
    status: str = "pending_review"


class CandidateCreate(CandidateBase):
    pass


class CandidateUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    current_location: Optional[str] = None
    career_objective: Optional[str] = None

    educational_qualification: Optional[str] = None
    college_university: Optional[str] = None
    graduation_year: Optional[str] = None

    previous_company: Optional[str] = None
    previous_designation: Optional[str] = None
    total_work_experience: Optional[str] = None
    employment_dates: Optional[str] = None
    career_gap_details: Optional[str] = None

    technical_skills: Optional[List[str]] = None
    soft_skills: Optional[List[str]] = None
    certifications: Optional[List[str]] = None
    internship_experience: Optional[str] = None
    projects: Optional[List[ProjectItem]] = None
    achievements: Optional[List[str]] = None

    target_job_role: Optional[str] = None
    candidate_category: Optional[CandidateCategory] = None
    experience_level: Optional[str] = None
    missing_info_questions: Optional[List[str]] = None
    status: Optional[str] = None


class UploadedResumeOut(BaseModel):
    id: str
    candidate_id: str
    filename: str
    file_type: str
    extracted_text: str
    uploaded_at: datetime

    model_config = {"from_attributes": True}


class ExperienceEntry(BaseModel):
    company: str = ""
    role: str = ""
    dates: str = ""
    location: str = ""
    bullets: List[str] = Field(default_factory=list)


class ProjectResumeEntry(BaseModel):
    name: str = ""
    role_or_context: str = ""
    technologies: List[str] = Field(default_factory=list)
    bullets: List[str] = Field(default_factory=list)


class EducationEntry(BaseModel):
    degree: str = ""
    institution: str = ""
    graduation_year: str = ""
    details: str = ""


class ResumeContentSchema(BaseModel):
    full_name: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    professional_headline: str = ""
    professional_summary: str = ""
    technical_skills: Dict[str, List[str]] = Field(default_factory=dict)
    soft_skills: List[str] = Field(default_factory=list)
    professional_experience: List[ExperienceEntry] = Field(default_factory=list)
    project_experience: List[ProjectResumeEntry] = Field(default_factory=list)
    education: List[EducationEntry] = Field(default_factory=list)
    certifications: List[str] = Field(default_factory=list)
    internships: List[str] = Field(default_factory=list)
    achievements: List[str] = Field(default_factory=list)
    career_gap_note: str = ""


class JobDescriptionAnalysis(BaseModel):
    target_role: str = ""
    required_skills: List[str] = Field(default_factory=list)
    preferred_skills: List[str] = Field(default_factory=list)
    experience_requirements: str = ""
    matching_skills: List[str] = Field(default_factory=list)
    missing_skills: List[str] = Field(default_factory=list)
    suggested_improvements: List[str] = Field(default_factory=list)


class NaukriProfileSchema(BaseModel):
    resume_headline: str = ""
    profile_summary: str = ""
    key_skills: List[str] = Field(default_factory=list)
    it_skills: List[str] = Field(default_factory=list)
    employment_details: str = ""
    project_descriptions: List[str] = Field(default_factory=list)
    preferred_job_roles: List[str] = Field(default_factory=list)
    preferred_locations: List[str] = Field(default_factory=list)


class CategoryScoreItem(BaseModel):
    score: int
    max_score: int
    label: str
    explanation: str


class AtsReportOut(BaseModel):
    id: str
    candidate_id: str
    resume_version_id: str
    overall_score: int
    category_scores: Dict[str, CategoryScoreItem]
    matching_keywords: List[str]
    missing_keywords: List[str]
    unhighlighted_skills: List[str]
    formatting_issues: List[str]
    missing_sections: List[str]
    experience_improvements: List[str]
    recommendations: List[str]
    what_should_be_improved: List[str]
    disclaimer: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ResumeVersionOut(BaseModel):
    id: str
    candidate_id: str
    version_number: int
    title: str
    template_name: str
    page_preference: str
    target_job_role: str
    job_description: str
    jd_analysis: Dict[str, Any]
    content_json: Dict[str, Any]
    naukri_profile_json: Dict[str, Any]
    parent_version_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    ats_reports: List[AtsReportOut] = Field(default_factory=list)

    model_config = {"from_attributes": True}


class CandidateOut(CandidateBase):
    id: str
    created_at: datetime
    updated_at: datetime
    uploaded_resumes: List[UploadedResumeOut] = Field(default_factory=list)
    resume_versions: List[ResumeVersionOut] = Field(default_factory=list)
    ats_reports: List[AtsReportOut] = Field(default_factory=list)

    model_config = {"from_attributes": True}


class CandidateSummaryOut(CandidateBase):
    id: str
    created_at: datetime
    updated_at: datetime
    resume_count: int = 0
    latest_ats_score: Optional[int] = None

    model_config = {"from_attributes": True}


class ExtractedProfilePayload(BaseModel):
    full_name: str = ""
    email: str = ""
    phone: str = ""
    current_location: str = ""
    career_objective: str = ""
    educational_qualification: str = ""
    college_university: str = ""
    graduation_year: str = ""
    previous_company: str = ""
    previous_designation: str = ""
    total_work_experience: str = ""
    employment_dates: str = ""
    career_gap_details: str = ""
    technical_skills: List[str] = Field(default_factory=list)
    soft_skills: List[str] = Field(default_factory=list)
    certifications: List[str] = Field(default_factory=list)
    internship_experience: str = ""
    projects: List[ProjectItem] = Field(default_factory=list)
    achievements: List[str] = Field(default_factory=list)
    target_job_role: str = ""
    candidate_category: CandidateCategory = "fresher"
    experience_level: str = "Fresher"
    missing_info_questions: List[str] = Field(default_factory=list)


class GenerateResumeRequest(BaseModel):
    candidate_id: str
    target_job_role: str = ""
    job_description: str = ""
    template_name: TemplateName = "classic_ats"
    page_preference: PagePreference = "one_page"
    title: str = ""


class UpdateResumeContentRequest(BaseModel):
    title: Optional[str] = None
    template_name: Optional[TemplateName] = None
    page_preference: Optional[PagePreference] = None
    content_json: Optional[ResumeContentSchema] = None


class ConfirmSkillsRequest(BaseModel):
    skills: List[str] = Field(default_factory=list)


class AnalyzeJdRequest(BaseModel):
    candidate_id: str
    target_job_role: str = ""
    job_description: str


class ImproveResumeRequest(BaseModel):
    target_job_role: Optional[str] = None
    job_description: Optional[str] = None
    custom_instruction: str = ""


class CoachRequest(BaseModel):
    question: str = ""
    target_job_role: str = ""
    job_description: str = ""


class ShortlistingCoachResponse(BaseModel):
    shortlisting_ideas: List[str] = Field(default_factory=list)
    changes_to_reach_95: List[str] = Field(default_factory=list)
    suggested_bullet_rewrites: List[str] = Field(default_factory=list)
    custom_answer: str = ""


CopilotActionType = Literal[
    "reply_only",
    "create_candidate",
    "update_candidate",
    "generate_resume",
    "improve_or_edit_resume",
]


class AssistantMessageItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class AssistantChatRequest(BaseModel):
    candidate_id: Optional[str] = None
    resume_version_id: Optional[str] = None
    target_job_role: str = ""
    job_description: str = ""
    messages: List[AssistantMessageItem] = Field(default_factory=list)


class AssistantChatPayload(BaseModel):
    action: CopilotActionType = "reply_only"
    reply: str = ""
    quick_ideas: List[str] = Field(default_factory=list)
    recommended_changes: List[str] = Field(default_factory=list)
    candidate_fields: Optional[CandidateUpdate] = None
    skills_to_add: List[str] = Field(default_factory=list)
    target_job_role: str = ""
    job_description: str = ""
    template_name: Optional[TemplateName] = None
    page_preference: Optional[PagePreference] = None
    optimization_instruction: str = ""


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    ai_mode: str


class DashboardStatsResponse(BaseModel):
    total_candidates_processed: int
    resumes_generated: int
    resumes_pending_review: int
    average_compatibility_score: float
    candidates_needing_improvements: List[CandidateSummaryOut]
    recent_activity: List[Dict[str, Any]]
    ai_mode: str
