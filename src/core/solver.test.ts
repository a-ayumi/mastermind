import { describe, expect, it } from 'vitest'
import {
  CandidateTracker,
  PRESETS,
  chooseAiGuess,
  createRevealHint,
  createRng,
  evaluateGuess,
  generateSecret,
  normalizeConfig,
  suggestOptimalGuess,
  validateGuess,
} from './index.ts'
import type { GameConfig, GuessEntry } from './index.ts'

function simulateSolve(config: GameConfig, seed: number): {
  turns: number
  maxHintMs: number
} {
  const rng = createRng(seed)
  const secret = generateSecret(config, rng)
  const tracker = new CandidateTracker(config)
  const history: GuessEntry[] = []
  let maxHintMs = 0

  for (let turn = 1; turn <= config.maxAttempts + 4; turn++) {
    const t0 = performance.now()
    const hint = suggestOptimalGuess(config, history, tracker)
    const elapsed = performance.now() - t0
    if (elapsed > maxHintMs) maxHintMs = elapsed

    expect(hint).not.toBeNull()
    if (!hint || hint.kind !== 'optimal-guess') {
      throw new Error('Expected optimal-guess hint')
    }

    const feedback = evaluateGuess(secret, hint.guess)
    const stats = tracker.applyGuess(hint.guess, feedback)
    history.push({
      turn,
      guess: hint.guess,
      feedback,
      feedbackVisibility: 'normal',
      attemptCost: 1,
      triggeredTraps: [],
      remainingAfter: stats.remaining,
    })

    if (feedback.hits === config.codeLength) {
      return { turns: turn, maxHintMs }
    }
  }

  throw new Error(`Failed to solve seed=${seed} within limit`)
}

describe('solver simulations', () => {
  it('solves 20 seeded normal (4x6 dup) games in <= 6 turns with avg <= 5.0', () => {
    let totalTurns = 0
    for (let i = 1; i <= 20; i++) {
      const { turns, maxHintMs } = simulateSolve(PRESETS.normal.config, 1000 + i * 37)
      expect(turns).toBeLessThanOrEqual(6)
      expect(maxHintMs).toBeLessThan(100)
      totalTurns += turns
    }
    const avg = totalTurns / 20
    expect(avg).toBeLessThanOrEqual(5.0)
  })

  it('solves 10 seeded easy (3x6 no-dup) games within maxAttempts', () => {
    for (let i = 1; i <= 10; i++) {
      const { turns, maxHintMs } = simulateSolve(PRESETS.easy.config, 2000 + i * 19)
      expect(turns).toBeLessThanOrEqual(PRESETS.easy.config.maxAttempts)
      expect(maxHintMs).toBeLessThan(100)
    }
  })

  it('solves 10 seeded hard (4x8 dup) games within maxAttempts', () => {
    for (let i = 1; i <= 10; i++) {
      const { turns, maxHintMs } = simulateSolve(PRESETS.hard.config, 3000 + i * 53)
      expect(turns).toBeLessThanOrEqual(PRESETS.hard.config.maxAttempts)
      expect(maxHintMs).toBeLessThan(100)
    }
  })

  it('solves 5 seeded expert (5x8 dup) games within maxAttempts and < 100ms per hint', () => {
    for (let i = 1; i <= 5; i++) {
      const { turns, maxHintMs } = simulateSolve(PRESETS.expert.config, 4000 + i * 71)
      expect(turns).toBeLessThanOrEqual(PRESETS.expert.config.maxAttempts)
      expect(maxHintMs).toBeLessThan(100)
    }
  })
})

