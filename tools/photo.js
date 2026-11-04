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
// TWO LADDERS, because the machine fails in two ways, both seen on the 4th of November. From mid-morning the
// Villa stopped painting anything at all through ANGLE's Vulkan backend — every size, every number of frames, a
// sheet of wet slate — while the selfsame page drew properly on the software rasteriser. And a big frame of the
// whole villa costs so much that the software rasteriser too refused it at 1280x720 while the machine had 7 GB
// free, though the same scene at 640x360 came out rich as ever a moment later. So the tool walks the picture
// down — whole, three quarters, half — and the backend down — Vulkan, then software — and TELLS you which of
// each it ended up taking. A preview a quarter smaller than asked is a preview; a flat one is a lie, and one has
// already been shipped behind a green "Released".
//
//	<frames> is how many frames to sit through before the first ask; 24 is enough on a quiet machine.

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

const backends = [
	["vulkan", ["--use-angle=vulkan", "--enable-features=Vulkan"]],
	["the software rasteriser", ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]],
];
// Whole, three quarters, half. The middle step is there because a machine that refuses a third more pixels than
// this one will often take these.
const steps = [1, 0.75, 0.5];
// How many times one combination asks the canvas, and how long it sits between asks. This is the real patience.
const polls = 8;
const framesPerPoll = 12;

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
	await page.evaluate(sit, frames).catch(() => {});
	let wide = 0;
	for (let poll = 0; poll < polls; poll++) {
		await page.screenshot({ path: out });
		wide = spread(out);
		if (wide >= 120) break;
		await page.evaluate(sit, framesPerPoll).catch(() => {});
	}
	await browser.close();
	if (wide >= 120) {
		const where = a.step < 1 ? `, asked for ${width}x${height} and the machine would not paint it` : "";
		const how = a.backend === "vulkan" ? "" : ` on ${a.backend}`;
		const again = go > 1 ? ` (took ${go} goes)` : "";
		console.log(`${out} — ${w}x${h}${where}${how}, ${wide} colours in the sample${again}`);
		process.exit(0);
	}
	console.log(`${out} stayed flat at ${w}x${h} on ${a.backend} through ${polls} asks (${wide} distinct colours`
		+ " sampled) — moving down the ladder");
}
console.log(`${out} is still flat after ${attempts.length} combinations of size and backend:`
	+ " the Villa is not drawing.");
process.exit(2);
