// mouselook — does the sight answer the mouse, and does it stop where it should?
//
//   node tools/mouselook.js              the walk in this folder
//   node tools/mouselook.js <url>        a copy of it elsewhere
//
// Turning the sight is the second thing a visitor learns, after walking. The Villa takes it two ways: a click locks
// the pointer and `movementX` turns the sight, and where a lock is refused — another tab has it, the browser says no,
// the page is in a frame — dragging with the button down does the same job off the raw coordinates. `src/main.js`
// goes out of its way to keep both working, and nothing had ever proved either of them.
//
// So, in a real browser:
//
//   A DRAG TURNS THE SIGHT     drag to the right and the yaw has to move a real amount in the right direction, and
//                              a drag back has to bring it home. A sign error here is a sight that fights the hand,
//                              which is the kind of thing that gets reported as "the mouse is backwards".
//   IT DOES NOT GO OVER THE TOP  drag up until it will not go further, and the pitch has to stop at its own limit.
//                              A sight that passes the zenith flips the whole garden upside down, and a visitor who
//                              loses the horizon has to stop and reload.
//   THE LOCK AND THE KEY       a click asks for the lock and the sight turns off the deltas; and when the lock is
//                              given up — Escape is the browser's own to honour, so this asks by giving it up — the
//                              drag answers again. Escape cannot be pressed from here and that is said, not guessed.
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const url = process.argv[2] || "http://localhost:8090/villa/index.html?hour=17.5&still=1" // pinned: the slide of the picture is what the turn is read from, so nothing may move on its own;
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const page = await browser.newPage({ viewport: { width: 900, height: 560 } });
const problems = [];
const notes = [];
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 140)));

await page.goto(url, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => !!window.__villa?.camera, null, { timeout: 120000 });

const readCamera = () => page.evaluate(() => {
	const cam = window.__villa && window.__villa.camera;
	return cam ? { yaw: cam.rotation.y, pitch: cam.rotation.x, locked: document.pointerLockElement === document.getElementById("view") } : null;
});

const start = await readCamera();
if (!start) {
	console.log("the Villa did not stand up: window.__villa.camera is not there");
	await browser.close();
	process.exit(1);
}
const cx = 450, cy = 280;

// A drag with the button down, which is the path that works with no lock at all.
const drag = async (dx, dy) => {
	await page.mouse.move(cx, cy);
	await page.mouse.down();
	for (let i = 1; i <= 6; i++) {
		await page.mouse.move(cx + (dx * i) / 6, cy + (dy * i) / 6);
		await new Promise((r) => setTimeout(r, 90));
	}
	await page.mouse.up();
	await new Promise((r) => setTimeout(r, 400));
};

const beforeRight = await readCamera();
// Which way is right, before anything has turned? Not from a sign in the source, which is easy to read backwards,
// and not from the picture either — a turn is a perspective warp, and sliding one frame's column means against the
// other found no answer at all. The camera is asked: it knows its own right hand. A turn to the right leaves the
// new sight pointing partly along the direction the old one called right.
const rightBefore = await page.evaluate(() => {
	const right = window.__villa.camera.getDirection(BABYLON.Vector3.Right());
	return [right.x, right.y, right.z];
});
await drag(240, 0);
const afterRight = await readCamera();
const turned = afterRight.yaw - beforeRight.yaw;
const wrapped = Math.atan2(Math.sin(turned), Math.cos(turned));
console.log(`a drag of 240 px to the right moved the sight ${wrapped.toFixed(3)} rad`);
if (Math.abs(wrapped) < 0.05) problems.push("a drag of 240 px across the picture did not turn the sight at all");
if (Math.abs(wrapped) > 2.5) problems.push(`a drag of 240 px turned the sight ${wrapped.toFixed(2)} rad, which is a swipe across the whole garden`);

// Which way is right was asked of the camera before the drag; here is where the sight points after it.
const nowForward = await page.evaluate(() => {
	const v = window.__villa.camera.getDirection(BABYLON.Vector3.Forward());
	return [v.x, v.y, v.z];
});
const alongRight = rightBefore[0] * nowForward[0] + rightBefore[1] * nowForward[1] + rightBefore[2] * nowForward[2];
console.log(`and the new sight points ${alongRight.toFixed(2)} along where the old one called right — a right turn is a positive number here`);
if (Math.abs(alongRight) < 0.02) notes.push("the turn was too small to tell which way it went");
else if (alongRight < 0) problems.push("dragging right turned the sight left — the mouse is fighting the hand");

