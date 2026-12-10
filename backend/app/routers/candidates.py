import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import get_settings
from app.database import get_db
from app.models import ActivityLog, AtsReport, Candidate, ResumeVersion, UploadedResume
from app.schemas import (
    CandidateCreate,
    CandidateOut,
    CandidateSummaryOut,
    CandidateUpdate,
    ConfirmSkillsRequest,
)
from app.services.ai_service import _dedupe_preserve, extract_candidate_profile
from app.services.parser import extract_resume_text

router = APIRouter(prefix="/api/candidates", tags=["Candidates"])

ALLOWED_EXTS = {"pdf", "docx"}


def _log_activity(db: Session, candidate_id: Optional[str], candidate_name: str, action: str, details: str):
    db.add(
        ActivityLog(
            candidate_id=candidate_id,
            candidate_name=candidate_name,
            action=action,
            details=details,
        )
    )


def _to_candidate_summary(c: Candidate, resume_count: int, latest_score: Optional[int]) -> CandidateSummaryOut:
    return CandidateSummaryOut(
        id=c.id,
        full_name=c.full_name,
        email=c.email or "",
        phone=c.phone or "",
        current_location=c.current_location or "",
        career_objective=c.career_objective or "",
        educational_qualification=c.educational_qualification or "",
        college_university=c.college_university or "",
        graduation_year=c.graduation_year or "",
        previous_company=c.previous_company or "",
        previous_designation=c.previous_designation or "",
        total_work_experience=c.total_work_experience or "",
        employment_dates=c.employment_dates or "",
        career_gap_details=c.career_gap_details or "",
        technical_skills=c.technical_skills or [],
        soft_skills=c.soft_skills or [],
        certifications=c.certifications or [],
        internship_experience=c.internship_experience or "",
        projects=c.projects or [],
        achievements=c.achievements or [],
        target_job_role=c.target_job_role or "",
        candidate_category=c.candidate_category or "fresher",
        experience_level=c.experience_level or "Fresher",
        missing_info_questions=c.missing_info_questions or [],
        status=c.status or "pending_review",
        created_at=c.created_at,
        updated_at=c.updated_at,
        resume_count=resume_count,
        latest_ats_score=latest_score,
    )


