// boxread — the mean colour of plain rectangles, so a claim about one part of a picture can be checked.
//
//   node tools/boxread.js pictures/x.png "cloud:0.47,0.07,0.70,0.29" "sky:0.19,0.21,0.47,0.32"
//
// A box is four fractions: left, top, right, bottom. It prints the mean byte, the spread of each
// channel, the least and most luminous pixel in the box, and the same mean as raw light where
// --exposure says how the picture was lit (see tools/rawlight.js).
//
// Why: a picture is judged by eye first, but "the cloud is darker than the sky" is a number, and the
// eye is unreliable when both are nearly black.

import fs from "node:fs";
import { PNG } from "pngjs";

const file = process.argv[2];
const want = process.argv.slice(3).filter((a) => !a.startsWith("--"));
const png = PNG.sync.read(fs.readFileSync(file));
const W = png.width;
const H = png.height;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const rows = [];
for (const arg of want) {
	const at = arg.indexOf(":");
	const name = at < 0 ? "box" : arg.slice(0, at);
	const [x0, y0, x1, y1] = (at < 0 ? arg : arg.slice(at + 1)).split(",").map(Number);
	let n = 0;
	let sr = 0, sg = 0, sb = 0;
	const lo = [255, 255, 255];
	const hi = [0, 0, 0];
	let minL = 999, maxL = -999, sumL = 0;
	for (let y = Math.floor(y0 * H); y < Math.ceil(y1 * H); y++) {
		for (let x = Math.floor(x0 * W); x < Math.ceil(x1 * W); x++) {
			const p = (y * W + x) * 4;
			const r = png.data[p], g = png.data[p + 1], b = png.data[p + 2];
			sr += r; sg += g; sb += b; n++;
			for (let c = 0; c < 3; c++) {
				const v = [r, g, b][c];
				if (v < lo[c]) lo[c] = v;
				if (v > hi[c]) hi[c] = v;
			}
			const l = lum(r, g, b);
			sumL += l;
			if (l < minL) minL = l;
			if (l > maxL) maxL = l;
		}
	}
	rows.push({
		name,
		mean: `rgb(${Math.round(sr / n)},${Math.round(sg / n)},${Math.round(sb / n)})`,
		L: (sumL / n).toFixed(1),
		range: `${minL.toFixed(0)}-${maxL.toFixed(0)}`,
		spread: `${hi[0] - lo[0]},${hi[1] - lo[1]},${hi[2] - lo[2]}`,
		n,
	});
}
console.log(file);
for (const r of rows) {
	console.log(`${r.name.padEnd(16)} ${r.mean.padEnd(16)} L ${r.L.padStart(5)}  range ${r.range.padEnd(9)} spread ${r.spread.padEnd(12)} ${r.n} px`);
}
