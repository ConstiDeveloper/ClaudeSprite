// ClaudeSprite's look: the character (a 3/4-scale take on the reference, 17 x 12
// pixels), its cosmetics, the reward chest and the wardrobe portraits.

import {
  BLUE,
  BODY,
  BODY_DARK,
  DGREEN,
  DGREY,
  GLYPHS,
  GOLD,
  GREEN,
  GROUND,
  INK,
  NAVY,
  PINK,
  RED,
  WHITE,
  WOOD,
  WOOD_DARK,
  YELLOW,
  blank,
  px,
  rect,
  stamp,
} from './palette'
import type { Grid } from './palette'

// --------------------------------------------------------------- cosmetics --

export type Slot = 'head' | 'face'
export type CosmeticId =
  | 'sprout'
  | 'bow'
  | 'party'
  | 'shades'
  | 'headphones'
  | 'flower'
  | 'halo'
  | 'propeller'
  | 'wizard'
  | 'crown'

export type Cosmetic = {
  id: CosmeticId
  name: string
  slot: Slot
  /** How it is earned, in a few words. */
  how: string
  rarity: 'starter' | 'common' | 'rare' | 'legendary'
}

export const COSMETICS: readonly Cosmetic[] = [
  { id: 'sprout', name: 'Sprout', slot: 'head', how: 'A welcome gift', rarity: 'starter' },
  { id: 'bow', name: 'Ribbon Bow', slot: 'head', how: 'Pet ClaudeSprite 25 times', rarity: 'common' },
  { id: 'party', name: 'Party Hat', slot: 'head', how: 'Finish 20 turns', rarity: 'common' },
  { id: 'shades', name: 'Pixel Shades', slot: 'face', how: 'Coding chest', rarity: 'common' },
  { id: 'headphones', name: 'Headphones', slot: 'head', how: 'Coding chest', rarity: 'common' },
  { id: 'flower', name: 'Blossom', slot: 'head', how: 'Coding chest', rarity: 'common' },
  { id: 'propeller', name: 'Propeller Cap', slot: 'head', how: 'Coding chest', rarity: 'rare' },
  { id: 'halo', name: 'Halo', slot: 'head', how: 'Coding chest', rarity: 'rare' },
  { id: 'wizard', name: 'Wizard Hat', slot: 'head', how: 'Coding chest', rarity: 'rare' },
  { id: 'crown', name: 'Crown', slot: 'head', how: 'The last coding chest', rarity: 'legendary' },
]

/** The order chests hand out their prizes: commons first, the crown last. */
export const CHEST_ORDER: readonly CosmeticId[] = ['shades', 'headphones', 'flower', 'propeller', 'halo', 'wizard', 'crown']

export type Equipped = { head?: CosmeticId; face?: CosmeticId }

export const slotOf = (id: CosmeticId): 'head' | 'face' => COSMETICS.find(c => c.id === id)?.slot ?? 'head'

