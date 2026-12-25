import { countTotalSearchSpace, decodeCode, encodeCode, evaluateGuess } from './evaluator.ts'
import type { FeedbackVisibility } from './traps.ts'
import type {
  AiLevel,
  CandidateStats,
  Code,
  ColorId,
  Feedback,
  GameConfig,
  GuessEntry,
  HintResult,
  RuleEvaluator,
} from './types.ts'

export const EXACT_CANDIDATE_ENUM_LIMIT = 100_000
export const FULL_MINIMAX_SPACE_LIMIT = 1_500
export const FULL_MINIMAX_CANDIDATE_LIMIT = 300
export const MAX_GUESS_PROBES = 180
export const MAX_EVAL_TARGETS = 360
export const SMART_AI_PROBES = 45
export const SMART_AI_TARGETS = 120

export interface ExcludedCell {
  readonly slotIndex: number
  readonly colorId: ColorId
}

export interface ApplyGuessOptions {
  readonly visibility?: FeedbackVisibility
  readonly excludedCells?: readonly ExcludedCell[]
}

function fastFeedbackKey(
  secretBuf: Uint8Array,
  guessBuf: Uint8Array,
  len: number,
  base: number,
  secretFreq: Uint8Array,
  guessFreq: Uint8Array,
): number {
  secretFreq.fill(0)
  guessFreq.fill(0)
  let hits = 0

  for (let i = 0; i < len; i++) {
    const s = secretBuf[i]
    const g = guessBuf[i]
    if (s === g) {
      hits++
    } else {
      secretFreq[s]++
      guessFreq[g]++
    }
  }

  let blows = 0
  for (let c = 0; c < base; c++) {
    const sc = secretFreq[c]
    const gc = guessFreq[c]
    if (sc > 0 && gc > 0) {
      blows += sc < gc ? sc : gc
    }
  }

  return hits * (len + 1) + blows
}

function decodeIntoUint8(encoded: number, len: number, base: number, out: Uint8Array): void {
  let value = encoded
  for (let i = len - 1; i >= 0; i--) {
    out[i] = value % base
    value = Math.trunc(value / base)
  }
}

function hasLockedColorInBuf(
  buf: Uint8Array,
  len: number,
  lockedSet: ReadonlySet<ColorId>,
): boolean {
  if (lockedSet.size === 0) return false
  for (let i = 0; i < len; i++) {
    if (lockedSet.has(buf[i])) return true
  }
  return false
}

function filterOutLocked(
  arr: Int32Array,
  len: number,
  base: number,
  lockedSet: ReadonlySet<ColorId>,
): Int32Array {
  if (lockedSet.size === 0) return arr
  const out = new Int32Array(arr.length)
  const buf = new Uint8Array(len)
  let writeIdx = 0
  for (let i = 0; i < arr.length; i++) {
    decodeIntoUint8(arr[i], len, base, buf)
    if (!hasLockedColorInBuf(buf, len, lockedSet)) {
      out[writeIdx++] = arr[i]
    }
  }
  return writeIdx === arr.length ? out : out.slice(0, writeIdx)
}

function enumerateSpace(
  config: GameConfig,
  filterFn?: (codeBuf: Uint8Array, encoded: number) => boolean,
): Int32Array {
  const { codeLength: len, colorCount: base, allowDuplicates } = config
  const totalSpace = countTotalSearchSpace(config)
  const out = new Int32Array(totalSpace)
  let writeIdx = 0

  const buf = new Uint8Array(len)

  if (allowDuplicates) {
    for (let encoded = 0; encoded < totalSpace; encoded++) {
      decodeIntoUint8(encoded, len, base, buf)
      if (!filterFn || filterFn(buf, encoded)) {
        out[writeIdx++] = encoded
      }
    }
    return writeIdx === totalSpace ? out : out.slice(0, writeIdx)
  }

  const used = new Uint8Array(base)
  const walk = (pos: number, encodedAcc: number): void => {
    if (pos === len) {
      if (!filterFn || filterFn(buf, encodedAcc)) {
        out[writeIdx++] = encodedAcc
      }
      return
    }
    for (let c = 0; c < base; c++) {
      if (used[c] !== 0) continue
      used[c] = 1
      buf[pos] = c
      walk(pos + 1, encodedAcc * base + c)
      used[c] = 0
    }
  }
  walk(0, 0)
  return writeIdx === totalSpace ? out : out.slice(0, writeIdx)
}

