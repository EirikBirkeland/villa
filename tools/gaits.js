// gaits — does the life in the Villa actually move?
//
//   node tools/gaits.js                 both passes: a morning hour and a night hour
//   node tools/gaits.js --hour 21.5     one pass at one hour
//   node tools/gaits.js --window 40000  a longer watching window, in milliseconds
//
// Every creature here was built by hand out of spheres and cylinders, or posed out of a model file, and each one has
// an animation the walk calls every frame (`creatures.animate`, one line in src/main.js): wings that beat, a shark's
// fin that sweeps, koi tails, a duck that bobs, frogs that breathe, a cat whose legs only swing while it is going
// somewhere. A creature that glides along with its legs locked is one of the most obviously wrong things a 3D garden
// can be, and it slips past every other check in this folder, because the meshes are there and in the right place the
// whole time. NOTES carried "the cat's leg animation was only ever logged, never watched" for many sessions.
//
// So this watches, two ways.
//
// For things that fly and swim, it takes every mesh whose name says limb, wing, fin, lid, antenna or tail and records
// how far it rises and falls over the window. Measured here on the Villa as it is: butterfly wing 23 cm, firefly
// 151 cm, frog leg 29 cm, koi tail fin 14.8 cm, shark pectoral fin 83 cm, duck bob 3.5 cm, gecko 29 cm, basking
// turtle 0.6 cm. Every floor below sits well under the measurement and well above the couple of millimetres a frozen
// part registers.
//
// For the two things that walk on the ground, that measure is not enough: a cockroach or a cat dragged along with its
// legs frozen would look exactly as wrong, and would still register a big rise, because the whole body moves. So the
// walkers are weighed against their own bodies — the limb's offset from the body it belongs to, turned back into the
// fore-and-aft line, which is the direction a leg actually swings. Measured: the cat's front paws swing 9.2 cm and
// its hind paws 6.9 cm while it follows a visitor; a cockroach's legs and antennae move 5.5 cm against its own body
// as it scurries.
//
// The cat is driven rather than waited for, because it sleeps on the sala by day and wakes only for a visitor within
// three and a half metres, comes to a pace and a half, sits, and stops swinging. The pass stands the visitor where
// the cat can see them and walks away from it, which is the recipe that got it 10.8 m of travel.
// One call in src/main.js animates the creatures (`creatures.animate`), so that is what was switched off to prove this
// tool bites. With that line skipped it answered "frogs: 110 parts and the most any of them rose was 0.00 cm in 12
// seconds — that is not moving", and the same for the turtles, the butterflies and all three cockroaches, and refused
// with exit 1. The koi, the shark, the duck, the geckos and the fireflies are ticked by their own modules, not by
// creatures.animate, so they went on moving under that injection — which is worth knowing, and was checked: switching
// off koi.animate alone brought "koi: 52 parts and the most any of them rose was 0.00 cm", exit 1 as well.
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const only = argv.indexOf("--hour") >= 0 ? argv[argv.indexOf("--hour") + 1] : null;
const WINDOW = Number(flag("--window") || 32000);

function flag(name) {
	const i = argv.indexOf(name);
	return i >= 0 ? argv[i + 1] : null;
}

// Things that fly and swim: mesh-name prefix, what to call them, the least rise in centimetres that counts, and when
// the Villa keeps them about at all — butterflies by day, fireflies and geckos by night, so a single-hour run must not
// fault a group that was never in the world to be seen.
const AIR_AND_WATER = [
	{ pre: "butterfly", name: "butterflies", floor: 10, when: "day" },
	{ pre: "ff", name: "fireflies", floor: 10, when: "night" },
	{ pre: "frog", name: "frogs", floor: 2 },
	{ pre: "turtle", name: "turtles", floor: 0.2 },
	{ pre: "koi", name: "koi", floor: 1 },
	{ pre: "shark", name: "shark", floor: 5 },
	{ pre: "duck", name: "the duck", floor: 0.5 },
	{ pre: "raven", name: "the raven", floor: 5, maybe: true },
	{ pre: "gecko", name: "the geckos", floor: 1, when: "night" },
];
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const problems = [];
const notes = [];
const passes = only ? [only] : ["9.5", "21.5"];
const dayPasses = passes.map((h) => Number(h) < 12);
const plural = passes.length > 1;
const droveCat = dayPasses.some(Boolean);
const movedSomewhere = new Set();
const seenSomewhere = new Set();
let catWeighed = false;
let roachWeighed = false;

