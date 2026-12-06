// drift — is the sky actually turning?
//
//   node tools/drift.js
//   node tools/drift.js --window 30     weigh it over 30 seconds instead of 20
//
// The cloud field slides round the sky, and the stars ride the same dome (`src/clouds.js`: "The stars drift with it,
// which is wrong by the degree and invisible at that size"). It is a slow turn — one revolution in about nineteen
// minutes, which is right for clouds and hopeless for a picture: two photographs a second apart differ by a fiftieth
// of a degree of sky, far under what any pixel count can see. So a sky that had stopped would pass every picture test
// in this folder. The only way to weigh it is to ask the renderer what it is applying.
//
// Two readings of the cloud dome's own `rotation.y`, a good while apart, against the wall clock. The rate comes out of
// `src/clouds.js` rather than being written down a second time here. And the second half matters as much as the first:
// `?still=1` has to hold the sky still. Without that half, a reading that never budges looks exactly like a pass —
// which is how a tool of mine once reported a healthy sky while the dome stood stock still.
//
// Proved to bite both ways. Handing the sky no world time (`clouds.step(0)` in `src/main.js`) brought "over 8.0
// seconds the sky turned 0.000 degrees a second, where the Villa means 0.324 — that is 0% of the rate". Multiplying
// the turn by twelve at its one use site brought "the sky turned 3.888 degrees a second, 12.0 times the rate in
// src/clouds.js", which is the shape of a seconds-versus-milliseconds mistake. Both restored.
//
// The unit trap is worth keeping in mind: the first version of this tool compared a `rotation.y` in radians with a
// `DRIFT` in revolutions, reported 2% of the rate about a perfectly healthy sky, and would have faulted every release
// in the folder.
import fs from "node:fs";
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const at = argv.indexOf("--window");
const WINDOW = at >= 0 ? Number(argv[at + 1]) * 1000 : 20000;

// The rate the Villa means to keep, read out of the file that keeps it.
const source = fs.readFileSync("src/clouds.js", "utf8");
const drift = /const DRIFT = ([0-9.]+);/.exec(source);
if (!drift) {
	console.log("src/clouds.js: no `const DRIFT = ...` to weigh the sky against — the tool and the file have drifted apart");
	process.exit(1);
}
const EXPECT = Number(drift[1]) * 360; // degrees a second
const MIN_SHARE = 0.5; // of that rate the sky has to keep up with, given a busy machine
const MAX_SHARE = 3; // and no more ahead of it than that: seconds read as milliseconds is the classic way to be fast

const MINUTES = (WINDOW / 1000).toFixed(0);
console.log(`the sky: ${drift[1]} of a revolution a second, which is ${EXPECT.toFixed(3)} degrees a second, weighed over ${MINUTES} seconds`);

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const problems = [];

async function reading(url, settle = 8000) {
	const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 140)));
	await page.goto(`http://localhost:8090/villa/index.html${url}`, { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, settle));
	const first = await page.evaluate(() => {
		const v = window.__villa;
		const dome = v.scene.getMeshByName("clouds");
		return { at: Date.now(), rot: dome ? dome.rotation.y : null, frames: v.engine.frameId !== undefined ? v.engine.frameId : 0 };
	});
	const t0 = Date.now();
	await new Promise((r) => setTimeout(r, WINDOW));
	const second = await page.evaluate(() => {
		const v = window.__villa;
		const dome = v.scene.getMeshByName("clouds");
		return { at: Date.now(), rot: dome ? dome.rotation.y : null, frames: v.engine.frameId !== undefined ? v.engine.frameId : 0 };
	});
	await page.close();
	const secs = (second.at - t0) / 1000;
	// `rotation.y` comes out in radians and `DRIFT` is counted in revolutions: the two have to be brought to the same
	// unit before they are compared. Forgetting that made a healthy sky read as 2% of its rate, which is how a check
	// ends up faulting every Villa that ever worked.
	const turned = (Math.abs(second.rot - first.rot) * 180) / Math.PI / secs;
	return { ...first, ...second, secs, turned, frames: second.frames - first.frames, errors };
}

const moving = await reading("?hour=20");
if (moving.errors.length) problems.push(`the page threw: ${moving.errors.join(" | ")}`);
if (moving.rot === null) {
	problems.push('there is no mesh called "clouds" to weigh — the sky dome is gone, or renamed, and this tool would be reading nothing');
} else {
	if (moving.frames < 5) problems.push(`only ${moving.frames} frames were drawn in ${moving.secs.toFixed(1)} seconds, so nothing here was really weighed`);
	const per = moving.turned;
	const share = per / EXPECT;
	if (per < EXPECT * MIN_SHARE) problems.push(`over ${moving.secs.toFixed(1)} seconds the sky turned ${per.toFixed(3)} degrees a second, where the Villa means ${EXPECT.toFixed(3)} — that is ${(share * 100).toFixed(0)}% of the rate, and a visitor would call it a painted sky`);
	else if (per > EXPECT * MAX_SHARE) problems.push(`the sky turned ${per.toFixed(3)} degrees a second, ${share.toFixed(1)} times the rate in src/clouds.js — seconds are being read as something else`);
	else console.log(`  the sky turned ${per.toFixed(3)} degrees a second, ${(share * 100).toFixed(0)}% of what src/clouds.js asks for, across ${moving.frames} frames`);
}

// And `?still=1` has to hold it. Without this half, a reading that never changes looks identical to a pass.
const held = await reading("?hour=20&still=1");
if (held.rot === null) problems.push("the still run found no cloud dome either");
else {
	const jitter = held.turned; // already in degrees a second
	if (jitter > 0.02) problems.push(`?still=1 did not hold the sky: it slid ${jitter.toFixed(3)} degrees a second anyway`);
	else console.log(`  and ?still=1 held it: ${held.turned.toFixed(4)} degrees a second of slide`);
}

await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("the sky is turning, and the switch that pins the world pins it too.");
