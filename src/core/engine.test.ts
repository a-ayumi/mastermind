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

describe('MastermindEngine Breaker gameplay, traps, and stats', () => {
  it('tracks full win flow and updates stats & streaks accurately', () => {
    const storage = createMemoryStorage()
    const engine = new MastermindEngine({
      config: { ...PRESETS.normal.config, trapCount: 0 },
      storage,
      seed: 777,
    })
    const secret = engine.getSecret()

    const wrongGuess = secret.map((c) => (c + 1) % 6)
    const entry1 = engine.submitGuess(wrongGuess)
    expect(entry1).not.toBeNull()
    expect(engine.getState().status).toBe('playing')
    expect(engine.getState().candidateStats.remaining).toBeLessThan(1296)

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
    expect(stats.byPreset.custom.won).toBe(1)

    const reloaded = loadStats(storage)
    expect(reloaded.overall.won).toBe(1)
    expect(reloaded.recentHistory).toHaveLength(1)
  })

  it('tracks full loss flow, resets currentStreak, and keeps bestStreak', () => {
    const storage = createMemoryStorage()
    const engine = new MastermindEngine({
      config: { ...PRESETS.easy.config, maxAttempts: 4, trapCount: 0 },
      storage,
      seed: 101,
    })
    const secret1 = engine.getSecret()
    engine.submitGuess(secret1)
    expect(engine.getStats().overall.currentStreak).toBe(1)
    expect(engine.getStats().overall.bestStreak).toBe(1)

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

  it('triggers CPU traps in Breaker mode, reveals triggered traps, and enforces 1-turn color locks', () => {
    const storage = createMemoryStorage()
    const engine = new MastermindEngine({
      config: PRESETS.normal.config,
      storage,
      seed: 1234,
    })
    const traps = engine.getTraps()
    expect(traps).toHaveLength(2)
    expect(engine.getState().visibleTraps).toHaveLength(0)

    const secret = engine.getSecret()
    const targetTrap = traps[0]
    const triggerGuess = secret.map((c, idx) =>
      idx === targetTrap.slotIndex ? targetTrap.colorId : (c + 1) % 6,
    )
    const entry = engine.submitGuess(triggerGuess)
    expect(entry).not.toBeNull()
    expect(entry!.triggeredTraps.length).toBeGreaterThanOrEqual(1)
    expect(engine.getState().visibleTraps.length).toBeGreaterThanOrEqual(1)

    // Verify lock_color enforcement if a lock_color trap fired
    const locked = engine.getState().lockedColors
    if (locked.length > 0) {
      const banned = locked[0]
      expect(engine.pushColor(banned)).toBe(false)
      expect(engine.getState().lastError).toBeTruthy()
    }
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

    const hint1Again = engine.requestOptimalHint()
    expect(hint1Again).toEqual(hint1)
    expect(engine.getState().hintsUsed).toBe(1)

    expect(engine.applyHintGuess()).toBe(true)
    if (hint1?.kind === 'optimal-guess') {
      expect(engine.getState().currentGuess).toEqual(hint1.guess)
    }

    const reveal = engine.requestRevealHint()
    expect(reveal?.kind).toBe('reveal-position')
    expect(engine.getState().hintsUsed).toBe(2)

    engine.updateAssist({ enableHint: false })
    expect(engine.getState().lastHint).toBeNull()
    expect(engine.requestOptimalHint()).toBeNull()
    expect(engine.requestRevealHint()).toBeNull()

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

  it('falls back gracefully when localStorage contains corrupted JSON and supports old v1 stats', () => {
    const storage = createMemoryStorage()
    storage.setItem(STATS_STORAGE_KEY, '{corrupted_json!!')
    storage.setItem(PREFS_STORAGE_KEY, '{"version": 999, "config": "bad"}')

    expect(loadStats(storage).overall.played).toBe(0)
    expect(loadPreferences(storage).config).toEqual(PRESETS.normal.config)

    // Backward-compatible old v1 stats without maker / role / trapsTriggered
    const legacyStats = {
      version: 1,
      overall: {
        played: 3,
        won: 2,
        currentStreak: 1,
        bestStreak: 2,
        bestAttempts: 4,
        totalAttemptsOnWin: 9,
        noHintWins: 2,
        attemptDistribution: { 4: 1, 5: 1 },
      },
      byPreset: {
        normal: {
          played: 3,
          won: 2,
          currentStreak: 1,
          bestStreak: 2,
          bestAttempts: 4,
          totalAttemptsOnWin: 9,
          noHintWins: 2,
          attemptDistribution: { 4: 1, 5: 1 },
        },
      },
      recentHistory: [
        {
          id: 'legacy-1',
          timestamp: 1000,
          presetId: 'normal',
          codeLength: 4,
          colorCount: 6,
          allowDuplicates: true,
          maxAttempts: 10,
          won: true,
          attemptsUsed: 4,
          hintsUsed: 0,
          secret: [0, 1, 2, 3],
        },
      ],
    }
    storage.setItem(STATS_STORAGE_KEY, JSON.stringify(legacyStats))
    const loadedLegacy = loadStats(storage)
    expect(loadedLegacy.overall.won).toBe(2)
    expect(loadedLegacy.maker.played).toBe(0)
    expect(loadedLegacy.recentHistory[0].role).toBe('breaker')
    expect(loadedLegacy.recentHistory[0].trapsTriggered).toBe(0)
  })
})

describe('MastermindEngine Maker mode (player defends vs AI)', () => {
  it('supports secret setup, trap placement, AI defense match, and separate maker stats', () => {
    const storage = createMemoryStorage()
    const engine = new MastermindEngine({
      config: { ...PRESETS.normal.config, maxAttempts: 5 },
      role: 'maker',
      aiLevel: 'smart',
      storage,
      seed: 888,
    })

    expect(engine.getState().role).toBe('maker')
    expect(engine.getState().phase).toBe('setup')

    // Set secret [2, 3, 4, 5]
    expect(engine.pushSetupSecretColor(2)).toBe(true)
    expect(engine.pushSetupSecretColor(3)).toBe(true)
    expect(engine.pushSetupSecretColor(4)).toBe(true)
    expect(engine.pushSetupSecretColor(5)).toBe(true)

    // Cannot place trap on answer color
    expect(engine.addSetupTrap('extra_cost', 0, 2)).toBeNull()

    // Place valid traps
    const t1 = engine.addSetupTrap('extra_cost', 0, 0)
    const t2 = engine.addSetupTrap('lock_color', 1, 1)
    expect(t1).not.toBeNull()
    expect(t2).not.toBeNull()

    // Changing slot 0 secret to 0 automatically prunes colliding t1
    expect(engine.setSetupSecretSlot(0, 0)).toBe(true)
    expect(engine.getState().setupTraps).toHaveLength(1)
    expect(engine.setSetupSecretSlot(0, 2)).toBe(true)
    expect(engine.addSetupTrap('blackout', 0, 0)).not.toBeNull()

    // Start match against AI and run to completion
    expect(engine.startMakerMatch(42)).toBe(true)
    expect(engine.getState().phase).toBe('playing')

    const entries = engine.runAiToEnd()
    expect(entries.length).toBeGreaterThanOrEqual(1)
    const finalState = engine.getState()
    expect(['won', 'lost']).toContain(finalState.status)

    // Maker outcome goes into stats.maker, NOT stats.overall (Breaker)
    const stats = engine.getStats()
    expect(stats.maker.played).toBe(1)
    expect(stats.overall.played).toBe(0)
    expect(stats.recentHistory[0].role).toBe('maker')
    expect(stats.recentHistory[0].aiLevel).toBe('smart')

    // Returning to setup preserves secret & re-arms traps
    engine.returnToMakerSetup()
    expect(engine.getState().phase).toBe('setup')
    expect(engine.getState().setupTraps).toHaveLength(2)
    expect(engine.getState().setupTraps.every((t) => !t.triggered)).toBe(true)
  })
})
