export type StagePaletteId = 'A' | 'J1' | 'J2' | 'J3' | 'J4' | 'J5' | 'J6'
export type PaletteMode = 'auto' | StagePaletteId

export interface PaletteSwapSpec {
  readonly bg: {
    readonly sky: readonly [number, number, number]
    readonly plant: readonly [number, number, number]
    readonly bar: readonly [number, number, number]
    readonly ruin: readonly [number, number, number]
  }
  readonly char: {
    readonly hair: readonly [number, number, number]
    readonly suit: readonly [number, number, number]
    readonly cravat: readonly [number, number, number]
    readonly gold: readonly [number, number, number]
    readonly skinHueShift: number
    readonly skinSatScale: number
    readonly paleSkin?: boolean
  }
  readonly tableHue: readonly [number, number]
}

export interface StagePaletteDef {
  readonly id: StagePaletteId
  readonly name: string
  readonly shortName: string
  readonly swatchBar: readonly string[]
  readonly swap: PaletteSwapSpec | null
  readonly theme: {
    readonly bg: string
    readonly bgGrid: string
    readonly panel: string
    readonly panelAlt: string
    readonly border: string
    readonly borderDim: string
    readonly accent: string
    readonly accentFg: string
    readonly text: string
    readonly muted: string
    readonly cardBack: string
    readonly cardHi: string
    readonly hitPin: string
    readonly blowPin: string
    readonly dangerBg: string
    readonly dangerBorder: string
    readonly dangerText: string
  }
  readonly outfitSummary: string
}

export const STAGE_PALETTE_IDS: readonly StagePaletteId[] = [
  'A',
  'J1',
  'J2',
  'J3',
  'J4',
  'J5',
  'J6',
]

