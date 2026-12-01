# Letter Grid User Guide

Letter Grid is a Wordle-style game that runs locally in your browser. The backend and frontend run in separate terminals on your computer; no account or external word service is needed.

## What You Need

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) with Docker Compose enabled
- [Node.js 20 or newer](https://nodejs.org/) and npm
- Git, to clone the repository

## Start the Game

1. Clone the repository and enter its folder:

   ```bash
   git clone <repository-url> letter-grid
   cd letter-grid
   ```

   Replace `<repository-url>` with the clone URL shown on the repository page.

2. Start Docker Desktop, then start the API from the repository root:

   ```bash
   docker compose up --build
   ```

   Leave this terminal running. The API is available at `http://localhost:8000` and its interactive documentation is at `http://localhost:8000/docs`.

3. Open a second terminal, move into the frontend folder, and start the web app:

   ```bash
   cd letter-grid/frontend
   npm install
   npm run dev
   ```

   If you are already in the repository folder, use `cd frontend` instead of `cd letter-grid/frontend`.

4. Open the local address printed by Vite. By default, it is `http://localhost:5173`.

## Play

- Choose a target length from 5 to 8 letters, then select **Start a new grid**.
- You have one more guess than the target's length: 6 attempts for 5 letters, up to 9 attempts for 8 letters.
- Enter letters with your physical keyboard or the on-screen keyboard. Use **Enter** to submit and **Delete** or **Backspace** to remove a letter.
- Guesses must be alphabetic words of the selected length from the game's bundled word list. Letter case does not matter.
- Feedback marks letters that are in the correct position, present elsewhere in the answer, or absent. Repeated letters are scored according to how many copies occur in the answer.
- The answer stays hidden during play. It is revealed when you win or use all attempts.
- Your active games can be resumed from the browser. Each game is independent.

## Stop and Saved Games

Stop the frontend with `Ctrl+C` in its terminal. Stop the backend with `Ctrl+C` in its terminal, or run this from the repository root:

```bash
docker compose down
```

Saved games are kept in a Docker volume and remain available after stopping and restarting the backend. To intentionally erase all saved games, run:

```bash
docker compose down -v
```

This permanently deletes the saved game data. Do not use it unless you want to reset the local game history.

## Troubleshooting

- **Docker is unavailable:** Start Docker Desktop and wait for it to finish starting, then retry `docker compose up --build`.
- **The page cannot reach the API:** Confirm the backend terminal is still running and `http://localhost:8000/health` reports a healthy status.
- **A port is already in use:** Stop the other local app using port `8000` (API) or `5173` (frontend), then retry. Vite may offer a different frontend port; the API still allows the default frontend origin unless `ALLOWED_ORIGINS` is configured accordingly.
- **The game does not load after changing API settings:** The frontend defaults to `http://localhost:8000`. Configure `VITE_API_URL` before starting Vite if your API runs at another address, and ensure the backend `ALLOWED_ORIGINS` includes the frontend's browser origin.

For developer setup, API details, and test commands, see the repository's [README](README.md).
