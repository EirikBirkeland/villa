// Exercise the walk at different frame rates, including a whole crossing in one frame.
import { launchBrowser } from "./browser.js";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const base = process.argv[2] || "http://localhost:8090/villa";
const { browser } = await launchBrowser();
try {
	const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	await page.goto(base + "/index.html?daylen=0&rain=0&hour=16");
	await page.waitForFunction(() => window.__villa && __villa.scene.getFrameId() > 4, null, { timeout: 120000 });
	await page.keyboard.press("c");
	await page.evaluate(() => __villa.sound.loadRecordings());
	const result = await page.evaluate(() => {
		const { walk, camera, ground, stream, pond, pool, sound, scene } = __villa;
		const check = (ok, why) => { if (!ok) throw Error(why); };
		const key = (code, pressed) => window.dispatchEvent(new KeyboardEvent(pressed ? "keydown" : "keyup", { code }));
		function move(code, frames, seconds) {
			key(code, true);
			for (let $_ = 0; $_ < frames; $_++) walk.step(seconds / frames);
			key(code, false);
		}
		function stand(x, z) {
			camera.position.set(x, 1.6, z);
			camera.rotation.set(0, -Math.PI / 2, 0);
			walk.settle();
		}
		const steps = [];
		const play = sound.play;
		sound.play = (what, at, loud) => {
			if (what !== "wade") return play(what, at, loud);
			const water = stream.footingAt(at.x, at.z);
			check(water.wet && water.waterY === at.y, "splash outside the water");
			steps.push(loud);
			// Render the first one, then leave the real-time voice budget alone.
			return steps.length === 1 && play(what, at, loud);
		};

		stand(-18.45, 3);
		walk.step(1);
		check(walk.crouched() && Math.abs(camera.position.y - 0.92) < 0.01, "C did not crouch");
		check(sound.recordingSeconds("wade") > 2, sound.recordingError || "missing footsteps");
		move("KeyW", 200, 3.4);
		check(camera.position.x < -23.9 && steps.length >= 3 && steps.every(gain => gain < 1), "quiet crossing");
		check(sound.voices > 0, "the mixer refused the splash");
		key("KeyC", true);
		key("KeyC", true);
		key("KeyC", false);
		walk.step(1);
		check(!walk.crouched() && Math.abs(camera.position.y - 1.6) < 0.01, "standing or key repeat");

		for (const [x, z] of [[-19.85, -16], [-21.05, -6], [-21.33, 3], [-20.53, 8]]) {
			const depth = stream.footingAt(x, z).waterY - ground.heightAt(x, z);
			check(depth > 0.049 && depth <= 0.1, "depth at z=" + z + " was " + depth);
			stand(x + 2.6, z);
			for (const frames of [60, 12, 1]) {
				for (const code of ["KeyW", "KeyS"]) {
					const before = steps.length;
					move(code, frames, 5.2 / 5.5);
					const expected = x + (code === "KeyW" ? -2.6 : 2.6);
					check(Math.abs(camera.position.x - expected) < 0.01, "blocked at z=" + z);
					check(steps.length > before && steps.length <= before + 3, "footfalls at z=" + z);
				}
			}
		}
		stand(-18.45, 3);
		key("ShiftLeft", true);
		move("KeyW", 7, 0.58);
		key("ShiftLeft", false);
		check(steps.at(-1) > 1, "no running splash");
		stand(-21.35, 3);
		const before = steps.length;
		walk.step(1);
		stand(-18.45, 3);
		move("KeyD", 30, 0.25);
		walk.fly(true);
		move("KeyW", 40, 0.7);
		check(steps.length === before, "stationary, dry or flying splash");
		stream.animate(2, 1);
		check(!scene.meshes.some(m => m.isVisible && m.name.startsWith("wadingRipple")), "ripple stayed on screen");
		check(!ground.free(pond.plan.cx, pond.plan.cz) && !ground.free(pool.bounds.cx, pool.bounds.cz), "basin opened");
		sound.play = play;
		sound.toggle();
		check(!sound.play("wade", camera.position), "mute");
		return steps.length;
	});
	if (errors.length) throw Error(errors.join("\n"));
	console.log("Walked four crossings both ways, crouched and ran. Checked " + result + " wet footsteps and dry, idle and flying silence.");
} finally {
	await browser.close();
}
