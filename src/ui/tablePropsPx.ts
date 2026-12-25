import type { TrapHint, TriggeredTrapEvent } from '../core/index.ts'
import type { DealerId } from './dealer.ts'
import { getPaletteColor } from './palette.ts'

/**
 * High-craft 1px pixel-art tabletop props & animated FX matching table_clean.png.
 * All sprites are rasterized strictly on integer pixel grids (zero anti-aliased vector strokes)
 * and cached in offscreen canvases for crisp 480x360 pixel rendering.
 */

const NUM_GLYPHS: Readonly<Record<string, readonly string[]>> = {
  '0': ['0110', '1001', '1011', '1101', '1001', '0110'],
  '1': ['010', '110', '010', '010', '010', '111'],
  '2': ['0110', '1001', '0010', '0100', '1000', '1111'],
  '3': ['1110', '0001', '0110', '0001', '1001', '0110'],
  '4': ['0010', '0110', '1010', '1111', '0010', '0010'],
  '5': ['1111', '1000', '1110', '0001', '1001', '0110'],
  '6': ['0110', '1000', '1110', '1001', '1001', '0110'],
  '7': ['1111', '0001', '0010', '0100', '0100', '0100'],
  '8': ['0110', '1001', '0110', '1001', '1001', '0110'],
  '9': ['0110', '1001', '0111', '0001', '1001', '0110'],
}

const propSpriteCache = new Map<string, HTMLCanvasElement>()

function makeOffscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return [c, ctx]
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
}

/**
 * Builds a 20x12 pixel-art isometric antique brass (or crimson-enamel urgent) betting chip.
 * Matches the warm sepia-ink outline, milled reeded side, and directional specular of table_clean.png.
 */
function getChipSprite(urgent: boolean, glintPhase: number): HTMLCanvasElement {
  const key = `chip_${urgent ? 'u' : 'n'}_${glintPhase}`
  const cached = propSpriteCache.get(key)
  if (cached) return cached

  const w = 20
  const h = 12
  const [c, ctx] = makeOffscreen(w, h)

  const cx = 9.5
  const topCy = 4.5
  const rx = 8.4
  const ry = 3.8
  const wallH = 3

  // Palette tuned to match table_clean.png's antique brass tray & sepia ink
  const ink = '#21150e'
  const rimDark = urgent ? '#54141d' : '#5e4017'
  const rimMid = urgent ? '#962332' : '#9c6e28'
  const rimLit = urgent ? '#cf4250' : '#d6a647'
  const rimHi = urgent ? '#ff9e96' : '#fff3bd'
  const coreDark = urgent ? '#6e1420' : '#855c1f'
  const coreMid = urgent ? '#b52838' : '#c99638'
  const coreLit = urgent ? '#e64956' : '#ebd072'

  // 1. Milled cylinder wall (y from topCy to topCy + wallH)
  for (let y = Math.floor(topCy); y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - cx) / rx
      const dyBot = (y - (topCy + wallH)) / ry
      const inBot = dx * dx + dyBot * dyBot <= 1.0
      const inSide = Math.abs(dx) <= 1.0 && y >= topCy && y <= topCy + wallH
      if (!inBot && !inSide) continue

      // Outer 1px outline
      const dxOut = (x - cx) / (rx - 0.9)
      const dyOut = (y - (topCy + wallH)) / (ry - 0.8)
      const isEdge =
        Math.abs(x - cx) > rx - 0.9 ||
        (y > topCy + wallH && dxOut * dxOut + dyOut * dyOut > 1.0)
      if (isEdge) {
        px(ctx, x, y, ink)
        continue
      }

      // Milled reeding vertical stripes with directional left-to-right brass shading
      const normX = (x - (cx - rx)) / (rx * 2)
      const reed = (x & 1) === 0
      let col = rimDark
      if (normX < 0.25) col = reed ? rimHi : rimLit
      else if (normX < 0.52) col = reed ? rimLit : rimMid
      else if (normX < 0.78) col = reed ? rimMid : rimDark
      else col = rimDark
      px(ctx, x, y, col)
    }
  }

  // 2. Top beveled coin face
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - cx) / rx
      const dy = (y - topCy) / ry
      const r2 = dx * dx + dy * dy
      if (r2 > 1.0) continue

      // Crisp 1px outer sepia outline
      const dxIn = (x - cx) / (rx - 1.0)
      const dyIn = (y - topCy) / (ry - 0.9)
      if (dxIn * dxIn + dyIn * dyIn > 1.0) {
        px(ctx, x, y, ink)
        continue
      }

      // Outer brass bevel rim
      const dxCore = (x - cx) / (rx - 2.4)
      const dyCore = (y - topCy) / (ry - 1.55)
      if (dxCore * dxCore + dyCore * dyCore > 1.0) {
        const diag = dx + dy
        if (diag < -0.55) px(ctx, x, y, rimHi)
        else if (diag < 0.25) px(ctx, x, y, rimLit)
        else px(ctx, x, y, rimMid)
        continue
      }

      // Inner recessed ring groove
      const dxGroove = (x - cx) / (rx - 3.3)
      const dyGroove = (y - topCy) / (ry - 2.15)
      if (dxGroove * dxGroove + dyGroove * dyGroove > 1.0) {
        px(ctx, x, y, coreDark)
        continue
      }

      // Inner embossed face with subtle diamond crest & glint sweep
      const manhattan = Math.abs(x - cx) * 0.55 + Math.abs(y - topCy)
      let col = dx + dy < 0 ? coreLit : coreMid
      if (manhattan < 1.35) {
        col = rimHi
      } else if (glintPhase >= 0 && Math.abs((x - y * 1.4) - (glintPhase * 3 - 4)) < 1.1) {
        col = rimHi
      }
      px(ctx, x, y, col)
    }
  }

  propSpriteCache.set(key, c)
  return c
}

/**
 * Draws shaded 4x6 pixel numerals centered at (cx, y).
 */
function drawShadedNumerals(
  ctx: CanvasRenderingContext2D,
  num: number,
  cx: number,
  y: number,
  fg: string,
  hi: string,
  shadow: string,
): void {
  const str = String(Math.max(0, Math.trunc(num)))
  const widths = str.split('').map((ch) => (NUM_GLYPHS[ch]?.[0]?.length ?? 4))
  const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, str.length - 1)
  let gx = Math.round(cx - totalW / 2)
  const gy = Math.round(y)

  for (let i = 0; i < str.length; i++) {
    const ch = str[i]!
    const g = NUM_GLYPHS[ch] ?? NUM_GLYPHS['0']!
    const gw = g[0]!.length
    // Drop shadow pass
    ctx.fillStyle = shadow
    for (let r = 0; r < g.length; r++) {
      for (let col = 0; col < gw; col++) {
        if (g[r]![col] === '1') {
          ctx.fillRect(gx + col + 1, gy + r + 1, 1, 1)
        }
      }
    }
    // Main + top-row highlight pass
    for (let r = 0; r < g.length; r++) {
      for (let col = 0; col < gw; col++) {
        if (g[r]![col] === '1') {
          ctx.fillStyle = r === 0 ? hi : fg
          ctx.fillRect(gx + col, gy + r, 1, 1)
        }
      }
    }
    gx += gw + 1
  }
}

