// photo — one picture of one address, taken once the Villa has really drawn something.
//
//   node tools/photo.js <url> <out.png> [width] [height] [frames]
//
// Why this exists next to `screenshot`: that tool hands the job to Chromium's own `--screenshot` with a
// `--virtual-time-budget`, and with a WebGL scene the snapshot sometimes lands on a canvas that has not been
// composited yet. What comes back is a flat, near-black frame with the words still drawn over it — and it says
// nothing about the Villa. The crease pass makes every frame cost about as much again, so it met these blank
// pictures far more often than anything else did, and they were blamed on it for a while.
//
// ASK THE CANVAS, DON'T COUNT FRAMES. The old version waited for a number of animation frames and then looked
// at what it got, which is a fair test on a quiet machine and a nonsense one on a pinched one: the Villa runs at
// one to seven frames a second in here, so "forty frames" means anything from six seconds to half a minute, and
// while the machine is short of memory the first COMPOSITED frame can be later than any of that. This version
// takes a picture, measures it for colour, and asks again — a frame that never drew is ONE FLAT COLOUR with the
// words on it, so four or five distinct tints means nothing was drawn and a hundred and twenty means it was.
// The first picture with colour in it is the one that is kept.
//
// TWO LADDERS, because a picture can fail to arrive for more than one reason: a big frame of the whole villa
// costs a good deal more than a small one on the software rasteriser, and ANGLE's Vulkan has its own bad hours.
// So the tool walks the picture down — whole, three quarters, half — and the backend down — Vulkan, then
// software — and TELLS you which of each it ended up taking. A preview a quarter smaller than asked is a
// preview; a flat one is a lie, and one has already been shipped behind a green "Released".
//
// ONE WARNING, written the hard way. A frame that stays flat at EVERY rung is far more likely to be the ADDRESS
// BAR than the machine. The worst hour of this file's life concluded that the sandbox had stopped compositing
// altogether, on the strength of six flat rungs plus a control run on a shipped release that came back flat too
// — and the control was worthless, because it asked the same address, and the address was ?view=lampwalk: a
// camera NAME, which only this tool and its two siblings know how to resolve, and which the Villa turned into
// five NaNs. A camera at NaN draws nothing, everywhere, without a word of complaint, and the sandbox was blamed
// for two sessions over it. The name lookup below is what was missing. So if a flat frame survives the lookup,
// read the URL before you read the machine, and photograph the same hour with tools/skybands.js to find out
// which of the two is lying.
//
//	<frames> is a LEGACY argument and is capped at four: it used to be how many animation frames to sit through,
//	which is the unit that lied (see `glances` below). Every caller may keep passing it and it now means nothing
//	stricter than "let the compositor have its first few frames".

import { chromium } from "playwright-core";
import fs from "node:fs";
import { PNG } from "pngjs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const [url, out, wArg, hArg, framesArg] = process.argv.slice(2);
if (!url || !out) {
	console.log("usage: node tools/photo.js <url> <out.png> [width] [height] [frames]");
	process.exit(1);
}
const width = Number(wArg || 1280);
const height = Number(hArg || 720);
const frames = Number(framesArg || 24);

// A CAMERA NAME IS NOT A CAMERA. `tools/cameras.txt` is where the standing views are kept under names —
// `lampwalk`, `skyline`, `musekoi` — and `tools/photos.sh` and `tools/skybands.js` both look the name up there
// before they say anything to the Villa. This tool did not, and `?view=lampwalk` reached the page as five NaNs,
// which does not draw a wrong villa: it draws NO villa, a flat slate with the words over it. That mistake cost a
// session of blaming the sandbox for refusing to composite (`NOTES.md`, the hundred and thirteenth), so the name
// is looked up here too, out loud, and a name that is not in the file is said to be the address bar's fault and
// not the machine's.
const named = url.match(/[?&]view=([^&]*)/);
let shot = url;
if (named) {
	const asked = decodeURIComponent(named[1]);
	const numbers = asked.split(",").map(Number);
	if (!(numbers.length === 5 && numbers.every(Number.isFinite))) {
		const line = fs.readFileSync(new URL("./cameras.txt", import.meta.url), "utf8")
			.split("\n")
			.map((l) => l.split(/\s+/))
			.find((p) => p[0] === asked);
		if (line) {
			shot = url.replace(named[0], `view=${line[1]}`);
			console.log(`photo: view "${asked}" is ${line[1]} in tools/cameras.txt`);
		} else {
			console.log(`photo: "${asked}" is not a camera in tools/cameras.txt and not x,y,z,yaw,pitch.`
				+ " The Villa will open on the stand it always opens on; a flat picture from here is the address bar, not the machine.");
		}
	}
}

