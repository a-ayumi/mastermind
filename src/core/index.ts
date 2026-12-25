export { MastermindEngine } from './engine.ts'
export type { EngineOptions, StateListener } from './engine.ts'

export {
  countTotalSearchSpace,
  decodeCode,
  encodeCode,
  evaluateGuess,
  generateSecret,
  validateGuess,
} from './evaluator.ts'

export { createRng, randomSeed } from './rng.ts'

export {
  CandidateTracker,
  EXACT_CANDIDATE_ENUM_LIMIT,
  FULL_MINIMAX_CANDIDATE_LIMIT,
  FULL_MINIMAX_SPACE_LIMIT,
  MAX_EVAL_TARGETS,
  MAX_GUESS_PROBES,
  SMART_AI_PROBES,
  SMART_AI_TARGETS,
  buildValidFallbackGuess,
  chooseAiGuess,
  createRevealHint,
  suggestOptimalGuess,
} from './solver.ts'
export type { ApplyGuessOptions, ExcludedCell } from './solver.ts'

export {
  MAX_RECENT_HISTORY,
  PREFS_STORAGE_KEY,
  STATS_STORAGE_KEY,
  createDefaultPreferences,
  createEmptyBucketStats,
  createEmptyStatsStore,
  createMemoryStorage,
  loadPreferences,
  loadStats,
  recordGameOutcome,
  resetStats,
  resolveStorage,
  savePreferences,
  saveStats,
} from './storage.ts'
export type { StorageLike } from './storage.ts'

export {
  TRAP_CATALOG,
  TRAP_TYPES,
  buildTrapHints,
  canApplyColorLock,
  generateCpuTraps,
  resolveTrapsForGuess,
  validateTrapPlacement,
} from './traps.ts'
export type {
  FeedbackVisibility,
  TrapCard,
  TrapDefinition,
  TrapHint,
  TrapHintKind,
  TrapResolutionResult,
  TrapType,
  TriggeredTrapEvent,
} from './traps.ts'

export {
  CONFIG_LIMITS,
  DEFAULT_AI_LEVEL,
  DEFAULT_ASSIST,
  DEFAULT_CONFIG,
  DEFAULT_ROLE,
  PRESETS,
  PRESET_ORDER,
  detectPresetId,
  isAiLevel,
  isGameRole,
  normalizeAssist,
  normalizeConfig,
} from './types.ts'
export type {
  AiLevel,
  AssistSettings,
  BucketStats,
  CandidateStats,
  Code,
  ColorId,
  Feedback,
  GameConfig,
  GamePhase,
  GameRole,
  GameState,
  GameStatus,
  GameSummary,
  GuessEntry,
  HintResult,
  PreferencesStore,
  PresetDefinition,
  PresetId,
  RuleEvaluator,
  StatsStore,
} from './types.ts'

export {
  RELIC_CATALOG,
  RELIC_IDS,
  rollKainTacticalDie,
} from './relics.ts'
export type { RelicDef, RelicId } from './relics.ts'

export {
  SHOP_PRODUCTS,
  defaultProgression,
  getDailyChallengeSeed,
  getDailyDateKey,
  loadProgression,
  recordMatchOutcome,
  saveProgression,
} from './progression.ts'
export type { ProgressionStore, ShopProduct } from './progression.ts'
