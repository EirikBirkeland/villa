// The stars, as a picture laid over the whole sky.
//
// `clouds.js` hangs its dome inside the sky and paints it on a canvas that runs the compass from 0 to 360
// across and elevation from +90 at the top down to -6 at the bottom. That layout is what this file uses too,
// for three reasons: a star laid on the same map can be dimmed by the cloud that covers it in the same shader
// that cuts the cloud out of the sky, so a star behind a cloud is a faint smudge and a star in clear sky is
// not; the dome is already drawn at infinite distance and written into the reflection cube, so the stars go
// into the pool's mirror and the polished stone with no extra work; and two transparent domes at infinite
// distance are sorted by their distance from the eye, which for both of them is nought, so a star drawn on a
// mesh of its own would be free to come out in front of the cloud that hides it.
//
// WHAT THE MAP LOOKS LIKE, and what it does to a shape. The map is 2048 across for 360 degrees of compass and
// 1024 down for 180 degrees of elevation, and the sky is not flat: one degree of compass near the zenith is a
// thirtieth of the sky it is by the horizon. So a dot drawn as a plain oval on this map is only round at the
// horizon — near the zenith it is a dash, and the first field drawn that way came over the screen as a fan of
// commas radiating out of the zenith (`pictures/tmp/sk-up.png`; `sk-up5.png` is the field as it ships).
// `splat` below therefore works in degrees of sky: for every texel in a small window it finds the angle between
// that texel's part of the sky and the star, and shades by that. Every star is then the same size in the sky
// wherever it is, and the map is only how it gets there.
//
// WHAT IS PAINTED. About three thousand stars, scattered evenly over the hemisphere — which means more of them
// low than overhead, because that is where the sky is — with a band along one great circle where they are
// three times thicker, and a faint dust under that band: the Milky Way, low in the south-east and climbing to
// forty degrees in the west-south-west, which is roughly where it stands over central Thailand in the small
// hours. The dust is deliberately nearly invisible on screen, which is safer than it being so loud that a
// visitor reads it as a cloud.
//
// WHAT IT DOES NOT DO. It does not turn with the hours or the season — the field drifts with the clouds, which
// is wrong by the degree and invisible at this size. There is no moon in it: the moon is the sky's own disc,
// which the atmosphere material draws (`sky` in `src/world.js`), and that hangs in front of this dome. And it
// holds no light back.

import { randomGenerator } from "./noise.js";

const DEG = Math.PI / 180;
const clamp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n);
const srgbEncode = (n) => {
	const v = clamp01(n);
	return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
};

