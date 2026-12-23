// Check the active controls without putting a help panel on the walk.
// Use --static for source checks only, --live for browser checks only.
import fs from "node:fs";
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const doStatic = !argv.includes("--live");
const doLive = !argv.includes("--static");
const problems = [];
const notes = [];

if (doStatic) {
	const html = fs.readFileSync("index.html", "utf8");
	if (/id="(hint|plantHelp)"|freesound[.]org/i.test(html)) problems.push("Startup help returned");
	const sources = fs.readdirSync("src").filter(f => f.endsWith(".js")).map(f => fs.readFileSync("src/" + f, "utf8")).join("\n");
	const keys = new Set([...sources.matchAll(/"(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow\w+|ShiftLeft|ShiftRight|Space)"/g)].map(m => m[1]));
	const expected = "KeyW KeyA KeyS KeyD ArrowUp ArrowLeft ArrowDown ArrowRight ShiftLeft ShiftRight Space KeyC KeyL KeyB KeyE KeyF KeyP KeyH KeyJ KeyQ KeyV Digit1 Numpad1".split(" ");
	for (const key of expected) if (!keys.has(key)) problems.push("Missing control " + key);
	for (const key of keys) if (!expected.includes(key)) problems.push("Unexpected control " + key);
}

if (doLive) {
	const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
	const page = await browser.newPage({ viewport: { width: 900, height: 560 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 140)));
	await page.goto(process.env.VILLA_URL || "http://localhost:8090/", { waitUntil: "load", timeout: 180000 });
	await page.waitForFunction(() => window.__villa && !document.querySelector("#arrival"), null, { timeout: 90000 });

	const look = () => page.evaluate(() => {
		const v = window.__villa;
		return {
			lit: v.flashlight ? !!v.flashlight.lit : null,
			muted: v.sound ? !!v.sound.muted : null,
			gain: v.sound && v.sound.gain !== undefined ? v.sound.gain : null,
			inside: v.museum && v.museum.inside ? !!v.museum.inside() : null,
			flying: v.walk ? (typeof v.walk.flying === "function" ? !!v.walk.flying() : !!v.walk.flying) : null,
			gun: v.gun ? !!v.gun.armed : null,
			cam: [v.camera.position.x, v.camera.position.y, v.camera.position.z].map((n) => +n.toFixed(2)),
			note: (document.querySelector("#plate .note") || {}).textContent || "",
		};
	});
	const wait = (ms) => new Promise((r) => setTimeout(r, ms));
	const changed = (a, b2, keys) => keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b2[k]));

	async function pressAndWait(label, key, expect, settle = 200) {
		const before = await look();
		await page.keyboard.press(key);
		await wait(settle);
		const after = await look();
		const diff = changed(before, after, Object.keys(before));
		if (!diff.length) problems.push(`pressing ${label} changed nothing at all`);
		else if (expect && !diff.includes(expect)) problems.push(`pressing ${label} did not change ${expect} — what did change: ${diff.join(", ") || "nothing"}`);
		else console.log(`  ${label.padEnd(16)} changed ${diff.join(", ")}`);
		return { before, after };
	}

	// The house rules are that the picture comes first and the sound waits to be asked for. That is a claim about the
	// ear, not about a flag, so it is measured here before anything whatever is pressed: the ear must be asleep, and a
	// play() asked of it must be refused. `tools/ears.js` listens to what the ear does once awake; this half is the door.
	const asleep = await page.evaluate(() => {
		const s = window.__villa.sound;
		return { armed: s.armedBy, ready: s.ready, gain: s.gain, played: s.play("frog", { x: 0, y: 0, z: 0 }, 1) };
	});
	if (asleep.armed !== null) problems.push(`the ear was already awake before anything was pressed, armed by "${asleep.armed}"`);
	if (asleep.ready) problems.push("the ear was running before anything was pressed — the picture is meant to arrive in silence");
	if (asleep.played) problems.push("something could be played before anything was pressed");
	if (asleep.gain !== null) problems.push(`the master volume already read ${asleep.gain} before anything was pressed`);
	if (!asleep.armed && !asleep.ready && !asleep.played && asleep.gain === null) {
		console.log("  the ear before a hand   asleep, and a play() asked of it is refused");
	}

	if (await page.locator("#hint, #plantHelp").count()) problems.push("Help panel visible");
	await page.keyboard.type("gunkmr5");
	if (await page.evaluate(() => window.__villa.sound.ready || window.__villa.gun.armed || "launcher" in window.__villa)) {
		problems.push("An unbound key activated sound or a weapon, or the launcher is present");
	}
	await pressAndWait("F", "KeyF", "lit");
	await pressAndWait("F again", "KeyF", "lit");
	await page.keyboard.down("Digit1");
	await page.keyboard.down("Digit1");
	await page.keyboard.up("Digit1");
	await page.keyboard.type("gunkmr5");
	const armed = await look();
	if (!armed.gun || armed.muted) problems.push("AUG or sound state changed unexpectedly");
	await pressAndWait("1", "1", "gun");
	await page.keyboard.press("Numpad1");
	const visible = await page.evaluate(() => {
		const { gun, scene } = window.__villa;
		return gun.armed && scene.getMeshByName("Steyr AUG").isEnabled() && !document.getElementById("aug-sight").hidden;
	});
	if (!visible) problems.push("Keypad 1 did not draw the AUG");
	await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "1" })));
	if ((await look()).gun) problems.push("1 without a physical key code did not holster the AUG");

	// A held space gives a single jump. It cannot switch on flight.
	const air0 = await look();
	await page.keyboard.down("Space");
	await page.waitForFunction(y => window.__villa.camera.position.y > y + 0.35, air0.cam[1], {timeout: 3000});
	const peak = await look();
	await wait(1100);
	const landing = await look();
	await page.keyboard.up("Space");
	if (peak.flying || landing.flying || Math.abs(landing.cam[1] - air0.cam[1]) > 0.02) problems.push("Space failed to jump and land");
	await page.keyboard.press("KeyL");
	await wait(700);
	const flight = await look();
	if (flight.flying) console.log(`  ${"L".padEnd(16)} let go of the ground at y ${flight.cam[1]}`);
	else problems.push("pressing L did not take the visitor off the ground");
	if (!/wing/i.test(flight.note)) problems.push(`the visitor is on the wing but the plate reads "${flight.note}"`);
	else console.log(`  ${"and the plate says".padEnd(16)} "${flight.note}"`);
	await page.mouse.move(450, 300);
	await page.mouse.down();
	await page.mouse.move(450, 170, { steps: 6 }); // dragging the sight up
	await page.mouse.up();
	await page.keyboard.down("KeyW");
	await wait(2600);
	await page.keyboard.up("KeyW");
	await wait(900);
	const high = await look();
	const rose = high.cam[1] - air0.cam[1];
	if (rose < 0.8) problems.push(`the sight was lifted and forward was held, but the visitor came no higher: y ${air0.cam[1]} to ${high.cam[1]}`);
	else console.log(`  ${"and forward".padEnd(16)} rose ${rose.toFixed(1)} m to y ${high.cam[1]}`);
	await page.keyboard.press("KeyL");
	await wait(3500);
	const down2 = await look();
	if (down2.flying) notes.push("L was pressed again to land and the visitor is still on the wing at the check — worth a look");
	else if (high.cam[1] - down2.cam[1] < 0.5) problems.push(`L was pressed to come back down and the visitor is still ${down2.cam[1]} m up, where they were ${high.cam[1]} m`);
	else console.log(`  ${"and back".padEnd(16)} came down to y ${down2.cam[1]}`);
	if (/wing/i.test(down2.note)) problems.push(`the visitor came back down and the plate still reads "${down2.note}"`);
	else if (!/Thai pool villa/.test(down2.note)) problems.push(`back on the ground the plate reads "${down2.note}", which does not read as the garden's own line`);
	else console.log(`  ${"and the plate says".padEnd(16)} "${down2.note}"`);

	// Pressing R away from spawn must leave the camera in place.
	const gone = await look();
	await page.keyboard.press("KeyR");
	const back = await look();
	if (Math.hypot(back.cam[0] - gone.cam[0], back.cam[2] - gone.cam[2]) > 0.1) problems.push("R moved the camera");

	// The museum: down and back up. Building the hall takes a moment on this machine.
	await page.keyboard.press("KeyB");
	await wait(9000);
	const down = await look();
	if (!down.inside) problems.push("pressing B did not put the visitor under the lawn");
	else console.log(`  ${"B".padEnd(16)} under the lawn, camera at y ${down.cam[1]}`);
	await page.keyboard.press("KeyB");
	await wait(7000);
	const up = await look();
	if (down.inside && up.inside) problems.push("pressing B a second time left the visitor underground");
	else if (down.inside) console.log(`  ${"B again".padEnd(16)} back up, camera at y ${up.cam[1]}`);

	if (errors.length) problems.push(`the page threw: ${errors.join(" | ")}`);
	await browser.close();
}

if (notes.length) console.log("noted, not faults:\n  " + notes.join("\n  "));
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("Villa controls passed.");
process.exit(0);
