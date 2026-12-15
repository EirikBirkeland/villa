// Run the swimming rig against real pool and museum dimensions in a browser.
// Check the deformed vertices, since the root can clear a wall while a fin clips it.
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";
requireHeadroom();

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"],
});
try {
	const page = await browser.newPage({ viewport: { width: 880, height: 620 } });
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	await page.goto("http://localhost:8090/villa/?hour=15&daylen=0&view=0,1.83,2.06,0,1.1", { timeout: 120000 });
	await page.waitForFunction(() => window.__villa && __villa.scene.getFrameId() > 5);
	const feet = () => page.evaluate(() => __villa.shark.shark.pool.visitor());
	const upright = await feet();
	await page.keyboard.press("c");
	await page.waitForFunction(() => __villa.walk.crouched());
	if (upright.y !== (await feet()).y) throw Error("Crouching changed the visitor's foot height");
	await page.keyboard.press("Space");
	if (await feet()) throw Error("Shark still sees a visitor in flight");

	const report = await page.evaluate(async () => {
		const { scene, mats, pool } = __villa;
		const { buildShark } = await import("./src/shark.js");
		const museum = {
			x0: 14.6, x1: 19.4, cx: 17, z0: -8.6, z1: -5.2, cz: -6.9,
			waterY: -5.38, floorY: -6, swimMargin: 0.16,
		};
		function measure(plan, visitor, seed, seconds) {
			const actor = buildShark(scene, mats, { ...plan, visitor }, { seed });
			const s = actor.shark;
			const meshes = s.root.getChildMeshes();
			let clearance = Infinity, steps = Infinity, gape = 0, above = false, below = false;
			for (let frame = 0; frame < seconds * 8; frame++) {
				actor.animate(frame / 8, 1 / 8);
				gape = Math.max(gape, s.open);
				above ||= s.depth < 0.16;
				below ||= s.depth > 0.18;
				for (const mesh of meshes) {
					const m = mesh.computeWorldMatrix(true).m;
					const points = mesh.getVerticesData("position");
					for (let i = 0; i < points.length; i += 3) {
						const a = points[i], b = points[i + 1], c = points[i + 2];
						const x = a * m[0] + b * m[4] + c * m[8] + m[12];
						const y = a * m[1] + b * m[5] + c * m[9] + m[13];
						const z = a * m[2] + b * m[6] + c * m[10] + m[14];
						clearance = Math.min(clearance, x - plan.x0, plan.x1 - x, z - plan.z0, plan.z1 - z, y - plan.floorY);
						if (plan !== museum) steps = Math.min(steps, Math.max(x + 1.7, 5.325 - z));
					}
					if (!(clearance > 0 && steps > 0)) throw Error(mesh.name + " left the water at frame " + frame);
				}
			}
			if (!above || !below) throw Error("The dorsal fin never crossed the waterline");
			return { clearance, steps: plan === museum ? null : steps, gape, bites: s.bites };
		}
		const edge = () => ({ x: 0, y: 0.23, z: 2.06 });
		const setback = () => ({ x: 0, y: 0.23, z: 1.5 });
		return {
			pool: measure(pool.bounds, () => null, 19, 100),
			tank: measure(museum, edge, 29, 100),
			near: measure(pool.bounds, edge, 19, 120),
			far: measure(pool.bounds, setback, 19, 80),
		};
	});
	console.table(report);
	if (report.pool.bites || report.tank.bites || report.far.bites) throw Error("False contact");
	if (!report.near.bites || report.near.gape < 0.6) throw Error("No close encounter on the coping");
	if (errors.length) throw Error(errors.join("\n"));
} finally {
	await browser.close();
}
