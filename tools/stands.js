// stands — is every standing camera in the standing set somewhere it can see anything?
//
//   node tools/stands.js                 the Villa in this folder
//   node tools/stands.js <base-url>      any other copy of it
//
// `tools/cameras.txt` is the list both `tools/photos.sh` and `tools/views.sh` draw from, and the standing set is what
// every picture comparison this Villa makes is built on. A camera in that file can go stale in quiet ways: its place
// can end up under the ground after the ground moves, inside the pool after the pool grows, behind something that
// grew into the sight, or on top of another camera so two entries photograph one view. None of those makes a bad
// picture — they make a picture that looks plausible and proves nothing, and the comparison next month will be
// comparing nonsense with itself.
//
// So, for every camera: is the eye above the floor under it, is the pitch a view rather than the sky or the paving,
// is another camera already standing here looking the same way, and — fired as a grid of rays across the whole
// frame — is something standing in front of it. The middle of the frame is only one ray: a post dead centre can be
// nothing in a wide view, and a leaf in a corner can take half the picture.
//
// Cameras marked `down=1` are judged against the Museum's own floor, read from a page that has gone down, because
// `footing` above ground answers about the lawn even where the hall is underneath it. The crowding rule is not put
// to them at all: three of them photograph a glass case that fills the frame on purpose.
//
// This is how `streamup` was found to be a banana: it stood in the water at (-19.4, 11.6) with the east-bank banana
// 3.4 m ahead, and 45% of its frame landed within arm's reach of the lens.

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
const REACH = 1.6; // metres: the arm's reach a crowding leaf has to be inside to matter
const CROWDED = 25; // per cent of the grid that may land within arm's reach before something is in the way
const COLS = 11, ROWS = 7;
const VIEW_W = 640, VIEW_H = 360;