/**
 * Draws remaining attempts (残メダル / AI残手番) as hand-crafted antique brass pixel chip stacks
 * plus an engraved brass-framed tally plaque resting on the marble tabletop.
 */
export function drawPixelChipStack(
  ctx: CanvasRenderingContext2D,
  remaining: number,
  tick: number,
  dx: number,
  dy: number,
): void {
  const safeRem = Math.max(0, Math.trunc(remaining))
  const isUrgent = safeRem <= 2
  const baseY = 374 + dy
  const centerX = 72 + dx

  const drawContactShadow = (sx: number, sy: number): void => {
    // Stepped 1px warm marble shadow ellipse (no smooth vector blur)
    const rx = 10
    const ry = 4
    ctx.fillStyle = 'rgba(48, 34, 22, 0.34)'
    for (let y = -ry; y <= ry; y++) {
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))))
      ctx.fillRect(Math.round(sx - span + 2), Math.round(sy + y + 6), span * 2, 1)
    }
  }

  if (safeRem === 0) {
    // Empty tarnished brass ring impression on marble
    ctx.fillStyle = 'rgba(48, 34, 22, 0.42)'
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2
      ctx.fillRect(
        Math.round(centerX + Math.cos(ang) * 8),
        Math.round(baseY + 4 + Math.sin(ang) * 3.2),
        1,
        1,
      )
    }
  } else {
    const leftCount = Math.min(8, safeRem)
    const rightCount = Math.max(0, safeRem - 8)
    const leftX = rightCount > 0 ? 62 + dx : centerX
    const rightX = 83 + dx

    drawContactShadow(leftX, baseY)
    if (rightCount > 0) drawContactShadow(rightX, baseY)

    const glint = tick % 18 < 6 ? tick % 18 : -1
    const chipBase = getChipSprite(isUrgent, -1)
    const chipTop = getChipSprite(isUrgent, glint)

    for (let h = 0; h < leftCount; h++) {
      const jitter = h === 0 ? 0 : (h * 5) % 4 === 0 ? 1 : (h * 3) % 5 === 0 ? -1 : 0
      const sp = h === leftCount - 1 ? chipTop : chipBase
      ctx.drawImage(sp, Math.round(leftX - 10 + jitter), Math.round(baseY - h * 3 - 4))
    }
    for (let h = 0; h < rightCount; h++) {
      const jitter = h === 0 ? 0 : (h * 7) % 4 === 0 ? -1 : 0
      const sp = h === rightCount - 1 ? chipTop : chipBase
      ctx.drawImage(sp, Math.round(rightX - 10 + jitter), Math.round(baseY - h * 3 - 4))
    }
  }

  // Engraved brass-framed dark-mahogany tally plaque resting right in front of the stack
  const plaqueW = safeRem >= 10 ? 20 : 16
  const plaqueH = 11
  const plX = Math.round(centerX - plaqueW / 2)
  const plY = Math.round(baseY + 9)

  // Soft marble shadow under plaque
  ctx.fillStyle = 'rgba(42, 30, 20, 0.35)'
  ctx.fillRect(plX + 1, plY + 2, plaqueW, plaqueH)
  // Sepia outer outline
  ctx.fillStyle = '#21150e'
  ctx.fillRect(plX, plY, plaqueW, plaqueH)
  // Antique brass beveled frame
  ctx.fillStyle = isUrgent ? '#c94450' : '#c9983a'
  ctx.fillRect(plX + 1, plY + 1, plaqueW - 2, plaqueH - 2)
  // Top-left gold highlight pixel bevel
  ctx.fillStyle = isUrgent ? '#ff9999' : '#fae08a'
  ctx.fillRect(plX + 1, plY + 1, plaqueW - 3, 1)
  ctx.fillRect(plX + 1, plY + 1, 1, plaqueH - 3)
  // Bottom-right bronze shadow bevel
  ctx.fillStyle = isUrgent ? '#6b1822' : '#6e4d1c'
  ctx.fillRect(plX + 2, plY + plaqueH - 2, plaqueW - 3, 1)
  ctx.fillRect(plX + plaqueW - 2, plY + 2, 1, plaqueH - 3)
  // Recessed dark obsidian-mahogany enamel face
  ctx.fillStyle = isUrgent ? '#360f17' : '#1f161b'
  ctx.fillRect(plX + 2, plY + 2, plaqueW - 4, plaqueH - 4)

  const urgentBlink = isUrgent && (tick % 4 < 2)
  drawShadedNumerals(
    ctx,
    safeRem,
    centerX,
    plY + 2,
    isUrgent ? (urgentBlink ? '#ff8a82' : '#e8545e') : '#f0c659',
    isUrgent ? '#ffd6d2' : '#fff7cc',
    '#0d070a',
  )
}

/**
 * Builds a 34x22 perspective-tilted parallelogram tarot/trap card sprite
 * matching the exact perspective slope and 1px dithered craft of table_clean.png's playing cards.
 */
