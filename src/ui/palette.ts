export type CoinCrest =
  | 'diamond'
  | 'circle'
  | 'cross'
  | 'square'
  | 'triangle'
  | 'star'
  | 'ring'
  | 'hex'
  | 'slash'
  | 'dot'

export interface PaletteColor {
  readonly id: number
  readonly label: string
  readonly name: string
  readonly bg: string
  readonly hi: string
  readonly shadow: string
  readonly fg: string
  readonly border: string
  readonly rim: string
  readonly rimMid: string
  readonly rimShadow: string
  readonly crest: CoinCrest
}

// High-chroma retro enamel medallion palette shared identically between tabletop & controls
export const PALETTE: readonly PaletteColor[] = [
  {
    id: 0,
    label: '1',
    name: '赤',
    bg: '#d92b3a',
    hi: '#ff7078',
    shadow: '#7a111e',
    fg: '#fff9ec',
    border: '#14080c',
    rim: '#ffe47a',
    rimMid: '#d9a12b',
    rimShadow: '#734d0d',
    crest: 'diamond',
  },
  {
    id: 1,
    label: '2',
    name: '青',
    bg: '#1f64d6',
    hi: '#6ea8ff',
    shadow: '#0d2b6b',
    fg: '#fff9ec',
    border: '#090d1a',
    rim: '#ffe47a',
    rimMid: '#d9a12b',
    rimShadow: '#734d0d',
    crest: 'circle',
  },
  {
    id: 2,
    label: '3',
    name: '黄',
    bg: '#ebbd1c',
    hi: '#fff185',
    shadow: '#8f6208',
    fg: '#171005',
    border: '#1a1204',
    rim: '#fff4bd',
    rimMid: '#c48f1f',
    rimShadow: '#664509',
    crest: 'star',
  },
  {
    id: 3,
    label: '4',
    name: '緑',
    bg: '#1ea367',
    hi: '#6ce8a8',
    shadow: '#0b4d32',
    fg: '#fff9ec',
    border: '#07140d',
    rim: '#ffe47a',
    rimMid: '#d9a12b',
    rimShadow: '#734d0d',
    crest: 'triangle',
  },
  {
    id: 4,
    label: '5',
    name: '橙',
    bg: '#eb6c1c',
    hi: '#ffb266',
    shadow: '#822c07',
    fg: '#fff9ec',
    border: '#1a0b04',
    rim: '#ffe47a',
    rimMid: '#d9a12b',
    rimShadow: '#734d0d',
    crest: 'square',
  },
  {
    id: 5,
    label: '6',
    name: '紫',
    bg: '#8a34c9',
    hi: '#d188ff',
    shadow: '#421269',
    fg: '#fff9ec',
    border: '#12061c',
    rim: '#ffe47a',
    rimMid: '#d9a12b',
    rimShadow: '#734d0d',
    crest: 'hex',
  },
  {
    id: 6,
    label: '7',
    name: '水',
    bg: '#19b4c9',
    hi: '#80f5ff',
    shadow: '#0b536b',
    fg: '#07141a',
    border: '#061217',
    rim: '#fff0ad',
    rimMid: '#c99626',
    rimShadow: '#69480b',
    crest: 'ring',
  },
  {
    id: 7,
    label: '8',
    name: '桃',
    bg: '#e33b8c',
    hi: '#ff96c9',
    shadow: '#7a1247',
    fg: '#fff9ec',
    border: '#170610',
    rim: '#ffe47a',
    rimMid: '#d9a12b',
    rimShadow: '#734d0d',
    crest: 'cross',
  },
  {
    id: 8,
    label: '9',
    name: '茶',
    bg: '#a35b2a',
    hi: '#de9a64',
    shadow: '#4f240b',
    fg: '#fff9ec',
    border: '#170b05',
    rim: '#ffe47a',
    rimMid: '#d9a12b',
    rimShadow: '#734d0d',
    crest: 'slash',
  },
  {
    id: 9,
    label: '10',
    name: '灰',
    bg: '#64768a',
    hi: '#b3c4d6',
    shadow: '#2f3a47',
    fg: '#fff9ec',
    border: '#0d1117',
    rim: '#ffe47a',
    rimMid: '#d9a12b',
    rimShadow: '#734d0d',
    crest: 'dot',
  },
]

export function getPaletteColor(colorId: number): PaletteColor {
  return (
    PALETTE[colorId] ?? {
      id: colorId,
      label: String(colorId + 1),
      name: `色${colorId + 1}`,
      bg: '#64768a',
      hi: '#b3c4d6',
      shadow: '#2f3a47',
      fg: '#fff9ec',
      border: '#0d1117',
      rim: '#ffe47a',
      rimMid: '#d9a12b',
      rimShadow: '#734d0d',
      crest: 'dot',
    }
  )
}
