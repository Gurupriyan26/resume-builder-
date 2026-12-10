import io
from typing import List
from xml.sax.saxutils import escape

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

from app.schemas import ResumeContentSchema


TEMPLATE_CONFIGS = {
    "classic_ats": {
        "pdf_font": "Helvetica",
        "pdf_bold": "Helvetica-Bold",
        "docx_font": "Calibri",
        "accent_hex": "#1E293B",
        "accent_rgb": (30, 41, 59),
        "uppercase_headings": True,
    },
    "modern_minimal": {
        "pdf_font": "Helvetica",
        "pdf_bold": "Helvetica-Bold",
        "docx_font": "Arial",
        "accent_hex": "#0F4C81",
        "accent_rgb": (15, 76, 129),
        "uppercase_headings": True,
    },
    "executive_single": {
        "pdf_font": "Times-Roman",
        "pdf_bold": "Times-Bold",
        "docx_font": "Georgia",
        "accent_hex": "#111827",
        "accent_rgb": (17, 24, 39),
        "uppercase_headings": False,
    },
}


def _safe(text: str) -> str:
    return escape((text or "").strip())


def export_resume_pdf(
    resume: ResumeContentSchema,
    template_name: str = "classic_ats",
    page_preference: str = "one_page",
) -> bytes:
    cfg = TEMPLATE_CONFIGS.get(template_name, TEMPLATE_CONFIGS["classic_ats"])
    compact = page_preference == "one_page"

    buffer = io.BytesIO()
    margin = 0.55 * inch if compact else 0.7 * inch
    doc = SimpleDocTemplate(
        buffer,
        pagesize=LETTER,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin,
        title=f"{resume.full_name} - Resume",
    )

    styles = getSampleStyleSheet()
    accent = colors.HexColor(cfg["accent_hex"])
    body_size = 9.5 if compact else 10.2
    leading = 13 if compact else 14.5

    name_style = ParagraphStyle(
        "ResumeName",
        parent=styles["Normal"],
        fontName=cfg["pdf_bold"],
        fontSize=17 if compact else 19,
        leading=21,
        textColor=accent,
        spaceAfter=2,
    )
    headline_style = ParagraphStyle(
        "ResumeHeadline",
        parent=styles["Normal"],
        fontName=cfg["pdf_bold"],
        fontSize=10 if compact else 10.5,
        leading=13.5,
        textColor=colors.HexColor("#334155"),
        spaceAfter=3,
    )
    contact_style = ParagraphStyle(
        "ResumeContact",
        parent=styles["Normal"],
        fontName=cfg["pdf_font"],
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#475569"),
        spaceAfter=6,
    )
    section_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Normal"],
        fontName=cfg["pdf_bold"],
        fontSize=10.5 if compact else 11.2,
        leading=14,
        textColor=accent,
        spaceBefore=7 if compact else 10,
        spaceAfter=2,
    )
    subhead_style = ParagraphStyle(
        "SubHeading",
        parent=styles["Normal"],
        fontName=cfg["pdf_bold"],
        fontSize=body_size,
        leading=leading,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=3,
        spaceAfter=1,
    )
    body_style = ParagraphStyle(
        "ResumeBody",
        parent=styles["Normal"],
        fontName=cfg["pdf_font"],
        fontSize=body_size,
        leading=leading,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=2,
    )
    bullet_style = ParagraphStyle(
        "ResumeBullet",
        parent=body_style,
        leftIndent=14,
        firstLineIndent=-8,
        spaceAfter=1.5 if compact else 2.5,
    )

    story: List = []

    def add_section(title: str):
        label = title.upper() if cfg["uppercase_headings"] else title
        story.append(Paragraph(_safe(label), section_style))
        story.append(HRFlowable(width="100%", thickness=0.75, color=accent, spaceAfter=4))

    story.append(Paragraph(_safe(resume.full_name or "Candidate Name"), name_style))
    if resume.professional_headline:
        story.append(Paragraph(_safe(resume.professional_headline), headline_style))

    contact_parts = [p for p in [resume.email, resume.phone, resume.location] if p]
    if contact_parts:
        story.append(Paragraph(_safe("  |  ".join(contact_parts)), contact_style))

    if resume.professional_summary:
        add_section("Professional Summary")
        story.append(Paragraph(_safe(resume.professional_summary), body_style))

    if resume.technical_skills or resume.soft_skills:
        add_section("Technical Skills")
        for group, skills in resume.technical_skills.items():
            if skills:
                story.append(
                    Paragraph(f"<b>{_safe(group)}:</b> {_safe(', '.join(skills))}", body_style)
                )
        if resume.soft_skills:
            story.append(
                Paragraph(f"<b>Soft Skills:</b> {_safe(', '.join(resume.soft_skills))}", body_style)
            )

    if resume.professional_experience:
        add_section("Professional Experience")
        for exp in resume.professional_experience:
            meta = " | ".join([p for p in [exp.role, exp.company, exp.dates, exp.location] if p])
            if meta:
                story.append(Paragraph(_safe(meta), subhead_style))
            for bullet in exp.bullets:
                if bullet.strip():
                    story.append(Paragraph(f"- {_safe(bullet)}", bullet_style))

    if resume.career_gap_note:
        add_section("Career Timeline Note")
        story.append(Paragraph(_safe(resume.career_gap_note), body_style))

    if resume.project_experience:
        add_section("Projects")
        for proj in resume.project_experience:
            title_parts = [proj.name]
            if proj.role_or_context:
                title_parts.append(proj.role_or_context)
            if proj.technologies:
                title_parts.append(", ".join(proj.technologies))
            story.append(Paragraph(_safe(" | ".join(p for p in title_parts if p)), subhead_style))
            for bullet in proj.bullets:
                if bullet.strip():
                    story.append(Paragraph(f"- {_safe(bullet)}", bullet_style))

    if resume.internships:
        add_section("Internships")
        for item in resume.internships:
            story.append(Paragraph(f"- {_safe(item)}", bullet_style))

    if resume.education:
        add_section("Education")
        for edu in resume.education:
            edu_line = " | ".join([p for p in [edu.degree, edu.institution, edu.graduation_year] if p])
            if edu_line:
                story.append(Paragraph(_safe(edu_line), body_style))
            if edu.details:
                story.append(Paragraph(_safe(edu.details), body_style))

    if resume.certifications:
        add_section("Certifications")
        for cert in resume.certifications:
            story.append(Paragraph(f"- {_safe(cert)}", bullet_style))

    if resume.achievements:
        add_section("Achievements")
        for ach in resume.achievements:
            story.append(Paragraph(f"- {_safe(ach)}", bullet_style))

    story.append(Spacer(1, 2))
    doc.build(story)
    return buffer.getvalue()


