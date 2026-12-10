# AI Resume Builder and ATS Score Analyzer

A personal, multi-candidate AI-powered Resume Builder, Estimated ATS Compatibility Analyzer, and Naukri Profile Generator built with **Next.js + Tailwind CSS** and **Python FastAPI + OpenAI Structured Outputs**.

## Key Features

- **Dashboard Overview**: Tracks total candidates processed, resumes generated, resumes pending review, average estimated ATS score, candidates needing improvements, and recent activity.
- **Independent Multi-Candidate Profiles**: Strictly isolated per-candidate storage supporting Freshers, Experienced IT professionals, Career-Gap candidates, Non-IT to IT switchers, IT-to-IT switchers, and Returning-to-work candidates.
- **PDF & DOCX Resume Extraction**: Automatically parses uploaded PDFs (`PyMuPDF`) and DOCX (`python-docx`) files, populates editable review forms, and generates clarification questions for missing details instead of inventing facts.
- **Job Description Matching**: Extracts required skills, preferred skills, and experience requirements; identifies matching vs. missing skills; never adds unconfirmed skills unless explicitly confirmed by the candidate.
- **Transparent 100-Point Estimated ATS Compatibility Analyzer**:
  - Job description keyword alignment: **30 pts**
  - Technical skill matching: **25 pts**
  - Relevant experience: **20 pts**
  - Resume structure and formatting: **15 pts**
  - Completeness and readability: **10 pts**
  - Clearly labeled as an **Estimated ATS Compatibility Score** with category explanations, **"What Should Be Improved?"**, **"Improve My Resume"** one-click versioning, and Before/After comparison.
- **Naukri Profile Generator**: Generates headline, summary, key skills, IT skills, employment details, project descriptions, preferred roles, and preferred locations with individual Copy buttons.
- **Editable Preview & Consistent Export**: Single-column ATS-friendly templates (*Classic ATS*, *Modern Minimal ATS*, *Executive Single-Column*) with 1-page / 2-page formatting and consistent PDF (`ReportLab`) & DOCX (`python-docx`) downloads.

## Setup Instructions

### 1. Backend (FastAPI + Python)

```powershell
cd backend
# Create and activate virtual environment (if not already created)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Copy `.env.example` to `.env` (already pre-created for local dev in `backend/.env`) and configure:

- `OPENAI_API_KEY`: Your OpenAI API key (kept strictly on the backend). When omitted, a deterministic local fallback engine runs so all workflows remain testable.
- `DATABASE_URL`: Defaults to SQLite (`sqlite:///./resume_builder.db`) for immediate local use. To use **PostgreSQL or Supabase**, install `psycopg[binary]` and set:
  ```
  DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DB_NAME
  ```
- `ADMIN_USERNAME` / `ADMIN_PASSWORD` / `AUTH_SECRET_KEY`: Personal login credentials and JWT signing secret.

Start the backend server:

```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Frontend (Next.js + Tailwind CSS)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser and sign in with the credentials configured in `backend/.env` (default: `admin` / `changeme123`).

### 3. Security & Privacy

- API keys are read exclusively in the FastAPI backend and never sent to browser code.
- OpenAI structured output requests pass `store=False` so candidate records are not stored for model training.
- Deleting a candidate permanently deletes their database profile, resume versions, ATS reports, and uploaded PDF/DOCX files on disk.
