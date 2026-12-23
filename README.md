# jawz

A great white shark in a 20 metre glass cube of sea water, simulated from muscle, water and light.

Live at https://linglab.org/jawz/

![Water going over the side after a shove, her up close, the same wave at night, a leap in Moon gravity, peeled to muscle, and her glowing wake](preview.jpg)

Drag the tank and 6,400 tonnes of water swing at their own pace. Shove it and some of that goes over the side. Zoom from the far end of the hall,
through the glass, to her eye. Steer her, change gravity, make her leap, peel her to muscle, bone and
nerve, or turn the light out and let the plankton show you where the water moves.

## What is simulated

**Her body** (`src/body.js`). Eleven rigid links, ten sideways hinges, free in three dimensions. Muscles pull,
tissue resists, water pushes back on every link and fin: added mass, skin friction, cross-flow drag, lift
with a delayed wake on the tail, slamming at the surface, buoyancy that switches off in air. Nothing about
the swimming is prescribed. Speed, the body wave, turning, coasting and leaping are what is left when the
forces are added up. Steps of 1/720 s; halving the step changes the speed by a tenth of a percent.

**Her nerves** (`src/nerve.js`). A spinal rhythm generator with stretch feedback sets the beat. Reflexes steer,
bank and trim with the pectoral fins, and keep them just short of stalling.

**The water** (`src/slosh.js`). The surface is a sum of 9,216 natural modes of a square tank, each an exact
oscillator, so waves have the right speed, bounce off the glass, and drive the right flow underneath. Tilting
or shoving the tank turns gravity sideways. Shaking it up and down makes Faraday's standing waves appear on
their own. Extra damping of steep water is a modelling addition.

**The overflow** (`src/slosh.js`, `src/life.js`). Water standing above the rim leaves at the rate of flow over a weir,
taking its volume and momentum out of the tank. Outside it is in free fall, 20.8 m down, so on Earth it lands two
seconds later at 20 m/s. The level drops by what was lost and is topped up slowly.

**Her wake** (`src/sim.js`). Each half beat, the push the tail gave the water rolls up into one vortex ring with
exactly that momentum. The rings carry the plankton. At night plankton flash where water is sheared.

**Light** (`src/glsl.js`, `src/view.js`). Every pixel is traced through glass and water: Snell's law at each face,
total internal reflection off the side walls and the underside of the surface, partial reflection inside the
critical angle, absorption that takes the reds first. Sunlight is bent through the moving surface and gathered into the bright net on the sand; the
same map lights the shafts and her back, and she casts her shadow through it. Raw WebGL2, no libraries.

**Her jaws** (`src/jaws.js`). A linkage of braincase, upper and lower jaw, timed from film (Tricas & McCosker 1984).

## Where the numbers come from

Every parameter in `src/params.js` carries a tag, shown in the Workshop drawer:

| Tag | Meaning |
| --- | --- |
| W | measured in white sharks |
| R | borrowed from a relative |
| M | modelling assumption |
| F | fitted here, once |
| G | guess, no data found |

The evidence, paper by paper: https://claude.ai/artifact/Qhio4oASFcat2qgQqcCtr1

## Known limits

- She tops out near 4 m/s over a long run, and near 3 m/s in this tank. Tagged white sharks have been faster.
- The surface is linear: crests do not curl or break. Spray and foam are drawn where they would. A shove hard enough to
  send water over the rim is well past where linear waves are accurate.
- The shape is sculpted from photographs and published landmarks, not scanned. At 4 m it displaces about a
  tenth more than the tag length-mass relation gives.
- Head cartilages and nerves are laid out from descriptions, not from a scan of a white shark.

## Working on it

    python3 -m http.server          # then open http://localhost:8000
    npm test                        # water against theory, swimming against field numbers
    python3 tools/sculpt.py assets 0.0014 shark ; python3 tools/skin.py assets ; python3 tools/people.py assets
    python3 tools/shots.py out.jpg '[{"step":3}]' 1280 760       # headless stills

`?low` asks for the lighter settings used on phones. Keys: 1 to 8 for the steps, space to leap, arrows to look
around, S for slow motion, M for sound, H to hide the controls.

The earlier open-sea version, with the seal hunt, is in `v06/` and at https://linglab.org/jawz/v06/.

Typeface: Archivo, by Omnibus-Type, under the SIL Open Font License (`assets/archivo-LICENSE.txt`).
