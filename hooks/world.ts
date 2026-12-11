// ClaudeSprite's little world: what is on screen and why. The signal from the
// hooks module says what Claude is doing; the world makes sure each activity is
// seen (a minimum dwell), enters with a flourish, loops while it lasts and
// finishes with a satisfying beat before the next one starts.

import {
  BLUE,
  BODY,
  BROWN,
  CONFETTI,
  DGREY,
  GOLD,
  GREEN,
  GREY,
  GROUND,
  H,
  INK,
  LGREY,
  NAVY,
  PAPER,
  PINK,
  RED,
  TICK,
  W,
  WHITE,
  YELLOW,
  blank,
  drawBubble,
  drawGlyphs,
  px,
  rect,
  stamp,
} from './palette'
import type { Grid } from './palette'
import { COSMETICS, drawBody, drawChest, drawCosmetic, drawTrophy, pose, topOf } from './look'
import type { CosmeticId, Equipped } from './look'

export type Activity =
  | 'idle'
  | 'thinking'
  | 'typing'
  | 'reading'
  | 'searching'
  | 'editing'
  | 'web'
  | 'delegating'
  | 'planning'
  | 'tinkering'
  | 'waiting'

export const TOOL_ACTIVITIES: readonly Activity[] = [
  'typing',
  'reading',
  'searching',
  'editing',
  'web',
  'delegating',
  'planning',
  'tinkering',
]
export const isTool = (a: string) => (TOOL_ACTIVITIES as readonly string[]).includes(a)

/** What the hooks module hands the sprite: the session's live signal. */
export type Signal = {
  base: Activity
  tool?: string
  /** Bumped for every tool call, so even a call over within a frame shows. */
  toolSeq?: number
  toolAct?: Activity
  waitingFor?: string
  event?: string
  eventSeq: number
  equipped?: Equipped
  /** 'ready' while a chest waits to be opened, 'opening' while it reveals. */
  chest?: 'none' | 'ready' | 'opening'
  chestSeq?: number
  reward?: CosmeticId | 'trophy'
  surface?: string
  isWorking?: boolean
}

type Particle = {
  kind: 'heart' | 'z' | 'Z' | 'bit' | 'spark' | 'confetti' | 'note' | 'steam' | 'puff'
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  color: string
}

type IdleAct = 'none' | 'lookaround' | 'hop' | 'stretch' | 'coffee' | 'walk' | 'juggle' | 'whistle' | 'wiggle' | 'chesttap'
type LocalEvent = 'pet' | 'love' | 'woken'

export type World = {
  props: Signal
  t: number
  bx: number
  targetBx: number
  stepAt: number
  legPhase: number
  /** The activity on screen, which lags the signal so each one is seen. */
  shown: Activity
  shownSince: number
  /** The activity whose finishing flourish plays, before `shown` changes. */
  exitFrom: Activity | undefined
  exitStart: number
  toolSeq: number
  pendingTool: Activity | undefined
  pendingAt: number
  eventSeq: number
  event: string | undefined
  eventStart: number
  deferred: { event: string; at: number } | undefined
  local: LocalEvent | undefined
  localStart: number
  idleAct: IdleAct
  idleStart: number
  idleEnd: number
  nextIdleAt: number
  lastActive: number
  blinkUntil: number
  nextBlink: number
  pointer: { x: number; y: number } | undefined
  pointerUntil: number
  particles: Particle[]
  pets: number[]
  chestSeq: number
  chestStart: number
  once: string[]
  frame: number
}

const HOME = 4
const CHEST_X = 21
/** The least time a tool activity stays on screen. */
export const MIN_DWELL = 3000
/** How long an activity's finishing flourish plays. */
export const EXIT_MS = 1000
/** How long an activity's entrance plays. */
const ENTER_MS = 450
/** How long the chest reveal plays. */
export const REVEAL_MS = 4400
const EVENT_MS: Record<string, number> = {
  greet: 2600,
  noticed: 900,
  celebrate: 2600,
  oops: 1800,
  interrupted: 1500,
  unlock: 2800,
}
const LOCAL_MS: Record<LocalEvent, number> = { pet: 1300, love: 2000, woken: 900 }
const IDLE_MS: Record<IdleAct, number> = {
  none: 0,
  lookaround: 2600,
  hop: 900,
  stretch: 2200,
  coffee: 4200,
  walk: 6000,
  juggle: 3600,
  whistle: 3600,
  wiggle: 1600,
  chesttap: 2400,
}
const SLEEPY_AFTER = 150_000
const SLEEP_AFTER = 240_000

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!
const hourNow = () => {
  try {
    return new Date().getHours()
  } catch {
    return 12
  }
}
const isNight = () => {
  const h = hourNow()
  return h >= 22 || h < 6
}

const spawn = (w: World, kind: Particle['kind'], x: number, y: number, vx: number, vy: number, life: number, color: string) => {
  if (w.particles.length < 48) w.particles.push({ kind, x, y, vx, vy, age: 0, life, color })
}

