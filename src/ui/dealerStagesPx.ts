/**
 * Per-dealer animated stage overlays & ambience helpers:
 *  - AURELIUS: 1990s CRT TV rounded aperture clip, VHS OSD (PLAY ▶ / SP / timecode),
 *    tracking distortion / snow bursts on panic or trap, VCR 7-segment LEDs, and Toon World twinkles.
 *  - KAIN: Empty late-90s card & board game shop holographic showcase shimmer, pendant lamp dust motes,
 *    ticking antique wall-clock pendulum, and occult tension shadows.
 */

import type { DealerMood } from './dealer.ts'

export const CRT_SCREEN_RECT = { x: 38, y: 33, w: 404, h: 179, r: 14 } as const

export function clipRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
  ctx.clip()
}

/**
 * Twinkling 4-point pastel cartoon stars & subtle pennant sparkles inside Toon World CRT.
 */
export function drawToonWorldAmbience(
  ctx: CanvasRenderingContext2D,
  tick: number,
  dxBg: number,
  dyBg: number,
): void {
  const stars: ReadonlyArray<[number, number, string, number]> = [
    [136, 56, '#fff8a8', 0],
    [182, 48, '#ffd4ec', 7],
    [296, 52, '#c8f8ff', 13],
    [352, 62, '#fff8a8', 19],
    [94, 96, '#ffe5a0', 4],
    [388, 94, '#ffd4ec', 11],
  ]
  for (const [sx, sy, color, phase] of stars) {
    const p = (tick + phase) % 24
    if (p > 12) continue
    const size = p > 3 && p < 9 ? 2 : 1
    const px = Math.round(sx + dxBg)
    const py = Math.round(sy + dyBg)
    ctx.fillStyle = color
    ctx.fillRect(px, py - size, 1, size * 2 + 1)
    ctx.fillRect(px - size, py, size * 2 + 1, 1)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(px, py, 1, 1)
  }
}

/**
 * Drawn INSIDE CRT_SCREEN_RECT clip after Toon World + Toon Monsters + Aurelius:
 * authentic 1990s VHS tape playback OSD, scanlines, glass sheen, and tracking noise.
 */
export function drawVhsScreenFx(
  ctx: CanvasRenderingContext2D,
  tick: number,
  tension: number,
  trapActive: boolean,
  activeMood: DealerMood,
): void {
  const { x, y, w, h } = CRT_SCREEN_RECT

  // Subtle horizontal CRT scanlines (authentic VHS deck feel)
  ctx.fillStyle = 'rgba(8, 12, 24, 0.14)'
  for (let sy = y; sy < y + h; sy += 2) {
    ctx.fillRect(x, sy, w, 1)
  }

  // Intense tracking distortion / snow bursts on trap, high tension, or panic/defeat moods
  const isGlitchy =
    trapActive ||
    tension >= 2 ||
    activeMood === 'panic' ||
    activeMood === 'nervous' ||
    activeMood === 'utter_defeat'
  const burst =
    trapActive || (isGlitchy && tick % 18 < 5) || (!isGlitchy && tick % 110 < 3)

  if (burst) {
    const bandCount = trapActive ? 4 : isGlitchy ? 3 : 1
    for (let b = 0; b < bandCount; b++) {
      const by = y + ((tick * 17 + b * 43) % (h - 14))
      const bh = trapActive ? 5 + (b % 3) * 3 : 3 + (b % 2) * 2
      ctx.fillStyle = trapActive ? 'rgba(255, 220, 238, 0.28)' : 'rgba(230, 248, 255, 0.22)'
      ctx.fillRect(x, by, w, bh)
      // Tiny salt-and-pepper static specks inside tracking band
      for (let s = 0; s < 16; s++) {
        const sx = x + ((tick * 53 + s * 29 + b * 17) % (w - 8))
        ctx.fillStyle = s % 2 === 0 ? 'rgba(255, 255, 255, 0.72)' : 'rgba(12, 16, 30, 0.65)'
        ctx.fillRect(sx, by + (s % bh), 6 + (s % 4) * 3, 1)
      }
    }
    // Slight chromatic VHS fringe line along screen edges
    ctx.fillStyle = 'rgba(255, 56, 108, 0.16)'
    ctx.fillRect(x, y, 2, h)
    ctx.fillStyle = 'rgba(48, 220, 255, 0.16)'
    ctx.fillRect(x + w - 2, y, 2, h)
  }

  // Curved glass edge vignette & specular reflection streak at upper-left
  ctx.fillStyle = 'rgba(10, 12, 22, 0.28)'
  ctx.fillRect(x, y, w, 4)
  ctx.fillRect(x, y + h - 5, w, 5)
  ctx.fillRect(x, y, 5, h)
  ctx.fillRect(x + w - 5, y, 5, h)

  ctx.save()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.beginPath()
  ctx.moveTo(x + 14, y + 6)
  ctx.lineTo(x + 76, y + 6)
  ctx.lineTo(x + 38, y + 68)
  ctx.lineTo(x + 8, y + 68)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // VHS On-Screen Display (top-left PLAY ▶ + SP cleanly clear when trap cut-in banner is off)
  ctx.save()
  ctx.font = 'bold 11px "Courier New", monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  if (!trapActive) {
    const ox = x + 11
    const oy = y + 8
    ctx.fillStyle = 'rgba(4, 10, 8, 0.72)'
    ctx.fillText('PLAY ▶', ox + 1, oy + 1)
    ctx.fillText('SP', ox + 1, oy + 14)
    ctx.fillStyle = '#b6ffcb'
    ctx.fillText('PLAY ▶', ox, oy)
    ctx.fillStyle = '#e8fff0'
    ctx.fillText('SP', ox, oy + 13)
  }

  // Bottom-right ticking VHS tape timecode inside CRT screen (cleanly above table rim)
  const totalSec = Math.floor(tick / 10)
  const sec = String(totalSec % 60).padStart(2, '0')
  const min = String(Math.floor(totalSec / 60) % 60).padStart(2, '0')
  const tc = `0:${min}:${sec}`
  ctx.font = 'bold 9.5px "Courier New", monospace'
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(4, 10, 8, 0.72)'
  ctx.fillText(tc, x + w - 10, y + h - 18)
  ctx.fillStyle = '#b6ffcb'
  ctx.fillText(tc, x + w - 11, y + h - 19)
  ctx.restore()
}

