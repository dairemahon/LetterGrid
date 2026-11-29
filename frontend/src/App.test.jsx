import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createGame, submitGuess } from './api'

vi.mock('./api', () => ({
  createGame: vi.fn(),
  submitGuess: vi.fn(),
}))

const makeGame = (overrides = {}) => ({
  id: 'game-1',
  word_length: 5,
  max_turns: 6,
  used_turns: 0,
  remaining_turns: 6,
  status: 'in_progress',
  guesses: [],
  ...overrides,
})

function resolveGame(overrides = {}) {
  createGame.mockResolvedValue(makeGame(overrides))
  return makeGame(overrides)
}

describe('Letter Grid gameplay client', () => {
  beforeEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('creates a game with the selected length and renders its dimensions', async () => {
    const game = resolveGame({ word_length: 8, max_turns: 9, remaining_turns: 9 })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '8 9 turns' }))
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))

    expect(await screen.findByText('9', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText(/attempts remaining/i)).toBeInTheDocument()
    expect(createGame).toHaveBeenCalledWith(8, expect.any(AbortSignal))
    expect(screen.getByLabelText('8 by 9 letter board')).toBeInTheDocument()
    expect(screen.getAllByRole('generic', { name: 'empty' })).toHaveLength(72)
    expect(getComputedStyle(screen.getByLabelText('On-screen keyboard')).position).toBe('static')
    expect(getComputedStyle(screen.getAllByRole('generic', { name: 'empty' })[0]).aspectRatio).toBe('1 / 1')
    expect(game.word_length).toBe(8)
  })

  it('supports physical keyboard input, backspace, and blocks short submission', async () => {
    resolveGame()
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')

    fireEvent.keyDown(window, { key: 'c' })
    fireEvent.keyDown(window, { key: 'r' })
    fireEvent.keyDown(window, { key: 'a' })
    fireEvent.keyDown(window, { key: 'Backspace' })
    fireEvent.keyDown(window, { key: 'n' })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(submitGuess).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/enter 5 letters/i)
  })

  it('submits an on-screen guess and renders backend feedback', async () => {
    const initial = resolveGame()
    const updated = makeGame({
      used_turns: 1,
      remaining_turns: 5,
      guesses: [{ turn_number: 1, guess: 'crane', feedback: ['correct', 'present', 'absent', 'absent', 'absent'] }],
    })
    submitGuess.mockResolvedValue(updated)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    expect(screen.getAllByLabelText('empty')).toHaveLength(30)

    for (const letter of initial.guesses.length ? [] : ['c', 'r', 'a', 'n', 'e']) {
      fireEvent.click(screen.getByRole('button', { name: `${letter} key` }))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Enter' }))

    await waitFor(() => expect(submitGuess).toHaveBeenCalledWith('game-1', 'crane', expect.any(AbortSignal)))
    expect(screen.getAllByText('C')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /c key, correct/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /r key, present/i })).toBeInTheDocument()
    expect(screen.getByText('5', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText(/attempts remaining/i)).toBeInTheDocument()
  })

  it('does not duplicate submissions while a request is pending', async () => {
    let resolveSubmit
    submitGuess.mockImplementation(() => new Promise((resolve) => { resolveSubmit = resolve }))
    resolveGame()
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    for (const letter of ['c', 'r', 'a', 'n', 'e']) fireEvent.keyDown(window, { key: letter })
    fireEvent.keyDown(window, { key: 'Enter' })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(submitGuess).toHaveBeenCalledTimes(1)
    resolveSubmit(makeGame({ used_turns: 1, remaining_turns: 5, guesses: [] }))
  })

  it('reveals the completed answer after a loss', async () => {
    const lostGame = makeGame({ status: 'lost', used_turns: 6, remaining_turns: 0, answer: 'crane' })
    createGame.mockResolvedValue(lostGame)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))

    expect(await screen.findByText('The answer was CRANE.', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.queryByText('The grid has another answer.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /play another/i })).toBeInTheDocument()
  })

  it('keeps the strongest keyboard feedback found across all guesses', async () => {
    const game = makeGame({
      used_turns: 2,
      remaining_turns: 4,
      guesses: [
        { turn_number: 1, guess: 'cigar', feedback: ['absent', 'absent', 'absent', 'absent', 'absent'] },
        { turn_number: 2, guess: 'crane', feedback: ['correct', 'present', 'absent', 'absent', 'absent'] },
      ],
    })
    createGame.mockResolvedValue(game)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByRole('button', { name: /c key, correct/i })

    expect(screen.getByRole('button', { name: /c key, correct/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /r key, present/i })).toBeInTheDocument()
  })

  it('preserves the typed guess when the API rejects it', async () => {
    resolveGame()
    submitGuess.mockRejectedValue(new Error('Guess is not in the game dictionary'))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    for (const letter of ['c', 'r', 'a', 'n', 'e']) fireEvent.keyDown(window, { key: letter })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(await screen.findByRole('alert')).toHaveTextContent(/not in the game dictionary/i)
    expect(screen.getAllByLabelText(/, current/)).toHaveLength(5)
    expect(submitGuess).toHaveBeenCalledTimes(1)
  })
})