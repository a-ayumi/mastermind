import type { GameState } from '../core/index.ts'
import type { StagePaletteId } from './jojoPalettes.ts'

export type DealerMood =
  | 'calm'
  | 'smug'
  | 'glare'
  | 'nervous'
  | 'panic'
  | 'sweat_freeze'
  | 'unhinged'
  | 'meltdown'
  | 'breakdown'
  | 'soul_drain'
  | 'utter_defeat'

export interface DealerReaction {
  readonly mood: DealerMood
  readonly moodLabel: string
  readonly tension: 0 | 1 | 2 | 3
  readonly sweatLevel: 0 | 1 | 2
  readonly shake: boolean
  readonly speedlines: boolean
  readonly tremble: 0 | 1 | 2
  readonly autoPalette: StagePaletteId
  readonly defeatCutIn?: readonly DealerMood[]
  readonly line: string
  readonly imageSrc: string
}

export const DEALER_MOODS: readonly DealerMood[] = [
  'calm',
  'smug',
  'glare',
  'nervous',
  'panic',
  'sweat_freeze',
  'unhinged',
  'meltdown',
  'breakdown',
  'soul_drain',
  'utter_defeat',
]

export const MOOD_LABELS: Readonly<Record<DealerMood, string>> = {
  calm: '余裕・不敵',
  smug: '嘲笑・ニヤリ',
  glare: '睨み・威圧',
  nervous: '焦り・冷汗',
  panic: '激昂・大汗',
  sweat_freeze: '絶句・凍り',
  unhinged: '錯乱・血走',
  meltdown: '鼻水・錯乱',
  breakdown: '崩壊・絶叫',
  soul_drain: '魂抜け・真白',
  utter_defeat: '完全敗北・白髪',
}

export const PREVIEW_LINES: Readonly<Record<DealerMood, string>> = {
  calm: 'さあ……その次の一手、見極めさせてもらおうか。',
  smug: 'ククク……読めていたぞ！ その色を選ぶことくらいなッ！',
  glare: '……ほう。俺を本気にさせたつもりか？',
  nervous: 'なっ……馬鹿な！ なぜその位置が分かった……！？',
  panic: 'グッ……汗が止まらん……！ まだだ、まだ終わらんッ！！',
  sweat_freeze: '……そ、そんな……まさか俺のブラフを……！',
  unhinged: 'アハッ、ハハハ……嘘だッ！ 偶然に決まってるゥゥッ！！',
  meltdown: 'ひぃッ……な、涙も鼻水も止まらねぇ……や、やめろォォォッ！！',
  breakdown: 'ア……アアァァッ！！ そ、そんなはずはァァァッ！！',
  soul_drain: '…………ッ！！（髪も顔も真っ白に……魂が、抜けていく……）',
  utter_defeat: '……お、俺の……完敗だ……。真っ白に燃え尽きた……。',
}