export class CandidateTracker {
  private readonly config: GameConfig
  private readonly totalSpace: number
  private readonly exact: boolean
  private readonly customEvaluator: RuleEvaluator | null
  private candidates: Int32Array | null = null
  private remainingCount: number | null

  constructor(config: GameConfig, evaluator?: RuleEvaluator) {
    this.config = config
    this.totalSpace = countTotalSearchSpace(config)
    this.exact = this.totalSpace <= EXACT_CANDIDATE_ENUM_LIMIT
    this.customEvaluator = evaluator && evaluator !== evaluateGuess ? evaluator : null
    this.remainingCount = this.exact ? this.totalSpace : null
  }

  getStats(): CandidateStats {
    return {
      totalSpace: this.totalSpace,
      remaining: this.remainingCount,
      exact: this.exact,
    }
  }

  isExact(): boolean {
    return this.exact
  }

  getCandidates(): Int32Array | null {
    if (!this.exact) return null
    if (this.candidates === null) {
      this.candidates = enumerateSpace(this.config)
      this.remainingCount = this.candidates.length
    }
    return this.candidates
  }

  applyGuess(
    guess: Code,
    feedback: Feedback,
    options?: ApplyGuessOptions,
  ): CandidateStats {
    if (!this.exact) {
      this.remainingCount = null
      return this.getStats()
    }

    const visibility = options?.visibility ?? 'normal'
    const excludedCells = options?.excludedCells ?? []

    if (
      this.candidates === null &&
      visibility === 'blackout' &&
      excludedCells.length === 0
    ) {
      return this.getStats()
    }

    const { codeLength: len, colorCount: base } = this.config
    const stride = len + 1
    const targetKey = feedback.hits * stride + feedback.blows
    const targetTotal = feedback.hits + feedback.blows

    const guessBuf = new Uint8Array(len)
    for (let i = 0; i < len; i++) {
      guessBuf[i] = guess[i]
    }
    const secretFreq = new Uint8Array(base)
    const guessFreq = new Uint8Array(base)

    const passesExcluded = (buf: Uint8Array): boolean => {
      for (let i = 0; i < excludedCells.length; i++) {
        const ex = excludedCells[i]
        if (buf[ex.slotIndex] === ex.colorId) return false
      }
      return true
    }

    const matchesFast = (buf: Uint8Array): boolean => {
      if (!passesExcluded(buf)) return false
      if (visibility === 'blackout') return true
      const key = fastFeedbackKey(buf, guessBuf, len, base, secretFreq, guessFreq)
      if (visibility === 'normal') return key === targetKey
      const hits = Math.trunc(key / stride)
      const blows = key % stride
      return hits + blows === targetTotal
    }

    const matchesCustom = (codeArr: ColorId[], buf: Uint8Array): boolean => {
      if (!passesExcluded(buf)) return false
      if (visibility === 'blackout') return true
      const fb = this.customEvaluator!(codeArr, guess)
      if (visibility === 'normal') {
        return fb.hits === feedback.hits && fb.blows === feedback.blows
      }
      return fb.hits + fb.blows === targetTotal
    }

    if (this.candidates === null) {
      if (this.customEvaluator) {
        const codeArr: ColorId[] = new Array(len)
        this.candidates = enumerateSpace(this.config, (buf) => {
          for (let i = 0; i < len; i++) codeArr[i] = buf[i]
          return matchesCustom(codeArr, buf)
        })
      } else {
        this.candidates = enumerateSpace(this.config, (buf) => matchesFast(buf))
      }
      this.remainingCount = this.candidates.length
      return this.getStats()
    }

    const current = this.candidates
    const next = new Int32Array(current.length)
    let writeIdx = 0

    if (this.customEvaluator) {
      const codeArr: ColorId[] = new Array(len)
      const buf = new Uint8Array(len)
      for (let idx = 0; idx < current.length; idx++) {
        const encoded = current[idx]
        decodeCode(encoded, len, base, codeArr)
        for (let i = 0; i < len; i++) buf[i] = codeArr[i]
        if (matchesCustom(codeArr, buf)) {
          next[writeIdx++] = encoded
        }
      }
    } else {
      const secretBuf = new Uint8Array(len)
      for (let idx = 0; idx < current.length; idx++) {
        const encoded = current[idx]
        decodeIntoUint8(encoded, len, base, secretBuf)
        if (matchesFast(secretBuf)) {
          next[writeIdx++] = encoded
        }
      }
    }

    this.candidates = next.slice(0, writeIdx)
    this.remainingCount = writeIdx
    return this.getStats()
  }

