import './style.css'
import {
  EXACT_CANDIDATE_ENUM_LIMIT,
  MastermindEngine,
  PRESETS,
  PRESET_ORDER,
  RELIC_CATALOG,
  RELIC_IDS,
  SHOP_PRODUCTS,
  TRAP_CATALOG,
  TRAP_TYPES,
  canApplyColorLock,
  countTotalSearchSpace,
  getDailyChallengeSeed,
  getDailyDateKey,
  loadProgression,
  normalizeConfig,
  recordMatchOutcome,
  rollKainTacticalDie,
  saveProgression,
} from './core/index.ts'
import type {
  AiLevel,
  AssistSettings,
  BucketStats,
  ColorId,
  GameConfig,
  GameRole,
  GameState,
  GuessEntry,
  PresetId,
  ProgressionStore,
  RelicId,
  ShopProduct,
  StatsStore,
  TrapCard,
  TrapType,
} from './core/index.ts'
import { getPaletteColor } from './ui/palette.ts'
import {
  COIN_FACE_LABELS,
  COIN_FACE_STYLES,
  getCoinSpriteUrl,
  isValidCoinFaceStyle,
} from './ui/medallions.ts'
import type { CoinFaceStyle } from './ui/medallions.ts'
import {
  STAGE_PALETTE_IDS,
  STAGE_PALETTES,
  applyThemeToDocument,
  getStagePalette,
} from './ui/jojoPalettes.ts'
import type { PaletteMode, StagePaletteId } from './ui/jojoPalettes.ts'
import {
  DEALER_IDS,
  DEALER_PROFILES,
  MOOD_LABELS,
  buildPreviewReaction,
  evaluateDealerReaction,
  getDealerSpriteUrl,
  isValidDealerId,
  pickCoinActionChatter,
  pickIdleDealerChatter,
} from './ui/dealer.ts'
import type { CoinChatterKind, DealerId, DealerMood, DealerReaction } from './ui/dealer.ts'
import { createTrapIconSvg } from './ui/props.ts'
import { GameSoundEngine } from './ui/sound.ts'
import { StageRenderer } from './ui/stageCanvas.ts'
import type { PreloadEntry, StageInteractiveLayout } from './ui/stageCanvas.ts'
import {
  hapticButton,
  hapticCoinTap,
  hapticDefeat,
  hapticRelic,
  hapticSubmit,
  hapticTrap,
  hapticVictory,
  initNativeAds,
  purchaseNativeProduct,
  restoreNativePurchases,
  syncAdBannerVisibility,
} from './native/iosBridge.ts'

type StatsBucketKey = 'overall' | PresetId | 'maker'

const VISUAL_PREFS_KEY = 'mastermind.visualPrefs.v1'

interface VisualPrefs {
  paletteMode: PaletteMode
  crt: boolean
  dealerId: DealerId
  coinFaceStyle: CoinFaceStyle
  assistElimination: boolean
  bgmEnabled: boolean
  seEnabled: boolean
}

const VALID_PALETTE_MODES: ReadonlySet<string> = new Set(['auto', ...STAGE_PALETTE_IDS])

function defaultVisualPrefs(): VisualPrefs {
  return {
    paletteMode: 'auto',
    crt: true,
    dealerId: 'valenti',
    coinFaceStyle: 'soul',
    assistElimination: true,
    bgmEnabled: true,
    seEnabled: true,
  }
}

function loadVisualPrefs(): VisualPrefs {
  try {
    const raw = window.localStorage.getItem(VISUAL_PREFS_KEY)
    if (!raw) return defaultVisualPrefs()
    const parsed = JSON.parse(raw) as Partial<VisualPrefs>
    const paletteMode =
      typeof parsed.paletteMode === 'string' && VALID_PALETTE_MODES.has(parsed.paletteMode)
        ? (parsed.paletteMode as PaletteMode)
        : 'auto'
    const crt = typeof parsed.crt === 'boolean' ? parsed.crt : true
    const dealerId: DealerId = isValidDealerId(parsed.dealerId) ? parsed.dealerId : 'valenti'
    const coinFaceStyle: CoinFaceStyle = isValidCoinFaceStyle(parsed.coinFaceStyle)
      ? parsed.coinFaceStyle
      : 'soul'
    const assistElimination =
      typeof parsed.assistElimination === 'boolean' ? parsed.assistElimination : true
    const bgmEnabled = typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : true
    const seEnabled = typeof parsed.seEnabled === 'boolean' ? parsed.seEnabled : true
    return { paletteMode, crt, dealerId, coinFaceStyle, assistElimination, bgmEnabled, seEnabled }
  } catch {
    return defaultVisualPrefs()
  }
}

function saveVisualPrefs(prefs: VisualPrefs): void {
  try {
    window.localStorage.setItem(VISUAL_PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage quota/sandbox errors
  }
}

const BUCKET_LABELS: Readonly<Record<StatsBucketKey, string>> = {
  overall: '全体(解読)',
  easy: 'かんたん',
  normal: 'ふつう',
  hard: 'むずかしい',
  expert: 'エキスパート',
  custom: 'カスタム',
  maker: '当てられる側',
}

const AI_LEVELS: ReadonlyArray<{ readonly id: AiLevel; readonly label: string; readonly desc: string }> = [
  { id: 'casual', label: 'ふつう', desc: '候補からランダムに推理' },
  { id: 'smart', label: 'つよい', desc: '情報量を計算して推理' },
  { id: 'master', label: 'マスター', desc: '最小手数狙いの本気AI' },
]

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing required element #${id}`)
  return el as T
}

function createCoinImage(
  kind: number | 'empty' | 'secret',
  options?: { locked?: boolean; slotNumber?: number; faceStyle?: CoinFaceStyle },
): HTMLImageElement {
  const img = document.createElement('img')
  img.className = 'coin-img'
  img.src = getCoinSpriteUrl(kind, {
    ...options,
    faceStyle: options?.faceStyle ?? visualPrefs.coinFaceStyle,
  })
  img.alt = ''
  img.draggable = false
  return img
}

function createPegElement(
  colorId: ColorId | null,
  options?: {
    small?: boolean
    hiddenSecret?: boolean
    isSlot?: boolean
    selected?: boolean
    locked?: boolean
    slotNumber?: number
  },
): HTMLElement {
  const tag = options?.isSlot ? 'button' : 'span'
  const el = document.createElement(tag)
  if (tag === 'button') {
    ;(el as HTMLButtonElement).type = 'button'
  }
  el.className = 'peg'
  if (options?.small) el.classList.add('peg-sm')
  if (options?.isSlot) el.classList.add('peg-slot')
  if (options?.selected) el.classList.add('is-selected')

  if (options?.hiddenSecret) {
    el.appendChild(createCoinImage('secret'))
    el.title = '秘密メダル'
    return el
  }

  if (colorId === null) {
    el.appendChild(createCoinImage('empty', { slotNumber: options?.slotNumber }))
    return el
  }

  const color = getPaletteColor(colorId)
  el.appendChild(createCoinImage(colorId, { locked: options?.locked }))
  el.title = `${color.label}: ${color.name}`
  return el
}

function createTrapChipElement(trap: TrapCard): HTMLElement {
  const def = TRAP_CATALOG[trap.type]
  const color = getPaletteColor(trap.colorId)
  const chip = document.createElement('span')
  chip.className = 'trap-chip'
  if (trap.triggered) chip.classList.add('is-triggered')
  chip.appendChild(createTrapIconSvg(trap.type, 12))
  const text = document.createElement('span')
  const suffix = trap.triggered ? ` (発動#${trap.triggeredTurn ?? '?'})` : ''
  text.textContent = `${trap.slotIndex + 1}桁:${color.label}${color.name} ${def.label}${suffix}`
  chip.appendChild(text)
  return chip
}

function formatRuleSummary(config: GameConfig): string {
  const presetLabel =
    config.presetId === 'custom' ? 'カスタム' : PRESETS[config.presetId].label
  const dupLabel = config.allowDuplicates ? '重複あり' : '重複なし'
  return `${presetLabel} ・ ${config.codeLength}桁 / ${config.colorCount}色 / ${dupLabel} / ${config.maxAttempts}回 / 罠${config.trapCount}`
}

const engine = new MastermindEngine()
let visualPrefs: VisualPrefs = loadVisualPrefs()
let forcedMood: DealerMood | null = null
let activePaletteId: StagePaletteId = 'A'

// DOM references
const ruleSummaryEl = getEl<HTMLSpanElement>('rule-summary')
const btnOpenGallery = getEl<HTMLButtonElement>('btn-open-gallery')
const btnOpenSettings = getEl<HTMLButtonElement>('btn-open-settings')
const btnOpenStats = getEl<HTMLButtonElement>('btn-open-stats')
const btnNewGame = getEl<HTMLButtonElement>('btn-new-game')

const btnRoleBreaker = getEl<HTMLButtonElement>('btn-role-breaker')
const btnRoleMaker = getEl<HTMLButtonElement>('btn-role-maker')

const dealerStageEl = getEl<HTMLElement>('dealer-stage')
const crtStageEl = getEl<HTMLDivElement>('crt-stage')
const stageCanvasEl = getEl<HTMLCanvasElement>('stage-canvas')
const dealerNameLabelEl = getEl<HTMLSpanElement>('dealer-name-label')
const dealerMoodTagEl = getEl<HTMLSpanElement>('dealer-mood-tag')
const dealerRoleLabelEl = getEl<HTMLSpanElement>('dealer-role-label')
const dealerSpeechEl = getEl<HTMLSpanElement>('dealer-speech')
const dealerSelectorEl = getEl<HTMLDivElement>('dealer-selector')
const coinStyleStripEl = getEl<HTMLDivElement>('coin-style-strip')
const paletteStripEl = getEl<HTMLDivElement>('palette-strip')
const toggleCrtEl = getEl<HTMLInputElement>('toggle-crt')
const toggleAssistEl = getEl<HTMLInputElement>('toggle-assist')
const toggleBgmEl = getEl<HTMLInputElement>('toggle-bgm')
const toggleSeEl = getEl<HTMLInputElement>('toggle-se')

const secretRowEl = getEl<HTMLElement>('secret-row')

const boardAreaEl = getEl<HTMLElement>('board-area')
const attemptCounterEl = getEl<HTMLSpanElement>('attempt-counter')
const boardLegendEl = getEl<HTMLSpanElement>('board-legend')
const historyListEl = getEl<HTMLDivElement>('history-list')

