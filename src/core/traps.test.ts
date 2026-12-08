import { describe, expect, it } from 'vitest'
import {
  CandidateTracker,
  PRESETS,
  encodeCode,
  evaluateGuess,
  normalizeConfig,
  resolveTrapsForGuess,
  validateTrapPlacement,
} from './index.ts'
import type { TrapCard } from './index.ts'

describe('validateTrapPlacement', () => {
  it('rejects answer color, duplicate cells, over-limit traps, and deadlock lock_color', () => {
    const config = PRESETS.normal.config // trapCount = 2
    const secret = [0, 1, 2, 3]
    const existing: TrapCard[] = [
      { id: 't1', type: 'extra_cost', slotIndex: 0, colorId: 4, triggered: false, triggeredTurn: null },
    ]

    // Same color as answer at slot 0 -> invalid
    expect(
      validateTrapPlacement(secret, existing, { type: 'blackout', slotIndex: 0, colorId: 0 }, config)
        .valid,
    ).toBe(false)

    // Duplicate (slotIndex, colorId) -> invalid
    expect(
      validateTrapPlacement(secret, existing, { type: 'blackout', slotIndex: 0, colorId: 4 }, config)
        .valid,
    ).toBe(false)

    // Valid 2nd trap
    const secondOk = validateTrapPlacement(
      secret,
      existing,
      { type: 'lock_color', slotIndex: 1, colorId: 5 },
      config,
    )
    expect(secondOk.valid).toBe(true)

    // Exceeding trapCount (2) -> invalid
    const twoTraps: TrapCard[] = [
      ...existing,
      { id: 't2', type: 'lock_color', slotIndex: 1, colorId: 5, triggered: false, triggeredTurn: null },
    ]
    expect(
      validateTrapPlacement(secret, twoTraps, { type: 'blur_total', slotIndex: 2, colorId: 0 }, config)
        .valid,
    ).toBe(false)

    // 6-digit 6-color no-duplicates -> lock_color rejected to prevent deadlock
    const tightConfig = normalizeConfig({
      codeLength: 6,
      colorCount: 6,
      allowDuplicates: false,
      trapCount: 2,
    })
    expect(
      validateTrapPlacement(
        [0, 1, 2, 3, 4, 5],
        [],
        { type: 'lock_color', slotIndex: 0, colorId: 1 },
        tightConfig,
      ).valid,
    ).toBe(false)
  })
})

describe('resolveTrapsForGuess & CandidateTracker visibility', () => {
  const config = PRESETS.normal.config
  const secret = [0, 1, 2, 3]

  it('never triggers on the exact secret guess', () => {
    const traps: TrapCard[] = [
      { id: 't1', type: 'extra_cost', slotIndex: 0, colorId: 5, triggered: false, triggeredTurn: null },
      { id: 't2', type: 'blackout', slotIndex: 1, colorId: 5, triggered: false, triggeredTurn: null },
    ]
    const res = resolveTrapsForGuess(traps, secret, 1, config)
    expect(res.triggeredEvents).toHaveLength(0)
    expect(res.extraCost).toBe(0)
    expect(res.feedbackVisibility).toBe('normal')
  })

  it('handles blackout visibility while keeping secret in CandidateTracker', () => {
    const traps: TrapCard[] = [
      { id: 't1', type: 'blackout', slotIndex: 0, colorId: 5, triggered: false, triggeredTurn: null },
    ]
    const guess = [5, 1, 4, 4]
    const fb = evaluateGuess(secret, guess)
    const res = resolveTrapsForGuess(traps, guess, 1, config)
    expect(res.feedbackVisibility).toBe('blackout')
    expect(res.excludedCells).toEqual([{ slotIndex: 0, colorId: 5 }])

    const tracker = new CandidateTracker(config)
    const stats = tracker.applyGuess(guess, fb, {
      visibility: res.feedbackVisibility,
      excludedCells: res.excludedCells,
    })
    // 1296 - (1 * 6^3 = 216) = 1080 surviving codes
    expect(stats.remaining).toBe(1080)
    const candidates = tracker.getCandidates()
    expect(candidates).not.toBeNull()
    expect(Array.from(candidates!).includes(encodeCode(secret, 6))).toBe(true)
  })

  it('handles blur_total visibility strictly by (hits + blows)', () => {
    const traps: TrapCard[] = [
      { id: 't1', type: 'blur_total', slotIndex: 0, colorId: 5, triggered: false, triggeredTurn: null },
    ]
    const guess = [5, 2, 1, 4] // secret=[0,1,2,3] -> 0H 2B (total 2)
    const fb = evaluateGuess(secret, guess)
    const res = resolveTrapsForGuess(traps, guess, 1, config)
    expect(res.feedbackVisibility).toBe('blur_total')

    const tracker = new CandidateTracker(config)
    const stats = tracker.applyGuess(guess, fb, {
      visibility: res.feedbackVisibility,
      excludedCells: res.excludedCells,
    })
    const candidates = tracker.getCandidates()!
    expect(stats.remaining).toBeGreaterThan(0)
    expect(stats.remaining).toBeLessThan(1296)
    expect(Array.from(candidates).includes(encodeCode(secret, 6))).toBe(true)
  })

  it('stacks multiple simultaneous traps cleanly (extra_cost + blackout + lock_color)', () => {
    const richConfig = normalizeConfig({
      codeLength: 4,
      colorCount: 6,
      allowDuplicates: true,
      maxAttempts: 10,
      trapCount: 3,
    })
    const traps: TrapCard[] = [
      { id: 't1', type: 'extra_cost', slotIndex: 0, colorId: 5, triggered: false, triggeredTurn: null },
      { id: 't2', type: 'blackout', slotIndex: 1, colorId: 4, triggered: false, triggeredTurn: null },
      { id: 't3', type: 'lock_color', slotIndex: 2, colorId: 4, triggered: false, triggeredTurn: null },
    ]
    const res = resolveTrapsForGuess(traps, [5, 4, 4, 3], 1, richConfig)
    expect(res.triggeredEvents).toHaveLength(3)
    expect(res.extraCost).toBe(1)
    expect(res.feedbackVisibility).toBe('blackout')
    expect(res.nextLockedColors).toEqual([4])
    expect(res.updatedTraps.every((t) => t.triggered && t.triggeredTurn === 1)).toBe(true)
  })
})