  /**
   * Computes which colors are logically impossible across all remaining valid candidates:
   *  - eliminatedColors: colors that appear in ZERO remaining candidates (100% not in secret)
   *  - eliminatedForSlot: colors that appear in ZERO remaining candidates at `selectedSlot`
   * Returns empty arrays if no turns have been played or search space is unenumerated.
   */
  getLogicalElimination(selectedSlot: number): {
    readonly eliminatedColors: readonly ColorId[]
    readonly eliminatedForSlot: readonly ColorId[]
  } {
    if (!this.exact || this.candidates === null || this.candidates.length === 0) {
      return { eliminatedColors: [], eliminatedForSlot: [] }
    }
    const { codeLength: len, colorCount: base } = this.config
    const seenAnywhere = new Uint8Array(base)
    const seenInSlot = new Uint8Array(base)
    const buf = new Uint8Array(len)
    const validSlot = Number.isInteger(selectedSlot) && selectedSlot >= 0 && selectedSlot < len

    for (let idx = 0; idx < this.candidates.length; idx++) {
      decodeIntoUint8(this.candidates[idx]!, len, base, buf)
      for (let pos = 0; pos < len; pos++) {
        seenAnywhere[buf[pos]!] = 1
      }
      if (validSlot) {
        seenInSlot[buf[selectedSlot]!] = 1
      }
    }

    const eliminatedColors: ColorId[] = []
    const eliminatedForSlot: ColorId[] = []
    for (let c = 0; c < base; c++) {
      if (seenAnywhere[c] === 0) {
        eliminatedColors.push(c)
      } else if (validSlot && seenInSlot[c] === 0) {
        eliminatedForSlot.push(c)
      }
    }
    return { eliminatedColors, eliminatedForSlot }
  }
}

function getUnlockedColors(colorCount: number, lockedColors: readonly ColorId[]): ColorId[] {
  const lockedSet = new Set(lockedColors)
  const unlocked: ColorId[] = []
  for (let c = 0; c < colorCount; c++) {
    if (!lockedSet.has(c)) unlocked.push(c)
  }
  return unlocked
}

function buildOpeningGuess(
  config: GameConfig,
  lockedColors: readonly ColorId[] = [],
): ColorId[] {
  const { codeLength, colorCount, allowDuplicates } = config
  const unlocked = getUnlockedColors(colorCount, lockedColors)
  const pool = unlocked.length > 0 ? unlocked : [0]
  const guess: ColorId[] = new Array(codeLength)

  if (!allowDuplicates) {
    for (let i = 0; i < codeLength; i++) {
      guess[i] = pool[i % pool.length]
    }
    return guess
  }
  for (let i = 0; i < codeLength; i++) {
    guess[i] = pool[Math.floor(i / 2) % pool.length]
  }
  return guess
}

export function buildValidFallbackGuess(
  config: GameConfig,
  lockedColors: readonly ColorId[],
  rng: () => number,
): ColorId[] {
  const { codeLength, colorCount, allowDuplicates } = config
  const unlocked = getUnlockedColors(colorCount, lockedColors)
  const pool = unlocked.length > 0 ? [...unlocked] : [0]

  if (allowDuplicates) {
    const out: ColorId[] = new Array(codeLength)
    for (let i = 0; i < codeLength; i++) {
      out[i] = pool[Math.floor(rng() * pool.length)]
    }
    return out
  }

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = pool[i]
    pool[i] = pool[j]
    pool[j] = tmp
  }
  const out: ColorId[] = new Array(codeLength)
  for (let i = 0; i < codeLength; i++) {
    out[i] = pool[i % pool.length]
  }
  return out
}

