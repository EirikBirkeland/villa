// flow — does the water in the Villa move?
//
//   node tools/flow.js              the usual run: pool, pond, stream and the fall
//   node tools/flow.js --pool-only  skip the pond and the stream
//
// A pool that never ripples is one of the flattest things a garden can look at, and it is a quiet fault: the water is
// there, the colour is right, the surface even reflects, and every check that counts meshes or looks at one still
// picture passes it. The movement in this Villa is of three kinds, and this tool watches all three in a real browser.
//
// 1. Scrolling skins. The pool's surface and the light net on its floor are textures whose offset is pushed along by
//    the clock, and so are the pond's skin, the stream's course and the fall's curtain (`pool.animate`, `pond.animate`
//    and `stream.animate` in src/main.js). A frozen one reads as a sheet of glass.
// 2. Rings. When something comes through a surface — the duck, a thrown stone, the stream's own landing — a ring
//    travels out and fades. The pool has had these for less time than the pond, and if that call ever stops being
//    ticked the rings sit out there invisible and nothing happens on the water.
// 3. Pixels, last, because they are the coarsest of the three: the pool photographed from the standing camera with
//    time running, twice a second and a bit apart, counting pixels that changed. Creatures and the day move too in
//    those two seconds, so this is a floor and not a measure of the water alone; the floors for the skins and the
//    rings are what bite.
//
// Every floor below comes from measuring the Villa as it is, over a twenty-second window, and sitting well under what
// was seen: the pool's own skin slides 0.28 of its width in u and 0.18 in v; its bump map 0.34 and 0.22; the floor's
// light net 0.42 and 0.24; the wall's net 0.26 and 0.38; the pond's skin 0.10 and 0.07; the stream 0.008 along and
// 1.70 down its course — a metre of pattern per metre of water, which is what the note in src/stream.js promises;
// and the fall's curtain 18 lengths of its map, which is why it looks like falling water. Rings were seen spreading
// 1.56 m across the window. Two frames of the pool two seconds apart, taken with the Villa as it stands, differ by
// about 3.1% of their pixels; with the pool's animation switched off that same pair came to 1.3%, which is why the
// floor below sits at 2%.
import fs from "node:fs";
import { PNG } from "pngjs";
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const poolOnly = argv.includes("--pool-only");
const WINDOW = Number(flag("--window") || 20000);

function flag(name) {
	const i = argv.indexOf(name);
	return i >= 0 ? argv[i + 1] : null;
}

// Material and texture slot, what to call it, and the least combined slide (u plus v, in widths of the map).
const SKINS = [
	{ mat: "water", slot: "albedoTexture", name: "the pool's own skin", floor: 0.1 },
	{ mat: "water", slot: "bumpTexture", name: "the pool's bumps", floor: 0.1 },
	{ mat: "caustics", slot: "emissiveTexture", name: "the light net on the pool floor", floor: 0.1 },
	{ mat: "causticsWall", slot: "emissiveTexture", name: "the light net on the pool wall", floor: 0.1 },
	{ mat: "pondWater", slot: "bumpTexture", name: "the pond's skin", floor: 0.03, skip: poolOnly },
	{ mat: "streamWater", slot: "bumpTexture", name: "the stream's course", floor: 0.4, skip: poolOnly },
	{ mat: "streamFall", slot: "opacityTexture", name: "the fall's curtain", floor: 3, skip: poolOnly },
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 140)));
await page.goto("http://localhost:8090/villa/index.html?hour=12&view=0,2.1,-1.5,0,0.1", { waitUntil: "load", timeout: 180000 });
await new Promise((r) => setTimeout(r, 9000));

const watching = page.evaluate(async ([wanted, windowMs]) => {
	const scene = window.__villa.scene;
	const track = [];
	for (const w of wanted) {
		const m = scene.materials.find((x) => x.name === w.mat);
		const t = m && m[w.slot];
		if (t) track.push({ ...w, t, u: [], v: [] });
	}
	const rings = scene.meshes.filter((x) => /poolRipple|pondRipple/i.test(x.name));
	const ringRows = [];
	const t0 = performance.now();
	let splashed = false;
	let splashed2 = false;
	await new Promise((resolve) => {
		const tick = () => {
			// Twice, three seconds apart, because a ring that is already out has to finish before the next one goes.
			if (!splashed && performance.now() - t0 > 2000) {
				splashed = true;
				for (const owner of [window.__villa.pool, window.__villa.pond]) {
					if (owner && typeof owner.splash === "function") owner.splash(0, 0);
				}
			}
			if (splashed && !splashed2 && performance.now() - t0 > 5000) {
				splashed2 = true;
				for (const owner of [window.__villa.pool, window.__villa.pond]) {
					if (owner && typeof owner.splash === "function") owner.splash(0.6, 0.4);
				}
			}
			for (const s of track) {
				s.u.push(s.t.uOffset || 0);
				s.v.push(s.t.vOffset || 0);
			}
			for (const r of rings) ringRows.push({ name: r.name, scale: r.scaling.x, vis: r.visibility, on: r.isVisible && r.isEnabled() });
			if (performance.now() - t0 < windowMs) requestAnimationFrame(tick);
			else resolve();
		};
		let splashed2 = false;
		requestAnimationFrame(tick);
	});
	const span = (a) => (a.length ? Math.max(...a) - Math.min(...a) : 0);
	const byRing = {};
	for (const row of ringRows) {
		const b = byRing[row.name] || (byRing[row.name] = { scale: [], vis: [], on: 0 });
		b.scale.push(row.scale);
		b.vis.push(row.vis);
		if (row.on) b.on++;
	}
	// A ring that is being ticked grows and fades frame on frame. The widest spread alone would not prove it, because
	// a caller can put a fresh ring out at any size, and the widest of a lot of rings says nothing about whether any
	// one of them ever travelled.
	const families = {};
	for (const [name, b] of Object.entries(byRing)) {
		const fam = name.replace(/\d.*$/, "");
		const f = families[fam] || (families[fam] = { rings: 0, seen: 0, grew: 0, faded: 0 });
		f.rings++;
		if (b.on > 0) f.seen++;
		for (let i = 1; i < b.scale.length; i++) {
			if (b.scale[i] > b.scale[i - 1] + 0.005) f.grew++;
			if (b.vis[i] < b.vis[i - 1] - 0.005) f.faded++;
		}
	}
	return {
		skins: track.map((s) => ({ name: s.name, mat: s.mat, slot: s.slot, u: span(s.u), v: span(s.v) })),
		rings: Object.entries(byRing).map(([name, b]) => ({ name, spread: span(b.scale), visibleFrames: b.on })),
		families: Object.entries(families).map(([fam, f]) => ({ fam, ...f })),
	};
}, [SKINS.filter((s) => !s.skip).map((s) => ({ mat: s.mat, slot: s.slot, name: s.name })), WINDOW]);

