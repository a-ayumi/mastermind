/**
 * Living 1px pixel-art Cairo street & tavern background life (1990s CPS-2 / PC-98 style).
 * All characters are 100% original pixel-art silhouettes evoking a bustling 1980s Cairo bazaar
 * & desert adventure atmosphere:
 *  - Soaring white desert falcon & small Cairo birds in the sunlit archway sky
 *  - Striding Cairo travelers (dark long-coat & cap traveler, green-tunic traveler, turbaned merchant)
 *  - Small black-and-white spotted stray dog trotting & sniffing the bazaar street
 *  - Energetic Cairo street child skipping across the archway
 *  - Tipsy tavern patron swaying & raising a glass at the far-right bar counter
 */

interface SpriteSpec {
  readonly palette: Readonly<Record<string, string>>
  readonly frames: readonly (readonly string[])[]
}

// 1. White Desert Falcon (gliding & flapping, 12x7)
const FALCON_SPRITE: SpriteSpec = {
  palette: {
    K: '#120c18',
    W: '#f4f0e8',
    S: '#bfc6d4',
    G: '#e8b948',
    R: '#c83e3e',
  },
  frames: [
    // Wings up
    [
      '..KK....KK..',
      '.KWWK..KWWK.',
      '.KWSKKKKWSK.',
      '..KWWWWWKK..',
      '...KKWWG....',
      '....KSSK....',
      '............',
    ],
    // Wings level glide
    [
      '............',
      'KKKK....KKKK',
      'KWWWKKKKWWWK',
      '.KSSWWWWSSK.',
      '...KKWWG....',
      '....KSSK....',
      '............',
    ],
    // Wings down
    [
      '............',
      '....KKKK....',
      '..KKWWWWKK..',
      '.KWWKWWGWWK.',
      'KWSK.KK.KWSK',
      'KK.......KK.',
      '............',
    ],
  ],
}

// 2. Small Cairo Sparrow / Pigeon (7x5)
const SMALL_BIRD_SPRITE: SpriteSpec = {
  palette: { K: '#181018', B: '#8d7a64', W: '#e6dcc8' },
  frames: [
    ['K.....K', 'KB...BK', '.KWWWK.', '..KKK..', '.......'],
    ['.......', 'KK...KK', '.KWWWK.', 'KBKKKBK', '.......'],
  ],
}

// 3. Tall Dark Long-Coat & Cap Traveler (10x18, 2-frame stride)
const COAT_TRAVELER: SpriteSpec = {
  palette: {
    K: '#0e0a14',
    C: '#1f2230',
    H: '#3a4258',
    G: '#e6be4c',
    S: '#dfb08a',
    P: '#4f3b6e',
  },
  frames: [
    [
      '..KKKKKK..',
      '.KCCCCCCK.',
      '.KKSSSSKK.',
      '..KSSSSK..',
      '.KKCKKCKK.',
      'KCCKGGKCCK',
      'KCCKPPKCCK',
      'KHCKPPKCCK',
      'KCCKCCKCCK',
      'KCCKCCKCCK',
      'KCCKCCKCCK',
      '.KCCKKCCK.',
      '.KCCKKCCK.',
      '.KCK..KCK.',
      '.KCK..KCK.',
      'KCK....KCK',
      'KK......KK',
      '..........',
    ],
    [
      '..KKKKKK..',
      '.KCCCCCCK.',
      '.KKSSSSKK.',
      '..KSSSSK..',
      '.KKCKKCKK.',
      'KCCKGGKCCK',
      'KCCKPPKCCK',
      'KHCKPPKCCK',
      'KCCKCCKCCK',
      'KCCKCCKCCK',
      'KCCKCCKCCK',
      '.KCCKKCCK.',
      '..KCKKCK..',
      '..KCKKCK..',
      '..KCKKCK..',
      '..KK..KK..',
      '..........',
      '..........',
    ],
  ],
}