function buildRandomizedOpening(
  config: GameConfig,
  lockedColors: readonly ColorId[],
  rng: () => number,
): ColorId[] {
  const unlocked = getUnlockedColors(config.colorCount, lockedColors)
  for (let i = unlocked.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = unlocked[i]
    unlocked[i] = unlocked[j]
    unlocked[j] = tmp
  }

  const { codeLength, allowDuplicates } = config
  const guess: ColorId[] = new Array(codeLength)
  if (!allowDuplicates) {
    for (let i = 0; i < codeLength; i++) {
      guess[i] = unlocked[i % unlocked.length]
    }
    return guess
  }

  for (let i = 0; i < codeLength; i++) {
    guess[i] = unlocked[Math.floor(i / 2) % unlocked.length]
  }
  for (let i = guess.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = guess[i]
    guess[i] = guess[j]
    guess[j] = tmp
  }
  return guess
}

function sampleInt32Array(arr: Int32Array, limit: number): Int32Array {
  if (arr.length <= limit) return arr
  const out = new Int32Array(limit)
  const step = arr.length / limit
  for (let i = 0; i < limit; i++) {
    out[i] = arr[Math.floor(i * step)]
  }
  return out
}

function buildUnlockedFallbackProbes(
  config: GameConfig,
  lockedColors: readonly ColorId[],
  limit: number,
): Int32Array {
  const totalSpace = countTotalSearchSpace(config)
  const { codeLength: len, colorCount: base } = config
  const lockedSet = new Set(lockedColors)

  if (totalSpace <= 12_000) {
    const filtered = enumerateSpace(config, (buf) => !hasLockedColorInBuf(buf, len, lockedSet))
    return sampleInt32Array(filtered, limit)
  }

  const seen = new Set<number>()
  const out: number[] = []
  let state = 1337
  const deterministicRng = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  for (let attempt = 0; attempt < limit * 4 && out.length < limit; attempt++) {
    const g = buildValidFallbackGuess(config, lockedColors, deterministicRng)
    const enc = encodeCode(g, base)
    if (!seen.has(enc)) {
      seen.add(enc)
      out.push(enc)
    }
  }
  return Int32Array.from(out)
}

function buildProbeSet(
  config: GameConfig,
  candidates: Int32Array,
  fullMinimax: boolean,
  lockedColors: readonly ColorId[],
  probeLimit: number,
): Int32Array {
  const lockedSet = new Set(lockedColors)
  const { codeLength: len, colorCount: base } = config

  if (fullMinimax) {
    const allUnlocked = enumerateSpace(config, (buf) => !hasLockedColorInBuf(buf, len, lockedSet))
    if (allUnlocked.length > 0) return allUnlocked
  }

  const unlockedCandidates = filterOutLocked(candidates, len, base, lockedSet)
  if (unlockedCandidates.length > 0) {
    return sampleInt32Array(unlockedCandidates, probeLimit)
  }

  return buildUnlockedFallbackProbes(config, lockedColors, probeLimit)
}

function selectMinimaxGuess(
  config: GameConfig,
  candidates: Int32Array,
  probes: Int32Array,
  targetsLimit: number,
  rng?: () => number,
): {
  guess: ColorId[]
  worstCaseRemaining: number | null
  expectedRemaining: number | null
  exactEval: boolean
} {
  const { codeLength: len, colorCount: base } = config
  const targets = sampleInt32Array(candidates, targetsLimit)
  const exactEval = targets.length === candidates.length

  const candidateSet = new Set<number>()
  for (let i = 0; i < candidates.length; i++) {
    candidateSet.add(candidates[i])
  }

  const orderedProbes = rng ? probes.slice() : probes
  if (rng) {
    for (let i = orderedProbes.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const tmp = orderedProbes[i]
      orderedProbes[i] = orderedProbes[j]
      orderedProbes[j] = tmp
    }
  }

  const targetBufs = new Uint8Array(targets.length * len)
  const tmpBuf = new Uint8Array(len)
  for (let t = 0; t < targets.length; t++) {
    decodeIntoUint8(targets[t], len, base, tmpBuf)
    targetBufs.set(tmpBuf, t * len)
  }

  const bucketCount = (len + 1) * (len + 1)
  const buckets = new Int32Array(bucketCount)
  const probeBuf = new Uint8Array(len)
  const secretSlice = new Uint8Array(len)
  const secretFreq = new Uint8Array(base)
  const guessFreq = new Uint8Array(base)

  let bestEncoded = orderedProbes[0]
  let bestWorst = Number.POSITIVE_INFINITY
  let bestSumSq = Number.POSITIVE_INFINITY
  let bestIsCandidate = false

  for (let p = 0; p < orderedProbes.length; p++) {
    const probeEncoded = orderedProbes[p]
    decodeIntoUint8(probeEncoded, len, base, probeBuf)
    buckets.fill(0)

    for (let t = 0; t < targets.length; t++) {
      const offset = t * len
      for (let i = 0; i < len; i++) {
        secretSlice[i] = targetBufs[offset + i]
      }
      const key = fastFeedbackKey(secretSlice, probeBuf, len, base, secretFreq, guessFreq)
      buckets[key]++
    }

    let worst = 0
    let sumSq = 0
    for (let b = 0; b < bucketCount; b++) {
      const count = buckets[b]
      if (count > 0) {
        if (count > worst) worst = count
        sumSq += count * count
      }
    }

    const isCand = candidateSet.has(probeEncoded)
    const better =
      worst < bestWorst ||
      (worst === bestWorst && sumSq < bestSumSq) ||
      (worst === bestWorst && sumSq === bestSumSq && isCand && !bestIsCandidate)

    if (better) {
      bestWorst = worst
      bestSumSq = sumSq
      bestIsCandidate = isCand
      bestEncoded = probeEncoded
    }
  }

  const expected = exactEval ? Math.round((bestSumSq / targets.length) * 100) / 100 : null
  return {
    guess: decodeCode(bestEncoded, len, base),
    worstCaseRemaining: exactEval ? bestWorst : null,
    expectedRemaining: expected,
    exactEval,
  }
}

