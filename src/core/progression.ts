/**
 * Progression, Daily Challenge, Win-Streak, Unlocks, and StoreKit-ready Monetization state.
 * Persisted cleanly to localStorage with strict schema & range validation.
 */

export interface ProgressionStore {
  readonly chips: number
  readonly totalWins: number
  readonly currentStreak: number
  readonly bestStreak: number
  readonly defeatedDealers: readonly string[]
  readonly dailyCompletedDates: readonly string[]
  readonly adFreeOwned: boolean
  readonly proPassOwned: boolean
  readonly relicPacksPurchased: number
}

const STORAGE_KEY = 'codegambit.progression.v1'

export function defaultProgression(): ProgressionStore {
  return {
    chips: 120,
    totalWins: 0,
    currentStreak: 0,
    bestStreak: 0,
    defeatedDealers: [],
    dailyCompletedDates: [],
    adFreeOwned: false,
    proPassOwned: false,
    relicPacksPurchased: 0,
  }
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback
  return Math.max(min, Math.min(max, Math.floor(v)))
}

export function loadProgression(): ProgressionStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultProgression()
    const parsed = JSON.parse(raw) as Partial<ProgressionStore>
    const defeatedDealers = Array.isArray(parsed.defeatedDealers)
      ? Array.from(
          new Set(
            parsed.defeatedDealers.filter(
              (d): d is string => d === 'valenti' || d === 'aurelius' || d === 'kain',
            ),
          ),
        )
      : []
    const dailyCompletedDates = Array.isArray(parsed.dailyCompletedDates)
      ? Array.from(
          new Set(
            parsed.dailyCompletedDates
              .filter((s): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s))
              .slice(-60),
          ),
        )
      : []
    return {
      chips: clampInt(parsed.chips, 0, 999_999, 120),
      totalWins: clampInt(parsed.totalWins, 0, 999_999, 0),
      currentStreak: clampInt(parsed.currentStreak, 0, 99_999, 0),
      bestStreak: clampInt(parsed.bestStreak, 0, 99_999, 0),
      defeatedDealers,
      dailyCompletedDates,
      adFreeOwned: parsed.adFreeOwned === true,
      proPassOwned: parsed.proPassOwned === true,
      relicPacksPurchased: clampInt(parsed.relicPacksPurchased, 0, 99_999, 0),
    }
  } catch {
    return defaultProgression()
  }
}

export function saveProgression(store: ProgressionStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Ignore storage quota/sandbox errors
  }
}

export function getDailyDateKey(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getDailyChallengeSeed(dateKey: string = getDailyDateKey()): number {
  let hash = 2166136261
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return Math.abs(hash | 0) % 1_000_000 + 100_000
}

export function recordMatchOutcome(
  store: ProgressionStore,
  won: boolean,
  dealerId: string,
  options?: { readonly isDaily?: boolean; readonly noTrapsTriggered?: boolean; readonly turnsUsed?: number },
): { readonly next: ProgressionStore; readonly chipsEarned: number } {
  if (!won) {
    return {
      next: {
        ...store,
        currentStreak: 0,
      },
      chipsEarned: 10, // Small participation reward
    }
  }

  let reward = 35
  if (options?.noTrapsTriggered) reward += 20
  if (options?.turnsUsed !== undefined && options.turnsUsed <= 4) reward += 25
  if (options?.isDaily) reward += 60
  if (store.proPassOwned) reward = Math.round(reward * 1.5)

  const newStreak = store.currentStreak + 1
  const defeatedDealers = store.defeatedDealers.includes(dealerId)
    ? store.defeatedDealers
    : [...store.defeatedDealers, dealerId]
  const today = getDailyDateKey()
  const dailyCompletedDates =
    options?.isDaily && !store.dailyCompletedDates.includes(today)
      ? [...store.dailyCompletedDates, today].slice(-60)
      : store.dailyCompletedDates

  return {
    next: {
      ...store,
      chips: Math.min(999_999, store.chips + reward),
      totalWins: store.totalWins + 1,
      currentStreak: newStreak,
      bestStreak: Math.max(store.bestStreak, newStreak),
      defeatedDealers,
      dailyCompletedDates,
    },
    chipsEarned: reward,
  }
}

export interface ShopProduct {
  readonly id: 'ad_free' | 'pro_pass' | 'chip_pack_s' | 'chip_pack_l'
  readonly title: string
  readonly priceLabel: string
  readonly desc: string
  readonly badge: string
  readonly iosProductId: string
}

export const SHOP_PRODUCTS: readonly ShopProduct[] = [
  {
    id: 'ad_free',
    title: '広告完全非表示パック',
    priceLabel: '¥480',
    desc: '下部バナー広告を永久に非表示＋ボーナスチップ200枚',
    badge: '人気 No.1',
    iosProductId: 'com.codegambit.app.adfree',
  },
  {
    id: 'pro_pass',
    title: 'グランドマスター・パス',
    priceLabel: '¥980',
    desc: '広告非表示＋毎試合レリック無料枠2倍＋獲得チップ1.5倍＋チップ500枚',
    badge: 'お得',
    iosProductId: 'com.codegambit.app.propass',
  },
  {
    id: 'chip_pack_s',
    title: '秘術チップ 300枚',
    priceLabel: '¥160',
    desc: '真眼透視・時間逆行・罠看破の追加発動に使えるチップ',
    badge: 'ちょい足し',
    iosProductId: 'com.codegambit.app.chips300',
  },
  {
    id: 'chip_pack_l',
    title: '秘術チップ 1,200枚',
    priceLabel: '¥480',
    desc: '高難度や連勝チャレンジを全力サポートする大容量パック',
    badge: '25%増量',
    iosProductId: 'com.codegambit.app.chips1200',
  },
]
