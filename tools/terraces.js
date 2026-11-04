// tools/terraces.js — can the picture's bytes hold the gradient it is drawing?
//
// WHY THIS EXISTS. `tools/pixels.js` did not see the worst sky fault this folder has ever shipped: the night
// sky at half past nine was drawn in THREE PLATEAUS — rings about the moon and a shelf across the top of the
// frame — and every ordinary reading of that picture was clean (L 36, 82.9% in colour, nothing blown, nothing
// black, 767 distinct tints). A terrace is not a colour fault. It is a PLACEHOLDER FAULT: a gradient is a
// change, the change is smaller than one byte, and the byte rounds it away. What is left is a run of pixels
// that are exactly alike, so that is what has to be counted.
//
// WHAT IT COUNTS. Down several columns of the frame, one step at a time:
//
//   steps            how many adjacent pairs differ by more than STEP (default 1.4 points of luminance)
//   worst            the biggest such jump, in points of luminance
//   longest flat run the longest stretch of rows that did NOT move — a plateau, in rows, and the number that
//                    matters most: a smooth sky has short runs because it moves a little every row; a terraced
//                    one has long ones because it does not move at all
//   grain            the mean wobble (how far each row is from the average of its neighbours), which is what
//                    dithering trades plateau for. It should be SMALL. It is not free and it is reported.
//
//   The two together are the argument: terracing is many rows of nothing and a jump; dithering is a row of a
//   little and no jump. A picture can have a big `steps` and be perfectly smooth (a lot of grain), or a small
//   `steps` and be badly terraced (two cliffs with two hundred rows between them).
//
// WHERE TO POINT IT. At the AIR, with the clouds switched out (`--more "clouds=0"`), and at a stand whose
// frame is mostly sky. Clouds drift with the wall clock, so a run measured across cloud is a different cloud
// next time and the number means nothing; and a soft cloud is genuinely flat, so it reads as a plateau when
// nothing is terraced. That mistake cost an afternoon of chasing the vignette: `moonsky` with clouds in came
// back with a 298-row run which turned out to be the moon's own glow crossing the frame.
//
//   node tools/terraces.js moonsky --hour 21.5 --more "clouds=0" --ladder 0,0.0039,0.0078,0.0156
//   node tools/terraces.js --measure pictures/tmp-bands-0p0156.png --rows 40,340
//
// `--measure` reads a picture you already have; a frame with cloud in it will report the cloud, so read the
// warning below before quoting a number from one. `--ladder` photographs the same stand once per value of
// `?pdither=` (the output dithering's amplitude, in BYTES: `src/main.js` explains what each is worth and why
// four of them ship), and prints a table. `--more` is extra address bar, `--rows` limits the rows scanned,
// `--cols` picks the columns.
//
// A camera NAME is looked up in tools/cameras.txt the way tools/photos.sh and tools/skybands.js do it. Hand a
// name to the address bar yourself and it becomes five NaNs, which draws nothing at all and says nothing
// either — that trap cost a whole session (NOTES.md, session the hundred and fourteenth).

import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { execFileSync } from "node:child_process";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, "..");
const BASE = "http://localhost:8090/villa/index.html";
const STEP = 1.4; // points of luminance that count as "the gradient moved here"

function camera(name) {
	const file = path.join(ROOT, "tools", "cameras.txt");
	if (!fs.existsSync(file)) return null;
	for (const line of fs.readFileSync(file, "utf8").split("\n")) {
		if (!line.trim() || line.trim().startsWith("#")) continue;
		const [n, cam] = line.trim().split(/\s+/);
		if (n === name) return cam;
	}
	return null;
}

function flag(name, list = process.argv.slice(2)) {
	const at = list.indexOf(name);
	return at >= 0 && at + 1 < list.length ? list[at + 1] : null;
}

