import { evaluateGuess, generateSecret, validateGuess } from './evaluator.ts'
import { createRng, randomSeed } from './rng.ts'
import {
  CandidateTracker,
  chooseAiGuess,
  createRevealHint,
  suggestOptimalGuess,
} from './solver.ts'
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
import {
  buildTrapHints,
  generateCpuTraps,
  resolveTrapsForGuess,
  validateTrapPlacement,
} from './traps.ts'
import type { TrapCard, TrapType, TriggeredTrapEvent } from './traps.ts'
import {
  isAiLevel,
  isGameRole,
  normalizeAssist,
  normalizeConfig,
} from './types.ts'
import type {
  AiLevel,
  AssistSettings,
  ColorId,
  GameConfig,
  GamePhase,
  GameRole,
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
  readonly role?: GameRole
  readonly aiLevel?: AiLevel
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
  private role: GameRole
  private aiLevel: AiLevel
  private stats: StatsStore

  private phase: GamePhase = 'playing'
  private seed = 0
  private secret: ColorId[] = []
  private traps: TrapCard[] = []
  private history: GuessEntry[] = []
  private attemptsUsed = 0
  private penaltyAttempts = 0
  private currentGuess: (ColorId | null)[] = []
  private selectedSlot = 0
  private lockedColors: ColorId[] = []
  private lastTriggeredTraps: TriggeredTrapEvent[] = []
  private status: GameStatus = 'playing'
  private hintsUsed = 0
  private revealedPositions: Record<number, ColorId> = {}
  private relicEliminatedColors: ColorId[] = []
  private lastHint: HintResult | null = null
  private cachedOptimalHint: HintResult | null = null
  private cachedOptimalHintTurn = -1
  private tracker!: CandidateTracker
  private lastError: string | null = null

  private setupSecret: (ColorId | null)[] = []
  private setupSelectedSlot = 0
  private setupTraps: TrapCard[] = []
  private nextSetupTrapSeq = 1
  private aiRng: () => number = createRng(1)

  constructor(options?: EngineOptions) {
    this.storage = resolveStorage(options?.storage)
    this.evaluator = options?.evaluator ?? evaluateGuess

    const prefs = loadPreferences(this.storage)
    this.config = options?.config ? normalizeConfig(options.config) : prefs.config
    this.assist = options?.assist ? normalizeAssist(options.assist) : prefs.assist
    this.role = options?.role && isGameRole(options.role) ? options.role : prefs.role
    this.aiLevel =
      options?.aiLevel && isAiLevel(options.aiLevel) ? options.aiLevel : prefs.aiLevel
    this.stats = loadStats(this.storage)

    this.setupSecret = new Array(this.config.codeLength).fill(null)
    this.initRound(this.config, options?.seed)
  }

  private sanitizeMakerSetupForConfig(config: GameConfig): void {
    const nextSecret: (ColorId | null)[] = new Array(config.codeLength).fill(null)
    const usedColors = new Set<ColorId>()

    for (let i = 0; i < config.codeLength; i++) {
      const prev = this.setupSecret[i] ?? null
      if (prev !== null && prev >= 0 && prev < config.colorCount) {
        if (config.allowDuplicates || !usedColors.has(prev)) {
          nextSecret[i] = prev
          usedColors.add(prev)
        }
      }
    }
    this.setupSecret = nextSecret
    if (this.setupSelectedSlot >= config.codeLength) {
      this.setupSelectedSlot = Math.max(0, config.codeLength - 1)
    }

    const filtered: TrapCard[] = []
    for (const trap of this.setupTraps) {
      const check = validateTrapPlacement(
        this.setupSecret,
        filtered,
        { type: trap.type, slotIndex: trap.slotIndex, colorId: trap.colorId },
        config,
      )
      if (check.valid) {
        filtered.push({
          ...trap,
          triggered: false,
          triggeredTurn: null,
        })
      }
    }
    this.setupTraps = filtered
  }

  private initRound(config: GameConfig, explicitSeed?: number): void {
    this.config = config
    this.seed = explicitSeed !== undefined ? explicitSeed >>> 0 : randomSeed()
    const rng = createRng(this.seed)

    this.history = []
    this.attemptsUsed = 0
    this.penaltyAttempts = 0
    this.currentGuess = new Array(this.config.codeLength).fill(null)
    this.selectedSlot = 0
    this.lockedColors = []
    this.lastTriggeredTraps = []
    this.status = 'playing'
    this.hintsUsed = 0
    this.revealedPositions = {}
    this.relicEliminatedColors = []
    this.lastHint = null
    this.cachedOptimalHint = null
    this.cachedOptimalHintTurn = -1
    this.tracker = new CandidateTracker(this.config, this.evaluator)
    this.lastError = null

    if (this.role === 'breaker') {
      this.phase = 'playing'
      this.secret = generateSecret(this.config, rng)
      this.traps = generateCpuTraps(this.secret, this.config, rng)
    } else {
      this.phase = 'setup'
      this.secret = []
      this.traps = []
      this.sanitizeMakerSetupForConfig(this.config)
    }
  }

  private savePrefs(): void {
    savePreferences(
      {
        version: 1,
        config: this.config,
        assist: this.assist,
        role: this.role,
        aiLevel: this.aiLevel,
      },
      this.storage,
    )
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
    const visibleTraps =
      this.role === 'maker'
        ? this.phase === 'setup'
          ? this.setupTraps
          : this.traps
        : this.status === 'playing'
          ? this.traps.filter((t) => t.triggered)
          : this.traps

    const revealedSecret =
      this.role === 'maker'
        ? this.phase === 'playing'
          ? [...this.secret]
          : null
        : this.status === 'playing'
          ? null
          : [...this.secret]

    return {
      role: this.role,
      phase: this.phase,
      aiLevel: this.aiLevel,
      config: this.config,
      assist: this.assist,
      seed: this.seed,
      history: this.history.map((entry) => ({
        ...entry,
        guess: [...entry.guess],
        triggeredTraps: [...entry.triggeredTraps],
      })),
      attemptsUsed: this.attemptsUsed,
      penaltyAttempts: this.penaltyAttempts,
      currentGuess: [...this.currentGuess],
      selectedSlot: this.selectedSlot,
      lockedColors: [...this.lockedColors],
      totalTraps:
        this.role === 'maker' && this.phase === 'setup'
          ? this.setupTraps.length
          : this.traps.length,
      armedTrapCount:
        this.role === 'maker' && this.phase === 'setup'
          ? this.setupTraps.length
          : this.traps.filter((t) => !t.triggered).length,
      trapHints: buildTrapHints(
        this.role === 'maker' && this.phase === 'setup' ? this.setupTraps : this.traps,
      ),
      visibleTraps: visibleTraps.map((t) => ({ ...t })),
      lastTriggeredTraps: [...this.lastTriggeredTraps],
      setupSecret: [...this.setupSecret],
      setupSelectedSlot: this.setupSelectedSlot,
      setupTraps: this.setupTraps.map((t) => ({ ...t })),
      status: this.status,
      hintsUsed: this.hintsUsed,
      revealedPositions: { ...this.revealedPositions },
      lastHint: this.lastHint,
      candidateStats: this.tracker.getStats(),
      lastError: this.lastError,
      revealedSecret,
    }
  }

  getStats(): StatsStore {
    return this.stats
  }

  getLogicalElimination(slotIndex: number = this.selectedSlot): {
    readonly eliminatedColors: readonly ColorId[]
    readonly eliminatedForSlot: readonly ColorId[]
  } {
    if (this.role !== 'breaker' || this.status !== 'playing') {
      return { eliminatedColors: [], eliminatedForSlot: [] }
    }
    const base =
      this.history.length > 0
        ? this.tracker.getLogicalElimination(slotIndex)
        : { eliminatedColors: [], eliminatedForSlot: [] }
    if (this.relicEliminatedColors.length === 0) return base
    const mergedGlobal = Array.from(
      new Set([...base.eliminatedColors, ...this.relicEliminatedColors]),
    ).sort((a, b) => a - b)
    const globalSet = new Set(mergedGlobal)
    const filteredSlot = base.eliminatedForSlot.filter((c) => !globalSet.has(c))
    return { eliminatedColors: mergedGlobal, eliminatedForSlot: filteredSlot }
  }

  getSecret(): readonly ColorId[] {
    if (this.role === 'maker' && this.phase === 'setup') {
      return this.setupSecret.filter((c): c is ColorId => c !== null)
    }
    return [...this.secret]
  }

  getTraps(): readonly TrapCard[] {
    if (this.role === 'maker' && this.phase === 'setup') {
      return this.setupTraps.map((t) => ({ ...t }))
    }
    return this.traps.map((t) => ({ ...t }))
  }

  setRole(role: GameRole, seed?: number): GameState {
    if (!isGameRole(role)) return this.getState()
    if (this.role === role) return this.getState()
    this.role = role
    this.savePrefs()
    this.initRound(this.config, seed)
    this.emit()
    return this.getState()
  }

  setAiLevel(level: AiLevel): GameState {
    if (!isAiLevel(level)) return this.getState()
    this.aiLevel = level
    this.lastError = null
    this.savePrefs()
    this.emit()
    return this.getState()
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
    this.config = normalized
    this.savePrefs()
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
    this.savePrefs()
    this.emit()
    return this.getState()
  }

  // --- Breaker Controls ---

  selectSlot(index: number): boolean {
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return false
    }
    if (!Number.isInteger(index) || index < 0 || index >= this.config.codeLength) {
      return false
    }
    this.selectedSlot = index
    this.lastError = null
    this.emit()
    return true
  }

  setSlot(index: number, color: ColorId | null): boolean {
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return false
    }
    if (!Number.isInteger(index) || index < 0 || index >= this.config.codeLength) {
      return false
    }

    if (color !== null) {
      if (!Number.isInteger(color) || color < 0 || color >= this.config.colorCount) {
        this.lastError = '選択できない色です'
        this.emit()
        return false
      }
      if (this.lockedColors.includes(color)) {
        this.lastError = `色「${color + 1}」は封印中のためこのターン使えません`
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
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return false
    }
    if (!Number.isInteger(color) || color < 0 || color >= this.config.colorCount) {
      this.lastError = '選択できない色です'
      this.emit()
      return false
    }
    if (this.lockedColors.includes(color)) {
      this.lastError = `色「${color + 1}」は封印中のためこのターン使えません`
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
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return
    }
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
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return
    }
    this.currentGuess = new Array(this.config.codeLength).fill(null)
    this.selectedSlot = 0
    this.lastError = null
    this.emit()
  }

  copyLastGuess(): boolean {
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return false
    }
    if (this.history.length === 0) return false
    const last = this.history[this.history.length - 1]
    const lockedSet = new Set(this.lockedColors)
    let strippedLocked = false
    this.currentGuess = last.guess.map((c) => {
      if (lockedSet.has(c)) {
        strippedLocked = true
        return null
      }
      return c
    })

    const firstEmpty = this.currentGuess.indexOf(null)
    this.selectedSlot = firstEmpty !== -1 ? firstEmpty : this.config.codeLength - 1
    this.lastError = strippedLocked ? '封印中の色はコピーから除外されました' : null
    this.emit()
    return true
  }

  submitGuess(
    explicitGuess?: readonly ColorId[],
    options?: { readonly shieldTraps?: boolean; readonly obscureFeedback?: boolean },
  ): GuessEntry | null {
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return null
    }

    const targetGuess: readonly (ColorId | null)[] = explicitGuess
      ? explicitGuess
      : this.currentGuess

    const validation = validateGuess(targetGuess, this.config, this.lockedColors)
    if (!validation.valid) {
      this.lastError = validation.reason ?? '入力が正しくありません'
      this.emit()
      return null
    }

    const guess = targetGuess.map((c) => c as ColorId)
    const turn = this.history.length + 1
    const feedback = this.evaluator(this.secret, guess)
    const trapRes = options?.shieldTraps
      ? {
          updatedTraps: this.traps,
          triggeredEvents: [],
          extraCost: 0,
          feedbackVisibility: 'normal' as const,
          nextLockedColors: [],
          excludedCells: [],
        }
      : resolveTrapsForGuess(this.traps, guess, turn, this.config)

    const isWinningGuess = feedback.hits === this.config.codeLength
    const effectiveVisibility =
      !isWinningGuess && options?.obscureFeedback && trapRes.feedbackVisibility === 'normal'
        ? ('blur_total' as const)
        : trapRes.feedbackVisibility

    this.traps = [...trapRes.updatedTraps]
    this.lastTriggeredTraps = [...trapRes.triggeredEvents]

    const attemptCost = 1 + trapRes.extraCost
    this.attemptsUsed += attemptCost
    this.penaltyAttempts += trapRes.extraCost
    this.lockedColors = [...trapRes.nextLockedColors]

    const candStats = this.tracker.applyGuess(guess, feedback, {
      visibility: effectiveVisibility,
      excludedCells: trapRes.excludedCells,
    })

    const entry: GuessEntry = {
      turn,
      guess,
      feedback,
      feedbackVisibility: effectiveVisibility,
      attemptCost,
      triggeredTraps: [...trapRes.triggeredEvents],
      remainingAfter: candStats.remaining,
    }

    this.history.push(entry)
    this.lastHint = null
    this.cachedOptimalHint = null
    this.cachedOptimalHintTurn = -1
    this.lastError = null

    if (isWinningGuess) {
      this.status = 'won'
      this.lockedColors = []
      this.currentGuess = [...guess]
      this.recordOutcome(true)
    } else if (this.attemptsUsed >= this.config.maxAttempts) {
      this.status = 'lost'
      this.lockedColors = []
      this.currentGuess = [...guess]
      this.recordOutcome(false)
    } else {
      this.currentGuess = new Array(this.config.codeLength).fill(null)
      this.selectedSlot = 0
    }

    this.emit()
    return entry
  }

  /**
   * Relic 1 (真眼のモノクル): Reveals one unrevealed secret slot and places its color on the tabletop.
   */
  useRelicMonocle(): { readonly slotIndex: number; readonly color: ColorId } | null {
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return null
    }
    const hint = createRevealHint(
      this.secret,
      this.revealedPositions,
      this.config,
      this.tracker,
    )
    if (!hint || hint.kind !== 'reveal-position') return null
    this.revealedPositions = {
      ...this.revealedPositions,
      [hint.index]: hint.color,
    }
    this.currentGuess[hint.index] = hint.color
    const nextEmpty = this.currentGuess.findIndex((c) => c === null)
    if (nextEmpty !== -1) this.selectedSlot = nextEmpty
    this.lastError = null
    this.emit()
    return { slotIndex: hint.index, color: hint.color }
  }

  /**
   * Relic 2 (刻戻しの懐中時計): Rewinds the last submitted turn without attempt cost and undoes traps triggered on that turn.
   */
  useRelicPocketWatch(): boolean {
    if (
      this.role !== 'breaker' ||
      this.phase !== 'playing' ||
      this.status !== 'playing' ||
      this.history.length === 0
    ) {
      return false
    }
    const popped = this.history.pop()!
    this.attemptsUsed = Math.max(0, this.attemptsUsed - popped.attemptCost)
    this.penaltyAttempts = Math.max(0, this.penaltyAttempts - Math.max(0, popped.attemptCost - 1))
    this.lockedColors = []
    this.lastTriggeredTraps = []
    this.traps = this.traps.map((t) =>
      t.triggeredTurn === popped.turn ? { ...t, triggered: false, triggeredTurn: null } : t,
    )

    // Rebuild CandidateTracker cleanly from remaining history
    this.tracker = new CandidateTracker(this.config, this.evaluator)
    for (const h of this.history) {
      this.tracker.applyGuess(h.guess, h.feedback, {
        visibility: h.feedbackVisibility,
        excludedCells: h.triggeredTraps.map((ev) => ({
          slotIndex: ev.slotIndex,
          colorId: ev.colorId,
        })),
      })
    }

    this.currentGuess = [...popped.guess]
    this.selectedSlot = 0
    this.cachedOptimalHint = null
    this.cachedOptimalHintTurn = -1
    this.lastError = null
    this.emit()
    return true
  }

  /**
   * Relic 3 (星読みの羅針盤): Identifies up to `maxCount` colors not present in the secret and marks them eliminated.
   */
  useRelicCompass(maxCount = 2): readonly ColorId[] {
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return []
    }
    const secretSet = new Set(this.secret)
    const alreadyElim = new Set(this.getLogicalElimination(this.selectedSlot).eliminatedColors)
    const candidates: ColorId[] = []
    for (let c = 0; c < this.config.colorCount; c++) {
      if (!secretSet.has(c) && !alreadyElim.has(c)) {
        candidates.push(c)
      }
    }
    if (candidates.length === 0) return []
    const picked = candidates.slice(0, maxCount)
    this.relicEliminatedColors = Array.from(new Set([...this.relicEliminatedColors, ...picked]))
    this.lastError = null
    this.emit()
    return picked
  }

  /**
   * Relic 4 (破邪の天秤): Disarms one untriggered trap safely and restores +1 remaining attempt.
   */
  useRelicScales(): { readonly disarmedTrap: TrapCard | null; readonly restoredAttempt: boolean } | null {
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return null
    }
    let disarmedTrap: TrapCard | null = null
    this.traps = this.traps.map((t) => {
      if (!disarmedTrap && !t.triggered) {
        disarmedTrap = { ...t, triggered: true, triggeredTurn: this.history.length }
        return disarmedTrap
      }
      return t
    })
    const restoredAttempt = this.attemptsUsed > 0
    if (restoredAttempt) {
      this.attemptsUsed = Math.max(0, this.attemptsUsed - 1)
    } else {
      // If used on turn 0, grant +1 maxAttempts for this round
      this.config = { ...this.config, maxAttempts: Math.min(15, this.config.maxAttempts + 1) }
    }
    this.lastError = null
    this.emit()
    return { disarmedTrap, restoredAttempt: true }
  }

  requestOptimalHint(): HintResult | null {
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return null
    }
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

    const hint = suggestOptimalGuess(
      this.config,
      this.history,
      this.tracker,
      this.lockedColors,
    )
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
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return null
    }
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
    if (
      this.role !== 'breaker' ||
      this.phase !== 'playing' ||
      this.status !== 'playing' ||
      !this.lastHint
    ) {
      return false
    }

    if (this.lastHint.kind === 'optimal-guess') {
      const lockedSet = new Set(this.lockedColors)
      if (this.lastHint.guess.some((c) => lockedSet.has(c))) {
        this.lastError = '提案された手に封印中の色が含まれるため反映できません'
        this.emit()
        return false
      }
      this.currentGuess = [...this.lastHint.guess]
      this.selectedSlot = this.config.codeLength - 1
      this.lastError = null
      this.emit()
      return true
    }

    const { index, color } = this.lastHint
    if (this.lockedColors.includes(color)) {
      this.lastError = `色「${color + 1}」は封印中のため、このターンは入力に反映できません`
      this.emit()
      return false
    }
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
    if (this.role !== 'breaker' || this.phase !== 'playing' || this.status !== 'playing') {
      return this.getState()
    }
    this.status = 'lost'
    this.lockedColors = []
    this.lastHint = null
    this.lastError = null
    this.recordOutcome(false)
    this.emit()
    return this.getState()
  }

  // --- Maker Controls ---

  private pruneCollidingSetupTraps(): void {
    this.setupTraps = this.setupTraps.filter((t) => {
      const secretColor = this.setupSecret[t.slotIndex]
      return secretColor !== null && secretColor !== undefined && secretColor !== t.colorId
    })
  }

  selectSetupSlot(index: number): boolean {
    if (this.role !== 'maker' || this.phase !== 'setup') return false
    if (!Number.isInteger(index) || index < 0 || index >= this.config.codeLength) {
      return false
    }
    this.setupSelectedSlot = index
    this.lastError = null
    this.emit()
    return true
  }

  setSetupSecretSlot(index: number, color: ColorId | null): boolean {
    if (this.role !== 'maker' || this.phase !== 'setup') return false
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
        const dup = this.setupSecret.findIndex((c, i) => i !== index && c === color)
        if (dup !== -1) {
          this.lastError = '重複なしルールでは同じ色を複数使えません'
          this.emit()
          return false
        }
      }
    }

    this.setupSecret[index] = color
    this.pruneCollidingSetupTraps()
    this.lastError = null
    this.emit()
    return true
  }

  pushSetupSecretColor(color: ColorId): boolean {
    if (this.role !== 'maker' || this.phase !== 'setup') return false
    if (!Number.isInteger(color) || color < 0 || color >= this.config.colorCount) {
      this.lastError = '選択できない色です'
      this.emit()
      return false
    }

    if (!this.config.allowDuplicates) {
      const dup = this.setupSecret.findIndex(
        (c, i) => i !== this.setupSelectedSlot && c === color,
      )
      if (dup !== -1) {
        this.lastError = '重複なしルールでは同じ色を複数使えません'
        this.emit()
        return false
      }
    }

    const len = this.config.codeLength
    this.setupSecret[this.setupSelectedSlot] = color
    this.pruneCollidingSetupTraps()
    this.lastError = null

    let nextEmpty = -1
    for (let offset = 1; offset <= len; offset++) {
      const idx = (this.setupSelectedSlot + offset) % len
      if (this.setupSecret[idx] === null) {
        nextEmpty = idx
        break
      }
    }

    if (nextEmpty !== -1) {
      this.setupSelectedSlot = nextEmpty
    } else if (this.setupSelectedSlot < len - 1) {
      this.setupSelectedSlot += 1
    }

    this.emit()
    return true
  }

  backspaceSetupSecret(): void {
    if (this.role !== 'maker' || this.phase !== 'setup') return
    this.lastError = null
    if (this.setupSecret[this.setupSelectedSlot] !== null) {
      this.setupSecret[this.setupSelectedSlot] = null
    } else if (this.setupSelectedSlot > 0) {
      this.setupSelectedSlot -= 1
      this.setupSecret[this.setupSelectedSlot] = null
    }
    this.pruneCollidingSetupTraps()
    this.emit()
  }

  clearSetupSecret(): void {
    if (this.role !== 'maker' || this.phase !== 'setup') return
    this.setupSecret = new Array(this.config.codeLength).fill(null)
    this.setupSelectedSlot = 0
    this.setupTraps = []
    this.lastError = null
    this.emit()
  }

  randomizeSetupSecret(seed?: number): void {
    if (this.role !== 'maker' || this.phase !== 'setup') return
    const rng = createRng(seed !== undefined ? seed >>> 0 : randomSeed())
    this.setupSecret = generateSecret(this.config, rng)
    this.setupSelectedSlot = this.config.codeLength - 1
    this.pruneCollidingSetupTraps()
    this.lastError = null
    this.emit()
  }

  addSetupTrap(
    type: TrapType,
    slotIndex: number,
    colorId: ColorId,
  ): TrapCard | null {
    if (this.role !== 'maker' || this.phase !== 'setup') return null
    const check = validateTrapPlacement(
      this.setupSecret,
      this.setupTraps,
      { type, slotIndex, colorId },
      this.config,
    )
    if (!check.valid) {
      this.lastError = check.reason ?? 'トラップを配置できません'
      this.emit()
      return null
    }

    const trap: TrapCard = {
      id: `maker-trap-${this.nextSetupTrapSeq++}`,
      type,
      slotIndex,
      colorId,
      triggered: false,
      triggeredTurn: null,
    }
    this.setupTraps = [...this.setupTraps, trap]
    this.lastError = null
    this.emit()
    return trap
  }

  removeSetupTrap(trapId: string): boolean {
    if (this.role !== 'maker' || this.phase !== 'setup') return false
    const next = this.setupTraps.filter((t) => t.id !== trapId)
    if (next.length === this.setupTraps.length) return false
    this.setupTraps = next
    this.lastError = null
    this.emit()
    return true
  }

  clearSetupTraps(): void {
    if (this.role !== 'maker' || this.phase !== 'setup') return
    this.setupTraps = []
    this.lastError = null
    this.emit()
  }

  randomizeSetupTraps(seed?: number): void {
    if (this.role !== 'maker' || this.phase !== 'setup') return
    const rng = createRng(seed !== undefined ? seed >>> 0 : randomSeed())
    if (!validateGuess(this.setupSecret, this.config).valid) {
      this.setupSecret = generateSecret(this.config, rng)
      this.setupSelectedSlot = this.config.codeLength - 1
    }
    const secret = this.setupSecret.map((c) => c as ColorId)
    this.setupTraps = generateCpuTraps(secret, this.config, rng, 'maker-trap')
    this.lastError = null
    this.emit()
  }

  startMakerMatch(aiSeed?: number): boolean {
    if (this.role !== 'maker' || this.phase !== 'setup') return false
    const validation = validateGuess(this.setupSecret, this.config)
    if (!validation.valid) {
      this.lastError = validation.reason ?? '秘密コードを完成させてください'
      this.emit()
      return false
    }

    this.secret = this.setupSecret.map((c) => c as ColorId)
    this.traps = this.setupTraps.map((t) => ({
      ...t,
      triggered: false,
      triggeredTurn: null,
    }))
    this.tracker = new CandidateTracker(this.config, this.evaluator)
    this.aiRng = createRng(aiSeed !== undefined ? aiSeed >>> 0 : randomSeed())

    this.history = []
    this.attemptsUsed = 0
    this.penaltyAttempts = 0
    this.lockedColors = []
    this.lastTriggeredTraps = []
    this.status = 'playing'
    this.phase = 'playing'
    this.lastError = null
    this.lastHint = null
    this.emit()
    return true
  }

  stepAiTurn(): GuessEntry | null {
    if (this.role !== 'maker' || this.phase !== 'playing' || this.status !== 'playing') {
      return null
    }

    const guess = chooseAiGuess(
      this.config,
      this.history,
      this.tracker,
      this.aiLevel,
      this.lockedColors,
      this.aiRng,
    )
    const turn = this.history.length + 1
    const feedback = this.evaluator(this.secret, guess)
    const trapRes = resolveTrapsForGuess(this.traps, guess, turn, this.config)

    this.traps = [...trapRes.updatedTraps]
    this.lastTriggeredTraps = [...trapRes.triggeredEvents]

    const attemptCost = 1 + trapRes.extraCost
    this.attemptsUsed += attemptCost
    this.penaltyAttempts += trapRes.extraCost
    this.lockedColors = [...trapRes.nextLockedColors]

    const candStats = this.tracker.applyGuess(guess, feedback, {
      visibility: trapRes.feedbackVisibility,
      excludedCells: trapRes.excludedCells,
    })

    const entry: GuessEntry = {
      turn,
      guess,
      feedback,
      feedbackVisibility: trapRes.feedbackVisibility,
      attemptCost,
      triggeredTraps: [...trapRes.triggeredEvents],
      remainingAfter: candStats.remaining,
    }

    this.history.push(entry)
    this.lastError = null

    if (feedback.hits === this.config.codeLength) {
      // AI cracked player's secret -> Maker loses
      this.status = 'lost'
      this.lockedColors = []
      this.recordOutcome(false)
    } else if (this.attemptsUsed >= this.config.maxAttempts) {
      // AI ran out of attempts -> Maker defends successfully!
      this.status = 'won'
      this.lockedColors = []
      this.recordOutcome(true)
    }

    this.emit()
    return entry
  }

  runAiToEnd(): GuessEntry[] {
    const entries: GuessEntry[] = []
    const safetyLimit = this.config.maxAttempts + 5
    for (let i = 0; i < safetyLimit; i++) {
      if (this.role !== 'maker' || this.phase !== 'playing' || this.status !== 'playing') {
        break
      }
      const step = this.stepAiTurn()
      if (!step) break
      entries.push(step)
    }
    return entries
  }

  returnToMakerSetup(): GameState {
    if (this.role !== 'maker') return this.getState()
    this.phase = 'setup'
    this.status = 'playing'
    this.history = []
    this.attemptsUsed = 0
    this.penaltyAttempts = 0
    this.lockedColors = []
    this.lastTriggeredTraps = []
    this.lastError = null
    this.lastHint = null
    this.tracker = new CandidateTracker(this.config, this.evaluator)
    this.setupTraps = this.setupTraps.map((t) => ({
      ...t,
      triggered: false,
      triggeredTurn: null,
    }))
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
      role: this.role,
      presetId: this.config.presetId,
      codeLength: this.config.codeLength,
      colorCount: this.config.colorCount,
      allowDuplicates: this.config.allowDuplicates,
      maxAttempts: this.config.maxAttempts,
      won,
      attemptsUsed: this.attemptsUsed,
      hintsUsed: this.role === 'breaker' ? this.hintsUsed : 0,
      trapsTriggered: this.traps.filter((t) => t.triggered).length,
      ...(this.role === 'maker' ? { aiLevel: this.aiLevel } : {}),
      secret: [...this.secret],
    }
    this.stats = recordGameOutcome(this.stats, summary)
    saveStats(this.stats, this.storage)
  }
}
