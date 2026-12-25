# Amity Island, version 0.6

The first, open-sea version, from when this was called Jawz: a physics-grounded 3D great white shark, built from the published biomechanics.

Live at https://linglab.org/amity-island/v06/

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
- `src/world.js` the sea: surface, light, haze, seabed, rock, kelp, sky, spray
- `src/creatures.js` the sculpted shark, its skeleton and the seal, and how the model moves them
- `src/jaws.js` the head linkage, the jaw muscles and the bite
- `src/column.js` the body as an elastic column bent by muscle
- `assets/` meshes and textures; `tools/` the scripts that make them; `blender/` the meshes as a .blend
- `vendor/` three.js and its loaders, vendored so the page has no CDN dependency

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

## How it looks (v0.4)

![Four views: cruising, from below, a missed strike, first light](preview.jpg)

The shark and seal are sculpted, not scanned. `tools/sculpt.py` builds each one
as an implicit surface (lofted body sections, fins blended on with fillets,
carved gill slits, a jaw that opens, teeth) and meshes it. Body width follows
the same drone measurements the physics uses. Depth and taper were judged by
eye from photographs; at 4 m the sculpt displaces about 824 kg against 579 kg
from the tag length-mass relation, and the page says so.

The swimming model bends the mesh in the vertex shader: the body wave up to the
peduncle, then a stiff tail fin at the foil's own pitch.

The water uses the physics' own optics. Haze is the beam attenuation `waterC`
(the picture shows about a third of it unless "True haze" is on), light falls
with depth by `waterK`, and the light slider that sets the seal's odds also
sets the sun's height. Caustics come from a ray-traced pattern
(`tools/assets.py`); the light shafts are slices through the same pattern, so
they line up with the light on the animals. The belly is lit only by weak
upwelling light, which is what makes countershading work.

"Shark's eye" puts the camera at the shark's head, looking at the seal through
the model's true haze.

`blender/jawz.blend` holds the meshes for editing. To rebuild the assets:

    pip install bpy scikit-image trimesh pyfqmr scipy opencv-python-headless
    python3 tools/sculpt.py assets            # shark.glb, seal.glb, models.js
    python3 tools/assets.py <polyhaven dir> assets

Credits: boulders (Namaqualand boulder 03, 04, 05) and sand (Coast Sand 01)
from Poly Haven, CC0. Sea-surface normal map from the three.js examples (MIT).

## Skeleton (v0.5)

![Closed, open, x-ray of the head, x-ray of the body](skeleton.jpg)

The head is now built cartilage-first. `tools/sculpt.py` makes the braincase,
upper jaw, lower jaw, hyomandibula and hyoid as separate rigid parts, lays the
skin over them, and cuts the mouth along the surface where the tooth rows meet.
The layout follows published descriptions of mackerel sharks; it is not a scan.

`src/jaws.js` is the linkage. The braincase lifts about the occiput. The
hyomandibula swings from the otic capsule and carries the jaw joint. The lower
jaw turns about that joint. The upper jaw also hangs from it, and its front is
tied to the braincase by one midline ligament under the nasal capsules (the
lamnid arrangement in Wilga 2005), which is what limits protrusion. A bite runs
snout lift, lower jaw drop, upper jaw protrusion, lower jaw closure, snout drop
(Tricas & McCosker 1984), in 0.985 s by default. The start and end of each
movement now follow that film (see below). The ligament's slack and the size
of the jaw rotations are guesses, tagged as such.

The body bends on a vertebral column of fixed length (177 centra; the species
has 170 to 187): the swimming model gives the bend at each station and positions
are built by stepping along the column, so nothing stretches.

Still schematic: no fin skeletons, gill arches or shoulder girdle.

## Muscle (v0.6)

![Engine step, body bent by muscle, jaw open, jaw closing](muscle.jpg)

Two movements now come from force instead of a schedule. In both, a small
number of values are fitted to a published measurement and the rest are outputs.

