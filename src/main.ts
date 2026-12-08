import './style.css'
import {
  EXACT_CANDIDATE_ENUM_LIMIT,
  MastermindEngine,
  PRESETS,
  PRESET_ORDER,
  countTotalSearchSpace,
  normalizeConfig,
} from './core/index.ts'
import type {
  AssistSettings,
  BucketStats,
  ColorId,
  GameConfig,
  GameState,
  GuessEntry,
  PresetId,
  StatsStore,
} from './core/index.ts'
import { getPaletteColor } from './ui/palette.ts'

type StatsBucketKey = 'overall' | PresetId

const BUCKET_LABELS: Readonly<Record<StatsBucketKey, string>> = {
  overall: '全体',
  easy: 'かんたん',
  normal: 'ふつう',
  hard: 'むずかしい',
  expert: 'エキスパート',
  custom: 'カスタム',
}

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) {
    throw new Error(`Missing required element #${id}`)
  }
  return el as T
}

function createPegElement(
  colorId: ColorId | null,
  options?: {
    small?: boolean
    hiddenSecret?: boolean
    isSlot?: boolean
    selected?: boolean
    labelOverride?: string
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
    el.classList.add('peg-secret-hidden')
    el.textContent = options.labelOverride ?? '?'
    return el
  }

  if (colorId === null) {
    el.classList.add('peg-empty')
    el.textContent = options?.labelOverride ?? ''
    return el
  }

  const color = getPaletteColor(colorId)
  el.style.backgroundColor = color.bg
  el.style.color = color.fg
  el.style.borderColor = color.border
  el.textContent = options?.labelOverride ?? color.label
  el.title = `${color.label}: ${color.name}`
  return el
}

function formatRuleSummary(config: GameConfig): string {
  const presetLabel =
    config.presetId === 'custom' ? 'カスタム' : PRESETS[config.presetId].label
  const dupLabel = config.allowDuplicates ? '重複あり' : '重複なし'
  return `${presetLabel} ・ ${config.codeLength}桁 / ${config.colorCount}色 / ${dupLabel} / ${config.maxAttempts}回`
}

const engine = new MastermindEngine()

// DOM references
const ruleSummaryEl = getEl<HTMLSpanElement>('rule-summary')
const btnOpenSettings = getEl<HTMLButtonElement>('btn-open-settings')
const btnOpenStats = getEl<HTMLButtonElement>('btn-open-stats')
const btnNewGame = getEl<HTMLButtonElement>('btn-new-game')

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

const secretRowEl = getEl<HTMLElement>('secret-row')
const attemptCounterEl = getEl<HTMLSpanElement>('attempt-counter')
const historyListEl = getEl<HTMLDivElement>('history-list')
const errorBannerEl = getEl<HTMLElement>('error-banner')

const activeRowEl = getEl<HTMLDivElement>('active-row')
const colorPaletteEl = getEl<HTMLDivElement>('color-palette')
const btnBackspace = getEl<HTMLButtonElement>('btn-backspace')
const btnClear = getEl<HTMLButtonElement>('btn-clear')
const btnCopyLast = getEl<HTMLButtonElement>('btn-copy-last')
const btnSubmit = getEl<HTMLButtonElement>('btn-submit')
const btnGiveUp = getEl<HTMLButtonElement>('btn-give-up')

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
const settingsTotalSpaceEl = getEl<HTMLDivElement>('settings-total-space')

// Stats modal elements
const modalStats = getEl<HTMLDivElement>('modal-stats')
const btnStatsClose = getEl<HTMLButtonElement>('btn-stats-close')
const btnStatsDone = getEl<HTMLButtonElement>('btn-stats-done')
const btnStatsReset = getEl<HTMLButtonElement>('btn-stats-reset')
const statsTabsEl = getEl<HTMLDivElement>('stats-tabs')
const statsKpisEl = getEl<HTMLDivElement>('stats-kpis')
const statsDistributionEl = getEl<HTMLDivElement>('stats-distribution')
const statsRecentEl = getEl<HTMLDivElement>('stats-recent')