const makerSetupViewEl = getEl<HTMLElement>('maker-setup-view')
const makerSecretSlotsEl = getEl<HTMLDivElement>('maker-secret-slots')
const makerSecretPaletteEl = getEl<HTMLDivElement>('maker-secret-palette')
const btnMakerRandSecret = getEl<HTMLButtonElement>('btn-maker-rand-secret')
const btnMakerClearSecret = getEl<HTMLButtonElement>('btn-maker-clear-secret')
const makerTrapQuotaEl = getEl<HTMLSpanElement>('maker-trap-quota')
const makerTrapZeroBoxEl = getEl<HTMLDivElement>('maker-trap-zero-box')
const btnMakerEnableTraps = getEl<HTMLButtonElement>('btn-maker-enable-traps')
const makerTrapBuilderEl = getEl<HTMLDivElement>('maker-trap-builder')
const makerTrapTypesEl = getEl<HTMLDivElement>('maker-trap-types')
const makerTrapDescEl = getEl<HTMLDivElement>('maker-trap-desc')
const makerTrapSlotsEl = getEl<HTMLDivElement>('maker-trap-slots')
const makerTrapColorsEl = getEl<HTMLDivElement>('maker-trap-colors')
const btnMakerAddTrap = getEl<HTMLButtonElement>('btn-maker-add-trap')
const btnMakerRandTraps = getEl<HTMLButtonElement>('btn-maker-rand-traps')
const btnMakerClearTraps = getEl<HTMLButtonElement>('btn-maker-clear-traps')
const makerTrapListEl = getEl<HTMLDivElement>('maker-trap-list')
const makerAiLevelsEl = getEl<HTMLDivElement>('maker-ai-levels')
const btnMakerStart = getEl<HTMLButtonElement>('btn-maker-start')

const errorBannerEl = getEl<HTMLElement>('error-banner')

const breakerDockEl = getEl<HTMLElement>('breaker-dock')
const btnBackspace = getEl<HTMLButtonElement>('btn-backspace')
const btnClear = getEl<HTMLButtonElement>('btn-clear')
const btnCopyLast = getEl<HTMLButtonElement>('btn-copy-last')
const btnSubmit = getEl<HTMLButtonElement>('btn-submit')
const btnGiveUp = getEl<HTMLButtonElement>('btn-give-up')

const makerPlayDockEl = getEl<HTMLElement>('maker-play-dock')
const btnAiStep = getEl<HTMLButtonElement>('btn-ai-step')
const btnAiAuto = getEl<HTMLButtonElement>('btn-ai-auto')
const btnAiSkip = getEl<HTMLButtonElement>('btn-ai-skip')
const btnMakerEdit = getEl<HTMLButtonElement>('btn-maker-edit')

// Gallery modal elements
const modalGallery = getEl<HTMLDivElement>('modal-gallery')
const btnGalleryClose = getEl<HTMLButtonElement>('btn-gallery-close')
const btnGalleryDone = getEl<HTMLButtonElement>('btn-gallery-done')
const btnGalleryClearMood = getEl<HTMLButtonElement>('btn-gallery-clear-mood')
const galleryPalettesEl = getEl<HTMLDivElement>('gallery-palettes')
const galleryMoodsLabelEl = getEl<HTMLDivElement>('gallery-moods-label')
const galleryMoodsEl = getEl<HTMLDivElement>('gallery-moods')

// Settings modal elements
const modalSettings = getEl<HTMLDivElement>('modal-settings')
const btnSettingsClose = getEl<HTMLButtonElement>('btn-settings-close')
const btnSettingsCancel = getEl<HTMLButtonElement>('btn-settings-cancel')
const btnSettingsApply = getEl<HTMLButtonElement>('btn-settings-apply')
const presetButtonsEl = getEl<HTMLDivElement>('preset-buttons')
const cfgLengthInput = getEl<HTMLInputElement>('cfg-length')
const cfgLengthVal = getEl<HTMLSpanElement>('cfg-length-val')
const cfgColorsInput = getEl<HTMLInputElement>('cfg-colors')
const cfgColorsVal = getEl<HTMLSpanElement>('cfg-colors-val')
const cfgDuplicatesInput = getEl<HTMLInputElement>('cfg-duplicates')
const cfgAttemptsInput = getEl<HTMLInputElement>('cfg-attempts')
const cfgAttemptsVal = getEl<HTMLSpanElement>('cfg-attempts-val')
const cfgTrapsInput = getEl<HTMLInputElement>('cfg-traps')
const cfgTrapsVal = getEl<HTMLSpanElement>('cfg-traps-val')
const settingsTotalSpaceEl = getEl<HTMLDivElement>('settings-total-space')

// Stats modal elements
const modalStats = getEl<HTMLDivElement>('modal-stats')
const btnStatsClose = getEl<HTMLButtonElement>('btn-stats-close')
const btnStatsDone = getEl<HTMLButtonElement>('btn-stats-done')
const btnStatsReset = getEl<HTMLButtonElement>('btn-stats-reset')
const statsTabsEl = getEl<HTMLDivElement>('stats-tabs')
const statsKpisEl = getEl<HTMLDivElement>('stats-kpis')
const statsDistSectionEl = getEl<HTMLDivElement>('stats-dist-section')
const statsDistributionEl = getEl<HTMLDivElement>('stats-distribution')
const statsRecentEl = getEl<HTMLDivElement>('stats-recent')

// Relic strip, Ad slot & Shop modal elements
const relicStripEl = getEl<HTMLElement>('relic-strip')
const dealerGimmickPillEl = getEl<HTMLSpanElement>('dealer-gimmick-pill')
const btnDailyChallenge = getEl<HTMLButtonElement>('btn-daily-challenge')
const btnOpenShop = getEl<HTMLButtonElement>('btn-open-shop')
const chipBalanceLabelEl = getEl<HTMLSpanElement>('chip-balance-label')
const relicButtonsEl = getEl<HTMLDivElement>('relic-buttons')
const adBannerSlotEl = getEl<HTMLElement>('ad-banner-slot')

const modalShop = getEl<HTMLDivElement>('modal-shop')
const shopProgressSummaryEl = getEl<HTMLDivElement>('shop-progress-summary')
const btnShopDaily = getEl<HTMLButtonElement>('btn-shop-daily')
const btnShopRestore = getEl<HTMLButtonElement>('btn-shop-restore')
const shopProductListEl = getEl<HTMLDivElement>('shop-product-list')
const btnShopClose = getEl<HTMLButtonElement>('btn-shop-close')
const btnShopDone = getEl<HTMLButtonElement>('btn-shop-done')

let draftConfig: GameConfig = engine.getState().config
let activeStatsTab: StatsBucketKey = 'overall'
let statsResetPending = false
let lastRenderedHistoryLen = 0
let lastRenderedRole = engine.getState().role
let lastRenderedPhase = engine.getState().phase
let trapDraftType: TrapType = 'extra_cost'
let trapDraftSlot = 0
let trapDraftColor: ColorId | null = null
let aiAutoTimer: number | null = null
let lastDealerReaction: DealerReaction | null = null
let banterOverrideLine: string | null = null
let lastSpokenLine = ''
let lastInteractionAt = Date.now()
let coinChatterCooldown = 0
let progression: ProgressionStore = loadProgression()
let isDailyMatch = false
let matchSalt = Date.now() & 0xffff
let lastMatchRewardNote: string | null = null
let relicUsesThisMatch: Record<RelicId, number> = {
  monocle: 0,
  pocket_watch: 0,
  compass: 0,
  scales: 0,
}

function resetMatchMeta(daily = false): void {
  isDailyMatch = daily
  matchSalt = (Date.now() ^ Math.floor(Math.random() * 0xffff)) & 0xffff
  lastMatchRewardNote = null
  relicUsesThisMatch = {
    monocle: 0,
    pocket_watch: 0,
    compass: 0,
    scales: 0,
  }
}

function getFreeRelicLimit(id: RelicId): number {
  const base = visualPrefs.dealerId === 'aurelius' && id === 'pocket_watch' ? 2 : 1
  return progression.proPassOwned ? base * 2 : base
}

const soundEngine = new GameSoundEngine()
soundEngine.setBgmEnabled(visualPrefs.bgmEnabled)
soundEngine.setSeEnabled(visualPrefs.seEnabled)

function unlockAudioOnce(): void {
  soundEngine.unlock()
}
window.addEventListener('pointerdown', unlockAudioOnce, { passive: true })
window.addEventListener('keydown', unlockAudioOnce, { passive: true })

function triggerActionBanter(kind: CoinChatterKind): void {
  lastInteractionAt = Date.now()
  if (forcedMood !== null) return
  if (kind === 'place' && coinChatterCooldown > 0) {
    coinChatterCooldown -= 1
    return
  }
  if (kind === 'place') coinChatterCooldown = 1
  const line = pickCoinActionChatter(visualPrefs.dealerId, kind, lastSpokenLine)
  banterOverrideLine = line
  lastSpokenLine = line
  dealerSpeechEl.textContent = `「${line}」`
}

function activateRelic(id: RelicId): boolean {
  const state = engine.getState()
  if (state.role !== 'breaker' || state.phase !== 'playing' || state.status !== 'playing') {
    return false
  }
  lastInteractionAt = Date.now()
  forcedMood = null

  const def = RELIC_CATALOG[id]
  const used = relicUsesThisMatch[id]
  const freeLimit = getFreeRelicLimit(id)
  const needsChips = used >= freeLimit

  if (needsChips && progression.chips < def.chipCost) {
    banterOverrideLine = `チップが足りないようだな…（必要: ${def.chipCost}C）。ショップで補充するか勝利して稼ぎたまえ。`
    dealerSpeechEl.textContent = `「${banterOverrideLine}」`
    openShopModal()
    return false
  }

  let succeeded = false
  let detailMsg = ''

  if (id === 'monocle') {
    const res = engine.useRelicMonocle()
    if (res) {
      succeeded = true
      const col = getPaletteColor(res.color)
      detailMsg = `${res.slotIndex + 1}桁目は【${col.name}】と看破！`
    } else {
      banterOverrideLine = 'すでにすべての桁を見通しているようだ。'
      dealerSpeechEl.textContent = `「${banterOverrideLine}」`
    }
  } else if (id === 'pocket_watch') {
    succeeded = engine.useRelicPocketWatch()
    if (succeeded) {
      detailMsg = '直前の1手と罠を巻き戻した！'
    } else {
      banterOverrideLine = 'まだ1手も進めていない。巻き戻す過去がないぞ。'
      dealerSpeechEl.textContent = `「${banterOverrideLine}」`
    }
  } else if (id === 'compass') {
    const elim = engine.useRelicCompass(2)
    if (elim.length > 0) {
      succeeded = true
      const names = elim.map((c) => getPaletteColor(c).name).join('・')
      detailMsg = `【${names}】は正解に存在しないと特定！`
    } else {
      banterOverrideLine = 'これ以上除外できるハズレ色は残っていないようだ。'
      dealerSpeechEl.textContent = `「${banterOverrideLine}」`
    }
  } else if (id === 'scales') {
    const res = engine.useRelicScales()
    if (res) {
      succeeded = true
      detailMsg = res.disarmedTrap
        ? '未発動の罠札を1枚解除し、残り手数を+1回復！'
        : '罠は全て無力化済み…天秤の加護で残り手数を+1回復！'
    }
  }

  if (!succeeded) return false

  relicUsesThisMatch = { ...relicUsesThisMatch, [id]: used + 1 }
  if (needsChips) {
    progression = { ...progression, chips: Math.max(0, progression.chips - def.chipCost) }
    saveProgression(progression)
  }

  soundEngine.playRelicActivate()
  void hapticRelic()
  const dealerShockById: Record<DealerId, string> = {
    valenti: `なっ…！秘術『${def.name}』だと！？ ${detailMsg}`,
    aurelius: `Oh no…！『${def.name}』でテープの理を書き換えるとは！ ${detailMsg}`,
    kain: `ちっ…『${def.name}』かよ！反則級のレリックだな！ ${detailMsg}`,
  }
  banterOverrideLine = dealerShockById[visualPrefs.dealerId]
  lastSpokenLine = banterOverrideLine
  render(engine.getState(), true)
  return true
}