/** Draws a cosmetic on a body whose top-left is (bx, y). */
export const drawCosmetic = (g: Grid, id: CosmeticId, bx: number, y: number, t: number) => {
  switch (id) {
    case 'sprout': {
      const sway = Math.floor(t / 600) % 2
      stamp(g, bx + 6 + sway, y - 3, ['LL.LL', '.LSL.'], GREEN, { L: GREEN, S: DGREEN })
      rect(g, bx + 8, y - 1, 1, 1, DGREEN)
      break
    }
    case 'bow':
      stamp(g, bx + 10, y - 2, ['RR.RR', 'RRWRR', 'R...R'], RED, { R: RED, W: PINK })
      break
    case 'party':
      stamp(g, bx + 5, y - 6, ['...WW...', '...PP...', '..PYYP..', '..BPPB..', '.PYYYYP.', 'PPPPPPPP'], PINK, {
        W: WHITE,
        P: PINK,
        Y: YELLOW,
        B: BLUE,
      })
      break
    case 'shades':
      rect(g, bx + 3, y + 3, 4, 2, INK)
      rect(g, bx + 10, y + 3, 4, 2, INK)
      rect(g, bx + 7, y + 3, 3, 1, INK)
      px(g, bx + 4, y + 3, WHITE)
      px(g, bx + 11, y + 3, WHITE)
      break
    case 'headphones':
      rect(g, bx + 4, y - 2, 9, 1, DGREY)
      rect(g, bx + 2, y - 1, 2, 1, DGREY)
      rect(g, bx + 13, y - 1, 2, 1, DGREY)
      rect(g, bx + 1, y, 2, 3, RED)
      rect(g, bx + 14, y, 2, 3, RED)
      break
    case 'flower':
      stamp(g, bx + 2, y - 3, ['.P.', 'PYP', '.P.', '.G.'], PINK, { P: PINK, Y: YELLOW, G: GREEN })
      break
    case 'halo': {
      const bob = Math.floor(t / 700) % 2
      stamp(g, bx + 5, y - 5 - bob, ['.YYYYYY.', 'Y......Y', '.YYYYYY.'], YELLOW)
      break
    }
    case 'propeller': {
      const blades = [['RRR.BBB'], ['..RRB..'], ['.BBRRR.']][Math.floor(t / 120) % 3]!
      stamp(g, bx + 5, y - 4, blades, RED, { R: RED, B: BLUE })
      rect(g, bx + 8, y - 3, 1, 1, DGREY)
      stamp(g, bx + 4, y - 2, ['..RYYB...', 'RRRYYBBBB'], RED, { R: RED, Y: YELLOW, B: BLUE })
      break
    }
    case 'wizard':
      stamp(
        g,
        bx + 4,
        y - 6,
        ['......N..', '.....NN..', '....NNN..', '...NYNN..', '...NNNN..', '..NNNNNN.', 'NNNNNNNNN'],
        NAVY,
        { N: NAVY, Y: YELLOW },
      )
      break
    case 'crown': {
      const glint = Math.floor(t / 400) % 10
      stamp(g, bx + 5, y - 3, ['Y.Y.Y.Y', 'YYYYYYY', 'YRYBYRY'], GOLD, { Y: GOLD, R: RED, B: BLUE })
      if (glint < 7) px(g, bx + 5 + glint, y - 2, WHITE)
      break
    }
  }
}

// -------------------------------------------------------------------- body --

export type Eyes = 'open' | 'closed' | 'happy' | 'wide' | 'x' | 'down' | 'up'
export type Mouth = 'none' | 'smile' | 'o' | 'wavy' | 'yawn' | 'grin'

export type Pose = {
  bx: number
  hop: number
  legH: number // 2 squashed, 3 normal, 4 stretched
  armL: number
  armR: number
  eyes: Eyes
  look: number
  lookY: number
  mouth: Mouth
  blush: boolean
  legLift: [number, number, number, number]
  cap: boolean
}

export const pose = (bx: number): Pose => ({
  bx,
  hop: 0,
  legH: 3,
  armL: 0,
  armR: 0,
  eyes: 'open',
  look: 0,
  lookY: 0,
  mouth: 'none',
  blush: false,
  legLift: [0, 0, 0, 0],
  cap: false,
})

/** The body's top row for a pose: 9 rows of body over the legs. */
export const topOf = (p: Pose, ground = GROUND) => ground - p.legH - 9 - p.hop

const drawEye = (g: Grid, x: number, y: number, p: Pose, mirror: boolean) => {
  const ex = x + p.look
  const ey = y + p.lookY
  switch (p.eyes) {
    case 'open':
      rect(g, ex, ey, 2, 2, INK)
      break
    case 'down':
      rect(g, ex, y + 1, 2, 2, INK)
      break
    case 'up':
      rect(g, ex, y - 1, 2, 2, INK)
      break
    case 'closed':
      rect(g, x, y + 1, 2, 1, INK)
      break
    case 'wide':
      rect(g, ex, ey - 1, 2, 3, INK)
      px(g, ex + (mirror ? 0 : 1), ey - 1, WHITE)
      break
    case 'happy':
      px(g, x - 1, y + 1, INK)
      rect(g, x, y, 2, 1, INK)
      px(g, x + 2, y + 1, INK)
      break
    case 'x':
      stamp(g, x - (mirror ? 0 : 1), y - 1, ['1.1', '.1.', '1.1'], INK)
      break
  }
}

