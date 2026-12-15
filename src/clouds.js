// The clouds: a painted sky hung inside the sky.
//
// WHY THIS EXISTS. The atmosphere shader paints a clean gradient and a sun, and nothing else. Out of doors
// that empty blue is the biggest plain thing in the Villa: it fills the top third of nearly every standing
// view and it never changes, so the whole garden sits under a sheet of blue glass. Real sky over this coast
// in the afternoon is a scatter of cumulus, bright at the edges and grey under the middle, and it is what
// gives the far half of a picture anywhere to be.
//
// HOW IT IS MADE. One sphere, 840 m across, inside the 900 m sky box so it is always nearer the eye than the
// sky is, wearing a canvas painted with the whole sky at once: 360 degrees of compass across the width and
// 180 degrees of elevation down the height, so one pixel is the same angle whichever way it runs (5.69 of
// them to a degree, both ways). The sphere's own texture coordinates are laid out again to match: `u` is the
// compass point a vertex leans to, `v` how far above the horizon it points.
//
// WHAT IS PAINTED, and why it is not just blobs.
//
//   coverage  soft puffs gathered into clouds, in a band that sits low — from about three degrees up to
//             thirty — and thins out overhead. Two reasons for the band: it is where cloud actually is in
//             fine weather, and an even spread of pixels is not an even spread of sky. Near the zenith one
//             row of this canvas covers a thin slice of a big sphere's worth of sky, so the same paint that
//             makes a scattered horizon makes a solid lid overhead. So the weight falls away with elevation,
//             and the lid never forms. Each cloud is also widened in compass by one over the cosine of its
//             elevation, because that is how much sky there is to the degree up there; left out, a high
//             cloud comes out as a spoke wheeling out of the zenith.
//   squads    the heaps are dealt into eight squads round the compass with clear sectors between them, because
//             an even spread of heaps puts cloud at every bearing and the picture is then a DECK however honest
//             the area is. See the squads where `cloudField` begins.
//   raggedness
//             a little noise is added to the coverage before it becomes alpha, so an outline is broken instead
//             of traced. See RAG_BROAD.
//   shading   every cloud is darkest where it is THICKEST, which is what a cloud base looks like from under
//             it: the light has crossed the whole cloud to get to you. So the coverage is summed down the
//             canvas, zenith to horizon, one column at a time, and that running total — the depth of cloud
//             overhead — is turned into light with one exponential. Thin wisps stay bright, fat middles go
//             grey, and the rims where a cloud thins catch the most light, all of it out of one number and no
//             hand-worked shading. The arithmetic is done in linear light, because that is the only place an
//             absorption makes sense, and put back through sRGB on the way to the canvas, which is where the
//             sampler takes it out again.
//   the walk  and that is only half of it, because the depth above says nothing about which WAY the lamp is.
//             The shader walks out from each point toward the lamp and adds the cloud lying in the way, so a
//             heap's sunward side is lit and its far side is in the shadow of its own mass — see the walk in
//             the fragment shader and SHADE_MIX at the head of this file. Only the lamp's share of the light is
//             walked: the blue of the sky all round the cloud comes in from every side at once.
//
// WHY NO CANVAS DRAWING. The coverage is computed in JavaScript, one soft puff at a time, and written out
// once. Painting it with a thousand radial gradients and reading the canvas back was tried first, and in
// this browser the read came back all zeroes on a canvas this size while the drawing itself went through:
// `getImageData` reported no cloud at all — with and without `willReadFrequently`, which is what every other
// painted canvas here asks for — so the shading pass had nothing to shade and the map went to the sky black
// on one channel and right on the other. Nothing in the console said so. `tools/cloudmap.js` is the probe
// that found it, and it is how the finished map is looked at now.
//
// WHY THE COLOUR GOES IN AS EMISSIVE. A plain material with its lighting switched off shows its emissive and
// nothing else — which is why the beam of the torch in `src/materials.js` is painted with emissive too — so
// the canvas is laid on the emissive slot, where its shading survives, and on the diffuse slot as well,
// where all that is read off it is the alpha the blending cuts the sky with. With the canvas on the diffuse
// slot alone the sky drew every cloud in the shape it was cut and the colour of a hole in it.
//
// THE STARS RIDE ON THE SAME DOME. `src/stars.js` paints a second map on the same layout and the shader adds
// it after the cloud has been cut out of the sky, so a star behind a cloud is dimmed by the same alpha that
// lets the sky through and a star in clear sky is not. That is the whole reason it is not its own mesh: two
// transparent domes at infinite distance are sorted by their distance from the eye, which for both of them is
// nought, and a star drawn in front of a cloud is a hole punched in the cloud.
//
// WHY THE BLENDING IS PREMULTIPLIED AND NOT THE ORDINARY KIND. To add light to a sky that is already drawn —
// which is what a star does — the frame has to be left alone where the map is empty and have the light added
// where it is not, and the ordinary blend multiplies everything the shader writes by the coverage. So the
// shader does its own multiplying by the coverage and the material is switched to `ALPHA_PREMULTIPLIED`,
// which asks the card for `source + destination * (1 - source alpha)`. Laid out: the frame gets the cloud
// times its coverage, plus the stars, plus the sky through what is left. It is the same arithmetic the old
// `ALPHA_COMBINE` did for the cloud alone, with one term added.
//
// WHY THE NIGHT WANTS A FLOOR. At half past nine the cloud used to come out DARKER than the sky it was in
// front of: L 23 against a sky at L 31.5, measured on the standing camera (tools/boxread.js on
// `pictures/tmp/ns-s.png`). A cloud at night is lit by the only lamp in the sky and it hides the dark sky
// behind it, so it cannot be darker than that sky: `NIGHT_SHARE` below is how much of a noon cloud's light a
// moonlit cloud's darkest part writes, and the shader takes the brighter of that and its own day shading.
// Near the moon it is worth more again — the same forward scattering that makes a cloud near the sun glow
// — and that arrives as the moon's own direction, read off the canvas coordinates the dome is already wearing.
//
// The classic sky moves one layer of clouds and stars together. By default skyLayers.js
// uses this same map for the lower clouds and shades a slower layer above it. Both skies
// use the same light table and the same dome in the reflections.

import { texture } from "./textures.js";
import { randomGenerator, spaceNoise } from "./noise.js";
import { skyLayers, skyPhase } from "./skyLayers.js";
import { starBytes } from "./stars.js";
import { poly } from "./mesh.js";

const { ShaderMaterial, Color3, Constants } = BABYLON;

// The painted map: the whole sky, flat. Square pixels in DEGREES, which is what lets one soft round puff
// stand for a round cloud at any height instead of a tall one at the horizon and a flat one overhead.
const MAP_W = 2048;
const MAP_H = 1024;
const DEG_PER_PX = 360 / MAP_W;

// How far out the dome hangs, in metres. The sky box is 900 across, so the whole sphere is inside it and
// nothing painted here can ever be drawn in front of the sky it hangs in.
const RADIUS = 420;

// The hour the Villa ships at, whose sky the atmosphere shader writes as 0.205. How bright a cloud is, is
// measured against that one hour, so `lum` out of the day's table is the yardstick.
const SHIP_LUM = 0.205;

// How much raw light the top of a cloud writes, where the clear sky at the same hour writes about a tenth of
// it and a sunlit plaster wall about 1.2 (tools/rawlight.js, half past five). Cloud, sunlit stone and the
// blue between them are all daylight arriving at one eye, so this puts a bright cloud top among the sunlit
// stone — and under the bloom's 1.6, past which the whole sky would smoulder.
//
// 1.25 stays, because every dusk and night number in this file was weighed against it and it is the yardstick
// the afterglow and the Belt of Venus are measured with. What was wrong was not the yardstick but the claim
// that a noon cloud is worth one sunlit wall: it is worth more than that, and how much more is what the lamp
// law under CLOUD_LIGHT is for.
const CLOUD_LIGHT = 1.25;

// HOW LOUD A CLOUD IS: the sun, not the paleness of the sky.
//
// This used to be `w` — the hour's SKY loudness over the shipped hour's — with a "noon lift" multiplied in to
// put back what that yardstick took away, and both are gone now, because they were one mistake and a patch on it.
// `lum` is a knob on the atmosphere shader, and since the last session dimmed noon's dome from 0.205 to 0.105 to
// get the blue of the sky back, it has run 0.105 at noon, 0.15 at half past three and 0.22 at half past five:
// measured that way a cloud is TWICE AS LOUD at half past five as at noon, which is a property of the haze and
// not of the sun. Multiplied out at the shipped hour, a cloud's crown wrote raw light of 2.6 against a tone curve
// that runs out at a third above one and a bloom that starts at 1.6: the crown was off the top of the picture and
// the foot behind it, and no amount of shading baked into the map could show.
//
// So a cloud is now lit by the lamp that lights it. `CLOUD_FLOOR` and `CLOUD_CLIMB` below set the lamp's part:
// the sine of its height over what it is worth sixty degrees up, climbing from 0.42 on the line to one overhead.
// It is floored and not cut off at nought because a cloud is a long way up and catches light the garden does not.
// `CLOUD_SKY` is the part of a cloud's light that comes from the blue all round it rather than from the lamp,
// which is what keeps the side turned away from a gone sun from going soot. The two are multiplied by the night
// cut as before, so a moonlit cloud stays a tenth of a noon one and `floorLight` goes on deciding the night
// picture it was measured against.
//
// What that costs and buys, hour by hour, read out of `tools/cloudprobe.js`: the tint was 1.54 at noon, 2.20 at
// half past three and 2.69 at half past five — a day that gets louder towards evening, which is nonsense. It is
// now 2.23, 2.23 and 1.99: a cloud is brightest between noon and half past three and a shade down at five, and
// it stands out MORE as the hours go on because the sky behind it is going down faster than it is. Under the
// afterglow it falls to 0.43, where the dusk's own lamp (0.30, on the sunward side only) takes over. Those five
// figures are `tools/cloudprobe.js` read off this build at noon, half past three, half past five and half past
// seven; the last row is the only one with `gather` up, which is why its `to the lobe` is 0.720 of the sun's
// share and not nought. The sky's part of a cloud's light, `CLOUD_SKY` below, was set at 0.45 because at that
// share the dusk heaps kept their copper rims and lost their soot.
const CLOUD_FLOOR = 0.42;  // what a lamp on the line is worth on the top of a cloud
const CLOUD_CLIMB = 0.58;  // and what more a lamp sixty degrees up or higher adds to it
const CLOUD_SKY = 0.45;    // the blue all round the cloud, in hours of pale sky

// THE NOON LID: why a cloud with the sun straight overhead was the flattest one in the day.
//
// `tools/skybands.js skycrown --hour 12.4` marks every band FLAT: the crown's own light 198 and the belly 190,
// MASS 8 to 24 where a heap is asked for forty. It is not a lack of detail in the field — the field has a
// lit top and a shaded foot. It is that at noon the cloud is the brightest thing in the world by a third, and
// the tone curve (`src/tone.js`, knee 0.5) flattens everything above the knee: a fifth more light up there is
// worth two bytes. The whole cloud lands in the last forty bytes of the picture and the sky's blue sits fifty
// below it, so the mass has nowhere to be a mass.
//
// The ladder, taken at the crown with `?cloudlit=` — which scales exactly this light — band 41-47 degrees:
//
//     cloudlit 1.0   cloud L 181  belly 178  crown 206  MASS 28
//     cloudlit 0.8   cloud L 172  belly 162  crown 194  MASS 32
//     cloudlit 0.6   cloud L 161  belly 150  crown 178  MASS 28
//     cloudlit 0.45  cloud L 140  belly 118  crown 162  MASS 44, and the cloud is no longer brighter than the
//                                                    sky beside it (delta -2), which is the one thing CLOUD_FLOOR
//                                                    forbids
//
// So the cure is a sweet spot and not a direction: a cloud 0.85 as loud at noon is out of the shoulder and
// keeps its crown, and any dimmer and it stops standing against its own sky. The cut is applied ONLY while the
// sun is high — nought by 38 degrees of elevation, the whole of it by 67 — because every other hour of this day
// has been measured to pieces and the money view at half past five has the sun at 24 degrees, untouched.
const NOON_CUT = 0.15;
const NOON_FROM = 0.62; // sin of the elevation where the cut begins: 38 degrees
const NOON_TO = 0.92;   // and where it is whole: 67 degrees

// THE SCALE. The three shares above say how a cloud's light is DIVIDED — between the lamp and the blue all round
// it — and this says how much light there is, in the units the tone curve reads. It was fitted at 1.45 against
// the shaded face of a heap in the shipped hour, and 1.45 is what the Villa wore while the belly shading was
// broken: a cloud whose own light ran from 0.26 to 0.9 came out of the curve at L 202 to L 254, which is a pale
// wash with a clipped top, and the fitted "L 152 foot against a sky at L 112" was never actually what a picture
// showed (`tools/skybands.js` reads that picture and says 202 against 140).
//
// Nought point nine five is the number that puts the crown under the clip and leaves the belly below the sky
// beside it. On the west stand at half past five the cloud's own light runs 150 to 250 against a sky at 148 to
// 160; at 1.30 the crown was pinned at 254 in every band and the foot came up with it; at 0.80 the noon heaps
// went the colour of wet slate. `tools/cloudfield.js` weighs the same thing in the bake, where no curve is
// involved, in about three seconds.
//
// What it does NOT touch is the night. `NIGHT_SHARE` and `floorLight` hang off `CLOUD_LIGHT` and not off this,
// which is why half past nine came through this change byte for byte where it was.
const CLOUD_DAY = 0.95;

// FORWARD SCATTER: how much louder the part of the sky the sun stands in is, and how wide that quarter is.
//
// WHY IT EXISTS. A cloud has one light for the garden and another for the eye. The garden sees a heap away from
// the sun lit by the sun; the eye sees the same heap from the other side, and a heap between the eye and the sun
// is lit from behind and glows — the drops throw the light on past themselves. Without this the Villa's clouds
// were the same loudness at every bearing, and the half of the sky the sun stood in was the dullest half of the
// picture.
//
// HOW IT IS CUT — and it is cut by ANGLE, not by bearing, which is this session's mending.
//
// It used to be `pow(0.5 + 0.5*cos(az - sunAz), 1.6)`: a lobe in the compass alone, ignoring how high either
// party stands. Two faults came out of that, and the second is the pink bruise the master's eye caught in
// `pictures/4001-skyline.png`:
//
//   the ANGLE between the eye's ray and the lamp is what forward scatter answers, not the gap in bearing. A heap
//     overhead with the sun fifteen degrees from the zenith on the far side is 25 degrees from the lamp and ought
//     to glow; the compass lobe read it as 180 degrees away and gave it nought, while a heap on the horizon
//     seventy degrees off in bearing but sixty-four degrees off in ANGLES got half the peak.
//   and the add was added to every pixel the dome covers, in the sun's undiluted colour, whatever the heap
//     thought of that light. A belly in its own mass's shadow kept the whole of it — light it never received.
//     `tools/skybands.js`, with its coverage arithmetic mended, read the result out of the half-past-five frame:
//     the cloud's OWN red minus blue was **+30 on the shaded quarter and +8 on the lit quarter**, in the band
//     ten to sixteen degrees up. Backwards. A shaded face sees the blue of the sky and nothing else, so it owes
//     to be COOL; a warm belly is forward scatter lying about a lamp that light never reached.
//
// So the lobe is now the phase angle (`towards` — the cosine of the angle between this patch of sky and the
// lamp, which the dome already computes for the moon's glow), and its exponent went 1.6 → 3 because a phase lobe
// measured in true angles has to be narrower to claim the same quarter: forward scatter is strongly peaked, and
// at a right angle from the lamp it should be a sixth of the peak and not a third. And the whole add is gated by
// SCATTER_LIT below, so a face turned away from the lamp scatters only what it was given.
//
// 0.35 of the hour's cloud light is what was looked at: at 0.7 the quarter round the sun went to a white sheet
// that took the heaps out of it, and at 0.15 there was no bearing to the sky at all. Address bar
// `?cloudscatter=` scales it, nought being the A/B that shows what this lamp is worth on its own.
const DAY_SCATTER = 0.35;
const DAY_LOBE = 3;

