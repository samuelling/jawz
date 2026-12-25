# Amity Island

A white shark of your own, in a glass cube of sea water 100 meters wide, simulated from muscle, water, light and smell.

Live at https://linglab.org/amity-island/

It was called JAWZ until December 25, 2026. That name was taken in the App Store, so the page and the app both changed theirs; the old address leads here.

![The tank with the reef standing in it, her head close up, a pup taking a mackerel, the crest of the reef under its kelp, a breach with a seal in her jaws, and her glowing wake at night](preview.jpg)

You name a newborn and look after her: find out what she likes to eat, give her something to do, teach her shapes and numbers and find out how well
she sees. She lives a week for every day of yours, whether the page is open or not. Forget her and she dies, and the reef below eats her down to the jaws.

The simulator is the rest of it. Watch a grown one hunt: seals slip off a raft, she waits in the dark below, picks one out against the light and
goes. Pour chum anywhere on the water and she has to smell her way to it. Steer her yourself, make her leap, shove the tank so that 540,000 tonnes of
water slosh, change gravity, peel her to muscle, bone and nerve, or turn the light out and let the plankton show you where the water moves.
https://linglab.org/amity-island/#simulator goes straight there.

## The page

Two modes, switched at the top left and built alike: a card that says who she is and how she is, and a few sections under it, one of them open. A
closed section says how things stand in it.

| Pet shark | | Simulator | |
| --- | --- | --- | --- |
| Feed | choose what she eats, and throw it to her; from 3 m, seals to catch and a dead whale | Behavior | hunt, smell or steer; a whole tuna or a dead whale for her; make her leap; skip the waiting |
| Play | ball, hoops, kelp, a light, a fish in ice, on a string or hidden in the reef, and waves | Tank | shove, grab, shake, gravity, light |
| Learn | the bell, and four lessons with two lit panels | Body | take the skin off |
| Reef | who lives there; drop it a fish; keep one of them company | Workshop | what if she were different, and every number |
| Growth | how long she is; let time go by; let her go | | |

*What?* at the top explains the whole thing. Click any fish, crab or seal and a tag says who it is and what it is up to; click the tag to go along with
it. Where you look from has its own row at the bottom and never changes anything else. What you set in the simulator stays set from section to section,
so she can be steered at dusk under the Moon's gravity with her skin off. Going back to your own shark puts it all back.

**On a phone or a tablet** the tank has the whole screen. Her name sits at the top and one row of words at the bottom, and after a few quiet seconds both
go. A touch brings them back. A word opens its menu, which takes about a quarter of the screen and leaves by itself; flick it down to be rid of it
sooner. Drag to look around, pinch to go in or out, touch her to stroke her. With Feed open, a touch on the water throws a fish there. In Safari, Share
and *Add to Home Screen* gives it the full screen and an icon, and after that it also opens without a connection (`sw.js`).

## A shark of your own

**Food and growth** (`src/pet.js`). Her books are kept in kilograms and megajoules. How big a liver is and what it holds come from wild white sharks
(Pethybridge 2014); what she burns, and the 27% of her food that is lost, from the young ones kept at the Monterey Bay Aquarium (Ezcurra 2012); how
much a stomach takes, from makos. Flesh is added no faster than she can lengthen, fat is what is left over, and between meals she grows on the fat.
The growth limit was set by the length of the aquarium's first shark, a female that went from 1.52 m to 1.94 m in 198 days (model 1.93 m). Two males
were left out as a test: 1.73 to 1.96 m in 137 days (model 1.96 m) and 1.45 to 1.78 m in 162 (model 1.79 m). All three were plumper than the model
lets them be, by 6 to 14% of their weight. They ate 1.6% of their weight a day; the model eats 1.6 to 1.8%.

**What she eats** (`src/food.js`). Mackerel, salmon, sablefish, squid, skate, tuna and, from 3 m, whale blubber, each with its own worth: 4 MJ in
a kilogram of skate, 7.4 in what the aquarium fed, 28 in blubber (Semmens 2013). Young white sharks in the wild eat mostly fish and pick rays off the
bottom, and the bigger ones eat fatter (Grainger 2020). She was born with likes and dislikes, which you find out by feeding her. The same thing every day
wears off until she spits it out, and on one food alone she makes up to a quarter less of it. That last part is a guess about white sharks.

