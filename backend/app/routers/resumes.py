from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import ActivityLog, AtsReport, Candidate, ResumeVersion
from app.schemas import (
    AnalyzeJdRequest,
    GenerateResumeRequest,
    JobDescriptionAnalysis,
    ResumeContentSchema,
    ResumeVersionOut,
    UpdateResumeContentRequest,
)
from app.services.ai_service import (
    analyze_job_description,
    generate_naukri_profile,
    generate_resume_content,
    improve_resume_content,
)
from app.services.ats_analyzer import evaluate_ats_compatibility
from app.services.exporter import export_resume_docx, export_resume_pdf

router = APIRouter(prefix="/api/resumes", tags=["Resumes & ATS"])


def _candidate_to_dict(c: Candidate) -> Dict[str, Any]:
    return {
        "id": c.id,
        "full_name": c.full_name,
        "email": c.email or "",
        "phone": c.phone or "",
        "current_location": c.current_location or "",
        "career_objective": c.career_objective or "",
        "educational_qualification": c.educational_qualification or "",
        "college_university": c.college_university or "",
        "graduation_year": c.graduation_year or "",
        "previous_company": c.previous_company or "",
        "previous_designation": c.previous_designation or "",
        "total_work_experience": c.total_work_experience or "",
        "employment_dates": c.employment_dates or "",
        "career_gap_details": c.career_gap_details or "",
        "technical_skills": c.technical_skills or [],
        "soft_skills": c.soft_skills or [],
        "certifications": c.certifications or [],
        "internship_experience": c.internship_experience or "",
        "projects": c.projects or [],
        "achievements": c.achievements or [],
        "target_job_role": c.target_job_role or "",
        "candidate_category": c.candidate_category or "fresher",
        "experience_level": c.experience_level or "Fresher",
    }


def _log_activity(db: Session, candidate_id: str, candidate_name: str, action: str, details: str):
    db.add(
        ActivityLog(
            candidate_id=candidate_id,
            candidate_name=candidate_name,
            action=action,
            details=details,
        )
    )


