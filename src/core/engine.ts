import { evaluateGuess, generateSecret, validateGuess } from './evaluator.ts'
import { createRng, randomSeed } from './rng.ts'
import { CandidateTracker, createRevealHint, suggestOptimalGuess } from './solver.ts'
import {
  loadPreferences,
  loadStats,
  recordGameOutcome,
  resetStats as resetStoredStats,
  resolveStorage,
  savePreferences,
  saveStats,
} from './storage.ts'
import type { StorageLike } from './storage.ts'
import { normalizeAssist, normalizeConfig } from './types.ts'
import type {
  AssistSettings,
  ColorId,
  GameConfig,
  GameState,
  GameStatus,
  GameSummary,
  GuessEntry,
  HintResult,
  RuleEvaluator,
  StatsStore,
} from './types.ts'

export interface EngineOptions {
  readonly config?: Partial<GameConfig>
  readonly assist?: Partial<AssistSettings>
  readonly storage?: StorageLike
  readonly evaluator?: RuleEvaluator
  readonly seed?: number
}

export type StateListener = (state: GameState) => void

export class MastermindEngine {
  private readonly storage: StorageLike
  private readonly evaluator: RuleEvaluator
  private readonly listeners = new Set<StateListener>()

  private config: GameConfig
  private assist: AssistSettings
  private stats: StatsStore

  private seed = 0
  private secret: ColorId[] = []
  private history: GuessEntry[] = []
  private currentGuess: (ColorId | null)[] = []
  private selectedSlot = 0
  private status: GameStatus = 'playing'
  private hintsUsed = 0
  private revealedPositions: Record<number, ColorId> = {}
  private lastHint: HintResult | null = null
  private cachedOptimalHint: HintResult | null = null
  private cachedOptimalHintTurn = -1
  private tracker!: CandidateTracker
  private lastError: string | null = null

  constructor(options?: EngineOptions) {
    this.storage = resolveStorage(options?.storage)
    this.evaluator = options?.evaluator ?? evaluateGuess

    const prefs = loadPreferences(this.storage)
    this.config = options?.config ? normalizeConfig(options.config) : prefs.config
    this.assist = options?.assist ? normalizeAssist(options.assist) : prefs.assist
    this.stats = loadStats(this.storage)

    this.initRound(this.config, options?.seed)
  }

  private initRound(config: GameConfig, explicitSeed?: number): void {
    this.config = config
    this.seed = explicitSeed !== undefined ? explicitSeed >>> 0 : randomSeed()
    const rng = createRng(this.seed)
    this.secret = generateSecret(this.config, rng)
    this.history = []
    this.currentGuess = new Array(this.config.codeLength).fill(null)
    this.selectedSlot = 0
    this.status = 'playing'
    this.hintsUsed = 0
    this.revealedPositions = {}
    this.lastHint = null
    this.cachedOptimalHint = null
    this.cachedOptimalHintTurn = -1
    this.tracker = new CandidateTracker(this.config, this.evaluator)
    this.lastError = null
  }

