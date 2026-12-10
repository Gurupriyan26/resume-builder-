import uuid
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import get_settings
from app.database import get_db
from app.models import ActivityLog, AtsReport, Candidate, ResumeVersion, UploadedResume
from app.schemas import (
    AnalyzeJdRequest,
    AssistantChatRequest,
    CoachRequest,
    GenerateResumeRequest,
    ImproveResumeRequest,
    JobDescriptionAnalysis,
    ResumeContentSchema,
    ResumeVersionOut,
    UpdateResumeContentRequest,
)
from app.services.ai_service import (
    _dedupe_preserve,
    _fallback_naukri_profile,
    analyze_job_description,
    chat_resume_assistant,
    extract_candidate_profile,
    generate_naukri_profile,
    generate_resume_content,
    generate_shortlisting_coach,
    improve_resume_content,
)
from app.services.ats_analyzer import evaluate_ats_compatibility
from app.services.exporter import export_resume_docx, export_resume_pdf
from app.services.parser import extract_resume_text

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


@router.post("/assistant-chat")
def assistant_chat_endpoint(
    payload: AssistantChatRequest,
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidate: Optional[Candidate] = None
    rv: Optional[ResumeVersion] = None
    cand_dict = None
    resume_json = None
    report_dict = None
    target_role = payload.target_job_role.strip()
    jd_text = payload.job_description.strip()

    if payload.candidate_id:
        candidate = db.query(Candidate).filter(Candidate.id == payload.candidate_id).first()
        if candidate:
            cand_dict = _candidate_to_dict(candidate)
            if not target_role:
                target_role = candidate.target_job_role or ""

    if payload.resume_version_id:
        rv = db.query(ResumeVersion).filter(ResumeVersion.id == payload.resume_version_id).first()
        if rv:
            resume_json = rv.content_json or {}
            if not target_role:
                target_role = rv.target_job_role or ""
            if not jd_text:
                jd_text = rv.job_description or ""
            if not candidate:
                candidate = db.query(Candidate).filter(Candidate.id == rv.candidate_id).first()
                if candidate:
                    cand_dict = _candidate_to_dict(candidate)
            latest_rep = (
                db.query(AtsReport)
                .filter(AtsReport.resume_version_id == rv.id)
                .order_by(AtsReport.created_at.desc())
                .first()
            )
            if latest_rep:
                report_dict = {
                    "overall_score": latest_rep.overall_score,
                    "category_scores": latest_rep.category_scores,
                    "missing_keywords": latest_rep.missing_keywords,
                    "unhighlighted_skills": latest_rep.unhighlighted_skills,
                    "what_should_be_improved": latest_rep.what_should_be_improved,
                }

    msg_dicts = [{"role": m.role, "content": m.content} for m in payload.messages]
    result, ai_mode = chat_resume_assistant(
        messages=msg_dicts,
        candidate=cand_dict,
        resume_content=resume_json,
        ats_report=report_dict,
        target_job_role=target_role,
        job_description=jd_text,
    )

    action_executed = "reply_only"
    new_candidate_id = candidate.id if candidate else None
    new_version_id = rv.id if rv else None
    ats_score: Optional[int] = report_dict.get("overall_score") if report_dict else None
    navigate_to: Optional[str] = None
    resolved_role = result.target_job_role.strip() or target_role
    resolved_jd = result.job_description.strip() or jd_text

    if result.action == "create_candidate" and result.candidate_fields:
        cf = result.candidate_fields.model_dump(exclude_none=True)
        if not cf.get("full_name"):
            cf["full_name"] = "New Candidate"
        if "projects" in cf and cf["projects"]:
            cf["projects"] = [p.model_dump() if hasattr(p, "model_dump") else p for p in cf["projects"]]
        new_cand = Candidate(**cf)
        if resolved_role and not new_cand.target_job_role:
            new_cand.target_job_role = resolved_role
        db.add(new_cand)
        db.flush()
        _log_activity(
            db,
            new_cand.id,
            new_cand.full_name,
            "Copilot Created Candidate",
            f"Created profile for {new_cand.full_name} via AI Copilot",
        )
        new_rv, new_rep, _ = _build_and_score_resume(
            db=db,
            candidate=new_cand,
            target_role=resolved_role or new_cand.target_job_role,
            job_description=resolved_jd,
            template_name=result.template_name or "classic_ats",
            page_preference=result.page_preference or "one_page",
        )
        db.commit()
        action_executed = "create_candidate_and_resume"
        new_candidate_id = new_cand.id
        new_version_id = new_rv.id
        ats_score = new_rep.overall_score
        navigate_to = f"/preview?candidateId={new_cand.id}&versionId={new_rv.id}"

    elif result.action == "update_candidate" and candidate:
        updates = result.candidate_fields.model_dump(exclude_none=True) if result.candidate_fields else {}
        for field, val in updates.items():
            if val not in ("", None, []):
                setattr(candidate, field, val)
        if result.skills_to_add:
            candidate.technical_skills = _dedupe_preserve(
                list(candidate.technical_skills or []) + list(result.skills_to_add)
            )
        _log_activity(
            db,
            candidate.id,
            candidate.full_name,
            "Copilot Updated Profile",
            "Updated candidate profile directly from AI Copilot",
        )
        db.commit()
        action_executed = "update_candidate"
        navigate_to = f"/candidates/{candidate.id}"

    elif result.action == "generate_resume" and candidate:
        new_rv, new_rep, _ = _build_and_score_resume(
            db=db,
            candidate=candidate,
            target_role=resolved_role,
            job_description=resolved_jd,
            template_name=result.template_name or "classic_ats",
            page_preference=result.page_preference or "one_page",
        )
        db.commit()
        action_executed = "generate_resume"
        new_version_id = new_rv.id
        ats_score = new_rep.overall_score
        navigate_to = f"/preview?candidateId={candidate.id}&versionId={new_rv.id}"

    elif result.action == "improve_or_edit_resume" and candidate and rv:
        cand_dict = _candidate_to_dict(candidate)
        current_content = ResumeContentSchema(**(rv.content_json or {}))
        jd_analysis = (
            analyze_job_description(cand_dict, resolved_role, resolved_jd)[0]
            if resolved_jd != (rv.job_description or "")
            else JobDescriptionAnalysis(**(rv.jd_analysis or {}))
        )
        before_eval = report_dict or evaluate_ats_compatibility(
            cand_dict, current_content, resolved_jd, jd_analysis
        )
        improved_content, _ = improve_resume_content(
            cand_dict,
            current_content,
            before_eval,
            jd_analysis,
            resolved_jd,
            custom_instruction=result.optimization_instruction or msg_dicts[-1]["content"],
        )
        naukri_profile = _fallback_naukri_profile(cand_dict, improved_content, resolved_role)
        existing_count = (
            db.query(ResumeVersion).filter(ResumeVersion.candidate_id == candidate.id).count()
        )
        new_num = existing_count + 1
        new_rv = ResumeVersion(
            candidate_id=candidate.id,
            version_number=new_num,
            title=f"{rv.title} (Copilot v{new_num})",
            template_name=result.template_name or rv.template_name,
            page_preference=result.page_preference or rv.page_preference,
            target_job_role=resolved_role,
            job_description=resolved_jd,
            jd_analysis=jd_analysis.model_dump(),
            content_json=improved_content.model_dump(),
            naukri_profile_json=naukri_profile.model_dump(),
            parent_version_id=rv.id,
        )
        db.add(new_rv)
        db.flush()
        after_eval = evaluate_ats_compatibility(cand_dict, improved_content, resolved_jd, jd_analysis)
        after_rep = AtsReport(candidate_id=candidate.id, resume_version_id=new_rv.id, **after_eval)
        db.add(after_rep)
        candidate.status = "needs_improvement" if after_eval["overall_score"] < 75 else "ready"
        _log_activity(
            db,
            candidate.id,
            candidate.full_name,
            "Copilot Optimized Resume",
            f"Updated {new_rv.title} (Score: {before_eval.get('overall_score', 0)} -> {after_eval['overall_score']}/100)",
        )
        db.commit()
        action_executed = "improve_or_edit_resume"
        new_version_id = new_rv.id
        ats_score = after_eval["overall_score"]
        navigate_to = f"/preview?candidateId={candidate.id}&versionId={new_rv.id}"

    return {
        "action_executed": action_executed,
        "reply": result.reply,
        "quick_ideas": result.quick_ideas,
        "recommended_changes": result.recommended_changes,
        "candidate_id": new_candidate_id,
        "resume_version_id": new_version_id,
        "ats_score": ats_score,
        "navigate_to": navigate_to,
        "ai_mode": ai_mode,
    }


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


def _build_and_score_resume(
    db: Session,
    candidate: Candidate,
    target_role: str,
    job_description: str,
    template_name: str,
    page_preference: str,
    title: str = "",
) -> tuple[ResumeVersion, AtsReport, str]:
    cand_dict = _candidate_to_dict(candidate)
    resolved_role = target_role or candidate.target_job_role or "Target Role"
    jd_analysis, _ = analyze_job_description(cand_dict, resolved_role, job_description)

    resume_content, ai_mode = generate_resume_content(
        cand_dict,
        resolved_role,
        job_description,
        jd_analysis,
        page_preference,
    )
    naukri_profile = _fallback_naukri_profile(cand_dict, resume_content, resolved_role)

    existing_count = (
        db.query(ResumeVersion)
        .filter(ResumeVersion.candidate_id == candidate.id)
        .count()
    )
    version_num = existing_count + 1
    version_title = title.strip() or f"{resolved_role} - v{version_num}"

    rv = ResumeVersion(
        candidate_id=candidate.id,
        version_number=version_num,
        title=version_title,
        template_name=template_name,
        page_preference=page_preference,
        target_job_role=resolved_role,
        job_description=job_description,
        jd_analysis=jd_analysis.model_dump(),
        content_json=resume_content.model_dump(),
        naukri_profile_json=naukri_profile.model_dump(),
    )
    db.add(rv)
    db.flush()

    ats_eval = evaluate_ats_compatibility(
        cand_dict, resume_content, job_description, jd_analysis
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
    return rv, report, ai_mode


@router.post("/upload-and-generate")
async def upload_and_generate_endpoint(
    file: UploadFile = File(...),
    target_job_role: str = Form(""),
    job_description: str = Form(""),
    template_name: str = Form("classic_ats"),
    page_preference: str = Form("one_page"),
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    filename = file.filename or "resume.pdf"
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext not in {"pdf", "docx"}:
        raise HTTPException(status_code=400, detail="Only PDF and DOCX files are supported.")

    settings = get_settings()
    cand_id = str(uuid.uuid4())
    cand_dir = settings.upload_path / cand_id
    cand_dir.mkdir(parents=True, exist_ok=True)
    stored_path = cand_dir / f"{uuid.uuid4()}_{Path(filename).name}"
    stored_path.write_bytes(await file.read())

    raw_text = extract_resume_text(stored_path, ext)
    extracted, _ = extract_candidate_profile(raw_text)
    ext_data = extracted.model_dump()
    fallback_name = Path(filename).stem.replace("_", " ").replace("-", " ").strip() or "Candidate"
    resolved_name = ext_data.get("full_name") or fallback_name
    resolved_role = target_job_role.strip() or ext_data.get("target_job_role") or ""

    candidate = Candidate(
        id=cand_id,
        full_name=resolved_name,
        email=ext_data.get("email", ""),
        phone=ext_data.get("phone", ""),
        current_location=ext_data.get("current_location", ""),
        career_objective=ext_data.get("career_objective", ""),
        educational_qualification=ext_data.get("educational_qualification", ""),
        college_university=ext_data.get("college_university", ""),
        graduation_year=ext_data.get("graduation_year", ""),
        previous_company=ext_data.get("previous_company", ""),
        previous_designation=ext_data.get("previous_designation", ""),
        total_work_experience=ext_data.get("total_work_experience", ""),
        employment_dates=ext_data.get("employment_dates", ""),
        career_gap_details=ext_data.get("career_gap_details", ""),
        technical_skills=ext_data.get("technical_skills", []),
        soft_skills=ext_data.get("soft_skills", []),
        certifications=ext_data.get("certifications", []),
        internship_experience=ext_data.get("internship_experience", ""),
        projects=ext_data.get("projects", []),
        achievements=ext_data.get("achievements", []),
        target_job_role=resolved_role,
        candidate_category=ext_data.get("candidate_category", "fresher"),
        experience_level=ext_data.get("experience_level", "Fresher"),
        missing_info_questions=ext_data.get("missing_info_questions", []),
        status="pending_review",
    )
    db.add(candidate)
    db.flush()

    db.add(
        UploadedResume(
            candidate_id=candidate.id,
            filename=Path(filename).name,
            file_path=str(stored_path),
            file_type=ext,
            extracted_text=raw_text,
        )
    )
    _log_activity(
        db,
        candidate.id,
        candidate.full_name,
        "Quick Resume Upload",
        f"Uploaded {Path(filename).name} and converted directly to ATS resume",
    )

    rv, report, ai_mode = _build_and_score_resume(
        db=db,
        candidate=candidate,
        target_role=resolved_role,
        job_description=job_description,
        template_name=template_name,
        page_preference=page_preference,
    )
    db.commit()
    db.refresh(rv)
    db.refresh(report)

    return {
        "candidate_id": candidate.id,
        "resume_version": ResumeVersionOut.model_validate(rv).model_dump(),
        "ats_report": report.id,
        "missing_info_questions": candidate.missing_info_questions or [],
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

    rv, report, ai_mode = _build_and_score_resume(
        db=db,
        candidate=candidate,
        target_role=payload.target_job_role,
        job_description=payload.job_description,
        template_name=payload.template_name,
        page_preference=payload.page_preference,
        title=payload.title,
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
            naukri = _fallback_naukri_profile(cand_dict, payload.content_json, rv.target_job_role)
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


@router.post("/{version_id}/coach")
def coach_resume_endpoint(
    version_id: str,
    payload: CoachRequest = Body(default_factory=CoachRequest),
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
    jd_text = payload.job_description.strip() or rv.job_description or ""
    target_role = payload.target_job_role.strip() or rv.target_job_role or candidate.target_job_role or ""
    jd_analysis = (
        analyze_job_description(cand_dict, target_role, jd_text)[0]
        if payload.job_description.strip()
        else JobDescriptionAnalysis(**(rv.jd_analysis or {}))
    )

    latest_report = (
        db.query(AtsReport)
        .filter(AtsReport.resume_version_id == rv.id)
        .order_by(AtsReport.created_at.desc())
        .first()
    )
    if latest_report and not payload.job_description.strip():
        report_dict = {
            "overall_score": latest_report.overall_score,
            "category_scores": latest_report.category_scores,
            "matching_keywords": latest_report.matching_keywords,
            "missing_keywords": latest_report.missing_keywords,
            "unhighlighted_skills": latest_report.unhighlighted_skills,
            "what_should_be_improved": latest_report.what_should_be_improved,
        }
    else:
        report_dict = evaluate_ats_compatibility(cand_dict, resume_content, jd_text, jd_analysis)

    coach, ai_mode = generate_shortlisting_coach(
        cand_dict,
        resume_content,
        report_dict,
        jd_analysis,
        jd_text,
        payload.question,
    )
    return {
        "coach": coach.model_dump(),
        "ai_mode": ai_mode,
    }


@router.post("/{version_id}/improve")
def improve_resume_endpoint(
    version_id: str,
    payload: Optional[ImproveResumeRequest] = Body(default=None),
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
    jd_text = (payload.job_description if payload and payload.job_description is not None else rv.job_description) or ""
    target_role = (payload.target_job_role if payload and payload.target_job_role else rv.target_job_role) or ""
    custom_instruction = payload.custom_instruction if payload else ""

    if payload and payload.job_description is not None:
        jd_analysis, _ = analyze_job_description(cand_dict, target_role, jd_text)
    else:
        jd_analysis = JobDescriptionAnalysis(**(rv.jd_analysis or {}))

    latest_before_report = (
        db.query(AtsReport)
        .filter(AtsReport.resume_version_id == rv.id)
        .order_by(AtsReport.created_at.desc())
        .first()
    )
    if latest_before_report and not (payload and payload.job_description is not None):
        before_dict = {
            "id": latest_before_report.id,
            "overall_score": latest_before_report.overall_score,
            "category_scores": latest_before_report.category_scores,
            "missing_keywords": latest_before_report.missing_keywords,
            "unhighlighted_skills": latest_before_report.unhighlighted_skills,
            "what_should_be_improved": latest_before_report.what_should_be_improved,
        }
    else:
        before_dict = evaluate_ats_compatibility(
            cand_dict, current_content, jd_text, jd_analysis
        )

    improved_content, ai_mode = improve_resume_content(
        cand_dict,
        current_content,
        before_dict,
        jd_analysis,
        jd_text,
        custom_instruction=custom_instruction,
    )
    naukri_profile = _fallback_naukri_profile(cand_dict, improved_content, target_role)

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
        target_job_role=target_role,
        job_description=jd_text,
        jd_analysis=jd_analysis.model_dump(),
        content_json=improved_content.model_dump(),
        naukri_profile_json=naukri_profile.model_dump(),
        parent_version_id=rv.id,
    )
    db.add(new_rv)
    db.flush()

    after_eval = evaluate_ats_compatibility(
        cand_dict, improved_content, jd_text, jd_analysis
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
