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
			await page.keyboard.press("r");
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
	assert.deepEqual(problems, []);
} finally {
	await browser.close();
}
