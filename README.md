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
- `src/world.js` the sea: surface, light, haze, seabed, rock, kelp, sky, spray
- `src/creatures.js` the sculpted shark, its skeleton and the seal, and how the model moves them
- `src/jaws.js` the head linkage and bite sequence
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
(Tricas & McCosker 1984), in 0.985 s by default. Angles, the split of time
between movements and the ligament's slack are guesses, tagged as such.

The body bends on a vertebral column of fixed length (177 centra; the species
has 170 to 187): the swimming model gives the bend at each station and positions
are built by stepping along the column, so nothing stretches.

Still schematic: no fin skeletons, gill arches or shoulder girdle, and no
muscle. The bite follows a schedule and the body wave is prescribed; neither is
yet driven by muscle force.

## Not built yet

Measured seal vision and water optics, senses beyond vision, measured body depth, a spinal rhythm
generator with stretch feedback, physiology stores, second strikes and prey
handling, and resolved flow simulation to replace the fitted drag multiplier.
