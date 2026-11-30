# Letter Grid

Letter Grid is a locally run Wordle-style game with a FastAPI backend and React/Vite client. Each game is independent, supports a target length of 5–8 letters, and allows one more guess than its word length.

## Requirements

- Docker Desktop with Docker Compose, for the backend container workflow.
- Node.js 20 or newer and npm, for the frontend.
- Python 3.9 or newer and pip, if running the backend outside Docker.

## Run with Docker Compose

From the repository root:

```bash
docker compose up --build
```

The API listens at `http://localhost:8000`; interactive OpenAPI docs are at `http://localhost:8000/docs`. Compose checks `/health`, which verifies both API liveness and datastore reachability.

Stop the service with:

```bash
docker compose down
```

The named `wordle-data` volume keeps SQLite state when the backend container is recreated. `docker compose down -v` deletes that persistent data and should only be used when intentionally resetting saved games.

## Run the Frontend

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The frontend uses `http://localhost:8000` by default. To point it at another API URL:

```bash
VITE_API_URL=https://api.example.test npm run dev
```

## Run the Backend Without Docker

```bash
cd backend
python3 -m pip install -r requirements.txt
python3 -m uvicorn main:app --reload --port 8000
```

The default database path is `data/wordle.db` relative to the backend working directory. The API creates the parent directory and initializes its schema at startup.

## Tests and Checks

Backend tests use isolated temporary SQLite databases:

```bash
cd backend
python3 -m pytest
```

Frontend tests, lint, and production build:

```bash
cd frontend
npm test -- --run
npm run lint
npm run build
```

A lightweight manual end-to-end smoke check:

1. Start the backend with `docker compose up --build` and the frontend with `cd frontend && npm run dev`.
2. Open `http://localhost:5173`, select a word length, and start a grid.
3. Enter and submit a dictionary word using either keyboard. Confirm feedback appears in the row and on-screen keyboard.
4. Continue until the game is won or lost. Confirm further input is rejected and a loss reveals the answer.

## API

- `GET /health`: confirms the API can query its datastore.
- `POST /games` with `{"word_length": 5}`: creates a game; lengths 5–8 are accepted.
- `GET /games/{game_id}`: returns public state and ordered guess history.
- `POST /games/{game_id}/end`: deletes an active game and its guess history; returns `204`.
- `POST /games/{game_id}/guesses` with `{"guess": "crane"}`: validates and scores a guess.

Game state includes `max_turns`, `used_turns`, `remaining_turns`, `status`, and per-letter feedback (`correct`, `present`, `absent`). Each N-letter game has N+1 turns. Active games never expose their answer; the answer is included only after a win or loss. Invalid guesses return actionable `422` errors, unknown IDs return `404`, and submissions after completion return `409`.

Ending a game permanently deletes its progress. Its answer remains in the used-answer ledger so a later game receives a different word.

## Word List and Game Rules

Accepted guesses are loaded from `backend/data/english_words_alpha.txt`, a vendored copy of `dwyl/english-words` `words_alpha.txt`, distributed under the Unlicense. The application filters it to alphabetic ASCII entries of lengths 5–8, so the game does not need a third-party service or network access at runtime. This is a broad word list, not a claim that one file represents every English word or every dictionary convention.

Possible answers use a separate curated list of singular words. A valid guess may be plural or otherwise absent from the answer pool. Each target is recorded in SQLite and is never reused across games or backend restarts. If all answers of a requested length have been used, creation returns `503 answer_pool_exhausted` rather than repeating one. Feedback is computed in two passes: exact-position matches consume answer-letter counts first, then unmatched copies can be marked present only while counts remain. This ensures duplicate letters are never over-scored. Players are not required to reuse previously revealed letters.

## Configuration

- `DATABASE_PATH`: SQLite file path; default `data/wordle.db` (Compose sets `/app/data/wordle.db`).
- `ALLOWED_ORIGINS`: comma-separated allowed browser origins; default `http://localhost:5173`.
- `LOG_LEVEL`: Python logging level; default `INFO`.
- `VITE_API_URL`: frontend API base URL; default `http://localhost:8000`.
