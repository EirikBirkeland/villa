// How big the ball of light is, in the picture, around the brightest thing in the frame.
//
//   node tools/brightspot.js in.png [--where x,y] [--half 0.5] [--degrees] [--fov 0.85]
//
// It answers one question and nothing else: the sun and the moon are drawn a fixed size in the sky, but the
// post-process bloom takes anything bright and smears it, and what a visitor sees is the smeared thing. So
// "is the moon too big" cannot be answered by the number in the shader. This finds the brightest pixel, then
// walks out from it and measures where the light has fallen to HALF the peak (the ball as it reads) and to
// a quarter (its outer fringe), and prints both as diameters in pixels.
//
// `--degrees` turns those into degrees of sky for a camera looking straight at the thing, using the camera's
// own vertical field of view (`camera.fov`, 0.85 in the Villa unless `?fov=` says otherwise) and the frame's
// shape. That is exact at the centre of the frame and a little flattering at the edges, where a wide-angle eye
// stretches the sky; say so when quoting it.
//
// `--where x,y` measures the brightest place inside a box instead of the whole frame — the way to measure the
// moon when the sun is in the picture too, or when a lamp's glass is the brightest thing in the room.
import fs from "node:fs";
import { PNG } from "pngjs";

const args = process.argv.slice(2);
const file = args.shift();
if (!file || args.includes("--help")) {
	console.log("usage: node tools/brightspot.js in.png [--where x,y] [--half 0.5] [--degrees] [--fov 0.85]");
	process.exit(1);
}
const opt = (name, dflt) => {
	const i = args.indexOf(name);
	return i < 0 ? dflt : args[i + 1];
};
const box = opt("--where", null);
const half = Number(opt("--half", 0.5));
const fov = Number(opt("--fov", 0.85));
const asDegrees = args.includes("--degrees");

const png = PNG.sync.read(fs.readFileSync(file));
const W = png.width;
const H = png.height;
const lum = (x, y) => {
	const i = (y * W + x) << 2;
	return 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
};

// Where to look: the whole frame, or the box the visitor named.
let x0 = 0;
let y0 = 0;
let x1 = W;
let y1 = H;
if (box) {
	const [bx, by] = box.split(",").map(Number);
	// The box is centred on the point named and is a fifth of the frame wide, which is enough to hold a lamp
	// and its bloom and not enough to reach the next lamp over.
	const r = Math.round(W / 5);
	x0 = Math.max(0, Math.round(bx) - r);
	y0 = Math.max(0, Math.round(by) - r);
	x1 = Math.min(W, Math.round(bx) + r);
	y1 = Math.min(H, Math.round(by) + r);
}

let peak = -1;
let px = 0;
let py = 0;
for (let y = y0; y < y1; y++) {
	for (let x = x0; x < x1; x++) {
		const v = lum(x, y);
		if (v > peak) {
			peak = v;
			px = x;
			py = y;
		}
	}
}

// How far the light reaches: walk out along the two axes from the peak and stop where it has fallen. Counting
// the whole area above the threshold and turning it into a diameter would flatter a ball that is smeared more
// sideways than up, and the two axes say which way it is smeared.
const reach = (threshold, dx, dy) => {
	let n = 0;
	for (let step = 0; step < Math.max(W, H) / 2; step++) {
		const x = px + dx * step;
		const y = py + dy * step;
		if (x < 0 || y < 0 || x >= W || y >= H) break;
		if (lum(x, y) < threshold) break;
		n = step;
	}
	return n;
};

const degreesPerPx = (radFov, span) => (2 * Math.tan(radFov / 2)) / span;
const describe = (name, frac) => {
	const t = peak * frac;
	const wide = reach(t, 1, 0) + reach(t, -1, 0) + 1;
	const tall = reach(t, 0, 1) + reach(t, 0, -1) + 1;
	let line = `${name} L ${(peak * frac).toFixed(0)} across: ${wide} px, up: ${tall} px`;
	if (asDegrees) {
		// The sky is measured with the TANGENT scale, which is what a straight edge in the picture follows.
		const dgX = (Math.atan(degreesPerPx(fov * (W / H), W) * wide) * 180) / Math.PI;
		const dgY = (Math.atan(degreesPerPx(fov, H) * tall) * 180) / Math.PI;
		line += `  (${dgX.toFixed(2)}° across, ${dgY.toFixed(2)}° up)`;
	}
	return line;
};

console.log(`${file}  ${W}x${H}  brightest L ${peak.toFixed(0)} at ${px},${py}${box ? ` (inside ${box})` : ""}`);
// The night sky's own light is a third of the moon's peak, so "half the peak" is barely above the sky and
// measures the sky and not the ball. Read the two higher numbers as the ball and the softer edge, and the
// half-peak line as how far the light has gone into the sky about it.
console.log(describe("nine tenths", 0.9));
console.log(describe("three quarters", 0.75));
console.log(describe("half", half));
