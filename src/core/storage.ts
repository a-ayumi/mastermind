import {
  CONFIG_LIMITS,
  DEFAULT_AI_LEVEL,
  DEFAULT_ASSIST,
  DEFAULT_CONFIG,
  DEFAULT_ROLE,
  PRESET_ORDER,
  isAiLevel,
  isGameRole,
  normalizeAssist,
  normalizeConfig,
} from './types.ts'
import type {
  AssistSettings,
  BucketStats,
  ColorId,
  GameConfig,
  GameSummary,
  PreferencesStore,
  PresetId,
  StatsStore,
} from './types.ts'

export const STATS_STORAGE_KEY = 'mastermind_v1_stats'
export const PREFS_STORAGE_KEY = 'mastermind_v1_prefs'
export const MAX_RECENT_HISTORY = 20

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
}

export function resolveStorage(custom?: StorageLike): StorageLike {
  if (custom) return custom
  try {
    const ls = globalThis.localStorage
    if (ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function') {
      return ls
    }
  } catch {
    // Blocked or unavailable localStorage falls back to memory.
  }
  return createMemoryStorage()
}

export function createEmptyBucketStats(): BucketStats {
  return {
    played: 0,
    won: 0,
    currentStreak: 0,
    bestStreak: 0,
    bestAttempts: null,
    totalAttemptsOnWin: 0,
    noHintWins: 0,
    attemptDistribution: {},
  }
}

export function createEmptyStatsStore(): StatsStore {
  return {
    version: 1,
    overall: createEmptyBucketStats(),
    byPreset: {
      easy: createEmptyBucketStats(),
      normal: createEmptyBucketStats(),
      hard: createEmptyBucketStats(),
      expert: createEmptyBucketStats(),
      custom: createEmptyBucketStats(),
    },
    maker: createEmptyBucketStats(),
    recentHistory: [],
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toNonNegInt(value: unknown, max = 1_000_000): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  const n = Math.trunc(value)
  if (n < 0) return 0
  if (n > max) return max
  return n
}

function isPresetId(value: unknown): value is PresetId {
  return (
    value === 'easy' ||
    value === 'normal' ||
    value === 'hard' ||
    value === 'expert' ||
    value === 'custom'
  )
}

function sanitizeBucketStats(raw: unknown): BucketStats {
  if (!isPlainObject(raw)) return createEmptyBucketStats()

  const played = toNonNegInt(raw.played)
  const won = Math.min(played, toNonNegInt(raw.won))
  const currentStreak = Math.min(won, toNonNegInt(raw.currentStreak))
  const bestStreak = Math.max(currentStreak, Math.min(won, toNonNegInt(raw.bestStreak)))

  let bestAttempts: number | null = null
  if (
    won > 0 &&
    typeof raw.bestAttempts === 'number' &&
    Number.isFinite(raw.bestAttempts)
  ) {
    const ba = Math.trunc(raw.bestAttempts)
    if (ba >= 1 && ba <= CONFIG_LIMITS.maxAttempts + CONFIG_LIMITS.maxTrapCount) {
      bestAttempts = ba
    }
  }

  const maxTotalAttempts = won * (CONFIG_LIMITS.maxAttempts + CONFIG_LIMITS.maxTrapCount)
  const totalAttemptsOnWin =
    won === 0 ? 0 : toNonNegInt(raw.totalAttemptsOnWin, maxTotalAttempts)
  const noHintWins = Math.min(won, toNonNegInt(raw.noHintWins))

  const dist: Record<number, number> = {}
  if (isPlainObject(raw.attemptDistribution)) {
    for (
      let attempt = 1;
      attempt <= CONFIG_LIMITS.maxAttempts + CONFIG_LIMITS.maxTrapCount;
      attempt++
    ) {
      const count = toNonNegInt(raw.attemptDistribution[String(attempt)])
      if (count > 0) {
        dist[attempt] = count
      }
    }
  }

  return {
    played,
    won,
    currentStreak,
    bestStreak,
    bestAttempts,
    totalAttemptsOnWin,
    noHintWins,
    attemptDistribution: dist,
  }
}

function sanitizeGameSummary(raw: unknown): GameSummary | null {
  if (!isPlainObject(raw)) return null
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 64) return null
  if (typeof raw.timestamp !== 'number' || !Number.isFinite(raw.timestamp) || raw.timestamp < 0) {
    return null
  }
  if (!isPresetId(raw.presetId)) return null
  if (typeof raw.allowDuplicates !== 'boolean' || typeof raw.won !== 'boolean') return null

  const codeLength = toNonNegInt(raw.codeLength, CONFIG_LIMITS.maxCodeLength)
  const colorCount = toNonNegInt(raw.colorCount, CONFIG_LIMITS.maxColorCount)
  const maxAttempts = toNonNegInt(raw.maxAttempts, CONFIG_LIMITS.maxAttempts)

  if (
    codeLength < CONFIG_LIMITS.minCodeLength ||
    colorCount < CONFIG_LIMITS.minColorCount ||
    maxAttempts < CONFIG_LIMITS.minAttempts
  ) {
    return null
  }

  const attemptsUsed = toNonNegInt(
    raw.attemptsUsed,
    maxAttempts + CONFIG_LIMITS.maxTrapCount,
  )
  if (raw.won && attemptsUsed < 1) return null

  const hintsUsed = toNonNegInt(raw.hintsUsed, 1_000)
  const trapsTriggered = toNonNegInt(raw.trapsTriggered, 100)
  const role = isGameRole(raw.role) ? raw.role : 'breaker'
  const aiLevel = isAiLevel(raw.aiLevel) ? raw.aiLevel : undefined

  if (!Array.isArray(raw.secret) || raw.secret.length !== codeLength) return null
  const secret: ColorId[] = []
  for (let i = 0; i < raw.secret.length; i++) {
    const val = raw.secret[i]
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val >= colorCount) {
      return null
    }
    secret.push(val)
  }

  return {
    id: raw.id,
    timestamp: Math.trunc(raw.timestamp),
    role,
    presetId: raw.presetId,
    codeLength,
    colorCount,
    allowDuplicates: raw.allowDuplicates,
    maxAttempts,
    won: raw.won,
    attemptsUsed,
    hintsUsed,
    trapsTriggered,
    ...(aiLevel ? { aiLevel } : {}),
    secret,
  }
}

