/**
 * Centralized HTTP client for the Letter Grid API.
 *
 * The UI treats returned game state as authoritative. Requests accept an
 * AbortSignal so changing games or unmounting cannot apply stale responses.
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

/**
 * Send a JSON request and convert API failures into display-ready errors.
 * @param {string} path API-relative request path.
 * @param {RequestInit} options Fetch options, including an optional signal.
 * @returns {Promise<Object>} Parsed JSON response.
 * @throws {Error & {code?: string}} An error with server message and code.
 */
async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = payload.detail
    const error = new Error(
      typeof detail === 'object' ? detail.message : detail || 'The API request failed.',
    )
    if (typeof detail === 'object') error.code = detail.code
    error.status = response.status
    throw error
  }

  return payload
}

/** Create a new game with the requested target length. */
export function createGame(wordLength, signal) {
  return request('/games', {
    method: 'POST',
    body: JSON.stringify({ word_length: wordLength }),
    signal,
  })
}

/** Retrieve the authoritative state of a previously created game. */
export function getGame(gameId, signal) {
  return request(`/games/${encodeURIComponent(gameId)}`, { signal })
}

/** End an active game and delete its progress. */
export function endGame(gameId, signal) {
  return request(`/games/${encodeURIComponent(gameId)}/end`, {
    method: 'POST',
    signal,
  })
}

/** Submit one normalized or raw guess to an existing game. */
export function submitGuess(gameId, guess, signal) {
  return request(`/games/${gameId}/guesses`, {
    method: 'POST',
    body: JSON.stringify({ guess }),
    signal,
  })
}
