import { describe, expect, it } from 'vitest'
import {
  MastermindEngine,
  createMemoryStorage,
  defaultProgression,
  getDailyChallengeSeed,
  recordMatchOutcome,
  rollKainTacticalDie,
} from './index.ts'

describe('Relics & Dealer Rule Gimmicks', () => {
  it('monocle reveals one unrevealed slot and sets it on the tabletop', () => {
    const engine = new MastermindEngine({ storage: createMemoryStorage(), seed: 4242 })
    const secret = engine.getSecret()
    const res = engine.useRelicMonocle()
    expect(res).not.toBeNull()
    expect(secret[res!.slotIndex]).toBe(res!.color)
    const state = engine.getState()
    expect(state.currentGuess[res!.slotIndex]).toBe(res!.color)
    expect(state.revealedPositions[res!.slotIndex]).toBe(res!.color)
  })

  it('compass eliminates up to 2 non-secret colors even on turn 0', () => {
    const engine = new MastermindEngine({ storage: createMemoryStorage(), seed: 1337 })
    const secretSet = new Set(engine.getSecret())
    const elim = engine.useRelicCompass(2)
    expect(elim.length).toBeGreaterThan(0)
    expect(elim.length).toBeLessThanOrEqual(2)
    for (const c of elim) {
      expect(secretSet.has(c)).toBe(false)
    }
    const logical = engine.getLogicalElimination(0)
    for (const c of elim) {
      expect(logical.eliminatedColors).toContain(c)
    }
  })

  it('pocket_watch rewinds the last turn and restores attempt cost', () => {
    const engine = new MastermindEngine({ storage: createMemoryStorage(), seed: 777 })
    expect(engine.useRelicPocketWatch()).toBe(false)
    const secret = engine.getSecret()
    // Build a non-winning guess
    const wrongGuess = secret.map((c) => (c + 1) % 6)
    const entry = engine.submitGuess(wrongGuess)
    expect(entry).not.toBeNull()
    expect(engine.getState().history.length).toBe(1)
    expect(engine.getState().attemptsUsed).toBeGreaterThanOrEqual(1)

    expect(engine.useRelicPocketWatch()).toBe(true)
    expect(engine.getState().history.length).toBe(0)
    expect(engine.getState().attemptsUsed).toBe(0)
  })

  it('scales disarms an untriggered trap and restores an attempt', () => {
    const engine = new MastermindEngine({
      storage: createMemoryStorage(),
      seed: 9001,
      config: { trapCount: 2 },
    })
    const trapsBefore = engine.getTraps().filter((t) => !t.triggered).length
    expect(trapsBefore).toBe(2)

    const res = engine.useRelicScales()
    expect(res).not.toBeNull()
    expect(res!.disarmedTrap).not.toBeNull()
    const trapsAfter = engine.getTraps().filter((t) => !t.triggered).length
    expect(trapsAfter).toBe(1)
  })

  it('submitGuess respects shieldTraps (Kain) and obscureFeedback (Aurelius)', () => {
    const engine = new MastermindEngine({
      storage: createMemoryStorage(),
      seed: 2026,
      config: { trapCount: 2 },
    })
    const trap = engine.getTraps()[0]!
    const secret = engine.getSecret()
    // Construct a guess that steps on trap[0] without winning
    const guess = secret.map((c, idx) => (idx === trap.slotIndex ? trap.colorId : (c + 1) % 6))
    const shielded = engine.submitGuess(guess, { shieldTraps: true, obscureFeedback: true })
    expect(shielded).not.toBeNull()
    expect(shielded!.triggeredTraps.length).toBe(0)
    expect(shielded!.feedbackVisibility).toBe('blur_total')
  })

  it('rollKainTacticalDie is deterministic and within colorCount', () => {
    const a = rollKainTacticalDie(3, 6, 1234)
    const b = rollKainTacticalDie(3, 6, 1234)
    expect(a).toBe(b)
    expect(a).toBeGreaterThanOrEqual(0)
    expect(a).toBeLessThan(6)
  })
})

describe('Progression & Daily Challenge', () => {
  it('computes deterministic daily seed per date', () => {
    expect(getDailyChallengeSeed('2026-12-25')).toBe(getDailyChallengeSeed('2026-12-25'))
    expect(getDailyChallengeSeed('2026-12-25')).not.toBe(getDailyChallengeSeed('2026-12-26'))
  })

  it('rewards chips, streaks, dealer badges, and daily completion on win', () => {
    const base = defaultProgression()
    const res = recordMatchOutcome(base, true, 'kain', {
      isDaily: true,
      noTrapsTriggered: true,
      turnsUsed: 3,
    })
    expect(res.chipsEarned).toBe(35 + 20 + 25 + 60)
    expect(res.next.chips).toBe(base.chips + res.chipsEarned)
    expect(res.next.currentStreak).toBe(1)
    expect(res.next.bestStreak).toBe(1)
    expect(res.next.defeatedDealers).toContain('kain')
    expect(res.next.dailyCompletedDates.length).toBe(1)
  })
})
