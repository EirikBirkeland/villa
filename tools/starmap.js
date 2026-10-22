// starmap — the painted sky of stars, into a picture and into numbers.
//
//   node tools/starmap.js pictures/tmp/starmap.png
//   node tools/starmap.js out.png --seed 12 --count 4000 --gain 2 --dust 0
//   node tools/starmap.js out.png --full        the whole 2048x1024, not halved
//
// `src/stars.js` paints a map of light and the sky is what you see when it is hung up, so the only way to
// judge the field itself — how many stars, how bright, where the band of dust lies — is to write it out.
// The picture is written four times as bright as the map, because the faint half of it is a tenth of a
// byte otherwise and nothing could be seen in it.
//
// It prints what the map is made of: how many pixels carry anything, how bright the brightest are, and how
// much light there is in each of the four quarters of the compass.

import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { starBytes } from "../src/stars.js";

const out = process.argv[2];
const arg = (name, fallback) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 && process.argv[i + 1] ? Number(process.argv[i + 1]) : fallback;
};
if (!out) {
	console.log("usage: node tools/starmap.js <out.png> [--seed n] [--count n] [--gain n] [--dust n] [--full]");
	process.exit(1);
}
const map = starBytes({
	seed: arg("seed", 31),
	count: arg("count", 3400),
	gain: arg("gain", 1),
	dust: arg("dust", 1),
});
const full = process.argv.includes("--full");
const step = full ? 1 : 2;
const w = Math.floor(map.width / step);
const h = Math.floor(map.height / step);
const png = new PNG({ width: w, height: h });

let lit = 0;
let brightest = 0;
let sum = 0;
const quarter = [0, 0, 0, 0];
for (let y = 0; y < h; y++) {
	for (let x = 0; x < w; x++) {
		let r = 0, g = 0, b = 0, n = 0;
		for (let dy = 0; dy < step; dy++) {
			for (let dx = 0; dx < step; dx++) {
				const p = ((y * step + dy) * map.width + x * step + dx) * 4;
				r += map.data[p]; g += map.data[p + 1]; b += map.data[p + 2]; n++;
			}
		}
		r /= n; g /= n; b /= n;
		const l = (r + g + b) / 3;
		sum += l;
		if (l > 1) lit++;
		if (l > brightest) brightest = l;
		quarter[Math.floor((x / w) * 2) + (y / h < 0.5 ? 0 : 2)] += l;
		const o = (y * w + x) * 4;
		// Four times brighter for the eye, and the map's top end kept under 255 so the bright stars do not
		// all come out the same white.
		png.data[o] = Math.min(255, r * 4);
		png.data[o + 1] = Math.min(255, g * 4);
		png.data[o + 2] = Math.min(255, b * 4);
		png.data[o + 3] = 255;
	}
}
writeFileSync(out, PNG.sync.write(png));
const total = w * h;
const pc = (i) => ((100 * quarter[i]) / sum).toFixed(1);
console.log(`starmap — ${map.width}x${map.height}, seed ${arg("seed", 31)}, ${arg("count", 3400)} stars asked for`);
console.log(`  ${((100 * lit) / total).toFixed(2)}% of the map carries light, brightest pixel ${brightest} of 255, mean ${(sum / total).toFixed(1)}`);
console.log(`  light by quarter (east/west of the compass, above/below the horizon): ${pc(0)}%, ${pc(1)}%, ${pc(2)}%, ${pc(3)}%`);
console.log(`  the top half of the map is the sky above 0 degrees of elevation; picture: ${out} (${w}x${h})`);
