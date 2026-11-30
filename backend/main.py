"""FastAPI application entry point for the persisted Wordle service.

The application owns startup checks and HTTP configuration; game persistence
and scoring are kept in focused modules so public responses can enforce the
active-answer secrecy boundary consistently.
"""

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator
from uuid import UUID

from fastapi import FastAPI, HTTPException, Path, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from config import settings
from database import check_database, initialize_database
from game_service import (
    AnswerPoolExhaustedError,
    CompletedGameError,
    GameNotFoundError,
    GameService,
    InvalidGuessError,
)
from schemas import CreateGameRequest, GameResponse, GuessRequest


logging.basicConfig(level=settings.log_level)
logger = logging.getLogger(__name__)

game_service = GameService()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize storage before serving requests and fail fast on errors."""

    try:
        initialize_database()
        check_database()
    except Exception:
        logger.exception("Database initialization failed")
        raise
    yield


app = FastAPI(title="Letter Grid API", version="1.0.0", lifespan=lifespan)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, error: Exception) -> JSONResponse:
    """Log unexpected diagnostics privately and return a safe generic response."""

    logger.error(
        "Unexpected API failure for %s %s",
        request.method,
        request.url.path,
        exc_info=(type(error), error, error.__traceback__),
    )
    return JSONResponse(
        status_code=500,
        content={
            "detail": {
                "code": "internal_error",
                "message": "An unexpected server error occurred.",
            }
        },
    )


@app.get("/")
def read_root():
    return {"message": "Hello World"}


@app.get("/health")
def health_check():
    """Verify that the API process can reach its configured SQLite datastore."""

    check_database()
    return {"status": "healthy", "database": "ready"}


@app.post(
    "/games",
    response_model=GameResponse,
    response_model_exclude_none=True,
    status_code=201,
)
def create_game(request: CreateGameRequest) -> dict:
    """Create an independent game and return its answer-safe public state."""

    try:
        return game_service.create_game(request.word_length)
    except AnswerPoolExhaustedError as error:
        raise HTTPException(
            status_code=503,
            detail={"code": "answer_pool_exhausted", "message": str(error)},
        ) from error


@app.get(
    "/games/{game_id}",
    response_model=GameResponse,
    response_model_exclude_none=True,
)
def get_game(game_id: UUID = Path(description="The game identifier")) -> dict:
    """Return ordered game history without exposing an active answer."""

    try:
        return game_service.get_game(game_id)
    except GameNotFoundError as error:
        raise HTTPException(
            status_code=404,
            detail={"code": "not_found", "message": str(error)},
        ) from error


@app.post(
    "/games/{game_id}/end",
    status_code=204,
)
def end_game(game_id: UUID = Path(description="The game identifier")) -> Response:
    """Delete an active game's progress while keeping its answer unavailable."""

    try:
        game_service.end_game(game_id)
        return Response(status_code=204)
    except GameNotFoundError as error:
        raise HTTPException(
            status_code=404,
            detail={"code": "not_found", "message": str(error)},
        ) from error
    except CompletedGameError as error:
        raise HTTPException(
            status_code=409,
            detail={"code": "completed", "message": str(error)},
        ) from error


@app.post(
    "/games/{game_id}/guesses",
    response_model=GameResponse,
    response_model_exclude_none=True,
)
def submit_guess(
    request: GuessRequest,
    game_id: UUID = Path(description="The game identifier"),
) -> dict:
    """Validate and score one guess, mapping domain failures to safe HTTP errors."""

    try:
        return game_service.submit_guess(game_id, request.guess)
    except GameNotFoundError as error:
        raise HTTPException(
            status_code=404,
            detail={"code": "not_found", "message": str(error)},
        ) from error
    except CompletedGameError as error:
        raise HTTPException(
            status_code=409,
            detail={"code": "completed", "message": str(error)},
        ) from error
    except InvalidGuessError as error:
        raise HTTPException(
            status_code=422,
            detail={"code": error.code, "message": str(error)},
        ) from error
