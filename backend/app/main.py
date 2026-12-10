from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import Base, engine
from app.routers import auth, candidates, dashboard, resumes
from app.services.ai_service import get_ai_mode

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title="AI Resume Builder & ATS Score Analyzer",
    version="1.0.0",
    description="Personal multi-candidate AI Resume Builder, ATS Compatibility Analyzer, and Naukri Profile Generator.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(candidates.router)
app.include_router(resumes.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "ai_mode": get_ai_mode(),
        "database": "sqlite" if settings.database_url.startswith("sqlite") else "postgresql",
    }
