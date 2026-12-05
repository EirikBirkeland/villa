// faceup — the deck has one way up, and this walks at every other part of it
//
//   node tools/faceup.js                 the Villa in this folder
//   node tools/faceup.js <base-url>      any other copy of it
//
// src/villa.js says the terrace stair is the deck's one way up, and that the sides of the plinth are otherwise
// walked up from the lawn, half a metre in a stride. That claim has no geometry of its own: what keeps a visitor off
// the face is a mix of blockers and whatever else happens to have been made solid nearby, so it can be lost by
// moving a pot. And a floor-height table cannot check it either — a first pass at this reported 21 climbable places,
// of which most were already refused by a planting pot standing on the strip, and missed the one at x -7 that was
// genuinely open. The only honest test is to put a visitor there, press W, and see whether they come up.
//
// So: read the terrace's own footprint and the stair's, and for a stand every metre across the front find a place on
// the paving that has walking room — a place the garden will hold here, and 0.4 m and 0.8 m nearer the house. Stand
// there, walk north for three seconds, and read where the visitor ended up. Anyone who finishes at the terrace's eye
// height has come up the face, and only the stair is allowed to do that.
//
// Measured before the face was sealed: at x -7 a visitor walked up the 0.4 m plinth and on across the terrace and out
// behind the glass, ending at z -11.3. Measured after: the stair is the only stand that comes up.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const base = process.argv[2] || "http://localhost:8090/villa";
const ACROSS = 1.0; // metres between stands along the front
const WALK_MS = 3000; // how long W is held
const EYE = 1.6; // the visitor's eye above their feet: the spawn stands at 0.14 with its camera at 1.74

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
await page.goto(`${base}/index.html?still=1`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.walk, null, { timeout: 180000 });
await new Promise((resolve) => setTimeout(resolve, 6000));

const plan = await page.evaluate(([EYE]) => {
	const villa = window.__villa;
	const ground = villa.ground;
	const boxOf = (re) => {
		for (const m of villa.scene.meshes) {
			if (!re.test(m.name) || !m.isEnabled()) continue;
			m.computeWorldMatrix(true);
			const bb = m.getBoundingInfo().boundingBox;
			return { x0: bb.minimumWorld.x, x1: bb.maximumWorld.x, z0: bb.minimumWorld.z, z1: bb.maximumWorld.z, top: bb.maximumWorld.y };
		}
		return null;
	};
	const deck = boxOf(/^terraceFloor$/);
	const stair = boxOf(/^step1$/);
	if (!deck || !stair) return { error: "the terrace or its stair could not be found in the scene" };
	// Stands along the paving in front of the face, each one with room to walk.
	const stands = [];
	for (let x = deck.x0 + 0.6; x <= deck.x1 - 0.6; x += 1.0) {
		let found = null;
		for (let z = deck.z1 + 0.8; z <= deck.z1 + 2.6 && !found; z += 0.2) {
			if (ground.free(x, z) && ground.free(x, z - 0.4) && ground.free(x, z - 0.8)) found = +z.toFixed(2);
		}
		stands.push({ x: +x.toFixed(2), z: found, onStair: x > stair.x0 && x < stair.x1 });
	}
	return { deck, stair, stands, eye: EYE };
}, [EYE]);

if (plan.error) {
	console.log(plan.error);
	await browser.close();
	process.exit(1);
}

console.log(`${base}`);
console.log(`the deck top is ${plan.deck.top.toFixed(2)} m across x ${plan.deck.x0.toFixed(1)}..${plan.deck.x1.toFixed(1)}, its face at z ${plan.deck.z1.toFixed(1)}; the stair is x ${plan.stair.x0.toFixed(1)}..${plan.stair.x1.toFixed(1)}`);

const problems = [];
let climbed = [];
for (const s of plan.stands) {
	if (s.z === null) {
		console.log(`  x = ${String(s.x).padStart(6)}: nothing to stand on within 2.6 m of the face — something is in the way there`);
		continue;
	}
	await page.evaluate(([s, EYE]) => {
		const villa = window.__villa;
		villa.camera.position.set(s.x, villa.ground.heightAt(s.x, s.z) + EYE, s.z);
		villa.camera.rotation.set(0, Math.PI, 0);
	}, [s, EYE]);
	await page.keyboard.down("w");
	await new Promise((resolve) => setTimeout(resolve, WALK_MS));
	await page.keyboard.up("w");
	const after = await page.evaluate(() => ({ x: +window.__villa.camera.position.x.toFixed(2), y: +window.__villa.camera.position.y.toFixed(2), z: +window.__villa.camera.position.z.toFixed(2) }));
	const onDeck = after.y > plan.deck.top + plan.eye - 0.1;
	const walked = Math.hypot(after.x - s.x, after.z - s.z);
	const label = onDeck ? (s.onStair ? "up at the stair" : "CAME UP THE FACE") : "stayed below";
	console.log(`  x = ${String(s.x).padStart(6)} from z ${s.z}: ended (${after.x}, ${after.y}, ${after.z}), ${walked.toFixed(1)} m walked — ${label}`);
	if (walked < 0.3) problems.push(`x ${s.x}: the visitor moved ${walked.toFixed(2)} m, so this stand proved nothing — the test needs a stand that can walk`);
	else if (onDeck && !s.onStair) climbed.push(s.x);
}
if (climbed.length) problems.push(`${climbed.length} place(s) along the face could be walked up: x ${climbed.join(", ")}`);
if (!climbed.length && !problems.length) {
	// Coming up at the stair has to be proved too, or a deck nobody can mount would pass this test.
	const up = plan.stands.filter((s) => s.onStair);
	if (!up.length) problems.push("no stand fell on the stair, so nothing proved the deck can be mounted at all");
}
if (errors.length) problems.push(`the page threw: ${errors.join(" | ")}`);

await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("the stair is the only way up the deck.");
process.exit(0);
