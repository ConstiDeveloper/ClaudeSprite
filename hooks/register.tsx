import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SpriteBase, SpriteChest, SpriteCosmetic, SpriteEvent, SpriteProgress, SpriteSignal } from '../types'
import { CHEST_ORDER, COSMETICS, portrait, slotOf } from './look'
import { toSvg } from './palette'
import { REVEAL_MS } from './world'

// ClaudeSprite: an unofficial pixel-art companion. This hooks module turns real
// session signals (prompt submitted, tool calls, errors, permission waits, the
// turn's end) into a signal the sprite animates, counts active coding time
// toward reward chests and keeps the cosmetics collection.

const signal = atom(
  { plugin: 'claudesprite', key: 'signal' } as const,
  { base: 'idle', toolSeq: 0, eventSeq: 0 } as SpriteSignal,
  { shape: 'signal-2' },
)
const FRESH: SpriteProgress = {
  activeMs: 0,
  totalMs: 0,
  chestsReady: 0,
  chestsOpened: 0,
  trophies: 0,
  turns: 0,
  unlocked: ['sprout'],
  equipped: { head: 'sprout' },
}
const progress = atom({ plugin: 'claudesprite', key: 'progress' } as const, FRESH, { shape: 'progress-1' })
const chest = atom({ plugin: 'claudesprite', key: 'chest' } as const, { state: 'none', seq: 0 } as SpriteChest, {
  shape: 'chest-1',
})
const isHidden = atom({ plugin: 'claudesprite', key: 'isHidden' } as const, false)

const SPRITE_COLUMNS = 30
const SPRITE_ROWS = 9
const WARDROBE = 'claudesprite-wardrobe'
const PETS_KEY = 'claudesprite.pets'
const PROGRESS_KEY = 'claudesprite.progress'
const PET_MILESTONES = [10, 50, 100, 250, 500, 1000]

/** Thirty minutes of active coding earn a chest. */
const CHEST_MS = 30 * 60 * 1000
/** A gap between activity signals longer than this is a pause, not coding. */
const GAP_MAX = 2 * 60 * 1000
const HEARTBEAT_MS = 30 * 1000

/** Which activity a tool call looks like, by the tool's name. */
const activityOf = (tool: string): SpriteBase => {
  const t = tool.toLowerCase()
  if (t === 'askuserquestion') return 'waiting'
  if (t === 'bash' || t === 'powershell' || t.includes('terminal') || t.includes('execute')) return 'typing'
  if (t === 'read' || t === 'notebookread' || t.includes('read_') || t.includes('get_page_text')) return 'reading'
  if (t === 'grep' || t === 'glob' || t.includes('search') || t.includes('find') || t.includes('query')) return 'searching'
  if (t === 'edit' || t === 'write' || t === 'multiedit' || t === 'notebookedit' || t.includes('edit') || t.includes('write') || t.includes('publish')) return 'editing'
  if (t.includes('fetch') || t.includes('web') || t.includes('browser') || t.includes('navigate') || t.includes('http')) return 'web'
  if (t === 'agent' || t === 'task' || t.includes('session') || t.includes('sendmessage')) return 'delegating'
  if (t.includes('todo') || t.includes('plan') || t.includes('task')) return 'planning'
  return 'tinkering'
}

/** The object without its undefined fields: a drawing's props hold none. */
const defined = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

// Module variables start over on a reload, which is what they should do.
const running = new Map<string, SpriteBase>()
let isBusy = false
let isWaiting = false
/** When activity was last seen while counting; undefined while paused. */
let lastMark: number | undefined

// ------------------------------------------------------------------ signal --

async function setBase($: EngineInterface, base: SpriteBase, extra: Partial<SpriteSignal> = {}) {
  await update($, signal, (s): SpriteSignal => ({ ...s, base, tool: undefined, waitingFor: undefined, ...extra }))
}

async function react($: EngineInterface, event: SpriteEvent) {
  await update($, signal, (s): SpriteSignal => ({ ...s, event, eventSeq: s.eventSeq + 1 }))
}

/** Back to whatever is still running, else thinking or idle. */
async function settle($: EngineInterface) {
  const last = [...running.values()].pop()
  await setBase($, last ?? (isBusy ? 'thinking' : 'idle'))
}

// ---------------------------------------------------------------- progress --

async function loadProgress($: EngineInterface) {
  const stored = (await $.store.get(PROGRESS_KEY)) as Partial<SpriteProgress> | undefined
  const p: SpriteProgress = { ...FRESH, ...(stored ?? {}) }
  if (!p.unlocked.includes('sprout')) p.unlocked = ['sprout', ...p.unlocked]
  await update($, progress, () => p)
  return p
}

