// stands — is every standing camera in the standing set somewhere it can see anything?
//
//   node tools/stands.js                 the Villa in this folder
//   node tools/stands.js <base-url>      any other copy of it
//
// `tools/cameras.txt` is the list both `tools/photos.sh` and `tools/views.sh` draw from, and the standing set is what
// every picture comparison this Villa makes is built on. A camera in that file can go stale in quiet ways: its place
// can end up under the ground after the ground moves, inside the pool after the pool grows, inside a wall after a
// wall is moved, or on top of another camera so two entries photograph one view. None of those makes a bad picture —
// they make a picture that looks plausible and proves nothing, and the comparison next month will be comparing
// nonsense with itself.
//
// So this asks the live Villa, for every camera: is the eye above the floor it stands on, is that floor one the walk
// would hold, is the sight aimed anywhere but straight up or straight down, and is another camera already standing
// here looking the same way. Cameras marked `down=1` are judged against the Museum's floor rather than the lawn, and
// two cameras on one spot are only a doubling when they are aimed the same way: `skyline` and `moonsky` stand where
// `westlawn` and `lampwalk` stand and look up at the sky instead of along the garden, which is two views and not one.

import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const here = dirname(fileURLToPath(import.meta.url));
const base = process.argv[2] || "http://localhost:8090/villa";
const MAX_PITCH = 1.4; // straight up at the sky or straight down at the paving is not a view of the Villa
const NEAR = 0.35; // metres: two cameras closer than this, aimed the same way, are one camera doing two jobs
const SAME_SIGHT = 0.12; // radians of pitch apart, and it is a different view
const EYE_MIN = 0.35; // an eye below this above its floor is lying in the grass, in the water, or buried
const EYE_MAX = 2.6; // and more than this is floating

const cams = [];
for (const line of readFileSync(join(here, "cameras.txt"), "utf8").split("\n")) {
	const t = line.trim();
	if (!t || t.startsWith("#")) continue;
	const parts = t.split(/[\s,]+/);
	if (parts.length < 5) continue;
	const [name, x, y, z, yaw] = [parts[0], parts[1], parts[2], parts[3], parts[4]];
	const pitch = parts[5] === undefined || parts[5] === "-" ? 0 : Number(parts[5]);
	cams.push({
		name,
		x: Number(x),
		y: Number(y),
		z: Number(z),
		yaw: Number(yaw),
		pitch,
		down: /\bdown=1\b/.test(line),
	});
}

const problems = [];
if (!cams.length) {
	console.log("no cameras could be read out of tools/cameras.txt");
	process.exit(1);
}
const names = new Map();
for (const c of cams) names.set(c.name, (names.get(c.name) || 0) + 1);
for (const [name, n] of names) if (n > 1) problems.push(`${name} appears ${n} times in tools/cameras.txt`);

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });

// Garden floors from the garden, and the Museum's own floor from a page that has gone down, because `footing` above
// ground answers about the lawn even where the hall is underneath it.
const ask = async (url, list) => {
	const page = await browser.newPage();
	await page.setViewportSize({ width: 320, height: 200 });
	await page.goto(url, { waitUntil: "load", timeout: 180000 });
	await page.waitForFunction(() => window.__villa && window.__villa.scene, null, { timeout: 180000 });
	await new Promise((resolve) => setTimeout(resolve, 4000));
	const out = await page.evaluate((cams) => {
		const villa = window.__villa;
		const footing = villa.footing || villa.ground;
		return cams.map(([x, z]) => ({ floor: +footing.heightAt(x, z).toFixed(2), holds: footing.free(x, z) }));
	}, list);
	await page.close();
	return out;
};

const up = cams.filter((c) => !c.down);
const down = cams.filter((c) => c.down);
const ground = new Map();
// Ask once per page with the whole list, which is both quicker and less flaky than a page per camera.
const upFloors = await ask(`${base}/index.html?hour=12&still=1`, up.map((c) => [c.x, c.z]));
up.forEach((c, i) => ground.set(c.name, upFloors[i]));
if (down.length) {
	const downFloors = await ask(`${base}/index.html?hour=12&still=1&down=1`, down.map((c) => [c.x, c.z]));
	down.forEach((c, i) => ground.set(c.name, downFloors[i]));
}
await browser.close();

console.log(`${base}`);
console.log(`${cams.length} cameras in tools/cameras.txt (${down.length} of them under the lawn in the Museum)`);
let clean = 0;
for (let i = 0; i < cams.length; i++) {
	const c = cams[i];
	const g = ground.get(c.name) || { floor: Number.NaN, holds: true };
	const faults = [];
	if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.z) || !Number.isFinite(c.yaw)) faults.push("not a place");
	const eye = c.y - g.floor;
	if (!Number.isFinite(eye)) faults.push("the ground there could not be read");
	else if (eye < EYE_MIN) faults.push(`the eye sits ${eye.toFixed(2)} m above the floor (${c.y} against ${g.floor}) — in the ground or in the water`);
	else if (eye > EYE_MAX) faults.push(`the eye floats ${eye.toFixed(2)} m above the floor (${c.y} against ${g.floor})`);
	if (Math.abs(c.pitch) > MAX_PITCH) faults.push(`pitch ${c.pitch} is looking at the sky or the paving rather than at the Villa`);
	for (let j = i + 1; j < cams.length; j++) {
		const o = cams[j];
		const sameWay = Math.abs(o.yaw - c.yaw) < SAME_SIGHT && Math.abs(o.pitch - c.pitch) < SAME_SIGHT;
		if (Math.hypot(o.x - c.x, o.z - c.z) < NEAR && sameWay) {
			faults.push(`${o.name} stands ${Math.hypot(o.x - c.x, o.z - c.z).toFixed(2)} m away looking the same way — one camera doing two jobs`);
		}
	}
	if (faults.length) console.log(`  ${c.name}: ${faults.join("; ")}`);
	else clean++;
}
const overWater = cams.filter((c) => !c.down && ground.get(c.name) && !ground.get(c.name).holds).length;
console.log(`${clean} of ${cams.length} cameras stand where they can see something${overWater ? `, ${overWater} of them hang over water or a flower bed, which a camera may do and a visitor may not` : ""}`);

if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
if (clean !== cams.length) process.exit(1);
console.log("every standing camera has a place to stand and a thing to look at.");
process.exit(0);
