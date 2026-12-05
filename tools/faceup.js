// faceup — every raised platform has one way up, and this walks at every other part of them
//
//   node tools/faceup.js                 the Villa in this folder
//   node tools/faceup.js <base-url>      any other copy of it
//
// The terrace and the sala are both a floor stood up on a plinth: the terrace top is 0.54 m and the sala's 0.66 m,
// and a visitor who walks into the side of either is eased up onto it in a stride, because the walk only asks the
// floor how high it is. src/villa.js knows this and says the terrace stair is the deck's one way up, and that the
// sala is climbed at its steps and nowhere else. What keeps that true is a set of keep-off rectangles, and a set of
// keep-off rectangles can be broken by moving one pot.
//
// It already was, and quietly: measured with a visitor, the terrace's front failed at both ends — at x -7 and at
// x 7.5 the walk went up the face, across the deck and out behind the glass — because the middle of the front was
// guarded by two planting pots that happened to stand there and nothing else was.
//
// So this does not read the floor's heights, which was tried and was wrong twice over: a first pass reported 21
// climbable places, most of them already refused by those pots, and missed the open one at x -7. It puts a visitor
// there. For each platform it reads the platform's own footprint and its stair's out of the scene, stands a body
// every metre along each face that has room to walk, holds W for three seconds, and reads where they finished.
// Anyone who ends at the platform's eye height came up that face, and only the stair's own width is allowed to.
//
// A stand that moved less than 0.3 m is reported as proving nothing rather than passed: twice now, a check of this
// kind reported "stayed below" for a visitor who never reached the face — three stands were inside the pool, and
// once the bearing was pointed the wrong way and the visitor walked 16 m away from the sala.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const base = process.argv[2] || "http://localhost:8090/villa";
const WALK_MS = 3000; // how long W is held
const EYE = 1.6; // the visitor's eye above their feet: the spawn stands at 0.14 with its camera at 1.74
const ACROSS = 1.0; // metres between stands along a face
const OUTWARD = 3.2; // how far from the face to look for somewhere to stand

