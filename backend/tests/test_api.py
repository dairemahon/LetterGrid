"""Regression tests for the Wordle API and its authoritative game service.

Each test uses a temporary SQLite database and an injected answer so behavior
is deterministic, offline, and independent from production target selection.
"""

from collections.abc import Iterator
from pathlib import Path
import sqlite3
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

import database
import game_service as game_service_module
import main
from game_service import AnswerPoolExhaustedError, GameService, score_guess
from schemas import Feedback
from wordlist import ANSWER_WORDS, GUESS_WORDS


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    """Provide an isolated API client with deterministic targets by length."""

    database_path = tmp_path / "test.db"
    answers = {5: "crane", 6: "bright", 7: "airport", 8: "building"}
    monkeypatch.setattr(database, "_database_path", lambda: database_path)
    monkeypatch.setattr(
        main,
        "game_service",
        GameService(answer_selector=lambda length: answers[length]),
    )
    with TestClient(main.app, raise_server_exceptions=False) as test_client:
        yield test_client


def test_creation_validates_lengths_and_hides_active_answer(client: TestClient) -> None:
    """Valid lengths create answer-safe games while invalid lengths fail at 422."""

    response = client.post("/games", json={"word_length": 5})
    assert response.status_code == 201
    body = response.json()
    assert body["word_length"] == 5
    assert body["max_turns"] == 6
    assert body["remaining_turns"] == 6
    assert "answer" not in body

    for word_length in (6, 7, 8):
        valid_response = client.post("/games", json={"word_length": word_length})
        assert valid_response.status_code == 201
        assert valid_response.json()["max_turns"] == word_length + 1

    for invalid_length in (4, 9, "five"):
        invalid_response = client.post(
            "/games", json={"word_length": invalid_length}
        )
        assert invalid_response.status_code == 422


def test_valid_guess_is_persisted_and_history_is_ordered(client: TestClient) -> None:
    """A valid guess updates counts and remains available through a fresh service."""

    game_id = client.post("/games", json={"word_length": 5}).json()["id"]
    response = client.post(f"/games/{game_id}/guesses", json={"guess": "share"})
    assert response.status_code == 200
    body = response.json()
    assert body["used_turns"] == 1
    assert body["remaining_turns"] == 5
    assert body["guesses"][0]["turn_number"] == 1
    assert body["guesses"][0]["guess"] == "share"

    second_response = client.post(
        f"/games/{game_id}/guesses", json={"guess": "chair"}
    )
    assert second_response.status_code == 200
    assert second_response.json()["used_turns"] == 2
    second_guesses = second_response.json()["guesses"]
    assert [guess["turn_number"] for guess in second_guesses] == [1, 2]
    assert [guess["guess"] for guess in second_guesses] == ["share", "chair"]

    loaded = client.get(f"/games/{game_id}").json()
    assert [guess["guess"] for guess in loaded["guesses"]] == ["share", "chair"]


