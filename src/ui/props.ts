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
 * Hand-inked 1993 OVA cel poker chip stack representing remaining wager attempts.
 */
export function createChipStackProp(
  remaining: number,
  total: number,
  penalty: number,
): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 42 40',
    class: 'prop-svg',
    'aria-hidden': 'true',
  })

  const maxVisible = Math.max(1, Math.min(8, total))
  const ratio = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0
  const litChips = Math.round(ratio * maxVisible)
  const spentOffset = penalty > 0 ? Math.min(2, penalty) : 0

  // Subtle table shadow
  svg.appendChild(
    svgEl('ellipse', {
      cx: 21,
      cy: 35,
      rx: 15,
      ry: 3.5,
      fill: 'rgba(10, 7, 5, 0.45)',
    }),
  )

  for (let i = 0; i < litChips; i++) {
    const cy = 32 - i * 3.6
    const isTop = i === litChips - 1
    const baseFill = i % 2 === 0 ? '#a82b2b' : '#c69a3f'
    const sideFill = i % 2 === 0 ? '#691818' : '#7d5f1f'

    svg.appendChild(
      svgEl('rect', {
        x: 7,
        y: cy - 2,
        width: 28,
        height: 4.4,
        rx: 2,
        fill: sideFill,
        stroke: '#0d0907',
        'stroke-width': 1.2,
      }),
    )
    svg.appendChild(
      svgEl('ellipse', {
        cx: 21,
        cy: cy - 2,
        rx: 14,
        ry: 3.2,
        fill: baseFill,
        stroke: '#0d0907',
        'stroke-width': 1.2,
      }),
    )
    if (isTop) {
      svg.appendChild(
        svgEl('ellipse', {
          cx: 21,
          cy: cy - 2,
          rx: 9.2,
          ry: 1.9,
          fill: 'none',
          stroke: '#f0dfbd',
          'stroke-width': 0.9,
          'stroke-dasharray': '2.5 2',
        }),
      )
    }
  }

  // Cracked dark penalty chip tipped beside the stack if traps added extra cost
  if (spentOffset > 0) {
    svg.appendChild(
      svgEl('ellipse', {
        cx: 35,
        cy: 31,
        rx: 5.5,
        ry: 2.3,
        fill: '#3c2e28',
        stroke: '#0d0907',
        'stroke-width': 1.1,
      }),
    )
    svg.appendChild(
      svgEl('path', {
        d: 'M32.5 30.2 L35.5 31.8 L37.5 30.1',
        fill: 'none',
        stroke: '#e3b25d',
        'stroke-width': 0.9,
      }),
    )
  }

  return svg
}

/**
 * Vintage parlor amber glass tumbler with hand-inked ice cubes & tension meniscus.
 */
export function createWhiskeyGlassProp(tension: 0 | 1 | 2 | 3): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 36 40',
    class: `prop-svg prop-glass${tension >= 2 ? ' is-rippling' : ''}`,
    'aria-hidden': 'true',
  })

  // Glass base shadow
  svg.appendChild(
    svgEl('ellipse', {
      cx: 18,
      cy: 36,
      rx: 12,
      ry: 2.8,
      fill: 'rgba(10, 7, 5, 0.45)',
    }),
  )

  // Outer glass walls
  svg.appendChild(
    svgEl('path', {
      d: 'M6 7 L8.5 34 Q18 37.5 27.5 34 L30 7 Z',
      fill: 'rgba(220, 212, 195, 0.16)',
      stroke: '#0d0907',
      'stroke-width': 1.4,
      'stroke-linejoin': 'round',
    }),
  )

  // Amber liquid
  const liquidTopY = tension >= 3 ? 11.5 : 13.5
  const surfaceD =
    tension >= 2
      ? `M7.2 ${liquidTopY} Q12.5 ${liquidTopY - 1.6} 18 ${liquidTopY} Q23.5 ${liquidTopY + 1.5} 28.8 ${liquidTopY}`
      : `M7.2 ${liquidTopY} Q18 ${liquidTopY + 1.4} 28.8 ${liquidTopY}`
  svg.appendChild(
    svgEl('path', {
      d: `${surfaceD} L27.2 32.5 Q18 35.4 8.8 32.5 Z`,
      fill: '#b56e1f',
      stroke: '#0d0907',
      'stroke-width': 1.0,
    }),
  )

  // Deep cel shadow inside liquid
  svg.appendChild(
    svgEl('path', {
      d: `M19 ${liquidTopY + 1} L28.2 ${liquidTopY + 0.5} L27.2 32.5 Q22.5 34.4 18.5 34.5 Z`,
      fill: '#7d4410',
      opacity: 0.72,
    }),
  )

  // Surface tension shimmer line
  svg.appendChild(
    svgEl('path', {
      d: surfaceD,
      fill: 'none',
      stroke: '#f5d48e',
      'stroke-width': 1.2,
    }),
  )

  // Hand-inked ice cube
  svg.appendChild(
    svgEl('rect', {
      x: 11.5,
      y: 17,
      width: 7.5,
      height: 7.5,
      rx: 1.2,
      transform: 'rotate(-11 15 20.5)',
      fill: 'rgba(244, 236, 219, 0.55)',
      stroke: '#0d0907',
      'stroke-width': 1,
    }),
  )

  // Glass rim ellipse & cel highlight streak
  svg.appendChild(
    svgEl('ellipse', {
      cx: 18,
      cy: 7,
      rx: 12,
      ry: 2.3,
      fill: 'none',
      stroke: '#d8c9a8',
      'stroke-width': 1.1,
    }),
  )
  svg.appendChild(
    svgEl('line', {
      x1: 9.2,
      y1: 10,
      x2: 10.6,
      y2: 30,
      stroke: 'rgba(255, 245, 224, 0.55)',
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
    }),
  )

  return svg
}

