"""Domain service for persisted Wordle games and authoritative scoring.

The service owns normalization, dictionary validation, target selection,
duplicate-letter feedback, and state transitions. SQLite transactions lock the
game row before checking status and turn capacity so concurrent submissions
cannot consume the same final turn.
"""

from collections import Counter
from datetime import datetime, timezone
import json
import random
import sqlite3
from typing import Callable, Optional
from uuid import UUID, uuid4

from database import connect
from schemas import Feedback, GameStatus
from wordlist import answer_words_for, is_allowed_guess


class GameError(Exception):
    """Base class for expected game-domain errors exposed by the API."""


class GameNotFoundError(GameError):
    """Raised when a requested game ID does not exist."""


class CompletedGameError(GameError):
    """Raised when a guess targets a game that has already ended."""


class InvalidGuessError(GameError):
    """Raised when a guess violates length, character, or dictionary rules."""

    def __init__(self, message: str, code: str) -> None:
        super().__init__(message)
        self.code = code


class AnswerPoolExhaustedError(GameError):
    """Raised when no unused target words remain for the requested length."""


def utc_now() -> str:
    """Return an explicit UTC timestamp suitable for SQLite text storage."""

    return datetime.now(timezone.utc).isoformat()


def normalize_guess(guess: str) -> str:
    """Normalize user input once at the domain boundary."""

    return guess.strip().lower()


def score_guess(guess: str, answer: str) -> list[Feedback]:
    """Score a guess using Wordle count semantics for duplicate letters.

    The first pass consumes exact matches. The second pass marks a remaining
    guess letter present only when an unmatched copy remains in the answer,
    preventing green/yellow feedback from exceeding answer letter counts.
    """

    feedback = [Feedback.ABSENT] * len(guess)
    remaining = Counter(answer)

    for index, letter in enumerate(guess):
        if letter == answer[index]:
            feedback[index] = Feedback.CORRECT
            remaining[letter] -= 1

    for index, letter in enumerate(guess):
        if feedback[index] is Feedback.CORRECT:
            continue
        if remaining[letter] > 0:
            feedback[index] = Feedback.PRESENT
            remaining[letter] -= 1

    return feedback


