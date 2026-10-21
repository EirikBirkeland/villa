// photo — one picture of one address, taken once the Villa has really drawn something.
//
//   node tools/photo.js <url> <out.png> [width] [height] [frames]
//
// Why this exists next to `screenshot`: that tool hands the job to Chromium's own `--screenshot` with a
// `--virtual-time-budget`, and with a WebGL scene the snapshot sometimes lands on a canvas that has not
// been composited yet. What comes back is a flat, near-black frame with the words still drawn over it —
// and it says nothing about the Villa. The crease pass makes every frame cost about as much again, so it
// met these blank pictures far more often than anything else did, and they were blamed on it for a while.
//
// This waits in real time instead: for the page to say it is up, for a number of animation frames, and
// then it looks at the picture it got. If the picture is one flat colour it tries again, and it says so.
//
//	<frames> is how many animation frames to wait for; 24 is enough for the Villa to have settled.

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

const launch = () =>
	chromium.launch({
		executablePath: "/usr/bin/chromium",
		args: [
			"--no-sandbox",
			"--disable-dev-shm-usage",
			"--use-angle=vulkan",
			"--enable-features=Vulkan",
			"--hide-scrollbars",
		],
	});

// How much colour a picture has: a frame that never drew is one flat colour with some text on it.
const spread = (file) => {
	const png = PNG.sync.read(fs.readFileSync(file));
	const seen = new Set();
	for (let i = 0; i < png.data.length; i += 4 * 97) {
		seen.add((png.data[i] >> 3) * 1024 + (png.data[i + 1] >> 3) * 32 + (png.data[i + 2] >> 3));
		if (seen.size > 400) break;
	}
	return seen.size;
};

const attempts = 3;
for (let tryNumber = 1; tryNumber <= attempts; tryNumber++) {
	const browser = await launch();
	const page = await browser.newPage({ viewport: { width, height } });
	page.on("pageerror", (e) => console.log("pageerror:", e.message));
	await page.goto(url, { waitUntil: "load", timeout: 120000 });
	await page
		.waitForFunction(() => !!window.__villa || !(document.getElementById("oops") || { hidden: true }).hidden, {
			timeout: 180000,
		})
		.catch(() => {});
	await page
		.evaluate((count) => new Promise((done) => {
			let left = count;
			const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
			requestAnimationFrame(tick);
		}), frames)
		.catch(() => {});
	await page.screenshot({ path: out });
	await browser.close();
	const wide = spread(out);
	if (wide >= 120) {
		console.log(`${out} — ${width}x${height}, ${wide} colours in the sample${tryNumber > 1 ? ` (took ${tryNumber} tries)` : ""}`);
		process.exit(0);
	}
	console.log(`${out} came back flat (${wide} distinct colours sampled) — trying again`);
}
console.log(`${out} is still flat after ${attempts} tries: the Villa is not drawing, or it needs more frames`);
process.exit(2);
