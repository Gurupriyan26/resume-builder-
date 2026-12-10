import io
import os
from pathlib import Path

import pytest
from docx import Document
from fastapi.testclient import TestClient
from reportlab.pdfgen import canvas

os.environ["DATABASE_URL"] = "sqlite:///./test_resume_builder.db"
os.environ["OPENAI_API_KEY"] = ""
os.environ["ADMIN_USERNAME"] = "admin"
os.environ["ADMIN_PASSWORD"] = "testpass123"
os.environ["UPLOAD_DIR"] = "./test_uploads"

from app.main import app  # noqa: E402
from app.database import Base, engine  # noqa: E402


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    db_path = Path("test_resume_builder.db")
    if db_path.exists():
        db_path.unlink(missing_ok=True)
    uploads = Path("test_uploads")
    if uploads.exists():
        for root, dirs, files in os.walk(uploads, topdown=False):
            for name in files:
                Path(root, name).unlink(missing_ok=True)
            for name in dirs:
                Path(root, name).rmdir()
        uploads.rmdir()


def _make_sample_pdf() -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(72, 750, "Aarav Sharma")
    c.drawString(72, 730, "aarav.sharma@example.com | +91 9876543210")
    c.drawString(72, 710, "Location: Bengaluru, India")
    c.drawString(72, 690, "Education: B.Tech in Computer Science, NIT Surathkal 2023")
    c.drawString(72, 670, "Skills: Python, FastAPI, React, PostgreSQL, Docker")
    c.drawString(72, 650, "Projects: Built a REST API task manager with FastAPI and PostgreSQL.")
    c.save()
    return buf.getvalue()


def _make_sample_docx() -> bytes:
    buf = io.BytesIO()
    doc = Document()
    doc.add_paragraph("Priya Nair")
    doc.add_paragraph("priya.nair@example.com | +91 9123456789")
    doc.add_paragraph("Experience: 3 years as QA Engineer")
    doc.add_paragraph("Skills: Python, Selenium, SQL, Git, JIRA")
    doc.save(buf)
    return buf.getvalue()