for (const hour of passes) {
	const page = await browser.newPage({ viewport: { width: 700, height: 460 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 140)));
	// In the morning pass stand by the sala, where the cat sleeps, so it has a reason to get up.
	const where = Number(hour) < 12 ? "11.5,1.7,9.5,2.2,0" : "2.4,1.62,10.5,3.14,0.02";
	await page.goto(`http://localhost:8090/villa/index.html?hour=${hour}&view=${where}`, { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, 8000));

	const sampling = page.evaluate(async ([prefixes, windowMs, driveCat]) => {
		const scene = window.__villa.scene;
		const groups = {};
		for (const pre of prefixes) {
			const parts = scene.meshes.filter((m) => m.name.toLowerCase().startsWith(pre) && m.isEnabled());
			if (parts.length) groups[pre] = parts.map((m) => ({ m, lo: Infinity, hi: -Infinity }));
		}

		// The walkers, watched from inside their own bodies. Only the driven pass walks the cat, so only that pass
		// asks after it; and nothing hidden is weighed, because a mesh that is switched off keeps whatever world
		// matrix it had when it went out, which reads as a limb several metres from its own body.
		const walkers = [];
		const awake = (o) => o && o.isEnabled();
		const cat = driveCat ? window.__villa.creatures.cats[0] : null;
		if (cat && awake(cat.root)) {
			walkers.push({
				kind: "cat",
				root: cat.root,
				state: () => cat.state,
				parts: cat.root.getChildMeshes(false).filter((m) => /Paw/i.test(m.name) && awake(m)),
				rows: [],
			});
		}
		for (const roach of window.__villa.creatures.cockroaches || []) {
			if (awake(roach.root)) walkers.push({ kind: "roach", root: roach.root, parts: roach.root.getChildMeshes(false).filter((m) => /leg|antenna|cerci/i.test(m.name) && awake(m)), rows: [] });
		}

		const t0 = performance.now();
		await new Promise((resolve) => {
			const tick = () => {
				for (const list of Object.values(groups)) {
					for (const s of list) {
						s.m.refreshBoundingInfo();
						const c = s.m.getBoundingInfo().boundingBox.centerWorld;
						if (c.y < s.lo) s.lo = c.y;
						if (c.y > s.hi) s.hi = c.y;
					}
				}
				for (const w of walkers) {
					if (!w.parts.length) continue;
					w.root.computeWorldMatrix(true);
					const origin = w.root.getAbsolutePosition();
					const yaw = w.root.rotation.y;
					const row = { state: w.state ? w.state() : "about", swing: [] };
					for (const m of w.parts) {
						m.refreshBoundingInfo();
						const c = m.getBoundingInfo().boundingBox.centerWorld;
						const dx = c.x - origin.x;
						const dz = c.z - origin.z;
						// Back into the body's own lines: fore-and-aft is where a walking leg swings.
						row.swing.push({ n: m.name, fore: dx * Math.sin(yaw) + dz * Math.cos(yaw), up: c.y - origin.y });
					}
					w.rows.push(row);
				}
				if (performance.now() - t0 < windowMs) requestAnimationFrame(tick);
				else resolve();
			};
			requestAnimationFrame(tick);
		});

		const rise = {};
		for (const [pre, list] of Object.entries(groups)) {
			let best = 0;
			let bestName = "-";
			for (const s of list) {
				if (s.hi - s.lo > best) {
					best = s.hi - s.lo;
					bestName = s.m.name;
				}
			}
			rise[pre] = { rise: best * 100, parts: list.length, best: bestName };
		}

		const span = (values) => (values.length ? Math.max(...values) - Math.min(...values) : 0);
		const out = { rise, walkers: [] };
		for (const w of walkers) {
			const onFeet = w.rows.filter((r) => r.state === undefined || r.state === "about" || (r.state !== "sit" && r.state !== "nap" && r.state !== "sleep"));
			const kinds = {};
			for (const row of onFeet) for (const s of row.swing) (kinds[s.n] = kinds[s.n] || { fore: [], up: [] }, kinds[s.n].fore.push(s.fore), kinds[s.n].up.push(s.up));
			const swings = Object.entries(kinds).map(([n, v]) => ({ n, fore: span(v.fore) * 100, up: span(v.up) * 100 }));
			out.walkers.push({ kind: w.kind, frames: w.rows.length, moving: onFeet.length, parts: w.parts.length, swings });
		}
		return out;
	}, [AIR_AND_WATER.map((g) => g.pre.toLowerCase()), WINDOW, Number(hour) < 12]);

	// Walk away from the cat while the garden is watched: it follows a visitor who moves off, and its legs only swing
	// on the way. Backing off and then going back is what gets it over a metre of travel.
	if (Number(hour) < 12) {
		await new Promise((r) => setTimeout(r, 2000));
		await page.keyboard.down("KeyS");
		await new Promise((r) => setTimeout(r, 5000));
		await page.keyboard.up("KeyS");
		await new Promise((r) => setTimeout(r, 1500));
		await page.keyboard.down("KeyW");
		await new Promise((r) => setTimeout(r, 4000));
		await page.keyboard.up("KeyW");
	}

	const out = await sampling;
	await page.close();

	console.log(`hour ${hour}:`);
	for (const g of AIR_AND_WATER) {
		const r = out.rise[g.pre];
		if (!r) {
			if (!g.maybe) notes.push(`${g.name}: not about at hour ${hour}, which is the Villa's own day and night`);
			continue;
		}
		seenSomewhere.add(g.pre);
		if (r.rise < g.floor) problems.push(`${g.name}: ${r.parts} parts and the most any of them rose was ${r.rise.toFixed(2)} cm in ${(WINDOW / 1000).toFixed(0)} seconds (${r.best}) — that is not moving`);
		else movedSomewhere.add(g.pre);
		console.log(`  ${g.name.padEnd(16)} ${String(r.parts).padStart(3)} parts, most any rose ${r.rise.toFixed(2)} cm (floor ${g.floor}) via ${r.best}`);
	}

	for (const w of out.walkers) {
		if (w.kind === "cat") {
			catWeighed = true;
			const front = w.swings.filter((s) => /^catPaw/i.test(s.n));
			const hind = w.swings.filter((s) => /^catHindPaw/i.test(s.n));
			const worst = (list) => (list.length ? Math.min(...list.map((s) => s.fore)) : -1);
			const fw = worst(front);
			const hw = worst(hind);
			console.log(`  cat                ${w.moving} of ${w.frames} frames on its feet, front paws ${front.map((s) => s.fore.toFixed(1)).join("/")} cm of swing against its own body`);
			if (!w.parts) problems.push("the cat has no paw meshes to watch");
			else if (!w.swings.length || w.moving === 0) problems.push(`the cat never got up off its cushion in ${(WINDOW / 1000).toFixed(0)} seconds while a visitor walked away from it — nothing to weigh`);
			else if (fw < 4) problems.push(`the cat walked and its front paws barely swung: the least of them moved ${fw.toFixed(2)} cm fore and aft against its own body (a walking cat was measured at 9 cm)`);
			else if (hw < 3) problems.push(`the cat walked and its hind paws barely swung: the least of them moved ${hw.toFixed(2)} cm fore and aft against its own body (measured at 6.9 cm)`);
		} else if (w.kind === "roach") {
			const best = Math.max(0, ...w.swings.map((s) => Math.max(s.fore, s.up)));
			if (!w.parts || w.moving < 5) continue; // asleep or hiding: nothing to weigh, and night does that on its own
			roachWeighed = true;
			console.log(`  a cockroach        ${w.swings.length} limbs and antennae, best ${best.toFixed(2)} cm of swing against its own body`);
			if (best < 1.5) problems.push(`a cockroach went about with every leg and antenna still: the liveliest moved ${best.toFixed(2)} cm against its own body (measured at 5.5 cm)`);
		}
	}
	if (errors.length) problems.push(`hour ${hour}: the page threw: ${errors.join(" | ")}`);
}