def _add_bottom_border(paragraph, color_hex: str):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "2")
    bottom.set(qn("w:color"), color_hex.lstrip("#"))
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def export_resume_docx(
    resume: ResumeContentSchema,
    template_name: str = "classic_ats",
    page_preference: str = "one_page",
) -> bytes:
    cfg = TEMPLATE_CONFIGS.get(template_name, TEMPLATE_CONFIGS["classic_ats"])
    compact = page_preference == "one_page"
    r, g, b = cfg["accent_rgb"]
    accent_color = RGBColor(r, g, b)
    font_name = cfg["docx_font"]
    base_pt = 10 if compact else 10.5

    doc = Document()
    margin_in = 0.55 if compact else 0.75
    for section in doc.sections:
        section.top_margin = Inches(margin_in)
        section.bottom_margin = Inches(margin_in)
        section.left_margin = Inches(margin_in)
        section.right_margin = Inches(margin_in)

    normal_style = doc.styles["Normal"]
    normal_style.font.name = font_name
    normal_style.font.size = Pt(base_pt)

    # Header
    p_name = doc.add_paragraph()
    p_name.paragraph_format.space_after = Pt(2)
    run_name = p_name.add_run(resume.full_name or "Candidate Name")
    run_name.bold = True
    run_name.font.name = font_name
    run_name.font.size = Pt(17 if compact else 19)
    run_name.font.color.rgb = accent_color

    if resume.professional_headline:
        p_head = doc.add_paragraph()
        p_head.paragraph_format.space_after = Pt(2)
        run_head = p_head.add_run(resume.professional_headline)
        run_head.bold = True
        run_head.font.name = font_name
        run_head.font.size = Pt(10.5)
        run_head.font.color.rgb = RGBColor(51, 65, 85)

    contact_parts = [p for p in [resume.email, resume.phone, resume.location] if p]
    if contact_parts:
        p_contact = doc.add_paragraph()
        p_contact.paragraph_format.space_after = Pt(6)
        run_contact = p_contact.add_run("  |  ".join(contact_parts))
        run_contact.font.name = font_name
        run_contact.font.size = Pt(9.5)
        run_contact.font.color.rgb = RGBColor(71, 85, 105)

    def add_section_heading(title: str):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(7 if compact else 10)
        p.paragraph_format.space_after = Pt(3)
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        label = title.upper() if cfg["uppercase_headings"] else title
        run = p.add_run(label)
        run.bold = True
        run.font.name = font_name
        run.font.size = Pt(11)
        run.font.color.rgb = accent_color
        _add_bottom_border(p, cfg["accent_hex"])

    def add_body_line(text: str, bold_prefix: str = ""):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        if bold_prefix:
            rb = p.add_run(bold_prefix)
            rb.bold = True
            rb.font.name = font_name
            rb.font.size = Pt(base_pt)
        r_txt = p.add_run(text)
        r_txt.font.name = font_name
        r_txt.font.size = Pt(base_pt)

    def add_bullet_line(text: str):
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(1.5 if compact else 2.5)
        r_txt = p.add_run(text)
        r_txt.font.name = font_name
        r_txt.font.size = Pt(base_pt)

    if resume.professional_summary:
        add_section_heading("Professional Summary")
        add_body_line(resume.professional_summary)

    if resume.technical_skills or resume.soft_skills:
        add_section_heading("Technical Skills")
        for group, skills in resume.technical_skills.items():
            if skills:
                add_body_line(", ".join(skills), bold_prefix=f"{group}: ")
        if resume.soft_skills:
            add_body_line(", ".join(resume.soft_skills), bold_prefix="Soft Skills: ")

    if resume.professional_experience:
        add_section_heading("Professional Experience")
        for exp in resume.professional_experience:
            meta = " | ".join([p for p in [exp.role, exp.company, exp.dates, exp.location] if p])
            if meta:
                add_body_line("", bold_prefix=meta)
            for bullet in exp.bullets:
                if bullet.strip():
                    add_bullet_line(bullet.strip())

    if resume.career_gap_note:
        add_section_heading("Career Timeline Note")
        add_body_line(resume.career_gap_note)

    if resume.project_experience:
        add_section_heading("Projects")
        for proj in resume.project_experience:
            meta = " | ".join(
                p for p in [proj.name, proj.role_or_context, ", ".join(proj.technologies)] if p
            )
            add_body_line("", bold_prefix=meta)
            for bullet in proj.bullets:
                if bullet.strip():
                    add_bullet_line(bullet.strip())

    if resume.internships:
        add_section_heading("Internships")
        for item in resume.internships:
            add_bullet_line(item)

    if resume.education:
        add_section_heading("Education")
        for edu in resume.education:
            edu_line = " | ".join([p for p in [edu.degree, edu.institution, edu.graduation_year] if p])
            if edu_line:
                add_body_line(edu_line)
            if edu.details:
                add_body_line(edu.details)

    if resume.certifications:
        add_section_heading("Certifications")
        for cert in resume.certifications:
            add_bullet_line(cert)

    if resume.achievements:
        add_section_heading("Achievements")
        for ach in resume.achievements:
            add_bullet_line(ach)

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()
