import { getPaletteColor } from './palette.ts'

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

/**
 * Generates a crisp 32x32 pixel-art embossed brass-rim + colored-enamel coin medallion.
 * Reused identically for every peg, active slot, secret slot, and coin-tray button.
 */
export function getCoinSpriteUrl(
  kind: number | 'empty' | 'secret',
  options?: { locked?: boolean; slotNumber?: number },
): string {
  const locked = options?.locked === true
  const numText =
    options?.slotNumber !== undefined
      ? String(options.slotNumber)
      : typeof kind === 'number'
        ? getPaletteColor(kind).label
        : kind === 'secret'
          ? '?'
          : ''
  const key = `${kind}_${locked ? 1 : 0}_${numText}`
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

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx
      const dy = y - cy
      const dist = Math.hypot(dx, dy)
      if (dist > 15.2) continue

      const topLeft = dx * 0.72 + dy * 0.72
      const angle = Math.atan2(dy, dx)
      const notch = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 20) % 2 === 0

      // 1. Outer crisp dark ink outline
      if (dist >= 14.0) {
        ctx.fillStyle = '#09060d'
        ctx.fillRect(x, y, 1, 1)
        continue
      }

      if (kind === 'empty') {
        // Recessed bronze socket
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
        // Sealed iron-and-brass mystery medallion
        if (dist >= 11.2) {
          ctx.fillStyle =
            topLeft < -6 ? '#fff0ad' : topLeft > 6 ? '#5e3d0a' : notch ? '#e0a938' : '#b8831f'
        } else if (dist >= 10.2) {
          ctx.fillStyle = '#0b070e'
        } else {
          const hatch = (x + y) % 4 === 0
          ctx.fillStyle = hatch ? '#382a47' : topLeft < 0 ? '#2b1e38' : '#191024'
        }
        ctx.fillRect(x, y, 1, 1)
        continue
      }

      // Active colored enamel medallion with milled brass rim
      const pc = color!
      if (dist >= 11.2) {
        if (topLeft < -7.5) ctx.fillStyle = '#fff9d6'
        else if (topLeft < -2) ctx.fillStyle = notch ? pc.rim : pc.rimMid
        else if (topLeft > 6.5) ctx.fillStyle = pc.rimShadow
        else ctx.fillStyle = notch ? pc.rimMid : pc.rimShadow
      } else if (dist >= 10.2) {
        // Deep recessed groove separating brass rim from enamel core
        ctx.fillStyle = pc.border
      } else {
        // Enameled colored center with 2x2 Bayer crescent shading
        const bayer = ((x & 1) * 2 + (y & 1)) / 4
        if (topLeft < -4.2 && dist < 9.2) {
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

  // 4 micro brass rivets inside the rim cardinal points
  if (kind !== 'empty') {
    const rivets: ReadonlyArray<readonly [number, number]> = [
      [15, 2],
      [15, 28],
      [2, 15],
      [28, 15],
    ]
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = '#09060d'
      ctx.fillRect(rx, ry, 2, 2)
      ctx.fillStyle = '#fff4bd'
      ctx.fillRect(rx, ry, 1, 1)
    }
  }

  // Embossed pixel numeral
  if (numText) {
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
}

/**
 * Draws the exact same embossed brass-rim + colored-enamel medallion in 3D perspective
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
  const pc = getPaletteColor(colorId)

  // Ground cast shadow
  ctx.fillStyle = 'rgba(8, 5, 14, 0.44)'
  ctx.beginPath()
  ctx.ellipse(cx + 2, cy + thickness + 3, rx + 1, ry + 0.8, 0, 0, Math.PI * 2)
  ctx.fill()

  if (empty) {
    // Recessed empty coin socket on marble
    ctx.fillStyle = '#0d0912'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 1, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = options?.highlight ? '#5c461f' : '#2e2630'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 1, rx - 1.5, ry - 1, 0, 0, Math.PI * 2)
    ctx.fill()

    if (options?.highlight) {
      ctx.strokeStyle = '#ffe47a'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(cx, cy + 0.5, rx + 1.5, ry + 1.2, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    return
  }

  // Thick 3D milled-brass cylinder wall
  ctx.fillStyle = '#09060d'
  ctx.beginPath()
  ctx.ellipse(cx, cy + thickness, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(cx - rx, cy, rx * 2, thickness)

  // Milled reeding vertical stripes on cylinder side
  const sideGradLeft = Math.round(cx - rx + 1)
  const sideGradRight = Math.round(cx + rx - 1)
  for (let x = sideGradLeft; x < sideGradRight; x += 2) {
    const t = (x - sideGradLeft) / Math.max(1, sideGradRight - sideGradLeft)
    const even = (x & 2) === 0
    if (t < 0.32) ctx.fillStyle = even ? pc.rim : pc.rimMid
    else if (t < 0.7) ctx.fillStyle = even ? pc.rimMid : pc.rimShadow
    else ctx.fillStyle = pc.rimShadow
    ctx.fillRect(x, cy, 1.5, thickness)
  }

  // Bottom rim arc outline
  ctx.strokeStyle = '#09060d'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(cx, cy + thickness, rx, ry, 0, 0, Math.PI)
  ctx.stroke()

  // Top face outer ink outline
  ctx.fillStyle = '#09060d'
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()

  // Brass outer bevel rim
  ctx.fillStyle = hidden ? '#d9a12b' : pc.rimMid
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx - 1, ry - 0.8, 0, 0, Math.PI * 2)
  ctx.fill()

  // Top-left gold rim specular
  ctx.strokeStyle = '#fff5c2'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx - 1.6, ry - 1.2, 0, Math.PI * 0.95, Math.PI * 1.75)
  ctx.stroke()

  // Recessed groove around enamel core
  ctx.fillStyle = '#09060d'
  ctx.beginPath()
  ctx.ellipse(cx, cy, Math.max(2, rx - 3.2), Math.max(1.5, ry - 2), 0, 0, Math.PI * 2)
  ctx.fill()

  // Colored enamel inner disc
  ctx.fillStyle = hidden ? '#2b1e38' : pc.bg
  ctx.beginPath()
  ctx.ellipse(cx, cy, Math.max(1.5, rx - 4), Math.max(1, ry - 2.6), 0, 0, Math.PI * 2)
  ctx.fill()

  // Top-left enamel glossy crescent
  if (!hidden && rx >= 9) {
    ctx.strokeStyle = pc.hi
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(cx, cy, Math.max(1, rx - 5.2), Math.max(0.8, ry - 3.4), 0, Math.PI * 1.05, Math.PI * 1.72)
    ctx.stroke()
  }

  // Numeral or ? emblem
  const label = options?.numeral ?? (hidden ? '?' : pc.label)
  if (rx >= 10) {
    ctx.font = `bold ${rx >= 14 ? 9 : 8}px monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#09060d'
    ctx.fillText(label, cx + 1, cy + 1)
    ctx.fillStyle = hidden ? '#ffe47a' : pc.fg
    ctx.fillText(label, cx, cy)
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
