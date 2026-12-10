import json
import re
from typing import Any, Dict, List, Optional, Tuple, Type, TypeVar
from openai import OpenAI
from pydantic import BaseModel

from app.config import get_settings
from app.schemas import (
    AssistantChatPayload,
    EducationEntry,
    ExperienceEntry,
    ExtractedProfilePayload,
    JobDescriptionAnalysis,
    NaukriProfileSchema,
    ProjectItem,
    ProjectResumeEntry,
    ResumeContentSchema,
    ShortlistingCoachResponse,
)

KNOWN_TECH_SKILLS = [
    "Python", "Java", "JavaScript", "TypeScript", "C++", "C#", "Go", "Rust", "SQL",
    "HTML", "CSS", "React", "Next.js", "Angular", "Vue.js", "Node.js", "Express",
    "FastAPI", "Django", "Flask", "Spring Boot", ".NET", "PostgreSQL", "MySQL",
    "MongoDB", "Redis", "Supabase", "Firebase", "AWS", "Azure", "GCP", "Docker",
    "Kubernetes", "Terraform", "Git", "GitHub", "CI/CD", "Jenkins", "Linux",
    "REST API", "GraphQL", "Microservices", "Tailwind CSS", "Bootstrap",
    "Pandas", "NumPy", "Scikit-learn", "PyTorch", "TensorFlow", "Machine Learning",
    "NLP", "LLM", "OpenAI", "LangChain", "Power BI", "Tableau", "Excel",
    "Selenium", "Playwright", "Cypress", "Pytest", "Jest", "JIRA", "Agile", "Scrum",
]

KNOWN_SOFT_SKILLS = [
    "Communication", "Team Collaboration", "Problem Solving", "Analytical Thinking",
    "Leadership", "Time Management", "Adaptability", "Stakeholder Management",
    "Critical Thinking", "Attention to Detail", "Mentoring", "Documentation",
]

CATEGORY_GUIDANCE = {
    "fresher": (
        "Candidate is a Fresher. Emphasize academic background, internships, hands-on projects, "
        "technical skills, and certifications. Do NOT invent full-time corporate work experience."
    ),
    "experienced_it": (
        "Candidate is an Experienced IT Professional. Emphasize technical ownership, architecture, "
        "delivery, collaboration, and verified achievements."
    ),
    "career_gap": (
        "Candidate has a Career Gap. Present the employment timeline honestly and professionally. "
        "Include a concise, constructive career_gap_note explaining upskilling or readiness without "
        "hiding dates or fabricating interim employment."
    ),
    "non_it_to_it": (
        "Candidate is transitioning from Non-IT to IT. Identify transferable skills from prior work "
        "(analysis, communication, operations, client handling) and highlight relevant technical training, "
        "certifications, and projects clearly as Projects/Certifications/Training — NEVER present training "
        "or bootcamps as professional employment."
    ),
    "it_switch": (
        "Candidate is switching between IT companies. Highlight adaptable engineering practices, "
        "target-role alignment, and proven technical delivery."
    ),
    "returning_to_work": (
        "Candidate is returning to work after a break. Present prior career accomplishments and recent "
        "upskilling/projects confidently and honestly, with a clear career_gap_note."
    ),
}

PRIVACY_SYSTEM_RULE = (
    "STRICT TRUTHFULNESS & PRIVACY RULES:\n"
    "1. Never invent, extrapolate, or fabricate companies, roles, dates, skills, certifications, projects, or numerical metrics.\n"
    "2. Only use facts explicitly present in the candidate profile or confirmed by the candidate.\n"
    "3. Never add missing job-description skills unless they already exist in the candidate's verified profile.\n"
    "4. Use single-column, plain ATS-friendly wording with standard section content (no markdown tables, emojis, or decorative symbols)."
)


T = TypeVar("T", bound=BaseModel)


def get_ai_mode() -> str:
    return "openai" if get_settings().openai_enabled else "fallback"


def _get_openai_client() -> Optional[OpenAI]:
    settings = get_settings()
    if not settings.openai_enabled:
        return None
    base_url = (settings.openai_base_url or "").strip()
    if base_url:
        return OpenAI(
            api_key=settings.openai_api_key,
            base_url=base_url,
            timeout=18.0,
            max_retries=1,
        )
    return OpenAI(
        api_key=settings.openai_api_key,
        timeout=18.0,
        max_retries=1,
    )


def _call_structured_llm(
    system_prompt: str,
    user_prompt: str,
    schema_cls: Type[T],
    temperature: float = 0.1,
    history_messages: Optional[List[Dict[str, str]]] = None,
) -> Optional[T]:
    client = _get_openai_client()
    if not client:
        return None
    settings = get_settings()
    is_official_openai = not (settings.openai_base_url or "").strip()
    convo = list(history_messages or [])
    if user_prompt:
        convo.append({"role": "user", "content": user_prompt})

    messages = [{"role": "system", "content": system_prompt}, *convo]

    if is_official_openai:
        try:
            completion = client.beta.chat.completions.parse(
                model=settings.openai_model,
                temperature=temperature,
                store=False,
                messages=messages,
                response_format=schema_cls,
            )
            parsed = completion.choices[0].message.parsed
            if parsed:
                return parsed
        except Exception:
            pass

    # JSON-object structured mode for OpenAI-compatible providers (Groq / Gemini / Ollama)
    try:
        schema_json = json.dumps(schema_cls.model_json_schema())
        fallback_messages = [
            {
                "role": "system",
                "content": f"{system_prompt}\nReturn ONLY valid JSON matching this JSON Schema:\n{schema_json}",
            },
            *convo,
        ]
        res = client.chat.completions.create(
            model=settings.openai_model,
            temperature=temperature,
            messages=fallback_messages,
            response_format={"type": "json_object"},
        )
        raw = res.choices[0].message.content or ""
        if raw:
            return schema_cls.model_validate_json(raw)
    except Exception:
        pass

    return None


def _dedupe_preserve(items: List[str]) -> List[str]:
    seen = set()
    result: List[str] = []
    for item in items:
        clean = item.strip()
        if clean and clean.lower() not in seen:
            seen.add(clean.lower())
            result.append(clean)
    return result