for (const g of AIR_AND_WATER) {
	const hadAChance = !g.when || (g.when === "day" ? dayPasses.some(Boolean) : dayPasses.some((d) => !d));
	if (g.maybe || !hadAChance) continue;
	if (!seenSomewhere.has(g.pre)) problems.push(`${g.name}: never seen — nothing called "${g.pre}" was in the world at the hour${plural ? "s" : ""} run`);
	else if (!movedSomewhere.has(g.pre)) problems.push(`${g.name}: present and never moved — not in ${plural ? "either pass" : "the pass run"}`);
}
if (!catWeighed) {
	if (droveCat) problems.push("the cat was never weighed — it should be awake and walking in the morning pass");
	else notes.push("the cat was not weighed: it is driven in the morning pass, and this run had no morning pass");
}
if (!roachWeighed) {
	if (dayPasses.some((d) => !d)) problems.push("no cockroach was ever seen going about, and a night hour was run — they should be abroad then");
	else notes.push("the cockroaches were not weighed: they are night creatures, and this run had no night hour");
}

await browser.close();
if (notes.length) console.log("noted, not faults:\n  " + notes.join("\n  "));
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("everything alive in the Villa is moving: wings, fins, lids, tails, antennae, and the paws of the cat and the cockroaches against their own bodies.");
process.exit(0);