function getTrapCardSprite(armed: boolean, shimmerStep: number): HTMLCanvasElement {
  const key = `tcard_${armed ? 'a' : 's'}_${shimmerStep}`
  const cached = propSpriteCache.get(key)
  if (cached) return cached

  const w = 34
  const h = 22
  const [c, ctx] = makeOffscreen(w, h)

  // Parallelogram corners matching ref_cards.png perspective:
  // Top-left (10, 2) -> Top-right (31, 5)
  // Bottom-left (2, 16) -> Bottom-right (23, 19)
  // Parametrized by u in [0, 1] (left->right) and v in [0, 1] (top->bottom):
  // x = 10 + 21*u - 8*v
  // y =  2 +  3*u + 14*v
  // Inverse (det = 21*14 - (-8)*3 = 294 + 24 = 318):
  // u = ( 14*(x-10) + 8*(y-2)) / 318
  // v = ( -3*(x-10) + 21*(y-2)) / 318

  // 1. Soft cast marble shadow shifted (+1, +2)
  ctx.fillStyle = 'rgba(54, 40, 28, 0.30)'
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - 1 - 10
      const dy = y - 2 - 2
      const u = (14 * dx + 8 * dy) / 318
      const v = (-3 * dx + 21 * dy) / 318
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }

  // 2. Rasterize card body pixel-by-pixel
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - 10
      const dy = y - 2
      const u = (14 * dx + 8 * dy) / 318
      const v = (-3 * dx + 21 * dy) / 318
      if (u < 0 || u > 1 || v < 0 || v > 1) continue

      const du = Math.min(u, 1 - u)
      const dv = Math.min(v, 1 - v)

      // 1px warm sepia-brown card outline
      if (du < 0.055 || dv < 0.08) {
        px(ctx, x, y, armed ? '#2e1b18' : '#3a2c24')
        continue
      }

      // 1px ivory/parchment paper margin (just like ref_cards.png!)
      if (du < 0.13 || dv < 0.17) {
        if (armed) {
          px(ctx, x, y, v < 0.5 ? '#f2e8d0' : '#d6c6a7')
        } else {
          // Singed charred corner edges on spent trap card
          const cornerSinged = (u > 0.72 && v < 0.32) || (u < 0.25 && v > 0.72)
          px(ctx, x, y, cornerSinged ? '#523b30' : '#cfc2a8')
        }
        continue
      }

      if (armed) {
        // Ornate crimson-burgundy dithered damask back + gold frame + diamond wax seal
        const onInnerGoldFrame =
          (du >= 0.13 && du < 0.19) || (dv >= 0.17 && dv < 0.24)
        const distCenter = Math.abs(u - 0.5) * 1.45 + Math.abs(v - 0.5) * 1.15
        const isCornerPip =
          (u < 0.28 || u > 0.72) && (v < 0.34 || v > 0.66)

        if (distCenter < 0.17) {
          // Central golden wax seal crest
          let sealCol = distCenter < 0.08 ? '#fff4bd' : '#f0c452'
          if (shimmerStep >= 0 && Math.abs((u + v) - shimmerStep * 0.28) < 0.18) {
            sealCol = '#ffffff'
          }
          px(ctx, x, y, sealCol)
        } else if (distCenter < 0.24) {
          px(ctx, x, y, '#4a1219')
        } else if (onInnerGoldFrame || isCornerPip) {
          let goldCol = (x + y) % 2 === 0 ? '#deb048' : '#b38129'
          if (shimmerStep >= 0 && Math.abs((u + v) - shimmerStep * 0.28) < 0.14) {
            goldCol = '#fff4bd'
          }
          px(ctx, x, y, goldCol)
        } else {
          // Checkerboard/diamond 1px damask pattern matching ref_cards.png
          const dither = ((x + y) & 1) === 0
          const accent = ((x * 2 + y) % 4) === 0
          let bgCol = dither ? '#a62c34' : '#7d1c24'
          if (accent) bgCol = '#c44b4d'
          if (shimmerStep >= 0 && Math.abs((u + v) - shimmerStep * 0.28) < 0.1) {
            bgCol = '#e67c75'
          }
          px(ctx, x, y, bgCol)
        }
      } else {
        // Flipped/triggered parchment card with scorched dark-crimson X & cracked seal
        const d1 = Math.abs((u - 0.5) - (v - 0.5))
        const d2 = Math.abs((u - 0.5) + (v - 0.5))
        const inCross =
          (d1 < 0.095 || d2 < 0.095) && Math.abs(u - 0.5) < 0.26 && Math.abs(v - 0.5) < 0.28
        const scorchRing = Math.hypot(u - 0.5, v - 0.5) > 0.36 && ((x + y) & 1) === 0
        if (inCross) {
          px(ctx, x, y, d1 < 0.045 || d2 < 0.045 ? '#7a252c' : '#4a1b1f')
        } else if (scorchRing) {
          px(ctx, x, y, '#998972')
        } else {
          px(ctx, x, y, (x + y) % 3 === 0 ? '#cfc1a6' : '#dfd4bc')
        }
      }
    }
  }

  propSpriteCache.set(key, c)
  return c
}

/**
 * Draws armed & spent perspective-tilted tarot/trap cards on the front-right-center marble.
 * Armed cards display their partial telegraphed hint (slot number OR color gem) right on the wax seal,
 * and springing traps pop up with a crisp 1px pixel starburst!
 */
export function drawPixelTrapCards(
  ctx: CanvasRenderingContext2D,
  trapHints: readonly TrapHint[],
  tick: number,
  dx: number,
  dy: number,
  springing?: { readonly trapId: string; readonly progress: number } | null,
): void {
  if (trapHints.length === 0) return
  const total = Math.min(4, trapHints.length)
  const spacing = total >= 4 ? 19 : total === 3 ? 22 : 26
  const startX = 424 - ((total - 1) * spacing) / 2 + dx
  const baseY = 356 + dy

  for (let i = 0; i < total; i++) {
    const hint = trapHints[i]!
    const isSpring = springing !== null && springing !== undefined && springing.trapId === hint.trapId
    const sp = isSpring ? springing.progress : 0
    const isArmed = !hint.triggered || (isSpring && sp < 0.25)

    const cx = Math.round(startX + i * spacing)
    const liftY = isSpring ? Math.round(-Math.sin(Math.min(1, sp * 1.4) * Math.PI) * 16) : 0
    const cy = Math.round(baseY + (i % 2 === 0 ? 0 : 2) + liftY)

    // Periodic metallic shimmer sweep across sealed cards
    const phase = (tick + i * 7) % 36
    const shimmer = isArmed && phase < 7 ? phase : -1
    const sprite = getTrapCardSprite(isArmed, shimmer)
    ctx.drawImage(sprite, cx - 17, cy - 11)

    // Telegraphed partial hint stamped cleanly on armed card's center seal
    if (isArmed) {
      if (hint.kind === 'slot') {
        // Tiny dark-backed gold slot digit right on the card
        ctx.fillStyle = '#241012'
        ctx.fillRect(cx - 3, cy - 4, 7, 8)
        drawShadedNumerals(ctx, hint.value + 1, cx, cy - 3, '#ffe47a', '#ffffff', '#12080a')
      } else {
        // Glowing color-matched enamel gem inlaid in the seal
        const pc = getPaletteColor(hint.value)
        ctx.fillStyle = '#1c0d10'
        ctx.fillRect(cx - 4, cy - 3, 8, 6)
        ctx.fillStyle = pc.bg
        ctx.fillRect(cx - 3, cy - 2, 6, 4)
        ctx.fillStyle = pc.hi
        ctx.fillRect(cx - 2, cy - 2, 3, 1)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(cx - 2, cy - 1, 1, 1)
      }
    }

    // Crisp 1px pixel starburst flash while springing!
    if (isSpring && sp < 0.55) {
      const r = 8 + Math.round(sp * 28)
      const rays = 8
      for (let k = 0; k < rays; k++) {
        const ang = (k / rays) * Math.PI * 2 + sp * 1.2
        const rx = Math.round(cx + Math.cos(ang) * r)
        const ry = Math.round(cy + Math.sin(ang) * (r * 0.65))
        ctx.fillStyle = k % 2 === 0 ? '#fff4bd' : '#ff4d63'
        ctx.fillRect(rx - 1, ry - 1, 2, 2)
      }
    }

    // Delicate 1px curling ash/smoke wisp rising off spent (triggered) trap cards
    if (!isArmed) {
      for (let s = 0; s < 3; s++) {
        const p = ((tick + i * 5 + s * 4) % 16) / 16
        const sx = Math.round(cx + Math.sin(tick * 0.25 + s + i) * 2.2)
        const sy = Math.round(cy - 4 - p * 12)
        ctx.fillStyle = `rgba(110, 96, 86, ${((1 - p) * 0.55).toFixed(2)})`
        ctx.fillRect(sx, sy, 1, 1)
      }
    }
  }
}

/**
 * Draws stage-contained trap effect animations directly on the tabletop:
 * - extra_cost: snatched antique gold chip flying in a high arc to Valenti + "-1" float
 * - blackout: billowing 1px dark pixel smoke veil over the Hit/Blow feedback pins + "? ?"
 * - lock_color: crisp 1px iron chains & brass padlock snapping onto the locked medallion
 */
