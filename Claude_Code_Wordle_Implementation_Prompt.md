# Claude Code Implementation Prompt — Full-Stack Wordle

You are working in a repository that contains a Wordle assessment starter project. Complete the project end to end. Treat this as a production-quality take-home implementation: make sensible, documented choices when the starter does not prescribe one, but do not add unrelated features or rewrite working boilerplate unnecessarily.

## Objective

Build a full-stack Wordle application with a FastAPI REST backend and a React/Vite frontend. A player must be able to create and play any number of independent games. For each game, the player chooses a target-word length from **5 through 8**, and receives exactly **N + 1 guesses** for an N-letter word.

The finished application must run locally using the repository’s documented workflow (including Docker Compose for the backend), expose working API documentation, and pass automated tests.

## Collaboration protocol — ask before each build stage

Work as an interactive implementation partner, not a silent autonomous agent. The project brief is authoritative, but it does not settle every product and engineering decision.

1. **Begin with discovery questions.** After inspecting the repository and before editing code, summarize the existing state and ask a concise numbered set of every material unanswered question. Cover anything that would change scope, user experience, data retention, dictionary/word-list source, design direction, test tooling, API compatibility, deployment, or acceptance criteria. Include a recommended default and its consequence for each question.
2. **Pause for answers when a decision is material.** Do not make a material product, design, architecture, persistence, dependency, or API-contract assumption without explicit approval. If the user says to use your recommended defaults, record the decision briefly and proceed.
3. **Use these mandatory checkpoints, in order:**
   - repository assessment and implementation plan;
   - backend data model, word-list, and API contract;
   - backend implementation and scoring logic;
   - frontend interaction flow and visual design;
   - test plan and test implementation;
   - integration, Docker/docs, and final verification.
4. At the start of each checkpoint, state what has been completed, identify any new unresolved questions, ask them in a short numbered list, and wait for the user’s response before starting that checkpoint. If there are genuinely no unanswered questions, explicitly say so and ask for confirmation to continue rather than silently proceeding.
5. Do not re-ask questions that the user has already answered. Maintain a compact decision log in your messages (or an appropriate project document) so later work honors those answers.
6. Keep questions focused and actionable. Group related choices, avoid speculative questions with no impact, and always explain the trade-off. Report blockers immediately rather than working around them silently.
7. After each checkpoint, provide a brief evidence-based progress update (changed files, behavior implemented, and checks run), then move to the next checkpoint only after the user has answered/confirmed it.

## Commenting protocol — engineering-standard documentation

Write maintainable, idiomatic comments and documentation as code is created or changed. Apply the following protocol to **every non-trivial logical chunk of code**—a module section, class, component, public function, endpoint, service method, state transition, algorithm branch, configuration block, or test scenario—not merely to the file as a whole.

1. Start each module with a concise docstring/header that states its responsibility, key collaborators, and important assumptions or invariants.
2. Add standard language-appropriate API documentation to every public endpoint, exported React component/hook, public class, and non-obvious function. Document inputs, outputs, side effects, error behavior, and any state or security constraints that callers need to observe.
3. Precede each meaningful implementation section with a short comment that explains its purpose and why it belongs there. Use comments to make boundaries clear: request validation, persistence, domain rules, scoring, response mapping, UI state derivation, event handling, and error recovery.
4. Explain *why*, not just *what*, wherever the code is non-obvious. In particular, comment the two-pass duplicate-letter scoring algorithm, answer-secrecy boundary, database transaction/atomicity guard, response/error mapping, keyboard-status priority, request-cancellation handling, and accessibility behavior.
5. Comment all important edge cases, constraints, and trade-offs next to the code that enforces them. Examples include length 5–8, N+1 turn calculation, completed-game rejection, UTC timestamps, dictionary membership, and why an interaction is disabled.
6. Use descriptive names and clean structure first; do not substitute comments for readable code. Never add filler comments that merely restate syntax (for example, `// increment counter`) or let comments become stale after an edit.
7. In tests, give each test an intent-revealing name and add a short arrange/act/assert or scenario comment when setup or the edge case is not immediately clear. Explain the business rule or regression being protected, especially for duplicate letters, final-turn behavior, and concurrency.
8. Keep comments current in the same change that alters behavior. Before every checkpoint handoff and final verification, review changed code for inaccurate, missing, or redundant comments; fix them before reporting completion.

## Git workflow — small, verified milestone commits

