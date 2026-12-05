// roam — can a visitor walk from where they start to everywhere the garden offers?
//
//   node tools/roam.js                 the Villa in this folder
//   node tools/roam.js <base-url>      any other copy of it
//
// `stuck.js` asks whether a visitor can get out of a place that has closed on them, and `lockedout.js` asks whether
// they can get into a room that is sealed. Neither asks the middle question, which is the one a visitor notices over
// ten minutes: can I get *to* things. A hedge that grew across a path, a ring of pots set down around the pond, a
// border moved to shut the corner by the stream — none of those throws an error and none of them shows in a picture,
// because the camera floats and photographs the place regardless of whether anyone can stand there.
//
// So: ask the floor on a grid at the walk's own stride, then flood outward from where the visitor actually starts,
// only letting a step cut a corner when both sides of the corner are free (which is how the walk's steps work).
// Then two questions.
//
//   THE CAMERAS   every garden camera in tools/cameras.txt photographs a place. If no walked ground comes within
//                 3 m of it, the view it offers is a view nobody can stand in, and the camera is doing what a drone
//                 does rather than what a gardener can do.
//   THE POCKETS   standable ground the flood never arrives at. Most of it is accounted for and this says which:
//                 outside the hedge, the sealed house, and slivers under two square metres wedged against a wall.
//                 Anything else that size is a piece of the garden that has grown shut.
//
// Measured on the Villa today: 40,022 standable cells, 28,035 of them walked to, and the unreachable remainder is
// 619 m2 of jungle north of the hedge, 368 m2 south of it, the 90.5 m2 of the locked house, and three slivers of
// 0.8, 0.5 and 0.1 m2 behind the villa walls. The farthest camera from walked ground is `room` at 2.5 m, which is
// inside that locked house and meant to be there.

import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const here = dirname(fileURLToPath(import.meta.url));
const base = process.argv[2] || "http://localhost:8090/villa";
const STEP = 0.3; // the walk's own stride, so the grid is no finer than the thing it is testing
const SPAN = 32; // metres each way from the middle: past the hedge on every side
const CAM_NEAR = 3; // metres: how close walked ground has to come to a camera's place
const POCKET = 2; // square metres: the size of garden worth calling a pocket

const cams = [];
for (const line of readFileSync(join(here, "cameras.txt"), "utf8").split("\n")) {
	const t = line.trim();
	if (!t || t.startsWith("#")) continue;
	const parts = t.split(/[\s,]+/);
	if (parts.length < 5) continue;
	if (/\bdown=1\b/.test(line)) continue; // Museum cameras are the Museum's own floor, and roam.js is the garden
	cams.push({ name: parts[0], x: Number(parts[1]), z: Number(parts[3]) });
}

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
await page.goto(`${base}/index.html?still=1`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.footing, null, { timeout: 180000 });
await new Promise((resolve) => setTimeout(resolve, 6000));

