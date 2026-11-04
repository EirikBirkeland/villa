// cloudholes — the pixels of SKY that are buried inside a cloud, and where they lie.
//
// WHY THIS EXISTS. A heap with a round patch of blue clean through its middle is not a gap in the weather, it is
// a hole in the field that painted the heap. It is easy to swear at in a picture and impossible to point at: it
// is twelve pixels wide, and the frame is a megabyte. `tools/skybands.js` cannot see it either — that tool asks
// how much of a BAND of sky is cloud, and a hole this size is a rounding error in a band's mean. So this asks
// one question of each pixel instead: is the dome drawing a hole here, with cloud on every side of it?
//
// WHAT COUNTS AS BURIED. The test is run against a picture of the same stand with the dome switched off
// (`?clouds=0`), so "cloud here" means the dome put something there and "sky here" means it put nothing. A pixel
// is a hole when it differs from the cloud-free frame by LESS than a set amount, and the ring at this radius
// around it differs by MORE than that amount almost all the way round. Nought below is a genuine gap in the
// field; a small number is a thin place, which is a soft edge and mostly honest.
//
// SINCE THE 4th OF NOVEMBER THIS IS THE ADDRESS-FINDER, not the count. `tools/cloudfield.js` counts holes on the
// baked map at the same two lines `cloudField` closes against — under three tenths of an alpha, walled by four and
// a half, and a quarter thinner than the thinnest of that wall — because the dome DRIFTS, so a hole in a frame is
// somewhere else a second later, and because the map is where the fault lives. What this tool is for is the
// address: it names the pixel in the picture the eye was looking at, which the map cannot tell you.
//
//	node tools/cloudholes.js "-23.6,1.62,1.5,1.57,-0.3"          the skyline stand at the standing hour
//	node tools/cloudholes.js home --hour 12.4                    any camera in tools/cameras.txt or any numbers
//	node tools/cloudholes.js home --radius 9 --need 0.85         a wider ring, a stricter ring
//	node tools/cloudholes.js home --keep                         leave the two pictures on disk as tmp-*.png
//
// It prints the pockets it finds, biggest first, at the pixel where they sit — which is the address to go look
// at, and the number to watch go to nought when the heap-building is mended.
//
// WHAT "NO CLOUD HERE" IS COMPARED AGAINST, and why not `?clouds=0`. Taking the dome out with the address bar
// takes the cloud field's HAZE out of the sky with it (`src/daylight.js` dresses that haze from the field's own
// cover), so the two frames differ in the sky as well as in the dome — and every pale pixel of that difference
// would read as a hole. So the reference frame is the SAME hour and the SAME sky with only the dome's mesh
// switched off, the way `tools/skybands.js` switches it off. Against that, a pixel the dome did not change is
// sky, and a pixel it changed is cloud: no colour threshold, no guess about what is haze.
//
// ONE PICTURE IS NOT ENOUGH, and this is the same lesson the sky's own coverage had. Diffed against what?
// Against the same stand with nothing in the sky: every colour threshold ("is this pale pixel cloud or haze?")
// is a guess, and a guess of that kind cannot be told from a heap of haze. The difference IS the cloud.

import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "fs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argz = process.argv.slice(2);
const flags = {};
const words = [];
for (let i = 0; i < argz.length; i++) {
	if (argz[i].startsWith("--")) {
		const key = argz[i].slice(2);
		if (i + 1 < argz.length && !argz[i + 1].startsWith("--")) flags[key] = argz[++i];
		else flags[key] = true;
	} else words.push(argz[i]);
}
const viewArg = words[0] || "home";
const CAMS = fs.readFileSync(new URL("./cameras.txt", import.meta.url), "utf8")
	.split("\n")
	.filter((l) => l.trim() && !l.trim().startsWith("#"))
	.map((l) => l.trim().split(/\s+/));
const named = CAMS.find((c) => c[0] === viewArg);
const spec = named ? named[1] : viewArg;
if (!/^[-0-9.,]+$/.test(spec)) {
	console.log(`cloudholes: "${viewArg}" is neither a name in tools/cameras.txt nor x,y,z,yaw,pitch numbers`);
	process.exit(1);
}

const RADIUS = Number(flags.radius || 7);
// How much of the ring must be cloud for the middle to count as buried.
const NEED = Number(flags.need || 0.9);
// The least difference, over the three channels together, that says "the dome drew something here".
const DRAWN = Number(flags.drawn || 26);
const width = 1280, height = 720;

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: [
		"--no-sandbox",
		"--disable-dev-shm-usage",
		"--use-angle=vulkan",
		"--enable-features=Vulkan",
		"--ignore-gpu-blocklist",
		"--hide-scrollbars",
		`--window-size=${width},${height}`,
	],
});
const page = await browser.newPage();
await (await page.context().newCDPSession(page)).send("Network.setCacheDisabled", { cacheDisabled: true });
await page.setViewportSize({ width, height });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e).split("\n")[0]));