/** Read one picture and report what its gradients are made of. */
function examine(pixels, cols, rowFrom, rowTo) {
	const lum = (x, y) => {
		const i = (y * pixels.width + x) * 4;
		return 0.2126 * pixels.data[i] + 0.7152 * pixels.data[i + 1] + 0.0722 * pixels.data[i + 2];
	};
	let steps = 0, worst = 0, longest = 0, wobble = 0, seen = 0;
	for (const x of cols) {
		let run = 0;
		let prev = lum(x, rowFrom), before = prev;
		for (let y = rowFrom + 1; y < rowTo; y++) {
			const v = lum(x, y);
			const d = Math.abs(v - prev);
			if (d > STEP) {
				steps++;
				if (d > worst) worst = d;
				run = 0;
			} else {
				run++;
				if (run > longest) longest = run;
			}
			wobble += Math.abs(v - (prev + before) / 2);
			seen++;
			before = prev;
			prev = v;
		}
	}
	return { steps, worst, longest, grain: seen ? wobble / seen : 0 };
}

const measure = flag("--measure");
if (measure) {
	const pixels = PNG.sync.read(fs.readFileSync(measure));
	const rows = (flag("--rows") || "40,340").split(",").map(Number);
	const cols = (flag("--cols") || "").split(",").filter(Boolean).map(Number);
	const used = cols.length ? cols : Array.from({ length: 9 }, (_, i) => Math.round(((i + 1) * pixels.width) / 10));
	const r = examine(pixels, used, rows[0], rows[1]);
	console.log(`${measure}`);
	console.log(`  ${used.length} columns, rows ${rows[0]} to ${rows[1]}: ${r.steps} steps, worst ${r.worst.toFixed(1)} L, longest flat run ${r.longest} rows, grain ${r.grain.toFixed(2)} L`);
	console.log(`  a smooth gradient has SHORT runs and a small grain; a terraced one has LONG runs and a small grain; a dithered one has short runs and some grain`);
	process.exit(0);
}

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--hour" && args[args.indexOf(a) - 1] !== "--more" && args[args.indexOf(a) - 1] !== "--ladder" && args[args.indexOf(a) - 1] !== "--rows" && args[args.indexOf(a) - 1] !== "--cols");
if (!name) {
	console.log("usage: tools/terraces.js <camera> [--hour 21.5] [--more \"clouds=0\"] [--ladder 0,0.0156] [--rows 40,340] [--cols 220,620,1020]");
	console.log("   or: tools/terraces.js --measure pictures/0000-home.png [--rows 40,340] [--cols 220,620]");
	process.exit(1);
}
const cam = /^[0-9.,-]+$/.test(name) ? name : camera(name);
if (!cam) {
	console.error(`tools/terraces.js: "${name}" is not a camera in tools/cameras.txt and is not five numbers. A NAME in the address bar becomes NaN and the villa draws nothing at all, so the run would be a lie.`);
	process.exit(1);
}
const hour = flag("--hour") || "21.5";
const more = flag("--more") || "";
const rows = (flag("--rows") || "40,340").split(",").map(Number);
const colsArg = (flag("--cols") || "").split(",").filter(Boolean).map(Number);
const ladder = (flag("--ladder") || "0,0.0156").split(",");

console.log(`tools/terraces.js: ${name} is ${cam}, hour ${hour}${more ? `, ${more}` : ""}, rows ${rows[0]} to ${rows[1]}`);
for (const amount of ladder) {
	const out = path.join(ROOT, "pictures", `tmp-bands-${amount.replace(/\./g, "p")}.png`);
	const url = `${BASE}?view=${cam}&hour=${hour}&daylen=0${more ? `&${more}` : ""}&pdither=${amount}`;
	try {
		execFileSync("node", [path.join(ROOT, "tools", "photo.js"), url, out, "1280", "720"], { encoding: "utf8" });
	} catch (e) {
		console.error(`  pdither ${amount}: the picture failed — ${String(e.message).split("\n")[0]}`);
		continue;
	}
	const pixels = PNG.sync.read(fs.readFileSync(out));
	const cols = colsArg.length ? colsArg : Array.from({ length: 9 }, (_, i) => Math.round(((i + 1) * pixels.width) / 10));
	const r = examine(pixels, cols, rows[0], rows[1]);
	console.log(
		`  pdither ${amount.padEnd(7)}: ${String(r.steps).padStart(4)} steps  worst ${r.worst.toFixed(1).padStart(4)} L  longest flat run ${String(r.longest).padStart(3)} rows  grain ${r.grain.toFixed(2)} L`
	);
}
console.log("  (the frames it shot are under pictures/tmp-bands-*.png; four bytes of pdither is what ships)");
