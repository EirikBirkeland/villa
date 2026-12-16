// The day, and the night that comes after it.
//
// Why this file exists: the Villa was a single photograph. Every light in it — the sun at 60, the sky's fill
// at 6.8, the bounce at 6, the haze, the sky in the water — was tuned by hand against one another at one
// moment, half past five, and the whole place was that moment forever. One number (the hour) now moves them
// together, and the reason that matters is not realism for its own sake: it is that the Villa has lamps, and
// a lamp is worth nothing in a garden the sun is standing on. Two things a day gives that a permanent
// afternoon cannot — a dusk where the string bulbs earn their keep, and a night to put two fireflies in.
//
// HOW IT IS ARRANGED. One table, read top to bottom, each row a moment of the day with every number that
// changes written out in full. Between the rows the numbers are mixed. There are no formulas: a sun path
// solved from latitude and declination was written first and thrown out, because the Villa's half past five
// is not an astronomical half past five (the sun stands at azimuth 160, a low southern afternoon sun, and
// an ephemeris would have put it in the west), and every attempt to make the light agree with arithmetic
// instead of with the picture has cost this project more time than it is worth. So the table says what the
// light does, in the open, in words and numbers that can be argued with.
//
// THE ROW AT 17.5 IS SACRED. It carries the exact bytes the Villa has always stood at — sun 60 at
// (1, .71, .46), sky fill 6.8 at (.4, .58, .88), bounce 6, haze (.52,.62,.5) at .005, the dome's 0.22 and
// 4 and 2, and the environment at 0.4 — because every picture in `pictures/` and every number in `NOTES.md`
// was measured against them. Move that row and you move the Villa's reference frame, and the next session
// will not be able to tell a change from a memory.
//
// WHAT IS NOT IN THE TABLE, and why:
//   The tone curve. It is one curve for the whole day; the eye does the rest. Pulling it at night washed out
//     what little light there was.
//   The shadow map. The moon casts through the same lamp as the sun. At the moon's strength a shadow edge is
//     a rumour, which is the truth of moonlight anyway.
//   The bounce's DIRECTION. It is derived from the sun every frame, the same way `src/world.js` derived it
//     once at boot, so at half past five it is the same vector to the last decimal.
//
// THE BELT (`belt`, `beltD`). A row may name a rose wash over the horizon OPPOSITE the sun — the Belt of Venus,
// the pink band that lies above the anti-solar horizon while the sun is on or just under the line. The dome's
// own atmosphere shader has no such term: it scatters forwards, so the quarter turned away from a low sun goes
// to a black board (measured at seven o'clock on the terrace stand pitched twenty-three degrees up at the far
// half of the sky: 48% of the strip along the top of the frame was pure black, cloud or no cloud). `belt` is
// how loud the wash is and `beltD` its colour; both are carried to
// the cloud dome, which is where the Villa keeps the sky's extra atmosphere (see the head of `src/clouds.js`),
// and a row that names nothing wears nought. Absent by day and at night, on purpose: the band belongs to the
// two hours round the sun crossing the line and to nothing else.
//
// THE MIRRORS. The pool's water and every glossy surface in the Villa read two cubemaps that are rendered
// ONCE (`skyCube` in src/main.js, `poolCube` besides it), because six draws of the world every frame is a
// price not worth paying for a sky that did not move. A sky that moves must pay something. So: the sky cube
// — six draws of one box — is refreshed at eight points of the day, and the pool cube, which is six draws of
// eleven hundred meshes, only at the four where the difference is undeniable: dawn, morning, dusk, night.
// Between them the pool's mirror is dimmed by the `night` column, which is both the truth (there is nothing
// to see at night, so there is nothing to mirror) and what hides a stale sunset in the water at midnight.

const { Color3 } = BABYLON;

import { paintDry } from "./materials.js";