let draftConfig: GameConfig = engine.getState().config
let activeStatsTab: StatsBucketKey = 'overall'
let statsResetPending = false
let lastRenderedHistoryLen = 0

function renderAssist(state: GameState): void {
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

function renderSecretBar(state: GameState): void {
  secretRowEl.classList.remove('is-won', 'is-lost')
  if (state.status === 'won') secretRowEl.classList.add('is-won')
  if (state.status === 'lost') secretRowEl.classList.add('is-lost')

  const left = document.createElement('div')
  left.className = 'secret-left'

  const label = document.createElement('span')
  label.className = 'secret-label'
  if (state.status === 'won') {
    label.textContent = `クリア！ (${state.history.length}/${state.config.maxAttempts}回)`
  } else if (state.status === 'lost') {
    label.textContent = 'ゲーム終了・正解:'
  } else {
    label.textContent = '秘密コード:'
  }
  left.appendChild(label)

  const pegs = document.createElement('div')
  pegs.className = 'secret-pegs'
  for (let i = 0; i < state.config.codeLength; i++) {
    if (state.revealedSecret !== null) {
      pegs.appendChild(createPegElement(state.revealedSecret[i]))
    } else if (state.revealedPositions[i] !== undefined) {
      pegs.appendChild(createPegElement(state.revealedPositions[i]))
    } else {
      pegs.appendChild(createPegElement(null, { hiddenSecret: true }))
    }
  }
  left.appendChild(pegs)

  const children: HTMLElement[] = [left]
  if (state.status !== 'playing') {
    const againBtn = document.createElement('button')
    againBtn.id = 'btn-play-again'
    againBtn.type = 'button'
    againBtn.className = 'btn btn-primary btn-sm'
    againBtn.textContent = 'もう1回'
    againBtn.addEventListener('click', () => {
      engine.startNewGame()
    })
    children.push(againBtn)
  }

  secretRowEl.replaceChildren(...children)
}

function renderHistory(state: GameState): void {
  attemptCounterEl.textContent = `手番: ${state.history.length} / ${state.config.maxAttempts}`

  if (state.history.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'history-empty'
    empty.textContent = '下の色ボタン（または数字キー 1〜0）でコードを入力し、「決定」を押してください。'
    historyListEl.replaceChildren(empty)
    lastRenderedHistoryLen = 0
    return
  }

  const rows: HTMLElement[] = []
  for (const entry of state.history) {
    const row = document.createElement('div')
    row.className = 'history-row'

    const turnEl = document.createElement('span')
    turnEl.className = 'turn-num mono-text'
    turnEl.textContent = `#${entry.turn}`
    row.appendChild(turnEl)

    const pegsEl = document.createElement('div')
    pegsEl.className = 'row-pegs'
    for (const c of entry.guess) {
      pegsEl.appendChild(createPegElement(c))
    }
    row.appendChild(pegsEl)

    const fbEl = document.createElement('div')
    fbEl.className = 'row-feedback'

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
    const misses = Math.max(0, state.config.codeLength - entry.feedback.hits - entry.feedback.blows)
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

    if (state.assist.showCandidateCount && entry.remainingAfter !== null) {
      const remBadge = document.createElement('span')
      remBadge.className = 'fb-remaining mono-text'
      remBadge.textContent = `残${entry.remainingAfter.toLocaleString('ja-JP')}`
      fbEl.appendChild(remBadge)
    }

    row.appendChild(fbEl)
    rows.push(row)
  }

  historyListEl.replaceChildren(...rows)
  if (state.history.length > lastRenderedHistoryLen) {
    historyListEl.scrollTop = historyListEl.scrollHeight
  }
  lastRenderedHistoryLen = state.history.length
}

function renderDock(state: GameState): void {
  const isPlaying = state.status === 'playing'

  const slotNodes: HTMLElement[] = []
  for (let i = 0; i < state.config.codeLength; i++) {
    const colorId = state.currentGuess[i] ?? null
    const isSelected = isPlaying && state.selectedSlot === i
    const slotBtn = createPegElement(colorId, {
      isSlot: true,
      selected: isSelected,
      labelOverride: colorId === null ? String(i + 1) : undefined,
    })
    slotBtn.setAttribute('aria-label', `${i + 1}桁目のスロット`)
    if (!isPlaying) {
      ;(slotBtn as HTMLButtonElement).disabled = true
    } else {
      slotBtn.addEventListener('click', () => {
        if (state.selectedSlot === i && colorId !== null) {
          engine.setSlot(i, null)
        } else {
          engine.selectSlot(i)
        }
      })
    }
    slotNodes.push(slotBtn)
  }
  activeRowEl.replaceChildren(...slotNodes)

  const usedInOtherSlot = new Set<ColorId>()
  if (!state.config.allowDuplicates) {
    for (let i = 0; i < state.currentGuess.length; i++) {
      const c = state.currentGuess[i]
      if (i !== state.selectedSlot && c !== null) {
        usedInOtherSlot.add(c)
      }
    }
  }

  const colorBtns: HTMLElement[] = []
  for (let c = 0; c < state.config.colorCount; c++) {
    const paletteColor = getPaletteColor(c)
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'color-btn'
    btn.style.backgroundColor = paletteColor.bg
    btn.style.color = paletteColor.fg
    btn.style.borderColor = paletteColor.border
    btn.textContent = `${paletteColor.label}:${paletteColor.name}`
    btn.disabled = !isPlaying
    if (isPlaying && usedInOtherSlot.has(c)) {
      btn.classList.add('is-used-dup-blocked')
    }
    btn.addEventListener('click', () => {
      engine.pushColor(c)
    })
    colorBtns.push(btn)
  }
  colorPaletteEl.replaceChildren(...colorBtns)

  btnBackspace.disabled = !isPlaying
  btnClear.disabled = !isPlaying
  btnCopyLast.disabled = !isPlaying || state.history.length === 0
  btnSubmit.disabled = !isPlaying
  btnGiveUp.disabled = !isPlaying
}

function render(state: GameState): void {
  ruleSummaryEl.textContent = formatRuleSummary(state.config)
  renderAssist(state);
  renderSecretBar(state)
  renderHistory(state)

  if (state.lastError) {
    errorBannerEl.hidden = false
    errorBannerEl.textContent = state.lastError
  } else {
    errorBannerEl.hidden = true
    errorBannerEl.textContent = ''
  }

  renderDock(state)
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

function renderBucketStats(bucket: BucketStats): void {
  const winRate =
    bucket.played > 0 ? `${Math.round((bucket.won / bucket.played) * 100)}%` : '—'
  const bestAttempts = bucket.bestAttempts !== null ? `${bucket.bestAttempts}回` : '—'
  const avgAttempts =
    bucket.won > 0 ? `${(bucket.totalAttemptsOnWin / bucket.won).toFixed(2)}回` : '—'

  const items: ReadonlyArray<readonly [string, string]> = [
    ['プレイ数', String(bucket.played)],
    ['勝利数', String(bucket.won)],
    ['勝率', winRate],
    ['現在連勝', String(bucket.currentStreak)],
    ['最高連勝', String(bucket.bestStreak)],
    ['最短手数', bestAttempts],
    ['平均手数', avgAttempts],
    ['ヒントなし勝利', String(bucket.noHintWins)],
  ]

  const cards = items.map(([label, value]) => {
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
  })
  statsKpisEl.replaceChildren(...cards)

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
  const distRows = distEntries.map(([attempts, count]) => {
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
  })
  statsDistributionEl.replaceChildren(...distRows)
}

function renderRecentHistory(store: StatsStore): void {
  if (store.recentHistory.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'kpi-label'
    empty.textContent = '対局履歴はまだありません。'
    statsRecentEl.replaceChildren(empty)
    return
  }

  const rows = store.recentHistory.map((item) => {
    const row = document.createElement('div')
    row.className = 'recent-row'

    const left = document.createElement('div')
    left.className = 'recent-left'

    const badge = document.createElement('span')
    badge.className = item.won ? 'badge-win' : 'badge-loss'
    badge.textContent = item.won ? 'WIN' : 'LOSE'
    left.appendChild(badge)

    const meta = document.createElement('span')
    meta.className = 'mono-text'
    meta.textContent = `${BUCKET_LABELS[item.presetId]} ${item.attemptsUsed}/${item.maxAttempts}回`
    left.appendChild(meta)

    if (item.hintsUsed > 0) {
      const hintSpan = document.createElement('span')
      hintSpan.className = 'kpi-label'
      hintSpan.textContent = `(ヒント${item.hintsUsed})`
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
  })
  statsRecentEl.replaceChildren(...rows)
}

function renderStatsModal(): void {
  const store = engine.getStats()
  const keys: StatsBucketKey[] = ['overall', ...PRESET_ORDER]

  const tabs = keys.map((key) => {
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
  })
  statsTabsEl.replaceChildren(...tabs)

  const bucket =
    activeStatsTab === 'overall' ? store.overall : store.byPreset[activeStatsTab]
  renderBucketStats(bucket)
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

// Event wiring
toggleCandidates.addEventListener('change', () => {
  engine.updateAssist({ showCandidateCount: toggleCandidates.checked })
})

toggleHints.addEventListener('change', () => {
  engine.updateAssist({ enableHint: toggleHints.checked })
})

btnHintOptimal.addEventListener('click', () => {
  engine.requestOptimalHint()
})

btnHintReveal.addEventListener('click', () => {
  engine.requestRevealHint()
})

btnApplyHint.addEventListener('click', () => {
  engine.applyHintGuess()
})

btnBackspace.addEventListener('click', () => {
  engine.backspace()
})

btnClear.addEventListener('click', () => {
  engine.clearCurrentGuess()
})

btnCopyLast.addEventListener('click', () => {
  engine.copyLastGuess()
})

btnSubmit.addEventListener('click', () => {
  engine.submitGuess()
})

btnGiveUp.addEventListener('click', () => {
  engine.giveUp()
})

btnNewGame.addEventListener('click', () => {
  engine.startNewGame()
})

// Settings modal wiring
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
  })
  renderSettingsModal()
}

cfgLengthInput.addEventListener('input', updateDraftFromControls)
cfgColorsInput.addEventListener('input', updateDraftFromControls)
cfgDuplicatesInput.addEventListener('change', updateDraftFromControls)
cfgAttemptsInput.addEventListener('input', updateDraftFromControls)

btnSettingsApply.addEventListener('click', () => {
  engine.updateConfig(draftConfig)
  closeSettingsModal()
})

// Stats modal wiring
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
    if (!modalSettings.hidden) {
      closeSettingsModal()
      return
    }
    if (!modalStats.hidden) {
      closeStatsModal()
      return
    }
  }

  if (!modalSettings.hidden || !modalStats.hidden) return

  const target = e.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
  ) {
    return
  }

  const state = engine.getState()
  if (state.status !== 'playing') return

  if (e.key >= '1' && e.key <= '9') {
    const colorId = Number(e.key) - 1
    if (colorId < state.config.colorCount) {
      e.preventDefault()
      engine.pushColor(colorId)
    }
  } else if (e.key === '0') {
    if (state.config.colorCount >= 10) {
      e.preventDefault()
      engine.pushColor(9)
    }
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
  newGame: (config?: Partial<GameConfig>, seed?: number) => GameState
  setAssist: (assist: Partial<AssistSettings>) => GameState
  submit: (guess?: readonly ColorId[]) => GuessEntry | null
  requestHint: () => ReturnType<MastermindEngine['requestOptimalHint']>
  requestReveal: () => ReturnType<MastermindEngine['requestRevealHint']>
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
  newGame: (config, seed) => engine.startNewGame(config, seed),
  setAssist: (assist) => engine.updateAssist(assist),
  submit: (guess) => engine.submitGuess(guess),
  requestHint: () => engine.requestOptimalHint(),
  requestReveal: () => engine.requestRevealHint(),
  resetStats: () => engine.resetStats(),
}

engine.subscribe(render)
render(engine.getState())