const PLATFORMS = [
	{ name: "the terrace", deck: "^terraceFloor$", stair: "^step1$", faces: ["south", "west", "east"] },
	{ name: "the sala", deck: "^salaFloor$", stair: "^salaStep1$", faces: ["south", "north", "east", "west"] },
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
await page.goto(`${base}/index.html?still=1`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.walk, null, { timeout: 180000 });
await new Promise((resolve) => setTimeout(resolve, 6000));

const problems = [];
for (const want of PLATFORMS) {
	const plan = await page.evaluate(
		([want, EYE, ACROSS, OUTWARD]) => {
			const villa = window.__villa;
			const ground = villa.ground;
			const boxOf = (re) => {
				for (const m of villa.scene.meshes) {
					if (!m.name.match(new RegExp(re)) || !m.isEnabled()) continue;
					m.computeWorldMatrix(true);
					const bb = m.getBoundingInfo().boundingBox;
					return { x0: bb.minimumWorld.x, x1: bb.maximumWorld.x, z0: bb.minimumWorld.z, z1: bb.maximumWorld.z, top: bb.maximumWorld.y };
				}
				return null;
			};
			const deck = boxOf(want.deck);
			const stair = boxOf(want.stair);
			if (!deck) return { error: `${want.name}: no mesh called ${want.deck} in the scene` };
			// Which way each face runs, and which way a visitor standing outside it has to look. The bearing matters:
			// a stand on the south face pointed at +z walks away from the villa and passes by being nowhere near it.
			const FACES = {
				south: { outward: [0, 1], yaw: Math.PI, along: (t, deck) => [deck.x0 + t, deck.z1], span: (deck) => deck.x1 - deck.x0, across: (u) => u[0], inStair: (u, s) => u[0] > s.x0 && u[0] < s.x1 },
				north: { outward: [0, -1], yaw: 0, along: (t, deck) => [deck.x0 + t, deck.z0], span: (deck) => deck.x1 - deck.x0, across: (u) => u[0], inStair: (u, s) => u[0] > s.x0 && u[0] < s.x1 },
				east: { outward: [1, 0], yaw: -Math.PI / 2, along: (t, deck) => [deck.x1, deck.z0 + t], span: (deck) => deck.z1 - deck.z0, across: (u) => u[1], inStair: (u, s) => u[1] > s.z0 && u[1] < s.z1 },
				west: { outward: [-1, 0], yaw: Math.PI / 2, along: (t, deck) => [deck.x0, deck.z0 + t], span: (deck) => deck.z1 - deck.z0, across: (u) => u[1], inStair: (u, s) => u[1] > s.z0 && u[1] < s.z1 },
			};
			const stands = [];
			for (const fname of want.faces) {
				const f = FACES[fname];
				for (let t = 0.6; t <= f.span(deck) - 0.4; t += ACROSS) {
					const base = f.along(t, deck);
					let found = null;
					for (let d = 0.8; d <= OUTWARD && !found; d += 0.2) {
						const sx = base[0] + f.outward[0] * d;
						const sz = base[1] + f.outward[1] * d;
						// Room to walk: this place, and the two nearer the face, all held by the floor.
						if (ground.free(sx, sz) && ground.free(sx - f.outward[0] * 0.4, sz - f.outward[1] * 0.4) && ground.free(sx - f.outward[0] * 0.8, sz - f.outward[1] * 0.8)) {
							found = { x: +sx.toFixed(2), z: +sz.toFixed(2) };
						}
					}
					stands.push({ face: fname, at: +f.across(base).toFixed(1), yaw: f.yaw, stand: found, allowed: stair ? f.inStair(base, stair) : false });
				}
			}
			return { deck, stair, stands, eye: EYE };
		},
		[want, EYE, ACROSS, OUTWARD]
	);

	if (plan.error) {
		problems.push(plan.error);
		continue;
	}
	console.log(`${base}`);
	console.log(`${want.name}: top ${plan.deck.top.toFixed(2)} m, x ${plan.deck.x0.toFixed(1)}..${plan.deck.x1.toFixed(1)} z ${plan.deck.z0.toFixed(1)}..${plan.deck.z1.toFixed(1)}${plan.stair ? `, stair at x ${plan.stair.x0.toFixed(1)}..${plan.stair.x1.toFixed(1)} z ${plan.stair.z0.toFixed(1)}..${plan.stair.z1.toFixed(1)}` : ", NO STAIR FOUND"}`);
	if (!plan.stair) problems.push(`${want.name}: no mesh called ${want.stair} — nothing can be allowed up, and nothing can be proved`);
	const onDeck = plan.deck.top + plan.eye - 0.1;
	let cameUp = 0;
	for (const s of plan.stands) {
		if (!s.stand) {
			console.log(`  ${s.face} face at ${s.at}: nothing to stand on within ${OUTWARD} m — the seal reaches that far`);
			continue;
		}
		await page.evaluate(([s, EYE]) => {
			const villa = window.__villa;
			villa.camera.position.set(s.stand.x, villa.ground.heightAt(s.stand.x, s.stand.z) + EYE, s.stand.z);
			villa.camera.rotation.set(0, s.yaw, 0);
		}, [s, EYE]);
		await page.keyboard.down("w");
		await new Promise((resolve) => setTimeout(resolve, WALK_MS));
		await page.keyboard.up("w");
		const after = await page.evaluate(() => ({ x: +window.__villa.camera.position.x.toFixed(2), y: +window.__villa.camera.position.y.toFixed(2), z: +window.__villa.camera.position.z.toFixed(2) }));
		const up = after.y > onDeck;
		const walked = Math.hypot(after.x - s.stand.x, after.z - s.stand.z);
		if (up) cameUp++;
		const label = up ? (s.allowed ? "up at the stair" : "CAME UP THE FACE") : "stayed below";
		console.log(`  ${s.face} face at ${String(s.at).padStart(5)} from (${s.stand.x}, ${s.stand.z}): ended (${after.x}, ${after.y}, ${after.z}), ${walked.toFixed(1)} m walked — ${label}`);
		if (walked < 0.3) problems.push(`${want.name} ${s.face} face at ${s.at}: the visitor moved ${walked.toFixed(2)} m, so this stand proved nothing`);
		else if (up && !s.allowed) problems.push(`${want.name}: a visitor came up the ${s.face} face at ${s.at} — ended at (${after.x}, ${after.y}, ${after.z})`);
	}
	if (!cameUp && !plan.stair) problems.push(`${want.name}: nobody got up at all, and there was no stair to check`);
	if (!cameUp && plan.stair) problems.push(`${want.name}: nobody came up even at the stair, so the platform cannot be mounted and this test is blind`);
}
if (errors.length) problems.push(`the page threw: ${errors.join(" | ")}`);
await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("both platforms are mounted at their stair and nowhere else.");
process.exit(0);
