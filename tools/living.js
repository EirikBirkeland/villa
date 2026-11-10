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
	await page.goto(`${base}?float=1&daylen=120&hour=9.6`, { waitUntil: "load", timeout: 120000 });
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

	// The monk walks the south path at dawn and is gone by noon. The hour is SET rather than waited for, which is what the
	// day's own key does.
	if (!(await page.evaluate(() => !!window.__villa.visitor))) fault("there is no monk in the scene at all");
	await page.evaluate(() => window.__villa.day.set(6.0));
	await wait(1500);
	const atDawn = await page.evaluate(() => {
		const v = window.__villa;
		return { out: v.visitor.state.out, z: v.visitor.state.z };
	});
	await page.evaluate(() => window.__villa.day.set(12.0));
	await wait(1500);
	const atNoon = await page.evaluate(() => ({ out: window.__villa.visitor.state.out }));
	say(`monk: at six he is ${atDawn.out ? "out" : "not out"} at z ${atDawn.z}, at noon ${atNoon.out ? "still out" : "gone"}`);
	if (!atDawn.out) fault("the monk is not on the path at six in the morning");
	if (atDawn.z < 17 || atDawn.z > 21.5) fault(`the monk is at z ${atDawn.z}, which is not on the south path`);
	if (atNoon.out) fault("the monk is still walking at noon");

	await page.close();
}

// ---------------------------------------------------------------- the museum
{
	const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
	page.on("pageerror", (e) => fault(`museum page error: ${e.message}`));
	await page.goto(`${base}?still=1&down=1`, { waitUntil: "load", timeout: 120000 });
	await page.waitForFunction(() => window.__villa && window.__villa.museum, null, { timeout: 120000 });
	await wait(3000);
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