Use Git to leave the work in a reviewable history. During discovery, inspect `git status`, the current branch, recent commits, and repository conventions. Ask the user to confirm the target branch and that you are authorized to create local commits before modifying code. If Git is not initialized, the working tree contains unrelated changes, the target branch is unclear, or commit authority is not confirmed, stop and ask; do not initialize a repository or include another person’s work.

Create commits at these logical milestones after the relevant checkpoint has been approved and its validation has passed. Do not make empty commits or a commit for every small edit.

| Milestone | Commit scope | Example message |
| --- | --- | --- |
| Backend foundation | Persistence setup, domain models, configuration, health check, and their focused tests | `feat(api): add persisted game foundation` |
| Game API and rules | Game endpoints, dictionary validation, Wordle scoring, state transitions, and backend tests | `feat(api): implement Wordle gameplay endpoints` |
| Playable client | New-game flow, board, keyboard input, API integration, and visual system | `feat(ui): build responsive word game interface` |
| Client quality | Frontend tests, accessibility/error/reliability handling, and E2E smoke coverage when used | `test(ui): cover gameplay interactions and states` |
| Delivery readiness | Docker/health integration, README, final test adjustments, and any necessary configuration | `docs: document setup and verification` |

Before every commit:

1. Inspect `git status --short` and `git diff`; stage only the files that belong to the milestone. Do not use a broad stage command when it could capture unrelated work.
2. Run `git diff --check` and the relevant automated tests/build checks. Fix failures before committing.
3. Review the staged diff for secrets, generated files, databases, build artifacts, debug code, and stale or missing comments. Remove anything inappropriate from the commit.
4. Use a concise conventional, imperative commit subject that identifies the user-visible or engineering outcome. Add a brief body when it records a notable design decision or exact validation performed.

After every commit, report the commit hash, subject, included scope, and checks that passed in the checkpoint update. Never amend, reset, rebase, force-push, alter shared history, change Git identity, or push to a remote unless the user explicitly requests that exact operation. Do not commit known-failing work unless the user gives explicit permission and the commit message clearly labels it as incomplete.

## First, inspect and preserve the starter

1. Read the existing README, source tree, package manifests, Docker configuration, and any existing tests before changing code.
2. Use the existing project structure where possible:
   - `backend/` for FastAPI code
   - `frontend/` for the Vite/React app
   - `docker-compose.yml` for the backend service
3. If the repository is missing some boilerplate described in the README, create the smallest conventional structure needed to deliver the application.
4. Do not commit secrets, generated dependency directories, databases, test artifacts, or build output.

## Required game rules

Implement all of these exactly:

- A target answer is a valid, non-plural word of the selected length.
- A guess must be a real word in the application’s dictionary and exactly the game’s configured length.
- Guesses are case-insensitive; normalize them consistently (for example, lowercase in storage/API and uppercase in the board).
- A game has `word_length + 1` allowed guesses. A 5-letter game has 6 guesses; a 7-letter game has 8.
- Players may create and play many games independently, and a game must remain available after a backend restart.
- Correctly score every guessed letter as `correct` (green), `present` (yellow), or `absent` (gray).
- Duplicate-letter scoring must follow Wordle-style count semantics. First mark exact-position matches, then mark remaining letters `present` only while unmatched instances remain in the answer. Never mark more copies of a letter as green/yellow than occur in the answer.
- A guess wins only when every position is `correct`.
- A game is lost after a valid non-winning final allowed guess.
- Do not accept additional guesses after a game is won or lost.
- Do not require a player to reuse letters previously marked correct or present in later guesses.

## Backend requirements

### Architecture and persistence

- Implement a REST API with FastAPI and typed Pydantic request/response models.
- Persist games and their ordered guess history in a durable local datastore. SQLite is the preferred default for this assessment; configure a persistent file path through an environment variable with a sensible local default, and ensure Docker uses a volume so state survives container recreation.
- Keep target words and allowed guesses separate conceptually. Use a version-controlled, local word-list source or small explicit dictionaries—do not make gameplay depend on a third-party API or network call. Document the source/curation approach and the non-plural answer rule.
- Select an eligible target at game creation. Make word selection injectable or otherwise controllable in tests, without adding a production backdoor that returns the secret answer.
- Never expose an active game’s target word in ordinary create or get-game responses. It may be returned only after the game reaches `won` or `lost`, so the frontend can reveal the answer after a loss.
- Ensure an atomic/guarded submit operation so two nearly simultaneous submissions cannot both consume the same final turn or append guesses after completion.