// How much of the forward scatter a face turned away from the lamp keeps. Nought is the physics: a pixel in the
// shadow of its own heap scatters none of the light it is shadowed from. One is what the Villa shipped, and it
// is the pink bruise. What it now wears is the lamp's own lit fraction of the pixel, so a shaded quarter of a
// heap keeps a little (real clouds are not opaque slabs, and a belly does glow at its rim) and a gut keeps
// almost nothing.
export const SCATTER_LIT = 0.85;

// AERIAL PERSPECTIVE FOR CLOUDS: a heap low in the sky is seen through a long reach of air, and that air has a
// colour and a light of its own.
//
// WHY IT EXISTS. Nine sessions were spent giving the RIDGE this law — the far bands lent the hour's haze, the
// contrast spent with distance, the pigment kept out of the air's business — and the cloud dome has never had a
// word of it. Every heap in the Villa wears its full noon modelling whether it is overhead or along the line.
// The picture that produced is in `pictures/4001-skyline.png`: heaps fifteen to twenty-five degrees up that read
// as bruises — a warm grey mass in front of a pale cool sky, darker than the air they are standing in.
// `tools/skybands.js` put numbers on it: in the band ten to sixteen degrees up the cloud's OWN light ran +15 per
// cent warm (red over blue, as a share of its own light) where the sky beside it ran MINUS 29, and its mean light
// was fifteen points BELOW the sky at the same pixel. A cloud near the line is forty to a hundred kilometres of
// air away; the air between is what the eye is really looking at, and it is pale and it is cool.
//
// HOW IT IS CUT. The air between the eye and a heap is NOT the secant. The secant — `1 / sin(el)`, the law the
// atmosphere itself is built on — is how much air lies under a ray that never stops; it is the right law for the
// LINE, whose ray skims the whole planet, and the wrong one for a heap whose ray stops at the heap. Cut the ray
// off at the end of the field and the pile stops growing: the air's share of a path of length L under a slab of
// scale height h is `(1 - exp(-L sin(el)/h)) / sin(el)`, which is 1 overhead and SLAB = L/h at the line instead of
// the secant's infinity. So the share of the wash is
//
//	reach = 1 - exp(-WASH_K * (1 - exp(-SLAB * sinEl)) / sinEl)
//
// and with WASH_K at 0.09 and SLAB at 6 that is:
//
//   90 degrees up   0.09      30 degrees up   0.16       8 degrees up   0.31       3 degrees up   0.37
//
// against the secant's 0.09 / 0.16 / 0.48 / 0.78. Overhead and at thirty degrees the two laws agree to a
// hundredth — the whole of the difference is near the line, which is exactly where the fault was. Two things
// follow. WASH_CAP is GONE: a law that caps itself at a little over a third wants no second lid, and a lid that
// never bites is a number waiting to be trusted. And the far heap keeps two thirds of its own modelling, which is
// what a thing standing in FRONT of the horizon owes: the horizon's ray keeps its full pallor, so the heap in
// front of it should be pale AND solid, and not pale INSTEAD of solid.
//
// Why the fault was missed by the eye as a colour and is really a weight: `tools/skybands.js` says the heaps below
// twenty-two degrees sit NINE points UNDER the sky at the same pixel (their mean 173 against the 182 the sky has
// behind them) while the heaps above twenty-two ride eight to sixteen points OVER it. A thing darker than the air
// in front of it reads as a hole in the sky — and the standing picture had been saying that for two sessions while
// I was arguing about the hue of it.
//
// The night is left out of the wash, and NOT by turning its light to nought. That was the first attempt and it is
// a trap worth writing down: `mix(light, BLACK, reach)` is not "no air", it is a multiplier, and with the reach
// four tenths along the line it was quietly taking nearly half of every moonlit heap's light away. The share is
// therefore scaled by its own uniform `washMix`, which is one by day, nought by night, and the dial `?wash=` on
// both.
//
// WASH_PALE is how far the air's colour is washed towards white from the fill's blue. `hemiD` alone is fifty-five
// per cent blue; the horizon air as drawn is twenty-nine, so the fill mixed half-way to white is the colour the
// eye is actually looking through. Address bar `?wash=` scales the whole law, nought being the picture without it.
const WASH_K = 0.09;
// WASH_SHARE: how much of the day's cloud light the air's light is built from, because the wash uniform is a LIGHT
// and not a colour — the air's brightness has to be stated, not just its tint. Measured against the pale band along
// the line, which is where the law does its work: the fill's peak times three quarters lands the wash on that band.
const WASH_SHARE = 0.75;
// SLAB: how far the air's pile grows before it stops, in scale heights — the field's reach divided by the height
// the haze is piled through. It is the ONLY thing that parts this law from the secant: overhead the two agree to a
// hundredth, and along the line the secant asks for eleven times the air overhead while this asks for six. Chosen
// from the two numbers that are actually true of the air here: the couple of kilometres haze is piled through, and
// the twenty or thirty a standing eye can follow the field before the ridge takes it.
const SLAB = 6;
const WASH_PALE = 0.32;

// How much of a noon cloud top's light a moonlit cloud's darkest part writes. Tasted from six settings
// photographed at half past nine (`pictures/tmp/fl-002.png` through `fl-01.png`, live-set through the
// material's own uniform): at nought the cloud came out a soot-black hole in a blue sky, at 0.1 it was a lit
// mass a little brighter than the sky it hides, and at 0.25 it was a ceiling of floodlit fog. The picture
// wanted the middle, which is a fifteenth of the day's cloud.
//
// It is multiplied by (1 + 1.6 * w) below, where `w` is how loud the hour is against the shipped hour. The
// reason is that a cloud lit by a sky that has just put the sun down is brighter than one lit by a moon: at
// half past seven the same floor left the cloud a black hole in a purple sky (`pictures/tmp/dusk-19.5.png`),
// and the ramp is what lifts it with the rest of the hour.
const NIGHT_SHARE = 0.06;

// THE SECOND LAMP: the afterglow.
//
// Out of all the light in a dusk sky, almost none of it falls on the underside of a cloud from overhead — the
// sun is UNDER the line, and a cloud base faces down and away from it. But a base is not a flat board: it is a
// heap of water, and the face of the heap that looks back at the quarter the sun went into is still catching
// it, long after the garden below has lost it. That is why a real dusk has a bright band of cloud over the
// sunset and cold grey shapes everywhere else, and why the one-lamp version of this dome — one `tint`, the
// whole sky — came out as a lid of equal salmon blobs on both sides of the sky, the shapes it had just bought
// with its dust painted flat again one layer further in. Compare
// `pictures/1475-duskaway-1906-before.png` (seven o'clock, looking away from the gone sun: salmon) with
// `pictures/1475-duskaway-1906.png` (the same hour, the same place: slate).
//
// So the sun's light on the clouds is now split in two, and the split closes as the sun goes down:
//
//   while the sun is up   it lights the whole sky through the sky: one uniform share, exactly the one every
//                         afternoon here has always worn, and `gather` is nought so nothing below applies.
//   on the line and under it
//                         the same light gathers into the quarter the sun stands in, and goes copper. The
//                         uniform share thins to the sky's own blue and the far clouds go cold.
//
// `GLOW_DOWN` is the height the sun has to fall to before the gathering is whole, and `GLOW_SPAN` how much
// descent it happens over: sixteen degrees up there is still a sun in the sky and the light is spread over
// everything, and by nine degrees up it has all withdrawn into the quarter the sun stands in. The night rows
// are safe by construction — after the afterglow the table's `el` is the MOON's height, and it climbs, so
// `gather` falls back to nought of its own accord.
const GLOW_DOWN = 9;
const GLOW_SPAN = 7;

// How loud the afterglow is on a face turned square to it, against a noon cloud top, and how wide the
// quarter it lands in is. The lobe is `pow(0.5 + 0.5*cos(angle in compass between the two), GLOW_LOBE)`, which
// is a WIDTH and not a size, so it is worth saying what it is in degrees: the glow is at half its strength at
// plus and minus `acos(2*0.5^(1/p) - 1)` degrees from the sun's own bearing —
//
//   lobe    half as bright at     still there at 60°    at 70°    at 90°
//     1.2        +/- 83 deg            0.71            0.62      0.44
//     3          +/- 54 deg            0.42            0.30      0.13
//     4          +/- 47 deg            0.32            0.20      0.06
//     5          +/- 42 deg            0.24            0.14      0.03
//
// 1.2 was the first guess and the master refused it, rightly: copper to plus and minus eighty degrees is not
// a sunset, it is the whole sky having a colour, and that is what the wide views showed — the glow reaching
// past the corners of the frame while the quarter behind you should have been cold. 4 is the setting that
// answers the instruction: the copper reaches out to sixty degrees on either side of where the sun went and
// is a mere ghost of itself by ninety. 3 was looked at and left for being still a tenth of the glow at a right
// angle from the sunset, and 5 for taking the reach off the sixty where a standing view still wants it.
//
// `tools/lobeladder.js` is what checks a width in pixels instead of arithmetic: one page, one hour, the camera
// stood in one place and turned to a list of bearings, with the lobe number rewritten between looks so that
// every difference is cloud and none of it is the sky. At seven o'clock, mean of the top half of the frame,
// stood at the sunset and then turned away from it by thirty, sixty, ninety and a hundred and twenty degrees
// (the sunset's own bearing first, the glow's floor last):
//
//   lobe 1.2      64.2    61.6    51.8    40.7    36.7
//   lobe 4        61.9    57.1    46.0    35.1    33.1
//
// Read the last two columns against the last: a whole right angle round from the sunset the old width was
// still lifting the sky four points of two hundred and fifty-five above the sky it leaves behind, and the new
// one lifts it by two. Sixty degrees round they are within two points of each other, which is where the copper
// is meant to be, and over the sunset itself the two come within two points too — the same fire with less of
// it spread about.
//
// (This lamp is the afterglow and its numbers are the `GLOW_` ones; the moon brightening a cloud lying next
// to it is `MOON_GLOW` below. The shader keeps them apart, and so must the reader.)
//
// `GLOW_LIGHT` was weighed last, and weighed again after the width came in, because narrowing the quarter takes
// light out of a standing frame and the loudness has to pay it back. The weighing is photographs of the
// released Villa and this one at the same hours from two stands — one looking at the gone sun, one away from
// it — read over just the pixels a cloud covers:
//
//   GLOW_LIGHT   faces turned to the sun, at half past six / seven / half past seven
//        1.0        +2.9      +3.8      +1.6
//        1.3        +9.8     +14.7      +9.2
//        1.6       +13.5     +21.0     +14.6
//
//   faces turned away: -29, -51, -9 — the same figures at every loudness it was checked at, to the point,
//   because the lobe is nought on that side: what cools it is the sun's share being handed over, and that is
//   not this number.
//
// 1.0 was refused at the narrow width because it was barely a change at all: three points on a cloud face is a
// smudge, not a band of copper. 1.6 was looked at and left — twenty-one points up at seven o'clock is a cloud
// that has been replaced by a lampshade, and the bloom takes hold of it. 1.3 leaves the faces turned to the
// gone sun about a seventh brighter than the released Villa wore them and the faces turned away a fifth
// colder: a dusk with a direction in it, and nothing in it glowing of its own accord.
const GLOW_LIGHT = 1.3;
export const GLOW_LOBE = 4;

