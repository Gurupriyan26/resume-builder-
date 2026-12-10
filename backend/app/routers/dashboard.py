from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import ActivityLog, AtsReport, Candidate, ResumeVersion
from app.schemas import CandidateSummaryOut, DashboardStatsResponse
from app.services.ai_service import get_ai_mode

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("", response_model=DashboardStatsResponse)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    _user: str = Depends(get_current_user),
):
    candidates = db.query(Candidate).order_by(Candidate.updated_at.desc()).all()
    resumes_count = db.query(ResumeVersion).count()
    reports = db.query(AtsReport).order_by(AtsReport.created_at.desc()).all()

    latest_score_by_candidate: dict[str, int] = {}
    for rep in reports:
        if rep.candidate_id not in latest_score_by_candidate:
            latest_score_by_candidate[rep.candidate_id] = rep.overall_score

    resume_count_by_candidate: dict[str, int] = {}
    for rv in db.query(ResumeVersion.candidate_id).all():
        resume_count_by_candidate[rv.candidate_id] = resume_count_by_candidate.get(rv.candidate_id, 0) + 1

    pending_review = 0
    needing_improvements: list[CandidateSummaryOut] = []

    for c in candidates:
        rcount = resume_count_by_candidate.get(c.id, 0)
        lscore = latest_score_by_candidate.get(c.id)
        if c.status == "pending_review" or rcount == 0:
            pending_review += 1
        if (lscore is not None and lscore < 75) or c.status == "needs_improvement":
            summary = CandidateSummaryOut(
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
                resume_count=rcount,
                latest_ats_score=lscore,
            )
            needing_improvements.append(summary)

    scores = list(latest_score_by_candidate.values())
    avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0

    logs = (
        db.query(ActivityLog)
        .order_by(ActivityLog.created_at.desc())
        .limit(12)
        .all()
    )
    recent_activity = [
        {
            "id": log.id,
            "candidate_id": log.candidate_id,
            "candidate_name": log.candidate_name,
            "action": log.action,
            "details": log.details,
            "created_at": log.created_at.isoformat() if log.created_at else "",
        }
        for log in logs
    ]

    return DashboardStatsResponse(
        total_candidates_processed=len(candidates),
        resumes_generated=resumes_count,
        resumes_pending_review=pending_review,
        average_compatibility_score=avg_score,
        candidates_needing_improvements=needing_improvements[:8],
        recent_activity=recent_activity,
        ai_mode=get_ai_mode(),
    )
