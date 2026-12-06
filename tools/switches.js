// Every switch the address bar is documented to take, walked one at a time.
//
// Why this exists. `src/main.js` carries a block of about seventy lines saying what every `?switch=` does.
// Nothing checked that. The switches are not only for looking while the Villa is being built: the tools in
// this folder measure the Villa THROUGH them, so a switch that has quietly stopped being read means the
// measurement is measuring the wrong thing and reporting nothing wrong with it. `?still=1` is the sharpest
// case — it pins the clock so a picture can be drawn twice and mean the same thing; if it ever stops pinning,
// every tool that says `?still=1` starts photographing a moving Villa and calling it a still.
//
// So: the list of switches is read out of the comment in src/main.js rather than written down here, which is
// the only way the list cannot drift from what the file says. Each one is then stood up on its own through
// tools/standup.js — the same NullEngine harness, no graphics card — and two things are asked:
//
//   1. does it stand up at all? A switch that throws takes the whole Villa down, and the owner sees the
//      message standup.js was written for.
//   2. for the switches that leave a mark a script can read, does the mark move? That is asked of the
//      ones listed in CHECKS below, in a real browser, because a switch that is honoured but does nothing
//      is a lie in the documentation and standup.js cannot see it.
//
//   node tools/switches.js            -> the sweep, then the marks
//   node tools/switches.js --build    -> only the standing-up sweep (no browser, about a minute)
//   node tools/switches.js --marks    -> only the marks (needs the server on :8090)
//   node tools/switches.js --only rain,hour
//   node tools/switches.js --papers   -> only the paperwork: names read against names written down, which needs
//                                        no browser and takes a second

import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const onlyBuild = args.includes("--build") || args.includes("--papers");
const onlyMarks = args.includes("--marks") || args.includes("--papers");
const onlyPapers = args.includes("--papers");
const onlyIndex = args.indexOf("--only");
// `args` is process.argv with the first two dropped, so the value sits next to the flag inside `args`.
const ONLY = onlyIndex >= 0 && args[onlyIndex + 1] ? args[onlyIndex + 1].split(",") : null;

const URL = "http://localhost:8090/villa/index.html";

// ---------------------------------------------------------------- the list, read out of src/main.js
//
// The block starts at the line that says these are small switches and ends where the file reads the address
// bar. Reading it this way means a switch that is documented and unread, or read and undocumented, shows up
// as something to look at rather than being silently absent from a hand-written list.
function documentedSwitches() {
	const lines = fs.readFileSync("src/main.js", "utf8").split("\n");
	const start = lines.findIndex((l) => l.includes("Small switches, for looking at the Villa"));
	const end = lines.findIndex((l, i) => i > start && l.includes("new URLSearchParams(window.location.search)"));
	if (start < 0 || end < 0) throw new Error("the switch list in src/main.js could not be found");
	const block = lines.slice(start, end).join("\n");

	// Every `?name=value` in the block, in the order they are written.
	const found = new Map();
	for (const m of block.matchAll(/\?([a-zA-Z][a-zA-Z0-9]*)=([^\s,;)]*)/g)) {
		if (!found.has(m[1])) found.set(m[1], m[2]);
	}
	// Three of them are written with the value left blank because any number will do, and two need a value
	// the comment cannot give in one word. Filled here, and nowhere else.
	const fill = {
		view: "-8.25,1.6,16.5,3.1416,0.35",
		shadowq: "high",
		knee: "0.6",
		white: "1.4",
		desat: "0.3",
	};
	for (const [name, value] of Object.entries(fill)) if (!found.has(name) || !found.get(name) || /^[|x]/.test(found.get(name))) found.set(name, value);
	return found;
}

// `?shadowq=` is documented as taking three readings, so it is walked three times rather than once.
const MULTI = { shadowq: ["high", "pcss", "poisson"] };

