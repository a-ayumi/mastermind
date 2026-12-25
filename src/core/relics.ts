import type { ColorId } from './types.ts'

export type RelicId = 'monocle' | 'pocket_watch' | 'compass' | 'scales'

export const RELIC_IDS: readonly RelicId[] = [
  'monocle',
  'pocket_watch',
  'compass',
  'scales',
]

export interface RelicDef {
  readonly id: RelicId
  readonly name: string
  readonly shortName: string
  readonly glyph: string
  readonly desc: string
  readonly chipCost: number
}

export const RELIC_CATALOG: Readonly<Record<RelicId, RelicDef>> = {
  monocle: {
    id: 'monocle',
    name: '真眼のモノクル',
    shortName: '真眼透視',
    glyph: '◎',
    desc: '未確定の1桁の正解の色を透視してセットする',
    chipCost: 40,
  },
  pocket_watch: {
    id: 'pocket_watch',
    name: '刻戻しの懐中時計',
    shortName: '時間逆行',
    glyph: '↺',
    desc: '直前の1手を消費なしで巻き戻し、そのターンの罠も無効化',
    chipCost: 35,
  },
  compass: {
    id: 'compass',
    name: '星読みの羅針盤',
    shortName: 'ハズレ消去',
    glyph: '✦',
    desc: '正解に含まれない色を最大2色特定し、盤面から除外マーク',
    chipCost: 30,
  },
  scales: {
    id: 'scales',
    name: '破邪の天秤',
    shortName: '罠看破+1',
    glyph: '⚖',
    desc: '未発動の罠札を1枚強制解除し、残り手数を+1回復する',
    chipCost: 45,
  },
}

/**
 * Deterministic board-game tactical die for KAIN's stage:
 * Rolls a lucky color (0..colorCount-1) each turn; including that color grants Trap Shield for the turn.
 */
export function rollKainTacticalDie(
  turnNumber: number,
  colorCount: number,
  matchSalt: number,
): ColorId {
  const safeCount = Math.max(1, colorCount)
  const hash = Math.abs((turnNumber * 2654435761 + matchSalt * 1597334677) | 0)
  return hash % safeCount
}
