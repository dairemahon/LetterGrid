"""Runtime configuration for the Wordle API.

This module reads deployment-sensitive settings from environment variables so
the application can use the same code locally and in Docker without embedding
storage or browser-origin assumptions in the game domain.
"""

from dataclasses import dataclass
import os


@dataclass(frozen=True)
class Settings:
    """Validated runtime settings shared by the API and persistence layer."""

    database_path: str = os.getenv("DATABASE_PATH", "data/wordle.db")
    allowed_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv(
            "ALLOWED_ORIGINS", "http://localhost:5173"
        ).split(",")
        if origin.strip()
    )
    log_level: str = os.getenv("LOG_LEVEL", "INFO")


settings = Settings()