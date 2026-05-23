from pydantic_settings import BaseSettings
from typing import List
import os


class Settings(BaseSettings):
    # App
    APP_NAME: str = "My GCP App"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "development"

    # Security
    SECRET_KEY: str = "change-me-in-production-use-secret-manager"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    ALGORITHM: str = "HS256"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://user:password@localhost:5432/appdb"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # CORS
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "https://your-frontend-domain.com",
    ]

    # GCP
    GCP_PROJECT_ID: str = ""
    GCP_BUCKET_NAME: str = ""
    GCP_REGION: str = "us-central1"

    # Google AI / Gemini
    GEMINI_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""   # alias — same key, both accepted
    GEMINI_MODEL: str = "gemini-2.5-flash"

    # Weather (OpenWeatherMap free tier)
    WEATHER_API_KEY: str = ""
    WEATHER_CITY: str = "Mumbai"

    # Stadium defaults (overridden per deployment)
    STADIUM_NAME: str = "CrowdSense Stadium"
    STADIUM_CAPACITY: int = 100000
    STADIUM_TOTAL_ZONES: int = 16
    STADIUM_TOTAL_GATES: int = 12

    # Emergency thresholds (0.0 - 1.0 density ratio)
    DENSITY_WARNING: float = 0.75
    DENSITY_HIGH: float = 0.85
    DENSITY_CRITICAL: float = 0.92
    DENSITY_CRUSH_IMMINENT: float = 0.97

    # Simulation
    SIMULATION_ENABLED: bool = True
    SIMULATION_INTERVAL_SECONDS: int = 5

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