const BREAKER_LINES: Readonly<Record<DealerMood, readonly string[]>> = {
  calm: [
    'さあ……荒廃したカイロの卓で、賭けを始めようじゃないか。',
    '手は急がん。好きなメダルを選びたまえ。',
    'まだ勝負は始まったばかりだ。いい手を見せてもらおう。',
  ],
  smug: [
    'ククク……罠に誘い込まれたな！ その手は読めていたぞッ！',
    'おっと、そこは仕掛けの上だ……手痛い代償になったな。',
    'いい表情だ。だが卓上のメダルは嘘をつかんよ。',
  ],
  glare: [
    '……ほう。俺を本気にさせたつもりか？',
    'なるほど、そう絞ってきたか……少しだけ見せてやろう。',
    '静かな打ち手だな……だが、まだ俺の懐には届かん。',
  ],
  nervous: [
    'なっ……馬鹿な！ 偶然か、それとも狙って置いたのか……！？',
    'まだだ、まだ確定したわけじゃない……！',
    'ちっ……どこまで見えているんだ、あんたは。',
  ],
  panic: [
    'グッ……汗が止まらん……！ いや、ブラフに決まっているッ！',
    'や、やめろ……あと一歩だとでも言うのか……！？',
    'なぜそこまで絞り込める……！ まだ終わらんッ！！',
  ],
  sweat_freeze: [
    '……そ、そんな……まさか、本当に分かっているというのか……！？',
    'コ……コップの水が……震えて……言葉が、出ない……！',
  ],
  unhinged: [
    '嘘だッ！ 偶然だッ！ 俺が読み負けるはずがないィィッ！！',
    '次で外れるッ！ 絶対に外れるッ！ 外れろォォッ！！',
  ],
  meltdown: [
    'ひぃぃッ……な、涙も鼻水も止まらねぇ……や、やめろォォォッ！！',
    'む、無理だッ！ 俺の頭が沸騰するッ！ もう置く色が見えねぇェェッ！！',
  ],
  breakdown: [
    'ア……アアァァッ！！ そ、そんなはずはァァァッ！！',
    'バ、バカな……俺の完璧な配列が……ッ！！',
  ],
  soul_drain: [
    '…………ッ！！（髪も顔も真っ白に……魂が、抜けていく……）',
  ],
  utter_defeat: [
    '……降参だ。真っ白に……燃え尽きた……。',
    '……完敗だよ。あんたの度胸と眼力、本物だ……。',
    'メダルも秘密も……もう何も、残っていない……。',
  ],
}

const BREAKER_LOW_CHIP_LINES: readonly string[] = [
  'ククク……残りのメダルはもう僅かだぞ。限界が見えたか？',
  'そろそろ詰めだな。震える手で置いてみるがいい。',
]

const MAKER_SETUP_LINES: readonly string[] = [
  'いいだろう、今度は俺が解読する番だ。好きなだけ罠を仕込むがいい。',
  'さあ出題したまえ。どんな仕掛けがあろうと暴いてみせる。',
]

const MAKER_PLAY_LINES: Readonly<Record<DealerMood, readonly string[]>> = {
  calm: [
    'では、この一手から様子を見させてもらおう。',
    '静かな盤面だな……じっくり追い詰めさせてもらう。',
  ],
  smug: [
    'ククク……もう選択肢は手のひらの上だ。観念することだね。',
    '見えたぞ……あんたの秘密コード、完全に裸同然だッ！',
    '鮮やかな幕引きだ。俺の勝利とさせてもらおう。',
  ],
  glare: [
    '……ほう。なかなか凝った配列にしてきたな。',
    'いいだろう、本気で剥ぎ取ってやろうか。',
  ],
  nervous: [
    'くっ……ここに罠を仕込んでいたのか！ 読みが狂った……！',
    'まずいな……残りのメダルが削られていく。',
  ],
  panic: [
    'なっ……また罠か！ このままでは手番が足りなくなる……！',
    'グッ……完全に掌の上で転がされているのか……！？',
  ],
  sweat_freeze: [
    '……手番が……もうこれしか残っていないだと……！？',
  ],
  unhinged: [
    'まだだッ！ 残り僅かでも俺の直感は狂っていないィィッ！！',
  ],
  meltdown: [
    'な、なんだこの罠はァァッ！ 鼻水も冷汗も止まらねぇェェッ！！',
  ],
  breakdown: [
    'アアァァッ！！ 読み違えたのかァァァッ！！',
  ],
  soul_drain: [
    '…………ッ！！（髪も顔も真っ白に……手番が、尽きた……）',
  ],
  utter_defeat: [
    '……見事だ。真っ白に燃え尽きた……完全に一杯食わされたよ……。',
    '……手番が尽きたか。今日は……俺の完敗だ……。',
  ],
}

function pickLine(lines: readonly string[], seedKey: number): string {
  const idx = Math.abs(Math.trunc(seedKey)) % lines.length
  return lines[idx] ?? lines[0]!
}