/** Changes progress in the store (shared by every session) and the session. */
async function changeProgress($: EngineInterface, fn: (p: SpriteProgress) => SpriteProgress) {
  const stored = (await $.store.get(PROGRESS_KEY)) as Partial<SpriteProgress> | undefined
  const next = fn({ ...FRESH, ...(stored ?? (await read($, progress))) })
  await $.store.set(PROGRESS_KEY, next)
  await update($, progress, () => next)
  return next
}

/** Counts the time since the last activity signal as coding, if it was short. */
async function markActive($: EngineInterface) {
  const now = await $.clock.now()
  const gap = lastMark === undefined ? 0 : now - lastMark
  lastMark = now
  if (gap <= 0 || gap > GAP_MAX) return
  const before = await read($, progress)
  const p = await changeProgress($, q => {
    const activeMs = q.activeMs + gap
    const earned = Math.floor(activeMs / CHEST_MS)
    return { ...q, activeMs: activeMs - earned * CHEST_MS, totalMs: q.totalMs + gap, chestsReady: q.chestsReady + earned }
  })
  if (p.chestsReady > before.chestsReady) {
    await showChest($)
    await react($, 'noticed')
    $.ui.toast('ClaudeSprite found a reward chest for 30 minutes of coding! Click the chest, or run /claudesprite open.')
  }
}

/** Stops counting: idle, waiting on the person, or the turn is over. */
async function pause($: EngineInterface) {
  await markActive($)
  lastMark = undefined
}

async function heartbeat($: EngineInterface) {
  if (isBusy && !isWaiting) await markActive($)
}

async function showChest($: EngineInterface) {
  const p = await read($, progress)
  const c = await read($, chest)
  if (c.state === 'opening') return
  await update($, chest, (s): SpriteChest => ({ ...s, state: p.chestsReady > 0 ? 'ready' : 'none' }))
}

/** Opens a waiting chest: the next cosmetic, worn at once, or a trophy. */
async function openChest($: EngineInterface): Promise<string> {
  const c = await read($, chest)
  if (c.state === 'opening') return 'The chest is already opening.'
  const before = await read($, progress)
  if (before.chestsReady < 1) {
    const left = Math.ceil((CHEST_MS - before.activeMs) / 60000)
    return `No chest yet: about ${left} more minutes of active coding.`
  }
  const prize: SpriteCosmetic | undefined = CHEST_ORDER.find(id => !before.unlocked.includes(id))
  await changeProgress($, q => ({
    ...q,
    chestsReady: Math.max(0, q.chestsReady - 1),
    chestsOpened: q.chestsOpened + 1,
    trophies: prize === undefined ? q.trophies + 1 : q.trophies,
    unlocked: prize === undefined || q.unlocked.includes(prize) ? q.unlocked : [...q.unlocked, prize],
    equipped: prize === undefined ? q.equipped : { ...q.equipped, [slotOf(prize)]: prize },
  }))
  await update($, chest, (s): SpriteChest => ({ state: 'opening', seq: s.seq + 1, reward: prize ?? 'trophy' }))
  $.clock.after(REVEAL_MS + 200, () => showChest($))
  const name = prize === undefined ? 'a golden trophy' : (COSMETICS.find(x => x.id === prize)?.name ?? prize)
  return prize === undefined
    ? `The chest held ${name}: every cosmetic is already yours!`
    : `The chest held the ${name}! ClaudeSprite is wearing it now. /claudesprite wardrobe to change.`
}

/** Unlocks a cosmetic earned by a milestone, and puts it on. */
async function unlock($: EngineInterface, id: SpriteCosmetic) {
  const p = await read($, progress)
  if (p.unlocked.includes(id)) return
  await changeProgress($, q =>
    q.unlocked.includes(id) ? q : { ...q, unlocked: [...q.unlocked, id], equipped: { ...q.equipped, [slotOf(id)]: id } },
  )
  await react($, 'unlock')
  $.ui.toast(`ClaudeSprite unlocked the ${COSMETICS.find(c => c.id === id)?.name ?? id}! /claudesprite wardrobe`)
}

/** Wears (or takes off) a cosmetic the person owns. */
async function wear($: EngineInterface, id: SpriteCosmetic | 'none'): Promise<string> {
  if (id === 'none') {
    await changeProgress($, q => ({ ...q, equipped: {} }))
    return 'ClaudeSprite took everything off.'
  }
  const p = await read($, progress)
  const item = COSMETICS.find(c => c.id === id)
  if (item === undefined) return `No cosmetic called "${id}".`
  if (!p.unlocked.includes(id)) return `The ${item.name} is still locked: ${item.how}.`
  const isWorn = p.equipped[item.slot] === id
  await changeProgress($, q => ({ ...q, equipped: { ...q.equipped, [item.slot]: isWorn ? undefined : id } }))
  return isWorn ? `Took off the ${item.name}.` : `ClaudeSprite is wearing the ${item.name}.`
}