**Prey too big to swallow** (`src/whale.js`, `src/toys.js`, `src/hunt.js`). From 2.5 m a tuna goes in whole, as much as three helpings, and she bites it
apart, tail first, while the rest sinks. From 3 m, the length at which white sharks turn to mammals (Tricas & McCosker 1984), there are seals, alive, on a
raft: she has to catch them from below as the grown one does in the simulator, and mostly does not. And there is a dead whale, a young humpback 8.6 m
long. It falls in with a crash, floats belly up and rocks on the waves. How she feeds on it follows what was seen at whales in False Bay (Fallows 2013). She
circles it slowly and mouths it before she bites in earnest, begins at the tail stock and works her way along the body, and shakes her head from side to
side for some 15 seconds until a piece tears loose, with her eyes not rolled back, for this prey does not fight. A shark of 4.5 m was seen to take 20 kg at a time,
and so does she, which fills her in four or five bites. Now and then she spits a piece out and comes straight back for another. Every bite stays in it as a
hollow, and she returns to it when she is hungry, also while the page is closed. After four of your days the keepers lift it out. Gulls come for their
share. What is made up is how she lines up on it: she needs a run of three lengths to come in straight. At the real ones there were up to 40 sharks at once, and
the small ones kept their distance.

**What she wants** (`src/pet.js`, `src/toys.js`). Hungry, she swims laps at the top where fish came from last. Full, after about six helpings, she lets
them sink. A ball, a hanging bed of kelp, a hoop, a light in the dark, a fish on a string and the school hold her interest for a
minute or two each and win it back with rest. A fish frozen in ice floats and thaws in three minutes, or cracks sooner if she tries her teeth on it. One
hidden in the reef she cannot see: she has to smell her way to it, with the same nose and the same current as in the simulator, before the crabs have it.
She goes through a hoop out of curiosity; feed her within ten seconds of it and she will do it again to be fed, and in time through three in a row. Whether sharks play is argued about; that they lose interest in what is always there is measured, in smaller species. The bell is learned
from how surprising each fish is (Rescorla and Wagner's rule): four rings that bring one and she comes, quicker than the thirty or so lessons young
Port Jackson sharks took (Guttridge & Brown 2013), for the sake of your patience. Rings that bring nothing are slowly forgotten. She can learn to
ring it herself, as lemon sharks did for Eugenie Clark in 1959.

**Lessons** (`src/lessons.js`, `src/board.js`). Two lit panels hang in the water, there is fish behind one of them, and she has to work out which, ten
times to a session. She has learned it when seven of ten are right three sessions running, the rule used with small sharks. *Shapes*: a square against a
triangle (after Fuss, Bleckmann & Schluessel 2014). *Dots*: more against fewer, with the sizes mixed up so that only the number helps; bamboo sharks told
five from three and not five from four (Kreuter 2021). *Bars*: a grating that gets fainter once she knows the job, so that her results draw the curve
that says how little contrast she can see. *Switch*: the rule turns round, again and again (Daniel 2020). Each choice is a draw between what her eyes make
of the panels and what the panels have been worth so far; each fish, or none, moves that worth by a part of the surprise. How fast she learns, how good
she is with numbers and how well she sees were settled by chance the day she was born, within what smaller species do, and are written nowhere on the
page. Of a few hundred simulated pupils the middle one learned shapes in four sessions, and the threshold read off the curve came out within half an
octave of the true one for most. *Save the results* writes every trial to a table. Nobody has taught a white shark any of this.

**Neglect.** In your days:

| | newborn, 1.4 m | 2.5 m | 4 m |
| --- | --- | --- | --- |
| Never fed: dies on day | 9.5 | 14 | 19 |
| Fed every day, never played with: off her food from day 3, refuses it from day 9, dies on day | 16 | 23 | 32 |

Unfed, she burns the oil in her liver, and sinks more as it goes, which tags have shown in white sharks crossing an ocean (Del Raye 2013). Then she
burns muscle, and dies when 30% of it is gone, which is a guess. The newborn loses 0.5% of her weight for each day of hers; starved young lemon
sharks lost 1.1% (Cortés & Gruber 1994). That having nothing to do puts her off her food is an invention. A minute or so with the ball mends it.

**The little reef** (`src/eco.js`; built by `tools/reef.py`, grown and drawn in `src/reef.js`, `src/reefgl.js`, `src/sea.js`, `src/kelp.js`). A
drowned headland that fills a third of the tank. Its crest stands 10 m below the surface toward the back; from there spurs, gullies and ledges run
down to boulders and sand, and the deep half is left to her and the seals. The script lays out the ridges, wears them with running water and sliding
stones, breaks them into blocks along tilted beds, and lets the loose sand settle. It is the cool kind of reef found off California: giant kelp,
strawberry anemones, hydrocorals, sea fans, red weed, urchins, bat stars, rock crabs and seven kinds of fish. It lives on light, on what she
drops and on her dung. Every animal has to walk or swim to its dinner; those that find some breed and those that find none waste away. Left to
itself for a month it keeps about nine crabs and nine stars; with one good feed a day, twenty and forty. Urchins stay in their cracks while the kelp
sheds enough for them and come out to graze the living plants when it does not (Harrold & Reed 1985).

**Its fish** (`src/shoal.js`). Blacksmiths hang up in the water by day, picking plankton, and sleep each in its own crack at night, where their dung
feeds the reef (Bray, Miller & Geesey 1981). Señoritas pick over the kelp and clean the blacksmiths. A garibaldi keeps one patch of rock, and a male
weeds and guards a nest of red algae (Clarke 1970). Sheephead crack urchins (Hamilton & Caselle 2015), opaleyes graze in a band, kelp bass stand among
the fronds and mostly miss, and gobies the size of a thumb sit under the urchins (Hartney & Grorud 2002). They fear her by how fast and how near she
comes. Who does what comes from those papers, of which only the abstracts were read; how often and how fast is chosen to look right. The 640 mackerel of
the big school (`src/school.js`) each mind only their neighbours and her.

**Dung.** Within a minute of a meal she lets go what is left of the last one, in a cloud. Small fish take what they can and the rest feeds the rock.
Grey reef sharks at one atoll were worked out to drop up to 51 kg of nitrogen a day (Williams 2018, corrected 2019).

**After she dies** she sinks into the sand bowl and is eaten. A 28 kg body is bare in five or six of your days and gone but for the jaws in nine; a
640 kg one takes three weeks. That is slow for a carcass, on purpose. On the deep-sea floor one of 28 kg usually lasts about three days, but
scavengers are put off by shark, and one 23 kg shark went at 0.4 kg a day (figures gathered by Higgs 2014). The skeleton is only cartilage and goes
too. While you watch, they eat in turns. A fish finds a stretch where nobody else is, comes in slantwise, tugs, backs off and makes room; crabs and
bat stars draw up along her side by side. The next shark swims over what is left.

## Her looks

**Shape** (`tools/sculpt.py`). Sculpted in code as one smooth solid, 250,000 triangles, from published landmarks, the measured heads of two newborns
(Kabasakal & Gedikoğlu 2008) and photographs of living white sharks on Wikimedia Commons, which were looked at and not copied. Her eyes grow more
slowly than she does, so a pup's look bigger.

**Skin** (`src/skin.js`, `tools/skin.py`). The painting holds only broad shapes: tone, scars, where grey stops. The rest is worked out for each
pixel, so it stays sharp with the camera against her: the ragged edge between grey and white, scales, pores on the snout, five gill slits that open
as she breathes, nostrils, gums and teeth, frayed fin edges, a film of water when she is in the air. Her eye rolls back when she strikes, as in the
films Tricas and McCosker described in 1984. She lifts her head about half as far for a fish as for a seal: they saw only slight lifts on small
baits, and how slight is a guess. The *Close up* button, or scrolling in, brings the camera to her face; turn it and it goes round her the long way,
from nose to tail.

**The seals** (`tools/seal.py`, `src/sealrig.js`, `src/seals.js`). One sculpted fur seal on eighteen bones: they sit up on their fore flippers, sleep,
scratch and look about on the raft, and row with both fore flippers in the water. Fur is short shells of hair, plush when dry and sleek when wet. The
raft is solid, so the only way back onto it is over its edge: two metres down and a few metres off a seal turns up in one long curve and leaves the
water at 64 degrees, as fast as a leap of 1.15 m takes under whatever gravity you set. On Jupiter that is more than a seal has, and most tries fail.
The shark cannot swim through it either: cruising near the surface she goes under it, and if a chase carries her into it, it stops her and rocks.

**The whale** (`tools/whale.py`, `src/whale.js`). A young humpback sculpted in code from published proportions and photographs: pleats from chin to navel,
knobs on the snout, long scalloped flippers, a stained white belly coming away in patches. A bite is a bowl pressed into the mesh; the shader then works out
for each pixel whether it looks at skin, at thick white blubber or at the meat under it.

**The hall** (`src/hall.js`, `tools/people.py`). A dark hall, 250 m high, with the tank in the middle, a railing with lamps round it, and visitors in twos and
threes who turn their heads after her. *Hall* among the views puts you on the floor beside them.

**The gulls** (`tools/gull.py`, `src/gulls.js`). Every minute or three one western gull, or a pair, comes down through the roof and settles on the rim,
the raft or the water, where it rides the waves. It preens, naps, calls, and may steal a small fish that floats too long. It leaves by itself, or in a
hurry when she comes up under it. Tagged white sharks do look into birds and floating things (Hammerschlag and others 2012).

**The fish and the ground** (`tools/fish.py`, `tools/ground.py`). Twelve fish bodies are modelled and painted by a script from proportions in photographs and
field guides. What covers the rock is five tiles of thousands of small modelled things laid on one another: turf, pink crusts, anemones, silt, shelly sand.

**Sound** (`tools/sounds.py`, `src/sound.js`). Nothing is a recording. Splashes and wash are thousands of ringing bubbles, each at the pitch its size gives it;
gulls, seals and pups are a buzz through a throat with moving resonances; a reef crackles because snapping shrimp do. A sound-recognition network
(YAMNet) served as a second ear while they were tuned: it hears the wash as ocean, the gurgle as gurgling, the bell as a bell. The beds follow the
water that is really moving, single sounds come from where they happen, late if far off, and the ear goes dull when the camera crosses the surface.

## What is simulated

**Her body** (`src/body.js`). Eleven rigid links, ten sideways hinges, free in three dimensions. Muscles pull,
tissue resists, water pushes back on every link and fin: added mass, skin friction, cross-flow drag, lift
with a delayed wake on the tail, slamming at the surface, buoyancy that switches off in air. Nothing about
the swimming is prescribed. Speed, the body wave, turning, coasting and leaping are what is left when the
forces are added up. Steps of 1/720 s; halving the step changes the speed by a tenth of a percent.

**Her nerves** (`src/nerve.js`). A spinal rhythm generator with stretch feedback sets the beat. At a slow beat her body is stiff for the pace and bends only
as it is told, so the wave has to be in the command; in a sprint the body and the water make most of it. So there are two patterns of muscle, fitted once
each, and she slides from one to the other with the beat. Reflexes steer, bank and trim with the pectoral fins, and keep them just short of stalling. For a
steep change of course she rolls and bends into it.

**The hunt** (`src/hunt.js`). Nothing is a scripted scene. Eight seals swim loops from a raft. She sees one only if its contrast against the
surface beats her threshold for that light, distance and size; each glimpse is noisy, and a simple tracker guesses where the seal will be by the
time she could reach it. The run-up, the speed at the surface and the height of the breach come from her muscles. Seals glance down now and then
and feel the water she shoves ahead of her; one that notices in time jinks. Their loops keep to deep water, and she leaves alone what swims over
the reef, where she could not come up from the dark. In eight hours of simulated hunting in calm water, with the reef in the tank, she struck 344
times and caught 171 (50%; give or take 5), at 4.3 m/s on average. At Seal Island, wild sharks caught 47% (Martin 2005). How watchful the seals are
was fitted to that figure, so it is not a prediction. (`node test/measure.mjs hunt` with 9000 and 9100 after it, four hours each.)

**Chum and smell** (`src/scent.js`). A bucket of chum and a hung bag of fish become parcels of juice carried by the same water that moves everything
else: a slow current, the slosh, passing bodies. Each spreads and thins until it is below what a shark's nose can register. She has two nostrils and
no other knowledge of where the source is. She turns to the side that smells it first if the other follows within about half a second, swims up the
current while she smells it, turns back when she loses it, then casts from side to side. The rules come from experiments on smaller sharks, mostly
smooth dogfish; how a white shark does it has not been tested. Started 28 m down-current, she found the bait in 52 of 60 tries, in 48 of 60 with one
nostril plugged, in 44 of 60 in still water, and in 3 of 20 with her lateral line switched off.

**The water** (`src/slosh.js`). The surface is a sum of 20,736 natural modes of a square tank, each an exact
oscillator, so waves have the right speed, bounce off the glass, and drive the right flow underneath. Tilting
or shoving the tank turns gravity sideways. Shaking it up and down makes Faraday's standing waves appear on
their own. Extra damping of steep water is a modelling addition, and in the simulator wave dampers switch on unless you are in its Tank section or shoved it in the last 40 seconds. Ripples shorter than the modes can carry are a repeating pattern.

**The overflow** (`src/slosh.js`, `src/life.js`). Water standing above the rim leaves at the rate of flow over a weir,
taking its volume and momentum out of the tank. Outside it is in free fall, 101 m down, so on Earth it lands four and a half
seconds later. The level drops by what was lost and is topped up slowly.

**Her wake** (`src/sim.js`). Each half beat, the push the tail gave the water rolls up into one vortex ring with
exactly that momentum. The rings carry the plankton. At night plankton flash where water is sheared.

**Light** (`src/glsl.js`, `src/view.js`). Every pixel is traced through glass and water: Snell's law at each face,
total internal reflection off the side walls and the underside of the surface, partial reflection inside the
critical angle, absorption that takes the reds first, which is why blood looks red near the surface and dark green below. Sunlight is bent through the
moving surface and gathered into the bright net on the sand; the same map lights the shafts and her back, and she and the raft cast shadows through it. The water scatters light as well, so the net on the rock and the edges of shadows soften with depth. One liberty is taken: seen from inside, a wall more than some 11 m off is not drawn, and the sea seems to go on. Raw WebGL2, no libraries.

**Her jaws** (`src/jaws.js`). A linkage of braincase, upper and lower jaw, timed from film (Tricas & McCosker 1984). When she closes on nothing the snout comes down sooner than it does over prey, which is a guess. While she holds something, they shut only as far as it lets them: teeth in, gums bare, snout up.

**The camera** (`src/director.js`). Under her while she stalks, at the surface for the strike, below again for what follows. Drag the picture, or pick another view, and it lets go. `src/follow.js` is the one that keeps her company.

## Where the numbers come from

Every parameter in `src/params.js` carries a tag, shown under Workshop, Every number:

| Tag | Meaning |
| --- | --- |
| W | measured in white sharks |
| R | borrowed from a relative |
| M | modelling assumption |
| F | fitted here, once |
| G | guess, no data found |

The 38 papers it leans on most are listed on the page itself, under *What?*, each with its link (`src/papers.js`).

## Known limits

- Your own shark is a model of a white shark's body with guesses for its spirits. White sharks do not keep: the longest stay at Monterey was 198 days.
- The reef's numbers are rough figures for such animals, set so that it thins and thickens over weeks. Strawberry anemones are drawn several times life size.
- What a white shark can learn, how many she can tell apart and how faint a pattern she sees are borrowed from small sharks. Fuss 2014 and Daniel 2020 were read as abstracts only.
- Nobody has measured what a white shark's dung does for a reef, or how fast a white shark's body is eaten in shallow water.
- Much of the hunt and most of the search for scent rests on guesses or on other species. The tags say which.
- She strikes at a flatter angle than tagged sharks do: about 51 degrees on average against about 75. Told simply to leap, she goes up at 76.
- Her head turns with every beat, about 9 degrees to each side at rest and 7 at a brisk pace. In two kinds of shark a meter long it is 7.5 (McComb 2009);
  nobody has measured a white shark's. In a sprint her snout swings 8% of her length from side to side, and nothing measured says whether that is right.
- The surface is linear: crests do not curl or break. Spray and foam are drawn where they would. A shove hard enough to
  send water over the rim is well past where linear waves are accurate. There a crest is flattened off just above the
  glass and a trough 28 m down, where a real wave that tall would have fallen over.
- Scent parcels are round and smooth. Real plumes are torn into filaments, which matters to how animals follow them.
- The shape is sculpted from photographs and published landmarks, not scanned. At 4 m it displaces about a
  tenth more than the tag length-mass relation gives. Head cartilages and nerves are laid out from descriptions.
- She is one shape at every size but for the eyes. Real pups are proportioned a little differently.

## Working on it

    python3 -m http.server          # then open http://localhost:8000
    npm test                        # water against theory; swimming, hunting, smell, growth and hunger against field and lab numbers; lessons, toys and foods; whale and tuna; the reef's books; the gulls. About a quarter of an hour
    node test/measure.mjs           # every number quoted above
    python3 tools/sculpt.py /tmp/out 0.0010 shark ; python3 tools/skin.py assets ; python3 tools/reef.py assets ; python3 tools/seal.py assets ; python3 tools/fish.py assets ; python3 tools/ground.py assets ; python3 tools/people.py assets ; python3 tools/people.py assets crowd ; python3 tools/gull.py assets ; python3 tools/whale.py assets ; python3 tools/sounds.py assets
    python3 tools/shots.py out.jpg '[{"step":3}]' 1280 760       # headless stills; add --pet, --phone (393 852) or --webkit (Safari's engine)

Your shark, the reef and the sharks before her are kept in the browser's own storage on this device (`jawz.pet`, `jawz.reef`, `jawz.past`: the old name, so that nobody lost a shark over the new one) and sent nowhere.

`?low` asks for the lighter settings used on phones, and `?low&plain` for lighter ones still. Keys: 1 to 5 for the sections, space to throw a fish or leap, arrows to look
around, S for slow motion, M for sound, H to hide the controls, ? for what all this is. Sound starts with the first click, since browsers allow it no sooner.

Behind *Filling the tank*, everything is drawn once, one new thing after another (`rehearse` in `src/app.js`), because iOS takes the graphics away from a page
that keeps them busy for five seconds. Whatever is made only once has to be made before that. If the graphics are taken all the same, the page starts over with
her in it, and with the lightest settings when it happens again within five minutes.

**The app** is in `ios/` (`Jawz` in its files, *Amity Island* on the phone): this page, packed whole into an app for iPhone and iPad, so it needs no connection at all. `src/host.js` is
the page's side of it. It does five things a page in Safari cannot. It keeps her books in a file of its own, since what a browser stores for a page may be
cleared after a week without a visit. It knocks in the hand when she meets the glass, bites or comes down on the water. It hands pictures to the share
sheet, and keeps the screen lit while you watch. And if you ask for them, it sets up to three reminders when you put her down, worked out on the device. The
workflow *iPhone app* builds it and goes through every screen on a simulated iPhone and iPad; it is started by hand. A Release build is left
unsigned on purpose: the upload to TestFlight signs it. Signed while building, every upload from one of GitHub's Macs would make one more
development certificate, and an Apple account can only hold so many.

The size of everything is set in `src/dim.js`. The first, open-sea version is in `v06/` and at https://linglab.org/amity-island/v06/.

A [MEGAzine](https://megazine.org/) production.

Typefaces, all under the SIL Open Font License: Archivo by Omnibus-Type (`assets/archivo-LICENSE.txt`), and for the MEGAzine mark a few letters each of Bowlby One SC by Vernon Adams (`assets/bowlby-one-sc-LICENSE.txt`) and Spline Sans by the Spline Sans Project Authors (`assets/spline-sans-LICENSE.txt`).
