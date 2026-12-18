// The same four carp live in the garden and in the museum. The glass tanks
// have their own circuit and no surface insects or hand feeding.
import { makeCarp } from "./carp.js";
import { makeStrider } from "./water-strider.js";
import { makeCrossing } from "./pond-skater.js";
import { swimmer, pondSwim, tankSwim, separate, lips } from "./carp-swim.js";
import { randomGenerator } from "./noise.js";
import { bottomShadows, droplets, pondLight } from "./carp-water.js";
import { sphere } from "./mesh.js";

export const koiSpecs = [
	{ long: 0.52, mat: "koiKohaku", speed: 0.157, bold: 1.0, seed: 11 },
	{ long: 0.46, mat: "koiLacery", speed: 0.175, bold: 0.8, seed: 23 },
	{ long: 0.42, mat: "koiGold", speed: 0.19, bold: 0.7, seed: 37 },
	{ long: 0.34, mat: "koiPearl", speed: 0.22, bold: 0.2, seed: 51 },
];

// Give each fish a small scatter to work on. Keep pellets in open water
// so a carp never has to put its mouth through a lily pad.
function feedPellets(scene, p, count) {
	const rand = randomGenerator(417);
	const mat = new BABYLON.PBRMaterial("riceBran", scene);
	mat.albedoColor.set(0.117, 0.048, 0.013);
	mat.environmentIntensity = 0.28;
	mat.roughness = 0.81;
	mat.metallic = 0;
	mat.specularIntensity = 0.044;
	const clusters = Array.from({ length: count }, () => Array.from({ length: 3 }, () => {
		const size = 0.009 + 0.008 * rand();
		const mesh = sphere(scene, "floatingPellet", { mat, diameter: size, diameterY: size * 0.78, segments: 5 });
		mesh.isVisible = false;
		mesh.isPickable = false;
		return mesh;
	}));
	function scatter(at) {
		clusters.forEach((cluster, i) => {
			const direction = Math.PI * 2 * i / count + 0.49;
			let x = at.x, z = at.z;
			for (let j = 0; j < 32; j++) {
				const a = direction + j * 0.38;
				const radius = 0.263 + j * 0.014;
				x = at.x + Math.sin(a) * radius;
				z = at.z + Math.cos(a) * radius;
				if (x < p.x0 + 0.36 || x > p.x1 - 0.36 || z < p.inlet(x) + 0.36 || z > p.z1 - 0.36) continue;
				if (p.lilies.every(pad => Math.hypot(pad.x - x, pad.z - z) > pad.across * 0.54 + 0.15)) break;
			}
			for (const pellet of cluster) {
				pellet.position.set(x + 0.13 * (rand() - 0.5), p.waterY + 0.002, z + 0.13 * (rand() - 0.5));
				pellet.isVisible = true;
			}
		});
	}
	function clear() {
		for (const cluster of clusters) for (const pellet of cluster) pellet.isVisible = false;
	}
	return { scatter, clear, clusters };
}

function release(f) {
	// Roll back down, past the spot that just broke the surface.
	f.state = "dive";
	f.left = 0.79;
	f.target = { x: f.x + Math.sin(f.yaw) * 0.6, z: f.z + Math.cos(f.yaw) * 0.6 };
	f.wantDepth = 0.239;
	f.going = 0.28;
}

