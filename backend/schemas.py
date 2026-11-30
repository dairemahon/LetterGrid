"""Typed API schemas shared by the REST endpoints and their documentation.

These models describe the public contract without exposing an active answer.
Feedback is represented as explicit vocabulary so clients do not infer game
rules from presentation-specific colors.
"""


from datetime import datetime
from enum import Enum
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field, StrictInt, StrictStr


class GameStatus(str, Enum):
    """Allowed lifecycle states for a game."""

    IN_PROGRESS = "in_progress"
    WON = "won"
    LOST = "lost"
    ABANDONED = "abandoned"


class Feedback(str, Enum):
    """Stable per-letter scoring vocabulary returned to clients."""

    CORRECT = "correct"
    PRESENT = "present"
    ABSENT = "absent"


class CreateGameRequest(BaseModel):
    """Payload for creating a game with a five-to-eight-letter target."""

    word_length: StrictInt = Field(ge=5, le=8)


class GuessRequest(BaseModel):
    """Payload for submitting one candidate word to an existing game."""

    guess: StrictStr = Field(min_length=1)


class GuessResponse(BaseModel):
    """One normalized guess and its position-aligned feedback."""

    turn_number: int
    guess: str
    feedback: list[Feedback]
    created_at: datetime


class GameResponse(BaseModel):
    """Public game state, revealing the answer only after completion."""

    id: UUID
    word_length: int
    max_turns: int
    used_turns: int
    remaining_turns: int
    status: GameStatus
    guesses: list[GuessResponse]
    created_at: datetime
    updated_at: datetime
    answer: Optional[str] = None