export const STAGE_PALETTES: Readonly<Record<StagePaletteId, StagePaletteDef>> = {
  A: {
    id: 'A',
    name: 'A. 白昼の荒廃カイロ（基準）',
    shortName: 'A',
    swatchBar: ['#d8c498', '#8a5a36', '#3d7a4f', '#2e498a', '#6a2e8c'],
    swap: null,
    theme: {
      bg: '#14171d',
      bgGrid: 'rgba(226, 188, 99, 0.05)',
      panel: '#1d222b',
      panelAlt: '#262d38',
      border: '#dfb864',
      borderDim: '#6e5c3a',
      accent: '#e5bd5c',
      accentFg: '#14100a',
      text: '#f5ecd8',
      muted: '#bfb49b',
      cardBack: '#9e2b27',
      cardHi: '#d44b42',
      hitPin: '#f2c249',
      blowPin: '#f7f2e4',
      dangerBg: '#3f1219',
      dangerBorder: '#e34252',
      dangerText: '#ffd4d8',
    },
    outfitSummary: '紺髪 / 王紫服 / 紅タイ',
  },
  J1: {
    id: 'J1',
    name: 'J1. 黄金の空×孔雀青バー',
    shortName: 'J1',
    swatchBar: ['#ffd629', '#0e6b7a', '#9933cc', '#12b87c', '#d91c5c'],
    swap: {
      bg: {
        sky: [48, 0.88, 1.04],
        plant: [285, 0.78, 0.96],
        bar: [192, 0.82, 0.92],
        ruin: [22, 0.62, 1.02],
      },
      char: {
        hair: [156, 0.82, 1.05],
        suit: [338, 0.86, 1.05],
        cravat: [48, 0.95, 1.15],
        gold: [188, 0.9, 1.1],
        skinHueShift: -4,
        skinSatScale: 1.08,
      },
      tableHue: [195, 0.35],
    },
    theme: {
      bg: '#081a26',
      bgGrid: 'rgba(255, 214, 41, 0.055)',
      panel: '#0e293b',
      panelAlt: '#14384f',
      border: '#ffd629',
      borderDim: '#24768a',
      accent: '#f5b822',
      accentFg: '#0c161f',
      text: '#fff6d1',
      muted: '#9bd2db',
      cardBack: '#c41658',
      cardHi: '#ff4f8e',
      hitPin: '#ffd629',
      blowPin: '#fff9e6',
      dangerBg: '#420d26',
      dangerBorder: '#ff387a',
      dangerText: '#ffd4e4',
    },
    outfitSummary: '翠緑髪 / 紅マゼンタ服 / 黄金タイ',
  },
  J2: {
    id: 'J2',
    name: 'J2. 毒紫の空×蛍光萌黄壁',
    shortName: 'J2',
    swatchBar: ['#8822e0', '#c8f52c', '#ff2e88', '#1e78ff', '#ffca1a'],
    swap: {
      bg: {
        sky: [276, 0.85, 0.92],
        plant: [332, 0.88, 1.08],
        bar: [232, 0.82, 0.88],
        ruin: [74, 0.78, 1.02],
      },
      char: {
        hair: [212, 0.92, 1.15],
        suit: [46, 0.92, 1.25],
        cravat: [334, 0.95, 1.12],
        gold: [280, 0.88, 1.05],
        skinHueShift: 12,
        skinSatScale: 0.95,
      },
      tableHue: [76, 0.42],
    },
    theme: {
      bg: '#110726',
      bgGrid: 'rgba(200, 245, 44, 0.055)',
      panel: '#1d0d3d',
      panelAlt: '#2a1454',
      border: '#c8f52c',
      borderDim: '#7e3dc4',
      accent: '#c8f52c',
      accentFg: '#140826',
      text: '#f5ffd1',
      muted: '#c4a6eb',
      cardBack: '#d91668',
      cardHi: '#ff5c9e',
      hitPin: '#c8f52c',
      blowPin: '#f7ffd9',
      dangerBg: '#420a33',
      dangerBorder: '#ff2e88',
      dangerText: '#ffd1ea',
    },
    outfitSummary: '鮮青髪 / 山吹黄服 / 桃紅タイ',
  },
  J3: {
    id: 'J3',
    name: 'J3. 鮮紅の空×青緑遺跡',
    shortName: 'J3',
    swatchBar: ['#e81a38', '#1ec9c9', '#102466', '#ffe366', '#18e0f0'],
    swap: {
      bg: {
        sky: [352, 0.92, 0.96],
        plant: [48, 0.92, 1.15],
        bar: [224, 0.86, 0.82],
        ruin: [184, 0.68, 0.98],
      },
      char: {
        hair: [48, 0.82, 1.48],
        suit: [352, 0.88, 1.08],
        cravat: [188, 0.95, 1.15],
        gold: [48, 0.95, 1.15],
        skinHueShift: -6,
        skinSatScale: 1.05,
      },
      tableHue: [190, 0.36],
    },
    theme: {
      bg: '#080e29',
      bgGrid: 'rgba(255, 62, 82, 0.055)',
      panel: '#0f1b45',
      panelAlt: '#17275e',
      border: '#ff4257',
      borderDim: '#24709e',
      accent: '#ffe047',
      accentFg: '#0a1026',
      text: '#fff5d1',
      muted: '#9bc4e8',
      cardBack: '#15469c',
      cardHi: '#428cff',
      hitPin: '#ffe047',
      blowPin: '#e8fcff',
      dangerBg: '#470b1d',
      dangerBorder: '#ff384f',
      dangerText: '#ffd4dc',
    },
    outfitSummary: '金髪 / 深紅服 / シアンタイ',
  },
  J4: {
    id: 'J4',
    name: 'J4. 桃紅の空×翡翠壁',
    shortName: 'J4',
    swatchBar: ['#ff4da6', '#4ce8c4', '#4d1a8a', '#b838ff', '#12b878'],
    swap: {
      bg: {
        sky: [330, 0.78, 1.04],
        plant: [26, 0.92, 1.12],
        bar: [272, 0.82, 0.9],
        ruin: [164, 0.58, 1.04],
      },
      char: {
        hair: [278, 0.88, 1.22],
        suit: [158, 0.85, 1.05],
        cravat: [54, 0.96, 1.18],
        gold: [332, 0.9, 1.12],
        skinHueShift: -8,
        skinSatScale: 0.92,
      },
      tableHue: [330, 0.25],
    },
    theme: {
      bg: '#140829',
      bgGrid: 'rgba(60, 232, 196, 0.055)',
      panel: '#220f42',
      panelAlt: '#2e1657',
      border: '#3ce8c4',
      borderDim: '#9e38c9',
      accent: '#ff52a8',
      accentFg: '#14061f',
      text: '#fff2fa',
      muted: '#cda8eb',
      cardBack: '#0e7880',
      cardHi: '#24d9cc',
      hitPin: '#3ce8c4',
      blowPin: '#fff5f9',
      dangerBg: '#420c2c',
      dangerBorder: '#ff4da6',
      dangerText: '#ffd4ec',
    },
    outfitSummary: '鮮紫髪 / エメラルド服 / 檸檬黄タイ',
  },
  J5: {
    id: 'J5',
    name: 'J5. 蛍光ライム空×薔薇紅壁',
    shortName: 'J5',
    swatchBar: ['#a8ff24', '#e8337a', '#162870', '#ff2448', '#1e5eff'],
    swap: {
      bg: {
        sky: [86, 0.88, 1.02],
        plant: [192, 0.9, 1.1],
        bar: [228, 0.86, 0.84],
        ruin: [338, 0.68, 1.0],
      },
      char: {
        hair: [350, 0.92, 1.24],
        suit: [222, 0.88, 1.15],
        cravat: [84, 0.96, 1.16],
        gold: [48, 0.95, 1.15],
        skinHueShift: 4,
        skinSatScale: 0.96,
      },
      tableHue: [340, 0.3],
    },
    theme: {
      bg: '#091130',
      bgGrid: 'rgba(168, 255, 36, 0.055)',
      panel: '#101d4a',
      panelAlt: '#182b66',
      border: '#a8ff24',
      borderDim: '#d43378',
      accent: '#a8ff24',
      accentFg: '#0a1226',
      text: '#f5ffd9',
      muted: '#a7bae8',
      cardBack: '#d91c64',
      cardHi: '#ff5294',
      hitPin: '#a8ff24',
      blowPin: '#f7ffe6',
      dangerBg: '#420a24',
      dangerBorder: '#ff2b5e',
      dangerText: '#ffd4e0',
    },
    outfitSummary: '紅髪 / コバルト服 / ライムタイ',
  },
  J6: {
    id: 'J6',
    name: 'J6. 電撃シアン空×漆黒バー',
    shortName: 'J6',
    swatchBar: ['#24ecff', '#4b1a82', '#10081c', '#e6f4ff', '#ff2474'],
    swap: {
      bg: {
        sky: [186, 0.9, 1.04],
        plant: [338, 0.92, 1.02],
        bar: [268, 0.72, 0.62],
        ruin: [264, 0.62, 0.86],
      },
      char: {
        hair: [208, 0.14, 1.65],
        suit: [268, 0.35, 0.42],
        cravat: [52, 0.98, 1.2],
        gold: [336, 0.95, 1.18],
        skinHueShift: 185,
        skinSatScale: 0.45,
        paleSkin: true,
      },
      tableHue: [265, 0.45],
    },
    theme: {
      bg: '#080412',
      bgGrid: 'rgba(36, 236, 255, 0.06)',
      panel: '#120a24',
      panelAlt: '#1d1036',
      border: '#24ecff',
      borderDim: '#9e1c5c',
      accent: '#ffe624',
      accentFg: '#0a0414',
      text: '#ebfcff',
      muted: '#9bc6d9',
      cardBack: '#1c3b85',
      cardHi: '#459cff',
      hitPin: '#24ecff',
      blowPin: '#fffad6',
      dangerBg: '#3d0826',
      dangerBorder: '#ff2474',
      dangerText: '#ffd1e4',
    },
    outfitSummary: '銀白髪 / 漆黒服 / 電撃黄タイ',
  },
}

