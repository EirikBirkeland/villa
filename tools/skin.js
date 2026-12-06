#!/usr/bin/env node
// WHAT COLOUR IS EACH PART ACTUALLY PAINTING?
//
// `node tools/skin.js "<bench url>"` walks the screen, asks the picker what is under every pixel, and reports the
// mean colour of each part of the thing on the bench — with the fraction of each pixel that is blue-dominant, and
// the luminance of every part so two parts of one animal can be compared with each other.
//
// WHY THIS EXISTS, AND WHY THE FIRST VERSION OF IT WAS WRONG
//
// It was written to answer "the wing has no definition — does it render differently from the body?". The first
// version shot rays at the bird from the side and sampled the ONE pixel where each hit projected to. That reported
// the primaries as rgb(81, 97, 106) — blue 24% above red — and a material was changed on the strength of it.
//
// It was measuring the SKY. A primary is a thin blade seen at a grazing angle; it covers a handful of pixels, and
// the pixel a projected vertex lands on is an EDGE pixel, where antialiasing has already mixed the surface with
// whatever is behind it. The bird sat against a bright noon sky. So the sample was mostly sky, and every attempt
// to fix the blue by cutting the environment made almost no difference — which should have been the clue.
//
// The fix is to keep only INTERIOR pixels: a hit is counted only if all four of its neighbours are within a small
// colour distance of it. An edge pixel has a neighbour that is far brighter (the sky) and is thrown away. On the
// same bird, in the same light, that turned rgb(81, 97, 106) into rgb(32, 33, 38) — dark and near-neutral, with
// no blue in it at all. The bird was never blue there. The instrument was.
//
// THE RULE THIS TEACHES: on thin geometry, a single-pixel sample is a sample of the background. Walk the screen
// and demand interior pixels, or the measurement is a picture of the sky with a bird-shaped hole in it.
//
//   node tools/skin.js "http://localhost:8090/villa/inspect.html?obj=ravenfable&cm=52&hour=12.5&az=0.85&spin=0"
//   node tools/skin.js "<url>" --step 1 --min 5 --floor 40
//
//     --step  sample every Nth pixel in each direction (2 is plenty; 1 is slow)
//     --min   ignore a part with fewer than this many interior pixels
//     --floor the colour distance a neighbour may be and still count as the same surface
//
// Exits 0. It reports; it does not judge. Deciding whether rgb(32,33,38) is right for a raven is a matter for
// eyes and for the owner, and this tool deliberately does not pretend otherwise.

import { launchBrowser, settle } from "./browser.js";
import { PNG } from "pngjs";
import fs from "fs";

const argv = process.argv.slice(2);
const url = argv.find((a) => a.startsWith("http"));
const flag = (name, at) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 && argv[i + 1] ? Number(argv[i + 1]) : at;
};
if (!url) {
	console.error("usage: node tools/skin.js \"<bench url>\" [--step 2] [--min 5] [--floor 40]");
	process.exit(1);
}
const STEP = flag("step", 2);
const MIN = flag("min", 5);
const FLOOR = flag("floor", 40);

const { browser } = await launchBrowser({ verbose: false });
const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
page.on("pageerror", (e) => console.log(`skin: the page said "${String(e.message).slice(0, 200)}"`));

await page.goto(url, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => !!window.__villa || !!window.__bench, null, { timeout: 120000 });
await settle(page, { frames: 20, ceilingMs: 30000 });

// Ask the scene what is under every Nth pixel, all in one trip. Picking a pixel costs a ray against the whole
// scene, so asking a question per pixel from here would mean a thousand round trips and a very slow tool.
// A part hidden behind another part is simply never reported — which is the truth about what can be seen of it.
const hits = await page.evaluate((step) => {
	const V = window.__villa || window.__bench;
	const s = V.scene;
	const w = V.engine.getRenderWidth(), h = V.engine.getRenderHeight();
	const out = [];
	for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
		const hit = s.pick(x, y, false);
		if (!hit || !hit.hit || !hit.pickedMesh) continue;
		out.push([x, y, hit.pickedMesh.name]);
	}
	return { w, h, out };
}, STEP);

if (!hits.out.length) {
	// SAY SO. A run that reports nothing and exits 0 is the same as a check that silently skips, and this whole
	// file exists because of an instrument that lied by measuring the wrong thing.
	console.error(`skin: nothing was picked at all in ${hits.w}x${hits.h}. The page is up but no mesh answers the picker — check the url.`);
	await browser.close();
	process.exit(1);
}

await page.screenshot({ path: "/tmp/skin.png" });
const png = PNG.sync.read(fs.readFileSync("/tmp/skin.png"));
const at = (x, y) => { const i = (y * png.width + x) * 4; return [png.data[i], png.data[i + 1], png.data[i + 2]]; };

const groups = new Map();
let kept = 0, dropped = 0;
for (const [x, y, name] of hits.out) {
	if (x < 1 || y < 1 || x >= png.width - 1 || y >= png.height - 1) { dropped++; continue; }
	const self = at(x, y);
	let interior = true;
	for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
		const n = at(x + dx, y + dy);
		if (Math.abs(n[0] - self[0]) + Math.abs(n[1] - self[1]) + Math.abs(n[2] - self[2]) > FLOOR) { interior = false; break; }
	}
	if (!interior) { dropped++; continue; }
	kept++;
	const G = groups.get(name) || { n: 0, r: 0, g: 0, b: 0 };
	G.n++; G.r += self[0]; G.g += self[1]; G.b += self[2];
	groups.set(name, G);
}

const lum = (c) => Math.round(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
const rows = [...groups.entries()].filter(([, v]) => v.n >= MIN)
	.map(([k, v]) => ({ part: k, n: v.n, rgb: [Math.round(v.r / v.n), Math.round(v.g / v.n), Math.round(v.b / v.n)] }))
	.sort((a, b) => b.n - a.n);

console.log(`skin: ${kept} interior pixels kept, ${dropped} edge pixels thrown away (they are where the sky gets in)`);
console.log("part                                     px   mean rgb           lum   blue=(B-R)/B");
for (const r of rows) {
	const [R, G, B] = r.rgb;
	const blue = B > R ? `${((B - R) / B * 100).toFixed(0)}%` : "none";
	console.log(`${r.part.padEnd(40)} ${String(r.n).padStart(4)}   rgb(${String(R).padStart(3)},${String(G).padStart(3)},${String(B).padStart(3)})   ${String(lum(r.rgb)).padStart(3)}   ${blue}`);
}
console.log("");
console.log("This is what the renderer painted, not what it should paint. A part missing from this list is hidden");
console.log("behind another part from where the camera stands — move the camera before believing it is not there.");

await browser.close();