/** Runs `fn` once per key in this world (an entrance's puff of smoke). */
const once = (w: World, key: string, fn: () => void) => {
  if (w.once.includes(key)) return
  w.once = [...w.once.slice(-30), key]
  fn()
}

const puff = (w: World, x0: number, x1: number, y: number) => {
  for (let i = 0; i < 5; i++) spawn(w, 'puff', rand(x0, x1), y + rand(-2, 1), rand(-0.3, 0.3), -0.1, 600, LGREY)
}

const homeFor = (a: Activity, bx: number) => {
  if (a === 'delegating') return 10
  if (a === 'idle') return bx
  return Math.min(Math.max(bx, 1), HOME)
}

export const isRevealing = (w: World) => w.props.chest === 'opening' && w.t - w.chestStart < REVEAL_MS

export const isSleeping = (w: World) =>
  w.shown === 'idle' &&
  w.event === undefined &&
  !isRevealing(w) &&
  w.t - w.lastActive > (isNight() ? SLEEP_AFTER / 2 : SLEEP_AFTER)

const wake = (w: World) => {
  w.lastActive = w.t
  w.idleAct = 'none'
  w.nextIdleAt = w.t + rand(4000, 9000)
}

export const createWorld = (props: Signal): World => ({
  props,
  t: 0,
  bx: HOME,
  targetBx: HOME,
  stepAt: 0,
  legPhase: 0,
  shown: props.base === 'waiting' ? 'waiting' : 'idle',
  shownSince: 0,
  exitFrom: undefined,
  exitStart: 0,
  toolSeq: props.toolSeq ?? 0,
  pendingTool: undefined,
  pendingAt: 0,
  eventSeq: props.eventSeq,
  event: 'greet',
  eventStart: 0,
  deferred: undefined,
  local: undefined,
  localStart: 0,
  idleAct: 'none',
  idleStart: 0,
  idleEnd: 0,
  nextIdleAt: 7000,
  lastActive: 0,
  blinkUntil: 0,
  nextBlink: 1500,
  pointer: undefined,
  pointerUntil: 0,
  particles: [],
  pets: [],
  chestSeq: props.chestSeq ?? 0,
  // A chest already opening when the sprite appears shows its prize at once.
  chestStart: -1e9,
  once: [],
  frame: 0,
})

/** The activity the signal asks for now. */
const desiredOf = (w: World): Activity => {
  const p = w.props
  if (p.base === 'waiting') return 'waiting'
  if (isTool(p.base)) return p.base
  if (w.pendingTool !== undefined && w.t - w.pendingAt < MIN_DWELL * 2) return w.pendingTool
  return p.base === 'thinking' || p.isWorking === true ? 'thinking' : 'idle'
}

const startEvent = (w: World, event: string) => {
  w.event = event
  w.eventStart = w.t
  wake(w)
  if (event === 'celebrate' || event === 'unlock') {
    for (let i = 0; i < 14; i++)
      spawn(w, 'confetti', w.bx + rand(-2, 18), rand(0, 4), rand(-0.4, 0.4), rand(0.1, 0.5), rand(1400, 2400), pick(CONFETTI))
  }
}

const show = (w: World, a: Activity) => {
  if (a !== w.shown) {
    w.shown = a
    w.targetBx = homeFor(a, w.bx)
  }
  w.shownSince = w.t
  if (w.pendingTool === a) w.pendingTool = undefined
}

