import type { FeedbackVisibility, TrapCard, TrapHint, TriggeredTrapEvent } from './traps.ts'

export type ColorId = number
export type Code = readonly ColorId[]

export interface Feedback {
  readonly hits: number
  readonly blows: number
}

export type PresetId = 'easy' | 'normal' | 'hard' | 'expert' | 'custom'
export type GameRole = 'breaker' | 'maker'
export type GamePhase = 'setup' | 'playing'
export type AiLevel = 'casual' | 'smart' | 'master'

export interface GameConfig {
  readonly presetId: PresetId
  readonly codeLength: number
  readonly colorCount: number
  readonly allowDuplicates: boolean
  readonly maxAttempts: number
  readonly trapCount: number
}

export interface PresetDefinition {
  readonly id: Exclude<PresetId, 'custom'>
  readonly label: string
  readonly description: string
  readonly config: GameConfig
}

export interface AssistSettings {
  readonly showCandidateCount: boolean
  readonly enableHint: boolean
}

export type GameStatus = 'playing' | 'won' | 'lost'

export interface GuessEntry {
  readonly turn: number
  readonly guess: readonly ColorId[]
  readonly feedback: Feedback
  readonly feedbackVisibility: FeedbackVisibility
  readonly attemptCost: number
  readonly triggeredTraps: readonly TriggeredTrapEvent[]
  readonly remainingAfter: number | null
}

export type HintResult =
  | {
      readonly kind: 'optimal-guess'
      readonly guess: readonly ColorId[]
      readonly isCertain: boolean
      readonly worstCaseRemaining: number | null
      readonly expectedRemaining: number | null
      readonly reason: string
    }
  | {
      readonly kind: 'reveal-position'
      readonly index: number
      readonly color: ColorId
      readonly reason: string
    }

export interface CandidateStats {
  readonly totalSpace: number
  readonly remaining: number | null
  readonly exact: boolean
}

export type RuleEvaluator = (secret: Code, guess: Code) => Feedback

export interface BucketStats {
  readonly played: number
  readonly won: number
  readonly currentStreak: number
  readonly bestStreak: number
  readonly bestAttempts: number | null
  readonly totalAttemptsOnWin: number
  readonly noHintWins: number
  readonly attemptDistribution: Readonly<Record<number, number>>
}

export interface GameSummary {
  readonly id: string
  readonly timestamp: number
  readonly role: GameRole
  readonly presetId: PresetId
  readonly codeLength: number
  readonly colorCount: number
  readonly allowDuplicates: boolean
  readonly maxAttempts: number
  readonly won: boolean
  readonly attemptsUsed: number
  readonly hintsUsed: number
  readonly trapsTriggered: number
  readonly aiLevel?: AiLevel
  readonly secret: readonly ColorId[]
}

export interface StatsStore {
  readonly version: 1
  readonly overall: BucketStats
  readonly byPreset: Readonly<Record<PresetId, BucketStats>>
  readonly maker: BucketStats
  readonly recentHistory: readonly GameSummary[]
}

export interface PreferencesStore {
  readonly version: 1
  readonly config: GameConfig
  readonly assist: AssistSettings
  readonly role: GameRole
  readonly aiLevel: AiLevel
}

export interface GameState {
  readonly role: GameRole
  readonly phase: GamePhase
  readonly aiLevel: AiLevel
  readonly config: GameConfig
  readonly assist: AssistSettings
  readonly seed: number
  readonly history: readonly GuessEntry[]
  readonly attemptsUsed: number
  readonly penaltyAttempts: number
  readonly currentGuess: readonly (ColorId | null)[]
  readonly selectedSlot: number
  readonly lockedColors: readonly ColorId[]
  readonly totalTraps: number
  readonly armedTrapCount: number
  readonly trapHints: readonly TrapHint[]
  readonly visibleTraps: readonly TrapCard[]
  readonly lastTriggeredTraps: readonly TriggeredTrapEvent[]
  readonly setupSecret: readonly (ColorId | null)[]
  readonly setupSelectedSlot: number
  readonly setupTraps: readonly TrapCard[]
  readonly status: GameStatus
  readonly hintsUsed: number
  readonly revealedPositions: Readonly<Record<number, ColorId>>
  readonly lastHint: HintResult | null
  readonly candidateStats: CandidateStats
  readonly lastError: string | null
  readonly revealedSecret: readonly ColorId[] | null
}

export const CONFIG_LIMITS = {
  minCodeLength: 3,
  maxCodeLength: 6,
  minColorCount: 4,
  maxColorCount: 10,
  minAttempts: 4,
  maxAttempts: 15,
  minTrapCount: 0,
  maxTrapCount: 4,
} as const

