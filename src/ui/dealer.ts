import type { GameState } from '../core/index.ts'

export type DealerMood =
  | 'calm'
  | 'smug'
  | 'intrigued'
  | 'nervous'
  | 'panic'
  | 'defeated'

export interface DealerReaction {
  readonly mood: DealerMood
  readonly moodLabel: string
  readonly tension: 0 | 1 | 2 | 3
  readonly sweatLevel: 0 | 1 | 2
  readonly shake: boolean
  readonly line: string
  readonly imageSrc: string
}

export const DEALER_MOODS: readonly DealerMood[] = [
  'calm',
  'smug',
  'intrigued',
  'nervous',
  'panic',
  'defeated',
]

const MOOD_LABELS: Readonly<Record<DealerMood, string>> = {
  calm: '平静',
  smug: '余裕',
  intrigued: '思案',
  nervous: '動揺',
  panic: '焦燥',
  defeated: '敗北',
}

const BREAKER_LINES: Readonly<Record<DealerMood, readonly string[]>> = {
  calm: [
    'さあ、卓の上のチップを賭けた読み合いを始めようじゃないか。',
    '手は急がん。じっくりと考えて置きたまえ。',
    'まだ夜は始まったばかりだ。いい手を見せてもらおう。',
  ],
  smug: [
    'おっと、そこは仕掛けの上だ……手痛い代償になったな。',
    'ふっ、罠に誘い込まれたようだね。落ち着くことだ。',
    'チップがずいぶん減ってきたな。そろそろ限界が見えたか？',
    'いい表情だ。だが卓は嘘をつかんよ。',
  ],
  intrigued: [
    'ほう……悪くない嗅覚だ。少しだけ面白くなってきた。',
    'なるほど、そう絞ってきたか。次の手を拝見しよう。',
    '静かな打ち手だな……だが核心はまだ遠い。',
  ],
  nervous: [
    '……ちっ、偶然か？ いや、狙って置いたのか……？',
    'まだだ、まだ確定したわけじゃない……！',
    'その手筋……どこまで見えているんだ、あんたは。',
  ],
  panic: [
    'なっ……馬鹿な！ あと一歩だとでも言うのか……！？',
    '汗が止まらん……いや、ブラフだ、ブラフに決まっている！',
    'や、やめろ……その組み合わせだけは見抜かれているのか……！？',
  ],
  defeated: [
    'ば、馬鹿な……私の完璧な配列と罠を、すべて読み切ったと……！',
    '……降参だ。あんたの度胸と眼力、完敗だよ。',
    'そんなはずは……グラスの水が……こぼれてしまう……！',
  ],
}

const BREAKER_TRAP_LINES: readonly string[] = [
  'おっと、そこは仕掛けの上だ……手痛い代償になったな。',
  'ふっ、罠に誘い込まれたようだね。落ち着くことだ。',
  '焦って置いたな？ 卓の下の仕掛けは容赦しないぞ。',
]

const BREAKER_LOW_CHIP_LINES: readonly string[] = [
  'チップがずいぶん減ってきたな。そろそろ限界が見えたか？',
  'いい表情だ。だが残りのチップはもう少ないぞ。',
]

const MAKER_SETUP_LINES: readonly string[] = [
  'いいだろう、今度は私が解読する番だ。好きなだけ罠を仕込むがいい。',
  'さあ出題したまえ。どんな仕掛けがあろうと必ず暴いてみせる。',
]

const MAKER_PLAY_LINES: Readonly<Record<DealerMood, readonly string[]>> = {
  calm: [
    'では、この一手から様子を見させてもらおう。',
    '静かな盤面だな……じっくり追い詰めさせてもらう。',
  ],
  smug: [
    'ふっ、もう選択肢は手のひらの上だ。観念することだね。',
    '見えたぞ……あんたの秘密コード、完全に裸同然だ。',
    '鮮やかな幕引きだ。私の勝利とさせてもらおう。',
  ],
  intrigued: [
    'ほう、なかなか凝った配列にしてきたな……。',
    'なるほど、面白い出し方だ。少しずつ剥いでいくとしよう。',
  ],
  nervous: [
    'くっ……ここに罠を仕込んでいたのか！ 読みが狂った……！',
    'まずいな……残りのチップが削られていく。',
  ],
  panic: [
    'なっ……また罠か！ このままでは手番が足りなくなる……！',
    'ちくしょう、完全に掌の上で転がされているのか……！？',
  ],
  defeated: [
    '……見事だ。あんたの罠と度胸に、完全に一杯食わされたよ。',
    '手番が尽きたか……いい勝負だった。今日は私の負けだ。',
  ],
}

function pickLine(lines: readonly string[], seedKey: number): string {
  const idx = Math.abs(Math.trunc(seedKey)) % lines.length
  return lines[idx] ?? lines[0]
}

