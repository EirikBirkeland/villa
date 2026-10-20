// What a rectangle of a picture is made of: how bright, and how much it varies within itself.
//
//   node tools/stats.js in.png x y w h [more.png x y w h ...]
//
// The mean answers "what colour is it". The spread — the standard deviation, and the gap between the darkest
// tenth and the brightest tenth — answers a question the mean cannot: is this a FLAT slab of one colour, or is
// there anything going on in it? A sheet of water that reads as a tarpaulin and one that reads as running
// water can share a mean and differ by three times in the spread, which is why this exists alongside
// `tools/cover.js` (which says WHO paints the pixels) and `tools/pickat.js` (which says what is behind one).
import fs from "node:fs";
import { PNG } from "pngjs";

const args = process.argv.slice(2);
if (args.length < 5 || (args.length % 5) !== 0) {
	console.log('usage: node tools/stats.js in.png x y w h [more.png x y w h ...]');
	process.exit(1);
}

for (let i = 0; i < args.length; i += 5) {
	const file = args[i];
	const x = Number(args[i + 1]);
	const y = Number(args[i + 2]);
	const w = Number(args[i + 3]);
	const h = Number(args[i + 4]);
	const png = PNG.sync.read(fs.readFileSync(file));
	const lum = [];
	let rs = 0;
	let gs = 0;
	let bs = 0;
	for (let sy = y; sy < y + h; sy++) {
		for (let sx = x; sx < x + w; sx++) {
			const o = (png.width * sy + sx) << 2;
			const r = png.data[o];
			const g = png.data[o + 1];
			const b = png.data[o + 2];
			rs += r;
			gs += g;
			bs += b;
			lum.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
		}
	}
	const n = lum.length;
	const mean = (v) => (v / n).toFixed(1);
	const m = lum.reduce((a, v) => a + v, 0) / n;
	const sd = Math.sqrt(lum.reduce((a, v) => a + (v - m) * (v - m), 0) / n);
	const sorted = [...lum].sort((a, b) => a - b);
	const at = (q) => sorted[Math.min(n - 1, Math.floor(n * q))].toFixed(0);
	console.log(
		`${file} @${x},${y} ${w}x${h}: rgb (${mean(rs)},${mean(gs)},${mean(bs)}) L ${m.toFixed(1)} ` +
			`spread(sd) ${sd.toFixed(1)} p10..p90 ${at(0.1)}..${at(0.9)} ` +
			`[${sorted[0].toFixed(0)}..${sorted[n - 1].toFixed(0)}]`
	);
}