// 4. Emerald-Tunic / Scarf Desert Traveler (9x17, 2-frame stride)
const TUNIC_TRAVELER: SpriteSpec = {
  palette: {
    K: '#0e0a14',
    R: '#c8424a',
    G: '#2a7d5e',
    L: '#47a882',
    S: '#e2b58e',
    Y: '#e8c45e',
  },
  frames: [
    [
      '..KKKKK..',
      '.KRRRRRK.',
      '.KSSSSSK.',
      '..KSSSK..',
      '.KKGGGKK.',
      'KGGGYGGGK',
      'KGLGGGGGk'.toUpperCase(),
      'KGGGGGGGK',
      '.KGGGGGK.',
      '.KGGKGGK.',
      '.KGGKGGK.',
      '.KGK.KGK.',
      '.KGK.KGK.',
      'KGK...KGK',
      'KK.....KK',
      '.........',
      '.........',
    ],
    [
      '..KKKKK..',
      '.KRRRRRK.',
      '.KSSSSSK.',
      '..KSSSK..',
      '.KKGGGKK.',
      'KGGGYGGGK',
      'KGLGGGGGK',
      'KGGGGGGGK',
      '.KGGGGGK.',
      '..KGGGK..',
      '..KGKGK..',
      '..KGKGK..',
      '..KGKGK..',
      '..KK.KK..',
      '.........',
      '.........',
      '.........',
    ],
  ],
}

// 5. Cairo Local Merchant with Turban (9x16, 2-frame walk)
const TURBAN_MERCHANT: SpriteSpec = {
  palette: {
    K: '#120c14',
    W: '#efe6d0',
    T: '#c9883a',
    S: '#c9946b',
    B: '#7a4b2a',
  },
  frames: [
    [
      '.KKKKKKK.',
      'KWWWWWWWK',
      '.KTTTTTK.',
      '.KSSSSSK.',
      '..KSSSK..',
      '.KKWWWKK.',
      'KWWWTWWWK',
      'KWWWWWWWK',
      'KWWWWWWWK',
      '.KWWWWWK.',
      '.KWWKWWK.',
      '.KWK.KWK.',
      '.KBK.KBK.',
      'KKK...KKK',
      '.........',
      '.........',
    ],
    [
      '.KKKKKKK.',
      'KWWWWWWWK',
      '.KTTTTTK.',
      '.KSSSSSK.',
      '..KSSSK..',
      '.KKWWWKK.',
      'KWWWTWWWK',
      'KWWWWWWWK',
      'KWWWWWWWK',
      '.KWWWWWK.',
      '..KWWWK..',
      '..KWKWK..',
      '..KBKBK..',
      '..KK.KK..',
      '.........',
      '.........',
    ],
  ],
}

// 6. Small Black-and-White Spotted Terrier Dog (11x9, trot & sniff frames)
const STRAY_DOG: SpriteSpec = {
  palette: {
    K: '#0e0a12',
    B: '#26242e',
    W: '#f2eee4',
    P: '#d98a8a',
  },
  frames: [
    // Trot A (facing right)
    [
      '......KK.KK',
      '......KBKBK',
      'K....KBBBBK',
      'KBKKKKBWWWK',
      '.KBBBBWWBPK',
      '.KBBWWBBKK.',
      '.KBBKKBBK..',
      'KBK....KBK.',
      'KK......KK.',
    ],
    // Trot B (facing right)
    [
      '......KK.KK',
      '......KBKBK',
      '.K...KBBBBK',
      '.KBKKKBWWWK',
      '.KBBBBWWBPK',
      '.KBBWWBBKK.',
      '..KBBBBK...',
      '..KBKKBK...',
      '..KK..KK...',
    ],
    // Sniffing ground (paused)
    [
      '...........',
      'K......KK..',
      'KBKKKKKBBK.',
      '.KBBBBBBBK.',
      '.KBBWWBBWWK',
      '.KBBKKBBWPK',
      '.KBK..KBKK.',
      '.KK....KK..',
      '...........',
    ],
  ],
}

