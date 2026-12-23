# jawz

A great white shark in a glass cube of sea water 100 metres wide, simulated from muscle, water, light and smell.

Live at https://linglab.org/jawz/

![Water going over the side of the tank, her silhouette as she starts up at a seal, a breach with the seal in her jaws, diving with the catch, following a scent trail to a bag of fish, and her glowing wake at night](preview.jpg)

Watch her hunt: seals slip off a raft, she waits in the dark below, picks one out against the light and goes. Pour chum anywhere on the water and she
has to smell her way to it. Steer her yourself, make her leap, shove the tank so that 820,000 tonnes of water slosh, change gravity, peel
her to muscle, bone and nerve, or turn the light out and let the plankton show you where the water moves.

## What is simulated

**Her body** (`src/body.js`). Eleven rigid links, ten sideways hinges, free in three dimensions. Muscles pull,
tissue resists, water pushes back on every link and fin: added mass, skin friction, cross-flow drag, lift
with a delayed wake on the tail, slamming at the surface, buoyancy that switches off in air. Nothing about
the swimming is prescribed. Speed, the body wave, turning, coasting and leaping are what is left when the
forces are added up. Steps of 1/720 s; halving the step changes the speed by a tenth of a percent.

**Her nerves** (`src/nerve.js`). A spinal rhythm generator with stretch feedback sets the beat. Reflexes steer,
bank and trim with the pectoral fins, and keep them just short of stalling. For a steep change of course she rolls and bends into it.

**The hunt** (`src/hunt.js`). Nothing is a scripted scene. Eight seals swim loops from a raft. She sees one only if its contrast against the surface
beats her threshold for that light, distance and size; each glimpse is noisy, and a simple tracker guesses where the seal will be by the time she
could reach it. The run-up, the speed at the surface and the height of the breach come from her muscles. Seals glance down now and then and feel
the water she shoves ahead of her; one that notices in time jinks. In two hours of simulated hunting in calm water she struck 102 times and caught 48
(47%), at 4.2 m/s on average. At Seal Island, wild sharks also caught 47% (Martin 2005). How watchful the seals are was fitted to that figure, so it is not a prediction.

**Chum and smell** (`src/scent.js`). A bucket of chum and a hung bag of fish become parcels of juice carried by the same water that moves everything
else: a slow current, the slosh, passing bodies. Each spreads and thins until it is below what a shark's nose can register. She has two nostrils and
no other knowledge of where the source is. She turns to the side that smells it first if the other follows within about half a second, swims up the
current while she smells it, turns back when she loses it, then casts from side to side. The rules come from experiments on smaller sharks,
mostly smooth dogfish; how a white shark does it has not been tested. Started 28 m down-current, she found the bait in 16 of 20 tries, in 2 of 20 with her
lateral line switched off, and in 19 of 20 with one nostril plugged.

**The water** (`src/slosh.js`). The surface is a sum of 20,736 natural modes of a square tank, each an exact
oscillator, so waves have the right speed, bounce off the glass, and drive the right flow underneath. Tilting
or shoving the tank turns gravity sideways. Shaking it up and down makes Faraday's standing waves appear on
their own. Extra damping of steep water is a modelling addition, and wave dampers switch on for the hunting steps. Ripples shorter than the modes can carry are a repeating pattern.

**The overflow** (`src/slosh.js`, `src/life.js`). Water standing above the rim leaves at the rate of flow over a weir,
taking its volume and momentum out of the tank. Outside it is in free fall, 101 m down, so on Earth it lands four and a half
seconds later. The level drops by what was lost and is topped up slowly.

**Her wake** (`src/sim.js`). Each half beat, the push the tail gave the water rolls up into one vortex ring with
exactly that momentum. The rings carry the plankton. At night plankton flash where water is sheared.

**Light** (`src/glsl.js`, `src/view.js`). Every pixel is traced through glass and water: Snell's law at each face,
total internal reflection off the side walls and the underside of the surface, partial reflection inside the
critical angle, absorption that takes the reds first, which is why blood looks red near the surface and dark green below. Sunlight is bent through the
moving surface and gathered into the bright net on the sand; the same map lights the shafts and her back, and she and the raft cast shadows through it. Raw WebGL2, no libraries.

**Her jaws** (`src/jaws.js`). A linkage of braincase, upper and lower jaw, timed from film (Tricas & McCosker 1984).

**The camera** (`src/director.js`). Under her while she stalks, at the surface for the strike, below again for what follows. Drag the picture and it lets go.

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

- Much of the hunt and most of the search for scent rests on guesses or on other species. The tags say which.
- She strikes at a flatter angle than tagged sharks do: about 50 degrees on average against about 75. Told simply to leap, she goes up at 76.
- Her head sways about three times too far as she swims.
- The surface is linear: crests do not curl or break. Spray and foam are drawn where they would. A shove hard enough to
  send water over the rim is well past where linear waves are accurate.
- Scent parcels are round and smooth. Real plumes are torn into filaments, which matters to how animals follow them.
- The shape is sculpted from photographs and published landmarks, not scanned. At 4 m it displaces about a
  tenth more than the tag length-mass relation gives. Head cartilages and nerves are laid out from descriptions.

## Working on it

    python3 -m http.server          # then open http://localhost:8000
    npm test                        # water against theory, swimming, hunting and smell against field and lab numbers; about two minutes
    node test/measure.mjs           # every number quoted above
    python3 tools/sculpt.py assets 0.0014 shark ; python3 tools/skin.py assets ; python3 tools/seal.py assets ; python3 tools/people.py assets
    python3 tools/shots.py out.jpg '[{"step":3}]' 1280 760       # headless stills

`?low` asks for the lighter settings used on phones. Keys: 1 to 9 and 0 for the steps, space to leap, arrows to look
around, S for slow motion, M for sound, H to hide the controls. Sound starts with the first click, since browsers allow it no sooner.

The size of everything is set in `src/dim.js`. The first, open-sea version is in `v06/` and at https://linglab.org/jawz/v06/.

A [MEGAzine](https://megazine.org/) production.

Typefaces, all under the SIL Open Font License: Archivo by Omnibus-Type (`assets/archivo-LICENSE.txt`), and for the MEGAzine mark a few letters each of Bowlby One SC by Vernon Adams (`assets/bowlby-one-sc-LICENSE.txt`) and Spline Sans by the Spline Sans Project Authors (`assets/spline-sans-LICENSE.txt`).
