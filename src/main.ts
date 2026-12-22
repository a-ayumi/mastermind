import './style.css'
import {
  EXACT_CANDIDATE_ENUM_LIMIT,
  MastermindEngine,
  PRESETS,
  PRESET_ORDER,
  TRAP_CATALOG,
  TRAP_TYPES,
  canApplyColorLock,
  countTotalSearchSpace,
  normalizeConfig,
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
  StatsStore,
  TrapCard,
  TrapType,
} from './core/index.ts'
import { getPaletteColor } from './ui/palette.ts'
import { getCoinSpriteUrl } from './ui/medallions.ts'
import {
  STAGE_PALETTE_IDS,
  STAGE_PALETTES,
  applyThemeToDocument,
  getStagePalette,
} from './ui/jojoPalettes.ts'
import type { PaletteMode, StagePaletteId } from './ui/jojoPalettes.ts'
import {
  DEALER_MOODS,
  MOOD_LABELS,
  buildPreviewReaction,
  evaluateDealerReaction,
} from './ui/dealer.ts'
import type { DealerMood, DealerReaction } from './ui/dealer.ts'
import {
  createTensionGlassProp,
  createTrapDeckProp,
  createTrapIconSvg,
} from './ui/props.ts'
import { StageRenderer } from './ui/stageCanvas.ts'
import type { PreloadEntry } from './ui/stageCanvas.ts'

type StatsBucketKey = 'overall' | PresetId | 'maker'

const VISUAL_PREFS_KEY = 'mastermind.visualPrefs.v1'

interface VisualPrefs {
  paletteMode: PaletteMode
  crt: boolean
}

const VALID_PALETTE_MODES: ReadonlySet<string> = new Set(['auto', ...STAGE_PALETTE_IDS])