### API contract

Implement and document at least the following endpoints (paths may vary only if the README already establishes an equivalent convention):

| Method | Endpoint | Required behavior |
| --- | --- | --- |
| `GET` | `/health` | Liveness/readiness response that verifies the app can reach its datastore; use it in Docker health checks. |
| `POST` | `/games` | Accepts `word_length` (integer 5–8), creates a game, and returns its public state. |
| `GET` | `/games/{game_id}` | Returns the game’s public state, including ordered history, turns remaining, and status. Return 404 for an unknown ID. |
| `POST` | `/games/{game_id}/guesses` | Accepts one guess; validates and scores it; returns the updated public game state. |

The public game-state response should include enough information for the client to render without reconstructing logic: game ID, word length, maximum/used/remaining turns, `in_progress`/`won`/`lost` status, ordered guesses, and per-letter feedback. Once complete, include the answer. Use a stable, explicit feedback vocabulary such as `correct`, `present`, and `absent`.

Use clear, consistent error responses:

- Invalid configured length or malformed payload: 422 with actionable validation detail.
- Unknown game: 404.
- Guess with wrong length, invalid characters, or absent from the allowed dictionary: a client-correctable 422 or 400 response with a machine-readable/message field the UI can display.
- Guess submitted to a completed game: 409 Conflict.
- Unexpected server or datastore failure: do not leak tracebacks or secret answers; log diagnostic context server-side and return a safe 500 response.

Add CORS configuration appropriate for the Vite development origin, configurable from environment for deployment. Keep configuration, database path, logging level, and allowed frontend origins out of hardcoded application logic where practical.

### Backend quality and reliability

- Validate input at the API boundary and enforce important domain invariants in the game service/data layer as well.
- Store timestamps in UTC and order guess history deterministically by turn number.
- Use application logging that records startup failures and unexpected errors without logging the answer for active games.
- Make startup/database initialization predictable and fail fast with a useful error if storage cannot be initialized.
- Add a Docker health check that calls `/health`; ensure `docker compose up --build` starts the API at port 8000 and `http://localhost:8000/docs` works.
- Update `backend/requirements.txt`, Docker files, and compose configuration for all runtime dependencies.

## Frontend requirements

Build a clean, responsive React UI that communicates with the backend rather than simulating game logic locally.

### Original visual direction

Create an original, restrained editorial word-game interface. It may use familiar puzzle conventions such as a centered tile grid and an on-screen keyboard, but it must have its own visual identity—do not copy or recreate any specific publisher’s website, branding, logo, typography, layout, animations, color system, or proprietary assets.

- Use a calm, high-contrast palette: a warm off-white page background, near-black body text, a distinct accessible green/yellow/neutral feedback palette, and an original accent color for calls to action and focus rings.
- Favor generous whitespace, a narrow centered play column, strong typographic hierarchy, tactile square tiles with subtle borders and motion, and a compact responsive header. Use system fonts or an appropriately licensed open-source font, never a publisher-specific typeface or asset.
- Make the game’s title, iconography, labels, empty states, and microcopy original. A simple text-based title such as “Letter Grid” is preferable to borrowed branding.
- Provide a responsive mobile layout with tap-friendly keys and a desktop layout that remains focused on the board. Respect `prefers-reduced-motion` and use unobtrusive, accessible feedback animations.
- Before implementing this stage, present a short written visual concept (palette, typography choice, component hierarchy, responsive behavior, and accessibility approach) and ask the user to approve it. Do not use screenshots, copied CSS, or extracted assets from any external puzzle site.

### New game flow

- Present a word-length control limited to 5, 6, 7, and 8, with a clear indication that the player gets N+1 attempts.
- Create a game through the API and transition into the play view.
- Show usable loading, empty, and API-error states. The app must not appear frozen while requests are pending.

### Play view

- Render a board with exactly `word_length + 1` rows and `word_length` columns.
- Display submitted guesses and their per-tile green/yellow/gray feedback from the API.
- Let the player compose the active guess through both an on-screen keyboard and physical keyboard events. Support letter keys, Enter/Return to submit, and Backspace/Delete to remove a letter.
- Do not send a request until the active guess contains exactly the required number of letters.
- Disable or safely ignore input and duplicate submissions while a submit request is in flight or after the game completes.
- Render the keyboard using the strongest known state per letter: `correct` overrides `present`, which overrides `absent`. Do not mark a key gray if a later/other occurrence has stronger feedback.
- Display clear, accessible feedback for invalid guesses and network/API errors, preserving the player’s typed guess so they can correct it when appropriate.
- Clearly show remaining guesses/attempts and visual win/loss status. On loss, reveal the answer supplied by the completed-game API response.
- Offer an obvious way to start another game without corrupting the current game or its history.
- Use semantic controls, visible focus states, adequate color contrast, non-color feedback cues where reasonable, and ARIA live announcements for validation/result messages. Do not rely on color alone.

