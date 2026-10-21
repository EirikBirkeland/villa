// wash — how much of a picture is the sun's mirror instead of the surface the sun is standing on.
//
//   node tools/wash.js pictures/592-colonnade.png [more.png ...]
//
// Every surface the sun strikes takes two lots of light: its own colour, and a mirror of the lamp. A lime wall,
// a teak board and a green leaf hold a great deal of the first and about four per cent of the second, so a lit
// face is lime, teak and green. When the mirror is too strong it lands beside the colour and the eye reads grey:
// the front fascia of this Villa measured (207,207,206) with a spread of 3 across 400 pixels, which is a plate
// of nothing.
//
// So this counts the pixels that are BOTH bright and without hue — the only two things a mirror of a bright lamp
// can promise — and calls their share of the frame the wash. Alongside it: the top tenth of the picture — its
// brightest tenth, weighed on its own — which says whether the brightest part of the frame has any hue left in
// it, and the plain mean.
//
// A sun glint on water or a lamp's glass is a deliberate white and is counted here; that is honest, and the
// standing views say how much of the frame they account for (a per cent or two). A wash of ten per cent is not
// a glint.

import fs from "node:fs";
import { PNG } from "pngjs";

const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

for (const file of process.argv.slice(2)) {
	const png = PNG.sync.read(fs.readFileSync(file));
	const px = [];
	for (let i = 0; i < png.data.length; i += 4) {
		const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
		px.push([r, g, b, luma(r, g, b)]);
	}
	const n = px.length;
	const bright = px.filter((p) => p[3] > 170);
	// Bright and hueless: the two things a mirror of the sky or the sun can offer and nothing else can.
	const washed = bright.filter((p) => Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]) < 12);
	const lit = px.map((p) => p[3]).sort((a, b) => a - b).slice(Math.floor(n * 0.9));
	const band = px.filter((p) => p[3] >= lit[0]);
	const mean = (pick) => band.reduce((s, p) => s + pick(p), 0) / band.length;
	console.log(
		`${file.split("/").pop().padEnd(24)} wash ${(100 * washed.length / n).toFixed(1).padStart(4)}%  ` +
		`top tenth rgb (${Math.round(mean((p) => p[0]))},${Math.round(mean((p) => p[1]))},${Math.round(mean((p) => p[2]))}) ` +
		`spread ${Math.round(band.reduce((s, p) => s + Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]), 0) / band.length)}  ` +
		`mean L ${(px.reduce((s, p) => s + p[3], 0) / n).toFixed(1)}`
	);
}
