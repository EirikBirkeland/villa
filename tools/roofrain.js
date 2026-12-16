// roofrain — does it rain under a roof?
//
//   node tools/roofrain.js                 the Villa in this folder
//   node tools/roofrain.js <url>           any other copy of it, which is how it was proved
//
// The rain knows the roofs — every mesh called `roof` or `salaRoof` — and used to shove a drop that would fall
// inside one sideways out of the roof's footprint. The shove was half the rain box, 13 m, and the villa's roof is
// 17.6 m across, so the drop landed inside the same roof again and hung there. Measured on the copy as shipped,
// with a visitor standing on the covered gallery under that roof: 41 to 50 drops in the air under the roof, 3 of
// them within two metres of the visitor, the lowest an inch off the floor. After the fix: none.
//
// This counts drops, not pixels, and that is deliberate. The streaks are 1.2 cm wide at alpha 0.42 and a picture
// will not show them: two picture pairs came back byte for byte identical. What a visitor standing there would feel
// is drops in the air around them, so the check counts drops in the air around a stand, and asks for each of them
// whether a roof is over its head.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const target = process.argv[2] || "http://localhost:8090/villa/index.html";
// How close a drop has to be to count as falling on the visitor, and how many drops under a roof is a fault.
const REACH = 2;
const TOLERANCE = 0;

const flags = [
	"--no-sandbox",
	"--disable-dev-shm-usage",
	"--use-angle=vulkan",
	"--enable-features=Vulkan",
	"--ignore-gpu-blocklist",
	"--hide-scrollbars",
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: [...flags, "--window-size=480x300"] });
const page = await browser.newPage();
await (await page.context().newCDPSession(page)).send("Network.setCacheDisabled", { cacheDisabled: true });
await page.setViewportSize({ width: 480, height: 300 });
const problems = [];
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

await page.goto(`${target}${target.includes("?") ? "&" : "?"}rain=1&hour=16`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.scene, null, { timeout: 180000 });
await new Promise((resolve) => setTimeout(resolve, 6000));

// Where to stand: the ground a visitor may reach that a roof covers. Asked of the scene and the garden rather than
// written down, so moving a roof moves the test.
const stands = await page.evaluate(() => {
	const villa = window.__villa;
	const roofs = villa.scene.meshes.filter((m) => /^(roof|salaRoof)$/.test(m.name) && m.isEnabled());
	if (!roofs.length) return [];
	const places = [];
	for (const roof of roofs) {
		roof.computeWorldMatrix(true);
		const bb = roof.getBoundingInfo().boundingBox;
		for (let x = bb.minimumWorld.x + 1; x < bb.maximumWorld.x; x += 2) {
			for (let z = bb.minimumWorld.z + 1; z < bb.maximumWorld.z; z += 2) {
				if (villa.ground.free(x, z)) places.push({ x, z, roof: roof.name });
			}
		}
	}
	return places;
});
if (!stands.length) {
	console.log("no standable ground under any roof, so there is nothing for the rain to fall through here.");
	await browser.close();
	process.exit(0);
}
console.log(`${target}`);
console.log(`standable ground under a roof: ${stands.length} places on the search grid`);

let worst = 0;
for (const stand of stands.slice(0, 6)) {
	await page.evaluate(([x, z]) => {
		const villa = window.__villa;
		villa.camera.position.set(x, villa.ground.heightAt(x, z) + 1.7, z);
	}, [stand.x, stand.z]);
	await new Promise((resolve) => setTimeout(resolve, 2200));
	const count = await page.evaluate(([x, z, reach]) => {
		const villa = window.__villa;
		const field = villa.scene.getMeshByName("rainStreak");
		if (!field) return { error: "no rain found to count" };
		const roofs = villa.scene.meshes.filter((m) => /^(roof|salaRoof)$/.test(m.name) && m.isEnabled());
		const camY = villa.camera.position.y;
		const floor = villa.ground.heightAt(x, z);
		let underRoof = 0, inReach = 0;
		const positions = villa.rain.dropPositions
			? villa.rain.dropPositions()
			: [field.position, ...field.instances.map(instance => instance.position)];
		if (positions.length !== 1400) return { error: "Expected 1400 drops, found " + positions.length };
		for (const q of positions) {
			const covered = roofs.some((m) => {
				const bb = m.getBoundingInfo().boundingBox;
				return q.x > bb.minimumWorld.x && q.x < bb.maximumWorld.x && q.z > bb.minimumWorld.z && q.z < bb.maximumWorld.z && q.y < bb.maximumWorld.y;
			});
			if (!covered) continue;
			underRoof++;
			if (Math.hypot(q.x - x, q.z - z) < reach && q.y > floor && q.y < camY + 0.6) inReach++;
		}
		return { underRoof, inReach };
	}, [stand.x, stand.z, REACH]);
	if (count.error) { problems.push(count.error); break; }
	worst = Math.max(worst, count.underRoof);
	console.log(`  standing at ${stand.x.toFixed(1)}, ${stand.z.toFixed(1)} under the ${stand.roof}: ${count.underRoof} drops in the air above the floor, ${count.inReach} within ${REACH} m of the visitor`);
}

await browser.close();
if (worst > TOLERANCE) {
	problems.push(`${worst} drops are hanging under a roof, where the roof should have stopped them`);
}
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("nothing falls under a roof.");
process.exit(0);
