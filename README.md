# Turbo Ring — best-racing-game-20261202

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/acakacak099-creator/best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/acakacak099-creator/best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Turbo Ring is a top-down 2D circuit racer for the make.fun bounty: a
figure-8 track with a long straight, a hairpin and a crossover overpass.
Five cars, three laps, a countdown start, drifting with tyre marks, a live
lap counter, speed readout, race timer, best lap and a minimap.

Play: open `game/index.html` in a desktop browser. Arrows or WASD to
drive, Space to drift (handbrake), R to restart. `?demo=1` runs an
autopilot so the game plays itself.

Built from scratch with plain canvas and no libraries: `game/src/track.js`
(the figure-8 spline), `physics.js` (arcade car physics), `ai.js` (rival
drivers with a gentle rubber band), `render.js` (track, cars, HUD),
`audio.js` (synth engine hum and skid), `input.js`, and `main.js`
(the race loop). `main.ts` hands the game in with the kit's dossier
library.