describe('lockedColors & AI levels', () => {
  it('never suggests or picks locked colors across casual, smart, and master AI', () => {
    const config = PRESETS.normal.config
    const secret = [0, 1, 2, 3]
    for (const level of ['casual', 'smart', 'master'] as const) {
      const tracker = new CandidateTracker(config)
      const fb = evaluateGuess(secret, [0, 0, 1, 1])
      tracker.applyGuess([0, 0, 1, 1], fb)
      const history: GuessEntry[] = [
        {
          turn: 1,
          guess: [0, 0, 1, 1],
          feedback: fb,
          feedbackVisibility: 'normal',
          attemptCost: 1,
          triggeredTraps: [],
          remainingAfter: tracker.getStats().remaining,
        },
      ]
      const rng = createRng(99)
      const guess = chooseAiGuess(config, history, tracker, level, [0, 1], rng)
      expect(validateGuess(guess, config, [0, 1]).valid).toBe(true)

      const hint = suggestOptimalGuess(config, history, tracker, [0, 1])
      expect(hint).not.toBeNull()
      if (hint?.kind === 'optimal-guess') {
        expect(validateGuess(hint.guess, config, [0, 1]).valid).toBe(true)
      }
    }
  })

  it('falls back cleanly when all remaining candidates contain a locked color', () => {
    const config = PRESETS.normal.config
    const secret = [0, 1, 2, 3]
    const tracker = new CandidateTracker(config)
    tracker.applyGuess(secret, { hits: 4, blows: 0 })
    const history: GuessEntry[] = [
      {
        turn: 1,
        guess: secret,
        feedback: { hits: 4, blows: 0 },
        feedbackVisibility: 'normal',
        attemptCost: 1,
        triggeredTraps: [],
        remainingAfter: 1,
      },
    ]

    const hint = suggestOptimalGuess(config, history, tracker, [0])
    expect(hint?.kind).toBe('optimal-guess')
    if (hint?.kind === 'optimal-guess') {
      expect(validateGuess(hint.guess, config, [0]).valid).toBe(true)
    }
  })
})

describe('huge custom config (> 100k space)', () => {
  it('gracefully skips exact enumeration while keeping reveal hints working', () => {
    const hugeConfig = normalizeConfig({
      codeLength: 6,
      colorCount: 10,
      allowDuplicates: true,
      maxAttempts: 12,
    })
    const tracker = new CandidateTracker(hugeConfig)
    expect(tracker.getStats()).toEqual({
      totalSpace: 1_000_000,
      remaining: null,
      exact: false,
    })

    const afterGuess = tracker.applyGuess([0, 1, 2, 3, 4, 5], { hits: 1, blows: 2 })
    expect(afterGuess.exact).toBe(false)
    expect(afterGuess.remaining).toBeNull()

    expect(suggestOptimalGuess(hugeConfig, [], tracker)).toBeNull()

    const reveal = createRevealHint([9, 8, 7, 6, 5, 4], {}, hugeConfig, tracker)
    expect(reveal).toEqual({
      kind: 'reveal-position',
      index: 0,
      color: 9,
      reason: '1桁目の正解の色を開示しました',
    })
  })

  it('computes globally eliminated and slot-eliminated colors accurately', () => {
    const config = PRESETS.normal.config
    const tracker = new CandidateTracker(config)
    // Guessing [0, 0, 1, 1] with 0 hits & 0 blows eliminates colors 0 and 1 globally
    tracker.applyGuess([0, 0, 1, 1], { hits: 0, blows: 0 })
    const elim1 = tracker.getLogicalElimination(0)
    expect(elim1.eliminatedColors).toEqual([0, 1])
    expect(elim1.eliminatedForSlot).toEqual([])

    // Guessing [2, 3, 4, 5] with 0 hits & 4 blows eliminates color 2 from slot 0 (but not globally)
    tracker.applyGuess([2, 3, 4, 5], { hits: 0, blows: 4 })
    const elim2 = tracker.getLogicalElimination(0)
    expect(elim2.eliminatedColors).toEqual([0, 1])
    expect(elim2.eliminatedForSlot).toContain(2)
    expect(elim2.eliminatedForSlot).not.toContain(3)
  })
})
