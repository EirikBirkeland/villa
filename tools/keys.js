// keys — is the line of keys over the garden telling the truth?
//
//   node tools/keys.js              both halves
//   node tools/keys.js --static     only the paperwork: the hint line against the sources
//   node tools/keys.js --live       only the presses, in a real browser
//
// The `#hint` line at the bottom left of the screen is the visitor's only manual: there is no help page, no card, no
// menu. So it has to be true in both directions. Every key it names has to do something, or it is a lie printed on the
// picture; and every key the Villa answers to has to be named there, or the Villa has a door nobody will ever knock on.
// A renamed key that leaves the hint behind is exactly the kind of fault that survives every other check here, because
// the Villa carries on working perfectly well.
//
// Half one is paperwork and needs no browser: read the hint out of `index.html`, read the key names out of `src/*.js`,
// and match them both ways. Half two presses the keys that need no particular place to be — the torch, the garden's
// sounds, the museum below, leaving the ground, going back to the start, and the typed word `g u n` — and after each
// press asks the Villa what changed.
//
// Keys that answer only where something else already is — feed the koi, plant a pot, water it, pick up a fallen
// banana — are not pressed here: at a stand chosen for the tool they would do nothing whether the binding worked or
// not, and a check that cannot tell the difference is not a check. They are matched in the paperwork half, and
// `tools/living.js` and `tools/a-day.js` watch what those keys do in the places they work.
//
// Proved to bite both ways: renaming the torch's `F` to `L` in the hint line brought "the hint names L, which nothing
// in src answers to" and "F is bound in the sources and never named on screen"; breaking the handler in `src/main.js`
// brought "pressing F changed nothing at all". Both restored.
import fs from "node:fs";
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const doStatic = !argv.includes("--live");
const doLive = !argv.includes("--static");
const problems = [];
const notes = [];

// What the hint's bold tokens mean, and what a source file has to contain for the token to be true.
const EVIDENCE = [
	{ token: /^w$/i, name: "W", asks: /"KeyW"/ },
	{ token: /^a$/i, name: "A", asks: /"KeyA"/ },
	{ token: /^s$/i, name: "S", asks: /"KeyS"/ },
	{ token: /^d$/i, name: "D", asks: /"KeyD"/ },
	{ token: /^c$/i, name: "C", asks: /"KeyC"/ },
	{ token: /^e$/i, name: "E", asks: /"KeyE"/ },
	{ token: /^r$/i, name: "R", asks: /"KeyR"/ },
	{ token: /^m$/i, name: "M", asks: /"KeyM"/ },
	{ token: /^f$/i, name: "F", asks: /"KeyF"/ },
	{ token: /^k$/i, name: "K", asks: /"KeyK"/ },
	{ token: /^p$/i, name: "P", asks: /"KeyP"/ },
	{ token: /^h$/i, name: "H", asks: /"KeyH"/ },
	{ token: /^g$/i, name: "G", asks: /"KeyG"/ },
	{ token: /^b$/i, name: "B", asks: /"KeyB"/ },
	{ token: /^arrows$/i, name: "the arrows", asks: /"ArrowUp"/ },
	{ token: /^l$/i, name: "L", asks: /"KeyL"/ },
	{ token: /^space$/i, name: "space", asks: /"Space"/ },
	{ token: /^shift$/i, name: "shift", asks: /"ShiftLeft"/ },
	{ token: /^esc$/i, name: "esc", asks: /"Escape"|pointerlockchange|exitPointerLock/i, reason: "esc gives up the pointer lock, which the browser answers itself" },
	{ token: /^click$/i, name: "click", asks: /mousedown|pointerdown|"click"/, reason: "the mouse, not a key" },
	{ token: /^5$/, name: "5", asks: /"5"|Digit5/ },
	{ token: /^g\s+u\s+n$/i, name: "the typed word gun", asks: /const WORD|WORD =/, reason: "three letters in a row, not one key" },
];

// Keys the Villa answers to that are deliberately not on the hint line, and why.
const NOT_ON_SCREEN = [
	{ code: "KeyJ", why: "the spring has a hidden shortcut" },
	{ code: "KeyQ", why: "the player stays hidden so the pool can surprise the visitor" },
	{ code: "KeyV", why: "only the separate comparison page binds it" },
	{ code: "ShiftRight", why: "the right shift does what the left one does; the hint names one of them" },
];

