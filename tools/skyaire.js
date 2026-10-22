// skyaire — one question about the night sky, asked of several pictures at once: how much of the sky is
// cloud, how dark the cloud is against the clear air next to it, and how much light the whole sky holds.
//
//   node tools/skyaire.js pictures/a.png pictures/b.png ...
//   node tools/skyaire.js pictures/*.png --band 0.34
//
// The band is the top fraction of the frame, which is where the standing night cameras put the sky. Pixels
// that are warmer than they are blue are thrown away as leaf or roof, and the rest are split by how blue they
// are: the clear sky at that hour sits in a narrow band of its own, so anything much darker than the peak of
// that band is cloud in front of it. It prints the mean light of each, and the share of the sky each is.
//
// It reads pictures, not the scene: the point is to judge what was drawn, and not what the code meant.

import fs from "node:fs";
import { PNG } from "pngjs";

const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const bandAt = process.argv.indexOf("--band");
const band = bandAt > 0 ? Number(process.argv[bandAt + 1]) : 0.34;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

for (const file of files) {
	const png = PNG.sync.read(fs.readFileSync(file));
	const { width: W, height: H } = png;
	const rows = Math.floor(H * band);
	// Sort the sky's pixels by brightness so the clear air can be found as its own crowd.
	const list = [];
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < W; x++) {
			const p = (y * W + x) * 4;
			const r = png.data[p], g = png.data[p + 1], b = png.data[p + 2];
			if (r > g || g > b + 6) continue; // warm or green: not sky
			list.push(lum(r, g, b));
		}
	}
	list.sort((a, b) => a - b);
	const n = list.length;
	// The clear air is the brightest quarter of what is left; cloud is the darkest eighth.
	const clear = list.slice(Math.floor(n * 0.75));
	const dark = list.slice(0, Math.floor(n * 0.125));
	const mid = list.slice(Math.floor(n * 0.35), Math.floor(n * 0.65));
	const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
	const clearL = mean(clear);
	// Light, not bytes: the difference between two near-black things is only visible as a ratio.
	const ratio = mean(dark) / clearL;
	console.log(
		`${file.replace(/^pictures\//, "").padEnd(26)} sky L ${mean(list).toFixed(1).padStart(5)}  ` +
		`clear L ${clearL.toFixed(1).padStart(5)}  middle L ${mean(mid).toFixed(1).padStart(5)}  ` +
		`darkest eighth L ${mean(dark).toFixed(1).padStart(5)} (x${ratio.toFixed(2)} of clear)  ` +
		`below half-clear ${((100 * list.filter((v) => v < clearL / 2).length) / n).toFixed(1)}%`
	);
}
