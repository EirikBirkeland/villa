// growth — does standing in the Villa leak anything, and is anything left worn by nobody
//
//   node tools/growth.js            (about three minutes: a stand, two trips downstairs, and a look at what is left worn)
//
// This folder has already had a real leak in it. `src/planting.js` cloned the pot material to give each of its four pots a
// skin of its own, and a cloned material takes its own copy of every texture it wears; the file handed the shared originals
// back and never released the copies. Four pots, two textures each, nobody the wiser: **123 textures down to 115** once the
// clones were disposed of, and the eight that were left over were 256 and 128 pixels square, all at anisotropy 4, worn by
// nothing at all. Nothing in this folder noticed. It was found by asking, once, which textures no material was wearing.
//
// So this asks twice.
//
// **Once at the end of a stand: is every texture worn by something?** Everything in `scene.textures` is compared against
// everything the scene can be holding a texture with — every material's own slots (walked by property, not by a list of slot
// names that would go out of date), every mesh's material, the post-process passes, the rendering pipelines, the sky and the
// environment, the mirrors. Anything left is named. Post-process and sky textures are not orphans and are not treated as
// such: they are held by things that are not materials, which is exactly why the walk is over holders rather than materials.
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

// What is holding a texture. Walked by property rather than by slot names, because a PBR material has thirty-odd slots and
// a list of them would be wrong the day Babylon adds one.
const WORN = () => {
	const scene = window.__villa.scene;
	const isTexture = (x) => !!x && typeof x === "object" && typeof x.getClassName === "function" && /Texture|CubeTexture/.test(x.getClassName());
	const worn = new Set();
	const hold = (owner) => {
		if (!owner) return;
		for (const key of Object.keys(owner)) {
			const value = owner[key];
			if (isTexture(value)) worn.add(value.name || value.getClassName());
		}
	};
	for (const m of scene.materials) hold(m);
	for (const m of scene.meshes) {
		hold(m.material);
		if (isTexture(m.customMaterial)) worn.add("custom material");
	}
	for (const p of scene.postProcesses || []) hold(p);
	for (const pipe of scene.postProcessRenderPipelineManager?.supportedPipelines || []) {
		// Pipelines hold their passes, and their passes hold their textures: walk two levels in.
		for (const key of Object.keys(pipe)) {
			const part = pipe[key];
			if (part && typeof part === "object") {
				hold(part);
				for (const inner of Object.keys(part)) {
					const deeper = part[inner];
					if (deeper && typeof deeper === "object") hold(deeper);
				}
			}
		}
	}
	hold(scene.imageProcessingConfiguration);
	if (isTexture(scene.environmentTexture)) worn.add(scene.environmentTexture.name || "environment");
	for (const m of scene.meshes) for (const layer of m.layers || []) hold(layer);
	const names = scene.textures.map((t) => t.name || t.getClassName());
	const orphans = [];
	for (const t of scene.textures) {
		const key = t.name || t.getClassName();
		if (!worn.has(key)) orphans.push({ key: `${key} ${(t.getSize().width || 0)}x${(t.getSize().height || 0)}`, users: t._references ? t._references : 0 });
	}
	return { worn: worn.size, total: names.length, orphans };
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

const worn = await page.evaluate(WORN);
if (worn.orphans.length) {
	faults.push(`${worn.orphans.length} texture(s) are worn by nothing: ${worn.orphans.map((o) => o.key).join(", ")}`);
}
console.log(`  ${worn.total} textures in the scene: ${worn.total - worn.orphans.length} of them worn by something, ${worn.orphans.length} worn by nobody (${worn.worn} texture-holding things were looked at)`);
if (!worn.worn) faults.push("the count of held textures came back empty — the check is not looking at anything");

await browser.close();
if (faults.length) {
	console.log("\n" + faults.join("\n"));
	process.exit(1);
}
console.log("nothing grows while a visitor stands about, goes downstairs and comes back, and every texture is worn by something.");
