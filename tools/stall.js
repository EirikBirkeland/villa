// stall — can a frame that took a long time throw a visitor through a wall?
//
//   node tools/stall.js                    the Villa in this folder
//   node tools/stall.js <url>              any other copy of it, which is how it was proved
//
// Why this is a thing to ask. The walk is driven by the time a frame took: hold W and the visitor moves
// speed x delta metres. A browser holds itself still for ordinary reasons — the tab goes behind another window,
// the laptop lid closes, the collector runs, an alert opens — and then the next frame is handed seconds. Measured
// before the fix, on the lawn south of the house with W held and the page held still for two seconds: the visitor
// went from (2.4, 11) to (2.4, -1.54), which is inside the villa's own walls, 12.54 m gone through the building
// in one frame. A three second hold covered 17.23 m. The walk was only ever asked about the place a step ENDED.
//
// So this stands a visitor in front of something solid, holds W, stalls the page the way a hidden tab does, and
// asks two questions: did the path cross the solid thing in front of them, and did any single frame carry them
// further than a person could walk. Both were true before the fix and both are false now.
//
// Like tools/stuck.js this is a behaviour check, so it can be pointed at an old copy: `node tools/stall.js
// http://localhost:8090/villa/releases/v0.187.2/index.html` fails on the copy that has the fault, which is the
// only reason its verdict on this one is worth anything.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const target = process.argv[2] || "http://localhost:8090/villa/index.html";
// How long to hold the page still, and how far one frame may carry a visitor. The second is generous: 7.2 m is
// what the walk now breaks a frame into at most, and a person running covers less than that in half a second.
const STALL_MS = 2000;
const REACH_LIMIT = 8;

const flags = [
	"--no-sandbox",
	"--disable-dev-shm-usage",
	"--use-angle=vulkan",
	"--enable-features=Vulkan",
	"--ignore-gpu-blocklist",
	"--hide-scrollbars",
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: [...flags, "--window-size=480x300"] });
const page = await browser.newPage();
await (await page.context().newCDPSession(page)).send("Network.setCacheDisabled", { cacheDisabled: true });
await page.setViewportSize({ width: 480, height: 300 });

const problems = [];
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

await page.goto(`${target}${target.includes("?") ? "&" : "?"}quiet=1`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.scene, null, { timeout: 180000 });
await new Promise((resolve) => setTimeout(resolve, 4000));

const position = () => page.evaluate(() => {
	const q = window.__villa.camera.position;
	return { x: q.x, z: q.z };
});
const place = (x, z, yaw) => page.evaluate(([x, z, yy]) => {
	const villa = window.__villa;
	const floor = villa.footing || villa.ground;
	villa.camera.position.set(x, floor.heightAt(x, z) + 1.7, z);
	villa.camera.rotation.set(0, yy, 0);
}, [x, z, yaw]);
// Busy-wait inside the page: nothing else can run, so the next frame is charged for the whole hold, which is what
// a backgrounded tab does to a page without anyone touching it.
const stall = (ms) => page.evaluate((t) => {
	const end = performance.now() + t;
	while (performance.now() < end) {}
}, ms);
const biggestFrame = () => page.evaluate(() => window.__maxDelta || 0);
// Wrap the walk step so the biggest delta it is ever handed is on record. The render loop calls it through the
// object, so a wrapper here sees exactly what the walk sees.
const watchDeltas = () => page.evaluate(() => {
	const villa = window.__villa;
	const step = villa.walk.step;
	window.__maxDelta = 0;
	villa.walk.step = (delta) => { window.__maxDelta = Math.max(window.__maxDelta, delta); return step.call(villa.walk, delta); };
});

// The walls, from the scene rather than from a number written into this file, so the check cannot drift from the
// building it is testing.
//
// Read from `minimumWorld` and `maximumWorld`, not from `minimum` and `maximum`. The villa's walls are built in parts,
// each with its own local origin, and the local boxes of those parts made a footprint of x -6.13..6.13, z -1.77..1.77
// — a yard of lawn a good ten metres south of the house the guard was supposed to be walking a visitor into. The
// house is x -7.35..7.35, z -11.98..-4.15, which is where `interiorFloor` says it is.
const walls = await page.evaluate(() => {
	const meshes = window.__villa.scene.meshes.filter((m) => /villaWall|houseWall|^wall/i.test(m.name));
	let lo = { x: 9e9, z: 9e9 };
	let hi = { x: -9e9, z: -9e9 };
	for (const mesh of meshes) {
		mesh.computeWorldMatrix(true);
		const box = mesh.getBoundingInfo().boundingBox;
		lo.x = Math.min(lo.x, box.minimumWorld.x); hi.x = Math.max(hi.x, box.maximumWorld.x);
		lo.z = Math.min(lo.z, box.minimumWorld.z); hi.z = Math.max(hi.z, box.maximumWorld.z);
	}
	return { count: meshes.length, x0: lo.x, x1: hi.x, z0: lo.z, z1: hi.z };
});
if (!walls.count) {
	console.log("no walls were found to walk into, so there is nothing to test here.");
	await browser.close();
	process.exit(1);
}
console.log(`${target}`);
console.log(`the house walls occupy x ${walls.x0.toFixed(2)}..${walls.x1.toFixed(2)}, z ${walls.z0.toFixed(2)}..${walls.z1.toFixed(2)} (${walls.count} meshes)`);