/**
 * Drawn ON TOP of overlay_vhs_tv.png: live glowing 7-segment VCR counter & hardware LEDs.
 */
export function drawVcrDeckLeds(
  ctx: CanvasRenderingContext2D,
  tick: number,
  tension: number,
  trapActive: boolean,
): void {
  const totalSec = Math.floor(tick / 10)
  const sec = String(totalSec % 60).padStart(2, '0')
  const min = String(Math.floor(totalSec / 60) % 60).padStart(2, '0')
  const colon = tick % 20 < 10 ? ':' : ' '

  // Glowing green 7-segment counter inside VCR deck window (x=294..342, y=7..21)
  ctx.save()
  ctx.font = 'bold 9px "Courier New", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = trapActive ? '#ff6b84' : '#4dff91'
  ctx.fillText(`${min}${colon}${sec}`, 318, 14.5)
  ctx.restore()

  // Blinking VCR status LED next to VHS Hi-Fi badge (x=123, y=17)
  const ledOn = trapActive ? tick % 6 < 3 : tick % 24 < 18
  if (ledOn) {
    ctx.fillStyle = trapActive ? '#ff4460' : '#4dff91'
    ctx.fillRect(123, 17, 2, 2)
  }

  // Red CRT TV power indicator LED on lower-right bezel (x=444, y=218)
  ctx.fillStyle = tension >= 2 || trapActive ? '#ff3355' : '#d62839'
  ctx.fillRect(444, 218, 2, 2)
}

/**
 * Living atmosphere for KAIN's bright sunlit daytime retro game & hobby shop:
 *  - Ticking brass pendulum inside the antique wall clock
 *  - Drifting sunlit dust motes across the afternoon sunbeams
 *  - Subtle sparkle glints on framed rare cards along the back wall
 *  - Eerie occult violet shadow pulse when Kain gets serious or springs a trap
 */