const out = await watching;
await page.close();

const problems = [];
const notes = [];
console.log(`over ${(WINDOW / 1000).toFixed(0)} seconds at noon:`);
for (const want of SKINS.filter((s) => !s.skip)) {
	const got = out.skins.find((s) => `${s.mat}.${s.slot}` === `${want.mat}.${want.slot}`);
	if (!got) {
		problems.push(`${want.name}: no material called "${want.mat}" with a "${want.slot}" — the water has lost its skin`);
		continue;
	}
	const slid = got.u + got.v;
	if (slid < want.floor) problems.push(`${want.name} slid ${got.u.toFixed(3)} of its width along and ${got.v.toFixed(3)} down in ${(WINDOW / 1000).toFixed(0)} seconds — that is still water (it slides ${(want.floor * 3).toFixed(2)} or more on the Villa as it stands today)`);
	else console.log(`  ${want.name.padEnd(30)} slid ${got.u.toFixed(3)} u, ${got.v.toFixed(3)} v (floor ${want.floor} together)`);
}

const live = out.rings.filter((r) => r.visibleFrames > 0);
// Each family of rings is asked for on its own, so a pond that still ripples cannot excuse a pool that has stopped.
const FAMILIES = [
	{ fam: "poolRipple", name: "the pool's rings" },
	{ fam: "pondRipple", name: "the pond's rings", skip: poolOnly },
];
for (const fam of FAMILIES.filter((f) => !f.skip)) {
	const mine = out.rings.filter((r) => r.name.startsWith(fam.fam));
	const tally = out.families.find((f) => f.fam === fam.fam);
	if (!mine.length) {
		problems.push(`${fam.name}: no meshes called "${fam.fam}..." in the scene at all`);
		continue;
	}
	if (!tally || !tally.seen) {
		problems.push(`a splash was asked for twice and none of the ${mine.length} ${fam.name} ever showed`);
		continue;
	}
	if (tally.grew < 3 || tally.faded < 3) {
		problems.push(`${fam.name} came out but never travelled: ${tally.grew} frame-to-frame growths and ${tally.faded} fades, where a ring on the Villa today grows and fades many times over the window`);
		continue;
	}
	const best = Math.max(...mine.filter((r) => r.visibleFrames > 0).map((r) => r.spread));
	console.log(`  ${fam.name.padEnd(30)} ${tally.seen} of ${tally.rings} came out, growing and fading frame on frame, widest travel ${best.toFixed(2)} m`);
}

// The coarsest look: does the picture of the pool change at all between two frames two seconds apart.
const shotPage = await browser.newPage({ viewport: { width: 800, height: 500 } });
await shotPage.goto("http://localhost:8090/villa/index.html?hour=12&view=0,2.1,-1.5,0,0.1", { waitUntil: "load", timeout: 180000 });
await new Promise((r) => setTimeout(r, 9000));
const shots = [];
for (let i = 0; i < 2; i++) {
	const file = `/tmp/flow-shot-${i}.png`;
	await shotPage.screenshot({ path: file });
	shots.push(PNG.sync.read(fs.readFileSync(file)));
	await new Promise((r) => setTimeout(r, 2100));
}
await shotPage.close();
const [a, b2] = shots;
let changed = 0;
let pixels = 0;
for (let y = 0; y < Math.min(a.height, b2.height); y++) {
	for (let x = 0; x < Math.min(a.width, b2.width); x++) {
		const i = (y * a.width + x) * 4;
		const j = (y * b2.width + x) * 4;
		const la = (a.data[i] + a.data[i + 1] + a.data[i + 2]) / 3;
		const lb = (b2.data[j] + b2.data[j + 1] + b2.data[j + 2]) / 3;
		pixels++;
		if (Math.abs(la - lb) >= 12) changed++;
	}
}
const pct = (changed / pixels) * 100;
console.log(`  ${"the pool, two frames apart".padEnd(30)} ${pct.toFixed(2)}% of the picture changed (${pixels.toLocaleString()} pixels read)`);
if (pct < 2) problems.push(`two frames of the pool 2 seconds apart differ by ${pct.toFixed(2)}% of their pixels — nothing on the water is moving`);

if (errors.length) problems.push(`the page threw: ${errors.join(" | ")}`);
notes.push("the Museum's water is underground and was not weighed; tools/museumcheck.js covers the room itself");

await browser.close();
if (notes.length) console.log("noted, not faults:\n  " + notes.join("\n  "));
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("the water moves: skins sliding, rings travelling out, and the picture of the pool changing between frames.");
process.exit(0);
