# Amazon Medevac — 9 sorties, 27 river villages, 4 storm cells

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/hopeteex-boop/amazon-medevac/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/hopeteex-boop/amazon-medevac/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A medical floatplane down the great river. You are the river doctor's
pilot: nine sorties from dawn to blue hour, twenty-seven stilt villages
waiting on the banks of a winding Amazon channel, and four storm cells
building over the canopy.

Each sortie asks three things of you:

1. **Thread the gold rings** that mark the safe channel over the river —
   dead-centre passes pay a bonus.
2. **Drop the medicine crate** by parachute onto the white clinic with
   the red cross, judging wind and drift. Two crates aboard per sortie.
3. **Land on the water**: put the floats down gently inside the orange
   buoy lane, taxi to the dock, refuel, patch the hull, and take off
   again for the next village upriver.

Fuel burns with throttle, hull takes damage from firm arrivals and
canopy strikes, storms shove the airframe around, and the day wears on
— dawn gold, hard noon, rain-grey, sunset, and a final blue-hour
landing by lamplight.

## Controls

| Key | Action |
| --- | --- |
| ← → or A D | bank and turn |
| ↑ ↓ or W S | climb and descend |
| Shift / Ctrl | throttle up / down |
| Space | drop the crate |
| C | chase / cockpit camera |
| P | pause |
| R | restart |
| M | mute |
| Mouse drag | steer |

The instrument panel is always lit: airspeed, attitude, altimeter,
compass, vertical speed, fuel, hull and throttle, with altitude /
speed / heading repeated on the HUD.

## Running

Static files, no build step, no network. Serve `game/` with any static
server, or:

```sh
node serve.ts        # http://localhost:8080
```

Screenshot scenes: `?shot=cover`, `?shot=title`, `?shot=storm`,
`?shot=cockpit`.

## Structure

- `game/src/config.js` — every tuned number and the nine sorties
- `game/src/terrain.js` — river, jungle hills, 27 villages, storm cells
- `game/src/world.js` — flight model and mission logic
- `game/src/aircraft.js` — the floatplane, built from shaded polygons
- `game/src/scenery.js` — rainforest, villages, clouds, storm towers
- `game/src/render.js` — cameras, sky, terrain, rings, buoy lane
- `game/src/cockpit.js` — lit instruments, HUD, title and debrief
- `game/src/input.js` — keyboard and drag-to-steer mouse
- `game/src/audio.js` — procedural radial engine, wind and chimes
- `game/src/shots.js` — staged screenshot scenes
- `game/src/main.js` — fixed-step loop wiring it together

Hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to `out/` and writes `out/dossier.json`.