/** A unit direction in the sky: azimuth from north going east, elevation above the horizon. */
const direction = (az, el) => [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const unit = (p) => { const l = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
/** The angle between two directions in the sky, in degrees. */
const angle = (p, q) => Math.acos(Math.max(-1, Math.min(1, dot(p, q)))) / DEG;

// The Milky Way, as a line across the sky. It crosses the horizon at `crosses` and its antipode 180 degrees
// away, and it climbs to `tilt` degrees at `crestAz`. The night of a Thai March, stood facing south: the galactic
// centre is low in the south-east before midnight and overhead-side by the small hours, and this is a standing
// picture of it, not an ephemeris.
const BAND = { crosses: 148, crestAz: 238, tilt: 40 };
const BAND_WIDTH = 6.5; // degrees either side of the middle before the band is gone
const BAND_STARS = 2.0; // how much thicker the stars are along it
const CORE = { az: 212, wide: 34, amp: 1.9 }; // the galactic core: brightest, and where the dust is thickest

// What a star is worth, before the sky's own colour and the hour's fade are multiplied in. The brightest star in
// the sky writes a fraction of a whole cloud; see `STAR_LIGHT` in `clouds.js`, which is where that is turned
// into light. The values here are relative: `gain` in `starBytes` scales the whole field.
const MAG_W = 4.6; // how much more often a faint star is drawn than a bright one
// A star's light is spread over the sky it covers (see `splat`), so the brightest of them writes about a
// fortieth of a byte before this multiplier. It is there so that the brightest star fills most of the map's
// eight bits and the faint ones have room to be faint under it: `tools/starmap.js` reads the painted map at
// 236 of 255 with this on and 66 with it off, and the sky at half past nine then carries a brightest star of
// L 126 against air at L 23.
const STAR_AMP = 5;
const DUST_LIGHT = 0.09; // the haze under the band, at its middle, before the core is multiplied in

// Scratch for `splat`, reused for every star. The widest window in the sky is the one nearest the zenith,
// which is a couple of thousand texels; anything bigger than this would be a star that is not a point.
const weight = new Float64Array(60000);

/**
 * Add one star: a round dot of light `wide` degrees across, centred on the compass and elevation given, with
 * a total light of `amp` and a soft edge. See the head of the file for why the angle is measured in the sky
 * and not on the map.
 */
function splat(field, width, height, az, el, wide, amp) {
	const dir = direction(az, el);
	const x0 = (az / 360) * width;
	const y0 = ((90 - el) / 180) * height;
	// The window: `wide` degrees in elevation, and as much more in compass as the squeeze demands.
	const dx = Math.min(90, wide / Math.max(0.05, Math.cos(el * DEG))) * width / 360;
	const dy = wide * height / 180;
	const ix0 = Math.floor(x0 - dx);
	const ix1 = Math.ceil(x0 + dx);
	const iy0 = Math.max(0, Math.floor(y0 - dy));
	const iy1 = Math.min(height - 1, Math.ceil(y0 + dy));
	const cols = ix1 - ix0 + 1;
	if (cols * (iy1 - iy0 + 1) > weight.length) return; // too big to be a star; skip it rather than overflow

	// Weights first, then the cost of looking them up. They are divided by their own sum at the end, which is
	// what keeps a star overhead as bright as one at thirty degrees: a stamp that falls across more compass and
	// less elevation would otherwise be spread thinner and thinner the higher it went.
	let total = 0;
	for (let iy = iy0; iy <= iy1; iy++) {
		const elevation = 90 - (iy + 0.5) * 180 / height;
		for (let ix = ix0; ix <= ix1; ix++) {
			const azimuth = ((((ix + 0.5) * 360 / width) % 360) + 360) % 360;
			const d = angle(direction(azimuth, elevation), dir);
			const w = d >= wide ? 0 : Math.pow(1 - (d * d) / (wide * wide), 2);
			weight[(iy - iy0) * cols + (ix - ix0)] = w;
			total += w;
		}
	}
	if (total <= 0) return;
	const norm = amp / total;
	let k = 0;
	for (let iy = iy0; iy <= iy1; iy++) {
		const row = iy * width;
		for (let ix = ix0; ix <= ix1; ix++, k++) {
			const w = weight[k];
			if (w > 0) field[row + (((ix % width) + width) % width)] += norm * w;
		}
	}
}

/**
 * The whole sky of stars, as bytes: light in the colour and 255 in the alpha, because this map never hides
 * anything — it only ever adds. `count` is the number of stars asked for before the band's extra thickening,
 * `gain` is a plain multiplier on every light value in the map, and `dust` is how loud the band's haze is.
 *
 * The light values are in the same units as everything else the sky wears: a noon cloud top writes about 1.25
 * (see `CLOUD_LIGHT` in `src/clouds.js`) and the same sky at night writes about a fortieth of that.
 */
export function starBytes({ width = 2048, height = 1024, seed = 31, count = 3400, gain = 1, dust = 1 } = {}) {
	const rng = randomGenerator(seed);
	const red = new Float32Array(width * height);
	const green = new Float32Array(width * height);
	const blue = new Float32Array(width * height);
	const haze = new Float32Array(width * height);

	// The band's pole: square to the horizon line it crosses and square to the point it climbs to, so the tilt
	// in BAND is the tilt — the crest of the band sits at `crestAz` at `tilt` degrees up.
	const pole = unit(cross(direction(BAND.crosses, 0), direction(BAND.crestAz, BAND.tilt)));
	if (pole[1] < 0) { pole[0] = -pole[0]; pole[1] = -pole[1]; pole[2] = -pole[2]; }
	/** How far a direction stands off the band, in degrees: nought in the middle of it. */
	const offBand = (dir) => 90 - angle(dir, pole);
	/** The elevation the band is at, at a given azimuth: the band is the set of directions square to the pole. */
	const elevationOnBand = (az) => Math.atan2(-(Math.sin(az * DEG) * pole.x - Math.cos(az * DEG) * pole.z), pole.y) / DEG;

	// The dust first, so the stars sit on top of it. Splats walked along the band and jittered across it, and
	// thicker and brighter near the core.
	const steps = 460;
	for (let i = 0; i < steps; i++) {
		const az = BAND.crosses + (i / steps) * 180;
		const el = elevationOnBand(az);
		if (el < -1) continue;
		const here = Math.exp(-Math.pow(((az - CORE.az + 540) % 360) - 180, 2) / (2 * CORE.wide * CORE.wide));
		// The sky is wider in compass the lower it sits, so the same number of steps lays a thinner band near
		// the horizon than at the crest. Dividing by the cosine of where the band is puts the same dust on both.
		const along = Math.max(0.35, Math.cos((el + 4) * DEG));
		const amp = (DUST_LIGHT * (0.4 + rng() * 0.85) * (1 + here * (CORE.amp - 1))) / along;
		// The dust is broad — degrees of sky, not a fifth of a degree like a star — and it is jittered across
		// the band so the edge is ragged rather than ruled.
		splat(haze, width, height, az, el + (rng() + rng() + rng() - 1.5) * BAND_WIDTH * 0.85, 1.4 + rng() * 2.6, amp);
	}

	// And the stars.
	for (let i = 0; i < count; i++) {
		// Even over the hemisphere: the cosine of the elevation is the flat variable, so more stars land low.
		const el = Math.acos(1 - rng()) / DEG;
		const az = rng() * 360;
		// The band picks out more stars than the bare sky does.
		const off = offBand(direction(az, el));
		if (rng() > 1 / (1 + BAND_STARS * Math.exp(-(off * off) / (2 * BAND_WIDTH * BAND_WIDTH)))) continue;
		// Air: nothing below the treeline, and everything near it thinned out. The ridge hides the last few
		// degrees and the sky near the horizon is a long way through the air, so a star there is a faint one.
		const air = clamp01((el - 1.5) / 12);
		if (air <= 0.01) continue;
		// Bright stars are rare and faint ones are everywhere.
		const b = (0.05 + 0.95 * Math.pow(rng(), MAG_W)) * air;
		// Most are near white; a few are a lamp of their own colour.
		let tint = [1, 0.97, 0.94];
		const which = rng();
		if (which > 0.96) tint = [1, 0.72, 0.58];
		else if (which > 0.9) tint = [1, 0.87, 0.68];
		else if (which > 0.84) tint = [0.82, 0.88, 1];
		// Tight: one pixel of this map is already four pixels of frame at the shipped eye, so a dot much over a
		// fifth of a degree across arrives on the screen as a wad of cotton and not a star. The bright ones are a
		// little wider and a lot brighter, which is how they are picked out of a crowded field.
		const wide = (0.34 + b * 0.5) * 180 / height; // the figure is in map pixels; `splat` works in degrees
		const lit = b * STAR_AMP;
		splat(red, width, height, az, el, wide, lit * tint[0]);
		splat(green, width, height, az, el, wide, lit * tint[1]);
		splat(blue, width, height, az, el, wide, lit * tint[2]);
	}

	const data = new Uint8Array(width * height * 4);
	for (let i = 0, p = 0; i < width * height; i++, p += 4) {
		// The dust rides in with the stars at a plain fraction of its own painted brightness: it is meant to sit
		// under the sky's own light, and a band brighter than the sky reads as cloud and not as a galaxy.
		const glow = dust * 0.6 * haze[i];
		data[p] = srgbEncode((red[i] + glow) * gain);
		data[p + 1] = srgbEncode((green[i] + glow * 0.95) * gain);
		data[p + 2] = srgbEncode((blue[i] + glow) * gain);
		data[p + 3] = 255;
	}
	return { width, height, data };
}
