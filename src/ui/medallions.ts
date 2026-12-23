import { getPaletteColor } from './palette.ts'

export type CoinFaceStyle = 'number' | 'soul' | 'mark' | 'pattern'

export const COIN_FACE_STYLES: readonly CoinFaceStyle[] = ['number', 'soul', 'mark', 'pattern']

export const COIN_FACE_LABELS: Readonly<Record<CoinFaceStyle, string>> = {
  number: '数字',
  soul: '魂の顔',
  mark: 'マーク',
  pattern: '装飾柄',
}

export function isValidCoinFaceStyle(v: unknown): v is CoinFaceStyle {
  return v === 'number' || v === 'soul' || v === 'mark' || v === 'pattern'
}

// Crisp 3x5 pixel numerals & symbols for engraved medallions
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '?': ['111', '001', '011', '000', '010'],
}

// 10 original 7x7 Soul-Chip Relief Faces (inspired by gambling soul-medallion reliefs)
const SOUL_FACES: readonly (readonly string[])[] = [
  // 0: Stoic profile / solemn spirit
  ['0111110', '1101011', '1111111', '1110111', '0111110', '0100010', '0011100'],
  // 1: Screaming trapped soul
  ['0111110', '1011101', '1111111', '1100011', '0101010', '0100010', '0011100'],
  // 2: Sinister grinning mask
  ['0111110', '1001001', '1111111', '1011101', '0100010', '0011100', '0001000'],
  // 3: Crowned pharaoh spirit
  ['1010101', '1111111', '0101010', '0111110', '0110110', '0011100', '0001000'],
  // 4: Weeping hollow soul
  ['0111110', '1101011', '1101011', '1111111', '0101010', '0011100', '0000000'],
  // 5: Horned abyssal mask
  ['1000001', '1111111', '0101010', '0111110', '0100010', '0010100', '0001000'],
  // 6: Cyclops mystic visage
  ['0111110', '1110111', '1101011', '1110111', '0111110', '0101010', '0011100'],
  // 7: Hooded phantom
  ['0011100', '0111110', '1101011', '1111111', '1010101', '1000001', '0111110'],
  // 8: Shocked wide-eyed soul
  ['0111110', '1011101', '1010101', '1111111', '0110110', '0110110', '0011100'],
  // 9: Ancient skull-soul
  ['0111110', '1111111', '1001001', '1110111', '0111110', '0101010', '0101010'],
]

// 10 original 7x7 Antique Marks / Crests
const MARK_EMBLEMS: readonly (readonly string[])[] = [
  // 0: 8-point Star
  ['0001000', '0101010', '0011100', '1111111', '0011100', '0101010', '0001000'],
  // 1: Crescent Moon
  ['0011100', '0111000', '1110000', '1110000', '1110000', '0111000', '0011100'],
  // 2: Crown
  ['0000000', '1001001', '1101011', '1111111', '1111111', '0111110', '0000000'],
  // 3: Mystic Eye
  ['0000000', '0011100', '0101010', '1010101', '0101010', '0011100', '0000000'],
  // 4: Sword
  ['0001000', '0001000', '0001000', '0001000', '0111110', '0001000', '0011100'],
  // 5: Diamond Gem
  ['0001000', '0011100', '0110110', '1101011', '0110110', '0011100', '0001000'],
  // 6: Antique Key
  ['0011100', '0100010', '0011100', '0001000', '0001110', '0001000', '0001100'],
  // 7: Lightning Bolt
  ['0001110', '0011100', '0111000', '1111110', '0001100', '0011000', '0110000'],
  // 8: Chalice / Goblet
  ['1111111', '1111111', '0111110', '0011100', '0001000', '0001000', '0111110'],
  // 9: Hourglass
  ['1111111', '0111110', '0011100', '0001000', '0011100', '0111110', '1111111'],
]