/**
 * Miniature vintage card fan showing armed vs triggered trap cards.
 */
export function createTrapDeckProp(armed: number, total: number): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 44 40',
    class: 'prop-svg',
    'aria-hidden': 'true',
  })

  const drawCount = Math.max(1, Math.min(4, total))
  const startAngle = -((drawCount - 1) * 9)

  for (let i = 0; i < drawCount; i++) {
    const isArmed = total > 0 && i < armed
    const angle = startAngle + i * 18
    const g = svgEl('g', {
      transform: `translate(22 33) rotate(${angle})`,
    })

    g.appendChild(
      svgEl('rect', {
        x: -8.5,
        y: -26,
        width: 17,
        height: 25,
        rx: 2,
        fill: total === 0 ? '#3a3430' : isArmed ? '#7c1f25' : '#4a433d',
        stroke: '#0d0907',
        'stroke-width': 1.3,
      }),
    )

    if (total > 0) {
      g.appendChild(
        svgEl('rect', {
          x: -6,
          y: -23.5,
          width: 12,
          height: 20,
          rx: 1,
          fill: 'none',
          stroke: isArmed ? '#e3b85d' : '#7b7168',
          'stroke-width': 0.9,
        }),
      )
      g.appendChild(
        svgEl('polygon', {
          points: '0,-18 3.6,-13.5 0,-9 -3.6,-13.5',
          fill: isArmed ? '#e3b85d' : '#6c625a',
        }),
      )
    }

    svg.appendChild(g)
  }

  return svg
}

/**
 * Crisp 1993 OVA cel-inked animated cold sweat drops overlaid on nervous/panic portraits.
 */
export function createSweatOverlaySvg(level: 1 | 2): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 160 120',
    class: `sweat-svg sweat-level-${level}`,
    'aria-hidden': 'true',
  })

  const drops: ReadonlyArray<{ x: number; y: number; s: number; delay: string }> =
    level === 1
      ? [
          { x: 109, y: 26, s: 0.62, delay: '0s' },
        ]
      : [
          { x: 111, y: 25, s: 0.68, delay: '0s' },
          { x: 49, y: 29, s: 0.62, delay: '0.45s' },
          { x: 106, y: 49, s: 0.56, delay: '0.85s' },
        ]

  for (const d of drops) {
    const g = svgEl('g', {
      class: 'cel-sweat-drop',
      style: `animation-delay: ${d.delay}`,
      transform: `translate(${d.x} ${d.y}) scale(${d.s})`,
    })
    g.appendChild(
      svgEl('path', {
        d: 'M0 0 C-3.2 5 -4.2 8.2 -4.2 10.6 A4.2 4.2 0 1 0 4.2 10.6 C4.2 8.2 3.2 5 0 0 Z',
        fill: '#e3f4fa',
        'fill-opacity': 0.85,
        stroke: '#11161d',
        'stroke-width': 1.25,
      }),
    )
    g.appendChild(
      svgEl('path', {
        d: 'M-1.5 9.2 A1.8 1.8 0 0 0 0.5 12.6',
        fill: 'none',
        stroke: '#ffffff',
        'stroke-width': 1.2,
        'stroke-linecap': 'round',
      }),
    )
    svg.appendChild(g)
  }

  return svg
}
