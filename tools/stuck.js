// Asks whether a visitor can ever be left somewhere they cannot walk out of, and walks out of them for real.
//
//   node tools/stuck.js                      -> the Villa in this folder, up to twelve places tried
//   node tools/stuck.js <url> [places]       -> any other copy of the Villa, which is how it was proved
//
// The fault this was written for. The walk asks the ground whether a person may stand where a step would END, one
// step at a time. Inside a keep-off rectangle every one of those places is inside the same rectangle, so no step
// toward its edge is ever allowed: a visitor standing in one is held, however long W is pressed. Flying is what puts
// them there, because on the wing the walk lets go of every keep-off rectangle on purpose. Measured before the fix at
// (-19.4, 11.6), 0.00 m north, south, east and west, with the nearest standable ground 1.5 m away.
//
// A place counts only when it is ENCLOSED — every direction within an arm's reach refused. That matters, because
// `free` pads a wall by half the width of whoever asks, so anyone leaning on a wall is standing in refused ground and
// is not stuck: they can always turn. The first draft of this tool held W facing north and never turned, and so
// reported twelve places down in the Museum that were never trapped. A visitor can turn; only a closed circle is a
// trap.
//
// It is a behaviour check and not a reading of the code: the visitor is put there, flight is turned off, W is held,
// and the question asked is whether they ended up somewhere the floor will hold them. That is why it can be pointed at
// an old release — `node tools/stuck.js http://localhost:8090/villa/releases/v0.187.1/index.html` fails on the copy
// that has no way out, which is what makes it worth trusting on this one.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const target = process.argv[2] || "http://localhost:8090/villa/index.html";
const wanted = Number(process.argv[3] || 12);
// How far a step may reach before a place stops counting as enclosed. A little over half a metre: nearer than the
// width of a person, so a gap you could not stand in does not count as a way out.
const REACH = 0.42;
const STEP = 2;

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
// No cache: an old build of the Villa in the cache would be measured instead of this one.
await (await page.context().newCDPSession(page)).send("Network.setCacheDisabled", { cacheDisabled: true });
await page.setViewportSize({ width: 480, height: 300 });

const problems = [];
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Where the walk asks its questions. `footing` is the one the walk is given and it answers for the garden or the
// Museum according to where the visitor stands; `ground` is the garden's alone. An old copy has only the latter.
const floorOf = () => page.evaluate(() => (window.__villa.footing || window.__villa.ground) ? "ok" : "missing");

await page.goto(`${target}${target.includes("?") ? "&" : "?"}quiet=1`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.scene, null, { timeout: 180000 });
await wait(4000);

if ((await floorOf()) === "missing") {
	console.log("this copy of the Villa does not expose its ground, so there is nothing to ask here.");
	await browser.close();
	process.exit(1);
}

const state = () => page.evaluate(() => {
	const villa = window.__villa;
	const floor = villa.footing || villa.ground;
	const position = villa.camera.position;
	return { x: position.x, z: position.z, free: floor.free(position.x, position.z), flying: villa.walk.flying() };
});

const hold = async (code, ms) => {
	await page.keyboard.down(code);
	await wait(ms);
	await page.keyboard.up(code);
};

// Flight is toggled with space, and a tap shorter than a frame is missed at the four to thirteen frames per second
// this sandbox draws at, so space is held and the answer polled rather than tapped.
const setFlight = async (want) => {
	for (let attempt = 0; attempt < 14; attempt++) {
		if ((await state()).flying === want) return true;
		await hold("Space", 400);
		await wait(400);
	}
	return (await state()).flying === want;
};

// Every place on a two-metre grid that the floor refuses AND closes on all sides.
const enclosed = await page.evaluate((reach) => {
	const villa = window.__villa;
	const floor = villa.footing || villa.ground;
	const found = [];
	for (let x = -26; x <= 26; x += 2) {
		for (let z = -26; z <= 26; z += 2) {
			if (floor.free(x, z)) continue;
			let open = false;
			for (let i = 0; i < 8; i++) {
				const angle = (i * Math.PI) / 4;
				if (floor.free(x + Math.cos(angle) * reach, z + Math.sin(angle) * reach)) { open = true; break; }
			}
			if (!open) found.push([x, z]);
		}
	}
	return found;
}, REACH);

console.log(`${target}`);
console.log(`places the floor refuses and closes on all eight sides: ${enclosed.length}`);

if (!enclosed.length) {
	console.log("nowhere in the garden closes on a visitor, so there is nothing to walk out of.");
	await browser.close();
	process.exit(problems.length ? 1 : 0);
}

const sample = enclosed.length > wanted
	? enclosed.filter((_, index) => index % Math.ceil(enclosed.length / wanted) === 0).slice(0, wanted)
	: enclosed;

let held = 0;
for (const [x, z] of sample) {
	// Up over the place, so the visitor is above it and then comes down into it the way a flight would leave them.
	if (!(await setFlight(true))) { console.log("could not take flight; the check cannot run here."); break; }
	await page.evaluate(([x, z]) => {
		const villa = window.__villa;
		const floor = villa.footing || villa.ground;
		villa.camera.position.set(x, floor.heightAt(x, z) + 5, z);
	}, [x, z]);
	await wait(300);
	await setFlight(false);
	await wait(2500);

	await page.evaluate(() => { window.__villa.camera.rotation.set(0, Math.PI, 0); });
	await hold("KeyW", STEP * 1000 + 1500);

	const after = await state();
	const gotOut = after.free;
	if (!gotOut) held++;
	console.log(
		`${String(x).padStart(4)},${String(z).padStart(4)} -> ${after.x.toFixed(2)},${after.z.toFixed(2)}  ` +
		`moved ${Math.hypot(after.x - x, after.z - z).toFixed(2)} m  ${gotOut ? "out" : "HELD"}`,
	);
}

await browser.close();
if (problems.length) console.log("\n" + problems.join("\n"));

if (held) {
	console.log(`\n${held} of ${sample.length} places hold a visitor who cannot get out. That is the fault this tool was written for.`);
	process.exit(1);
}
console.log(`\nall ${sample.length} places let a visitor walk out.`);
process.exit(0);
