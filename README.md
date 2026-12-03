# Emberline GP — Five Laps of the Emberline Circuit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/caothiquynh26-source/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/caothiquynh26-source/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

make.fun bounty: https://make.fun/bounty/best-racing-game-20261202-2000

![Emberline GP — lap 2 on the start straight](screenshots/1-race.jpg)

## The game

**Emberline GP** is an original top-down racing game, drawn entirely in code on
one canvas — no images, no libraries, no network. You are Ember, the red #1 car,
starting at the back of a four-car grid for five laps of the Emberline Circuit:
a long start straight, a tight right-hand hairpin, a sweeping top straight, a
chicane, and a fast left-hander home.

- **Drive**: ↑ / W accelerate, ↓ / S brake and reverse, ← → / A D steer,
  Space handbrake to drift the hairpin, P pause, R restart. Click or Enter to
  start. The race opens with a 3-2-1-GO countdown.
- **The race is real**: lap counter, speed readout in km/h, live position
  (1st–4th), race timer, best lap, a track minimap, and a checkered start/finish
  line. Crossing the line after the three checkpoints completes a lap; five
  laps ends the race, with lap times and the field's finish times.
- **Corners reward braking early**: the hairpin and the chicane punish late
  braking, the grass eats your speed, and two orange boost pads on the straights
  fire you forward. Drift through the hairpin and you will see the smoke.
- **Three rivals, three characters**: Cobalt (fast, steady), Solar (quick,
  twitchy) and Violet (patient, wide spoiler) — each with its own top speed,
  lookahead and wobble, and a whisper of rubber-banding so the field stays close
  for the whole race.
- **Feel**: speed lines at full tilt, tyre smoke on a drift, dust on the grass,
  and a synthesised engine hum that follows your speed — all generated in code,
  no audio files.

## Play it

```sh
node serve.ts   # then open http://localhost:8080
```

Or open `game/index.html` directly from the files. `?seed=N` fixes the race;
`?shot=race|start|drift|finish&seed=N` stages a screenshot scene.

## Layout

- `game/index.html` — the page: one canvas, one status line, one module script.
- `game/src/config.js` — every tuning number, the circuit's control points, the
  cars and the palette.
- `game/src/track.js` — the circuit: a closed Catmull-Rom loop, resampled,
  with progress, curvature and boost pads.
- `game/src/car.js` — one car's physics: heading, forward speed and sideways
  slide, grip and drift, grass drag, boost.
- `game/src/rivals.js` — the drivers: steer at a point ahead, brake for the
  bends, each with its own character; the same driver steers the screenshots.
- `game/src/world.js` — the race: cars, laps, checkpoints, positions, the
  clock, the particles.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised sound: engine, countdown, lap chime,
  finish fanfare.
- `game/src/render.js` — drawing only: the circuit, the cars, the HUD, the
  minimap, the panels.
- `game/src/shots.js` — the staged screenshot scenes, played by the real rules.
- `game/src/main.js` — boot and the one loop: title, countdown, play, paused,
  race over.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.

## Practice

The staged screenshots are taken from the real game (`?shot=…&seed=7`) in
headless Chrome; the playtest drives the car with real keys, checks the lap
counter, the speedometer, the finish and the win/lose paths, and reports zero
console errors and zero network requests. `main.ts` run twice from clean
directories writes byte-identical output.
