// What a rectangle of a picture is made of: how bright, and how much it varies within itself.
//
//   node tools/stats.js in.png x y w h [more.png x y w h ...]
//
// The mean answers "what colour is it". The spread — the standard deviation, and the gap between the darkest
// tenth and the brightest tenth — answers a question the mean cannot: is this a FLAT slab of one colour, or is
// there anything going on in it? A sheet of water that reads as a tarpaulin and one that reads as running
// water can share a mean and differ by three times in the spread, which is why this exists alongside
// `tools/cover.js` (which says WHO paints the pixels) and `tools/pickat.js` (which says what is behind one).
//
// The same numbers are exported for the tools that measure a pixel box they already have in memory:
// `tools/lights.js` weighs one named surface per case with `regionStats` and prints the whole frame with
// `pictureStats` and `describe`. They were left out once when this file was cut down to a command, and
// `tools/lights.js` has been failing at import ever since — a tool that cannot start measures nothing.
import fs from "node:fs";
import { PNG } from "pngjs";

/** The pixels between two corners, edges included at the low end and excluded at the high one. */
export function regionStats(data, width, x0, x1, y0, y1) {
	const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
	const lum = [];
	let rs = 0, gs = 0, bs = 0;
	for (let sy = Math.max(0, y0); sy < Math.min(data.length / (width * 4), y1); sy++) {
		for (let sx = Math.max(0, x0); sx < Math.min(width, x1); sx++) {
			const o = (width * sy + sx) << 2;
			const r = data[o];
			const g = data[o + 1];
			const b = data[o + 2];
			rs += r;
			gs += g;
			bs += b;
			lum.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
		}
	}
	const n = lum.length || 1;
	const m = lum.reduce((a, v) => a + v, 0) / n;
	const sd = Math.sqrt(lum.reduce((a, v) => a + (v - m) * (v - m), 0) / n);
	const sorted = [...lum].sort((a, b) => a - b);
	const at = (q) => sorted[Math.min(n - 1, Math.floor(n * q))] ?? 0;
	return {
		r: rs / n, g: gs / n, b: bs / n,
		l: m, sd,
		p10: at(0.1), p90: at(0.9),
		min: sorted[0] ?? 0, max: sorted[sorted.length - 1] ?? 0,
		n,
	};
}

/** The whole picture. */
export function pictureStats(data, width, height) {
	return regionStats(data, width, 0, width, 0, height);
}

/** One line of plain words for the numbers above. */
export function describe(s) {
	const f = (v) => v.toFixed(1);
	return (
		`rgb (${f(s.r)},${f(s.g)},${f(s.b)}) L ${f(s.l)} ` +
		`spread(sd) ${f(s.sd)} p10..p90 ${s.p10.toFixed(0)}..${s.p90.toFixed(0)} ` +
		`[${s.min.toFixed(0)}..${s.max.toFixed(0)}]`
	);
}

// The command. Only when this file is run as a program: `tools/lights.js` imports the functions above and
// must not be handed the usage message and an exit.
if (process.argv[1] && process.argv[1].endsWith("stats.js")) {
	const args = process.argv.slice(2);
	if (args.length < 5 || (args.length % 5) !== 0) {
		console.log('usage: node tools/stats.js in.png x y w h [more.png x y w h ...]');
		process.exit(1);
	}
	for (let i = 0; i < args.length; i += 5) {
		const [file, x, y, w, h] = [args[i], Number(args[i + 1]), Number(args[i + 2]), Number(args[i + 3]), Number(args[i + 4])];
		const png = PNG.sync.read(fs.readFileSync(file));
		console.log(`${file} @${x},${y} ${w}x${h}: ${describe(regionStats(png.data, png.width, x, x + w, y, y + h))}`);
	}
}