def _extract_skills_from_text(text: str, catalog: List[str]) -> List[str]:
    found: List[str] = []
    lower_text = text.lower()
    for skill in catalog:
        pattern = r"(?<![a-z0-9])" + re.escape(skill.lower()) + r"(?![a-z0-9])"
        if re.search(pattern, lower_text):
            found.append(skill)
    return _dedupe_preserve(found)


def _compute_missing_questions(profile: Dict[str, Any]) -> List[str]:
    questions: List[str] = []
    if not profile.get("email"):
        questions.append("What is the candidate's email address?")
    if not profile.get("phone"):
        questions.append("What is the candidate's contact phone number?")
    if not profile.get("current_location"):
        questions.append("What is the candidate's current city/location?")
    if not profile.get("target_job_role"):
        questions.append("What target job role is the candidate applying for?")
    if not profile.get("educational_qualification") or not profile.get("college_university"):
        questions.append("Please confirm the candidate's highest educational qualification and institution.")
    if not profile.get("graduation_year"):
        questions.append("What is the candidate's graduation year?")
    category = profile.get("candidate_category", "fresher")
    if category in {"experienced_it", "it_switch", "career_gap", "returning_to_work"}:
        if not profile.get("previous_company") or not profile.get("employment_dates"):
            questions.append("Please confirm previous company name(s), designation, and exact employment dates.")
    if category in {"career_gap", "returning_to_work"} and not profile.get("career_gap_details"):
        questions.append("Please provide honest context on the career gap or break (e.g., upskilling, family break, dates).")
    if not profile.get("technical_skills"):
        questions.append("Which verified technical skills should be listed for this candidate?")
    return questions


def _fallback_extract_profile(raw_text: str) -> ExtractedProfilePayload:
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    full_name = ""
    for line in lines[:5]:
        if "@" not in line and not re.search(r"\d{5,}", line) and len(line.split()) <= 5:
            if not any(h in line.lower() for h in ["resume", "curriculum vitae", "cv", "profile", "summary"]):
                full_name = line.title() if line.isupper() else line
                break

    email_match = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", raw_text)
    phone_match = re.search(r"(\+?\d[\d\s\-()]{8,16}\d)", raw_text)

    email = email_match.group(0) if email_match else ""
    phone = phone_match.group(1).strip() if phone_match else ""

    location = ""
    loc_match = re.search(
        r"(?:Location|Address|City)\s*[:\-]\s*([A-Za-z0-9 ,.-]{2,60})",
        raw_text,
        re.IGNORECASE,
    )
    if loc_match:
        location = loc_match.group(1).strip()

    grad_year = ""
    edu_qual = ""
    college = ""
    degree_patterns = [
        r"(B\.?\s?Tech|B\.?\s?E\.?|M\.?\s?Tech|M\.?\s?E\.?|BCA|MCA|B\.?\s?Sc|M\.?\s?Sc|MBA|BBA|Bachelor[^,\n]*|Master[^,\n]*|Diploma[^,\n]*)",
    ]
    for pat in degree_patterns:
        m = re.search(pat, raw_text, re.IGNORECASE)
        if m:
            edu_qual = m.group(1).strip()
            break

    for line in lines:
        if any(w in line.lower() for w in ["university", "college", "institute", "school of"]):
            college = line[:160]
            year_m = re.search(r"\b(19\d{2}|20\d{2})\b", line)
            if year_m:
                grad_year = year_m.group(1)
            break

    if not grad_year:
        edu_idx = raw_text.lower().find("education")
        if edu_idx != -1:
            ym = re.search(r"\b(19\d{2}|20\d{2})\b", raw_text[edu_idx:edu_idx + 400])
            if ym:
                grad_year = ym.group(1)

    exp_match = re.search(r"(\d+(?:\.\d+)?\+?)\s*(?:years?|yrs?)\s*(?:of\s+)?(?:experience|exp)?", raw_text, re.IGNORECASE)
    total_exp = f"{exp_match.group(1)} years" if exp_match else ""

    career_objective = ""
    obj_match = re.search(
        r"(?:Career\s+Objective|Professional\s+Summary|Summary|Objective|Profile)\s*[:\n]+([\s\S]{10,450}?)(?:\n\s*(?:Education|Experience|Work|Skills|Projects|Technical|Certifications)\b|\n\n)",
        raw_text,
        re.IGNORECASE,
    )
    if obj_match:
        career_objective = " ".join(obj_match.group(1).split())[:400]

    prev_company = ""
    prev_designation = ""
    emp_dates = ""
    exp_sec = re.search(
        r"(?:Work\s+Experience|Professional\s+Experience|Experience|Employment)\s*[:\n]+([\s\S]{0,600})",
        raw_text,
        re.IGNORECASE,
    )
    if exp_sec:
        exp_lines = [l.strip("•-* \t") for l in exp_sec.group(1).splitlines() if l.strip()]
        for el in exp_lines[:5]:
            if any(stop in el.lower() for stop in ["education", "project", "skill", "certification"]):
                break
            date_m = re.search(
                r"((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\s*[-–to]+\s*(?:Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4})|\b\d{4}\s*[-–to]+\s*(?:Present|Current|\d{4}))",
                el,
                re.IGNORECASE,
            )
            if date_m and not emp_dates:
                emp_dates = date_m.group(1).strip()
            if not prev_designation and any(
                role_kw in el.lower()
                for role_kw in ["engineer", "developer", "analyst", "intern", "manager", "consultant", "architect", "lead", "specialist", "executive", "associate", "tester", "qa"]
            ):
                if "|" in el:
                    parts = [p.strip() for p in el.split("|") if p.strip()]
                    prev_designation = parts[0][:120]
                    if len(parts) > 1 and not prev_company:
                        prev_company = parts[1][:120]
                elif " at " in el.lower():
                    idx = el.lower().find(" at ")
                    prev_designation = el[:idx].strip()[:120]
                    prev_company = el[idx + 4:].split("(")[0].strip()[:120]
                else:
                    prev_designation = el[:120]
            elif not prev_company and len(el) > 2 and not el.endswith("."):
                prev_company = el[:120]

    internship_exp = ""
    intern_sec = re.search(r"(?:Internships?)\s*[:\n]+([\s\S]{0,400})", raw_text, re.IGNORECASE)
    if intern_sec:
        ilines = []
        for il in intern_sec.group(1).splitlines()[:4]:
            c = il.strip("•-* \t")
            if not c or any(stop in c.lower() for stop in ["education", "project", "skill", "certification", "achievement"]):
                if ilines:
                    break
                continue
            ilines.append(c)
        internship_exp = "\n".join(ilines)

    achievements: List[str] = []
    ach_sec = re.search(r"(?:Achievements?|Awards?|Accomplishments?)\s*[:\n]+([\s\S]{0,400})", raw_text, re.IGNORECASE)
    if ach_sec:
        for al in ach_sec.group(1).splitlines()[:5]:
            c = al.strip("•-* \t")
            if not c or any(stop in c.lower() for stop in ["education", "project", "skill", "certification", "declaration"]):
                if achievements:
                    break
                continue
            if len(c) > 4:
                achievements.append(c[:180])

    tech_skills = _extract_skills_from_text(raw_text, KNOWN_TECH_SKILLS)
    soft_skills = _extract_skills_from_text(raw_text, KNOWN_SOFT_SKILLS)

    certs: List[str] = []
    cert_section = re.search(r"(?:Certifications?|Certificates?)\s*[:\n]+([\s\S]{0,500})", raw_text, re.IGNORECASE)
    if cert_section:
        for cline in cert_section.group(1).splitlines()[:6]:
            c = cline.strip("•-* \t")
            if not c or any(stop in c.lower() for stop in ["education", "project", "experience", "skill", "achievement"]):
                if certs:
                    break
                continue
            if len(c) > 4:
                certs.append(c[:140])

    projects: List[ProjectItem] = []
    proj_section = re.search(r"(?:Projects?)\s*[:\n]+([\s\S]{0,900})", raw_text, re.IGNORECASE)
    if proj_section:
        proj_lines = [l.strip("•-* \t") for l in proj_section.group(1).splitlines() if l.strip()]
        for idx, pl in enumerate(proj_lines[:4]):
            if any(stop in pl.lower() for stop in ["education", "certification", "achievement", "declaration"]):
                break
            if len(pl) > 8:
                proj_tech = _extract_skills_from_text(pl, KNOWN_TECH_SKILLS)
                projects.append(ProjectItem(name=f"Project {len(projects)+1}: {pl[:60]}", description=pl, tech_stack=proj_tech))

    category = "experienced_it" if (total_exp or prev_company) else "fresher"
    exp_level = "Fresher"
    if exp_match:
        try:
            yrs = float(exp_match.group(1).replace("+", ""))
            if yrs < 1:
                exp_level = "Fresher"
                category = "fresher"
            elif yrs <= 3:
                exp_level = "Junior (1-3 yrs)"
            elif yrs <= 6:
                exp_level = "Mid-Level (3-6 yrs)"
            else:
                exp_level = "Senior (6+ yrs)"
        except ValueError:
            pass

    payload_dict = {
        "full_name": full_name,
        "email": email,
        "phone": phone,
        "current_location": location,
        "career_objective": career_objective,
        "educational_qualification": edu_qual,
        "college_university": college,
        "graduation_year": grad_year,
        "previous_company": prev_company,
        "previous_designation": prev_designation,
        "total_work_experience": total_exp,
        "employment_dates": emp_dates,
        "career_gap_details": "",
        "technical_skills": tech_skills,
        "soft_skills": soft_skills,
        "certifications": certs,
        "internship_experience": internship_exp,
        "projects": projects,
        "achievements": achievements,
        "target_job_role": prev_designation or "",
        "candidate_category": category,
        "experience_level": exp_level,
    }
    payload_dict["missing_info_questions"] = _compute_missing_questions(payload_dict)
    return ExtractedProfilePayload(**payload_dict)