export const PRESETS: Readonly<Record<Exclude<PresetId, 'custom'>, PresetDefinition>> = {
  easy: {
    id: 'easy',
    label: 'かんたん',
    description: '3桁 / 6色 / 重複なし / 8回 / 罠1',
    config: {
      presetId: 'easy',
      codeLength: 3,
      colorCount: 6,
      allowDuplicates: false,
      maxAttempts: 8,
      trapCount: 1,
    },
  },
  normal: {
    id: 'normal',
    label: 'ふつう',
    description: '4桁 / 6色 / 重複あり / 10回 / 罠2',
    config: {
      presetId: 'normal',
      codeLength: 4,
      colorCount: 6,
      allowDuplicates: true,
      maxAttempts: 10,
      trapCount: 2,
    },
  },
  hard: {
    id: 'hard',
    label: 'むずかしい',
    description: '4桁 / 8色 / 重複あり / 10回 / 罠2',
    config: {
      presetId: 'hard',
      codeLength: 4,
      colorCount: 8,
      allowDuplicates: true,
      maxAttempts: 10,
      trapCount: 2,
    },
  },
  expert: {
    id: 'expert',
    label: 'エキスパート',
    description: '5桁 / 8色 / 重複あり / 12回 / 罠3',
    config: {
      presetId: 'expert',
      codeLength: 5,
      colorCount: 8,
      allowDuplicates: true,
      maxAttempts: 12,
      trapCount: 3,
    },
  },
}

export const PRESET_ORDER: readonly PresetId[] = [
  'easy',
  'normal',
  'hard',
  'expert',
  'custom',
]

export const DEFAULT_CONFIG: GameConfig = PRESETS.normal.config

export const DEFAULT_ASSIST: AssistSettings = {
  showCandidateCount: true,
  enableHint: true,
}

export const DEFAULT_ROLE: GameRole = 'breaker'
export const DEFAULT_AI_LEVEL: AiLevel = 'smart'

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback
  }
  const intVal = Math.trunc(value)
  if (intVal < min) return min
  if (intVal > max) return max
  return intVal
}

export function detectPresetId(
  codeLength: number,
  colorCount: number,
  allowDuplicates: boolean,
  maxAttempts: number,
  trapCount: number,
): PresetId {
  for (const key of ['easy', 'normal', 'hard', 'expert'] as const) {
    const c = PRESETS[key].config
    if (
      c.codeLength === codeLength &&
      c.colorCount === colorCount &&
      c.allowDuplicates === allowDuplicates &&
      c.maxAttempts === maxAttempts &&
      c.trapCount === trapCount
    ) {
      return key
    }
  }
  return 'custom'
}

export function normalizeConfig(input?: Partial<GameConfig>): GameConfig {
  const base =
    input?.presetId && input.presetId !== 'custom' && input.presetId in PRESETS
      ? PRESETS[input.presetId].config
      : DEFAULT_CONFIG

  const codeLength = clampInt(
    input?.codeLength,
    base.codeLength,
    CONFIG_LIMITS.minCodeLength,
    CONFIG_LIMITS.maxCodeLength,
  )

  const allowDuplicates =
    typeof input?.allowDuplicates === 'boolean'
      ? input.allowDuplicates
      : base.allowDuplicates

  let colorCount = clampInt(
    input?.colorCount,
    base.colorCount,
    CONFIG_LIMITS.minColorCount,
    CONFIG_LIMITS.maxColorCount,
  )

  if (!allowDuplicates && colorCount < codeLength) {
    colorCount = Math.min(CONFIG_LIMITS.maxColorCount, codeLength)
  }

  const maxAttempts = clampInt(
    input?.maxAttempts,
    base.maxAttempts,
    CONFIG_LIMITS.minAttempts,
    CONFIG_LIMITS.maxAttempts,
  )

  const trapCount = clampInt(
    input?.trapCount,
    base.trapCount,
    CONFIG_LIMITS.minTrapCount,
    CONFIG_LIMITS.maxTrapCount,
  )

  const presetId = detectPresetId(
    codeLength,
    colorCount,
    allowDuplicates,
    maxAttempts,
    trapCount,
  )

  return {
    presetId,
    codeLength,
    colorCount,
    allowDuplicates,
    maxAttempts,
    trapCount,
  }
}

export function normalizeAssist(input?: Partial<AssistSettings>): AssistSettings {
  return {
    showCandidateCount:
      typeof input?.showCandidateCount === 'boolean'
        ? input.showCandidateCount
        : DEFAULT_ASSIST.showCandidateCount,
    enableHint:
      typeof input?.enableHint === 'boolean'
        ? input.enableHint
        : DEFAULT_ASSIST.enableHint,
  }
}

export function isGameRole(value: unknown): value is GameRole {
  return value === 'breaker' || value === 'maker'
}

export function isAiLevel(value: unknown): value is AiLevel {
  return value === 'casual' || value === 'smart' || value === 'master'
}