/** A row of the table. `h` is the hour on a 24 clock; everything else is what the light does at that hour. */
const DAY = [
	// Midnight: the moon high in the south-west, a deep blue everything, and the lamps the only warm things.
	// Moon at 8 against the sun's 60 is a ratio of eight to one; the real figure is nearer a hundred and fifty,
	// and a night that dark is a black board with two white points in it, so it is a lie told on purpose and it
	// is the only one in this file. It was forty to one until this row was weighed a second time, and forty was
	// the wrong sort of honest: see the note on the half-past-eight row for what the lamps measured to be worth.
	{
		h: 0, az: 212, el: 46, sun: 8, sunD: [0.4, 0.5, 0.76], sunS: [0.5, 0.56, 0.7],
		hemi: 1.3, hemiD: [0.16, 0.22, 0.42], hemiG: [0.09, 0.1, 0.14],
		bounce: 0.55, bounceD: [0.28, 0.32, 0.44],
		lum: 0.024, rayl: 1.0, turb: 1.5, fog: [0.045, 0.06, 0.1], fogD: 0.0055, env: 0.05, night: 1,
	},
	// The last hour of the night, held so the deep hours do not drift while nobody is looking.
	//
	// WHY ITS MOON IS WEAKER THAN MIDNIGHT'S, and it is not the moon's doing. A moon at thirty-eight degrees is
	// no lower than one at forty-six, so a truthful moon here would be 8, as midnight's is — and that made a hump
	// in the ramp: measured at the home stand, the frame read L 33.4 at half past four, L 38.5 at five o'clock,
	// and L 33.3 at twenty past five, which is the sunrise row. The ground brightened, then went DARKER at the
	// moment the sun crossed the line, then climbed. The handover is at fault, not the sky: one lamp plays both
	// the moon and the coming sun, and its ELEVATION is interpolated with it, so at five o'clock the lamp is still
	// twenty-nine degrees up and pouring light down on the lawn, and at twenty past five it is flat on the line
	// raking the terrace at nothing. Writing this row down to three pays for the handover out of the deep hours
	// (three o'clock sits at L 31.8 instead of 35), which are the hours nobody stands in. Measured over again
	// after the trade: 30.5 at half past four, 35.7 at five, 35.7 at half past, 33.6 at twenty past, 37.6 at six,
	// 51.4 at half past six — a flat shoulder across the handover instead of a hump, and the sunrise is no longer
	// darker than the hour before it by more than a twentieth.
	//
	// What is left of the artefact, and known: that last 2.1-point dip at the sunrise row is the same interpolation
	// and cannot be paid for with this lamp — the row's own intensity was tried at 6 and bought 0.3, because a lamp
	// on the line has nothing to give a horizontal lawn. What the dawn row really wants is a second lamp (the moon
	// to itself, and the sun to itself) or a sky that lights the ground by itself at dawn; the release before this
	// one dipped 2.6 points at the same place, so it is no worse, only better documented.
	{
		h: 4.9, az: 236, el: 38, sun: 3, sunD: [0.4, 0.5, 0.76], sunS: [0.5, 0.56, 0.7],
		hemi: 1.4, hemiD: [0.16, 0.22, 0.42], hemiG: [0.09, 0.1, 0.14],
		bounce: 0.55, bounceD: [0.28, 0.32, 0.44],
		lum: 0.024, rayl: 1.0, turb: 1.5, fog: [0.045, 0.06, 0.1], fogD: 0.0055, env: 0.05, night: 1,
	},
	// Dawn, the sun on the line: the sky goes amber first and the ground keeps blue, and the lamps are still
	// burning because nobody has got up to switch them off. The dome is no darker than this and no cloudier:
	// at 0.05 with turbidity 2.6 the half of the sky away from the sunrise — which is all a north-facing view
	// ever gets — came out the colour of a wet slate roof, and a dawn with a grey ceiling is a Tuesday, not a
	// dawn. Less turbidity (the haze is what turns the anti-solar side to mud when the sun is low behind it)
	// and a little more luminance, and the north sky is a clean dark blue with a warm rim on the trees.
	{
		h: 5.7, az: 96, el: 0, sun: 6, sunD: [1, 0.42, 0.2], sunS: [1, 0.66, 0.4],
		// The moon is not the sun, whatever this row's `az` says: it is in the west-south-west, going down.
		moonAz: 252, moonEl: 24,
		hemi: 2.5, hemiD: [0.3, 0.34, 0.52], hemiG: [0.24, 0.24, 0.26],
		bounce: 2, bounceD: [0.5, 0.4, 0.34],
		// Dawn wears the same band as dusk, a little cooler in the hand: the anti-solar wash is on the far side of
		// the sky from the coming sun, and this is the hour it is at its widest and weakest.
		belt: 0.55, beltD: [1, 0.62, 0.66],
		lum: 0.075, rayl: 3.8, turb: 2.1, fog: [0.3, 0.27, 0.28], fogD: 0.006, env: 0.13, night: 0.7,
	},
	// Sunrise: a low orange rake, long shadows across the water, and the first moment the paving is warm.
	// Raised from 28 to 40 and the sky with it, because the first sunrise measured as a grey half-light —
	// mean L60, no rake to speak of, and every lamp still blazing — when the sun in this row is eight degrees
	// up and ought to be laying long shadows across the terrace. A low sun is weak, but 28 was weak in the
	// way of an overcast morning and not of a sunrise: the difference is that most of its light is in one
	// direction, and that needs the sun's own number to be worth something against the sky's.
	{
		h: 6.6, az: 108, el: 8, sun: 27, sunD: [1, 0.56, 0.3], sunS: [1, 0.76, 0.52],
		moonAz: 268, moonEl: 10,
		hemi: 5.3, hemiD: [0.38, 0.5, 0.8], hemiG: [0.36, 0.31, 0.26],
		bounce: 4.4, bounceD: [0.58, 0.46, 0.34],
		lum: 0.21, rayl: 4.0, turb: 2.0, fog: [0.44, 0.46, 0.42], fogD: 0.0055, env: 0.32, night: 0.05,
	},
	// Mid-morning: the sun has cleared the palms and the garden is itself again, cooler and whiter than the
	// late afternoon, which is the same light with the haze out of it.
	{
		h: 8.5, az: 130, el: 38, sun: 54, sunD: [1, 0.82, 0.66], sunS: [1, 0.9, 0.78],
		moonAz: 288, moonEl: -14,
		hemi: 6.4, hemiD: [0.4, 0.57, 0.86], hemiG: [0.42, 0.34, 0.24],
		bounce: 5.6, bounceD: [0.62, 0.5, 0.36],
		lum: 0.19, rayl: 4, turb: 2, fog: [0.51, 0.61, 0.51], fogD: 0.005, env: 0.43, night: 0,
	},
	// Noon: near overhead, the shadows under the things that cast them, and the hardest light the Villa ever
	// gets — but not the whitest, and 61 and not 70. The first noon was 70 at (1,.94,.85) with the fill up at
	// 7.6, and a browser showed what that is: the front glass, which is the biggest flat area in the start
	// view, came through at (243,207,165) — a sheet of cream with no room behind it — and the whole middle
	// band of the frame stood at L136 against L108 at half past five. A sun at the zenith is seen through less
	// air and is whiter than the evening's; it is not a lamp with the cover off. A third taken off the sun, a
	// shade of warmth put back in it, and a little out of the fill and the mirrors, and the glass shows the
	// room again instead of erasing it — the middle band of the frame came down from L136 to L125 and the mean
	// from 146 to 136, and the chairs behind the glass are furniture now.
	//
	// WHAT STILL BLOWS AT NOON, and it is not a fault: the middle of the front glass stays at (242,201,155).
	// That is the glass mirroring the sun out of the sky cube, high in the dome at noon and high in the
	// reflection from a standing eye — switched the sun's LAMP off (`?sun=0`) and it does not move a point,
	// because the dome keeps its sun; switched the room's own lamps off (`?room=0`) at half past five and the
	// same pixel falls to (58,53,39), which is what the room is then. A glazed south front at noon in this
	// climate is a mirror and a glare, and you do not see into it: leave it. The pixel sits on the tone curve's
	// shoulder, which is also why lowering the dome from 0.24 to 0.205 moved it not at all. THAT NOTE IS NOW
	// ANSWERED, and the answer is this row's `lum`. The blue channel of the noon sky measured raw 1.53 at 0.205
	// and the curve's shoulder runs out at about 0.9, so over half the sky above the horizon was sitting flat on
	// the top of the curve, where the curve squeezes blue back down towards green: a zenith that should have been
	// (65,128,190) — the same blue mid-morning gives — came through as (121,202,204), a mint wash, and every
	// cloud in the frame was a darker grey than the air next to it. Halving `lum` puts the sky back UNDER the
	// shoulder: measured at the zenith, noon is now (81,148,204), a blue again.
	//
	// The dome is also one of the Villa's LAMPS (every glossy and shaded surface reads the sky cube), so halving
	// it took a fifth out of the ground: the pool L137 -> L119, the shaded front wall L86 -> L64, the lawn
	// L130 -> L107. `env` is the dial for that lamp, and it is linear in the cube's radiance, so what the dome lost
	// in `lum` the row pays back in `env`: 0.37 -> 0.74, and the product (lum x env, the sky's ambient) is within
	// a hundredth of what it was. Measured back at the same stands: pool 135, wall 86, lawn 130, the front glass
	// (125,103,64) and nowhere near blown. That is the whole trick, and it is worth writing down for whoever
	// next is tempted to dim a dome: dim the SKY, and pay the ground back out of `env`, and the picture keeps its
	// brightness while getting a blue above it. Half past five is untouched, as it must be: its sun is low, its
	// blue measured raw under the shoulder already, and its bytes are the Villa's reference.
	{
		h: 12, az: 150, el: 74, sun: 61, sunD: [1, 0.9, 0.78], sunS: [1, 0.93, 0.82],
		moonAz: 305, moonEl: -18,
		hemi: 7.1, hemiD: [0.44, 0.6, 0.9], hemiG: [0.44, 0.36, 0.26],
		bounce: 6.1, bounceD: [0.64, 0.54, 0.4],
		lum: 0.105, rayl: 4.0, turb: 1.9, fog: [0.55, 0.64, 0.56], fogD: 0.0042, env: 0.74, night: 0,
	},
	// Mid-afternoon: the light begins to lean again and to warm. Its dome came down with noon's for the same
	// reason — 0.23 was 55 per cent past the shoulder at the zenith — but it stays a shade above noon, because
	// the air is thicker and the horizon band is what a visitor at this hour is looking at.
	{
		h: 15.4, az: 156, el: 46, sun: 66, sunD: [1, 0.85, 0.66], sunS: [1, 0.91, 0.76],
		moonAz: 330, moonEl: -16,
		hemi: 7, hemiD: [0.41, 0.58, 0.88], hemiG: [0.42, 0.34, 0.24],
		bounce: 6, bounceD: [0.62, 0.5, 0.36],
		lum: 0.15, rayl: 4, turb: 2, fog: [0.53, 0.62, 0.51], fogD: 0.0046, env: 0.63, night: 0,
	},
	// ---- HALF PAST FIVE. Do not move this row; see the head of this file. ----------------
	{
		h: 17.5, az: 160, el: 24, sun: 60, sunD: [1, 0.71, 0.46], sunS: [1, 0.88, 0.7],
		moonAz: 150, moonEl: -12,
		hemi: 6.8, hemiD: [0.4, 0.58, 0.88], hemiG: [0.42, 0.34, 0.24],
		bounce: 6, bounceD: [0.62, 0.5, 0.36],
		lum: 0.22, rayl: 4, turb: 2, fog: [0.52, 0.62, 0.5], fogD: 0.005, env: 0.4, night: 0,
	},
	// The last of the sun on the water: it goes down in the same quarter it came down all afternoon, and the
	// whole front of the house turns copper. The lamps come in here, because a lamp lit at sunset is what a
	// person actually does.
	//
	// Why `sun` is 26 and not the 44 it was: measured at 18:12 with the sun five degrees up, the ground of the
	// frame was TWICE as bright as the sky over it — strip means 109.5 against 53.3, a ratio of 0.49. Light that
	// has crossed seven times the air it crossed at noon cannot leave a wall brighter than the whole sky does;
	// the copper at sunset is real but it is copper and not the same white flood, so the strength now falls with
	// the altitude instead of only changing colour. The midday keys are untouched, so nothing the master matched
	// to photographs between nine and four has moved by a single unit.
	{
		h: 18.6, az: 168, el: 5, sun: 26, sunD: [1, 0.54, 0.26], sunS: [1, 0.8, 0.5],
		moonAz: 162, moonEl: -6,
		hemi: 5.4, hemiD: [0.42, 0.5, 0.78], hemiG: [0.4, 0.32, 0.24],
		bounce: 5, bounceD: [0.6, 0.44, 0.3],
		belt: 0.4, beltD: [1, 0.6, 0.56],
		// The sky's own four numbers stop being the afternoon's here, and `tools/skysweep.js` is why. Read
		// from a sky held clear of the roofs and measured in bands, rayleigh 4.6 with turbidity 2.6 paints a
		// green-grey wash from the line to the zenith — rgb(45,71,67) overhead against rgb(48,36,27) at the
		// line — and the quarter the sun went down in is no brighter than the quarter behind you. That is not
		// what a low sun does. Thin the air's molecules and put the scattering into its dust instead, and the
		// band the low sun is shining through comes out copper (rgb(95,66,61) at the line, rgb(128,133,104) a
		// little above it) while the sky over your head comes out blue (rgb(45,82,101)) — about the brightness it
		// had before, and now one part of it is gold and the other is blue.
		lum: 0.26, rayl: 2.6, turb: 2.4, mie: 0.005, fog: [0.5, 0.43, 0.37], fogD: 0.0055, env: 0.3, night: 0.2,
	},
	// The sun on the line: half of it down, and the hour the gold belongs to. Kept as a row of its own because
	// the two either side of it want different skies — one still has a sun above the ridge, the other is an
	// afterglow — and one stride between them spent the gold on the way.
	{
		h: 19.1, az: 170, el: 0.5, sun: 9, sunD: [1, 0.46, 0.2], sunS: [1, 0.7, 0.42],
		moonAz: 172, moonEl: 2,
		hemi: 4.3, hemiD: [0.38, 0.45, 0.72], hemiG: [0.32, 0.29, 0.24],
		bounce: 3.2, bounceD: [0.52, 0.4, 0.3],
		belt: 1, beltD: [1, 0.6, 0.58],
		lum: 0.3, rayl: 2.2, turb: 3, mie: 0.007, skyEl: 0.5,
		fog: [0.34, 0.32, 0.36], fogD: 0.0058, env: 0.24, night: 0.55,
	},
	// The afterglow: the sun is gone — only just, and that is the whole trick — the dome is still lit, and
	// this is the hour the string bulbs were designed for. Nothing here is bright and everything has colour.
	//
	// `skyEl` is what keeps this row from being a black board. The atmosphere in the sky has nothing left to
	// scatter once the sun is under its line: measured on the shipped build at this hour, the quarter away from
	// where the sun went down gave rgb(12,12,11) at the top of the dome and rgb(5,5,4) in the middle of it — a
	// black sheet with a darker hem, and 11.9% of the sky in the standing picture pure black. An eye at half
	// past seven does not see that, because the glow the sun left in the air is the brightest thing in the sky
	// for a quarter of an hour after it went. So the dome is shown a sun sitting three degrees above the line
	// while the lamps under it are dressed for one a degree below: the ground goes down with the hour the sun
	// actually left, and the sky goes down with the hour the eye is still standing in. Three degrees and not
	// eight: enough that the glow reaches up past the lip of the far ridge — which stands six to nine degrees up
	// in this quarter, and stole the strip of sky a visitor actually sees — rather than dying behind it, and
	// low enough that the disc itself stays hidden behind that ridge. A sun sitting visibly on a hill the real
	// sun went behind an hour ago is the one thing this trick must not do.
	{
		h: 19.5, az: 172, el: -1, sun: 2.5, sunD: [0.85, 0.42, 0.28], sunS: [0.6, 0.4, 0.3],
		moonAz: 178, moonEl: 5,
		hemi: 3.0, hemiD: [0.3, 0.33, 0.56], hemiG: [0.22, 0.21, 0.24],
		bounce: 1.8, bounceD: [0.4, 0.34, 0.34],
		belt: 0.6, beltD: [0.95, 0.56, 0.58],
		lum: 0.16, rayl: 1.8, turb: 3.4, mie: 0.009, skyEl: 3,
		fog: [0.24, 0.24, 0.31], fogD: 0.006, env: 0.17, night: 0.85,
	},
	// The gap between the afterglow and the moon. Without this row the sky gets brighter after it has finished
	// darkening: the atmosphere the dome is drawn with answers far more to how HIGH its light is in the sky than
	// to how loud that light is, so as the moon — which is the dome's sun after sunset — climbs from the line
	// towards the twenty-six degrees it stands at by half past eight, a dimmer lamp set higher throws a
	// brighter sky than the afterglow it came after. Measured on the sight that looks south-east: the strip of
	// sky along the top read 59 at half past seven and 74 at eight o'clock, and the build that shipped had the
	// same kink its own way (33 then 49). So here the moon is dressed low — eleven degrees at eight o'clock —
	// with the sky's loudness down with it, and the run reads 59, 51, 49, 42 from half past seven to ten past
	// nine: falling all the way, with no step where the moon takes over.
	//
	// Setting this row's dome-sun below the line instead — which is the obvious thing to try — is worse: with
	// the light under the horizon and the sky this dim, the whole upper quarter of the picture goes pure black
	// (27% of it at eight o'clock). The sky has to be dimmed by turning it down, not by hiding its sun.
	//
	// Every lamp in this row is the mix of the two either side of it, because the ground must not notice the row
	// is here: only the sky's own numbers are shaped. ONE is not — the moon. It climbs through this row from
	// eleven degrees to twenty-six, and a moon that climbs is a lamp that gets brighter, so the row's moon is
	// written a little above its neighbours' mix (3.5 against a mix of 2.3) and the ground arrives at
	// half past eight lit by a moon instead of by nothing. See the next row for what that moon is for.
	{
		h: 20.2, az: 186, el: 11, sun: 3.5, sunD: [0.61, 0.48, 0.52], sunS: [0.54, 0.49, 0.52],
		hemi: 2.0, hemiD: [0.23, 0.27, 0.49], hemiG: [0.15, 0.15, 0.19],
		bounce: 1.2, bounceD: [0.34, 0.33, 0.4],
		belt: 0,
		lum: 0.085, rayl: 1.6, turb: 2.2, mie: 0.004, skyEl: 6,
		fog: [0.15, 0.15, 0.2], fogD: 0.0057, env: 0.065, night: 0.93,
	},
	// Night proper: the moon is up in the east and the garden is blue-black with warm points in it.
	//
	// WHICH LAMP IS LIGHTING THE GROUND, measured at half past nine with `tools/whichlamp.js` (one lamp taken
	// out at a time, the frame read back). On the garden north of the house, where the moon is behind the
	// building: the SKY'S MIRROR is worth 10.4 of the ground's 28 points of light, the wall's own lamps 1.3,
	// the moon and the sky's fill and the ground's bounce together under 1.5. On open lawn to the south: the
	// mirror is worth a tenth of it and the moon a sixth. That was with the moon at 2.6 and the mirror at
	// 0.045, and it is why the night read as a flat board with lamps on it: the only lamp in the Villa that
	// falls from a DIRECTION — the one that gives a trunk a lit side and a roof a shadow — was worth four per
	// cent, and the flat one was worth thirty-seven.
	//
	// So the moon goes up nearly three times over (2.6 to 7) and the mirror comes down (0.045 to 0.022), which is
	// the trade the previous note asked for and did not measure: it raised the moon by two thirds and called it
	// directional light, and four thirds of the ground stayed a flat film. Measured again with the trade made, at
	// the same stands and the same hour: the moon is now worth 4.2 of the sward's 27 points of light on the lawn
	// west of the pool (it was worth under 1 of 20), the sward's SPREAD within itself goes 6.0 to 8.9 — there are
	// lit places and shadowed places now, and the banana tree's shadow lies on the grass under it, which is the
	// whole thing a mirror cannot do.
	//
	// But the mirror was not put all the way down, and the second audit says why. At 0.022 the north face of the
	// house went from 17.4% of the frame pure black to 28.1%: a wall with two lamp pools in a black field. Taken
	// apart at that stand, with the moon behind the building and worth exactly nothing (0.0 of 20.6 — the day is
	// doing its job), the mirror is the ONLY thing between that wall and a silhouette: out goes 5.5 points of the
	// frame and 7.8 of the ground strip, and the ground's black goes from 1.7% to 12.9%. So the mirror comes back
	// to 0.055 here and 0.05 through the deep hours (0.065 at half past eight, where the dusk is still paying it),
	// which is where the wall keeps a floor — 24.2% of its frame black against the released build's 17.4% and the
	// 28.1% the cut left — and the lawn keeps what the moon gave it: on the lawn west of the pool the sward went
	// 15.2 to 16.5 and its SPREAD within itself 6.5 to 8.5, lit places and shadowed places, the banana tree's
	// shadow lying on the grass under it. Raising the moon to 7 costs the shaded face 4.7 points of frame black
	// (17.4% to 22.1%) even with the mirror back at the released 0.07, and that is the honest price of a moon that
	// is really behind the house: the face is a wall in shadow, and it is the wall's own two lamps that own it.
	// What the night pays overall is nothing: the frame on that same lawn goes 20 to 18, so the night is darker
	// than it was and simply has direction in it now. Noon and half past five did not move: `cmp` says so.
	//
	// WHAT IS STILL WRONG, and known: a hemisphere light in Babylon's PBR shader is a lamp at the zenith, so
	// it lights faces turned UP and almost nothing else — switching the sky's fill clean out of the night
	// moved the frame by four tenths of a point, and scaling its `groundColor` by 2.6 moved it not at all.
	// A shaded wall therefore cannot be held up by `hemi`; only the mirror, the sun or a lamp can reach it.
	{
		h: 20.8, az: 196, el: 26, sun: 7, sunD: [0.42, 0.52, 0.78], sunS: [0.5, 0.56, 0.7],
		hemi: 1.75, hemiD: [0.17, 0.23, 0.44], hemiG: [0.1, 0.11, 0.15],
		bounce: 0.7, bounceD: [0.29, 0.33, 0.45],
		lum: 0.03, rayl: 1.2, turb: 1.6, mie: 0.003, fog: [0.06, 0.08, 0.13], fogD: 0.0055, env: 0.055, night: 1,
	},
	// Small hours, held against the same numbers as midnight. The moon is higher here than at half past eight
	// and it is dressed a little stronger with it, which is the one direction in the sky the night has.
	{
		h: 23.6, az: 206, el: 40, sun: 7.5, sunD: [0.4, 0.5, 0.76], sunS: [0.5, 0.56, 0.7],
		hemi: 1.3, hemiD: [0.16, 0.22, 0.42], hemiG: [0.09, 0.1, 0.14],
		bounce: 0.55, bounceD: [0.28, 0.32, 0.44],
		lum: 0.024, rayl: 1, turb: 1.5, fog: [0.045, 0.06, 0.1], fogD: 0.0055, env: 0.05, night: 1,
	},
];