/** Moves the world on by one tick. */
export const step = (w: World) => {
  w.t += TICK
  const p = w.props

  // A tool call, however short, queues its activity.
  if ((p.toolSeq ?? 0) !== w.toolSeq) {
    w.toolSeq = p.toolSeq ?? 0
    if (p.toolAct !== undefined && isTool(p.toolAct)) {
      w.pendingTool = p.toolAct
      w.pendingAt = w.t
    }
  }

  // Which activity is on screen: each tool activity stays at least MIN_DWELL,
  // then plays its finishing flourish before the next one enters.
  const desired = desiredOf(w)
  if (w.exitFrom !== undefined) {
    if (w.t - w.exitStart >= EXIT_MS) {
      w.exitFrom = undefined
      show(w, desiredOf(w))
    }
  } else if (desired !== w.shown) {
    const wasAsleep = isSleeping(w)
    const held = isTool(w.shown) && w.t - w.shownSince < MIN_DWELL && desired !== 'waiting'
    if (!held) {
      if (isTool(w.shown) && desired !== 'waiting') {
        w.exitFrom = w.shown
        w.exitStart = w.t
      } else {
        show(w, desired)
      }
      wake(w)
      if (wasAsleep && desired !== 'idle') {
        w.local = 'woken'
        w.localStart = w.t
      }
    }
  } else if (isTool(w.shown) && w.pendingTool === w.shown) {
    // The same activity again: it keeps looping, its dwell renewed.
    w.pendingTool = undefined
    w.shownSince = Math.max(w.shownSince, w.t - ENTER_MS)
  }

  // One-shot reactions. Expressions show at once; the big ones wait until the
  // activity on screen has finished, so they never cut a task short.
  if (p.eventSeq !== w.eventSeq) {
    w.eventSeq = p.eventSeq
    const ev = p.event
    if (ev === 'celebrate' || ev === 'greet' || ev === 'unlock') w.deferred = { event: ev, at: w.t }
    else if (ev !== undefined) startEvent(w, ev)
  }
  if (w.deferred !== undefined) {
    const calm = !isTool(w.shown) && w.exitFrom === undefined && w.pendingTool === undefined
    if (calm || w.t - w.deferred.at > 8000) {
      startEvent(w, w.deferred.event)
      w.deferred = undefined
    }
  }
  if (w.event !== undefined && w.t - w.eventStart > (EVENT_MS[w.event] ?? 1500)) w.event = undefined
  if (w.event === 'celebrate' && (w.t - w.eventStart) % 300 === 0)
    spawn(w, 'spark', w.bx + pick([-1, 1, 16, 18]), rand(4, 11), 0, -0.05, 500, pick([YELLOW, WHITE]))
  if (w.local !== undefined && w.t - w.localStart > LOCAL_MS[w.local]) w.local = undefined

  // The chest reveal.
  if ((p.chestSeq ?? 0) !== w.chestSeq) {
    w.chestSeq = p.chestSeq ?? 0
    if (p.chest === 'opening') {
      w.chestStart = w.t
      wake(w)
      w.targetBx = Math.min(w.bx, 3)
    }
  }
  const revealing = isRevealing(w)
  if (revealing) {
    const e = w.t - w.chestStart
    const cx = CHEST_X + 4
    if (e > 1100 && e < 2800 && e % 200 === 0)
      spawn(w, 'spark', cx + rand(-4, 4), GROUND - 9 + rand(-3, 2), rand(-0.2, 0.2), -0.25, 600, pick([YELLOW, WHITE, GOLD]))
    if (e === 3000) {
      for (let i = 0; i < 18; i++)
        spawn(w, 'confetti', rand(0, W), rand(0, 4), rand(-0.4, 0.4), rand(0.1, 0.5), rand(1400, 2400), pick(CONFETTI))
      puff(w, cx - 4, cx + 4, GROUND - 3)
    }
  }

  // Idle life.
  const idle = w.shown === 'idle' && w.event === undefined && w.exitFrom === undefined && !revealing
  if (!idle) {
    w.idleAct = 'none'
  } else if (w.idleAct !== 'none' && w.t >= w.idleEnd) {
    w.idleAct = 'none'
    w.nextIdleAt = w.t + rand(6000, 16000)
  } else if (w.idleAct === 'none' && w.t >= w.nextIdleAt && w.t - w.lastActive < SLEEPY_AFTER && w.local === undefined) {
    const acts: IdleAct[] = ['lookaround', 'hop', 'stretch', 'coffee', 'walk', 'walk', 'juggle', 'whistle', 'wiggle']
    const h = hourNow()
    if (h >= 6 && h < 11) acts.push('coffee', 'coffee')
    if (p.chest === 'ready') acts.push('chesttap', 'chesttap', 'chesttap')
    w.idleAct = pick(acts)
    w.idleStart = w.t
    w.idleEnd = w.t + IDLE_MS[w.idleAct]
    if (w.idleAct === 'walk') {
      const max = p.chest === 'ready' ? 3 : 6
      let target = Math.round(rand(0, max))
      if (Math.abs(target - w.bx) < 2) target = w.bx < 2 ? max : 0
      w.targetBx = target
    }
    if (w.idleAct === 'chesttap') w.targetBx = 3
  }
  if (p.chest === 'ready' && w.targetBx > 3 && w.shown !== 'delegating') w.targetBx = 3

  // Walking.
  if (w.bx !== w.targetBx && w.t >= w.stepAt && w.event === undefined) {
    w.bx += Math.sign(w.targetBx - w.bx)
    w.legPhase = 1 - w.legPhase
    w.stepAt = w.t + 200
  }

  // Blinking.
  if (w.t >= w.nextBlink) {
    w.blinkUntil = w.t + 150
    w.nextBlink = w.t + (Math.random() < 0.2 ? 300 : rand(2200, 6000))
  }

  // Ambient particles.
  const top = GROUND - 12
  const since = w.t - w.shownSince
  if (isSleeping(w) && w.t % 1500 === 0) spawn(w, w.t % 3000 === 0 ? 'Z' : 'z', w.bx + 14, top - 2, 0.12, -0.1, 3000, WHITE)
  if (w.exitFrom === undefined && w.event === undefined) {
    if (w.shown === 'typing' && w.t % 300 === 0 && since > ENTER_MS)
      spawn(w, 'bit', w.bx + rand(4, 12), top + 4, rand(-0.1, 0.1), -0.35, 1000, pick([GREEN, WHITE, BLUE]))
    if (w.shown === 'editing' && since % 800 === 400 && since > ENTER_MS)
      for (let i = 0; i < 3; i++)
        spawn(w, 'spark', w.bx + 20 + rand(-1, 2), GROUND - 4 + rand(-1, 0), rand(-0.4, 0.4), rand(-0.5, -0.1), 400, YELLOW)
    if (p.equipped?.head === 'headphones' && isTool(w.shown) && w.t % 1100 === 0)
      spawn(w, 'note', w.bx + 15, top, 0.2, -0.2, 1800, pick([WHITE, YELLOW, BLUE]))
  }
  if (w.exitFrom !== undefined && w.t - w.exitStart === 500)
    for (const sx of [-2, 18])
      spawn(w, 'spark', w.bx + sx, top + rand(0, 3), sx < 0 ? -0.2 : 0.2, -0.2, 500, pick([YELLOW, WHITE]))
  if (idle && w.idleAct === 'whistle' && w.t % 700 === 0) spawn(w, 'note', w.bx + 11, top + 3, 0.25, -0.22, 2000, pick([WHITE, YELLOW, BLUE]))
  if (idle && w.idleAct === 'coffee' && w.t % 400 === 0) spawn(w, 'steam', w.bx + 18 + rand(0, 2), top + 3, rand(-0.1, 0.1), -0.2, 1200, LGREY)

  for (const q of w.particles) {
    q.age += TICK
    q.x += q.vx
    q.y += q.vy
    if (q.kind === 'confetti') q.vy = Math.min(q.vy + 0.03, 0.6)
    if (q.kind === 'heart' || q.kind === 'steam' || q.kind === 'z' || q.kind === 'Z') q.x += Math.sin(q.age / 250) * 0.15
  }
  w.particles = w.particles.filter(q => q.age < q.life && q.y > -5 && q.y < H + 2)
  w.frame += 1
}