const backends = [
	["vulkan", ["--use-angle=vulkan", "--enable-features=Vulkan"]],
	["the software rasteriser", ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]],
];
// Whole, three quarters, half. The middle step is there because a machine that refuses a third more pixels than
// this one will often take these.
const steps = [1, 0.75, 0.5];
// How many times one combination looks at the canvas, and how long it sits between looks. This is the real
// patience, and it is in milliseconds — see `glances` above for why it is not in frames.

const launch = (extra) =>
	chromium.launch({
		executablePath: "/usr/bin/chromium",
		args: [
			"--no-sandbox",
			"--disable-dev-shm-usage",
			...extra,
			"--hide-scrollbars",
			"--mute-audio",
			"--force-device-scale-factor=1",
		],
	});

// How much colour a picture has. Sampled thin and capped early: a drawn frame runs into thousands of tints and
// a blank one into two or three dozen, and nothing in between is interesting.
const spread = (file) => {
	const png = PNG.sync.read(fs.readFileSync(file));
	const seen = new Set();
	for (let i = 0; i < png.data.length; i += 4 * 97) {
		seen.add((png.data[i] >> 3) * 1024 + (png.data[i + 1] >> 3) * 32 + (png.data[i + 2] >> 3));
		if (seen.size > 400) break;
	}
	return seen.size;
};

const sit = (count) => new Promise((done) => {
	let left = count;
	const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
	requestAnimationFrame(tick);
});

// Waiting on WALL CLOCK and not on animation frames. This is the whole reason this file was rewritten twice.
// The first version asked the page for N animation frames and took the picture, which is a fine question only
// while the page can answer it: this Villa draws two or three frames a second in software, and Playwright gives
// an `evaluate` thirty seconds before it gives up. At three frames a second forty of them is thirteen seconds
// and all is well; at one frame a second it is forty, the evaluate REJECTS, the reject is caught and thrown away,
// and the screenshot goes off immediately after the load — a flat slate with the words on it. Which is exactly
// the fault this tool was written to catch, and for a whole session it was catching itself: every "the machine
// will not paint" this afternoon was this timeout, and the SAME address photographed by `tools/skybands.js`,
// which waits on its own clock, came out at 401 colours the same minute.
//
// So the ask is now in SECONDS, which is the unit the renderer is actually slow in. The first glance is early
// and the glances are close together, because a warm machine paints in three seconds; the patience is all at the
// end, for a cold one.
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const glances = [1500, 2000, 2000, 3000, 3000, 4000, 5000, 5000, 8000, 8000, 10000];

const attempts = [];
for (const [backend, extra] of backends) {
	for (const step of steps) attempts.push({ backend, extra, step });
}

let go = 0;
for (const a of attempts) {
	const w = Math.round(width * a.step);
	const h = Math.round(height * a.step);
	go += 1;
	const browser = await launch(a.extra);
	const page = await browser.newPage({ viewport: { width: w, height: h } });
	page.on("pageerror", (e) => console.log("pageerror:", e.message));
	await page.goto(url, { waitUntil: "load", timeout: 120000 });
	await page
		.waitForFunction(() => !!window.__villa || !(document.getElementById("oops") || { hidden: true }).hidden, {
			timeout: 180000,
		})
		.catch(() => {});
	// One short frame wait to get the compositor moving, with its timeout said out loud so a slow machine is
	// normal here rather than a silent exception two lines below. The caller's <frames> is CAPPED at four on
	// purpose: asking for forty on a machine that paints one frame a second is a thirty second stall on a promise
	// that is about to be abandoned anyway.
	await page.evaluate(sit, Math.min(4, frames || 2)).catch(() => {});
	let wide = 0;
	for (const wait of glances) {
		await sleep(wait);
		await page.screenshot({ path: out });
		wide = spread(out);
		if (wide >= 120) break;
	}
	await browser.close();
	if (wide >= 120) {
		const where = a.step < 1 ? `, asked for ${width}x${height} and the machine would not paint it` : "";
		const how = a.backend === "vulkan" ? "" : ` on ${a.backend}`;
		const again = go > 1 ? ` (took ${go} goes)` : "";
		console.log(`${out} — ${w}x${h}${where}${how}, ${wide} colours in the sample${again}`);
		process.exit(0);
	}
	console.log(`${out} stayed flat at ${w}x${h} on ${a.backend} through ${glances.length} asks (${wide} distinct colours`
		+ " sampled) — moving down the ladder");
}
console.log(`${out} is still flat after ${attempts.length} combinations of size and backend:`
	+ " the Villa is not drawing.");
process.exit(2);
