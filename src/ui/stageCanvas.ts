import type { ColorId, GameState, TriggeredTrapEvent } from '../core/index.ts'
import {
  DEALER_IDS,
  DEALER_PROFILES,
  getDealerSpriteUrl,
  resolveDealerSpriteKey,
} from './dealer.ts'
import type { DealerId, DealerMood, DealerReaction } from './dealer.ts'
import {
  getStagePalette,
  hsvToRgb,
  rgbToHsv,
} from './jojoPalettes.ts'
import type { StagePaletteId } from './jojoPalettes.ts'
import { drawCairoBackgroundLife } from './cairoLifePx.ts'
import {
  CRT_SCREEN_RECT,
  clipRoundedRect,
  drawCardShopAmbience,
  drawShowcaseCounterFx,
  drawToonWorldAmbience,
  drawVcrDeckLeds,
  drawVhsScreenFx,
} from './dealerStagesPx.ts'
import { drawTableMedallion } from './medallions.ts'
import type { CoinFaceStyle } from './medallions.ts'
import {
  drawCoinLandingFx,
  drawNpcShockMarks,
  drawNpcSpeechBubble,
  drawPixelChipStack,
  drawPixelGlassRipples,
  drawPixelMintSteam,
  drawPixelTensionAura,
  drawPixelTrapCards,
  drawStageCutInBanner,
  drawTableActionButtons,
  drawTrapActionFx,
} from './tablePropsPx.ts'
import type { NpcMood, TableActionButtonRect, TableActionId } from './tablePropsPx.ts'

export const STAGE_W = 480
export const STAGE_H = 448

export interface PreloadEntry {
  readonly src: string
  readonly complete: boolean
  readonly naturalWidth: number
}

export interface StageSnapshot {
  readonly paletteId: StagePaletteId
  readonly coinFaceStyle: CoinFaceStyle
  readonly reaction: DealerReaction
  readonly gameState: GameState
  readonly parallaxEnabled: boolean
  readonly forcedMood: DealerMood | null
  readonly assistElimination?: boolean
  readonly eliminatedColors?: readonly ColorId[]
  readonly eliminatedForSlot?: readonly ColorId[]
}

export interface StageInteractionHandlers {
  readonly onSelectSlot: (slotIndex: number) => void
  readonly onPickColor: (colorId: ColorId) => void
  readonly onBackspace: () => void
  readonly onClear: () => void
  readonly onCopyLast: () => void
  readonly onSubmit: () => void
  readonly onPlayAgain: () => void
}

export interface BankMedallionSpot {
  readonly colorId: ColorId
  readonly cx: number
  readonly cy: number
  readonly topY: number
  readonly rx: number
  readonly ry: number
  readonly stackHeight: number
}

export interface StageInteractiveLayout {
  readonly bank: readonly BankMedallionSpot[]
  readonly slots: ReadonlyArray<{ readonly slotIndex: number; readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number }>
  readonly actions: readonly TableActionButtonRect[]
}

type CharActionKind = 'nod' | 'lunge' | 'recoil' | 'collapse'
type IndoorNpcId =
  | 'kid'
  | 'spectator'
  | 'bartender'
  | 'toon_dragon'
  | 'toon_jester'
  | 'toon_cyclops'
type HoverTarget =
  | { kind: 'color'; colorId: ColorId }
  | { kind: 'slot'; slotIndex: number }
  | { kind: 'action'; id: TableActionId }
  | { kind: 'npc'; npcId: IndoorNpcId }
  | null