def test_full_mvp_workflow():
    with TestClient(app) as client:
        # 1. Protected route requires auth
        unauth = client.get("/api/dashboard")
        assert unauth.status_code == 401

        # 2. Login succeeds
        login_res = client.post(
            "/api/auth/login",
            json={"username": "admin", "password": "testpass123"},
        )
        assert login_res.status_code == 200
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 3. Extract from PDF upload before saving
        pdf_bytes = _make_sample_pdf()
        ext_res = client.post(
            "/api/candidates/extract-upload",
            headers=headers,
            files={"file": ("aarav.pdf", pdf_bytes, "application/pdf")},
        )
        assert ext_res.status_code == 200
        extracted = ext_res.json()["extracted_profile"]
        assert extracted["email"] == "aarav.sharma@example.com"
        assert "Python" in extracted["technical_skills"]

        # 4. Extract from DOCX upload
        docx_bytes = _make_sample_docx()
        ext_docx = client.post(
            "/api/candidates/extract-upload",
            headers=headers,
            files={
                "file": (
                    "priya.docx",
                    docx_bytes,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        assert ext_docx.status_code == 200
        assert ext_docx.json()["extracted_profile"]["email"] == "priya.nair@example.com"

        # 5. Create two independent candidates
        cand1_res = client.post(
            "/api/candidates",
            headers=headers,
            json={
                "full_name": "Aarav Sharma",
                "email": "aarav.sharma@example.com",
                "phone": "+91 9876543210",
                "current_location": "Bengaluru",
                "educational_qualification": "B.Tech CSE",
                "college_university": "NIT Surathkal",
                "graduation_year": "2023",
                "technical_skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
                "soft_skills": ["Communication", "Problem Solving"],
                "projects": [
                    {
                        "name": "TaskFlow API",
                        "description": "Developed a scalable REST API using FastAPI and PostgreSQL.",
                        "tech_stack": ["Python", "FastAPI", "PostgreSQL"],
                    }
                ],
                "target_job_role": "Backend Python Developer",
                "candidate_category": "fresher",
                "experience_level": "Fresher",
            },
        )
        assert cand1_res.status_code == 201
        cand1 = cand1_res.json()

        cand2_res = client.post(
            "/api/candidates",
            headers=headers,
            json={
                "full_name": "Meera Iyer",
                "email": "meera@example.com",
                "previous_company": "RetailOps Ltd",
                "previous_designation": "Operations Coordinator",
                "total_work_experience": "4 years",
                "employment_dates": "2019 - 2023",
                "career_gap_details": "Completed Full Stack Web Development certification in 2024.",
                "technical_skills": ["JavaScript", "React", "SQL"],
                "certifications": ["Meta Front-End Developer Certificate"],
                "target_job_role": "Frontend Developer",
                "candidate_category": "non_it_to_it",
                "experience_level": "Junior (1-3 yrs)",
            },
        )
        assert cand2_res.status_code == 201
        cand2 = cand2_res.json()

        # Verify search/filter isolates candidates
        search_res = client.get("/api/candidates?search=Meera", headers=headers)
        assert search_res.status_code == 200
        assert len(search_res.json()) == 1
        assert search_res.json()[0]["id"] == cand2["id"]

        # 6. Upload PDF directly to candidate 1
        up_res = client.post(
            f"/api/candidates/{cand1['id']}/upload",
            headers=headers,
            files={"file": ("aarav.pdf", pdf_bytes, "application/pdf")},
        )
        assert up_res.status_code == 200

        # 7. Analyze Job Description (verify missing skill NOT auto-added)
        jd_text = (
            "Looking for a Backend Python Developer with 0-2 years experience. "
            "Required skills: Python, FastAPI, PostgreSQL, Redis, Kubernetes. "
            "Preferred: Docker, AWS."
        )
        jd_res = client.post(
            "/api/resumes/analyze-jd",
            headers=headers,
            json={
                "candidate_id": cand1["id"],
                "target_job_role": "Backend Python Developer",
                "job_description": jd_text,
            },
        )
        assert jd_res.status_code == 200
        jd_analysis = jd_res.json()["jd_analysis"]
        assert "Python" in jd_analysis["matching_skills"]
        assert "Redis" in jd_analysis["missing_skills"]

        # 8. Generate Resume + ATS Report + Naukri Profile
        gen_res = client.post(
            "/api/resumes/generate",
            headers=headers,
            json={
                "candidate_id": cand1["id"],
                "target_job_role": "Backend Python Developer",
                "job_description": jd_text,
                "template_name": "classic_ats",
                "page_preference": "one_page",
            },
        )
        assert gen_res.status_code == 200
        rv = gen_res.json()["resume_version"]
        assert len(rv["ats_reports"]) == 1
        report = rv["ats_reports"][0]
        assert 0 <= report["overall_score"] <= 100
        assert report["category_scores"]["keyword_alignment"]["max_score"] == 30
        assert report["category_scores"]["technical_skills"]["max_score"] == 25
        assert report["category_scores"]["relevant_experience"]["max_score"] == 20
        assert report["category_scores"]["structure_formatting"]["max_score"] == 15
        assert report["category_scores"]["completeness_readability"]["max_score"] == 10
        assert "Estimated ATS Compatibility Score" in report["disclaimer"]
        assert "Redis" not in [
            s
            for grp in rv["content_json"]["technical_skills"].values()
            for s in grp
        ]

        # 9. Improve My Resume -> creates improved version & comparison
        imp_res = client.post(
            f"/api/resumes/{rv['id']}/improve",
            headers=headers,
        )
        assert imp_res.status_code == 200
        imp_data = imp_res.json()
        assert "before_score" in imp_data and "after_score" in imp_data
        improved_id = imp_data["improved_version"]["id"]

        # 10. Export PDF & DOCX
        pdf_export = client.get(f"/api/resumes/{improved_id}/export/pdf", headers=headers)
        assert pdf_export.status_code == 200
        assert pdf_export.content[:4] == b"%PDF"

        docx_export = client.get(f"/api/resumes/{improved_id}/export/docx", headers=headers)
        assert docx_export.status_code == 200
        assert docx_export.content[:2] == b"PK"

        # 11. Dashboard reflects real counts
        dash_res = client.get("/api/dashboard", headers=headers)
        assert dash_res.status_code == 200
        dash = dash_res.json()
        assert dash["total_candidates_processed"] == 2
        assert dash["resumes_generated"] == 2

        # 12. Delete candidate 1 cleans up record and uploaded files
        del_res = client.delete(f"/api/candidates/{cand1['id']}", headers=headers)
        assert del_res.status_code == 204
        assert client.get(f"/api/candidates/{cand1['id']}", headers=headers).status_code == 404

        # 13. One-step upload-and-generate directly produces ATS resume without manual form
        quick_res = client.post(
            "/api/resumes/upload-and-generate",
            headers=headers,
            files={"file": ("aarav_quick.pdf", pdf_bytes, "application/pdf")},
            data={
                "target_job_role": "Backend Python Developer",
                "job_description": jd_text,
                "template_name": "classic_ats",
                "page_preference": "one_page",
            },
        )
        assert quick_res.status_code == 200
        qdata = quick_res.json()
        assert qdata["candidate_id"]
        qrv = qdata["resume_version"]
        assert qrv["content_json"]["full_name"] == "Aarav Sharma"
        assert len(qrv["ats_reports"]) == 1
        q_pdf = client.get(f"/api/resumes/{qrv['id']}/export/pdf", headers=headers)
        assert q_pdf.status_code == 200
        assert q_pdf.content[:4] == b"%PDF"

        # 14. AI Shortlisting Coach + confirm verified skills + optimize >= 95%
        coach_res = client.post(
            f"/api/resumes/{qrv['id']}/coach",
            headers=headers,
            json={"question": "How can we reach 95%+?"},
        )
        assert coach_res.status_code == 200
        coach_data = coach_res.json()["coach"]
        assert len(coach_data["shortlisting_ideas"]) >= 1
        assert len(coach_data["changes_to_reach_95"]) >= 1

        confirm_res = client.post(
            f"/api/candidates/{qdata['candidate_id']}/confirm-skills",
            headers=headers,
            json={"skills": ["Redis", "Kubernetes", "AWS"]},
        )
        assert confirm_res.status_code == 200
        opt_res = client.post(
            f"/api/resumes/{qrv['id']}/improve",
            headers=headers,
            json={"job_description": jd_text, "custom_instruction": "Optimize for 95%+"},
        )
        assert opt_res.status_code == 200
        assert opt_res.json()["after_score"] >= 95

        # 15. Built-in multi-turn AI Assistant endpoint
        chat_res = client.post(
            "/api/resumes/assistant-chat",
            headers=headers,
            json={
                "candidate_id": qdata["candidate_id"],
                "resume_version_id": opt_res.json()["improved_version"]["id"],
                "messages": [
                    {"role": "user", "content": "Give me 3 ideas to get shortlisted faster."}
                ],
            },
        )
        assert chat_res.status_code == 200
        cdata = chat_res.json()
        assert cdata["reply"]
        assert len(cdata["quick_ideas"]) >= 1

        # 16. Copilot executes direct resume optimization action without copy-paste
        act_res = client.post(
            "/api/resumes/assistant-chat",
            headers=headers,
            json={
                "candidate_id": qdata["candidate_id"],
                "resume_version_id": opt_res.json()["improved_version"]["id"],
                "messages": [
                    {"role": "user", "content": "Optimize this resume to 95%+ right now."}
                ],
            },
        )
        assert act_res.status_code == 200
        adata = act_res.json()
        assert adata["action_executed"] == "improve_or_edit_resume"
        assert adata["resume_version_id"]
        assert adata["navigate_to"]
