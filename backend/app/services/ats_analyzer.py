import re
from typing import Any, Dict, List

from app.schemas import JobDescriptionAnalysis, ResumeContentSchema
from app.services.ai_service import KNOWN_TECH_SKILLS, _dedupe_preserve, _extract_skills_from_text

STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "will", "have", "your",
    "you", "are", "our", "work", "team", "role", "job", "candidate", "skills",
    "experience", "ability", "knowledge", "strong", "good", "using", "based",
    "must", "should", "plus", "preferred", "required", "responsibilities",
    "requirements", "years", "year", "degree", "bachelor", "master", "working",
    "looking", "build", "building", "develop", "developing", "software", "engineer",
    "developer", "support", "including", "across", "within", "well", "high",
    "join", "company", "business", "solution", "solutions", "help", "make",
}


def _resume_plain_text(resume: ResumeContentSchema) -> str:
    parts: List[str] = [
        resume.full_name,
        resume.email,
        resume.phone,
        resume.location,
        resume.professional_headline,
        resume.professional_summary,
        resume.career_gap_note,
    ]
    for cat, skills in resume.technical_skills.items():
        parts.append(f"{cat}: {', '.join(skills)}")
    parts.extend(resume.soft_skills)
    for exp in resume.professional_experience:
        parts.extend([exp.company, exp.role, exp.dates, exp.location, *exp.bullets])
    for proj in resume.project_experience:
        parts.extend([proj.name, proj.role_or_context, *proj.technologies, *proj.bullets])
    for edu in resume.education:
        parts.extend([edu.degree, edu.institution, edu.graduation_year, edu.details])
    parts.extend(resume.certifications)
    parts.extend(resume.internships)
    parts.extend(resume.achievements)
    return "\n".join(p for p in parts if p).strip()


def _extract_jd_keywords(job_description: str, jd_analysis: JobDescriptionAnalysis) -> List[str]:
    base_keywords = list(jd_analysis.required_skills) + list(jd_analysis.preferred_skills)
    if job_description.strip():
        tech_in_jd = _extract_skills_from_text(job_description, KNOWN_TECH_SKILLS)
        base_keywords.extend(tech_in_jd)
        # Only add repeated tokens if we don't already have enough concrete JD skills
        if len(_dedupe_preserve(base_keywords)) < 5:
            tokens = re.findall(r"\b[A-Za-z][A-Za-z0-9+#.\-]{2,}\b", job_description)
            freq: Dict[str, int] = {}
            for tok in tokens:
                low = tok.lower().strip(".,-:")
                if low in STOP_WORDS or len(low) < 3:
                    continue
                freq[low] = freq.get(low, 0) + 1
            top_tokens = [
                k for k, v in sorted(freq.items(), key=lambda x: (-x[1], x[0])) if v >= 2
            ][:6]
            base_keywords.extend(top_tokens)
    return _dedupe_preserve(base_keywords)[:25]