// THE BELT OF VENUS, on the far side of the sky from the afterglow.
//
// WHY IT EXISTS. The afterglow taught the clouds which way the sun went, and in doing so it left the other half
// of the sky with nothing at all: at seven o'clock the quarter behind you was a black board dressed in cold
// slate — 48% of the strip along the top of a terrace frame pitched twenty-three degrees up at it measured
// pure black, cloud or no cloud.
// Real twilight is not like that. The same low sun that lights the clouds forwards is back-scattered off the
// whole depth of the air on the far side of the sky, and it lies over the horizon opposite the sun as a rose
// band: the Belt of Venus, which is at its loudest while the sun is on the line and has thinned to nothing
// inside the hour after. This is the missing half of the last hand's fix, and it is the difference between a
// dusk with a direction in it and a dusk with a spotlight on one side.
//
// HOW IT IS CUT. The same lobe arithmetic as the afterglow — `pow(0.5 + 0.5*cos(az - beltAz), BELT_LOBE)` —
// centred on the ANTI-solar bearing, and multiplied by a band that hugs the line. The four numbers below are
// that band in sine-of-elevation, which is what the canvas is measured in: nought at and below -0.02 (about a
// degree under the line, where the ridge and the ground haze live), full from 0.07 (four degrees up) to 0.15
// (nine degrees), and gone by 0.56 (thirty-four degrees overhead, where a real belt has long since faded into
// the blue above it). The lobe is 2.5 against the afterglow's 4: a back-scatter is a wide, soft thing, and at
// this width the wash is at half strength sixty-three degrees round from the anti-solar point and a tenth by a
// hundred and ten — the far half of the sky, and not the whole of it.
//
// HOW HIGH — asked by the master straight out: does the band touch the horizon? It does. `tools/beltprofile.js`
// is the answer in pixels — one camera 300 m up on the anti-solar bearing (above the ridge, so nothing is in the
// way), the sky read dead centre of the frame at a ladder of elevations, in this build and in
// `releases/v0.139.0`, and the two columns subtracted. At seven o'clock, mean luminance of a 30-pixel patch —
// and read it with the cloud field thinned to a twelfth (`EXTRA="&clouds=0.12"`), which is the only way to see
// the lamp's own shape instead of the cloud's: with the shipped cloud in the way the same run gave +26, +74,
// +85, +27 for the first four rows, and those numbers are the cloud and not the belt.
//
//   degrees up    this build    released    the belt's own share
//        -1           33.8          7.6          +26.2
//         2           86.6         12.7          +73.9
//         5          128.9         16.3         +112.6
//         9          134.9         15.1         +119.8
//        14          126.5         16.5         +110.0
//        20           99.9         14.5          +85.5
//        27           56.8         14.5          +42.3
//        35           34.9         13.7          +21.2
//        45           41.4          4.4          +37.0
//        60           45.4          4.4          +41.0
//        75           44.7          4.4          +40.2
//
// So it reaches the line and climbs steeply off it, peaks around nine degrees up, is a third of that by
// twenty-seven and gone by thirty-five — which is what `BELT_LOW` to `BELT_HIGH` say, to the degree. Then the
// crown takes over: from forty-five degrees up the released sky sits at L 4.4 — a black board — and the crown is
// the only thing there at all. One figure worth keeping in mind, because it is the lamp at its loudest and
// nobody asked for it: on a nearly bare sky 300 m up the anti-solar sky comes out at L 135, which is afternoon
// brightness for an hour after sunset. On the ground the cloud and the far ridge cover the peak band and a
// standing frame gains +19 to +25 on a clear patch and up to +99 where a gap in the cloud lets the band through.
// If the master ever calls it loud, `?belt=0.7` is the turn to make.
//
// HOW WIDE is the other half of the shape, and it is in the same tool with `FAN="350,320,..."` (compass degrees,
// one elevation, `HIGH=n`). At seven o'clock, nine degrees up, bare sky, the same two builds read: at the
// anti-solar point +119.8, thirty round from it +107.4, sixty +73.7, ninety +27.0, a hundred and twenty +3.6.
// So it is an EVEN WASH across the far quarter with a broad shoulder — half its strength at about sixty degrees
// round, which is the lobe's own 63 to the arithmetic's — and it is nothing at all over by the sunset. It is not
// a ring of neon along the whole horizon, and on the ground the ridge and the cloud field cover the lowest few
// degrees, so what a visitor sees is a rose wash with its weight nine degrees up, thinning over a quarter of
// the sky.
//
// HOW LOUD. `BELT_LIGHT` is the whole lamp and `BELT_CROWN` is the share of it that goes overhead, so one dial
// moves both: `?belt=0.6` is this lamp at three-fifths, `?belt=2` at twice. Weighed on the stand on the terrace
// that looks away from the gone sun, frame pitched twenty-three degrees up, against `releases/v0.139.0`, at the
// same hours and in the same order so both builds bake their mirrors the same way. Two readings: the mean of
// the whole frame, and the mean of the strip along the top of it with how much of that strip is pure black —
// because a dusk goes wrong by the sky falling to black, and the black is what an eye reads first.
//
//                        half past six    seven o'clock   half past seven
//   frame mean
//   the released Villa        75.4            47.4            39.0
//   at three-fifths           76.0            51.9            39.1
//   as shipped                77.3            60.0            41.5
//   sky strip (mean / black)
//   the released Villa   38.5 / 0%       14.8 / 48%      16.2 / 17%
//   as shipped           38.7 / 0%       35.3 / 0%       18.8 / 0%
//
// Three-fifths was looked at and left: the band is barely a band at that loudness and the quarter behind you is
// cold slate again. Twice was looked at and left for the same reason the last hand's afterglow width was: a
// rose wash that reaches everything is not a sunset, it is the whole sky wearing a colour. The crown share was
// weighed on its own too, at 0.12, 0.18, 0.34 and 0.6 of the band: at 0.34 of the 0.5 band the strip came out
// seven-tenths as bright as the ground under it and went the colour of a gas flame, and 0.6 is a milky bowl.
// What ships leaves the sky a deep blue over your head and rose only where the sun is not, and it puts the
// seven-o'clock strip — the black board — at a fifth over the released Villa with no pixel left pure black.
// Half past five, half past eight and midnight are byte for byte the released Villa: the band is off while the
// sun is well up and off again an hour after it is gone.
const BELT_LIGHT = 0.3;
export const BELT_LOBE = 2.5;
const BELT_LOW = -0.02;
const BELT_IN = 0.07;
const BELT_OUT = 0.15;
const BELT_HIGH = 0.56;
// The crown above the band: how loud it is against the band itself, and where it starts and finishes. The two
// numbers are one lamp seen twice — the crown's own loudness is BELT_LIGHT times BELT_CROWN. The colour is the
// band's own with the red taken out of it, in the shader, so one colour in the table dresses
// both. It climbs from a tenth of a sine (six degrees up, where the rose band is already fading) to a sine of
// 0.85 (fifty-eight degrees), which puts the deepest indigo at the top of the frame rather than at the line.
export const BELT_CROWN = 0.3;
const BELT_CROWN_LOW = 0.1;
const BELT_CROWN_HIGH = 0.85;
// HOW MUCH OF IT A CLOUD LETS THROUGH. A puff is not a wall: the back-scattered air is all round it, so a thin
// wisp lying in the wash should wear most of it and only the fat gut of a cloud should hide it. The first
// cutting put the wash BEHIND the cloud — `belt * (1.0 - cloud.a)` — and the sky came out patchy: rose in every
// gap and cold slate on every puff, which is the unevenness the master asked about. This is the share a FULLY
// covered pixel still wears, and it is applied to the SQUARE of the coverage and not to the coverage, so a wisp
// at a quarter coverage loses a fortieth of the wash and a thick heart is the only thing that cuts it: that
// keeps a cloud's thin edge glowing and its gut a shade darker than its rim, which is the difference between a
// mass of cloud and a milky veil.
const BELT_THROUGH = 0.5;

// How much more again a cloud is worth where it lies near the moon, and how near is near. `MOON_SHARP` is the
// cosine raised to a power, which is an angle and not a size: 9 puts the brightening inside about twenty
// degrees of the moon, which is the glow round a moon and not the whole half of the sky.
const MOON_GLOW = 1.7;
const MOON_SHARP = 9;

// How loud the star map is when it is added to the sky, in the same units as the cloud's light. The map's own
// brightest star is painted to fill most of its eight bits (see STAR_AMP in src/stars.js), so this number is
// simply the ratio between that star and a noon cloud top. Measured at half past nine in the sky on the far
// side from the moon (the same rectangle in `pictures/tmp/night-5.png` and the released `oldn-21.5.png`):
// the air there reads L 22.9 and the brightest star in it L 126, where the released Villa's brightest point
// in that sky was L 28 — a star worth five times the air it stands in, seen and not blown out. `?stargain=`
// moves the whole field at once.
const STAR_LIGHT = 0.6;

// The hour's sky brightness at which the stars are wholly gone, and how fast they go back: above the first
// number none are to be had, and a fifth of the way down from it the brightest have started to show.
const STAR_SKY_LUM = 0.09;
const STAR_SPAN = 0.055;

// THE AIR ABOUT THE MOON. The moon's BODY is not drawn here, and never was: the sky these clouds hang in is a
// `SkyMaterial`, and a Preetham sky draws a disc of its own lamp — two and a half tenths of a degree across,
// which is the real diameter — at the bearing the hour stands that lamp at, which at night is the moon's. Found
// by measuring the pixel that holds it, at half past nine, in this build and in `releases/v0.142.0`
// (`tools/brightspot.js --where 190,333`): L 202 in both, forty-three pixels across at nine tenths of its peak
// in both, and turning every cloud dial in the address bar over changed nothing. The moon has been in the sky
// all along, and a hand that does not know that will paint a second one inside it — which is what this file did
// for an evening, and what is NOT in it now.
//
// What was missing, and what is here, is the AIR. A lamp with nothing lit about it is a hole punched in a dark
// cloth: the sky's disc is white, hard, colourless and owns none of the sky about it, which is why the night
// read as a background with a bright point on it. This dome is the one thing in the Villa that knows where the
// clouds and the moon are at the same moment, so the light the moon spills is dressed here.
//
// The numbers are in the star map's own units, where the brightest star writes about 1.4 (see `STAR_AMP` in
// `src/stars.js`) and `STAR_LIGHT` above turns the map into the sky's light.
//
// Two glows: the air lit near the moon (six degrees) and a wide, very faint one (sixteen), so the glow a cloud
// next to the moon wears (`MOON_GLOW` above) and the glow in the air are one lamp at one place. Neither of them
// is allowed ON the moon's own face: `MOON_GLOW_START` to `MOON_GLOW_FULL` is where the air begins to light and
// where it is whole. Without that the two glows peak at the moon's centre, their sum there is three times the
// night sky's own light, the tone curve clips it to flat white, and the sky's disc — the moon's body, the one
// thing with an edge in the whole business — is swamped into a two-degree ball of nothing. Measured at six times
// blow-up, and it looked like a paper lamp shade.
const MOON_HALO = 6;
const MOON_WIDE = 16;
const MOON_AMP = 3.6; // the air's peak, in star-map units, before the two shares below take their parts
const MOON_HALO_SHARE = 0.07; // and the two glows as fractions of it
const MOON_WIDE_SHARE = 0.022;
const MOON_GLOW_START = 1.0; // degrees from the moon's centre
const MOON_GLOW_FULL = 2.4;
// The row's `sun` number that a full moon is worth in this table (midnight's 8), so that the lit air is as loud
// as the lamp that lights the garden: the two are one body and must not be argued apart.
const MOON_LAMP = 8;
const HALO_TINT = [0.5, 0.62, 1.0]; // the air about the moon, which is blue

// What the light coming back out of a thick cloud is worth, and how thick is thick. A cloud the light has
// crossed `DEPTH_AT` degrees of, straight up, keeps two fifths of what its top has; `FLOOR` is what the blue of
// the sky all round manages to put back in. The two together are the whole shading: a wisp is white, the gut
// of a fat cloud is a grey you can feel the weight of.
//
// THE STORY OF THESE THREE NUMBERS, so that the next hand does not fit them blind.
//
// They shipped at 0.30 / 2.4 / nothing, with a note here claiming "a four-degree heap now runs 0.40 at its foot
// against 0.97 at its crown". That claim was untrue and the bake says so: `tools/cloudfield.js` now prints the
// SHADE across solid cloud band by band, straight out of `cloudBytes` with no renderer in the way, and the
// middle byte of solid cloud was 140 — which IS the floor, the sRGB of FLOOR 0.30 with the cool off it — in
// every band from five degrees up to forty, with ninety per cent no further than 163. One byte over the whole
// mass. The map was flat before the tone curve ever got it.
//
// Two faults made that byte, and they pulled in opposite directions, which is why nine sessions of "sharpen the
// absorption" moved nothing:
//
//   the depth was a running total of the whole column above, and a compass column through this field crosses
//     half a dozen heaps over fifty degrees of sky. Five to ten absorption lengths by mid-sky: floor.
//     Cured by `CLEAR_AT` below — clear sky erases what the column remembers, so a heap shades itself.
//   the day wrote a cloud at two to three times raw light, so the whole mass sat in the shoulder of the tone
//     curve where 0.40 and 0.97 are the same byte. Cured by `CLOUD_DAY`, which came down 1.45 to 0.95.
//
// What that is worth, measured with `tools/skybands.js` on the stand west of the watercourse at half past five
// (the cloud's OWN light, the sky subtracted out of three pictures, against a sky of 148 to 160):
//
//   as shipped   belly 182 to 202, crown 250 to 254 — the crown clipped and the belly five points off it
//   as it ships now   belly 150 to 162, crown 238 to 250 — darker than the sky beside it and lit on top
//
// and the bake's middle byte across solid cloud runs 124 to 228 band by band instead of 140 flat, with the
// floor byte shared by 2 to 11 per cent of solid cloud where it was shared by 70 to 79. The master's list has
// carried "the clouds are cotton wool" for twenty sessions; the number to watch is `MASS` in that tool.
const FLOOR = 0.20;
// How thick is thick, in degrees of solid cloud to the absorption length. Three and a fifth was set by the
// picture and not by arithmetic: at six the belly came back the colour of the sky behind it, at one and a half
// a heap was a column of smoke, and at three and a fifth a four-degree heap runs light 0.38 at its foot against
// its crown at 0.9 and the underside reads as the underside of a mass.
const DEPTH_AT = 3.2;

// How many degrees of CLEAR sky it takes to halve what a column remembers of the cloud above it. Three is the
// setting that separates a heap from the heap over it while letting a stack of two read as one mass: at one the
// crown forgets its own shoulder and the top goes grey; at ten the column is a running total again and every
// byte is back on the floor. It is short on purpose — the longer it is, the further a turret's darkness falls
// down the sky under it, which is the virga streak the picture shows at three and disappears by one and a half.
const CLEAR_AT = 3;

// RAGGED EDGES. A puff ends on a smooth slope and two box blurs smooth it again, so every outline in this
// map is a curve you could trace with a pair of compasses — and a heap with a traced outline and no break in it is
// paste, which is the other half of "cotton wool". Before the coverage is turned into alpha, the field is
// wobbled by a little noise: two octaves, one with shapes three degrees across and one with a degree, added
// in proportion to how much cloud is already there (so empty sky stays empty and a heap's middle moves with
// its edge, which is what keeps the wobble in the OUTLINE rather than in the middle of the picture).
//
// The wavelengths are in DEGREES OF SKY, and they are big on purpose. Near the line the eye is sampling the
// map four or five texels to a pixel, so a wobble with a one-texel wavelength is averaged away by the mip
// chain before it can be seen — which is honest for fine detail and useless as an edge. Three degrees of sky
// is about seventeen texels and survives two mip steps, so the ragged outline reaches the horizon.
//
// The amplitudes were set by eye on `node tools/cloudfield.js out.png`: at 0.45 a heap is a mangy dog; at
// 0.06 nothing moved. These two leave the heap one mass with a broken, cauliflower edge.
const RAG_BROAD = 0.22;
const RAG_FINE = 0.1;
const RAG_WAVE = 3.2;

// How the coverage turns into alpha: where an edge starts, and how much more cloud it takes to hide the sky.
//
// The old ramp ran from 0.03 to 0.33 — an eleven-to-one span, so every heap wore a wide frill of half-there
// cloud and the sharpening in `DEPTH_AT` above was the only thing left with an edge on it. Narrower here, with
// the raggedness above doing the work of making it not a straight line: opaque by a coverage of two tenths.
const EDGE_FROM = 0.015;
const EDGE_SPAN = 0.070;

// THE WALK: a cloud shades itself toward the lamp, not down a well.
//
// WHY IT EXISTS. A cloud's baked colour used to be ONE number: how much cloud lies above this point. That is
// the right law with the sun overhead and wrong the moment it is not, and for most of the day it is not. Every
// heap in the Villa was therefore shaded as though the light came straight down a well — a white band along its
// top, a flat grey slab under it, no left or right about it at all, and a bright fringe wherever it thinned.
// Which is what twenty sessions of "the clouds are cotton wool" were always looking at.
//
// HOW IT IS DONE, and why it is not baked. The map holds the shape; the sun moves. So the shader walks out from
// the point it is shading TOWARD THE LAMP, five steps of MARCH_STEP degrees of sky, and adds the cloud lying
// in the way: five of them is eight degrees of sky, about the width of a heap, which is as far as a cloud's own
// shadow is worth chasing. The side the lamp stands behind has walked through nothing and lights up; the far
// side has walked through the whole mass and goes down to FLOOR. SHADE_MIX then decides how much of a cloud's
// shading comes from that walk rather than from straight above — nought with the lamp overhead, where the two
// are the same road, and the whole of it with the lamp on the line. Address bar `?cloudshade=`.
export const SHADE_MIX = 1;

// How far each of the five steps is, in degrees of sky.
const MARCH_STEP = 1.6;

// The lamp height at which the walk takes nothing at all from the vertical law. Sixty degrees is not the neat
// number; it is the one that was looked at, because above it the sun really is overhead and a heap's foot
// really is the darkest part of it.
const SHADE_FULL = 60;

// How far the field slides in a second, as a fraction of the whole sky. Slower than a cloud looks in a
// photograph, because a visitor stands here for minutes and not for an hour.
const DRIFT = 0.0009;

