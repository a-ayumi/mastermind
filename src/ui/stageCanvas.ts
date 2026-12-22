import type { ColorId, GameState } from '../core/index.ts'
import { DEALER_MOODS } from './dealer.ts'
import type { DealerMood, DealerReaction } from './dealer.ts'
import {
  getStagePalette,
  hsvToRgb,
  rgbToHsv,
} from './jojoPalettes.ts'
import type { StagePaletteId } from './jojoPalettes.ts'
import { drawTableMedallion } from './medallions.ts'

export const STAGE_W = 480
export const STAGE_H = 360

export interface PreloadEntry {
  readonly src: string
  readonly complete: boolean
  readonly naturalWidth: number
}

export interface StageSnapshot {
  readonly paletteId: StagePaletteId
  readonly reaction: DealerReaction
  readonly gameState: GameState
  readonly parallaxEnabled: boolean
  readonly forcedMood: DealerMood | null
}

export class StageRenderer {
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

  private lastPaletteId: StagePaletteId | null = null
  private lastGameWon = false
  private cutInQueue: DealerMood[] = []
  private cutInMood: DealerMood | null = null
  private cutInTicksLeft = 0

  private snapshot: StageSnapshot | null = null
  private onMoodVisualChange?: (mood: DealerMood) => void

  constructor(
    canvas: HTMLCanvasElement,
    stageEl: HTMLElement,
    onMoodVisualChange?: (mood: DealerMood) => void,
  ) {
    this.stageEl = stageEl
    this.onMoodVisualChange = onMoodVisualChange

    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('2D canvas context unavailable')
    this.ctx = ctx
    this.ctx.imageSmoothingEnabled = false

    this.stageEl.addEventListener('pointermove', this.handlePointerMove)
    this.stageEl.addEventListener('pointerleave', this.handlePointerLeave)

    this.startPreload()
    this.timerId = window.setInterval(() => {
      this.tick = (this.tick + 1) % 240
      this.advanceCutIn()
      this.draw()
    }, 125)
  }

  public dispose(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
      this.timerId = null
    }
    this.stageEl.removeEventListener('pointermove', this.handlePointerMove)
    this.stageEl.removeEventListener('pointerleave', this.handlePointerLeave)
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
    const isWon = next.gameState.status === 'won' && next.forcedMood === null

    this.snapshot = next
    this.lastPaletteId = next.paletteId
    this.lastGameWon = isWon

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
        this.cutInMood === 'breakdown' || this.cutInMood === 'meltdown' ? 5 : 6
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

  public triggerShiftFlash(): void {
    this.stageEl.classList.remove('is-shifting')
    void this.stageEl.offsetWidth
    this.stageEl.classList.add('is-shifting')
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.stageEl.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    this.pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2
    this.pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2
  }

  private handlePointerLeave = (): void => {
    this.pointerX = 0
    this.pointerY = 0
  }