// 7. Cairo Street Child skipping (8x12, 2-frame hop)
const CAIRO_CHILD: SpriteSpec = {
  palette: {
    K: '#120c14',
    R: '#d9483b',
    S: '#d89d72',
    W: '#f0e7d4',
    B: '#4f3a28',
  },
  frames: [
    [
      '..KKKK..',
      '.KRRRRK.',
      '.KSSSSK.',
      '..KSSK..',
      '.KWWWWK.',
      'KWWWWWWK',
      '.KWWWWK.',
      '.KWKKWK.',
      'KWK..KWK',
      'KB....BK',
      '........',
      '........',
    ],
    [
      '........',
      '..KKKK..',
      '.KRRRRK.',
      '.KSSSSK.',
      '.KWWWWK.',
      'KWWWWWWK',
      '.KWWWWK.',
      '..KWWK..',
      '.KWKKWK.',
      '.KB..BK.',
      '........',
      '........',
    ],
  ],
}

// 8. Tipsy Tavern Patron at the right bar counter (13x18, 2-frame sway & toast)
const TAVERN_DRUNK: SpriteSpec = {
  palette: {
    K: '#120b14',
    T: '#d49a42',
    S: '#d69974',
    R: '#d95858',
    V: '#5c3142',
    W: '#e8dfc8',
    G: '#f0c44d',
  },
  frames: [
    // Leaning & raising mug
    [
      '....KKKKK....',
      '...KTTTTTK...',
      '...KSSSSSK...',
      '...KSRSRSK...',
      '....KSSSK..KK',
      '...KKVVVKKKGG',
      '..KVVVVVVVKGG',
      '..KVVWVVVVKWW',
      '..KVVWVVVVKK.',
      '...KVVVVVK...',
      '...KVVVVVK...',
      '...KVVVVVK...',
      '.............',
    ],
    // Swaying slightly right, nodding drowsily
    [
      '.....KKKKK...',
      '....KTTTTTK..',
      '....KSSSSSK..',
      '....KSRSRSK..',
      '.....KSSSK...',
      '...KKVVVKK...',
      '..KVVVVVVVKK.',
      '..KVVWVVVVKGK',
      '..KVVWVVVVKGK',
      '...KVVVVVKKW.',
      '...KVVVVVK...',
      '...KVVVVVK...',
      '.............',
    ],
  ],
}

function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  spec: SpriteSpec,
  frameIdx: number,
  x: number,
  y: number,
  scale: number,
  flipX: boolean,
): void {
  const frame = spec.frames[frameIdx % spec.frames.length]!
  const rows = frame.length
  const cols = frame[0]?.length ?? 0
  const rx = Math.round(x)
  const ry = Math.round(y)

  for (let r = 0; r < rows; r++) {
    const line = frame[r]!
    for (let c = 0; c < cols; c++) {
      const ch = line[c]!
      if (ch === '.') continue
      const col = spec.palette[ch]
      if (!col) continue
      const dc = flipX ? cols - 1 - c : c
      ctx.fillStyle = col
      ctx.fillRect(rx + dc * scale, ry + r * scale, scale, scale)
    }
  }
}

