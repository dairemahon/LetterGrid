"""FastAPI application entry point for the persisted Wordle service.

The application owns startup checks and HTTP configuration; game persistence
and scoring are kept in focused modules so public responses can enforce the
active-answer secrecy boundary consistently.
"""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from database import check_database, initialize_database


logging.basicConfig(level=settings.log_level)
logger = logging.getLogger(__name__)

app = FastAPI(title="Letter Grid API", version="1.0.0")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    """Initialize storage and fail fast when the configured datastore is unusable."""

    try:
        initialize_database()
        check_database()
    except Exception:
        logger.exception("Database initialization failed")
        raise


@app.get("/")
def read_root():
    return {"message": "Hello World"}


@app.get("/health")
def health_check():
    """Verify that the API process can reach its configured SQLite datastore."""

    check_database()
    return {"status": "healthy", "database": "ready"}
