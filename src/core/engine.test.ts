import { describe, expect, it } from 'vitest'
import {
  MastermindEngine,
  PREFS_STORAGE_KEY,
  PRESETS,
  STATS_STORAGE_KEY,
  createMemoryStorage,
  loadPreferences,
  loadStats,
} from './index.ts'

describe('MastermindEngine gameplay and stats', () => {
  it('tracks full win flow and updates stats & streaks accurately', () => {
    const storage = createMemoryStorage()
    const engine = new MastermindEngine({
      config: PRESETS.normal.config,
      storage,
      seed: 777,
    })
    const secret = engine.getSecret()

    // Submit one non-winning guess first (unless by chance it matches)
    const wrongGuess = secret.map((c) => (c + 1) % 6)
    const entry1 = engine.submitGuess(wrongGuess)
    expect(entry1).not.toBeNull()
    expect(engine.getState().status).toBe('playing')
    expect(engine.getState().candidateStats.remaining).toBeLessThan(1296)

    // Submit the exact secret to win on turn 2
    const entry2 = engine.submitGuess(secret)
    expect(entry2?.feedback).toEqual({ hits: 4, blows: 0 })

    const state = engine.getState()
    expect(state.status).toBe('won')
    expect(state.revealedSecret).toEqual(secret)

    const stats = engine.getStats()
    expect(stats.overall.played).toBe(1)
    expect(stats.overall.won).toBe(1)
    expect(stats.overall.currentStreak).toBe(1)
    expect(stats.overall.bestStreak).toBe(1)
    expect(stats.overall.bestAttempts).toBe(2)
    expect(stats.overall.noHintWins).toBe(1)
    expect(stats.overall.attemptDistribution[2]).toBe(1)
    expect(stats.byPreset.normal.won).toBe(1)

    // Reloading from storage preserves stats
    const reloaded = loadStats(storage)
    expect(reloaded.overall.won).toBe(1)
    expect(reloaded.recentHistory).toHaveLength(1)
  })

  it('tracks full loss flow, resets currentStreak, and keeps bestStreak', () => {
    const storage = createMemoryStorage()
    const engine = new MastermindEngine({
      config: { ...PRESETS.easy.config, maxAttempts: 4 },
      storage,
      seed: 101,
    })
    const secret1 = engine.getSecret()
    engine.submitGuess(secret1)
    expect(engine.getStats().overall.currentStreak).toBe(1)
    expect(engine.getStats().overall.bestStreak).toBe(1)

    // Second game: lose by exhausting 4 attempts
    engine.startNewGame(undefined, 202)
    const secret2 = engine.getSecret()
    const wrong = [0, 1, 2]
    if (wrong.every((v, idx) => v === secret2[idx])) {
      wrong[0] = 3
    }

    for (let i = 0; i < 4; i++) {
      engine.submitGuess(wrong)
    }

    expect(engine.getState().status).toBe('lost')
    expect(engine.getState().revealedSecret).toEqual(secret2)

    const stats = engine.getStats()
    expect(stats.overall.played).toBe(2)
    expect(stats.overall.won).toBe(1)
    expect(stats.overall.currentStreak).toBe(0)
    expect(stats.overall.bestStreak).toBe(1)
  })

  it('handles hints, noHintWins exclusion, and enableHint toggling', () => {
    const storage = createMemoryStorage()
    const engine = new MastermindEngine({
      config: PRESETS.normal.config,
      assist: { showCandidateCount: true, enableHint: true },
      storage,
      seed: 333,
    })

    const hint1 = engine.requestOptimalHint()
    expect(hint1?.kind).toBe('optimal-guess')
    expect(engine.getState().hintsUsed).toBe(1)

    // Re-requesting on the same turn reuses cache without double-charging
    const hint1Again = engine.requestOptimalHint()
    expect(hint1Again).toEqual(hint1)
    expect(engine.getState().hintsUsed).toBe(1)

    // Apply hint guess to input slots
    expect(engine.applyHintGuess()).toBe(true)
    if (hint1?.kind === 'optimal-guess') {
      expect(engine.getState().currentGuess).toEqual(hint1.guess)
    }

    // Reveal hint works and counts separately
    const reveal = engine.requestRevealHint()
    expect(reveal?.kind).toBe('reveal-position')
    expect(engine.getState().hintsUsed).toBe(2)

    // Disabling hints blocks future hint calls and clears lastHint
    engine.updateAssist({ enableHint: false })
    expect(engine.getState().lastHint).toBeNull()
    expect(engine.requestOptimalHint()).toBeNull()
    expect(engine.requestRevealHint()).toBeNull()

    // Winning after using hints does NOT increment noHintWins
    engine.submitGuess(engine.getSecret())
    expect(engine.getStats().overall.won).toBe(1)
    expect(engine.getStats().overall.noHintWins).toBe(0)
  })

  it('rejects duplicate inputs cleanly when allowDuplicates is false', () => {
    const storage = createMemoryStorage()
    const engine = new MastermindEngine({
      config: PRESETS.easy.config,
      storage,
      seed: 444,
    })

    expect(engine.pushColor(2)).toBe(true)
    expect(engine.pushColor(2)).toBe(false)
    expect(engine.getState().lastError).toBeTruthy()
    expect(engine.getState().currentGuess).toEqual([2, null, null])

    expect(engine.setSlot(1, 2)).toBe(false)
    expect(engine.submitGuess([2, 2, 1])).toBeNull()
  })

  it('falls back gracefully when localStorage contains corrupted JSON', () => {
    const storage = createMemoryStorage()
    storage.setItem(STATS_STORAGE_KEY, '{corrupted_json!!')
    storage.setItem(PREFS_STORAGE_KEY, '{"version": 999, "config": "bad"}')

    expect(loadStats(storage).overall.played).toBe(0)
    expect(loadPreferences(storage).config).toEqual(PRESETS.normal.config)

    const engine = new MastermindEngine({ storage, seed: 555 })
    expect(engine.getState().config).toEqual(PRESETS.normal.config)
    expect(engine.getStats().overall.played).toBe(0)
  })
})
