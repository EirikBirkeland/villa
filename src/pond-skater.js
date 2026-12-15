// An insect pushes off with the middle pair of legs and coasts, pausing
// between strokes. Only an exposed pause can draw a carp up from below.
import { randomGenerator } from "./noise.js";

const separation = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function makeCrossing(plan, preview = false, seed = 523) {
	const rand = randomGenerator(seed);
	const { cx, cz, x0, x1, z0, z1, lilies } = plan;
	const bug = {
		x: cx - 0.33, z: cz + 0.62, yaw: 2, stroke: 1, speed: 0, insect: true,
		visible: true, hunter: null, catches: 0, escapes: 0,
	};
	let start = null;
	let end = null;
	let duration = 0;
	let rest = preview ? 1.48 : 0.32;
	let away = 0;
	let huntIn = preview ? 2.5 : 12 + 19 * rand();
	let chase = 0;
	let escapes = false;
	let opening = preview;
	let course = 1.6;

	// A pad is an island. Check the whole line of a stroke, including
	// the span of the feet, so the insect never skates through a flower.
	function clear(x, z) {
		if (x < x0 + 0.52 || x > x1 - 0.52 || z < z0 + 0.52 || z > z1 - 0.52) return false;
		const dx = x - bug.x, dz = z - bug.z;
		for (let i = 1; i <= 4; i++) {
			const shore = plan.inlet(bug.x + dx * i / 4);
			if (bug.z + dz * i / 4 < shore + 0.15) return false;
		}
		for (const pad of lilies) {
			const u = ((pad.x - bug.x) * dx + (pad.z - bug.z) * dz) / (dx * dx + dz * dz);
			const t = Math.min(1, Math.max(0, u));
			if (Math.hypot(bug.x + t * dx - pad.x, bug.z + t * dz - pad.z) < pad.across * 0.54 + 0.056) return false;
		}
		return true;
	}

	function push(fleeing = false) {
		if (rand() < 0.33) course += (rand() - 0.5) * 4.2;
		for (let i = 0; i < 18; i++) {
			const yaw = course + (rand() - 0.5) * (i < 3 ? 1.2 : 6.28);
			const length = fleeing ? 0.38 : 0.115 + 0.22 * rand();
			const x = opening ? cx + 0.026 : bug.x + Math.sin(yaw) * length;
			const z = opening ? cz + 0.469 : bug.z + Math.cos(yaw) * length;
			if (!clear(x, z)) continue;
			start = { x: bug.x, z: bug.z };
			end = { x, z };
			course = Math.atan2(x - bug.x, z - bug.z);
			duration = fleeing ? 0.36 : 0.37 + rand() * 0.37;
			bug.stroke = 0;
			return;
		}
		rest = 0.15;
	}

	function glide(dt) {
		const offset = course - bug.yaw;
		bug.yaw += Math.atan2(Math.sin(offset), Math.cos(offset)) * Math.min(1, dt * 27);
		bug.stroke = Math.min(1, bug.stroke + dt / duration);
		const oldX = bug.x, oldZ = bug.z;
		const t = bug.stroke;
		// Brief acceleration followed by a long glide.
		const travel = 1 - (1 + 3 * t) * (1 - t) ** 3;
		bug.x = start.x + travel * (end.x - start.x);
		bug.z = start.z + travel * (end.z - start.z);
		bug.speed = Math.hypot(bug.x - oldX, bug.z - oldZ) / dt;
		if (t === 1) {
			bug.speed = 0;
			rest = opening ? 1.25 : rand() < 0.52 ? 0.06 + rand() * 0.23 : 0.68 + rand() * 1.79;
		}
	}

	function cancel() {
		bug.hunter = null;
		huntIn = 8 + rand() * 14;
		opening = false;
	}

	function step(dt, fish, feeding) {
		if (!bug.visible) {
			away -= dt;
			if (away > 0) return;
			// Another visitor sets out from the edge of a lily patch.
			bug.x = cx + 1.09;
			bug.z = cz + 0.394;
			bug.visible = true;
			course = -1.01;
			rest = 0.12;
			huntIn = 19 + rand() * 30;
		}
		if (feeding && (bug.hunter || opening)) cancel();
		if (bug.hunter) {
			chase += dt;
			if (chase > 4.8 || (escapes && separation(bug.hunter, bug) < 0.41)) {
				bug.escapes++;
				cancel();
				course += Math.PI;
				push(true);
			}
			return;
		}

		huntIn -= dt;
		if (bug.stroke < 1) return glide(dt);
		if (huntIn <= 0 && !feeding) {
			const hunters = fish.filter(f => f.state !== "dive" && separation(f, bug) < 1.62 && separation(f, bug) > 0.32);
			const score = f => {
				const yaw = Math.atan2(bug.x - f.x, bug.z - f.z);
				return separation(f, bug) - 0.47 * Math.cos(yaw - f.yaw);
			};
			if (hunters.length) {
				bug.hunter = hunters.sort((a, b) => score(a) - score(b))[0];
				escapes = !opening && rand() < 0.36;
				opening = false;
				chase = 0;
				return;
			}
			huntIn = 1.4;
			opening = false;
		}
		rest -= dt;
		if (rest <= 0) push();
	}

	function swallow() {
		bug.catches++;
		bug.visible = false;
		bug.hunter = null;
		away = 9 + 19 * rand();
	}
	return { bug, step, swallow };
}
