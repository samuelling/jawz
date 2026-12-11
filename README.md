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

## Not built yet

Senses, a spinal rhythm generator with stretch feedback, physiology stores,
and resolved flow simulation to replace the fitted drag multiplier.
