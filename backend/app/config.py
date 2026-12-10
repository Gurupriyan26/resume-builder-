from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = f"sqlite:///{(BASE_DIR / 'resume_builder.db').as_posix()}"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    openai_base_url: str = ""

    auth_secret_key: str = "dev-secret-change-in-production-9f4c2a1b"
    admin_username: str = "admin"
    admin_password: str = "changeme123"
    token_expire_minutes: int = 60 * 24 * 7  # 7 days

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    upload_dir: str = str(BASE_DIR / "uploads")

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        if not path.is_absolute():
            path = BASE_DIR / path
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def openai_enabled(self) -> bool:
        key = (self.openai_api_key or "").strip()
        return bool(key) and not key.startswith("your-")


@lru_cache
def get_settings() -> Settings:
    return Settings()
