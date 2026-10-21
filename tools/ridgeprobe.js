// ridgeprobe — one window of a picture, as one line of numbers.
//
// The far ridge has been argued about for six sessions and every argument was about a strip of the frame
// about a hundred and fifty pixels wide and nineteen tall, two hundred and fifty rows down: the stretch of
// skyline a hundred and thirty metres off in the standing west view. `tools/pixels.js --patch` answers how
// much is in a stretch; this answers the narrower question the ridge needs asked — the mean colour, the
// luminance, how far the bytes run (spread), and how much of that spread is left when the picture is
// block-averaged four pixels and eight pixels, which is the difference between a wood with crowns on it
// and a wash with blotches on it.
//
//   node tools/ridgeprobe.js pictures/1021-west.png                    -> the standing window
//   node tools/ridgeprobe.js pictures/1021-west.png 150,250,420,268    -> any window x0,y0,x1,y1
//
import fs from "node:fs";
import { PNG } from "pngjs";

const [file, win] = process.argv.slice(2);
const [x0, y0, x1, y1] = (win || "150,250,420,268").split(",").map(Number);
const png = PNG.sync.read(fs.readFileSync(file));

const lit = (o) => 0.2126 * png.data[o] + 0.7152 * png.data[o + 1] + 0.0722 * png.data[o + 2];
const sum = [0, 0, 0];
const lights = [];
let n = 0;
for (let y = y0; y <= y1; y++) {
	for (let x = x0; x <= x1; x++) {
		const o = (png.width * y + x) << 2;
		sum[0] += png.data[o];
		sum[1] += png.data[o + 1];
		sum[2] += png.data[o + 2];
		lights.push(lit(o));
		n++;
	}
}
const mean = lights.reduce((a, b) => a + b, 0) / lights.length;
const spread = Math.sqrt(lights.reduce((a, b) => a + (b - mean) ** 2, 0) / lights.length);
// The spread that survives being looked at from further off still: block means, then the spread of those.
const blockSpread = (b) => {
	const blocks = [];
	for (let by = 0; by <= y1 - y0; by += b) {
		for (let bx = 0; bx <= x1 - x0; bx += b) {
			let s = 0;
			let c = 0;
			for (let y = by; y < Math.min(by + b, y1 - y0 + 1); y++) {
				for (let x = bx; x < Math.min(bx + b, x1 - x0 + 1); x++) {
					s += lit((png.width * (y0 + y) + (x0 + x)) << 2);
					c++;
				}
			}
			blocks.push(s / c);
		}
	}
	const m = blocks.reduce((a, v) => a + v, 0) / blocks.length;
	return Math.sqrt(blocks.reduce((a, v) => a + (v - m) ** 2, 0) / blocks.length);
};
console.log(
	`${file} ${x0},${y0}-${x1},${y1}: mean rgb ${sum.map((v) => Math.round(v / n)).join(",")} ` +
		`L${mean.toFixed(1)} spread ${spread.toFixed(1)} b4 ${blockSpread(4).toFixed(1)} ` +
		`b8 ${blockSpread(8).toFixed(1)} range ${Math.round(Math.min(...lights))}-${Math.round(Math.max(...lights))}`
);