  private emit(): void {
    const snapshot = this.getState()
    for (const listener of this.listeners) {
      listener(snapshot)
    }
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getState(): GameState {
    return {
      config: this.config,
      assist: this.assist,
      seed: this.seed,
      history: this.history.map((entry) => ({
        ...entry,
        guess: [...entry.guess],
      })),
      currentGuess: [...this.currentGuess],
      selectedSlot: this.selectedSlot,
      status: this.status,
      hintsUsed: this.hintsUsed,
      revealedPositions: { ...this.revealedPositions },
      lastHint: this.lastHint,
      candidateStats: this.tracker.getStats(),
      lastError: this.lastError,
      revealedSecret: this.status === 'playing' ? null : [...this.secret],
    }
  }

  getStats(): StatsStore {
    return this.stats
  }

  getSecret(): readonly ColorId[] {
    return [...this.secret]
  }

  startNewGame(overrideConfig?: Partial<GameConfig>, seed?: number): GameState {
    const nextConfig = overrideConfig
      ? normalizeConfig({ ...this.config, ...overrideConfig })
      : this.config
    this.initRound(nextConfig, seed)
    this.emit()
    return this.getState()
  }

  updateConfig(nextConfig: Partial<GameConfig>, seed?: number): GameState {
    const normalized = normalizeConfig({ ...this.config, ...nextConfig })
    savePreferences(
      {
        version: 1,
        config: normalized,
        assist: this.assist,
      },
      this.storage,
    )
    this.initRound(normalized, seed)
    this.emit()
    return this.getState()
  }

  updateAssist(partial: Partial<AssistSettings>): GameState {
    const nextAssist = normalizeAssist({ ...this.assist, ...partial })
    this.assist = nextAssist
    if (!nextAssist.enableHint) {
      this.lastHint = null
    }
    this.lastError = null
    savePreferences(
      {
        version: 1,
        config: this.config,
        assist: nextAssist,
      },
      this.storage,
    )
    this.emit()
    return this.getState()
  }

  selectSlot(index: number): boolean {
    if (this.status !== 'playing') return false
    if (!Number.isInteger(index) || index < 0 || index >= this.config.codeLength) {
      return false
    }
    this.selectedSlot = index
    this.lastError = null
    this.emit()
    return true
  }

  setSlot(index: number, color: ColorId | null): boolean {
    if (this.status !== 'playing') return false
    if (!Number.isInteger(index) || index < 0 || index >= this.config.codeLength) {
      return false
    }

    if (color !== null) {
      if (!Number.isInteger(color) || color < 0 || color >= this.config.colorCount) {
        this.lastError = '選択できない色です'
        this.emit()
        return false
      }
      if (!this.config.allowDuplicates) {
        const duplicateAt = this.currentGuess.findIndex((c, i) => i !== index && c === color)
        if (duplicateAt !== -1) {
          this.lastError = '重複なしルールでは同じ色を複数使えません'
          this.emit()
          return false
        }
      }
    }

    this.currentGuess[index] = color
    this.lastError = null
    this.emit()
    return true
  }

  pushColor(color: ColorId): boolean {
    if (this.status !== 'playing') return false
    if (!Number.isInteger(color) || color < 0 || color >= this.config.colorCount) {
      this.lastError = '選択できない色です'
      this.emit()
      return false
    }

    if (!this.config.allowDuplicates) {
      const duplicateAt = this.currentGuess.findIndex(
        (c, i) => i !== this.selectedSlot && c === color,
      )
      if (duplicateAt !== -1) {
        this.lastError = '重複なしルールでは同じ色を複数使えません'
        this.emit()
        return false
      }
    }

    const len = this.config.codeLength
    this.currentGuess[this.selectedSlot] = color
    this.lastError = null

    let nextEmpty = -1
    for (let offset = 1; offset <= len; offset++) {
      const candidateIdx = (this.selectedSlot + offset) % len
      if (this.currentGuess[candidateIdx] === null) {
        nextEmpty = candidateIdx
        break
      }
    }

    if (nextEmpty !== -1) {
      this.selectedSlot = nextEmpty
    } else if (this.selectedSlot < len - 1) {
      this.selectedSlot += 1
    }

    this.emit()
    return true
  }

  backspace(): void {
    if (this.status !== 'playing') return
    this.lastError = null
    if (this.currentGuess[this.selectedSlot] !== null) {
      this.currentGuess[this.selectedSlot] = null
    } else if (this.selectedSlot > 0) {
      this.selectedSlot -= 1
      this.currentGuess[this.selectedSlot] = null
    }
    this.emit()
  }

  clearCurrentGuess(): void {
    if (this.status !== 'playing') return
    this.currentGuess = new Array(this.config.codeLength).fill(null)
    this.selectedSlot = 0
    this.lastError = null
    this.emit()
  }

  copyLastGuess(): boolean {
    if (this.status !== 'playing') return false
    if (this.history.length === 0) return false
    const last = this.history[this.history.length - 1]
    this.currentGuess = [...last.guess]
    this.selectedSlot = this.config.codeLength - 1
    this.lastError = null
    this.emit()
    return true
  }

  submitGuess(explicitGuess?: readonly ColorId[]): GuessEntry | null {
    if (this.status !== 'playing') return null

    const targetGuess: readonly (ColorId | null)[] = explicitGuess
      ? explicitGuess
      : this.currentGuess

    const validation = validateGuess(targetGuess, this.config)
    if (!validation.valid) {
      this.lastError = validation.reason ?? '入力が正しくありません'
      this.emit()
      return null
    }

    const guess = targetGuess.map((c) => c as ColorId)
    const feedback = this.evaluator(this.secret, guess)
    const candStats = this.tracker.applyGuess(guess, feedback)
    const turn = this.history.length + 1
    const entry: GuessEntry = {
      turn,
      guess,
      feedback,
      remainingAfter: candStats.remaining,
    }

    this.history.push(entry)
    this.lastHint = null
    this.lastError = null

    if (feedback.hits === this.config.codeLength) {
      this.status = 'won'
      this.currentGuess = [...guess]
      this.recordOutcome(true)
    } else if (this.history.length >= this.config.maxAttempts) {
      this.status = 'lost'
      this.currentGuess = [...guess]
      this.recordOutcome(false)
    } else {
      this.currentGuess = new Array(this.config.codeLength).fill(null)
      this.selectedSlot = 0
    }

    this.emit()
    return entry
  }

  requestOptimalHint(): HintResult | null {
    if (this.status !== 'playing') return null
    if (!this.assist.enableHint) {
      this.lastError = 'ヒント機能がOFFになっています'
      this.emit()
      return null
    }

    if (this.cachedOptimalHint && this.cachedOptimalHintTurn === this.history.length) {
      this.lastHint = this.cachedOptimalHint
      this.lastError = null
      this.emit()
      return this.lastHint
    }

    const hint = suggestOptimalGuess(this.config, this.history, this.tracker)
    if (!hint) {
      this.lastError = '候補数が10万通りを超えるため自動推論の対象外です（1桁開示を使えます）'
      this.emit()
      return null
    }

    this.hintsUsed += 1
    this.cachedOptimalHint = hint
    this.cachedOptimalHintTurn = this.history.length
    this.lastHint = hint
    this.lastError = null
    this.emit()
    return hint
  }

  requestRevealHint(): HintResult | null {
    if (this.status !== 'playing') return null
    if (!this.assist.enableHint) {
      this.lastError = 'ヒント機能がOFFになっています'
      this.emit()
      return null
    }

    const hint = createRevealHint(
      this.secret,
      this.revealedPositions,
      this.config,
      this.tracker,
    )
    if (!hint || hint.kind !== 'reveal-position') {
      this.lastError = 'すべての桁が開示済みです'
      this.emit()
      return null
    }

    this.revealedPositions = {
      ...this.revealedPositions,
      [hint.index]: hint.color,
    }
    this.hintsUsed += 1
    this.lastHint = hint
    this.lastError = null
    this.emit()
    return hint
  }

  applyHintGuess(): boolean {
    if (this.status !== 'playing' || !this.lastHint) return false

    if (this.lastHint.kind === 'optimal-guess') {
      this.currentGuess = [...this.lastHint.guess]
      this.selectedSlot = this.config.codeLength - 1
      this.lastError = null
      this.emit()
      return true
    }

    const { index, color } = this.lastHint
    if (!this.config.allowDuplicates) {
      const dupIdx = this.currentGuess.findIndex((c, i) => i !== index && c === color)
      if (dupIdx !== -1) {
        this.currentGuess[dupIdx] = null
      }
    }
    this.currentGuess[index] = color
    this.selectedSlot = index
    this.lastError = null
    this.emit()
    return true
  }

  giveUp(): GameState {
    if (this.status !== 'playing') return this.getState()
    this.status = 'lost'
    this.lastHint = null
    this.lastError = null
    this.recordOutcome(false)
    this.emit()
    return this.getState()
  }

  resetStats(): StatsStore {
    this.stats = resetStoredStats(this.storage)
    this.emit()
    return this.stats
  }

  private recordOutcome(won: boolean): void {
    const now = Date.now()
    const summary: GameSummary = {
      id: `${now.toString(36)}-${this.seed.toString(36)}`,
      timestamp: now,
      presetId: this.config.presetId,
      codeLength: this.config.codeLength,
      colorCount: this.config.colorCount,
      allowDuplicates: this.config.allowDuplicates,
      maxAttempts: this.config.maxAttempts,
      won,
      attemptsUsed: this.history.length,
      hintsUsed: this.hintsUsed,
      secret: [...this.secret],
    }
    this.stats = recordGameOutcome(this.stats, summary)
    saveStats(this.stats, this.storage)
  }
}
