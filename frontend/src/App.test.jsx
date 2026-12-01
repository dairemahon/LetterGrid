import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import './index.css'
import { createGame, endGame, getGame, submitGuess } from './api'

vi.mock('./api', () => ({
  createGame: vi.fn(),
  getGame: vi.fn(),
  endGame: vi.fn(),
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
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('keeps independent games by length and resumes their saved state and draft', async () => {
    const five = makeGame({ id: 'five' })
    const six = makeGame({ id: 'six', word_length: 6, max_turns: 7, remaining_turns: 7 })
    createGame.mockResolvedValueOnce(five).mockResolvedValueOnce(six)
    getGame.mockResolvedValue(five)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    fireEvent.keyDown(window, { key: 'a' })
    fireEvent.click(screen.getByRole('button', { name: 'Letter Grid' }))
    expect(screen.getByRole('button', { name: /5 6 turns active game/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /6 7 turns/i }))
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('6 by 7 letter board')
    fireEvent.click(screen.getByRole('button', { name: 'Letter Grid' }))
    expect(screen.getByRole('button', { name: /6 7 turns active game/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /5 6 turns active game/i }))
    fireEvent.click(screen.getByRole('button', { name: /resume grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    expect(getGame).toHaveBeenCalledWith('five', expect.any(AbortSignal))
    expect(screen.getByLabelText('a, current')).toBeInTheDocument()
    expect(createGame).toHaveBeenCalledTimes(2)
  })

  it('resumes the active game directly after reloading the application', async () => {
    resolveGame({ id: 'saved-game' })
    const view = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    view.unmount()
    expect(localStorage.getItem('letter-grid-current-game-length')).toBe('5')
    getGame.mockResolvedValue(makeGame({ id: 'saved-game' }))
    render(<App />)

    expect(getGame).toHaveBeenCalledWith('saved-game', expect.any(AbortSignal))
    await screen.findByLabelText('5 by 6 letter board')
    expect(screen.getByRole('button', { name: 'New grid' })).toBeInTheDocument()
  })

  it('stays on the home screen after explicitly leaving a game', async () => {
    resolveGame({ id: 'saved-game' })
    const view = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    fireEvent.click(screen.getByRole('button', { name: 'Letter Grid' }))
    view.unmount()

    getGame.mockResolvedValue(makeGame({ id: 'saved-game' }))
    render(<App />)

    expect(screen.getByRole('button', { name: /resume grid/i })).toBeInTheDocument()
    expect(screen.queryByLabelText('5 by 6 letter board')).not.toBeInTheDocument()
    expect(getGame).not.toHaveBeenCalled()
  })

  it('clears the active marker when a game is won', async () => {
    resolveGame()
    submitGuess.mockResolvedValue(makeGame({ status: 'won', answer: 'crane', used_turns: 1, remaining_turns: 5 }))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    for (const letter of 'crane') fireEvent.keyDown(window, { key: letter })
    fireEvent.keyDown(window, { key: 'Enter' })
    await screen.findByText('You found the pattern.')
    fireEvent.click(screen.getByRole('button', { name: 'Letter Grid' }))

    expect(screen.queryByText('Active game')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /start a new grid/i })).toBeInTheDocument()
  })

  it('preserves a saved game after network failure and clears it only when missing', async () => {
    localStorage.setItem('letter-grid-active-games', JSON.stringify({ 5: 'saved-game' }))
    getGame
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockRejectedValueOnce(Object.assign(new Error('Not found'), { status: 404 }))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /resume grid/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable')
    expect(screen.getByRole('button', { name: /5 6 turns active game/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /resume grid/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('saved game could not be found')
    expect(screen.queryByText('Active game')).not.toBeInTheDocument()
    expect(createGame).not.toHaveBeenCalled()
  })

  it('ends a game only after confirmation and preserves other active games', async () => {
    localStorage.setItem('letter-grid-active-games', JSON.stringify({ 6: 'six' }))
    resolveGame({ id: 'five' })
    endGame.mockResolvedValue(undefined)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    const dialog = screen.getByLabelText('End this game?', { selector: 'dialog' })
    dialog.showModal = () => { dialog.open = true }
    dialog.close = () => { dialog.open = false; fireEvent(dialog, new Event('close')) }
    fireEvent.click(screen.getByRole('button', { name: 'End game' }))
    expect(screen.getByText(/progress will be (?:permanently )?deleted/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(endGame).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'End game' }))
    fireEvent.click(screen.getByRole('dialog', { name: 'End this game?' }).querySelector('.primary-button'))
    await screen.findByRole('button', { name: /6 7 turns active game/i })
    expect(endGame).toHaveBeenCalledWith('five', expect.any(AbortSignal))
    expect(screen.queryByRole('button', { name: /5 6 turns active game/i })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('letter-grid-active-games'))).toEqual({ 6: 'six' })
  })

  it('keeps the active game when ending it fails', async () => {
    resolveGame()
    endGame.mockRejectedValue(new Error('Network unavailable'))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    const dialog = screen.getByLabelText('End this game?', { selector: 'dialog' })
    dialog.showModal = () => { dialog.open = true }
    fireEvent.click(screen.getByRole('button', { name: 'End game' }))
    fireEvent.click(screen.getByRole('dialog', { name: 'End this game?' }).querySelector('.primary-button'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable')
    expect(screen.getByLabelText('5 by 6 letter board')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('letter-grid-active-games'))).toEqual({ 5: 'game-1' })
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

  it('does not show the system busy cursor while a game is opening', async () => {
    createGame.mockImplementation(() => new Promise(() => {}))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))

    const loadingButton = screen.getByRole('button', { name: 'Opening grid...' })
    expect(loadingButton).toBeDisabled()
    expect(getComputedStyle(loadingButton).cursor).toBe('default')
  })

  it('opens instructions from the header and returns focus when closed', () => {
    render(<App />)
    const helpButton = screen.getByRole('button', { name: 'How to play' })
    const dialog = screen.getByLabelText('How to play', { selector: 'dialog' })
    dialog.showModal = () => { dialog.open = true }
    dialog.close = () => { dialog.open = false; fireEvent(dialog, new Event('close')) }

    fireEvent.click(helpButton)
    expect(screen.getByRole('dialog', { name: 'How to play' })).toBeVisible()
    expect(screen.getByText(/one more guess than the number of letters/i)).toBeInTheDocument()
    expect(screen.getByText(/all its copies have already been accounted for/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close instructions' }))
    expect(dialog).not.toBeVisible()
    expect(helpButton).toHaveFocus()
  })

  it('offers help during a game without typing into the board while open', async () => {
    resolveGame()
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')
    const dialog = screen.getByLabelText('How to play', { selector: 'dialog' })
    dialog.showModal = () => { dialog.open = true }

    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    fireEvent.keyDown(window, { key: 'a' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.queryByLabelText('a, current')).not.toBeInTheDocument()
    expect(submitGuess).not.toHaveBeenCalled()
  })

  it('does not intercept Enter on the help or new game buttons', async () => {
    resolveGame()
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))
    await screen.findByLabelText('5 by 6 letter board')

    for (const name of ['How to play', 'New grid']) {
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      fireEvent(screen.getByRole('button', { name }), event)
      expect(event.defaultPrevented).toBe(false)
    }
    expect(submitGuess).not.toHaveBeenCalled()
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

  it('keeps the original scored feedback styling on tiles and keyboard keys', async () => {
    createGame.mockResolvedValue(makeGame({
      used_turns: 1,
      remaining_turns: 5,
      guesses: [{ turn_number: 1, guess: 'crane', feedback: ['correct', 'present', 'absent', 'absent', 'absent'] }],
    }))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /start a new grid/i }))

    const correctTile = await screen.findByLabelText('c, correct')
    const presentTile = screen.getByLabelText('r, present')
    const absentTile = screen.getByLabelText('a, absent')
    expect(getComputedStyle(correctTile).color).toBe('rgb(72, 7, 17)')
    expect(getComputedStyle(document.documentElement).getPropertyValue('--correct').trim()).toBe('#42c878')
    expect(getComputedStyle(document.documentElement).getPropertyValue('--present').trim()).toBe('#f0bf3f')
    expect(getComputedStyle(document.documentElement).getPropertyValue('--absent').trim()).toBe('#d68f99')
    for (const tile of [correctTile, presentTile, absentTile]) {
      expect(getComputedStyle(tile).borderStyle).not.toBe('dashed')
      expect(getComputedStyle(tile).borderStyle).not.toBe('dotted')
    }

    const correctKey = screen.getByRole('button', { name: /c key, correct/i })
    const presentKey = screen.getByRole('button', { name: /r key, present/i })
    const absentKey = screen.getByRole('button', { name: /a key, absent/i })
    for (const key of [correctKey, presentKey, absentKey]) {
      expect(getComputedStyle(key).color).toBe('rgb(72, 7, 17)')
      expect(getComputedStyle(key).borderColor).toBe('transparent')
    }
    expect(
      getComputedStyle(screen.getByLabelText('On-screen keyboard')).paddingBottom,
    ).toContain('30px')
    expect(getComputedStyle(correctTile).fontSize).toContain('7cqi')
    expect(getComputedStyle(correctKey).fontSize).toContain('.7rem')
    expect(getComputedStyle(document.querySelector('.app-shell')).minHeight).toBe('580px')
    expect(getComputedStyle(document.querySelector('.app-shell')).paddingBottom).toBe('0px')
    expect(getComputedStyle(document.querySelector('.board')).minWidth).toContain('266.2px')
    expect(getComputedStyle(document.querySelector('.board')).gap).toContain('3.56px')
    expect(getComputedStyle(document.querySelector('.board-row')).gap).toContain('3.56px')
    expect(
      getComputedStyle(screen.getByLabelText('On-screen keyboard')).minWidth,
    ).toContain('320px')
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