export function suggestOptimalGuess(
  config: GameConfig,
  history: readonly GuessEntry[],
  tracker: CandidateTracker,
  lockedColors: readonly ColorId[] = [],
): HintResult | null {
  if (!tracker.isExact()) {
    return null
  }

  if (history.length === 0) {
    const opening = buildOpeningGuess(config, lockedColors)
    return {
      kind: 'optimal-guess',
      guess: opening,
      isCertain: false,
      worstCaseRemaining: null,
      expectedRemaining: null,
      reason: '初手の定石（情報量を最大化する組み合わせ）です',
    }
  }

  const candidates = tracker.getCandidates()
  if (!candidates || candidates.length === 0) {
    return null
  }

  const { codeLength: len, colorCount: base } = config
  const lockedSet = new Set(lockedColors)
  const unlockedCandidates = filterOutLocked(candidates, len, base, lockedSet)

  if (candidates.length === 1) {
    if (unlockedCandidates.length === 1) {
      return {
        kind: 'optimal-guess',
        guess: decodeCode(candidates[0], len, base),
        isCertain: true,
        worstCaseRemaining: 1,
        expectedRemaining: 1,
        reason: '候補が1通りに確定しました',
      }
    }
    const fallbackProbes = buildUnlockedFallbackProbes(config, lockedColors, 1)
    return {
      kind: 'optimal-guess',
      guess: decodeCode(fallbackProbes[0], len, base),
      isCertain: false,
      worstCaseRemaining: 1,
      expectedRemaining: 1,
      reason: '正解候補の色が封印中のため、封印解除待ちの手を提案します',
    }
  }

  if (candidates.length === 2 && unlockedCandidates.length > 0) {
    return {
      kind: 'optimal-guess',
      guess: decodeCode(unlockedCandidates[0], len, base),
      isCertain: false,
      worstCaseRemaining: 1,
      expectedRemaining: 1,
      reason: '残り2通りのうち選択可能な1つです（外れても次で確定）',
    }
  }

  const totalSpace = countTotalSearchSpace(config)
  const fullMinimax =
    totalSpace <= FULL_MINIMAX_SPACE_LIMIT &&
    candidates.length <= FULL_MINIMAX_CANDIDATE_LIMIT

  const probes = buildProbeSet(
    config,
    candidates,
    fullMinimax,
    lockedColors,
    MAX_GUESS_PROBES,
  )
  const best = selectMinimaxGuess(config, candidates, probes, MAX_EVAL_TARGETS)

  return {
    kind: 'optimal-guess',
    guess: best.guess,
    isCertain: false,
    worstCaseRemaining: best.worstCaseRemaining,
    expectedRemaining: best.expectedRemaining,
    reason: fullMinimax && best.worstCaseRemaining !== null
      ? `最悪ケースでも残り${best.worstCaseRemaining}通りに絞り込めます`
      : best.exactEval && best.worstCaseRemaining !== null
        ? `残り${candidates.length}通りから最も情報量の多い手を選びました（最悪${best.worstCaseRemaining}通り）`
        : `残り${candidates.length}通りからサンプリング評価で効率的な手を選びました`,
  }
}