**Lower jaw.** The closing muscle's volume and lever arms are measured from the
sculpt (519 cm3 a side at 2.5 m). Force is volume / fibre length x muscle
stress (250 kPa), with a Hill force-velocity curve. The jaw is a flap with its
own inertia, the water it carries, and drag.

| | Fitted to | Value |
|---|---|---|
| Closing-muscle fibre length | 0.3 t at the back teeth of a 2.5 m shark (Wroe 2008) | 24% of jaw length |
| Opening torque | 0.140 s to open at 3.5 m (Tricas & McCosker 1984) | |

| Output | Model | Published |
|---|---|---|
| Bite force at the back teeth, 6.4 m | 1.97 t | about 1.8 t (Wroe 2008) |
| Closing time, 3.5 m | 0.15 s | 0.22 s on bait (Tricas & McCosker 1984) |
| Opening time, 2.5 to 6.4 m | 0.11 to 0.24 s | 0.14 s at 3.5 m (fitted) |

The 6.4 m figure is close to a check of geometric scaling against another model
that also scales geometrically, so it is weak evidence. Snout lift (35
degrees) and upper-jaw protrusion still follow a schedule.

The jaw closes about a third faster than the film. The filmed bites were on
tethered bait, so 0.22 s is a ceiling on the fastest closure, not a measure of
it; a fibre speed of 3.75 lengths/s instead of the guessed 6 would match it.

**Bite timing from the film (v0.6.1).** Tricas & McCosker 1984 analysed 36
feeding bouts and timed eleven consecutive bites by one 3.5 m shark. The
schedule now uses their means (durations from the text, start times read off
their Fig. 6 to about 0.01 s):

| Movement | Starts | Ends |
|---|---|---|
| Snout lift | 0.02 s | 0.19 s |
| Lower jaw drop | 0.02 s | 0.16 s |
| Upper jaw protrusion | 0.225 s | 0.31 s |
| Lower jaw closure | 0.225 s | 0.44 s |
| Snout drop, upper jaw retracts | 0.58 s | 0.985 s |

Before this the upper jaw took 0.24 s to swing out and closure began at 0.41 s;
both were guesses and both were wrong. In a strike the bite now starts so that
full gape arrives as the mouth reaches the surface, which at breach speed is
about 1 m out, the distance the paper reports for bait.

The same paper gives a length-mass relation from 127 sharks, independent of
the one the physics uses. The two agree to 2% at 2.5 to 3.5 m and 8% at 6 m.

**Body wave.** `src/column.js` treats the body as an elastic beam in water
(reactive loading along the body, the tail fin as a lifting foil on a springy
stalk) bent by one muscle-tendon unit, solved in the frequency domain. The
"Bend the body from muscle" button swaps the drawn wave for this one.

| | Fitted to | Value |
|---|---|---|
| Muscle bending moment | tail-tip sway | 197 N m |
| Where the tendons insert | body wavelength | 0.82 of length |

| Output at cruise (1.08 m/s, 0.36 Hz) | Model | Compare |
|---|---|---|
| Sway at 0.38 of length | 1.51% of length | mako 1.34% |
| Muscle power | 115 W | swimming core's tail power 112 W |
| Thrust | 28 N | swimming core needs 60 N |
| Nose sway | 6.4% of length | no data; looks too large |

Two results to distrust. Thrust is about half what the swimming core needs:
either the real tail controls its own pitch (this one pitches passively), or
the core's fitted 4.1x drag is too high. And the head swings more than a real
shark's appears to, which points at the guessed stiffness of the front of the
body. Body stiffness (300 kPa), loss (0.2), lever arms and cross-sections are
guesses. The swimming physics still runs on the prescribed wave; the muscle
wave is drawn, compared and reported, not yet fed back into speed.

## Not built yet

Measured seal vision and water optics, senses beyond vision, measured body depth, active tail-pitch control, muscle for the snout lift and upper jaw, a spinal rhythm
generator with stretch feedback, physiology stores, second strikes and prey
handling, and resolved flow simulation to replace the fitted drag multiplier.