const cams = [];
for (const line of readFileSync(join(here, "cameras.txt"), "utf8").split("\n")) {
	const t = line.trim();
	if (!t || t.startsWith("#")) continue;
	const parts = t.split(/[\s,]+/);
	if (parts.length < 5) continue;
	cams.push({
		name: parts[0],
		x: Number(parts[1]),
		y: Number(parts[2]),
		z: Number(parts[3]),
		yaw: Number(parts[4]),
		pitch: parts[5] === undefined || parts[5] === "-" ? 0 : Number(parts[5]),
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

const ask = async (url, list) => {
	const page = await browser.newPage();
	await page.setViewportSize({ width: VIEW_W, height: VIEW_H });
	await page.goto(url, { waitUntil: "load", timeout: 180000 });
	await page.waitForFunction(() => window.__villa && window.__villa.scene, null, { timeout: 180000 });
	await new Promise((resolve) => setTimeout(resolve, 4000));
	const out = await page.evaluate(([cams, W, H, COLS, ROWS, REACH]) => {
		const villa = window.__villa;
		const footing = villa.footing || villa.ground;
		const camera = villa.camera;
		const rows = [];
		for (const c of cams) {
			const place = { floor: +footing.heightAt(c.x, c.z).toFixed(2), holds: footing.free(c.x, c.z) };
			camera.position.set(c.x, c.y, c.z);
			camera.rotation.set(c.pitch, c.yaw, 0);
			camera.update();
			let near = 0, total = 0;
			const nearWhat = new Map();
			for (let r = 1; r < ROWS; r++) {
				for (let col = 1; col < COLS; col++) {
					let pick = null;
					try {
						pick = villa.scene.pick((col / COLS) * W, (r / ROWS) * H, (m) => m.isEnabled() && m.isVisible !== false);
					} catch (error) {
						continue;
					}
					total++;
					if (pick && pick.hit && pick.distance < REACH) {
						near++;
						const what = pick.pickedMesh ? pick.pickedMesh.name : "?";
						nearWhat.set(what, (nearWhat.get(what) || 0) + 1);
					}
				}
			}
			let centre = "nothing in the frame at all";
			try {
				const mid = villa.scene.pick(W / 2, H / 2, (m) => m.isEnabled() && m.isVisible !== false);
				if (mid && mid.hit) centre = `${mid.distance.toFixed(1)} m ${mid.pickedMesh ? mid.pickedMesh.name : "?"}`;
			} catch (error) {
				centre = `the pick threw: ${error.message.slice(0, 40)}`;
			}
			const worst = [...nearWhat.entries()].sort((a, c) => c[1] - a[1])[0];
			rows.push({
				floor: place.floor,
				holds: place.holds,
				blocked: Math.round((100 * near) / Math.max(1, total)),
				blocker: worst ? worst[0] : "-",
				centre,
			});
		}
		return rows;
	}, [list.map((c) => [c.name, c.x, c.y, c.z, c.yaw, c.pitch]).length ? list : [], VIEW_W, VIEW_H, COLS, ROWS, REACH]);
	await page.close();
	return out;
};

const up = cams.filter((c) => !c.down);
const down = cams.filter((c) => c.down);
const measured = new Map();
// One page per group, and the whole group asked in one pass: quicker and less flaky than a page per camera.
up.forEach((c, i) => measured.set(c.name, null));
const upRows = await ask(`${base}/index.html?hour=12&still=1`, up);
up.forEach((c, i) => measured.set(c.name, upRows[i]));
if (down.length) {
	const downRows = await ask(`${base}/index.html?hour=12&still=1&down=1`, down);
	down.forEach((c, i) => measured.set(c.name, downRows[i]));
}
await browser.close();

console.log(`${base}`);
console.log(`${cams.length} cameras in tools/cameras.txt (${down.length} of them under the lawn in the Museum)`);
let clean = 0;
for (let i = 0; i < cams.length; i++) {
	const c = cams[i];
	const m = measured.get(c.name) || {};
	const eye = c.y - (m.floor ?? Number.NaN);
	const faults = [];
	if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.z) || !Number.isFinite(c.yaw)) faults.push("not a place");
	if (!Number.isFinite(eye)) faults.push("the ground there could not be read");
	else if (eye < EYE_MIN) faults.push(`the eye sits ${eye.toFixed(2)} m above the floor (${c.y} against ${m.floor}) — in the ground or in the water`);
	else if (eye > EYE_MAX) faults.push(`the eye floats ${eye.toFixed(2)} m above the floor (${c.y} against ${m.floor})`);
	if (Math.abs(c.pitch) > MAX_PITCH) faults.push(`pitch ${c.pitch} is looking at the sky or the paving rather than at the Villa`);
	// The garden cameras photograph the garden, so anything within arm's reach of the lens that takes a quarter of
	// the frame is in the way. The Museum cases are exempt: they are the subject, and close.
	if (!c.down && (m.blocked ?? 0) > CROWDED) faults.push(`${m.blocked}% of the frame lands within ${REACH} m of the lens, chiefly ${m.blocker}`);
	for (let j = i + 1; j < cams.length; j++) {
		const o = cams[j];
		const sameWay = Math.abs(o.yaw - c.yaw) < SAME_SIGHT && Math.abs(o.pitch - c.pitch) < SAME_SIGHT;
		if (Math.hypot(o.x - c.x, o.z - c.z) < NEAR && sameWay) {
			faults.push(`${o.name} stands ${Math.hypot(o.x - c.x, o.z - c.z).toFixed(2)} m away looking the same way — one camera doing two jobs`);
		}
	}
	if (faults.length) console.log(`  ${c.name}: ${faults.join("; ")}`);
	else clean++;
	console.log(`  ${c.name.padEnd(14)} centre ${m.centre}${!c.down ? `, ${m.blocked}% within ${REACH} m` : ""}`);
}
const overWater = cams.filter((c) => !c.down && measured.get(c.name) && !measured.get(c.name).holds).length;
console.log(`${clean} of ${cams.length} cameras stand where they can see something${overWater ? `, ${overWater} of them hang over water or a flower bed, which a camera may do and a visitor may not` : ""}`);

if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
if (clean !== cams.length) process.exit(1);
console.log("every standing camera has a place to stand and a thing to look at.");
process.exit(0);
