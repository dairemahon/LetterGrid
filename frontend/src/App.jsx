/**
 * Letter Grid application shell.
 *
 * This component owns transient input and request state while the backend
 * owns guesses, scoring, turn counts, and game completion.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { createGame, submitGuess } from './api'
import './App.css'

const LENGTHS = [5, 6, 7, 8]
const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const FEEDBACK_PRIORITY = { absent: 1, present: 2, correct: 3 }

function App() {
  const [selectedLength, setSelectedLength] = useState(5)
  const [game, setGame] = useState(null)
  const [activeGuess, setActiveGuess] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const createAbortRef = useRef(null)
  const submitAbortRef = useRef(null)

  const keyboardStatus = useMemo(() => {
    const statuses = {}
    game?.guesses.forEach(({ guess, feedback }) => {
      guess.split('').forEach((letter, index) => {
        const nextStatus = feedback[index]
        if (!statuses[letter] || FEEDBACK_PRIORITY[nextStatus] > FEEDBACK_PRIORITY[statuses[letter]]) {
          statuses[letter] = nextStatus
        }
      })
    })
    return statuses
  }, [game])

  useEffect(() => {
    return () => {
      createAbortRef.current?.abort()
      submitAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event) {
      if (!game || submitting || game.status !== 'in_progress') return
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

  async function startGame() {
    createAbortRef.current?.abort()
    const controller = new AbortController()
    createAbortRef.current = controller
    setLoading(true)
    setError('')
    setNotice('')
    setGame(null)
    setActiveGuess('')
    try {
      const nextGame = await createGame(selectedLength, controller.signal)
      setGame(nextGame)
      setNotice(`${selectedLength} letters, ${selectedLength + 1} attempts. Begin when ready.`)
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message || 'Unable to start a game.')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function addLetter(letter) {
    setActiveGuess((current) => current.length < (game?.word_length || selectedLength) ? `${current}${letter.toLowerCase()}` : current)
    setError('')
  }

  function removeLetter() {
    setActiveGuess((current) => current.slice(0, -1))
  }

  async function submitActiveGuess() {
    if (!game || submitting || activeGuess.length !== game.word_length) {
      if (game && activeGuess.length !== game.word_length) setError(`Enter ${game.word_length} letters before submitting.`)
      return
    }

    submitAbortRef.current?.abort()
    const controller = new AbortController()
    submitAbortRef.current = controller
    setSubmitting(true)
    setError('')
    try {
      const updatedGame = await submitGuess(game.id, activeGuess, controller.signal)
      setGame(updatedGame)
      setActiveGuess('')
      if (updatedGame.status === 'won') setNotice('Solved. Excellent pattern work.')
      else if (updatedGame.status === 'lost') setNotice(`The answer was ${updatedGame.answer.toUpperCase()}.`)
      else setNotice(`${updatedGame.remaining_turns} attempts remain.`)
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message || 'Unable to submit that guess.')
    } finally {
      if (!controller.signal.aborted) setSubmitting(false)
    }
  }

  function handleNewGame() {
    createAbortRef.current?.abort()
    submitAbortRef.current?.abort()
    setGame(null)
    setActiveGuess('')
    setError('')
    setNotice('Choose a length to begin a new grid.')
  }

  return (
    <main className="app-shell">
      <header className="site-header">
        <div><p className="eyebrow">A small daily ritual</p><h1>Letter Grid</h1></div>
        {game && <button className="text-button" type="button" onClick={handleNewGame}>New grid</button>}
      </header>
      <section className={`play-column ${game ? 'has-game' : ''}`} aria-label="Letter Grid game">
        {!game ? (
          <section className="welcome-panel" aria-labelledby="welcome-title">
            <p className="section-label">Set the grid</p>
            <h2 id="welcome-title">How many letters are you thinking?</h2>
            <div className="length-options" role="group" aria-label="Word length">
              {LENGTHS.map((length) => <button className={`length-option ${selectedLength === length ? 'selected' : ''}`} key={length} type="button" aria-pressed={selectedLength === length} onClick={() => setSelectedLength(length)}><strong>{length}</strong><span>{length + 1} turns</span></button>)}
            </div>
            <button className="primary-button" type="button" onClick={startGame} disabled={loading}>{loading ? 'Opening grid...' : 'Start a new grid'}</button>
            {error && <p className="error-message" role="alert">{error}</p>}
          </section>
        ) : (
          <>
            <div className="game-meta"><div><p className="section-label">Current grid</p><p className="attempts"><strong>{game.remaining_turns}</strong> attempts remaining</p></div><span className={`status-chip ${game.status}`}>{game.status.replace('_', ' ')}</span></div>
            <Board game={game} activeGuess={activeGuess} />
            <p className="sr-only" aria-live="polite">{notice || error}</p>
            {error && <p className="error-message visible-error" role="alert">{error}</p>}
            {game.status !== 'in_progress' && <div className={`outcome ${game.status}`} role="status"><p className="section-label">Grid complete</p><strong>{game.status === 'won' ? 'You found the pattern.' : 'The grid has another answer.'}</strong>{game.status === 'lost' && <p>The answer was <b>{game.answer.toUpperCase()}</b>.</p>}<button className="primary-button small-button" type="button" onClick={handleNewGame}>Play another</button></div>}
            <Keyboard statuses={keyboardStatus} disabled={submitting || game.status !== 'in_progress'} onLetter={addLetter} onBackspace={removeLetter} onSubmit={submitActiveGuess} />
          </>
        )}
      </section>
      <footer className="site-footer">Feedback is counted, not guessed.</footer>
    </main>
  )
}

/** Render the fixed N+1 by N board from backend history and current input. */
function Board({ game, activeGuess }) {
  const rows = Array.from({ length: game.max_turns }, (_, index) => game.guesses[index])
  return <div className={`board board-${game.word_length}`} aria-label={`${game.word_length} by ${game.max_turns} letter board`}>
    {rows.map((row, rowIndex) => <div className="board-row" key={row ? `turn-${row.turn_number}` : `empty-${rowIndex}`}>{Array.from({ length: game.word_length }, (_, columnIndex) => { const letter = row?.guess[columnIndex] || (!row && rowIndex === game.used_turns ? activeGuess[columnIndex] : ''); const state = row?.feedback[columnIndex] || ''; return <div className={`tile ${state} ${letter ? 'filled' : ''}`} key={columnIndex} aria-label={letter ? `${letter}, ${state || 'current'}` : 'empty'}>{letter?.toUpperCase()}</div> })}</div>)}
  </div>
}

/** Render keyboard controls with strongest-known feedback per letter. */
function Keyboard({ statuses, disabled, onLetter, onBackspace, onSubmit }) {
  return <div className="keyboard" aria-label="On-screen keyboard">{KEYBOARD_ROWS.map((row, rowIndex) => <div className="keyboard-row" key={row}>{rowIndex === 2 && <button className="keyboard-key wide-key" type="button" onClick={onSubmit} disabled={disabled}>Enter</button>}{row.split('').map((letter) => <button className={`keyboard-key ${statuses[letter] || ''}`} key={letter} type="button" onClick={() => onLetter(letter)} disabled={disabled} aria-label={`${letter} key${statuses[letter] ? `, ${statuses[letter]}` : ''}`}>{letter}</button>)}{rowIndex === 2 && <button className="keyboard-key wide-key" type="button" onClick={onBackspace} disabled={disabled} aria-label="Delete last letter">Delete</button>}</div>)}</div>
}

export default App