function submitTurnWithAudio(): void {
  forcedMood = null
  banterOverrideLine = null
  lastInteractionAt = Date.now()
  const before = engine.getState()
  const nextTurn = before.history.length + 1
  const obscureFeedback =
    visualPrefs.dealerId === 'aurelius' && nextTurn >= 2 && nextTurn % 2 === 0
  const luckyColor =
    visualPrefs.dealerId === 'kain'
      ? rollKainTacticalDie(nextTurn, before.config.colorCount, matchSalt)
      : null
  const shieldTraps =
    luckyColor !== null && before.currentGuess.some((c) => c === luckyColor)

  const entry = engine.submitGuess(undefined, { shieldTraps, obscureFeedback })
  if (entry) {
    const next = engine.getState()
    if (next.status === 'won' || next.status === 'lost') {
      const outcome = recordMatchOutcome(progression, next.status === 'won', visualPrefs.dealerId, {
        isDaily: isDailyMatch,
        noTrapsTriggered: next.history.every((h) => h.triggeredTraps.length === 0),
        turnsUsed: next.history.length,
      })
      progression = outcome.next
      saveProgression(progression)
      lastMatchRewardNote =
        next.status === 'won'
          ? `【勝利報酬 +${outcome.chipsEarned}C / ${progression.currentStreak}連勝】`
          : `【参加報酬 +${outcome.chipsEarned}C】`
      if (next.status === 'won') {
        soundEngine.playVictory()
        void hapticVictory()
      } else {
        soundEngine.playDefeat()
        void hapticDefeat()
      }
      render(next, true)
    } else if (entry.triggeredTraps.length > 0) {
      soundEngine.playTrapTrigger()
      void hapticTrap()
    } else {
      soundEngine.playTurnSubmit(entry.feedback.hits, entry.feedback.blows)
      void hapticSubmit()
      if (shieldTraps) {
        banterOverrideLine = `ちっ…幸運ダイス【${getPaletteColor(luckyColor!).name}】を混ぜて罠を弾きやがったな！`
        dealerSpeechEl.textContent = `「${banterOverrideLine}」`
      } else if (obscureFeedback && entry.feedbackVisibility !== 'normal') {
        banterOverrideLine = 'フフフ…偶数ターンのVHSトラッキング・ノイズでHit/Blowの内訳は霧の中デース！『時間逆行』で戻すのも一興デースよ？'
        dealerSpeechEl.textContent = `「${banterOverrideLine}」`
      }
    }
  }
}

const stageRenderer = new StageRenderer(
  stageCanvasEl,
  crtStageEl,
  (cutInMood) => {
    dealerStageEl.dataset.mood = cutInMood
    dealerMoodTagEl.textContent = MOOD_LABELS[cutInMood]
  },
  {
    onSelectSlot: (slotIndex) => {
      const s = engine.getState()
      if (s.role !== 'breaker' || s.status !== 'playing') return
      lastInteractionAt = Date.now()
      if (s.currentGuess[slotIndex] !== null) {
        soundEngine.playCoinRemove(visualPrefs.dealerId)
        void hapticCoinTap()
        engine.setSlot(slotIndex, null)
        engine.selectSlot(slotIndex)
        triggerActionBanter('remove')
      } else {
        soundEngine.playButtonClick(visualPrefs.dealerId)
        void hapticButton()
        engine.selectSlot(slotIndex)
      }
    },
    onPickColor: (colorId) => {
      forcedMood = null
      soundEngine.playCoinPlace(visualPrefs.dealerId)
      void hapticCoinTap()
      engine.pushColor(colorId)
      const after = engine.getState()
      const filled = after.currentGuess.every((c) => c !== null)
      triggerActionBanter(filled ? 'ready' : 'place')
    },
    onBackspace: () => {
      soundEngine.playCoinRemove(visualPrefs.dealerId)
      engine.backspace()
      triggerActionBanter('remove')
    },
    onClear: () => {
      soundEngine.playButtonClick(visualPrefs.dealerId)
      engine.clearCurrentGuess()
      triggerActionBanter('remove')
    },
    onCopyLast: () => {
      soundEngine.playButtonClick(visualPrefs.dealerId)
      engine.copyLastGuess()
      triggerActionBanter('ready')
    },
    onSubmit: () => {
      submitTurnWithAudio()
    },
    onPlayAgain: () => {
      forcedMood = null
      banterOverrideLine = null
      lastInteractionAt = Date.now()
      resetMatchMeta(false)
      soundEngine.playButtonClick(visualPrefs.dealerId)
      engine.startNewGame()
    },
  },
)

// Spontaneous idle dealer chatter every ~8.5s while the player is thinking
window.setInterval(() => {
  const s = engine.getState()
  if (s.role !== 'breaker' || s.status !== 'playing' || forcedMood !== null) return
  if (!modalSettings.hidden || !modalGallery.hidden || !modalStats.hidden || !modalShop.hidden) return
  if (Date.now() - lastInteractionAt < 8500) return
  const line = pickIdleDealerChatter(
    visualPrefs.dealerId,
    lastDealerReaction?.tension ?? 0,
    lastSpokenLine,
  )
  banterOverrideLine = line
  lastSpokenLine = line
  lastInteractionAt = Date.now()
  dealerSpeechEl.textContent = `「${line}」`
}, 2500)

function stopAiAuto(): void {
  if (aiAutoTimer !== null) {
    window.clearInterval(aiAutoTimer)
    aiAutoTimer = null
  }
}

function resolveEffectivePalette(reaction: DealerReaction): StagePaletteId {
  return visualPrefs.paletteMode === 'auto' ? reaction.autoPalette : visualPrefs.paletteMode
}

function setPaletteMode(mode: PaletteMode, triggerFlash = true): void {
  visualPrefs = { ...visualPrefs, paletteMode: mode }
  saveVisualPrefs(visualPrefs)
  render(engine.getState(), triggerFlash)
  if (!modalGallery.hidden) renderGalleryModal()
}

function setDealer(dealerId: DealerId, triggerFlash = true): void {
  if (!isValidDealerId(dealerId)) return
  if (visualPrefs.dealerId === dealerId) return
  visualPrefs = { ...visualPrefs, dealerId }
  saveVisualPrefs(visualPrefs)
  forcedMood = null
  banterOverrideLine = null
  lastInteractionAt = Date.now()
  render(engine.getState(), triggerFlash)
  if (!modalGallery.hidden) renderGalleryModal()
}

function renderDealerSelector(): void {
  const btns = DEALER_IDS.map((id) => {
    const profile = DEALER_PROFILES[id]
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'dealer-pick-btn' + (visualPrefs.dealerId === id ? ' is-active' : '')
    btn.dataset.dealerId = id

    const img = document.createElement('img')
    img.className = 'dealer-pick-thumb'
    img.src = getDealerSpriteUrl(id, 'calm')
    img.alt = profile.displayName
    img.draggable = false
    btn.appendChild(img)

    const info = document.createElement('div')
    info.className = 'dealer-pick-info'

    const name = document.createElement('span')
    name.className = 'dealer-pick-name'
    name.textContent = profile.name
    info.appendChild(name)

    const title = document.createElement('span')
    title.className = 'dealer-pick-title'
    title.textContent = profile.title
    info.appendChild(title)

    btn.appendChild(info)
    btn.addEventListener('click', () => setDealer(id, true))
    return btn
  })
  dealerSelectorEl.replaceChildren(...btns)
}

function setCoinStyle(style: CoinFaceStyle): void {
  if (!isValidCoinFaceStyle(style)) return
  if (visualPrefs.coinFaceStyle === style) return
  visualPrefs = { ...visualPrefs, coinFaceStyle: style }
  saveVisualPrefs(visualPrefs)
  render(engine.getState(), false)
}

function renderCoinStyleStrip(): void {
  const btns = COIN_FACE_STYLES.map((style, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'coin-style-btn' + (visualPrefs.coinFaceStyle === style ? ' is-active' : '')
    btn.dataset.coinStyle = style

    const img = createCoinImage(idx % 6, { faceStyle: style })
    img.className = 'coin-style-thumb'
    btn.appendChild(img)

    const label = document.createElement('span')
    label.className = 'coin-style-label'
    label.textContent = COIN_FACE_LABELS[style]
    btn.appendChild(label)

    btn.addEventListener('click', () => setCoinStyle(style))
    return btn
  })
  coinStyleStripEl.replaceChildren(...btns)
}

function renderPaletteStrip(): void {
  const modes: PaletteMode[] = ['auto', ...STAGE_PALETTE_IDS]
  const btns = modes.map((mode) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'pal-mini-btn' + (visualPrefs.paletteMode === mode ? ' is-active' : '')
    btn.dataset.paletteMode = mode
    if (mode !== 'auto') {
      const dot = document.createElement('span')
      dot.className = 'pal-mini-dot'
      dot.style.backgroundColor = getStagePalette(mode).swatchBar[0]!
      btn.appendChild(dot)
    }
    const label = document.createElement('span')
    label.textContent = mode === 'auto' ? '自動' : mode
    btn.appendChild(label)
    btn.addEventListener('click', () => setPaletteMode(mode, true))
    return btn
  })
  paletteStripEl.replaceChildren(...btns)
}