def extract_candidate_profile(raw_text: str) -> Tuple[ExtractedProfilePayload, str]:
    parsed = _call_structured_llm(
        system_prompt=(
            f"{PRIVACY_SYSTEM_RULE}\n"
            "Extract candidate resume details accurately into the JSON schema. "
            "Leave fields empty ('') or empty lists if not explicitly stated. "
            "Populate missing_info_questions with clear questions for any important missing details."
        ),
        user_prompt=f"Extract candidate profile from this resume text:\n\n{raw_text[:18000]}",
        schema_cls=ExtractedProfilePayload,
        temperature=0.1,
    )
    if parsed:
        if not parsed.missing_info_questions:
            parsed.missing_info_questions = _compute_missing_questions(parsed.model_dump())
        return parsed, "openai"
    return _fallback_extract_profile(raw_text), "fallback"


def _candidate_skills_set(candidate: Dict[str, Any]) -> Dict[str, str]:
    skills: Dict[str, str] = {}
    for s in (candidate.get("technical_skills") or []) + (candidate.get("soft_skills") or []):
        clean = str(s).strip()
        if clean:
            skills[clean.lower()] = clean
    for proj in candidate.get("projects") or []:
        if isinstance(proj, dict):
            for t in proj.get("tech_stack") or []:
                clean = str(t).strip()
                if clean:
                    skills[clean.lower()] = clean
    return skills