// THE LUMPS INSIDE A HEAP, and the tale of where they were first built, because it is worth the ink.
//
// THE FAULT. `node tools/skybands.js skycrown --hour 12.4` marks EVERY band FLAT and MASS 8 to 24 where a heap
// with a lit crown and a shaded body reads forty, and the two-times crop shows why in one look: the inside of a
// noon heap is a smooth wash with nothing in it. The map carries one number per texel — how much cloud lies
// above it — smoothed four times over, so a heap can only be a smooth wedge of light. A real cumulus is a mess
// of denser and thinner lobes with grey cores.
//
// WHERE IT WAS BUILT FIRST, and why it did not work. The lumps were painted into the map's own light, in
// `cloudBytes`, and the map was measured: the spread across the opaque texels went 71 to 116 bytes and the pile
// on a single byte went away. Then the picture was taken, back to back with `still=1` so no cloud could drift
// between the two — and the noon crown came back **one byte different**, the largest channel change anywhere in
// the frame. The reason is in the shader, in the line that works out `crossed2`: the walk SUBSTITUTES the cloud's light
// (`slant`) for the baked one when `skyShare` is nought, and divides by that baked light to get there. Anything
// painted into the baked light cancels itself out on the way to the pixel. `?cloudshade=0` — the same pair with the
// substitution switched off — moved fifteen bytes, which is the map's own voice, thin.
//
// SO THE LUMPS LIVE IN THE SHADER NOW, applied to the finished light, after the substitution and after the
// faces' colouring, where nothing can cancel them. It costs two small three-dimensional noises on the sky's
// pixels and only on the pixels that have cloud in them. The shape is a function of the sky's DIRECTION, so it
// is round overhead and not a comb, it closes at the compass join by construction, and it drifts with the field
// because the direction is read off the map's own canvas.
//
// The dose is MULTIPLICATIVE — a share of whatever light the texel has — and so it never lands on a floor, never
// produces a black core, and cannot be pushed into the clip at the top: a bright crown loses the most and grows
// the grey core it lacked, which is what a cumulus looks like from underneath. `?lump=` is a multiplier on the
// whole thing, and nought is the smooth wash as it shipped.
const LUMP = 0.30; // share of a full-thickness texel's light taken off at the worst of a lump
const LUMP_WAVE = 1.6; // degrees of sky across the broad octave; the fine one is a third of it
// How much cloud a lump needs before it may show: a wisp's edge is optically thin, and darkening it paints a
// grey fringe round every heap, so the gate opens where the canvas turns opaque (EDGE_FROM and EDGE_SPAN above).
const LUMP_FROM = EDGE_FROM + EDGE_SPAN * 0.55;
const LUMP_SPAN = EDGE_SPAN * 0.8;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const DEG = Math.PI / 180;

function srgbEncode(light) {
	const c = Math.min(1, Math.max(0, light));
	return c <= 0.0031308 ? Math.round(255 * 12.92 * c) : Math.round(255 * (1.055 * Math.pow(c, 1 / 2.4) - 0.055));
}

/** How much of the sky this elevation is worth, and how much of it is left clear overhead. */
function bandWeight(el) {
	return clamp01((el - 2) / 3.5) * (1 - clamp01((el - 18) / 30) * 0.97);
}

/**
 * Add one soft puff to the coverage field: an ellipsoid of `amp` at (x, y) with radii rx and ry, in pixels.
 * The falloff is `(1 - d²)²`, which is flat on top and reaches zero with no cliff, so a heap of them reads as
 * one cloud with pocked edges rather than as a row of domes.
 *
 * Radii are always taken as a fraction of the cloud's own half-size, never as a separate draw: a puff whose
 * width is a fraction of a wide cloud while its height is not comes out as a needle, and a needle of cloud
 * in the map draws as a streak of rain falling out of the sky — which is what an earlier setting of this
 * file did, in a column over the roof.
 */
/**
 * Paint one soft puff into the field, added and never maxed, so overlapping puffs build a mass.
 *
 * The field wraps in x — the map's last column and its first are neighbours on the sky — and the wrap is
 * done by the index at the bottom of this function and NOT by clipping the loop. Clamping the loop to the
 * map (which is what this did, to one texel of slack) cuts off whichever side of a puff hung over the join,
 * and a heap drawn near due north came out with one straight edge down its middle: a cloud sawn in half,
 * standing in the exact bearing the visitor is most likely to be looking at. So the loop runs wherever the
 * puff reaches and `ix` is folded back into the map, which paints both ends and costs a few hundred extra
 * texels on the fat splats.
 *
 * In y it DOES clamp: the top row of the map is the zenith, a single point and not a seam, and a splat
 * folded over the pole would reappear as a mirrored smear across the whole sky.
 */
function splat(cov, x, y, rx, ry, amp) {
	if (amp <= 0.001 || rx < 1 || ry < 1) return;
	const x0 = Math.floor(x - rx);
	const x1 = Math.ceil(x + rx);
	const y0 = Math.max(0, Math.ceil(y - ry - 0.5));
	const y1 = Math.min(MAP_H - 1, Math.floor(y + ry - 0.5));
	for (let iy = y0; iy <= y1; iy++) {
		const dy = (iy + 0.5 - y) / ry;
		const ky = dy * dy;
		if (ky >= 1) continue;
		const row = iy * MAP_W;
		for (let ix = x0; ix <= x1; ix++) {
			const dx = (ix + 0.5 - x) / rx;
			const d2 = dx * dx + ky;
			if (d2 >= 1) continue;
			const f = 1 - d2;
			cov[row + ((((ix % MAP_W) + MAP_W) % MAP_W))] += amp * f * f;
		}
	}
}

/**
 * The cloud field: coverage from 0 to 1, and the depth of cloud overhead, both over the whole sky at the
 * map's own resolution. `cover` is the visitor's dial — one is the shipped sky, nought is none at all.
 */