// When the two cubemaps are redrawn. The sky cube is six draws of one box and can afford eight a day; the
// pool cube is six draws of the whole garden and is only paid for four times, at the hours where a stale
// mirror is a visible lie.
export const START_HOUR = 7;
const SKY_HOURS = [5.7, 6.6, 8.5, 12, 15.4, 17.5, 18.6, 19.1, 19.5, 20.2, 20.8, 0];
const VIEW_HOURS = [5.9, 8.5, 18.8, 20.2];

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// What the dome was built with, and what every row that says nothing about dust is therefore wearing.
// `src/world.js` sets these two on the sky material at the build; a row only moves them by naming them.
const MIE = 0.002;
const MIE_G = 0.8;

// How much sky optical depth one unit of the cloud field's cover gives the sky, at night. The vendored sky's
// `CLOUD_TAU_MAX` is 15, so 0.005 is an optical depth of 0.075 — the moon's disc keeps 93 per cent of itself and
// the rest of its light goes into a bloom round it. Weighed at 0.03 (the sky went grey and the stars were washed:
// the sky strip a third up at midnight), at 0.01, at 0.005 and at nought, at half past nine and at midnight
// against `releases/v0.143.0`, and looked at; 0.005 is where the moon blooms and the stars and the sky's own
// colour survive. `?haze=0` is nought, which is v0.143.0's look, and a fraction of one thins the haze out.
const HAZE_PER_COVER = 0.005;

