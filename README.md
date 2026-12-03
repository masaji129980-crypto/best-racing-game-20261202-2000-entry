# Ember Circuit — Sunset Grand Prix

A complete, original top-down racing game for make.fun's **best racing game** bounty.
Three laps around a sunset desert circuit against five rivals, in a browser, offline.

![Ember Circuit badge](https://make.fun/badge/best-racing-game-20261202-2000.svg)
![Rank](https://make.fun/badge/best-racing-game-20261202-2000/masaji129980-crypto/best-racing-game-20261202-2000-entry/rank.svg)
![Reward](https://make.fun/badge/best-racing-game-20261202-2000/masaji129980-crypto/best-racing-game-20261202-2000-entry/reward.svg)

[Make.fun bounty](https://make.fun/bounty/best-racing-game-20261202-2000)

## The game

**Ember Circuit** is a 3-lap grand prix on a desert circuit at sunset. Six cars line
up behind a checkered start line; three lights count down, then it's a race. Corners
reward braking early — arrive too fast and you slide wide onto the sand, lose speed
and watch the field pull away. The handbrake lets you drift the hairpin. Rivals
rubber-band gently, so the field stays close for the whole race instead of spreading
out into a parade.

- **Three cars that play differently**, picked on the title screen: the balanced
  **Comet S**, the fastest-but-slidey **Viper GT**, and the grippy **Bull 4x4**.
  Each has its own silhouette and paint, so the field is told apart at a glance.
- **A track with a shape you remember**: a long start straight, a sweeping
  right-hander, S-curves across the top, and a hairpin down the left side — with a
  red-and-white curb, a dashed centre line and a checkered start/finish band.
- **A race that means something**: lap counter (LAP 2/3), live position (3rd/6),
  race timer, best lap, speed in km/h, a minimap with every car on it, checkpoints
  so cutting a corner never counts as a lap, a wrong-way warning, and a results
  table with every finisher's time.
- **Feel you can see**: the camera pulls back as speed rises, speed lines streak
  the screen edges, drifting leaves skid marks, running wide kicks up dust, and
  scraping the wall throws sparks. Engine hum, skid noise, countdown beeps and a
  lap chime are synthesised live with WebAudio — no audio files.

## How to play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and play in a desktop browser. No network requests: every
file the game loads sits under `game/`.

| Key | Does |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space | Handbrake — drift |
| 1 / 2 / 3 | Pick a car on the title screen |
| Enter / click | Start the race |
| P | Pause |
| R | Race again from the results screen |
| M | Mute |

## How it's built

Plain static files under `game/` — one canvas, ES modules, no library, no build step:

- `game/index.html` — the page, one canvas and one module script.
- `game/src/config.js` — every tuning number, the three cars, the circuit's control points.
- `game/src/track.js` — the circuit as a closed Catmull-Rom spline, sampled every few units.
- `game/src/car.js` — the arcade physics the player and every rival share: grip, drift, walls.
- `game/src/rivals.js` — the AI: racing line, braking before corners, rubber-banding.
- `game/src/world.js` — the race itself: countdown, laps, checkpoints, positions, timing.
- `game/src/render.js` — the canvas: road, cars, dust and sparks, HUD, title and results.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised engine, skid and beeps (WebAudio, no files).
- `game/src/shots.js` — the staged screenshot scenes, driven by an autopilot.
- `game/src/main.js` — boot and the fixed-step game loop.
- `game/src/random.js` — a seeded generator, so a race can be replayed exactly.

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to `/output` and
writes `dossier.json` with the kit's vendored library. Screenshots are real renders
of the game's own code, staged with `?shot=start|play|end&seed=1`.

## License

MIT — see `LICENSE`. All art, sounds, names and the track are original.