def _fallback_analyze_jd(candidate: Dict[str, Any], target_role: str, jd_text: str) -> JobDescriptionAnalysis:
    role = target_role or candidate.get("target_job_role") or "Target Role"
    jd_skills = _extract_skills_from_text(jd_text, KNOWN_TECH_SKILLS + KNOWN_SOFT_SKILLS)

    # Also capture capitalized/technical tokens mentioned with requirement verbs
    req_lines = []
    pref_lines = []
    for line in jd_text.splitlines():
        low = line.lower()
        if any(k in low for k in ["preferred", "nice to have", "bonus", "good to have"]):
            pref_lines.append(line)
        else:
            req_lines.append(line)

    req_skills = _extract_skills_from_text("\n".join(req_lines), KNOWN_TECH_SKILLS)
    pref_skills = [s for s in _extract_skills_from_text("\n".join(pref_lines), KNOWN_TECH_SKILLS) if s not in req_skills]
    if not req_skills:
        req_skills = jd_skills

    exp_req = "Not explicitly specified in job description"
    exp_m = re.search(r"(\d+\s*[-to]+\s*\d+|\d+\+?)\s*(?:years?|yrs?)\s*(?:of\s+)?experience", jd_text, re.IGNORECASE)
    if exp_m:
        exp_req = f"{exp_m.group(1)} years of experience"
    elif "fresher" in jd_text.lower() or "entry level" in jd_text.lower() or "0-1" in jd_text.lower():
        exp_req = "Entry-level / Fresher (0-1 years)"

    cand_skill_map = _candidate_skills_set(candidate)
    cand_blob = " ".join([
        candidate.get("career_objective", ""),
        candidate.get("previous_designation", ""),
        candidate.get("internship_experience", ""),
        " ".join(candidate.get("certifications") or []),
        " ".join(str(p) for p in (candidate.get("projects") or [])),
    ]).lower()

    all_jd_skills = _dedupe_preserve(req_skills + pref_skills)
    matching: List[str] = []
    missing: List[str] = []
    for sk in all_jd_skills:
        if sk.lower() in cand_skill_map or re.search(r"(?<![a-z0-9])" + re.escape(sk.lower()) + r"(?![a-z0-9])", cand_blob):
            matching.append(sk)
        else:
            missing.append(sk)

    suggestions: List[str] = []
    if missing:
        suggestions.append(
            f"Confirm whether the candidate actually has experience with: {', '.join(missing[:8])}. Only add confirmed skills."
        )
    if matching:
        suggestions.append(
            f"Highlight verified matching skills prominently in the summary and project bullets: {', '.join(matching[:8])}."
        )
    if not candidate.get("projects"):
        suggestions.append("Add detailed project descriptions demonstrating hands-on application of technical skills.")

    return JobDescriptionAnalysis(
        target_role=role,
        required_skills=req_skills,
        preferred_skills=pref_skills,
        experience_requirements=exp_req,
        matching_skills=matching,
        missing_skills=missing,
        suggested_improvements=suggestions,
    )


def analyze_job_description(
    candidate: Dict[str, Any], target_role: str, job_description: str
) -> Tuple[JobDescriptionAnalysis, str]:
    if not job_description.strip():
        return JobDescriptionAnalysis(
            target_role=target_role or candidate.get("target_job_role", ""),
            required_skills=[],
            preferred_skills=[],
            experience_requirements="No job description provided",
            matching_skills=list(candidate.get("technical_skills") or []),
            missing_skills=[],
            suggested_improvements=["Paste a target job description to enable tailored keyword and skill gap analysis."],
        ), get_ai_mode()

    parsed = _call_structured_llm(
        system_prompt=(
            f"{PRIVACY_SYSTEM_RULE}\n"
            "Analyze the target job description and compare it strictly against the candidate's verified profile. "
            "Separate required_skills vs preferred_skills. Only put a skill in matching_skills if the candidate "
            "genuinely possesses it. Put unverified JD skills into missing_skills."
        ),
        user_prompt=(
            f"Target Job Role: {target_role or candidate.get('target_job_role', '')}\n\n"
            f"Candidate Verified Profile:\n{candidate}\n\n"
            f"Job Description:\n{job_description[:12000]}"
        ),
        schema_cls=JobDescriptionAnalysis,
        temperature=0.1,
    )
    if parsed:
        return parsed, "openai"
    return _fallback_analyze_jd(candidate, target_role, job_description), "fallback"


def _categorize_tech_skills(skills: List[str]) -> Dict[str, List[str]]:
    languages = {"python", "java", "javascript", "typescript", "c++", "c#", "go", "rust", "sql", "html", "css"}
    frameworks = {"react", "next.js", "angular", "vue.js", "node.js", "express", "fastapi", "django", "flask", "spring boot", ".net", "tailwind css", "bootstrap"}
    databases = {"postgresql", "mysql", "mongodb", "redis", "supabase", "firebase"}
    cloud_devops = {"aws", "azure", "gcp", "docker", "kubernetes", "terraform", "git", "github", "ci/cd", "jenkins", "linux"}

    grouped: Dict[str, List[str]] = {
        "Languages": [],
        "Frameworks & Libraries": [],
        "Databases": [],
        "Cloud & Tools": [],
        "Other Technical Skills": [],
    }
    for skill in _dedupe_preserve(skills):
        low = skill.lower()
        if low in languages:
            grouped["Languages"].append(skill)
        elif low in frameworks:
            grouped["Frameworks & Libraries"].append(skill)
        elif low in databases:
            grouped["Databases"].append(skill)
        elif low in cloud_devops:
            grouped["Cloud & Tools"].append(skill)
        else:
            grouped["Other Technical Skills"].append(skill)

    return {k: v for k, v in grouped.items() if v}