function renderStageAndProps(state: GameState, triggerFlash = false): void {
  const baseReaction = evaluateDealerReaction(state, visualPrefs.dealerId)
  const effectivePalette = resolveEffectivePalette(baseReaction)
  const reaction =
    forcedMood !== null
      ? buildPreviewReaction(forcedMood, effectivePalette, visualPrefs.dealerId)
      : baseReaction

  lastDealerReaction = reaction
  activePaletteId = effectivePalette

  const pal = getStagePalette(effectivePalette)
  applyThemeToDocument(pal)
  document.body.dataset.dealer = reaction.dealerId
  document.body.dataset.palette = effectivePalette
  crtStageEl.classList.toggle('is-crt', visualPrefs.crt)
  toggleCrtEl.checked = visualPrefs.crt
  toggleAssistEl.checked = visualPrefs.assistElimination
  toggleBgmEl.checked = visualPrefs.bgmEnabled
  toggleSeEl.checked = visualPrefs.seEnabled

  soundEngine.setStageContext(reaction.dealerId, reaction.tension)

  dealerStageEl.dataset.dealer = reaction.dealerId
  dealerStageEl.dataset.mood = reaction.mood
  const stageLabelByDealer: Record<string, string> = {
    valenti: '砂漠の酒場・賭卓とヴァレンティ',
    aurelius: 'VHSデッキの幻想シアターとアウレリウス',
    kain: '昼下がりのボードゲームショップとカイン',
  }
  dealerStageEl.setAttribute(
    'aria-label',
    stageLabelByDealer[reaction.dealerId] ?? stageLabelByDealer.valenti!,
  )
  dealerNameLabelEl.textContent = reaction.dealerName
  dealerMoodTagEl.textContent = forcedMood !== null ? `試見:${reaction.moodLabel}` : reaction.moodLabel
  dealerRoleLabelEl.textContent =
    state.role === 'maker' ? '挑戦チャレンジャー' : '出題ディーラー'
  const spokenLine =
    forcedMood === null && state.status === 'playing' && banterOverrideLine !== null
      ? banterOverrideLine
      : reaction.line
  lastSpokenLine = spokenLine
  const rewardSuffix =
    forcedMood === null && state.status !== 'playing' && lastMatchRewardNote
      ? ` ${lastMatchRewardNote}`
      : ''
  dealerSpeechEl.textContent = `「${spokenLine}」${rewardSuffix}`

  renderDealerSelector()
  renderCoinStyleStrip()
  renderPaletteStrip()

  const elim = visualPrefs.assistElimination
    ? engine.getLogicalElimination(state.selectedSlot)
    : { eliminatedColors: [], eliminatedForSlot: [] }

  stageRenderer.update(
    {
      paletteId: effectivePalette,
      coinFaceStyle: visualPrefs.coinFaceStyle,
      reaction,
      gameState: state,
      parallaxEnabled: true,
      forcedMood,
      assistElimination: visualPrefs.assistElimination,
      eliminatedColors: elim.eliminatedColors,
      eliminatedForSlot: elim.eliminatedForSlot,
    },
    { triggerFlash },
  )
}

function renderRoleBar(state: GameState): void {
  btnRoleBreaker.classList.toggle('is-active', state.role === 'breaker')
  btnRoleMaker.classList.toggle('is-active', state.role === 'maker')
}

function renderSecretBar(state: GameState): void {
  if (
    state.role === 'breaker' ||
    (state.role === 'maker' && state.phase === 'setup')
  ) {
    secretRowEl.hidden = true
    return
  }
  secretRowEl.hidden = false
  secretRowEl.classList.remove('is-won', 'is-lost')
  if (state.status === 'won') secretRowEl.classList.add('is-won')
  if (state.status === 'lost') secretRowEl.classList.add('is-lost')

  const mainRow = document.createElement('div')
  mainRow.className = 'secret-main-row'

  const left = document.createElement('div')
  left.className = 'secret-left'

  const label = document.createElement('span')
  label.className = 'secret-label'
  if (state.status === 'won') {
    label.textContent = `防衛成功！AI撃退 (${state.history.length}手)`
  } else if (state.status === 'lost') {
    label.textContent = `解読された… (${state.history.length}手)`
  } else {
    label.textContent = `あなたの秘密 (${AI_LEVELS.find((a) => a.id === state.aiLevel)?.label ?? ''}AI戦)`
  }
  left.appendChild(label)

  const pegs = document.createElement('div')
  pegs.className = 'secret-pegs'
  for (let i = 0; i < state.config.codeLength; i++) {
    if (state.revealedSecret !== null) {
      pegs.appendChild(createPegElement(state.revealedSecret[i]!))
    } else if (state.revealedPositions[i] !== undefined) {
      pegs.appendChild(createPegElement(state.revealedPositions[i]!))
    } else {
      pegs.appendChild(createPegElement(null, { hiddenSecret: true }))
    }
  }
  left.appendChild(pegs)
  mainRow.appendChild(left)

  const children: HTMLElement[] = [mainRow]

  if (state.visibleTraps.length > 0) {
    const trapsRow = document.createElement('div')
    trapsRow.className = 'secret-traps-row'
    const cap = document.createElement('span')
    cap.className = 'kpi-label'
    cap.textContent =
      state.role === 'maker' ? '仕掛けた罠:' : state.status === 'playing' ? '発動済みの罠:' : '相手の罠:'
    trapsRow.appendChild(cap)
    for (const trap of state.visibleTraps) {
      trapsRow.appendChild(createTrapChipElement(trap))
    }
    children.push(trapsRow)
  }

  secretRowEl.replaceChildren(...children)
}

function renderHistory(state: GameState): void {
  if (state.role === 'maker' && state.phase === 'setup') {
    boardAreaEl.hidden = true
    return
  }
  boardAreaEl.hidden = false

  const penaltyNote = state.penaltyAttempts > 0 ? ` (罠+${state.penaltyAttempts})` : ''
  if (state.role === 'maker') {
    attemptCounterEl.textContent = `AI消費: ${state.attemptsUsed}/${state.config.maxAttempts}${penaltyNote}`
    boardLegendEl.textContent = 'AI の推理ログ'
  } else {
    attemptCounterEl.textContent = `消費: ${state.attemptsUsed}/${state.config.maxAttempts}${penaltyNote}`
    boardLegendEl.textContent = '金=Hit / 白=Blow'
  }

  if (state.history.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'history-empty'
    empty.textContent =
      state.role === 'maker'
        ? '「AIに1手進める」または「自動進行」でAIの推理を開始。'
        : '机の上のメダルを選んで「決定」を押してください（数字キー 1〜0 も対応）。'
    historyListEl.replaceChildren(empty)
    lastRenderedHistoryLen = 0
    return
  }

  const rows: HTMLElement[] = []
  for (let idx = state.history.length - 1; idx >= 0; idx--) {
    const entry = state.history[idx]!
    const row = document.createElement('div')
    row.className = 'history-row' + (idx === state.history.length - 1 ? ' is-latest' : '')

    const main = document.createElement('div')
    main.className = 'history-row-main'

    const turnEl = document.createElement('span')
    turnEl.className = 'turn-num mono-text'
    turnEl.textContent = `#${entry.turn}`
    main.appendChild(turnEl)

    const pegsEl = document.createElement('div')
    pegsEl.className = 'row-pegs'
    for (const c of entry.guess) {
      pegsEl.appendChild(createPegElement(c))
    }
    main.appendChild(pegsEl)

    const fbEl = document.createElement('div')
    fbEl.className = 'row-feedback'

    if (entry.feedbackVisibility === 'blackout') {
      const badge = document.createElement('span')
      badge.className = 'fb-obscured mono-text'
      badge.appendChild(createTrapIconSvg('blackout', 12))
      const t = document.createElement('span')
      t.textContent = '?H ?B'
      badge.appendChild(t)
      fbEl.appendChild(badge)
    } else if (entry.feedbackVisibility === 'blur_total') {
      const badge = document.createElement('span')
      badge.className = 'fb-obscured mono-text'
      const t = document.createElement('span')
      t.textContent = `VHSノイズ 計${entry.feedback.hits + entry.feedback.blows}`
      badge.appendChild(t)
      fbEl.appendChild(badge)
    } else {
      const dotsEl = document.createElement('div')
      dotsEl.className = 'fb-dots'
      for (let i = 0; i < entry.feedback.hits; i++) {
        const dot = document.createElement('span')
        dot.className = 'fb-dot fb-dot-hit'
        dotsEl.appendChild(dot)
      }
      for (let i = 0; i < entry.feedback.blows; i++) {
        const dot = document.createElement('span')
        dot.className = 'fb-dot fb-dot-blow'
        dotsEl.appendChild(dot)
      }
      const misses = Math.max(
        0,
        state.config.codeLength - entry.feedback.hits - entry.feedback.blows,
      )
      for (let i = 0; i < misses; i++) {
        const dot = document.createElement('span')
        dot.className = 'fb-dot fb-dot-none'
        dotsEl.appendChild(dot)
      }
      fbEl.appendChild(dotsEl)

      const fbText = document.createElement('span')
      fbText.className = 'fb-text mono-text'
      fbText.textContent = `${entry.feedback.hits}H ${entry.feedback.blows}B`
      fbEl.appendChild(fbText)
    }

    main.appendChild(fbEl)
    row.appendChild(main)

    if (entry.triggeredTraps.length > 0) {
      const trapsLine = document.createElement('div')
      trapsLine.className = 'history-row-traps'
      for (const ev of entry.triggeredTraps) {
        const def = TRAP_CATALOG[ev.type]
        const color = getPaletteColor(ev.colorId)
        const chip = document.createElement('span')
        chip.className = 'trap-chip is-triggered'
        chip.appendChild(createTrapIconSvg(ev.type, 12))
        const txt = document.createElement('span')
        txt.textContent = `${ev.slotIndex + 1}桁:${color.label}${color.name} (${def.label})`
        chip.appendChild(txt)
        trapsLine.appendChild(chip)
      }
      row.appendChild(trapsLine)
    }

    rows.push(row)
  }

  historyListEl.replaceChildren(...rows)
  if (state.history.length > lastRenderedHistoryLen) {
    historyListEl.scrollTop = 0
  }
  lastRenderedHistoryLen = state.history.length
}

function createCoinButton(
  colorId: ColorId,
  options: {
    label: string
    disabled?: boolean
    locked?: boolean
    dupBlocked?: boolean
    trapSelected?: boolean
    onClick: () => void
  },
): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'color-btn'
  if (options.locked) btn.classList.add('is-locked')
  else if (options.dupBlocked) btn.classList.add('is-used-dup-blocked')
  if (options.trapSelected) btn.classList.add('is-trap-selected')
  btn.disabled = options.disabled === true
  btn.title = options.label
  btn.setAttribute('aria-label', options.label)

  btn.appendChild(createCoinImage(colorId, { locked: options.locked }))

  btn.addEventListener('click', options.onClick)
  return btn
}

