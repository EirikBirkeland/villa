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
//   shading   every cloud is darkest where it is THICKEST, which is what a cloud base looks like from under
//             it: the light has crossed the whole cloud to get to you. So the coverage is summed down the
//             canvas, zenith to horizon, one column at a time, and that running total — the depth of cloud
//             overhead — is turned into light with one exponential. Thin wisps stay bright, fat middles go
//             grey, and the rims where a cloud thins catch the most light, all of it out of one number and no
//             hand-worked shading. The arithmetic is done in linear light, because that is the only place an
//             absorption makes sense, and put back through sRGB on the way to the canvas, which is where the
//             sampler takes it out again.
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
// WHAT IT DOES NOT DO, and a later hand may. It holds no light back: a sky full of cloud in this Villa leaves
// the sun and the fill exactly as they were, because the day's numbers come out of a table and not out of
// what the sky is wearing. It is also one layer, drifting at one rate; a second, higher, slower layer is the
// obvious next thing. The stars drift with it, which is wrong by the degree and invisible at that size.

import { texture } from "./textures.js";
import { randomGenerator } from "./noise.js";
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
// that a noon cloud is worth one sunlit wall: it is worth more, and that is what `CLOUD_HIGH` below is for.
const CLOUD_LIGHT = 1.25;

// THE NOON LIFT: how much louder a cloud is when the sun is well up than when it is on the line.
//
// WHY IT EXISTS. A cloud's loudness here rode on `w`, the hour's sky loudness, and the sky's loudness is a
// knob on the atmosphere shader, not a measure of the sun: the table gives lum 0.205 at noon and 0.30 at half
// past seven, so on that yardstick a dusk cloud is HALF AS LOUD AGAIN as a noon one, and a noon cloud came out
// of the tone curve no brighter than the pale sky next to it. Measured at noon against the clear sky a few
// degrees away: the gut of a heap wrote L 170 against a sky at L 192 — a cloud DARKER than the sky it stands
// in front of, which is the colour of a smudge and not of a cloud. A cloud is lit by the SUN, and when the sun
// is high its base is worth about twice what it is worth at dusk: this is that factor, and nothing else.
//
// HOW IT IS CUT: it climbs from nought six degrees up (where the afterglow takes over, and where every
// measured hour of the dusk therefore does not move one byte) to whole at thirty-one, and it is multiplied by
// (1 - night) so that the moon — whose elevation the table writes into `el` just as it writes the sun's —
// cannot buy a noon lift at midnight.
//
// 1.4 is what was looked at and kept. At noon it puts the gut of a fat heap just past the sunlit plaster of
// the terrace and its crown past the bloom's threshold, which is right: a noon cloud has a glare about its top.
// At 2.2 the sky became a sheet of magnesium and the bloom took the whole top of the frame; at 0.7 the heaps
// were still reading grey against a pale horizon. `?cloudhigh=` is the dial.
export const CLOUD_HIGH = 1.4;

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
// crossed `DEPTH_AT` degrees of, straight up, keeps a third of what its top has; `FLOOR` is what the blue of
// the sky all round manages to put back in. The two together are the whole shading: a wisp is white, the gut
// of a fat cloud is a grey you can feel the weight of.
//
// 0.34 was weighed against the old lid, where a heap's gut had other cloud above it in the same column and
// went near charcoal. With the field thinned the same arithmetic left the underside of the biggest noon heaps
// the greyest thing in the sky (`pictures/tmp/s107/`, read off `tools/stats.js`). A cumulus base under a high
// sun is grey AGAINST ITS OWN CROWN and light grey against the ground: half a sunlit wall at the very least.
// Half again is what ships.
const FLOOR = 0.52;
const DEPTH_AT = 5;

