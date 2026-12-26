# Super Mario Bros. — all eight worlds

*A fan‑made, non‑commercial tribute built as a learning project. Super Mario
Bros. and all related characters and trademarks are the property of Nintendo;
this project is not affiliated with or endorsed by Nintendo. Play it in your
browser:* **[alevant1905.github.io/super-mario-bros-clone](https://alevant1905.github.io/super-mario-bros-clone/)**

A clone of the original *Super Mario Bros.* (Nintendo, 1985): every world 1‑8
and every level 1‑4 of it — 32 levels plus the pipe‑intro and coin‑room areas
between them — decoded from the ROM's own level data rather than redrawn by
hand. The run chains `X‑1 → X‑2 → X‑3 → X‑4` world by world and ends on the
ROM's `THANK YOU MARIO! / BUT OUR PRINCESS IS IN / ANOTHER CASTLE!` card.

The water levels (2‑2 and 7‑2) swim: tapping A strokes upward with the ROM's
own weak-water forces (JumpMForceData row 5), and the exit pipe at the right
edge of the water ends the level the way the original does. Every enemy type
the later worlds introduce is implemented — Buzzy Beetles, Podoboos, Bloopers,
Cheep‑Cheeps, Bullet Bills, long fire bars, the balance and drop platforms and
the flying Paratroopas — with the ROM's rules for which of them can be stomped
and which hurt on contact (in water, every enemy hurts).

The title screen doubles as a **level selector**: `←` `→` (or the touch pad's
`◀` `▶`) pick any of the 32 levels — every world's four levels — and Enter, A
or a tap starts whichever one is highlighted. Progression carries on from
there, so beating a selected 1‑3 goes to 1‑4 and a selected 2‑1 goes to 3‑1.

1‑2's **warp zone** is real too, as in the original: the three pipes at the end
of the level are labelled **4**, **3** and **2**, and pressing Down on one warps
straight to that world — here to 4‑1, 3‑1 or 2‑1 — for skipping ahead.

The level layouts, the physics, the enemy behaviour, the scoring and the status
bar all come from the game itself: [tools/decode_level.py](tools/decode_level.py)
transliterates the ROM's own level loader — read out of the commented
disassembly in `.smb_research/smb_dis.txt` — and runs it on the real level
data, and [tools/compare_level.py](tools/compare_level.py) diffs the result
against [js/level.js](js/level.js). The layout here is therefore checked
against the game's own code, not eyeballed from a screenshot.

No build step, no dependencies, no bundler, no network. Plain ES5‑style
script tags.

---

## Giving it to someone else (a USB stick, a Chromebook)

```sh
python3 tools/build_single.py
```

That writes **`dist/Super Mario Bros.html`** — one file, about 490 KB, with
every script inlined. Copy that single file to a USB stick and it is the whole game:
no installer, no internet, nothing to break by copying half of it.

> **Never save the game file from TextEdit.** Opening `Super Mario Bros.html`
> in TextEdit and saving converts it to a 2 KB text-only page — TextEdit strips
> every `<script>` block, i.e. the whole game. Open the game in a *browser*
> (double‑click), never in a text editor. If the file is ever mangled that way,
> double‑click **`Rebuild Game.command`** in the project folder and it comes
> back in a second; the source code in `js/` and `index.html` is what matters,
> and the bundle is always one command away.

### On a Chromebook

1. Plug the USB stick in. ChromeOS mounts it and the **Files** app shows it.
2. In Files, find `Super Mario Bros.html`. ChromeOS may offer to open it as
   text — if so, **right‑click → Open with → Chrome** (or drag the file onto a
   Chrome window). Either way you end up with a `file://` page.
3. Play. On a touch‑screen Chromebook an on‑screen pad appears by itself;
   press `T` to show or hide it.

To keep a copy on the Chromebook itself, drag the file from the USB stick into
the **Downloads** folder in Files and open it from there — a stick left at home
should not stop the game.

### On a Windows laptop

**There is no separate Windows build — it is the same file.** The game is plain
HTML, CSS and ES5 with no external references, so any browser that can open a
local file can run it. Edge is preinstalled on every supported Windows laptop:

1. Copy `Super Mario Bros.html` to the laptop, or open it straight off the stick.
2. Double-click it. It opens in the default browser (Edge, or Chrome/Firefox if
   that is what is set).
3. Press `F11` for fullscreen.

A touchscreen Windows laptop gets the on-screen pad automatically, the same as a
touchscreen Chromebook. The keyboard mapping is identical.

Two Windows-specific notes:

- **Display scaling.** Windows laptops often run at 125% or 150%. The canvas is
  integer-scaled in CSS pixels, so at a non-integer device-pixel ratio the
  "pixels" come out very slightly uneven in width. Setting the display to 100%
  scaling makes it pixel-perfect; it is cosmetic and does not affect play.
- **Mark of the Web.** A file copied from a USB stick you made yourself carries
  no download flag, so SmartScreen stays quiet. If the file is ever emailed or
  downloaded instead, Windows may warn on first run — that is expected, and
  "Keep" is safe here.

### Why one file and not a folder

A folder of fourteen `<script src>` files is one missing file away from being
silently broken, and "it doesn't work" is not a diagnosis a child can bring you.
A single file has no external references at all — no script, no image, no audio,
no font — so it cannot be half‑copied. `tools/build_single.py` reads the load
order out of [index.html](index.html), so the bundle can never disagree with the
development page about which file comes first.

### Checking the bundle

```sh
python3 tools/harness/run.py touch --bundle     # the on‑screen pad
python3 tools/harness/run.py route --bundle     # 1‑1 … 4‑1 end to end
python3 tools/harness/run.py select --bundle    # title-screen level select
python3 tools/harness/run.py audio --bundle     # music timing + every sound effect
python3 tools/harness/run.py coinaxe --bundle   # free coins collect, 1‑4 axe ends the level
python3 tools/harness/run.py coinreach --bundle # every coin on every level is reachable
python3 tools/harness/run.py swimtest --bundle  # 2‑2 and 7‑2 swim, sink and end at the pipe
python3 tools/harness/run.py warp --bundle      # 1‑2 warp-zone pipes lead to worlds 4/3/2
python3 tools/harness/run.py hidden --bundle    # all eight hidden 1‑up blocks give their life
python3 tools/harness/run.py metaaudit --bundle # sprite image/meta tables + font coverage
python3 tools/harness/run.py drawall --bundle   # every entity type drawn in all 32 levels
```

`--bundle` runs the scenario against the bytes that would go on the stick rather
than against `js/`, so the artefact you ship is the thing under test.

---

## Run it

Open [index.html](index.html) in any modern browser — double‑click it, or:

```sh
open index.html          # macOS
```

It works straight from `file://` (the scripts are loaded as sibling `<script>`
tags, so there is no `fetch` and no CORS problem). Nothing to install; Python is
only needed for the verification tools below.

Click on the window (or press any key) once before you expect sound — browsers
only let a page start audio after a user gesture.

The screen is a 256×240 canvas integer‑scaled to fit the window, so the NES
frame stays pixel‑perfect at any size.

## Controls

| Key | NES pad | Action |
| --- | --- | --- |
| `←` `→` / `A` `D` | left / right | walk, run, skid |
| `↓` / `S` | down | duck — big Mario only, because small Mario cannot crouch in the original |
| `Z` `X` `Space` | **A** | jump (hold for a higher jump, press in mid‑air for nothing — the original needs a fresh press) |
| `C` `Shift` | **B** | run / hold B while running to keep max speed |
| `Enter` | start | start the game from the title screen; pause during play |
| `M` | — | mute / unmute |
| `T` | — | show or hide the on‑screen pad |

### Level select

On the title screen, `←` `→` cycle the highlighted level — the `WORLD 1-1` line
shows the selection between two pixel arrows — and **Enter**, **A** (`Z`/`X`/
`Space`, or the pad's A button) or a tap on the picture starts it. The seven
choices are 1‑1, 1‑2, 1‑3, 1‑4, 2‑1, 3‑1 and 4‑1; after the game ends the
selection is remembered, so a game over restarts the level you picked.

### Touch screen

On a device with a touch screen an on‑screen pad appears by itself: `◀ ▼ ▶`
along the bottom left, **B** (run) and **A** (jump) along the bottom right, and
small **START** and **SOUND** buttons between them. It writes into the same input
object the keyboard does, so the game cannot tell the difference, and it supports
multi‑touch — hold `▶` with one thumb and tap **A** with the other. Press `T` to
hide it if you would rather use the keyboard.

The pad only appears when the device actually reports a touch screen; a desktop
browser never sees it. Add `#notouch` to the URL to force it off, or `#touch` to
force it on.

The simulation runs at a fixed 60 Hz regardless of the display's refresh rate,
because the NES runs exactly one game step per frame and every constant below is
expressed in frames.

---

## Files

| File | Lines | What it holds |
| --- | --- | --- |
| [index.html](index.html) | 187 | Page, canvas, keyboard mapping, fixed‑step main loop |
| [js/tiles.js](js/tiles.js) | 700 | 8×8 and 16×16 tile art (terrain, scenery, HUD glyphs) + palette |
| [js/art2.js](js/art2.js) | 380 | Second tile-art set: castle brick, lava, bridge, warp-zone digits |
| [js/sprites.js](js/sprites.js) | 724 | Mario/enemy/item sprite frames, 8‑pixel animation columns, `SMB.FONT` |
| [js/sprites2.js](js/sprites2.js) | 211 | Bowser, the retainer, fire bars and the castle scenery |
| [js/areas.js](js/areas.js) | 520 | **Generated** — every World 1 area, by `tools/gen_level_js.py` |
| [js/level.js](js/level.js) | 230 | World 1‑1 itself: 211×13 metatile grid, block contents, scenery, enemy spawns |
| [js/player.js](js/player.js) | 405 | Mario's physics — 4.4 fixed‑point horizontal speed, jump bands, skid, damage |
| [js/entities.js](js/entities.js) | 437 | Goombas, Koopa Troopas (walk/shell/kicked), items, coin pops, debris, floaters |
| [js/entities2.js](js/entities2.js) | 620 | Fire bars, Bowser and his flame, the platform rides, the warp-zone trigger |
| [js/render.js](js/render.js) | 457 | 256×240 drawing: nametable layout, status bar, level card, scaling |
| [js/audio.js](js/audio.js) | 294 | Web Audio chiptune: two pulses + noise, frame‑driven scheduler |
| [js/game.js](js/game.js) | 1158 | Engine: scrolling, clock, scoring, deaths, pipes, flagpole/castle/axe endings |
| [js/touch.js](js/touch.js) | 292 | On‑screen pad for touch screens; writes into the same input object the keyboard uses |
| [tools/build_single.py](tools/build_single.py) | — | Inlines every script into `dist/Super Mario Bros.html` |
| [tools/decode_level.py](tools/decode_level.py) | 1051 | Transliterates `ProcessAreaData`/`DecodeAreaData` and runs them on the real bytes |
| [tools/gen_level_js.py](tools/gen_level_js.py) | — | Writes `js/areas.js` from that transliteration |
| [tools/compare_level.py](tools/compare_level.py) | 140 | Diffs `js/level.js` against the layout `decode_level.py` produces |
| [tools/harness/](tools/harness/) | — | Runs the game headlessly under `jsc`; see *Verifying* below |
| [tools/harness/browser_check.py](tools/harness/browser_check.py) | — | Boots the bundle in headless Chrome and checks the touch pad |

---

## Verifying

There is no Node and no headless browser on this machine, so
[tools/harness/run.py](tools/harness/run.py) concatenates the same `js/` files
that `index.html` loads with a small DOM stub and runs them under
JavaScriptCore, the only JS engine on the machine that a script can drive.
Frames come back out as PNGs, so a level can be checked without a browser.

```
python3 tools/harness/run.py smoke            # title, level card, walking
python3 tools/harness/run.py strip 1-4       # one whole area as a wide strip
python3 tools/harness/run.py play 1-2        # drive one area with a bot
python3 tools/harness/run.py play chain      # the whole of World 1
python3 tools/harness/run.py route            # deterministic routing checks
python3 tools/harness/run.py probe 1-2 40 80 # terrain + derived tables
python3 tools/harness/run.py jump              # jump apex per speed band
python3 tools/harness/run.py touch             # the on-screen pad
python3 tools/harness/run.py select            # title-screen level select
python3 tools/harness/run.py audio             # music timing + sound effects
python3 tools/harness/run.py coinaxe           # free coins collect, 1‑4 axe ends the level
python3 tools/harness/run.py warp              # 1‑2 warp-zone pipes lead to worlds 4/3/2
python3 tools/harness/run.py hidden            # all eight hidden 1‑up blocks give their life
python3 tools/harness/run.py metaaudit         # sprite image/meta tables + font coverage
python3 tools/harness/run.py drawall           # every entity type drawn in all 32 levels
```

Add `--bundle` to any of them to run the scenario against
`dist/Super Mario Bros.html` instead of `js/` — the artefact that goes on the USB
stick is then the thing under test, not the sources it was built from.

```
python3 tools/harness/run.py route --bundle
```

There is also a check that runs the shipped file inside a real browser engine:

```
python3 tools/harness/browser_check.py
```

That boots `dist/Super Mario Bros.html` in headless Chrome twice — once as a
keyboard-only device and once with `#touch` — and asserts that the page loads,
that the on-screen pad appears *only* on the touch one, and that synthetic
pointer events really move Mario. Headless Chrome does not drive
`requestAnimationFrame`, so the simulation is stepped by hand through
`SMB.stepGame`; the input path is what is under test, not the frame timing.
It skips with a message rather than passing falsely if no Chrome is installed.

`play` drives a deliberately dumb bot — it holds Right and B, jumps at walls and
gaps and presses Down on a pipe top — and logs every area change, death and
stall, dumping the terrain around it when it stops moving.  It is a probe, not
a player: its job is to answer "can this area be finished, and does the game then
go where the level data says it should?"

`route` is the deterministic half.  It places Mario at a known spot and drives
him with a fixed input script, so the things a bot cannot prove — that 1‑2's exit
pipe really leads somewhere, that `LevelNumber` does not rewind when a pipe loads
an earlier level, that the 1‑4 axe really ends the game — are checked as
assertions rather than inferred from a bot's score.

`.smb_research/` is the reference material, not game code: the disassembly
(`smb_dis.txt`), a real 1‑1 strip (`map_1_1.png`, 209×14 metatiles) and two
crops used for checking (`check_start.png`, `check_end.png`).

---

## Re‑verifying the level

```sh
python3 tools/decode_level.py dump       # ASCII map of 1-1 + block/pipe/hole/castle log
python3 tools/decode_level.py records    # the 50 decoded 2-byte object records
python3 tools/decode_level.py enemies    # the enemy records HandleGroupEnemies places
python3 tools/compare_level.py           # js/level.js  vs  the ROM's own output
```

`compare_level.py` should end with:

```
differences       : 0
```

which means every metatile in `js/level.js` — ground, bricks, `?` blocks, the
hidden 1‑up, the four staircases, all twelve pipes, the three gaps in the
ground, the flagpole at column 198 and the castle at columns 202–206 — matches
what the original level loader builds from the original level data.

---

## What is exact

Transliterated from the 6502 code, not recreated by feel:

- **Physics.** `MaxLeftXSpdData`/`MaxRightXSpdData`, `FrictionData`, the jump
  force/velocity bands (`jumpForce`, `jumpSpeed` indexed by how long A is held),
  the 4.4 sub‑pixel horizontal accumulator, the 1/256 px vertical accumulator,
  the skid (acceleration doubled when facing against travel) and
  `DiffToHaltJump`.
- **Scrolling** (`ScrollHandler`), including the left edge lock and the
  halfway‑page restart (`$5`) when Mario walks back far enough, and
  `ScrollLockObject`'s toggle (SMBDIS 3581): a lock object flips the camera lock
  once, the first time the screen reaches it, exactly as the ROM does — which is
  what lets 1‑2's warp-zone trigger release the lock at the right moment.
- **Free-standing coins**: the `$c2` coin metatiles are collected on touch, the
  way `CheckForCoinMTiles` (SMBDIS 12371) does — they are not solid. The 1‑4 axe
  is a non-solid trigger too, so a jumping Mario overlaps it and the
  bridge-collapse → victory → next-world chain runs.
- **The 1‑2 warp zone** works as in the original: the three pipes at the end of
  1‑2 are labelled 4, 3 and 2 (`WarpZoneNumbers`, SMBDIS 1682) and pressing Down
  on one warps to that world — here to the clone's 4‑1, 3‑1 and 2‑1, because
  only level 1 of each world is built. `WarpZoneControl` is set from the same
  `WarpZoneObject` the ROM does (SMBDIS 6476), and every other pipe in every
  level correctly does nothing.
- **The clock**: `RunGameTimer` ticks one unit every `$18` = 24 frames, starts at
  400, freezes during deaths and the level‑end sequence, and switches to the
  hurry‑up music at 100. `TimerControl`'s freeze semantics and
  `DecTimers`' frame‑vs‑interval timers (interval timers tick every 21 frames)
  are reproduced as separate clocks.
- **Level loading**: `AreaObjectLength`/`ChkLrgObjLength` parsing,
  `RowOfBricks`, `RowOfSolidBlocks`, `ColumnOfBricks`, `QuestionBlock`,
  `BrickWithItem`, `BrickWithCoins`, `Hidden1UpBlock`, `EmptyBlock`,
  `Hole_Empty`, `VerticalPipe`, `StaircaseObject`, `CastleObject`,
  `FlagpoleObject` — and the 0‑difference layout they produce.
- **Block hit semantics**: a used `?` block becomes `$c4` (still solid), the
  brick‑with‑coins window is `$0b` rows × `$15` frames, `$52` shatters like `$51`.
- **Enemies**: `NormalXSpdData` ($f8 = −0.5 px/frame), `KickedShellXSpdData`,
  `RevivedXSpeed`, `MoveD_EnemyVertically` (downward force $3d, max fall speed 3),
  `MoveNormalEnemy`/`ReviveStunned` timers, the stomp→shell→kick chain and the
  4‑enemy‑per‑screen limit with the `x − 48` scroll‑spawn test.
- **The Worlds 2–4 enemies**, each derived from the disassembly rather than
  guessed: `ptroopaJump` (the green Paratroopa that hops — `MoveJumpingEnemy`
  9371 = `MoveJ_EnemyVertically` 7642 plus `MoveEnemyHorizontally`, with
  `EnemyJump` 12661 making it hop on touchdown), `hammerBro`
  (`ProcHammerBro` 9213: throw, jump, interval and shimmy clocks, facing the
  player through `PlayerEnemyDiff` 12635), `hammer` (`ProcHammerObj` 6903,
  `HammerXSpdData` $10/$f0), `lakitu` (`MoveLakitu` 9968, dropping a Spiny every
  `$80` frames per `LakituAndSpinyHandler` 8275 and only once the player is low
  enough — `CreateSpiny` 8310) and `spiny`, which `EnemyStomped` 11439 tests by
  id before anything else and so injures Mario on contact instead of being
  stompable. The stompable set is `SMB.STOMPABLE` in js/entities.js.
- **Scoring**: the ROM's own floater table (`FloateyNumTileData` /
  `ScoreUpdateData`), 100 coins → 1‑UP, the hidden 1‑up's single‑per‑area rule,
  the flagpole height bands and their points, and the fireworks count derived
  from `timer % 10`.
- **Presentation**: 3 starting lives, the status bar (nametable rows 2–3,
  `MARIO` cols 3‑7, `WORLD` cols 18‑22, `TIME` cols 25‑28, score cols 2‑7, coin
  icon col 11 with `×` at col 12 and the tally at cols 13‑14, `1‑1` at cols
  19‑21, timer at cols 26‑28), `OutputNumbers`' fixed‑width BCD fields with only
  the leading slot of the last field blanked, **no lives counter in the status
  bar** (SMB1 has none), the level‑start card (`WORLD 1‑1` at row 10 cols 11‑19,
  small Mario at 96,88, `×` at col 15 and the lives number at col 18, TIME left
  blank because `WriteBottomStatusLine` does not print it) and GAME OVER at
  `$220b` = row 16 col 11.
- **Level data itself** — every area of World 1 is produced by running the
  ROM's own loader over the ROM's own bytes, so the layouts are not transcribed
  by hand.  1‑1 is 211 columns × 13 rows with 17 enemies (16 Goombas + 1
  Koopa Troopa), the twelve pipes (six pairs, of which the pair at columns 57–58
  is the `enter` type), three gaps in the ground (columns 69–70, 86–88, 153–154),
  four staircases, the castle, and scenery that repeats every 48 columns.
  1‑2 is 208 columns with 23 enemies, eight enter pipes and the three numbered
  warp-zone pipes labelled 4, 3 and 2; 1‑3 is 166 columns of tree platforms; and
  1‑4 is the 160‑column castle with its lava pits, Bowser, the bridge at columns
  128–140 and the axe at column 141.
- **Block contents** — `?` blocks default to a coin, so the only special records
  are the three mushrooms (columns 21, 78, 109), the star (column 101), the brick
  that yields a coin (column 94) and the invisible 1‑up block (column 64,
  `Hidden1UpBlock`, drawn as nothing exactly like the original).

## What is approximate

Deliberate deviations, listed so nothing here is mistaken for the original:

- **Audio** is synthesised from scratch (two pulse channels + noise, a published
  transcription of the Ground Theme melody; the bass line, star theme and
  jingles are approximations). It is not the ROM's sound driver.
- **Title screen** is a custom instruction screen; the original's logo screen is
  not reproduced.
- **Sprite and tile art** was redrawn from the NES patterns. Every level tile
  was compared pixel‑for‑pixel against `map_1_1.png`; the `USED` block, the
  hidden‑block face and the HUD `×` / `/` glyphs cannot be seen in a static map
  of the level, so those were reconstructed from the ROM's pattern tables.
- **Not included**: Fire Mario and fireballs, the piranha plant, underwater and
  castle physics, hard‑mode (A‑button) variants, the TIME UP screen (the timer
  simply kills Mario at 000, as `ForceInjury` does), and every level other than
  the four level‑1s listed above. In the original, finishing 2‑1 loads 2‑2; here
  the chain goes 2‑1 → 3‑1 → 4‑1 instead, because only level 1 of each world is
  built. That chaining is a deliberate simplification, not ROM behaviour.
- **The trees and fences of 2‑1 and 3‑1 are missing.** Those two areas are the
  only ones whose header sets `BackgroundScenery = 3`, which selects the third
  block of `BackSceneryData` (SMBDIS 3084) — the "trees and fences" set — and the
  metatiles it pulls from `BackSceneryMetatiles` (SMBDIS 3106) are `$4d` (fence),
  `$0d`/`$0f` (tall tree) and `$0e`/`$4e` (short tree). The clone has no art for
  any of them, so `tools/harness/run.py strip` reports `MISSING-ART` for the
  characters `N`, `Y` and `t` and the decoration simply is not drawn. This is a
  genuine gap in the level data, not a decode error: 4‑1 uses scenery block 2 and
  is unaffected.
- **3‑1 is a night level.** The original draws 3‑1 against a black sky; the clone
  draws every `kind: "ground"` area, including 3‑1, with World 1's blue sky, so
  3‑1 reads as a day level here.
- **`Jumpspring` is unimplemented.** The generator reports it as unhandled for
  2‑1 and 3‑1. It is a real ROM object (`Jumpspring`, SMBDIS 4147: writes an
  enemy with `Enemy_ID = $32` and draws metatiles `$67`/`$68`), reached through
  `JUMP_TABLE` index 33 as a small object with `oid == 11`. Whether the records
  `$c9 $0b` in 2‑1 and `$e9 $0b` in 3‑1 are genuine springs or a mis‑indexed
  object id has not been established, so nothing was implemented.