// ------------------------------------------------------------------- hooks --

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'claudesprite',
      description: 'ClaudeSprite: wardrobe | wear <item> | open | stats | hide | show | pets',
      argumentHint: '[wardrobe|wear <item>|open|stats|hide|show|pets]',
    })
    const p = await loadProgress($).catch(() => FRESH)
    await update($, chest, (): SpriteChest => ({ state: p.chestsReady > 0 ? 'ready' : 'none', seq: 0 }))
    await update($, signal, (s): SpriteSignal => ({ ...s, base: 'idle', event: 'greet', eventSeq: s.eventSeq + 1 }))
    $.clock.every(HEARTBEAT_MS, () => heartbeat($))

    return next(e)
  })

  on('command.run', { command: 'claudesprite' }, async ($, e) => {
    const [verb = '', ...rest] = e.args.trim().toLowerCase().split(/\s+/)
    if (verb === 'hide') {
      await update($, isHidden, () => true)
      return { text: 'ClaudeSprite is taking a break. `/claudesprite show` brings it back.' }
    }
    if (verb === 'pets') {
      const pets = (await $.store.get(PETS_KEY)) as number | undefined
      return { text: `ClaudeSprite has been petted ${pets ?? 0} times. Click it to pet it!` }
    }
    if (verb === 'open') return { text: await openChest($) }
    if (verb === 'wear') {
      const id = rest.join(' ')
      const match = COSMETICS.find(c => c.id === id || c.name.toLowerCase() === id)
      return { text: await wear($, id === 'none' || id === '' ? 'none' : (match?.id ?? (id as SpriteCosmetic))) }
    }
    if (verb === 'stats') {
      const p = await read($, progress)
      const pets = ((await $.store.get(PETS_KEY)) as number | undefined) ?? 0
      const min = Math.floor(p.activeMs / 60000)
      return {
        text: [
          `Next chest: ${min} / 30 minutes of active coding${p.chestsReady > 0 ? ` (${p.chestsReady} chest${p.chestsReady > 1 ? 's' : ''} waiting: /claudesprite open)` : ''}.`,
          `Coded together: ${Math.round(p.totalMs / 60000)} min · chests opened: ${p.chestsOpened} · trophies: ${p.trophies}`,
          `Turns finished: ${p.turns} · pets: ${pets} · cosmetics: ${p.unlocked.length} / ${COSMETICS.length}`,
        ].join('\n'),
      }
    }
    if (verb === 'wardrobe' || verb === 'closet') {
      const opened = await $.ui.open({ id: WARDROBE, title: 'ClaudeSprite wardrobe' })
      if (opened.isPlaced) return { text: 'Opened the ClaudeSprite wardrobe.' }
      const p = await read($, progress)
      return {
        text: COSMETICS.map(c =>
          `${p.unlocked.includes(c.id) ? (Object.values(p.equipped).includes(c.id) ? '[worn]  ' : '[owned] ') : '[locked]'} ${c.name} (${c.id}): ${c.how}`,
        ).join('\n'),
      }
    }
    await update($, isHidden, () => false)
    await react($, 'greet')
    return {
      text: 'ClaudeSprite is here. Click it to pet it. Try `/claudesprite wardrobe`, `stats`, `open`, `hide`.',
    }
  })

  on('prompt.submit', async ($, e, next) => {
    isBusy = true
    isWaiting = false
    await markActive($).catch(() => undefined)
    await update($, signal, (s): SpriteSignal => ({ ...s, base: 'thinking', event: 'noticed', eventSeq: s.eventSeq + 1 }))

    return next(e)
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const tool = String(e.tool)
    const base = activityOf(tool)
    running.set(e.tool_use_id, base)
    await update($, signal, (s): SpriteSignal => ({
      ...s,
      base,
      tool,
      waitingFor: undefined,
      toolSeq: s.toolSeq + 1,
      toolAct: base,
    }))
    await markActive($).catch(() => undefined)
    try {
      const ran = await next(e)
      if (ran.deny === undefined && ran.isError === true) await react($, 'oops')
      return ran
    } finally {
      running.delete(e.tool_use_id)
      await settle($).catch(() => undefined)
      await markActive($).catch(() => undefined)
    }
  }).catch(($, e, next) => next(e))

  on('session.state', async ($, e, next) => {
    if (e.status === 'waiting') {
      isWaiting = true
      await pause($).catch(() => undefined)
      await setBase($, 'waiting', { waitingFor: e.waitingFor })
    } else if (e.status === 'busy') {
      isBusy = true
      isWaiting = false
      await markActive($).catch(() => undefined)
      const s = await read($, signal)
      if (s.base === 'idle' || s.base === 'waiting') await settle($)
    } else {
      isBusy = false
      isWaiting = false
      running.clear()
      await pause($).catch(() => undefined)
      await settle($)
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    isBusy = false
    running.clear()
    await pause($).catch(() => undefined)
    const event: SpriteEvent = e.reason === 'answer' ? 'celebrate' : e.reason === 'aborted' ? 'interrupted' : 'oops'
    await update($, signal, (s): SpriteSignal => ({
      ...s,
      base: 'idle',
      tool: undefined,
      waitingFor: undefined,
      event,
      eventSeq: s.eventSeq + 1,
    }))
    if (e.reason === 'answer') {
      const p = await changeProgress($, q => ({ ...q, turns: q.turns + 1 }))
      if (p.turns >= 20) await unlock($, 'party')
    }

    return next(e)
  })

  // The sprite posts a pet or a press on the chest.
  on('ui.message', async ($, e, next) => {
    const data = e.data as { pet?: boolean; openChest?: boolean } | null
    if (data?.pet === true) {
      const pets = (((await $.store.get(PETS_KEY)) as number | undefined) ?? 0) + 1
      await $.store.set(PETS_KEY, pets)
      if (PET_MILESTONES.includes(pets)) $.ui.toast(`ClaudeSprite: ${pets} pets! ♥`)
      if (pets >= 25) await unlock($, 'bow')
    }
    if (data?.openChest === true) $.ui.toast(await openChest($))

    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'terminal') return next(e)
    if (await read($, isHidden)) return next(e)
    if (e.props.floatColumns < SPRITE_COLUMNS || e.props.floatRows < 2) return next(e)
    const { Box, Client } = $.ui.resolve(e)
    const s = await read($, signal)
    const p = await read($, progress)
    const c = await read($, chest)
    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={0}>
          <Client
            key="sprite"
            module="./sprite.tsx"
            width={SPRITE_COLUMNS}
            height={SPRITE_ROWS}
            props={defined({
              ...s,
              equipped: defined(p.equipped),
              chest: c.state,
              chestSeq: c.seq,
              reward: c.reward,
              surface: e.surface,
              isWorking: e.props.isWorking,
            })}
          />
        </Box>
      </Box>
    )
  })

  // The wardrobe: every cosmetic as a card, worn or locked; press to wear.
  on('ui.render', { component: 'Pane', requestId: WARDROBE }, async ($, e) => {
    const p = await read($, progress)
    const ui = $.ui.resolve(e)
    const { Box, Text, Button, Progress } = ui
    const minutes = Math.floor(p.activeMs / 60000)
    const header = (
      <Box flexDirection="column" gap={1}>
        <Text weight="semibold">
          Collection {p.unlocked.length} / {COSMETICS.length}
          {p.trophies > 0 ? `  ·  ${p.trophies} trophies` : ''}
        </Text>
        <Progress
          label={p.chestsReady > 0 ? 'A chest is waiting: click it, or /claudesprite open' : 'Next coding chest'}
          value={p.chestsReady > 0 ? 1 : p.activeMs / CHEST_MS}
          valueText={p.chestsReady > 0 ? 'ready!' : `${minutes} / 30 min`}
        />
        <Text dimColor>Press an item you own to wear it; press it again to take it off.</Text>
      </Box>
    )
    const cards = COSMETICS.map(c => {
      const owned = p.unlocked.includes(c.id)
      const worn = p.equipped[c.slot] === c.id
      const caption = !owned ? `Locked: ${c.how}` : worn ? 'Wearing' : `Owned · ${c.rarity}`
      const press = async () => $.ui.toast(owned ? await wear($, c.id) : `Still locked: ${c.how}.`)
      if (e.surface === 'desktop' && 'Svg' in ui) {
        const { Svg } = ui
        return (
          <Button key={c.id} label={`${c.name}: ${caption}`} plain onPress={press}>
            <Box flexDirection="column" alignItems="center" width={16}>
              <Svg source={toSvg(portrait(c.id, !owned), 4)} alt={owned ? c.name : `Locked ${c.name}`} width={76} height={80} />
              <Text weight={worn ? 'bold' : 'regular'}>{owned ? c.name : '???'}</Text>
              <Text dimColor size="caption">
                {caption}
              </Text>
            </Box>
          </Button>
        )
      }
      return (
        <Button key={c.id} label={`${worn ? '★' : owned ? '·' : '?'} ${owned ? c.name : '???'} (${caption})`} onPress={press} />
      )
    })

    return (
      <Box flexDirection="column" gap={1}>
        {header}
        <Box flexDirection="row" flexWrap="wrap" gap={1}>
          {cards}
        </Box>
      </Box>
    )
  })
}
