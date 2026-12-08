export interface PaletteColor {
  readonly id: number
  readonly label: string
  readonly name: string
  readonly bg: string
  readonly fg: string
  readonly border: string
}

export const PALETTE: readonly PaletteColor[] = [
  { id: 0, label: '1', name: '赤', bg: '#dc2626', fg: '#ffffff', border: '#991b1b' },
  { id: 1, label: '2', name: '青', bg: '#2563eb', fg: '#ffffff', border: '#1e40af' },
  { id: 2, label: '3', name: '黄', bg: '#eab308', fg: '#111827', border: '#a16207' },
  { id: 3, label: '4', name: '緑', bg: '#16a34a', fg: '#ffffff', border: '#166534' },
  { id: 4, label: '5', name: '橙', bg: '#f97316', fg: '#111827', border: '#c2410c' },
  { id: 5, label: '6', name: '紫', bg: '#7c3aed', fg: '#ffffff', border: '#5b21b6' },
  { id: 6, label: '7', name: '水', bg: '#06b6d4', fg: '#111827', border: '#0e7490' },
  { id: 7, label: '8', name: '桃', bg: '#ec4899', fg: '#ffffff', border: '#9d174d' },
  { id: 8, label: '9', name: '茶', bg: '#78350f', fg: '#ffffff', border: '#451a03' },
  { id: 9, label: '10', name: '灰', bg: '#475569', fg: '#ffffff', border: '#1e293b' },
]

export function getPaletteColor(colorId: number): PaletteColor {
  return PALETTE[colorId] ?? {
    id: colorId,
    label: String(colorId + 1),
    name: `色${colorId + 1}`,
    bg: '#64748b',
    fg: '#ffffff',
    border: '#334155',
  }
}
