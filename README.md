# jawz

Jawz: a physics-grounded 3D great white shark, built from the published biomechanics.

Live at https://linglab.org/jawz/

## What it is

An interactive model of a swimming white shark. Body kinematics are prescribed
from shortfin mako data; speed, thrust, drag and power are emergent. Every
parameter carries a tag saying where its value comes from:

| Tag | Meaning |
| --- | --- |
| W | measured in white sharks |
| R | borrowed from a relative (mostly shortfin mako) |
| F | fitted to white shark tag data |
| M | modelling assumption |
| G | guess, no data found |

One parameter is fitted: a swimming-drag multiplier, set so the tagged cruise
tailbeat gives the tagged stride length. Breaching is then a prediction.

## Layout

- `index.html` the page: 3D scene, guided steps, workshop of parameters
- `src/core.js` the physics core, no DOM, runs in Node
- `test.mjs` headless checks against field numbers (`npm test`)
- `vendor/` three.js and OrbitControls, vendored so the page has no CDN dependency

## Hunting layer

A seal crosses the surface; the shark waits at depth, rehearses its own launch
with the swimming physics to get the climb time and forward carry, commits when
the paths will meet, and steers its mouth at the predicted meeting point.

Both animals have eyes (v0.3). The shark looks up at a silhouette and tracks it
through noisy glimpses; the seal glances down for a dark back over dark water
and dodges if it sees one in time. Detection uses a contrast threshold (Weber
floor, rising in dim light), contrast that fades with distance, and faster
fading looking down than looking up. One parameter is fitted: the seal's glance
rate, set so 55% of attacks succeed at first light. Success in brighter light
is then a prediction. `node test.mjs fit` refits it.

## Not built yet

Measured seal vision and water optics, senses beyond vision, a spinal rhythm
generator with stretch feedback, physiology stores, second strikes and prey
handling, and resolved flow simulation to replace the fitted drag multiplier.