### Frontend reliability

- Centralize API calls in a small client/module with a configurable base URL, JSON/error handling, and request cancellation or equivalent protection against stale responses when changing games/unmounting.
- Keep the frontend as a rendering/input client: backend feedback is authoritative. Local board and keyboard derivation must be deterministic from returned state.
- Avoid hidden global mutable game state. Manage loading and error state explicitly.
- Ensure `npm run build` completes without warnings that indicate broken behavior, and update frontend dependencies/scripts only as needed.

## Automated testing (mandatory)

Create and run a meaningful automated test suite. Tests must be deterministic and must not rely on the network, a random answer, or manual inspection.

### Backend tests

Use pytest (and FastAPI’s testing facilities) with an isolated temporary test database. Cover at minimum:

1. Game creation for each valid length and rejection of values below 5, above 8, and invalid types.
2. Public response shape and confirmation that an active game never reveals its answer.
3. Valid-guess acceptance, history ordering, turn counts, and state persistence after creating a fresh app/database session against the same test database.
4. Invalid guesses: wrong length, non-alphabetic input, and dictionary rejection.
5. Exact-position, present-position, and absent feedback.
6. Multiple duplicate-letter edge cases, including a guess containing more copies than the target and a mix of green and yellow copies.
7. Win behavior, loss at exactly the final permitted turn, answer revelation only after completion, and rejection of post-completion guesses.
8. 404 behavior, health endpoint behavior, and a concurrency/atomicity regression test or a focused service-level test proving a completed game cannot receive an extra turn.

### Frontend tests

Use the project’s appropriate React test tooling (for example, Vitest plus React Testing Library). Cover at minimum:

1. New-game length selection and API request behavior.
2. Correct board dimensions for at least 5- and 8-letter games.
3. Physical keyboard and on-screen keyboard input, Backspace, and Enter behavior.
4. Submission is blocked until the word has the required length and is blocked during a pending request.
5. Rendering of API feedback/history, keyboard state priority, error messages, and completed win/loss state including answer reveal.

Add at least one lightweight end-to-end smoke test if the repository tooling supports it without unreasonable complexity: create a deterministic game, submit a known winning guess, and verify the complete flow. If adding browser E2E tooling would be disproportionate to the starter, document the manual end-to-end verification steps and ensure the backend and frontend suites independently cover the flow.

## Documentation and verification

Update the root README with:

- Prerequisites and exact commands to run backend, frontend, and tests.
- API endpoint examples or a concise API contract.
- Persistence and word-list decisions.
- Key design decisions, including duplicate-letter scoring and the API’s answer-secrecy rule.
- Any environment variables and their safe defaults.

Before finishing, run all applicable checks and fix failures:

```bash
# Backend (adapt paths/commands to the repository)
cd backend && pytest

# Frontend
cd frontend && npm test -- --run
npm run build

# Integration/startup
docker compose up --build -d
# Verify /health and /docs, then tear down when done
docker compose down
```

If a command cannot run because of a genuine environment limitation, do not hide it. State the exact command, failure reason, and any alternative verification performed. Do not claim a test passed unless you ran it successfully.

## Completion checklist

Do not stop until all applicable items are true:

- [ ] Multiple persisted games work independently.
- [ ] Word length 5–8 produces an N-column, N+1-row game with N+1 attempts.
- [ ] Only valid dictionary words of the right length are accepted.
- [ ] Green/yellow/gray scoring, including duplicates, is correct.
- [ ] The active answer is secret; completed games reveal it.
- [ ] Finished games reject additional guesses, including a final-turn race.
- [ ] The React UI supports on-screen and physical keyboards and clearly presents history, errors, and outcomes.
- [ ] The API, frontend build, and automated tests pass.
- [ ] Docker startup, health check, API docs, and README instructions are working and accurate.

## Final response format

When implementation is complete, provide a concise handoff containing:

1. A short summary of what changed.
2. The main API endpoints and how to run the app.
3. A list of every verification command actually run and its result.
4. Any known limitations or environment-blocked checks.