/** A press at canvas pixel (x, y): a pet, the chest, or nothing. */
export const press = (w: World, x: number, y: number): 'pet' | 'chest' | 'none' => {
  if (w.props.chest === 'ready' && x >= CHEST_X - 1 && x <= CHEST_X + 9 && y >= GROUND - 9) {
    wake(w)
    return 'chest'
  }
  const onBody = x >= w.bx - 1 && x <= w.bx + 18 && y >= GROUND - 16
  if (!onBody) return 'none'
  const wasAsleep = isSleeping(w)
  wake(w)
  w.pets = [...w.pets.filter(at => w.t - at < 3000), w.t]
  if (wasAsleep) {
    w.local = 'woken'
  } else if (w.pets.length >= 5) {
    w.local = 'love'
    w.pets = []
    for (let i = 0; i < 6; i++)
      spawn(w, 'heart', w.bx + rand(0, 16), GROUND - 12 + rand(-2, 2), rand(-0.25, 0.25), rand(-0.45, -0.2), 1800, pick([PINK, RED, PINK]))
  } else {
    w.local = 'pet'
    spawn(w, 'heart', w.bx + rand(5, 11), GROUND - 14, rand(-0.15, 0.15), -0.3, 1500, PINK)
  }
  w.localStart = w.t
  return 'pet'
}

/** Where the pointer is, in canvas pixels, for the eyes to follow. */
export const hover = (w: World, x: number, y: number | undefined) => {
  if (y === undefined) {
    w.pointerUntil = 0
    return
  }
  w.pointer = { x, y }
  w.pointerUntil = w.t + 1500
}

const hopAt = (elapsed: number, ms: number, height: number, count = 1) => {
  const per = ms / count
  if (elapsed >= ms) return 0
  const t = (elapsed % per) / per
  return Math.round(4 * height * t * (1 - t))
}

const CHECK = ['....1', '...1.', '1.1..', '.1...']
const GEAR = [
  ['..1..', '.111.', '11.11', '.111.', '..1..'],
  ['1...1', '.111.', '.1.1.', '.111.', '1...1'],
]
const MINI = ['.BBBBBBB.', 'BBKBBBKBB', '.BBBBBBB.', '.B.B.B.B.']
const HEART = ['1.1', '111', '.1.']
const Z_BIG = ['1111', '..1.', '.1..', '1111']
const Z_SMALL = ['111', '.1.', '111']
const NOTE = ['..11', '..1.', '111.', '11..']
const SPARK = ['.1.', '111', '.1.']
const BANG = ['11', '11', '11', '..', '11']