export function loadStats(storage?: StorageLike): StatsStore {
  const store = resolveStorage(storage)
  try {
    const rawText = store.getItem(STATS_STORAGE_KEY)
    if (!rawText) return createEmptyStatsStore()
    const parsed: unknown = JSON.parse(rawText)
    if (!isPlainObject(parsed) || parsed.version !== 1) {
      return createEmptyStatsStore()
    }

    const overall = sanitizeBucketStats(parsed.overall)
    const rawByPreset = isPlainObject(parsed.byPreset) ? parsed.byPreset : {}
    const byPreset: Record<PresetId, BucketStats> = {
      easy: createEmptyBucketStats(),
      normal: createEmptyBucketStats(),
      hard: createEmptyBucketStats(),
      expert: createEmptyBucketStats(),
      custom: createEmptyBucketStats(),
    }
    for (const key of PRESET_ORDER) {
      byPreset[key] = sanitizeBucketStats(rawByPreset[key])
    }

    const maker = sanitizeBucketStats(parsed.maker)

    const recentHistory: GameSummary[] = []
    if (Array.isArray(parsed.recentHistory)) {
      for (let i = 0; i < parsed.recentHistory.length && recentHistory.length < MAX_RECENT_HISTORY; i++) {
        const entry = sanitizeGameSummary(parsed.recentHistory[i])
        if (entry) recentHistory.push(entry)
      }
    }

    return {
      version: 1,
      overall,
      byPreset,
      maker,
      recentHistory,
    }
  } catch {
    return createEmptyStatsStore()
  }
}

