import type { ClientSurface } from 'claude-code'

import { H, TICK, W } from './palette'
import type { Grid, Px } from './palette'
import { createWorld, hover, paint, press, step } from './world'
import type { Signal, World } from './world'

// ClaudeSprite's drawing thread in the Code tab: the shared world (world.ts)
// on a 30 x 18 pixel canvas, two pixels per cell row, on the surface's frame
// clock. A pet or a chest press goes back to the hooks module by `post`.

type Held = { w: World; f: number }

const sameRun = (a: [Px, Px], b: [Px, Px]) => a[0] === b[0] && a[1] === b[1]

/** Runs of equal pixel pairs along one cell row. */
const runsOf = (g: Grid, r: number) => {
  const top = g[r * 2]!
  const bot = g[r * 2 + 1]!
  const runs: Array<{ pair: [Px, Px]; n: number }> = []
  let c = 0
  while (c < W) {
    const pair: [Px, Px] = [top[c] ?? null, bot[c] ?? null]
    let n = 1
    while (c + n < W && sameRun(pair, [top[c + n] ?? null, bot[c + n] ?? null])) n++
    runs.push({ pair, n })
    c += n
  }
  return runs
}

/** Two pixel rows to a cell row: half-height Boxes, gap-free on Desktop. */
const toBoxes = (g: Grid, el: ClientSurface['elements']) => {
  const { Box } = el
  const rows = []
  for (let r = 0; r < H / 2; r++) {
    const runs = runsOf(g, r).map(({ pair, n }) =>
      pair[0] === null && pair[1] === null ? (
        <Box width={n} height={1} />
      ) : (
        <Box width={n} height={1} flexDirection="column">
          <Box width={n} height="50%" backgroundColor={pair[0] ?? undefined} />
          <Box width={n} height="50%" backgroundColor={pair[1] ?? undefined} />
        </Box>
      ),
    )
    rows.push(
      <Box flexDirection="row" width={W} height={1}>
        {runs}
      </Box>,
    )
  }
  return (
    <Box flexDirection="column" width={W} height={H / 2}>
      {rows}
    </Box>
  )
}

/** Two pixel rows to a cell row with half-block glyphs, for the terminal. */
const toText = (g: Grid, el: ClientSurface['elements']) => {
  const { Box, Text } = el
  const rows = []
  for (let r = 0; r < H / 2; r++) {
    const runs = runsOf(g, r).map(({ pair: [a, b], n }) =>
      a === null && b === null ? (
        <Text>{' '.repeat(n)}</Text>
      ) : a === null ? (
        <Text color={b ?? undefined}>{'▄'.repeat(n)}</Text>
      ) : (
        <Text color={a} backgroundColor={b ?? undefined}>
          {'▀'.repeat(n)}
        </Text>
      ),
    )
    rows.push(<Text>{runs}</Text>)
  }
  return (
    <Box flexDirection="column" width={W} height={H / 2}>
      {rows}
    </Box>
  )
}

// One world per mounted instance: a remount (hide, then show) starts afresh.
const worlds = new WeakMap<object, World>()

const Sprite = (props: Signal, surface: ClientSurface<Held>) => {
  let held = surface.state
  if (held === undefined) {
    let w = worlds.get(surface)
    if (w === undefined) {
      const world = createWorld(props)
      w = world
      worlds.set(surface, world)
      surface.every(TICK, () => {
        step(world)
        // Rest the drawing a little while nobody is looking.
        if (!surface.isWindowFocused && world.frame % 3 !== 0) return
        surface.setState({ w: world, f: world.frame })
      })
      surface.onPointer(ev => {
        const x = ev.fine?.x ?? ev.x
        const y = (ev.fine?.y ?? ev.y) * 2
        if (ev.type === 'leave') return hover(world, x, undefined)
        hover(world, x, y)
        if (ev.type !== 'down' || (ev.button !== undefined && ev.button !== 'left')) return
        const hit = press(world, x, y)
        if (hit === 'pet') surface.post({ pet: true })
        if (hit === 'chest') surface.post({ openChest: true })
      })
    }
    held = { w, f: 0 }
    surface.setState(held)
  }
  const w = held.w
  w.props = props

  const g = paint(w, surface.isMotionReduced)
  return props.surface === 'terminal' ? toText(g, surface.elements) : toBoxes(g, surface.elements)
}

export default Sprite