def evaluate_ats_compatibility(
    candidate: Dict[str, Any],
    resume: ResumeContentSchema,
    job_description: str,
    jd_analysis: JobDescriptionAnalysis,
) -> Dict[str, Any]:
    resume_text = _resume_plain_text(resume)
    resume_lower = resume_text.lower()

    # 1. Job description keyword alignment (30 points)
    jd_keywords = _extract_jd_keywords(job_description, jd_analysis)
    matching_keywords: List[str] = []
    missing_keywords: List[str] = []
    if jd_keywords:
        for kw in jd_keywords:
            pat = r"(?<![a-z0-9])" + re.escape(kw.lower()) + r"(?![a-z0-9])"
            if re.search(pat, resume_lower):
                matching_keywords.append(kw)
            else:
                missing_keywords.append(kw)
        kw_ratio = len(matching_keywords) / len(jd_keywords)
        kw_score = round(30 * kw_ratio)
        kw_explanation = (
            f"Matched {len(matching_keywords)} of {len(jd_keywords)} extracted job-description keywords "
            f"({round(kw_ratio * 100)}% alignment)."
        )
    else:
        has_headline = bool(resume.professional_headline.strip())
        has_summary = len(resume.professional_summary.split()) >= 20
        resume_skills_count = sum(len(v) for v in resume.technical_skills.values())
        kw_score = 16
        if has_headline:
            kw_score += 4
        if has_summary:
            kw_score += 5
        if resume_skills_count >= 4:
            kw_score += 5
        kw_score = min(30, kw_score)
        kw_explanation = (
            "No target job description was provided; baseline keyword score assigned from role headline, summary depth, and skill alignment. Paste a JD for exact role matching."
        )

    # 2. Technical skill matching (25 points)
    resume_skills = _dedupe_preserve(
        [s for group in resume.technical_skills.values() for s in group]
    )
    resume_skill_lowers = {s.lower() for s in resume_skills}
    req_and_pref = _dedupe_preserve(jd_analysis.required_skills + jd_analysis.preferred_skills)

    if req_and_pref:
        matched_tech = [s for s in req_and_pref if s.lower() in resume_skill_lowers or s.lower() in resume_lower]
        tech_ratio = len(matched_tech) / len(req_and_pref)
        tech_score = round(25 * tech_ratio)
        tech_explanation = (
            f"Resume demonstrates {len(matched_tech)} of {len(req_and_pref)} required/preferred JD technical skills."
        )
    else:
        skill_count = len(resume_skills)
        tech_score = min(25, round((min(skill_count, 10) / 10) * 25))
        tech_explanation = (
            f"Listed {skill_count} categorized technical skills on the resume without an active JD comparison."
        )

    # Identify verified candidate skills not prominently highlighted in summary/experience/projects
    body_text = " ".join([
        resume.professional_summary,
        " ".join(b for e in resume.professional_experience for b in e.bullets),
        " ".join(b for p in resume.project_experience for b in p.bullets),
    ]).lower()
    unhighlighted_skills = [
        s for s in (candidate.get("technical_skills") or [])
        if s.lower() not in body_text
    ]

    # 3. Relevant experience (20 points)
    exp_score = 0
    exp_notes: List[str] = []
    category = candidate.get("candidate_category", "fresher")
    has_work = len(resume.professional_experience) > 0
    has_projects = len(resume.project_experience) > 0
    has_internships = len(resume.internships) > 0

    if has_work:
        exp_score += 10
        all_bullets = [b for e in resume.professional_experience for b in e.bullets]
        if len(all_bullets) >= 2:
            exp_score += 4
        else:
            exp_notes.append("Add more action-oriented bullet points to professional experience.")
    elif category in {"fresher", "non_it_to_it"}:
        proj_bullets = [b for p in resume.project_experience for b in p.bullets]
        if has_projects or has_internships:
            exp_score += 12
            if len(proj_bullets) >= 2 or (has_projects and has_internships):
                exp_score += 2
            exp_notes.append("Fresher/career-switcher evaluated on project and internship depth.")
        else:
            exp_notes.append("Add internships or detailed technical projects to demonstrate practical readiness.")
    else:
        exp_notes.append("Include relevant professional experience or practical project engagements.")

    if has_projects:
        exp_score += 4
    else:
        exp_notes.append("Include at least 1-2 structured projects with technologies and outcomes.")

    if has_internships or resume.certifications:
        exp_score += 2
    if category in {"career_gap", "returning_to_work"} and resume.career_gap_note:
        exp_score = min(20, exp_score + 2)

    exp_score = min(20, exp_score)
    exp_explanation = (
        f"Scored {exp_score}/20 based on role experience ({len(resume.professional_experience)} entries), "
        f"projects ({len(resume.project_experience)}), and practical/internship context."
    )

    # 4. Resume structure and formatting (15 points)
    formatting_issues: List[str] = []
    missing_sections: List[str] = []
    struct_score = 15

    if not resume.professional_headline:
        struct_score -= 2
        missing_sections.append("Professional Resume Headline")
    if not resume.professional_summary:
        struct_score -= 3
        missing_sections.append("Professional Summary")
    if not resume.technical_skills:
        struct_score -= 3
        missing_sections.append("Technical Skills")
    if not resume.education:
        struct_score -= 3
        missing_sections.append("Education")
    if not has_work and not has_projects and not has_internships:
        struct_score -= 3
        missing_sections.append("Experience or Project Experience")

    if any(ch in resume_text for ch in ["|", "★", "✓", "➤", "▪"]) and len(resume_text.split("|")) > 6:
        formatting_issues.append("Avoid excessive pipe/decorative symbols in body bullets; use clean plain bullets.")
        struct_score -= 1

    if len(resume.professional_summary.split()) > 95:
        formatting_issues.append("Professional summary is over 95 words; tighten for faster recruiter and ATS scan.")
        struct_score -= 1

    struct_score = max(0, min(15, struct_score))
    struct_explanation = (
        "Single-column ATS-friendly structure with standard section headings (no tables, graphics, or photos)."
        if not missing_sections and not formatting_issues
        else f"Deducted points for missing sections ({len(missing_sections)}) or formatting alerts ({len(formatting_issues)})."
    )

    # 5. Completeness and readability (10 points)
    read_score = 10
    if not resume.full_name or not resume.email or not resume.phone:
        read_score -= 3
        formatting_issues.append("Ensure full name, email, and phone number are complete in the header.")
    if not resume.location:
        read_score -= 1
    word_count = len(resume_text.split())
    if word_count < 120:
        read_score -= 3
        formatting_issues.append("Resume content is too brief (<120 words); expand verified project or role details.")
    elif word_count > 950:
        read_score -= 2
        formatting_issues.append("Resume exceeds ~950 words; tighten phrasing to preserve readability.")

    action_verbs = ("built", "developed", "engineered", "designed", "implemented", "led", "delivered", "managed", "created", "analyzed", "automated", "tested", "deployed", "streamlined", "executed", "performed")
    all_role_bullets = [b for e in resume.professional_experience for b in e.bullets] + [
        b for p in resume.project_experience for b in p.bullets
    ]
    exp_improvements: List[str] = []
    if all_role_bullets:
        weak_bullets = [b for b in all_role_bullets if not b.strip().lower().startswith(action_verbs)]
        if weak_bullets:
            read_score -= 1
            exp_improvements.append(
                f"{len(weak_bullets)} bullet point(s) can start with stronger action verbs (e.g., Developed, Implemented, Engineered)."
            )
    else:
        exp_improvements.append("Add action-oriented bullet points describing tasks, tools used, and verified outcomes.")

    read_score = max(0, min(10, read_score))
    read_explanation = (
        f"Evaluated contact completeness, word count ({word_count} words), and bullet action-verb clarity."
    )

    overall_score = max(0, min(100, kw_score + tech_score + exp_score + struct_score + read_score))

    # Build "What Should Be Improved?" & Actionable Recommendations
    what_should_be_improved: List[str] = []
    recommendations: List[str] = []

    if unhighlighted_skills:
        what_should_be_improved.append(
            f"Highlight verified technical skills inside your summary or project bullets: {', '.join(unhighlighted_skills[:6])}."
        )
    if missing_keywords:
        what_should_be_improved.append(
            f"Missing job-description keywords ({', '.join(missing_keywords[:6])}) — add only if the candidate genuinely has those skills."
        )
    if not resume.professional_summary or len(resume.professional_summary.split()) < 25:
        what_should_be_improved.append("Strengthen the professional summary to clearly connect verified skills with the target job role.")
    if not resume.project_experience:
        what_should_be_improved.append("Add detailed project descriptions including tools, architecture, and verified contributions.")
    if exp_improvements:
        what_should_be_improved.extend(exp_improvements)
    if formatting_issues:
        what_should_be_improved.extend(formatting_issues)
    if not candidate.get("achievements"):
        what_should_be_improved.append("Include measurable achievements only if the candidate confirms verified metrics or awards.")

    if not what_should_be_improved:
        what_should_be_improved.append("Resume is well-structured and aligned. Review wording manually before final export.")

    recommendations = _dedupe_preserve(what_should_be_improved + exp_notes)

    category_scores = {
        "keyword_alignment": {
            "score": kw_score,
            "max_score": 30,
            "label": "Job Description Keyword Alignment",
            "explanation": kw_explanation,
        },
        "technical_skills": {
            "score": tech_score,
            "max_score": 25,
            "label": "Technical Skill Matching",
            "explanation": tech_explanation,
        },
        "relevant_experience": {
            "score": exp_score,
            "max_score": 20,
            "label": "Relevant Experience",
            "explanation": exp_explanation,
        },
        "structure_formatting": {
            "score": struct_score,
            "max_score": 15,
            "label": "Resume Structure & Formatting",
            "explanation": struct_explanation,
        },
        "completeness_readability": {
            "score": read_score,
            "max_score": 10,
            "label": "Completeness & Readability",
            "explanation": read_explanation,
        },
    }

    return {
        "overall_score": overall_score,
        "category_scores": category_scores,
        "matching_keywords": matching_keywords,
        "missing_keywords": missing_keywords,
        "unhighlighted_skills": unhighlighted_skills,
        "formatting_issues": formatting_issues,
        "missing_sections": missing_sections,
        "experience_improvements": exp_improvements,
        "recommendations": recommendations,
        "what_should_be_improved": what_should_be_improved,
        "disclaimer": (
            "Estimated ATS Compatibility Score: Calculated transparently from weighted rubric criteria (30/25/20/15/10). "
            "This is NOT an official score from any employer's proprietary ATS."
        ),
    }