await drag(-240, 0);
const home = await readCamera();
const back = Math.atan2(Math.sin(home.yaw - beforeRight.yaw), Math.cos(home.yaw - beforeRight.yaw));
console.log(`and the drag back came within ${Math.abs(back).toFixed(3)} rad of where it started`);
if (Math.abs(back) > 0.12) problems.push(`the sight did not come back where it was: ${back.toFixed(3)} rad out after an equal drag back`);

// Up, until it stops.
let pitch = 0;
for (let i = 0; i < 6; i++) {
	await drag(0, -400);
	pitch = (await readCamera()).pitch;
}
const MAXPITCH = 1.25; // what src/main.js clamps to; this asks that the clamp holds and that nothing has gone past
// the top, rather than trusting the number in the source
const flips = pitch > MAXPITCH + 0.02 || pitch < -MAXPITCH - 0.02;
console.log(`dragged up ${"6 × 400 px"} and the pitch settled at ${pitch.toFixed(2)} rad (the clamp is ${MAXPITCH})`);
if (flips) problems.push(`the pitch went to ${pitch.toFixed(2)} rad, past its clamp — the sight can go over the top`);
let lowest = pitch;
for (let i = 0; i < 6; i++) {
	await drag(0, 400);
	lowest = (await readCamera()).pitch;
}
console.log(`dragged down the same and it settled at ${lowest.toFixed(2)} rad`);
if (lowest > MAXPITCH + 0.02 || lowest < -MAXPITCH - 0.02) problems.push(`the pitch went to ${lowest.toFixed(2)} rad going down`);
if (Math.abs(lowest - pitch) < 0.05) notes.push("the sight did not move between the up and the down end — both may already be at their clamp");

// The lock, and the key that gives it back.
await page.mouse.click(cx, cy);
await new Promise((r) => setTimeout(r, 900));
const locked = await page.evaluate(() => document.pointerLockElement === document.getElementById("view"));
if (locked) {
	const before = await readCamera();
	// Under a lock the browser reports a delta rather than coordinates; playwright's move supplies one.
	await page.mouse.move(cx + 30, cy);
	await page.mouse.move(cx + 220, cy);
	await new Promise((r) => setTimeout(r, 500));
	const after = await readCamera();
	const turnedLocked = Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw));
	console.log(`with the pointer locked, a move of 190 px turned the sight ${turnedLocked.toFixed(3)} rad`);
	if (Math.abs(turnedLocked) < 0.02) problems.push("the pointer was locked and the sight still would not turn");
	// Escape is the browser's own to answer, and a synthetic key does not always reach that part of it; what can be
	// weighed is that when the lock goes — however it goes — the Villa lets go of the drag and answers the mouse
	// again from raw coordinates, which is the thing a visitor feels.
	await page.evaluate(() => document.exitPointerLock());
	await new Promise((r) => setTimeout(r, 700));
	const still = await page.evaluate(() => document.pointerLockElement === document.getElementById("view"));
	if (still) problems.push("the lock was not given up when it was asked for");
	const afterRelease = await readCamera();
	await drag(160, 0);
	const released = await readCamera();
	const backDrag = Math.atan2(Math.sin(released.yaw - afterRelease.yaw), Math.cos(released.yaw - afterRelease.yaw));
	console.log(`after the lock was given up, a drag of 160 px turned the sight ${backDrag.toFixed(3)} rad again`);
	if (Math.abs(backDrag) < 0.03) problems.push("once the lock was given up the mouse no longer turned the sight");
	notes.push("Escape is the browser's own to honour and a synthetic key may not reach it; the lock being given up and the drag working again is what is weighed here");
} else {
	notes.push("this browser refused the pointer lock here — the drag path above is what was weighed, which is the path a refused lock leaves");
}

if (errors.length) problems.push(`the page threw: ${errors.join(" | ")}`);
if (notes.length) console.log("noted, not faults:\n  " + notes.join("\n  "));
await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("the sight answers a drag, stops at its own limits, and gives the pointer back when asked.");
process.exit(0);