export function chooseAiGuess(
  config: GameConfig,
  history: readonly GuessEntry[],
  tracker: CandidateTracker,
  aiLevel: AiLevel,
  lockedColors: readonly ColorId[],
  rng: () => number,
): ColorId[] {
  if (history.length === 0) {
    if (aiLevel === 'casual') {
      return buildValidFallbackGuess(config, lockedColors, rng)
    }
    return buildRandomizedOpening(config, lockedColors, rng)
  }

  if (!tracker.isExact()) {
    return buildValidFallbackGuess(config, lockedColors, rng)
  }

  const candidates = tracker.getCandidates()
  if (!candidates || candidates.length === 0) {
    return buildValidFallbackGuess(config, lockedColors, rng)
  }

  const { codeLength: len, colorCount: base } = config
  const lockedSet = new Set(lockedColors)
  const unlockedCandidates = filterOutLocked(candidates, len, base, lockedSet)

  if (aiLevel === 'casual') {
    if (unlockedCandidates.length > 0) {
      const idx = Math.floor(rng() * unlockedCandidates.length)
      return decodeCode(unlockedCandidates[idx], len, base)
    }
    return buildValidFallbackGuess(config, lockedColors, rng)
  }

  if (candidates.length === 1 && unlockedCandidates.length === 1) {
    return decodeCode(unlockedCandidates[0], len, base)
  }

  if (aiLevel === 'smart') {
    const probes = buildProbeSet(config, candidates, false, lockedColors, SMART_AI_PROBES)
    if (probes.length === 0) {
      return buildValidFallbackGuess(config, lockedColors, rng)
    }
    return selectMinimaxGuess(config, candidates, probes, SMART_AI_TARGETS, rng).guess
  }

  const totalSpace = countTotalSearchSpace(config)
  const fullMinimax =
    totalSpace <= FULL_MINIMAX_SPACE_LIMIT &&
    candidates.length <= FULL_MINIMAX_CANDIDATE_LIMIT
  const probes = buildProbeSet(
    config,
    candidates,
    fullMinimax,
    lockedColors,
    MAX_GUESS_PROBES,
  )
  if (probes.length === 0) {
    return buildValidFallbackGuess(config, lockedColors, rng)
  }
  return selectMinimaxGuess(config, candidates, probes, MAX_EVAL_TARGETS, rng).guess
}

export function createRevealHint(
  secret: Code,
  revealedPositions: Readonly<Record<number, ColorId>>,
  config: GameConfig,
  tracker?: CandidateTracker,
): HintResult | null {
  const unrevealed: number[] = []
  for (let i = 0; i < secret.length; i++) {
    if (revealedPositions[i] === undefined) {
      unrevealed.push(i)
    }
  }
  if (unrevealed.length === 0) {
    return null
  }

  let chosenIndex = unrevealed[0]
  if (tracker && tracker.isExact()) {
    const candidates = tracker.getCandidates()
    if (candidates && candidates.length > 1) {
      const { codeLength: len, colorCount: base } = config
      const sampleCount = Math.min(candidates.length, 250)
      const buf = new Uint8Array(len)
      const firstColors = new Int32Array(len)
      decodeIntoUint8(candidates[0], len, base, buf)
      for (let i = 0; i < len; i++) firstColors[i] = buf[i]

      const fixed = new Uint8Array(len).fill(1)
      for (let s = 1; s < sampleCount; s++) {
        decodeIntoUint8(candidates[s], len, base, buf)
        for (let i = 0; i < len; i++) {
          if (buf[i] !== firstColors[i]) fixed[i] = 0
        }
      }

      const ambiguous = unrevealed.find((idx) => fixed[idx] === 0)
      if (ambiguous !== undefined) {
        chosenIndex = ambiguous
      }
    }
  }

  return {
    kind: 'reveal-position',
    index: chosenIndex,
    color: secret[chosenIndex],
    reason: `${chosenIndex + 1}桁目の正解の色を開示しました`,
  }
}
