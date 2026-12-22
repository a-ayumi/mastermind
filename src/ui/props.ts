import type { TrapType } from '../core/index.ts'

const SVG_NS = 'http://www.w3.org/2000/svg'

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value))
  }
  return el
}

/**
 * Crisp 16x16 pixel-style SVG icon for each trap type (replaces OS emojis).
 */
export function createTrapIconSvg(type: TrapType, size = 14): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 16 16',
    width: size,
    height: size,
    class: 'trap-icon-svg',
    'aria-hidden': 'true',
  })

  if (type === 'extra_cost') {
    // Pixel bomb crest
    svg.appendChild(svgEl('rect', { x: 8, y: 1, width: 2, height: 2, fill: '#ffe47a' }))
    svg.appendChild(svgEl('rect', { x: 10, y: 0, width: 2, height: 2, fill: '#ff5263' }))
    svg.appendChild(svgEl('rect', { x: 7, y: 3, width: 2, height: 2, fill: '#d9a12b' }))
    svg.appendChild(svgEl('rect', { x: 5, y: 4, width: 6, height: 2, fill: '#0b0812' }))
    svg.appendChild(svgEl('rect', { x: 3, y: 6, width: 10, height: 7, fill: '#0b0812' }))
    svg.appendChild(svgEl('rect', { x: 5, y: 13, width: 6, height: 2, fill: '#0b0812' }))
    svg.appendChild(svgEl('rect', { x: 4, y: 6, width: 8, height: 7, fill: '#3f384f' }))
    svg.appendChild(svgEl('rect', { x: 5, y: 7, width: 2, height: 2, fill: '#b8c4db' }))
    svg.appendChild(svgEl('rect', { x: 9, y: 10, width: 2, height: 2, fill: '#ff4252' }))
  } else if (type === 'blackout') {
    // Crossed-out eye / jamming signal
    svg.appendChild(svgEl('rect', { x: 2, y: 5, width: 12, height: 6, fill: '#0b0812' }))
    svg.appendChild(svgEl('rect', { x: 3, y: 6, width: 10, height: 4, fill: '#d8e3f5' }))
    svg.appendChild(svgEl('rect', { x: 6, y: 6, width: 4, height: 4, fill: '#6c2cb8' }))
    svg.appendChild(svgEl('rect', { x: 7, y: 7, width: 2, height: 2, fill: '#0b0812' }))
    svg.appendChild(svgEl('line', { x1: 2, y1: 13, x2: 14, y2: 3, stroke: '#0b0812', 'stroke-width': 3 }))
    svg.appendChild(svgEl('line', { x1: 2, y1: 13, x2: 14, y2: 3, stroke: '#ff3868', 'stroke-width': 1.6 }))
  } else if (type === 'blur_total') {
    // Stylized pixel smoke cloud
    svg.appendChild(svgEl('rect', { x: 4, y: 4, width: 6, height: 5, fill: '#0b0812' }))
    svg.appendChild(svgEl('rect', { x: 2, y: 7, width: 12, height: 5, fill: '#0b0812' }))
    svg.appendChild(svgEl('rect', { x: 5, y: 5, width: 4, height: 4, fill: '#d6dce6' }))
    svg.appendChild(svgEl('rect', { x: 3, y: 8, width: 10, height: 3, fill: '#a5b4cc' }))
    svg.appendChild(svgEl('rect', { x: 4, y: 8, width: 6, height: 1, fill: '#f2f6fc' }))
    svg.appendChild(svgEl('rect', { x: 6, y: 12, width: 5, height: 2, fill: '#7c8ba3' }))
  } else {
    // Brass & iron padlock crest (lock_color)
    svg.appendChild(svgEl('rect', { x: 5, y: 2, width: 6, height: 5, fill: 'none', stroke: '#0b0812', 'stroke-width': 2.5 }))
    svg.appendChild(svgEl('rect', { x: 5, y: 2, width: 6, height: 5, fill: 'none', stroke: '#d8e3f2', 'stroke-width': 1.2 }))
    svg.appendChild(svgEl('rect', { x: 3, y: 6, width: 10, height: 8, fill: '#0b0812' }))
    svg.appendChild(svgEl('rect', { x: 4, y: 7, width: 8, height: 6, fill: '#e0ad34' }))
    svg.appendChild(svgEl('rect', { x: 4, y: 7, width: 8, height: 1.5, fill: '#fff4a8' }))
    svg.appendChild(svgEl('rect', { x: 7, y: 9, width: 2, height: 3, fill: '#120b05' }))
  }

  return svg
}

/**
 * Vintage diamond-back playing card fan representing armed vs triggered trap cards.
 */
export function createTrapDeckProp(armed: number, total: number): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 36 28',
    width: 28,
    height: 22,
    class: 'prop-svg',
    'aria-hidden': 'true',
  })

  const drawCount = Math.max(1, Math.min(4, total))
  const startX = 18 - ((drawCount - 1) * 5) / 2

  for (let i = 0; i < drawCount; i++) {
    const isArmed = total > 0 && i < armed
    const cx = startX + i * 5
    const g = svgEl('g', {
      transform: `translate(${cx} 14) rotate(${(i - (drawCount - 1) / 2) * 8})`,
    })
    g.appendChild(
      svgEl('rect', {
        x: -6,
        y: -10,
        width: 12,
        height: 18,
        fill: total === 0 ? '#2b2533' : isArmed ? '#f5ecd4' : '#4a4354',
        stroke: '#09060d',
        'stroke-width': 1.4,
      }),
    )
    if (total > 0) {
      g.appendChild(
        svgEl('rect', {
          x: -4,
          y: -8,
          width: 8,
          height: 14,
          fill: isArmed ? '#b82538' : '#312b38',
        }),
      )
      g.appendChild(
        svgEl('polygon', {
          points: '0,-5 2.5,-1 0,3 -2.5,-1',
          fill: isArmed ? '#ffe47a' : '#6c6478',
        }),
      )
    }
    svg.appendChild(g)
  }

  return svg
}

/**
 * Compact pixel-crisp glass tumbler showing tension meniscus level.
 */
export function createTensionGlassProp(tension: 0 | 1 | 2 | 3): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 26',
    width: 18,
    height: 20,
    class: `prop-svg prop-glass${tension >= 2 ? ' is-rippling' : ''}`,
    'aria-hidden': 'true',
  })

  svg.appendChild(
    svgEl('path', {
      d: 'M4 4 L6 22 L18 22 L20 4 Z',
      fill: '#232836',
      stroke: '#09060d',
      'stroke-width': 1.6,
    }),
  )
  const topY = tension >= 3 ? 6 : tension >= 2 ? 8 : 10
  svg.appendChild(
    svgEl('path', {
      d: `M5.2 ${topY} L6.8 20.5 L17.2 20.5 L18.8 ${topY} Z`,
      fill: tension >= 3 ? '#eb3452' : '#d48224',
    }),
  )
  svg.appendChild(
    svgEl('rect', {
      x: 5,
      y: topY,
      width: 14,
      height: 1.5,
      fill: '#fff6d6',
    }),
  )
  svg.appendChild(
    svgEl('rect', {
      x: 8,
      y: topY + 3,
      width: 4,
      height: 4,
      fill: '#e6f5ff',
      opacity: 0.78,
    }),
  )
  return svg
}