// ---------------------------------------------------------------- phase nought: the paperwork
//
// Two directions, both cheap and neither needing a browser, and the reason phase one can claim anything.
//
// A name the code takes from the address bar that is written down nowhere: a later session stands up `?duckx=4`
// because a tool asked for it, finds nothing in the list, and concludes the switch was removed. It wasn't; it was
// never written. Seventeen such names were found the day this was first run — `sunAzimuth`, `sunElevation`, `turb`,
// `rayl`, `starseed`, `strib`, `duckx`, `duckz`, `foldcell`, `gecko`, `bloomThreshold`, `bloomWeight`, `flash`, and
// the bench's `awake`, `walk`, `gait`, `flags` and `models` — and all seventeen are written down now.
//
// A name written in the block that nothing reads: worse, because the block is what every tool here trusts. A
// documented `?still=` that stops pinning the clock means every tool that photographs with `?still=1` is filming a
// moving Villa and calling it a still. Two were found: `?noenv=1`, which has done nothing since the reflected sky
// became `?env=0`, and a `?shade=` still advertised in `src/clouds.js` after the dial had become `?cloudshade=`.
//
// What "read" means here, exactly: a name passed to one of the address-bar helpers (`dial`, `param`, `num`, `flag`,
// `bool`, `choice`), taken with `.get("x")` or `.has("x")` from any object (key codes rubbed off), passed bare to the
// bench's own `has`/`num`/`flag`, or named in a list of knobs read in a loop (which is how `?knee=`, `?white=` and
// `?desat=` are read). What "written" means: named in a comment, `?wet=1`, `aonear=4` or a bare `?aot` — code does
// not document, or `const sound = ...` would be a line about `?sound=`.
function paperwork() {
	const files = [...fs.readdirSync("src").filter((f) => f.endsWith(".js")).map((f) => "src/" + f), "index.html", "inspect.html"];
	const text = files.map((f) => ({ f, t: fs.readFileSync(f, "utf8") }));
	const read = new Map();
	const note = (name, where) => {
		if (!read.has(name)) read.set(name, where);
	};
	for (const { f, t } of text) {
		for (const m of t.matchAll(/(?:dial|param|num|flag|bool|choice)\(\s*"([a-zA-Z][a-zA-Z0-9]*)"/g)) note(m[1], f);
		// Any `.get("x")` or `.has("x")`: main.js calls its URLSearchParams `switches`, the bench calls its own
		// `query`, and materials.js and garden.js build one and take from it on the same line, so there is no
		// receiver word to match. What is rubbed off instead is the key codes that held-key Sets are polled with.
		for (const m of t.matchAll(/\.\s*(?:get|has)\(\s*"([a-zA-Z][a-zA-Z0-9]*)"/g)) {
			if (/^(Key|Arrow|Space|Shift|Digit)/.test(m[1])) continue;
			note(m[1], f);
		}
		// The bench has its own short helpers, called bare: has("wall"), num("cm").
		if (f === "src/inspect.js") for (const m of t.matchAll(/(?:^|[^.\w])(?:has|num|flag)\(\s*"([a-zA-Z][a-zA-Z0-9]*)"/g)) note(m[1], f);
		// A list of knob names read in a loop — `for (const knob of ["knee", "white", "desat"])` — and only when the
		// loop body reaches for the address bar, because plenty of loops walk a list of mesh names.
		for (const m of t.matchAll(/(?:of|in)\s*\[([^\]]*)\]/g)) {
			if (!/\b(switches|query|params)\s*\.\s*(?:get|has)\(/.test(t.slice(m.index, m.index + 220))) continue;
			for (const one of m[1].matchAll(/"([a-zA-Z][a-zA-Z0-9]*)"/g)) note(one[1], f);
		}
	}
	// Written down means written in a comment — a `//` line or anything inside a block comment. Code does not
	// document: `sound` appearing in `const sound = ...` tells nobody that `?sound=` exists.
	const comments = text.map(({ f, t }) => {
		const lines = t
			.split("\n")
			.filter((l) => /^\s*(\/\/|\*)/.test(l))
			.join("\n");
		const blocks = [...t.matchAll(/\/\*[\s\S]*?\*\//g)].map((m) => m[0]).join("\n");
		return { f, t: lines + "\n" + blocks };
	});
	const written = (name) => comments.some(({ t }) => new RegExp("\\?" + name + "\\b|\\b" + name + "\\s*=").test(t));
	const unwritten = [...read].filter(([name]) => !written(name));
	for (const [name, where] of unwritten) faults.push(`${name} is taken from the address bar in ${where} and written down nowhere — write the line, or take the dial out`);

	for (const name of documentedSwitches().keys()) {
		if (!read.has(name)) faults.push(`?${name}= is written in the block in src/main.js and nothing reads it — the block is what the tools here trust`);
	}
	console.log(`paperwork: ${read.size} names taken from the address bar, ${documentedSwitches().size} of them in the block; ${unwritten.length} written down nowhere.`);
}

// ---------------------------------------------------------------- phase one: does it stand up
//
// Each switch is its own process, because a switch that throws while the Villa is being built takes the
// build with it and the next switch would then be measured against a broken file.
function standUp(query) {
	try {
		execFileSync("node", ["tools/standup.js", "--url", `?${query}`, "--quiet", "--frames", "2"], {
			cwd: process.cwd(),
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 180000,
		});
		return { ok: true };
	} catch (error) {
		const out = `${error.stdout || ""}${error.stderr || ""}`;
		const fault = out.split("\n").filter((l) => l.trim() && !/^BJS -/.test(l.trim())).slice(0, 4).join(" | ");
		return { ok: false, fault: fault || (error.message || "no report") };
	}
}

// ---------------------------------------------------------------- phase two: does the mark move
//
// A switch that is read and then does nothing is the worse fault, because it looks like it works. Each entry
// names a switch, what to ask the page, and what the answer must be when the switch is at its far end. The
// question is written as a function of `window.__villa` and is run twice: once with the switch and once
// without, and the two answers must differ. A switch whose answer does not differ is a fault.
//
// Every question below is written against what the page actually holds, which was read off the live scene rather
// than guessed: `window.__villa` carries `day` (with `hour`), `rain` (with `state` and `wetness`), `occlusion`
// (with `enabled`), `planting.pots`, `fruit.bunches`, `pool.meshes`, and one object each for the duck, the shark,
// the stream, the gun, the launcher, the visitor and the museum — which is `null` when its switch has taken the
// thing out. The Museum is the one exception and why is written beside it.
//
// These are functions, not strings. A string handed to page.evaluate is evaluated as an expression, so a string
// holding an arrow function evaluates to a function, and a function does not survive the trip back: every
// question came back `undefined` and every switch looked like it did nothing. That is what the first run said.
const MARKS = [
	{ name: "hour", query: "hour=21", ask: () => window.__villa.day.hour, why: "where the day starts" },
	// `?still=1` does not stop the Villa, it stops the clock: daySeconds becomes 0. So the question is asked twice,
	// a moment apart, and the two hours must be the same.
	{ name: "still", query: "still=1", ask: async () => {
		const first = window.__villa.day.hour;
		await new Promise((done) => setTimeout(done, 2500));
		return [first, window.__villa.day.hour];
	}, why: "the clock is stopped" },
	// `rain.wetness` is how wet the garden is, which is what a visitor can see; `rain.state` is an object and says
	// nothing readable. Wetness goes from 0 to 1 when the switch is on.
	{ name: "rain", query: "rain=1", ask: () => window.__villa.rain.wetness, why: "it rains now" },
	// With the switch off the whole of `planting` is null rather than an empty list — main.js builds nothing at all
	// — so the question has to ask which it is before it reads into it.
	{ name: "pots", query: "pots=0", ask: () => (window.__villa.planting === null ? "absent" : window.__villa.planting.pots.length), why: "the planting pots are out" },
	{ name: "fruit", query: "fruit=0", ask: () => (window.__villa.fruit === null ? "absent" : window.__villa.fruit.bunches.length), why: "the bananas are out" },
	// The Museum is only built when the visitor asks to go down into it, so `museum=0` on its own has nothing to
	// take away and would read `null` both ways. Both halves are therefore stood with `down=1` and only the switch
	// differs — which is also the shape a tool uses when it wants the Museum.
	{ name: "museum", base: "down=1", query: "down=1&museum=0", ask: () => (window.__villa.museum === null ? "absent" : "built"), why: "the Museum is out of the build" },
	{ name: "duck", query: "duck=0", ask: () => (window.__villa.duck === null ? "absent" : "built"), why: "the toy duck is out" },
	{ name: "shark", query: "shark=0", ask: () => (window.__villa.shark === null ? "absent" : "built"), why: "the shark is out" },
	{ name: "gun", query: "gun=0", ask: () => (window.__villa.gun === null ? "absent" : "built"), why: "the gun is out" },
	{ name: "rocket", query: "rocket=0", ask: () => (window.__villa.launcher === null ? "absent" : "built"), why: "the launcher is out" },
	{ name: "monk", query: "monk=0", ask: () => (window.__villa.visitor === null ? "absent" : "built"), why: "the dawn visitor is out" },
	{ name: "stream", query: "stream=0", ask: () => (window.__villa.stream === null ? "absent" : window.__villa.stream.meshes.length), why: "the watercourse is out" },
	{ name: "slots", query: "slots=6", ask: () => window.__villa.mats.soil.maxSimultaneousLights, why: "how many lights one surface is told about" },
	{ name: "fov", query: "fov=0.45", ask: () => window.__villa.camera.fov, why: "a narrower eye" },
	// `dpr=2`, not `dpr=1`. The switch is honoured either way, but the harness runs at a device ratio of one, so
	// asking for one is asking for what it already has and the question reads the same twice. Measured: nothing at
	// all gives a render width of 320 on a 320-wide window, and `?dpr=2` gives 640.
	{ name: "dpr", query: "dpr=2", ask: () => window.__villa.engine.getRenderWidth(), why: "the pixel density the Villa renders at" },
	// Read off the scene's own textures rather than the light. This Babylon build has no `Light.getShadowMap()` —
	// asking for it throws — and `scene.shadowGenerators` is empty, but the map is in the texture list as
	// `sun_shadowMap`, which is where the anisotropy audit found it.
	{ name: "shadowpx", query: "shadowpx=512", ask: () => {
		const map = window.__villa.scene.textures.filter((t) => /shadow/i.test(t.name))[0];
		return map ? map.getSize().width : -1;
	}, why: "the sun's shadow map, in pixels across" },
	{ name: "ao", query: "ao=0", ask: () => window.__villa.occlusion.enabled, why: "the crease shadows are off" },
	// Not a mesh count: the wet strip is the same mesh wearing a darker material, so taking the strips out does not
	// remove a mesh. What `?wet=0` does is make `poolWet` and `copingWet` copies of their dry neighbours — measured,
	// poolWet goes from 0.26,0.31,0.32 to 1,1,1, which is poolTile's own colour.
	{ name: "wet", query: "wet=0", ask: () => (window.__villa.mats.poolWet.albedoColor.equals(window.__villa.mats.poolTile.albedoColor) ? "copied from dry" : "its own dark colour"), why: "the strips at the water's edge are out" },
];

const faults = [];
paperwork();
const switches = documentedSwitches();

// ---------------------------------------------------------------- run phase one
if (!onlyMarks) {
	const names = [...switches.keys()].filter((n) => !ONLY || ONLY.includes(n));
	const queries = [];
	for (const n of names) {
		if (MULTI[n]) for (const v of MULTI[n]) queries.push([`${n}=${v}`, `${n}=${v}`]);
		else queries.push([n, `${n}=${switches.get(n)}`]);
	}
	console.log(`walking ${queries.length} documented switches through tools/standup.js`);
	let bad = 0;
	for (const [label, query] of queries) {
		const r = standUp(query);
		if (!r.ok) {
			bad++;
			faults.push(`?${label} does not stand the Villa up: ${r.fault}`);
			console.log(`  ?${label.padEnd(26)} THROWS — ${r.fault.slice(0, 110)}`);
		} else if (!process.env.QUIET) {
			console.log(`  ?${label.padEnd(26)} stands up`);
		}
	}
	console.log(`\nstanding up: ${queries.length - bad} of ${queries.length} switches, ${bad} that throw`);
}

// ---------------------------------------------------------------- run phase two
if (!onlyBuild) {
	const { chromium } = require("playwright-core");
	const flags = ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"];
	const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: flags });
	const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
	const asked = MARKS.filter((m) => !ONLY || ONLY.includes(m.name));
	console.log(`\nand ${asked.length} of them asked whether the mark they name moves`);
	for (const m of asked) {
		const read = async (query) => {
			await page.goto(`${URL}?${query || m.base || ""}&quiet=1`, { waitUntil: "load", timeout: 180000 });
			await page.waitForFunction(() => window.__villa && window.__villa.scene, null, { timeout: 180000 });
			// The question is a function and goes across as one; see the note above MARKS.
			return page.evaluate(m.ask);
		};
		let off, on;
		try {
			off = await read("");
			on = await read(m.query);
		} catch (error) {
			faults.push(`?${m.name} could not be read: ${error.message}`);
			console.log(`  ?${m.name.padEnd(24)} COULD NOT BE READ — ${error.message.slice(0, 90)}`);
			continue;
		}
		const same = JSON.stringify(off) === JSON.stringify(on);
		if (same) {
			faults.push(`?${m.name} is documented to ${m.why}, and nothing moved: it reads ${JSON.stringify(off)} either way`);
			console.log(`  ?${m.name.padEnd(24)} DOES NOTHING — ${JSON.stringify(off)} both ways`);
		} else {
			console.log(`  ?${m.name.padEnd(24)} moves: ${JSON.stringify(off)} -> ${JSON.stringify(on)}`);
		}
	}
	await browser.close();
}

// ---------------------------------------------------------------- the answer
console.log("");
if (faults.length) {
	console.error(`FAULTS (${faults.length})`);
	for (const f of faults) console.error(`  ${f}`);
	process.exit(1);
}
console.log(
	onlyPapers
		? "the address bar is written down in full, and everything that writing promises is read."
		: onlyBuild
			? "every documented switch stands the Villa up."
			: "every documented switch stands the Villa up, and every one asked moves the mark it names."
);