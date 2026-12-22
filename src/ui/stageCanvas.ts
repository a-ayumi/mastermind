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
      drawRow(ids, 362, 272, 18.5, 2, 9.0, 4.7)
    } else {
      const backIds = Array.from({ length: backCount }, (_, i) => i)
      const frontIds = Array.from({ length: frontCount }, (_, i) => backCount + i)
      // Draw back row first (higher y means nearer camera)
      const backSpacing = backCount >= 5 ? 18.5 : 21.5
      const frontSpacing = frontCount >= 5 ? 18.5 : 21.5
      drawRow(backIds, 358, 260, backSpacing, 1.3, 8.4, 4.4)
      drawRow(frontIds, 364, 278, frontSpacing, 1.3, 8.8, 4.6)
    }
  }

  /**
   * Draws a crisp 3x5 pixel bitmap number centered at cx with a 1px outline shadow.
   */
  private drawPixelNumber(
    num: number,
    cx: number,
    y: number,
    fg: string,
    outline: string,
  ): void {
    const glyphs: Record<string, string[]> = {
      '0': ['111', '101', '101', '101', '111'],
      '1': ['010', '110', '010', '010', '111'],
      '2': ['111', '001', '111', '100', '111'],
      '3': ['111', '001', '111', '001', '111'],
      '4': ['101', '101', '111', '001', '001'],
      '5': ['111', '100', '111', '001', '111'],
      '6': ['111', '100', '111', '101', '111'],
      '7': ['111', '001', '001', '010', '010'],
      '8': ['111', '101', '111', '101', '111'],
      '9': ['111', '101', '111', '001', '111'],
    }
    const text = String(Math.max(0, Math.trunc(num)))
    const totalW = text.length * 4 - 1
    const startX = Math.round(cx - totalW / 2)
    const startY = Math.round(y)

    this.ctx.fillStyle = outline
    for (let ci = 0; ci < text.length; ci++) {
      const g = glyphs[text[ci]!] ?? glyphs['0']!
      const gx = startX + ci * 4
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 3; c++) {
          if (g[r]![c] === '1') {
            this.ctx.fillRect(gx + c - 1, startY + r, 3, 1)
            this.ctx.fillRect(gx + c, startY + r - 1, 1, 3)
          }
        }
      }
    }

    this.ctx.fillStyle = fg
    for (let ci = 0; ci < text.length; ci++) {
      const g = glyphs[text[ci]!] ?? glyphs['0']!
      const gx = startX + ci * 4
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 3; c++) {
          if (g[r]![c] === '1') {
            this.ctx.fillRect(gx + c, startY + r, 1, 1)
          }
        }
      }
    }
  }

  /**
   * Draws remaining attempts (残メダル / AI残手番) diegetically on the front-left-center marble
   * as isometric gold betting chip stacks + pixel count badge.
   */
  private drawRemainingChipStack(state: GameState, dx: number, dy: number): void {
    const remaining = Math.max(0, state.config.maxAttempts - state.attemptsUsed)
    const isUrgent = remaining <= 2
    const pulse = isUrgent && (this.tick & 1) === 1
    const baseY = 318 + dy
    const centerX = 186 + dx

    const drawMiniChip = (cx: number, cy: number): void => {
      const rx = 7
      const ry = 3
      const thickness = 2
      // Dark ink outline & shadow
      this.ctx.fillStyle = '#09060d'
      this.ctx.beginPath()
      this.ctx.ellipse(cx, cy + thickness, rx + 1, ry + 1, 0, 0, Math.PI * 2)
      this.ctx.fill()
      this.ctx.fillRect(cx - rx - 1, cy, (rx + 1) * 2, thickness)
      // Side rim
      this.ctx.fillStyle = isUrgent ? '#7a1624' : '#8c5f14'
      this.ctx.beginPath()
      this.ctx.ellipse(cx, cy + thickness, rx, ry, 0, 0, Math.PI * 2)
      this.ctx.fill()
      this.ctx.fillRect(cx - rx, cy, rx * 2, thickness)
      // Top bevel face
      this.ctx.fillStyle = isUrgent
        ? pulse
          ? '#ff7a6e'
          : '#e63e4a'
        : '#f5cb52'
      this.ctx.beginPath()
      this.ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      this.ctx.fill()
      // Inner coin stamp ring
      this.ctx.fillStyle = isUrgent ? '#b82436' : '#c98f22'
      this.ctx.beginPath()
      this.ctx.ellipse(cx, cy, rx - 2, Math.max(1, ry - 1), 0, 0, Math.PI * 2)
      this.ctx.fill()
      // Top highlight pixel
      this.ctx.fillStyle = isUrgent ? '#ffd6cf' : '#fff5c2'
      this.ctx.fillRect(cx - 4, cy - 1, 3, 1)
    }

    if (remaining === 0) {
      // Faint dark empty coin outline on marble
      this.ctx.fillStyle = 'rgba(20, 14, 24, 0.35)'
      this.ctx.beginPath()
      this.ctx.ellipse(centerX, baseY, 8, 3.5, 0, 0, Math.PI * 2)
      this.ctx.fill()
      this.ctx.strokeStyle = 'rgba(20, 14, 24, 0.65)'
      this.ctx.lineWidth = 1
      this.ctx.stroke()
    } else {
      const leftCount = Math.min(8, remaining)
      const rightCount = Math.max(0, remaining - 8)
      const leftX = rightCount > 0 ? 176 + dx : centerX
      const rightX = 196 + dx

      // Subtle grounded shadow
      this.ctx.fillStyle = 'rgba(12, 8, 16, 0.36)'
      this.ctx.beginPath()
      this.ctx.ellipse(leftX + 1, baseY + 3, 9, 4, 0, 0, Math.PI * 2)
      this.ctx.fill()
      if (rightCount > 0) {
        this.ctx.beginPath()
        this.ctx.ellipse(rightX + 1, baseY + 3, 9, 4, 0, 0, Math.PI * 2)
        this.ctx.fill()
      }

      for (let h = 0; h < leftCount; h++) {
        drawMiniChip(leftX, baseY - h * 3)
      }
      for (let h = 0; h < rightCount; h++) {
        drawMiniChip(rightX, baseY - h * 3)
      }
    }

    // Pixel count badge pill right below the stack
    const digits = String(remaining).length
    const pillW = Math.max(12, digits * 4 + 7)
    const pillX = Math.round(centerX - pillW / 2)
    const pillY = Math.round(baseY + 7)
    this.ctx.fillStyle = '#09060d'
    this.ctx.fillRect(pillX, pillY, pillW, 9)
    this.ctx.fillStyle = isUrgent ? '#47121b' : '#211924'
    this.ctx.fillRect(pillX + 1, pillY + 1, pillW - 2, 7)
    this.drawPixelNumber(
      remaining,
      centerX,
      pillY + 2,
      isUrgent ? (pulse ? '#ff9b96' : '#ff7070') : '#ffe27a',
      '#09060d',
    )
  }

  /**
   * Draws armed & spent trap cards diegetically on the front-right-center marble.
   */
  private drawTableTrapCards(state: GameState, dx: number, dy: number): void {
    if (state.totalTraps <= 0) return
    const total = state.totalTraps
    const armed = Math.max(0, Math.min(total, state.armedTrapCount))
    const spacing = 22
    const startX = 294 - ((total - 1) * spacing) / 2 + dx
    const baseY = 312 + dy

    for (let i = 0; i < total; i++) {
      const isArmed = i < armed
      const cx = Math.round(startX + i * spacing)
      const cy = Math.round(baseY + (i % 2 === 0 ? 0 : 2))

      // Contact shadow on marble
      this.ctx.fillStyle = 'rgba(10, 6, 14, 0.36)'
      this.ctx.fillRect(cx - 8, cy - 5, 18, 12)

      // 18x12 crisp isometric-ish miniature card
      this.ctx.fillStyle = '#09060d'
      this.ctx.fillRect(cx - 9, cy - 6, 18, 12)

      if (isArmed) {
        // Sealed crimson-and-gold trap card
        this.ctx.fillStyle = '#a81e30'
        this.ctx.fillRect(cx - 8, cy - 5, 16, 10)
        // Highlight bevel top/left
        this.ctx.fillStyle = '#e84858'
        this.ctx.fillRect(cx - 8, cy - 5, 16, 1)
        this.ctx.fillRect(cx - 8, cy - 5, 1, 10)
        // Inner gold border lines
        this.ctx.fillStyle = '#d9a12b'
        this.ctx.fillRect(cx - 6, cy - 3, 12, 1)
        this.ctx.fillRect(cx - 6, cy + 2, 12, 1)
        this.ctx.fillRect(cx - 6, cy - 3, 1, 6)
        this.ctx.fillRect(cx + 5, cy - 3, 1, 6)
        // Central gold diamond seal
        this.ctx.fillStyle = '#f5cb52'
        this.ctx.fillRect(cx - 1, cy - 2, 2, 4)
        this.ctx.fillRect(cx - 2, cy - 1, 4, 2)
        // Animated glint pixel
        if (this.tick % 6 === i % 6) {
          this.ctx.fillStyle = '#fff9d6'
          this.ctx.fillRect(cx - 1, cy - 2, 2, 2)
        }
      } else {
        // Flipped/charred spent trap card
        this.ctx.fillStyle = '#2a2333'
        this.ctx.fillRect(cx - 8, cy - 5, 16, 10)
        this.ctx.fillStyle = '#473d54'
        this.ctx.fillRect(cx - 7, cy - 4, 14, 8)
        this.ctx.fillStyle = '#231d2b'
        this.ctx.fillRect(cx - 6, cy - 3, 12, 6)
        // Muted red-gray X mark
        this.ctx.fillStyle = '#8a3a46'
        this.ctx.fillRect(cx - 3, cy - 2, 1, 1)
        this.ctx.fillRect(cx - 2, cy - 1, 1, 1)
        this.ctx.fillRect(cx - 1, cy, 2, 1)
        this.ctx.fillRect(cx + 1, cy - 1, 1, 1)
        this.ctx.fillRect(cx + 2, cy - 2, 1, 1)
        this.ctx.fillRect(cx - 3, cy + 2, 1, 1)
        this.ctx.fillRect(cx - 2, cy + 1, 1, 1)
        this.ctx.fillRect(cx + 1, cy + 1, 1, 1)
        this.ctx.fillRect(cx + 2, cy + 2, 1, 1)
      }
    }
  }

  /**
   * Draws menacing tapered pixel flame aura rising closely behind Valenti's shoulders for tension >= 2.
   */
  private drawTensionAura(
    tension: 0 | 1 | 2 | 3,
    paletteId: StagePaletteId,
    dxChar: number,
    dyChar: number,
  ): void {
    if (tension < 2) return
    const pal = getStagePalette(paletteId)
    const cx = 240 + dxChar
    const baseY = 208 + dyChar
    const isMax = tension === 3
    const auraColor = isMax ? pal.theme.dangerBorder : pal.theme.border
    const alphaMain = isMax ? 0.48 : 0.28
    const alphaEdge = isMax ? 0.72 : 0.44

    // Soft layered rising flame columns hugging both sides of shoulders & neck
    const tongues = isMax
      ? [
          { ox: -72, h: 66, w: 12, phase: 0.0 },
          { ox: -58, h: 98, w: 16, phase: 1.1 },
          { ox: -42, h: 124, w: 14, phase: 2.3 },
          { ox: -24, h: 146, w: 16, phase: 0.7 },
          { ox: 0, h: 158, w: 20, phase: 1.9 },
          { ox: 24, h: 146, w: 16, phase: 2.8 },
          { ox: 42, h: 124, w: 14, phase: 0.4 },
          { ox: 58, h: 98, w: 16, phase: 1.5 },
          { ox: 72, h: 66, w: 12, phase: 2.6 },
        ]
      : [
          { ox: -62, h: 52, w: 10, phase: 0.0 },
          { ox: -44, h: 78, w: 14, phase: 1.3 },
          { ox: -22, h: 96, w: 14, phase: 2.4 },
          { ox: 22, h: 96, w: 14, phase: 0.8 },
          { ox: 44, h: 78, w: 14, phase: 1.9 },
          { ox: 62, h: 52, w: 10, phase: 2.9 },
        ]

    for (const t of tongues) {
      const flicker = Math.sin(this.tick * (isMax ? 0.65 : 0.4) + t.phase)
      const tipH = Math.round(t.h + flicker * (isMax ? 10 : 6))
      const steps = 14
      for (let s = 0; s < steps; s++) {
        const u = s / (steps - 1)
        const segW = Math.max(2, Math.round(t.w * (1 - u * 0.85)))
        const sway = Math.round(Math.sin(this.tick * 0.5 + t.phase - u * 3.8) * (u * (isMax ? 5 : 3)))
        const sx = Math.round(cx + t.ox + sway - segW / 2)
        const sy = Math.round(baseY - u * tipH)
        const segH = Math.ceil(tipH / steps) + 1

        // Dark outer dread wash
        this.ctx.globalAlpha = (1 - u * 0.72) * alphaMain
        this.ctx.fillStyle = '#09040f'
        this.ctx.fillRect(sx - 2, sy, segW + 4, segH)

        // Glowing palette-tinted inner flame edge
        this.ctx.globalAlpha = (1 - u * 0.65) * alphaEdge
        this.ctx.fillStyle = auraColor
        this.ctx.fillRect(sx, sy, segW, segH)

        // Dark inner menace streak near base
        if (segW >= 6 && u < 0.65) {
          this.ctx.globalAlpha = (1 - u) * (isMax ? 0.55 : 0.32)
          this.ctx.fillStyle = '#12061c'
          this.ctx.fillRect(sx + 2, sy, segW - 4, segH)
        }
      }
    }
    this.ctx.globalAlpha = 1

    // Subtle rising 2x3 ember pixels drifting off the aura peaks
    const sparkCount = isMax ? 10 : 4
    for (let i = 0; i < sparkCount; i++) {
      const p = ((this.tick + i * 3) % 12) / 12
      const side = i % 2 === 0 ? -1 : 1
      const ex = Math.round(
        cx + side * (28 + (i * 17) % 48) + Math.sin(this.tick * 0.4 + i) * 3,
      )
      const ey = Math.round(baseY - 24 - p * (isMax ? 142 : 96))
      this.ctx.globalAlpha = (1 - p) * (isMax ? 0.75 : 0.45)
      this.ctx.fillStyle = i % 3 === 0 ? '#fff6cf' : auraColor
      this.ctx.fillRect(ex, ey, 2, 3)
    }
    this.ctx.globalAlpha = 1
  }

  /**
   * Draws concentric pulsing ripples inside the whiskey and mint tea glasses based on tension.
   */
  private drawGlassTensionRipples(
    tension: 0 | 1 | 2 | 3,
    paletteId: StagePaletteId,
    dxTbl: number,
    dyTbl: number,
  ): void {
    if (tension === 0) return
    const pal = getStagePalette(paletteId)
    const whiskeyX = 125 + dxTbl
    const whiskeyY = 217 + dyTbl
    const teaX = 77 + dxTbl
    const teaY = 223 + dyTbl

    const drawRing = (cx: number, cy: number, rx: number, ry: number, color: string): void => {
      this.ctx.strokeStyle = color
      this.ctx.lineWidth = 1
      this.ctx.beginPath()
      this.ctx.ellipse(Math.round(cx), Math.round(cy), rx, ry, 0, 0, Math.PI * 2)
      this.ctx.stroke()
    }

    if (tension === 1) {
      const p = (this.tick % 8) / 8
      drawRing(whiskeyX, whiskeyY, 6 + p * 4, 2 + p * 1.2, 'rgba(255, 232, 168, 0.72)')
      return
    }

    if (tension === 2) {
      const p1 = (this.tick % 6) / 6
      const p2 = ((this.tick + 3) % 6) / 6
      drawRing(whiskeyX, whiskeyY, 4 + p1 * 9, 1.5 + p1 * 2.5, 'rgba(255, 238, 180, 0.85)')
      drawRing(whiskeyX, whiskeyY, 4 + p2 * 9, 1.5 + p2 * 2.5, 'rgba(255, 214, 120, 0.65)')
      drawRing(teaX, teaY, 4 + p1 * 5, 1.5 + p1 * 1.5, 'rgba(220, 255, 218, 0.72)')
      // Shimmering ice-cube jitter pixel
      const jx = (this.tick & 1) === 0 ? 1 : -1
      this.ctx.fillStyle = '#fff9e6'
      this.ctx.fillRect(whiskeyX - 4 + jx, whiskeyY - 3, 2, 1)
      return
    }

    // tension === 3: intense fast ripples + crimson danger sheen + tiny splashing droplets
    const p1 = (this.tick % 4) / 4
    const p2 = ((this.tick + 2) % 4) / 4
    this.ctx.fillStyle = 'rgba(255, 82, 102, 0.28)'
    this.ctx.beginPath()
    this.ctx.ellipse(whiskeyX, whiskeyY, 15, 5, 0, 0, Math.PI * 2)
    this.ctx.fill()
    drawRing(whiskeyX, whiskeyY, 3 + p1 * 12, 1.4 + p1 * 3.4, '#ff7a8a')
    drawRing(whiskeyX, whiskeyY, 3 + p2 * 12, 1.4 + p2 * 3.4, pal.theme.border)
    drawRing(teaX, teaY, 3 + p1 * 7, 1.2 + p1 * 2.2, '#ff9aa8')
    drawRing(teaX, teaY, 3 + p2 * 7, 1.2 + p2 * 2.2, '#fff5d6')

    // 3 tiny splashing liquid droplets flicking above the whiskey rim
    const drops = [
      { ox: -9, vy: 8, phase: 0 },
      { ox: 2, vy: 11, phase: 2 },
      { ox: 10, vy: 9, phase: 4 },
    ]
    for (const d of drops) {
      const dp = ((this.tick + d.phase) % 6) / 6
      const arc = 4 * dp * (1 - dp)
      const px = Math.round(whiskeyX + d.ox + (d.ox > 0 ? 2 : -2) * dp)
      const py = Math.round(whiskeyY - 12 - arc * d.vy)
      this.ctx.fillStyle = '#ffd994'
      this.ctx.fillRect(px, py, 1, 2)
      this.ctx.fillStyle = '#fff9e6'
      this.ctx.fillRect(px, py, 1, 1)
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
    const baseY = 256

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

    // Rising pixel steam from mint tea glass (aligned to raised table)
    for (let i = 0; i < 16; i++) {
      const sy = 192 - i * 3 + dyTbl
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

    // Diegetic tension dread aura behind Valenti's shoulders
    this.drawTensionAura(reaction.tension, paletteId, dxChar, dyChar)

    if (charLayer) {
      this.ctx.drawImage(charLayer, 128 + dxChar, 22 + dyChar)
    }
    if (tblLayer) {
      this.ctx.drawImage(tblLayer, dxTbl - 10, 12 + dyTbl, STAGE_W + 20, STAGE_H)
    }

    // Diegetic tension glass ripples
    this.drawGlassTensionRipples(reaction.tension, paletteId, dxTbl, dyTbl)

    // Dynamic color-matched embossed medallions for ALL active colors
    this.drawMedallionBank(gameState, dxTbl, dyTbl)

    // Dynamic wager row centered on the marble table
    this.drawActiveWagerRow(gameState, paletteId, dxTbl, dyTbl)

    // Diegetic remaining attempts chip stack & pixel counter
    this.drawRemainingChipStack(gameState, dxTbl, dyTbl)

    // Diegetic armed/spent trap cards on tabletop
    this.drawTableTrapCards(gameState, dxTbl, dyTbl)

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
