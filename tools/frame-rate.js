// Run with node tools/frame-rate.js. Exercise Babylon's frame limiter and
// delta clock against synthetic display refreshes, without a browser.
import assert from "node:assert/strict";
import "../vendor/babylon/babylon.js";
import { setFrameRate } from "../src/frame-rate.js";

BABYLON.Logger.LogLevels = BABYLON.Logger.ErrorLogLevel;
let now, next, request = 0;
globalThis.performance = { now: () => now };
globalThis.window = {
	performance,
	addEventListener() {},
	removeEventListener() {},
	requestAnimationFrame(fn) { next = fn; return ++request; },
	cancelAnimationFrame(id) { if (id === request) next = null; },
};

function run(hz, work, choice) {
	const refresh = 1000 / hz;
	const origin = 10000;
	now = origin;
	const engine = new BABYLON.NullEngine();
	setFrameRate(engine, choice);
	const caps = [engine.maxFPS ?? "max"];
	let draws = 0, delta = 0, last;
	engine.runRenderLoop(() => {
		if (draws++) delta += engine.getDeltaTime();
		last = now;
		now += work((now - origin) / 1000, draws);
	});
	for (let time = origin; time < origin + 20000;) {
		now = time;
		next(Math.round(time * 10) / 10);
		const cap = engine.maxFPS ?? "max";
		if (caps.at(-1) !== cap) caps.push(cap);
		// A late draw misses the next display refresh.
		time += refresh * Math.max(1, Math.ceil((now - time) / refresh));
	}
	engine.stopRenderLoop();
	engine.dispose();
	assert.ok(Math.abs(delta - (last - origin)) < 1, "simulation clock drift");
	return { caps, fps: Math.round(draws / 20) };
}

for (const hz of [60, 90, 120, 144, 165, 240]) {
	const result = run(hz, () => 3);
	assert.equal(result.fps, hz);
	assert.equal(result.caps.at(-1), hz <= 120 ? hz : "max");
}
for (const limit of [60, 90, 120, "max"]) {
	assert.equal(run(165, () => 3, String(limit)).fps, limit === "max" ? 165 : limit);
}
console.log("Passed 60–240 Hz, all manual limits and simulation timing.");
assert.deepEqual(run(165, (_, i) => i === 300 ? 300 : 3).caps, ["max"]);
assert.deepEqual(run(165, () => 8).caps, ["max", 60]);
assert.deepEqual(run(165, t => t < 6 ? 16 : 3).caps, ["max", 60, 90, 120, "max"]);
console.log("Passed one stall, repeated misses and recovery to 165 fps.");
