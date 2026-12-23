// Run against npm start. VILLA_URL can point at a release instead.
// CHROME may name a local Chromium executable if Playwright has no bundled browser.
import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";
import { GPU_FLAGS } from "./browser.js";
import { crabs, original, variants } from "../src/guardian-library.js";

const base = new URL(process.env.VILLA_URL || "http://localhost:8090/");
base.search = "?daylen=0&hour=7&rain=0&fps=max";
const browser = await chromium.launch({
	executablePath: process.env.CHROME,
	args: [...GPU_FLAGS, "--ignore-gpu-blocklist", "--hide-scrollbars"],
});
try {
	const page = await browser.newPage({viewport: {width: 1920, height: 1080}});
	const problems = [], audio = [];
	page.on("pageerror", e => problems.push(e.message));
	page.on("console", m => { if (m.type() === "error") problems.push(m.text().slice(0, 160)); });
	page.on("response", response => {
		if (response.status() >= 400) problems.push(response.url());
		if (response.url().includes("/sounds/guardians/")) audio.push(response.url());
	});
	// Older builds remembered an unfinished round across reloads. This tab
	// last saw the Orchid Reaper, so the old code would start with the manta.
	await page.addInitScript(() => {
		sessionStorage.setItem("villa.pool.rotation.3", JSON.stringify(["manta-a", "elephant-b", "tiger-a", "mantis-b"]));
	});
	await page.goto(base.href, {waitUntil:"domcontentloaded"});
	await page.waitForFunction(() => !!window.__villa && !document.querySelector("#arrival"), null, {timeout:60000});
	const renderer = await page.evaluate(() => window.__villa.engine.getGlInfo().renderer);
	assert.doesNotMatch(renderer, /swiftshader|llvmpipe|software/i);
	console.log(renderer);
	const shot = id => page.screenshot({path:"pictures/by-pool-" + id + ".png"});
	const resources = () => page.evaluate(() => {
		const s = window.__villa.scene;
		return [s.meshes.length, s.transformNodes.length, s.materials.length, s.textures.length, s.skeletons.length];
	});
	const pose = async (id, t) => {
		const ok = await page.evaluate(([id,t]) => window.__villa.guardian.play(id, id, t, true), [id,t]);
		assert(ok, "Could not load " + id);
		await page.waitForTimeout(270);
	};
	assert.equal(audio.length, 0);
	await page.keyboard.press("j");
	await page.waitForFunction(() => window.__villa.guardian.time > 0.1);
	await page.keyboard.press("r");
	assert.equal(await page.evaluate(() => window.__villa.guardian.state), "awake", "R interrupted the encounter");
	await page.keyboard.press("j");
	const piston = () => page.evaluate(() => window.__villa.scene.getTransformNodeByName("Spring seal piston").position.y);
	const top = await piston();
	const order = [];
	const expected = [original, "kraken-b", "mantis-a", "manta-a", "elephant-b", "tiger-a", "mantis-b"];
	const count = expected.length;
	for (let i = 0; i < count * 2; i++) {
		// Cross the actual seal. Check both axes on every draw.
		await page.evaluate(() => {
			const { camera } = window.__villa;
			camera.position.set(0, 1.74, 13.45);
			camera.rotation.set(-.16, Math.PI, 0);
		});
		await page.waitForFunction(last => {
			const g = window.__villa.guardian;
			return g.state === "awake" && !g.loading && g.selected !== last;
		}, order.at(-1) ?? null, {timeout:5000});
		const id = await page.evaluate(() => {
			const { guardian:g, sound } = window.__villa;
			if (g.music !== g.selected || g.problem || sound.context.state !== "running") throw Error("Music mismatch");
			if (!document.querySelector("#guardians").hidden) throw Error("The plate opened the picker");
			return g.selected;
		});
		// The Spring Guardian and his score are preloaded at startup.
		assert.equal(id, expected[i % count], "Unexpected guardian on crossing " + (i + 1));
		assert.equal(audio.length, i - Math.floor(i / count));
		if (id !== original) assert(audio.at(-1)?.endsWith("/" + id + ".mp3"));
		order.push(id);
		if (!i) {
			await page.waitForFunction(() => window.__villa.guardian.time >= 4.45);
			await shot("rise");
			await page.waitForFunction(() => window.__villa.guardian.time >= 6.25);
			assert.equal(await page.locator("#guardian-intro h2").textContent(), "The Spring Guardian");
			await shot("arrival");
			assert(top - await piston() > .09, "The seal should stay down underfoot");
		}
		await page.evaluate(() => {
			const {camera} = window.__villa;
			camera.position.set(0,1.74,14.86);
			camera.rotation.set(-.135, Math.PI, 0);
		});
		await pose(id, 9);
		await shot(id);
		if (!i) {
			await page.waitForTimeout(200);
			assert(Math.abs(top - await piston()) < .001, "The seal should rise on leaving");
		}
		if (i % 2 === 0) {
			// Re-enter during the score. Merely standing still on the
			// seal must not have drawn another creature.
			await page.evaluate(id => window.__villa.guardian.play(id,id,12), id);
		} else {
			await page.keyboard.press("j");
		}
		await page.waitForTimeout(90);
	}
	console.log("Seal order", order);
	// The other guardians are still available through the panel.
	for (const id of variants) {
		if (!order.includes(id)) await pose(id, 9);
		if (crabs.includes(id)) {
			const { music, triangles } = await page.evaluate(() => {
				const { guardian } = window.__villa;
				return { music: guardian.music, triangles: guardian.triangles };
			});
			assert.equal(music, original);
			assert(triangles >= 2e6 && triangles < 2.1e6);
		}
	}
	await pose(original, 9);
	const before = await resources();
	await pose("kraken-a", 9);
	await pose(original, 9);
	const after = await resources();
	console.log("Complete rotation, original restored. Resources", before, after);
	assert.deepEqual(before, after);
	// Advance the fight in single frames. Let the simulation keep time so
	// waiting for the GPU or for a song to load cannot change a hit.
	await page.evaluate(async id => {
		const {engine, guardian, camera, scene, walk, sound, bite} = window.__villa;
		engine.stopRenderLoop();
		sound.arm = () => null;
		const check = (ok, message) => { if (!ok) throw Error(message + " at " + guardian.time); };
		const place = (x, z) => { camera.position.set(x, 1.74, z); walk.settle(); };
		const advance = end => {
			while (guardian.state === "awake" && guardian.time < end - 1e-6) guardian.step(1 / 60);
		};
		const start = async () => {
			place(0, 14.86);
			bite.sting = 0;
			check(await guardian.summon(id, id), "Could not start the battle");
		};
		await start();
		const mesh = name => scene.getMeshByName(name);
		const young = mesh("Young scorpion");
		const screams = sound.recording("scorpions");
		check(screams && Math.abs(screams.duration - 5.6) < 0.01, "Missing scorpion voices");
		check(sound.recording("shot")?.numberOfChannels === 2 && sound.recording("augDraw"), "Missing AUG audio");
		const beam = mesh("Stinger beam");
		advance(8.05);
		check(beam.isEnabled() && !bite.sting, "Beam should grow before it can kill");
		while (!bite.sting && guardian.time < 11) guardian.step(1 / 60);
		const contact = guardian.time;
		advance(contact + 1.98);
		check(guardian.state === "awake", "Beam killed early");
		advance(contact + 2.03);
		check(guardian.state === "defeated" && !young.isEnabled() && !beam.isEnabled(), "Beam did not end the fight");
		const defeat = document.querySelector("#spring-defeat");
		defeat.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyR", bubbles: true }));
		check(guardian.state === "defeated" && !defeat.querySelector("kbd"), "R should not retry");
		defeat.querySelector("button").click();

		await start();
		advance(10.65);
		check(bite.sting > 0, "Expected contact before the dodge");
		place(1.7, 14.86);
		advance(10.83);
		place(0, 14.86);
		advance(12.55);
		const bubble = mesh("Breath bubble 0");
		check(guardian.state === "awake" && !beam.isEnabled() && bubble.isEnabled(), "Exposure carried across a dodge");
		advance(13);
		const startPos = bubble.position.clone();
		const startZ = young.position.z;
		advance(13.2);
		const speed = BABYLON.Vector3.Distance(bubble.position, startPos) / 0.2;
		check(bubble.isEnabled() && Math.abs(speed - 12) < 0.2, "Bubble speed " + speed);
		advance(13.4);
		check(young.position.z > startZ && young.isEnabled() && mesh("Young scorpion 1").isEnabled(), "No pursuit");
		advance(15.3);
		place(young.position.x, young.position.z);
		advance(15.53);
		check(young.scaling.y < 0.1, "Scorpion did not flatten");
		advance(16.3);
		check(!young.isEnabled(), "Scorpion survived being stepped on");
		place(1.3, 9.1);
		advance(16.48);
		place(1.3, 11.4);
		advance(17.8);
		check(guardian.state === "awake", "Backstep failed");
		place(-1.3, 9.1);
		advance(18.25);
		check(guardian.state === "defeated", "Pincer missed a stationary target");
		document.querySelector("#spring-defeat button").click();

		// Retreat into the garden with one shot airborne, a second
		// forming at the mouth and both young on the terrace.
		await start();
		advance(9);
		place(3, 19);
		advance(12.6);
		place(0, 19.96);
		advance(13.5);
		const beforeEdge = [bubble.position.z, young.position.z];
		place(0, 20.54);
		advance(13.8);
		check(bubble.isEnabled() && bubble.position.z > beforeEdge[0] + 3.3, "Bubble lost at terrace edge");
		check(young.isEnabled() && young.position.z > beforeEdge[1] + 0.42, "Pursuit lost at terrace edge");
		place(0, 21.5);
		advance(14.6);
		check(mesh("Breath bubble 1").isEnabled(), "Unfinished cast vanished during retreat");
		advance(17.8);
		check(!bubble.isEnabled() && young.isEnabled(), "Shot should land while the young keep chasing");
		advance(42);
		check(young.isEnabled(), "Pursuit ended before the Guardian withdrew");
		advance(49.2);
		check(guardian.state === "rest" && !young.isEnabled(), "Encounter did not clean up at the end");

		// A round hits only the young scorpion at the centre of the view.
		await start();
		advance(9);
		place(3, 15.6);
		advance(12.4);
		place(0, 15.6);
		advance(13.72);
		const gun = window.__villa.gun;
		gun.arm(true);
		camera.setTarget(young.position.add(new BABYLON.Vector3(0, 0.165, 0.072)));
		camera.getViewMatrix(true);
		for (const part of scene.meshes) {
			if (part.metadata?.onBulletHit) part.computeWorldMatrix(true);
		}
		const rounds = gun.rounds;
		const look = camera.rotation.clone();
		gun.shoot();
		gun.animate(1 / 60);
		const rifle = scene.getTransformNodeByName("gun");
		check(gun.rounds === rounds + 1 && mesh("Spent brass").isEnabled(), "AUG failed to cycle");
		check(rifle.position.z < 0.38 && camera.rotation.equals(look), "Recoil moved the camera or missed the rifle");
		for (let i = 0; i < 72; i++) gun.animate(1 / 60);
		check(!mesh("Spent brass").isEnabled() && Math.abs(rifle.position.z - 0.4) < 0.001, "AUG did not settle");
		const burst = mesh("Scorpion burst");
		check(!young.isEnabled() && burst.isEnabled(), "AUG missed a direct hit");
		check(mesh("Young scorpion 1").isEnabled(), "One shot killed two scorpions");
		advance(18.1);
		check(!young.isEnabled() && !burst.isEnabled(), "Scorpion or debris remained");
		gun.arm(false);
		guardian.stop();
		await guardian.play(id, id, 11.9, true);
		guardian.step(1 / 60);
		check(!beam.isEnabled() && !young.isEnabled(), "Attack in the showcase");
	}, original);
	assert.deepEqual(problems, []);
} finally {
	await browser.close();
}