export function drawTrapActionFx(
  ctx: CanvasRenderingContext2D,
  event: TriggeredTrapEvent,
  progress: number,
  tick: number,
  dxTbl: number,
  dyTbl: number,
  slotCenterX: number,
  slotCenterY: number,
): void {
  const p = Math.max(0, Math.min(1, progress))

  if (event.type === 'extra_cost') {
    // Parabolic snatched chip arc from remaining chip stack (186, 304) up to Valenti (240, 152)
    if (p < 0.78) {
      const u = p / 0.78
      const startX = 186 + dxTbl
      const startY = 300 + dyTbl
      const endX = 240 + dxTbl * 0.3
      const endY = 152 + dyTbl * 0.3
      const cx = Math.round(startX + (endX - startX) * u)
      const cy = Math.round(startY + (endY - startY) * u - Math.sin(u * Math.PI) * 58)
      const chip = getChipSprite(true, tick % 6)
      ctx.drawImage(chip, cx - 10, cy - 6)

      // Trailing 1px gold sparkle trail
      for (let t = 1; t <= 4; t++) {
        const tu = Math.max(0, u - t * 0.055)
        const tx = Math.round(startX + (endX - startX) * tu)
        const ty = Math.round(startY + (endY - startY) * tu - Math.sin(tu * Math.PI) * 58)
        ctx.fillStyle = t % 2 === 0 ? '#fff4bd' : '#ff5e6c'
        ctx.fillRect(tx, ty, 2, 2)
      }
    }
    // Floating crisp "-1" pixel badge rising from the chip stack
    const fy = Math.round(286 + dyTbl - p * 26)
    const fx = Math.round(186 + dxTbl)
    ctx.fillStyle = '#18080c'
    ctx.fillRect(fx - 9, fy - 1, 18, 10)
    ctx.fillStyle = '#ff6b72'
    ctx.fillRect(fx - 7, fy + 3, 4, 2)
    drawShadedNumerals(ctx, 1, fx + 3, fy + 1, '#ff7a82', '#fff0e6', '#18080c')
  } else if (event.type === 'blackout') {
    // Billowing 1px pixel smoke veil swirling over the center Hit/Blow feedback pins
    const pinX = 232 + dxTbl
    const pinY = 271 + dyTbl
    const alpha = p < 0.8 ? 1 : (1 - p) / 0.2
    ctx.globalAlpha = alpha
    const puffs = [
      { ox: -16, oy: -2, r: 9, ph: 0 },
      { ox: -6, oy: -5, r: 11, ph: 1.2 },
      { ox: 6, oy: -4, r: 11, ph: 2.4 },
      { ox: 16, oy: -1, r: 9, ph: 3.6 },
      { ox: 0, oy: 2, r: 10, ph: 0.8 },
    ]
    for (const pf of puffs) {
      const px0 = Math.round(pinX + pf.ox + Math.sin(tick * 0.35 + pf.ph) * 2)
      const py0 = Math.round(pinY + pf.oy + Math.cos(tick * 0.3 + pf.ph) * 1.5)
      const rad = Math.round(pf.r * Math.min(1, p * 4))
      for (let y = -rad; y <= rad; y++) {
        const span = Math.round(rad * Math.sqrt(Math.max(0, 1 - (y * y) / Math.max(1, rad * rad))))
        for (let x = -span; x <= span; x++) {
          const edge = Math.abs(x) >= span - 1 || Math.abs(y) >= rad - 1
          if (edge && ((x + y + tick) & 1) === 1) continue
          ctx.fillStyle = edge ? '#0b0712' : y < 0 ? '#3a2c4d' : '#1f172b'
          ctx.fillRect(px0 + x, py0 + y, 1, 1)
        }
      }
    }
    // Crisp blinking "? ?" pixel glyphs centered inside the smoke veil
    if (p > 0.12 && (tick % 6 < 4)) {
      const drawQ = (qx: number, qy: number): void => {
        const q = ['111', '001', '011', '000', '010']
        ctx.fillStyle = '#09060d'
        ctx.fillRect(qx - 1, qy - 1, 5, 7)
        ctx.fillStyle = '#ff6b82'
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 3; c++) {
            if (q[r]![c] === '1') ctx.fillRect(qx + c, qy + r, 1, 1)
          }
        }
      }
      drawQ(pinX - 7, pinY - 3)
      drawQ(pinX + 4, pinY - 3)
    }
    ctx.globalAlpha = 1
  } else if (event.type === 'lock_color') {
    // Iron chain links & miniature padlock slamming onto the triggered slot medallion
    const snap = Math.min(1, p * 4.5)
    const cx = Math.round(slotCenterX)
    const cy = Math.round(slotCenterY)
    const reach = Math.round(13 * snap)
    for (let d = -reach; d <= reach; d += 2) {
      const linkCol = (d & 2) === 0 ? '#dce6f2' : '#7b8a9e'
      // Diagonal X iron chains
      ctx.fillStyle = '#0d0914'
      ctx.fillRect(cx + d - 1, cy + Math.round(d * 0.5) - 1, 3, 3)
      ctx.fillRect(cx + d - 1, cy - Math.round(d * 0.5) - 1, 3, 3)
      ctx.fillStyle = linkCol
      ctx.fillRect(cx + d, cy + Math.round(d * 0.5), 1, 1)
      ctx.fillRect(cx + d, cy - Math.round(d * 0.5), 1, 1)
    }
    // Miniature brass padlock clamping shut at center
    const lockY = Math.round(cy - 6 - (1 - snap) * 14)
    ctx.fillStyle = '#09060d'
    ctx.fillRect(cx - 4, lockY - 4, 8, 5)
    ctx.fillStyle = '#dce6f2'
    ctx.fillRect(cx - 3, lockY - 3, 6, 3)
    ctx.fillStyle = '#09060d'
    ctx.fillRect(cx - 2, lockY - 2, 4, 2)
    ctx.fillStyle = '#09060d'
    ctx.fillRect(cx - 5, lockY, 10, 8)
    ctx.fillStyle = '#e0ad34'
    ctx.fillRect(cx - 4, lockY + 1, 8, 6)
    ctx.fillStyle = '#fff4b8'
    ctx.fillRect(cx - 4, lockY + 1, 8, 1)
    ctx.fillStyle = '#1a0e06'
    ctx.fillRect(cx - 1, lockY + 3, 2, 3)
    // Clash spark on slam
    if (p > 0.15 && p < 0.42) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(cx - 8, lockY, 3, 1)
      ctx.fillRect(cx + 6, lockY, 3, 1)
      ctx.fillRect(cx, lockY - 7, 1, 3)
    }
  }
}

/**
 * Draws a crisp 1px pixel-art landing spark ring when a player places a medallion on the table.
 */
export function drawCoinLandingFx(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  progress: number,
): void {
  const p = Math.max(0, Math.min(1, progress))
  const rx = 11 + p * 11
  const ry = 5 + p * 5
  const sparks = 6
  ctx.globalAlpha = 1 - p
  for (let i = 0; i < sparks; i++) {
    const ang = (i / sparks) * Math.PI * 2 + 0.3
    const sx = Math.round(cx + Math.cos(ang) * rx)
    const sy = Math.round(cy + Math.sin(ang) * ry - Math.sin(p * Math.PI) * 4)
    ctx.fillStyle = i % 2 === 0 ? '#fff5c2' : '#e8b84b'
    ctx.fillRect(sx, sy, 2, 2)
  }
  ctx.globalAlpha = 1
}

