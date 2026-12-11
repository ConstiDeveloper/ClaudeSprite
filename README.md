# ClaudeSprite

![ClaudeSprite's moods: idle, thinking, typing, reading, searching, building, a reward chest and cosmetics](moods.png)

ClaudeSprite is a small pixel-art companion that stands on the top edge of the
Claude Code message box and reacts to what Claude is actually doing: it types
while Claude runs commands, reads while it reads files, hammers while it edits,
waves at you when a permission prompt needs you, and celebrates when a turn is
done. It earns reward chests for time spent coding and collects cosmetics.

> **Unofficial.** ClaudeSprite is a fan-made Claude Code mod. It is not made,
> endorsed or supported by Anthropic.

## Requirements

- Claude Code with support for mods (plugins with a hooks module). Tested on
  Claude Code 2.1.341.
- Where it shows: the **Code tab of the Claude desktop app**, and the Claude
  Code terminal in its fullscreen layout. It needs a little room (30 columns)
  beside the message box; in a narrower window it stays hidden.
- It does not appear in the Claude desktop app's regular Chat tab: mods only
  run in Claude Code.

## Installation

In Claude Code, run:

```
/plugin marketplace add ConstiDeveloper/ClaudeSprite
/plugin install claudesprite@claudesprite
```

Or from a terminal:

```
claude plugin marketplace add ConstiDeveloper/ClaudeSprite
claude plugin install claudesprite@claudesprite
```

Then start a new session, or run `/reload-plugins` in an open one.
ClaudeSprite greets you with a "hi" beside the message box.

To install from a downloaded release instead, unzip the release asset and run
`claude plugin marketplace add <path to the unzipped folder>` followed by the
install line above.

## Updating

```
/plugin marketplace update claudesprite
/plugin update claudesprite@claudesprite
```

Then run `/reload-plugins`, or start a new session. Your chests, cosmetics and
pet count are kept.

## Removal

```
/plugin uninstall claudesprite@claudesprite
/plugin marketplace remove claudesprite
```

ClaudeSprite keeps its progress (coding time, chests, cosmetics, pets) in
Claude Code's own plugin storage on your computer. Nothing is sent anywhere.

## What it does

Every activity stays on screen for at least about 3 seconds, even when the
tool call was over in an instant, enters with a small flourish, keeps looping
while that kind of work continues, and finishes with a satisfying beat before
the next one.

| Signal | Activity, and how it finishes |
| --- | --- |
| Session starts / `/claudesprite show` | waves with a "hi" bubble |
| You send a prompt | perks up with a "!", then thinks (thought bubble) |
| Bash / PowerShell | a laptop rises; it types, bits fly; a last Enter, a green check, the lid folds shut |
| Read | a book opens, pages flip; it claps shut in a puff |
| Grep / Glob / search | a magnifying glass swings in and sweeps; it flashes: found it! |
| Edit / Write | a brick slides in, the hammer rings; a last hit, a shine, a check |
| Web fetch / browser | an antenna grows and pings; a green ping when done |
| Agent / subagents | a mini buddy pops in; they bounce; it waves and poofs away |
| Todo / plan tools | a clipboard rises, boxes tick one by one |
| Any other tool | a gear turns, then clicks into place and glows green |
| A tool fails | dizzy X eyes and a sweat drop |
| Permission prompt / question | waves at you with a "!" or "?" bubble, at once |
| Turn finishes | jumps for joy with sparkles and confetti |
| Turn interrupted | startled jump |

When nothing is happening it lives its own life: it blinks, follows your mouse
pointer with its eyes, stretches, hops, sips coffee (more often in the
morning), juggles, whistles, wiggles and wanders. After a few quiet minutes it
gets sleepy, yawns, puts on a nightcap and dozes off (sooner late at night).
Click it to pet it; pet it five times quickly for a little love dance.

### Reward chests

Every **30 minutes of active coding** earns a chest. Active time is counted
between real activity signals (a prompt, each tool call starting and ending,
the session turning busy, and a heartbeat while Claude works). A gap of more
than 2 minutes between signals counts as a pause, and time spent waiting on
you (a permission prompt or a question) or idle doesn't count. Progress is
kept across sessions.

The chest appears beside ClaudeSprite, bouncing and glinting. Click it, or run
`/claudesprite open`: it shakes, the lid flies open, light beams fan out, the
prize rises, and ClaudeSprite puts it on.

### Cosmetics

| Cosmetic | How it's earned |
| --- | --- |
| Sprout | a welcome gift |
| Ribbon Bow | pet ClaudeSprite 25 times |
| Party Hat | finish 20 turns |
| Pixel Shades, Headphones, Blossom | coding chests 1–3 |
| Propeller Cap, Halo, Wizard Hat | coding chests 4–6 |
| Crown | the last coding chest; later chests hold a golden trophy |

`/claudesprite wardrobe` opens a pane with every item drawn as a pixel
portrait; press one you own to wear it, press it again to take it off.

## Commands

| Command | What it does |
| --- | --- |
| `/claudesprite wardrobe` | the cosmetics pane (a text list in the terminal) |
| `/claudesprite wear <item\|none>` | wear a cosmetic by name |
| `/claudesprite open` | open a waiting chest |
| `/claudesprite stats` | chest progress, coding time, turns, pets |
| `/claudesprite hide` / `show` | hide the sprite, or bring it back |
| `/claudesprite pets` | how many times it has been petted |

## Development

| File | Purpose |
| --- | --- |
| `hooks/register.tsx` | hooks module: session signals, active time, chests, cosmetics, wardrobe, commands |
| `hooks/sprite.tsx` | surface module: draws the world beside the message box |
| `hooks/world.ts` | animation engine: activities, dwell, flourishes, chest reveal, idle life |
| `hooks/look.ts` | the character, cosmetics, chest and portraits |
| `hooks/palette.ts` | sizes, colours and pixel helpers |
| `types/index.d.ts` | the state contract |
| `tests/sprite.test.tsx` | tests |

Check and test a working copy with `claude plugin validate .` and
`claude plugin test .`.

## License

MIT, see [LICENSE](LICENSE).