// Stand three metres off a face of the house and face into it, on a side with open ground. Three metres because a
// stalled frame is worth about that much walking: enough to land a visitor inside the footprint if the frame is
// spent in one stride, and not enough to walk them there honestly. Which face has open ground is not guessed at —
// each candidate is tried with a short step first, and a stand that will not walk toward the house is thrown away
// rather than counted as a pass.
const GAP = 3;
const mid = (walls.z0 + walls.z1) / 2;
const candidates = [
	{ name: "west of the house", x: walls.x0 - GAP, z: mid, yaw: Math.PI / 2 },
	{ name: "east of the house", x: walls.x1 + GAP, z: mid, yaw: -Math.PI / 2 },
];
await watchDeltas();
let start = null;
for (const tryStand of candidates) {
	const spot = await page.evaluate(([x, z]) => {
		const footing = window.__villa.footing || window.__villa.ground;
		const at = footing.nearestFree ? footing.nearestFree(x, z) : { x, z };
		return { x: +at.x.toFixed(2), z: +at.z.toFixed(2) };
	}, [tryStand.x, tryStand.z]);
	await place(spot.x, spot.z, tryStand.yaw);
	await page.keyboard.down("KeyW");
	await new Promise((resolve) => setTimeout(resolve, 700));
	await page.keyboard.up("KeyW");
	await new Promise((resolve) => setTimeout(resolve, 400));
	const moved = await position();
	const stepped = Math.hypot(moved.x - spot.x, moved.z - spot.z);
	const nearer = Math.abs(moved.x - walls.x0) < Math.abs(spot.x - walls.x0)
		|| Math.abs(moved.x - walls.x1) < Math.abs(spot.x - walls.x1);
	console.log(`stand ${tryStand.name} at ${spot.x}, ${spot.z}: a short step moved the visitor ${stepped.toFixed(2)} m${nearer ? " toward the house" : " and not toward the house"}`);
	if (stepped >= 0.4 && nearer) {
		start = { x: spot.x, z: spot.z, yaw: tryStand.yaw, name: tryStand.name };
		break;
	}
}
if (!start) {
	problems.push("no stand could walk toward the house, so this run could not test a stalled frame against a wall");
	await browser.close();
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
await place(start.x, start.z, start.yaw);
await page.keyboard.down("KeyW");
await new Promise((resolve) => setTimeout(resolve, 200));
const before = await position();
await stall(STALL_MS);
await new Promise((resolve) => setTimeout(resolve, 300));
await page.keyboard.up("KeyW");
const after = await position();

const travelled = Math.hypot(after.x - before.x, after.z - before.z);
const delta = await biggestFrame();

// Did the path cross the house? Not "did they finish inside": a frame long enough carries a visitor clean
// through a building and out the other side, which is what the copy with the fault did — it ended at -3.34,
// past the north face. Sample the line walked at a quarter metre and ask the footprint about each point.
const crossed = (() => {
	const steps = Math.max(1, Math.ceil(travelled / 0.25));
	for (let i = 0; i <= steps; i++) {
		const t = i / steps;
		const x = before.x + (after.x - before.x) * t;
		const z = before.z + (after.z - before.z) * t;
		if (x > walls.x0 && x < walls.x1 && z > walls.z0 && z < walls.z1) return { x, z };
	}
	return null;
})();

console.log(`stood ${start.name} at ${before.x.toFixed(2)}, ${before.z.toFixed(2)}; held W and held the page still for ${STALL_MS / 1000} seconds`);
console.log(`ended at ${after.x.toFixed(2)}, ${after.z.toFixed(2)} — ${travelled.toFixed(2)} m covered, on a frame the walk was told was ${delta.toFixed(2)} s long`);
if (crossed) problems.push(`the visitor was carried across the house walls at ${crossed.x.toFixed(2)}, ${crossed.z.toFixed(2)}: a stalled frame walked them through the building`);
if (travelled > REACH_LIMIT) problems.push(`one frame carried the visitor ${travelled.toFixed(2)} m, past what ${REACH_LIMIT} m allows`);

await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("a stalled frame neither teleports a visitor nor walks them through the house.");
