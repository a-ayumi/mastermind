export interface PaletteColor {
  readonly id: number
  readonly label: string
  readonly name: string
  readonly bg: string
  readonly fg: string
  readonly border: string
  readonly rim: string
  readonly shadow: string
}

// 1993 early-Heisei OVA lacquered casino chip palette (muted, rich, high-contrast)
export const PALETTE: readonly PaletteColor[] = [
  {
    id: 0,
    label: '1',
    name: '赤',
    bg: '#b82929',
    fg: '#ffffff',
    border: '#591212',
    rim: '#e0635a',
    shadow: '#7c1818',
  },
  {
    id: 1,
    label: '2',
    name: '青',
    bg: '#245399',
    fg: '#ffffff',
    border: '#10264a',
    rim: '#5c8ad1',
    shadow: '#173666',
  },
  {
    id: 2,
    label: '3',
    name: '黄',
    bg: '#d8a024',
    fg: '#140f0a',
    border: '#6e4d0c',
    rim: '#f2cb68',
    shadow: '#9e7012',
  },
  {
    id: 3,
    label: '4',
    name: '緑',
    bg: '#257a49',
    fg: '#ffffff',
    border: '#103b22',
    rim: '#5ab57f',
    shadow: '#185431',
  },
  {
    id: 4,
    label: '5',
    name: '橙',
    bg: '#d15f22',
    fg: '#140f0a',
    border: '#6b2c0a',
    rim: '#f09356',
    shadow: '#963f12',
  },
  {
    id: 5,
    label: '6',
    name: '紫',
    bg: '#6d3b94',
    fg: '#ffffff',
    border: '#33174a',
    rim: '#a576c9',
    shadow: '#4a2569',
  },
  {
    id: 6,
    label: '7',
    name: '水',
    bg: '#248b94',
    fg: '#ffffff',
    border: '#0e4247',
    rim: '#62c3cc',
    shadow: '#166066',
  },
  {
    id: 7,
    label: '8',
    name: '桃',
    bg: '#ba4374',
    fg: '#ffffff',
    border: '#591a34',
    rim: '#e683ac',
    shadow: '#852b50',
  },
  {
    id: 8,
    label: '9',
    name: '茶',
    bg: '#7a4724',
    fg: '#ffffff',
    border: '#3b200e',
    rim: '#b57b52',
    shadow: '#542f16',
  },
  {
    id: 9,
    label: '10',
    name: '灰',
    bg: '#525e6b',
    fg: '#ffffff',
    border: '#232930',
    rim: '#8c99a6',
    shadow: '#36404a',
  },
]

export function getPaletteColor(colorId: number): PaletteColor {
  return PALETTE[colorId] ?? {
    id: colorId,
    label: String(colorId + 1),
    name: `色${colorId + 1}`,
    bg: '#525e6b',
    fg: '#ffffff',
    border: '#232930',
    rim: '#8c99a6',
    shadow: '#36404a',
  }
}