def _fallback_generate_resume(
    candidate: Dict[str, Any],
    target_role: str,
    jd_analysis: JobDescriptionAnalysis,
    page_preference: str,
) -> ResumeContentSchema:
    role = target_role or candidate.get("target_job_role") or candidate.get("previous_designation") or "Software Professional"
    category = candidate.get("candidate_category", "fresher")
    tech_skills = _dedupe_preserve(list(candidate.get("technical_skills") or []))
    soft_skills = _dedupe_preserve(list(candidate.get("soft_skills") or []))
    matched_highlight = jd_analysis.matching_skills[:5] if jd_analysis.matching_skills else tech_skills[:5]
    skills_phrase = ", ".join(matched_highlight) if matched_highlight else "core technical skills"

    headline = f"{role} | {' | '.join(matched_highlight[:4])}" if matched_highlight else role

    exp_str = candidate.get("total_work_experience") or ""
    if category == "fresher":
        summary = (
            f"Detail-oriented {candidate.get('educational_qualification') or 'graduate'} targeting a {role} position. "
            f"Hands-on experience with {skills_phrase} through academic projects and practical coursework. "
            f"Committed to writing clean, maintainable solutions and learning modern engineering workflows."
        )
    elif category == "non_it_to_it":
        prev_desc = candidate.get("previous_designation") or "non-IT operations"
        summary = (
            f"Transitioning professional bringing transferable analytical, stakeholder communication, and problem-solving strengths "
            f"from {prev_desc} into a {role} role. Trained in {skills_phrase} with completed certifications and hands-on technical projects."
        )
    elif category in {"career_gap", "returning_to_work"}:
        summary = (
            f"Dedicated professional with {exp_str or 'prior industry'} experience returning to the workforce for a {role} role. "
            f"Verified proficiency in {skills_phrase}, combining proven past delivery with focused technical readiness."
        )
    else:
        summary = (
            f"Results-focused {role} with {exp_str or 'proven'} experience in building and maintaining reliable systems. "
            f"Skilled in {skills_phrase} with a focus on quality engineering, collaboration, and timely delivery."
        )

    if candidate.get("career_objective"):
        summary = f"{summary} {candidate['career_objective'].strip()}"

    experiences: List[ExperienceEntry] = []
    if candidate.get("previous_company") or candidate.get("previous_designation"):
        prev_role = candidate.get("previous_designation") or "Team Member"
        prev_comp = candidate.get("previous_company") or "Previous Organization"
        dates = candidate.get("employment_dates") or "Dates to be confirmed"
        if category == "non_it_to_it":
            bullets = [
                f"Performed core responsibilities as {prev_role} at {prev_comp}, strengthening process analysis, documentation, and stakeholder coordination.",
                "Applied structured problem-solving and cross-functional communication transferable to software and IT delivery teams.",
            ]
        else:
            bullets = [
                f"Executed core {prev_role} responsibilities at {prev_comp} using {skills_phrase}.",
                "Collaborated with cross-functional team members to deliver reliable features, troubleshoot defects, and maintain quality standards.",
            ]
            if page_preference == "two_page":
                bullets.append("Documented technical workflows, participated in code/peer reviews, and supported continuous improvements.")
        experiences.append(
            ExperienceEntry(
                company=prev_comp,
                role=prev_role,
                dates=dates,
                location=candidate.get("current_location") or "",
                bullets=bullets,
            )
        )

    project_entries: List[ProjectResumeEntry] = []
    for proj in candidate.get("projects") or []:
        if isinstance(proj, dict):
            pname = proj.get("name") or "Technical Project"
            pdesc = proj.get("description") or ""
            pstack = list(proj.get("tech_stack") or [])
        else:
            pname = str(proj)
            pdesc = str(proj)
            pstack = []
        bullets = [pdesc] if pdesc else [f"Designed and implemented {pname} using verified technical skills."]
        if pstack and page_preference == "two_page":
            bullets.append(f"Integrated {', '.join(pstack)} following structured development practices.")
        project_entries.append(
            ProjectResumeEntry(
                name=pname,
                role_or_context="Training / Academic Project" if category in {"fresher", "non_it_to_it"} else "Project",
                technologies=pstack,
                bullets=bullets,
            )
        )

    education: List[EducationEntry] = []
    if candidate.get("educational_qualification") or candidate.get("college_university"):
        education.append(
            EducationEntry(
                degree=candidate.get("educational_qualification") or "Degree",
                institution=candidate.get("college_university") or "",
                graduation_year=candidate.get("graduation_year") or "",
                details="",
            )
        )

    internships: List[str] = []
    if candidate.get("internship_experience"):
        for line in str(candidate["internship_experience"]).splitlines():
            clean = line.strip("•-* \t")
            if clean:
                internships.append(clean)

    gap_note = ""
    if category in {"career_gap", "returning_to_work"} and candidate.get("career_gap_details"):
        gap_note = f"Career Break Note: {candidate['career_gap_details'].strip()}"

    return ResumeContentSchema(
        full_name=candidate.get("full_name", ""),
        email=candidate.get("email", ""),
        phone=candidate.get("phone", ""),
        location=candidate.get("current_location", ""),
        professional_headline=headline[:180],
        professional_summary=summary.strip(),
        technical_skills=_categorize_tech_skills(tech_skills),
        soft_skills=soft_skills,
        professional_experience=experiences,
        project_experience=project_entries,
        education=education,
        certifications=list(candidate.get("certifications") or []),
        internships=internships,
        achievements=list(candidate.get("achievements") or []),
        career_gap_note=gap_note,
    )


def generate_resume_content(
    candidate: Dict[str, Any],
    target_role: str,
    job_description: str,
    jd_analysis: JobDescriptionAnalysis,
    page_preference: str,
) -> Tuple[ResumeContentSchema, str]:
    category = candidate.get("candidate_category", "fresher")
    guidance = CATEGORY_GUIDANCE.get(category, CATEGORY_GUIDANCE["fresher"])

    parsed = _call_structured_llm(
        system_prompt=(
            f"{PRIVACY_SYSTEM_RULE}\n"
            f"Category Instructions: {guidance}\n"
            f"Page Length Preference: {page_preference}. "
            "Generate a clean single-column ATS-friendly resume JSON. "
            "Include relevant job description keywords ONLY where they truthfully match the candidate's profile. "
            "Only include achievements if explicitly provided by the candidate."
        ),
        user_prompt=(
            f"Target Job Role: {target_role or candidate.get('target_job_role', '')}\n\n"
            f"Verified Candidate Profile:\n{candidate}\n\n"
            f"Job Description Analysis:\n{jd_analysis.model_dump()}\n\n"
            f"Job Description Excerpt:\n{job_description[:6000]}"
        ),
        schema_cls=ResumeContentSchema,
        temperature=0.2,
    )
    if parsed:
        return parsed, "openai"
    return _fallback_generate_resume(candidate, target_role, jd_analysis, page_preference), "fallback"


