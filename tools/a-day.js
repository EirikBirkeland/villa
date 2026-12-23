// a-day — one visitor's afternoon, end to end.
//
//   node tools/a-day.js
//
// `tools/living.js` asks each thing in isolation, at hours it sets by hand. This asks the other question: do they work in
// sequence, in the order a visitor meets them, with the clock running? It walks a visitor from the arrival stand to the planting
// pots, on to the bananas, into the afternoon shower and finally to dawn, and it asks each step the same way a person would know it
// had worked — did the plant grow, did the banana end up in the basket, is it raining and are there puddles, is the monk on his way.
//
// Every step prints one line and any step that fails sets the exit code. The clock is a twenty-second day, which is the only way a
// villa day fits in a run; each step holds the hour it cares about rather than racing it.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const flags = ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"];
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: flags });
const page = await browser.newPage({ viewport: { width: 900, height: 500 } });

const faults = [];
const say = (line) => console.log(line);
const check = (ok, line) => {
	say(`${ok ? "  ok  " : " FAULT"}  ${line}`);
	if (!ok) faults.push(line);
};

page.on("pageerror", (e) => faults.push(`page error: ${e.message}`));
page.on("console", (m) => {
	if (m.type() === "error") faults.push(`console error: ${m.text()}`);
});

await page.goto("http://localhost:8090/villa/index.html?pots=1&float=1&daylen=20&hour=9", { waitUntil: "load", timeout: 120000 });
await page.waitForFunction(() => window.__villa && window.__villa.creatures, null, { timeout: 120000 });

/** Hold the clock at an hour for a while, so a step that needs a particular light is not a race. */
const hold = (hour, ms) =>
	page.evaluate(
		async ([hour, ms]) => {
			const v = window.__villa;
			const t0 = performance.now();
			while (performance.now() - t0 < ms) {
				v.day.set(hour);
				await new Promise((r) => setTimeout(r, 100));
			}
		},
		[hour, ms],
	);

// 1. Arrival.
const arrival = await page.evaluate(() => {
	const v = window.__villa;
	return { eye: v.camera.position.asArray().map((n) => +n.toFixed(2)), ground: +v.ground.heightAt(2.4, 10.5).toFixed(2), meshes: v.scene.meshes.length };
});
check(Math.abs(arrival.ground - 0.14) < 0.01, `the visitor arrives on the paving at (${arrival.eye.join(", ")}), ground ${arrival.ground}`);

// 2. The planting pots: stand beside one, plant, water, wait for the flower.
const pot = await page.evaluate(() => {
	const v = window.__villa;
	const p = v.planting.pots[1];
	v.camera.position.set(p.at.x + 0.75, 1.74, p.at.z);
	return { at: [+p.at.x.toFixed(2), +p.at.z.toFixed(2)], reachable: !!v.planting.nearest(p.at.x + 0.75, p.at.z) };
});
await page.keyboard.press("KeyP");
await page.keyboard.press("KeyH");
await page.waitForFunction(() => window.__villa.planting.pots[1].growth > 0.9, null, { timeout: 30000 }).catch(() => {});
const grown = await page.evaluate(() => {
	const p = window.__villa.planting.pots[1];
	return { growth: +p.growth.toFixed(2), flower: p.flower.isEnabled() };
});
check(pot.reachable && grown.growth > 0.85 && grown.flower, `a pot at ${pot.at.join(", ")} planted, watered and grown to ${grown.growth} in flower=${grown.flower}`);

// ...and the flower goes in the dish.
await page.keyboard.press("KeyE");
await page.waitForTimeout(400);
const picked = await page.evaluate(() => window.__villa.planting.pots[1].pickedFlowers.length);
check(picked === 1, `the picked flower is in the dish (${picked})`);

// 3. The bananas: ripen one bunch, pick up what fell, and see it in the basket.
await hold(12, 200);
await page.evaluate(() => {
	const v = window.__villa;
	for (const b of v.fruit.bunches) { b.ripeness = 1; b.skin.albedoColor.set(0.78, 0.55, 0.035); for (const x of b.bananas) x.state = "ripe"; }
});
await page.waitForTimeout(4000);
const before = await page.evaluate(() => window.__villa.fruit.count());
await page.evaluate(() => {
	const v = window.__villa;
	const b = v.fruit.bunches[0];
	const fallen = b.bananas.find((x) => x.state === "fallen") || b.bananas[0];
	v.camera.position.set(fallen.mesh.position.x, 1.6, fallen.mesh.position.z + 0.4);
});
await page.keyboard.press("KeyE");
await page.waitForTimeout(500);
const after = await page.evaluate(() => window.__villa.fruit.count());
check(before.fallen > 0 && after.inBaskets > before.inBaskets, `bananas fell (${before.fallen}) and one went into a basket (${before.inBaskets} then ${after.inBaskets})`);

// 4. The afternoon shower: rain, puddles, rings on the water.
await hold(15.6, 2500);
const rain = await page.evaluate(() => {
	const v = window.__villa;
	return {
		raining: v.rain.state.raining,
		wet: v.rain.state.wet,
		puddles: v.scene.meshes.filter((m) => /^rainPuddle[0-9]+$/.test(m.name) && m.isEnabled()).length,
		rings: v.rain.state.rings,
	};
});
await page.waitForTimeout(1200);
const rings2 = await page.evaluate(() => window.__villa.rain.state.rings);
check(rain.raining && rain.wet > 0.5, `at half past three it is raining, the garden is wet (${rain.wet})`);
check(rain.puddles > 0, `${rain.puddles} puddles stand on the paving`);
check(rings2 > rain.rings, `rain is breaking the water (${rings2 - rain.rings} rings in a second)`);

// 5. Dawn: the monk on his way, and the garden dry.
await hold(6.0, 1500);
const dawn = await page.evaluate(() => {
	const v = window.__villa;
	return { out: !!v.visitor && v.visitor.state.out, z: v.visitor ? v.visitor.state.z : null, raining: v.rain.state.raining };
});
check(dawn.out && dawn.z > 17 && dawn.z < 27, `at six the monk is on his way south at z ${dawn.z}`);
check(!dawn.raining, "it is not raining at six in the morning");

await browser.close();
if (faults.length) {
	console.log(`\n${faults.length} fault(s) in the day.`);
	process.exit(1);
}
console.log("\nthe day works: arrival, pots, bananas, the shower and the dawn, in that order.");