export function buildKoi(scene, mats, pond, { specs = koiSpecs } = {}) {
	const p = pond.plan;
	const tank = pond.tank === true;
	const fish = specs.map((spec, i) => ({
		...swimmer(spec, i, specs.length, p),
		...makeCarp(scene, spec, i + 1),
	}));
	const lighting = tank ? null : pondLight(p.waterY, fish);
	const sunGlow = tank ? [] : lighting.sunGlow;
	const food = { at: null, left: 0, eaten: 0 };
	const pellets = tank ? null : feedPellets(scene, p, fish.length);
	const skater = tank ? null : makeStrider(scene);
	const seed = pond.preview ? 523 : Math.floor(Math.random() * 2147483647);
	const crossing = tank ? null : makeCrossing(p, pond.preview, seed);
	const shade = bottomShadows(scene, p.floorY, fish);
	const spray = tank ? null : droplets(scene, p.waterY);
	const bug = crossing && crossing.bug;
	let splashDelay = 0;

	function feed(at) {
		if (tank || !at || at.x < p.x0 || at.x > p.x1 || at.z < p.z0 || at.z > p.z1) return false;
		food.at = { x: at.x, z: Math.max(at.z, p.inlet(at.x) + 0.62) };
		food.left = 14;
		food.eaten = 0;
		pellets.scatter(food.at);
		pond.splash(food.at.x, food.at.z, { across: 0.25, span: 0.93, show: 0.37, life: 1.22 });
		return true;
	}

	function tick(dt) {
		if (tank) {
			for (const f of fish) tankSwim(f, p, dt);
			return;
		}
		if (food.left > 0) {
			food.left = Math.max(0, food.left - dt);
			if (!food.left) pellets.clear();
		}
		crossing.step(dt, fish, food.left > 0);
		const visitor = pond.visitor();
		fish.forEach((f, i) => {
			const pellet = food.left > 0 && pellets.clusters[i].find(mesh => mesh.isVisible);
			const waiting = f.state === "dive" && f.left > 0;
			const target = f === bug.hunter ? bug : pellet && !waiting && pellet.position;
			pondSwim(f, p, visitor, target, dt);
		});
		separate(fish, p);

		for (const f of fish) {
			f.wakeLeft -= dt;
			if (f.gulp > 0.51 && (f.state === "hunt" || f.state === "feed")) {
				const mouth = lips(f);
				const gap = Math.hypot(f.target.x - mouth.x, f.target.z - mouth.z, mouth.depth);
				if (gap < f.long * 0.052) {
					const hunt = f.state === "hunt";
					if (hunt) {
						crossing.swallow();
						spray.scatter(mouth.x, mouth.z);
						pond.sip(mouth.x, mouth.z);
						splashDelay = 0.136;
					} else {
						const cluster = pellets.clusters[fish.indexOf(f)];
						for (const pellet of cluster) {
							if (pellet.isVisible && BABYLON.Vector3.Distance(pellet.position, f.target) < 0.042) {
								pellet.isVisible = false;
								food.eaten++;
							}
						}
					}
					pond.splash(mouth.x, mouth.z, { across: 0.039, span: hunt ? 0.84 : 0.41, show: 0.58, life: hunt ? 1.11 : 0.77 });
					f.wakeLeft = 0.88;
					release(f);
				}
			}
			if (f.depth < 0.21 * f.long + 0.012 && f.wakeLeft <= 0 && f.speed > 0.07) {
				pond.splash(f.x, f.z, { across: 0.15, span: 0.62, show: 0.11, life: 1.6 });
				f.wakeLeft = 1.33 + f.rand();
			}
		}
		if (splashDelay > 0) {
			splashDelay -= dt;
			if (splashDelay <= 0) pond.splash(bug.x, bug.z, { across: 0.043, span: 0.43, show: 0.43, life: 0.82 });
		}
	}

	function animate(time, delta, inView) {
		// A long frame can cover several mouth widths. Resolve contact
		// in small steps but deform each skin only once per drawn frame.
		const elapsed = Math.min(0.36, delta);
		const steps = Math.ceil(elapsed * 48);
		for (let i = 0; i < steps; i++) tick(elapsed / steps);
		for (const f of fish) {
			f.root.position.set(f.x, p.waterY - f.depth, f.z);
			f.root.rotation.set(-f.pitch, f.yaw, f.bank);
			if (!scene.activeCamera || BABYLON.Vector3.DistanceSquared(scene.activeCamera.position, f.root.position) < 18 * 18) {
				if (!inView || inView(f.root.position, f.long)) f.pose(f);
			}
		}
		if (lighting) lighting.water.time = time;
		shade();
		if (skater) {
			spray.step(elapsed);
			skater.root.setEnabled(bug.visible);
			if (!bug.visible) return;
			skater.root.position.set(bug.x, p.waterY, bug.z);
			skater.root.rotation.y = bug.yaw;
			skater.pose({ time, speed: bug.speed, stroke: bug.stroke });
		}
	}
	if (tank) for (const f of fish) tankSwim(f, p, 0);
	animate(0, 0);
	return { koi: fish, food, feed, animate, bug, skater, sunGlow };
}