  private startPreload(): void {
    const manifest: Array<{ key: string; src: string }> = [
      { key: 'bg', src: './assets/stage/bg_ruined.png' },
      { key: 'table', src: './assets/stage/table_clean.png' },
      ...DEALER_MOODS.map((mood) => ({
        key: mood,
        src: `./assets/stage/valenti_${mood}.png`,
      })),
    ]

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
      this.assetsReady = this.rawImages.has('bg') && this.rawImages.has('table')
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
    if (pal.swap) {
      const imgData = ctx.getImageData(0, 0, cw, ch)
      const d = imgData.data

      if (layerKey === 'bg') {
        const bgSw = pal.swap.bg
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
            if (h >= 62 && h <= 168 && s >= 0.16) {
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
      } else if (layerKey === 'table') {
        const [th, ts] = pal.swap.tableHue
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
            const m = 0.42
            d[i] = Math.round(r * (1 - m) + nr * m)
            d[i + 1] = Math.round(g * (1 - m) + ng * m)
            d[i + 2] = Math.round(b * (1 - m) + nb * m)
          }
        }
      } else {
        // Valenti semantic channel swap (hair / suit / cravat / gold / skin)
        const chSw = pal.swap.char
        const isBleachedSoul = layerKey === 'soul_drain' || layerKey === 'utter_defeat'
        const cravatMinY = 132
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue
          const r = d[i]!
          const g = d[i + 1]!
          const b = d[i + 2]!
          const [h, s, v] = rgbToHsv(r, g, b)

          // Preserve jet-black manga ink & pure whites (eyes, teeth, shirt, sweat)
          if (v < 0.15) continue
          if (s < 0.15 && v > 0.62) continue

          const y = Math.floor((i >> 2) / cw)

          let target: readonly [number, number, number] | null = null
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
   * Draws stacked 3D medallions for EVERY active color in the current rule (4..10 colors)
   * on the right side of the marble tabletop, replacing the old static coins.
   */
  private drawMedallionBank(
    state: GameState,
    dx: number,
    dy: number,
  ): void {
    const count = Math.max(4, Math.min(10, state.config.colorCount))
    const lockedSet = new Set<ColorId>(state.lockedColors)

    const backCount = count <= 5 ? count : Math.ceil(count / 2)
    const frontCount = count - backCount

    const drawRow = (
      ids: number[],
      startX: number,
      baseY: number,
      stepX: number,
      stepY: number,
      rx: number,
      ry: number,
    ): void => {
      for (let i = 0; i < ids.length; i++) {
        const cid = ids[i]!
        const cx = startX + i * stepX + dx
        const cy = baseY + i * stepY + dy
        const isLocked = lockedSet.has(cid)
        const stackHeight = isLocked ? 1 : 2 + (cid % 2)
        for (let h = 0; h < stackHeight; h++) {
          const isTop = h === stackHeight - 1
          drawTableMedallion(this.ctx, cid, cx, cy - h * 4, rx, ry, 3.2, {
            locked: isTop && isLocked,
            numeral: isTop ? String(cid + 1) : '',
          })
        }
      }
    }

    if (frontCount === 0) {
      const ids = Array.from({ length: count }, (_, i) => i)
      drawRow(ids, 362, 280, 18.5, 2, 9.0, 4.7)
    } else {
      const backIds = Array.from({ length: backCount }, (_, i) => i)
      const frontIds = Array.from({ length: frontCount }, (_, i) => backCount + i)
      // Draw back row first (higher y means nearer camera)
      const backSpacing = backCount >= 5 ? 18.5 : 21.5
      const frontSpacing = frontCount >= 5 ? 18.5 : 21.5
      drawRow(backIds, 358, 267, backSpacing, 1.3, 8.4, 4.4)
      drawRow(frontIds, 364, 285, frontSpacing, 1.3, 8.8, 4.6)
    }
  }

  /**
   * Draws the active wager row centered on the Cairo café marble table,
   * synced live with the player's current input slots, Maker setup secret, or latest AI/turn guess.
   */
  private drawActiveWagerRow(
    state: GameState,
    paletteId: StagePaletteId,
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
    } else if (state.role === 'breaker' && state.currentGuess.some((c) => c !== null)) {
      slots = [...state.currentGuess]
      highlightIdx = state.selectedSlot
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
      highlightIdx = state.role === 'breaker' ? state.selectedSlot : -1
    }

    const spacing = len >= 6 ? 24 : len === 5 ? 28 : 32
    const rx = len >= 6 ? 11.0 : len === 5 ? 12.2 : 13.4
    const ry = len >= 6 ? 5.6 : len === 5 ? 6.2 : 6.8
    const totalW = (len - 1) * spacing
    const centerX = 232
    const startX = centerX - totalW / 2
    const baseY = 270

    for (let i = 0; i < len; i++) {
      const cid = slots[i] ?? null
      const cx = startX + i * spacing + dx
      const cy = baseY + (i === 0 || i === len - 1 ? -1 : 1) + dy
      if (cid === null) {
        drawTableMedallion(this.ctx, 0, cx, cy, rx, ry, 2, {
          empty: true,
          highlight: i === highlightIdx,
        })
      } else {
        drawTableMedallion(this.ctx, cid, cx, cy, rx, ry, 4.2, {
          highlight: i === highlightIdx,
        })
      }
    }

    if (showPins) {
      const pinStartX = centerX - ((len - 1) * 8) / 2 + dx
      const pinY = baseY + 15 + dy
      for (let i = 0; i < len; i++) {
        const px = pinStartX + i * 8
        const isHit = i < pinHits
        const isBlow = !isHit && i < pinHits + pinBlows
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
    mood: DealerMood,
    paletteId: StagePaletteId,
    dxBg: number,
    dyBg: number,
    dxChar: number,
    dyChar: number,
    dxTbl: number,
    dyTbl: number,
    forceSpeedlines: boolean,
  ): void {
    const pal = getStagePalette(paletteId)

    // Rising pixel steam from mint tea glass
    for (let i = 0; i < 16; i++) {
      const sy = 204 - i * 3 + dyTbl
      const sx = 82 + Math.round(Math.sin(this.tick * 0.28 + i * 0.5) * 2.5) + dxTbl
      if ((i + this.tick) % 2 === 0) {
        this.ctx.fillStyle = 'rgba(255, 248, 224, 0.52)'
        this.ctx.fillRect(sx, sy, 2, 2)
      }
    }

    // Hanging Moroccan lantern pixel glint
    if (this.tick % 4 < 2) {
      this.ctx.fillStyle = 'rgba(255, 246, 196, 0.68)'
      this.ctx.fillRect(322 + dxBg, 86 + dyBg, 2, 2)
      this.ctx.fillRect(434 + dxBg, 68 + dyBg, 2, 2)
    }

    // Subtle 1px manga radial speedlines for intense expressions
    if (forceSpeedlines) {
      const cx = 240
      const cy = 122
      const count =
        mood === 'breakdown' || mood === 'unhinged' || mood === 'meltdown' ? 68 : 48
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (this.tick % 2) * 0.03
        const inner = 104 + ((i * 23 + this.tick * 9) % 44)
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
        const p = ((this.tick + drop.phase) % 8) / 8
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

    // Drifting translucent pixel soul wisp (魂) arcing cleanly from mouth into dark wall
    if (mood === 'soul_drain' || mood === 'utter_defeat') {
      const isBurst = mood === 'soul_drain'
      const alphaScale = isBurst ? 1 : 0.84
      const p0x = 248 + dxChar
      const p0y = (isBurst ? 140 : 138) + dyChar
      const p1x = 286 + dxChar
      const p1y = (isBurst ? 132 : 124) + dyChar
      const topX =
        (isBurst ? 306 : 300) + dxChar + Math.round(Math.sin(this.tick * 0.25) * 4)
      const topY =
        (isBurst ? 68 : 60) + dyChar + Math.round(Math.cos(this.tick * 0.22) * 4)

      // Smooth quadratic Bezier wispy tail curving out clear of his white hair
      const segs = 16
      for (let i = 0; i < segs; i++) {
        const u = i / (segs - 1)
        const inv = 1 - u
        const sway = Math.sin(this.tick * 0.36 - u * 4.5) * (1.5 + (1 - u) * 2.5)
        const bx = Math.round(inv * inv * p0x + 2 * inv * u * p1x + u * u * topX + sway)
        const by = Math.round(inv * inv * p0y + 2 * inv * u * p1y + u * u * (topY + 12))
        const w = i < 4 ? 2 : i < 9 ? 4 : i < 13 ? 6 : 8
        const h = i < 6 ? 3 : 5
        const fade = (0.28 + 0.58 * u) * alphaScale
        this.ctx.fillStyle = `rgba(98, 206, 255, ${(fade * 0.55).toFixed(2)})`
        this.ctx.fillRect(bx - Math.floor(w / 2) - 1, by - 1, w + 2, h + 2)
        this.ctx.fillStyle = `rgba(232, 252, 255, ${fade.toFixed(2)})`
        this.ctx.fillRect(bx - Math.floor(w / 2), by, w, h)
      }

      // Rounded glowing pixel hitodama / soul head with contrast rim
      const hx = Math.round(topX)
      const hy = Math.round(topY)
      const tipShift = Math.round(Math.sin(this.tick * 0.45) * 2)
      const tipShift2 = Math.round(Math.sin(this.tick * 0.45 - 0.8) * 3)
      // Outer soft ice-cyan glow
      this.ctx.fillStyle = `rgba(96, 214, 255, ${(0.36 * alphaScale).toFixed(2)})`
      this.ctx.fillRect(hx - 10, hy - 7, 20, 18)
      // Crisp 1px deep-teal outline so white soul pops over bright sky or dark walls
      this.ctx.fillStyle = `rgba(38, 128, 168, ${(0.55 * alphaScale).toFixed(2)})`
      this.ctx.fillRect(hx - 8, hy - 8, 16, 16)
      this.ctx.fillRect(hx - 9, hy - 6, 18, 12)
      // Mid pale cyan body
      this.ctx.fillStyle = `rgba(196, 245, 255, ${(0.82 * alphaScale).toFixed(2)})`
      this.ctx.fillRect(hx - 7, hy - 7, 14, 14)
      this.ctx.fillRect(hx - 8, hy - 5, 16, 10)
      // Bright pure white soul core
      this.ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * alphaScale).toFixed(2)})`
      this.ctx.fillRect(hx - 5, hy - 5, 10, 10)
      this.ctx.fillRect(hx - 6, hy - 3, 12, 6)
      // Billowing flame licks rising above head
      this.ctx.fillStyle = `rgba(196, 245, 255, ${(0.8 * alphaScale).toFixed(2)})`
      this.ctx.fillRect(hx - 4 + tipShift, hy - 11, 8, 4)
      this.ctx.fillRect(hx - 2 + tipShift2, hy - 15, 5, 4)
      this.ctx.fillStyle = `rgba(255, 255, 255, ${(0.9 * alphaScale).toFixed(2)})`
      this.ctx.fillRect(hx - 2 + tipShift, hy - 10, 4, 3)
      this.ctx.fillRect(hx - 1 + tipShift2, hy - 14, 2, 3)
      // Tiny hollow spirit eyes on the escaping soul for comedic horror charm
      this.ctx.fillStyle = `rgba(42, 92, 122, ${(0.62 * alphaScale).toFixed(2)})`
      this.ctx.fillRect(hx - 3, hy - 1, 2, 2)
      this.ctx.fillRect(hx + 2, hy - 1, 2, 2)
      this.ctx.fillRect(hx - 1, hy + 2, 3, 2)

      // 4 drifting 2x2 spirit sparks
      for (let s = 0; s < 4; s++) {
        const sp = ((this.tick + s * 5) % 16) / 16
        const sx = Math.round(hx + (s % 2 === 0 ? -1 : 1) * (10 + s * 2) + Math.sin(this.tick * 0.3 + s) * 2)
        const sy = Math.round(hy + 28 - sp * 48)
        const sa = (1 - Math.abs(sp * 2 - 1)) * 0.88 * alphaScale
        this.ctx.fillStyle = `rgba(220, 250, 255, ${sa.toFixed(2)})`
        this.ctx.fillRect(sx, sy, 2, 2)
      }
    }
  }

  private draw(): void {
    if (!this.assetsReady || !this.snapshot) return
    const { paletteId, reaction, gameState, parallaxEnabled, forcedMood } = this.snapshot
    const activeMood: DealerMood = forcedMood ?? this.cutInMood ?? reaction.mood
    const pal = getStagePalette(paletteId)

    const idleX = Math.sin(this.tick * 0.08) * 0.25
    const idleY = Math.cos(this.tick * 0.06) * 0.18
    const targetX = parallaxEnabled ? this.pointerX + idleX : 0
    const targetY = parallaxEnabled ? this.pointerY + idleY : 0
    this.smoothX += (targetX - this.smoothX) * 0.22
    this.smoothY += (targetY - this.smoothY) * 0.22

    const dxBg = Math.round(-this.smoothX * 6)
    const dyBg = Math.round(-this.smoothY * 3)
    const trembleAmp =
      activeMood === 'unhinged' || activeMood === 'meltdown' || activeMood === 'breakdown'
        ? 2
        : activeMood === 'panic' || activeMood === 'sweat_freeze'
          ? 1
          : 0
    const trembleX =
      trembleAmp > 0 && (this.tick & 1) === 1 ? (this.tick & 2 ? trembleAmp : -trembleAmp) : 0
    const trembleY = trembleAmp >= 2 && (this.tick % 3 === 0) ? 1 : 0

    const dxChar = Math.round(this.smoothX * 2) + trembleX
    const dyChar = Math.round(this.smoothY * 1.5) + trembleY
    const dxTbl = Math.round(this.smoothX * 8)
    const dyTbl = Math.round(this.smoothY * 4)

    const bgLayer = this.getSwappedLayer('bg', paletteId)
    const charLayer =
      this.getSwappedLayer(activeMood, paletteId) ?? this.getSwappedLayer('calm', paletteId)
    const tblLayer = this.getSwappedLayer('table', paletteId)

    this.ctx.fillStyle = pal.theme.bg
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H)

    if (bgLayer) {
      this.ctx.drawImage(bgLayer, dxBg - 8, dyBg - 4, STAGE_W + 16, STAGE_H + 8)
    }
    if (charLayer) {
      this.ctx.drawImage(charLayer, 128 + dxChar, 22 + dyChar)
    }
    if (tblLayer) {
      this.ctx.drawImage(tblLayer, dxTbl - 10, 26 + dyTbl, STAGE_W + 20, STAGE_H + 4)
    }

    // Dynamic color-matched embossed medallions for ALL active colors
    this.drawMedallionBank(gameState, dxTbl, dyTbl)

    // Dynamic wager row centered on the marble table
    this.drawActiveWagerRow(gameState, paletteId, dxTbl, dyTbl)

    const showSpeedlines =
      activeMood === 'glare' ||
      activeMood === 'panic' ||
      activeMood === 'unhinged' ||
      activeMood === 'meltdown' ||
      activeMood === 'breakdown' ||
      activeMood === 'soul_drain' ||
      (forcedMood === null && this.cutInMood === null && reaction.speedlines)

    this.drawAnimatedFx(
      activeMood,
      paletteId,
      dxBg,
      dyBg,
      dxChar,
      dyChar,
      dxTbl,
      dyTbl,
      showSpeedlines,
    )
  }
}