export function cloudField({ seed = 7, cover = 1 } = {}) {
	const cov = new Float32Array(MAP_W * MAP_H);
	const rand = randomGenerator(seed);
	const px = (deg) => deg / DEG_PER_PX;

	// The cumulus: heaps with clear blue between them, more of them small than big.
	//
	// This field used to be a lid. One hundred and ninety heaps between four and thirty degrees up, each of them
	// three times as wide as it was tall, wrote 35% of the WHOLE visible sky and filled the five-to-twenty-five
	// degree band to three quarters of itself (`tools/cloudfield.js`, which counts the sky by AREA and not by
	// pixels: `count` of 190 is not "a lot of clouds", it is an overcast). Seen from the paving that is not a
	// scatter of cumulus, it is a grey deck with holes, and worse, a deck that lies along the line so it reads as
	// weather coming in rather than as an afternoon. Four things were wrong at once, and all four are shape:
	//
	//   * too many: 76 heaps, which leaves the blue in charge of the sky (27% of it by area, was 35%);
	//   * too flat: 0.42 to 0.78 tall against wide, where it was 0.26 to 0.56. A heap three times as wide as it
	//     is tall is a STREAK, and a streak of cloud in this map draws as a smear of fog;
	//   * too low: the bases are dealt out from six degrees to forty, a median round twenty, where they were
	//     dealt from four to thirty-one with a median of thirteen. A field that hugs the line has no room above
	//     it, and the eye has nowhere to put the sky;
	//   * too even: the same coverage from the line to twenty-five degrees up, so no part of the sky is the
	//     cloudy part and no part is the clear part.
	//
	// The heaps are also heavier per cloud (0.28 to 0.62 against 0.2 to 0.5) because a scattered cloud has to be
	// READ as one mass: thin and separate comes out as mist, and the whole point of the exercise is a shape with
	// an edge on it.
	//
	// AND THEY ARE DEALT INTO SQUADS ROUND THE COMPASS, with clear sectors between them. Spread evenly over the
	// compass, ninety-odd heaps put cloud at every bearing: the area stays honest — eighteen per cent of the sky —
	// and the PICTURE is still a deck, because an eye does not measure area, it measures whether a line drawn
	// left to right ever finds blue. Measured on the standing view from the paving at half past five, the top of
	// the frame had cloud across all of it and no gap anywhere (`pictures/770-home.png`, and the same wall of
	// white in every one of the eighteen standing cameras that looks at the sky): the sky was scattered, and read
	// as weather coming in. So eight squads draw their own bearing and half-width, nine heaps in ten take their
	// bearing from one of them, and between the squads there is nothing but sky. That is where the blue in the
	// picture comes from — not from thinning the cloud, which only makes fog. The tenth heap is a stray, anywhere,
	// because a sky with a rule in it and no exception looks painted.
	const squad = [];
	for (let i = 0; i < 8; i++) {
		squad.push({
			az: rand() * 360,
			half: 8 + rand() * 10,
			loud: 0.72 + rand() * 0.5,
		});
	}
	// Pick a squad with a weight on its loudness, so the fat squad gets the heaps.
	const squadAt = (r) => {
		let total = 0;
		for (const s of squad) total += s.loud;
		let t = r * total;
		for (const s of squad) {
			t -= s.loud;
			if (t <= 0) return s;
		}
		return squad[squad.length - 1];
	};

	const count = Math.round(88 * clamp01(cover));
	for (let i = 0; i < count; i++) {
		const stray = rand() < 0.1;
		const el = 2.5 + Math.pow(rand(), 1.35) * 40;
		// HIGH HEAPS ARE DEALT AS STRAYS, OUT OF THEIR SQUAD. A squad's width is a width in COMPASS, and up near
		// forty degrees the same twenty degrees of compass is worth half the sky it is at ten; the heaps are
		// individually widened by one over the cosine for that reason, which means a squad's high members spread
		// over twice the bearing it was given and lean on their neighbours. Measured on the noon crown with
		// `tools/skybands.js --bearings`, the 36-41 degree band came to 56% cloud with cloud in 83% of the frame's
		// columns at the worst bearing: the clear sectors were still there on the paper and gone in the picture,
		// which is the deck the squads were written to stop, smuggled back in at height. Out of the squad and
		// scattered thin, the high cloud keeps the gaps.
		const high = el > 30;
		const s = stray || high ? null : squadAt(rand());
		// Two draws minus one is a bump about the squad's own middle with a tail to either side, and not a brick:
		// a squad whose heaps are dealt flat across its width is a wall with ends.
		const az = s ? s.az + (rand() + rand() - 1) * s.half : rand() * 360;
		const across = 6.5 + Math.pow(rand(), 1.35) * 13;
		const tall = across * (0.42 + rand() * 0.36);
		const stretch = 1 / Math.max(0.34, Math.cos(el * DEG));
		const hw = px(across * stretch) / 2;
		const hh = px(tall) / 2;
		const cx = ((((az % 360) + 360) % 360) / DEG_PER_PX);
		const cy = px(90 - (el + tall / 2));
		const weight = bandWeight(el) * cover * (0.28 + rand() * 0.34) * (s ? s.loud : 0.55);
		// NO HOLLOW HEAPS. A turret is a lobe with a RADIUS, and eleven to twenty-two of them are spread over the
		// heap's own width; a wide heap can then miss its own middle, the sum there being nothing but the tails of
		// lobes it stands between. The alpha remap (0.035 to 0.2 of coverage over zero to one of opacity) draws
		// that pale saddle as a patch of open sky with a hard ring of opaque cloud round it — and the eye calls it
		// a hole in the cloud, because that is what it is. Five of them in the baked field at seed 7, biggest 24
		// texels at 316 degrees of compass and 12 up, which is what `tools/cloudfield.js` now counts. A cumulus has
		// a body with turrets on it, not turrets in a ring, so every heap is given its body first: its own shape at
		// four tenths of a turret. Where the mass is saturated it changes a hundredth; where the middle was missed
		// it is the whole of the cloud there.
		splat(cov, cx, cy + hh * 0.07, hw, hh, weight * 0.4);
		const puffs = 11 + Math.floor(rand() * 12);
		for (let p = 0; p < puffs; p++) {
			// Puffs biased downward: a cumulus has a flat base and builds upward. Piled symmetrically the same
			// heap reads as a balloon, and a balloon is not a cloud. `u` to the power 1.4 is the bias — it keeps
			// most of the puffs down by the line and lets a few stack up above them, which is what leaves the top
			// edge lumpier than the bottom one.
			const u = rand();
			splat(cov, cx + (rand() - 0.5) * hw * 1.7, cy + (0.55 - 1.15 * Math.pow(u, 1.4)) * hh,
				hw * (0.3 + rand() * 0.42), hh * (0.34 + rand() * 0.4), weight);
		}
	}

	// The high thin stuff above the cumulus, with no vertical extent to speak of: it is there so the sky over
	// the heaps is not bare. Two things were wrong with the first layer and both made the crown a sheet: it was
	// dealt from thirty-three degrees up, which is where the cumulus tops already are, and it was dealt evenly
	// round the whole compass, which fills in the clear sectors the squads left. It now starts at forty-two, and
	// three quarters of it stands in a squad, so the bearing that is bare at five degrees is bare at fifty too.
	// Kept narrow in compass on purpose — out there the sky is closing up on the zenith, and a wide thin wisp at
	// fifty degrees up comes down as a spoke off a wheel.
	for (let i = 0; i < Math.round(34 * clamp01(cover)); i++) {
		const wstray = rand() < 0.25;
		const ws = wstray ? null : squadAt(rand());
		const el = 42 + rand() * 18;
		const across = 3 + rand() * 8;
		const stretch = 1 / Math.max(0.4, Math.cos(el * DEG));
		const waz = ws ? ws.az + (rand() + rand() - 1) * ws.half * 1.5 : rand() * 360;
		const cx = ((((waz % 360) + 360) % 360) / DEG_PER_PX);
		const cy = px(90 - el);
		const weight = cover * (0.04 + rand() * 0.09) * (1 - clamp01((el - 42) / 14) * 0.8) * (ws ? ws.loud : 0.6);
		const strokes = 3 + Math.floor(rand() * 4);
		for (let p = 0; p < strokes; p++) {
			splat(cov, cx + (rand() - 0.5) * px(across * stretch) * 0.8, cy + (rand() - 0.5) * px(2.2),
				px(across * stretch) * (0.2 + rand() * 0.35), px(0.9 + rand() * 1.3), weight);
		}
	}

	// Nothing below the horizon, before anything else reads the field: the dome goes under the ground, and a
	// cloud painted there is hidden by the world and mirrored in the water, which is a cloud in the wrong
	// place entirely — and one that creeps back over the zenith the moment the field is softened.
	const horizon = MAP_H / 2;
	for (let y = horizon; y < MAP_H; y++) cov.fill(0, y * MAP_W, (y + 1) * MAP_W);

	// Soften ONCE, three texels each way.
	//
	// The field used to be softened twice across — three texels, then seven — and that second pass is seven
	// tenths of a degree of sky, which is four pixels of a 1280-wide picture. It is why no cloud in the Villa has
	// ever had a crisp edge however the alpha ramp was cut: the blur WAS the edge, and a heap with an edge a
	// tenth of its own width is cotton wool by construction. One three-texel blur each way takes the stair-step
	// out of a puff and leaves an outline the raggedness below has something to chew on.
	const soft = new Float32Array(MAP_W);
	const above = new Float32Array(MAP_W);
	for (let y = 0; y < horizon; y++) {
		const row = y * MAP_W;
		for (let x = 0; x < MAP_W; x++) soft[x] = cov[row + x];
		for (let x = 0; x < MAP_W; x++) {
			cov[row + x] = (soft[(x - 1 + MAP_W) % MAP_W] + soft[x] * 2 + soft[(x + 1) % MAP_W]) / 4;
		}
	}
	for (let y = 0; y < horizon; y++) {
		const row = y * MAP_W;
		const up = (y > 0 ? y - 1 : y) * MAP_W;
		const dn = (y < horizon - 1 ? y + 1 : y) * MAP_W;
		for (let x = 0; x < MAP_W; x++) above[x] = (cov[up + x] + cov[row + x] * 2 + cov[dn + x]) / 4;
		cov.set(above, row);
	}

	// Wobble the edge before anything reads it as alpha or as depth, so the raggedness is in the cloud's own
	// body and not painted on after it.
	//
	// The wobble is sampled GOING ROUND A CIRCLE and not along a line. The map's left edge and right edge are the
	// same bearing, and a noise that runs from nought to three hundred and sixty in a straight line holds one
	// value at one end and quite another at the other: the join showed as a straight cut down the sky through any
	// heap that straddled it, seen plain in `?cloudseed=23` as a cloud sawn in half over the ridge. A circle of
	// the right size costs nothing and closes the join — the circumference is the compass, so a wobble of
	// RAG_WAVE degrees of bearing is still a wobble of RAG_WAVE degrees of bearing.
	const ring = 360 / (2 * Math.PI);
	const cosB = new Float64Array(MAP_W);
	const sinB = new Float64Array(MAP_W);
	for (let x = 0; x < MAP_W; x++) {
		const bearing = (x + 0.5) * DEG_PER_PX * DEG;
		cosB[x] = Math.cos(bearing);
		sinB[x] = Math.sin(bearing);
	}
	for (let y = 0; y < horizon; y++) {
		const row = y * MAP_W;
		// One texel across is a thinner slice of sky up here than it is at the line, and the wobble wants to be
		// round ON THE SKY and not round on the map, or every heap overhead wears a comb. On a circle that squeeze
		// is a smaller radius, which shrinks the circumference — the same shortening, told in a different shape.
		const squeeze = Math.max(0.22, Math.cos((90 - (y + 0.5) * DEG_PER_PX) * DEG));
		const r = ring * squeeze;
		const ny = (y + 0.5) * DEG_PER_PX;
		for (let x = 0; x < MAP_W; x++) {
			const c = cov[row + x];
			if (c < 0.012) continue;
			const nx = cosB[x] * r;
			const nz = sinB[x] * r;
			const wobble = (spaceNoise(nx, ny, nz, RAG_WAVE, 913) - 0.5) * RAG_BROAD
				+ (spaceNoise(nx, ny, nz, RAG_WAVE * 0.31, 4231) - 0.5) * RAG_FINE;
			// The dip may not open a HOLE. The alpha this coverage is turned into is `a*a*(3-2a)` and the ramp is
			// opaque by two tenths, so a wobble of this size landing on a coverage of 0.3 takes nine points off and
			// puts that pixel halfway out of the sky — while the same dip on the outline, where the ramp is working,
			// is exactly the ragged edge this wobble was written for. The floor keeps seven tenths of what is there:
			// an edge still frays, a mass cannot be picked through by the noise alone. The note above says the
			// wobble belongs in the OUTLINE and not in the middle of the picture; this is what makes that true.
			//
			// WHAT THIS FLOOR DOES NOT CURE, said plainly so the next hand does not hunt twice: the round patch of
			// blue set in the middle of a heap at about x 425, y 170 of the `skyline` stand at half past five is NOT
			// this wobble — floor it at 0.7 and the blue is still there, byte for byte, because the FIELD has no
			// cloud at that spot and there is nothing here to floor. The two laws that do cure it are the plate in
			// the heap above, and the closing of the field below it.
			cov[row + x] = Math.max(c * 0.7, c + wobble * Math.sqrt(c));
		}
	}

	// NO SKY THAT CANNOT BE REACHED FROM THE SKY.
	//
	// A patch of open sky with opaque cloud all round it is not sky. It is a hole, and the eye reads it as dirt on
	// a lens. Real clouds are punched through — a fallstreak hole is a real thing — but at kilometres, and a texel
	// of this map is worth four hundred metres: what comes out is a blue speck with a hard ring of cloud round it.
	// The plate in the heap above filled the hollow CENTRES (five pockets at seed 7, biggest 24 texels, which is
	// what `tools/cloudfield.js` counts); what survived it is a BASIN between three heaps whose walls lean on each
	// other, and no puff law reaches that without filling every gap between every heap as well — which would undo
	// the squads, whose whole work is the clear bearing between them.
	//
	// So the field is closed by DEFINITION instead, and the definition had to be taught twice. The first was
	// REACHABILITY: walk the open ground from the line and call anything unreachable a hole. Four pockets
	// survived that while the map called itself clean, each sitting at the end of a thin channel of nearly
	// invisible cloud that ran a hundred texels to the horizon — reachable on the map, walled in to the eye, since
	// the frame does not show a channel of two tenths. The eye does not walk anywhere, so the walk went and a ring
	// of twelve directions came.
	//
	// The second teaching cost three more tries and is the one worth the money. Absolute lines were tried in
	// turn — an eighth of an alpha, then three tenths, then four tenths — and after every one the drawn frame at
	// the `skyline` stand still wore its blue speck at x 431, y 169. Read the frame with the dome switched off and
	// it says what the map never told: the bare sky there is sky, the cloud there is cloud at SEVEN FOURTEENTHS of
	// an alpha, and the mass about it stands at nine tenths. It was never a piece of sky showing through. It is a
	// place where the cloud is a quarter thinner than the cloud holding it in, and it reads blue because a
	// seven-tenths cloud is a third sky and the sky is blue. No line on an absolute alpha can ever find that,
	// because there is nothing absolute about it: the fault is the DIFFERENCE, and the difference is all the eye
	// is given.
	//
	// So a hole is now RELATIVE, which is what the eye sees: cloud walled in by cloud, and a quarter thinner
	// than the thinnest of its own wall. It follows that a hole may be deep in a thick mass and still be a hole,
	// and that a thin heap in open sky is no hole at all — the wall test says so, and the squads keep their clear
	// bearings because nothing between them is walled by anything.
	{
		// The wall is read on COVERAGE, which is what the field holds; the alpha is `smoothstep((c - 0.035) / 0.165)`
		// and `WALL` is where that reads four and a half tenths. `tools/cloudfield.js` asks the same question at the
		// same two numbers, so the field and the count cannot part company again without saying so here.
		const WALL = 0.108;	// four and a half tenths of an alpha: the least cloud that may wall a hole in
		const SOFTER = 0.75;	// a patch under three quarters of its own wall is a hole in it
		const R = 7;		// texels: the distance the eye can judge a wall at on this map
		const dirsX = new Int32Array(12);
		const dirsY = new Int32Array(12);
		for (let a = 0; a < 12; a++) {
			const t = (a / 12) * Math.PI * 2;
			dirsX[a] = Math.round(Math.cos(t) * R);
			dirsY[a] = Math.round(Math.sin(t) * R);
		}
		const mask = MAP_W - 1;
		const stuck = []; // the hole pixels, in the order they are found
		const cap = [];   // and the thinnest cloud each of them is walled by, which is how far it may be filled
		for (let y = R; y < horizon - R; y++) {
			const row = y * MAP_W;
			for (let x = 0; x < MAP_W; x++) {
				let on = 0, miss = 0, low = Infinity;
				for (let d = 0; d < 12; d++) {
					const v = cov[(y + dirsY[d]) * MAP_W + ((x + dirsX[d]) & mask)];
					if (v >= WALL) { on += 1; if (v < low) low = v; }
					else if (++miss > 2) break;
				}
				// Ten of twelve and not twelve: a wall with two gaps in seven texels is still a wall to the eye, and
				// twelve is where the ragged edge of a heap starts answering. Ten is also LOOSER than the count on
				// purpose — the field must close every hole the tool can see and a notch or two more, never the other
				// way about, which is how a number stops meaning anything.
				if (on < 10 || low === Infinity) continue;
				if (cov[row + x] < low * SOFTER) { stuck.push(row + x); cap.push(low); }
			}
		}

		// WHAT DOES THE FILLING is a wide average, and not a filter with a radius. The first version of this pass
		// crept out of the wall three texels a pass by taking the highest coverage it could reach, and drew a
		// lattice you can see plain in the baked map at 277 degrees of compass and 23 up: a chessboard of little
		// diamonds with a step at the rim, because a max is a corner and corners repeat.
		//
		// So BOTH the light and the right to speak are blurred and then divided. `wet` carries the coverage of the
		// cloud that is truly there — cloud at `WALL` or better, and nought for the holes and nought for the stuff the eye cannot tell from
		// stuff the eye cannot tell from sky. `said` carries a one for that same cloud and a nought elsewhere.
		// Blur the two of them the same number of times and divide, and every hole pixel is handed the mean of the
		// cloud about it with the distance weight taken out of the answer: the rim joins without a step, because an
		// average cannot make one, and a pixel twelve away from any cloud is told so by `said` and left alone
		// rather than inventing a mean out of nothing.
		const rad = 4;
		const rounds = 3;
		const win = 2 * rad + 1;
		const sky = MAP_W * horizon;
		if (stuck.length > 0) {
			let minY = horizon, maxY = 0;
			for (let k = 0; k < stuck.length; k++) {
				const y = (stuck[k] / MAP_W) | 0;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
			const reach = rad * rounds;
			const y0 = Math.max(0, minY - reach);
			const y1 = Math.min(horizon - 1, maxY + reach);
			const tmp = new Float32Array(sky);
			// One box pass along one axis. The bearing wraps, as ever; the map's two ends are one line of compass.
			// Along the elevation the rows are REPLICATED at both ends, because the zenith is one point and the row
			// below the line is not drawn at all, and a blur that ran off either would ring the sky with a border.
			const box = (src, dst, vertical) => {
				if (!vertical) {
					for (let y = y0; y <= y1; y++) {
						const row = y * MAP_W;
						let sum = 0;
						for (let k = -rad; k <= rad; k++) sum += src[row + (k & mask)];
						for (let x = 0; x < MAP_W; x++) {
							dst[row + x] = sum / win;
							sum += src[row + ((x + rad + 1) & mask)] - src[row + ((x - rad) & mask)];
						}
					}
					return;
				}
				const colSum = new Float32Array(MAP_W);
				for (let k = -rad; k <= rad; k++) {
					const r0 = Math.min(horizon - 1, Math.max(0, y0 + k)) * MAP_W;
					for (let x = 0; x < MAP_W; x++) colSum[x] += src[r0 + x];
				}
				for (let y = y0; y <= y1; y++) {
					const row = y * MAP_W;
					for (let x = 0; x < MAP_W; x++) dst[row + x] = colSum[x] / win;
					if (y === y1) break;
					const add = Math.min(horizon - 1, y + rad + 1) * MAP_W;
					const sub = Math.max(0, y - rad) * MAP_W;
					for (let x = 0; x < MAP_W; x++) colSum[x] += src[add + x] - src[sub + x];
				}
			};
			const wet = new Float32Array(sky);
			const said = new Float32Array(sky);
			for (let i = y0 * MAP_W; i < (y1 + 1) * MAP_W; i++) {
				if (cov[i] >= WALL) { wet[i] = cov[i]; said[i] = 1; }
			}
			for (let r = 0; r < rounds; r++) {
				box(wet, tmp, false); box(tmp, wet, true);
				box(said, tmp, false); box(tmp, said, true);
			}
			let plugged = 0;
			// HOW FAR a patch may be filled: the mean of the cloud about it, and never over its own wall. The wide
			// average alone overshoots — where a hollow sits against a thick mass the average is thick too, and a plug
			// standing over its wall is a fault of the opposite sign, a lump in the sky — hence the cap the ring loop
			// above already worked out, which is the THINNEST cloud the patch is walled by. A twentieth is then left off
			// for the walk in, so the patch sits a hair under the cloud it joins rather than proud of it.
			for (let k = 0; k < stuck.length; k++) {
				const i = stuck[k];
				const mean = said[i] > 0.02 ? wet[i] / said[i] : 0;
				const feed = Math.min(mean, cap[k]) * 0.95;
				if (feed > cov[i]) { cov[i] = feed; plugged += 1; }
			}
			void plugged; // the count is for whoever next sets a breakpoint here; the field needs it for nothing
		}
	}

	// Clamp the coverage, and read the depth of cloud OVERHEAD off the same column at the same time.
	//
	// The column's memory has a length, and it did not use to have one. This used to be a plain running total
	// from the zenith down, which is the depth of EVERYTHING above — and a compass column through this field
	// crosses half a dozen heaps spread over fifty degrees of sky, so by the time it reached the middle of the
	// sky the total was five or ten times the absorption length and every byte in the map sat on the floor. The
	// story of that byte, and of the three numbers that now fix this law, is at `FLOOR` at the head of the file;
	// `tools/cloudfield.js` prints it band by band out of the bake.
	//
	// So the accumulator is now ERASED by clear sky: a gap of `CLEAR_AT` degrees of nothing halves what the
	// column remembers, and a heap therefore shades itself instead of being shaded by the heap forty degrees
	// above it in the same bearing. Stacked heaps still blend into one mass, because there is no clear sky
	// between them to do the erasing.
	const depth = new Float32Array(MAP_W * MAP_H);
	const perPx = DEG_PER_PX / DEPTH_AT;
	// `erase[c]` is how much of the column's memory survives one texel that is `c` covered — nought covered
	// spends the whole half-life, full coverage spends none of it. A table of sixty-four because `pow` at two
	// million texels is not free and the coverage has no more precision in it than that.
	const eraseHalf = Math.pow(0.5, DEG_PER_PX / CLEAR_AT);
	const erase = new Float32Array(65);
	for (let i = 0; i <= 64; i++) erase[i] = Math.pow(eraseHalf, 1 - i / 64);
	for (let x = 0; x < MAP_W; x++) {
		let d = 0;
		for (let y = 0; y < horizon; y++) {
			const i = y * MAP_W + x;
			const c = Math.min(1, cov[i]);
			cov[i] = c;
			d = d * erase[(c * 64) | 0] + c * perPx;
			depth[i] = d;
		}
	}
	// And ease that total from side to side and top to bottom. Read raw it streaks: a column with a little
	// more cloud at its head is darker than its neighbour all the way down, and the eye takes that for rain
	// falling off the cloud rather than the underside of one.
	const ease = new Float32Array(MAP_W);
	for (let y = 0; y < horizon; y++) {
		const row = y * MAP_W;
		const up = (y > 0 ? y - 1 : y) * MAP_W;
		const dn = (y < horizon - 1 ? y + 1 : y) * MAP_W;
		for (let x = 0; x < MAP_W; x++) ease[x] = (depth[up + x] + depth[row + x] * 2 + depth[dn + x]) / 4;
		for (let x = 0; x < MAP_W; x++) {
			const l = ease[(x - 1 + MAP_W) % MAP_W];
			const r = ease[(x + 1) % MAP_W];
			depth[row + x] = (l + r + ease[x] * 2) / 4;
		}
	}
	// SIDEWAYS TWICE MORE, and only sideways.
	//
	// One pass each way takes the stair-step out but leaves the streaks, and the streaks are the fault the
	// picture shows: a turret at the head of a column spends its depth down the whole column under it, so a
	// heap grows grey bars falling out of its own crown and reads as virga, or as a brush dragged down the
	// sky. The streak is a difference between two compass columns a degree apart, so what cures it is
	// averaging ACROSS the compass and not along the height — one more each way smooths half a degree, which
	// is half a turret, and two more smooths about a degree, which is a turret. Down the height the same blur
	// would iron out the very crown-and-belly difference the depth was put there to make, which is why the
	// extra passes go one way only.
	for (let pass = 0; pass < 2; pass++) {
		for (let y = 0; y < horizon; y++) {
			const row = y * MAP_W;
			for (let x = 0; x < MAP_W; x++) {
				ease[x] = (depth[row + ((x - 1 + MAP_W) % MAP_W)] + depth[row + x] * 2 + depth[row + ((x + 1) % MAP_W)]) / 4;
			}
			depth.set(ease, row);
		}
	}
	return { cov, depth };
}

/**
 * The whole sky's worth of cloud, as bytes: shading in the colour and coverage in the alpha.
 *
 * These bytes go straight to the card and do NOT pass through a 2D canvas, and that is a fix and not a
 * preference. A canvas holds its pixels PREMULTIPLIED, so a texel that is white at zero alpha is stored as
 * black at zero alpha and reads back black: write (255,255,255,0) with `putImageData`, ask `getImageData`
 * for it, and what comes back is (0,0,0,0) — measured in this browser with `tools/live.js`, and it is also
 * what gets uploaded. Most of this map is empty sky, so the card was handed a field of black with a few
 * bright puffs in it, and it then builds a mip chain by averaging neighbours WITHOUT weighting by alpha:
 * every level above the first is darker than the one below, and by the mip a distant cloud actually samples
 * from the white is gone and what is left is soot. The bigger the empty sky round a cloud, the blacker the
 * cloud came out — which is why a cloud at the top of a frame read rgb(26,20,16) against a sky at
 * rgb(190,175,168), why `FLOOR` moved nothing, and why setting the hour's tint to pure white moved nothing
 * either: the colour was being decided by the empty sky all round the cloud and not by the shading at all.
 * Giving the card the bytes with `RawTexture` skips the canvas and the premultiply: an empty texel keeps its
 * white, the mip averages stay the colour of cloud, and the rim a cloud edge filters into is the white this
 * file always meant it to be.
 *
 * `tools/cloudmap.js` and `tools/cloudbytes.js` both read this function for the same reason.
 */
export function cloudBytes({ seed = 7, cover = 1, classic = false } = {}) {
	const { cov, depth } = cloudField({ seed, cover });

	const data = new Uint8Array(MAP_W * MAP_H * 4);

	for (let i = 0, p = 0; i < cov.length; i++, p += 4) {
		const c = cov[i];
		// Where there is no cloud the colour is left white on purpose: a sampler that averages across a
		// cloud's edge then pulls white into it, which is what the rim of a cloud is, instead of a fringe of
		// the colour that was underneath.
		if (c <= 0.004) {
			data[p] = 255;
			data[p + 1] = 255;
			data[p + 2] = 255;
			data[p + 3] = 0;
			continue;
		}
		const light = FLOOR + (1 - FLOOR) * Math.exp(-depth[i] * 1.0986);
		// A cloud is not a grey card. The thin and shaded parts of one are lit by the SKY, which is blue, and
		// only the parts the sun has crossed are the white of sunlit plaster; the grey of the old map made every
		// heap the colour of wet ash next to a blue sky. The cool goes in where the light is low — where there is
		// room for it, below the top of the byte — and comes back out to neutral as the crown brightens, so the
		// crown stays the white the standing pictures were weighed against and no channel is pushed past 1.
		const cool = 1 - Math.min(1, Math.max(0, (light - 0.5) / 0.42));
		data[p] = srgbEncode(light * (1 - 0.13 * cool));
		data[p + 1] = srgbEncode(light * (1 - 0.04 * cool));
		data[p + 2] = srgbEncode(light);
		// The alpha is a smooth step over the coverage and not the coverage itself: a puff ends on a slope, and
		// painted straight the edge of a cloud is a line you could cut yourself on. Soft over the bottom
		// sixth, opaque by the middle.
		const a = clamp01((c - EDGE_FROM) / EDGE_SPAN);
		// Let thin cloud transmit light and reserve full opacity for the dense cores.
		const alpha = classic ? a * a * (3 - 2 * a) : 1 - Math.exp(-3.6 * c);
		data[p + 3] = Math.round(255 * alpha);
	}
	return { width: MAP_W, height: MAP_H, data };
}

/**
 * Hang the cloud dome in the sky and hand back the means of turning its colour with the hour.
 *
 * Returns `null` when `cover` is nought, which is what `?clouds=0` does: the whole dome, gone, so the Villa
 * can be weighed against a sky with nothing in it. `stars` of nought takes the star field out, and nought is
 * cheap: the map is not painted at all and one white texel is bound in its place.
 */
export function buildClouds(scene, { classic = false, seed = 7, cover = 1, light = 1, lump = 1, stars = 1, starGain = 1, starSeed = 31, dust = 1, nightFloor = 1, nightShape = 1, glow = 1, lobe = GLOW_LOBE, belt = 1, beltLobe = BELT_LOBE, beltCrown = BELT_CROWN, moon = 1, shade = SHADE_MIX, scatter = 1, wash = 1 } = {}) {
	if (!(cover > 0)) return null;

	// What the card is handed: the bytes, and not a canvas. See `cloudBytes` above — a canvas
	// premultiplies, so every empty (white, zero-alpha) texel arrives black, and the mip chain then paints the
	// cloud with that black. `gammaSpace = false` because the fragment shader takes these bytes back to light
	// itself; leaving it true decodes them twice and halves the cloud on the way past.
	const map = cloudBytes({ seed, cover, classic });
	const tex = new BABYLON.RawTexture(
		map.data,
		map.width,
		map.height,
		BABYLON.Engine.TEXTUREFORMAT_RGBA,
		scene,
		true,
		true,
		BABYLON.Texture.TRILINEAR_SAMPLINGMODE
	);
	tex.name = "cloudfield";
	tex.gammaSpace = false;
	tex.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
	tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
	tex.hasAlpha = true;
	// Sixteen times anisotropic, the same as every other surface in the Villa (`texture` in src/textures.js sets
	// it on all of them and this texture now bypasses that helper). Without it the map is minified four or five
	// to one at the horizon — 5.7 texels to a degree of sky against 26 pixels to a degree of frame — and the
	// stair-step of a cloud's edge shows, worst of all looking up along the dome (`pictures/565-sala.png`).
	tex.anisotropicFilteringLevel = 16;

	// The stars, on the same layout and the same card rules as the cloud map. The mip chain is wanted here too:
	// near the horizon one screen pixel covers several texels of sky, and a bright texel averaged with its dark
	// neighbours there comes out as the faint smudge it should be, where nearest-neighbour would give it a
	// hard edge and let it jump about as the eye turns.
	const starField = stars > 0 ? starBytes({ seed: starSeed, gain: starGain, dust }) : null;
	const starTex = starField
		? new BABYLON.RawTexture(
			starField.data,
			starField.width,
			starField.height,
			BABYLON.Engine.TEXTUREFORMAT_RGBA,
			scene,
			true,
			true,
			BABYLON.Texture.TRILINEAR_SAMPLINGMODE
		)
		: new BABYLON.RawTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, BABYLON.Engine.TEXTUREFORMAT_RGBA, scene, false, false);
	starTex.name = "starfield";
	starTex.gammaSpace = false;
	starTex.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
	starTex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
	// Sixteen times anisotropic, same as the cloud map, and it matters more here than anywhere else in the
	// Villa: near the zenith one degree of compass is a thirtieth of the sky it is at the horizon, so the
	// sampler's gradient there says "walk along the compass", and only anisotropic filtering walks it. Turned
	// off, the sampler spends a wide mip instead and the whole field overhead goes dim and blurred; the stamps
	// are drawn widened in compass for the same reason (see src/stars.js) so that what the walk picks up is
	// round.
	starTex.anisotropicFilteringLevel = 16;

	// Painted by hand rather than with one of the library's materials, and the reason is a measurement. The
	// first version wore a plain material with its lighting switched off, canvas on the emissive slot and the
	// hour's colour in `emissiveColor` — and the hour's colour did nothing at all. Setting it to black moved a
	// night sky by two points of two hundred and fifty-five; taking the canvas away moved it by eighteen. The
	// library ADDS the emissive colour to the emissive texture, it does not multiply, so the canvas came
	// through at full daylight whatever the hour was, and the Villa shipped with a moonlit sky that read as
	// noon: cloud at L 100 over a moonlit roof at L 25 (`pictures/cloud-night-floodlit.png`). A hand-written
	// shader is the only way to say the one thing needed here — this canvas, times this light — and it is
	// twenty lines. The canvas holds sRGB bytes and the shader takes them back to light before it multiplies,
	// because everything from here to the tone curve is linear.
	if (!BABYLON.Effect.ShadersStore.villaCloudVertexShader) {
		BABYLON.Effect.ShadersStore.villaCloudVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUV;
void main(void) {
	gl_Position = worldViewProjection * vec4(position, 1.0);
	vUV = uv;
}
`;
		BABYLON.Effect.ShadersStore.villaCloudFragmentShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D cloudMap;
uniform sampler2D starMap;
uniform vec3 tint;
uniform vec3 floorLight;
uniform vec3 starLight;
// The afterglow: what the gone sun is worth on a cloud face, where it stands in compass, and how wide its
// quarter is. See GLOW_DOWN at the top of this file.
uniform vec3 underLight;
uniform float sunAz;
uniform float sunLobe;
// How much of a cloud's shading comes out of the lamp's DIRECTION rather than out of straight above: one when
// the lamp is on the line, nought when it is overhead, nought at night. See the walk in main() and SHADE_FULL
// at the head of this file.
uniform float shadeMix;
// How much of a cloud's light comes from the sky all round it rather than from the lamp: 0..1. See the walk.
uniform float skyShare;
// The day's forward scatter: how loud, and in what colour. See DAY_SCATTER at the head of this file. It is a
// SHARE of the pixel's own light and not a light in its own right, so it arrives as a colour and a number.
uniform vec3 dayColour;
uniform float dayScatter;
// The air between the eye and a heap: its light and its colour in one. The shader decides how much of a cloud it
// claims, by how low the heap sits — see WASH_K at the head of this file.
uniform vec3 washLight;
uniform vec3 horizonLight;
uniform float shower;
uniform float horizonMist;
// How much of the wash to apply at all. The LIGHT of the air goes to nought at night on its own, and that used to
// be the whole of the night's excuse — but mixing toward a BLACK air is not the same as having no air: it is a
// multiplier, and near the line it was taking eight tenths of a moonlit heap's light away. See washMix where it is
// set, and WASH_K at the head of this file.
uniform float washMix;
// How much of the night's SHAPE to put back over the floor. See NIGHT_SHAPE at the head of this file.
uniform float nightShape;
// The Belt of Venus: the rose wash over the horizon OPPOSITE the gone sun, where it stands in compass and how
// wide its quarter is. It is added where the sky is bare and not where a cloud is, because it is light the
// cloud is standing in front of. See BELT_LOBE at the head of this file.
uniform vec3 beltLight;
uniform float beltAz;
uniform float beltLobe;
uniform float beltCrown;
// The moon, as the canvas reads it: sine and cosine of its elevation, its azimuth from north, and how loud
// the glow it puts on a cloud lying next to it.
uniform vec4 moon;
// The moon's OWN place in the sky (sine and cosine of its elevation, and its azimuth from north) and how loud
// its light is, in the star map's units: nought by day and when it is under the ridge. The place cannot be
// borrowed from the uniform above, because that one is the row's bearing — the gone sun's in the dusk — and the
// air about a gone sun is the afterglow, which this dome already dresses and which has been weighed to pieces.
// See where the "moon" uniform is set, further down this file.
uniform vec3 moonPos;
uniform float moonAmp;
uniform float lumpMix;
const float PI = 3.14159265;
// A smooth three-dimensional noise on the sky's direction, which is round overhead, closes at the compass join
// and is the same shape on every visit. Two octaves of it are added in the body of a heap above.
float cloudHash(vec3 p) {
	p = fract(p * 0.1031);
	p += dot(p, p.yzx + 33.33);
	return fract((p.x + p.y) * p.z);
}
float cloudLump(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	vec3 u = f * f * (3.0 - 2.0 * f);
	float x00 = mix(cloudHash(i), cloudHash(i + vec3(1.0, 0.0, 0.0)), u.x);
	float x10 = mix(cloudHash(i + vec3(0.0, 1.0, 0.0)), cloudHash(i + vec3(1.0, 1.0, 0.0)), u.x);
	float x01 = mix(cloudHash(i + vec3(0.0, 0.0, 1.0)), cloudHash(i + vec3(1.0, 0.0, 1.0)), u.x);
	float x11 = mix(cloudHash(i + vec3(0.0, 1.0, 1.0)), cloudHash(i + vec3(1.0, 1.0, 1.0)), u.x);
	return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}
vec3 toLight(vec3 byte) {
	return mix(byte / 12.92, pow((byte + vec3(0.055)) / 1.055, vec3(2.4)), step(vec3(0.04045), byte));
}
#ifdef LAYERED_SKY
${skyLayers}
#else
void main(void) {
	// Where in the sky a pixel is can be read straight off its coordinates, because the canvas was painted
	// as compass across and elevation down: no direction has to be carried up from the vertex shader.
	float az = vUV.x * 2.0 * PI;
	float sinEl = -cos(vUV.y * PI);
	float cosEl = sin(vUV.y * PI);
	// Bend the coarse painted edge at cloud scale and again at wisp scale.
	// The noise follows the sphere so the seam stays hidden as the sky moves.
	vec3 skyRay = vec3(cosEl * cos(az), sinEl, cosEl * sin(az));
	float drift = cloudLump(skyRay * 28.0) - 0.5;
	float curl = cloudLump(skyRay * 72.0) - 0.5;
	float detail = cloudLump(skyRay * 175.0) - 0.5;
	vec2 lookup = vUV + vec2(0.009 * drift + 0.003 * detail, 0.008 * curl + 0.005 * drift + 0.002 * detail);
	vec4 cloud = texture2D(cloudMap, lookup);
	cloud.a *= clamp(0.88 + 0.35 * curl + 0.19 * detail, 0.48, 1.0);
	float towards = sinEl * moon.x + cosEl * moon.y * cos(az - moon.z);
	// How much of the afterglow falls on this part of the sky: a broad lobe, whole over the sunset, gone on
	// the far side of it. The cloud's own depth shading is applied to it, because the light has to cross the
	// cloud to reach the eye from the far side of it, and that is why the gut of a fat cloud stays dark while
	// its rim burns.
	float towardsSun = pow(0.5 + 0.5 * cos(az - sunAz), sunLobe);
	vec3 light = toLight(cloud.rgb) * (tint + underLight * towardsSun);
	// WHICH SIDE OF THE HEAP THE SUN IS ON.
	//
	// A cloud's baked colour is ONE number: how much cloud lies above this point. That is the right law when the
	// lamp is overhead and wrong the moment it is not, and for most of the day it is not — so every heap in the
	// Villa was shaded as though the light came down a well. A white band along its top, a flat grey slab under
	// it, no left or right about it at all, and a bright fringe wherever it thinned. That is the "cotton wool" of
	// twenty sessions of complaints, the tone curve aside.
	//
	// So WALK from this point toward the LAMP and add up the cloud lying in the way. Five steps, a degree and a
	// half of sky apiece, which is about the width of a heap: the side the lamp stands behind has walked through
	// nothing and lights up, the far side has walked through the whole mass and goes down to its floor. The walk
	// is measured in degrees of SKY, so a degree across near the line costs more compass than a degree overhead —
	// hence the cosine on the u step, the same cosine the map's own widths were drawn with.
	// Which way the lamp is from here, told in the map's own axes: u runs with the compass and v runs with the
	// height, so a step toward the lamp is +sine of the bearing it is off by, and in height it is the dot product
	// of the lamp with the direction that climbs. Worked out once, on the sphere: for a view at elevation EL and
	// a lamp at elevation L standing D degrees of compass away, the way to the lamp is
	//     u: cos(EL) * cos(L) * sin(D)        v: cos(EL) * sin(L) - sin(EL) * cos(L) * cos(D)
	// Both go the right way at the two ends one can check by eye: with the lamp at the same bearing and ABOVE
	// (D = 0, L > EL) the height term is sin(L - EL), which is up; with the lamp below it is the same sine gone
	// negative, which is down. A minus sign on the u term, which stood here a while, mirrors the whole thing about
	// the vertical and lights the side of every heap FACING away from the sun — invisible in a view with the sun
	// behind you, which is the view this was tuned on, and plain as day in one looking east.
	vec2 toLamp = vec2(cosEl * moon.y * sin(az - moon.z), cosEl * moon.x - sinEl * moon.y * cos(az - moon.z));
	float lampLen = max(length(toLamp), 1e-4);
	vec2 uvPerDeg = vec2(1.0 / (360.0 * max(cosEl, 0.25)), 1.0 / 180.0);
	float walk = 0.0;
	for (int k = 0; k < 5; k++) {
		// The bound is a literal because GLSL ES 1.0 insists that it is.
		float d = (float(k) + 0.5) * ${MARCH_STEP.toFixed(2)};
		walk += texture2D(cloudMap, lookup + (toLamp / lampLen) * d * uvPerDeg).a;
	}
	// Five samples, each standing for a step of sky: crossed is the path in degrees of cloud, and the same law
	// that baked the vertical shading is put on it, so the two are in one currency and can be mixed.
	float crossed = walk * ${MARCH_STEP.toFixed(2)};
	float slant = ${FLOOR.toFixed(3)} + (1.0 - ${FLOOR.toFixed(3)}) * exp(-crossed * ${(1.0986 / DEPTH_AT).toFixed(4)});
	// Mixed and not added, because they are two answers to the same question. The clamp is there because a point
	// already at the floor of the vertical law would otherwise be lifted by whatever the walk thinks of it: two
	// and a fifth times, and no further down than a third.
	float baked = max(toLight(cloud.rgb).r, 0.001);
	// Only the SUN's share of a cloud's light is walked. The blue of the sky all round it comes in from every
	// direction at once, so a heap's own shadow does not stop any of it — and multiplying the whole of the
	// cloud's light by the walk, as this did first, put the sky's share into the shade of the heap too and left
	// a shaded mass barely brighter than the sky behind it (measured: cloud L 127 against a sky at L 112).
	// skyShare of it below is one with the lamp overhead, where there is no shade side, and falls back to
	// skyShare alone on the side turned away.
	float crossed2 = clamp(slant / baked, 0.35, 2.2);
	light *= mix(1.0, skyShare + (1.0 - skyShare) * crossed2, shadeMix);
	// And the two faces are not the same COLOUR. The face the lamp stands behind is the lamp's own white; the
	// face turned away from it is lit by the blue of the sky all round, which is the only thing a cloud's shaded
	// side has to read by. face is nought on the shade side, one on the lit side and a half in between, and the
	// whole of it rides on shadeMix, so with the lamp overhead — where there is no lit side and no shade side to
	// speak of — a cloud wears the one colour it always wore.
	float face = clamp(0.5 + (crossed2 - 1.0) * 0.8, 0.0, 1.0);
	light *= mix(vec3(1.0), mix(vec3(0.84, 0.93, 1.10), vec3(1.10, 1.0, 0.88), face), 0.8 * shadeMix);
	// THE LUMPS, here and not in the map: see LUMP up the file for the picture that sent them out of the bake.
	if (lumpMix > 0.0 && cloud.a > ${LUMP_FROM.toFixed(3)}) {
		vec3 p = skyRay * ${(57.2957795 / LUMP_WAVE).toFixed(2)};
		float m = (cloudLump(p) - 0.5) + (cloudLump(p * 3.0) - 0.5) * 0.5;
		float thick = smoothstep(${LUMP_FROM.toFixed(3)}, ${(LUMP_FROM + LUMP_SPAN).toFixed(3)}, cloud.a);
		light *= 1.0 - lumpMix * thick * clamp(0.5 + m, 0.0, 1.0);
	}

	// FORWARD SCATTER: the air and the drops in a cloud throw the sun's light on past themselves, so a heap the
	// eye is looking at with the lamp behind it is louder than the same heap seen from the side. It is a day
	// thing: gather is the dusk's own afterglow, which does the same work with its own measured numbers once the
	// sun is on the line, and this stands down wherever it stands up.
	//
	// TWO FIXES HERE, both written out at DAY_SCATTER up the file.
	//
	// One: the lobe is the PHASE ANGLE — the uniform named towards, the cosine of the angle between this patch of
	// sky and the lamp, which the dome already works out for the moon's glow — and not the gap in bearing. The
	// compass-only version lit a horizon heap sixty-four degrees from the lamp and left a zenith heap twenty-five
	// degrees from it dark, which is the same lamp answering two different questions.
	//
	// Two: a heap may only scatter forwards the light it was GIVEN, which is now said TWICE over.
	//
	//   The whole scatter MULTIPLIES the light already in the pixel, where it used to ADD. A gut with a tenth of
	//     a flank's light therefore gets a tenth of a flank's scatter, and cannot be painted into the sun's colour
	//     by a coat meant for a flank.
	//   and crossed2 above is the lamp's own fraction reaching this pixel — one where the walk toward the lamp
	//     found nothing, a third on the far side of the heap's own mass — so a face turned clean away keeps a sixth
	//     of the share and a lit flank keeps the whole of it.
	//
	// Before both of those the add lay on the shaded face in the sun's undiluted colour and outweighed the little
	// light that face has: +15 to +20 per cent warm on the bellies against +5 per cent on their own crowns, which
	// is a bruise and not a cloud. See DAY_SCATTER for the numbers and tools/skybands.js for how they are read.
	//
	// (No backticks in this comment: it is inside the shader's own string, and one closes the string.)
	float scatter = pow(0.5 + 0.5 * towards, ${DAY_LOBE.toFixed(2)});
	light *= vec3(1.0) + dayColour * (dayScatter * scatter * (0.35 + 0.65 * cloud.a)
		* mix(1.0, clamp(crossed2, 0.0, 1.0), ${SCATTER_LIT.toFixed(2)}));
	// The anti-solar band. Same lobe arithmetic as the afterglow and on the other side of the sky, cut to a
	// band that hugs the line: nought at the horizon itself (the ridge and the haze own that), fullest a few
	// degrees up, and gone by the time the sky is thirty odd degrees overhead.
	//
	// Above the band the same back-scattered air goes violet and then deep blue — the crown — and it is what
	// keeps the top of the far half of the dome off the black board it used to be. It wears the band's own
	// colour cooled towards blue, and it climbs: the zenith is the last place to lose it.
	float towardsAnti = pow(0.5 + 0.5 * cos(az - beltAz), beltLobe);
	float hem = smoothstep(${BELT_LOW.toFixed(3)}, ${BELT_IN.toFixed(3)}, sinEl)
		* (1.0 - smoothstep(${BELT_OUT.toFixed(3)}, ${BELT_HIGH.toFixed(3)}, sinEl));
	float crown = smoothstep(${BELT_CROWN_LOW.toFixed(3)}, ${BELT_CROWN_HIGH.toFixed(3)}, sinEl);
	vec3 belt = beltLight * towardsAnti * (hem + beltCrown * crown * vec3(0.66, 0.66, 1.0));
	// A cloud lying near the moon is lit harder than one away from it, and the floor below is where that
	// shows: at night it is the floor and not the cloud's own shading that decides how bright the mass is.
	float glow = pow(max(towards, 0.0), ${MOON_SHARP.toFixed(1)}) * moon.w;
	// AERIAL PERSPECTIVE. The pile of air between the eye and this heap is the secant CUT OFF at the end of the
	// field: (1 - exp(-SLAB sinEl)) / sinEl, which is one overhead and SLAB along the line, instead of the
	// secant's run to infinity — and the share of the cloud's light that air claims is one minus e to the minus
	// WASH_K times that pile. A twelfth at forty-five degrees up, a third at eight degrees, four tenths along the
	// line, where the secant wanted four fifths. See WASH_K and SLAB at the head of this file for the bruise.
	float reach = (1.0 - exp(-${WASH_K.toFixed(3)} * (1.0 - exp(-${SLAB.toFixed(1)} * sinEl)) / max(sinEl, 0.05))) * washMix;
	light = mix(light, washLight, reach);
	// And a cloud is never darker than the sky it is standing in front of.
	light = max(light, floorLight * (1.0 + glow));
	// THE FLOOR SETS THE NIGHT'S LEVEL AND MUST NOT ALSO SET ITS SHAPE. A max is a lid, and wherever the lid is
	// above the modelled light every heap comes out at the same number: measured at half past nine on the terrace
	// stand, belly 38 and crown 38 in every band below 31 degrees, MASS nought — a flat sheet with holes in it, in
	// a sky the visitor can see the shape of by day. face is the moon's own geometry (the walk above goes toward
	// the moon at night, since the moon is the lamp the row names), and it still spans nought on the gut side and
	// one on the moonward flank; it was being thrown away because its colour rides on shadeMix, which the night
	// turns off for the very good reason that the moon cannot throw a cloud's shadow about. Value is a different
	// question from colour, and the answer here is a modulation about one, so the mean the floor was measured to
	// stand at does not move: the gut keeps three quarters and the flank a fifth more.
	//
	// The two sides are also not the same COLOUR at night, and the way round is the day's way round: the flank the
	// moon stands behind wears the moon's white, and the gut is lit by nothing but the blue of the sky all round.
	light *= mix(vec3(1.0), mix(vec3(0.76, 0.80, 0.88), vec3(1.22, 1.20, 1.14), face), nightShape);
	vec3 stars = toLight(texture2D(starMap, vUV).rgb) * starLight;
	// The air the moon lights. "towards" above is the cosine of the angle between this part of the sky and the
	// lamp; this is the same arithmetic against the moon's OWN bearing, in degrees, because the shape wanted is
	// measured in degrees of sky and not in a cosine. See the head of this file for why there is no disc here.
	float moonAngle = acos(clamp(sinEl * moonPos.x + cosEl * moonPos.y * cos(az - moonPos.z), -1.0, 1.0)) * (180.0 / PI);
	// Two glows, and their peak is a ring round the moon and not on top of it: see MOON_GLOW_START up the file.
	// Unlike the cloud and the stars this is added whether or not there is cloud here — a moon behind a cloud is
	// a bloom in the cloud and not a hole in it.
	float air = ((1.0 - smoothstep(0.0, ${MOON_HALO.toFixed(2)}, moonAngle)) * ${MOON_HALO_SHARE.toFixed(3)}
		+ (1.0 - smoothstep(0.0, ${MOON_WIDE.toFixed(2)}, moonAngle)) * ${MOON_WIDE_SHARE.toFixed(3)})
		* smoothstep(${MOON_GLOW_START.toFixed(2)}, ${MOON_GLOW_FULL.toFixed(2)}, moonAngle);
	stars += vec3(${HALO_TINT.map((v) => v.toFixed(3)).join(", ")}) * moonAmp * air;
	// Premultiplied: the cloud pays for itself in its own coverage, the stars are added whole, and the sky comes
	// through whatever is left. The belt is mostly NOT swapped out behind the cloud — a cloud lying in the wash
	// wears BELT_THROUGH of it — because the air that is scattering that light is all round the cloud and not
	// only in the gaps. See the head of this file.
	vec3 radiance = light * cloud.a + belt * (1.0 - (1.0 - ${BELT_THROUGH.toFixed(2)}) * cloud.a * cloud.a) + stars;
	float lowSky = 1.0 - smoothstep(0.06, 0.6, sinEl);
	float haze = horizonMist * lowSky * (0.55 + 0.11 * drift + 0.055 * curl);
	vec4 sky = mix(vec4(radiance, cloud.a), vec4(horizonLight, 1.0), haze);
	// The shower lays a low grey ceiling over the blue. Breaks reappear
	// as the water evaporates from the garden.
	if (shower > 0.0) {
		float bank = cloudLump(skyRay * 7.0) - 0.5;
		float shade = 0.8 + bank * 0.52 + drift * 0.22 + curl * 0.12 - cloud.a * 0.18;
		float dark = 1.0 - smoothstep(0.050, 0.21, horizonLight.g);
		vec3 storm = mix(horizonLight, vec3(horizonLight.g), 0.42 - 0.34 * dark) * shade;
		// In a night shower the distant ridge nearly dissolves into the cloud base.
		storm *= 1.0 + lowSky * dark * 1.55;
		sky = mix(sky, vec4(storm, 1.0), 0.88 * shower);
	}
	gl_FragColor = sky;
}
#endif
`;
	}

	const mat = new ShaderMaterial(
		"cloudsMat",
		scene,
		{ vertex: "villaCloud", fragment: "villaCloud" },
		{
			attributes: ["position", "uv"],
			defines: classic ? [] : ["#define LAYERED_SKY"],
			uniforms: ["skyPhase", "moonlight", "wind", "cloudStrength", "worldViewProjection", "tint", "floorLight", "starLight", "moon", "moonPos", "moonAmp", "lumpMix", "underLight", "dayColour", "dayScatter", "sunAz", "sunLobe", "shadeMix", "skyShare", "beltLight", "beltAz", "beltLobe", "beltCrown", "washLight", "horizonLight", "shower", "horizonMist", "washMix", "nightShape"],
			samplers: ["cloudMap", "starMap"],
		}
	);
	mat.setTexture("cloudMap", tex);
	mat.setTexture("starMap", starTex);
	mat.setFloat("horizonMist", scene.fogMode === BABYLON.Scene.FOGMODE_NONE ? 0 : 1);
	mat.setFloat("shower", 0);
	let wind = 0;
	if (!classic) {
		mat.setFloat("wind", wind);
		mat.setVector3("cloudStrength", new BABYLON.Vector3(clamp01(cover), light, glow));
	}
	// Seen from inside, and the canvas has two faces worth of cloud in it anyway.
	mat.backFaceCulling = false;
	// The coverage is in every texel's alpha, so the sky has to be blended against it pixel by pixel. The
	// library asks a material whether it blends, and a hand-written shader answers "no" unless it is told:
	// without this line the dome is drawn as solid geometry, with a white wall the width of the sky.
	mat.needAlphaBlending = () => true;
	// Premultiplied, not combined: the shader does its own multiplying by the coverage so that the stars can
	// be added to the picture without being multiplied by it with the rest.
	mat.alphaMode = Constants.ALPHA_PREMULTIPLIED;
	mat.alpha = 1;

	// Built here rather than out of the library's sphere, for one reason: the library welds the barrel of its
	// sphere shut at one meridian, so a triangle straddles that line with u at 0.999 on one side and 0.001 on
	// the other, and the sampler interpolates *backwards* across the whole width of the map between them. That
	// is what the streak of cloud falling out of the zenith was. Here the seam is a doubled column: the last
	// ring of vertices sits on top of the first in space and wears u of exactly 1, so every triangle only ever
	// runs a little way across the map.
	//
	// Rows run by ELEVATION, not by the angle round the sphere, for the same reason as the canvas: one row is
	// one band of degrees wherever it is. It used to stop at seventy degrees up, where the canvas was empty
	// cloud in any case; it goes to the zenith now because the stars are painted overhead as well as low, and a
	// dome that stopped short would leave a starless well straight above the visitor.
	const COLS = 192;
	const ROWS = 56;
	const EL_FROM = classic ? -6 : -10;
	const EL_TO = classic ? 88 : 90;
	const positions = [];
	const uvs = [];
	const indices = [];
	for (let r = 0; r <= ROWS; r++) {
		const el = EL_FROM + ((EL_TO - EL_FROM) * r) / ROWS;
		const ring = Math.sin(el * DEG) * RADIUS;
		const spread = Math.cos(el * DEG) * RADIUS;
		const v = (el + 90) / 180;
		for (let c = 0; c <= COLS; c++) {
			const az = (Math.PI * 2 * c) / COLS;
			// Azimuth runs from north (-z) round to east (+x), which is the way the canvas was painted.
			positions.push(Math.sin(az) * spread, ring, -Math.cos(az) * spread);
			uvs.push(c / COLS, v);
		}
	}
	for (let r = 0; r < ROWS; r++) {
		for (let c = 0; c < COLS; c++) {
			const a = r * (COLS + 1) + c;
			const b = a + COLS + 1;
			indices.push(a, b, a + 1, b, b + 1, a + 1);
		}
	}

	const dome = poly(scene, "clouds", { positions, indices, uvs, mat });
	dome.material = mat;
	dome.infiniteDistance = true;
	dome.applyFog = false;
	dome.isPickable = false;
	dome.checkCollisions = false;
	dome.receiveShadows = false;
	// No drawing group and no depth tricks, which is worth saying because both were tried. Left to itself a
	// hand-written shader is drawn as solid geometry: it wrote depth at 840 m, the sky box behind it failed
	// its own depth test, and the Villa shipped with a black sky and white blobs on it (`pictures/cloud-black-sky.png`).
	// The cure is the one line above — that it blends — and once it blends the library puts it back to front
	// of its own accord, sky first, cloud second, house in front of both.

	return {
		mesh: dome,
		material: mat,
		// How much cloud the field is wearing, as the address bar set it. `src/daylight.js` dresses the sky's
		// own haze from this, so the moon's body — which the sky draws — is dimmed and bloomed by the same field
		// that the dome in front of it occludes by.
		cloudCover: cover,
		/**
		 * Wear the hour. `s` is one row of the day's table (`skyAt` in src/daylight.js) and the numbers it
		 * uses are the ones every other lamp in the Villa is dressed from: the sky's own loudness, the sun's
		 * colour and the fill's. Nothing here is a new opinion about the light.
		 */
		paint(s) {
			if (!classic) {
				mat.setVector4("skyPhase", skyPhase(s.hour));
				mat.setFloat("moonlight", s.moonlight);
			}
			const w = Math.max(0, s.lum) / SHIP_LUM;
			// How much of the sun's light on the clouds has gathered into the quarter the sun stands in. Nought
			// until it is within GLOW_DOWN of the line, which is what keeps every measured hour of the day and
			// the whole of the night exactly as they were: see the head of this file.
			const gather = clamp01((GLOW_DOWN - s.el) / GLOW_SPAN) * clamp01(glow);
			// The sun's white with the sky's blue stirred into it — the mix every hour here has always worn, and
			// it is divided by ITS OWN peak below and not by the peak of what is left, which is the one thing
			// that had to be kept straight: divide by what is left and thinning the sun thins nothing, because
			// whatever remains is scaled back up to full. At half past seven that was measured — the sun's share
			// went into the lobe, the clouds kept their brightness and only swung blue, so the sky went a flat
			// rose on both sides of the frame.
			//
			// At night `sunD` is the moon, already the blue of a cloud you can just make out, and the whole
			// thing goes dark with the sky.
			const mix = [
				s.sunD[0] * 0.72 + s.hemiD[0] * 0.5,
				s.sunD[1] * 0.72 + s.hemiD[1] * 0.5,
				s.sunD[2] * 0.72 + s.hemiD[2] * 0.5,
			];
			const peak = Math.max(mix[0], mix[1], mix[2]) || 1;
			// A moonlit cloud is not four times the sky; a noon cloud very nearly is. The cut is steep and it is
			// measured, not tasted: at half past nine the moonlit roof reads L 25 and the sky L 28, and a cloud
			// at the old setting read L 100 — a ceiling of floodlit fog. Where it stands now it comes out a little
			// above the roof it hides, which is the most a moon can be asked to do.
			// The lamp, and the sky all round it. See CLOUD_FLOOR at the head of this file: the lamp's part is the
			// sine of its height over what it is worth sixty degrees up, so a lamp overhead is one and a lamp on
			// the line is the 0.42 floor; the sky's part is capped at 0.9 because the haze that pushes \u0060w\u0060 past
			// that is paleness and not light.
			// The lamp, and the sky all round it. See CLOUD_FLOOR at the head of this file: the lamp's part is the
			// sine of its height over what it is worth sixty degrees up, so a lamp overhead is one and a lamp on the
			// line is the floor; the sky's part is capped at 0.9 because the haze that pushes `w` past that is
			// paleness and not light.
			const onLamp = CLOUD_FLOOR + CLOUD_CLIMB * clamp01(Math.sin(s.el * DEG) / 0.866);
			const skyOn = CLOUD_SKY * Math.min(w, 0.9);
			// The night cut belongs to the LAMP and not to the sky. It was measured at half past nine, where the
			// only lamp is the moon and a cloud is a tenth of a noon one — but twenty to seven is `night` 0.55 too,
			// and there the sky is still lit by a sun an inch below the line: cutting the sky's share by the same
			// rule took the dusk cloud under the rose band behind it (measured: cloud L 86 against a sky at L 96),
			// which is the one thing this file has always said a cloud may not be. So the lamp takes the whole cut
			// and the sky takes a third of it.
			const nightCut = 1 - 0.9 * clamp01(s.night);
			const cloudDay = onLamp * nightCut + skyOn * (1 - 0.3 * clamp01(s.night));
			// The noon lid: see NOON_CUT above. Smooth, so no hour of the day wears a step in its clouds.
			const high = clamp01((Math.sin(s.el * DEG) - NOON_FROM) / (NOON_TO - NOON_FROM));
			const noonCut = 1 - NOON_CUT * high * high * (3 - 2 * high);
			const bright = CLOUD_LIGHT * CLOUD_DAY * light * cloudDay * noonCut;
			// The sky's share of that, which the walk must leave alone. See the walk in the shader.
			const skyShare = skyOn * (1 - 0.3 * clamp01(s.night)) / cloudDay;
			// `given` is how much of the sun's share has been handed to the lobe, and the tint is the mix minus
			// what was handed over. While the sun is up nothing is handed over and this is the old tint, byte for
			// byte; by the time it is on the line the whole of it has gone, and what is left spread over the sky is
			// the sky's own blue and nothing else.
			const given = 0.72 * gather;
			const tint = new Color3(
				((mix[0] - s.sunD[0] * given) / peak) * bright,
				((mix[1] - s.sunD[1] * given) / peak) * bright,
				((mix[2] - s.sunD[2] * given) / peak) * bright
			);
			// One uniform, multiplied into the canvas in the shader — which is the whole reason the shader is
			// there. See the note where the material is made.
			mat.setColor3("tint", tint);

			// The afterglow, wearing the gone sun's own colour and loud as the sky that holds it. Same yardstick
			// as the tint — a noon cloud top, over the same `peak` — so the two can be put against each other and
			// neither is quietly brighter than everything in the file.
			const under = CLOUD_LIGHT * GLOW_LIGHT * light * w * gather * (1 - 0.9 * clamp01(s.night));
			mat.setColor3("underLight", new Color3(
				(s.sunD[0] / peak) * under,
				(s.sunD[1] / peak) * under,
				(s.sunD[2] / peak) * under));
			// Where the glow is, in the canvas's own compass, and how wide it spreads from there.
			mat.setFloat("sunAz", s.az * DEG);
			mat.setFloat("sunLobe", lobe);
			// The scatter wears the sun's own colour and stands down with the dusk's afterglow, which is the same
			// work done with measured numbers once the sun is on the line. See DAY_SCATTER at the head of this file.
			//
			// It goes to the shader as a COLOUR and a SHARE, and that split is the mending. It used to go as one
			// premultiplied light which the shader ADDED, so a pixel got the same flat coat of sun colour whether it
			// was a lit flank or the gut of a heap — and on a gut, which holds almost no light of its own, a coat of
			// that size IS the whole of its colour. Measured out of the half-past-five frame with tools/skybands.js
			// (red minus blue as a share of the cloud's OWN light, belly first): the shipped add wrote **+15%, +20%,
			// +14%** on the shaded faces against +5% on the crowns over them, and ?cloudscatter=0 brought the sky to
			// +5%, +7%, +1%. A drop can only throw on past itself the light it was handed, so the share of what is
			// already in the pixel is the honest arithmetic. Note what cancels: the hour's loudness scales the tint
			// as well, so a SHARE of it needs none of the `light`/`cloudDay` factors this uniform used to carry.
			const speak = Math.max(s.sunD[0], s.sunD[1], s.sunD[2]) || 1;
			mat.setColor3("dayColour", new Color3(s.sunD[0] / speak, s.sunD[1] / speak, s.sunD[2] / speak));
			mat.setFloat("dayScatter", DAY_SCATTER * scatter * (1 - gather));
			// How much of the cloud's shading to take from the walk toward the lamp instead of from straight
			// above. Overhead the two are the same road, so the vertical law keeps the whole of it; the nearer the
			// lamp comes to the line, the more of the heap's own shadow is sideways. At night it goes out: the moon
			// is a two-hundred-thousandth of the sun and cannot throw a cloud's shadow about, and the night's
			// picture is decided by `floorLight`, which was measured and is left alone.
			mat.setFloat("shadeMix", shade * clamp01((SHADE_FULL - s.el) / SHADE_FULL) * (1 - clamp01(s.night)));
			// The lumps in a heap's body. They are the shape of the mass and not of the lamp, so they are worn at
			// every hour and stood down only by their own dial: see LUMP up the file.
			mat.setFloat("lumpMix", LUMP * Math.max(0, lump));
			mat.setFloat("skyShare", skyShare);
			// The air between the eye and a heap. Its colour is the fill's blue washed towards white — the
			// horizon's air as the eye draws it is far less blue than `hemiD` on its own — and its loudness is the
			// sky's, in the cloud's own yardstick: `w` is the sky over the shipped hour, and a noon crown is the
			// unit, so WASH_SHARE of it lands the wash where the pale band along the line actually sits. Nought by
			// night: the night's floor is measured already and washing moonlit heaps into a black sky would take
			// them out with the haze. See WASH_K at the head of this file.
			const wpk = Math.max(s.hemiD[0], s.hemiD[1], s.hemiD[2]) || 1;
			const washLoud = CLOUD_LIGHT * WASH_SHARE * w * (1 - clamp01(s.night)) * wash;
			// Hold a little cool skylight near the ridge even after the sun goes down.
			mat.setColor3("horizonLight", new Color3(
				0.048 + 0.78 * s.fog[0] * s.fog[0],
				0.094 + 0.85 * s.fog[1] * s.fog[1],
				0.145 + 1.06 * s.fog[2] * s.fog[2],
			).scale((1 - s.night * 0.5) * s.moonlight));
			// The wash's SHARE of the pixel, which is a different question from the air's light and has to be said
			// separately: the night wants no air laid over the clouds at all, and getting that out of the LIGHT alone
			// is impossible, because mixing toward nought is the same as multiplying by nought minus the share.
			mat.setFloat("washMix", (1 - clamp01(s.night)) * wash);
			mat.setColor3("washLight", new Color3(
				(s.hemiD[0] / wpk + WASH_PALE * (1 - s.hemiD[0] / wpk)) * washLoud,
				(s.hemiD[1] / wpk + WASH_PALE * (1 - s.hemiD[1] / wpk)) * washLoud,
				(s.hemiD[2] / wpk + WASH_PALE * (1 - s.hemiD[2] / wpk)) * washLoud));
			// The Belt of Venus, on the far side of the sky from all of the above. It is worn by the dome and not
			// by the cloud — it is the sky's own back-scatter, and it is added where there is no cloud — so it
			// takes the day's rose straight from the table and is scaled by the sky's loudness and not by the
			// cloud's. `s.az` is the gone sun's bearing, and after sunset the table's is the moon's; the two lie
			// along the same road across the sky and the band is broad, so the first hour of the evening is worth
			// the few degrees of error and the band has thinned to nothing by the second.
			const beltLoud = CLOUD_LIGHT * BELT_LIGHT * light * w * clamp01(s.belt) * Math.max(0, belt);
			const bpeak = Math.max(s.beltD[0], s.beltD[1], s.beltD[2]) || 1;
			mat.setColor3("beltLight", new Color3(
				(s.beltD[0] / bpeak) * beltLoud,
				(s.beltD[1] / bpeak) * beltLoud,
				(s.beltD[2] / bpeak) * beltLoud));
			// Where the belt is in the canvas's own compass, how wide its quarter is, and how much of it is
			// spent overhead rather than along the line.
			mat.setFloat("beltAz", (s.az + 180) * DEG);
			mat.setFloat("beltLobe", beltLobe);
			mat.setFloat("beltCrown", beltCrown);
			// What this hour asked for, kept where a probe can read it back (`tools/cloudprobe.js`). The uniform
			// buffer is not legible from JavaScript, and a dusk that will not change is usually a number that
			// never arrived.
			mat.painted = { hour: s.hour, el: s.el, az: s.az, lum: s.lum, night: s.night, w, gather, given, bright, under, beltLoud, washLoud, shadeMix: shade * clamp01((SHADE_FULL - s.el) / SHADE_FULL) * (1 - clamp01(s.night)) };

			// The floor wears the sky's own colour — the fill's blue, which is what the air next to it is — and
			// it arrives only with the night: by day the cloud's own shading is the whole of its picture, and the
			// day was measured to pieces on that and is left exactly as it was.
			const hpeak = Math.max(s.hemiD[0], s.hemiD[1], s.hemiD[2]) || 1;
			const floor = CLOUD_LIGHT * NIGHT_SHARE * clamp01(s.night) * (1 + 1.6 * w) * nightFloor * s.moonlight;
			// How much of the moon's own shape to put back over that lid. One is the whole of it and nought is the
			// flat sheet as it shipped; `?nightshape=` is the taste-test. It goes out with the night and it goes out
			// with the moon, because with the moon under the ridge the walk in the shader is pointing at the ground
			// and there is no flank to speak of — the same three-tenths ramp the moon's own glow uses for going down.
			mat.setColor3("floorLight", new Color3(
				(s.hemiD[0] / hpeak) * floor,
				(s.hemiD[1] / hpeak) * floor,
				(s.hemiD[2] / hpeak) * floor
			));
			mat.setFloat("nightShape", nightShape * clamp01(s.night) * clamp01(moon) * clamp01((s.moonEl + 0.5) / 3));
			// The stars come out as the sky goes dark, and go back in before the sun is properly up: at the last
			// light of evening and the first of morning a bright star or two is still to be seen, which is what
			// the ramp rather than a switch is for.
			const fade = clamp01((STAR_SKY_LUM - s.lum) / STAR_SPAN) * clamp01(stars);
			mat.setColor3("starLight", new Color3(STAR_LIGHT * fade, STAR_LIGHT * fade * 0.98, STAR_LIGHT * fade));
			// The moon's place in the sky, in the canvas's own coordinates, and how much it brightens a cloud
			// lying next to it. Daytime is left out on purpose: the sun's own glow through a cloud is a real thing
			// and it is already in the day's shading, and putting this on top of it would move a look that has been
			// measured to pieces.
			//
			// This is the ROW's bearing and not `moonAz`: at night the two are the same place, and in the dusk the
			// row's bearing is the gone sun's, which is the lamp that is lighting that cloud. Moved to the moon's own
			// bearing — two degrees from the row's at half past seven — the glow's peak left the cloud band along the
			// line and the dusk frame lost 2.8 of its 62 points, which is a great deal to pay for two degrees.
			const el = s.el * DEG;
			mat.setVector4("moon", new BABYLON.Vector4(Math.sin(el), Math.cos(el), s.az * DEG, MOON_GLOW * clamp01(s.night)));
			// The air about the moon: as loud as the lamp that lights the garden (the row's `sun`, which at night IS
			// the moon), going out as the sky gets bright, and going down under the ridge as the moon sets.
			const mel = s.moonEl * DEG;
			mat.setVector3("moonPos", new BABYLON.Vector3(Math.sin(mel), Math.cos(mel), s.moonAz * DEG));
			const moonAmp = MOON_AMP * clamp01(moon) * clamp01(s.night) * clamp01(s.sun / MOON_LAMP) * clamp01((s.moonEl + 0.5) / 3);
			mat.setFloat("moonAmp", moonAmp);
			mat.painted.moonAmp = moonAmp;
			mat.painted.moonAz = s.moonAz;
			mat.painted.moonEl = s.moonEl;
		},
		/** The field slides round the sky. `delta` is seconds, and nought stops it (`?still=1`). */
		step(delta) {
			if (classic) dome.rotation.y -= delta * DRIFT * Math.PI * 2;
			else if (delta > 0) {
				wind += delta * DRIFT * Math.PI * 2;
				mat.setFloat("wind", wind);
			}
		},
	};
}