/**
 * Draws living JoJo Part 3-inspired Cairo bazaar background characters:
 *  - Birds & white desert falcon in the archway sky
 *  - Walking travelers, black-and-white spotted stray dog, and skipping child in the bazaar arch
 *  - Tipsy patron swaying with a drink at the right-side bar counter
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

  // (A) White Desert Falcon soaring smoothly right-to-left across the pyramid sky
  const falconCycle = 280
  const fp = (tick % falconCycle) / falconCycle
  const fx = 172 - fp * 176 + dxBg
  const fy = 62 + Math.sin(tick * 0.08) * 6 + dyBg
  const fFrame = Math.floor(tick / 4) % 3
  drawPixelSprite(ctx, FALCON_SPRITE, fFrame, fx, fy, 1, false)

  // (B) Pair of smaller Cairo birds gliding higher in the opposite direction
  const bCycle = 210
  const bp = ((tick + 90) % bCycle) / bCycle
  const bx1 = 12 + bp * 168 + dxBg
  const by1 = 48 + Math.cos(tick * 0.1) * 3 + dyBg
  const bFrame = Math.floor(tick / 3) % 2
  drawPixelSprite(ctx, SMALL_BIRD_SPRITE, bFrame, bx1, by1, 1, false)
  drawPixelSprite(ctx, SMALL_BIRD_SPRITE, (bFrame + 1) % 2, bx1 - 14, by1 + 7, 1, false)

  // (C) Striding Dark Long-Coat & Cap Traveler (passes left-to-right periodically)
  const t1Cycle = 340
  const t1Phase = (tick + 40) % t1Cycle
  if (t1Phase < 220) {
    const p = t1Phase / 220
    const tx = 10 + p * 162 + dxBg
    const ty = 171 + dyBg
    drawPixelSprite(ctx, COAT_TRAVELER, Math.floor(tick / 5) % 2, tx, ty, 1, false)
  }

  // (D) Emerald-Tunic Traveler & Turbaned Merchant alternating right-to-left
  const t2Cycle = 380
  const t2Phase = (tick + 190) % t2Cycle
  if (t2Phase < 230) {
    const p = t2Phase / 230
    const tx = 166 - p * 162 + dxBg
    const ty = 172 + dyBg
    const isMerchant = Math.floor((tick + 190) / t2Cycle) % 2 === 1
    drawPixelSprite(
      ctx,
      isMerchant ? TURBAN_MERCHANT : TUNIC_TRAVELER,
      Math.floor(tick / 5) % 2,
      tx,
      ty,
      1,
      true,
    )
  }

  // (E) Energetic Cairo Street Child skipping briskly across the street
  const cCycle = 260
  const cPhase = (tick + 120) % cCycle
  if (cPhase < 130) {
    const p = cPhase / 130
    const cx = 14 + p * 158 + dxBg
    const hop = Math.abs(Math.sin(tick * 0.35)) * 3
    const cy = 180 - hop + dyBg
    drawPixelSprite(ctx, CAIRO_CHILD, Math.floor(tick / 3) % 2, cx, cy, 1, false)
  }

  // (F) Black-and-white spotted stray dog trotting, pausing to sniff, then trotting on
  const dCycle = 300
  const dPhase = (tick + 20) % dCycle
  if (dPhase < 240) {
    let dogX: number
    let dogFrame: number
    if (dPhase < 90) {
      dogX = 16 + (dPhase / 90) * 68
      dogFrame = Math.floor(tick / 3) % 2
    } else if (dPhase < 145) {
      // Paused sniffing the dusty street!
      dogX = 84
      dogFrame = 2
    } else {
      dogX = 84 + ((dPhase - 145) / 95) * 86
      dogFrame = Math.floor(tick / 3) % 2
    }
    drawPixelSprite(ctx, STRAY_DOG, dogFrame, dogX + dxBg, 184 + dyBg, 1, false)
  }

  ctx.restore()

  // 2. Tipsy Tavern Patron swaying & toasting at the wooden bar counter (clear of the wall mirror)
  const drunkFrame = Math.floor(tick / 14) % 2
  const drunkX = 344 + dxBg
  const drunkY = 190 + dyBg
  drawPixelSprite(ctx, TAVERN_DRUNK, drunkFrame, drunkX, drunkY, 1, false)

  // Tiny bobbing pixel music note / hiccup bubble above tipsy patron
  if (tick % 40 < 24) {
    const bp = (tick % 24) / 24
    const nx = Math.round(drunkX + 11 + Math.sin(tick * 0.25) * 1.5)
    const ny = Math.round(drunkY - 2 - bp * 7)
    ctx.fillStyle = '#120b14'
    ctx.fillRect(nx - 1, ny - 1, 4, 4)
    ctx.fillStyle = '#ffe588'
    ctx.fillRect(nx, ny, 2, 2)
  }
}