function loadVisualPrefs(): VisualPrefs {
  try {
    const raw = window.localStorage.getItem(VISUAL_PREFS_KEY)
    if (!raw) return { paletteMode: 'auto', crt: true }
    const parsed = JSON.parse(raw) as Partial<VisualPrefs>
    const paletteMode =
      typeof parsed.paletteMode === 'string' && VALID_PALETTE_MODES.has(parsed.paletteMode)
        ? (parsed.paletteMode as PaletteMode)
        : 'auto'
    const crt = typeof parsed.crt === 'boolean' ? parsed.crt : true
    return { paletteMode, crt }
  } catch {
    return { paletteMode: 'auto', crt: true }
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
  options?: { locked?: boolean; slotNumber?: number },
): HTMLImageElement {
  const img = document.createElement('img')
  img.className = 'coin-img'
  img.src = getCoinSpriteUrl(kind, options)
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

function formatTrapEffectNoEmoji(text: string): string {
  return text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim()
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
const dealerMoodTagEl = getEl<HTMLSpanElement>('dealer-mood-tag')
const dealerRoleLabelEl = getEl<HTMLSpanElement>('dealer-role-label')
const dealerSpeechEl = getEl<HTMLSpanElement>('dealer-speech')
const paletteStripEl = getEl<HTMLDivElement>('palette-strip')
const toggleCrtEl = getEl<HTMLInputElement>('toggle-crt')
const tablePropsEl = getEl<HTMLDivElement>('table-props')

const assistBarEl = getEl<HTMLElement>('assist-bar')
const toggleCandidates = getEl<HTMLInputElement>('toggle-candidates')
const toggleHints = getEl<HTMLInputElement>('toggle-hints')
const candidateReadoutEl = getEl<HTMLDivElement>('candidate-readout')
const hintControlsEl = getEl<HTMLDivElement>('hint-controls')
const btnHintOptimal = getEl<HTMLButtonElement>('btn-hint-optimal')
const btnHintReveal = getEl<HTMLButtonElement>('btn-hint-reveal')
const hintUsageBadgeEl = getEl<HTMLSpanElement>('hint-usage-badge')
const hintCardEl = getEl<HTMLDivElement>('hint-card')
const hintReasonEl = getEl<HTMLSpanElement>('hint-reason')
const hintPreviewEl = getEl<HTMLDivElement>('hint-preview')
const btnApplyHint = getEl<HTMLButtonElement>('btn-apply-hint')

const trapStatusBarEl = getEl<HTMLElement>('trap-status-bar')
const trapAlertBannerEl = getEl<HTMLElement>('trap-alert-banner')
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
const activeRowEl = getEl<HTMLDivElement>('active-row')
const colorPaletteEl = getEl<HTMLDivElement>('color-palette')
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

const stageRenderer = new StageRenderer(stageCanvasEl, crtStageEl, (cutInMood) => {
  dealerStageEl.dataset.mood = cutInMood
  dealerMoodTagEl.textContent = MOOD_LABELS[cutInMood]
})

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

function createPropTile(icon: HTMLElement | SVGSVGElement, label: string, value: string): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'prop-item'
  wrap.appendChild(icon)

  const cap = document.createElement('div')
  cap.className = 'prop-caption'
  const lbl = document.createElement('span')
  lbl.className = 'prop-label'
  lbl.textContent = label
  const val = document.createElement('span')
  val.className = 'prop-val'
  val.textContent = value
  cap.appendChild(lbl)
  cap.appendChild(val)
  wrap.appendChild(cap)
  return wrap
}

function renderStageAndProps(state: GameState, triggerFlash = false): void {
  const baseReaction = evaluateDealerReaction(state)
  const effectivePalette = resolveEffectivePalette(baseReaction)
  const reaction =
    forcedMood !== null ? buildPreviewReaction(forcedMood, effectivePalette) : baseReaction

  lastDealerReaction = reaction
  activePaletteId = effectivePalette

  const pal = getStagePalette(effectivePalette)
  applyThemeToDocument(pal)
  crtStageEl.classList.toggle('is-crt', visualPrefs.crt)
  toggleCrtEl.checked = visualPrefs.crt

  dealerStageEl.dataset.mood = reaction.mood
  dealerMoodTagEl.textContent = forcedMood !== null ? `試見:${reaction.moodLabel}` : reaction.moodLabel
  dealerRoleLabelEl.textContent =
    state.role === 'maker' ? '挑戦ギャンブラー' : '出題ディーラー'
  dealerSpeechEl.textContent = `「${reaction.line}」`

  renderPaletteStrip()

  stageRenderer.update(
    {
      paletteId: effectivePalette,
      reaction,
      gameState: state,
      parallaxEnabled: true,
      forcedMood,
    },
    { triggerFlash },
  )

  const remainingAttempts = Math.max(0, state.config.maxAttempts - state.attemptsUsed)
  const chipLabel = state.role === 'maker' ? 'AI残手番' : '残メダル'
  const chipValue = `${remainingAttempts}/${state.config.maxAttempts}`
  const tensionLabels: readonly string[] = ['静', '警戒', '動揺', '限界']

  const miniCoin = createCoinImage(remainingAttempts <= 2 ? 0 : 2)
  miniCoin.style.width = '20px'
  miniCoin.style.height = '20px'

  tablePropsEl.replaceChildren(
    createPropTile(miniCoin, chipLabel, chipValue),
    createPropTile(createTensionGlassProp(reaction.tension), '気迫', tensionLabels[reaction.tension]!),
    createPropTile(
      createTrapDeckProp(state.armedTrapCount, state.totalTraps),
      '罠札',
      state.totalTraps > 0 ? `${state.armedTrapCount}/${state.totalTraps}` : 'なし',
    ),
  )
}

function renderRoleBar(state: GameState): void {
  btnRoleBreaker.classList.toggle('is-active', state.role === 'breaker')
  btnRoleMaker.classList.toggle('is-active', state.role === 'maker')
}

function renderAssist(state: GameState): void {
  if (state.role !== 'breaker') {
    assistBarEl.hidden = true
    return
  }
  assistBarEl.hidden = false
  toggleCandidates.checked = state.assist.showCandidateCount
  toggleHints.checked = state.assist.enableHint

  if (!state.assist.showCandidateCount) {
    candidateReadoutEl.textContent = '候補数: 非表示'
  } else if (!state.candidateStats.exact || state.candidateStats.remaining === null) {
    candidateReadoutEl.textContent = '候補数: 計算対象外 (>10万)'
  } else {
    candidateReadoutEl.textContent = `残り候補: ${state.candidateStats.remaining.toLocaleString('ja-JP')}通り`
  }

  hintControlsEl.hidden = !state.assist.enableHint
  const isPlaying = state.status === 'playing'
  btnHintOptimal.disabled = !isPlaying || !state.candidateStats.exact
  btnHintReveal.disabled =
    !isPlaying || Object.keys(state.revealedPositions).length >= state.config.codeLength
  hintUsageBadgeEl.textContent = `ヒント使用: ${state.hintsUsed}回`

  if (!state.assist.enableHint || !state.lastHint || !isPlaying) {
    hintCardEl.hidden = true
    return
  }

  hintCardEl.hidden = false
  hintReasonEl.textContent = state.lastHint.reason
  hintPreviewEl.replaceChildren()

  if (state.lastHint.kind === 'optimal-guess') {
    for (const colorId of state.lastHint.guess) {
      hintPreviewEl.appendChild(createPegElement(colorId, { small: true }))
    }
  } else {
    const posLabel = document.createElement('span')
    posLabel.className = 'mono-text'
    posLabel.textContent = `${state.lastHint.index + 1}桁目 =`
    hintPreviewEl.appendChild(posLabel)
    hintPreviewEl.appendChild(createPegElement(state.lastHint.color, { small: true }))
  }
}

function renderTrapStatusAndAlert(state: GameState): void {
  if (state.role === 'maker' && state.phase === 'setup') {
    trapStatusBarEl.hidden = true
    trapAlertBannerEl.hidden = true
    return
  }

  trapStatusBarEl.hidden = false
  const statusPill = document.createElement('span')
  statusPill.className = 'trap-status-pill mono-text'
  statusPill.appendChild(createTrapDeckProp(state.armedTrapCount, state.totalTraps))
  const statusText = document.createElement('span')
  statusText.textContent =
    state.totalTraps === 0
      ? '罠: なし'
      : `罠: 未発動 ${state.armedTrapCount}/${state.totalTraps}`
  statusPill.appendChild(statusText)

  const children: HTMLElement[] = [statusPill]
  if (state.lockedColors.length > 0) {
    const lockPill = document.createElement('span')
    lockPill.className = 'trap-lock-pill'
    lockPill.appendChild(createTrapIconSvg('lock_color', 12))
    const lockedNames = state.lockedColors
      .map((c) => `${getPaletteColor(c).label}:${getPaletteColor(c).name}`)
      .join('・')
    const txt = document.createElement('span')
    txt.textContent = `封印中: ${lockedNames}`
    lockPill.appendChild(txt)
    children.push(lockPill)
  }
  trapStatusBarEl.replaceChildren(...children)

  if (state.lastTriggeredTraps.length === 0) {
    trapAlertBannerEl.hidden = true
    trapAlertBannerEl.replaceChildren()
  } else {
    trapAlertBannerEl.hidden = false
    const lines = state.lastTriggeredTraps.map((ev) => {
      const line = document.createElement('div')
      line.className = 'trap-alert-line'
      line.appendChild(createTrapIconSvg(ev.type, 14))
      const span = document.createElement('span')
      span.textContent = formatTrapEffectNoEmoji(ev.effectSummary)
      line.appendChild(span)
      return line
    })
    trapAlertBannerEl.replaceChildren(...lines)
  }
}

function renderSecretBar(state: GameState): void {
  if (state.role === 'maker' && state.phase === 'setup') {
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
  if (state.role === 'maker') {
    if (state.status === 'won') {
      label.textContent = `防衛成功！AI撃退 (${state.history.length}手)`
    } else if (state.status === 'lost') {
      label.textContent = `解読された… (${state.history.length}手)`
    } else {
      label.textContent = `あなたの秘密 (${AI_LEVELS.find((a) => a.id === state.aiLevel)?.label ?? ''}AI戦)`
    }
  } else {
    if (state.status === 'won') {
      label.textContent = `完全勝利！ (${state.history.length}手 / 消費${state.attemptsUsed})`
    } else if (state.status === 'lost') {
      label.textContent = '敗北・正解:'
    } else {
      label.textContent = '秘密メダル:'
    }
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

  if (state.role === 'breaker' && state.status !== 'playing') {
    const againBtn = document.createElement('button')
    againBtn.id = 'btn-play-again'
    againBtn.type = 'button'
    againBtn.className = 'btn btn-primary btn-sm'
    againBtn.textContent = 'もう1回'
    againBtn.addEventListener('click', () => {
      forcedMood = null
      engine.startNewGame()
    })
    mainRow.appendChild(againBtn)
  }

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
    const aiRem =
      state.candidateStats.exact && state.candidateStats.remaining !== null
        ? ` ・ AI残${state.candidateStats.remaining.toLocaleString('ja-JP')}`
        : ''
    attemptCounterEl.textContent = `AI消費: ${state.attemptsUsed}/${state.config.maxAttempts}${penaltyNote}${aiRem}`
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
        : '下のメダルトレイ（または数字キー 1〜0）で並べて「決定」。'
    historyListEl.replaceChildren(empty)
    lastRenderedHistoryLen = 0
    return
  }

  const rows: HTMLElement[] = []
  for (const entry of state.history) {
    const row = document.createElement('div')
    row.className = 'history-row'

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
      badge.appendChild(createTrapIconSvg('blur_total', 12))
      const t = document.createElement('span')
      t.textContent = `計${entry.feedback.hits + entry.feedback.blows}`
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

    const showRem =
      (state.role === 'maker' || state.assist.showCandidateCount) &&
      entry.remainingAfter !== null
    if (showRem) {
      const remBadge = document.createElement('span')
      remBadge.className = 'fb-remaining mono-text'
      remBadge.textContent = `残${entry.remainingAfter!.toLocaleString('ja-JP')}`
      fbEl.appendChild(remBadge)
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
    historyListEl.scrollTop = historyListEl.scrollHeight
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

  btn.appendChild(createCoinImage(colorId, { locked: options.locked }))

  const lbl = document.createElement('span')
  lbl.className = 'color-btn-label'
  lbl.textContent = options.label
  btn.appendChild(lbl)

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
  if (state.role !== 'breaker') {
    breakerDockEl.hidden = true
    return
  }
  breakerDockEl.hidden = false
  const isPlaying = state.status === 'playing'

  const slotNodes: HTMLElement[] = []
  for (let i = 0; i < state.config.codeLength; i++) {
    const colorId = state.currentGuess[i] ?? null
    const slotBtn = createPegElement(colorId, {
      isSlot: true,
      selected: isPlaying && state.selectedSlot === i,
      slotNumber: colorId === null ? i + 1 : undefined,
    })
    slotBtn.setAttribute('aria-label', `${i + 1}桁目のスロット`)
    if (!isPlaying) {
      ;(slotBtn as HTMLButtonElement).disabled = true
    } else {
      slotBtn.addEventListener('click', () => {
        if (state.selectedSlot === i && colorId !== null) engine.setSlot(i, null)
        else engine.selectSlot(i)
      })
    }
    slotNodes.push(slotBtn)
  }
  activeRowEl.replaceChildren(...slotNodes)

  const lockedSet = new Set(state.lockedColors)
  const usedInOtherSlot = new Set<ColorId>()
  if (!state.config.allowDuplicates) {
    for (let i = 0; i < state.currentGuess.length; i++) {
      const c = state.currentGuess[i]
      if (i !== state.selectedSlot && c !== null) usedInOtherSlot.add(c)
    }
  }

  const colorBtns: HTMLElement[] = []
  for (let c = 0; c < state.config.colorCount; c++) {
    const pc = getPaletteColor(c)
    const isLocked = isPlaying && lockedSet.has(c)
    colorBtns.push(
      createCoinButton(c, {
        label: isLocked ? '封印' : pc.name,
        disabled: !isPlaying || isLocked,
        locked: isLocked,
        dupBlocked: isPlaying && usedInOtherSlot.has(c),
        onClick: () => engine.pushColor(c),
      }),
    )
  }
  colorPaletteEl.replaceChildren(...colorBtns)

  btnBackspace.disabled = !isPlaying
  btnClear.disabled = !isPlaying
  btnCopyLast.disabled = !isPlaying || state.history.length === 0
  btnSubmit.disabled = !isPlaying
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
  renderAssist(state)
  renderTrapStatusAndAlert(state)
  renderSecretBar(state)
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

  const moodCards = DEALER_MOODS.map((mood, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'gal-mood-card' + (forcedMood === mood ? ' is-active' : '')
    btn.dataset.galleryMood = mood

    const img = document.createElement('img')
    img.className = 'gallery-thumb'
    img.src = `./assets/stage/valenti_${mood}.png`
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
  draftConfig = { ...engine.getState().config }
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

// Wire CRT toggle
toggleCrtEl.addEventListener('change', () => {
  visualPrefs = { ...visualPrefs, crt: toggleCrtEl.checked }
  saveVisualPrefs(visualPrefs)
  crtStageEl.classList.toggle('is-crt', visualPrefs.crt)
})

// Wire Role bar
btnRoleBreaker.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.setRole('breaker')
})
btnRoleMaker.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.setRole('maker')
})

// Wire Assist & Breaker
toggleCandidates.addEventListener('change', () => {
  engine.updateAssist({ showCandidateCount: toggleCandidates.checked })
})
toggleHints.addEventListener('change', () => {
  engine.updateAssist({ enableHint: toggleHints.checked })
})
btnHintOptimal.addEventListener('click', () => engine.requestOptimalHint())
btnHintReveal.addEventListener('click', () => engine.requestRevealHint())
btnApplyHint.addEventListener('click', () => engine.applyHintGuess())
btnBackspace.addEventListener('click', () => engine.backspace())
btnClear.addEventListener('click', () => engine.clearCurrentGuess())
btnCopyLast.addEventListener('click', () => engine.copyLastGuess())
btnSubmit.addEventListener('click', () => {
  forcedMood = null
  engine.submitGuess()
})
btnGiveUp.addEventListener('click', () => {
  forcedMood = null
  engine.giveUp()
})
btnNewGame.addEventListener('click', () => {
  stopAiAuto()
  forcedMood = null
  engine.startNewGame()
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

// Wire Gallery modal
btnOpenGallery.addEventListener('click', openGalleryModal)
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
  engine.updateConfig(draftConfig)
  closeSettingsModal()
})

// Wire Stats modal
btnOpenStats.addEventListener('click', openStatsModal)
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

  if (!modalGallery.hidden || !modalSettings.hidden || !modalStats.hidden) return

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
    forcedMood = null
    engine.submitGuess()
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
  secret: () => readonly ColorId[]
  traps: () => readonly TrapCard[]
  dealer: () => DealerReaction | null
  dealerPreloaded: () => PreloadEntry[]
  setPalette: (mode: PaletteMode) => StagePaletteId
  getPalette: () => { mode: PaletteMode; active: StagePaletteId }
  previewMood: (mood: DealerMood | null) => DealerReaction | null
  newGame: (config?: Partial<GameConfig>, seed?: number) => GameState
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
  secret: () => engine.getSecret(),
  traps: () => engine.getTraps(),
  dealer: () => lastDealerReaction,
  dealerPreloaded: () => stageRenderer.getPreloadStatuses(),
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
    return engine.startNewGame(config, seed)
  },
  setAssist: (assist) => engine.updateAssist(assist),
  setRole: (role, seed) => {
    forcedMood = null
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
