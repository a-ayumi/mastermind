import { countTotalSearchSpace, decodeCode, evaluateGuess } from './evaluator.ts'
import type {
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

  applyGuess(guess: Code, feedback: Feedback): CandidateStats {
    if (!this.exact) {
      this.remainingCount = null
      return this.getStats()
    }

    const { codeLength: len, colorCount: base } = this.config
    const targetKey = feedback.hits * (len + 1) + feedback.blows
    const guessBuf = new Uint8Array(len)
    for (let i = 0; i < len; i++) {
      guessBuf[i] = guess[i]
    }
    const secretFreq = new Uint8Array(base)
    const guessFreq = new Uint8Array(base)

    if (this.candidates === null) {
      if (this.customEvaluator) {
        const evalFn = this.customEvaluator
        const codeArr: ColorId[] = new Array(len)
        this.candidates = enumerateSpace(this.config, (buf) => {
          for (let i = 0; i < len; i++) codeArr[i] = buf[i]
          const fb = evalFn(codeArr, guess)
          return fb.hits === feedback.hits && fb.blows === feedback.blows
        })
      } else {
        this.candidates = enumerateSpace(this.config, (buf) => {
          return fastFeedbackKey(buf, guessBuf, len, base, secretFreq, guessFreq) === targetKey
        })
      }
      this.remainingCount = this.candidates.length
      return this.getStats()
    }

    const current = this.candidates
    const next = new Int32Array(current.length)
    let writeIdx = 0

    if (this.customEvaluator) {
      const evalFn = this.customEvaluator
      const codeArr: ColorId[] = new Array(len)
      for (let idx = 0; idx < current.length; idx++) {
        const encoded = current[idx]
        decodeCode(encoded, len, base, codeArr)
        const fb = evalFn(codeArr, guess)
        if (fb.hits === feedback.hits && fb.blows === feedback.blows) {
          next[writeIdx++] = encoded
        }
      }
    } else {
      const secretBuf = new Uint8Array(len)
      for (let idx = 0; idx < current.length; idx++) {
        const encoded = current[idx]
        decodeIntoUint8(encoded, len, base, secretBuf)
        if (fastFeedbackKey(secretBuf, guessBuf, len, base, secretFreq, guessFreq) === targetKey) {
          next[writeIdx++] = encoded
        }
      }
    }

    this.candidates = next.slice(0, writeIdx)
    this.remainingCount = writeIdx
    return this.getStats()
  }
}

function buildOpeningGuess(config: GameConfig): ColorId[] {
  const { codeLength, colorCount, allowDuplicates } = config
  const guess: ColorId[] = new Array(codeLength)
  if (!allowDuplicates) {
    for (let i = 0; i < codeLength; i++) {
      guess[i] = i % colorCount
    }
    return guess
  }
  for (let i = 0; i < codeLength; i++) {
    guess[i] = Math.floor(i / 2) % colorCount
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

function buildProbeSet(
  config: GameConfig,
  candidates: Int32Array,
  fullMinimax: boolean,
): Int32Array {
  if (fullMinimax) {
    return enumerateSpace(config)
  }

  if (candidates.length <= MAX_GUESS_PROBES) {
    return candidates
  }

  return sampleInt32Array(candidates, MAX_GUESS_PROBES)
}

export function suggestOptimalGuess(
  config: GameConfig,
  history: readonly GuessEntry[],
  tracker: CandidateTracker,
): HintResult | null {
  if (!tracker.isExact()) {
    return null
  }

  if (history.length === 0) {
    const opening = buildOpeningGuess(config)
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
  const totalSpace = countTotalSearchSpace(config)

  if (candidates.length === 1) {
    return {
      kind: 'optimal-guess',
      guess: decodeCode(candidates[0], len, base),
      isCertain: true,
      worstCaseRemaining: 1,
      expectedRemaining: 1,
      reason: '候補が1通りに確定しました',
    }
  }

  if (candidates.length === 2) {
    return {
      kind: 'optimal-guess',
      guess: decodeCode(candidates[0], len, base),
      isCertain: false,
      worstCaseRemaining: 1,
      expectedRemaining: 1,
      reason: '残り2通りのうち1つです（外れても次で確定します）',
    }
  }

  const fullMinimax =
    totalSpace <= FULL_MINIMAX_SPACE_LIMIT &&
    candidates.length <= FULL_MINIMAX_CANDIDATE_LIMIT

  const probes = buildProbeSet(config, candidates, fullMinimax)
  const targets = sampleInt32Array(candidates, MAX_EVAL_TARGETS)
  const exactEval = targets.length === candidates.length

  const candidateSet = new Set<number>()
  for (let i = 0; i < candidates.length; i++) {
    candidateSet.add(candidates[i])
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

  let bestEncoded = candidates[0]
  let bestWorst = Number.POSITIVE_INFINITY
  let bestSumSq = Number.POSITIVE_INFINITY
  let bestIsCandidate = false

  for (let p = 0; p < probes.length; p++) {
    const probeEncoded = probes[p]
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
    kind: 'optimal-guess',
    guess: decodeCode(bestEncoded, len, base),
    isCertain: false,
    worstCaseRemaining: exactEval ? bestWorst : null,
    expectedRemaining: expected,
    reason: fullMinimax
      ? `最悪ケースでも残り${bestWorst}通りに絞り込めます`
      : exactEval
        ? `残り${candidates.length}通りから最も情報量の多い手を選びました（最悪${bestWorst}通り）`
        : `残り${candidates.length}通りからサンプリング評価で効率的な手を選びました`,
  }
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
