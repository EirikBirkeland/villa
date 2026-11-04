// cloudfield — the cloud map drawn out of the source, with no browser and no sky in the way.
//
// `tools/cloudmap.js` photographs the dome on the live page and `tools/cloudbytes.js` reads the bytes off it;
// both need a browser to boot the whole Villa first, which costs about fifteen seconds a look. The two
// numbers that decide what a sky looks like — how much of it is cloud, and how high the cloud sits — come out
// of `cloudField` in `src/clouds.js`, which is plain arithmetic on a Float32Array and needs none of that.
// This imports it directly (with an empty `BABYLON`, since the module reads the global at the top and never
// uses it below) and answers three questions in about a second:
//
//   how much of the VISIBLE sky is cloud, counted by area and not by pixels. A pixel near the zenith stands
//   for far less sky than a pixel on the horizon — the ratio is the cosine of the elevation — so a field that
//   reads as a quarter of the pixels can be a tenth of the sky, or two thirds of it.
//   where that cloud sits, in five-degree steps from the line up
//   how thick it is where it is: the mean alpha, and how much of the cloud is opaque enough to hide the sky
//
// Three depths of "is cloud" are counted, because the map runs all the way from a wisp you only notice to a
// gut that hides the sun: `haze` is alpha over 0.04 (there is something there), `cloud` over 0.35 (an eye
// would call it cloud), `solid` over 0.9 (the sky does not show through).
//
//   node tools/cloudfield.js                          the shipped sky
//   node tools/cloudfield.js cover=0.5 seed=11         the same dials the Villa takes
//   node tools/cloudfield.js out.png                   also write the map, laid on mid grey so shape shows
//
// The picture is the whole map, top edge = zenith, the line half way down = the horizon; the lower half is
// under the ground and always empty.
//
// That path is where the map GOES, and it is written over whatever stands there. One session handed it the
// path of a standing picture and lost the picture; so an existing file now stops the run unless `force=1`
// is on the command line.

import { writeFileSync, existsSync, statSync } from "node:fs";

// `src/clouds.js` opens with `const { ShaderMaterial, Color3, Constants } = BABYLON;`. Nothing under
// `cloudField` touches them, so an empty object is enough to get the module loaded.
globalThis.BABYLON = globalThis.BABYLON || {};

const { cloudField, cloudBytes } = await import("../src/clouds.js");
const { PNG } = await import("pngjs");

let out = "";
const opts = {};
for (const a of process.argv.slice(2)) {
	if (a.startsWith("-")) {
		console.error(`cloudfield: \`${a}\` is not an option of this tool. It takes plain words only:`
			+ " out.png to write the map, and key=number dials (seed=, cover=, force=1).");
		process.exit(2);
	}
	if (!a.includes("=")) { out = a; continue; }
	for (const kv of a.split(/\s+/)) {
		const [k, v] = kv.split("=");
		if (k && v !== undefined) opts[k] = Number(v);
	}
}
if (out && existsSync(out) && !opts.force) {
	console.error(`cloudfield: \`${out}\` is already a file (${(statSync(out).size / 1024).toFixed(0)} KB) and the map`
		+ ` would be written over it. Name a path that is free, or say force=1 if you meant to replace it.`);
	process.exit(2);
}

const { cov } = cloudField({ seed: opts.seed ?? 7, cover: opts.cover ?? 1 });const { width, height, data } = cloudBytes({ seed: opts.seed ?? 7, cover: opts.cover ?? 1 });
const horizon = height / 2;

// Solid angle of one pixel: the sky closes up as you go up, by the cosine of the elevation.
const weightOf = (y) => Math.cos(((90 - (y + 0.5) * (360 / width)) * Math.PI) / 180);