/**
 * Draws a crisp retro arcade cut-in banner inside the top-left/center of the 480x360 stage
 * so trap triggers are 100% self-contained inside the picture (clear of the top-right 設定 button).
 */
export function drawStageCutInBanner(
  ctx: CanvasRenderingContext2D,
  event: TriggeredTrapEvent,
  progress: number,
  borderHex: string,
  dangerHex: string,
): void {
  const p = Math.max(0, Math.min(1, progress))
  // Slide in fast, hold steady, slide out
  let slide = 1
  if (p < 0.14) slide = p / 0.14
  else if (p > 0.84) slide = (1 - p) / 0.16

  const bw = 278
  const bh = 36
  const bx = Math.round(-bw + (bw + 10) * slide)
  const by = 8

  // Sharp double-beveled retro arcade frame
  ctx.fillStyle = 'rgba(7, 4, 12, 0.92)'
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4)
  ctx.fillStyle = dangerHex
  ctx.fillRect(bx, by, bw, bh)
  ctx.fillStyle = '#09060d'
  ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4)
  ctx.fillStyle = '#2d0c16'
  ctx.fillRect(bx + 3, by + 3, bw - 6, bh - 6)
  // Left gold accent bar
  ctx.fillStyle = borderHex
  ctx.fillRect(bx + 3, by + 3, 4, bh - 6)

  const title =
    event.type === 'extra_cost'
      ? '罠発動！ チップ強奪（残-1）'
      : event.type === 'blackout'
        ? '罠発動！ 目隠し（判定隠蔽）'
        : `罠発動！ 色縛り（色${event.colorId + 1}を次手封印）`
  const sub = `※ ${event.slotIndex + 1}桁目に「${event.colorId + 1}」は無し確定！`

  ctx.save()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.font = '900 12px "Hiragino Sans", "Noto Sans JP", sans-serif'
  ctx.fillStyle = '#09060d'
  ctx.fillText(title, bx + 13, by + 6)
  ctx.fillStyle = '#fff2c2'
  ctx.fillText(title, bx + 12, by + 5)

  ctx.font = '700 10px "Hiragino Sans", "Noto Sans JP", sans-serif'
  ctx.fillStyle = '#ffb8c2'
  ctx.fillText(sub, bx + 12, by + 21)
  ctx.restore()
}

/**
 * Rasterizes a crisp 1px integer-stepped pixel ellipse outline (zero anti-aliasing)
 * clipped to a max bounding oval so ripples never bleed outside glass walls.
 */
