// lockedout — the villa's room stays a room you look at, not a room you walk into
//
//   node tools/lockedout.js                 the Villa in this folder
//   node tools/lockedout.js <base-url>      any other copy of it, which is how it was proved
//
// `src/interior.js` carries a claim that other work leans on: none of the room's furniture is given a block to walk
// against — not the sofa, not the table, not the pot in the west corner at (-5.4, -10.4) — because "a visitor cannot
// get into this room (the glass, the piers and the walls are walked against)". Whoever later cuts a door, or lays a
// floor that reaches past the walls, or turns a wall into scenery, breaks that claim and quietly makes every one of
// those things something a visitor walks through.
//
// The claim is about the walk, so it is tested with the walk's own rule: a grid is laid over the ground the house
// stands on, at the walk's stride of 0.3 m, and a cell is stood on only where `footing.free` says so. The flood of
// standable cells starts outside the house and is asked whether it can reach the room's own floor. This is what a
// walking visitor is actually doing, cell by cell, and it is what the first version of this check did by pressing W
// from eight bearings — which worked, but two of those eight bearings came to nothing because the visitor was
// standing on a narrow coping with water in front of them and slid nowhere, and a bearing that never moves is not a
// pass. The grid sees the whole ground at once and cannot be caught out like that.
//
// Measured on the Villa as it stands: 1,900 cells outside are standable and none of the 900 inside them is reached.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const base = process.argv[2] || "http://localhost:8090/villa";
const STRIDE = 0.3; // the walk's own stride, so the flood cannot slip through a gap the visitor could not use
const SPAN = 9; // metres of ground beyond the house to look over, in every direction

const flags = [
	"--no-sandbox",
	"--disable-dev-shm-usage",
	"--use-angle=vulkan",
	"--enable-features=Vulkan",
	"--ignore-gpu-blocklist",
	"--hide-scrollbars",
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: [...flags, "--window-size=320x200"] });
const page = await browser.newPage();
await (await page.context().newCDPSession(page)).send("Network.setCacheDisabled", { cacheDisabled: true });
await page.setViewportSize({ width: 320, height: 200 });
const problems = [];
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

await page.goto(`${base}/index.html?hour=12`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.scene, null, { timeout: 180000 });
await new Promise((resolve) => setTimeout(resolve, 4000));

const result = await page.evaluate(([stride, span]) => {
	const villa = window.__villa;
	const footing = villa.footing || villa.ground;
	if (!footing || !footing.free) return { error: "no footing to ask" };
	const floor = villa.scene.meshes.find((m) => /interiorFloor/i.test(m.name));
	if (!floor) return { error: "no `interiorFloor` mesh in the scene, so there is no room to guard" };
	floor.computeWorldMatrix(true);
	const bb = floor.getBoundingInfo().boundingBox;
	const room = { x0: bb.minimumWorld.x, x1: bb.maximumWorld.x, z0: bb.minimumWorld.z, z1: bb.maximumWorld.z };

	const x0 = room.x0 - span, x1 = room.x1 + span;
	const z0 = room.z0 - span, z1 = room.z1 + span;
	const cols = Math.floor((x1 - x0) / stride) + 1;
	const rows = Math.floor((z1 - z0) / stride) + 1;
	const freeCell = new Uint8Array(cols * rows);
	const seen = new Uint8Array(cols * rows);
	let standable = 0;
	for (let r = 0; r < rows; r++) {
		for (let c = 0; c < cols; c++) {
			if (footing.free(x0 + c * stride, z0 + r * stride)) {
				freeCell[r * cols + c] = 1;
				standable++;
			}
		}
	}

	// The flood starts on the outer ring of the grid — ground well away from the house — and spreads by one stride.
	const queue = [];
	const push = (i) => {
		if (!freeCell[i] || seen[i]) return;
		seen[i] = 1;
		queue.push(i);
	};
	for (let c = 0; c < cols; c++) {
		push(c);
		push((rows - 1) * cols + c);
	}
	for (let r = 0; r < rows; r++) {
		push(r * cols);
		push(r * cols + cols - 1);
	}
	let reached = 0;
	const insideRoom = [];
	for (let head = 0; head < queue.length; head++) {
		const i = queue[head];
		const c = i % cols, r = (i - c) / cols;
		const x = x0 + c * stride, z = z0 + r * stride;
		if (x > room.x0 && x < room.x1 && z > room.z0 && z < room.z1) {
			reached++;
			if (insideRoom.length < 6) insideRoom.push([+x.toFixed(1), +z.toFixed(1)]);
		}
		if (c > 0) push(i - 1);
		if (c < cols - 1) push(i + 1);
		if (r > 0) push(i - cols);
		if (r < rows - 1) push(i + cols);
	}
	return {
		room,
		cols,
		rows,
		standable,
		from: queue.length,
		reached,
		insideRoom,
	};
}, [STRIDE, SPAN]);

await browser.close();

if (result.error) {
	console.log(result.error);
	process.exit(1);
}
console.log(base);
console.log(`the room's own floor: x ${result.room.x0.toFixed(1)}..${result.room.x1.toFixed(1)}, z ${result.room.z0.toFixed(1)}..${result.room.z1.toFixed(1)}`);
console.log(`a grid of ${result.cols}x${result.rows} at ${STRIDE} m: ${result.standable} cells will hold a visitor, ${result.from} of them on the outer ring where the flood starts`);
console.log(`cells inside the house the flood reached: ${result.reached}${result.insideRoom.length ? ` — first at ${result.insideRoom.map((p) => p.join(", ")).join(" / ")}` : ""}`);
if (problems.length) problems.unshift("the Villa threw while this was measured");
if (result.reached > 0) {
	problems.push(`${result.reached} cells inside the house can be walked to from outside: the room can be entered, and none of its furniture is blocked against a visitor`);
}
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("the room cannot be walked into from outside, which is what the room's unblocked furniture depends on.");
process.exit(0);