function buildReaction(
  mood: DealerMood,
  tension: 0 | 1 | 2 | 3,
  autoPalette: StagePaletteId,
  line: string,
  options?: {
    moodLabelOverride?: string
    defeatCutIn?: readonly DealerMood[]
  },
): DealerReaction {
  const sweatLevel: 0 | 1 | 2 =
    mood === 'nervous'
      ? 1
      : mood === 'panic' ||
          mood === 'sweat_freeze' ||
          mood === 'unhinged' ||
          mood === 'meltdown' ||
          mood === 'breakdown' ||
          mood === 'soul_drain' ||
          mood === 'utter_defeat'
        ? 2
        : 0

  const speedlines =
    mood === 'glare' ||
    mood === 'panic' ||
    mood === 'unhinged' ||
    mood === 'meltdown' ||
    mood === 'breakdown' ||
    mood === 'soul_drain'

  const tremble: 0 | 1 | 2 =
    mood === 'unhinged' || mood === 'meltdown' || mood === 'breakdown'
      ? 2
      : mood === 'panic' || mood === 'sweat_freeze'
        ? 1
        : 0

  return {
    mood,
    moodLabel: options?.moodLabelOverride ?? MOOD_LABELS[mood],
    tension,
    sweatLevel,
    shake: tremble > 0,
    speedlines,
    tremble,
    autoPalette,
    defeatCutIn: options?.defeatCutIn,
    line,
    imageSrc: `./assets/stage/valenti_${mood}.png`,
  }
}

export function buildPreviewReaction(mood: DealerMood, paletteId: StagePaletteId): DealerReaction {
  const tension: 0 | 1 | 2 | 3 =
    mood === 'calm' || mood === 'smug'
      ? 0
      : mood === 'glare'
        ? 1
        : mood === 'nervous'
          ? 2
          : 3
  return buildReaction(mood, tension, paletteId, PREVIEW_LINES[mood])
}

