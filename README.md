# Stone & Broom — Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/xinyao904575755-lang/curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/xinyao904575755-lang/curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete, original top-down curling game that plays offline in a desktop
browser from static files. No build step, no network requests, no libraries.

## How to play

- **Aim** with the mouse — the dotted guide shows the line, including the curl,
  and a dashed ring marks where the stone would stop on empty ice, labelled
  with how far that is from the button. Touch works too: drag a finger to
  aim, hold to charge, release to throw.
- **Hold the mouse button** to charge weight (draw / normal / takeout zones),
  **release** to throw. Arrow keys fine-tune aim and weight; Space throws.
- **Q / E** picks the curl direction (in-turn / out-turn). Stones curl late,
  like real granite — most of the bend comes in the last third of the slide.
- While a stone slides, **hold S** (or the mouse button) to sweep: the broom
  appears, a brush trail is left on the ice, friction drops and the stone
  runs further and straighter.
- **1 / 2 / 3** on the title screen picks the rival skip: Club, League or
  Championship. After every throw the banner tells you who sits shot and
  how far from the button, in metres and centimetres.
- **P** (or Esc) pauses, **H** shows the how-to card, **R** restarts the
  match, **M** mutes. The title screen also has a **Practice** button:
  free throws against an empty sheet, no rival and no score — R clears
  the sheet. Hard hits spray ice chips and shake the camera; sliding
  stones leave a fading trail, and every end opens with a sliding
  "END N" card. The end summary shows the end-by-end table, and the
  final screen reports your match stats: throws, draws that stayed in
  the house, takeouts, and your best shot.

## The match

Six ends, eight stones a side per end. The non-hammer team throws first; the
hammer (last stone) goes to the team that did not score the previous end.
Stones must cross the far hog line or they are removed. After sixteen stones
the team with the stone closest to the button scores one point per stone
closer than the opponent's best. The AI rival tries every sensible shot —
draw, freeze, guard, takeout, draw behind a guard — on a simulated copy of
the sheet and calls the one that leaves the best score, so it steals ends
on its last stone and protects a lead late in the end instead of throwing
the same three shots every time.

## Files

- `game/index.html` — the page; everything is drawn on one canvas.
- `game/src/physics.js` — friction, late-breaking curl, sweeping that
  straightens the line, stone collisions, hog-line rules, end scoring,
  plus `predictLanding` and `simulateThrow` for the aim aid and the AI.
- `game/src/render.js` — ice, sheet markings, stones, brush trails, motion
  trails, impact particles, aim guide with predicted landing ring and
  distance label, shot-stone tag, scoreboard and overlays (title, end
  intro, end-by-end strip, help, pause, match stats).
- `game/src/game.js` — match state: ends, turns, hammer, input (mouse,
  touch, keyboard), sweeping, difficulty selection, shot feedback in
  metres, pause, practice mode, match stats, best-shot tracking.
- `game/src/ai.js` — the rival skip: simulates every candidate shot and
  calls the best-scoring one, with three difficulty levels.
- `game/src/audio.js` — synthesized WebAudio sounds (slide, sweep, knocks,
  whistle, chime). No audio files.
- `game/src/shots.js` — fixed scenes for the entry screenshots
  (`?shot=start|play|end`).
- `game/src/main.js` — bootstrap and animation loop.
- `main.ts` — the make.fun hand-in program: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## Play it locally

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

Screenshots live in `screenshots/` (first by name is the cover).

## License

MIT — see `LICENSE`.
