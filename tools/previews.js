// previews — what changed between released versions, read off their preview pictures.
//
//   node tools/previews.js                  -> the last eight releases, each against the one before
//   node tools/previews.js 20               -> the last twenty
//   node tools/previews.js --out diff.png   -> and a picture of where the biggest change is
//
// WHY THIS CAN BE DONE AT ALL. Until 0.170.0 every preview was a photograph of a MOVING scene — the clouds drift, the water moves and
// the small animals walk — so two versions differed by five to sixteen per cent of their pixels whether or not anything had changed,
// and a preview could not be compared with the one before it. From 0.170.0 `release.sh` asks for `still=1` as well as a pinned sun, and
// two releases with nothing visible changed come back identical to the pixel (measured: 0.00% across four of them).
//
// So this tool is honest for releases from 0.170.0 onward and has nothing to say about the ones before: it says so rather than
// printing a number that means nothing. A difference it does print is made of pixels above a threshold, and where the frame's size
// changed between versions (a preview taken at another window size) it says that too instead of comparing them.

import { PNG } from "pngjs";
import fs from "fs";

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args[outAt + 1] : null;
const wanted = Number(args.find((a) => !a.startsWith("--") && a !== out)) || 8;
const PINNED_FROM = [0, 170, 0]; // the version whose preview is the first fixed picture

const manifest = JSON.parse(fs.readFileSync("releases/releases.json", "utf8"));
const since = manifest
	.filter((r) => {
		const [major, minor, patch] = r.version.split(".").map(Number);
		const [a, b, c] = PINNED_FROM;
		return major > a || (major === a && (minor > b || (minor === b && patch >= c)));
	})
	.slice(0, wanted + 1);

if (since.length < 2) {
	console.log("There are not two releases from 0.170.0 onward to compare.");
	process.exit(0);
}

const read = (version) => PNG.sync.read(fs.readFileSync(`releases/v${version}/preview.png`));
const older = since[since.length - 1];
const newer = since[0];
console.log(`comparing ${since.length} releases, ${older.version} to ${newer.version}\n`);

let biggest = null;
for (let i = since.length - 1; i > 0; i--) {
	const a = since[i];
	const b = since[i - 1];
	const x = read(a.version);
	const y = read(b.version);
	if (x.width !== y.width || x.height !== y.height) {
		console.log(`${a.version} -> ${b.version}: the pictures are different sizes (${x.width}x${x.height} and ${y.width}x${y.height}), not compared`);
		continue;
	}
	let n = 0;
	let worst = 0;
	let box = [Infinity, Infinity, -1, -1];
	const mask = out && b.version === newer.version ? new PNG({ width: x.width, height: x.height }) : null;
	for (let p = 0; p < x.width * x.height; p++) {
		const d =
			Math.abs(x.data[p * 4] - y.data[p * 4]) +
			Math.abs(x.data[p * 4 + 1] - y.data[p * 4 + 1]) +
			Math.abs(x.data[p * 4 + 2] - y.data[p * 4 + 2]);
		worst = Math.max(worst, d);
		if (mask) {
			const v = d > 12 ? 255 : 0;
			mask.data[p * 4] = v;
			mask.data[p * 4 + 1] = v;
			mask.data[p * 4 + 2] = v;
			mask.data[p * 4 + 3] = 255;
		}
		if (d > 12) {
			n++;
			const px = p % x.width;
			const py = Math.floor(p / x.width);
			box = [Math.min(box[0], px), Math.min(box[1], py), Math.max(box[2], px), Math.max(box[3], py)];
		}
	}
	const pct = (100 * n) / (x.width * x.height);
	console.log(
		`${a.version} -> ${b.version}: ${pct.toFixed(3)}% of the picture changed (${n} pixels)` +
			(n ? `, worst ${worst} of 765, in the box ${box.join(",")}` : ", nothing at all"),
	);
	if (!biggest || pct > biggest.pct) biggest = { pct, a, b, mask };
}

if (out && biggest && biggest.mask) {
	fs.writeFileSync(out, PNG.sync.write(biggest.mask));
	console.log(`\nwhere the biggest change is (${biggest.a.version} -> ${biggest.b.version}): ${out}, changed pixels in white`);
} else if (out) {
	console.log("\nno picture written: the biggest change is between two versions whose pictures are not the same size");
}
