/**
 * Upgraded high-craft 1px CPS-2 pixel-art Cairo street & tavern background life.
 * 100% original silhouettes evoking a lively 1980s Cairo bazaar & desert adventure:
 *  - Auto-outlined offscreen-cached sprites (16-20 x 28-32 px, 4-frame smooth walk cycles)
 *  - Soft elliptical ground contact shadows under every street walker
 *  - Shaded white desert falcon & soaring small Cairo birds
 *  - 5 distinct striding travelers (dark long-coat & peaked cap, emerald high-collar uniform,
 *    wide-brimmed safari veteran, silver flat-top vest traveler, terracotta-cloaked merchant)
 *  - Detailed black-and-white spotted terrier stray dog (trots, pauses to sniff, trots on)
 *  - Skipping Cairo street child in cream tunic & crimson scarf
 *  - Swaying tipsy bar patron raising a foaming golden mug at the right wooden counter
 */

type PixelBuffer = Map<string, string>

interface CachedFrames {
  readonly w: number
  readonly h: number
  readonly frames: readonly HTMLCanvasElement[]
}

const OUTLINE_HEX = '#120b16'
const spriteCache = new Map<string, CachedFrames>()

class SpritePainter {
  readonly w: number
  readonly h: number
  private readonly pxMap: PixelBuffer = new Map()

  constructor(w: number, h: number) {
    this.w = w
    this.h = h
  }

  px(x: number, y: number, color: string): void {
    const ix = Math.round(x)
    const iy = Math.round(y)
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return
    this.pxMap.set(`${ix},${iy}`, color)
  }

  rect(x: number, y: number, w: number, h: number, color: string): void {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.px(x + dx, y + dy, color)
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: string): void {
    const x0 = Math.floor(cx - rx)
    const x1 = Math.ceil(cx + rx)
    const y0 = Math.floor(cy - ry)
    const y1 = Math.ceil(cy + ry)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / rx
        const ny = (y - cy) / ry
        if (nx * nx + ny * ny <= 1.0) this.px(x, y, color)
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      this.px(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, color)
    }
  }

  toCanvas(outlineColor: string | null = OUTLINE_HEX): HTMLCanvasElement {
    const c = document.createElement('canvas')
    c.width = this.w
    c.height = this.h
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingEnabled = false

    // Crisp 4-connected dark ink outline around every painted pixel
    if (outlineColor) {
      ctx.fillStyle = outlineColor
      for (const key of this.pxMap.keys()) {
        const sep = key.indexOf(',')
        const x = Number(key.slice(0, sep))
        const y = Number(key.slice(sep + 1))
        const dirs = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ]
        for (const [nx, ny] of dirs) {
          if (nx! >= 0 && ny! >= 0 && nx! < this.w && ny! < this.h && !this.pxMap.has(`${nx},${ny}`)) {
            ctx.fillRect(nx!, ny!, 1, 1)
          }
        }
      }
    }

    for (const [key, color] of this.pxMap.entries()) {
      const sep = key.indexOf(',')
      const x = Number(key.slice(0, sep))
      const y = Number(key.slice(sep + 1))
      ctx.fillStyle = color
      ctx.fillRect(x, y, 1, 1)
    }
    return c
  }
}

