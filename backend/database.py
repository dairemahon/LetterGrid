"""SQLite connection and schema management for persisted Wordle games.

The API uses the standard-library SQLite driver to keep the local assessment
deployment small. Schema creation is idempotent, and callers own transactions
so gameplay updates can later guard status and turn limits atomically.
"""

from pathlib import Path
import sqlite3

from config import settings


def _database_path() -> Path:
    """Return the configured database path, creating its parent directory."""

    path = Path(settings.database_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def connect() -> sqlite3.Connection:
    """Open a row-producing SQLite connection with foreign keys enabled."""

    connection = sqlite3.connect(_database_path(), timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database() -> None:
    """Create the game and ordered-guess tables if they do not exist."""

    with connect() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS games (
                id TEXT PRIMARY KEY,
                word_length INTEGER NOT NULL CHECK (word_length BETWEEN 5 AND 8),
                answer TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('in_progress', 'won', 'lost')),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS guesses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
                turn_number INTEGER NOT NULL,
                guess TEXT NOT NULL,
                feedback TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(game_id, turn_number)
            );

            CREATE INDEX IF NOT EXISTS guesses_game_turn_idx
                ON guesses(game_id, turn_number);
            """
        )


def check_database() -> None:
    """Raise a database error if the configured datastore cannot be queried."""

    with connect() as connection:
        connection.execute("SELECT 1").fetchone()