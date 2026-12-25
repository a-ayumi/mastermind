import type { GameState, TriggeredTrapEvent } from '../core/index.ts'
import type { StagePaletteId } from './jojoPalettes.ts'

export type DealerId = 'valenti' | 'aurelius' | 'kain'

export const DEALER_IDS: readonly DealerId[] = ['valenti', 'aurelius', 'kain']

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

export interface DealerProfile {
  readonly id: DealerId
  readonly name: string
  readonly displayName: string
  readonly title: string
  readonly gimmickLabel: string
  readonly gimmickDesc: string
  readonly availableMoods: readonly DealerMood[]
}

export const DEALER_PROFILES: Readonly<Record<DealerId, DealerProfile>> = {
  valenti: {
    id: 'valenti',
    name: 'VALENTI',
    displayName: 'ヴァレンティ',
    title: '砂漠酒場の老獪ディーラー',
    gimmickLabel: '王道・罠心理戦',
    gimmickDesc: '標準トラップ2枚で読み合う正統派ルール',
    availableMoods: [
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
    ],
  },
  aurelius: {
    id: 'aurelius',
    name: 'AURELIUS',
    displayName: 'アウレリウス',
    title: '銀髪の幻想シアター主',
    gimmickLabel: 'VHS逆行・ノイズ戦',
    gimmickDesc: '偶数ターンに映像ノイズ妨害／刻戻しレリック+1回',
    availableMoods: ['calm', 'smug', 'glare', 'nervous', 'panic', 'utter_defeat'],
  },
  kain: {
    id: 'kain',
    name: 'KAIN',
    displayName: 'カイン',
    title: '昼下がりの策士ゲーマー',
    gimmickLabel: '戦術ダイス・ボドゲ戦',
    gimmickDesc: '毎ターン幸運ダイスが回り、指定色で罠無効やボーナス発生',
    availableMoods: ['calm', 'smug', 'utter_defeat'],
  },
}

export function isValidDealerId(v: unknown): v is DealerId {
  return v === 'valenti' || v === 'aurelius' || v === 'kain'
}

export function resolveDealerSpriteMood(dealerId: DealerId, mood: DealerMood): DealerMood {
  if (dealerId === 'valenti') return mood
  if (dealerId === 'kain') {
    switch (mood) {
      case 'calm':
      case 'glare':
        return 'calm'
      case 'smug':
        return 'smug'
      default:
        return 'utter_defeat'
    }
  }
  switch (mood) {
    case 'calm':
    case 'smug':
    case 'glare':
    case 'nervous':
    case 'panic':
    case 'utter_defeat':
      return mood
    case 'sweat_freeze':
      return 'nervous'
    case 'unhinged':
    case 'meltdown':
    case 'breakdown':
      return 'panic'
    case 'soul_drain':
      return 'utter_defeat'
  }
}

export function resolveDealerSpriteKey(dealerId: DealerId, mood: DealerMood): string {
  return `${dealerId}_${resolveDealerSpriteMood(dealerId, mood)}`
}

export function getDealerSpriteUrl(dealerId: DealerId, mood: DealerMood): string {
  return `./assets/stage/${resolveDealerSpriteKey(dealerId, mood)}.png`
}

export interface DealerReaction {
  readonly dealerId: DealerId
  readonly dealerName: string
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
  soul_drain: '真っ白・完全硬直',
  utter_defeat: '完全敗北・白髪',
}

interface DealerScript {
  readonly preview: Readonly<Record<DealerMood, string>>
  readonly breaker: Readonly<Record<DealerMood, readonly string[]>>
  readonly breakerLost: string
  readonly breakerLowChips: readonly string[]
  readonly breakerTelegraph: (partsText: string) => string
  readonly breakerTrapTrigger: (ev: TriggeredTrapEvent) => string
  readonly makerSetup: readonly string[]
  readonly makerPlay: Readonly<Record<DealerMood, readonly string[]>>
}

