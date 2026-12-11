/** What Claude is busy with right now: the sprite's ongoing activity. */
export type SpriteBase =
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

/** A short reaction the sprite plays once. */
export type SpriteEvent = 'greet' | 'noticed' | 'celebrate' | 'oops' | 'interrupted' | 'unlock'

export type SpriteCosmetic =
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

export type SpriteSignal = {
  base: SpriteBase
  tool?: string
  /** Bumped for every tool call, with the activity it looks like. */
  toolSeq: number
  toolAct?: SpriteBase
  waitingFor?: string
  event?: SpriteEvent
  /** Bumped for every one-shot reaction so the sprite replays it. */
  eventSeq: number
}

/** What ClaudeSprite has earned, kept across sessions in `$.store`. */
export type SpriteProgress = {
  /** Active coding time toward the next chest, in milliseconds. */
  activeMs: number
  /** All active coding time ever counted. */
  totalMs: number
  chestsReady: number
  chestsOpened: number
  trophies: number
  turns: number
  unlocked: SpriteCosmetic[]
  equipped: { head?: SpriteCosmetic; face?: SpriteCosmetic }
}

/** The chest on screen in this session. */
export type SpriteChest = {
  state: 'none' | 'ready' | 'opening'
  seq: number
  reward?: SpriteCosmetic | 'trophy'
}

declare module 'claude-code' {
  interface PluginState {
    claudesprite: {
      signal: Shaped<SpriteSignal>
      progress: Shaped<SpriteProgress>
      chest: Shaped<SpriteChest>
      isHidden: boolean
    }
  }
}