export function drawCardShopAmbience(
  ctx: CanvasRenderingContext2D,
  tick: number,
  dxBg: number,
  dyBg: number,
  tension: number,
  trapActive: boolean,
): void {
  // Coordinates aligned to bg_kain_cardshop.png drawn at (dxBg - 6, dyBg - 38, STAGE_W + 12, 360)
  // 1. Ticking brass pendulum inside the antique wall clock (dial centered at image x=339, y=122 -> screen x=341, y=84)
  const clockX = 341 + dxBg
  const clockY = 95 + dyBg
  const swing = Math.sin(tick * 0.22) * 3.0
  ctx.strokeStyle = '#d4a64a'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(clockX, clockY)
  ctx.lineTo(Math.round(clockX + swing), clockY + 12)
  ctx.stroke()
  ctx.fillStyle = '#f2cc64'
  ctx.fillRect(Math.round(clockX + swing) - 1, clockY + 11, 3, 3)

  // 2. Bright drifting sunlit dust motes across the diagonal afternoon window rays
  const motes: ReadonlyArray<[number, number, number]> = [
    [68, 42, 0],
    [118, 76, 5],
    [94, 118, 11],
    [164, 58, 16],
    [224, 92, 3],
    [268, 66, 9],
    [308, 108, 14],
    [378, 74, 19],
  ]
  for (const [mx, my, ph] of motes) {
    const driftX = Math.sin((tick + ph) * 0.05) * 6 + ((tick + ph) % 40) * 0.14
    const driftY = Math.cos((tick + ph) * 0.04) * 3 + ((tick + ph) % 40) * 0.10
    const alpha = 0.34 + 0.36 * Math.sin((tick + ph) * 0.14)
    ctx.fillStyle = `rgba(255, 252, 224, ${alpha.toFixed(2)})`
    ctx.fillRect(Math.round(mx + driftX + dxBg), Math.round(my + driftY + dyBg), 1, 1)
  }

  // 3. Subtle sparkle glints on the framed rare collector cards on the back wall (clear of Kain's head)
  if (tick % 24 < 4) {
    ctx.fillStyle = 'rgba(255, 252, 222, 0.88)'
    ctx.fillRect(388 + dxBg, 102 + dyBg, 2, 2)
  }
  if ((tick + 12) % 28 < 4) {
    ctx.fillStyle = 'rgba(200, 240, 255, 0.82)'
    ctx.fillRect(102 + dxBg, 96 + dyBg, 2, 2)
  }

  // 4. Eerie occult shadow pulse when Kain gets serious or springs a trap (daytime-to-eerie contrast!)
  if (tension >= 2 || trapActive) {
    const pulse = 0.10 + Math.abs(Math.sin(tick * 0.14)) * (trapActive ? 0.18 : 0.10)
    ctx.fillStyle = `rgba(38, 14, 58, ${pulse.toFixed(2)})`
    ctx.fillRect(0, 0, 480, 210)
  }
}

/**
 * Animated optical FX for KAIN's foreground glass showcase checkout counter (table_kain_showcase.png):
 *  - Subtle sweeping daylight sheen across the plate glass (low alpha so coins stay crystal clear)
 *  - Occasional 2x2 holographic sparkles on sleeved rare cards beneath the glass (outside coin hitboxes)
 *  - Tiny blinking power/display indicator dot on the vintage mechanical cash register
 */
export function drawShowcaseCounterFx(
  ctx: CanvasRenderingContext2D,
  tick: number,
  dxTbl: number,
  dyTbl: number,
  tension: number,
  trapActive: boolean,
): void {
  // 1. Subtle diagonal daylight reflection glint sweeping smoothly across glass pane
  const cycle = tick % 120
  if (cycle < 52) {
    const p = cycle / 52
    ctx.save()
    ctx.beginPath()
    ctx.rect(18 + dxTbl, 210 + dyTbl, 444, 192)
    ctx.clip()
    const gx = -40 + p * 560 + dxTbl
    ctx.fillStyle = 'rgba(255, 255, 246, 0.09)'
    ctx.beginPath()
    ctx.moveTo(gx, 210 + dyTbl)
    ctx.lineTo(gx + 22, 210 + dyTbl)
    ctx.lineTo(gx - 54, 402 + dyTbl)
    ctx.lineTo(gx - 76, 402 + dyTbl)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  // 2. Subtle holographic foil sparkles on sleeved cards under the glass (safe outside coin/slot zones)
  const cardGlints: ReadonlyArray<[number, number, string, number]> = [
    [118, 252, 'rgba(255, 250, 218, 0.85)', 0],
    [378, 250, 'rgba(196, 242, 255, 0.84)', 14],
    [426, 304, 'rgba(255, 238, 178, 0.82)', 29],
    [54, 308, 'rgba(210, 248, 255, 0.82)', 43],
  ]
  for (const [cx, cy, col, ph] of cardGlints) {
    const m = (tick + ph) % 44
    if (m < 4) {
      ctx.fillStyle = col
      ctx.fillRect(Math.round(cx + dxTbl), Math.round(cy + dyTbl), 2, 2)
    }
  }

  // 3. Living blinking LED indicator dot on the vintage cash register bezel
  const ledX = Math.round(424 + dxTbl)
  const ledY = Math.round(152 + dyTbl)
  const blink = trapActive ? tick % 6 < 3 : tick % 24 < 18
  if (blink) {
    ctx.fillStyle = trapActive || tension >= 3 ? '#ff4460' : '#7dffaa'
    ctx.fillRect(ledX, ledY, 2, 2)
  }
}