const out = await page.evaluate(([cams, STEP, SPAN, POCKET]) => {
	const villa = window.__villa;
	const ground = villa.ground; // the garden's own floor: roam.js never goes downstairs
	const start = { x: villa.camera.position.x, z: villa.camera.position.z };
	const cols = Math.ceil((2 * SPAN) / STEP) + 1;
	const at = (i, j) => ({ x: -SPAN + i * STEP, z: -SPAN + j * STEP });

	const standable = new Uint8Array(cols * cols);
	let standCount = 0;
	for (let j = 0; j < cols; j++) {
		for (let i = 0; i < cols; i++) {
			const q = at(i, j);
			if (ground.free(q.x, q.z)) {
				standable[j * cols + i] = 1;
				standCount++;
			}
		}
	}

	const reached = new Uint8Array(cols * cols);
	const si = Math.round((start.x + SPAN) / STEP);
	const sj = Math.round((start.z + SPAN) / STEP);
	const queue = [];
	if (standable[sj * cols + si]) {
		reached[sj * cols + si] = 1;
		queue.push(sj * cols + si);
	}
	const free = (i, j) => i >= 0 && j >= 0 && i < cols && j < cols && standable[j * cols + i];
	for (let head = 0; head < queue.length; head++) {
		const cell = queue[head];
		const ci = cell % cols;
		const cj = (cell - ci) / cols;
		for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
			// A diagonal step is only let through when both sides are free too, which is what a step of the walk's
			// length can do: nobody squeezes a body of two thirds of a metre through a corner point.
			if (di && dj && !(free(ci + di, cj) && free(ci, cj + dj))) continue;
			const ni = ci + di, nj = cj + dj;
			if (!free(ni, nj)) continue;
			const k = nj * cols + ni;
			if (!reached[k]) {
				reached[k] = 1;
				queue.push(k);
			}
		}
	}
	let reachedCount = 0;
	for (const r of reached) reachedCount += r;

	// The locked house, read from the scene rather than remembered, so a pocket inside it can be accounted for.
	let room = null;
	for (const m of villa.scene.meshes) {
		if (!/interiorFloor/i.test(m.name) || !m.isEnabled()) continue;
		m.computeWorldMatrix(true);
		const bb = m.getBoundingInfo().boundingBox;
		room = { x0: bb.minimumWorld.x, x1: bb.maximumWorld.x, z0: bb.minimumWorld.z, z1: bb.maximumWorld.z };
		break;
	}

	const seen = new Uint8Array(cols * cols);
	const pockets = [];
	for (let j = 0; j < cols; j++) {
		for (let i = 0; i < cols; i++) {
			const k = j * cols + i;
			if (!standable[k] || reached[k] || seen[k]) continue;
			const stack = [k];
			seen[k] = 1;
			let n = 0, sx = 0, sz = 0, touchesEdge = false, nearest = Infinity;
			while (stack.length) {
				const cell = stack.pop();
				const ci = cell % cols;
				const cj = (cell - ci) / cols;
				const q = at(ci, cj);
				n++;
				sx += q.x;
				sz += q.z;
				if (ci === 0 || cj === 0 || ci === cols - 1 || cj === cols - 1) touchesEdge = true;
				nearest = Math.min(nearest, Math.hypot(q.x - start.x, q.z - start.z));
				for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
					if (free(ci + di, cj + dj) && !reached[(cj + dj) * cols + (ci + di)] && !seen[(cj + dj) * cols + (ci + di)]) {
						seen[(cj + dj) * cols + (ci + di)] = 1;
						stack.push((cj + dj) * cols + (ci + di));
					}
				}
			}
			const cx = sx / n, cz = sz / n;
			const inRoom = room ? cx > room.x0 && cx < room.x1 && cz > room.z0 && cz < room.z1 : false;
			pockets.push({
				cells: n,
				sqm: +(n * STEP * STEP).toFixed(1),
				x: +cx.toFixed(1),
				z: +cz.toFixed(1),
				fromStart: +nearest.toFixed(1),
				why: touchesEdge ? "outside the hedge, past the edge of the ask" : inRoom ? "the locked house" : n * STEP * STEP < POCKET ? "a sliver against a wall" : "UNEXPLAINED",
			});
		}
	}
	pockets.sort((a, c) => c.cells - a.cells);

	const camRows = cams.map((c) => {
		let best = Infinity;
		let stands = false;
		for (let j = 0; j < cols; j++) {
			for (let i = 0; i < cols; i++) {
				const q = at(i, j);
				const d = Math.hypot(q.x - c.x, q.z - c.z);
				if (d <= STEP) stands = stands || standable[j * cols + i] === 1;
				if (reached[j * cols + i]) best = Math.min(best, d);
			}
		}
		return { name: c.name, stands, near: best === Infinity ? null : +best.toFixed(1) };
	});
	camRows.sort((a, c) => (c.near ?? 999) - (a.near ?? 999));

	return {
		start: { x: +start.x.toFixed(2), z: +start.z.toFixed(2) },
		grid: `${cols}x${cols}`,
		standCount,
		reachedCount,
		pockets,
		camRows,
		room,
	};
}, [cams, STEP, SPAN, POCKET]);
await browser.close();

const problems = [];
if (errors.length) problems.push(`the page threw: ${errors.join(" | ")}`);
console.log(`${base}`);
console.log(`a visitor starts at (${out.start.x}, ${out.start.z})`);
console.log(`${out.standCount} places the garden will hold on a ${STEP} m grid, and ${out.reachedCount} of them can be walked to from there`);

const unexplained = out.pockets.filter((p) => p.why === "UNEXPLAINED");
for (const p of out.pockets) console.log(`  a pocket of ${String(p.sqm).padStart(6)} m2 centred (${p.x}, ${p.z}), ${String(p.fromStart).padStart(5)} m from the start — ${p.why}`);
for (const p of unexplained) problems.push(`${p.sqm} m2 of garden at (${p.x}, ${p.z}) can be stood on but not walked to, and nothing about the garden accounts for it`);

const far = out.camRows.filter((c) => (c.near ?? 999) > CAM_NEAR);
console.log(`the camera farthest from walked ground is ${out.camRows[0].name} at ${out.camRows[0].near} m`);
for (const c of far) problems.push(`${c.name} photographs a place with no walked ground within ${CAM_NEAR} m — the nearest is ${c.near} m off`);

if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log(`every garden camera has ground a visitor can stand within ${CAM_NEAR} m of, and no piece of the garden has grown shut.`);
process.exit(0);