def test_persisted_games_keep_independent_guess_histories(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A guess and its history belong only to the game that received it."""

    answers = iter(("crane", "apple"))
    monkeypatch.setattr(
        main,
        "game_service",
        GameService(answer_selector=lambda _length: next(answers)),
    )
    first_id = client.post("/games", json={"word_length": 5}).json()["id"]
    second_id = client.post("/games", json={"word_length": 5}).json()["id"]

    guess_response = client.post(
        f"/games/{first_id}/guesses", json={"guess": "share"}
    )
    assert guess_response.status_code == 200
    first_game = client.get(f"/games/{first_id}").json()
    second_game = client.get(f"/games/{second_id}").json()

    assert [guess["guess"] for guess in first_game["guesses"]] == ["share"]
    assert second_game["guesses"] == []
    assert second_game["used_turns"] == 0
    assert "answer" not in second_game


def test_invalid_guesses_return_actionable_errors(client: TestClient) -> None:
    """Wrong length, non-letters, and dictionary misses remain client-correctable."""

    game_id = client.post("/games", json={"word_length": 5}).json()["id"]
    for guess, code in (
        ("cranee", "wrong_length"),
        ("cr@ne", "invalid_characters"),
        ("abcde", "not_a_word"),
    ):
        response = client.post(f"/games/{game_id}/guesses", json={"guess": guess})
        assert response.status_code == 422
        assert response.json()["detail"]["code"] == code

    accepted = client.post(f"/games/{game_id}/guesses", json={"guess": "audio"})
    assert accepted.status_code == 200


def test_vendored_dictionary_provides_broad_length_specific_guess_sets() -> None:
    """The accepted dictionary contains many offline words per game length."""

    assert all(len(GUESS_WORDS[length]) > 1000 for length in (5, 6, 7, 8))
    assert "audio" in GUESS_WORDS[5]


def test_new_games_never_reuse_answers_after_service_restart(client: TestClient) -> None:
    """The durable answer ledger prevents reuse even with a fresh service instance."""

    selected_answers = iter(("crane", "apple", "flame"))
    selector = lambda _length: next(selected_answers)
    first_service = GameService(answer_selector=selector)
    first_service.create_game(5)
    first_service.create_game(5)

    fresh_service = GameService(answer_selector=selector)
    fresh_service.create_game(5)

    with database.connect() as connection:
        persisted_answers = [
            row["answer"]
            for row in connection.execute("SELECT answer FROM games ORDER BY created_at, id")
        ]
        used_answers = [
            row["answer"]
            for row in connection.execute("SELECT answer FROM used_answers")
        ]
    assert persisted_answers == ["crane", "apple", "flame"]
    assert len(used_answers) == len(set(used_answers)) == 3


def test_database_migration_marks_answers_from_existing_games_as_used(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Upgrading an existing database cannot make an old target available again."""

    database_path = tmp_path / "legacy.db"
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            """
            CREATE TABLE games (
                id TEXT PRIMARY KEY,
                word_length INTEGER NOT NULL,
                answer TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            "INSERT INTO games VALUES (?, ?, ?, ?, ?, ?)",
            (
                "old-game",
                5,
                "crane",
                "in_progress",
                "2025-01-01T00:00:00+00:00",
                "2025-01-01T00:00:00+00:00",
            ),
        )

    monkeypatch.setattr(database, "_database_path", lambda: database_path)
    database.initialize_database()
    service = GameService(answer_selector=lambda _length: "crane")

    with pytest.raises(AnswerPoolExhaustedError):
        service.create_game(5)


def test_answer_pool_size_supports_repeated_games_without_plural_targets() -> None:
    """Each curated answer remains length-specific and non-plural, with room for replay."""

    for word_length, answers in ANSWER_WORDS.items():
        assert len(answers) >= 20
        assert all(
            len(answer) == word_length and answer.isalpha()
            for answer in answers
        )
        assert answers <= GUESS_WORDS[word_length]


def test_exhausted_answer_pool_returns_actionable_api_error(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An exhausted finite pool is reported clearly rather than repeating an answer."""

    monkeypatch.setattr(
        game_service_module,
        "answer_words_for",
        lambda _length: frozenset({"crane"}),
    )
    monkeypatch.setattr(
        main,
        "game_service",
        GameService(answer_selector=lambda _length: "crane"),
    )
    assert client.post("/games", json={"word_length": 5}).status_code == 201

    exhausted = client.post("/games", json={"word_length": 5})
    assert exhausted.status_code == 503
    assert exhausted.json()["detail"]["code"] == "answer_pool_exhausted"


def test_duplicate_scoring_obeys_answer_counts() -> None:
    """Exact matches consume copies before remaining letters become present."""

    assert score_guess("papal", "apple") == [
        Feedback.PRESENT,
        Feedback.PRESENT,
        Feedback.CORRECT,
        Feedback.ABSENT,
        Feedback.PRESENT,
    ]
    assert score_guess("ppppp", "apple") == [
        Feedback.ABSENT,
        Feedback.CORRECT,
        Feedback.CORRECT,
        Feedback.ABSENT,
        Feedback.ABSENT,
    ]


def test_win_reveals_answer_and_rejects_later_guesses(client: TestClient) -> None:
    """Winning ends the game and prevents any additional turn from being stored."""

    game_id = client.post("/games", json={"word_length": 5}).json()["id"]
    response = client.post(f"/games/{game_id}/guesses", json={"guess": "CRANE"})
    assert response.status_code == 200
    assert response.json()["status"] == "won"
    assert response.json()["answer"] == "crane"

    rejected = client.post(f"/games/{game_id}/guesses", json={"guess": "share"})
    assert rejected.status_code == 409


def test_loss_reveals_answer_on_exact_final_turn(client: TestClient) -> None:
    """A valid non-winning sixth guess loses a five-letter game exactly on turn six."""

    game_id = client.post("/games", json={"word_length": 5}).json()["id"]
    for turn in range(6):
        response = client.post(f"/games/{game_id}/guesses", json={"guess": "share"})
        assert response.status_code == 200
        assert response.json()["used_turns"] == turn + 1

    body = response.json()
    assert body["status"] == "lost"
    assert body["answer"] == "crane"
    assert client.post(f"/games/{game_id}/guesses", json={"guess": "share"}).status_code == 409


def test_unknown_game_and_health_are_handled(client: TestClient) -> None:
    """The API exposes datastore health and a stable 404 for unknown IDs."""

    assert client.get("/health").json() == {"status": "healthy", "database": "ready"}
    missing = client.get(f"/games/{uuid4()}")
    assert missing.status_code == 404


def test_ending_game_deletes_progress_but_keeps_answer_used(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Ending deletes the game and guesses, without making its answer reusable."""

    game_id = client.post("/games", json={"word_length": 5}).json()["id"]
    guess_response = client.post(
        f"/games/{game_id}/guesses", json={"guess": "share"}
    )
    assert guess_response.status_code == 200
    response = client.post(f"/games/{game_id}/end")
    assert response.status_code == 204
    assert client.get(f"/games/{game_id}").status_code == 404
    assert client.post(f"/games/{game_id}/guesses", json={"guess": "crane"}).status_code == 404
    assert client.post(f"/games/{game_id}/end").status_code == 404
    assert client.post(f"/games/{uuid4()}/end").status_code == 404
    with database.connect() as connection:
        guess_count = connection.execute(
            "SELECT COUNT(*) FROM guesses WHERE game_id = ?", (game_id,)
        ).fetchone()[0]
        used_answer = connection.execute(
            "SELECT answer FROM used_answers WHERE game_id = ?", (game_id,)
        ).fetchone()[0]
    assert guess_count == 0
    assert used_answer == "crane"
    assert client.post("/games", json={"word_length": 5}).status_code == 503
    monkeypatch.setattr(
        main,
        "game_service",
        GameService(answer_selector=lambda _length: "apple"),
    )
    next_game = client.post("/games", json={"word_length": 5})
    assert next_game.status_code == 201
    with database.connect() as connection:
        next_answer = connection.execute(
            "SELECT answer FROM games WHERE id = ?", (next_game.json()["id"],)
        ).fetchone()[0]
    assert next_answer == "apple"


def test_unexpected_error_is_logged_but_not_exposed(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Unexpected diagnostics may contain secrets, so responses stay generic."""

    def fail_with_sensitive_detail(_word_length: int) -> dict:
        raise RuntimeError("unexpected failure involving answer crane")

    monkeypatch.setattr(main.game_service, "create_game", fail_with_sensitive_detail)
    response = client.post("/games", json={"word_length": 5})

    assert response.status_code == 500
    assert response.json() == {
        "detail": {
            "code": "internal_error",
            "message": "An unexpected server error occurred.",
        }
    }
    assert "crane" not in response.text