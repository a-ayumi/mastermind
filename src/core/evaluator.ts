import type { Code, ColorId, Feedback, GameConfig } from './types.ts'

export function evaluateGuess(secret: Code, guess: Code): Feedback {
  if (secret.length !== guess.length) {
    throw new Error(`Code length mismatch: secret=${secret.length}, guess=${guess.length}`)
  }

  const len = secret.length
  let hits = 0
  const secretCounts: number[] = []
  const guessCounts: number[] = []

  for (let i = 0; i < len; i++) {
    const s = secret[i]
    const g = guess[i]
    if (s === g) {
      hits++
    } else {
      secretCounts[s] = (secretCounts[s] ?? 0) + 1
      guessCounts[g] = (guessCounts[g] ?? 0) + 1
    }
  }

  let blows = 0
  for (let c = 0; c < secretCounts.length; c++) {
    const sc = secretCounts[c] ?? 0
    if (sc > 0) {
      const gc = guessCounts[c] ?? 0
      if (gc > 0) {
        blows += sc < gc ? sc : gc
      }
    }
  }

  return { hits, blows }
}

export function generateSecret(config: GameConfig, rng: () => number = Math.random): ColorId[] {
  const { codeLength, colorCount, allowDuplicates } = config
  if (allowDuplicates) {
    const out: ColorId[] = new Array(codeLength)
    for (let i = 0; i < codeLength; i++) {
      out[i] = Math.min(colorCount - 1, Math.floor(rng() * colorCount))
    }
    return out
  }

  const pool: ColorId[] = new Array(colorCount)
  for (let i = 0; i < colorCount; i++) {
    pool[i] = i
  }
  for (let i = 0; i < codeLength; i++) {
    const j = i + Math.min(colorCount - i - 1, Math.floor(rng() * (colorCount - i)))
    const tmp = pool[i]
    pool[i] = pool[j]
    pool[j] = tmp
  }
  return pool.slice(0, codeLength)
}

export function validateGuess(
  guess: readonly (ColorId | null)[],
  config: GameConfig,
  lockedColors: readonly ColorId[] = [],
): { valid: boolean; reason?: string } {
  if (guess.length !== config.codeLength) {
    return { valid: false, reason: `${config.codeLength}桁すべて選択してください` }
  }

  const lockedSet = lockedColors.length > 0 ? new Set(lockedColors) : null
  const seen = new Set<ColorId>()
  for (let i = 0; i < guess.length; i++) {
    const color = guess[i]
    if (color === null || typeof color !== 'number' || !Number.isInteger(color)) {
      return { valid: false, reason: '未選択のスロットがあります' }
    }
    if (color < 0 || color >= config.colorCount) {
      return { valid: false, reason: '選択できない色が含まれています' }
    }
    if (lockedSet && lockedSet.has(color)) {
      return { valid: false, reason: `色「${color + 1}」は封印中のためこのターン使えません` }
    }
    if (!config.allowDuplicates) {
      if (seen.has(color)) {
        return { valid: false, reason: 'このルールでは同じ色を重複して使えません' }
      }
      seen.add(color)
    }
  }

  return { valid: true }
}

export function countTotalSearchSpace(config: GameConfig): number {
  const { codeLength, colorCount, allowDuplicates } = config
  if (allowDuplicates) {
    return colorCount ** codeLength
  }
  if (colorCount < codeLength) {
    return 0
  }
  let total = 1
  for (let i = 0; i < codeLength; i++) {
    total *= colorCount - i
  }
  return total
}

export function encodeCode(code: Code, base: number): number {
  let acc = 0
  for (let i = 0; i < code.length; i++) {
    acc = acc * base + code[i]
  }
  return acc
}

export function decodeCode(
  encoded: number,
  length: number,
  base: number,
  out: ColorId[] = new Array(length),
): ColorId[] {
  let value = encoded
  for (let i = length - 1; i >= 0; i--) {
    out[i] = value % base
    value = Math.trunc(value / base)
  }
  return out
}