function getCached(
  key: string,
  w: number,
  h: number,
  frameCount: number,
  drawFrame: (p: SpritePainter, frame: number) => void,
  outlineColor: string | null = OUTLINE_HEX,
): CachedFrames {
  const existing = spriteCache.get(key)
  if (existing) return existing
  const frames: HTMLCanvasElement[] = []
  for (let f = 0; f < frameCount; f++) {
    const p = new SpritePainter(w, h)
    drawFrame(p, f)
    frames.push(p.toCanvas(outlineColor))
  }
  const entry: CachedFrames = { w, h, frames }
  spriteCache.set(key, entry)
  return entry
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  rx: number,
  ry = 2,
): void {
  ctx.fillStyle = 'rgba(30, 18, 12, 0.34)'
  ctx.beginPath()
  ctx.ellipse(Math.round(cx), Math.round(footY), rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawCachedSprite(
  ctx: CanvasRenderingContext2D,
  sprite: CachedFrames,
  frameIdx: number,
  x: number,
  y: number,
  flipX: boolean,
): void {
  const frame = sprite.frames[frameIdx % sprite.frames.length]!
  const rx = Math.round(x)
  const ry = Math.round(y)
  if (!flipX) {
    ctx.drawImage(frame, rx, ry)
  } else {
    ctx.save()
    ctx.translate(rx + sprite.w, ry)
    ctx.scale(-1, 1)
    ctx.drawImage(frame, 0, 0)
    ctx.restore()
  }
}

// ===== 1. White Desert Falcon (22x12, 4 smooth glide/flap frames) =====
function getFalcon(): CachedFrames {
  return getCached('falcon', 22, 12, 4, (p, f) => {
    const wingLift = [2, 0, -2, 0][f]!
    // Back wing
    p.line(10, 5, 16, 3 + wingLift, '#cfd6e2')
    p.line(11, 6, 18, 4 + wingLift, '#f7f3eb')
    p.rect(14, 3 + wingLift, 4, 2, '#f7f3eb')
    p.px(19, 3 + wingLift, '#8e98ad')
    // Streamlined body
    p.ellipse(11, 6, 4.5, 2.2, '#f7f3eb')
    p.rect(8, 7, 5, 1, '#cfd6e2')
    // Tail fan
    p.rect(15, 6, 4, 2, '#dce2ec')
    p.px(19, 6, '#8e98ad')
    p.px(19, 7, '#646e84')
    // Head + fierce eye + golden beak
    p.ellipse(6, 5, 2.2, 2.0, '#f7f3eb')
    p.px(5, 5, '#120b16')
    p.px(4, 5, '#e8b842')
    p.px(3, 6, '#c48f22')
    // Foreground sweeping wing
    p.line(9, 6, 5, 2 - wingLift, '#ffffff')
    p.line(10, 6, 7, 2 - wingLift, '#f7f3eb')
    p.line(11, 6, 9, 3 - wingLift, '#cfd6e2')
    p.line(12, 6, 11, 4 - wingLift, '#8e98ad')
    p.rect(6, Math.min(4, 2 - wingLift), 3, 2, '#f7f3eb')
  })
}

// ===== 2. Small Cairo Sparrow / Pigeon (10x7, 2 frames) =====
function getSmallBird(): CachedFrames {
  return getCached('small_bird', 10, 7, 2, (p, f) => {
    const wy = f === 0 ? 1 : 4
    p.rect(3, 3, 4, 2, '#e6dcc8')
    p.px(2, 3, '#c8b89a')
    p.px(7, 3, '#8d7a64')
    p.line(4, 3, 2, wy, '#f2ead8')
    p.line(6, 3, 8, wy, '#9c8a72')
  })
}

// Walk-cycle stride offsets for 4 frames (leftLeg, rightLeg, leftArm, rightArm, bobY)
const STRIDE4: ReadonlyArray<[number, number, number, number, number]> = [
  [-2, 2, 2, -2, 0],
  [0, 0, 0, 0, -1],
  [2, -2, -2, 2, 0],
  [0, 0, 0, 0, -1],
]

// ===== 3. Tall Dark Long-Coat & Peaked-Cap Traveler (18x32, 4 frames) =====
function getCoatTraveler(): CachedFrames {
  return getCached('coat_traveler', 18, 32, 4, (p, f) => {
    const [ll, rl, la, ra, bob] = STRIDE4[f]!
    const coatDark = '#1c2030'
    const coatMid = '#282f46'
    const coatHi = '#434e70'
    const skin = '#dfb08a'
    const skinSh = '#b88360'
    const gold = '#f0c44d'
    const accent = '#583d78'

    // Boots & legs
    p.rect(6 + ll, 25 + bob, 3, 5, '#151620')
    p.rect(6 + ll, 29 + bob, 4, 2, '#2a2224')
    p.rect(9 + rl, 25 + bob, 3, 5, '#1c1d28')
    p.rect(9 + rl, 29 + bob, 4, 2, '#342a2c')

    // Flowing long-coat tail flare
    const flare = f % 2 === 0 ? 1 : 0
    p.rect(4 - flare, 16 + bob, 10 + flare * 2, 10, coatDark)
    p.rect(5, 16 + bob, 7, 9, coatMid)
    p.rect(5, 17 + bob, 2, 8, coatHi)
    // Inner purple-violet shirt slit
    p.rect(8, 12 + bob, 2, 10, accent)
    // Back arm
    p.line(13, 12 + bob, 13 + ra, 19 + bob, coatDark)
    p.px(13 + ra, 20 + bob, skin)
    // Broad coat torso & shoulders
    p.rect(4, 10 + bob, 10, 7, coatMid)
    p.rect(4, 10 + bob, 4, 6, coatHi)
    p.rect(11, 10 + bob, 3, 7, coatDark)
    // Golden belt buckle & hanging collar chain glint
    p.rect(5, 16 + bob, 8, 1, '#3d2e28')
    p.rect(8, 16 + bob, 2, 1, gold)
    p.px(10, 11 + bob, gold)
    p.px(11, 12 + bob, gold)
    // Front arm
    p.line(5, 12 + bob, 5 + la, 19 + bob, coatHi)
    p.line(6, 12 + bob, 6 + la, 19 + bob, coatMid)
    p.px(5 + la, 20 + bob, skin)

    // Head & face
    p.rect(6, 5 + bob, 6, 5, skin)
    p.rect(6, 8 + bob, 2, 2, skinSh)
    p.px(10, 7 + bob, '#120b16') // sharp eye facing right
    p.rect(6, 5 + bob, 2, 3, '#171922') // dark side hair
    // Peaked cap merging into hair at back
    p.rect(5, 2 + bob, 8, 3, coatMid)
    p.rect(6, 2 + bob, 5, 2, coatHi)
    p.rect(7, 4 + bob, 7, 1, '#12141c') // visor brim
    p.px(11, 3 + bob, gold) // tiny cap emblem
  })
}

// ===== 4. Emerald High-Collar Uniform Traveler (16x31, 4 frames) =====
function getEmeraldTraveler(): CachedFrames {
  return getCached('emerald_traveler', 16, 31, 4, (p, f) => {
    const [ll, rl, la, ra, bob] = STRIDE4[f]!
    const uniDk = '#1d5e49'
    const uniMd = '#2a8465'
    const uniHi = '#49b58e'
    const hair = '#c8424a'
    const hairHi = '#ee6d66'
    const skin = '#e6b892'
    const gold = '#f2cc5a'

    // Legs & boots
    p.rect(5 + ll, 23 + bob, 3, 6, uniDk)
    p.rect(5 + ll, 28 + bob, 4, 2, '#2d2324')
    p.rect(8 + rl, 23 + bob, 3, 6, uniMd)
    p.rect(8 + rl, 28 + bob, 4, 2, '#3d2f30')

    // Flowing scarf / sash tail
    const sw = f % 2 === 0 ? 0 : 1
    p.rect(3 - sw, 17 + bob, 3, 6, uniDk)
    // Back arm
    p.line(11, 11 + bob, 11 + ra, 18 + bob, uniDk)
    p.px(11 + ra, 19 + bob, skin)
    // High-collar belted uniform torso
    p.rect(4, 9 + bob, 8, 14, uniMd)
    p.rect(4, 10 + bob, 3, 12, uniHi)
    p.rect(10, 10 + bob, 2, 12, uniDk)
    p.rect(4, 16 + bob, 8, 1, '#f0e2c8') // crisp sash belt
    p.px(8, 11 + bob, gold)
    p.px(8, 13 + bob, gold)
    // High collar
    p.rect(5, 8 + bob, 6, 2, uniMd)
    // Front arm
    p.line(5, 11 + bob, 5 + la, 18 + bob, uniHi)
    p.px(5 + la, 19 + bob, skin)

    // Head + swept crimson-auburn curl
    p.rect(5, 4 + bob, 6, 5, skin)
    p.px(9, 6 + bob, '#120b16')
    p.rect(4, 2 + bob, 7, 3, hair)
    p.rect(5, 2 + bob, 4, 2, hairHi)
    p.px(11, 4 + bob, hairHi) // iconic forward curl
    p.px(11, 5 + bob, hair)
  })
}

// ===== 5. Rugged Wide-Brimmed Safari Veteran (18x32, 4 frames) =====
function getSafariTraveler(): CachedFrames {
  return getCached('safari_traveler', 18, 32, 4, (p, f) => {
    const [ll, rl, la, ra, bob] = STRIDE4[f]!
    const khakiDk = '#8f6b43'
    const khakiMd = '#c29963'
    const khakiHi = '#e0bf87'
    const hat = '#b58d58'
    const hatBand = '#4a3524'
    const beard = '#ede9df'
    const skin = '#dba57d'

    // Trousers & sturdy boots
    p.rect(6 + ll, 24 + bob, 3, 5, khakiDk)
    p.rect(6 + ll, 29 + bob, 4, 2, '#3d281c')
    p.rect(9 + rl, 24 + bob, 3, 5, khakiMd)
    p.rect(9 + rl, 29 + bob, 4, 2, '#4d3224')

    // Back arm
    p.line(13, 12 + bob, 13 + ra, 19 + bob, khakiDk)
    p.px(13 + ra, 20 + bob, skin)
    // Broad khaki jacket + strap
    p.rect(4, 10 + bob, 10, 14, khakiMd)
    p.rect(4, 10 + bob, 3, 13, khakiHi)
    p.rect(11, 10 + bob, 3, 13, khakiDk)
    p.line(6, 10 + bob, 11, 18 + bob, hatBand) // cross strap
    p.rect(4, 17 + bob, 10, 1, hatBand)
    p.rect(8, 17 + bob, 2, 1, '#e8bc48')
    // Front arm
    p.line(5, 12 + bob, 5 + la, 19 + bob, khakiHi)
    p.px(5 + la, 20 + bob, skin)

    // Head + neat white beard
    p.rect(6, 5 + bob, 6, 5, skin)
    p.rect(6, 8 + bob, 6, 2, beard)
    p.px(10, 7 + bob, '#120b16')
    // Wide-brimmed fedora hat
    p.rect(4, 4 + bob, 11, 1, '#8c693e')
    p.rect(6, 1 + bob, 6, 3, hat)
    p.rect(6, 1 + bob, 4, 2, khakiHi)
    p.rect(6, 3 + bob, 6, 1, hatBand)
  })
}

// ===== 6. Tall Silver Flat-Top Vest Traveler (16x32, 4 frames) =====
function getSilverTraveler(): CachedFrames {
  return getCached('silver_traveler', 16, 32, 4, (p, f) => {
    const [ll, rl, la, ra, bob] = STRIDE4[f]!
    const vestDk = '#1d1f29'
    const vestMd = '#303445'
    const shirt = '#c2c8d6'
    const skin = '#e6b892'
    const hair = '#e8ecf2'
    const hairSh = '#b0bac9'

    // Trousers & boots
    p.rect(5 + ll, 23 + bob, 3, 6, vestDk)
    p.rect(5 + ll, 29 + bob, 4, 2, '#1f202a')
    p.rect(8 + rl, 23 + bob, 3, 6, vestMd)
    p.rect(8 + rl, 29 + bob, 4, 2, '#2b2d3b')

    // Back arm (sleeveless muscular shading)
    p.line(12, 12 + bob, 12 + ra, 19 + bob, '#c9966f')
    // Torso (dark vest over pale grey shirt)
    p.rect(4, 11 + bob, 8, 12, vestMd)
    p.rect(6, 11 + bob, 4, 9, shirt)
    p.rect(4, 11 + bob, 2, 12, vestDk)
    p.rect(4, 20 + bob, 8, 1, '#585c70')
    // Front arm
    p.line(4, 12 + bob, 4 + la, 19 + bob, skin)
    p.px(4 + la, 13 + bob, '#f2ccaa')

    // Head + iconic tall upright silver-white flat-top hair
    p.rect(5, 6 + bob, 6, 5, skin)
    p.px(9, 8 + bob, '#120b16')
    p.rect(5, 1 + bob, 6, 5, hair)
    p.rect(5, 1 + bob, 2, 5, hairSh)
    p.rect(6, 1 + bob, 4, 2, '#ffffff')
  })
}

// ===== 7. Flowing Terracotta-Cloaked Merchant (17x30, 4 frames) =====
function getCloakMerchant(): CachedFrames {
  return getCached('cloak_merchant', 17, 30, 4, (p, f) => {
    const [ll, rl, , , bob] = STRIDE4[f]!
    const clDk = '#7d2824'
    const clMd = '#b84235'
    const clHi = '#db6c4b'
    const cream = '#f2e8d2'
    const gold = '#e8bd4c'
    const skin = '#c9946b'

    // Sandaled feet peeking below robe
    p.rect(6 + ll, 26 + bob, 3, 2, '#5c3c24')
    p.rect(9 + rl, 26 + bob, 3, 2, '#734b2e')

    // Flowing robe + cloak
    const sw = f % 2 === 0 ? 1 : 0
    p.rect(4 - sw, 10 + bob, 10 + sw, 16, clMd)
    p.rect(5, 11 + bob, 5, 14, cream)
    p.rect(4 - sw, 10 + bob, 3, 15, clHi)
    p.rect(11, 10 + bob, 3, 16, clDk)
    // Gold cloak trim along front edge
    p.rect(9, 12 + bob, 1, 13, gold)
    p.rect(5, 16 + bob, 7, 2, '#4a6b4e') // olive sash

    // Head + layered Cairo turban
    p.rect(6, 6 + bob, 5, 4, skin)
    p.px(9, 7 + bob, '#120b16')
    p.ellipse(8.5, 4 + bob, 4.2, 2.6, cream)
    p.rect(5, 4 + bob, 7, 1, gold)
    p.px(11, 5 + bob, '#c8b89a')
  })
}

// ===== 8. Detailed Black-and-White Spotted Terrier Dog (18x14, 4 frames incl. sniff) =====
function getStrayDog(): CachedFrames {
  return getCached('stray_dog', 18, 14, 4, (p, f) => {
    const black = '#24222c'
    const blackHi = '#423f52'
    const white = '#f4f0e6'
    const whiteSh = '#d4cec2'
    const pink = '#e0828c'
    const sniff = f === 3
    const legOff = f === 0 ? 1 : f === 2 ? -1 : 0

    // Back legs
    p.rect(4 + legOff, 9, 2, 4, whiteSh)
    p.rect(10 - legOff, 9, 2, 4, whiteSh)
    // Front legs
    p.rect(5 - legOff, 9, 2, 4, black)
    p.rect(11 + legOff, 9, 2, 4, black)

    // Stubby wagging tail
    p.line(2, 6, 1, f % 2 === 0 ? 4 : 5, black)
    // Compact muscular torso with crisp black/white spots
    p.ellipse(7.5, 7, 4.8, 2.8, white)
    p.ellipse(6.5, 6.2, 3.0, 2.0, black)
    p.px(6, 5, blackHi)
    p.rect(9, 6, 2, 2, black) // hip/rib spot
    // Red collar glint
    p.rect(10, 6, 2, 2, '#d94552')

    if (sniff) {
      // Head lowered sniffing dusty ground
      p.ellipse(13.5, 9, 3.2, 2.6, black)
      p.rect(14, 9, 3, 2, white)
      p.px(16, 10, '#120b16') // nose
      p.rect(12, 5, 2, 3, black) // ear back
      p.px(13, 6, pink)
    } else {
      // Alert terrier head facing right
      p.ellipse(12.5, 5.2, 3.0, 2.6, black)
      p.rect(13, 5, 3, 2, white) // muzzle blaze
      p.px(16, 5, '#120b16') // wet nose
      p.px(14, 4, '#ffffff') // bright eye glint
      p.px(14, 5, '#120b16')
      // Iconic large alert upright pointed ears!
      p.rect(10, 1, 2, 3, black)
      p.rect(13, 1, 2, 3, black)
      p.px(11, 2, pink)
      p.px(14, 2, pink)
    }
  })
}

// ===== 9. Energetic Cairo Street Child skipping (13x22, 4 frames) =====
function getCairoChild(): CachedFrames {
  return getCached('cairo_child', 13, 22, 4, (p, f) => {
    const [ll, rl, la, ra, bob] = STRIDE4[f]!
    const skin = '#d89d72'
    const tunic = '#f2e8d4'
    const tunicSh = '#d4c3a4'
    const red = '#d9483b'
    const redHi = '#f06e5c'

    // Sandals & legs
    p.rect(4 + ll, 16 + bob, 2, 4, skin)
    p.rect(4 + ll, 19 + bob, 3, 1, '#523826')
    p.rect(7 + rl, 16 + bob, 2, 4, skin)
    p.rect(7 + rl, 19 + bob, 3, 1, '#523826')
    // Arms swinging high while skipping
    p.line(3, 10 + bob, 2 + la, 13 + bob, skin)
    p.line(9, 10 + bob, 10 + ra, 12 + bob, skin)
    // Cream tunic
    p.rect(3, 9 + bob, 7, 8, tunic)
    p.rect(7, 9 + bob, 3, 8, tunicSh)
    p.rect(3, 14 + bob, 7, 1, red) // waist sash
    // Head + crimson scarf/cap
    p.rect(4, 4 + bob, 5, 5, skin)
    p.px(7, 6 + bob, '#120b16')
    p.rect(3, 2 + bob, 7, 3, red)
    p.rect(4, 2 + bob, 4, 1, redHi)
    p.px(2, 5 + bob, red) // trailing scarf tip
  })
}

// ===== 10. Tipsy Tavern Patron raising foaming golden mug (20x26, 4 frames) =====
function getTavernDrunk(): CachedFrames {
  return getCached('tavern_drunk', 20, 26, 4, (p, f) => {
    const sway = [0, 1, 1, 0][f]!
    const mugLift = [0, -2, -1, 1][f]!
    const vestDk = '#4f2637'
    const vestMd = '#7a3852'
    const vestHi = '#a65474'
    const shirt = '#ebe1cc'
    const skin = '#d99a74'
    const fez = '#b82e38'

    // Torso (maroon vest over rolled cream shirt)
    p.rect(4 + sway, 12, 10, 12, vestMd)
    p.rect(4 + sway, 12, 3, 11, vestHi)
    p.rect(11 + sway, 12, 3, 11, vestDk)
    p.rect(7 + sway, 12, 4, 7, shirt)
    p.px(8 + sway, 14, '#e6b848')
    p.px(8 + sway, 17, '#e6b848')
    // Left arm resting on bar
    p.rect(2 + sway, 13, 3, 7, shirt)
    p.rect(2 + sway, 20, 3, 2, skin)
    // Right arm raising foaming golden mug
    p.line(13 + sway, 13, 15 + sway, 11 + mugLift, shirt)
    p.rect(14 + sway, 10 + mugLift, 2, 2, skin)
    // Foaming golden mug
    p.rect(15 + sway, 6 + mugLift, 4, 6, '#e8b83a')
    p.rect(16 + sway, 7 + mugLift, 2, 4, '#ffd966')
    p.rect(15 + sway, 5 + mugLift, 4, 2, '#fffdf5') // creamy foam!
    p.px(19 + sway, 8 + mugLift, '#d4d8e0')

    // Head + rosy drunk cheeks + mustache + red fez
    p.rect(6 + sway, 5, 6, 7, skin)
    p.px(7 + sway, 9, '#df5c64') // rosy cheek
    p.px(10 + sway, 9, '#df5c64')
    p.rect(7 + sway, 10, 4, 1, '#3d2820') // bushy mustache
    p.px(7 + sway, 7, '#120b16')
    p.px(10 + sway, 7, '#120b16')
    // Traditional dark red fez hat
    p.rect(6 + sway, 1, 6, 4, fez)
    p.rect(7 + sway, 1, 3, 2, '#dc4852')
    p.px(12 + sway, 2, '#1a1216') // tassel
    p.px(12 + sway, 3, '#1a1216')
  })
}

/**
 * Draws living JoJo Part 3-inspired Cairo bazaar background characters
 * using upgraded auto-outlined 4-frame CPS-2 pixel-art sprites and contact shadows.
 */
export function drawCairoBackgroundLife(
  ctx: CanvasRenderingContext2D,
  tick: number,
  dxBg: number,
  dyBg: number,
): void {
  // 1. Clipped inside the left stone archway opening (x=18..164, y=38..206)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(18 + dxBg, 206 + dyBg)
  ctx.lineTo(18 + dxBg, 108 + dyBg)
  ctx.arc(91 + dxBg, 108 + dyBg, 73, Math.PI, 0, false)
  ctx.lineTo(164 + dxBg, 206 + dyBg)
  ctx.closePath()
  ctx.clip()

  // (A) Shaded White Desert Falcon soaring right-to-left across the pyramid sky
  const falcon = getFalcon()
  const fp = (tick % 280) / 280
  const fx = 176 - fp * 188 + dxBg
  const fy = 58 + Math.sin(tick * 0.08) * 6 + dyBg
  drawCachedSprite(ctx, falcon, Math.floor(tick / 4) % 4, fx, fy, false)

  // (B) Pair of smaller Cairo birds gliding opposite
  const smallBird = getSmallBird()
  const bp = ((tick + 90) % 210) / 210
  const bx1 = 10 + bp * 172 + dxBg
  const by1 = 46 + Math.cos(tick * 0.1) * 3 + dyBg
  const bFrame = Math.floor(tick / 3) % 2
  drawCachedSprite(ctx, smallBird, bFrame, bx1, by1, false)
  drawCachedSprite(ctx, smallBird, (bFrame + 1) % 2, bx1 - 15, by1 + 7, false)

  // (C) Primary Travelers cycling left-to-right (Coat Traveler / Safari Veteran / Silver Vest)
  const lane1Cycle = 320
  const lane1Idx = Math.floor((tick + 30) / lane1Cycle) % 3
  const lane1Phase = (tick + 30) % lane1Cycle
  if (lane1Phase < 225) {
    const p = lane1Phase / 225
    const tx = 4 + p * 168 + dxBg
    const sprite =
      lane1Idx === 0
        ? getCoatTraveler()
        : lane1Idx === 1
          ? getSafariTraveler()
          : getSilverTraveler()
    const ty = 162 + dyBg
    drawGroundShadow(ctx, tx + sprite.w / 2, ty + 30, 7, 2)
    drawCachedSprite(ctx, sprite, Math.floor(tick / 4) % 4, tx, ty, false)
  }

  // (D) Secondary Travelers cycling right-to-left (Emerald High-Collar / Terracotta Merchant)
  const lane2Cycle = 340
  const lane2Idx = Math.floor((tick + 190) / lane2Cycle) % 2
  const lane2Phase = (tick + 190) % lane2Cycle
  if (lane2Phase < 235) {
    const p = lane2Phase / 235
    const tx = 166 - p * 170 + dxBg
    const sprite = lane2Idx === 0 ? getEmeraldTraveler() : getCloakMerchant()
    const ty = 164 + dyBg
    drawGroundShadow(ctx, tx + sprite.w / 2, ty + 29, 6.5, 2)
    drawCachedSprite(ctx, sprite, Math.floor(tick / 4) % 4, tx, ty, true)
  }

  // (E) Energetic Cairo Street Child skipping briskly across the bazaar
  const child = getCairoChild()
  const cPhase = (tick + 110) % 250
  if (cPhase < 145) {
    const p = cPhase / 145
    const cx = 10 + p * 162 + dxBg
    const hop = Math.abs(Math.sin(tick * 0.34)) * 3.5
    const cy = 174 - hop + dyBg
    drawGroundShadow(ctx, cx + 6.5, 194 + dyBg, 4.5, 1.5)
    drawCachedSprite(ctx, child, Math.floor(tick / 3) % 4, cx, cy, false)
  }

  // (F) Detailed Black-and-White Spotted Terrier Stray Dog (trot -> pause sniff -> trot)
  const dog = getStrayDog()
  const dPhase = (tick + 25) % 300
  if (dPhase < 245) {
    let dogX: number
    let dogFrame: number
    if (dPhase < 90) {
      dogX = 12 + (dPhase / 90) * 72
      dogFrame = Math.floor(tick / 3) % 3
    } else if (dPhase < 148) {
      dogX = 84
      dogFrame = 3 // sniffing ground
    } else {
      dogX = 84 + ((dPhase - 148) / 97) * 90
      dogFrame = Math.floor(tick / 3) % 3
    }
    drawGroundShadow(ctx, dogX + 9 + dxBg, 195 + dyBg, 6, 1.5)
    drawCachedSprite(ctx, dog, dogFrame, dogX + dxBg, 183 + dyBg, false)
  }

  ctx.restore()

  // 2. Shaded Tipsy Tavern Patron swaying & toasting at the right-side bar counter (clear of mirror)
  const drunk = getTavernDrunk()
  const drunkX = 340 + dxBg
  const drunkY = 180 + dyBg
  drawCachedSprite(ctx, drunk, Math.floor(tick / 10) % 4, drunkX, drunkY, false)

  // Floating crisp pixel music note above tipsy patron's raised mug
  if (tick % 44 < 28) {
    const bp = (tick % 28) / 28
    const nx = Math.round(drunkX + 16 + Math.sin(tick * 0.25) * 1.5)
    const ny = Math.round(drunkY - 2 - bp * 7)
    ctx.fillStyle = '#120b14'
    ctx.fillRect(nx - 1, ny - 1, 5, 6)
    ctx.fillStyle = '#ffe588'
    ctx.fillRect(nx + 1, ny, 2, 1)
    ctx.fillRect(nx + 1, ny, 1, 4)
    ctx.fillRect(nx, ny + 3, 2, 2)
  }
}
