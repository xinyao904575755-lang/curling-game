# Stone & Broom — Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/xinyao904575755-lang/curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/xinyao904575755-lang/curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete, original top-down curling game that plays offline in a desktop
browser from static files. No build step, no network requests, no libraries.

## How to play

- **Aim** with the mouse — the dotted guide shows the line, including the curl.
- **Hold the mouse button** to charge weight (draw / normal / takeout zones),
  **release** to throw. Arrow keys fine-tune aim and weight; Space throws.
- **Q / E** picks the curl direction (in-turn / out-turn).
- While a stone slides, **hold S** (or the mouse button) to sweep: the broom
  appears, a brush trail is left on the ice, friction drops and the line bends.

## The match

Six ends, eight stones a side per end. The non-hammer team throws first; the
hammer (last stone) goes to the team that did not score the previous end.
Stones must cross the far hog line or they are removed. After sixteen stones
the team with the stone closest to the button scores one point per stone
closer than the opponent's best. The AI rival calls guards, draws and
takeouts from the state of the sheet.

## Files

- `game/index.html` — the page; everything is drawn on one canvas.
- `game/src/physics.js` — friction, curl, stone collisions, hog-line rules,
  end scoring.
- `game/src/render.js` — ice, sheet markings, stones, brush trails, aim
  guide, scoreboard and overlays.
- `game/src/game.js` — match state: ends, turns, hammer, input, sweeping.
- `game/src/ai.js` — the rival skip's shot calling.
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
