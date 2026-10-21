// depthmap — photograph the depth of the frame on its own, so the crease pass can be tuned on numbers.
//
//   node tools/depthmap.js [--url url] [--out pictures/depthmap.png] [--w 1280] [--h 720]
//
// Opens the Villa in a browser, asks the library for a depth map of the walking camera (camera-space
// Z in metres, zero where it drew nothing), waits for it to be drawn, reads it back off the card and
// writes two things: a grey picture, where white is 1 m from the eye and black is 60 m or nothing,
// and a table of numbers — the range, how many pixels hold nothing at all, and the mean distance of
// each block of the frame, printed as a grid you can read.
//
// This is how the crease pass was found to be reading the right map: the AO shader's own pictures
// (`?aodisplay=2`) show what the shader makes of the map, and this shows the map itself.

import { chromium } from "playwright-core";
import fs from "node:fs";
import { PNG } from "pngjs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const readFlag = (name, dflt) => {
	const i = args.indexOf(`--${name}`);
	if (i < 0) return dflt;
	const value = args[i + 1];
	args.splice(i, 2);
	return value;
};
const args = process.argv.slice(2);
const url = readFlag("url", "http://localhost:8090/villa/index.html?still=1");
const out = readFlag("out", "pictures/depthmap.png");
const width = Number(readFlag("w", 1280));
const height = Number(readFlag("h", 720));

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--hide-scrollbars"],
});
const page = await browser.newPage({ viewport: { width, height } });
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto(url, { waitUntil: "load", timeout: 120000 });
await page.waitForFunction(() => !!window.__villa, { timeout: 180000 }).catch(() => {});

const read = await page.evaluate(async () => {
	const { scene, camera } = window.__villa;
	const wait = (ms) => new Promise((r) => setTimeout(r, ms));
	const dr = scene.enableDepthRenderer(camera, false, true, false, true);
	for (let i = 0; i < 40; i++) {
		scene.render();
		await wait(40);
	}
	const map = dr.getDepthMap();
	const buf = await map.readPixels();
	const size = map.getSize();
	return { w: size.width, h: size.height, per: buf.length / (size.width * size.height), data: Array.from(buf) };
});
await browser.close();

const { w, h, per, data } = read;
const at = (x, y) => Number(data[(y * w + x) * per]);
const png = new PNG({ width: w, height: h });
let min = 1e9;
let max = -1e9;
let zeros = 0;
for (let y = 0; y < h; y++) {
	for (let x = 0; x < w; x++) {
		const v = at(x, y);
		if (v <= 0) zeros++;
		if (v < min) min = v;
		if (v > max) max = v;
		// White at a metre, black at 60 m, and black where nothing was drawn.
		const shown = v <= 0 ? 0 : Math.round(255 * Math.max(0, 1 - (v - 1) / 59));
		// Buffer row 0 is the bottom of the frame, and a PNG row 0 is its top: write them to agree.
		const i = (w * (h - 1 - y) + x) << 2;
		png.data[i] = shown;
		png.data[i + 1] = shown;
		png.data[i + 2] = shown;
		png.data[i + 3] = 255;
	}
}
fs.writeFileSync(out, PNG.sync.write(png));

// The frame in blocks of 40 px, mean metres in each, as text: 0 means nothing was drawn there.
const block = 40;
console.log(`depthmap — ${url}`);
console.log(`  ${w}x${h}: range ${min.toFixed(2)} m to ${max.toFixed(2)} m, ${(100 * zeros) / (w * h)}% of the frame holds nothing`);
console.log(`  mean metres per ${block}x${block} block (0 = nothing drawn), the top of the frame first:`);
for (let y = 0; y < h; y += block) {
	let row = "";
	for (let x = 0; x < w; x += block) {
		let sum = 0;
		let n = 0;
		for (let yy = y; yy < Math.min(y + block, h); yy += 4) {
			for (let xx = x; xx < Math.min(x + block, w); xx += 4) {
				sum += at(xx, yy);
				n++;
			}
		}
		row += (sum / n).toFixed(1).padStart(6);
	}
	console.log("  " + row);
}
console.log(`  picture: ${out}`);