function renderMakerSetupView(state: GameState): void {
  if (state.role !== 'maker' || state.phase !== 'setup') {
    makerSetupViewEl.hidden = true
    return
  }
  makerSetupViewEl.hidden = false

  const slotNodes: HTMLElement[] = []
  for (let i = 0; i < state.config.codeLength; i++) {
    const colorId = state.setupSecret[i] ?? null
    const btn = createPegElement(colorId, {
      isSlot: true,
      selected: state.setupSelectedSlot === i,
      slotNumber: colorId === null ? i + 1 : undefined,
    })
    btn.setAttribute('aria-label', `秘密メダル${i + 1}桁目`)
    btn.addEventListener('click', () => {
      if (state.setupSelectedSlot === i && colorId !== null) {
        engine.setSetupSecretSlot(i, null)
      } else {
        engine.selectSetupSlot(i)
      }
    })
    slotNodes.push(btn)
  }
  makerSecretSlotsEl.replaceChildren(...slotNodes)

  const usedInOtherSecretSlot = new Set<ColorId>()
  if (!state.config.allowDuplicates) {
    for (let i = 0; i < state.setupSecret.length; i++) {
      const c = state.setupSecret[i]
      if (i !== state.setupSelectedSlot && c !== null) usedInOtherSecretSlot.add(c)
    }
  }

  const secretBtns: HTMLElement[] = []
  for (let c = 0; c < state.config.colorCount; c++) {
    const paletteColor = getPaletteColor(c)
    secretBtns.push(
      createCoinButton(c, {
        label: paletteColor.name,
        dupBlocked: usedInOtherSecretSlot.has(c),
        onClick: () => engine.pushSetupSecretColor(c),
      }),
    )
  }
  makerSecretPaletteEl.replaceChildren(...secretBtns)

  makerTrapQuotaEl.textContent = `${state.setupTraps.length}/${state.config.trapCount}枚`
  if (state.config.trapCount === 0) {
    makerTrapZeroBoxEl.hidden = false
    makerTrapBuilderEl.hidden = true
  } else {
    makerTrapZeroBoxEl.hidden = true
    makerTrapBuilderEl.hidden = false

    if (trapDraftSlot >= state.config.codeLength) trapDraftSlot = 0
    const lockAllowed = canApplyColorLock(state.config, 0)
    if (trapDraftType === 'lock_color' && !lockAllowed) trapDraftType = 'extra_cost'

    const typeBtns = TRAP_TYPES.map((type) => {
      const def = TRAP_CATALOG[type]
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'trap-type-btn'
      if (trapDraftType === type) btn.classList.add('is-active')
      btn.appendChild(createTrapIconSvg(type, 13))
      const span = document.createElement('span')
      span.textContent = def.label
      btn.appendChild(span)
      if (type === 'lock_color' && !lockAllowed) {
        btn.disabled = true
        btn.title = '現在のルールでは色封印を使うと手詰まりになるため選べません'
      }
      btn.addEventListener('click', () => {
        trapDraftType = type
        renderMakerSetupView(engine.getState())
      })
      return btn
    })
    makerTrapTypesEl.replaceChildren(...typeBtns)

    const activeDef = TRAP_CATALOG[trapDraftType]
    makerTrapDescEl.replaceChildren(createTrapIconSvg(trapDraftType, 13))
    const descText = document.createElement('span')
    descText.textContent = `${activeDef.label}: ${activeDef.shortDesc}`
    makerTrapDescEl.appendChild(descText)

    const slotTabs: HTMLElement[] = []
    for (let i = 0; i < state.config.codeLength; i++) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'tab-btn'
      if (trapDraftSlot === i) btn.classList.add('is-active')
      btn.textContent = `${i + 1}桁目`
      btn.addEventListener('click', () => {
        trapDraftSlot = i
        if (trapDraftColor !== null && trapDraftColor === state.setupSecret[i]) {
          trapDraftColor = null
        }
        renderMakerSetupView(engine.getState())
      })
      slotTabs.push(btn)
    }
    makerTrapSlotsEl.replaceChildren(...slotTabs)

    const answerAtSlot = state.setupSecret[trapDraftSlot]
    if (
      trapDraftColor !== null &&
      (trapDraftColor === answerAtSlot || trapDraftColor >= state.config.colorCount)
    ) {
      trapDraftColor = null
    }

    const trapColorBtns: HTMLElement[] = []
    for (let c = 0; c < state.config.colorCount; c++) {
      const pc = getPaletteColor(c)
      const isAnswer = answerAtSlot === c
      const alreadyTrapped = state.setupTraps.some(
        (t) => t.slotIndex === trapDraftSlot && t.colorId === c,
      )
      trapColorBtns.push(
        createCoinButton(c, {
          label: isAnswer ? '正' : alreadyTrapped ? '済' : pc.name,
          disabled: isAnswer || alreadyTrapped,
          trapSelected: trapDraftColor === c && !isAnswer && !alreadyTrapped,
          onClick: () => {
            trapDraftColor = c
            renderMakerSetupView(engine.getState())
          },
        }),
      )
    }
    makerTrapColorsEl.replaceChildren(...trapColorBtns)

    btnMakerAddTrap.disabled =
      state.setupTraps.length >= state.config.trapCount || answerAtSlot === null
    btnMakerClearTraps.disabled = state.setupTraps.length === 0
  }

  if (state.setupTraps.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'kpi-label'
    empty.textContent = 'トラップ札はまだセットされていません。'
    makerTrapListEl.replaceChildren(empty)
  } else {
    const items = state.setupTraps.map((trap) => {
      const def = TRAP_CATALOG[trap.type]
      const item = document.createElement('div')
      item.className = 'maker-trap-item'

      const left = document.createElement('div')
      left.className = 'maker-trap-item-left'
      const pos = document.createElement('span')
      pos.className = 'mono-text'
      pos.textContent = `${trap.slotIndex + 1}桁`
      left.appendChild(pos)
      left.appendChild(createPegElement(trap.colorId, { small: true }))
      left.appendChild(createTrapIconSvg(trap.type, 13))
      const desc = document.createElement('span')
      desc.textContent = `${def.label}（${def.shortDesc}）`
      left.appendChild(desc)

      const delBtn = document.createElement('button')
      delBtn.type = 'button'
      delBtn.className = 'btn btn-danger-outline btn-sm'
      delBtn.textContent = '削除'
      delBtn.addEventListener('click', () => engine.removeSetupTrap(trap.id))

      item.appendChild(left)
      item.appendChild(delBtn)
      return item
    })
    makerTrapListEl.replaceChildren(...items)
  }

  const aiBtns = AI_LEVELS.map((ai) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'preset-btn'
    if (state.aiLevel === ai.id) btn.classList.add('is-active')

    const title = document.createElement('span')
    title.className = 'preset-btn-title'
    title.textContent = ai.label
    const desc = document.createElement('span')
    desc.className = 'preset-btn-desc'
    desc.textContent = ai.desc

    btn.appendChild(title)
    btn.appendChild(desc)
    btn.addEventListener('click', () => engine.setAiLevel(ai.id))
    return btn
  })
  makerAiLevelsEl.replaceChildren(...aiBtns)

  btnMakerStart.disabled = !state.setupSecret.every((c) => c !== null)
}

function renderBreakerDock(state: GameState): void {
  // All Breaker medallion selection, slot picking, and action buttons live directly on the tabletop stage
  breakerDockEl.hidden = true
  const isPlaying = state.role === 'breaker' && state.status === 'playing'
  btnGiveUp.disabled = !isPlaying
}

function renderMakerPlayDock(state: GameState): void {
  if (state.role !== 'maker' || state.phase !== 'playing') {
    makerPlayDockEl.hidden = true
    return
  }
  makerPlayDockEl.hidden = false
  const isPlaying = state.status === 'playing'
  btnAiStep.disabled = !isPlaying
  btnAiAuto.disabled = !isPlaying
  btnAiAuto.textContent = aiAutoTimer !== null ? '一時停止' : '自動進行'
  btnAiSkip.disabled = !isPlaying
  btnMakerEdit.textContent = isPlaying ? '出題し直す' : 'もう1回出題'
}

function renderRelicStrip(state: GameState): void {
  const showStrip = state.role === 'breaker' && state.phase === 'playing'
  relicStripEl.hidden = !showStrip
  adBannerSlotEl.hidden = progression.adFreeOwned || progression.proPassOwned
  if (!showStrip) return

  const nextTurn = state.history.length + 1
  const prefix = isDailyMatch ? '[デイリー] ' : ''
  if (visualPrefs.dealerId === 'valenti') {
    dealerGimmickPillEl.textContent = `${prefix}${DEALER_PROFILES.valenti.gimmickLabel}`
  } else if (visualPrefs.dealerId === 'aurelius') {
    const noiseNext = nextTurn >= 2 && nextTurn % 2 === 0
    dealerGimmickPillEl.textContent = noiseNext
      ? `${prefix}次ターン: VHSノイズ（判定隠蔽）`
      : `${prefix}偶数手ノイズ / 逆行無料+1`
  } else {
    const lucky = rollKainTacticalDie(nextTurn, state.config.colorCount, matchSalt)
    const luckyCol = getPaletteColor(lucky)
    dealerGimmickPillEl.textContent = `${prefix}幸運ダイス: ${luckyCol.name}（罠無効）`
  }

  chipBalanceLabelEl.textContent = `${progression.chips}C`

  const today = getDailyDateKey()
  const dailyDone = progression.dailyCompletedDates.includes(today)
  btnDailyChallenge.textContent = dailyDone ? 'デイリー済' : isDailyMatch ? 'デイリー中' : 'デイリー'
  btnDailyChallenge.classList.toggle('is-active', isDailyMatch)
  btnDailyChallenge.classList.toggle('is-done', dailyDone)

  const isPlaying = state.status === 'playing'
  const btns = RELIC_IDS.map((id) => {
    const def = RELIC_CATALOG[id]
    const used = relicUsesThisMatch[id]
    const freeLimit = getFreeRelicLimit(id)
    const freeLeft = Math.max(0, freeLimit - used)

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'relic-btn'
    btn.dataset.relicId = id
    btn.title = `${def.name}: ${def.desc}`

    const disabledByRule =
      !isPlaying || (id === 'pocket_watch' && state.history.length === 0)
    btn.disabled = disabledByRule

    const top = document.createElement('span')
    top.className = 'relic-btn-top'
    const glyph = document.createElement('span')
    glyph.className = 'relic-glyph'
    glyph.textContent = def.glyph
    const name = document.createElement('span')
    name.className = 'relic-name'
    name.textContent = def.shortName
    top.appendChild(glyph)
    top.appendChild(name)

    const cost = document.createElement('span')
    cost.className = 'relic-cost mono-text' + (freeLeft > 0 ? ' is-free' : '')
    cost.textContent = freeLeft > 0 ? `無料×${freeLeft}` : `${def.chipCost}C`

    btn.appendChild(top)
    btn.appendChild(cost)
    btn.addEventListener('click', () => activateRelic(id))
    return btn
  })
  relicButtonsEl.replaceChildren(...btns)
}

function startDailyChallenge(): void {
  stopAiAuto()
  forcedMood = null
  banterOverrideLine = `本日(${getDailyDateKey()})のデイリーチャレンジ開始！固定シードの心理戦、クリアで+60Cボーナスだ。`
  lastInteractionAt = Date.now()
  resetMatchMeta(true)
  soundEngine.playButtonClick(visualPrefs.dealerId)
  if (engine.getState().role !== 'breaker') {
    engine.setRole('breaker', getDailyChallengeSeed())
  } else {
    engine.startNewGame(undefined, getDailyChallengeSeed())
  }
  closeShopModal()
  closeSettingsModal()
}