function buildReaction(
  mood: DealerMood,
  tension: 0 | 1 | 2 | 3,
  line: string,
  moodLabelOverride?: string,
): DealerReaction {
  const sweatLevel: 0 | 1 | 2 =
    mood === 'panic' || mood === 'defeated'
      ? 2
      : mood === 'nervous'
        ? 1
        : 0
  return {
    mood,
    moodLabel: moodLabelOverride ?? MOOD_LABELS[mood],
    tension,
    sweatLevel,
    shake: mood === 'panic',
    line,
    imageSrc: `./assets/dealer/${mood}.webp`,
  }
}

export function evaluateDealerReaction(state: GameState): DealerReaction {
  const seedKey =
    state.seed + state.history.length * 17 + state.attemptsUsed * 31
  const remainingAttempts = Math.max(0, state.config.maxAttempts - state.attemptsUsed)
  const lastEntry =
    state.history.length > 0 ? state.history[state.history.length - 1] : null
  const remainingCandidates = state.candidateStats.exact
    ? state.candidateStats.remaining
    : null

  // --- Maker mode (player defends, Valenti challenges) ---
  if (state.role === 'maker') {
    if (state.phase === 'setup') {
      return buildReaction(
        'calm',
        0,
        pickLine(MAKER_SETUP_LINES, state.seed + state.setupTraps.length * 7),
        '待機',
      )
    }

    if (state.status === 'won') {
      // Player successfully defended -> Valenti defeated
      return buildReaction(
        'defeated',
        3,
        pickLine(MAKER_PLAY_LINES.defeated, seedKey),
        '撃退',
      )
    }

    if (state.status === 'lost') {
      // AI cracked player's code -> Valenti smug victory
      return buildReaction(
        'smug',
        1,
        pickLine(MAKER_PLAY_LINES.smug, seedKey),
        '解読成功',
      )
    }

    if (state.history.length === 0) {
      return buildReaction('calm', 0, pickLine(MAKER_PLAY_LINES.calm, seedKey))
    }

    const hitTrap = state.lastTriggeredTraps.length > 0
    if (hitTrap && remainingAttempts <= 3) {
      return buildReaction('panic', 3, pickLine(MAKER_PLAY_LINES.panic, seedKey))
    }
    if (remainingAttempts <= 2) {
      return buildReaction('panic', 3, pickLine(MAKER_PLAY_LINES.panic, seedKey))
    }
    if (hitTrap) {
      return buildReaction('nervous', 2, pickLine(MAKER_PLAY_LINES.nervous, seedKey))
    }
    if (
      (remainingCandidates !== null && remainingCandidates <= 8) ||
      (lastEntry && lastEntry.feedback.hits >= state.config.codeLength - 1)
    ) {
      return buildReaction('smug', 1, pickLine(MAKER_PLAY_LINES.smug, seedKey))
    }
    return buildReaction(
      'intrigued',
      1,
      pickLine(MAKER_PLAY_LINES.intrigued, seedKey),
    )
  }

  // --- Breaker mode (Valenti defends his code & traps) ---
  if (state.status === 'won') {
    return buildReaction('defeated', 3, pickLine(BREAKER_LINES.defeated, seedKey))
  }

  if (state.status === 'lost') {
    return buildReaction(
      'smug',
      0,
      'ふっ……残念だったな。この勝負、チップも秘密も私のものだ。',
      '勝ち誇り',
    )
  }

  if (state.history.length === 0) {
    return buildReaction('calm', 0, pickLine(BREAKER_LINES.calm, seedKey))
  }

  const triggeredTrapNow = state.lastTriggeredTraps.length > 0
  const lastHits = lastEntry?.feedback.hits ?? 0
  const lastBlows = lastEntry?.feedback.blows ?? 0
  const hitVisible = lastEntry?.feedbackVisibility === 'normal'

  const nearSolve =
    (hitVisible && lastHits >= state.config.codeLength - 1) ||
    (remainingCandidates !== null && remainingCandidates <= 5)

  if (nearSolve) {
    return buildReaction('panic', 3, pickLine(BREAKER_LINES.panic, seedKey))
  }

  if (triggeredTrapNow) {
    return buildReaction('smug', 1, pickLine(BREAKER_TRAP_LINES, seedKey))
  }

  const sweating =
    (hitVisible && lastHits >= Math.max(2, state.config.codeLength - 2)) ||
    (remainingCandidates !== null && remainingCandidates <= 25)

  if (sweating) {
    return buildReaction('nervous', 2, pickLine(BREAKER_LINES.nervous, seedKey))
  }

  if (remainingAttempts <= 2) {
    return buildReaction('smug', 1, pickLine(BREAKER_LOW_CHIP_LINES, seedKey))
  }

  if (hitVisible && (lastHits >= 1 || lastBlows >= 2)) {
    return buildReaction('intrigued', 1, pickLine(BREAKER_LINES.intrigued, seedKey))
  }

  return buildReaction('calm', 0, pickLine(BREAKER_LINES.calm, seedKey))
}