export class StageRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly stageEl: HTMLElement

  private readonly rawImages = new Map<string, HTMLImageElement>()
  private readonly swappedCache = new Map<string, HTMLCanvasElement>()
  private readonly preloadEntries: Array<{ key: string; src: string; img: HTMLImageElement }> = []

  private assetsReady = false
  private timerId: number | null = null
  private tick = 0
  private pointerX = 0
  private pointerY = 0
  private smoothX = 0
  private smoothY = 0

  private hoveredTarget: HoverTarget = null
  private pressedActionId: TableActionId | null = null
  private pressedColorId: ColorId | null = null
  private pressFlashTicks = 0

  private lastDealerId: DealerId | null = null
  private lastForcedMood: DealerMood | null = null
  private lastPaletteId: StagePaletteId | null = null
  private lastGameWon = false
  private lastHistoryLen = 0
  private lastGuessSnap: Array<ColorId | null> = []

  private cutInQueue: DealerMood[] = []
  private cutInMood: DealerMood | null = null
  private cutInTicksLeft = 0

  // Living character action & tabletop animation states (20fps ticks)
  private charAction: { kind: CharActionKind; tick: number; duration: number } | null = null
  private coinDropFx: { slotIndex: number; tick: number; duration: number } | null = null
  private pinRevealFx: { tick: number; duration: number } | null = null
  private trapSeq: { event: TriggeredTrapEvent; tick: number; duration: number } | null = null
  private npcTapBubble: { npcId: IndoorNpcId; text: string; ticksLeft: number } | null = null
  private npcTapJump: { npcId: IndoorNpcId; ticksLeft: number } | null = null
  private npcTapCounter = 0

  private snapshot: StageSnapshot | null = null
  private onMoodVisualChange?: (mood: DealerMood) => void
  private interactionHandlers?: StageInteractionHandlers

  constructor(
    canvas: HTMLCanvasElement,
    stageEl: HTMLElement,
    onMoodVisualChange?: (mood: DealerMood) => void,
    interactionHandlers?: StageInteractionHandlers,
  ) {
    this.canvas = canvas
    this.stageEl = stageEl
    this.onMoodVisualChange = onMoodVisualChange
    this.interactionHandlers = interactionHandlers

    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('2D canvas context unavailable')
    this.ctx = ctx
    this.ctx.imageSmoothingEnabled = false

    this.stageEl.addEventListener('pointermove', this.handlePointerMove)
    this.stageEl.addEventListener('pointerleave', this.handlePointerLeave)
    this.canvas.addEventListener('pointerdown', this.handleCanvasPointerDown)

    this.startPreload()
    this.timerId = window.setInterval(() => {
      this.tick = (this.tick + 1) % 2400
      this.advanceCutIn()
      this.advanceActionFx()
      this.draw()
    }, 50)
  }

  public dispose(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
      this.timerId = null
    }
    this.stageEl.removeEventListener('pointermove', this.handlePointerMove)
    this.stageEl.removeEventListener('pointerleave', this.handlePointerLeave)
    this.canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown)
  }

  public getPreloadStatuses(): PreloadEntry[] {
    return this.preloadEntries.map(({ src, img }) => ({
      src,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
    }))
  }

  public update(next: StageSnapshot, options?: { triggerFlash?: boolean }): void {
    const prevPalette = this.lastPaletteId
    const wasWon = this.lastGameWon
    const prevHistoryLen = this.lastHistoryLen
    const gs = next.gameState
    const isWon = gs.status === 'won' && next.forcedMood === null

    // Detect newly placed medallion on active slots for drop bounce + Valenti nod
    if (gs.role === 'breaker' && gs.status === 'playing' && gs.history.length === prevHistoryLen) {
      for (let i = 0; i < gs.currentGuess.length; i++) {
        const cur = gs.currentGuess[i] ?? null
        const prev = this.lastGuessSnap[i] ?? null
        if (cur !== null && cur !== prev) {
          this.coinDropFx = { slotIndex: i, tick: 0, duration: 10 }
          if (!this.charAction || this.charAction.kind === 'nod') {
            this.charAction = { kind: 'nod', tick: 0, duration: 8 }
          }
          break
        }
      }
    }

    // Detect newly submitted turn (trap trigger / high-hit recoil / pin reveal)
    if (gs.history.length > prevHistoryLen) {
      this.pinRevealFx = { tick: 0, duration: 18 }
      if (gs.lastTriggeredTraps.length > 0) {
        this.trapSeq = {
          event: gs.lastTriggeredTraps[0]!,
          tick: 0,
          duration: 42,
        }
        this.charAction = { kind: 'lunge', tick: 0, duration: 24 }
        this.npcTapBubble = null
        this.triggerShiftFlash()
      } else {
        const lastEntry = gs.history[gs.history.length - 1]
        const highHit =
          lastEntry &&
          lastEntry.feedbackVisibility === 'normal' &&
          lastEntry.feedback.hits >= Math.max(2, gs.config.codeLength - 1)
        if (highHit || next.reaction.tension >= 3) {
          this.charAction = { kind: 'recoil', tick: 0, duration: 18 }
        } else {
          this.charAction = { kind: 'nod', tick: 0, duration: 10 }
        }
      }
    } else if (gs.history.length === 0 && prevHistoryLen > 0) {
      // New game reset
      this.trapSeq = null
      this.pinRevealFx = null
      this.coinDropFx = null
      this.charAction = null
      this.npcTapBubble = null
      this.npcTapJump = null
    }

    if (this.lastDealerId !== null && this.lastDealerId !== next.reaction.dealerId) {
      this.npcTapBubble = null
      this.npcTapJump = null
      this.trapSeq = null
      this.charAction = null
    }
    if (this.lastForcedMood !== next.forcedMood) {
      this.npcTapBubble = null
    }

    this.snapshot = next
    this.lastDealerId = next.reaction.dealerId
    this.lastForcedMood = next.forcedMood
    this.lastPaletteId = next.paletteId
    this.lastGameWon = isWon
    this.lastHistoryLen = gs.history.length
    this.lastGuessSnap = [...gs.currentGuess]

    // Trigger 3-beat defeat collapse sequence when transitioning into victory
    if (
      !wasWon &&
      isWon &&
      next.reaction.defeatCutIn &&
      next.reaction.defeatCutIn.length > 0
    ) {
      this.cutInQueue = [...next.reaction.defeatCutIn]
      this.cutInMood = this.cutInQueue.shift() ?? null
      this.cutInTicksLeft =
        this.cutInMood === 'breakdown' || this.cutInMood === 'meltdown' ? 12 : 14
      this.charAction = { kind: 'collapse', tick: 0, duration: 30 }
      this.triggerShiftFlash()
      if (this.cutInMood && this.onMoodVisualChange) {
        this.onMoodVisualChange(this.cutInMood)
      }
    } else if (!isWon || next.forcedMood !== null) {
      this.cutInQueue = []
      this.cutInMood = null
      this.cutInTicksLeft = 0
    }

    if ((prevPalette !== null && prevPalette !== next.paletteId) || options?.triggerFlash) {
      this.triggerShiftFlash()
    }

    this.draw()
  }

  private advanceActionFx(): void {
    if (this.charAction) {
      this.charAction.tick += 1
      if (this.charAction.tick >= this.charAction.duration) {
        this.charAction = null
      }
    }
    if (this.coinDropFx) {
      this.coinDropFx.tick += 1
      if (this.coinDropFx.tick >= this.coinDropFx.duration) {
        this.coinDropFx = null
      }
    }
    if (this.pinRevealFx) {
      this.pinRevealFx.tick += 1
      if (this.pinRevealFx.tick >= this.pinRevealFx.duration) {
        this.pinRevealFx = null
      }
    }
    if (this.trapSeq) {
      this.trapSeq.tick += 1
      if (this.trapSeq.tick >= this.trapSeq.duration) {
        this.trapSeq = null
      }
    }
    if (this.pressFlashTicks > 0) {
      this.pressFlashTicks -= 1
      if (this.pressFlashTicks === 0) {
        this.pressedActionId = null
        this.pressedColorId = null
      }
    }
    if (this.npcTapBubble) {
      this.npcTapBubble.ticksLeft -= 1
      if (this.npcTapBubble.ticksLeft <= 0) {
        this.npcTapBubble = null
      }
    }
    if (this.npcTapJump) {
      this.npcTapJump.ticksLeft -= 1
      if (this.npcTapJump.ticksLeft <= 0) {
        this.npcTapJump = null
      }
    }
  }

  public triggerShiftFlash(): void {
    this.stageEl.classList.remove('is-shifting')
    void this.stageEl.offsetWidth
    this.stageEl.classList.add('is-shifting')
  }

  private toCanvasPoint(e: PointerEvent): [number, number] | null {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    const cx = ((e.clientX - rect.left) / rect.width) * STAGE_W
    const cy = ((e.clientY - rect.top) / rect.height) * STAGE_H
    return [cx, cy]
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.stageEl.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    this.pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2
    this.pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2

    const pt = this.toCanvasPoint(e)
    if (pt) {
      this.hoveredTarget = this.hitTest(pt[0], pt[1])
      this.canvas.style.cursor = this.hoveredTarget ? 'pointer' : 'default'
    }
  }

  private handlePointerLeave = (): void => {
    this.pointerX = 0
    this.pointerY = 0
    this.hoveredTarget = null
    this.canvas.style.cursor = 'default'
  }

  private handleCanvasPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    const pt = this.toCanvasPoint(e)
    if (!pt) return
    const hit = this.clickAtCanvas(pt[0], pt[1])
    if (hit) {
      e.preventDefault()
    }
  }

  public getInteractiveLayout(): StageInteractiveLayout {
    if (!this.snapshot) return { bank: [], slots: [], actions: [] }
    const gs = this.snapshot.gameState
    const dxTbl = Math.round(this.smoothX * 8)
    const dyTbl = Math.round(this.smoothY * 4)
    const bank = this.getMedallionBankLayout(gs, dxTbl, dyTbl)
    const len = gs.config.codeLength
    const rx = len >= 6 ? 17.0 : len === 5 ? 19.2 : 22.0
    const ry = len >= 6 ? 10.2 : len === 5 ? 11.4 : 13.0
    const slots = Array.from({ length: len }, (_, slotIndex) => {
      const [cx, cy] = this.getWagerSlotPos(len, slotIndex, dxTbl, dyTbl)
      return { slotIndex, cx, cy, rx, ry }
    })
    const actions = this.getTableActionButtons(gs)
    return { bank, slots, actions }
  }

  private computeNpcMood(
    gameState: GameState,
    tension: number,
    activeMood: DealerMood,
  ): NpcMood {
    if (
      gameState.status === 'won' ||
      tension >= 2 ||
      activeMood === 'nervous' ||
      activeMood === 'panic' ||
      activeMood === 'sweat_freeze' ||
      activeMood === 'unhinged' ||
      activeMood === 'meltdown' ||
      activeMood === 'breakdown' ||
      activeMood === 'soul_drain' ||
      activeMood === 'utter_defeat'
    ) {
      return 'shock'
    }
    if (this.trapSeq !== null || gameState.status === 'lost' || activeMood === 'smug') {
      return 'smug'
    }
    return 'calm'
  }

  private hitTestNpc(cx: number, cy: number, dealerId: DealerId): HoverTarget {
    if (dealerId === 'kain') return null
    if (dealerId === 'aurelius') {
      if (cx >= 46 && cx <= 134 && cy >= 112 && cy <= 204) {
        return { kind: 'npc', npcId: 'toon_dragon' }
      }
      if (cx >= 304 && cx <= 386 && cy >= 120 && cy <= 204) {
        return { kind: 'npc', npcId: 'toon_jester' }
      }
      if (cx >= 362 && cx <= 442 && cy >= 114 && cy <= 204) {
        return { kind: 'npc', npcId: 'toon_cyclops' }
      }
      return null
    }
    if (cx >= 36 && cx <= 116 && cy >= 132 && cy <= 216) {
      return { kind: 'npc', npcId: 'kid' }
    }
    if (cx >= 312 && cx <= 394 && cy >= 132 && cy <= 216) {
      return { kind: 'npc', npcId: 'spectator' }
    }
    if (cx >= 384 && cx <= 468 && cy >= 124 && cy <= 212) {
      return { kind: 'npc', npcId: 'bartender' }
    }
    return null
  }

  private pickNpcTapLine(npcId: IndoorNpcId, mood: NpcMood): string {
    const lines: Record<IndoorNpcId, Record<NpcMood, readonly string[]>> = {
      kid: {
        calm: ['おっ、いい目してるね', 'コインの音、すきだなあ'],
        smug: ['へへ、引っかかれ…', 'サイン通りだぜ！'],
        shock: ['やべっ、バレた!?', 'げっ…逃げよっ！'],
      },
      spectator: {
        calm: ['いい勝負になりそうだ', '俺も昔は鳴らしたもんだ'],
        smug: ['旦那のペースだな', 'クク…勝負ありだな'],
        shock: ['流れ変わったな！', 'おいおい、本気かよ…'],
      },
      bartender: {
        calm: ['ミントティーでも？', '焦らずじっくり読みな'],
        smug: ['今夜の卓は荒れるぞ', '旦那の仕掛けに気をつけな'],
        shock: ['大した度胸だ…', 'こいつは伝説になるな'],
      },
      toon_dragon: {
        calm: ['ヒャッハー！', 'あそぼーよ！'],
        smug: ['ひっかかったー！', 'ドッキリ大成功〜♪'],
        shock: ['ギョエーーッ!!', 'ページが破れるぅ！'],
      },
      toon_jester: {
        calm: ['ボクの出番？', 'サプライズだヨ！'],
        smug: ['ゲラゲラ！', 'ドッキリ大成功〜♪'],
        shock: ['バネが伸びるぅ!!', 'た、たすけて〜！'],
      },
      toon_cyclops: {
        calm: ['あそぼーよ！', 'オイラも見守るゾ！'],
        smug: ['ひっかかったー！', 'お見通しダネ！'],
        shock: ['カブトが飛んだ!!', 'た、たすけて〜！'],
      },
    }
    const pool = lines[npcId][mood]
    const text = pool[this.npcTapCounter % pool.length] ?? pool[0]!
    this.npcTapCounter += 1
    return text
  }

  private hitTest(cx: number, cy: number): HoverTarget {
    if (!this.snapshot) return null
    const gs = this.snapshot.gameState

    if (gs.role === 'breaker') {
      const layout = this.getInteractiveLayout()

      // 1. Tabletop action buttons (generous 3px vertical hit pad for mobile thumbs)
      for (const b of layout.actions) {
        if (b.disabled) continue
        if (cx >= b.x - 2 && cx <= b.x + b.w + 2 && cy >= b.y - 3 && cy <= b.y + b.h + 4) {
          return { kind: 'action', id: b.id }
        }
      }

      if (gs.status === 'playing') {
        const lockedSet = new Set<ColorId>(gs.lockedColors)
        // 2. Medallion bank coins (pick closest within generous ellipse)
        let bestColor: { colorId: ColorId; dist: number } | null = null
        for (const spot of layout.bank) {
          if (lockedSet.has(spot.colorId)) continue
          const hitRx = spot.rx + 5
          const hitRy = spot.ry + 8
          const dx = (cx - spot.cx) / hitRx
          const dy = (cy - (spot.topY + 2)) / hitRy
          const dist = dx * dx + dy * dy
          if (dist <= 1 && (!bestColor || dist < bestColor.dist)) {
            bestColor = { colorId: spot.colorId, dist }
          }
        }
        if (bestColor) return { kind: 'color', colorId: bestColor.colorId }

        // 3. Active wager slots
        let bestSlot: { slotIndex: number; dist: number } | null = null
        for (const slot of layout.slots) {
          const hitRx = slot.rx + 4
          const hitRy = slot.ry + 7
          const dx = (cx - slot.cx) / hitRx
          const dy = (cy - slot.cy) / hitRy
          const dist = dx * dx + dy * dy
          if (dist <= 1 && (!bestSlot || dist < bestSlot.dist)) {
            bestSlot = { slotIndex: slot.slotIndex, dist }
          }
        }
        if (bestSlot) return { kind: 'slot', slotIndex: bestSlot.slotIndex }
      }
    }

    // 4. Indoor background cast (lowest priority so gameplay taps always win)
    return this.hitTestNpc(cx, cy, this.snapshot.reaction.dealerId)
  }

  public clickAtCanvas(cx: number, cy: number): boolean {
    const hit = this.hitTest(cx, cy)
    if (!hit) return false

    if (hit.kind === 'npc' && this.snapshot) {
      const { gameState, reaction, forcedMood } = this.snapshot
      const activeMood: DealerMood = forcedMood ?? this.cutInMood ?? reaction.mood
      const npcMood = this.computeNpcMood(gameState, reaction.tension, activeMood)
      this.npcTapBubble = {
        npcId: hit.npcId,
        text: this.pickNpcTapLine(hit.npcId, npcMood),
        ticksLeft: 56,
      }
      this.npcTapJump = { npcId: hit.npcId, ticksLeft: 14 }
      this.draw()
      return true
    }

    if (!this.interactionHandlers) return false

    if (hit.kind === 'color') {
      this.pressedColorId = hit.colorId
      this.pressFlashTicks = 4
      this.interactionHandlers.onPickColor(hit.colorId)
      return true
    }
    if (hit.kind === 'slot') {
      this.interactionHandlers.onSelectSlot(hit.slotIndex)
      return true
    }
    if (hit.kind === 'action') {
      this.pressedActionId = hit.id
      this.pressFlashTicks = 4
      if (hit.id === 'backspace') this.interactionHandlers.onBackspace()
      else if (hit.id === 'clear') this.interactionHandlers.onClear()
      else if (hit.id === 'copy') this.interactionHandlers.onCopyLast()
      else if (hit.id === 'submit') this.interactionHandlers.onSubmit()
      else if (hit.id === 'play_again') this.interactionHandlers.onPlayAgain()
      return true
    }
    return false
  }

  private startPreload(): void {
    const manifest: Array<{ key: string; src: string }> = [
      { key: 'bg', src: './assets/stage/bg_ruined.png' },
      { key: 'table', src: './assets/stage/table_448.png' },
      { key: 'table_kain_showcase', src: './assets/stage/table_kain_showcase.png' },
      { key: 'bg_aurelius_toon', src: './assets/stage/bg_aurelius_toon.png' },
      { key: 'overlay_vhs_tv', src: './assets/stage/overlay_vhs_tv.png' },
      { key: 'bg_kain_cardshop', src: './assets/stage/bg_kain_cardshop.png' },
      { key: 'npc_bartender', src: './assets/stage/npc_bartender.png' },
      { key: 'npc_bartender_smug', src: './assets/stage/npc_bartender_smug.png' },
      { key: 'npc_cheat_kid', src: './assets/stage/npc_cheat_kid.png' },
      { key: 'npc_cheat_kid_smug', src: './assets/stage/npc_cheat_kid_smug.png' },
      { key: 'npc_cheat_kid_shock', src: './assets/stage/npc_cheat_kid_shock.png' },
      { key: 'npc_spectator', src: './assets/stage/npc_spectator.png' },
      { key: 'npc_spectator_smug', src: './assets/stage/npc_spectator_smug.png' },
      { key: 'npc_toon_dragon_calm', src: './assets/stage/npc_toon_dragon_calm.png' },
      { key: 'npc_toon_dragon_smug', src: './assets/stage/npc_toon_dragon_smug.png' },
      { key: 'npc_toon_dragon_shock', src: './assets/stage/npc_toon_dragon_shock.png' },
      { key: 'npc_toon_jester_calm', src: './assets/stage/npc_toon_jester_calm.png' },
      { key: 'npc_toon_jester_smug', src: './assets/stage/npc_toon_jester_smug.png' },
      { key: 'npc_toon_jester_shock', src: './assets/stage/npc_toon_jester_shock.png' },
      { key: 'npc_toon_cyclops_calm', src: './assets/stage/npc_toon_cyclops_calm.png' },
      { key: 'npc_toon_cyclops_smug', src: './assets/stage/npc_toon_cyclops_smug.png' },
      { key: 'npc_toon_cyclops_shock', src: './assets/stage/npc_toon_cyclops_shock.png' },
    ]
    for (const dealerId of DEALER_IDS) {
      for (const mood of DEALER_PROFILES[dealerId].availableMoods) {
        manifest.push({
          key: resolveDealerSpriteKey(dealerId, mood),
          src: getDealerSpriteUrl(dealerId, mood),
        })
      }
    }

    const promises = manifest.map(({ key, src }) => {
      const img = new Image()
      this.preloadEntries.push({ key, src, img })
      return new Promise<void>((resolve) => {
        img.onload = () => {
          this.rawImages.set(key, img)
          resolve()
        }
        img.onerror = () => resolve()
        img.src = src
      })
    })

    Promise.all(promises).then(() => {
      this.assetsReady =
        this.rawImages.has('bg') &&
        this.rawImages.has('table') &&
        this.rawImages.has('table_kain_showcase') &&
        this.rawImages.has('bg_aurelius_toon') &&
        this.rawImages.has('overlay_vhs_tv') &&
        this.rawImages.has('bg_kain_cardshop')
      this.draw()
    })
  }

  private advanceCutIn(): void {
    if (this.cutInMood === null) return
    this.cutInTicksLeft -= 1
    if (this.cutInTicksLeft <= 0) {
      if (this.cutInQueue.length > 0) {
        this.cutInMood = this.cutInQueue.shift() ?? null
        this.cutInTicksLeft = this.cutInQueue.length > 0 ? 6 : 0
        this.triggerShiftFlash()
        if (this.cutInMood && this.onMoodVisualChange) {
          this.onMoodVisualChange(this.cutInMood)
        }
      } else {
        this.cutInMood = null
      }
    }
  }

  private getSwappedLayer(layerKey: string, paletteId: StagePaletteId): HTMLCanvasElement | null {
    const cacheKey = `${layerKey}_${paletteId}`
    const cached = this.swappedCache.get(cacheKey)
    if (cached) return cached

    const img = this.rawImages.get(layerKey)
    if (!img) return null

    const cw = img.width
    const ch = img.height
    const c = document.createElement('canvas')
    c.width = cw
    c.height = ch
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(img, 0, 0)

    const pal = getStagePalette(paletteId)
    const isBg = layerKey === 'bg' || layerKey.startsWith('bg_')
    const isOverlay = layerKey.startsWith('overlay_')
    const isToonNpc = layerKey.startsWith('npc_toon_')
    const isNpc = layerKey.startsWith('npc_')

    if (!pal.swap) {
      if (layerKey.startsWith('valenti_') || (isNpc && !isToonNpc)) {
        // Subtle warm Cairo daylight harmony for Valenti & Cairo indoor NPCs
        const imgData = ctx.getImageData(0, 0, cw, ch)
        const d = imgData.data
        const amt = isNpc ? 0.16 : 0.08
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue
          const r = d[i]!
          const g = d[i + 1]!
          const b = d[i + 2]!
          if (r < 30 && g < 30 && b < 30) continue
          d[i] = Math.round(r * (1 - amt) + 236 * amt)
          d[i + 1] = Math.round(g * (1 - amt) + 212 * amt)
          d[i + 2] = Math.round(b * (1 - amt) + 172 * amt)
        }
        ctx.putImageData(imgData, 0, 0)
      } else if (layerKey.startsWith('aurelius_')) {
        // Subtle cool CRT phosphor tint (4%) for Aurelius inside the TV
        const imgData = ctx.getImageData(0, 0, cw, ch)
        const d = imgData.data
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue
          const r = d[i]!
          const g = d[i + 1]!
          const b = d[i + 2]!
          if (r < 30 && g < 30 && b < 30) continue
          d[i] = Math.round(r * 0.96 + 195 * 0.04)
          d[i + 1] = Math.round(g * 0.96 + 224 * 0.04)
          d[i + 2] = Math.round(b * 0.96 + 255 * 0.04)
        }
        ctx.putImageData(imgData, 0, 0)
      } else if (layerKey.startsWith('kain_')) {
        // Subtle sunlit daytime tint (5%) for Kain inside the bright card & board game shop
        const imgData = ctx.getImageData(0, 0, cw, ch)
        const d = imgData.data
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue
          const r = d[i]!
          const g = d[i + 1]!
          const b = d[i + 2]!
          if (r < 30 && g < 30 && b < 30) continue
          d[i] = Math.round(r * 0.95 + 252 * 0.05)
          d[i + 1] = Math.round(g * 0.95 + 245 * 0.05)
          d[i + 2] = Math.round(b * 0.95 + 226 * 0.05)
        }
        ctx.putImageData(imgData, 0, 0)
      }
    } else if (isOverlay) {
      // Gentle 20% bar-hue rim tint so VHS/TV chassis stays grounded in JoJo palettes
      const imgData = ctx.getImageData(0, 0, cw, ch)
      const d = imgData.data
      const [bh, bs, bv] = pal.swap.bg.bar
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue
        const r = d[i]!
        const g = d[i + 1]!
        const b = d[i + 2]!
        const [, s, v] = rgbToHsv(r, g, b)
        if (v < 0.09) continue
        const [nr, ng, nb] = hsvToRgb(bh, Math.min(1, s * 0.5 + bs * 0.4), Math.min(1, v * Math.max(0.85, bv)))
        d[i] = Math.round(r * 0.8 + nr * 0.2)
        d[i + 1] = Math.round(g * 0.8 + ng * 0.2)
        d[i + 2] = Math.round(b * 0.8 + nb * 0.2)
      }
      ctx.putImageData(imgData, 0, 0)
    } else if (isNpc) {
      // Harmonize indoor NPCs & Toon Monsters while preserving pure white cartoon eyes/teeth/gloves
      const imgData = ctx.getImageData(0, 0, cw, ch)
      const d = imgData.data
      const [bh, bs, bv] = isToonNpc ? pal.swap.bg.ruin : pal.swap.bg.bar
      const m = isToonNpc ? 0.34 : 0.48
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue
        const r = d[i]!
        const g = d[i + 1]!
        const b = d[i + 2]!
        const [, s, v] = rgbToHsv(r, g, b)
        if (v < 0.14) continue
        if (isToonNpc && s < 0.14 && v > 0.78) continue
        const [nr, ng, nb] = hsvToRgb(bh, Math.min(1, s * 0.45 + bs * 0.55), Math.min(1, v * Math.max(0.85, bv)))
        d[i] = Math.round(r * (1 - m) + nr * m)
        d[i + 1] = Math.round(g * (1 - m) + ng * m)
        d[i + 2] = Math.round(b * (1 - m) + nb * m)
      }
      ctx.putImageData(imgData, 0, 0)
    } else if (pal.swap) {
      const imgData = ctx.getImageData(0, 0, cw, ch)
      const d = imgData.data

      if (isBg) {
        const bgSw = pal.swap.bg
        const isToonBg = layerKey === 'bg_aurelius_toon'
        const isShopBg = layerKey === 'bg_kain_cardshop'
        for (let y = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++) {
            const i = (y * cw + x) * 4
            const r = d[i]!
            const g = d[i + 1]!
            const b = d[i + 2]!
            const [h, s, v] = rgbToHsv(r, g, b)
            if (v < 0.13) continue

            let target: readonly [number, number, number]
            let blend: number
            if (isToonBg) {
              if (h >= 62 && h <= 168 && s >= 0.18) {
                target = bgSw.plant
                blend = 0.62
              } else if (y < 185 && v > 0.68 && (h >= 165 && h <= 290)) {
                target = bgSw.sky
                blend = 0.64
              } else if (v < 0.46) {
                target = bgSw.bar
                blend = 0.55
              } else {
                target = bgSw.ruin
                blend = 0.52
              }
            } else if (isShopBg) {
              if (h >= 76 && h <= 168 && s >= 0.18) {
                target = bgSw.plant
                blend = 0.56
              } else if (v > 0.72 && s < 0.28) {
                target = bgSw.sky
                blend = 0.48
              } else if (v < 0.44) {
                target = bgSw.bar
                blend = 0.62
              } else {
                target = bgSw.ruin
                blend = 0.5
              }
            } else if (h >= 62 && h <= 168 && s >= 0.16) {
              target = bgSw.plant
              blend = 0.9
            } else if (y < 168 && v > 0.74 && (s < 0.24 || (h >= 150 && h <= 240))) {
              target = bgSw.sky
              blend = 0.88
            } else if (v < 0.56) {
              target = bgSw.bar
              blend = 0.84
            } else {
              target = bgSw.ruin
              blend = 0.82
            }

            const [th, ts, tv] = target
            const ns = Math.min(
              1,
              Math.max(s * 0.65, ts * (0.45 + 0.55 * (1 - Math.abs(v - 0.55)))),
            )
            const nv = Math.min(1, v * tv)
            const [nr, ng, nb] = hsvToRgb(th, ns, nv)
            d[i] = Math.round(r * (1 - blend) + nr * blend)
            d[i + 1] = Math.round(g * (1 - blend) + ng * blend)
            d[i + 2] = Math.round(b * (1 - blend) + nb * blend)
          }
        }
      } else if (layerKey === 'table' || layerKey === 'table_kain_showcase') {
        const [th, ts] = pal.swap.tableHue
        const m = layerKey === 'table_kain_showcase' ? 0.36 : 0.42
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue
          const r = d[i]!
          const g = d[i + 1]!
          const b = d[i + 2]!
          const [h, s, v] = rgbToHsv(r, g, b)
          if (v < 0.16) continue
          if (h >= 72 && h <= 155 && s >= 0.28) {
            const [ph, ps, pv] = pal.swap.bg.plant
            const [nr, ng, nb] = hsvToRgb(ph, Math.min(1, ps), Math.min(1, v * pv))
            d[i] = nr
            d[i + 1] = ng
            d[i + 2] = nb
          } else {
            const [nr, ng, nb] = hsvToRgb(th, Math.min(1, s * 0.4 + ts), v)
            d[i] = Math.round(r * (1 - m) + nr * m)
            d[i + 1] = Math.round(g * (1 - m) + ng * m)
            d[i + 2] = Math.round(b * (1 - m) + nb * m)
          }
        }
      } else {
        // Dealer semantic channel swap (hair / suit / cravat / gold / skin)
        const chSw = pal.swap.char
        const isBleachedSoul =
          layerKey.endsWith('_soul_drain') || layerKey.endsWith('_utter_defeat')
        const isAurelius = layerKey.startsWith('aurelius_')
        const isKain = layerKey.startsWith('kain_')
        const cravatMinY = 132
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue
          const r = d[i]!
          const g = d[i + 1]!
          const b = d[i + 2]!
          const [h, s, v] = rgbToHsv(r, g, b)

          // Preserve jet-black manga ink & pure whites (eyes, teeth, shirt, silver hair, sweat)
          if (v < 0.14) continue
          if (s < 0.14 && v > 0.56) continue

          const y = Math.floor((i >> 2) / cw)

          let target: readonly [number, number, number] | null = null
          if (isAurelius) {
            if (y >= cravatMinY && (h >= 325 || h <= 14) && s >= 0.25) {
              target = chSw.suit
            } else if (h >= 34 && h <= 68 && s >= 0.4) {
              target = chSw.gold
            } else if (!isBleachedSoul && h >= 8 && h <= 45 && v >= 0.22 && y < 168) {
              if (chSw.paleSkin) {
                const [nr, ng, nb] = hsvToRgb(
                  chSw.skinHueShift,
                  s * chSw.skinSatScale,
                  Math.min(1, v * 1.05),
                )
                d[i] = Math.round(r * 0.45 + nr * 0.55)
                d[i + 1] = Math.round(g * 0.45 + ng * 0.55)
                d[i + 2] = Math.round(b * 0.45 + nb * 0.55)
              } else {
                const [nr, ng, nb] = hsvToRgb(
                  h + chSw.skinHueShift,
                  Math.min(1, s * chSw.skinSatScale),
                  v,
                )
                d[i] = nr
                d[i + 1] = ng
                d[i + 2] = nb
              }
              continue
            }
          } else if (isKain) {
            if (y >= 112 && h >= 195 && h <= 265 && s >= 0.14) {
              target = chSw.suit
            } else if (y >= cravatMinY && (h >= 275 || h <= 10) && s >= 0.18) {
              target = chSw.cravat
            } else if (h >= 34 && h <= 68 && s >= 0.36) {
              target = chSw.gold
            } else if (!isBleachedSoul && h >= 8 && h <= 45 && v >= 0.22 && y < 176) {
              if (chSw.paleSkin) {
                const [nr, ng, nb] = hsvToRgb(
                  chSw.skinHueShift,
                  s * chSw.skinSatScale,
                  Math.min(1, v * 1.05),
                )
                d[i] = Math.round(r * 0.45 + nr * 0.55)
                d[i + 1] = Math.round(g * 0.45 + ng * 0.55)
                d[i + 2] = Math.round(b * 0.45 + nb * 0.55)
              } else {
                const [nr, ng, nb] = hsvToRgb(
                  h + chSw.skinHueShift,
                  Math.min(1, s * chSw.skinSatScale),
                  v,
                )
                d[i] = nr
                d[i + 1] = ng
                d[i + 2] = nb
              }
              continue
            }
          } else {
            // Valenti
            if (!isBleachedSoul && h >= 190 && h <= 247 && s >= 0.16) {
              target = chSw.hair
            } else if (h >= 248 && h <= 322 && s >= 0.16) {
              target = chSw.suit
            } else if (y >= cravatMinY && (h >= 323 || h <= 13) && s >= 0.38) {
              target = chSw.cravat
            } else if (h >= 36 && h <= 68 && s >= 0.42) {
              target = chSw.gold
            } else if (!isBleachedSoul && h >= 8 && h <= 45 && v >= 0.22) {
              if (chSw.paleSkin) {
                const [nr, ng, nb] = hsvToRgb(
                  chSw.skinHueShift,
                  s * chSw.skinSatScale,
                  Math.min(1, v * 1.05),
                )
                d[i] = Math.round(r * 0.45 + nr * 0.55)
                d[i + 1] = Math.round(g * 0.45 + ng * 0.55)
                d[i + 2] = Math.round(b * 0.45 + nb * 0.55)
              } else {
                const [nr, ng, nb] = hsvToRgb(
                  h + chSw.skinHueShift,
                  Math.min(1, s * chSw.skinSatScale),
                  v,
                )
                d[i] = nr
                d[i + 1] = ng
                d[i + 2] = nb
              }
              continue
            }
          }

          if (target) {
            const [th, ts, tv] = target
            const ns = Math.min(1, s * 0.35 + ts * 0.65)
            const nv = Math.min(1, v * tv)
            const [nr, ng, nb] = hsvToRgb(th, ns, nv)
            d[i] = nr
            d[i + 1] = ng
            d[i + 2] = nb
          } else if (
            isBleachedSoul &&
            y < cravatMinY &&
            s > 0.06 &&
            !(h >= 36 && h <= 68 && s >= 0.3)
          ) {
            // Keep shock-bleached hair & face stark white across all JoJo palettes
            const [nr, ng, nb] = hsvToRgb(h, s * 0.22, Math.min(1, v * 1.02))
            d[i] = nr
            d[i + 1] = ng
            d[i + 2] = nb
          }
        }
      }

      ctx.putImageData(imgData, 0, 0)
    }

    this.swappedCache.set(cacheKey, c)
    return c
  }

  /**
   * Computes huge, thick, thumb-friendly antique coin positions right in the DEAD CENTER
   * of the expanded 480x448 marble tabletop (2 centered rows so every emblem & scratch shines!).
   */
  private getMedallionBankLayout(
    state: GameState,
    dx: number,
    dy: number,
  ): BankMedallionSpot[] {
    const count = Math.max(4, Math.min(10, state.config.colorCount))
    const lockedSet = new Set<ColorId>(state.lockedColors)
    const centerX = 248
    const backCount = Math.ceil(count / 2)
    const frontCount = count - backCount
    const cols = Math.max(backCount, frontCount)

    const rx = cols >= 5 ? 20.5 : cols === 4 ? 23.5 : 27.0
    const ry = cols >= 5 ? 12.2 : cols === 4 ? 14.0 : 16.0
    const stepX = cols >= 5 ? 49 : cols === 4 ? 60 : 74
    const backY = 316
    const frontY = 370

    const spots: BankMedallionSpot[] = []
    for (let i = 0; i < count; i++) {
      const isBack = i < backCount
      const colIdx = isBack ? i : i - backCount
      const rowCols = isBack ? backCount : frontCount
      const rowStartX = centerX - ((rowCols - 1) * stepX) / 2
      const cx = rowStartX + colIdx * stepX + dx
      const cy = (isBack ? backY : frontY) + dy
      const isLocked = lockedSet.has(i)
      const stackHeight = isLocked ? 1 : 2
      const topY = cy - (stackHeight - 1) * 6.5
      spots.push({ colorId: i, cx, cy, topY, rx, ry, stackHeight })
    }
    return spots
  }

  /**
   * Computes large centered front-rim brass tabletop action buttons for Breaker mode.
   */
  private getTableActionButtons(state: GameState): TableActionButtonRect[] {
    if (state.role !== 'breaker') return []
    const y = 412
    const h = 28
    if (state.status !== 'playing') {
      return [
        {
          id: 'play_again',
          label: 'もう1回対戦',
          x: 146,
          y,
          w: 188,
          h,
          primary: true,
          readyGlow: true,
        },
      ]
    }
    const hasAnyInput = state.currentGuess.some((c) => c !== null)
    const isFull = state.currentGuess.every((c) => c !== null)
    return [
      { id: 'backspace', label: '戻す', x: 24, y, w: 80, h, disabled: !hasAnyInput },
      { id: 'clear', label: 'クリア', x: 112, y, w: 80, h, disabled: !hasAnyInput },
      { id: 'copy', label: '前回', x: 200, y, w: 80, h, disabled: state.history.length === 0 },
      {
        id: 'submit',
        label: '決 定',
        x: 290,
        y,
        w: 166,
        h,
        primary: true,
        disabled: !isFull,
        readyGlow: isFull,
      },
    ]
  }

  /**
   * Draws interactive stacked thick weathered antique coins centered on the marble tabletop.
   */
  private drawMedallionBank(
    state: GameState,
    faceStyle: CoinFaceStyle,
    dx: number,
    dy: number,
  ): void {
    const spots = this.getMedallionBankLayout(state, dx, dy)
    const lockedSet = new Set<ColorId>(state.lockedColors)
    const colorHintSet = new Set<ColorId>(
      state.trapHints
        .filter((h) => !h.triggered && h.kind === 'color')
        .map((h) => h.value),
    )
    const dupUsedSet = new Set<ColorId>()
    if (!state.config.allowDuplicates && state.role === 'breaker' && state.status === 'playing') {
      state.currentGuess.forEach((c, idx) => {
        if (c !== null && idx !== state.selectedSlot) dupUsedSet.add(c)
      })
    }

    const assistOn = Boolean(this.snapshot?.assistElimination) && state.role === 'breaker' && state.status === 'playing' && state.history.length > 0
    const elimGlobalSet = assistOn ? new Set<ColorId>(this.snapshot?.eliminatedColors ?? []) : new Set<ColorId>()
    const elimSlotSet = assistOn ? new Set<ColorId>(this.snapshot?.eliminatedForSlot ?? []) : new Set<ColorId>()

    for (const spot of spots) {
      const cid = spot.colorId
      const isLocked = lockedSet.has(cid)
      const isDupBlocked = dupUsedSet.has(cid)
      const isElimGlobal = elimGlobalSet.has(cid)
      const isElimSlot = !isElimGlobal && elimSlotSet.has(cid)
      const hasColorTrapHint = colorHintSet.has(cid)
      const isHov =
        state.role === 'breaker' &&
        state.status === 'playing' &&
        !isLocked &&
        this.hoveredTarget?.kind === 'color' &&
        this.hoveredTarget.colorId === cid
      const isPressed = this.pressedColorId === cid

      for (let h = 0; h < spot.stackHeight; h++) {
        const isTop = h === spot.stackHeight - 1
        const lift = isTop ? (isPressed ? 2 : isHov ? -4 : 0) : 0
        const my = spot.cy - h * 6.5 + lift
        const dimTop = isTop && (isDupBlocked || isElimGlobal)
        if (dimTop) this.ctx.globalAlpha = isElimGlobal ? 0.38 : 0.45
        drawTableMedallion(this.ctx, cid, spot.cx, my, spot.rx, spot.ry, 10.5, {
          locked: isTop && isLocked,
          highlight: isTop && isHov,
          numeral: isTop ? String(cid + 1) : '',
          faceStyle,
        })
        if (dimTop) this.ctx.globalAlpha = 1

        // Logical assist markers (toggleable in Settings): global ✕ or current-slot −
        if (isTop && !isLocked && (isElimGlobal || isElimSlot)) {
          const bx = Math.round(spot.cx + spot.rx - 7)
          const by = Math.round(my - spot.ry + 1)
          this.ctx.fillStyle = '#09060d'
          this.ctx.fillRect(bx - 1, by - 1, 11, 11)
          this.ctx.fillStyle = isElimGlobal ? '#a82638' : '#4a5568'
          this.ctx.fillRect(bx, by, 9, 9)
          this.ctx.fillStyle = '#fff5e6'
          if (isElimGlobal) {
            // Crisp 5x5 pixel X mark ("not in answer")
            for (let k = 0; k < 5; k++) {
              this.ctx.fillRect(bx + 2 + k, by + 2 + k, 1, 1)
              this.ctx.fillRect(bx + 6 - k, by + 2 + k, 1, 1)
            }
          } else {
            // Crisp horizontal dash ("not in this slot")
            this.ctx.fillRect(bx + 2, by + 4, 5, 1)
          }
        }

        // Telegraphed crimson/gold danger glint above color-hinted antique coin
        if (isTop && hasColorTrapHint && !isLocked && (this.tick % 16 < 10)) {
          const gy = Math.round(my - spot.ry - 5)
          const gx = Math.round(spot.cx)
          this.ctx.fillStyle = '#09060d'
          this.ctx.fillRect(gx - 3, gy - 1, 7, 5)
          this.ctx.fillStyle = this.tick % 8 < 4 ? '#ff4d63' : '#ffe47a'
          this.ctx.fillRect(gx - 2, gy, 5, 3)
        }
      }
    }
  }

  /**
   * Computes center (x, y) for a given wager slot index on the marble table.
   */
  private getWagerSlotPos(len: number, idx: number, dx: number, dy: number): [number, number] {
    const spacing = len >= 6 ? 34 : len === 5 ? 40 : 46
    const totalW = (len - 1) * spacing
    const centerX = 248
    const startX = centerX - totalW / 2
    const baseY = 254
    const cx = startX + idx * spacing + dx
    const cy = baseY + (idx === 0 || idx === len - 1 ? -1 : 1) + dy
    return [cx, cy]
  }

  /**
   * Draws the interactive active wager row centered on the Cairo café marble table,
   * synced live with the player's current input slots, Maker setup secret, or revealed answer.
   */
  private drawActiveWagerRow(
    state: GameState,
    paletteId: StagePaletteId,
    faceStyle: CoinFaceStyle,
    dx: number,
    dy: number,
  ): void {
    const len = state.config.codeLength
    const pal = getStagePalette(paletteId)
    let slots: Array<ColorId | null> = []
    let highlightIdx = -1
    let pinHits = 0
    let pinBlows = 0
    let showPins = false

    if (state.role === 'maker' && state.phase === 'setup') {
      slots = [...state.setupSecret]
      highlightIdx = state.setupSelectedSlot
    } else if (state.status !== 'playing' && state.revealedSecret !== null) {
      slots = [...state.revealedSecret]
      if (state.status === 'won') {
        pinHits = len
        showPins = true
      }
    } else if (state.role === 'breaker') {
      slots = [...state.currentGuess]
      highlightIdx = state.selectedSlot
      if (state.history.length > 0) {
        const last = state.history[state.history.length - 1]!
        if (last.feedbackVisibility === 'normal') {
          pinHits = last.feedback.hits
          pinBlows = last.feedback.blows
          showPins = true
        }
      }
    } else if (state.history.length > 0) {
      const last = state.history[state.history.length - 1]!
      slots = [...last.guess]
      if (last.feedbackVisibility === 'normal') {
        pinHits = last.feedback.hits
        pinBlows = last.feedback.blows
        showPins = true
      }
    } else {
      slots = Array.from({ length: len }, () => null)
    }

    const slotHintSet = new Set<number>(
      state.trapHints
        .filter((h) => !h.triggered && h.kind === 'slot')
        .map((h) => h.value),
    )

    const rx = len >= 6 ? 15.0 : len === 5 ? 16.8 : 18.5
    const ry = len >= 6 ? 8.8 : len === 5 ? 9.8 : 10.8
    const centerX = 248
    const baseY = 254

    for (let i = 0; i < len; i++) {
      const cid = slots[i] ?? null
      const [cx, baseCy] = this.getWagerSlotPos(len, i, dx, dy)
      let dropY = 0
      let dropProgress = -1
      if (this.coinDropFx && this.coinDropFx.slotIndex === i && cid !== null) {
        dropProgress = this.coinDropFx.tick / this.coinDropFx.duration
        if (dropProgress < 0.35) {
          dropY = -Math.round((1 - dropProgress / 0.35) * 16)
        } else if (dropProgress < 0.65) {
          dropY = -Math.round(Math.sin(((dropProgress - 0.35) / 0.3) * Math.PI) * 3)
        }
      }
      const isHovSlot =
        state.role === 'breaker' &&
        state.status === 'playing' &&
        this.hoveredTarget?.kind === 'slot' &&
        this.hoveredTarget.slotIndex === i
      const cy = baseCy + dropY + (isHovSlot ? -1 : 0)

      // Telegraphed crimson/gold warning tick beneath slot-hinted position
      if (slotHintSet.has(i)) {
        const wy = Math.round(baseCy + ry + 9)
        const wx = Math.round(cx)
        this.ctx.fillStyle = '#09060d'
        this.ctx.fillRect(wx - 5, wy - 1, 11, 3)
        this.ctx.fillStyle = this.tick % 14 < 7 ? '#ff4d63' : '#f0c452'
        this.ctx.fillRect(wx - 4, wy, 9, 1)
      }

      if (cid === null) {
        drawTableMedallion(this.ctx, 0, cx, cy, rx, ry, 2.6, {
          empty: true,
          highlight: i === highlightIdx || isHovSlot,
          numeral: String(i + 1),
        })
      } else {
        drawTableMedallion(this.ctx, cid, cx, cy, rx, ry, 8.6, {
          highlight: i === highlightIdx || isHovSlot,
          faceStyle,
        })
        if (dropProgress >= 0.3) {
          drawCoinLandingFx(this.ctx, cx, baseCy + 2, (dropProgress - 0.3) / 0.7)
        }
      }

      // Bouncing golden pixel arrow above the currently selected input slot
      if (i === highlightIdx && state.status === 'playing') {
        const bob = Math.round(Math.sin(this.tick * 0.28) * 1.8)
        const ax = Math.round(cx)
        const ay = Math.round(baseCy - ry - 10 + bob)
        this.ctx.fillStyle = '#09060d'
        this.ctx.fillRect(ax - 5, ay - 1, 11, 3)
        this.ctx.fillRect(ax - 4, ay + 2, 9, 2)
        this.ctx.fillRect(ax - 2, ay + 4, 5, 2)
        this.ctx.fillStyle = '#ffe885'
        this.ctx.fillRect(ax - 4, ay, 9, 1)
        this.ctx.fillRect(ax - 3, ay + 1, 7, 1)
        this.ctx.fillRect(ax - 2, ay + 2, 5, 1)
        this.ctx.fillRect(ax - 1, ay + 3, 3, 1)
      }
    }

    // Win / Loss revealed answer banner directly above the secret medallions on the table
    if (state.role === 'breaker' && state.status !== 'playing') {
      const label =
        state.status === 'won'
          ? `完全勝利！ (${state.history.length}手)`
          : '敗北・正解メダル'
      const bw = 128
      const bh = 18
      const bx = Math.round(centerX + dx - bw / 2)
      const by = Math.round(baseY + dy - 35)
      this.ctx.fillStyle = '#09060d'
      this.ctx.fillRect(bx, by, bw, bh)
      this.ctx.fillStyle = state.status === 'won' ? '#f0c65a' : pal.theme.dangerBorder
      this.ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2)
      this.ctx.fillStyle = state.status === 'won' ? '#241808' : '#2d0c16'
      this.ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4)
      this.ctx.save()
      this.ctx.textAlign = 'center'
      this.ctx.textBaseline = 'middle'
      this.ctx.font = '900 11px "Hiragino Sans", "Noto Sans JP", sans-serif'
      this.ctx.fillStyle = state.status === 'won' ? '#fff3bd' : '#ffd0d8'
      this.ctx.fillText(label, Math.round(centerX + dx), by + 9.5)
      this.ctx.restore()
    }

    if (showPins) {
      const pinStartX = centerX - ((len - 1) * 8) / 2 + dx
      const pinY = baseY + 15 + dy
      const revealedCount = this.pinRevealFx
        ? Math.min(len, Math.floor((this.pinRevealFx.tick / this.pinRevealFx.duration) * (len + 1)))
        : len

      for (let i = 0; i < len; i++) {
        const px = pinStartX + i * 8
        const isLit = i < revealedCount
        const isHit = isLit && i < pinHits
        const isBlow = isLit && !isHit && i < pinHits + pinBlows
        this.ctx.fillStyle = '#09060d'
        this.ctx.fillRect(px - 3, pinY - 3, 6, 6)
        this.ctx.fillStyle = isHit
          ? pal.theme.hitPin
          : isBlow
            ? pal.theme.blowPin
            : '#3d3647'
        this.ctx.fillRect(px - 2, pinY - 2, 4, 4)
        if (isHit || isBlow) {
          this.ctx.fillStyle = '#ffffff'
          this.ctx.fillRect(px - 2, pinY - 2, 1, 1)
        }
      }
    }
  }

  private drawAnimatedFx(
    dealerId: DealerId,
    mood: DealerMood,
    paletteId: StagePaletteId,
    animTick: number,
    dxBg: number,
    dyBg: number,
    dxChar: number,
    dyChar: number,
    dxTbl: number,
    dyTbl: number,
    forceSpeedlines: boolean,
  ): void {
    const pal = getStagePalette(paletteId)

    // Delicate 1px curling pixel vapor from mint tea glass (Valenti & Aurelius tabletop only)
    if (dealerId !== 'kain') {
      drawPixelMintSteam(this.ctx, animTick, dxTbl, dyTbl)
    }

    // Hanging Moroccan lantern pixel glint (Valenti Cairo bar only)
    if (dealerId === 'valenti' && animTick % 4 < 2) {
      this.ctx.fillStyle = 'rgba(255, 246, 196, 0.68)'
      this.ctx.fillRect(322 + dxBg, 86 + dyBg, 2, 2)
      this.ctx.fillRect(434 + dxBg, 68 + dyBg, 2, 2)
    }

    // Subtle 1px manga radial speedlines for intense expressions or trap lunge
    if (forceSpeedlines) {
      const cx = 240
      const cy = 122
      const count =
        mood === 'breakdown' || mood === 'unhinged' || mood === 'meltdown' ? 68 : 48
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (animTick % 2) * 0.03
        const inner = 104 + ((i * 23 + animTick * 9) % 44)
        const outer = 320
        this.ctx.strokeStyle = i % 5 === 0 ? pal.theme.border : '#08060c'
        this.ctx.lineWidth = i % 7 === 0 ? 2 : 1
        this.ctx.beginPath()
        this.ctx.moveTo(
          Math.round(cx + Math.cos(ang) * inner),
          Math.round(cy + Math.sin(ang) * inner),
        )
        this.ctx.lineTo(
          Math.round(cx + Math.cos(ang) * outer),
          Math.round(cy + Math.sin(ang) * outer),
        )
        this.ctx.stroke()
      }
    }

    // Flying glistening pixel sweat droplets for panic / unhinged / meltdown
    if (mood === 'panic' || mood === 'unhinged' || mood === 'meltdown') {
      const drops =
        mood === 'meltdown'
          ? [
              { sx: -39, sy: -36, vx: -14, vy: 8, phase: 0 },
              { sx: 39, sy: -34, vx: 15, vy: 10, phase: 3 },
              { sx: -44, sy: -8, vx: -18, vy: 16, phase: 6 },
              { sx: 44, sy: -6, vx: 18, vy: 18, phase: 1 },
              { sx: -26, sy: 10, vx: -10, vy: 22, phase: 4 },
              { sx: 26, sy: 12, vx: 10, vy: 22, phase: 7 },
            ]
          : [
              { sx: -38, sy: -32, vx: -13, vy: 9, phase: 0 },
              { sx: 38, sy: -30, vx: 13, vy: 10, phase: 3 },
              { sx: -42, sy: -4, vx: -15, vy: 15, phase: 5 },
              { sx: 42, sy: -2, vx: 15, vy: 15, phase: 2 },
            ]
      const baseCx = 240 + dxChar
      const baseCy = 112 + dyChar
      for (const drop of drops) {
        const p = ((animTick + drop.phase) % 8) / 8
        const px = Math.round(baseCx + drop.sx + drop.vx * p)
        const py = Math.round(baseCy + drop.sy + drop.vy * p * p)
        this.ctx.fillStyle = 'rgba(10, 10, 22, 0.72)'
        this.ctx.fillRect(px - 1, py - 1, 4, 5)
        this.ctx.fillStyle = '#c8f4ff'
        this.ctx.fillRect(px, py, 2, 3)
        this.ctx.fillStyle = '#ffffff'
        this.ctx.fillRect(px, py, 1, 1)
      }
    }
  }

  private draw(): void {
    if (!this.assetsReady || !this.snapshot) return
    const { paletteId, coinFaceStyle, reaction, gameState, parallaxEnabled, forcedMood } = this.snapshot
    const activeMood: DealerMood = forcedMood ?? this.cutInMood ?? reaction.mood
    const pal = getStagePalette(paletteId)
    const animTick = Math.floor(this.tick / 2)

    const idleX = Math.sin(this.tick * 0.04) * 0.06
    const idleY = Math.cos(this.tick * 0.03) * 0.04
    const targetX = parallaxEnabled ? this.pointerX + idleX : 0
    const targetY = parallaxEnabled ? this.pointerY + idleY : 0
    this.smoothX += (targetX - this.smoothX) * 0.12
    this.smoothY += (targetY - this.smoothY) * 0.12

    const dxBg = Math.round(-this.smoothX * 3)
    const dyBg = Math.round(-this.smoothY * 1.5)
    const trembleAmp =
      activeMood === 'unhinged' || activeMood === 'meltdown' || activeMood === 'breakdown'
        ? 2
        : activeMood === 'panic' || activeMood === 'sweat_freeze'
          ? 1
          : 0
    const trembleX =
      trembleAmp > 0 && (animTick & 1) === 1 ? (animTick & 2 ? trembleAmp : -trembleAmp) : 0
    const trembleY = trembleAmp >= 2 && (animTick % 3 === 0) ? 1 : 0

    // Living dealer breathing & reactive action motions (nod / lunge / recoil / collapse)
    const breathSpeed = reaction.tension >= 2 ? 0.18 : 0.09
    const breathY =
      activeMood === 'utter_defeat'
        ? 0
        : Math.round(Math.sin(this.tick * breathSpeed) * (reaction.tension >= 2 ? 1.5 : 1.0))

    let actionY = 0
    let actionScale = 1
    let tableShakeX = 0
    if (this.charAction) {
      const ap = this.charAction.tick / this.charAction.duration
      if (this.charAction.kind === 'nod') {
        actionY = Math.round(Math.sin(ap * Math.PI) * 3)
      } else if (this.charAction.kind === 'lunge') {
        const env = Math.sin(Math.min(1, ap * 1.2) * Math.PI)
        actionScale = 1 + env * 0.07
        actionY = Math.round(env * 4)
      } else if (this.charAction.kind === 'recoil') {
        const env = Math.sin(ap * Math.PI)
        actionScale = 1 - env * 0.04
        actionY = Math.round(-env * 5)
        if (ap < 0.5) tableShakeX = (this.tick & 1) === 0 ? 2 : -2
      } else if (this.charAction.kind === 'collapse') {
        actionY = Math.round(Math.min(1, ap * 1.5) * 8)
      }
    } else if (activeMood === 'utter_defeat') {
      actionY = 7
    }

    const dxChar = Math.round(this.smoothX * 1.2) + trembleX
    const dyChar = Math.round(this.smoothY * 0.8) + trembleY + breathY + actionY
    const dxTbl = Math.round(this.smoothX * 1.0) + tableShakeX
    const dyTbl = Math.round(this.smoothY * 0.4)

    const dealerId = reaction.dealerId
    const npcMood = this.computeNpcMood(gameState, reaction.tension, activeMood)
    const npcDx = Math.round(this.smoothX * 0.4)
    const npcDy = Math.round(this.smoothY * 0.3)
    const npcShockX = npcMood === 'shock' && (animTick & 1) === 1 ? (animTick & 2 ? 1 : -1) : 0
    const charSpriteKey = resolveDealerSpriteKey(dealerId, activeMood)
    const charLayer =
      this.getSwappedLayer(charSpriteKey, paletteId) ??
      this.getSwappedLayer(`${dealerId}_calm`, paletteId)
    const tblLayer =
      dealerId === 'kain'
        ? this.getSwappedLayer('table_kain_showcase', paletteId) ??
          this.getSwappedLayer('table', paletteId)
        : this.getSwappedLayer('table', paletteId)
    const trapActive = this.trapSeq !== null

    const getJumpOffset = (id: IndoorNpcId): { jy: number; jScaleX: number; jScaleY: number } => {
      if (!this.npcTapJump || this.npcTapJump.npcId !== id) {
        return { jy: 0, jScaleX: 1, jScaleY: 1 }
      }
      const u = 1 - this.npcTapJump.ticksLeft / 14
      const hop = Math.sin(u * Math.PI)
      return {
        jy: Math.round(-hop * 10),
        jScaleX: 1 - hop * 0.08,
        jScaleY: 1 + hop * 0.1,
      }
    }

    this.ctx.fillStyle = dealerId === 'aurelius' ? '#120e19' : pal.theme.bg
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H)

    if (dealerId === 'aurelius') {
      // === AURELIUS: VHS VCR deck + CRT TV containing Toon World & 3 Toon Monsters ===
      this.ctx.save()
      clipRoundedRect(
        this.ctx,
        CRT_SCREEN_RECT.x,
        CRT_SCREEN_RECT.y,
        CRT_SCREEN_RECT.w,
        CRT_SCREEN_RECT.h,
        CRT_SCREEN_RECT.r,
      )

      const toonBg = this.getSwappedLayer('bg_aurelius_toon', paletteId)
      if (toonBg) {
        // Show twin crooked castles, winking sun, hills, and top rim of pop-up storybook pages
        this.ctx.drawImage(
          toonBg,
          0,
          10,
          480,
          316,
          CRT_SCREEN_RECT.x + dxBg - 6,
          CRT_SCREEN_RECT.y + dyBg - 4,
          CRT_SCREEN_RECT.w + 12,
          202,
        )
      }
      drawToonWorldAmbience(this.ctx, animTick, dxBg, dyBg)

      // 3 bouncy original rubber-hose Toon Monsters inside Toon World (flanking Aurelius)
      const dragonLayer =
        this.getSwappedLayer(`npc_toon_dragon_${npcMood}`, paletteId) ??
        this.getSwappedLayer('npc_toon_dragon_calm', paletteId)
      const jesterLayer =
        this.getSwappedLayer(`npc_toon_jester_${npcMood}`, paletteId) ??
        this.getSwappedLayer('npc_toon_jester_calm', paletteId)
      const cyclopsLayer =
        this.getSwappedLayer(`npc_toon_cyclops_${npcMood}`, paletteId) ??
        this.getSwappedLayer('npc_toon_cyclops_calm', paletteId)

      const drawToonActor = (
        id: IndoorNpcId,
        layer: HTMLCanvasElement | null,
        baseX: number,
        baseY: number,
        w: number,
        h: number,
        phase: number,
      ): void => {
        if (!layer) return
        const bounce = Math.sin(this.tick * 0.14 + phase)
        const trapPop = trapActive ? -5 : 0
        const { jy, jScaleX, jScaleY } = getJumpOffset(id)
        const sx = jScaleX * (1 + bounce * 0.03)
        const sy = jScaleY * (1 - bounce * 0.035)
        const shockOffX = npcMood === 'shock' ? npcShockX : 0
        const dw = Math.round(w * sx)
        const dh = Math.round(h * sy)
        const dx = Math.round(baseX + npcDx + shockOffX + (w - dw) / 2)
        const dy = Math.round(baseY + npcDy + trapPop + jy + (h - dh))
        this.ctx.drawImage(layer, dx, dy, dw, dh)
      }

      drawToonActor('toon_dragon', dragonLayer, 44, 112, 88, 88, 0.2)
      drawToonActor('toon_jester', jesterLayer, 304, 120, 82, 82, 2.0)
      drawToonActor('toon_cyclops', cyclopsLayer, 358, 114, 84, 84, 3.8)
      if (npcMood === 'shock') {
        drawNpcShockMarks(this.ctx, 344 + npcDx, 126 + npcDy, animTick)
        drawNpcShockMarks(this.ctx, 400 + npcDx, 122 + npcDy, animTick + 5)
      }

      drawPixelTensionAura(
        this.ctx,
        reaction.tension,
        pal.theme.border,
        pal.theme.dangerBorder,
        animTick,
        dxChar,
        dyChar,
      )

      if (charLayer) {
        // Framed cleanly inside CRT aperture so head stays well below VCR bezel
        const baseScale = 1.02
        const cw = Math.round(charLayer.width * baseScale * actionScale)
        const ch = Math.round(charLayer.height * baseScale * actionScale)
        const cx = Math.round(240 + dxChar - cw / 2)
        const cy = Math.round(12 + dyChar - (ch - charLayer.height * baseScale) * 0.45)
        this.ctx.drawImage(charLayer, cx, cy, cw, ch)
      }

      // CRT scanlines, tracking static, glass sheen, VHS PLAY/SP & ticking timecode
      drawVhsScreenFx(this.ctx, animTick, reaction.tension, trapActive, activeMood)
      this.ctx.restore()

      // Outer 1990s CRT TV bezel + top VHS Hi-Fi deck chassis + live green 7-segment LEDs
      const vhsOverlay = this.getSwappedLayer('overlay_vhs_tv', paletteId)
      if (vhsOverlay) {
        this.ctx.drawImage(vhsOverlay, 0, 0, STAGE_W, 360)
      }
      drawVcrDeckLeds(this.ctx, animTick, reaction.tension, trapActive)
    } else if (dealerId === 'kain') {
      // === KAIN: Empty late-1990s Japanese card & board game shop (ZERO NPCs) ===
      const shopBg = this.getSwappedLayer('bg_kain_cardshop', paletteId)
      if (shopBg) {
        // Shifted -38px upward so storefront, lamp, clock, and glowing card showcase all sit cleanly above table
        this.ctx.drawImage(shopBg, dxBg - 6, dyBg - 38, STAGE_W + 12, 360)
      }
      drawCardShopAmbience(this.ctx, animTick, dxBg, dyBg, reaction.tension, trapActive)

      drawPixelTensionAura(
        this.ctx,
        reaction.tension,
        pal.theme.border,
        pal.theme.dangerBorder,
        animTick,
        dxChar,
        dyChar,
      )

      if (charLayer) {
        const baseScale = 1.16
        const cw = Math.round(charLayer.width * baseScale * actionScale)
        const ch = Math.round(charLayer.height * baseScale * actionScale)
        const cx = Math.round(240 + dxChar - cw / 2)
        const cy = Math.round(-6 + dyChar - (ch - charLayer.height * baseScale) * 0.45)
        this.ctx.drawImage(charLayer, cx, cy, cw, ch)
      }
    } else {
      // === VALENTI: Ruined Cairo tavern + upgraded street walkers + 3 indoor Cairo NPCs ===
      const bgLayer = this.getSwappedLayer('bg', paletteId)
      if (bgLayer) {
        this.ctx.drawImage(bgLayer, dxBg - 6, dyBg - 3, STAGE_W + 12, 366)
      }

      drawCairoBackgroundLife(this.ctx, animTick, dxBg, dyBg)

      const bartKey = npcMood === 'smug' ? 'npc_bartender_smug' : 'npc_bartender'
      const specKey = npcMood === 'smug' ? 'npc_spectator_smug' : 'npc_spectator'
      const kidKey =
        npcMood === 'shock'
          ? 'npc_cheat_kid_shock'
          : npcMood === 'smug'
            ? 'npc_cheat_kid_smug'
            : 'npc_cheat_kid'
      const npcBartender =
        this.getSwappedLayer(bartKey, paletteId) ?? this.getSwappedLayer('npc_bartender', paletteId)
      const npcSpectator =
        this.getSwappedLayer(specKey, paletteId) ?? this.getSwappedLayer('npc_spectator', paletteId)
      const npcCheatKid =
        this.getSwappedLayer(kidKey, paletteId) ?? this.getSwappedLayer('npc_cheat_kid', paletteId)

      if (npcBartender) {
        const bartBob = Math.round(Math.sin(this.tick * 0.07) * 1.0)
        const { jy } = getJumpOffset('bartender')
        const bx = 372 + npcDx + npcShockX
        const by = 118 + npcDy + bartBob + Math.round(jy * 0.4)
        this.ctx.drawImage(npcBartender, bx, by, 102, 102)
        if (npcMood === 'shock') {
          drawNpcShockMarks(this.ctx, bx + 52, by + 22, animTick)
        }
      }
      if (npcSpectator) {
        const specBob = Math.round(Math.sin(this.tick * 0.06 + 1.4) * 1.0)
        const { jy } = getJumpOffset('spectator')
        const sx = 304 + npcDx + npcShockX
        const sy = 126 + npcDy + specBob + Math.round(jy * 0.4)
        this.ctx.drawImage(npcSpectator, sx, sy, 104, 104)
        if (npcMood === 'shock') {
          drawNpcShockMarks(this.ctx, sx + 52, sy + 24, animTick + 4)
        }
      }
      if (npcCheatKid) {
        const kidBob = Math.round(Math.sin(this.tick * 0.1 + 0.7) * 1.2)
        const trapPop = trapActive ? -4 : 0
        const kidShockX = npcMood === 'shock' ? -npcShockX : 0
        const { jy } = getJumpOffset('kid')
        this.ctx.drawImage(
          npcCheatKid,
          28 + npcDx + kidShockX,
          128 + npcDy + kidBob + trapPop + Math.round(jy * 0.5),
          98,
          98,
        )
      }

      drawPixelTensionAura(
        this.ctx,
        reaction.tension,
        pal.theme.border,
        pal.theme.dangerBorder,
        animTick,
        dxChar,
        dyChar,
      )

      if (charLayer) {
        const baseScale = 1.16
        const cw = Math.round(charLayer.width * baseScale * actionScale)
        const ch = Math.round(charLayer.height * baseScale * actionScale)
        const cx = Math.round(240 + dxChar - cw / 2)
        const cy = Math.round(-6 + dyChar - (ch - charLayer.height * baseScale) * 0.45)
        this.ctx.drawImage(charLayer, cx, cy, cw, ch)
      }
    }

    if (tblLayer) {
      this.ctx.drawImage(tblLayer, dxTbl - 6, dyTbl, STAGE_W + 12, STAGE_H)
    }

    // High-craft 1px surface ambience: showcase sheen/glints (Kain) or glass meniscus ripples (Valenti/Aurelius)
    if (dealerId === 'kain') {
      drawShowcaseCounterFx(this.ctx, animTick, dxTbl, dyTbl, reaction.tension, trapActive)
    } else {
      drawPixelGlassRipples(this.ctx, reaction.tension, animTick, dxTbl, dyTbl)
    }

    // Dynamic wager row centered on the marble table (back row, with coin landing bounce & sequential pins)
    this.drawActiveWagerRow(gameState, paletteId, coinFaceStyle, dxTbl, dyTbl)

    // High-craft 1px antique brass remaining chip stack & engraved tally plaque (left of center)
    const remainingAttempts = Math.max(0, gameState.config.maxAttempts - gameState.attemptsUsed)
    drawPixelChipStack(this.ctx, remainingAttempts, animTick, dxTbl, dyTbl)

    // High-craft 1px perspective-tilted tarot/trap cards (right of center)
    const springing = this.trapSeq
      ? {
          trapId: this.trapSeq.event.trapId,
          progress: this.trapSeq.tick / this.trapSeq.duration,
        }
      : null
    drawPixelTrapCards(this.ctx, gameState.trapHints, animTick, dxTbl, dyTbl, springing)

    // Large centered thick weathered antique coin selection tray (front-center for mobile thumbs)
    this.drawMedallionBank(gameState, coinFaceStyle, dxTbl, dyTbl)

    const showSpeedlines =
      activeMood === 'glare' ||
      activeMood === 'panic' ||
      activeMood === 'unhinged' ||
      activeMood === 'meltdown' ||
      activeMood === 'breakdown' ||
      activeMood === 'soul_drain' ||
      (this.charAction !== null && this.charAction.kind === 'lunge') ||
      (forcedMood === null && this.cutInMood === null && reaction.speedlines)

    this.drawAnimatedFx(
      dealerId,
      activeMood,
      paletteId,
      animTick,
      dxBg,
      dyBg,
      dxChar,
      dyChar,
      dxTbl,
      dyTbl,
      showSpeedlines,
    )

    // Front-rim per-dealer diegetic tabletop action buttons (戻す / クリア / 前回 / 決定 / もう1回)
    const actionButtons = this.getTableActionButtons(gameState)
    if (actionButtons.length > 0) {
      drawTableActionButtons(
        this.ctx,
        actionButtons,
        this.hoveredTarget?.kind === 'action' ? this.hoveredTarget.id : null,
        this.pressedActionId,
        pal.theme.border,
        animTick,
        dealerId,
      )
    }

    // Contextual retro pixel speech bubbles (Valenti Cairo NPCs / Aurelius Toon Monsters / Kain: NONE)
    if (dealerId !== 'kain') {
      const npcAnchors: Record<IndoorNpcId, [number, number]> = {
        kid: [78 + npcDx, 126 + npcDy],
        spectator: [356 + npcDx, 124 + npcDy],
        bartender: [416 + npcDx, 116 + npcDy],
        toon_dragon: [88 + npcDx, 112 + npcDy],
        toon_jester: [345 + npcDx, 118 + npcDy],
        toon_cyclops: [400 + npcDx, 112 + npcDy],
      }
      if (this.npcTapBubble) {
        const [ax, ay] = npcAnchors[this.npcTapBubble.npcId]
        drawNpcSpeechBubble(this.ctx, this.npcTapBubble.text, ax, ay, npcMood)
      } else if (dealerId === 'aurelius') {
        if (trapActive) {
          const [ax, ay] = npcAnchors.toon_dragon
          drawNpcSpeechBubble(
            this.ctx,
            npcMood === 'shock' ? 'ギョエーーッ!!' : 'ひっかかったー！',
            ax,
            ay,
            npcMood === 'shock' ? 'shock' : 'smug',
          )
        } else if (gameState.status === 'won') {
          drawNpcSpeechBubble(
            this.ctx,
            'ページが破れるぅ！',
            npcAnchors.toon_dragon[0],
            npcAnchors.toon_dragon[1],
            'shock',
          )
          drawNpcSpeechBubble(
            this.ctx,
            'カブトが飛んだ!!',
            npcAnchors.toon_cyclops[0],
            npcAnchors.toon_cyclops[1],
            'shock',
          )
        } else if (gameState.status === 'lost') {
          drawNpcSpeechBubble(
            this.ctx,
            'ドッキリ大成功〜♪',
            npcAnchors.toon_jester[0],
            npcAnchors.toon_jester[1],
            'smug',
          )
        } else if (npcMood === 'shock') {
          const pick = Math.floor(this.tick / 90) % 3
          if (pick === 0) {
            drawNpcSpeechBubble(
              this.ctx,
              'ギョエーーッ!!',
              npcAnchors.toon_dragon[0],
              npcAnchors.toon_dragon[1],
              'shock',
            )
          } else if (pick === 1) {
            drawNpcSpeechBubble(
              this.ctx,
              'バネが伸びるぅ!!',
              npcAnchors.toon_jester[0],
              npcAnchors.toon_jester[1],
              'shock',
            )
          } else {
            drawNpcSpeechBubble(
              this.ctx,
              'た、たすけて〜！',
              npcAnchors.toon_cyclops[0],
              npcAnchors.toon_cyclops[1],
              'shock',
            )
          }
        } else if (npcMood === 'smug') {
          const pick = Math.floor(this.tick / 90) % 2
          if (pick === 0) {
            drawNpcSpeechBubble(
              this.ctx,
              'ひっかかったー！',
              npcAnchors.toon_dragon[0],
              npcAnchors.toon_dragon[1],
              'smug',
            )
          } else {
            drawNpcSpeechBubble(
              this.ctx,
              'ゲラゲラ！',
              npcAnchors.toon_jester[0],
              npcAnchors.toon_jester[1],
              'smug',
            )
          }
        } else {
          const pick = Math.floor(this.tick / 100) % 3
          if (pick === 0) {
            drawNpcSpeechBubble(
              this.ctx,
              'ヒャッハー！',
              npcAnchors.toon_dragon[0],
              npcAnchors.toon_dragon[1],
              'calm',
            )
          } else if (pick === 1) {
            drawNpcSpeechBubble(
              this.ctx,
              'ボクの出番？',
              npcAnchors.toon_jester[0],
              npcAnchors.toon_jester[1],
              'calm',
            )
          } else {
            drawNpcSpeechBubble(
              this.ctx,
              'あそぼーよ！',
              npcAnchors.toon_cyclops[0],
              npcAnchors.toon_cyclops[1],
              'calm',
            )
          }
        }
      } else {
        // Valenti Cairo tavern NPC bubbles
        if (trapActive) {
          const [ax, ay] = npcAnchors.kid
          if (npcMood === 'shock') {
            drawNpcSpeechBubble(this.ctx, 'やべっ、バレた!?', ax, ay, 'shock')
          } else {
            drawNpcSpeechBubble(this.ctx, 'サイン通りだぜ！', ax, ay, 'smug')
          }
        } else if (gameState.status === 'won') {
          const [kx, ky] = npcAnchors.kid
          const [bx, by] = npcAnchors.bartender
          drawNpcSpeechBubble(this.ctx, 'げっ…逃げよっ！', kx, ky, 'shock')
          drawNpcSpeechBubble(this.ctx, '今夜は俺のおごりだ', bx, by, 'calm')
        } else if (gameState.status === 'lost') {
          const [ax, ay] = npcAnchors.spectator
          drawNpcSpeechBubble(this.ctx, 'クク…勝負ありだな', ax, ay, 'smug')
        } else if (npcMood === 'shock') {
          const pick = Math.floor(this.tick / 90) % 3
          if (pick === 0) {
            drawNpcSpeechBubble(
              this.ctx,
              'やべっ、バレた!?',
              npcAnchors.kid[0],
              npcAnchors.kid[1],
              'shock',
            )
          } else if (pick === 1) {
            drawNpcSpeechBubble(
              this.ctx,
              '流れ変わったな！',
              npcAnchors.spectator[0],
              npcAnchors.spectator[1],
              'shock',
            )
          } else {
            drawNpcSpeechBubble(
              this.ctx,
              '大した度胸だ…',
              npcAnchors.bartender[0],
              npcAnchors.bartender[1],
              'shock',
            )
          }
        } else if (npcMood === 'smug') {
          const pick = Math.floor(this.tick / 90) % 2
          if (pick === 0) {
            drawNpcSpeechBubble(
              this.ctx,
              'へへ、引っかかれ…',
              npcAnchors.kid[0],
              npcAnchors.kid[1],
              'smug',
            )
          } else {
            drawNpcSpeechBubble(
              this.ctx,
              '旦那のペースだな',
              npcAnchors.spectator[0],
              npcAnchors.spectator[1],
              'smug',
            )
          }
        } else {
          const pick = Math.floor(this.tick / 100) % 3
          if (pick === 0) {
            drawNpcSpeechBubble(
              this.ctx,
              'ミントティーでも？',
              npcAnchors.bartender[0],
              npcAnchors.bartender[1],
              'calm',
            )
          } else if (pick === 1) {
            drawNpcSpeechBubble(
              this.ctx,
              'いい勝負になりそうだ',
              npcAnchors.spectator[0],
              npcAnchors.spectator[1],
              'calm',
            )
          } else {
            drawNpcSpeechBubble(
              this.ctx,
              'おっ、いい目してるね',
              npcAnchors.kid[0],
              npcAnchors.kid[1],
              'calm',
            )
          }
        }
      }
    }

    // Stage-contained trap trigger action FX (flying snatched chip / blackout smoke / iron chains) + cut-in banner
    if (this.trapSeq) {
      const tp = this.trapSeq.tick / this.trapSeq.duration
      const [sx, sy] = this.getWagerSlotPos(
        gameState.config.codeLength,
        this.trapSeq.event.slotIndex,
        dxTbl,
        dyTbl,
      )
      drawTrapActionFx(this.ctx, this.trapSeq.event, tp, animTick, dxTbl, dyTbl, sx, sy)
      drawStageCutInBanner(
        this.ctx,
        this.trapSeq.event,
        tp,
        pal.theme.border,
        pal.theme.dangerBorder,
      )
    }
  }
}