export function saveStats(stats: StatsStore, storage?: StorageLike): void {
  const store = resolveStorage(storage)
  try {
    store.setItem(STATS_STORAGE_KEY, JSON.stringify(stats))
  } catch {
    // Ignore quota/private-mode storage write failures.
  }
}

export function resetStats(storage?: StorageLike): StatsStore {
  const empty = createEmptyStatsStore()
  saveStats(empty, storage)
  return empty
}

function updateBucket(bucket: BucketStats, outcome: GameSummary): BucketStats {
  const played = bucket.played + 1
  if (!outcome.won) {
    return {
      ...bucket,
      played,
      currentStreak: 0,
    }
  }

  const won = bucket.won + 1
  const currentStreak = bucket.currentStreak + 1
  const bestStreak = Math.max(bucket.bestStreak, currentStreak)
  const bestAttempts =
    bucket.bestAttempts === null
      ? outcome.attemptsUsed
      : Math.min(bucket.bestAttempts, outcome.attemptsUsed)
  const totalAttemptsOnWin = bucket.totalAttemptsOnWin + outcome.attemptsUsed
  const noHintWins = bucket.noHintWins + (outcome.hintsUsed === 0 ? 1 : 0)
  const attemptDistribution: Record<number, number> = {
    ...bucket.attemptDistribution,
    [outcome.attemptsUsed]: (bucket.attemptDistribution[outcome.attemptsUsed] ?? 0) + 1,
  }

  return {
    played,
    won,
    currentStreak,
    bestStreak,
    bestAttempts,
    totalAttemptsOnWin,
    noHintWins,
    attemptDistribution,
  }
}

export function recordGameOutcome(store: StatsStore, outcome: GameSummary): StatsStore {
  const recentHistory = [outcome, ...store.recentHistory].slice(0, MAX_RECENT_HISTORY)

  if (outcome.role === 'maker') {
    return {
      version: 1,
      overall: store.overall,
      byPreset: store.byPreset,
      maker: updateBucket(store.maker, outcome),
      recentHistory,
    }
  }

  const overall = updateBucket(store.overall, outcome)
  const presetBucket = store.byPreset[outcome.presetId] ?? createEmptyBucketStats()
  const nextByPreset: Record<PresetId, BucketStats> = {
    ...store.byPreset,
    [outcome.presetId]: updateBucket(presetBucket, outcome),
  }

  return {
    version: 1,
    overall,
    byPreset: nextByPreset,
    maker: store.maker,
    recentHistory,
  }
}

export function createDefaultPreferences(): PreferencesStore {
  return {
    version: 1,
    config: DEFAULT_CONFIG,
    assist: DEFAULT_ASSIST,
    role: DEFAULT_ROLE,
    aiLevel: DEFAULT_AI_LEVEL,
  }
}

export function loadPreferences(storage?: StorageLike): PreferencesStore {
  const store = resolveStorage(storage)
  try {
    const rawText = store.getItem(PREFS_STORAGE_KEY)
    if (!rawText) return createDefaultPreferences()
    const parsed: unknown = JSON.parse(rawText)
    if (!isPlainObject(parsed) || parsed.version !== 1) {
      return createDefaultPreferences()
    }
    const rawConfig = isPlainObject(parsed.config) ? (parsed.config as Partial<GameConfig>) : undefined
    const rawAssist = isPlainObject(parsed.assist) ? (parsed.assist as Partial<AssistSettings>) : undefined
    return {
      version: 1,
      config: normalizeConfig(rawConfig),
      assist: normalizeAssist(rawAssist),
      role: isGameRole(parsed.role) ? parsed.role : DEFAULT_ROLE,
      aiLevel: isAiLevel(parsed.aiLevel) ? parsed.aiLevel : DEFAULT_AI_LEVEL,
    }
  } catch {
    return createDefaultPreferences()
  }
}

export function savePreferences(prefs: PreferencesStore, storage?: StorageLike): void {
  const store = resolveStorage(storage)
  try {
    store.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore quota/private-mode storage write failures.
  }
}