def _fallback_improve_resume(
    candidate: Dict[str, Any],
    current_resume: ResumeContentSchema,
    ats_report: Dict[str, Any],
    jd_analysis: JobDescriptionAnalysis,
) -> ResumeContentSchema:
    improved = current_resume.model_copy(deep=True)

    # 1. Surface any unhighlighted verified skills from candidate profile
    unhighlighted = ats_report.get("unhighlighted_skills") or []
    verified_skills = _dedupe_preserve(
        list(candidate.get("technical_skills") or [])
        + [s for group in improved.technical_skills.values() for s in group]
    )
    improved.technical_skills = _categorize_tech_skills(verified_skills)

    # 2. Strengthen professional headline and summary with verified matching keywords
    matched = jd_analysis.matching_skills or verified_skills[:5]
    role = jd_analysis.target_role or candidate.get("target_job_role") or "Software Professional"
    if matched:
        improved.professional_headline = f"{role} | {' | '.join(matched[:5])}"
        extra_note = ""
        if unhighlighted:
            extra_note = f" Verified competencies include {', '.join(unhighlighted[:4])}."
        if all(m.lower() in improved.professional_summary.lower() for m in matched[:3]):
            improved.professional_summary = f"{improved.professional_summary.rstrip('.')}.{extra_note}".strip()
        else:
            improved.professional_summary = (
                f"{improved.professional_summary.rstrip('.')}. Core verified skills aligned with {role}: "
                f"{', '.join(matched[:6])}.{extra_note}"
            ).strip()

    # 3. Strengthen action-oriented wording on experience & project bullets without inventing metrics
    action_prefixes = ("Engineered", "Developed", "Implemented", "Delivered", "Designed", "Streamlined")
    for exp in improved.professional_experience:
        new_bullets: List[str] = []
        for idx, b in enumerate(exp.bullets):
            clean = b.strip()
            if not clean:
                continue
            if not clean.startswith(action_prefixes):
                clean = f"{action_prefixes[idx % len(action_prefixes)]} deliverables: {clean[0].lower() + clean[1:]}" if len(clean) > 1 else clean
            new_bullets.append(clean)
        if matched and len(new_bullets) < 3:
            new_bullets.append(f"Applied verified skills ({', '.join(matched[:4])}) to fulfill {exp.role or 'assigned'} responsibilities reliably.")
        exp.bullets = new_bullets

    for proj in improved.project_experience:
        new_bullets = []
        for idx, b in enumerate(proj.bullets):
            clean = b.strip()
            if clean and not clean.startswith(action_prefixes):
                clean = f"Built and documented {proj.name}: {clean}"
            elif clean:
                clean = clean
            if clean:
                new_bullets.append(clean)
        if proj.technologies and len(new_bullets) < 2:
            new_bullets.append(f"Implemented core functionality utilizing {', '.join(proj.technologies[:5])}.")
        proj.bullets = new_bullets

    # 4. Ensure verified internships/certifications/soft skills are preserved
    if not improved.soft_skills and candidate.get("soft_skills"):
        improved.soft_skills = list(candidate.get("soft_skills") or [])
    if not improved.certifications and candidate.get("certifications"):
        improved.certifications = list(candidate.get("certifications") or [])
    if not improved.achievements and candidate.get("achievements"):
        improved.achievements = list(candidate.get("achievements") or [])

    return improved


def improve_resume_content(
    candidate: Dict[str, Any],
    current_resume: ResumeContentSchema,
    ats_report: Dict[str, Any],
    jd_analysis: JobDescriptionAnalysis,
    job_description: str,
    custom_instruction: str = "",
) -> Tuple[ResumeContentSchema, str]:
    category = candidate.get("candidate_category", "fresher")
    guidance = CATEGORY_GUIDANCE.get(category, CATEGORY_GUIDANCE["fresher"])

    extra_req = (
        f"\nUser Custom Optimization Request: {custom_instruction.strip()}"
        if custom_instruction.strip()
        else ""
    )

    parsed = _call_structured_llm(
        system_prompt=(
            f"{PRIVACY_SYSTEM_RULE}\n"
            f"Category Instructions: {guidance}\n"
            "Goal: Optimize this resume to maximize truthful ATS compatibility (targeting 95%+ when skills match) "
            "and recruiter shortlisting appeal.\n"
            "Checklist:\n"
            "1. Craft a sharp professional_headline containing the target role and top verified skills.\n"
            "2. Keep professional_summary between 35 and 80 words, naturally weaving in ALL verified matching JD keywords.\n"
            "3. Ensure EVERY verified technical skill from the candidate profile appears naturally in the summary, "
            "experience bullets, or project bullets (zero unhighlighted verified skills).\n"
            "4. Start EVERY experience and project bullet with a strong action verb (Built, Developed, Engineered, "
            "Implemented, Designed, Automated, Delivered, Analyzed).\n"
            "5. Ensure 2+ detailed, action-oriented bullets per project/role.\n"
            "6. NEVER add unconfirmed missing JD skills or fabricated numbers/metrics."
            f"{extra_req}"
        ),
        user_prompt=(
            f"Verified Candidate Profile:\n{candidate}\n\n"
            f"Current Resume Content:\n{current_resume.model_dump()}\n\n"
            f"ATS Analysis & Improvement Areas:\n{ats_report}\n\n"
            f"Job Description:\n{job_description[:5000]}"
        ),
        schema_cls=ResumeContentSchema,
        temperature=0.2,
    )
    if parsed:
        return parsed, "openai"
    return _fallback_improve_resume(candidate, current_resume, ats_report, jd_analysis), "fallback"


def _fallback_naukri_profile(
    candidate: Dict[str, Any], resume: ResumeContentSchema, target_role: str
) -> NaukriProfileSchema:
    role = target_role or candidate.get("target_job_role") or resume.professional_headline or "IT Professional"
    all_tech = _dedupe_preserve(
        list(candidate.get("technical_skills") or [])
        + [s for group in resume.technical_skills.values() for s in group]
    )
    key_skills = _dedupe_preserve(all_tech[:12] + list(resume.soft_skills[:4]))

    employment_parts: List[str] = []
    for exp in resume.professional_experience:
        employment_parts.append(f"{exp.role} at {exp.company} ({exp.dates}): {' '.join(exp.bullets)}")
    if not employment_parts and candidate.get("internship_experience"):
        employment_parts.append(f"Internship Experience: {candidate['internship_experience']}")
    if resume.career_gap_note:
        employment_parts.append(resume.career_gap_note)

    proj_descs = [
        f"{p.name} ({', '.join(p.technologies) if p.technologies else 'Tech'}): {' '.join(p.bullets)}"
        for p in resume.project_experience
    ]

    pref_roles = _dedupe_preserve([r for r in [role, candidate.get("target_job_role", ""), candidate.get("previous_designation", "")] if r])
    pref_locs = _dedupe_preserve([l for l in [candidate.get("current_location", ""), "Remote / Hybrid"] if l])

    return NaukriProfileSchema(
        resume_headline=resume.professional_headline[:250],
        profile_summary=resume.professional_summary[:1000],
        key_skills=key_skills,
        it_skills=all_tech,
        employment_details="\n".join(employment_parts) if employment_parts else "Fresher — no prior full-time employment.",
        project_descriptions=proj_descs,
        preferred_job_roles=pref_roles or [role],
        preferred_locations=pref_locs or ["Open to Relocation"],
    )


