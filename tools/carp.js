// node tools/carp.js — swim several minutes in the real pond, then check the smaller display tanks.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

globalThis.BABYLON = createRequire(import.meta.url)("babylonjs");
const { buildKoi, koiSpecs } = await import("../src/koi.js");
const { buildPond } = await import("../src/pond.js");
const { buildStream } = await import("../src/stream.js");
const { inletBoundary, lips } = await import("../src/carp-swim.js");
const scene = new BABYLON.Scene(new BABYLON.NullEngine());
const camera = new BABYLON.FreeCamera("observer", new BABYLON.Vector3(0, 2, -40), scene);
const mats = new Proxy({}, {
	get(materials, name) {
		return materials[name] ||= new BABYLON.PBRMaterial(String(name), scene);
	},
});
const pond = buildPond(scene, mats, null);
const { plan, splash } = pond;
const stream = buildStream(scene, mats, null, { pond });
const inlet = inletBoundary(plan, stream);
assert(inlet(-20) > 13.95);
plan.inlet = inlet;
const { cx, cz, x0, x1, z0, z1 } = plan;
let bank = { x: cx + 0.02, z: cz + 1.15 };
let sips = 0;
let lastSip = -Infinity;
let time = 0;
const school = buildKoi(scene, mats, {
	plan, splash, preview: true, visitor: () => bank,
	sip(x, z) {
		const hunter = school.koi.find(f => f.state === "hunt");
		const mouth = lips(hunter);
		assert(Math.hypot(x - bug.x, z - bug.z, mouth.depth) < hunter.long * 0.052);
		assert(hunter.gulp > 0.51);
		assert(time - lastSip > 9);
		lastSip = time;
		sips++;
	},
});
const { bug } = school;

function contained(fish, p) {
	const { x, y, z } = fish.root.position;
	const half = fish.long / 2;
	assert(x - half > p.x0 && x + half < p.x1);
	assert(z - half > p.z0 && z + half < p.z1);
	assert(y > p.floorY && y < p.waterY);
	assert(Number.isFinite(fish.yaw + fish.pitch + fish.bank));
}

function swim(seconds) {
	const stop = time + seconds;
	const intervals = [1 / 120, 1 / 60, 1 / 16, 1 / 30, 0.17];
	let frame = 0;
	while (time < stop) {
		const dt = intervals[frame++ % intervals.length];
		time += dt;
		school.animate(time, dt);
		for (const f of school.koi) {
			contained(f, plan);
			const mouth = lips(f);
			assert(mouth.z > inlet(mouth.x));
		}
		assert.equal(sips, bug.catches);
		assert.equal(school.skater.root.isEnabled(), bug.visible);
		if (time - lastSip < 8) assert(!bug.visible);
		if (!bug.visible) continue;
		assert(bug.x > x0 && bug.x < x1 && bug.z > inlet(bug.x) + 0.05 && bug.z < z1);
		for (const pad of plan.lilies) {
			assert(Math.hypot(bug.x - pad.x, bug.z - pad.z) > pad.across * 0.5 + 0.05);
		}
	}
}

swim(5);
assert.equal(sips, 1);
swim(900);
assert(sips > 1);
assert(bug.escapes > 0);
console.log("Strider in fifteen minutes", sips, "catches,", bug.escapes, "escapes");
assert(!school.feed({ x: x1 + 1, z: cz }));
for (const [x, z] of [[x0 + 0.6, cz], [cx, z0 + 0.6], [x1 - 0.6, cz], [cx, z1 - 0.6]]) {
	bank = { x, z };
	assert(school.feed(bank));
	for (const m of scene.meshes) {
		if (m.name === "floatingPellet") assert(m.position.z > inlet(m.position.x));
	}
	swim(13.9);
	console.log("Bank", x, z, "pellets eaten", school.food.eaten);
	assert(school.food.eaten >= 9);
	swim(1);
	assert(!scene.meshes.some(m => m.name === "floatingPellet" && m.isVisible));
}

// Move in so the skin is updated too. Vertical movement of the whole
// animal would pass a position test even if the tail were perfectly rigid.
const basin = { cx: 0, cz: 0, x0: -1, x1: 1, z0: -0.55, z1: 0.55, waterY: 0.46, floorY: 0 };
camera.position.set(0, 1, 0);
const tank = buildKoi(scene, mats, { plan: basin, tank: true }, { specs: koiSpecs.slice(1, 3) });
assert(!tank.skater && !tank.feed({ x: 0, z: 0 }));
const tail = () => tank.koi[0].parts.TailFin.getVerticesData("position");
const start = Array.from(tail());
let sweep = 0;
for (let frame = 0; frame < 450; frame++) {
	tank.animate(frame / 12, 1 / 12);
	tank.koi.forEach(f => contained(f, basin));
	const posed = tail();
	for (let i = 0; i < posed.length; i += 3) sweep = Math.max(sweep, Math.abs(posed[i] - start[i]));
}
assert(sweep > 0.01);
console.log("Tank turn clear, lateral tail sweep", Math.round(sweep * 1000), "mm");
scene.dispose();