/** Draws one frame of the world. */
export const paint = (w: World, isMotionReduced = false): Grid => {
  const g = blank()
  const t = w.t
  const p = pose(w.bx)
  const props = w.props
  const shown = w.exitFrom ?? w.shown
  const exiting = w.exitFrom !== undefined
  const exitT = t - w.exitStart
  const since = t - w.shownSince
  const enter = exiting ? 0 : Math.max(0, 1 - since / ENTER_MS)
  const behind: Array<() => void> = []
  const front: Array<() => void> = []
  const eq = props.equipped ?? {}

  // Breathing.
  const breath = shown === 'idle' ? 900 : 550
  if (Math.floor(t / breath) % 2 === 1) p.legH = 2

  // Walking legs.
  if (w.bx !== w.targetBx) {
    p.legH = 3
    p.legLift = w.legPhase === 0 ? [1, 0, 1, 0] : [0, 1, 0, 1]
  }

  // Following the pointer.
  if (w.pointer !== undefined && t < w.pointerUntil) {
    const cx = w.bx + 8
    p.look = w.pointer.x < cx - 3 ? -1 : w.pointer.x > cx + 3 ? 1 : 0
    p.lookY = w.pointer.y < topOf(p) + 2 ? -1 : 0
  }

  // A small anticipation squash as each activity enters.
  if (enter > 0.5 && isTool(shown)) p.legH = 2

  const sleeping = isSleeping(w)
  if (shown === 'idle') {
    const idleFor = t - w.lastActive
    if (sleeping) {
      p.eyes = 'closed'
      p.legH = Math.floor(t / 1400) % 2 === 1 ? 2 : 3
      p.cap = true
      p.look = 0
      p.lookY = 0
    } else if (idleFor > SLEEPY_AFTER) {
      p.eyes = Math.floor(t / 2500) % 3 === 0 ? 'closed' : 'open'
      p.lookY = 1
      if (t % 9000 < 1400) {
        p.mouth = 'yawn'
        p.eyes = 'closed'
        p.armL = -2
        p.armR = -2
      }
    }
    const e = t - w.idleStart
    switch (w.idleAct) {
      case 'lookaround':
        p.look = e < 900 ? -1 : e < 1800 ? 1 : 0
        break
      case 'hop':
        p.hop = hopAt(e, 900, 3)
        p.legH = 3
        p.eyes = 'happy'
        break
      case 'stretch':
        p.legH = e > 300 && e < 1900 ? 4 : 3
        p.armL = p.armR = e > 300 && e < 1900 ? -4 : 0
        p.eyes = 'closed'
        p.mouth = e > 500 && e < 1600 ? 'o' : 'none'
        break
      case 'coffee': {
        const sip = e > 1400 && e < 2600
        front.push(() => {
          const top = topOf(p)
          const mx = sip ? w.bx + 11 : w.bx + 17
          const my = sip ? top + 4 : top + 5
          rect(g, mx, my, 3, 3, WHITE)
          rect(g, mx, my, 3, 1, BROWN)
          px(g, mx + 3, my + 1, WHITE)
        })
        p.armR = 1
        if (sip) {
          p.eyes = 'closed'
          p.blush = true
        }
        break
      }
      case 'juggle': {
        const phase = (e % 1200) / 1200
        const bx = w.bx + 2 + phase * 13
        const by = topOf(p) + 2 - Math.round(4 * 5 * phase * (1 - phase))
        front.push(() => rect(g, bx, by, 2, 2, Math.floor(e / 1200) % 2 ? BLUE : PINK))
        p.look = phase < 0.5 ? -1 : 1
        p.lookY = -1
        p.armL = phase < 0.15 ? -2 : 0
        p.armR = phase > 0.85 ? -2 : 0
        break
      }
      case 'whistle':
        p.eyes = 'closed'
        p.mouth = 'o'
        p.look = 0
        break
      case 'wiggle':
        p.armL = Math.floor(e / 200) % 2 ? -2 : 0
        p.armR = Math.floor(e / 200) % 2 ? 0 : -2
        p.eyes = 'happy'
        break
      case 'chesttap':
        p.look = 1
        p.armR = Math.floor(e / 300) % 2 ? -2 : 0
        p.eyes = e > 1200 ? 'happy' : 'open'
        break
    }
    if (props.chest === 'ready' && w.idleAct === 'none' && !sleeping && Math.floor(t / 3000) % 3 === 0) p.look = 1
  } else if (shown === 'thinking') {
    const glance = since % 4000 > 3300
    p.eyes = glance ? 'open' : 'up'
    p.look = glance ? 0 : 1
    p.armL = since % 2000 < 1000 ? -1 : 0
    behind.push(() => {
      const bx = w.bx + 16
      px(g, bx, 6, WHITE)
      px(g, bx + 1, 5, WHITE)
      drawBubble(g, bx + 2, 1, 7, 4)
      const dots = Math.floor(since / 400) % 4
      for (let i = 0; i < dots; i++) px(g, bx + 3 + i * 2, 2, DGREY)
    })
  } else if (shown === 'typing') {
    // The laptop rises in, keys clatter, then a last Enter, a check, and the
    // lid folds shut.
    p.eyes = 'down'
    p.look = Math.floor(since / 1600) % 2 ? 1 : 0
    const tap = Math.floor(since / 150) % 2
    p.armL = tap ? 4 : 3
    p.armR = tap ? 3 : 4
    let lid = 1
    if (exiting) {
      p.armL = p.armR = exitT < 300 ? 4 : 3
      p.eyes = exitT < 300 ? 'down' : 'happy'
      p.mouth = exitT > 300 ? 'smile' : 'none'
      lid = exitT < 500 ? 1 : Math.max(0, 1 - (exitT - 500) / 400)
    }
    const rise = Math.round(enter * 6)
    front.push(() => {
      const top = topOf(p)
      const lidH = Math.round(5 * lid)
      if (lidH > 0) {
        rect(g, w.bx + 4, top + 10 - lidH + rise, 9, lidH, LGREY)
        rect(g, w.bx + 4, top + 10 - lidH + rise, 9, 1, GREY)
        if (lidH >= 4) stamp(g, w.bx + 7, top + 6 + rise, ['.1.', '111', '.1.'], BODY)
      }
      rect(g, w.bx + 2, top + 10 + rise, 13, 1, DGREY)
      if (exiting && exitT > 200 && exitT < 900) stamp(g, w.bx + 6, Math.max(0, top - 5), CHECK, GREEN)
    })
  } else if (shown === 'reading') {
    // The book opens as it enters, pages flip, then it claps shut in a puff.
    p.eyes = 'down'
    p.look = Math.floor(since / 700) % 3 - 1
    p.armL = p.armR = 2
    let open = 1 - enter
    if (exiting) {
      open = Math.max(0, 1 - exitT / 400)
      p.eyes = exitT > 400 ? 'happy' : 'down'
      p.mouth = exitT > 400 ? 'smile' : 'none'
      if (exitT > 400) once(w, `clap-${w.exitStart}`, () => puff(w, w.bx + 5, w.bx + 11, topOf(p) + 9))
    }
    front.push(() => {
      const top = topOf(p)
      const half = Math.max(1, Math.round(5 * open))
      const cx = w.bx + 8
      rect(g, cx - half - 1, top + 10, half * 2 + 3, 1, NAVY)
      rect(g, cx - half, top + 6, half * 2 + 1, 4, PAPER)
      rect(g, cx, top + 6, 1, 4, LGREY)
      if (half >= 3) {
        for (const ly of [7, 9]) {
          rect(g, cx - half + 1, top + ly, half - 2, 1, GREY)
          rect(g, cx + 2, top + ly, half - 2, 1, GREY)
        }
      }
      const flip = since % 3500
      if (!exiting && open === 1 && flip < 500) rect(g, cx + 5 - Math.floor((flip / 500) * 10), top + 5, 1, 5, WHITE)
    })
  } else if (shown === 'searching') {
    // The lens swings in and sweeps; at the end it flashes: found it!
    const sway = exiting ? 0 : Math.round(Math.sin(since / 500) * 3)
    p.look = sway < -1 ? -1 : 1
    p.armR = -2
    const swing = Math.round(enter * 6)
    if (exiting) {
      p.eyes = exitT > 200 ? 'wide' : 'open'
      p.mouth = exitT > 200 ? 'o' : 'none'
    }
    front.push(() => {
      const top = topOf(p)
      const lx = w.bx + 14 + sway
      const ly = top + swing
      const lens = exiting && Math.floor(exitT / 150) % 2 === 0 ? WHITE : BLUE
      stamp(g, lx, ly, ['.GGG.', 'GBBBG', 'GBWBG', 'GBBBG', '.GGG.'], GREY, { G: DGREY, B: lens, W: WHITE })
      px(g, lx + 4, ly + 5, BROWN)
      px(g, lx + 5, ly + 6, BROWN)
      if (exiting && exitT > 200) stamp(g, lx + 6, Math.max(0, ly - 3), BANG, YELLOW)
    })
  } else if (shown === 'editing') {
    // The brick slides in, the hammer rings; a last big hit, a shine, a check.
    const cycle = since % 800
    let down = cycle >= 400 && enter === 0
    p.armR = down ? 2 : -3
    p.eyes = down ? 'closed' : 'open'
    p.look = 1
    if (exiting) {
      down = exitT > 250
      p.armR = down ? 2 : -3
      p.eyes = exitT > 450 ? 'happy' : 'closed'
      p.mouth = exitT > 450 ? 'grin' : 'none'
    }
    const slide = Math.round(enter * 8)
    front.push(() => {
      const top = topOf(p)
      const brickX = w.bx + 19 + slide
      stamp(g, brickX, GROUND - 4, ['RRRR', 'RMRR', 'MMMM', 'RRMR'], RED, { M: '#C9A27E', R: '#B5523B' })
      if (exiting && exitT > 400) {
        rect(g, brickX + Math.min(3, Math.floor((exitT - 400) / 80)), GROUND - 4, 1, 4, WHITE)
        if (exitT > 550) stamp(g, brickX, GROUND - 9, CHECK, GREEN)
      }
      if (down) {
        rect(g, w.bx + 16, top + 7, 3, 1, BROWN)
        rect(g, w.bx + 19, GROUND - 7, 3, 3, DGREY)
      } else {
        rect(g, w.bx + 17, top + 1, 1, 3, BROWN)
        rect(g, w.bx + 16, top - 2, 3, 3, DGREY)
      }
    })
  } else if (shown === 'web') {
    // An antenna grows out of the head and pings; a green ping when done.
    p.eyes = 'up'
    p.look = 0
    const grow = Math.round((1 - enter) * 3)
    if (exiting) {
      p.eyes = exitT > 300 ? 'happy' : 'up'
      p.mouth = exitT > 300 ? 'smile' : 'none'
    }
    front.push(() => {
      const top = topOf(p)
      const ax = w.bx + 8
      rect(g, ax, top - grow, 1, grow, DGREY)
      if (grow < 3) return
      const on = Math.floor(since / 300) % 2 === 0
      rect(g, ax - 1, top - 4, 3, 1, exiting ? GREEN : on ? RED : YELLOW)
      const wave = exiting ? 2 : Math.floor(since / 300) % 3
      const c = exiting ? GREEN : BLUE
      if (wave >= 1) {
        rect(g, ax - 3, top - 5, 1, 2, c)
        rect(g, ax + 3, top - 5, 1, 2, c)
      }
      if (wave >= 2) {
        rect(g, ax - 5, top - 6, 1, 3, c)
        rect(g, ax + 5, top - 6, 1, 3, c)
      }
    })
  } else if (shown === 'delegating') {
    // A mini buddy pops in, they bounce in turn, it waves bye and poofs.
    const beat = Math.floor(since / 400) % 2
    p.hop = beat === 0 ? 1 : 0
    p.look = -1
    p.eyes = 'happy'
    behind.push(() => {
      if (enter > 0.6) {
        once(w, `in-${w.shownSince}`, () => puff(w, 0, 8, GROUND - 3))
        return
      }
      if (exiting && exitT > 600) {
        once(w, `out-${w.exitStart}`, () => puff(w, 0, 8, GROUND - 3))
        return
      }
      const my = GROUND - 4 - (beat === 1 ? 1 : 0)
      const blink = since % 2600 < 150
      stamp(g, 0, my, MINI, BODY, { B: BODY, K: blink ? BODY : INK })
      if (exiting) rect(g, 0, my - 2 - (Math.floor(exitT / 150) % 2), 1, 2, BODY)
    })
  } else if (shown === 'planning') {
    // A clipboard rises; boxes tick one by one; the last tick, then tucked.
    p.eyes = 'down'
    p.armL = p.armR = 2
    const rise = Math.round(enter * 6)
    if (exiting) {
      p.eyes = exitT > 300 ? 'happy' : 'down'
      p.mouth = exitT > 300 ? 'smile' : 'none'
    }
    front.push(() => {
      const top = topOf(p)
      const cx = w.bx + 4
      rect(g, cx, top + 3 + rise, 9, 8, BROWN)
      rect(g, cx + 1, top + 4 + rise, 7, 7, PAPER)
      rect(g, cx + 3, top + 3 + rise, 3, 1, LGREY)
      const done = exiting ? 3 : Math.floor(since / 900) % 4
      ;[5, 7, 9].forEach((ly, i) => {
        px(g, cx + 2, top + ly + rise, i < done ? GREEN : GREY)
        rect(g, cx + 4, top + ly + rise, 3, 1, GREY)
      })
    })
  } else if (shown === 'tinkering') {
    // A gear turns; it clicks into place and glows green.
    p.look = 1
    p.armR = Math.floor(since / 250) % 2 ? -1 : 0
    const turning = !exiting || exitT < 300
    front.push(() => {
      const top = topOf(p)
      stamp(g, w.bx + 18, top + 3, GEAR[turning ? Math.floor(since / 250) % 2 : 0]!, exiting && exitT > 300 ? GREEN : GREY)
    })
    if (exiting && exitT > 300) {
      p.eyes = 'happy'
      p.mouth = 'smile'
    }
  } else if (shown === 'waiting') {
    const isPermission = props.waitingFor === 'permission prompt'
    p.eyes = 'wide'
    p.look = 0
    p.lookY = 0
    p.armL = Math.floor(since / 250) % 2 ? -4 : -2
    p.hop = since % 1500 < 300 ? 1 : 0
    behind.push(() => {
      const bx = w.bx + 17
      drawBubble(g, bx, 0, 7, 7)
      drawGlyphs(g, bx + (isPermission ? 3 : 2), 1, isPermission ? '!' : '?', isPermission ? RED : NAVY)
      px(g, bx - 1, 7, DGREY)
    })
  }

  // One-shot reactions.
  const ev = w.event
  const e = t - w.eventStart
  if (ev === 'greet') {
    p.eyes = 'happy'
    p.mouth = 'smile'
    p.blush = true
    p.armL = Math.floor(e / 250) % 2 ? -4 : -2
    behind.push(() => {
      const bx = w.bx + 17
      drawBubble(g, bx, 0, 9, 7)
      drawGlyphs(g, bx + 2, 1, 'hi', '#B8603F')
      px(g, bx - 1, 7, DGREY)
    })
  } else if (ev === 'noticed') {
    p.eyes = 'wide'
    p.hop = hopAt(e, 450, 2)
    front.push(() => stamp(g, w.bx + 18, 0, BANG, YELLOW))
  } else if (ev === 'celebrate' || ev === 'unlock') {
    p.hop = hopAt(e, 1800, 3, 2)
    p.legH = 3
    p.armL = p.armR = -4
    p.eyes = 'happy'
    p.mouth = ev === 'unlock' ? 'grin' : 'smile'
    p.blush = true
  } else if (ev === 'oops') {
    p.eyes = e < 700 ? 'x' : 'open'
    p.lookY = e < 700 ? 0 : 1
    p.mouth = 'wavy'
    front.push(() => {
      const top = topOf(p)
      stamp(g, w.bx + 15, top + Math.min(4, Math.floor(e / 300)), ['.1', '11', '11'], BLUE)
    })
  } else if (ev === 'interrupted') {
    p.eyes = 'wide'
    p.mouth = 'o'
    p.hop = hopAt(e, 400, 2)
    front.push(() => stamp(g, w.bx + 18, 0, BANG, RED))
  }

  // Petting.
  if (w.local === 'pet') {
    p.eyes = 'happy'
    p.blush = true
    p.mouth = 'smile'
    p.legH = 2
  } else if (w.local === 'love') {
    p.eyes = 'happy'
    p.blush = true
    p.mouth = 'smile'
    p.hop = hopAt(t - w.localStart, 1400, 3, 2)
    p.armL = p.armR = -4
  } else if (w.local === 'woken') {
    p.eyes = 'wide'
    p.cap = false
    p.mouth = 'o'
  }

  // The chest: waiting with a bounce and a glint, or revealing its prize.
  const chestE = t - w.chestStart
  const revealing = isRevealing(w)
  let shownEq = eq
  if (revealing && props.reward !== undefined && props.reward !== 'trophy' && chestE < 3000) {
    const slot = COSMETICS.find(c => c.id === props.reward)?.slot ?? 'head'
    shownEq = { ...eq, [slot]: undefined }
  }
  const propsAtRight = shown === 'editing' || shown === 'tinkering' || shown === 'searching' || w.idleAct === 'coffee'
  if (props.chest === 'ready' && !revealing && !propsAtRight) {
    const bounce = t % 3000 < 300 ? 1 : 0
    const glint = Math.floor(t / 120) % 25
    behind.push(() => drawChest(g, CHEST_X, GROUND - 7 - bounce, false, glint))
  } else if (revealing) {
    p.look = 1
    p.eyes = chestE < 1100 ? 'wide' : 'happy'
    p.mouth = chestE < 1100 ? 'o' : 'grin'
    if (chestE > 3000) {
      p.hop = hopAt(chestE - 3000, 1000, 3)
      p.armL = p.armR = -4
      p.blush = true
    }
    behind.push(() => {
      if (chestE < 3000) {
        const shake = chestE > 300 && chestE < 1000 ? (Math.floor(chestE / 80) % 2 ? 1 : -1) : 0
        const isOpen = chestE > 1100
        if (isOpen) {
          const len = Math.min(10, Math.floor((chestE - 1100) / 80))
          for (let i = 0; i < len; i++) {
            px(g, CHEST_X + 1 - Math.floor(i / 3), GROUND - 8 - i, i % 2 ? YELLOW : WHITE)
            px(g, CHEST_X + 4, GROUND - 8 - i, i % 2 ? WHITE : YELLOW)
            px(g, CHEST_X + 6 + Math.floor(i / 3), GROUND - 8 - i, i % 2 ? YELLOW : WHITE)
          }
        }
        drawChest(g, CHEST_X + shake, GROUND - 7, isOpen, -1)
      }
      if (chestE > 1300 && chestE < 3000 && props.reward !== undefined) {
        const rise = Math.min(8, Math.floor((chestE - 1300) / 90))
        const y = GROUND - 6 - rise
        if (props.reward === 'trophy') drawTrophy(g, CHEST_X + 1, y - 2)
        else drawCosmetic(g, props.reward, CHEST_X - 4, y + 2, t)
      }
    })
  }

  // Blink over everything that keeps eyes open.
  if (t < w.blinkUntil && (p.eyes === 'open' || p.eyes === 'down' || p.eyes === 'up')) p.eyes = 'closed'

  if (isMotionReduced) {
    p.hop = 0
    p.legH = 3
    p.legLift = [0, 0, 0, 0]
  }

  for (const f of behind) f()
  drawBody(g, p, shownEq, t)
  for (const f of front) f()

  if (!isMotionReduced) {
    for (const q of w.particles) {
      const c = q.age > q.life * 0.7 && q.kind !== 'spark' && q.kind !== 'confetti' ? GREY : q.color
      switch (q.kind) {
        case 'heart':
          stamp(g, q.x, q.y, HEART, c)
          break
        case 'z':
          stamp(g, q.x, q.y, Z_SMALL, c)
          break
        case 'Z':
          stamp(g, q.x, q.y, Z_BIG, c)
          break
        case 'note':
          stamp(g, q.x, q.y, NOTE, c)
          break
        case 'spark':
          stamp(g, q.x - 1, q.y - 1, SPARK, c)
          break
        case 'puff':
          rect(g, q.x, q.y, 2, 2, c)
          break
        default:
          px(g, q.x, q.y, c)
      }
    }
  }
  return g
}
