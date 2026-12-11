# Changelog

## 0.2.0

First public release.

- A smaller, crisper ClaudeSprite: redrawn at 17 × 12 pixels.
- Longer, more satisfying task animations: every activity stays on screen for
  at least about 3 seconds, enters with a flourish, loops while the work
  continues and finishes with its own beat (the laptop closes with a check,
  the book claps shut, the lens flashes, and so on).
- Reward chests for every 30 minutes of active coding, with a reveal
  animation. Pauses longer than 2 minutes, idle time and time waiting on you
  don't count.
- Ten unlockable cosmetics, worn on the sprite, with a wardrobe pane
  (`/claudesprite wardrobe`) and `wear`, `open` and `stats` commands.
- The art engine is split into shared modules (`palette.ts`, `look.ts`,
  `world.ts`).

## 0.1.0

- ClaudeSprite stands beside the Claude Code message box and reacts to real
  session signals: prompts, tool calls, errors, permission prompts and the
  end of each turn.
- Idle life, sleep, eye tracking and petting.
- `/claudesprite hide`, `show` and `pets`.