const VALENTI_SCRIPT: DealerScript = {
  preview: {
    calm: 'さあ……その次の一手、見極めさせてもらおうか。',
    smug: 'ククク……読めていたぞ！ その色を選ぶことくらいなッ！',
    glare: '……ほう。俺を本気にさせたつもりか？',
    nervous: 'なっ……馬鹿な！ なぜその位置が分かった……！？',
    panic: 'グッ……汗が止まらん……！ まだだ、まだ終わらんッ！！',
    sweat_freeze: '……そ、そんな……まさか俺のブラフを……！',
    unhinged: 'アハッ、ハハハ……嘘だッ！ 偶然に決まってるゥゥッ！！',
    meltdown: 'ひぃッ……な、涙も鼻水も止まらねぇ……や、やめろォォォッ！！',
    breakdown: 'ア……アアァァッ！！ そ、そんなはずはァァァッ！！',
    soul_drain: '…………ッ！！（顔も髪も真っ白に……気力が、抜けていく……）',
    utter_defeat: '……お、俺の……完敗だ……。真っ白に燃え尽きた……。',
  },
  breaker: {
    calm: [
      'さあ……砂漠の旧市街の卓で、心理戦を始めようじゃないか。',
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
    soul_drain: ['…………ッ！！（髪も顔も真っ白に……魂が、抜けていく……）'],
    utter_defeat: [
      '……降参だ。真っ白に……燃え尽きた……。',
      '……完敗だよ。あんたの度胸と眼力、本物だ……。',
      'メダルも秘密も……もう何も、残っていない……。',
    ],
  },
  breakerLost: 'ククク……残念だったな。この勝負、メダルも秘密も俺のものだッ！',
  breakerLowChips: [
    'ククク……残りのメダルはもう僅かだぞ。限界が見えたか？',
    'そろそろ詰めだな。震える手で置いてみるがいい。',
  ],
  breakerTelegraph: (partsText) =>
    `ククク……${partsText}にイカサマ札を伏せておいたぞ。避けるか、あえて踏むか……見ものだな。`,
  breakerTrapTrigger: (ev) => {
    const s = ev.slotIndex + 1
    const c = ev.colorId + 1
    if (ev.type === 'extra_cost') {
      return `ククク……踏んだなッ！ チップ強奪だ、1枚いただくぞ！（${s}桁に「${c}」は無いがな）`
    }
    if (ev.type === 'blackout') {
      return `ククク……目隠し札だッ！ この手の判定は見せてやらん！（${s}桁に「${c}」は無しだ）`
    }
    return `ククク……色縛りだッ！ 次の1手、「${c}」のメダルは封印させてもらうぞ！`
  },
  makerSetup: [
    'いいだろう、今度は俺が解読する番だ。好きなだけ罠を仕込むがいい。',
    'さあ出題したまえ。どんな仕掛けがあろうと暴いてみせる。',
  ],
  makerPlay: {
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
    sweat_freeze: ['……手番が……もうこれしか残っていないだと……！？'],
    unhinged: ['まだだッ！ 残り僅かでも俺の直感は狂っていないィィッ！！'],
    meltdown: ['な、なんだこの罠はァァッ！ 鼻水も冷汗も止まらねぇェェッ！！'],
    breakdown: ['アアァァッ！！ 読み違えたのかァァァッ！！'],
    soul_drain: ['…………ッ！！（髪も顔も真っ白に……手番が、尽きた……）'],
    utter_defeat: [
      '……見事だ。真っ白に燃え尽きた……完全に一杯食わされたよ……。',
      '……手番が尽きたか。今日は……俺の完敗だ……。',
    ],
  },
}

const AURELIUS_SCRIPT: DealerScript = {
  preview: {
    calm: 'フフフ……ボーイ？ あなたの手の内は、もう私の瞳に映っていますよ。',
    smug: 'オーッホッホ！ 素晴らしい！ 私の筋書きどおりの一手です！',
    glare: '……おや？ 少しばかり無粋な真似をしてくれますね。',
    nervous: 'なっ……あり得ません！ なぜ私の思考を読んだのですか……！？',
    panic: 'バ、バカなッ！ 私の完璧な幻想劇が崩れるなど……許しませんよォォッ！！',
    sweat_freeze: 'そ、そんな……私の予見が……外れたとでも……！？',
    unhinged: 'ウソですッ！ 偶然の悪戯に決まっていますッ！ 認めませんよォォッ！！',
    meltdown: 'や、やめてくださいッ！ 私の優雅な盤面がメチャクチャですゥゥッ！！',
    breakdown: 'アァァッ！！ あり得ない、あり得ませんわァァッ！！',
    soul_drain: '……ま、まさか……私が、完全に読み負けるとは……。',
    utter_defeat: '……お見事、ですわ……ボーイ。私の幻想は……砕け散りました……。',
  },
  breaker: {
    calm: [
      'ようこそ、私の幻想賭卓へ。さあ、美しい一手を見せてくださいな。',
      'フフフ……ボーイ？ どのメダルを迷っているか、手に取るように分かりますよ。',
      '慌てずにどうぞ。時間はたっぷりと差し上げますわ。',
    ],
    smug: [
      'オーッホッホ！ 見事に罠へ飛び込みましたね、実にお見事です！',
      'フフフ……読めていましたよ。あなたはその色を選ばずにはいられない。',
      '美しいほど素直な思考ですね……こちらとしては退屈なくらいですわ。',
    ],
    glare: [
      '……ほう。私の想像より少しだけ鋭い目をお持ちのようですね。',
      'なるほど……優雅とは言い難いですが、悪くない絞り込みです。',
      'おや、少し本気を出さないと失礼になりそうですね……。',
    ],
    nervous: [
      'なっ……馬鹿な！ なぜその位置を見抜いたのですか……！？',
      'チッ……偶然でしょう、ええ、そうに決まっていますわ……！',
      'まずいですね……少しばかり冷や汗が出てきましたよ。',
    ],
    panic: [
      'バ、バカなッ！ 私の完璧な配列がそこまで暴かれるなど……ッ！！',
      'や、やめてください！ あと一歩で届くなど、絶対に許しませんよォォッ！！',
      'な、なぜ読めるのですか！？ 思考を読んでいるのは私のほうなのにッ！！',
    ],
    sweat_freeze: [
      'そ、そんな……候補がもう数通りしか……あり得ません……！',
      'ま、まさか本当に見えているとでも言うのですか……！？',
    ],
    unhinged: [
      'ウソですッ！ 偶然ですッ！ 次は必ず外れますわァァッ！！',
      '私をコケにする気ですかッ！？ あり得ない、あり得ませんッ！！',
    ],
    meltdown: [
      'や、やめてくださいッ！ 私の美学が……優雅さが台無しですゥゥッ！！',
      '汗が……止まりませんッ！ なぜそんな手を選べるのですかァァッ！！',
    ],
    breakdown: [
      'アァァッ！！ 私の幻想劇が……崩壊していくゥゥッ！！',
    ],
    soul_drain: ['……あぁ……何もかも……真っ白に……。'],
    utter_defeat: [
      '……お見事、ですわ……ボーイ。私の完敗でございます……。',
      '……優雅に負けを認めましょう……頭の中まで、真っ白です……。',
    ],
  },
  breakerLost: 'オーッホッホ！ 閉幕ですわ、ボーイ！ あなたの敗北は最初から決まっていたのですよ！',
  breakerLowChips: [
    'フフフ……残りのチップはもう僅か。フィナーレが近づいてきましたね。',
    'さあ、最後の一幕を美しく飾ってくださいな。',
  ],
  breakerTelegraph: (partsText) =>
    `フフフ……${partsText}に美しい仕掛け札を伏せておきましたよ。さあ、どう踊ってくれますか？`,
  breakerTrapTrigger: (ev) => {
    const s = ev.slotIndex + 1
    const c = ev.colorId + 1
    if (ev.type === 'extra_cost') {
      return `オーッホッホ！ チップ強奪ですわ、1枚頂戴いたします！（${s}桁に「${c}」はありませんのよ）`
    }
    if (ev.type === 'blackout') {
      return `フフフ……目隠しカーテンですわ！ この手の判定は秘密ですよ！（${s}桁に「${c}」は無しです）`
    }
    return `オーッホッホ！ 色縛りですわ！ 次の1手、「${c}」のメダルは禁じ手といたします！`
  },
  makerSetup: [
    'おや、私に解読させようと？ ええ、構いませんわ。最高の謎をご用意くださいな。',
    'フフフ……どんな罠を仕込もうと、あなたの瞳が答えを教えてくれますよ。',
  ],
  makerPlay: {
    calm: [
      'では優雅に、最初の一手を置かせていただきましょう。',
      'なるほど……あなたの癖が見えてきましたよ。',
    ],
    smug: [
      'オーッホッホ！ もう答えは透けて見えていますわ！',
      'フフフ……チェックメイトです、ボーイ。美しい幕引きでしょう？',
    ],
    glare: [
      '……ほう。なかなか手の込んだ配列ですね。楽しませてくれますわ。',
      '少しばかり本気で思考を覗かせていただきましょうか。',
    ],
    nervous: [
      'おっと……ここに罠を潜ませていましたか！ やりますわね……！',
      'くっ……思わぬ足止めを食らいましたね。',
    ],
    panic: [
      'なっ……また罠ですか！？ 手番が足りなくなるなど不格好すぎますッ！！',
      'バ、バカな……私が罠に踊らされているというのですか……！？',
    ],
    sweat_freeze: ['……残りの手番が、もうこれだけとは……！'],
    unhinged: ['まだですッ！ 最後の一手で必ず当ててみせますわァァッ！！'],
    meltdown: ['や、やめてくださいッ！ 私の計算が完全に狂いましたァァッ！！'],
    breakdown: ['アァァッ！！ 外したですってェェッ！？'],
    soul_drain: ['……手番が……尽きてしまいましたわ……。'],
    utter_defeat: [
      '……完敗ですわ、ボーイ。あなたの罠、実に見事な芸術でした……。',
      '……私の瞳でも見抜けませんでしたか……お見事です……。',
    ],
  },
}

const KAIN_SCRIPT: DealerScript = {
  preview: {
    calm: 'ケケケ……いい目をしてるぜ。この卓で、その切り札ごと勝負してみな。',
    smug: 'ヒャハハ！ 引っかかったなァ！ てめぇの負けはもう決まりだぜ！',
    glare: '……チッ。舐めた真似しやがって……本気で潰してやるよ。',
    nervous: 'なっ……てめぇ、今のは偶然だろうな……！？',
    panic: 'ぐっ……冗談じゃねぇッ！ 俺の盤面が破られるはずがねぇェェッ！！',
    sweat_freeze: '……う、嘘だろ……なんでそこまで絞れてやがる……！？',
    unhinged: 'ハッ、ハハハ……外れろッ！ 絶対に外れろォォッ！！',
    meltdown: 'くそっ、くそっ、くそォォッ！ 汗が止まらねぇ……やめろォォッ！！',
    breakdown: 'ギャアァァッ！！ バカな、俺が負けるはずがァァァッ！！',
    soul_drain: '……ちくしょう……盤面が、真っ白だ……。',
    utter_defeat: '……ぐはっ……俺の、完敗だ……。完全に、やられたぜ……。',
  },
  breaker: {
    calm: [
      'ケケケ……ようこそ俺のボードゲーム卓へ。さあ、全力でメダルを置いてみな。',
      '好きな色を選びな。どうせ俺の仕掛けからは逃げられねぇがな。',
      'まだ序盤だぜ……せいぜい足掻いて楽しませてくれよ。',
    ],
    smug: [
      'ヒャハハ！ 罠に飛び込んだなァ！ 最高にマヌケなツラだぜ！',
      'ケケケ……読めてたんだよ、てめぇがその色を選ぶことくらいな！',
      'いいぜ、もっと追い詰められて青ざめろよ！',
    ],
    glare: [
      '……チッ。なかなか鋭い勘をしてやがるじゃねぇか。',
      '面白ぇ……少しだけ本気の読み合いを見せてやるよ。',
      '調子に乗るなよ……まだ俺の懐には届いちゃいねぇ。',
    ],
    nervous: [
      'なっ……てめぇ、なぜその位置が分かった……！？',
      'チッ……まぐれだ、まぐれに決まってやがる……！',
      'まずいな……こいつ、ガチで見えてやがるのか……？',
    ],
    panic: [
      'ぐっ……冗談じゃねぇッ！ あと一歩だとでも言うのか……！？',
      'クソッ！ 汗が止まらねぇ……まだ俺の勝ち筋は残ってるはずだッ！！',
      'やめろォォッ！ 俺の配列を丸裸にするんじゃねぇッ！！',
    ],
    sweat_freeze: [
      '……う、嘘だろ……もう候補が数個しか残ってねぇのか……！？',
      'な、なんでだ……完全に読まれてやがる……！',
    ],
    unhinged: [
      '外れろッ！ 次で外れろォォッ！ 俺が負けるはずがねぇェェッ！！',
      'ヒィッ……偶然だッ！ 偶然に決まってらぁァァッ！！',
    ],
    meltdown: [
      'くそっ、くそォォッ！ 頭が割れそうだ……もうやめろォォッ！！',
      'やべぇ……マジで当てられちまう……！！',
    ],
    breakdown: ['ギャアァァッ！！ そんなバカなァァァッ！！'],
    soul_drain: ['……あぁ……何も……見えねぇ……。'],
    utter_defeat: [
      '……ぐはっ……俺の完敗だ……。てめぇ、化け物かよ……。',
      '……くそ……真っ白に燃え尽きちまった……完敗だぜ……。',
    ],
  },
  breakerLost: 'ヒャハハハ！ 時間切れだァ！ この勝負、俺の完全勝利だな！',
  breakerLowChips: [
    'ケケケ……残りのチップはもうカスみてぇな数だぜ。観念しな！',
    'さあ、最後の悪足掻きを見せてみなよ！',
  ],
  breakerTelegraph: (partsText) =>
    `ケケケ……${partsText}に呪いの罠札を伏せておいたぜ。踏んだらタダじゃ済まねぇぞ？`,
  breakerTrapTrigger: (ev) => {
    const s = ev.slotIndex + 1
    const c = ev.colorId + 1
    if (ev.type === 'extra_cost') {
      return `ヒャハハ！ チップ強奪だァ！ 1枚巻き上げてやるぜ！（${s}桁に「${c}」は無しだがな）`
    }
    if (ev.type === 'blackout') {
      return `ケケケ……目隠し闇霧だ！ 判定なんて見せてやらねぇよ！（${s}桁に「${c}」は無いぜ）`
    }
    return `ヒャハハ！ 色縛りの呪いだ！ 次の1手、「${c}」のメダルは封印してやるぜ！`
  },
  makerSetup: [
    'ケケケ……俺に解かせようってのか？ いいぜ、どんな凶悪な罠でも仕込んでみな！',
    'さあ出題しな。てめぇの秘密コード、根こそぎ暴いてやるよ。',
  ],
  makerPlay: {
    calm: [
      'まずはこの一手で様子見だ。覚悟しな。',
      'ケケケ……じっくり追い詰めてやるぜ。',
    ],
    smug: [
      'ヒャハハ！ もう答えは丸見えだぜ！ 観念しな！',
      'ケケケ……俺の勝ちだ！ てめぇの秘密、完全に暴いてやったぜ！',
    ],
    glare: [
      '……ほう、なかなかイヤらしい配列にしてきやがったな。',
      '上等だ……力づくでこじ開けてやるよ！',
    ],
    nervous: [
      'チッ……ここに罠を仕込んでやがったか！ やりやがる……！',
      'くそっ……手番を削られたか……！',
    ],
    panic: [
      'なっ……また罠かよ！？ 手番が足りなくなるじゃねぇかッ！！',
      'ぐっ……てめぇの罠にハメられてるってのか……！？',
    ],
    sweat_freeze: ['……マジかよ……残り手番がもうこれだけか……！'],
    unhinged: ['まだだッ！ 残り僅かでも俺が当ててやるゥゥッ！！'],
    meltdown: ['クソッ、クソォォッ！ なんだこの罠地獄はァァッ！！'],
    breakdown: ['ギャアァァッ！！ 外しちまったァァッ！！'],
    soul_drain: ['……手番が……尽きちまった……。'],
    utter_defeat: [
      '……くそっ、完全に一杯食わされたぜ……てめぇの勝ちだ……。',
      '……手番切れか……今日は俺の完敗だぜ……。',
    ],
  },
}

const DEALER_SCRIPTS: Readonly<Record<DealerId, DealerScript>> = {
  valenti: VALENTI_SCRIPT,
  aurelius: AURELIUS_SCRIPT,
  kain: KAIN_SCRIPT,
}

function pickLine(lines: readonly string[], seedKey: number): string {
  const idx = Math.abs(Math.trunc(seedKey)) % lines.length
  return lines[idx] ?? lines[0]!
}

function buildReaction(
  dealerId: DealerId,
  mood: DealerMood,
  tension: 0 | 1 | 2 | 3,
  autoPalette: StagePaletteId,
  line: string,
  options?: {
    moodLabelOverride?: string
    defeatCutIn?: readonly DealerMood[]
  },
): DealerReaction {
  const profile = DEALER_PROFILES[dealerId]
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

  const resolvedCutIn = options?.defeatCutIn
    ? dealerId === 'valenti'
      ? options.defeatCutIn
      : (['panic', 'utter_defeat'] as const)
    : undefined

  return {
    dealerId,
    dealerName: profile.name,
    mood,
    moodLabel: options?.moodLabelOverride ?? MOOD_LABELS[mood],
    tension,
    sweatLevel,
    shake: tremble > 0,
    speedlines,
    tremble,
    autoPalette,
    defeatCutIn: resolvedCutIn,
    line,
    imageSrc: getDealerSpriteUrl(dealerId, mood),
  }
}

export function buildPreviewReaction(
  mood: DealerMood,
  paletteId: StagePaletteId,
  dealerId: DealerId = 'valenti',
): DealerReaction {
  const script = DEALER_SCRIPTS[dealerId]
  const tension: 0 | 1 | 2 | 3 =
    mood === 'calm' || mood === 'smug'
      ? 0
      : mood === 'glare'
        ? 1
        : mood === 'nervous'
          ? 2
          : 3
  return buildReaction(dealerId, mood, tension, paletteId, script.preview[mood])
}

export function evaluateDealerReaction(
  state: GameState,
  dealerId: DealerId = 'valenti',
): DealerReaction {
  const script = DEALER_SCRIPTS[dealerId]
  const seedKey =
    state.seed + state.history.length * 17 + state.attemptsUsed * 31
  const remainingAttempts = Math.max(0, state.config.maxAttempts - state.attemptsUsed)
  const lastEntry =
    state.history.length > 0 ? state.history[state.history.length - 1]! : null
  const remainingCandidates = state.candidateStats.exact
    ? state.candidateStats.remaining
    : null

  // --- Maker mode (player defends, dealer attacks) ---
  if (state.role === 'maker') {
    if (state.phase === 'setup') {
      return buildReaction(
        dealerId,
        'calm',
        0,
        'A',
        pickLine(script.makerSetup, state.seed + state.setupTraps.length * 7),
        { moodLabelOverride: '出題待機' },
      )
    }

    if (state.status === 'won') {
      return buildReaction(
        dealerId,
        'utter_defeat',
        3,
        'J6',
        pickLine(script.makerPlay.utter_defeat, seedKey),
        {
          moodLabelOverride: '撃退・完敗',
          defeatCutIn: ['meltdown', 'soul_drain', 'utter_defeat'],
        },
      )
    }

    if (state.status === 'lost') {
      return buildReaction(
        dealerId,
        'smug',
        1,
        'J1',
        pickLine(script.makerPlay.smug, seedKey),
        { moodLabelOverride: '解読成功' },
      )
    }

    if (state.history.length === 0) {
      return buildReaction(dealerId, 'calm', 0, 'A', pickLine(script.makerPlay.calm, seedKey))
    }

    const hitTrap = state.lastTriggeredTraps.length > 0
    if (remainingAttempts <= 1 && hitTrap) {
      return buildReaction(dealerId, 'meltdown', 3, 'J3', pickLine(script.makerPlay.meltdown, seedKey))
    }
    if (remainingAttempts <= 1) {
      return buildReaction(dealerId, 'unhinged', 3, 'J3', pickLine(script.makerPlay.unhinged, seedKey))
    }
    if (hitTrap && remainingAttempts <= 3) {
      return buildReaction(dealerId, 'panic', 3, 'J3', pickLine(script.makerPlay.panic, seedKey))
    }
    if (remainingAttempts <= 2) {
      return buildReaction(dealerId, 'sweat_freeze', 3, 'J3', pickLine(script.makerPlay.sweat_freeze, seedKey))
    }
    if (hitTrap) {
      return buildReaction(dealerId, 'nervous', 2, 'J2', pickLine(script.makerPlay.nervous, seedKey))
    }
    if (
      (remainingCandidates !== null && remainingCandidates <= 8) ||
      (lastEntry && lastEntry.feedback.hits >= state.config.codeLength - 1)
    ) {
      return buildReaction(dealerId, 'smug', 1, 'J1', pickLine(script.makerPlay.smug, seedKey))
    }
    return buildReaction(dealerId, 'glare', 1, 'J5', pickLine(script.makerPlay.glare, seedKey))
  }

  // --- Breaker mode (dealer defends secret & traps) ---
  if (state.status === 'won') {
    return buildReaction(
      dealerId,
      'utter_defeat',
      3,
      'J6',
      pickLine(script.breaker.utter_defeat, seedKey),
      {
        moodLabelOverride: '完全敗北',
        defeatCutIn: ['meltdown', 'soul_drain', 'utter_defeat'],
      },
    )
  }

  if (state.status === 'lost') {
    return buildReaction(dealerId, 'smug', 0, 'J1', script.breakerLost, {
      moodLabelOverride: '勝ち誇り',
    })
  }

  if (state.history.length === 0) {
    const armedHints = state.trapHints.filter((h) => !h.triggered)
    if (armedHints.length > 0) {
      const parts = armedHints.map((h) =>
        h.kind === 'slot' ? `${h.value + 1}桁目` : `「${h.value + 1}」のメダル`,
      )
      return buildReaction(dealerId, 'calm', 0, 'A', script.breakerTelegraph(parts.join('と')))
    }
    return buildReaction(dealerId, 'calm', 0, 'A', pickLine(script.breaker.calm, seedKey))
  }

  const triggeredTrapNow = state.lastTriggeredTraps.length > 0
  const lastHits = lastEntry?.feedback.hits ?? 0
  const lastBlows = lastEntry?.feedback.blows ?? 0
  const hitVisible = lastEntry?.feedbackVisibility === 'normal'

  if (
    remainingCandidates === 1 &&
    ((hitVisible && lastHits >= state.config.codeLength - 1) || remainingAttempts >= 3)
  ) {
    return buildReaction(dealerId, 'meltdown', 3, 'J3', pickLine(script.breaker.meltdown, seedKey))
  }
  if (remainingCandidates === 1) {
    return buildReaction(dealerId, 'unhinged', 3, 'J3', pickLine(script.breaker.unhinged, seedKey))
  }

  if (remainingCandidates !== null && remainingCandidates <= 4) {
    return buildReaction(dealerId, 'sweat_freeze', 3, 'J3', pickLine(script.breaker.sweat_freeze, seedKey))
  }

  const nearSolve =
    (hitVisible && lastHits >= state.config.codeLength - 1) ||
    (remainingCandidates !== null && remainingCandidates <= 10)

  if (nearSolve) {
    return buildReaction(dealerId, 'panic', 3, 'J3', pickLine(script.breaker.panic, seedKey))
  }

  if (triggeredTrapNow) {
    const first = state.lastTriggeredTraps[0]!
    return buildReaction(dealerId, 'smug', 1, 'J2', script.breakerTrapTrigger(first))
  }

  const sweating =
    (hitVisible && lastHits >= Math.max(2, state.config.codeLength - 2)) ||
    (remainingCandidates !== null && remainingCandidates <= 32)

  if (sweating) {
    return buildReaction(dealerId, 'nervous', 2, 'J4', pickLine(script.breaker.nervous, seedKey))
  }

  if (remainingAttempts <= 2) {
    return buildReaction(dealerId, 'smug', 1, 'J5', pickLine(script.breakerLowChips, seedKey))
  }

  if (hitVisible && (lastHits >= 1 || lastBlows >= 2)) {
    return buildReaction(dealerId, 'glare', 1, 'J5', pickLine(script.breaker.glare, seedKey))
  }

  return buildReaction(dealerId, 'calm', 0, 'A', pickLine(script.breaker.calm, seedKey))
}

export type CoinChatterKind = 'place' | 'remove' | 'ready'

const IDLE_CHATTER_CALM: Readonly<Record<DealerId, readonly string[]>> = {
  valenti: [
    'おっと、長考かな？ 氷が溶けちまう前にメダルを置きな。',
    'フフ……顔に出てるぜ。どの色を切るか迷ってるな？',
    '急ぎはしないさ。ただし迷うほど、俺の罠が美味しくなるがな。',
    'グラスのミントが香ってきたな……さて、次の一手は？',
    '裏の数字を数えてるのかい？ いい目だ、嫌いじゃないぜ。',
    '手が止まったな。さっきのヒント、見落としてないかい？',
  ],
  aurelius: [
    'ふふっ……再生テープは待ってくれますが、私は退屈が嫌いでしてね？',
    'おや、手が止まりましたよ。私の幻想劇場に見惚れましたかな？',
    'さあさあ、次のコマをどうぞ。最高に愉快な展開を用意していますよ。',
    'うーん、慎重ですねぇ。もう少し大胆な一手を期待していたのですが。',
    'チックタック……ビデオのカウンターだけが進んでいきますよ？',
    '後ろの子たちも、あなたがメダルを置くのを今か今かと待っていますよ。',
  ],
  kain: [
    'おいおい、考え込みすぎだぜ？ 店じまいになっちまうぞ。',
    'ケケ……棚のレアカードでも気になってるのか？ 勝負に集中しな！',
    'ボードゲームはテンポが命だぜ。ほら、サクッと駒を置きなよ。',
    'おっ、今の沈黙……さては罠の読み合いで頭がパンクしたか？',
    '昼下がりの静かな店内で、こっちはワクワクして待ってるんだぜ？',
    'まだ手札は残ってるだろ。さっさと次のターンを見せてみな！',
  ],
}

const IDLE_CHATTER_TENSE: Readonly<Record<DealerId, readonly string[]>> = {
  valenti: [
    '（……チッ、こいつ本当に見抜いてやがるのか……！？）',
    'な、何をニヤニヤしてる……さっさと置けッ！',
    '……まだだ、まだ俺の配置は完璧なはず……だよな……？',
    '（汗が……いや、この店の暑さのせいだ……！）',
  ],
  aurelius: [
    'お、おや……ずいぶんと自信ありげな沈黙ですね……？',
    '（まずい……このまま当てられたら、せっかくの録画が台無しです……！）',
    'ま、待ってください、もう少し景色を楽しんでからでも……！',
    'ふ、ふふ……まさか本当に見えているわけでは……ありませんよね？',
  ],
  kain: [
    'チッ……なんだよその余裕のツラは！ さっさと置けよ！',
    '（ヤバい、完全に論理で詰められてる……次で当てられるか！？）',
    'お、おい！ そんなにジロジロ盤面を睨むなっての……！',
    'クソッ、ボードゲーム勘が良すぎるんだよ、てめぇは……！',
  ],
}

const ACTION_CHATTER: Readonly<Record<DealerId, Record<CoinChatterKind, readonly string[]>>> = {
  valenti: {
    place: [
      'ほう、その色から入るかい。',
      '悪くない置き方だ……だが罠はそこかもしれないぜ？',
      'フフ、指先に迷いがないな。',
      'なるほど、そう組んできたか。',
    ],
    remove: [
      'おっと、今のを取り消すのかい？',
      '迷いが出たな……直感を信じた方がよかったかもぜ？',
      '引き戻したな。慎重なのは結構だがね。',
    ],
    ready: [
      '出揃ったな。さあ、「決定」を押して勝負だ！',
      'その4枚でいいのかい？ 覚悟が決まったら押すんだな。',
      'クク……面白い並びだ。開けてやろうじゃないか。',
    ],
  },
  aurelius: {
    place: [
      'ほぉ〜、そのメダルを選びますか！',
      'おや、素敵なセンスですねぇ。',
      'ふふっ、私の予想通りの展開ですよ。',
      'さあ、あと少しで1シーン完成ですね。',
    ],
    remove: [
      'おっと、テイク2ですか？ リテイクは歓迎ですよ。',
      'あらら、今のカットはボツにしますか？',
      '迷うお顔もなかなかチャーミングですねぇ。',
    ],
    ready: [
      'キャストは揃いましたね！ さあ、再生ボタンを押してくださいな。',
      '準備万端ですね？ それでは運命のフィルムを回しましょう！',
      'ふふっ、その並びで決定ですか？ ワクワクしますねぇ。',
    ],
  },
  kain: {
    place: [
      'おっ、その色か！ 悪くねぇ読みだぜ。',
      'ケケ、そこに置くってことは……なるほどな？',
      'へぇ、そっちのルートで攻めてくるか！',
      'いい音で置くなぁ。さあ次はどう組む？',
    ],
    remove: [
      'おっと、待ったアリかよ！ まあ置いただけなら許してやるぜ。',
      'ビビって引っ込めたな？ 罠の匂いでもしたか？',
      '考え直しか。ゲーマーは長考してナンボだからな。',
    ],
    ready: [
      '全スロット埋まったな！ さあターン終了だ、「決定」を押せ！',
      'その布陣で勝負か？ ケケ、受けて立ってやるぜ！',
      'よし、答え合わせの時間だ。かかってきな！',
    ],
  },
}

function pickDifferentLine(pool: readonly string[], lastLine: string): string {
  if (pool.length === 0) return lastLine
  if (pool.length === 1) return pool[0]!
  const filtered = pool.filter((l) => l !== lastLine)
  const list = filtered.length > 0 ? filtered : pool
  const idx = Math.floor(Math.random() * list.length)
  return list[idx] ?? pool[0]!
}

export function pickIdleDealerChatter(
  dealerId: DealerId,
  tension: number,
  lastLine: string,
): string {
  const bank = tension >= 2 ? IDLE_CHATTER_TENSE[dealerId] : IDLE_CHATTER_CALM[dealerId]
  return pickDifferentLine(bank, lastLine)
}

export function pickCoinActionChatter(
  dealerId: DealerId,
  kind: CoinChatterKind,
  lastLine: string,
): string {
  const bank = ACTION_CHATTER[dealerId][kind]
  return pickDifferentLine(bank, lastLine)
}
