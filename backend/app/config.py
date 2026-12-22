"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Dict, Tuple

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


# City centroids computed directly from the competition dataset (restaurants.json mean lat/lng).
CITY_CENTROIDS: Dict[str, Tuple[float, float]] = {
    "Bengaluru": (12.96801, 77.58710),
    "Chennai": (13.06893, 80.27467),
    "Delhi": (28.62248, 77.21457),
    "Hyderabad": (17.38923, 78.48036),
    "Mumbai": (19.05897, 72.87822),
    "Pune": (18.51159, 73.87447),
}

DEFAULT_CITY = "Bengaluru"


def normalize_city(city: str | None) -> str:
    if not city:
        return DEFAULT_CITY
    cleaned = city.strip().lower()
    aliases = {
        "bangalore": "Bengaluru",
        "bengaluru": "Bengaluru",
        "blr": "Bengaluru",
        "mumbai": "Mumbai",
        "bombay": "Mumbai",
        "delhi": "Delhi",
        "new delhi": "Delhi",
        "ncr": "Delhi",
        "hyderabad": "Hyderabad",
        "hyd": "Hyderabad",
        "chennai": "Chennai",
        "madras": "Chennai",
        "pune": "Pune",
    }
    if cleaned in aliases:
        return aliases[cleaned]
    for known in CITY_CENTROIDS:
        if known.lower() == cleaned:
            return known
    return city.strip()


def city_default_coords(city: str) -> Tuple[float, float]:
    norm = normalize_city(city)
    return CITY_CENTROIDS.get(norm, CITY_CENTROIDS[DEFAULT_CITY])


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    app_name: str = "Twiggy Genie Commerce API"
    log_level: str = "INFO"

    # Database: PostgreSQL 16 primary, SQLite optional local testing fallback
    database_url: str = "postgresql+psycopg://twiggy:twiggy_dev_password@localhost:5432/twiggy"

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        """Normalize Render/Heroku postgres:// and postgresql:// URLs to psycopg v3 driver."""
        if not isinstance(value, str):
            return value
        url = value.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url

    # Path to directory containing restaurants.json, dishes.json, intents.json
    dataset_dir: str = str(Path(__file__).resolve().parents[2])

    # Auth / Security
    jwt_secret_key: str = "dev-only-insecure-secret-change-me-in-production-64chars"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440
    confirmation_ttl_seconds: int = 300
    high_value_threshold_inr: int = 2000

    # Commerce / ETA
    delivery_fee_inr: int = 30
    tax_rate: float = 0.05
    avg_speed_kmph: float = 22.0
    road_distance_factor: float = 1.3

    # Order lifecycle simulator
    order_stage_seconds: int = 15

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    # Multi-provider LLM adapter (server-side ONLY)
    llm_provider: str = "auto"  # auto | gemini | openai_compatible | fallback
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    llm_api_key: str = ""
    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_model: str = "llama-3.3-70b-versatile"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_dataset_dir(self) -> Path:
        p = Path(self.dataset_dir)
        if not p.is_absolute():
            # Resolve relative to backend directory or cwd
            backend_rel = (Path(__file__).resolve().parents[1] / p).resolve()
            if (backend_rel / "restaurants.json").exists():
                return backend_rel
            cwd_rel = (Path.cwd() / p).resolve()
            if (cwd_rel / "restaurants.json").exists():
                return cwd_rel
        return p.resolve()

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()