// How much of the hour's haze colour is lent back to the far ridge as light of its own, and how the three
// channels of that lent light differ from one another. See the block in the hour update that uses them.
const RIDGE_HAZE = 0.09;
const RIDGE_HAZE_COOL = [0.92, 0.98, 1.42];

// The colour a row wears when it names a loudness but no colour, so that a band's edges are not mixed towards
// grey on the way to zero. Any rose will do — the loudness is nought at the edges anyway.
const BELT_D = [1, 0.6, 0.58];

/** Where the sun (or, at night, the moon) stands: degrees clockwise from north, and above the horizon. */
export function sunFromHour(hour) {
	return skyAt(hour);
}

/** Every light number for one hour, mixed out of the table. Read-only: it hands back new values each time. */
export function skyAt(hour) {
	const h = ((hour % 24) + 24) % 24;
	let i = 0;
	while (i < DAY.length - 1 && DAY[i + 1].h <= h) i++;
	const a = DAY[i];
	const b = DAY[(i + 1) % DAY.length];
	const span = (b.h > a.h ? b.h : b.h + 24) - a.h;
	const t = span > 0 ? Math.min(1, Math.max(0, (h - a.h) / span)) : 0;
	// Mixed with a soft step rather than a straight line: light does not change at a constant rate, it
	// loiters near the top and the bottom of its arc and moves quickest in the middle of the morning.
	const s = t * t * (3 - 2 * t);
	// Fade the ambient light across midnight independently of the lamp timers
	// and nocturnal animals. Keep a faint rim on leaves in the darkest hours.
	const edge = h < 12 ? (h - 3.5) / (5.7 - 3.5) : (23.4 - h) / (23.4 - 20.2);
	const tLight = clamp01(edge);
	const fade = tLight * tLight * (3 - 2 * tLight);
	const moonlight = lerp(0.055, 1, fade * fade);
	return {
		hour: h, moonlight,
		az: lerp(a.az, b.az, s),
		el: lerp(a.el, b.el, s),
		sun: lerp(a.sun, b.sun, s) * moonlight,
		sunD: lerp3(a.sunD, b.sunD, s),
		sunS: lerp3(a.sunS, b.sunS, s),
		hemi: lerp(a.hemi, b.hemi, s) * moonlight,
		hemiD: lerp3(a.hemiD, b.hemiD, s),
		hemiG: lerp3(a.hemiG, b.hemiG, s),
		bounce: lerp(a.bounce, b.bounce, s) * moonlight,
		bounceD: lerp3(a.bounceD, b.bounceD, s),
		lum: lerp(a.lum, b.lum, s) * moonlight,
		rayl: lerp(a.rayl, b.rayl, s),
		turb: lerp(a.turb, b.turb, s),
		// The anti-solar rose, and its colour. A row that says nothing wears nought, which is what keeps the
		// measured hours of the day and the whole of the night byte for byte what they were.
		belt: lerp(a.belt ?? 0, b.belt ?? 0, s),
		beltD: lerp3(a.beltD ?? BELT_D, b.beltD ?? BELT_D, s),
		// Dust in the air, and how forward-leaning its scattering is. A row that says nothing keeps what
		// `src/world.js` built the dome with, which is why the whole afternoon is untouched by their being here.
		mie: lerp(a.mie ?? MIE, b.mie ?? MIE, s),
		mieG: lerp(a.mieG ?? MIE_G, b.mieG ?? MIE_G, s),
		// Where the dome's own sun stands, which from the afterglow onwards is not where the sun is.
		skyEl: lerp(a.skyEl ?? a.el, b.skyEl ?? b.el, s),
		fog: lerp3(a.fog, b.fog, s),
		fogD: lerp(a.fogD, b.fogD, s),
		env: lerp(a.env, b.env, s) * moonlight,
		// Where the MOON stands, which from the afterglow onwards is not where this row's `az` is: the row's own
		// bearing is a stage-manager's, and after sunset it is the gone sun's. A row that says nothing is a night
		// row, and its lamp IS the moon. `src/clouds.js` hangs the disc and its glow on these two.
		//
		// One known lie, and it is a harmless one: between the mid-afternoon row (330) and half past five (150) the
		// plain lerp takes the moon the long way about, back through the west and south, instead of on over the north
		// where a setting moon goes. It cannot be seen, because in those hours the moon is between twelve and eighteen
		// degrees BELOW the ridge and `moonAmp` is nought; said here so that the next hand does not spend an evening
		// chasing it. If the moon is ever given a real path, this wants a wrap-aware lerp (shortest way about).
		moonAz: lerp(a.moonAz ?? a.az, b.moonAz ?? b.az, s),
		moonEl: lerp(a.moonEl ?? a.el, b.moonEl ?? b.el, s),
		night: lerp(a.night, b.night, s),
	};
}

