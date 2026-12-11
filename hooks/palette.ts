// ClaudeSprite's canvas basics: sizes, palette and pixel helpers. Shared by
// every part of the mod and by the overlay app.

export type Px = string | null
export type Grid = Px[][]

export const W = 30
export const H = 18
export const GROUND = 18 // feet stand on row 17
export const TICK = 100

export const BODY = '#D97757'
export const BODY_DARK = '#B8603F'
export const INK = '#161412'
export const WHITE = '#FFFFFF'
export const PAPER = '#F4EBD9'
export const LGREY = '#C9CDD2'
export const GREY = '#8E949B'
export const DGREY = '#4A4F57'
export const BLUE = '#6CB6FF'
export const NAVY = '#3E63B8'
export const YELLOW = '#FFD166'
export const GOLD = '#E3B341'
export const GREEN = '#7BD88F'
export const DGREEN = '#3E9E57'
export const PINK = '#FF7A9A'
export const RED = '#E5534B'
export const PURPLE = '#9B6BDF'
export const BROWN = '#8B5A3C'
export const WOOD = '#A8693F'
export const WOOD_DARK = '#6E4127'
export const CONFETTI = [YELLOW, GREEN, BLUE, PINK, WHITE, PURPLE]

export const blank = (w = W, h = H): Grid => Array.from({ length: h }, () => Array<Px>(w).fill(null))

export const px = (g: Grid, x: number, y: number, c: Px) => {
  const xi = Math.round(x)
  const yi = Math.round(y)
  const row = g[yi]
  if (row !== undefined && xi >= 0 && xi < row.length) row[xi] = c
}

export const rect = (g: Grid, x: number, y: number, w: number, h: number, c: Px) => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(g, x + i, y + j, c)
}

/** Stamps a pattern: '1' (or a key of `colors`) paints, '.' leaves. */
export const stamp = (g: Grid, x: number, y: number, rows: readonly string[], c: string, colors: Record<string, string> = {}) => {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i]!
      if (ch === '.' || ch === ' ') continue
      px(g, x + i, y + j, colors[ch] ?? c)
    }
  })
}

export const GLYPHS: Record<string, readonly string[]> = {
  h: ['1..', '1..', '111', '1.1', '1.1'],
  i: ['1', '.', '1', '1', '1'],
  '!': ['1', '1', '1', '.', '1'],
  '?': ['111', '..1', '.11', '...', '.1.'],
}

export const drawGlyphs = (g: Grid, x: number, y: number, text: string, c: string) => {
  let cx = x
  for (const ch of text) {
    const glyph = GLYPHS[ch]
    if (glyph === undefined) continue
    stamp(g, cx, y, glyph, c)
    cx += (glyph[0]?.length ?? 1) + 1
  }
}

export const drawBubble = (g: Grid, x: number, y: number, w: number, h: number) => {
  rect(g, x + 1, y, w - 2, h, DGREY)
  rect(g, x, y + 1, w, h - 2, DGREY)
  rect(g, x + 1, y + 1, w - 2, h - 2, WHITE)
}

/** A grid as a crisp SVG, one rect per run of equal pixels. */
export const toSvg = (g: Grid, scale = 6) => {
  const h = g.length
  const w = g[0]?.length ?? 0
  const rects: string[] = []
  g.forEach((row, y) => {
    let x = 0
    while (x < w) {
      const c = row[x] ?? null
      let n = 1
      while (x + n < w && (row[x + n] ?? null) === c) n++
      if (c !== null) rects.push(`<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`)
      x += n
    }
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges">${rects.join('')}</svg>`
}