export const drawBody = (g: Grid, p: Pose, equipped: Equipped = {}, t = 0, ground = GROUND) => {
  const x = p.bx
  const y = topOf(p, ground)
  const feet = ground - p.hop
  ;[2, 5, 10, 13].forEach((lx, i) => rect(g, x + lx, y + 9, 2, feet - (y + 9) - (p.legLift[i] ?? 0), BODY))
  rect(g, x + 2, y, 13, 9, BODY)
  rect(g, x + 2, y + 8, 13, 1, BODY_DARK)
  rect(g, x, y + 3 + p.armL, 2, 3, BODY)
  rect(g, x + 15, y + 3 + p.armR, 2, 3, BODY)
  drawEye(g, x + 4, y + 3, p, false)
  drawEye(g, x + 11, y + 3, p, true)
  if (p.blush) {
    rect(g, x + 3, y + 5, 2, 1, PINK)
    rect(g, x + 12, y + 5, 2, 1, PINK)
  }
  switch (p.mouth) {
    case 'smile':
      px(g, x + 7, y + 6, INK)
      px(g, x + 10, y + 6, INK)
      rect(g, x + 8, y + 7, 2, 1, INK)
      break
    case 'grin':
      rect(g, x + 7, y + 6, 4, 1, INK)
      rect(g, x + 8, y + 7, 2, 1, RED)
      break
    case 'o':
      rect(g, x + 8, y + 6, 2, 2, INK)
      break
    case 'yawn':
      rect(g, x + 7, y + 5, 4, 3, INK)
      rect(g, x + 8, y + 7, 2, 1, RED)
      break
    case 'wavy':
      ;[0, 1, 0, 1, 0, 1].forEach((d, i) => px(g, x + 6 + i, y + 7 - d, INK))
      break
  }
  if (p.cap) {
    rect(g, x + 3, y - 1, 11, 1, NAVY)
    rect(g, x + 6, y - 2, 8, 1, NAVY)
    rect(g, x + 10, y - 3, 5, 1, NAVY)
    rect(g, x + 15, y - 3, 2, 2, WHITE)
    ;[4, 8, 11].forEach(i => px(g, x + i, y - (i > 9 ? 2 : 1), WHITE))
  } else if (equipped.head !== undefined) {
    drawCosmetic(g, equipped.head, x, y, t)
  }
  if (equipped.face !== undefined && p.eyes !== 'closed' && p.eyes !== 'happy') drawCosmetic(g, equipped.face, x, y, t)
}

// ------------------------------------------------------------------- chest --

/** The reward chest, 8 x 7; `isOpen` flips the lid back over a glow. */
export const drawChest = (g: Grid, x: number, y: number, isOpen: boolean, glint: number) => {
  stamp(g, x, y + 3, ['GBBBBBBG', 'BBBYYBBB', 'BBBBBBBB', 'GBBBBBBG'], WOOD_DARK, { G: GOLD, B: WOOD_DARK, Y: YELLOW })
  rect(g, x + 1, y + 5, 2, 1, WOOD)
  rect(g, x + 5, y + 5, 2, 1, WOOD)
  if (!isOpen) {
    stamp(g, x, y, ['.LLLLLL.', 'LLLLLLLL', 'GGGYYGGG'], WOOD, { L: WOOD, G: GOLD, Y: YELLOW })
    if (glint >= 0 && glint < 8) px(g, x + glint, y + 2, WHITE)
  } else {
    stamp(g, x, y - 2, ['.LLLLLL.', 'LLLLLLLL', 'GGGGGGGG'], WOOD, { L: WOOD_DARK, G: GOLD })
    rect(g, x + 1, y + 1, 6, 2, YELLOW)
    rect(g, x + 2, y + 2, 4, 1, WHITE)
  }
}

/** The trophy a chest gives once every cosmetic is collected. */
export const drawTrophy = (g: Grid, x: number, y: number) =>
  stamp(g, x, y, ['YYYYYY', '.YYYY.', '..YY..', '..YY..', '.GGGG.'], GOLD, { Y: GOLD, G: WOOD })

// --------------------------------------------------------------- portraits --

/** A still portrait for the wardrobe: the character wearing one cosmetic. */
export const portrait = (id: CosmeticId | undefined, isLocked = false): Grid => {
  const g = blank(19, 20)
  const p = pose(1)
  p.mouth = isLocked ? 'none' : 'smile'
  p.eyes = isLocked ? 'open' : 'happy'
  const eq: Equipped = id === undefined ? {} : slotOf(id) === 'face' ? { face: id } : { head: id }
  if (id === 'shades') p.eyes = 'open'
  drawBody(g, p, eq, 0, 20)
  if (isLocked) {
    for (const row of g) for (let i = 0; i < row.length; i++) if (row[i] !== null) row[i] = '#3A3D42'
    stamp(g, 8, 11, GLYPHS['?']!, '#8E949B')
  }
  return g
}