@router.get("", response_model=List[CandidateSummaryOut])
def list_candidates(
    search: str = Query("", description="Search by candidate name, email, or skill"),
    experience_level: str = Query("", description="Filter by experience level"),
    target_job_role: str = Query("", description="Filter by target job role"),
    category: str = Query("", description="Filter by candidate category"),
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    query = db.query(Candidate)
    if experience_level:
        query = query.filter(Candidate.experience_level == experience_level)
    if category:
        query = query.filter(Candidate.candidate_category == category)
    if target_job_role:
        query = query.filter(Candidate.target_job_role.ilike(f"%{target_job_role.strip()}%"))
    if search:
        term = search.strip()
        query = query.filter(Candidate.full_name.ilike(f"%{term}%"))

    candidates = query.order_by(Candidate.updated_at.desc()).all()

    resume_counts: dict[str, int] = {}
    for rv in db.query(ResumeVersion.candidate_id).all():
        resume_counts[rv.candidate_id] = resume_counts.get(rv.candidate_id, 0) + 1

    latest_scores: dict[str, int] = {}
    for rep in db.query(AtsReport).order_by(AtsReport.created_at.desc()).all():
        if rep.candidate_id not in latest_scores:
            latest_scores[rep.candidate_id] = rep.overall_score

    return [
        _to_candidate_summary(c, resume_counts.get(c.id, 0), latest_scores.get(c.id))
        for c in candidates
    ]


@router.post("", response_model=CandidateOut, status_code=status.HTTP_201_CREATED)
def create_candidate(
    payload: CandidateCreate,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    data = payload.model_dump()
    data["projects"] = [p.model_dump() if hasattr(p, "model_dump") else p for p in payload.projects]
    candidate = Candidate(**data)
    db.add(candidate)
    db.flush()
    _log_activity(
        db,
        candidate.id,
        candidate.full_name,
        "Candidate Created",
        f"Profile added for target role: {candidate.target_job_role or 'Unspecified'}",
    )
    db.commit()
    db.refresh(candidate)
    return candidate


@router.post("/extract-upload")
async def extract_from_uploaded_file(
    file: UploadFile = File(...),
    _user: str = Depends(get_current_user),
):
    filename = file.filename or "resume"
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext not in ALLOWED_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF and DOCX files are supported.",
        )

    settings = get_settings()
    temp_name = f"tmp_{uuid.uuid4()}.{ext}"
    temp_path = settings.upload_path / temp_name
    content = await file.read()
    temp_path.write_bytes(content)

    try:
        raw_text = extract_resume_text(temp_path, ext)
        extracted, ai_mode = extract_candidate_profile(raw_text)
    finally:
        if temp_path.exists():
            temp_path.unlink(missing_ok=True)

    return {
        "filename": filename,
        "file_type": ext,
        "raw_text": raw_text,
        "extracted_profile": extracted.model_dump(),
        "ai_mode": ai_mode,
    }


@router.post("/{candidate_id}/upload")
async def upload_resume_for_candidate(
    candidate_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidate = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    filename = file.filename or "resume"
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext not in ALLOWED_EXTS:
        raise HTTPException(status_code=400, detail="Only PDF and DOCX files are supported.")

    settings = get_settings()
    cand_dir = settings.upload_path / candidate.id
    cand_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4()}_{Path(filename).name}"
    stored_path = cand_dir / stored_name

    content = await file.read()
    stored_path.write_bytes(content)

    raw_text = extract_resume_text(stored_path, ext)
    extracted, ai_mode = extract_candidate_profile(raw_text)

    uploaded = UploadedResume(
        candidate_id=candidate.id,
        filename=Path(filename).name,
        file_path=str(stored_path),
        file_type=ext,
        extracted_text=raw_text,
    )
    db.add(uploaded)
    _log_activity(
        db,
        candidate.id,
        candidate.full_name,
        "Resume Uploaded",
        f"Uploaded and parsed {Path(filename).name} ({ext.upper()})",
    )
    db.commit()
    db.refresh(uploaded)

    return {
        "uploaded_resume": {
            "id": uploaded.id,
            "candidate_id": uploaded.candidate_id,
            "filename": uploaded.filename,
            "file_type": uploaded.file_type,
            "extracted_text": uploaded.extracted_text,
            "uploaded_at": uploaded.uploaded_at.isoformat() if uploaded.uploaded_at else "",
        },
        "extracted_profile": extracted.model_dump(),
        "ai_mode": ai_mode,
    }


@router.get("/{candidate_id}", response_model=CandidateOut)
def get_candidate(
    candidate_id: str,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidate = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return candidate


@router.put("/{candidate_id}", response_model=CandidateOut)
def update_candidate(
    candidate_id: str,
    payload: CandidateUpdate,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidate = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    updates = payload.model_dump(exclude_unset=True)
    if "projects" in updates and updates["projects"] is not None:
        updates["projects"] = [
            p.model_dump() if hasattr(p, "model_dump") else p for p in updates["projects"]
        ]

    for field, value in updates.items():
        setattr(candidate, field, value)

    _log_activity(
        db,
        candidate.id,
        candidate.full_name,
        "Profile Updated",
        "Reviewed and updated candidate details",
    )
    db.commit()
    db.refresh(candidate)
    return candidate


@router.post("/{candidate_id}/confirm-skills", response_model=CandidateOut)
def confirm_candidate_skills(
    candidate_id: str,
    payload: ConfirmSkillsRequest,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidate = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    merged = _dedupe_preserve(list(candidate.technical_skills or []) + list(payload.skills))
    candidate.technical_skills = merged
    _log_activity(
        db,
        candidate.id,
        candidate.full_name,
        "Skills Confirmed",
        f"Confirmed skills added: {', '.join(payload.skills)}",
    )
    db.commit()
    db.refresh(candidate)
    return candidate


@router.delete("/{candidate_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_candidate(
    candidate_id: str,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidate = db.query(Candidate).filter(Candidate.id == candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    candidate_name = candidate.full_name
    for uploaded in candidate.uploaded_resumes:
        fpath = Path(uploaded.file_path)
        if fpath.exists():
            fpath.unlink(missing_ok=True)

    settings = get_settings()
    cand_dir = settings.upload_path / candidate.id
    if cand_dir.exists() and cand_dir.is_dir():
        for leftover in cand_dir.iterdir():
            leftover.unlink(missing_ok=True)
        cand_dir.rmdir()

    db.delete(candidate)
    _log_activity(
        db,
        None,
        candidate_name,
        "Candidate Deleted",
        f"Deleted candidate record and uploaded files for {candidate_name}",
    )
    db.commit()
    return None
