// Walk both ways across the open edges and through the villa.
// node tools/faceup.js [base-url]
import { launchBrowser } from "./browser.js";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const base = process.argv[2] || "http://localhost:8090/villa";
const EYE = 1.6; // the visitor's eye above their feet: the spawn stands at 0.14 with its camera at 1.74

const { browser } = await launchBrowser();
const problems = [];
try {
	const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
	await page.goto(`${base}/index.html?still=1`, { waitUntil: "load", timeout: 180000 });
	await page.waitForFunction(() => window.__villa && window.__villa.walk, null, { timeout: 180000 });
	// Run the real keyboard handler and walk at a fixed frame rate. Sampling the
	// whole step catches a drop that snaps to the floor before the next frame.
	const checks = await page.evaluate((eye) => {
		const { camera, ground, walk, scene } = window.__villa;
		const problems = [];
		const frames = 20;
		function move(code, count = frames) {
			const heights = [];
			window.dispatchEvent(new KeyboardEvent("keydown", { code }));
			for (let $_ = 0; $_ < count; $_++) {
				walk.step(1 / 60);
				heights.push(camera.position.y - eye);
			}
			window.dispatchEvent(new KeyboardEvent("keyup", { code }));
			for (let $_ = 0; $_ < 30; $_++) walk.step(1 / 60);
			return heights;
		}
		function cross(name, x, z, yaw, top = 0.54) {
			stand(x, z, yaw);
			const start = camera.position.y - eye;
			const up = move("KeyW");
			const deck = camera.position.y - eye;
			const down = move("KeyS");
			const end = camera.position.y - eye;
			const between = (height) => height > start + 0.04 && height < deck - 0.04;
			if (start > 0.25 || Math.abs(deck - top) > 0.01 || Math.abs(end - start) > 0.01 ||
				Math.hypot(camera.position.x - x, camera.position.z - z) > 0.01 ||
				!up.some(between) || !down.some(between)) problems.push(name + " failed to cross smoothly");
			return name + " " + [start, deck, end].map(height => height.toFixed(2)).join(" → ");
		}
		const trips = [];
		for (const side of [-1, 1]) {
			trips.push(cross("side ledge " + side, side * 9.6, -8, -side * Math.PI / 2, 0.5));
			for (const z of [0, -1, -3]) trips.push(cross("side " + side + " at z=" + z, side * 9, z, -side * Math.PI / 2));
			for (const x of [4, 6, 7.8]) trips.push(cross("front at x=" + side * x, side * x, 1.5, Math.PI));
		}
		trips.push(cross("front steps", 0, 1.5, Math.PI));
		// The north lamp at x=11.1 stands on the edge. Walk on either side of it.
		for (const x of [9.9, 10.4, 11.8]) {
			trips.push(cross("sala north x=" + x, x, 2.1, 0, 0.66));
			trips.push(cross("sala south x=" + x, x, 8.7, Math.PI, 0.66));
		}
		for (const z of [4.2, 5.4, 6.6]) {
			trips.push(cross("sala east z=" + z, 13.8, z, -Math.PI / 2, 0.66));
			trips.push(cross("sala west z=" + z, 7.35, z, Math.PI / 2, 0.66));
		}
		for (const [name, x, z] of [
			["lamp", 11.1, 3.4], ["sala post", 8.8, 3.6], ["sala table", 10.6, 5.4], ["pot", 3.1, 1], ["wall", -5.4, -4], ["post", -6.85, -2.05],
			["chair", 4.35, -2.85], ["rail", -9, 15.7], ["pool", 0, 4], ["west window", -6.85, -6],
		]) {
			if (ground.free(x, z)) problems.push(name + " no longer blocks walking");
		}
		function stand(x, z, yaw) {
			camera.position.set(x, 0, z);
			camera.rotation.set(0, yaw, 0);
			walk.settle();
		}

		function slide() {
			window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
			// A held key must not send a leaf straight back.
			window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", repeat: true }));
			window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));
		}
		function advance(seconds) {
			for (const door of scene.slidingDoors) door.step(seconds, camera.position);
		}
		for (const [name, x, z, inward] of [["veranda", 0, -4.215, -1], ["rear", -2.5, -12.09, 1]]) {
			const clear = () => ground.free(x, z);
			const yaw = inward === 1 ? 0 : Math.PI;
			const distance = () => (camera.position.z - z) * inward;
			stand(x, z - inward * 1.1, yaw);
			if (!clear()) problems.push(name + " started closed");
			slide();
			advance(1);
			move("KeyW", 27);
			if (clear() || distance() > -0.34) problems.push(name + " walked through closed door");
			slide();
			advance(1);
			move("KeyW", 15);
			if (!clear() || distance() < 0.8) problems.push(name + " could not enter");
			slide();
			advance(1);
			if (clear()) problems.push(name + " could not close from inside");
			slide();
			advance(1);
			move("KeyS", 25);
			if (distance() > -0.8) problems.push(name + " could not leave");
			slide();
			advance(0.12);
			stand(x, z, yaw);
			advance(1);
			if (!clear()) problems.push(name + " closed on the visitor");
		}

		// Follow the continuous route around the furniture with no flight or resets.
		stand(0, -0.12, Math.PI);
		move("KeyW", 53);
		move("KeyA", 22);
		move("KeyW", 51);
		move("KeyD", 49);
		move("KeyW", 51);
		if (Math.abs(camera.position.x + 2.5) > 0.2 || camera.position.z > -14 ||
			Math.abs(camera.position.y - eye) > 0.01) problems.push("could not walk from the veranda to the rear lawn");
		return { trips, problems };
	}, EYE);
	console.log(checks.trips.join("\n"));
	problems.push(...checks.problems);
	if (errors.length) problems.push(`the page threw: ${errors.join(" | ")}`);
} finally {
	await browser.close();
}
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("Walked the open edges, tested both doors and crossed the villa on foot.");
process.exit(0);