def generate_naukri_profile(
    candidate: Dict[str, Any], resume: ResumeContentSchema, target_role: str
) -> Tuple[NaukriProfileSchema, str]:
    parsed = _call_structured_llm(
        system_prompt=(
            f"{PRIVACY_SYSTEM_RULE}\n"
            "Generate a complete Naukri.com candidate profile from the verified resume and candidate profile. "
            "Keep resume_headline under 250 characters and rich in verified skills."
        ),
        user_prompt=(
            f"Target Job Role: {target_role}\n\n"
            f"Candidate Profile:\n{candidate}\n\n"
            f"Generated Resume:\n{resume.model_dump()}"
        ),
        schema_cls=NaukriProfileSchema,
        temperature=0.2,
    )
    if parsed:
        return parsed, "openai"
    return _fallback_naukri_profile(candidate, resume, target_role), "fallback"


def _fallback_shortlisting_coach(
    candidate: Dict[str, Any],
    resume: ResumeContentSchema,
    ats_report: Dict[str, Any],
    jd_analysis: JobDescriptionAnalysis,
    question: str,
) -> ShortlistingCoachResponse:
    role = jd_analysis.target_role or candidate.get("target_job_role") or "the target role"
    score = ats_report.get("overall_score", 0)
    missing_kw = ats_report.get("missing_keywords") or []
    unhighlighted = ats_report.get("unhighlighted_skills") or []
    verified = list(candidate.get("technical_skills") or [])

    changes_to_95: List[str] = []
    if score >= 95:
        changes_to_95.append(
            f"Current Estimated ATS Score is already {score}/100 (>= 95%). Do a quick human proofread before exporting."
        )
    else:
        if missing_kw:
            changes_to_95.append(
                f"Confirm any of these missing JD skills the candidate actually knows ({', '.join(missing_kw[:6])}) — adding unverified skills is blocked for truthfulness."
            )
        if unhighlighted:
            changes_to_95.append(
                f"Weave unhighlighted verified skills ({', '.join(unhighlighted[:6])}) into the Professional Summary and Project bullets."
            )
        for item in ats_report.get("what_should_be_improved") or []:
            if item not in changes_to_95:
                changes_to_95.append(item)

    ideas = [
        f"Put '{role}' and your top 3–4 matching verified skills ({', '.join(verified[:4]) or 'core stack'}) in the first line (Headline) so recruiters spot fit in under 6 seconds.",
        "Lead each project or role bullet with an action verb + exact tech used + clear engineering purpose (architecture, API, database, testing, or deployment).",
        "Keep formatting 100% single-column with standard headings so automated parsers never drop text from multi-column boxes.",
    ]
    if missing_kw:
        ideas.append(
            f"If the candidate has not used {missing_kw[0]} yet, suggest building a small weekend demo project with it and adding the verified project to the profile before applying."
        )

    rewrites: List[str] = []
    for p in resume.project_experience[:2]:
        tech = ", ".join(p.technologies[:4] or verified[:4])
        rewrites.append(
            f"Designed and implemented {p.name} utilizing {tech or 'modern web technologies'} with clean modular architecture and reliable data handling."
        )
    if not rewrites and verified:
        rewrites.append(
            f"Developed structured application modules applying {', '.join(verified[:5])} to meet {role} requirements."
        )

    answer = ""
    if question.strip():
        answer = (
            f"For {role} (current Estimated ATS Score: {score}/100): focus first on confirming any genuine JD skills from "
            f"[{', '.join(missing_kw[:5]) or 'none missing'}], then click 'Optimize Resume (Target 95%+)' so all verified skills "
            f"are embedded directly in the summary and action-oriented project bullets."
        )

    return ShortlistingCoachResponse(
        shortlisting_ideas=ideas,
        changes_to_reach_95=changes_to_95,
        suggested_bullet_rewrites=rewrites,
        custom_answer=answer,
    )


def generate_shortlisting_coach(
    candidate: Dict[str, Any],
    resume: ResumeContentSchema,
    ats_report: Dict[str, Any],
    jd_analysis: JobDescriptionAnalysis,
    job_description: str,
    question: str = "",
) -> Tuple[ShortlistingCoachResponse, str]:
    category = candidate.get("candidate_category", "fresher")
    guidance = CATEGORY_GUIDANCE.get(category, CATEGORY_GUIDANCE["fresher"])

    parsed = _call_structured_llm(
        system_prompt=(
            f"{PRIVACY_SYSTEM_RULE}\n"
            f"Category Instructions: {guidance}\n"
            "You are an expert technical recruiter and ATS optimization advisor. "
            "Analyze the candidate's verified profile, current resume, current Estimated ATS Score breakdown, and target job description. "
            "Provide:\n"
            "1. shortlisting_ideas: 4-6 practical, high-impact ideas to help this candidate get shortlisted easily.\n"
            "2. changes_to_reach_95: Exact point-by-point changes needed to push the Estimated ATS Score above 95% WITHOUT inventing fake skills or metrics.\n"
            "3. suggested_bullet_rewrites: 3-5 crisp, truthful, action-oriented bullet points ready to copy or apply.\n"
            "4. custom_answer: If the user asked a specific question, answer it directly and concisely."
        ),
        user_prompt=(
            f"User Question / Focus: {question.strip() or 'How can we optimize this resume to score 95%+ and get shortlisted easily?'}\n\n"
            f"Verified Candidate Profile:\n{candidate}\n\n"
            f"Current Resume:\n{resume.model_dump()}\n\n"
            f"Current ATS Report (Score {ats_report.get('overall_score', 0)}/100):\n{ats_report}\n\n"
            f"Job Description:\n{job_description[:5000]}"
        ),
        schema_cls=ShortlistingCoachResponse,
        temperature=0.3,
    )
    if parsed:
        return parsed, "openai"
    return _fallback_shortlisting_coach(candidate, resume, ats_report, jd_analysis, question), "fallback"