function plotClippedPixelOval(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  clipRx: number,
  clipRy: number,
  color: string,
  ditherSkip = false,
): void {
  const steps = Math.max(20, Math.round(rx * 5))
  ctx.fillStyle = color
  let prevX = -9999
  let prevY = -9999
  for (let i = 0; i < steps; i++) {
    const ang = (i / steps) * Math.PI * 2
    const x = Math.round(cx + Math.cos(ang) * rx)
    const y = Math.round(cy + Math.sin(ang) * ry)
    if (x === prevX && y === prevY) continue
    prevX = x
    prevY = y
    if (ditherSkip && ((x + y) & 1) === 1) continue
    const nx = (x - cx) / clipRx
    const ny = (y - cy) / clipRy
    if (nx * nx + ny * ny <= 1.0) {
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

/**
 * Draws crisp 1px pixel-art meniscus ripples, shimmering ice glints, and micro amber droplets
 * inside the whiskey and mint tea glasses matching table_clean.png's exact liquid palette.
 */
export function drawPixelGlassRipples(
  ctx: CanvasRenderingContext2D,
  tension: 0 | 1 | 2 | 3,
  tick: number,
  dxTbl: number,
  dyTbl: number,
): void {
  if (tension === 0) return

  // Exact liquid meniscus centers aligned to tblLayer drawn at y = 12 + dyTbl
  const whiskeyX = 126 + dxTbl
  const whiskeyY = 216 + dyTbl
  const teaX = 77 + dxTbl
  const teaY = 221 + dyTbl

  if (tension === 1) {
    // Gentle single expanding amber-cream meniscus ripple on whiskey
    const p = (tick % 10) / 10
    plotClippedPixelOval(
      ctx,
      whiskeyX,
      whiskeyY,
      4 + p * 8,
      1.3 + p * 2.1,
      13.5,
      3.8,
      p < 0.5 ? '#fae0a0' : '#d69745',
      p > 0.65,
    )
    return
  }

  if (tension === 2) {
    // Dual concentric warm-amber ripples on whiskey + subtle mint-tea vibration + ice glint
    const p1 = (tick % 8) / 8
    const p2 = ((tick + 4) % 8) / 8
    plotClippedPixelOval(ctx, whiskeyX, whiskeyY, 3 + p1 * 10, 1.1 + p1 * 2.6, 13.5, 3.8, '#fff2c4')
    plotClippedPixelOval(
      ctx,
      whiskeyX,
      whiskeyY,
      3 + p2 * 10,
      1.1 + p2 * 2.6,
      13.5,
      3.8,
      '#e3a64b',
      true,
    )
    plotClippedPixelOval(ctx, teaX, teaY, 2.5 + p1 * 5.5, 1.0 + p1 * 1.6, 8.5, 2.8, '#ebffd4', true)

    // 1px trembling specular glints on the whiskey ice cubes
    const jitter = (tick & 1) === 0 ? 0 : 1
    px(ctx, whiskeyX - 6 + jitter, whiskeyY - 3, '#ffffff')
    px(ctx, whiskeyX + 4 - jitter, whiskeyY - 4, '#fff8db')
    return
  }

  // tension === 3: intense trembling ripples on both glasses + rim shimmer + tiny outlined amber droplets
  const p1 = (tick % 5) / 5
  const p2 = ((tick + 2) % 5) / 5
  plotClippedPixelOval(ctx, whiskeyX, whiskeyY, 2.5 + p1 * 11, 1.1 + p1 * 2.8, 13.5, 4.0, '#fff7d6')
  plotClippedPixelOval(ctx, whiskeyX, whiskeyY, 2.5 + p2 * 11, 1.1 + p2 * 2.8, 13.5, 4.0, '#ebaa44')
  plotClippedPixelOval(ctx, teaX, teaY, 2 + p1 * 6.5, 0.9 + p1 * 1.9, 8.5, 2.9, '#f2ffd9')
  plotClippedPixelOval(ctx, teaX, teaY, 2 + p2 * 6.5, 0.9 + p2 * 1.9, 8.5, 2.9, '#c7b863', true)

  // Trembling ice-cube sparkle & meniscus crest flicker
  const jx = (tick & 1) === 0 ? -1 : 1
  px(ctx, whiskeyX - 6 + jx, whiskeyY - 3, '#ffffff')
  px(ctx, whiskeyX - 5 + jx, whiskeyY - 3, '#fff0ba')
  px(ctx, whiskeyX + 5 - jx, whiskeyY - 5, '#ffffff')
  px(ctx, teaX - 2 + jx, teaY - 1, '#f7ffe6')

  // 2 tiny 1px-outlined amber whiskey droplets popping subtly above the glass rim
  const drops = [
    { ox: -7, dir: -1, peak: 7, phase: 0 },
    { ox: 6, dir: 1, peak: 8, phase: 3 },
  ]
  for (const d of drops) {
    const dp = ((tick + d.phase) % 7) / 7
    const arc = 4 * dp * (1 - dp)
    const pxX = Math.round(whiskeyX + d.ox + d.dir * dp * 3)
    const pxY = Math.round(whiskeyY - 11 - arc * d.peak)
    // Crisp sepia micro-outline + amber core + white glint
    ctx.fillStyle = '#47220a'
    ctx.fillRect(pxX - 1, pxY, 3, 2)
    ctx.fillRect(pxX, pxY - 1, 1, 4)
    px(ctx, pxX, pxY, '#fff3c4')
    px(ctx, pxX, pxY + 1, '#e69b38')
  }
}

/**
 * Draws a delicate 1px-stepped curling pixel vapor wisp rising from the mint tea glass.
 */
export function drawPixelMintSteam(
  ctx: CanvasRenderingContext2D,
  tick: number,
  dxTbl: number,
  dyTbl: number,
): void {
  const baseX = 80 + dxTbl
  const baseY = 196 + dyTbl
  for (let strand = 0; strand < 2; strand++) {
    const offX = strand === 0 ? -3 : 4
    const len = strand === 0 ? 22 : 16
    for (let i = 0; i < len; i++) {
      const u = i / len
      const sway = Math.sin(tick * 0.24 + i * 0.32 + strand * 2.2) * (1.2 + u * 2.4)
      const sx = Math.round(baseX + offX + sway)
      const sy = Math.round(baseY - i * 1.8)
      // Dither fade as steam rises
      if (u > 0.55 && ((i + tick + strand) & 1) === 1) continue
      if (u > 0.8 && ((i + tick) % 3) !== 0) continue
      const alpha = (1 - u * 0.82) * (strand === 0 ? 0.52 : 0.36)
      ctx.fillStyle = `rgba(255, 250, 232, ${alpha.toFixed(2)})`
      ctx.fillRect(sx, sy, 1, 1)
      if (i % 4 === 0 && u < 0.5) {
        ctx.fillStyle = `rgba(255, 250, 232, ${(alpha * 0.55).toFixed(2)})`
        ctx.fillRect(sx + 1, sy, 1, 1)
      }
    }
  }
}

/**
 * Draws a crisp 1990s CPS-2 / PC-98 style 1px-stepped jagged pixel-art menacing aura
 * hugging Valenti's shoulders (uses checkerboard dithering instead of muddy alpha blocks).
 */
export function drawPixelTensionAura(
  ctx: CanvasRenderingContext2D,
  tension: 0 | 1 | 2 | 3,
  borderHex: string,
  dangerHex: string,
  tick: number,
  dxChar: number,
  dyChar: number,
): void {
  if (tension < 2) return

  const cx = 240 + dxChar
  const baseY = 208 + dyChar
  const isMax = tension === 3
  const primary = isMax ? dangerHex : borderHex
  const accent = isMax ? borderHex : '#fff3bd'

  // Stepped jagged pixel flame tongues hugging shoulders & collar
  const tongues = isMax
    ? [
        { ox: -70, h: 64, w: 11, phase: 0.2 },
        { ox: -54, h: 98, w: 14, phase: 1.4 },
        { ox: -36, h: 126, w: 13, phase: 2.5 },
        { ox: -16, h: 148, w: 14, phase: 0.9 },
        { ox: 16, h: 148, w: 14, phase: 2.1 },
        { ox: 36, h: 126, w: 13, phase: 0.5 },
        { ox: 54, h: 98, w: 14, phase: 1.8 },
        { ox: 70, h: 64, w: 11, phase: 2.9 },
      ]
    : [
        { ox: -60, h: 48, w: 9, phase: 0.3 },
        { ox: -40, h: 76, w: 12, phase: 1.6 },
        { ox: -18, h: 94, w: 11, phase: 2.7 },
        { ox: 18, h: 94, w: 11, phase: 1.0 },
        { ox: 40, h: 76, w: 12, phase: 2.2 },
        { ox: 60, h: 48, w: 9, phase: 0.7 },
      ]

  for (const t of tongues) {
    const wave = Math.sin(tick * (isMax ? 0.65 : 0.42) + t.phase)
    const tipH = Math.round(t.h + wave * (isMax ? 9 : 5))
    for (let dy = 0; dy < tipH; dy += 2) {
      const u = dy / tipH
      // Taper cleanly to a 1px sharp tip
      const halfW = Math.max(0, Math.round((t.w * 0.5) * Math.pow(1 - u, 0.85)))
      const sway = Math.round(Math.sin(tick * 0.55 + t.phase - u * 4.4) * (u * (isMax ? 6 : 3.5)))
      const xCenter = Math.round(cx + t.ox + sway)
      const yRow = Math.round(baseY - dy)

      // Outer 1px dithered dark-ink aura contour
      if (((yRow + tick) & 1) === 0 || u < 0.7) {
        ctx.fillStyle = '#0b0612'
        ctx.fillRect(xCenter - halfW - 2, yRow, 1, 2)
        ctx.fillRect(xCenter + halfW + 2, yRow, 1, 2)
      }

      // Colored flame rim (1px-stepped, Bayer-dithered near tips)
      for (let x = xCenter - halfW - 1; x <= xCenter + halfW + 1; x++) {
        const edgeDist = Math.min(x - (xCenter - halfW - 1), (xCenter + halfW + 1) - x)
        if (u > 0.72 && ((x + yRow) & 1) === 1) continue
        if (edgeDist === 0) {
          ctx.fillStyle = '#0b0612'
        } else if (edgeDist === 1) {
          ctx.fillStyle = u > 0.45 && ((x + yRow) & 1) === 0 ? accent : primary
        } else if (edgeDist === 2 && isMax) {
          ctx.fillStyle = ((x + yRow) & 1) === 0 ? primary : '#160921'
        } else {
          // Hollow dark menace core
          if (((x + yRow) & 1) === 0) {
            ctx.fillStyle = '#12071c'
          } else {
            continue
          }
        }
        ctx.fillRect(x, yRow, 1, 2)
      }
    }
  }

  // Crisp 1px-outlined rising pixel sparks
  const sparks = isMax ? 8 : 3
  for (let i = 0; i < sparks; i++) {
    const p = ((tick + i * 3) % 12) / 12
    const side = i % 2 === 0 ? -1 : 1
    const ex = Math.round(cx + side * (30 + (i * 19) % 44) + Math.sin(tick * 0.4 + i) * 3)
    const ey = Math.round(baseY - 26 - p * (isMax ? 136 : 86))
    ctx.fillStyle = '#0b0612'
    ctx.fillRect(ex - 1, ey - 1, 3, 4)
    ctx.fillStyle = i % 2 === 0 ? accent : primary
    ctx.fillRect(ex, ey, 1, 2)
  }
}

export type TableActionId = 'backspace' | 'clear' | 'copy' | 'submit' | 'play_again'

export interface TableActionButtonRect {
  readonly id: TableActionId
  readonly label: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly primary?: boolean
  readonly disabled?: boolean
  readonly readyGlow?: boolean
}

/**
 * Draws crisp 1px per-dealer diegetic tabletop action controls along the front rim
 * so Breaker gameplay is 100% playable inside the 480x448 stage canvas:
 *  - valenti:  engraved antique brass & burgundy-velvet tavern plaques with corner rivets
 *  - aurelius: molded 1990s VHS VCR / remote physical plastic keys with transport symbols & LED
 *  - kain:     beveled wooden/ivory board-game tile tokens with corner diamond pips
 */
export function drawTableActionButtons(
  ctx: CanvasRenderingContext2D,
  buttons: readonly TableActionButtonRect[],
  hoveredId: TableActionId | null,
  pressedId: TableActionId | null,
  accentHex: string,
  tick: number,
  dealerId: DealerId = 'valenti',
): void {
  if (buttons.length === 0) return

  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (const b of buttons) {
    const isHov = hoveredId === b.id && !b.disabled
    const isPrs = pressedId === b.id && !b.disabled
    const py = b.y + (isPrs ? 1 : 0)
    const pulse = Boolean(b.readyGlow && tick % 12 < 6)

    if (dealerId === 'aurelius') {
      // === AURELIUS: 1990s VHS VCR / Remote physical molded plastic keys ===
      // Recessed bezel slot shadow
      ctx.fillStyle = '#090910'
      ctx.fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 3)

      // 3D lower keycap skirt (sinks 1px when pressed)
      const skirtCol = b.disabled ? '#181a22' : b.primary ? '#223830' : '#1b1d28'
      ctx.fillStyle = skirtCol
      ctx.fillRect(b.x, py + 2, b.w, b.h - 2)

      // Outer molded rim
      const rimCol = b.disabled
        ? '#2d303c'
        : b.primary
          ? pulse || isHov
            ? '#7dffb0'
            : '#49cc82'
          : isHov
            ? '#9aa8cc'
            : '#5c6278'
      ctx.fillStyle = rimCol
      ctx.fillRect(b.x, py, b.w, b.h - 2)

      // Keycap top surface
      const topCol = b.disabled
        ? '#22242e'
        : b.primary
          ? isHov || pulse
            ? '#24523b'
            : '#1c402f'
          : isHov
            ? '#42475a'
            : '#313545'
      ctx.fillStyle = topCol
      ctx.fillRect(b.x + 1, py + 1, b.w - 2, b.h - 4)

      // Crisp top specular plastic ridge
      if (!b.disabled) {
        ctx.fillStyle = b.primary ? '#86ffc0' : '#7b849e'
        ctx.fillRect(b.x + 2, py + 1, b.w - 4, 1)
      }

      // Glowing green VCR status LED dot on primary [▶ 決定] key
      if (b.primary) {
        const ledCol = b.disabled ? '#26382f' : pulse ? '#b8ffd6' : '#4dff91'
        ctx.fillStyle = '#0a120e'
        ctx.fillRect(b.x + 8, py + Math.floor(b.h / 2) - 3, 5, 5)
        ctx.fillStyle = ledCol
        ctx.fillRect(b.x + 9, py + Math.floor(b.h / 2) - 2, 3, 3)
      }

      const vcrLabel =
        b.id === 'backspace'
          ? '◀◀ 戻す'
          : b.id === 'clear'
            ? '■ クリア'
            : b.id === 'copy'
              ? '↻ 前回'
              : b.id === 'submit'
                ? '▶ 決 定'
                : `▶ ${b.label}`

      ctx.font = b.primary
        ? '900 12.5px "Courier New", "Hiragino Sans", monospace'
        : '800 10.5px "Courier New", "Hiragino Sans", monospace'
      const tx = Math.round(b.x + b.w / 2 + (b.primary ? 4 : 0))
      const ty = Math.round(py + (b.h - 2) / 2 + 0.5)
      ctx.fillStyle = '#07080d'
      ctx.fillText(vcrLabel, tx + 1, ty + 1)
      ctx.fillStyle = b.disabled
        ? '#606678'
        : b.primary
          ? '#d8ffe8'
          : isHov
            ? '#ffffff'
            : '#d6deef'
      ctx.fillText(vcrLabel, tx, ty)
      continue
    }

    if (dealerId === 'kain') {
      // === KAIN: Beveled wooden / ivory board-game tile tokens ===
      // Soft tabletop shadow under wooden game tile
      ctx.fillStyle = 'rgba(22, 12, 6, 0.55)'
      ctx.fillRect(b.x + 1, b.y + 2, b.w, b.h)

      // Outer dark-walnut ink border
      ctx.fillStyle = '#24150b'
      ctx.fillRect(b.x, py, b.w, b.h)

      // Thick wooden tile bevel edge (emerald/oak for secondary, rich gold-amber for primary)
      const rimCol = b.disabled
        ? '#6c563f'
        : b.primary
          ? pulse || isHov
            ? '#ffe88a'
            : '#d9a43c'
          : isHov
            ? '#4fa376'
            : '#2f6e4e'
      ctx.fillStyle = rimCol
      ctx.fillRect(b.x + 1, py + 1, b.w - 2, b.h - 2)

      // Inner dark groove separating tile rim from face
      ctx.fillStyle = b.disabled ? '#4a3a2c' : b.primary ? '#5e3c10' : '#1c4230'
      ctx.fillRect(b.x + 2, py + 2, b.w - 4, b.h - 4)

      // Tile face (warm parchment ivory for secondary game chits, rich amber-gold for primary master tile)
      const faceCol = b.disabled
        ? '#8c7a64'
        : b.primary
          ? isHov || pulse
            ? '#f0bc46'
            : '#d69c2c'
          : isHov
            ? '#fff9e6'
            : '#f2e6c9'
      ctx.fillStyle = faceCol
      ctx.fillRect(b.x + 3, py + 3, b.w - 6, b.h - 6)

      // Crisp top ivory/gold sheen + bottom tile thickness shade
      if (!b.disabled) {
        ctx.fillStyle = b.primary ? '#fff3bd' : '#fffdf4'
        ctx.fillRect(b.x + 3, py + 3, b.w - 6, 1)
        ctx.fillStyle = b.primary ? '#a66e14' : '#d4c19a'
        ctx.fillRect(b.x + 3, py + b.h - 4, b.w - 6, 1)
      }

      // Tiny board-game corner diamond pips inside tile corners
      const pipCol = b.disabled ? '#635342' : b.primary ? '#6e420c' : '#2f6e4e'
      ctx.fillStyle = pipCol
      ctx.fillRect(b.x + 5, py + 5, 2, 2)
      ctx.fillRect(b.x + b.w - 7, py + 5, 2, 2)
      ctx.fillRect(b.x + 5, py + b.h - 7, 2, 2)
      ctx.fillRect(b.x + b.w - 7, py + b.h - 7, 2, 2)

      // Crisp board-game serif/bold label
      ctx.font = b.primary
        ? '900 13px "Hiragino Mincho ProN", "Noto Serif JP", serif'
        : '900 11.5px "Hiragino Sans", "Noto Sans JP", sans-serif'
      const tx = Math.round(b.x + b.w / 2)
      const ty = Math.round(py + b.h / 2 + 0.5)
      if (!b.disabled) {
        ctx.fillStyle = b.primary ? 'rgba(255, 245, 200, 0.55)' : 'rgba(255, 255, 255, 0.65)'
        ctx.fillText(b.label, tx, ty + 1)
      }
      ctx.fillStyle = b.disabled
        ? '#524334'
        : b.primary
          ? '#241406'
          : '#23160c'
      ctx.fillText(b.label, tx, ty)
      continue
    }

    // === VALENTI: Engraved antique brass & burgundy-velvet tavern plaques with corner rivets ===
    ctx.fillStyle = 'rgba(7, 4, 12, 0.72)'
    ctx.fillRect(b.x + 1, b.y + 2, b.w, b.h)

    ctx.fillStyle = '#09060d'
    ctx.fillRect(b.x, py, b.w, b.h)

    const rimColor = b.disabled
      ? '#4b4036'
      : b.primary
        ? pulse || isHov
          ? '#fff4b8'
          : '#f0c65a'
        : isHov
          ? accentHex
          : '#c4984c'
    ctx.fillStyle = rimColor
    ctx.fillRect(b.x + 1, py + 1, b.w - 2, b.h - 2)

    ctx.fillStyle = '#180d12'
    ctx.fillRect(b.x + 2, py + 2, b.w - 4, b.h - 4)

    const faceColor = b.disabled
      ? '#211b20'
      : b.primary
        ? isHov || pulse
          ? '#d69d2c'
          : '#b87d1e'
        : isHov
          ? '#4a1d26'
          : '#32141b'
    ctx.fillStyle = faceColor
    ctx.fillRect(b.x + 3, py + 3, b.w - 6, b.h - 6)

    if (!b.disabled) {
      ctx.fillStyle = b.primary ? '#ffe899' : '#78343e'
      ctx.fillRect(b.x + 3, py + 3, b.w - 6, 1)
    }

    // Corner antique brass rivets matching the marble table rim
    const rivetCol = b.disabled ? '#4b4036' : b.primary ? '#fff2b0' : '#d8ad5a'
    ctx.fillStyle = rivetCol
    ctx.fillRect(b.x + 4, py + 4, 2, 2)
    ctx.fillRect(b.x + b.w - 6, py + 4, 2, 2)
    ctx.fillRect(b.x + 4, py + b.h - 6, 2, 2)
    ctx.fillRect(b.x + b.w - 6, py + b.h - 6, 2, 2)

    ctx.font = b.primary
      ? '900 13px "Hiragino Mincho ProN", "Noto Serif JP", serif'
      : '800 11.5px "Hiragino Mincho ProN", "Noto Serif JP", serif'
    const tx = Math.round(b.x + b.w / 2)
    const ty = Math.round(py + b.h / 2 + 0.5)
    ctx.fillStyle = '#09060d'
    ctx.fillText(b.label, tx + 1, ty + 1)
    ctx.fillStyle = b.disabled
      ? '#6e646c'
      : b.primary
        ? '#140c04'
        : isHov
          ? '#fff6d1'
          : '#efe0c2'
    ctx.fillText(b.label, tx, ty)
  }

  ctx.restore()
}

export type NpcMood = 'calm' | 'smug' | 'shock'

const NPC_BUBBLE_PALETTE: Record<NpcMood, { bg: string; border: string; text: string }> = {
  shock: { bg: '#2a0c16', border: '#ff5c77', text: '#ffeef2' },
  smug: { bg: '#24190a', border: '#f2c65a', text: '#fff4cc' },
  calm: { bg: '#12101c', border: '#c9b896', text: '#f6efe0' },
}

/**
 * Draws a crisp retro pixel speech bubble above an indoor Cairo tavern NPC,
 * clamped strictly inside the 480px stage and below the top-left trap cut-in banner (y >= 48).
 */
export function drawNpcSpeechBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  anchorY: number,
  mood: NpcMood,
): void {
  const pal = NPC_BUBBLE_PALETTE[mood]
  ctx.save()
  ctx.font = 'bold 10px "DotGothic16", "Courier New", monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'

  const padX = 6
  const h = 18
  const tw = ctx.measureText(text).width
  const w = Math.ceil(tw) + padX * 2
  const bx = Math.max(6, Math.min(474 - w, Math.round(anchorX - w / 2)))
  const by = Math.max(48, Math.round(anchorY - h - 5))
  const tailX = Math.max(bx + 8, Math.min(bx + w - 8, Math.round(anchorX)))

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)'
  ctx.fillRect(bx + 2, by + 2, w, h)
  ctx.fillRect(tailX - 1, by + h + 2, 4, 4)

  // Outer 1px black outline
  ctx.fillStyle = '#07050b'
  ctx.fillRect(bx, by, w, h)
  ctx.fillRect(tailX - 3, by + h - 1, 6, 2)
  ctx.fillRect(tailX - 2, by + h + 1, 4, 2)
  ctx.fillRect(tailX - 1, by + h + 3, 2, 2)

  // Inner colored border
  ctx.fillStyle = pal.border
  ctx.fillRect(bx + 1, by + 1, w - 2, h - 2)
  ctx.fillRect(tailX - 2, by + h - 2, 4, 2)
  ctx.fillRect(tailX - 1, by + h, 2, 2)

  // Interior fill
  ctx.fillStyle = pal.bg
  ctx.fillRect(bx + 2, by + 2, w - 4, h - 4)
  ctx.fillRect(tailX - 1, by + h - 3, 2, 3)

  // Text with 1px dark shadow
  ctx.fillStyle = '#07050b'
  ctx.fillText(text, bx + padX + 1, by + 5)
  ctx.fillStyle = pal.text
  ctx.fillText(text, bx + padX, by + 4)

  ctx.restore()
}