// 10 original 7x7 Antique Geometric Patterns
const PATTERN_MOTIFS: readonly (readonly string[])[] = [
  // 0: Concentric Rings
  ['0111110', '1000001', '1011101', '1010101', '1011101', '1000001', '0111110'],
  // 1: Spiral / Vortex
  ['1111111', '0000001', '1111101', '1000101', '1011101', '1000001', '1111111'],
  // 2: Checkerboard
  ['1010101', '0101010', '1010101', '0101010', '1010101', '0101010', '1010101'],
  // 3: Maltese Cross
  ['0110110', '0011100', '1011101', '1110111', '1011101', '0011100', '0110110'],
  // 4: Diagonal Lattice
  ['1001001', '0100100', '0010010', '1001001', '0100100', '0010010', '1001001'],
  // 5: Sunburst Rays
  ['1001001', '0101010', '0010100', '1101011', '0010100', '0101010', '1001001'],
  // 6: Waves
  ['0110011', '1001100', '0000000', '0110011', '1001100', '0000000', '0110011'],
  // 7: Chevron Arrows
  ['0001000', '0010100', '0101010', '1010101', '0100010', '1001001', '0010100'],
  // 8: Sacred Hexagram
  ['0001000', '1111111', '0100010', '0010100', '0100010', '1111111', '0001000'],
  // 9: Interlocked Chains
  ['0110110', '1001001', '1001001', '0110110', '1001001', '1001001', '0110110'],
]

const spriteCache = new Map<string, string>()

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  scale: number,
  fg: string,
  shadow: string,
): void {
  const chars = text.split('')
  const charW = 3 * scale
  const gap = scale
  const totalW = chars.length * charW + Math.max(0, chars.length - 1) * gap
  const startX = Math.round(cx - totalW / 2)
  const startY = Math.round(cy - (5 * scale) / 2)

  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? shadow : fg
    const ox = pass === 0 ? 1 : 0
    const oy = pass === 0 ? 1 : 0
    for (let i = 0; i < chars.length; i++) {
      const glyph = GLYPHS[chars[i]!]
      if (!glyph) continue
      const gx = startX + i * (charW + gap)
      for (let r = 0; r < 5; r++) {
        const row = glyph[r]!
        for (let c = 0; c < 3; c++) {
          if (row[c] === '1') {
            ctx.fillRect(gx + c * scale + ox, startY + r * scale + oy, scale, scale)
          }
        }
      }
    }
  }
}

function drawBitmapEmblem(
  ctx: CanvasRenderingContext2D,
  bitmap: readonly string[],
  cx: number,
  cy: number,
  pxW: number,
  pxH: number,
  fg: string,
  shadow: string,
  hi?: string,
): void {
  const rows = bitmap.length
  const cols = bitmap[0]?.length ?? 7
  const totalW = cols * pxW
  const totalH = rows * pxH
  const startX = Math.round(cx - totalW / 2)
  const startY = Math.round(cy - totalH / 2)

  // Deep stamped shadow (bottom-right offset)
  ctx.fillStyle = shadow
  for (let r = 0; r < rows; r++) {
    const row = bitmap[r]!
    for (let c = 0; c < cols; c++) {
      if (row[c] === '1') {
        ctx.fillRect(Math.round(startX + c * pxW + 1), Math.round(startY + r * pxH + 1), Math.ceil(pxW), Math.ceil(pxH))
      }
    }
  }

  // Embossed relief body
  for (let r = 0; r < rows; r++) {
    const row = bitmap[r]!
    for (let c = 0; c < cols; c++) {
      if (row[c] === '1') {
        const isTopEdge = r === 0 || bitmap[r - 1]![c] !== '1'
        ctx.fillStyle = hi && isTopEdge ? hi : fg
        ctx.fillRect(Math.round(startX + c * pxW), Math.round(startY + r * pxH), Math.ceil(pxW), Math.ceil(pxH))
      }
    }
  }
}

function getEmblemBitmap(style: CoinFaceStyle, colorId: number): readonly string[] | null {
  const idx = Math.abs(Math.trunc(colorId)) % 10
  if (style === 'soul') return SOUL_FACES[idx]!
  if (style === 'mark') return MARK_EMBLEMS[idx]!
  if (style === 'pattern') return PATTERN_MOTIFS[idx]!
  return null
}

/**
 * Generates a crisp 32x32 pixel-art weathered, scratched antique coin medallion.
 * Reused identically for history rows, maker setup, and secret rows.
 */
