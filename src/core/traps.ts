import type { Code, ColorId, GameConfig } from './types.ts'

export type TrapType = 'extra_cost' | 'blackout' | 'blur_total' | 'lock_color'

export type FeedbackVisibility = 'normal' | 'blur_total' | 'blackout'

export interface TrapDefinition {
  readonly type: TrapType
  readonly label: string
  readonly badge: string
  readonly shortDesc: string
}

export interface TrapCard {
  readonly id: string
  readonly type: TrapType
  readonly slotIndex: number
  readonly colorId: ColorId
  readonly triggered: boolean
  readonly triggeredTurn: number | null
}

export interface TriggeredTrapEvent {
  readonly trapId: string
  readonly type: TrapType
  readonly slotIndex: number
  readonly colorId: ColorId
  readonly effectSummary: string
}

export interface TrapResolutionResult {
  readonly updatedTraps: readonly TrapCard[]
  readonly triggeredEvents: readonly TriggeredTrapEvent[]
  readonly extraCost: number
  readonly feedbackVisibility: FeedbackVisibility
  readonly nextLockedColors: readonly ColorId[]
  readonly excludedCells: ReadonlyArray<{ readonly slotIndex: number; readonly colorId: ColorId }>
}

export const TRAP_TYPES: readonly TrapType[] = [
  'extra_cost',
  'blackout',
  'blur_total',
  'lock_color',
]

export const TRAP_CATALOG: Readonly<Record<TrapType, TrapDefinition>> = {
  extra_cost: {
    type: 'extra_cost',
    label: 'タイムボム',
    badge: '💣',
    shortDesc: '残り手番を追加で1消費',
  },
  blackout: {
    type: 'blackout',
    label: 'ジャミング',
    badge: '🌫️',
    shortDesc: 'この手のHit/Blow判定を遮断(?H ?B)',
  },
  blur_total: {
    type: 'blur_total',
    label: 'スモーク',
    badge: '💨',
    shortDesc: 'Hit+Blowの合計数のみ表示',
  },
  lock_color: {
    type: 'lock_color',
    label: '色封印',
    badge: '🔒',
    shortDesc: '踏んだ色を次の1ターン使用禁止',
  },
}

export function canApplyColorLock(config: GameConfig, existingLockedCount: number): boolean {
  const remainingColors = config.colorCount - (existingLockedCount + 1)
  if (config.allowDuplicates) {
    return remainingColors >= 1
  }
  return remainingColors >= config.codeLength
}

export function validateTrapPlacement(
  secret: readonly (ColorId | null)[],
  existingTraps: readonly TrapCard[],
  candidate: { readonly type: TrapType; readonly slotIndex: number; readonly colorId: ColorId },
  config: GameConfig,
): { valid: boolean; reason?: string } {
  if (config.trapCount <= 0) {
    return { valid: false, reason: '現在のルールではトラップ枠が0枚です（設定から変更できます）' }
  }

  if (existingTraps.length >= config.trapCount) {
    return { valid: false, reason: `トラップは最大${config.trapCount}枚までです` }
  }

  if (!TRAP_TYPES.includes(candidate.type)) {
    return { valid: false, reason: '不明なトラップ種類です' }
  }

  if (
    !Number.isInteger(candidate.slotIndex) ||
    candidate.slotIndex < 0 ||
    candidate.slotIndex >= config.codeLength
  ) {
    return { valid: false, reason: '配置桁が範囲外です' }
  }

  if (
    !Number.isInteger(candidate.colorId) ||
    candidate.colorId < 0 ||
    candidate.colorId >= config.colorCount
  ) {
    return { valid: false, reason: '配置色が範囲外です' }
  }

  const answerColor = secret[candidate.slotIndex]
  if (answerColor === null || answerColor === undefined) {
    return { valid: false, reason: '先にその桁の秘密コードを設定してください' }
  }

  if (candidate.colorId === answerColor) {
    return { valid: false, reason: '正解と同じ色にはトラップを置けません' }
  }

  const duplicateCell = existingTraps.some(
    (t) => t.slotIndex === candidate.slotIndex && t.colorId === candidate.colorId,
  )
  if (duplicateCell) {
    return { valid: false, reason: '同じ桁・色の組み合わせには既にトラップがあります' }
  }

  if (candidate.type === 'lock_color' && !canApplyColorLock(config, 0)) {
    return {
      valid: false,
      reason: 'この桁数・色数（重複なし）では色封印で手詰まりになるため配置できません',
    }
  }

  return { valid: true }
}