class GameService:
    """Coordinate persisted games while keeping target words private."""

    def __init__(
        self,
        answer_selector: Optional[Callable[[int], str]] = None,
    ) -> None:
        self.answer_selector = answer_selector

    @staticmethod
    def _max_turns(word_length: int) -> int:
        """Apply the product rule that each game allows N plus one guesses."""

        return word_length + 1

    def create_game(self, word_length: int) -> dict:
        """Create a game with a never-before-used answer, atomically."""

        game_id = uuid4()
        timestamp = utc_now()
        with connect() as connection:
            # Serialize answer allocation so concurrent game creations cannot
            # select the same last unused word.
            connection.execute("BEGIN IMMEDIATE")
            eligible_answers = answer_words_for(word_length)
            used_answers = {
                row["answer"]
                for row in connection.execute("SELECT answer FROM used_answers")
            }
            available_answers = sorted(eligible_answers - used_answers)
            if not available_answers:
                raise AnswerPoolExhaustedError(
                    f"No unused answer words remain for length {word_length}"
                )

            answer = (
                normalize_guess(self.answer_selector(word_length))
                if self.answer_selector is not None
                else random.choice(available_answers)
            )
            if answer not in available_answers:
                raise AnswerPoolExhaustedError(
                    "The selected answer has already been used"
                )
            if len(answer) != word_length or not answer.isalpha() or not answer.isascii():
                raise ValueError("Configured answer does not match the requested length")

            connection.execute(
                """
                INSERT INTO games (id, word_length, answer, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    str(game_id),
                    word_length,
                    answer,
                    GameStatus.IN_PROGRESS.value,
                    timestamp,
                    timestamp,
                ),
            )
            connection.execute(
                "INSERT INTO used_answers (answer, game_id, used_at) VALUES (?, ?, ?)",
                (answer, str(game_id), timestamp),
            )
        return self.get_game(game_id)

    def get_game(self, game_id: UUID) -> dict:
        """Return public state while revealing the answer only after completion."""

        with connect() as connection:
            game = connection.execute(
                "SELECT * FROM games WHERE id = ?", (str(game_id),)
            ).fetchone()
            if game is None:
                raise GameNotFoundError("Game was not found")
            abandoned = connection.execute(
                "SELECT 1 FROM abandoned_games WHERE game_id = ?", (str(game_id),)
            ).fetchone() is not None
            guesses = connection.execute(
                """
                SELECT turn_number, guess, feedback, created_at
                FROM guesses WHERE game_id = ? ORDER BY turn_number ASC
                """,
                (str(game_id),),
            ).fetchall()

        used_turns = len(guesses)
        max_turns = self._max_turns(game["word_length"])
        result = {
            "id": UUID(game["id"]),
            "word_length": game["word_length"],
            "max_turns": max_turns,
            "used_turns": used_turns,
            "remaining_turns": max_turns - used_turns,
            "status": GameStatus.ABANDONED.value if abandoned else game["status"],
            "guesses": [
                {
                    "turn_number": guess["turn_number"],
                    "guess": guess["guess"],
                    "feedback": json.loads(guess["feedback"]),
                    "created_at": guess["created_at"],
                }
                for guess in guesses
            ],
            "created_at": game["created_at"],
            "updated_at": game["updated_at"],
        }
        if not abandoned and game["status"] != GameStatus.IN_PROGRESS.value:
            result["answer"] = game["answer"]
        return result

    def end_game(self, game_id: UUID) -> None:
        """Delete an active game and its guesses, retaining its used answer."""

        with connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            game = connection.execute(
                "SELECT status FROM games WHERE id = ?", (str(game_id),)
            ).fetchone()
            if game is None:
                raise GameNotFoundError("Game was not found")
            abandoned = connection.execute(
                "SELECT 1 FROM abandoned_games WHERE game_id = ?", (str(game_id),)
            ).fetchone()
            if game["status"] != GameStatus.IN_PROGRESS.value or abandoned:
                raise CompletedGameError("This game is already complete")
            connection.execute("DELETE FROM games WHERE id = ?", (str(game_id),))

    def submit_guess(self, game_id: UUID, raw_guess: str) -> dict:
        """Validate, score, and atomically append one guess to a game."""

        guess = normalize_guess(raw_guess)
        with connect() as connection:
            # BEGIN IMMEDIATE serializes writers before checking the final turn
            # and completion state, closing the race between two submissions.
            connection.execute("BEGIN IMMEDIATE")
            game = connection.execute(
                "SELECT * FROM games WHERE id = ?", (str(game_id),)
            ).fetchone()
            if game is None:
                raise GameNotFoundError("Game was not found")
            abandoned = connection.execute(
                "SELECT 1 FROM abandoned_games WHERE game_id = ?", (str(game_id),)
            ).fetchone()
            if game["status"] != GameStatus.IN_PROGRESS.value or abandoned:
                raise CompletedGameError("This game is already complete")

            self._validate_guess(guess, game["word_length"])
            used_turns = connection.execute(
                "SELECT COUNT(*) AS count FROM guesses WHERE game_id = ?",
                (str(game_id),),
            ).fetchone()["count"]
            max_turns = self._max_turns(game["word_length"])
            if used_turns >= max_turns:
                raise CompletedGameError("This game has no turns remaining")

            feedback = score_guess(guess, game["answer"])
            won = all(item is Feedback.CORRECT for item in feedback)
            final_turn = used_turns + 1 == max_turns
            status = (
                GameStatus.WON.value
                if won
                else GameStatus.LOST.value
                if final_turn
                else GameStatus.IN_PROGRESS.value
            )
            timestamp = utc_now()
            connection.execute(
                """
                INSERT INTO guesses (game_id, turn_number, guess, feedback, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    str(game_id),
                    used_turns + 1,
                    guess,
                    json.dumps([item.value for item in feedback]),
                    timestamp,
                ),
            )
            connection.execute(
                "UPDATE games SET status = ?, updated_at = ? WHERE id = ? AND status = ?",
                (status, timestamp, str(game_id), GameStatus.IN_PROGRESS.value),
            )

        return self.get_game(game_id)

    @staticmethod
    def _validate_guess(guess: str, word_length: int) -> None:
        """Enforce client-correctable guess rules before scoring."""

        if len(guess) != word_length:
            raise InvalidGuessError(
                f"Guess must contain exactly {word_length} letters", "wrong_length"
            )
        if not guess.isalpha() or not guess.isascii():
            raise InvalidGuessError(
                "Guess must contain only alphabetic ASCII letters", "invalid_characters"
            )
        if not is_allowed_guess(guess, word_length):
            raise InvalidGuessError("Guess is not in the game dictionary", "not_a_word")