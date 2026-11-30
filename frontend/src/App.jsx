/**
 * Letter Grid application shell.
 *
 * This component owns transient input and request state while the backend
 * owns guesses, scoring, turn counts, and game completion.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { createGame, endGame, getGame, submitGuess } from './api'
import './App.css'

const LENGTHS = [5, 6, 7, 8]
const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const FEEDBACK_PRIORITY = { absent: 1, present: 2, correct: 3 }
const ACTIVE_GAMES_KEY = 'letter-grid-active-games'
const CURRENT_GAME_LENGTH_KEY = 'letter-grid-current-game-length'

function readActiveGames() {
  try {
    const stored = JSON.parse(localStorage.getItem(ACTIVE_GAMES_KEY) || '{}')
    const validEntries = LENGTHS
      .filter((length) => typeof stored?.[length] === 'string')
      .map((length) => [length, stored[length]])
    return Object.fromEntries(validEntries)
  } catch {
    return {}
  }
}

function readCurrentGameLength(activeGames) {
  try {
    const storedValue = localStorage.getItem(CURRENT_GAME_LENGTH_KEY)
    if (storedValue === 'home') return null
    if (storedValue === null) return null

    const storedLength = Number(storedValue)
    if (LENGTHS.includes(storedLength) && activeGames[storedLength]) {
      return storedLength
    }
  } catch {
    return null
  }

  return null
}

function App() {
  const [activeGames, setActiveGames] = useState(readActiveGames)
  const [selectedLength, setSelectedLength] = useState(
    () => readCurrentGameLength(activeGames) ?? 5,
  )
  const [game, setGame] = useState(null)
  const [activeGuess, setActiveGuess] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const createAbortRef = useRef(null)
  const gameActionAbortRef = useRef(null)
  const startGameRef = useRef(null)
  const resumeLengthRef = useRef(readCurrentGameLength(activeGames))
  const draftsRef = useRef({})
  const helpDialogRef = useRef(null)
  const helpButtonRef = useRef(null)
  const endDialogRef = useRef(null)
  const endButtonRef = useRef(null)
  const [endError, setEndError] = useState('')

  const keyboardStatus = useMemo(() => {
    // A later gray result must not overwrite a stronger match from an earlier guess.
    const statuses = {}
    game?.guesses.forEach(({ guess, feedback }) => {
      guess.split('').forEach((letter, index) => {
        const nextStatus = feedback[index]
        if (
          !statuses[letter] ||
          FEEDBACK_PRIORITY[nextStatus] > FEEDBACK_PRIORITY[statuses[letter]]
        ) {
          statuses[letter] = nextStatus
        }
      })
    })
    return statuses
  }, [game])

  useEffect(() => {
    return () => {
      createAbortRef.current?.abort()
      gameActionAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const savedLength = resumeLengthRef.current
    if (savedLength === null) return

    startGameRef.current?.(savedLength)
  }, [])

  useEffect(() => {
    function handleKeyDown(event) {
      if (
        helpDialogRef.current?.open ||
        endDialogRef.current?.open ||
        !game ||
        submitting ||
        game.status !== 'in_progress'
      ) {
        return
      }

      const targetIsInteractive =
        event.target instanceof HTMLElement &&
        event.target.closest('button, input, select, textarea, a, [contenteditable="true"]')
      if (targetIsInteractive) return
      if (event.key === 'Enter') {
        event.preventDefault()
        submitActiveGuess()
      } else if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault()
        setActiveGuess((current) => current.slice(0, -1))
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault()
        addLetter(event.key)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  async function startGame(wordLength = selectedLength) {
    createAbortRef.current?.abort()
    const controller = new AbortController()
    createAbortRef.current = controller
    setLoading(true)
    setError('')
    setNotice('')
    setGame(null)
    setActiveGuess('')
    try {
      const savedId = activeGames[wordLength]
      const nextGame = savedId
        ? await getGame(savedId, controller.signal)
        : await createGame(wordLength, controller.signal)
      if (controller.signal.aborted) return
      updateActiveGames(nextGame)
      setGame(nextGame)
      setActiveGuess(draftsRef.current[wordLength] || '')
      setNotice(
        savedId
          ? 'Game resumed.'
          : `${wordLength} letters, ${wordLength + 1} attempts. Begin when ready.`,
      )
      if (nextGame.status === 'in_progress') {
        saveCurrentGameLength(wordLength)
      }
    } catch (requestError) {
      if (requestError.name !== 'AbortError' && !controller.signal.aborted) {
        if (requestError.status === 404 && activeGames[wordLength]) {
          removeActiveGame(wordLength)
          setError('The saved game could not be found. Start a new grid.')
        } else {
          setError(requestError.message || 'Unable to start a game.')
        }
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  startGameRef.current = startGame

  function saveCurrentGameLength(length) {
    try {
      localStorage.setItem(CURRENT_GAME_LENGTH_KEY, String(length))
    } catch {
      // The current game can still be played when browser storage is blocked.
    }
  }

  function clearCurrentGameLength(length) {
    try {
      if (length === undefined) {
        localStorage.setItem(CURRENT_GAME_LENGTH_KEY, 'home')
        return
      }

      const storedLength = Number(localStorage.getItem(CURRENT_GAME_LENGTH_KEY))
      if (storedLength === length) {
        localStorage.removeItem(CURRENT_GAME_LENGTH_KEY)
      }
    } catch {
      // The current game can still be played when browser storage is blocked.
    }
  }

  function saveActiveGames(nextGames) {
    try {
      localStorage.setItem(ACTIVE_GAMES_KEY, JSON.stringify(nextGames))
    } catch {
      // Play remains available for this session if browser storage is blocked.
    }
    setActiveGames(nextGames)
  }

  function removeActiveGame(length) {
    const nextGames = { ...activeGames }
    delete nextGames[length]
    saveActiveGames(nextGames)
    delete draftsRef.current[length]
    clearCurrentGameLength(length)
  }

  function updateActiveGames(nextGame) {
    if (nextGame.status === 'in_progress') {
      saveActiveGames({ ...activeGames, [nextGame.word_length]: nextGame.id })
    } else {
      removeActiveGame(nextGame.word_length)
    }
  }

  function addLetter(letter) {
    const maxLength = game?.word_length || selectedLength
    setActiveGuess((current) =>
      current.length < maxLength ? `${current}${letter.toLowerCase()}` : current,
    )
    setError('')
  }

  function removeLetter() {
    setActiveGuess((current) => current.slice(0, -1))
  }

  async function submitActiveGuess() {
    if (!game || submitting) return

    if (activeGuess.length !== game.word_length) {
      setError(`Enter ${game.word_length} letters before submitting.`)
      return
    }

    gameActionAbortRef.current?.abort()
    const controller = new AbortController()
    gameActionAbortRef.current = controller
    setSubmitting(true)
    setError('')
    try {
      const updatedGame = await submitGuess(game.id, activeGuess, controller.signal)
      if (controller.signal.aborted) return
      updateActiveGames(updatedGame)
      setGame(updatedGame)
      setActiveGuess('')
      delete draftsRef.current[game.word_length]
      if (updatedGame.status === 'won') setNotice('Solved. Excellent pattern work.')
      else if (updatedGame.status === 'lost') setNotice(`The answer was ${updatedGame.answer.toUpperCase()}.`)
      else setNotice(`${updatedGame.remaining_turns} attempts remain.`)
    } catch (requestError) {
      if (requestError.name !== 'AbortError') {
        setError(requestError.message || 'Unable to submit that guess.')
      }
    } finally {
      if (!controller.signal.aborted) setSubmitting(false)
    }
  }

  function handleNewGame() {
    if (submitting) return
    if (game?.status === 'in_progress') draftsRef.current[game.word_length] = activeGuess
    createAbortRef.current?.abort()
    gameActionAbortRef.current?.abort()
    clearCurrentGameLength()
    setLoading(false)
    setGame(null)
    setActiveGuess('')
    setError('')
    setNotice('Choose a length to begin a new grid.')
  }

  function openHelp() {
    helpDialogRef.current?.showModal()
  }

  function openEndConfirmation() {
    setEndError('')
    endDialogRef.current?.showModal()
  }

  async function confirmEndGame() {
    if (!game || submitting) return
    const controller = new AbortController()
    gameActionAbortRef.current = controller
    setSubmitting(true)
    setEndError('')
    try {
      await endGame(game.id, controller.signal)
      if (controller.signal.aborted) return
      removeActiveGame(game.word_length)
      endDialogRef.current?.close()
      setGame(null)
      setActiveGuess('')
      setError('')
      setNotice('Game ended.')
    } catch (requestError) {
      if (requestError.name !== 'AbortError' && !controller.signal.aborted) {
        setEndError(requestError.message || 'Unable to end this game.')
      }
    } finally {
      if (!controller.signal.aborted) setSubmitting(false)
    }
  }

  return (
    <main className="app-shell">
      <header className="site-header">
        <div className="header-title">
          <p className="eyebrow">A small daily ritual</p>
          <h1>
            <button
              className="title-button"
              type="button"
              onClick={handleNewGame}
              disabled={submitting}
            >
              Letter Grid
            </button>
          </h1>
        </div>
        <button
          ref={helpButtonRef}
          className="help-button"
          type="button"
          aria-label="How to play"
          title="How to play"
          aria-haspopup="dialog"
          onClick={openHelp}
        >
          ?
        </button>
        {game && (
          <button
            className="text-button header-new-game"
            type="button"
            onClick={handleNewGame}
            disabled={submitting}
          >
            New grid
          </button>
        )}
        {game?.status === 'in_progress' && (
          <button
            ref={endButtonRef}
            className="text-button header-end-game"
            type="button"
            disabled={submitting}
            onClick={openEndConfirmation}
          >
            End game
          </button>
        )}
      </header>
      <dialog
        ref={endDialogRef}
        className="help-dialog end-dialog"
        aria-labelledby="end-title"
        onClose={() => endButtonRef.current?.focus()}
        onCancel={(event) => {
          if (submitting) event.preventDefault()
        }}
      >
        <h2 id="end-title">End this game?</h2>
        <p>Your progress will be deleted. A new game will use a different word.</p>
        {endError && (
          <p className="error-message" role="alert">
            {endError}
          </p>
        )}
        <div className="dialog-actions">
          <button
            className="text-button"
            type="button"
            autoFocus
            disabled={submitting}
            onClick={() => endDialogRef.current?.close()}
          >
            Cancel
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={submitting}
            onClick={confirmEndGame}
          >
            {submitting ? 'Ending...' : 'End game'}
          </button>
        </div>
      </dialog>
      <dialog
        ref={helpDialogRef}
        className="help-dialog"
        aria-labelledby="help-title"
        onClose={() => helpButtonRef.current?.focus()}
      >
        <div className="help-header">
          <div>
            <p className="section-label">Letter Grid</p>
            <h2 id="help-title">How to play</h2>
          </div>
          <button
            className="help-close"
            type="button"
            aria-label="Close instructions"
            title="Close instructions"
            autoFocus
            onClick={() => helpDialogRef.current?.close()}
          >
            ×
          </button>
        </div>
        <p>Choose a word length from 5 to 8. You have one more guess than the number of letters.</p>
        <p>Enter a valid word using the keyboard on screen or your own keyboard, then press Enter.</p>
        <ul className="help-legend">
          <li>
            <span className="help-swatch correct" aria-hidden="true">A</span>
            <span>
              <strong>Correct:</strong> The letter is in the right place.
            </span>
          </li>
          <li>
            <span className="help-swatch present" aria-hidden="true">A</span>
            <span>
              <strong>Present:</strong> The letter is in the word, but in another place.
            </span>
          </li>
          <li>
            <span className="help-swatch absent" aria-hidden="true">A</span>
            <span>
              <strong>Absent:</strong> The letter is not in the word, or all its copies have
              already been accounted for.
            </span>
          </li>
        </ul>
        <p>Guess the word before your attempts run out. If you don’t, the answer is revealed.</p>
      </dialog>
      <section className={`play-column ${game ? 'has-game' : ''}`} aria-label="Letter Grid game">
        {!game ? (
          <section className="welcome-panel" aria-labelledby="welcome-title">
            <p className="section-label">Set the grid</p>
            <h2 id="welcome-title">How many letters are you thinking?</h2>
            <div className="length-options" role="group" aria-label="Word length">
              {LENGTHS.map((length) => (
                <button
                  className={`length-option ${selectedLength === length ? 'selected' : ''}`}
                  key={length}
                  type="button"
                  aria-pressed={selectedLength === length}
                  onClick={() => setSelectedLength(length)}
                >
                  <strong>{length}</strong>
                  <span>{length + 1} turns</span>
                  {activeGames[length] && (
                    <span className="active-game-marker">Active game</span>
                  )}
                </button>
              ))}
            </div>
            <button
              className="primary-button"
              type="button"
              onClick={() => startGame()}
              disabled={loading}
            >
              {loading
                ? 'Opening grid...'
                : activeGames[selectedLength]
                  ? 'Resume grid'
                  : 'Start a new grid'}
            </button>
            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}
          </section>
        ) : (
          <>
            <div className="game-meta">
              <div>
                <p className="section-label">Current grid</p>
                <p className="attempts">
                  <strong>{game.remaining_turns}</strong> attempts remaining
                </p>
              </div>
              <span className={`status-chip ${game.status}`}>
                {game.status.replace('_', ' ')}
              </span>
            </div>
            <Board game={game} activeGuess={activeGuess} />
            <p className="sr-only" aria-live="polite">{notice || error}</p>
            {error && (
              <p className="error-message visible-error" role="alert">
                {error}
              </p>
            )}
            {game.status !== 'in_progress' && (
              <div className={`outcome ${game.status}`} role="status">
                <p className="section-label">Grid complete</p>
                <strong>
                  {game.status === 'won'
                    ? 'You found the pattern.'
                    : `The answer was ${game.answer.toUpperCase()}.`}
                </strong>
                <button
                  className="primary-button small-button"
                  type="button"
                  onClick={handleNewGame}
                >
                  Play another
                </button>
              </div>
            )}
            <Keyboard
              statuses={keyboardStatus}
              disabled={submitting || game.status !== 'in_progress'}
              onLetter={addLetter}
              onBackspace={removeLetter}
              onSubmit={submitActiveGuess}
            />
          </>
        )}
      </section>
    </main>
  )
}

/** Render the fixed N+1 by N board from backend history and current input. */
function Board({ game, activeGuess }) {
  const rows = Array.from({ length: game.max_turns }, (_, index) => game.guesses[index])
  return (
    <div
      className={`board board-${game.word_length}`}
      aria-label={`${game.word_length} by ${game.max_turns} letter board`}
    >
      {rows.map((row, rowIndex) => (
        <div
          className="board-row"
          key={row ? `turn-${row.turn_number}` : `empty-${rowIndex}`}
        >
          {Array.from({ length: game.word_length }, (_, columnIndex) => {
            const letter =
              row?.guess[columnIndex] ||
              (!row && rowIndex === game.used_turns ? activeGuess[columnIndex] : '')
            const state = row?.feedback[columnIndex] || ''

            return (
              <div
                className={`tile ${state} ${letter ? 'filled' : ''}`}
                key={columnIndex}
                aria-label={letter ? `${letter}, ${state || 'current'}` : 'empty'}
              >
                {letter?.toUpperCase()}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** Render keyboard controls with strongest-known feedback per letter. */
function Keyboard({ statuses, disabled, onLetter, onBackspace, onSubmit }) {
  return (
    <div className="keyboard" aria-label="On-screen keyboard">
      {KEYBOARD_ROWS.map((row, rowIndex) => (
        <div className="keyboard-row" key={row}>
          {rowIndex === 2 && (
            <button
              className="keyboard-key wide-key"
              type="button"
              onClick={onSubmit}
              disabled={disabled}
            >
              Enter
            </button>
          )}
          {row.split('').map((letter) => (
            <button
              className={`keyboard-key ${statuses[letter] || ''}`}
              key={letter}
              type="button"
              onClick={() => onLetter(letter)}
              disabled={disabled}
              aria-label={`${letter} key${statuses[letter] ? `, ${statuses[letter]}` : ''}`}
            >
              {letter}
            </button>
          ))}
          {rowIndex === 2 && (
            <button
              className="keyboard-key wide-key"
              type="button"
              onClick={onBackspace}
              disabled={disabled}
              aria-label="Delete last letter"
            >
              Delete
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

export default App
