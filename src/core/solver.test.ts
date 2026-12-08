import { describe, expect, it } from 'vitest'
import {
  CandidateTracker,
  PRESETS,
  createRevealHint,
  createRng,
  evaluateGuess,
  generateSecret,
  normalizeConfig,
  suggestOptimalGuess,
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
})
