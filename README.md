# PAPERWAKE — a flooded maze chart

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/gateof21th/kairn-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/gateof21th/kairn-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entered in [Make the best maze game on make.fun](https://make.fun/bounty/best-maze-game-20261212-1200).

A paper boat, a lantern, five flooded archive mazes. Sail the channels between
the reed banks, collect the brass **moon seals** hidden in dead ends to unchain
the red **sluice gate** (the EXIT), and get out before the lantern oil runs
dry. Your parchment chart only inks water you have actually sailed — and the
**ink eel** wakes at the first seal and hunts along the wake you leave behind.

## Play

Static files, no build step, no network. Serve `game/` with any static server
(`node serve.ts`, then http://localhost:8080) or open `game/index.html`.

- **WASD / arrow keys** sail (hold **Shift** to hurry — it burns oil faster)
- **Space** or **click the water**: lantern ping — costs oil, inks every seal
  and the EXIT onto your chart
- **Click a charted cell** to set a course through water you already know
- **R** restart chart · **P** pause · **M** mute

Every run is timed and counted (time, moves, seals, oil, score in the HUD).
Currents push you a free cell (and are only placed where they can never seal
off a seal or the gate), oil flasks hide where detours hurt, wrong turns burn
oil and time, and an eel bite costs both. The parchment chart inks a little
inside the lantern's reach, so the map genuinely fills as you sail — a ping
inks the seals and the EXIT onto it without sailing there. Five charts get
larger, darker and quicker: The Reading Room → Stacks at Low Tide → The
Drowned Index → Marginalia Deep → The Last Flood.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` modules:
  maze generation, run state, rendering + chart, input, synthesised audio)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  (`MAKEFUN_OUTPUT_DIR` locally) and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — four real renders of the game

MIT licensed. Original art, names and sounds; no assets, no libraries.