async function purchaseShopProduct(product: ShopProduct): Promise<void> {
  if (product.id === 'ad_free' && progression.adFreeOwned) return
  if (product.id === 'pro_pass' && progression.proPassOwned) return

  const res = await purchaseNativeProduct(product.iosProductId)
  if (!res.ok) {
    banterOverrideLine = `購入処理が中断されたようだ…（${res.error ?? 'キャンセル'}）`
    render(engine.getState(), false)
    return
  }

  soundEngine.playRelicActivate()
  void hapticVictory()
  if (product.id === 'ad_free') {
    progression = {
      ...progression,
      adFreeOwned: true,
      chips: Math.min(999_999, progression.chips + 200),
    }
  } else if (product.id === 'pro_pass') {
    progression = {
      ...progression,
      adFreeOwned: true,
      proPassOwned: true,
      chips: Math.min(999_999, progression.chips + 500),
    }
  } else if (product.id === 'chip_pack_s') {
    progression = {
      ...progression,
      chips: Math.min(999_999, progression.chips + 300),
      relicPacksPurchased: progression.relicPacksPurchased + 1,
    }
  } else if (product.id === 'chip_pack_l') {
    progression = {
      ...progression,
      chips: Math.min(999_999, progression.chips + 1200),
      relicPacksPurchased: progression.relicPacksPurchased + 1,
    }
  }
  saveProgression(progression)
  void syncAdBannerVisibility(progression.adFreeOwned || progression.proPassOwned)
  banterOverrideLine = `『${product.title}』を適用したぞ！（所持チップ: ${progression.chips}C）`
  renderShopModal()
  render(engine.getState(), false)
}

function renderShopModal(): void {
  const today = getDailyDateKey()
  const dailyDone = progression.dailyCompletedDates.includes(today)

  const summaryWrap = document.createElement('div')
  summaryWrap.className = 'shop-summary-grid'

  const kpis: ReadonlyArray<readonly [string, string]> = [
    ['所持チップ', `${progression.chips}C`],
    ['通算勝利', `${progression.totalWins}勝`],
    ['現在 / 最高連勝', `${progression.currentStreak} / ${progression.bestStreak}`],
    ['本日のデイリー', dailyDone ? 'クリア済' : '未挑戦'],
  ]
  for (const [label, val] of kpis) {
    const card = document.createElement('div')
    card.className = 'kpi-card'
    const l = document.createElement('span')
    l.className = 'kpi-label'
    l.textContent = label
    const v = document.createElement('span')
    v.className = 'kpi-value'
    v.textContent = val
    card.appendChild(l)
    card.appendChild(v)
    summaryWrap.appendChild(card)
  }

  const badgeRow = document.createElement('div')
  badgeRow.className = 'shop-dealer-badges'
  for (const dId of DEALER_IDS) {
    const defeated = progression.defeatedDealers.includes(dId)
    const pill = document.createElement('span')
    pill.className = 'dealer-badge-pill' + (defeated ? ' is-cleared' : '')
    pill.textContent = `${DEALER_PROFILES[dId].displayName}: ${defeated ? '撃破済' : '未撃破'}`
    badgeRow.appendChild(pill)
  }

  shopProgressSummaryEl.replaceChildren(summaryWrap, badgeRow)
  btnShopDaily.textContent = dailyDone
    ? `本日(${today})のデイリーにもう一度挑む`
    : `本日(${today})のデイリーに挑戦（+60C）`

  const cards = SHOP_PRODUCTS.map((prod) => {
    const owned =
      (prod.id === 'ad_free' && progression.adFreeOwned) ||
      (prod.id === 'pro_pass' && progression.proPassOwned)

    const card = document.createElement('div')
    card.className = 'shop-product-card' + (owned ? ' is-owned' : '')

    const head = document.createElement('div')
    head.className = 'shop-product-head'
    const title = document.createElement('span')
    title.className = 'shop-product-title'
    title.textContent = prod.title
    const badge = document.createElement('span')
    badge.className = 'shop-product-badge'
    badge.textContent = owned ? '解放済' : prod.badge
    head.appendChild(title)
    head.appendChild(badge)

    const desc = document.createElement('p')
    desc.className = 'shop-product-desc'
    desc.textContent = prod.desc

    const foot = document.createElement('div')
    foot.className = 'shop-product-foot'
    const price = document.createElement('span')
    price.className = 'shop-product-price mono-text'
    price.textContent = prod.priceLabel

    const buyBtn = document.createElement('button')
    buyBtn.type = 'button'
    buyBtn.className = owned ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm'
    buyBtn.disabled = owned
    buyBtn.textContent = owned ? '購入済み' : '解放（テスト購入）'
    buyBtn.addEventListener('click', () => purchaseShopProduct(prod))

    foot.appendChild(price)
    foot.appendChild(buyBtn)
    card.appendChild(head)
    card.appendChild(desc)
    card.appendChild(foot)
    return card
  })
  shopProductListEl.replaceChildren(...cards)
}

function openShopModal(): void {
  renderShopModal()
  modalShop.hidden = false
}

function closeShopModal(): void {
  modalShop.hidden = true
}

function render(state: GameState, triggerFlash = false): void {
  if (
    state.role !== 'maker' ||
    state.phase !== 'playing' ||
    state.status !== 'playing'
  ) {
    stopAiAuto()
  }

  if (state.role !== lastRenderedRole || state.phase !== lastRenderedPhase) {
    lastRenderedHistoryLen = 0
    lastRenderedRole = state.role
    lastRenderedPhase = state.phase
  }

  ruleSummaryEl.textContent = formatRuleSummary(state.config)
  renderRoleBar(state)
  renderStageAndProps(state, triggerFlash)
  renderSecretBar(state)
  renderRelicStrip(state)
  renderHistory(state)
  renderMakerSetupView(state)

  if (state.lastError) {
    errorBannerEl.hidden = false
    errorBannerEl.textContent = state.lastError
  } else {
    errorBannerEl.hidden = true
    errorBannerEl.textContent = ''
  }

  renderBreakerDock(state)
  renderMakerPlayDock(state)
}

function renderGalleryModal(): void {
  const palModes: PaletteMode[] = ['auto', ...STAGE_PALETTE_IDS]
  const palBtns = palModes.map((mode) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'gal-pal-btn' + (visualPrefs.paletteMode === mode ? ' is-active' : '')

    const name = document.createElement('span')
    name.className = 'gal-pal-name'
    name.textContent = mode === 'auto' ? '自動（状況連動シフト）' : STAGE_PALETTES[mode].name
    btn.appendChild(name)

    const bar = document.createElement('div')
    bar.className = 'gal-pal-bar'
    const swatches =
      mode === 'auto'
        ? ['#d8c498', '#ffd629', '#8822e0', '#e81a38', '#24ecff']
        : STAGE_PALETTES[mode].swatchBar
    swatches.forEach((hex) => {
      const seg = document.createElement('span')
      seg.style.backgroundColor = hex
      bar.appendChild(seg)
    })
    btn.appendChild(bar)

    const outfit = document.createElement('span')
    outfit.className = 'gal-pal-outfit'
    outfit.textContent =
      mode === 'auto' ? '盤面の緊張に応じて A→J1〜J6 へ切替' : STAGE_PALETTES[mode].outfitSummary
    btn.appendChild(outfit)

    btn.addEventListener('click', () => setPaletteMode(mode, true))
    return btn
  })
  galleryPalettesEl.replaceChildren(...palBtns)

  const activeDealer = DEALER_PROFILES[visualPrefs.dealerId]
  galleryMoodsLabelEl.textContent = `${activeDealer.displayName}（${activeDealer.name}）表情プレビュー（全${activeDealer.availableMoods.length}種・クリックで舞台に反映）`

  const moodCards = activeDealer.availableMoods.map((mood, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'gal-mood-card' + (forcedMood === mood ? ' is-active' : '')
    btn.dataset.galleryMood = mood

    const img = document.createElement('img')
    img.className = 'gallery-thumb'
    img.src = getDealerSpriteUrl(visualPrefs.dealerId, mood)
    img.alt = MOOD_LABELS[mood]
    img.draggable = false
    btn.appendChild(img)

    const lbl = document.createElement('span')
    lbl.className = 'gal-mood-label'
    lbl.textContent = `${idx + 1}. ${MOOD_LABELS[mood]}`
    btn.appendChild(lbl)

    btn.addEventListener('click', () => {
      forcedMood = mood
      render(
        engine.getState(),
        mood === 'meltdown' ||
          mood === 'breakdown' ||
          mood === 'soul_drain' ||
          mood === 'utter_defeat',
      )
      renderGalleryModal()
    })
    return btn
  })
  galleryMoodsEl.replaceChildren(...moodCards)
}

function openGalleryModal(): void {
  renderGalleryModal()
  modalGallery.hidden = false
}

function closeGalleryModal(): void {
  modalGallery.hidden = true
}

function renderSettingsModal(): void {
  const presetBtns: HTMLElement[] = []
  for (const key of ['easy', 'normal', 'hard', 'expert'] as const) {
    const def = PRESETS[key]
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'preset-btn'
    if (draftConfig.presetId === key) btn.classList.add('is-active')

    const title = document.createElement('span')
    title.className = 'preset-btn-title'
    title.textContent = def.label
    const desc = document.createElement('span')
    desc.className = 'preset-btn-desc'
    desc.textContent = def.description

    btn.appendChild(title)
    btn.appendChild(desc)
    btn.addEventListener('click', () => {
      draftConfig = { ...def.config }
      renderSettingsModal()
    })
    presetBtns.push(btn)
  }
  presetButtonsEl.replaceChildren(...presetBtns)

  cfgLengthInput.value = String(draftConfig.codeLength)
  cfgLengthVal.textContent = `${draftConfig.codeLength}桁`
  cfgColorsInput.value = String(draftConfig.colorCount)
  cfgColorsVal.textContent = `${draftConfig.colorCount}色`
  cfgDuplicatesInput.checked = draftConfig.allowDuplicates
  cfgAttemptsInput.value = String(draftConfig.maxAttempts)
  cfgAttemptsVal.textContent = `${draftConfig.maxAttempts}回`
  cfgTrapsInput.value = String(draftConfig.trapCount)
  cfgTrapsVal.textContent = draftConfig.trapCount === 0 ? '0枚 (なし)' : `${draftConfig.trapCount}枚`

  const totalSpace = countTotalSearchSpace(draftConfig)
  const modeNote =
    totalSpace > EXACT_CANDIDATE_ENUM_LIMIT
      ? '（10万通り超のため候補数・おすすめ手は対象外）'
      : '（候補数・おすすめ手対応）'
  settingsTotalSpaceEl.textContent = `全パターン数: ${totalSpace.toLocaleString('ja-JP')}通り ${modeNote}`
}