export function evaluateDealerReaction(state: GameState): DealerReaction {
  const seedKey =
    state.seed + state.history.length * 17 + state.attemptsUsed * 31
  const remainingAttempts = Math.max(0, state.config.maxAttempts - state.attemptsUsed)
  const lastEntry =
    state.history.length > 0 ? state.history[state.history.length - 1]! : null
  const remainingCandidates = state.candidateStats.exact
    ? state.candidateStats.remaining
    : null

  // --- Maker mode (player defends, Valenti attacks) ---
  if (state.role === 'maker') {
    if (state.phase === 'setup') {
      return buildReaction(
        'calm',
        0,
        'A',
        pickLine(MAKER_SETUP_LINES, state.seed + state.setupTraps.length * 7),
        { moodLabelOverride: '出題待機' },
      )
    }

    if (state.status === 'won') {
      return buildReaction(
        'utter_defeat',
        3,
        'J6',
        pickLine(MAKER_PLAY_LINES.utter_defeat, seedKey),
        {
          moodLabelOverride: '撃退・完敗',
          defeatCutIn: ['meltdown', 'soul_drain', 'utter_defeat'],
        },
      )
    }

    if (state.status === 'lost') {
      return buildReaction(
        'smug',
        1,
        'J1',
        pickLine(MAKER_PLAY_LINES.smug, seedKey),
        { moodLabelOverride: '解読成功' },
      )
    }

    if (state.history.length === 0) {
      return buildReaction('calm', 0, 'A', pickLine(MAKER_PLAY_LINES.calm, seedKey))
    }

    const hitTrap = state.lastTriggeredTraps.length > 0
    if (remainingAttempts <= 1 && hitTrap) {
      return buildReaction('meltdown', 3, 'J3', pickLine(MAKER_PLAY_LINES.meltdown, seedKey))
    }
    if (remainingAttempts <= 1) {
      return buildReaction('unhinged', 3, 'J3', pickLine(MAKER_PLAY_LINES.unhinged, seedKey))
    }
    if (hitTrap && remainingAttempts <= 3) {
      return buildReaction('panic', 3, 'J3', pickLine(MAKER_PLAY_LINES.panic, seedKey))
    }
    if (remainingAttempts <= 2) {
      return buildReaction('sweat_freeze', 3, 'J3', pickLine(MAKER_PLAY_LINES.sweat_freeze, seedKey))
    }
    if (hitTrap) {
      return buildReaction('nervous', 2, 'J2', pickLine(MAKER_PLAY_LINES.nervous, seedKey))
    }
    if (
      (remainingCandidates !== null && remainingCandidates <= 8) ||
      (lastEntry && lastEntry.feedback.hits >= state.config.codeLength - 1)
    ) {
      return buildReaction('smug', 1, 'J1', pickLine(MAKER_PLAY_LINES.smug, seedKey))
    }
    return buildReaction('glare', 1, 'J5', pickLine(MAKER_PLAY_LINES.glare, seedKey))
  }

  // --- Breaker mode (Valenti defends his secret & traps) ---
  if (state.status === 'won') {
    return buildReaction(
      'utter_defeat',
      3,
      'J6',
      pickLine(BREAKER_LINES.utter_defeat, seedKey),
      {
        moodLabelOverride: '完全敗北',
        defeatCutIn: ['meltdown', 'soul_drain', 'utter_defeat'],
      },
    )
  }

  if (state.status === 'lost') {
    return buildReaction(
      'smug',
      0,
      'J1',
      'ククク……残念だったな。この勝負、メダルも秘密も俺のものだッ！',
      { moodLabelOverride: '勝ち誇り' },
    )
  }

  if (state.history.length === 0) {
    return buildReaction('calm', 0, 'A', pickLine(BREAKER_LINES.calm, seedKey))
  }

  const triggeredTrapNow = state.lastTriggeredTraps.length > 0
  const lastHits = lastEntry?.feedback.hits ?? 0
  const lastBlows = lastEntry?.feedback.blows ?? 0
  const hitVisible = lastEntry?.feedbackVisibility === 'normal'

  // Exact checkmate (1 candidate left) -> meltdown when cornered hard, else unhinged
  if (
    remainingCandidates === 1 &&
    ((hitVisible && lastHits >= state.config.codeLength - 1) || remainingAttempts >= 3)
  ) {
    return buildReaction('meltdown', 3, 'J3', pickLine(BREAKER_LINES.meltdown, seedKey))
  }
  if (remainingCandidates === 1) {
    return buildReaction('unhinged', 3, 'J3', pickLine(BREAKER_LINES.unhinged, seedKey))
  }

  // Paralyzed disbelief when cornered (2..4 candidates)
  if (remainingCandidates !== null && remainingCandidates <= 4) {
    return buildReaction('sweat_freeze', 3, 'J3', pickLine(BREAKER_LINES.sweat_freeze, seedKey))
  }

  // Near solve (3+ hits on 4-slot code)
  const nearSolve =
    (hitVisible && lastHits >= state.config.codeLength - 1) ||
    (remainingCandidates !== null && remainingCandidates <= 10)

  if (nearSolve) {
    return buildReaction('panic', 3, 'J3', pickLine(BREAKER_LINES.panic, seedKey))
  }

  if (triggeredTrapNow) {
    return buildReaction('smug', 1, 'J2', pickLine(BREAKER_LINES.smug, seedKey))
  }

  const sweating =
    (hitVisible && lastHits >= Math.max(2, state.config.codeLength - 2)) ||
    (remainingCandidates !== null && remainingCandidates <= 32)

  if (sweating) {
    return buildReaction('nervous', 2, 'J4', pickLine(BREAKER_LINES.nervous, seedKey))
  }

  if (remainingAttempts <= 2) {
    return buildReaction('smug', 1, 'J5', pickLine(BREAKER_LOW_CHIP_LINES, seedKey))
  }

  if (hitVisible && (lastHits >= 1 || lastBlows >= 2)) {
    return buildReaction('glare', 1, 'J5', pickLine(BREAKER_LINES.glare, seedKey))
  }

  return buildReaction('calm', 0, 'A', pickLine(BREAKER_LINES.calm, seedKey))
}