/**
 * Draws animated 1px CPS-2 cold-sweat drop and yellow shock spikes beside an NPC head
 * for shock reactions when no dedicated shock sprite sheet is available.
 */
export function drawNpcShockMarks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
): void {
  ctx.save()

  // 3 crisp yellow shock spikes radiating near the upper-left/top of head
  const pulse = (tick % 6) < 3 ? 0 : 1
  const spikes: ReadonlyArray<[number, number, number, number]> = [
    [-12 - pulse, -6 - pulse, -5, -1],
    [-4, -14 - pulse, -1, -6],
    [7 + pulse, -12 - pulse, 3, -5],
  ]
  for (const [x1, y1, x2, y2] of spikes) {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps
      const px = Math.round(x + x1 + (x2 - x1) * t)
      const py = Math.round(y + y1 + (y2 - y1) * t)
      ctx.fillStyle = '#140a18'
      ctx.fillRect(px - 1, py - 1, 3, 3)
    }
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps
      const px = Math.round(x + x1 + (x2 - x1) * t)
      const py = Math.round(y + y1 + (y2 - y1) * t)
      ctx.fillStyle = '#ffe45e'
      ctx.fillRect(px, py, 1, 1)
    }
  }

  // Animated falling cold-sweat drop on the upper-right temple
  const cycle = (tick % 12) / 12
  const sx = Math.round(x + 15)
  const sy = Math.round(y - 2 + cycle * 9)
  ctx.fillStyle = '#140a18'
  ctx.fillRect(sx - 1, sy - 2, 5, 7)
  ctx.fillStyle = '#a8ecff'
  ctx.fillRect(sx, sy - 1, 3, 5)
  ctx.fillStyle = '#6ec8f0'
  ctx.fillRect(sx + 2, sy + 1, 1, 3)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(sx, sy - 1, 1, 2)

  ctx.restore()
}