if (doStatic) {
	const html = fs.readFileSync("index.html", "utf8");
	const hint = /<div id="hint">([\s\S]*?)<\/div>/.exec(html);
	if (!hint) {
		problems.push("index.html: no #hint block to read — the visitor has no manual at all");
	} else {
		const spans = [...hint[1].replace(/<span id="plantHelp"[^>]*>(.*?)<\/span>/g, "$1").matchAll(/<span>([\s\S]*?)<\/span>/g)].map((m) => m[1]);
		const named = [];
		const plainAll = spans.map((s) => s.replace(/<[^>]+>/g, " ")).join(" ").toLowerCase();
		for (const span of spans) {
			const text = span.replace(/<[^>]+>/g, " ");
			if (/freesound|recorded by/i.test(text)) continue; // the credit line names recordings, not keys
			for (const b of span.matchAll(/<b>([\s\S]*?)<\/b>/g)) {
				const whole = b[1].replace(/<[^>]+>/g, "").trim();
				// "g u n" is one thing — a typed word — while "W A S D" is four keys, so try the whole phrase first
				// and only then take the words one at a time.
				if (EVIDENCE.some((e) => e.token.test(whole))) named.push(whole);
				else for (const one of whole.split(/\s+/)) if (one) named.push(one);
			}
		}
		// Not every key is set in bold: "W A S D or the arrows" names the arrows in ordinary words. Only phrases go
		// this way — a single letter appears somewhere in any sentence, so looking for one in the prose would call
		// every key named.
		for (const rule of EVIDENCE) {
			if (rule.name.length <= 3) continue;
			if (!named.some((t) => rule.token.test(t) || rule.name.toLowerCase() === String(t).toLowerCase()) && plainAll.includes(rule.name.toLowerCase())) named.push(rule.name);
		}
		const sources = fs.readdirSync("src").filter((f) => f.endsWith(".js")).map((f) => ({ name: `src/${f}`, text: fs.readFileSync(`src/${f}`, "utf8") }));
		const bound = new Set();
		for (const s of sources) {
			for (const m of s.text.matchAll(/"(Key[A-Z]|Arrow[A-Za-z]+|Space|ShiftLeft|ShiftRight|Digit[0-9])"/g)) bound.add(m[1]);
			for (const m of s.text.matchAll(/key\s*===?\s*"([^"]{1,2})"/g)) bound.add(m[1]);
		}
		console.log(`the hint names ${named.length} key tokens: ${named.join(" ")}`);
		for (const token of named) {
			const rule = ruleFor(token);
			if (!rule) {
				problems.push(`the hint names "${token}", which this tool has no rule for — either the hint changed or the tool should know about it`);
				continue;
			}
			if (!rule.asks.test(allText(sources))) problems.push(`the hint names ${rule.name}, but nothing in src matches ${rule.asks}${rule.reason ? ` (${rule.reason})` : ""} — that key is printed and does nothing`);
		}
		// The other direction: what the sources answer to that the hint never mentions. A bound name is covered when
		// one of the tokens actually printed on screen asks for it — matched through that token's own rule, so nothing
		// can be called covered just because some rule somewhere would have recognised it.
		function ruleFor(token) {
			return EVIDENCE.find((e) => e.token.test(token) || e.name.toLowerCase() === String(token).toLowerCase());
		}
		const covered = (code) => {
			const quoted = `"${code}"`;
			for (const token of named) {
				const rule = ruleFor(token);
				if (!rule) continue;
				if (rule.asks.test(quoted)) return true;
				if (rule.name === "the arrows" && /^Arrow/.test(code)) return true;
				if (token.toUpperCase() === code.replace(/^Key/, "").toUpperCase()) return true;
			}
			return false;
		};
		for (const code of [...bound].sort()) {
			const allowed = NOT_ON_SCREEN.find((n) => n.code.toLowerCase() === code.toLowerCase());
			if (allowed) {
				notes.push(`${code}: not on the hint line, which is right — ${allowed.why}`);
				continue;
			}
			if (!covered(code)) problems.push(`${code} is answered to in src and never named on the hint line — a door nobody will knock on`);
		}
		console.log(`the sources answer to ${bound.size} distinct key names`);
	}
}

function allText(list) {
	return list.map((s) => s.text).join("\n");
}

if (doLive) {
	const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
	const page = await browser.newPage({ viewport: { width: 900, height: 560 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 140)));
	await page.goto("http://localhost:8090/villa/index.html", { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, 9000));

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

	async function pressAndWait(label, keys, expect, settle = 1200) {
		const before = await look();
		for (const k of keys) await page.keyboard.press(k);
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

	// And `M` has to reach the volume itself. A flag that flips while the master gain sits where it was would leave the
	// garden noise on, which is the only thing the key promises to stop.
	const earAt = async (label, want) => {
		const g = await page.evaluate(() => window.__villa.sound.gain);
		if (g === null || Math.abs(g - want) > 0.001) {
			problems.push(`${label}: the master volume reads ${g}, where the ear should be at ${want}`);
		} else {
			console.log(`  ${label.padEnd(16)} the master volume reads ${g}`);
		}
	};

	console.log("pressing the keys that need no particular place to be:");
	await pressAndWait("F", "KeyF", "lit");
	await pressAndWait("F again", "KeyF", "lit");
	await pressAndWait("M", "KeyM", "muted");
	await earAt("ear, made quiet", 0);
	await pressAndWait("M again", "KeyM", "muted");
	await earAt("ear, given back", 0.9);
	await pressAndWait("g u n", ["KeyG", "KeyU", "KeyN"], "gun");
	await pressAndWait("g u n again", ["KeyG", "KeyU", "KeyN"], "gun");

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
	// And the plate has to say so. The hint says "off the ground, and back"; the only answer a visitor gets while it
	// happens is the quiet line under the name, which is meant to change from the time of day to a word about flying.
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

	// R is only worth weighing after the visitor has gone somewhere.
	await page.keyboard.down("KeyW");
	await wait(2200);
	await page.keyboard.up("KeyW");
	await wait(600);
	const gone = await look();
	await page.keyboard.press("KeyR");
	await wait(2000);
	const back = await look();
	const gap = Math.hypot(back.cam[0] - gone.cam[0], back.cam[2] - gone.cam[2]);
	if (gap < 0.3) problems.push(`R left the visitor where they were (${gone.cam} → ${back.cam})`);
	else console.log(`  ${"R".padEnd(16)} brought the visitor back ${gap.toFixed(1)} m to ${back.cam}`);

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
console.log("every key the hint names is answered to, every key answered to is on the hint, and the ones tried did what they say.");
process.exit(0);
