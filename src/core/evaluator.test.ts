import { describe, expect, it } from 'vitest'
import {
  PRESETS,
  countTotalSearchSpace,
  createRng,
  decodeCode,
  encodeCode,
  evaluateGuess,
  generateSecret,
  normalizeConfig,
  validateGuess,
} from './index.ts'

describe('evaluateGuess', () => {
  it('handles duplicate edge cases accurately', () => {
    expect(evaluateGuess([0, 0, 1, 2], [0, 1, 0, 0])).toEqual({ hits: 1, blows: 2 })
    expect(evaluateGuess([1, 1, 2, 2], [2, 2, 1, 1])).toEqual({ hits: 0, blows: 4 })
    expect(evaluateGuess([0, 1, 2, 3], [0, 0, 0, 0])).toEqual({ hits: 1, blows: 0 })
    expect(evaluateGuess([3, 1, 4, 2], [3, 1, 4, 2])).toEqual({ hits: 4, blows: 0 })
    expect(evaluateGuess([0, 1, 2, 3], [4, 5, 4, 5])).toEqual({ hits: 0, blows: 0 })
  })

  it('throws on mismatched lengths', () => {
    expect(() => evaluateGuess([0, 1, 2], [0, 1, 2, 3])).toThrow()
  })
})

describe('generateSecret', () => {
  it('respects colorCount and allowDuplicates = false', () => {
    const rng = createRng(12345)
    for (let i = 0; i < 40; i++) {
      const secret = generateSecret(PRESETS.easy.config, rng)
      expect(secret).toHaveLength(3)
      expect(new Set(secret).size).toBe(3)
      for (const c of secret) {
        expect(c).toBeGreaterThanOrEqual(0)
        expect(c).toBeLessThan(6)
      }
    }
  })

  it('respects colorCount and allowDuplicates = true', () => {
    const rng = createRng(999)
    let sawDuplicate = false
    for (let i = 0; i < 40; i++) {
      const secret = generateSecret(PRESETS.normal.config, rng)
      expect(secret).toHaveLength(4)
      if (new Set(secret).size < 4) sawDuplicate = true
      for (const c of secret) {
        expect(c).toBeGreaterThanOrEqual(0)
        expect(c).toBeLessThan(6)
      }
    }
    expect(sawDuplicate).toBe(true)
  })
})

describe('normalizeConfig', () => {
  it('clamps out-of-range values and enforces colorCount >= codeLength when no duplicates', () => {
    const clamped = normalizeConfig({
      codeLength: 99,
      colorCount: 2,
      allowDuplicates: false,
      maxAttempts: 1,
    })
    expect(clamped.codeLength).toBe(6)
    expect(clamped.colorCount).toBe(6)
    expect(clamped.allowDuplicates).toBe(false)
    expect(clamped.maxAttempts).toBe(4)
    expect(clamped.presetId).toBe('custom')
  })

  it('detects matching presetId automatically', () => {
    const cfg = normalizeConfig({
      presetId: 'custom',
      codeLength: 4,
      colorCount: 6,
      allowDuplicates: true,
      maxAttempts: 10,
      trapCount: 2,
    })
    expect(cfg.presetId).toBe('normal')

    const customTrapCfg = normalizeConfig({
      codeLength: 4,
      colorCount: 6,
      allowDuplicates: true,
      maxAttempts: 10,
      trapCount: 0,
    })
    expect(customTrapCfg.presetId).toBe('custom')
    expect(customTrapCfg.trapCount).toBe(0)
  })
})

describe('countTotalSearchSpace & code codec', () => {
  it('matches exact pattern counts for all presets', () => {
    expect(countTotalSearchSpace(PRESETS.easy.config)).toBe(120)
    expect(countTotalSearchSpace(PRESETS.normal.config)).toBe(1296)
    expect(countTotalSearchSpace(PRESETS.hard.config)).toBe(4096)
    expect(countTotalSearchSpace(PRESETS.expert.config)).toBe(32768)
  })

  it('round-trips encodeCode and decodeCode', () => {
    const code = [5, 0, 7, 2, 4]
    const encoded = encodeCode(code, 8)
    expect(decodeCode(encoded, 5, 8)).toEqual(code)
  })

  it('validates incomplete, duplicate, and locked-color guesses properly', () => {
    expect(validateGuess([0, 1, null], PRESETS.easy.config).valid).toBe(false)
    expect(validateGuess([0, 0, 1], PRESETS.easy.config).valid).toBe(false)
    expect(validateGuess([0, 1, 2], PRESETS.easy.config).valid).toBe(true)
    expect(validateGuess([0, 1, 2], PRESETS.easy.config, [1]).valid).toBe(false)
  })
})