export function getCoinSpriteUrl(
  kind: number | 'empty' | 'secret',
  options?: { locked?: boolean; slotNumber?: number; faceStyle?: CoinFaceStyle },
): string {
  const locked = options?.locked === true
  const faceStyle: CoinFaceStyle = options?.faceStyle ?? 'number'
  const numText =
    options?.slotNumber !== undefined
      ? String(options.slotNumber)
      : typeof kind === 'number'
        ? getPaletteColor(kind).label
        : kind === 'secret'
          ? '?'
          : ''
  const key = `${kind}_${locked ? 1 : 0}_${faceStyle}_${numText}`
  const cached = spriteCache.get(key)
  if (cached) return cached

  const size = 32
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false

  const cx = 15.5
  const cy = 15.5

  const color = typeof kind === 'number' ? getPaletteColor(kind) : null
  const seed = typeof kind === 'number' ? kind * 37 + 11 : 7

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx
      const dy = y - cy
      const dist = Math.hypot(dx, dy)
      if (dist > 15.3) continue

      const topLeft = dx * 0.72 + dy * 0.72
      const angle = Math.atan2(dy, dx)
      const notch = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 22) % 2 === 0
      // Subtle chipped dent on antique rim
      const dentAngle = ((seed % 7) - 3) * 0.9
      const isRimDent =
        typeof kind === 'number' &&
        dist >= 13.3 &&
        Math.abs(angle - dentAngle) < 0.14

      if (isRimDent) {
        ctx.fillStyle = '#09060d'
        ctx.fillRect(x, y, 1, 1)
        continue
      }

      // 1. Outer crisp dark ink outline
      if (dist >= 14.0) {
        ctx.fillStyle = '#09060d'
        ctx.fillRect(x, y, 1, 1)
        continue
      }

      if (kind === 'empty') {
        if (dist >= 11.4) {
          ctx.fillStyle = topLeft < -2 ? '#2b2016' : notch ? '#8f7242' : '#634c29'
        } else if (dist >= 10.4) {
          ctx.fillStyle = '#0c080f'
        } else {
          const innerShade = topLeft < -1 ? '#120f17' : topLeft > 5 ? '#2c2533' : '#1b1721'
          ctx.fillStyle = innerShade
        }
        ctx.fillRect(x, y, 1, 1)
        continue
      }

      if (kind === 'secret') {
        if (dist >= 11.0) {
          ctx.fillStyle =
            topLeft < -6 ? '#fff0ad' : topLeft > 6 ? '#5e3d0a' : notch ? '#e0a938' : '#b8831f'
        } else if (dist >= 10.0) {
          ctx.fillStyle = '#0b070e'
        } else {
          const hatch = (x + y) % 4 === 0
          ctx.fillStyle = hatch ? '#382a47' : topLeft < 0 ? '#2b1e38' : '#191024'
        }
        ctx.fillRect(x, y, 1, 1)
        continue
      }

      // Weathered thick antique brass rim + patinated enamel core
      const pc = color!
      if (dist >= 10.8) {
        // Tarnish speckles on old brass rim
        const patina = ((x * 13 + y * 29 + seed) % 19) === 0
        if (patina) ctx.fillStyle = pc.rimShadow
        else if (topLeft < -7.5) ctx.fillStyle = '#fff9d6'
        else if (topLeft < -2) ctx.fillStyle = notch ? pc.rim : pc.rimMid
        else if (topLeft > 6.0) ctx.fillStyle = pc.rimShadow
        else ctx.fillStyle = notch ? pc.rimMid : pc.rimShadow
      } else if (dist >= 9.8) {
        ctx.fillStyle = pc.border
      } else {
        const bayer = ((x & 1) * 2 + (y & 1)) / 4
        if (topLeft < -4.2 && dist < 9.0) {
          ctx.fillStyle = topLeft < -6.2 ? pc.hi : bayer > 0.4 ? pc.hi : pc.bg
        } else if (topLeft > 4.2) {
          ctx.fillStyle = topLeft > 6.2 ? pc.shadow : bayer > 0.4 ? pc.shadow : pc.bg
        } else {
          ctx.fillStyle = pc.bg
        }
      }
      ctx.fillRect(x, y, 1, 1)
    }
  }

  // Deterministic antique battle scratches across coin face
  if (typeof kind === 'number') {
    const s1x = 9 + (seed % 5)
    const s1y = 9 + ((seed * 3) % 4)
    ctx.fillStyle = 'rgba(10, 6, 14, 0.55)'
    for (let k = 0; k < 6; k++) {
      ctx.fillRect(s1x + k, s1y + Math.floor(k * 0.6), 1, 1)
    }
    ctx.fillStyle = 'rgba(255, 245, 200, 0.42)'
    for (let k = 0; k < 5; k++) {
      ctx.fillRect(s1x + k, s1y + Math.floor(k * 0.6) - 1, 1, 1)
    }
  }

  // Embossed relief emblem (Number / Soul Face / Mark / Pattern)
  if (typeof kind === 'number' && faceStyle !== 'number') {
    const bmp = getEmblemBitmap(faceStyle, kind)
    if (bmp) {
      const pc = color!
      const isDarkFg = pc.fg.startsWith('#1') || pc.fg.startsWith('#0')
      const fg = isDarkFg ? '#201812' : '#fff3c4'
      const hi = isDarkFg ? '#4a3a24' : '#ffffff'
      const shadow = isDarkFg ? 'rgba(255, 248, 210, 0.55)' : pc.border
      drawBitmapEmblem(ctx, bmp, 15.5, 15.5, 2, 2, fg, shadow, hi)
    }
  } else if (numText) {
    const scale = numText.length >= 2 ? 1 : 2
    const isDarkFg = color !== null && (color.fg.startsWith('#1') || color.fg.startsWith('#0'))
    const fg =
      kind === 'empty'
        ? 'rgba(226, 204, 150, 0.45)'
        : kind === 'secret'
          ? '#ffe47a'
          : color!.fg
    const shadow =
      kind === 'empty'
        ? 'rgba(8, 6, 12, 0.65)'
        : kind === 'secret'
          ? '#0b070e'
          : isDarkFg
            ? 'rgba(255, 250, 224, 0.7)'
            : color!.border
    drawGlyph(ctx, numText, 15.5, 15.5, scale, fg, shadow)
  }

  // Iron seal cross overlay if color is locked by trap
  if (locked) {
    ctx.strokeStyle = '#0b090e'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(6, 6)
    ctx.lineTo(25, 25)
    ctx.moveTo(25, 6)
    ctx.lineTo(6, 25)
    ctx.stroke()

    ctx.strokeStyle = '#9aa6b5'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(6, 6)
    ctx.lineTo(25, 25)
    ctx.moveTo(25, 6)
    ctx.lineTo(6, 25)
    ctx.stroke()

    ctx.fillStyle = '#09060d'
    ctx.fillRect(12, 12, 8, 8)
    ctx.fillStyle = '#e02f46'
    ctx.fillRect(13, 13, 6, 6)
    ctx.fillStyle = '#ffd670'
    ctx.fillRect(15, 15, 2, 2)
  }

  const url = canvas.toDataURL('image/png')
  spriteCache.set(key, url)
  return url
}