await page.goto(`http://localhost:8090/villa/index.html?view=${spec}&hour=${flags.hour || "17.5"}&daylen=0&still=1`, { waitUntil: "load", timeout: 120000 });
await page
	.waitForFunction(() => !!window.__villa || !(document.getElementById("oops") || { hidden: true }).hidden, { timeout: 180000 })
	.catch(() => {});

const waitFrames = (count) =>
	page
		.evaluate((n) => new Promise((done) => {
			let left = n;
			const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
			requestAnimationFrame(tick);
		}), count)
		.catch(() => {});
await waitFrames(30);

/** One frame with the dome on or off. OFF means the MESH is disabled, NOT `?clouds=0`. */
async function shot(withDome) {
	await page.evaluate((on) => {
		const c = window.__villa.clouds;
		if (c) c.mesh.setEnabled(on);
	}, withDome);
	await waitFrames(withDome ? 6 : 3);
	return PNG.sync.read(await page.screenshot());
}

const drawn = await shot(true);
const bare = await shot(false);
if (flags.keep) {
	fs.writeFileSync("pictures/tmp/cloudholes-drawn.png", PNG.sync.write(drawn));
	fs.writeFileSync("pictures/tmp/cloudholes-bare.png", PNG.sync.write(bare));
}

// Only the sky's half of the frame is looked at, and the villa's own name is cut out of a corner of it.
const TOP = Math.floor(height * 0.55);

const w = drawn.width;
const isCloud = new Uint8Array(w * TOP);
for (let y = 0; y < TOP; y++) {
	for (let x = 0; x < w; x++) {
		const i = (y * w + x) * 4;
		if (x < 440 && y < 64) continue; // the villa's own name, painted over the sky
		const d = Math.abs(drawn.data[i] - bare.data[i]) + Math.abs(drawn.data[i + 1] - bare.data[i + 1]) + Math.abs(drawn.data[i + 2] - bare.data[i + 2]);
		// And nothing dark counts: the ridge, the roof and a palm are drawn in BOTH pictures, so they would
		// read as "no cloud" and any of them next to a heap would look like a hole.
		const L = (bare.data[i] + bare.data[i + 1] + bare.data[i + 2]) / 3;
		isCloud[y * w + x] = d > DRAWN && L > 60 ? 1 : 0;
	}
}

const pockets = [];
for (let y = RADIUS + 1; y < TOP - RADIUS - 1; y++) {
	for (let x = RADIUS + 1; x < w - RADIUS - 1; x++) {
		if (isCloud[y * w + x]) continue;
		// The ring at RADIUS: how much of it is cloud. The area inside is not asked, so a hole of ANY size up
		// to this radius is caught and the size is reported by counting the buried pixels that agree.
		let on = 0, of = 0;
		for (let a = 0; a < 24; a++) {
			const t = (a / 24) * Math.PI * 2;
			on += isCloud[Math.round(y + Math.sin(t) * RADIUS) * w + Math.round(x + Math.cos(t) * RADIUS)];
			of++;
		}
		if (on / of < NEED) continue;
		// Count the sky that is walled in round this pixel, so the print says how big the hole is.
		const seen = new Uint8Array(w * TOP);
		const stack = [y * w + x];
		seen[y * w + x] = 1;
		let minX = x, maxX = x, minY = y, maxY = y, n = 0;
		while (stack.length && n < 4000) {
			const p = stack.pop();
			const px = p % w, py = (p - px) / w;
			n++;
			if (px < minX) minX = px; if (px > maxX) maxX = px;
			if (py < minY) minY = py; if (py > maxY) maxY = py;
			for (const q of [p - 1, p + 1, p - w, p + w]) {
				if (q < 0 || q >= w * TOP) continue;
				if (seen[q] || isCloud[q]) continue;
				seen[q] = 1;
				stack.push(q);
			}
		}
		for (let p = 0; p < w * TOP; p++) if (seen[p]) isCloud[p] = 2; // one report per pocket
		pockets.push({ x: Math.round((minX + maxX) / 2), y: Math.round((minY + maxY) / 2), n, wide: maxX - minX + 1, high: maxY - minY + 1 });
	}
}

pockets.sort((a, b) => b.n - a.n);
const cloudPx = isCloud.reduce((s, v) => s + (v ? 1 : 0), 0);
console.log(`cloudholes — ${viewArg} (${spec}) at hour ${flags.hour || "17.5"}, ring ${RADIUS} px, ${NEED * 100}% of it must be cloud`);
console.log(`the dome covers ${cloudPx} sky pixels of the top ${TOP} rows; ${pockets.length} of them are walled in by cloud all the way round`);
for (const p of pockets.slice(0, 12)) {
	console.log(`  a hole of ${String(p.n).padStart(4)} px (about ${p.wide}x${p.high}) centred at x ${String(p.x).padStart(4)}, y ${String(p.y).padStart(3)}`);
}
if (!pockets.length) console.log("  none — every pixel the sky shows has an edge to it somewhere");
if (errors.length) console.log("page errors: " + errors.join(" | "));
await browser.close();