@router.post("/analyze-jd")
def analyze_jd_endpoint(
    payload: AnalyzeJdRequest,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidate = db.query(Candidate).filter(Candidate.id == payload.candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    cand_dict = _candidate_to_dict(candidate)
    jd_analysis, ai_mode = analyze_job_description(
        cand_dict, payload.target_job_role, payload.job_description
    )
    return {
        "jd_analysis": jd_analysis.model_dump(),
        "ai_mode": ai_mode,
    }


@router.post("/generate")
def generate_resume_endpoint(
    payload: GenerateResumeRequest,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidate = db.query(Candidate).filter(Candidate.id == payload.candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    cand_dict = _candidate_to_dict(candidate)
    target_role = payload.target_job_role or candidate.target_job_role or "Target Role"
    jd_analysis, _ = analyze_job_description(cand_dict, target_role, payload.job_description)

    resume_content, ai_mode = generate_resume_content(
        cand_dict,
        target_role,
        payload.job_description,
        jd_analysis,
        payload.page_preference,
    )
    naukri_profile, _ = generate_naukri_profile(cand_dict, resume_content, target_role)

    existing_count = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.candidate_id == candidate.id)
        .count()
    )
    version_num = existing_count + 1
    version_title = payload.title.strip() or f"{target_role} - v{version_num}"

    rv = ResumeVersion(
        candidate_id=candidate.id,
        version_number=version_num,
        title=version_title,
        template_name=payload.template_name,
        page_preference=payload.page_preference,
        target_job_role=target_role,
        job_description=payload.job_description,
        jd_analysis=jd_analysis.model_dump(),
        content_json=resume_content.model_dump(),
        naukri_profile_json=naukri_profile.model_dump(),
    )
    db.add(rv)
    db.flush()

    ats_eval = evaluate_ats_compatibility(
        cand_dict, resume_content, payload.job_description, jd_analysis
    )
    report = AtsReport(
        candidate_id=candidate.id,
        resume_version_id=rv.id,
        **ats_eval,
    )
    db.add(report)

    candidate.status = "needs_improvement" if ats_eval["overall_score"] < 75 else "ready"
    _log_activity(
        db,
        candidate.id,
        candidate.full_name,
        "Resume Generated",
        f"Generated {version_title} (Estimated ATS Score: {ats_eval['overall_score']}/100)",
    )
    db.commit()
    db.refresh(rv)
    db.refresh(report)

    return {
        "resume_version": ResumeVersionOut.model_validate(rv).model_dump(),
        "ats_report": report.id,
        "ai_mode": ai_mode,
    }


@router.get("/{version_id}", response_model=ResumeVersionOut)
def get_resume_version(
    version_id: str,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    rv = db.query(ResumeVersion).filter(ResumeVersion.id == version_id).first()
    if not rv:
        raise HTTPException(status_code=404, detail="Resume version not found")
    return rv


@router.put("/{version_id}", response_model=ResumeVersionOut)
def update_resume_version(
    version_id: str,
    payload: UpdateResumeContentRequest,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    rv = db.query(ResumeVersion).filter(ResumeVersion.id == version_id).first()
    if not rv:
        raise HTTPException(status_code=404, detail="Resume version not found")

    if payload.title is not None:
        rv.title = payload.title
    if payload.template_name is not None:
        rv.template_name = payload.template_name
    if payload.page_preference is not None:
        rv.page_preference = payload.page_preference

    if payload.content_json is not None:
        rv.content_json = payload.content_json.model_dump()
        candidate = db.query(Candidate).filter(Candidate.id == rv.candidate_id).first()
        if candidate:
            cand_dict = _candidate_to_dict(candidate)
            jd_analysis = JobDescriptionAnalysis(**(rv.jd_analysis or {}))
            ats_eval = evaluate_ats_compatibility(
                cand_dict, payload.content_json, rv.job_description or "", jd_analysis
            )
            new_report = AtsReport(
                candidate_id=candidate.id,
                resume_version_id=rv.id,
                **ats_eval,
            )
            db.add(new_report)
            naukri, _ = generate_naukri_profile(cand_dict, payload.content_json, rv.target_job_role)
            rv.naukri_profile_json = naukri.model_dump()
            candidate.status = "needs_improvement" if ats_eval["overall_score"] < 75 else "ready"
            _log_activity(
                db,
                candidate.id,
                candidate.full_name,
                "Resume Edited",
                f"Saved manual edits to {rv.title} (Updated ATS Score: {ats_eval['overall_score']}/100)",
            )

    db.commit()
    db.refresh(rv)
    return rv


@router.post("/{version_id}/improve")
def improve_resume_endpoint(
    version_id: str,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    rv = db.query(ResumeVersion).filter(ResumeVersion.id == version_id).first()
    if not rv:
        raise HTTPException(status_code=404, detail="Resume version not found")

    candidate = db.query(Candidate).filter(Candidate.id == rv.candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    cand_dict = _candidate_to_dict(candidate)
    current_content = ResumeContentSchema(**(rv.content_json or {}))
    jd_analysis = JobDescriptionAnalysis(**(rv.jd_analysis or {}))

    latest_before_report = (
        db.query(AtsReport)
        .filter(AtsReport.resume_version_id == rv.id)
        .order_by(AtsReport.created_at.desc())
        .first()
    )
    if latest_before_report:
        before_dict = {
            "id": latest_before_report.id,
            "overall_score": latest_before_report.overall_score,
            "category_scores": latest_before_report.category_scores,
            "what_should_be_improved": latest_before_report.what_should_be_improved,
        }
    else:
        before_eval = evaluate_ats_compatibility(
            cand_dict, current_content, rv.job_description or "", jd_analysis
        )
        before_dict = before_eval

    improved_content, ai_mode = improve_resume_content(
        cand_dict,
        current_content,
        before_dict,
        jd_analysis,
        rv.job_description or "",
    )
    naukri_profile, _ = generate_naukri_profile(cand_dict, improved_content, rv.target_job_role)

    existing_count = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.candidate_id == candidate.id)
        .count()
    )
    new_version_num = existing_count + 1
    new_rv = ResumeVersion(
        candidate_id=candidate.id,
        version_number=new_version_num,
        title=f"{rv.title} (Improved v{new_version_num})",
        template_name=rv.template_name,
        page_preference=rv.page_preference,
        target_job_role=rv.target_job_role,
        job_description=rv.job_description,
        jd_analysis=rv.jd_analysis,
        content_json=improved_content.model_dump(),
        naukri_profile_json=naukri_profile.model_dump(),
        parent_version_id=rv.id,
    )
    db.add(new_rv)
    db.flush()

    after_eval = evaluate_ats_compatibility(
        cand_dict, improved_content, rv.job_description or "", jd_analysis
    )
    after_report = AtsReport(
        candidate_id=candidate.id,
        resume_version_id=new_rv.id,
        **after_eval,
    )
    db.add(after_report)

    candidate.status = "needs_improvement" if after_eval["overall_score"] < 75 else "ready"
    _log_activity(
        db,
        candidate.id,
        candidate.full_name,
        "Resume Improved",
        f"Score updated from {before_dict['overall_score']} to {after_eval['overall_score']}/100",
    )
    db.commit()
    db.refresh(new_rv)
    db.refresh(after_report)

    return {
        "before_score": before_dict["overall_score"],
        "after_score": after_eval["overall_score"],
        "before_report": before_dict,
        "improved_version": ResumeVersionOut.model_validate(new_rv).model_dump(),
        "ai_mode": ai_mode,
    }


@router.post("/{version_id}/naukri")
def regenerate_naukri_endpoint(
    version_id: str,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    rv = db.query(ResumeVersion).filter(ResumeVersion.id == version_id).first()
    if not rv:
        raise HTTPException(status_code=404, detail="Resume version not found")
    candidate = db.query(Candidate).filter(Candidate.id == rv.candidate_id).first()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    cand_dict = _candidate_to_dict(candidate)
    resume_content = ResumeContentSchema(**(rv.content_json or {}))
    naukri, ai_mode = generate_naukri_profile(cand_dict, resume_content, rv.target_job_role)
    rv.naukri_profile_json = naukri.model_dump()
    _log_activity(
        db,
        candidate.id,
        candidate.full_name,
        "Naukri Profile Generated",
        f"Generated Naukri profile fields for {rv.title}",
    )
    db.commit()
    return {
        "naukri_profile": rv.naukri_profile_json,
        "ai_mode": ai_mode,
    }


@router.get("/{version_id}/export/{fmt}")
def export_resume_endpoint(
    version_id: str,
    fmt: str,
    template_name: str = "",
    page_preference: str = "",
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    rv = db.query(ResumeVersion).filter(ResumeVersion.id == version_id).first()
    if not rv:
        raise HTTPException(status_code=404, detail="Resume version not found")

    resume = ResumeContentSchema(**(rv.content_json or {}))
    tpl = template_name or rv.template_name or "classic_ats"
    page_pref = page_preference or rv.page_preference or "one_page"
    safe_name = (resume.full_name or "candidate").replace(" ", "_")

    fmt_lower = fmt.lower()
    if fmt_lower == "pdf":
        data = export_resume_pdf(resume, tpl, page_pref)
        return Response(
            content=data,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}_ATS_Resume.pdf"'},
        )
    if fmt_lower == "docx":
        data = export_resume_docx(resume, tpl, page_pref)
        return Response(
            content=data,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}_ATS_Resume.docx"'},
        )
    raise HTTPException(status_code=400, detail="Format must be 'pdf' or 'docx'")