export interface TableMedallionOptions {
  readonly locked?: boolean
  readonly empty?: boolean
  readonly hidden?: boolean
  readonly numeral?: string
  readonly highlight?: boolean
  readonly faceStyle?: CoinFaceStyle
}

/**
 * Draws a heavy, thick, battle-scarred antique brass & enamel coin in 3D perspective
 * directly on the 480x360 Cairo café marble tabletop canvas.
 */
export function drawTableMedallion(
  ctx: CanvasRenderingContext2D,
  colorId: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  thickness: number,
  options?: TableMedallionOptions,
): void {
  const empty = options?.empty === true
  const hidden = options?.hidden === true
  const locked = options?.locked === true
  const faceStyle: CoinFaceStyle = options?.faceStyle ?? 'number'
  const pc = getPaletteColor(colorId)

  // Heavy grounded cast shadow
  ctx.fillStyle = 'rgba(8, 5, 14, 0.52)'
  ctx.beginPath()
  ctx.ellipse(cx + 2.5, cy + thickness + 3.2, rx + 1.4, ry + 1.0, 0, 0, Math.PI * 2)
  ctx.fill()

  if (empty) {
    // Recessed antique bronze socket on marble
    ctx.fillStyle = '#0d0912'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 1.5, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = options?.highlight ? '#5c461f' : '#29212c'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 1.5, rx - 1.5, ry - 1, 0, 0, Math.PI * 2)
    ctx.fill()

    if (options?.numeral) {
      ctx.save()
      ctx.font = 'bold 8px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = options?.highlight ? '#ffe899' : 'rgba(220, 198, 150, 0.45)'
      ctx.fillText(options.numeral, cx, cy + 1.5)
      ctx.restore()
    }

    if (options?.highlight) {
      ctx.strokeStyle = '#ffe47a'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.ellipse(cx, cy + 1, rx + 1.6, ry + 1.3, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    return
  }

  // Thick heavy 3D milled-brass cylinder wall
  ctx.fillStyle = '#09060d'
  ctx.beginPath()
  ctx.ellipse(cx, cy + thickness, rx + 0.5, ry + 0.3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(cx - rx - 0.5, cy, (rx + 0.5) * 2, thickness)

  // Deep antique reeded vertical grooves + weathered patina on cylinder side
  const sideLeft = Math.round(cx - rx + 1)
  const sideRight = Math.round(cx + rx - 1)
  for (let x = sideLeft; x < sideRight; x += 2) {
    const t = (x - sideLeft) / Math.max(1, sideRight - sideLeft)
    const even = ((x - sideLeft) & 2) === 0
    if (t < 0.28) ctx.fillStyle = even ? '#fff2b2' : pc.rim
    else if (t < 0.58) ctx.fillStyle = even ? pc.rimMid : pc.rimShadow
    else ctx.fillStyle = even ? pc.rimShadow : '#2e1d0b'
    ctx.fillRect(x, Math.round(cy), 1, Math.round(thickness + ry * 0.65))
    // Dark recessed milling notch between ridges
    if (x + 1 < sideRight) {
      ctx.fillStyle = 'rgba(10, 6, 12, 0.65)'
      ctx.fillRect(x + 1, Math.round(cy + 1), 1, Math.round(thickness + ry * 0.55))
    }
  }

  // Horizontal weathered gouge across the thick coin edge
  ctx.fillStyle = 'rgba(9, 6, 13, 0.5)'
  ctx.fillRect(Math.round(cx - rx * 0.4), Math.round(cy + thickness * 0.52), Math.round(rx * 0.7), 1)

  // Crisp bottom rim arc outline
  ctx.strokeStyle = '#09060d'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.ellipse(cx, cy + thickness, rx + 0.3, ry + 0.2, 0, 0, Math.PI)
  ctx.stroke()

  // Hover/selection golden halo
  if (options?.highlight) {
    ctx.strokeStyle = '#fff0a6'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx + 1.8, ry + 1.3, 0, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Top face outer ink outline
  ctx.fillStyle = '#09060d'
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()

  // Heavy beveled antique brass rim
  ctx.fillStyle = hidden ? '#d9a12b' : pc.rimMid
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx - 1.2, ry - 0.9, 0, 0, Math.PI * 2)
  ctx.fill()

  // Top-left worn gold rim specular
  ctx.strokeStyle = '#fff5c2'
  ctx.lineWidth = rx >= 24 ? 1.8 : 1.3
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx - 2.0, ry - 1.4, 0, Math.PI * 0.92, Math.PI * 1.78)
  ctx.stroke()

  // Bottom-right rim tarnish shadow
  ctx.strokeStyle = pc.rimShadow
  ctx.lineWidth = rx >= 24 ? 1.6 : 1.2
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx - 2.0, ry - 1.4, 0, Math.PI * 0.05, Math.PI * 0.82)
  ctx.stroke()

  // Recessed groove separating heavy brass rim from enamel core
  const rimW = rx >= 24 ? 4.8 : 3.8
  const rimH = ry >= 14 ? 3.2 : 2.3
  ctx.fillStyle = '#09060d'
  ctx.beginPath()
  ctx.ellipse(cx, cy, Math.max(2, rx - rimW), Math.max(1.5, ry - rimH), 0, 0, Math.PI * 2)
  ctx.fill()

  // Colored enamel inner disc
  ctx.fillStyle = hidden ? '#2b1e38' : pc.bg
  ctx.beginPath()
  ctx.ellipse(cx, cy, Math.max(1.5, rx - rimW - 1.0), Math.max(1, ry - rimH - 0.7), 0, 0, Math.PI * 2)
  ctx.fill()

  // Top-left glossy crescent + antique patina scratch lines
  if (!hidden && rx >= 9) {
    ctx.strokeStyle = pc.hi
    ctx.lineWidth = rx >= 24 ? 1.4 : 1
    ctx.beginPath()
    ctx.ellipse(
      cx,
      cy,
      Math.max(1, rx - rimW - 2.4),
      Math.max(0.8, ry - rimH - 1.7),
      0,
      Math.PI * 1.05,
      Math.PI * 1.72,
    )
    ctx.stroke()

    // Deterministic antique battle scratches across coin surface
    const sx = Math.round(cx - rx * 0.42 + (colorId % 3) * 3)
    const sy = Math.round(cy - ry * 0.3)
    const scratchLen = rx >= 24 ? 7 : 4
    ctx.fillStyle = 'rgba(10, 6, 14, 0.5)'
    ctx.fillRect(sx, sy, scratchLen, 1)
    ctx.fillRect(sx + scratchLen - 1, sy + 1, Math.max(2, scratchLen - 2), 1)
    ctx.fillStyle = 'rgba(255, 244, 198, 0.38)'
    ctx.fillRect(sx, sy - 1, scratchLen - 1, 1)

    // Secondary short nick on opposite side for large coins
    if (rx >= 20) {
      const s2x = Math.round(cx + rx * 0.22)
      const s2y = Math.round(cy + ry * 0.28)
      ctx.fillStyle = 'rgba(10, 6, 14, 0.48)'
      ctx.fillRect(s2x, s2y, 4, 1)
      ctx.fillStyle = 'rgba(255, 244, 198, 0.34)'
      ctx.fillRect(s2x, s2y - 1, 3, 1)
    }

    // Chipped rim nick dent
    const nickX = Math.round(cx + (colorId % 2 === 0 ? rx - 2.5 : -(rx - 2.5)))
    ctx.fillStyle = '#09060d'
    ctx.fillRect(nickX, Math.round(cy - 1), 2, 3)
  }

  // Embossed Emblem (Soul Face / Mark / Pattern) OR Numeral — scaled generously for large coins!
  const isDarkFg = pc.fg.startsWith('#1') || pc.fg.startsWith('#0')
  const showEmblem = !hidden && faceStyle !== 'number' && options?.numeral !== ''
  if (showEmblem && rx >= 11) {
    const bmp = getEmblemBitmap(faceStyle, colorId)
    if (bmp) {
      const pxW = rx >= 27 ? 3.5 : rx >= 20 ? 2.7 : rx >= 16 ? 2.1 : 1.5
      const pxH = ry >= 16 ? 2.4 : ry >= 12 ? 1.8 : ry >= 9 ? 1.3 : 1.0
      const fg = isDarkFg ? '#24180d' : '#fff3c4'
      const hi = isDarkFg ? '#543c22' : '#ffffff'
      const shadow = isDarkFg ? 'rgba(255, 248, 210, 0.55)' : '#09060d'
      drawBitmapEmblem(ctx, bmp, cx, cy, pxW, pxH, fg, shadow, hi)
    }
  } else {
    const label = options?.numeral ?? (hidden ? '?' : pc.label)
    if (label && rx >= 10) {
      ctx.save()
      const fontSize = rx >= 27 ? 18 : rx >= 20 ? 14 : rx >= 16 ? 11 : 9
      ctx.font = `900 ${fontSize}px monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#09060d'
      ctx.fillText(label, cx + 1.5, cy + 1.5)
      ctx.fillStyle = hidden ? '#ffe47a' : pc.fg
      ctx.fillText(label, cx, cy)
      ctx.restore()
    }
  }

  // Locked iron cross seal
  if (locked) {
    ctx.strokeStyle = '#09060d'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(cx - rx * 0.55, cy - ry * 0.55)
    ctx.lineTo(cx + rx * 0.55, cy + ry * 0.55)
    ctx.moveTo(cx + rx * 0.55, cy - ry * 0.55)
    ctx.lineTo(cx - rx * 0.55, cy + ry * 0.55)
    ctx.stroke()

    ctx.strokeStyle = '#a8b6c7'
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.fillStyle = '#e02f46'
    ctx.fillRect(cx - 2, cy - 2, 4, 4)
  }
}
