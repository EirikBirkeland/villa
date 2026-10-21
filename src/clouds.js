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
// WHAT IT DOES NOT DO, and a later hand may. It holds no light back: a sky full of cloud in this Villa leaves
// the sun and the fill exactly as they were, because the day's numbers come out of a table and not out of
// what the sky is wearing. It is also one layer, drifting at one rate; a second, higher, slower layer is the
// obvious next thing.

import { texture } from "./textures.js";
import { randomGenerator } from "./noise.js";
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
const CLOUD_LIGHT = 1.25;

// What the light coming back out of a thick cloud is worth, and how thick is thick. A cloud the light has
// crossed `DEPTH_AT` degrees of, straight up, keeps a third of what its top has; `FLOOR` is what the blue of
// the sky all round manages to put back in. The two together are the whole shading: a wisp is white, the gut
// of a fat cloud is a grey you can feel the weight of.
const FLOOR = 0.34;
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
	return clamp01((el - 2.5) / 4) * (1 - clamp01((el - 24) / 26) * 0.94);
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

	// The cumulus: low, wide, and more of them small than big.
	const count = Math.round(190 * clamp01(cover));
	for (let i = 0; i < count; i++) {
		const el = 4 + Math.pow(rand(), 1.35) * 27;
		const across = 5 + Math.pow(rand(), 1.7) * 16;
		const tall = across * (0.26 + rand() * 0.3);
		const stretch = 1 / Math.max(0.34, Math.cos(el * DEG));
		const hw = px(across * stretch) / 2;
		const hh = px(tall) / 2;
		const cx = rand() * MAP_W;
		const cy = px(90 - (el + tall / 2));
		const weight = bandWeight(el) * cover * (0.2 + rand() * 0.3);
		const puffs = 9 + Math.floor(rand() * 13);
		for (let p = 0; p < puffs; p++) {
			// Puffs biased downward: a cumulus has a flat base and builds upward. Piled symmetrically the same
			// heap reads as a balloon, and a balloon is not a cloud.
			splat(cov, cx + (rand() - 0.5) * hw * 1.7, cy + (rand() * 0.9 - 0.3) * hh * 1.6,
				hw * (0.3 + rand() * 0.45), hh * (0.35 + rand() * 0.45), weight);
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
 * The map laid on a canvas, which is only ever wanted in one direction: a canvas can be shrunk, laid over a
 * grey ground and written out as a picture, and a byte array cannot. Nothing in the Villa draws it — the sky
 * is painted from `cloudBytes`, which is the same picture without the premultiply that eats it.
 */
export function cloudCanvas({ seed = 7, cover = 1 } = {}) {
	const map = cloudBytes({ seed, cover });
	const canvas = document.createElement("canvas");
	canvas.width = map.width;
	canvas.height = map.height;
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	const image = ctx.createImageData(map.width, map.height);
	image.data.set(map.data);
	ctx.putImageData(image, 0, 0);
	return canvas;
}

/**
 * Hang the cloud dome in the sky and hand back the means of turning its colour with the hour.
 *
 * Returns `null` when `cover` is nought, which is what `?clouds=0` does: the whole dome, gone, so the Villa
 * can be weighed against a sky with nothing in it.
 */
export function buildClouds(scene, { seed = 7, cover = 1, light = 1 } = {}) {
	if (!(cover > 0)) return null;

	// What the card is handed: the bytes, and not a canvas. See `cloudBytes` and `cloudCanvas` above — a canvas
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
uniform vec3 tint;
vec3 toLight(vec3 byte) {
	return mix(byte / 12.92, pow((byte + vec3(0.055)) / 1.055, vec3(2.4)), step(vec3(0.04045), byte));
}
void main(void) {
	vec4 cloud = texture2D(cloudMap, vUV);
	gl_FragColor = vec4(toLight(cloud.rgb) * tint, cloud.a);
}
`;
	}

	const mat = new ShaderMaterial(
		"cloudsMat",
		scene,
		{ vertex: "villaCloud", fragment: "villaCloud" },
		{ attributes: ["position", "uv"], uniforms: ["worldViewProjection", "tint"], samplers: ["cloudMap"] }
	);
	mat.setTexture("cloudMap", tex);
	// Seen from inside, and the canvas has two faces worth of cloud in it anyway.
	mat.backFaceCulling = false;
	// The coverage is in every texel's alpha, so the sky has to be blended against it pixel by pixel. The
	// library asks a material whether it blends, and a hand-written shader answers "no" unless it is told:
	// without this line the dome is drawn as solid geometry, with a white wall the width of the sky.
	mat.needAlphaBlending = () => true;
	mat.alphaMode = Constants.ALPHA_COMBINED;
	mat.alpha = 1;

	// Built here rather than out of the library's sphere, for one reason: the library welds the barrel of its
	// sphere shut at one meridian, so a triangle straddles that line with u at 0.999 on one side and 0.001 on
	// the other, and the sampler interpolates *backwards* across the whole width of the map between them. That
	// is what the streak of cloud falling out of the zenith was. Here the seam is a doubled column: the last
	// ring of vertices sits on top of the first in space and wears u of exactly 1, so every triangle only ever
	// runs a little way across the map.
	//
	// Rows run by ELEVATION, not by the angle round the sphere, for the same reason as the canvas: one row is
	// one band of degrees wherever it is. It stops at seventy degrees up, where the canvas is empty cloud in
	// any case and the sky it hangs in is better left to the atmosphere shader.
	const COLS = 192;
	const ROWS = 40;
	const EL_FROM = -6;
	const EL_TO = 70;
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
		/**
		 * Wear the hour. `s` is one row of the day's table (`skyAt` in src/daylight.js) and the numbers it
		 * uses are the ones every other lamp in the Villa is dressed from: the sky's own loudness, the sun's
		 * colour and the fill's. Nothing here is a new opinion about the light.
		 */
		paint(s) {
			const w = Math.max(0, s.lum) / SHIP_LUM;
			// The sun's white with the sky's blue stirred into it. At night `sunD` is the moon, which is
			// already the blue of a cloud you can just make out, and the whole thing goes dark with the sky.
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
			const bright = CLOUD_LIGHT * light * w * (1 - 0.9 * clamp01(s.night));
			const tint = new Color3(
				(mix[0] / peak) * bright,
				(mix[1] / peak) * bright,
				(mix[2] / peak) * bright
			);
			// One uniform, multiplied into the canvas in the shader — which is the whole reason the shader is
			// there. See the note where the material is made.
			mat.setColor3("tint", tint);
		},
		/** The field slides round the sky. `delta` is seconds, and nought stops it (`?still=1`). */
		step(delta) {
			dome.rotation.y -= delta * DRIFT * Math.PI * 2;
		},
	};
}