function openSettingsModal(): void {
  const state = engine.getState()
  draftConfig = { ...state.config }
  btnGiveUp.disabled = state.role !== 'breaker' || state.status !== 'playing'
  renderRoleBar(state)
  renderPaletteStrip()
  toggleCrtEl.checked = visualPrefs.crt
  renderSettingsModal()
  modalSettings.hidden = false
}

function closeSettingsModal(): void {
  modalSettings.hidden = true
}

function renderBucketStats(bucket: BucketStats, isMakerTab: boolean): void {
  const winRate =
    bucket.played > 0 ? `${Math.round((bucket.won / bucket.played) * 100)}%` : '—'

  const items: ReadonlyArray<readonly [string, string]> = isMakerTab
    ? [
        ['防衛戦数', String(bucket.played)],
        ['防衛成功', String(bucket.won)],
        ['防衛率', winRate],
        ['現在連勝', String(bucket.currentStreak)],
        ['最高連勝', String(bucket.bestStreak)],
      ]
    : [
        ['プレイ数', String(bucket.played)],
        ['勝利数', String(bucket.won)],
        ['勝率', winRate],
        ['現在連勝', String(bucket.currentStreak)],
        ['最高連勝', String(bucket.bestStreak)],
        ['最短消費', bucket.bestAttempts !== null ? `${bucket.bestAttempts}回` : '—'],
        [
          '平均消費',
          bucket.won > 0 ? `${(bucket.totalAttemptsOnWin / bucket.won).toFixed(2)}回` : '—',
        ],
        ['ヒントなし勝利', String(bucket.noHintWins)],
      ]

  statsKpisEl.replaceChildren(
    ...items.map(([label, value]) => {
      const card = document.createElement('div')
      card.className = 'kpi-card'
      const lbl = document.createElement('span')
      lbl.className = 'kpi-label'
      lbl.textContent = label
      const val = document.createElement('span')
      val.className = 'kpi-value'
      val.textContent = value
      card.appendChild(lbl)
      card.appendChild(val)
      return card
    }),
  )

  if (isMakerTab) {
    statsDistSectionEl.hidden = true
    return
  }
  statsDistSectionEl.hidden = false

  const distEntries = Object.entries(bucket.attemptDistribution)
    .map(([k, v]) => [Number(k), v] as const)
    .filter(([k, v]) => Number.isFinite(k) && v > 0)
    .sort((a, b) => a[0] - b[0])

  if (distEntries.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'kpi-label'
    empty.textContent = 'まだクリア記録がありません。'
    statsDistributionEl.replaceChildren(empty)
    return
  }

  const maxCount = Math.max(...distEntries.map(([, v]) => v))
  statsDistributionEl.replaceChildren(
    ...distEntries.map(([attempts, count]) => {
      const row = document.createElement('div')
      row.className = 'dist-row'
      const lbl = document.createElement('span')
      lbl.className = 'mono-text'
      lbl.textContent = `${attempts}回`
      const barWrap = document.createElement('div')
      barWrap.className = 'dist-bar-wrap'
      const fill = document.createElement('div')
      fill.className = 'dist-bar-fill'
      fill.style.width = `${Math.max(6, Math.round((count / maxCount) * 100))}%`
      barWrap.appendChild(fill)
      const cnt = document.createElement('span')
      cnt.className = 'mono-text'
      cnt.textContent = String(count)
      row.appendChild(lbl)
      row.appendChild(barWrap)
      row.appendChild(cnt)
      return row
    }),
  )
}

function renderRecentHistory(store: StatsStore): void {
  if (store.recentHistory.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'kpi-label'
    empty.textContent = '対局履歴はまだありません。'
    statsRecentEl.replaceChildren(empty)
    return
  }

  statsRecentEl.replaceChildren(
    ...store.recentHistory.map((item) => {
      const row = document.createElement('div')
      row.className = 'recent-row'
      const left = document.createElement('div')
      left.className = 'recent-left'

      const badge = document.createElement('span')
      badge.className = item.won ? 'badge-win' : 'badge-loss'
      badge.textContent =
        item.role === 'maker'
          ? item.won
            ? '防衛WIN'
            : '解読LOSE'
          : item.won
            ? 'WIN'
            : 'LOSE'
      left.appendChild(badge)

      const roleTag = document.createElement('span')
      roleTag.className = 'kpi-label'
      if (item.role === 'maker') {
        const aiLabel = AI_LEVELS.find((a) => a.id === item.aiLevel)?.label ?? 'AI'
        roleTag.textContent = `[出題・${aiLabel}]`
      } else {
        roleTag.textContent = `[解読・${BUCKET_LABELS[item.presetId]}]`
      }
      left.appendChild(roleTag)

      const meta = document.createElement('span')
      meta.className = 'mono-text'
      meta.textContent = `${item.attemptsUsed}/${item.maxAttempts}回`
      left.appendChild(meta)

      if (item.trapsTriggered > 0) {
        const trapSpan = document.createElement('span')
        trapSpan.className = 'kpi-label'
        trapSpan.textContent = `罠${item.trapsTriggered}`
        left.appendChild(trapSpan)
      }

      if (item.hintsUsed > 0) {
        const hintSpan = document.createElement('span')
        hintSpan.className = 'kpi-label'
        hintSpan.textContent = `ヒント${item.hintsUsed}`
        left.appendChild(hintSpan)
      }

      const secretWrap = document.createElement('div')
      secretWrap.className = 'hint-preview'
      for (const c of item.secret) {
        secretWrap.appendChild(createPegElement(c, { small: true }))
      }

      row.appendChild(left)
      row.appendChild(secretWrap)
      return row
    }),
  )
}

function renderStatsModal(): void {
  const store = engine.getStats()
  const keys: StatsBucketKey[] = ['overall', ...PRESET_ORDER, 'maker']
  statsTabsEl.replaceChildren(
    ...keys.map((key) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'tab-btn'
      if (key === activeStatsTab) btn.classList.add('is-active')
      btn.textContent = BUCKET_LABELS[key]
      btn.addEventListener('click', () => {
        activeStatsTab = key
        renderStatsModal()
      })
      return btn
    }),
  )

  const bucket =
    activeStatsTab === 'overall'
      ? store.overall
      : activeStatsTab === 'maker'
        ? store.maker
        : store.byPreset[activeStatsTab]
  renderBucketStats(bucket, activeStatsTab === 'maker')
  renderRecentHistory(store)

  btnStatsReset.textContent = statsResetPending
    ? '本当にリセット？（もう一度押す）'
    : '戦績リセット'
}

function openStatsModal(): void {
  statsResetPending = false
  renderStatsModal()
  modalStats.hidden = false
}

function closeStatsModal(): void {
  statsResetPending = false
  modalStats.hidden = true
}

// Zoom prevention
document.addEventListener('dblclick', (e) => e.preventDefault())
window.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false })

// Wire CRT / Assist / Sound toggles
toggleCrtEl.addEventListener('change', () => {
  visualPrefs = { ...visualPrefs, crt: toggleCrtEl.checked }
  saveVisualPrefs(visualPrefs)
  crtStageEl.classList.toggle('is-crt', visualPrefs.crt)
})
toggleAssistEl.addEventListener('change', () => {
  visualPrefs = { ...visualPrefs, assistElimination: toggleAssistEl.checked }
  saveVisualPrefs(visualPrefs)
  render(engine.getState(), false)
})
toggleBgmEl.addEventListener('change', () => {
  visualPrefs = { ...visualPrefs, bgmEnabled: toggleBgmEl.checked }
  saveVisualPrefs(visualPrefs)
  soundEngine.setBgmEnabled(visualPrefs.bgmEnabled)
})
toggleSeEl.addEventListener('change', () => {
  visualPrefs = { ...visualPrefs, seEnabled: toggleSeEl.checked }
  saveVisualPrefs(visualPrefs)
  soundEngine.setSeEnabled(visualPrefs.seEnabled)
  if (visualPrefs.seEnabled) soundEngine.playButtonClick(visualPrefs.dealerId)
})

// Wire Role bar (inside Settings)
btnRoleBreaker.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.setRole('breaker')
  closeSettingsModal()
})
btnRoleMaker.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.setRole('maker')
  closeSettingsModal()
})

// Wire Breaker
btnBackspace.addEventListener('click', () => engine.backspace())
btnClear.addEventListener('click', () => engine.clearCurrentGuess())
btnCopyLast.addEventListener('click', () => engine.copyLastGuess())
btnSubmit.addEventListener('click', () => {
  submitTurnWithAudio()
})
btnGiveUp.addEventListener('click', () => {
  forcedMood = null
  banterOverrideLine = null
  soundEngine.playDefeat()
  engine.giveUp()
  closeSettingsModal()
})
btnNewGame.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  banterOverrideLine = null
  lastInteractionAt = Date.now()
  resetMatchMeta(false)
  soundEngine.playButtonClick(visualPrefs.dealerId)
  engine.startNewGame()
  closeSettingsModal()
})

// Wire Daily Challenge & Shop Modal
btnDailyChallenge.addEventListener('click', () => startDailyChallenge())
btnOpenShop.addEventListener('click', () => {
  soundEngine.playButtonClick(visualPrefs.dealerId)
  openShopModal()
})
btnShopDaily.addEventListener('click', () => startDailyChallenge())
btnShopRestore.addEventListener('click', () => {
  soundEngine.playButtonClick(visualPrefs.dealerId)
  void hapticButton()
  void (async () => {
    const res = await restoreNativePurchases()
    progression = loadProgression()
    if (res.ok && res.restoredProductIds && res.restoredProductIds.length > 0) {
      const hasAdFree = res.restoredProductIds.includes('com.codegambit.app.adfree')
      const hasProPass = res.restoredProductIds.includes('com.codegambit.app.propass')
      if (hasAdFree || hasProPass) {
        progression = {
          ...progression,
          adFreeOwned: progression.adFreeOwned || hasAdFree || hasProPass,
          proPassOwned: progression.proPassOwned || hasProPass,
        }
        saveProgression(progression)
      }
    }
    void syncAdBannerVisibility(progression.adFreeOwned || progression.proPassOwned)
    banterOverrideLine = res.ok
      ? '購入情報を復元・同期したぞ！'
      : `購入の復元に失敗したようだ…（${res.error ?? '通信エラー'}）`
    renderShopModal()
    render(engine.getState(), false)
  })()
})
btnShopClose.addEventListener('click', closeShopModal)
btnShopDone.addEventListener('click', closeShopModal)
modalShop.addEventListener('click', (e) => {
  if (e.target === modalShop) closeShopModal()
})