export function getStagePalette(id: StagePaletteId): StagePaletteDef {
  return STAGE_PALETTES[id]
}

export function applyThemeToDocument(pal: StagePaletteDef): void {
  const root = document.documentElement.style
  const t = pal.theme
  root.setProperty('--ui-bg', t.bg)
  root.setProperty('--ui-bg-grid', t.bgGrid)
  root.setProperty('--ui-panel', t.panel)
  root.setProperty('--ui-panel-alt', t.panelAlt)
  root.setProperty('--ui-border', t.border)
  root.setProperty('--ui-border-dim', t.borderDim)
  root.setProperty('--ui-accent', t.accent)
  root.setProperty('--ui-accent-fg', t.accentFg)
  root.setProperty('--ui-text', t.text)
  root.setProperty('--ui-muted', t.muted)
  root.setProperty('--ui-card-back', t.cardBack)
  root.setProperty('--ui-card-hi', t.cardHi)
  root.setProperty('--ui-hit-pin', t.hitPin)
  root.setProperty('--ui-blow-pin', t.blowPin)
  root.setProperty('--ui-danger-bg', t.dangerBg)
  root.setProperty('--ui-danger-border', t.dangerBorder)
  root.setProperty('--ui-danger-text', t.dangerText)
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60
    else if (max === gn) h = ((bn - rn) / d + 2) * 60
    else h = ((rn - gn) / d + 4) * 60
  }
  const s = max === 0 ? 0 : d / max
  return [h, s, max]
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hh = ((h % 360) + 360) % 360
  const ss = Math.max(0, Math.min(1, s))
  const vv = Math.max(0, Math.min(1, v))
  const c = vv * ss
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1))
  const m = vv - c
  let r = 0
  let g = 0
  let b = 0
  if (hh < 60) {
    r = c
    g = x
  } else if (hh < 120) {
    r = x
    g = c
  } else if (hh < 180) {
    g = c
    b = x
  } else if (hh < 240) {
    g = x
    b = c
  } else if (hh < 300) {
    r = x
    b = c
  } else {
    r = c
    b = x
  }
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ]
}
