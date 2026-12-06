// growth — does standing in the Villa leak anything, and does every texture answer to a name of its own
//
//   node tools/growth.js            (about three minutes: a stand, two trips downstairs, and a naming count)
//
// This folder has already had a real leak in it. `src/planting.js` cloned the pot material to give each of its four pots a
// skin of its own, and a cloned material takes its own copy of every texture it wears; the file handed the shared originals
// back and never released the copies. Four pots, two textures each, nobody the wiser: **123 textures down to 115** once the
// clones were disposed of, and the eight that were left over were 256 and 128 pixels square, all at anisotropy 4, worn by
// nothing at all. Nothing in this folder noticed. It was found by asking, once, which textures no material was wearing.
//
// So this asks twice.
//
// **Once at the end: does every texture answer to a name of its own?** Two textures wearing one name is the fingerprint of a
// cloned material that was never let go of, because `material.clone()` copies the textures it wears and the copies come out
// wearing the original's name. Two things that genuinely want one picture should share the object — which is what
// `mats.teakFloor` now does with `mats.teak`'s roughness noise, instead of drawing an identical texture twice under one name.
//
// Two other rules were tried here and neither saw the leak, which is worth writing before anyone rewrites this: walking every
// object that could hold a texture reported every texture as worn, leaked copies and all; and Babylon's own
// `texture._references` reads 0 for every texture in this Villa (measured: 123 of 123), so it cannot tell a worn texture from
// a forgotten one. The names can, and this check was proved on the real fault rather than on a made-up one.
//
// **Once more as a trend: does anything grow while nobody does anything?** Samples across about two minutes, with a trip
// down to the Museum and back *twice* in the middle of them — that trip builds a whole hall and is the obvious place for
// a leak, and an earlier session measured it and found none, so the counts below are the regression guard for that
// finding. The hall is kept once built, so the counts step up once legitimately: what is judged is whether a second trip
// costs anything, and whether anything grows while a visitor is simply standing there after one. Meshes, materials,
// textures, lights, particle systems and the render-loop observers are what is counted. An observer that grows is
// the nastiest of them, because a `scene.onBeforeRenderObservable.add` inside the render loop is invisible until the frame
// time is.
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const FLAGS = ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"];
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: FLAGS });
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
const faults = [];
page.on("pageerror", (e) => faults.push(`the page threw: ${String(e.message).slice(0, 140)}`));

await page.goto("http://localhost:8090/villa/index.html?hour=17.5", { waitUntil: "load", timeout: 180000 });
await new Promise((r) => setTimeout(r, 10000));

const COUNT = () => {
	const v = window.__villa;
	const scene = v.scene;
	const engine = v.engine;
	return {
		meshes: scene.meshes.length,
		materials: scene.materials.length,
		textures: scene.textures.length,
		particles: scene.particleSystems.length,
		lights: scene.lights.length,
		before: scene.onBeforeRenderObservable.observers.length,
		after: scene.onAfterRenderObservable.observers.length,
		animation: scene.onAnimationGroupOnAfterFrameObservable ? scene.onAnimationGroupOnAfterFrameObservable.observers.length : 0,
		resize: engine.onResizeObservable.observers.length,
		frame: engine.getFps().toFixed(0),
	};
};

// What the textures are called. A repeated name is what a material clone leaves behind.
const NAMES = () => {
	const scene = window.__villa.scene;
	const tally = new Map();
	for (const t of scene.textures) {
		const key = t.name || t.getClassName();
		const row = tally.get(key) || { n: 0, sizes: [] };
		row.n++;
		const size = t.getSize();
		row.sizes.push(`${size.width}x${size.height}`);
		tally.set(key, row);
	}
	const dup = [];
	for (const [key, row] of tally) if (row.n > 1) dup.push(`${key} x${row.n} (${row.sizes.join(", ")})`);
	return { total: scene.textures.length, distinct: tally.size, dup };
};

const samples = [];
const take = async (label) => {
	const counts = await page.evaluate(COUNT);
	samples.push({ label, ...counts });
	console.log(`  ${label.padEnd(26)} meshes ${String(counts.meshes).padStart(4)}  materials ${String(counts.materials).padStart(3)}  textures ${String(counts.textures).padStart(3)}  particles ${counts.particles}  lights ${counts.lights}  observers ${counts.before}/${counts.after}/${counts.animation}`);
	return counts;
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const trip = async () => {
	await page.keyboard.press("KeyB");
	await wait(16000);
	await page.keyboard.press("KeyB");
	await wait(16000);
};

console.log("standing in the garden at half past five, counting as it goes:");
await take("on arrival");
await wait(24000);
await take("still standing");
// Down to the Museum and back, twice. The hall is built on the way down and kept — a visitor should not have to watch it
// be built again — so the counts legitimately step up once and must then not move again, however many trips are made.
await trip();
const up1 = await take("back up, first trip");
await wait(24000);
await take("standing after a trip");
await trip();
const up2 = await take("back up, second trip");
await wait(24000);
const last = await take("and standing again");

// Judged among the samples taken with the hall already built, because "the Museum was built once" is not a leak and
// comparing across it would say that it was.
const same = (key, limit, what) => {
	const d = last[key] - up1[key];
	const step = up2[key] - up1[key];
	if (step !== 0) faults.push(`the second trip to the Museum changed ${key} from ${up1[key]} to ${up2[key]} — a hall that is built once should cost once`);
	if (d > limit) faults.push(`${key} grew from ${up1[key]} to ${last[key]} while a visitor stood about after a trip ${what || ""}`);
};
same("meshes", 6);
same("materials", 2);
same("textures", 2);
same("particles", 1);
same("lights", 0);
same("before", 0, "(a render-loop observer that adds itself is how a slow frame starts)");
same("after", 0);
same("animation", 0);
same("resize", 0);

const names = await page.evaluate(NAMES);
if (!names.total) faults.push("the scene had no textures at all, so the naming count weighed nothing");
if (names.dup.length) {
	faults.push(`${names.dup.length} texture name(s) worn by more than one texture: ${names.dup.join("; ")}`);
}
console.log(`  ${names.total} textures in the scene, ${names.distinct} names between them, ${names.dup.length} name worn more than once`);

await browser.close();
if (faults.length) {
	console.log("\n" + faults.join("\n"));
	process.exit(1);
}
console.log("nothing grows while a visitor stands about, goes downstairs and comes back, and every texture has a name to itself.");