/** The hour in plain English, on the quarter hour, for the line of type under the villa's name. */
export function hourWords(hour) {
	const NAMES = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
	const h = ((hour % 24) + 24) % 24;
	const whole = Math.floor(h + 1e-4);
	const q = Math.round((h - whole) * 4) / 4;
	// "midnight" and "noon" only when it is exactly one of them: "half past noon" is the sort of phrase that
	// makes a reader think a clock is wrong.
	const exact = (i) => ((((i % 24) + 24) % 24) === 0 ? "midnight" : (((i % 24) + 24) % 24) === 12 ? "noon" : NAMES[((i % 12) + 12) % 12]);
	const plain = (i) => NAMES[((i % 12) + 12) % 12];
	if (q === 0) return exact(whole);
	if (q === 0.25) return `quarter past ${plain(whole)}`;
	if (q === 0.5) return `half past ${plain(whole)}`;
	return `quarter to ${plain(whole + 1)}`;
}

/**
 * The day, running. `rig` is everything in the scene whose numbers move with the sky; `set` and `advance`
 * are the only ways to move it, because a light number written anywhere else cannot be argued with.
 */
export function buildDayCycle(scene, rig) {
	const { sky, light, hemi, bounce, mats } = rig;
	// What the lamps look like in daylight, taken off the materials before anything is touched, so the
	// night can be added on top of the numbers `src/materials.js` chose instead of over them.
	const off = {
		glow: mats.lampGlow.emissiveColor.clone(),
		lens: mats.poolLamp.emissiveColor.clone(),
		waterEm: rig.water ? rig.water.emissiveIntensity : 1,
		poolFill: (rig.poolLights || []).map((l) => l.intensity),
		room: (rig.roomLamps || []).map((l) => l.intensity),
		// The garden's night lamps are the opposite of every other lamp here: the room and the pool fittings
		// are written at their daytime strength and turned UP by the night, while a garden lantern is dark by
		// day and burns at its captured strength only when it is night. So the number below is not a daylight
		// value at all, it is the flame, and the night fraction multiplies it.
		flame: (rig.nightLamps || []).map((l) => l.intensity),
		mirror: rig.water && rig.water.reflectionTexture ? rig.water.reflectionTexture.level : 1,
	};
	/**
	 * Materials whose own glow is borrowed daylight: the pond's water, the watercourse's water, and the damp
	 * earth of its banks. Each was given a little emissive colour to stand in for the light coming back off the
	 * lawn and the sky, which is honest at noon and a lie at midnight — measured at midnight on the bank view,
	 * where the lawn had fallen to (8,20,2) and the stones to (16,17,10) while the water sat at (41,44,23) and
	 * the bank at (44,33,14): a garden gone dark with a luminous ditch through it.
	 *
	 * The pool's water is NOT in this list. It has two fittings in its far wall that are lamps, and it is
	 * handled by `waterEm` above, which takes it down only halfway because half of what it shows is electric.
	 * The pond and the watercourse have no lamps at all, so their borrowed daylight goes almost all the way.
	 */
	const sunGlow = (rig.sunGlow || []).map((e) => ({
		mat: e.mat,
		at: e.mat.emissiveIntensity,
		amount: e.amount === undefined ? 0.92 : e.amount,
	}));
	const hazeMats = Object.values(mats).filter((m) => m && m.userData && m.userData.hazeLend && m.emissiveColor);
	// What they look like burning: garden bulbs a warm amber loud enough to trip the bloom (its threshold
	// is 1.6, so a bulb under that is a grey bead and over it is a lamp), and the pool's two fittings
	// turned back into the lamps they are shaped like.
	const on = {
		glow: new Color3(2.1, 1.5, 0.68),
		lens: new Color3(0.3, 1.5, 1.7),
		// The two fittings in the pool's far wall, as a multiple of their daytime number. It was 1.55, and at
		// half past nine the basin came back brighter than the sky over it (the bottom strip of the start view at
		// L 58 against a sky at 26) — a floodlit swimming gala at midnight. A lit pool at night is a real and
		// beautiful thing, but it is a deep cyan glow that is brightest at the fittings and dies away from them,
		// and not the loudest object in the garden; 1.2 keeps the glow and hands the loudness back to the room's
		// windows and the string bulbs, which is where a night picture wants its loudest warm thing.
		poolFill: 1.2,
		room: 1.5,
	};

	let hour = rig.start === undefined ? START_HOUR : rig.start;
	// The hour the mirrors were baked under. `src/main.js` renders the sky cube and prefilters it once while
	// the sun still stands where `src/world.js` put it; if the day is then set to that same hour, the mirrors
	// already agree and a second pass is pure loss — measured, because it was not believed: setting the hour
	// at boot unconditionally took the start view from mean 114 to mean 110 and the ground from L134 to L130,
	// four points of light out of the whole picture, from softening an already-softened sky.
	let reflectedHour = hour;
	// `null` and not `false`, so that the very first `apply()` always reports which half of the day it is:
	// started at nine in the morning the night number never crosses a half, and a state written only on a
	// crossing would never be written at all — which is exactly how the cockroaches were found walking about
	// at noon with the fireflies awake alongside them.
	let wasNight = null;
	let passedSky = [];
	let passedView = [];
	const state = { hour, night: 0, sun: null };

	const crossed = (marks, from, to) => marks.filter((m) => (from < to ? m > from && m <= to : m > from || m <= to));

	// A shower can arrive while the clock is paused. Read the wetness after the rain
	// has advanced, including the first frame of a visit in the middle of a shower.
	let dryDensity = scene.fogDensity;
	if (rig.wetness) {
		const clouds = scene.getMaterialByName("cloudsMat");
		scene.onBeforeRenderObservable.add(() => {
			const wet = rig.wetness();
			if (!rig.noFog) scene.fogDensity = dryDensity * (1 + 0.95 * wet);
			if (clouds) clouds.setFloat("shower", wet);
		});
	}

	function apply() {
		const s = skyAt(hour);
		const lock = rig.locks || {};
		state.hour = s.hour;
		state.night = s.night;
		state.moonlight = s.moonlight;
		// Where the hour stands, as well as how bright it is: a tool that wants to move the sky's sun about
		// (see tools/skysweep.js) has to know where it already is.
		state.az = s.az;
		state.el = s.el;
		const a = (s.az * Math.PI) / 180;
		const e = (s.el * Math.PI) / 180;
		const dir = { x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: -Math.cos(a) * Math.cos(e) };
		state.sun = dir;

		// Measured before this was written: at noon the sun carries barely a fifth of the brightness of the front
		// of the house. Cut the sun from 61 to 9 — down to a seventh — and the sunlit strip of the picture only
		// falls from 142.5 to 109.7, because the hemisphere, the bounce and the sky's own fill between them carry
		// four fifths of the daylight. That is why a sunlit wall answered a two-fifths cut in the sun with a
		// twentieth of the change, why full sun reads flatter than it should, and why dusk could not dim: the
		// ground stayed lit by fill long after the sun had gone weak, and at half past six the terrace was twice
		// as bright as the whole sky over it. So the daylight fill is halved and the sun lifted to pay part of it
		// back. Seen at noon the change is deeper shadow under the eaves and a roof with relief in it; seen at
		// dusk the sky/ground ratio goes 0.82 to 0.92 at the same brightness band, and no hour shows black crush.
		// All three factors ease back to one as `night` rises: the moon's fill was tuned on its own numbers and
		// the night is left exactly as it was measured. Address-bar dials `?hemi=`, `?bounce=`, `?env=` and `?sun=`
		// still override the whole business for anyone who wants to argue.
		// The dry surfaces' mirror, put back as the lamps take over from the sun. The mirror being cut is a
		// daylight fault — it is the sun's disc thrown off a board turned square to it — and the night of this
		// Villa was measured and argued into shape with the mirror whole, so the whole correction rides on the
		// day's own night number. `paintDry` in `src/materials.js` has the rule and the numbers.
		// The wetness goes in with it. This line runs on every hour change, and without the wetness it would wipe the
		// wet look off a garden that is still standing in the rain.
		paintDry(mats, s.night, { shine: rig.dryShine, lift: rig.dryLift, wash: rig.moonWash, wet: rig.wetness ? rig.wetness() : 0 });

		const w = 1 - Math.min(1, Math.max(0, s.night));
		const fillNow = 1 - 0.5 * w;
		const envNow = 1 - 0.5 * w;
		const sunNow = 1 + 0.28 * w;
		const evening = Math.exp(-(((s.hour - 18.9) / 1.06) ** 2));
		const dawn = Math.exp(-(((s.hour - 6.1) / 1.07) ** 2));
		const twilight = rig.newAir ? evening + dawn : 0;

		light.direction.set(-dir.x, -dir.y, -dir.z);
		if (!lock.sun) light.intensity = s.sun * sunNow;
		light.diffuse.set(s.sunD[0], s.sunD[1], s.sunD[2]);
		light.specular.set(s.sunS[0], s.sunS[1], s.sunS[2]);

		if (!lock.hemi) hemi.intensity = s.hemi * fillNow;
		hemi.diffuse.set(s.hemiD[0], s.hemiD[1], s.hemiD[2]);
		hemi.groundColor.set(s.hemiG[0], s.hemiG[1], s.hemiG[2]);

		// The same vector `src/world.js` built once at boot, so half past five gets what it always had.
		bounce.direction.set(-dir.x * 0.7 - 0.3, -0.4, -dir.z * 0.7);
		// Gated like the sun and the fill: the head of this block promises that `?bounce=` overrides the whole
		// business, and it did not — the day wrote this lamp back every frame, so the dial was read once at boot
		// and then overwritten. Measured: `?bounce=14` at noon moved the front wall not one point.
		if (!lock.bounce) bounce.intensity = s.bounce * fillNow;
		bounce.diffuse.set(s.bounceD[0], s.bounceD[1], s.bounceD[2]);
		// The numbers the day last wrote, kept. Something standing between the sun and the garden — a blast's
		// cloud — has to shade from the day's own value and not from whatever the lamp happens to be holding,
		// because multiplying the live number every frame compounds: with a cloud overhead for a minute the sun
		// arrives at nothing at all, which is what was measured before this line was written.
		if (rig.newAir) {
			// Open shade takes its colour from the sky, while the direct
			// light remains warm. Let the last moonlit detail survive at night.
			if (!lock.hemi) hemi.intensity *= 1 + 0.26 * s.night;
			hemi.diffuse.b *= 1.11 + 0.13 * twilight;
			hemi.diffuse.g *= 1.04 + 0.12 * s.night;
			hemi.groundColor.r *= 0.86;
			hemi.groundColor.b *= 1.14;
			if (!lock.bounce) bounce.intensity *= 0.84;
			if (!lock.sun) light.intensity *= 1 - 0.28 * twilight;
		}
		state.lamps = { sun: light.intensity, hemi: hemi.intensity, bounce: bounce.intensity };

		sky.luminance = lock.sky ? sky.luminance : s.lum;
		sky.rayleigh = lock.rayl ? sky.rayleigh : s.rayl;
		sky.turbidity = lock.turb ? sky.turbidity : s.turb;
		sky.mieCoefficient = s.mie;
		sky.mieDirectionalG = s.mieG;
		// The dome's sun stands where the hour says the SKY's sun stands, which is the real one until the
		// afterglow row and three degrees above the line after it (see `skyEl` in the table). The lamps below
		// are dressed from `dir`, the real one, so a shadow still points at the sun that is actually gone.
		{
			const e2 = (s.skyEl * Math.PI) / 180;
			sky.sunPosition.set(
				Math.sin(a) * Math.cos(e2) * sky.distance,
				Math.sin(e2) * sky.distance,
				-Math.cos(a) * Math.cos(e2) * sky.distance
			);
		}

		// The clouds, if the sky is wearing any. They are dressed out of this row of the table and nowhere
		// else, so a cloud cannot be bright at an hour the ground is dark (`src/clouds.js`).
		if (rig.paintClouds) rig.paintClouds(s);
		// The haze the cloud field gives the sky, as the sky's own optical depth. This is the ONLY way the moon's
		// body can be made to wear weather: the disc is drawn by the sky itself (see the head of `src/clouds.js`),
		// and in the vendored sky the term that draws it reads `cloudiness` — the disc is multiplied by
		// `exp(-15 * cloudiness)` and what is taken off it comes back as a forward-scattered bloom round the lamp.
		// It is a single number for the whole sky and cannot be put in one place, so it is dressed from the field's
		// own cover, which is the same field the dome wears: a thick night dims the moon and blooms it all round,
		// and a clear night leaves it crisp. Gated by `night`, because the sun's disc has been measured to pieces
		// at noon and half past five and is not to be hazed by a new opinion.
		sky.cloudiness = (rig.cloudCover || 0) * HAZE_PER_COVER * clamp01(rig.haze === undefined ? 1 : rig.haze) * clamp01(s.night);

		if (!rig.noFog) {
			const [red, green, blue] = s.fog;
			// Humid air carries a little of the sky colour all the way down to the trees.
			scene.fogColor.set(
				red + 0.055 + 0.043 * s.night,
				green + 0.055 + 0.102 * s.night,
				blue + 0.17 + 0.018 * s.night,
			);
			dryDensity = s.fogD * (1.43 + 0.74 * s.night);
			if (rig.newAir) {
				scene.fogColor.set(
					red - 0.021 + 0.15 * s.night + 0.09 * twilight,
					green + 0.046 + 0.107 * s.night + 0.022 * twilight,
					blue + 0.255 - 0.024 * s.night + 0.011 * twilight
				);
				dryDensity *= 0.84 + 0.12 * dawn;
			}
			scene.fogColor.scaleInPlace(Math.sqrt(s.moonlight));
			scene.fogDensity = dryDensity;
		}
		// A small skylight fill still separates the two ridges on the unlit side of the valley.
		for (const mat of hazeMats) {
			const ask = mat.userData.hazeLend;
			const lend = rig.noFog ? 0 : RIDGE_HAZE * s.moonlight * ask * clamp01(rig.ridgeHaze === undefined ? 1 : rig.ridgeHaze);
			mat.emissiveColor.set(
				s.fog[0] * RIDGE_HAZE_COOL[0] * lend,
				s.fog[1] * RIDGE_HAZE_COOL[1] * lend,
				s.fog[2] * RIDGE_HAZE_COOL[2] * lend
			);
		}
		scene.environmentIntensity = lock.env ? scene.environmentIntensity : s.env * envNow;

		// The lamps. Every one of them comes up on the same `night` number, so dusk cannot leave a bulb
		// half-lit while its neighbour is already burning.
		const n = s.night;
		mats.lampGlow.emissiveColor.set(
			lerp(off.glow.r, on.glow.r, n), lerp(off.glow.g, on.glow.g, n), lerp(off.glow.b, on.glow.b, n));
		mats.poolLamp.emissiveColor.set(
			lerp(off.lens.r, on.lens.r, n), lerp(off.lens.g, on.lens.g, n), lerp(off.lens.b, on.lens.b, n));
		(rig.poolLights || []).forEach((l, i) => { l.intensity = off.poolFill[i] * (1 + (on.poolFill - 1) * n); });
		(rig.roomLamps || []).forEach((lamp, i) => {
			const factor = lamp.nightFactor ?? on.room;
			lamp.intensity = off.room[i] * (1 + (factor - 1) * n);
		});
		// The garden's own lamps: out by day, at full flame by night. The two cases at the back door are what
		// keeps the north face of the house off being a black board at midnight.
		//
		// The strength a garden lamp needs is not the strength a room lamp needs, and the reason is in the
		// library and not in taste: Babylon fades a point light by the square of the distance and then by a
		// further 1/81, so a lamp of 9 units two metres from a board is worth about a hundredth of what a
		// visitor would call light. The two cases here stand at 11 with a 5 m reach and are worth having because
		// they sit within an arm's length of the plaster (`tools/lampgain.js` measures the whole of that: the
		// rear view at midnight goes from a mean of 22.9 to 7.9 when they are put out). Anything hung higher than
		// a metre above what it is meant to light has to be paid tens of units to say anything at all.
		//
		// And put out of the scene when they are out, not left burning at zero: a light at zero intensity still
		// stands in the queue for the six slots any one surface is given, which is how the visitor's flashlight
		// once stole the sky's fill light off the back wall. Measured here: with two dark lanterns left enabled,
		// the room at ten in the morning fell from a mean of 120 to 117 while nothing else moved.
		const burn = rig.newAir ? n * (1.76 - 0.48 * n) : n;
		(rig.nightLamps || []).forEach((l, i) => {
			// The two lanterns on the back wall can be turned up from the address bar, because they are the only
			// light on that wall and the only lever on its black. `?back=2` doubles them; see `?lantern=` in
			// `src/main.js` for the sala's lantern, which is the same kind of dial.
			const gain = l.name.indexOf("backLantern") === 0 ? (rig.backGain === undefined ? 1 : rig.backGain) : 1;
			const flame = off.flame[i] * burn * gain;
			l.intensity = flame;
			const want = flame > 0.02;
			if (l.isEnabled() !== want) l.setEnabled(want);
		});
		// A dark garden has nothing to show the water, and saying so is what keeps a stale mirror in the
		// pool from handing midnight a sunset.
		if (rig.water && rig.water.reflectionTexture) rig.water.reflectionTexture.level = off.mirror * (1 - 0.8 * n);
		// The water's own cyan is the sun that came through it and bounced off white tiles, and at night
		// there is no such sun: what is left is what the two fittings in the far wall can carry, which is a
		// bright band at that end and dark blue everywhere else. Left whole, the whole plate glowed like a
		// shampoo bottle in a hotel advertisement.
		//
		// Half was left here when that was written, and half was too much of a lot: at half past nine the plate
		// still stood at L 50 with its own glow the second-biggest contributor to it, on a night when the moon
		// is worth two units and the sky is a dark board behind it. Three quarters of what the sun lent is now
		// asked back — the quarter left is the fittings' cyan seen through the film, which is the part that was
		// never borrowed daylight anyway.
		if (rig.water) rig.water._emissiveIntensity = off.waterEm * (1 - 0.76 * n);
		// The pond's and the watercourse's glow is daylight bouncing off grass, and when the daylight goes the
		// borrowing has to stop with it. Kept a little short of zero: a moon exists, and water under a moon is
		// not invisible.
		// Borrowed daylight going back to the day that lent it. `amount` is how much of it is taken away at the
		// darkest: water and damp earth almost all the way, leaves rather less, because a frond under a moon and
		// a garden lamp still shows its shape.
		for (const g of sunGlow) g.mat._emissiveIntensity = g.at * (1 - g.amount * n) * s.moonlight;

		const night = n > 0.5;
		if (night !== wasNight) {
			wasNight = night;
			if (rig.onNight) rig.onNight(night);
		}
		if (rig.onHour) rig.onHour(s.hour, n);
	}

	function between(list, from, to) {
		return crossed(list, from, to);
	}

	return {
		get hour() { return hour; },
		get night() { return state.night; },
		get state() { return state; },
		/** Put the day somewhere particular and write it out at once. */
		set(hour_) {
			hour = ((hour_ % 24) + 24) % 24;
			apply();
			// Holding the same hour should not redraw all twelve cube faces
			// repeatedly. Returning to the starting hour still needs a redraw.
			if (Math.abs(hour - reflectedHour) < 1e-6) return;
			reflectedHour = hour;
			if (rig.refreshSky) rig.refreshSky();
			if (rig.refreshView) rig.refreshView();
			if (rig.prefilter) rig.prefilter();
		},
		/** Let the day go on by `delta` seconds of real time. */
		advance(delta) {
			if (!rig.daySeconds || rig.daySeconds <= 0) return;
			const from = hour;
			hour = (hour + (delta * 24) / rig.daySeconds) % 24;
			passedSky = between(SKY_HOURS, from, hour);
			passedView = between(VIEW_HOURS, from, hour);
			apply();
			// The sky cube first (one box, six draws, cheap enough to pay the moment the light changes),
			// then the garden cube only at the four hours where it matters.
			if (passedSky.length || passedView.length) reflectedHour = NaN;
			if (passedSky.length) {
				if (rig.refreshSky) rig.refreshSky();
				if (rig.prefilter) rig.prefilter();
			}
			if (passedView.length && rig.refreshView) rig.refreshView();
		},
	};
}
