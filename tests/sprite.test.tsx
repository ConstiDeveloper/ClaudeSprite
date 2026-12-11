import { expect, test } from 'claude-code/testing'

const CELL = {
  plugin: 'claudesprite',
  component: 'BesidePrompt',
  requestId: 'beside',
  props: { maxColumns: 20, floatRows: 30, floatColumns: 120, isWorking: false, view: {} },
} as const

const ORANGE = '#D97757'

/** Every color a desktop drawing paints, from its Box backgrounds. */
const colorsOf = async (ui: { findAll: (q: { type: string; in: string }) => Promise<{ props: Record<string, unknown> }[]> }) =>
  new Set((await ui.findAll({ type: 'Box', in: 'sprite' })).map(b => b.props.backgroundColor).filter(Boolean))

test('the sprite stands beside the prompt and draws pixels on desktop and terminal', async ($, on) => {
  on('command.register', () => ({ value: { command: 'claudesprite' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const desk = await $.ui.mount({ ...CELL, surface: 'desktop' })
  const client = await desk.find({ type: 'Client', key: 'sprite' })
  expect(String(client?.props.module)).toMatch(/sprite\.tsx$/)
  await desk.advance(1000)
  expect((await colorsOf(desk)).has(ORANGE)).toBe(true)
  await desk.unmount()

  const term = await $.ui.mount({ ...CELL, surface: 'terminal' })
  await term.advance(500)
  const glyphs = await term.findAll({ type: 'Text', in: 'sprite' })
  expect(glyphs.some(t => /[▀▄]/.test(t.text))).toBe(true)
  await term.unmount()
})

test('real session signals reach the sprite as moods', async ($, on) => {
  on('command.register', () => ({ value: { command: 'claudesprite' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', (_, e) => e)
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const desk = await $.ui.mount({ ...CELL, surface: 'desktop' })
  const signal = async () => (await desk.find({ type: 'Client', key: 'sprite' }))?.props.props as Record<string, unknown>

  expect((await signal()).base).toBe('idle')
  await $.prompt.submit({ text: 'hello' } as never)
  expect((await signal()).base).toBe('thinking')
  expect((await signal()).event).toBe('noticed')

  // Every mood draws without throwing, for a while.
  for (const tool of ['Bash', 'Read', 'Grep', 'Edit', 'WebFetch', 'Agent', 'TodoWrite', 'Mystery']) {
    await $.tool.call({ tool, command: 'ls', file_path: '/x', pattern: 'x', url: 'https://example.com', prompt: 'x' } as never)
    await desk.advance(1200)
  }

  await $.turn.complete({ reason: 'answer' } as never)
  expect((await signal()).event).toBe('celebrate')
  await desk.advance(3000)
  expect((await colorsOf(desk)).has(ORANGE)).toBe(true)
  await desk.unmount()
})

test('a click pets the sprite and is counted', async ($, on) => {
  on('command.register', () => ({ value: { command: 'claudesprite' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const desk = await $.ui.mount({ ...CELL, surface: 'desktop' })
  await desk.advance(3000)
  await desk.pointer({ type: 'down', x: 12, y: 6, button: 'left' })
  await desk.advance(300)
  // Pink blush and hearts show while it is petted.
  expect((await colorsOf(desk)).has('#FF7A9A')).toBe(true)
  await desk.unmount()
})

test('the wardrobe shows every cosmetic, locked or owned, on every surface', async ($, on) => {
  on('command.register', () => ({ value: { command: 'claudesprite' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const surface of ['desktop', 'terminal', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({
      plugin: 'claudesprite',
      component: 'Pane',
      requestId: 'claudesprite-wardrobe',
      surface,
      props: { title: 'ClaudeSprite wardrobe', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
    } as never)
    expect((await ui.find({ type: 'Text', text: /Collection 1 \/ 10/ })) !== undefined).toBe(true)
    expect((await ui.findAll({ type: 'Button' } as never)).length).toBe(10)
    await ui.unmount()
  }
})

test('a tool call over in an instant still shows its activity for a while', async ($, on) => {
  on('command.register', () => ({ value: { command: 'claudesprite' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const desk = await $.ui.mount({ ...CELL, surface: 'desktop' })
  await desk.advance(3000)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  const props = (await desk.find({ type: 'Client', key: 'sprite' }))?.props.props as Record<string, unknown>
  expect(props.base).toBe('idle')
  expect(props.toolAct).toBe('typing')
  // The laptop (light grey) is still out two seconds later.
  await desk.advance(2000)
  expect((await colorsOf(desk)).has('#C9CDD2')).toBe(true)
  await desk.unmount()
})

test('a waiting chest opens into a cosmetic that is worn at once', async ($, on) => {
  on('command.register', () => ({ value: { command: 'claudesprite' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', () => ({ value: undefined }))
  let stored: unknown = { chestsReady: 1, unlocked: ['sprout'], equipped: { head: 'sprout' } }
  on('store.get', (_, e) => ({ value: (e as { key: string }).key === 'claudesprite.progress' ? stored : undefined }))
  on('store.set', (_, e) => {
    const { key, value } = e as { key: string; value: unknown }
    if (key === 'claudesprite.progress') stored = value
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const desk = await $.ui.mount({ ...CELL, surface: 'desktop' })
  const props = async () => (await desk.find({ type: 'Client', key: 'sprite' }))?.props.props as Record<string, unknown>
  expect((await props()).chest).toBe('ready')
  await desk.advance(1000)
  // The chest's gold band is drawn.
  expect((await colorsOf(desk)).has('#E3B341')).toBe(true)

  await desk.post({ openChest: true })
  const opening = await props()
  expect(opening.chest).toBe('opening')
  expect(opening.reward).toBe('shades')
  expect((opening.equipped as Record<string, string>).face).toBe('shades')
  await desk.advance(5000)
  await desk.unmount()
})