let skyArea = 0, cloudArea = 0;
const bands = new Array(18).fill(0).map(() => ({ sky: 0, cloud: 0, hist: new Int32Array(32), solid: 0 }));
let alphaSum = 0, alphaAt = 0, solid = 0, cloudArea0 = 0;
for (let y = 0; y < horizon; y++) {
	const w = weightOf(y);
	const band = bands[Math.min(17, Math.floor((90 - y * (360 / width)) / 5))];
	for (let x = 0; x < width; x++) {
		const p = (y * width + x) * 4;
		const a = data[p + 3] / 255;
		skyArea += w;
		band.sky += w;
		if (a > 0.35) cloudArea0 += w;
		if (a > 0.04) {
			cloudArea += w;
			band.cloud += w;
			alphaSum += a;
			alphaAt += 1;
			if (a > 0.9) {
				solid += 1;
				// THE SHADE, NOT JUST THE SHAPE. A cloud is a mass because its crown is bright and its belly
				// is not, so the spread of the colour byte across SOLID cloud is the flatness test, and it is
				// read out of the bake where no renderer, mip chain or tone curve can hide a fault in it. The
				// byte that means "the floor of the law" is `srgbEncode(FLOOR)` with the cool off it: 140.
				band.hist[Math.min(31, data[p] >> 3)]++;
			}
		}
	}
}

const pct = (v) => (100 * v).toFixed(1) + "%";
console.log(`haze (alpha>0.04): ${pct(cloudArea / skyArea)} of the visible sky by area`);
console.log(`cloud (alpha>0.35): ${pct(cloudArea0 / skyArea)} of the sky   |   mean alpha where there is haze ${(alphaSum / Math.max(1, alphaAt)).toFixed(2)}, solid ${pct(solid / Math.max(1, alphaAt))}`);
console.log("where the haze sits (degrees up, share of that band's sky, and the SHADE across solid cloud in it):");
console.log("   band   share   the byte across solid cloud:  p10  p50  p90   on the floor");
for (let b = 0; b < 9; b++) {
	const band = bands[b];
	if (band.sky <= 0) continue;
	const share = band.cloud / band.sky;
	const n = band.hist.reduce((s, v) => s + v, 0);
	const q = (f) => {
		if (!n) return 0;
		let want = f * (n - 1);
		for (let i = 0; i < 32; i++) {
			want -= band.hist[i];
			if (want <= 0) return i * 8 + 4;
		}
		return 255;
	};
	const onFloor = n ? (band.hist[17] / n) : 0; // 136..143: the floor of the absorption law
	console.log(`  ${String(b * 5).padStart(2)}-${b * 5 + 5}\u00b0  ${pct(share).padStart(6)}  ${"#".repeat(Math.round(share * 40))}`
		+ `  ${String(q(0.1)).padStart(6)} ${String(q(0.5)).padStart(4)} ${String(q(0.9)).padStart(4)}   ${pct(onFloor).padStart(6)}`);
}

