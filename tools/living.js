// living — is everything in this Villa that is supposed to be alive actually alive, and in its place?
//
//   node tools/living.js
//
// The spring of 2026 added a great deal of small living furniture — five frogs from the other workshop, two turtles, a cat that
// follows, five bunches of bananas, four planting pots, a monk at dawn and two showers a day. Each was measured as it was added, and
// the measurements went into NOTES.md; this tool is what a later session can run in one go instead of re-deriving them. It is a
// checks-by-asking tool: every question is put to the live page and answered with a number or a state, and anything wrong is named
// and makes the run exit non-zero.
//
// One page load for the garden and one for the museum, about forty seconds in all.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const flags = ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"];
const base = "http://localhost:8090/villa/index.html";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: flags });

const faults = [];
const say = (line) => console.log(line);
const fault = (line) => {
	faults.push(line);
	console.log(`  FAULT: ${line}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- the garden
{
	const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
	page.on("pageerror", (e) => fault(`page error: ${e.message}`));
	page.on("console", (m) => {
		if (m.type() === "error") fault(`console error: ${m.text()}`);
	});
	await page.goto(`${base}?float=1&daylen=30&hour=9.6`, { waitUntil: "load", timeout: 120000 });
	await page.waitForFunction(() => window.__villa && window.__villa.creatures, null, { timeout: 120000 });
	await wait(4000);

	// 1. Who is where.
	const who = await page.evaluate(() => {
		const v = window.__villa;
		const frogStones = v.creatures.frogs.map((f) => `${f.perch.x.toFixed(1)},${f.perch.z.toFixed(1)}`);
		return {
			frogs: v.creatures.frogs.length,
			onDistinctStones: new Set(frogStones).size,
			turtles: v.creatures.turtles.length,
			cats: v.creatures.cats.length,
			catState: v.creatures.cats[0] && v.creatures.cats[0].state,
			catAt: v.creatures.cats[0] && [+v.creatures.cats[0].x.toFixed(1), +v.creatures.cats[0].z.toFixed(1)],
			bunches: v.fruit.bunches.length,
			bananasPerBunch: v.fruit.bunches.map((b) => b.bananas.length),
			pots: v.planting.pots.length,
		};
	});
	say(`garden: ${who.frogs} frogs on ${who.onDistinctStones} different stones, ${who.turtles} turtles, ${who.cats} cat, ` +
		`${who.bunches} bunches of ${[...new Set(who.bananasPerBunch)].join("/")} bananas, ${who.pots} planting pots`);
	if (who.frogs !== 5) fault(`there are ${who.frogs} frogs, and the pond has stones for five`);
	if (who.onDistinctStones !== who.frogs) fault("two frogs are sitting on the same stone");
	if (who.turtles !== 2) fault(`there are ${who.turtles} turtles, and the pond has two`);
	if (who.cats !== 1) fault(`there are ${who.cats} cats`);
	if (who.bunches !== 5) fault(`there are ${who.bunches} bunches of bananas`);
	if (who.bananasPerBunch.some((n) => n !== 6)) fault("a bunch is not six bananas");
	if (who.pots !== 4) fault(`there are ${who.pots} planting pots`);
	if (who.catState !== "nap") fault(`the cat is ${who.catState} at the start, and it should be asleep`);

	// 2. The pots are furniture: a person cannot stand in one, and can stand beside one.
	const pots = await page.evaluate(() => {
		const v = window.__villa;
		return v.planting.pots.map((p) => ({
			solid: !v.ground.free(p.at.x, p.at.z),
			level: +v.ground.heightAt(p.at.x, p.at.z).toFixed(2),
			beside: v.ground.free(p.at.x + 0.75, p.at.z),
			inReach: !!v.planting.nearest(p.at.x + 0.75, p.at.z),
		}));
	});
	say(`pots: ${pots.filter((p) => p.solid).length} solid, ${pots.filter((p) => p.beside).length} with free ground beside them, ` +
		`${pots.filter((p) => p.inReach).length} within reach from there, at heights ${[...new Set(pots.map((p) => p.level))].join(",")}`);
	if (pots.some((p) => !p.solid)) fault("a planting pot can be walked through");
	if (pots.some((p) => !p.beside)) fault("there is no free ground beside a planting pot to stand on");
	if (pots.some((p) => !p.inReach)) fault("a planting pot cannot be reached from the ground beside it");

	// 3. The cat wakes when the visitor comes to it, and follows.
	await page.evaluate(() => {
		const v = window.__villa;
		const c = v.creatures.cats[0];
		v.camera.position.set(c.home.x - 1.4, 1.6, c.home.z + 1.9);
	});
	await wait(3000);
	const cat = await page.evaluate(() => {
		const c = window.__villa.creatures.cats[0];
		return { state: c.state, awake: +c.awake.toFixed(2), legL: +c.nodes.legs.frontL.rotation.x.toFixed(2) };
	});
	say(`cat with the visitor beside it: ${cat.state}, awake ${cat.awake}, front leg ${cat.legL}`);
	if (cat.state === "nap" || cat.awake < 0.5) fault("the cat did not wake with the visitor standing beside it");

	// 4. The showers: two a day, and dry between them.
	// A pot, worked the way a visitor works it: stand beside it, plant, water, wait for it to grow, then pick the flower off.
	// The day is thirty seconds long here, so six villa hours of damp soil is about eight real seconds.
	await page.evaluate(() => {
		const v = window.__villa;
		const p = v.planting.pots[1];
		v.camera.position.set(p.at.x + 0.75, 1.74, p.at.z);
	});
	await page.keyboard.press("KeyP");
	await page.keyboard.press("KeyH");
	// Wait for the plant rather than for nine seconds: growth needs six villa hours, which is seven and a half seconds at this
	// day length, and a fixed sleep that lands a little early fails on a slow frame and passes on a fast one.
	await page.waitForFunction(() => window.__villa.planting.pots[1].growth > 0.9, null, { timeout: 30000 }).catch(() => {});
	const grown = await page.evaluate(() => {
		const p = window.__villa.planting.pots[1];
		return { planted: p.planted, growth: +p.growth.toFixed(2), flower: p.flower.isEnabled() };
	});
	// The watering can: the recorded trickle is a name with a recording and no synthesised voice, and it could not be played at
	// all until that guard was changed. Ask it, so a later edit that puts the guard back is caught here.
	const soundPlayed = await page.evaluate(() => { const v = window.__villa; return { armed: typeof v.sound.play === "function", trickle: v.sound.play("trickle", { x: 0, y: 1, z: 0 }, 2.2) }; });
	say(`watering sound: the ear is ${soundPlayed.armed ? "there" : "MISSING"} and the trickle ${soundPlayed.trickle ? "plays" : "did not play"}`);
	if (!soundPlayed.trickle) fault("the recorded trickle does not play when a pot is watered");
	await page.keyboard.press("KeyG");
	await wait(500);
	const picked = await page.evaluate(() => {
		const p = window.__villa.planting.pots[1];
		return { growth: +p.growth.toFixed(2), flower: p.flower.isEnabled(), inDish: p.pickedFlowers.length };
	});
	say(`pot loop: planted ${grown.planted}, grown to ${grown.growth} in flower=${grown.flower}; after G it is ${picked.growth} with flower=${picked.flower}, and the dish holds ${picked.inDish}`);
	if (!grown.planted) fault("P did not put a seedling in the pot beside the visitor");
	// A little under the line the wait uses, so the check cannot fail on the frame it stopped at: the wait returns the moment
	// growth passes 0.9, and 0.8999 read a frame later would have named a fault that does not exist.
	if (grown.growth < 0.85) fault(`the watered plant only grew to ${grown.growth}`);
	if (!grown.flower) fault("a grown plant has no flower");
	if (picked.growth > 0.6) fault(`G did not pick the flower: the plant is still at ${picked.growth}`);
	if (picked.flower) fault("the flower is still on after picking it");
	if (picked.inDish !== 1) fault(`the picked flower did not go into the dish: it holds ${picked.inDish}`);

	// Feeding the koi (`K`). This is the one key on the hint line whose whole point is being somewhere, so it is weighed
	// here rather than by `tools/keys.js`, which presses the keys that work from anywhere.
	const byPond = await page.evaluate(() => {
		const v = window.__villa;
		const p = v.pond.plan;
		v.camera.position.set(p.x0 - 1.2, 1.74, p.cz); // the west bank, a pace and a half from the water's edge
		return { fish: v.koi.koi.length };
	});
	await wait(900);
	await page.keyboard.press("KeyK");
	await wait(1200);
	const thrown = await page.evaluate(() => {
		const f = window.__villa.koi.food;
		return { left: +f.left.toFixed(1), at: f.at ? { x: +f.at.x.toFixed(2), z: +f.at.z.toFixed(2) } : null };
	});
	if (!thrown.at || thrown.left <= 0) {
		fault(`K at the pond threw nothing: ${thrown.left} seconds of food at ${JSON.stringify(thrown.at)}`);
	} else {
		// What the mechanism actually promises (`src/koi.js`): while the food is live every fish re-aims at a spot
		// within about half a metre of the crumbs, once a second or so, at its own slow speed. A fish starting at the
		// far rim of a five-metre pond cannot get there inside the fourteen seconds the crumbs last, so "arrives" is
		// the wrong rule — it faults a healthy shoal that happened to be on the wrong side. What has to be true is
		// that the shoal closes on the crumbs and answers them at all.
		const watch = await page.evaluate(async (where) => {
			const v = window.__villa;
			const samples = [];
			const t0 = performance.now();
			await new Promise((res) => {
				const tick = () => {
					const d = v.koi.koi.map((k) => Math.hypot(k.x - where.x, k.z - where.z));
					samples.push({
						mean: d.reduce((a, b) => a + b, 0) / d.length,
						nearest: Math.min(...d),
						feeding: v.koi.koi.filter((k) => k.state === "feed").length,
					});
					if (performance.now() - t0 < 12000) setTimeout(tick, 400);
					else res();
				};
				tick();
			});
			const first = samples[0];
			const last = samples[samples.length - 1];
			return {
				first: { mean: +first.mean.toFixed(2), nearest: +first.nearest.toFixed(2) },
				last: { mean: +last.mean.toFixed(2), nearest: +last.nearest.toFixed(2) },
				bestNearest: +Math.min(...samples.map((s) => s.nearest)).toFixed(2),
				mostFeeding: Math.max(...samples.map((s) => s.feeding)),
				frames: samples.length,
			};
		}, thrown.at);
		say(`feeding: crumbs at (${thrown.at.x}, ${thrown.at.z}), ${thrown.left}s of interest in them; over twelve seconds the shoal of ${byPond.fish} came from ${watch.first.mean} m off on average to ${watch.last.mean}, the closest any fish got was ${watch.bestNearest} m (from ${watch.first.nearest}), and ${watch.mostFeeding} of them were in their feeding state at the busiest moment`);
		if (watch.frames < 10) fault(`only ${watch.frames} readings of the shoal in twelve seconds — nothing was really weighed`);
		if (watch.bestNearest > watch.first.nearest - 0.4) fault(`no fish came for the crumbs: the nearest was ${watch.first.nearest} m off when they landed and got no closer than ${watch.bestNearest} m`);
		if (watch.mostFeeding < Math.max(1, Math.ceil(byPond.fish / 2))) fault(`the shoal did not answer the crumbs: ${watch.mostFeeding} of ${byPond.fish} fish were in their feeding state at the busiest moment`);
	}

	// The two showers and the drying between them, asked of the module that decides it rather than by waiting for one.
	const weather = await page.evaluate(async () => {
		const mod = await import("/villa/src/rain.js");
		return {
			at10: +mod.rainAt(10.0).toFixed(2),
			at12: +mod.rainAt(12.0).toFixed(2),
			at15: +mod.rainAt(15.5).toFixed(2),
			wet161: +mod.wetAt(16.1).toFixed(2),
			dry18: +mod.wetAt(18.5).toFixed(2),
		};
	});
	say(`weather: rain at 10.0 is ${weather.at10}, at 12.0 is ${weather.at12}, at 15.5 is ${weather.at15}; wet at 16.1 is ${weather.wet161} and at 18.5 is ${weather.dry18}`);
	if (weather.at10 < 0.9) fault("the morning shower is not falling at ten o'clock");
	if (weather.at12 > 0.05) fault("it is still raining at noon");
	if (weather.at15 < 0.9) fault("the afternoon shower is not falling at half past three");
	if (weather.wet161 < 0.9) fault("the garden is not wet at the end of the afternoon shower");
	if (weather.dry18 > 0.05) fault("the garden has not dried by half past six");

	// Rain breaks the water. Two basins keep rings of their own and the shark and the koi spend them as well, so the question is
	// put to the rain's own count of the rings it has spent. The hour is HELD at half past three while the counting is done: at a
	// thirty-second day the clock runs out of the shower before the rain has finished ramping up, which is how this check first
	// reported nought rings in a shower and was believed for a moment.
	const ringsWet = await page.evaluate(async () => {
		const v = window.__villa;
		// Hold the clock inside the shower and WAIT until the strength is really there. Counting from the first frame caught the
		// ramp-up and read two rings in three seconds where six or nine are being spent — a flake in the check, not in the rain.
		for (let i = 0; i < 40 && v.rain.state.strength < 0.5; i++) {
			v.day.set(15.6);
			await new Promise((r) => setTimeout(r, 100));
		}
		const start = v.rain.state.rings;
		const t0 = performance.now();
		while (performance.now() - t0 < 3000) {
			v.day.set(15.6);
			await new Promise((r) => setTimeout(r, 150));
		}
		return v.rain.state.rings - start;
	});
	const ringsDry = await page.evaluate(async () => {
		const v = window.__villa;
		// Let it stop first: the strength takes a third of a second to fall, and a ring spent in that tail is the rain leaving,
		// not the rain still falling.
		for (let i = 0; i < 8; i++) { v.day.set(12.0); await new Promise((r) => setTimeout(r, 150)); }
		const start = v.rain.state.rings;
		const t0 = performance.now();
		while (performance.now() - t0 < 2000) {
			v.day.set(12.0);
			await new Promise((r) => setTimeout(r, 150));
		}
		return v.rain.state.rings - start;
	});
	say(`rain on the water: ${ringsWet} rings spent in three seconds of shower, ${ringsDry} in two seconds of dry`);
	if (ringsWet < 3) fault(`the rain is not breaking the water: it spent ${ringsWet} rings in three seconds`);
	if (ringsDry > 0) fault(`the rain spent ${ringsDry} rings while it was dry`);
	// The monk walks the south path at dawn and is gone by noon. The hour is SET rather than waited for, which is what the
	// day's own key does.
	if (!(await page.evaluate(() => !!window.__villa.visitor))) fault("there is no monk in the scene at all");
	// The hour is set and read at once: at a thirty-second day the clock moves about a villa hour a second, and a wait of a
	// second and a half puts the reading past dawn and reports the monk missing when he is not. Measured twice.
	// The hour is HELD at six while he is read, not set once: at a thirty-second day the clock runs past the end of his walk in a
	// second and a half, so a single set with a wait is a race the check loses on a slow frame. It failed exactly that way once.
	const atDawn = await page.evaluate(async () => {
		const v = window.__villa;
		for (let i = 0; i < 14; i++) { v.day.set(6.0); await new Promise((r) => setTimeout(r, 100)); }
		return { out: v.visitor.state.out, z: v.visitor.state.z };
	});
	// Same treatment at noon, and for a second reason: he fades out over about half a second, so a read 300 ms after the hour
	// changes catches him still on his way out and reports him walking at noon. Held for a second, he is gone.
	const atNoon = await page.evaluate(async () => {
		const v = window.__villa;
		for (let i = 0; i < 10; i++) { v.day.set(12.0); await new Promise((r) => setTimeout(r, 100)); }
		return { out: v.visitor.state.out };
	});
	say(`monk: at six he is ${atDawn.out ? "out" : "not out"} at z ${atDawn.z}, at noon ${atNoon.out ? "still out" : "gone"}`);
	if (!atDawn.out) fault("the monk is not on the path at six in the morning");
	// From the corner by the house (z 17.6) all the way into the boundary hedge (z 26.6): he walks off the paving and on
	// across the lawn to disappear in the planting, which is where the first version of him went wrong.
	if (atDawn.z < 17 || atDawn.z > 27) fault(`the monk is at z ${atDawn.z}, which is not on his way south`);
	if (atNoon.out) fault("the monk is still walking at noon");

	await page.close();
}

// ---------------------------------------------------------------- the museum
{
	const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
	page.on("pageerror", (e) => fault(`museum page error: ${e.message}`));
	await page.goto(`${base}?still=1&down=1`, { waitUntil: "load", timeout: 120000 });
	await page.waitForFunction(() => window.__villa && window.__villa.museum, null, { timeout: 120000 });
	// The hall's two new cases, waited for rather than slept on: they are built with the room, and three seconds is enough on this
	// machine and a guess anywhere else.
	await page.waitForFunction(() => window.__villa.scene.transformNodes.some((n) => n.name === 'museumTurtle') && window.__villa.scene.transformNodes.some((n) => n.name === 'museumCat'), null, { timeout: 30000 }).catch(() => {});
	const hall = await page.evaluate(() => {
		const v = window.__villa;
		const names = v.scene.transformNodes.map((n) => n.name);
		return { turtle: names.includes("museumTurtle"), cat: names.includes("museumCat") };
	});
	say(`museum: turtle case ${hall.turtle ? "present" : "MISSING"}, cat case ${hall.cat ? "present" : "MISSING"}`);
	if (!hall.turtle) fault("the museum has no turtle");
	if (!hall.cat) fault("the museum has no cat");
	await page.close();
}

await browser.close();
if (faults.length) {
	console.log(`\n${faults.length} fault(s):`);
	for (const f of faults) console.log(`  ${f}`);
	process.exit(1);
}
console.log("\nthe Villa is alive: every creature, fruit, pot, shower, monk and museum case answers");