def chat_resume_assistant(
    messages: List[Dict[str, str]],
    candidate: Optional[Dict[str, Any]] = None,
    resume_content: Optional[Dict[str, Any]] = None,
    ats_report: Optional[Dict[str, Any]] = None,
    target_job_role: str = "",
    job_description: str = "",
) -> Tuple[AssistantChatPayload, str]:
    context_parts: List[str] = []
    if target_job_role:
        context_parts.append(f"Target Job Role: {target_job_role}")
    if candidate:
        context_parts.append(f"Verified Candidate Profile:\n{json.dumps(candidate)[:4000]}")
    if resume_content:
        context_parts.append(f"Current Resume JSON:\n{json.dumps(resume_content)[:4000]}")
    if ats_report:
        context_parts.append(f"Latest ATS Report:\n{json.dumps(ats_report)[:2500]}")
    if job_description.strip():
        context_parts.append(f"Target Job Description:\n{job_description[:3500]}")

    context_blob = "\n\n".join(context_parts) or "No specific candidate selected yet — give general ATS resume building and shortlisting advice."

    system_prompt = (
        f"{PRIVACY_SYSTEM_RULE}\n"
        "You are an Antigravity-style Agentic AI Copilot embedded inside ATS Resume Studio.\n"
        "Unlike a passive chat window, you can DIRECTLY execute workspace actions when the user asks you to build, "
        "edit, optimize, fix, or update a candidate/resume so the user never has to copy-paste!\n\n"
        "CHOOSE `action` CAREFULLY:\n"
        "- IMPORTANT: Whenever the user gives an imperative command (e.g., 'create', 'build', 'generate', 'optimize', 'improve', 'fix', 'rewrite', 'add skill', 'update'), you MUST choose the matching execution action below instead of 'reply_only'.\n"
        "- 'create_candidate': User pasted raw details of a new person/candidate and wants to add/build a profile or resume.\n"
        "  Populate `candidate_fields` ONLY with facts explicitly stated by the user (plus `target_job_role`/`job_description` if given).\n"
        "- 'update_candidate': User wants to add confirmed skills (`skills_to_add`) or update fields on the selected candidate.\n"
        "- 'generate_resume': User wants to create/generate a new ATS resume (or tailor for a pasted JD) for the active candidate.\n"
        "- 'improve_or_edit_resume': User wants to rewrite, optimize to 95%+, fix ATS gaps, change summary/headline/bullets, or switch template/page format on the active resume.\n"
        "  Set `optimization_instruction` describing the exact edits to apply.\n"
        "- 'reply_only': User is asking a question, asking for ideas/brainstorming, or diagnosing an error/score without requesting an immediate file/profile change.\n\n"
        "Keep `reply` concise, clear, and helpful.\n\n"
        f"ACTIVE WORKSPACE CONTEXT:\n{context_blob}"
    )

    clean_history = [
        {"role": m["role"], "content": m["content"]}
        for m in messages[-12:]
        if m.get("content", "").strip()
    ]
    if not clean_history:
        clean_history = [{"role": "user", "content": "Give me top ideas to build and optimize this resume for shortlisting."}]

    parsed = _call_structured_llm(
        system_prompt=system_prompt,
        user_prompt="",
        schema_cls=AssistantChatPayload,
        temperature=0.25,
        history_messages=clean_history,
    )
    if parsed:
        return parsed, "openai"

    last_q = clean_history[-1]["content"]
    low_q = last_q.lower()
    name = (candidate or {}).get("full_name") or "the candidate"
    role = target_job_role or (candidate or {}).get("target_job_role") or "the target role"
    skills = ", ".join((candidate or {}).get("technical_skills") or []) or "relevant technical skills"
    score = (ats_report or {}).get("overall_score")

    action = "reply_only"
    opt_inst = ""
    skills_to_add: List[str] = []
    cand_fields = None

    if any(k in low_q for k in ["add skill", "confirm skill", "knows ", "has skill"]):
        detected = _extract_skills_from_text(last_q, KNOWN_TECH_SKILLS)
        if detected and candidate:
            action = "update_candidate"
            skills_to_add = detected
    elif any(k in low_q for k in ["optimize", "improve", "95%", "rewrite", "fix score", "fix ats", "update summary", "make it better"]) and resume_content:
        action = "improve_or_edit_resume"
        opt_inst = last_q
    elif any(k in low_q for k in ["create ats", "generate resume", "build resume", "make resume", "create resume"]) and candidate:
        action = "generate_resume"
    elif any(k in low_q for k in ["create candidate", "new candidate", "add candidate"]):
        ext = _fallback_extract_profile(last_q)
        if ext.full_name:
            from app.schemas import CandidateUpdate
            cand_fields = CandidateUpdate(**ext.model_dump())
            action = "create_candidate"

    reply = (
        f"Here are practical resume ideas for {name} targeting {role}"
        + (f" (current Estimated ATS Score: {score}/100)" if score is not None else "")
        + f": Lead with a clear headline combining '{role}' and your strongest verified skills ({skills}), "
        f"use action-verb bullets across projects and experience, and confirm any genuine missing JD keywords before optimizing."
    )
    if action != "reply_only":
        reply = f"Executed `{action}` directly in your workspace based on your instruction."
    elif last_q:
        reply = f"Regarding \"{last_q[:80]}\": {reply}"

    return AssistantChatPayload(
        action=action,
        reply=reply,
        quick_ideas=[
            f"Use headline format: '{role} | {skills.split(',')[0].strip()} | ...' for instant recruiter clarity.",
            "Place 2–3 strong project bullets demonstrating architecture, tools used, and verified outcomes.",
            "Keep single-column formatting with standard headings (Summary, Technical Skills, Experience, Projects, Education).",
        ],
        recommended_changes=[
            "Highlight all verified technical skills directly inside the Professional Summary and Project bullets.",
            "Paste the target job description in Builder or ATS Analyzer to check exact keyword gaps.",
            "Optimize to 95%+ after confirming any real missing skills.",
        ],
        candidate_fields=cand_fields,
        skills_to_add=skills_to_add,
        optimization_instruction=opt_inst,
    ), "fallback"