export function generateCpuTraps(
  secret: Code,
  config: GameConfig,
  rng: () => number,
  idPrefix = 'cpu-trap',
): TrapCard[] {
  if (config.trapCount <= 0) return []

  const candidates: Array<{ slotIndex: number; colorId: ColorId }> = []
  for (let slotIndex = 0; slotIndex < config.codeLength; slotIndex++) {
    for (let colorId = 0; colorId < config.colorCount; colorId++) {
      if (colorId !== secret[slotIndex]) {
        candidates.push({ slotIndex, colorId })
      }
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = candidates[i]
    candidates[i] = candidates[j]
    candidates[j] = tmp
  }

  const allowedTypes = canApplyColorLock(config, 0)
    ? [...TRAP_TYPES]
    : TRAP_TYPES.filter((t) => t !== 'lock_color')

  for (let i = allowedTypes.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = allowedTypes[i]
    allowedTypes[i] = allowedTypes[j]
    allowedTypes[j] = tmp
  }

  const count = Math.min(config.trapCount, candidates.length)
  const traps: TrapCard[] = []
  for (let i = 0; i < count; i++) {
    const cell = candidates[i]
    const type = allowedTypes[i % allowedTypes.length]
    traps.push({
      id: `${idPrefix}-${i + 1}`,
      type,
      slotIndex: cell.slotIndex,
      colorId: cell.colorId,
      triggered: false,
      triggeredTurn: null,
    })
  }
  return traps
}

export function resolveTrapsForGuess(
  traps: readonly TrapCard[],
  guess: Code,
  turn: number,
  config: GameConfig,
): TrapResolutionResult {
  const updatedTraps: TrapCard[] = []
  const triggeredEvents: TriggeredTrapEvent[] = []
  const nextLockedColors: ColorId[] = []
  const excludedCells: Array<{ slotIndex: number; colorId: ColorId }> = []

  let extraCost = 0
  let feedbackVisibility: FeedbackVisibility = 'normal'

  for (const trap of traps) {
    if (!trap.triggered && guess[trap.slotIndex] === trap.colorId) {
      const def = TRAP_CATALOG[trap.type]
      let effectSummary = `${trap.slotIndex + 1}桁目[色${trap.colorId + 1}] ${def.badge}${def.label}発動`

      if (trap.type === 'extra_cost') {
        extraCost += 1
        effectSummary = `${trap.slotIndex + 1}桁目[色${trap.colorId + 1}] 💣タイムボム発動（消費手番+1）`
      } else if (trap.type === 'blackout') {
        feedbackVisibility = 'blackout'
        effectSummary = `${trap.slotIndex + 1}桁目[色${trap.colorId + 1}] 🌫️ジャミング発動（判定遮断）`
      } else if (trap.type === 'blur_total') {
        if (feedbackVisibility !== 'blackout') {
          feedbackVisibility = 'blur_total'
        }
        effectSummary = `${trap.slotIndex + 1}桁目[色${trap.colorId + 1}] 💨スモーク発動（合計数のみ表示）`
      } else if (trap.type === 'lock_color') {
        if (nextLockedColors.includes(trap.colorId)) {
          effectSummary = `${trap.slotIndex + 1}桁目[色${trap.colorId + 1}] 🔒色封印発動（重複封印）`
        } else if (canApplyColorLock(config, nextLockedColors.length)) {
          nextLockedColors.push(trap.colorId)
          effectSummary = `${trap.slotIndex + 1}桁目[色${trap.colorId + 1}] 🔒色封印発動（色${trap.colorId + 1}を次ターン禁止）`
        } else {
          effectSummary = `${trap.slotIndex + 1}桁目[色${trap.colorId + 1}] 🔒色封印発動（手詰まり回避のため見送り）`
        }
      }

      updatedTraps.push({
        ...trap,
        triggered: true,
        triggeredTurn: turn,
      })
      triggeredEvents.push({
        trapId: trap.id,
        type: trap.type,
        slotIndex: trap.slotIndex,
        colorId: trap.colorId,
        effectSummary,
      })
      excludedCells.push({
        slotIndex: trap.slotIndex,
        colorId: trap.colorId,
      })
    } else {
      updatedTraps.push(trap)
    }
  }

  return {
    updatedTraps,
    triggeredEvents,
    extraCost,
    feedbackVisibility,
    nextLockedColors,
    excludedCells,
  }
}