// How far the field slides in a second, as a fraction of the whole sky. Slower than a cloud looks in a
// photograph, because a visitor stands here for minutes and not for an hour.
const DRIFT = 0.0009;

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
function splat(cov, x, y, rx, ry, amp) {
	if (amp <= 0.001 || rx < 1 || ry < 1) return;
	const x0 = Math.max(-1, Math.floor(x - rx));
	const x1 = Math.min(MAP_W, Math.ceil(x + rx));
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
	const count = Math.round(96 * clamp01(cover));
	for (let i = 0; i < count; i++) {
		const el = 2.5 + Math.pow(rand(), 1.45) * 40;
		const across = 6 + Math.pow(rand(), 1.4) * 12;
		const tall = across * (0.42 + rand() * 0.36);
		const stretch = 1 / Math.max(0.34, Math.cos(el * DEG));
		const hw = px(across * stretch) / 2;
		const hh = px(tall) / 2;
		const cx = rand() * MAP_W;
		const cy = px(90 - (el + tall / 2));
		const weight = bandWeight(el) * cover * (0.28 + rand() * 0.34);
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

	// The high thin stuff above the band, with no vertical extent to speak of: it is there so the sky over
	// the cumulus is not bare. Kept narrow in compass on purpose — out there the sky is closing up on the
	// zenith, and a wide thin wisp at fifty degrees up comes down as a spoke off a wheel.
	for (let i = 0; i < Math.round(70 * clamp01(cover)); i++) {
		const el = 33 + rand() * 17;
		const across = 4 + rand() * 11;
		const stretch = 1 / Math.max(0.4, Math.cos(el * DEG));
		const cx = rand() * MAP_W;
		const cy = px(90 - el);
		const weight = cover * (0.04 + rand() * 0.09) * (1 - clamp01((el - 42) / 14) * 0.8);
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

	// Soften twice across: a puff ends with a slope, but the edge of a cloud is softer than any one puff
	// because there is always more cloud behind it — three pixels, then seven.
	const soft = new Float32Array(MAP_W);
	for (let y = 0; y < horizon; y++) {
		const row = y * MAP_W;
		for (let pass = 0; pass < 2; pass++) {
			const r = pass ? 3 : 1;
			for (let x = 0; x < MAP_W; x++) soft[x] = cov[row + x];
			for (let x = 0; x < MAP_W; x++) {
				let sum = 0;
				for (let k = -r; k <= r; k++) sum += soft[(x + k + MAP_W) % MAP_W];
				cov[row + x] = sum / (2 * r + 1);
			}
		}
	}

	// Clamp the coverage, and sum the depth of cloud overhead down every column at the same time.
	const depth = new Float32Array(MAP_W * MAP_H);
	const perPx = DEG_PER_PX / DEPTH_AT;
	for (let x = 0; x < MAP_W; x++) {
		let d = 0;
		for (let y = 0; y < horizon; y++) {
			const i = y * MAP_W + x;
			const c = Math.min(1, cov[i]);
			cov[i] = c;
			d += c * perPx;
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
export function cloudBytes({ seed = 7, cover = 1 } = {}) {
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
		const byte = srgbEncode(light);
		data[p] = byte;
		data[p + 1] = byte;
		data[p + 2] = byte;
		// The alpha is a smooth step over the coverage and not the coverage itself: a puff ends on a slope, and
		// painted straight the edge of a cloud is a line you could cut yourself on. Soft over the bottom
		// sixth, opaque by the middle.
		const a = clamp01((c - 0.03) / 0.3);
		data[p + 3] = Math.round(255 * a * a * (3 - 2 * a));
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
export function buildClouds(scene, { seed = 7, cover = 1, light = 1, stars = 1, starGain = 1, starSeed = 31, dust = 1, nightFloor = 1, glow = 1, lobe = GLOW_LOBE, belt = 1, beltLobe = BELT_LOBE, beltCrown = BELT_CROWN, moon = 1, high = CLOUD_HIGH } = {}) {
	if (!(cover > 0)) return null;

	// What the card is handed: the bytes, and not a canvas. See `cloudBytes` above — a canvas
	// premultiplies, so every empty (white, zero-alpha) texel arrives black, and the mip chain then paints the
	// cloud with that black. `gammaSpace = false` because the fragment shader takes these bytes back to light
	// itself; leaving it true decodes them twice and halves the cloud on the way past.
	const map = cloudBytes({ seed, cover });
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
const float PI = 3.14159265;
vec3 toLight(vec3 byte) {
	return mix(byte / 12.92, pow((byte + vec3(0.055)) / 1.055, vec3(2.4)), step(vec3(0.04045), byte));
}
void main(void) {
	vec4 cloud = texture2D(cloudMap, vUV);
	// Where in the sky a pixel is can be read straight off its coordinates, because the canvas was painted
	// as compass across and elevation down: no direction has to be carried up from the vertex shader.
	float az = vUV.x * 2.0 * PI;
	float sinEl = -cos(vUV.y * PI);
	float cosEl = sin(vUV.y * PI);
	float towards = sinEl * moon.x + cosEl * moon.y * cos(az - moon.z);
	// How much of the afterglow falls on this part of the sky: a broad lobe, whole over the sunset, gone on
	// the far side of it. The cloud's own depth shading is applied to it, because the light has to cross the
	// cloud to reach the eye from the far side of it, and that is why the gut of a fat cloud stays dark while
	// its rim burns.
	float towardsSun = pow(0.5 + 0.5 * cos(az - sunAz), sunLobe);
	vec3 light = toLight(cloud.rgb) * (tint + underLight * towardsSun);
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
	// And a cloud is never darker than the sky it is standing in front of.
	light = max(light, floorLight * (1.0 + glow));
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
	gl_FragColor = vec4(light * cloud.a + belt * (1.0 - (1.0 - ${BELT_THROUGH.toFixed(2)}) * cloud.a * cloud.a) + stars, cloud.a);
}
`;
	}

	const mat = new ShaderMaterial(
		"cloudsMat",
		scene,
		{ vertex: "villaCloud", fragment: "villaCloud" },
		{
			attributes: ["position", "uv"],
			uniforms: ["worldViewProjection", "tint", "floorLight", "starLight", "moon", "moonPos", "moonAmp", "underLight", "sunAz", "sunLobe", "beltLight", "beltAz", "beltLobe", "beltCrown"],
			samplers: ["cloudMap", "starMap"],
		}
	);
	mat.setTexture("cloudMap", tex);
	mat.setTexture("starMap", starTex);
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
	const EL_FROM = -6;
	const EL_TO = 88;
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
			const bright = CLOUD_LIGHT * light * w * (1 - 0.9 * clamp01(s.night))
				* (1 + high * clamp01((s.el - 6) / 25) * (1 - clamp01(s.night)));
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
			mat.painted = { hour: s.hour, el: s.el, az: s.az, lum: s.lum, night: s.night, w, gather, given, bright, under, beltLoud };

			// The floor wears the sky's own colour — the fill's blue, which is what the air next to it is — and
			// it arrives only with the night: by day the cloud's own shading is the whole of its picture, and the
			// day was measured to pieces on that and is left exactly as it was.
			const hpeak = Math.max(s.hemiD[0], s.hemiD[1], s.hemiD[2]) || 1;
			const floor = CLOUD_LIGHT * NIGHT_SHARE * clamp01(s.night) * (1 + 1.6 * w) * nightFloor;
			mat.setColor3("floorLight", new Color3(
				(s.hemiD[0] / hpeak) * floor,
				(s.hemiD[1] / hpeak) * floor,
				(s.hemiD[2] / hpeak) * floor
			));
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
			dome.rotation.y -= delta * DRIFT * Math.PI * 2;
		},
	};
}