// Wire Maker setup
btnMakerRandSecret.addEventListener('click', () => engine.randomizeSetupSecret())
btnMakerClearSecret.addEventListener('click', () => {
  trapDraftColor = null
  engine.clearSetupSecret()
})
btnMakerEnableTraps.addEventListener('click', () => engine.updateConfig({ trapCount: 2 }))
btnMakerAddTrap.addEventListener('click', () => {
  if (trapDraftColor === null) {
    const state = engine.getState()
    const ans = state.setupSecret[trapDraftSlot]
    const firstValid = Array.from({ length: state.config.colorCount }, (_, c) => c).find(
      (c) =>
        c !== ans &&
        !state.setupTraps.some((t) => t.slotIndex === trapDraftSlot && t.colorId === c),
    )
    if (firstValid !== undefined) trapDraftColor = firstValid
    else return
  }
  if (engine.addSetupTrap(trapDraftType, trapDraftSlot, trapDraftColor)) {
    trapDraftColor = null
  }
})
btnMakerRandTraps.addEventListener('click', () => {
  trapDraftColor = null
  engine.randomizeSetupTraps()
})
btnMakerClearTraps.addEventListener('click', () => {
  trapDraftColor = null
  engine.clearSetupTraps()
})
btnMakerStart.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.startMakerMatch()
})

// Wire Maker play
btnAiStep.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.stepAiTurn()
})
btnAiAuto.addEventListener('click', () => {
  if (aiAutoTimer !== null) {
    stopAiAuto()
    render(engine.getState())
    return
  }
  const cur = engine.getState()
  if (cur.role !== 'maker' || cur.phase !== 'playing' || cur.status !== 'playing') return
  forcedMood = null
  engine.stepAiTurn()
  if (engine.getState().status === 'playing') {
    aiAutoTimer = window.setInterval(() => {
      const s = engine.getState()
      if (s.role !== 'maker' || s.phase !== 'playing' || s.status !== 'playing') {
        stopAiAuto()
        return
      }
      engine.stepAiTurn()
    }, 650)
    render(engine.getState())
  }
})
btnAiSkip.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.runAiToEnd()
})
btnMakerEdit.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.returnToMakerSetup()
})

// Wire Gallery modal (opened from Settings)
btnOpenGallery.addEventListener('click', () => {
  closeSettingsModal()
  openGalleryModal()
})
btnGalleryClose.addEventListener('click', closeGalleryModal)
btnGalleryDone.addEventListener('click', closeGalleryModal)
btnGalleryClearMood.addEventListener('click', () => {
  forcedMood = null
  render(engine.getState())
  renderGalleryModal()
})
modalGallery.addEventListener('click', (e) => {
  if (e.target === modalGallery) closeGalleryModal()
})

// Wire Settings modal
btnOpenSettings.addEventListener('click', openSettingsModal)
btnSettingsClose.addEventListener('click', closeSettingsModal)
btnSettingsCancel.addEventListener('click', closeSettingsModal)
modalSettings.addEventListener('click', (e) => {
  if (e.target === modalSettings) closeSettingsModal()
})

function updateDraftFromControls(): void {
  draftConfig = normalizeConfig({
    presetId: 'custom',
    codeLength: Number(cfgLengthInput.value),
    colorCount: Number(cfgColorsInput.value),
    allowDuplicates: cfgDuplicatesInput.checked,
    maxAttempts: Number(cfgAttemptsInput.value),
    trapCount: Number(cfgTrapsInput.value),
  })
  renderSettingsModal()
}

cfgLengthInput.addEventListener('input', updateDraftFromControls)
cfgColorsInput.addEventListener('input', updateDraftFromControls)
cfgDuplicatesInput.addEventListener('change', updateDraftFromControls)
cfgAttemptsInput.addEventListener('input', updateDraftFromControls)
cfgTrapsInput.addEventListener('input', updateDraftFromControls)

btnSettingsApply.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  resetMatchMeta(false)
  engine.updateConfig(draftConfig)
  closeSettingsModal()
})

// Wire Stats modal (opened from Settings)
btnOpenStats.addEventListener('click', () => {
  closeSettingsModal()
  openStatsModal()
})
btnStatsClose.addEventListener('click', closeStatsModal)
btnStatsDone.addEventListener('click', closeStatsModal)
modalStats.addEventListener('click', (e) => {
  if (e.target === modalStats) closeStatsModal()
})
btnStatsReset.addEventListener('click', () => {
  if (!statsResetPending) {
    statsResetPending = true
    renderStatsModal()
    return
  }
  engine.resetStats()
  statsResetPending = false
  renderStatsModal()
})

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!modalShop.hidden) {
      closeShopModal()
      return
    }
    if (!modalGallery.hidden) {
      closeGalleryModal()
      return
    }
    if (!modalSettings.hidden) {
      closeSettingsModal()
      return
    }
    if (!modalStats.hidden) {
      closeStatsModal()
      return
    }
  }

  if (!modalShop.hidden || !modalGallery.hidden || !modalSettings.hidden || !modalStats.hidden) {
    return
  }

  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
  ) {
    return
  }

  const state = engine.getState()
  if (state.role === 'maker' && state.phase === 'setup') {
    if (e.key >= '1' && e.key <= '9') {
      const colorId = Number(e.key) - 1
      if (colorId < state.config.colorCount) {
        e.preventDefault()
        engine.pushSetupSecretColor(colorId)
      }
    } else if (e.key === '0' && state.config.colorCount >= 10) {
      e.preventDefault()
      engine.pushSetupSecretColor(9)
    } else if (e.key === 'Backspace') {
      e.preventDefault()
      engine.backspaceSetupSecret()
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      engine.selectSetupSlot(Math.max(0, state.setupSelectedSlot - 1))
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      engine.selectSetupSlot(Math.min(state.config.codeLength - 1, state.setupSelectedSlot + 1))
    } else if (e.key === 'Escape') {
      e.preventDefault()
      engine.clearSetupSecret()
    }
    return
  }

  if (state.role !== 'breaker' || state.status !== 'playing') return

  if (e.key >= '1' && e.key <= '9') {
    const colorId = Number(e.key) - 1
    if (colorId < state.config.colorCount) {
      e.preventDefault()
      engine.pushColor(colorId)
    }
  } else if (e.key === '0' && state.config.colorCount >= 10) {
    e.preventDefault()
    engine.pushColor(9)
  } else if (e.key === 'Backspace') {
    e.preventDefault()
    engine.backspace()
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    engine.selectSlot(Math.max(0, state.selectedSlot - 1))
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    engine.selectSlot(Math.min(state.config.codeLength - 1, state.selectedSlot + 1))
  } else if (e.key === 'Enter') {
    e.preventDefault()
    submitTurnWithAudio()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    engine.clearCurrentGuess()
  }
})

// Debug entry point
interface MastermindDebugApi {
  engine: MastermindEngine
  state: () => GameState
  stats: () => StatsStore
  progression: () => ProgressionStore
  secret: () => readonly ColorId[]
  traps: () => readonly TrapCard[]
  dealer: () => DealerReaction | null
  dealerPreloaded: () => PreloadEntry[]
  stageLayout: () => StageInteractiveLayout
  stageClick: (cx: number, cy: number) => boolean
  setDealer: (dealerId: DealerId) => DealerId
  getDealer: () => DealerId
  setCoinStyle: (style: CoinFaceStyle) => CoinFaceStyle
  getCoinStyle: () => CoinFaceStyle
  setPalette: (mode: PaletteMode) => StagePaletteId
  getPalette: () => { mode: PaletteMode; active: StagePaletteId }
  previewMood: (mood: DealerMood | null) => DealerReaction | null
  newGame: (config?: Partial<GameConfig>, seed?: number) => GameState
  startDaily: () => GameState
  useRelic: (id: RelicId) => boolean
  openShop: () => void
  closeShop: () => void
  setAssist: (assist: Partial<AssistSettings>) => GameState
  setRole: (role: GameRole, seed?: number) => GameState
  setAiLevel: (level: AiLevel) => GameState
  submit: (guess?: readonly ColorId[]) => GuessEntry | null
  requestHint: () => ReturnType<MastermindEngine['requestOptimalHint']>
  requestReveal: () => ReturnType<MastermindEngine['requestRevealHint']>
  startMakerMatch: (seed?: number) => boolean
  stepAi: () => GuessEntry | null
  runAi: () => GuessEntry[]
  resetStats: () => StatsStore
}

declare global {
  interface Window {
    __mastermind?: MastermindDebugApi
  }
}

window.__mastermind = {
  engine,
  state: () => engine.getState(),
  stats: () => engine.getStats(),
  progression: () => progression,
  secret: () => engine.getSecret(),
  traps: () => engine.getTraps(),
  dealer: () => lastDealerReaction,
  dealerPreloaded: () => stageRenderer.getPreloadStatuses(),
  stageLayout: () => stageRenderer.getInteractiveLayout(),
  stageClick: (cx, cy) => stageRenderer.clickAtCanvas(cx, cy),
  setDealer: (dealerId) => {
    setDealer(dealerId, true)
    return visualPrefs.dealerId
  },
  getDealer: () => visualPrefs.dealerId,
  setCoinStyle: (style) => {
    setCoinStyle(style)
    return visualPrefs.coinFaceStyle
  },
  getCoinStyle: () => visualPrefs.coinFaceStyle,
  setPalette: (mode) => {
    setPaletteMode(mode, true)
    return activePaletteId
  },
  getPalette: () => ({ mode: visualPrefs.paletteMode, active: activePaletteId }),
  previewMood: (mood) => {
    forcedMood = mood
    render(engine.getState(), mood !== null)
    return lastDealerReaction
  },
  newGame: (config, seed) => {
    forcedMood = null
    resetMatchMeta(false)
    return engine.startNewGame(config, seed)
  },
  startDaily: () => {
    startDailyChallenge()
    return engine.getState()
  },
  useRelic: (id) => activateRelic(id),
  openShop: () => openShopModal(),
  closeShop: () => closeShopModal(),
  setAssist: (assist) => engine.updateAssist(assist),
  setRole: (role, seed) => {
    forcedMood = null
    resetMatchMeta(false)
    return engine.setRole(role, seed)
  },
  setAiLevel: (level) => engine.setAiLevel(level),
  submit: (guess) => {
    forcedMood = null
    return engine.submitGuess(guess)
  },
  requestHint: () => engine.requestOptimalHint(),
  requestReveal: () => engine.requestRevealHint(),
  startMakerMatch: (seed) => {
    forcedMood = null
    return engine.startMakerMatch(seed)
  },
  stepAi: () => {
    forcedMood = null
    return engine.stepAiTurn()
  },
  runAi: () => {
    forcedMood = null
    return engine.runAiToEnd()
  },
  resetStats: () => engine.resetStats(),
}

engine.subscribe((s) => render(s))
render(engine.getState())
void initNativeAds(progression.adFreeOwned || progression.proPassOwned)
