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
  createRevealHint,
  suggestOptimalGuess,
} from './solver.ts'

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
  CONFIG_LIMITS,
  DEFAULT_ASSIST,
  DEFAULT_CONFIG,
  PRESETS,
  PRESET_ORDER,
  detectPresetId,
  normalizeAssist,
  normalizeConfig,
} from './types.ts'
export type {
  AssistSettings,
  BucketStats,
  CandidateStats,
  Code,
  ColorId,
  Feedback,
  GameConfig,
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