// HOLES: patches of open sky walled in by opaque cloud. A round piece of blue clean through the middle of a heap
// is not weather, it is the field failing to fill a heap it drew — the fault the master's eye caught in
// `pictures/4001-skyline.png` at about x 425, y 170 at half past five. It is weighed HERE and not in a picture
// for two reasons: the dome drifts (`DRIFT` in `src/clouds.js`), so a hole in a frame is somewhere else a second
// later and a frame is the wrong place to count a thing that lives in the map; and a map-side count costs no
// browser at all. A texel is a hole candidate when its own alpha is under four tenths and most of a ring this
// many texels round it is more that seven tenths; it is a hole when the open ground it stands on does not reach
// out of a window round it — which is the test that separates a pocket from a cloud's fringe.
const HOLES = (() => {
	const R = 7;
	const alphaAt = (x, y) => {
		// The map wraps in x — the first and last column are neighbours on the sky — and stops at the zenith and
		// at the row the dome is built to, so the ring is only asked where it fits.
		if (y < 0 || y >= 461) return -1; // the painted rows: `horizon` in `cloudField`
		const c = cov[y * width + ((x % width) + width) % width];
		const a = Math.max(0, Math.min(1, (c - 0.035) / 0.165));
		return a * a * (3 - 2 * a);
	};
	const seen = new Uint8Array(width * height);
	const found = [];
	for (let y = R + 1; y < 461 - R - 1; y++) {
		for (let x = 0; x < width; x++) {
			const here = alphaAt(x, y);
			// Under FOUR tenths and the eye sees sky through it. A tenth is not enough: the ragged edge of a heap
			// sits between a tenth and a fourth, and testing there reported 1740 "holes" that were nothing but the
			// fringe this map is meant to have.
			if (here > 0.4 || seen[y * width + x]) continue;
			let on = 0, of = 0;
			for (let a = 0; a < 24; a++) {
				const t = (a / 24) * Math.PI * 2;
				const v = alphaAt(Math.round(x + Math.cos(t) * R), Math.round(y + Math.sin(t) * R));
				if (v < 0) { on = -99; break; }
				on += v > 0.7 ? 1 : 0;
				of++;
			}
			if (on < 0 || of === 0 || on / of < 0.85) continue;
			// And is it really walled in? The ring says the cloud is CLOSE, which a fringe of a heap also is. So
			// walk the open ground this pixel stands on, inside a window this much wider than the ring: if the open
			// ground reaches the window's edge, it is not a pocket, it is the sky with a cloud beside it — and that
			// is what a naive flood finds, reporting one "hole" of twenty thousand texels across the whole map.
			// Nothing escapes the window and the ring holds, and the pocket is real: count it and mark it seen.
			const LIM = R * 2;
			const stack = [y * width + x];
			seen[y * width + x] = 1;
			let escaped = false, n = 0;
			let minX = x, maxX = x, minY = y, maxY = y;
			while (stack.length && !escaped) {
				const p = stack.pop();
				const px = p % width, py = (p - px) / width;
				n++;
				if (px < minX) minX = px; if (px > maxX) maxX = px;
				if (py < minY) minY = py; if (py > maxY) maxY = py;
				if (Math.abs(px - x) > LIM || Math.abs(py - y) > LIM) { escaped = true; break; }
				for (const q of [p - 1, p + 1, p - width, p + width]) {
					if (q < 0 || q >= width * height) continue;
					const qx = q % width;
					if (seen[q] || alphaAt(qx, (q - qx) / width) > 0.4) continue;
					seen[q] = 1;
					stack.push(q);
				}
			}
			if (escaped) continue;
			found.push({ n, wide: maxX - minX + 1, high: maxY - minY + 1, x: (minX + maxX) / 2, y: (minY + maxY) / 2 });
		}
	}
	found.sort((a, b) => b.n - a.n);
	return found;
})();
console.log(`holes: ${HOLES.length} patches of open sky walled in by opaque cloud` + (HOLES.length
	? ` — biggest ${HOLES[0].n} texels (about ${HOLES[0].wide}x${HOLES[0].high}) at ${((HOLES[0].x / width) * 360).toFixed(0)} degrees of compass, ${(90 - (HOLES[0].y + 0.5) * (360 / width)).toFixed(0)} degrees up`
	: " — every heap is filled"));
for (const p of HOLES.slice(1, 5)) {
	console.log(`   and ${String(p.n).padStart(5)} texels (${p.wide}x${p.high}) at ${((p.x / width) * 360).toFixed(0)} degrees of compass, ${(90 - (p.y + 0.5) * (360 / width)).toFixed(0)} degrees up`);
}

if (out) {
	// The map over a mid grey, so the shape is the alpha and the tone is the shading.
	const png = new PNG({ width, height });
	for (let i = 0, p = 0; i < data.length; i += 4, p += 4) {
		const a = data[i + 3] / 255;
		png.data[p] = Math.round(128 * (1 - a) + data[i] * a);
		png.data[p + 1] = Math.round(128 * (1 - a) + data[i + 1] * a);
		png.data[p + 2] = Math.round(128 * (1 - a) + data[i + 2] * a);
		png.data[p + 3] = 255;
	}
	writeFileSync(out, PNG.sync.write(png));
	console.log(`map: ${out} (${width}x${height}, zenith at the top, the horizon half way down)`);
}
