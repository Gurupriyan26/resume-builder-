import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship
from app.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Candidate(Base):
    __tablename__ = "candidates"

    id = Column(String(36), primary_key=True, default=_uuid)
    full_name = Column(String(200), nullable=False, index=True)
    email = Column(String(200), default="", index=True)
    phone = Column(String(60), default="")
    current_location = Column(String(200), default="")
    career_objective = Column(Text, default="")

    educational_qualification = Column(String(300), default="")
    college_university = Column(String(300), default="")
    graduation_year = Column(String(30), default="")

    previous_company = Column(String(250), default="")
    previous_designation = Column(String(250), default="")
    total_work_experience = Column(String(100), default="")
    employment_dates = Column(String(200), default="")
    career_gap_details = Column(Text, default="")

    technical_skills = Column(JSON, default=list)
    soft_skills = Column(JSON, default=list)
    certifications = Column(JSON, default=list)
    internship_experience = Column(Text, default="")
    projects = Column(JSON, default=list)
    achievements = Column(JSON, default=list)

    target_job_role = Column(String(200), default="", index=True)
    candidate_category = Column(String(60), default="fresher", index=True)
    experience_level = Column(String(60), default="Fresher", index=True)

    missing_info_questions = Column(JSON, default=list)
    status = Column(String(50), default="pending_review", index=True)

    created_at = Column(DateTime(timezone=True), default=_utcnow)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    uploaded_resumes = relationship(
        "UploadedResume",
        back_populates="candidate",
        cascade="all, delete-orphan",
        order_by="UploadedResume.uploaded_at.desc()",
    )
    resume_versions = relationship(
        "ResumeVersion",
        back_populates="candidate",
        cascade="all, delete-orphan",
        order_by="ResumeVersion.created_at.desc()",
    )
    ats_reports = relationship(
        "AtsReport",
        back_populates="candidate",
        cascade="all, delete-orphan",
        order_by="AtsReport.created_at.desc()",
    )


class UploadedResume(Base):
    __tablename__ = "uploaded_resumes"

    id = Column(String(36), primary_key=True, default=_uuid)
    candidate_id = Column(
        String(36),
        ForeignKey("candidates.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    filename = Column(String(300), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(20), nullable=False)
    extracted_text = Column(Text, default="")
    uploaded_at = Column(DateTime(timezone=True), default=_utcnow)

    candidate = relationship("Candidate", back_populates="uploaded_resumes")


class ResumeVersion(Base):
    __tablename__ = "resume_versions"

    id = Column(String(36), primary_key=True, default=_uuid)
    candidate_id = Column(
        String(36),
        ForeignKey("candidates.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version_number = Column(Integer, default=1)
    title = Column(String(250), default="Resume v1")
    template_name = Column(String(60), default="classic_ats")
    page_preference = Column(String(30), default="one_page")
    target_job_role = Column(String(200), default="")
    job_description = Column(Text, default="")
    jd_analysis = Column(JSON, default=dict)
    content_json = Column(JSON, default=dict)
    naukri_profile_json = Column(JSON, default=dict)
    parent_version_id = Column(String(36), nullable=True)

    created_at = Column(DateTime(timezone=True), default=_utcnow)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    candidate = relationship("Candidate", back_populates="resume_versions")
    ats_reports = relationship(
        "AtsReport",
        back_populates="resume_version",
        cascade="all, delete-orphan",
        order_by="AtsReport.created_at.desc()",
    )


class AtsReport(Base):
    __tablename__ = "ats_reports"

    id = Column(String(36), primary_key=True, default=_uuid)
    candidate_id = Column(
        String(36),
        ForeignKey("candidates.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    resume_version_id = Column(
        String(36),
        ForeignKey("resume_versions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    overall_score = Column(Integer, default=0)
    category_scores = Column(JSON, default=dict)
    matching_keywords = Column(JSON, default=list)
    missing_keywords = Column(JSON, default=list)
    unhighlighted_skills = Column(JSON, default=list)
    formatting_issues = Column(JSON, default=list)
    missing_sections = Column(JSON, default=list)
    experience_improvements = Column(JSON, default=list)
    recommendations = Column(JSON, default=list)
    what_should_be_improved = Column(JSON, default=list)
    disclaimer = Column(
        String(500),
        default="Estimated ATS Compatibility Score: This is a transparent rubric-based estimate, not an official score from any company's proprietary ATS.",
    )
    created_at = Column(DateTime(timezone=True), default=_utcnow)

    candidate = relationship("Candidate", back_populates="ats_reports")
    resume_version = relationship("ResumeVersion", back_populates="ats_reports")


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(String(36), primary_key=True, default=_uuid)
    candidate_id = Column(String(36), nullable=True, index=True)
    candidate_name = Column(String(200), default="")
    action = Column(String(100), nullable=False)
    details = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=_utcnow)
