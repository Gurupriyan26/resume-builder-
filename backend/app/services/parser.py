from pathlib import Path
import pymupdf
from docx import Document


def extract_text_from_pdf(file_path: Path) -> str:
    """Extract clean reading-order text from a PDF file using PyMuPDF."""
    pages: list[str] = []
    with pymupdf.open(str(file_path)) as doc:
        for page in doc:
            text = page.get_text("text")
            if text:
                pages.append(text.strip())
    return "\n\n".join(pages).strip()


def extract_text_from_docx(file_path: Path) -> str:
    """Extract paragraph and table cell text from a DOCX file using python-docx."""
    doc = Document(str(file_path))
    parts: list[str] = []
    for para in doc.paragraphs:
        text = para.text.strip()
        if text:
            parts.append(text)
    for table in doc.tables:
        for row in table.rows:
            row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_cells:
                parts.append(" | ".join(row_cells))
    return "\n".join(parts).strip()


def extract_resume_text(file_path: Path, file_ext: str) -> str:
    ext = file_ext.lower().lstrip(".")
    if ext == "pdf":
        return extract_text_from_pdf(file_path)
    if ext == "docx":
        return extract_text_from_docx(file_path)
    raise ValueError(f"Unsupported file format: .{ext}. Only PDF and DOCX are supported.")
