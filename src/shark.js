// Both the pool and the museum use the same blacktip model and swimming motion.
import { randomGenerator } from "./noise.js";
import { buildBlood } from "./blood.js";
import { buildReefShark } from "./reef-shark.js";
import { swim } from "./shark-swim.js";

const SPEC = { long: 1.02, wide: 0.26, deep: 0.19, speed: 0.55, shove: 2.4, patience: 3 };

export function buildShark(scene, mats, pool, { onBite = null, seed = 19 } = {}) {
	const long = SPEC.long;
	const rand = randomGenerator(seed);
	const rig = buildReefShark(scene, mats);
	const { pose, snout } = rig;
	const blood = buildBlood(scene, mats, pool);

	const s = {
		...rig,
		blood,
		long,
		rand,
		pool,
		onBite,
		// Where it is and where it means to get to, in metres of the pool.
		x: (pool.x0 + pool.x1) / 2,
		z: (pool.z0 + pool.z1) / 2,
		yaw: rand() * Math.PI * 2,
		target: { x: (pool.x0 + pool.x1) / 2, z: (pool.z0 + pool.z1) / 2 },
		// Depth is measured from the waterline to the back below the dorsal fin.
		depth: 0.2,
		wantDepth: 0.2,
		speed: SPEC.speed,
		going: SPEC.speed,
		state: "cruise",
		left: 1 + rand() * 2,
		phase: rand() * 6,
		turn: 0,
		open: 0,
		wantOpen: 0,
		cooldown: 2 + rand() * 3,
		wakeLeft: rand(),
		bites: 0,
		patience: SPEC.patience,
		// What the gun leaves behind: the count of good hits, the shove a round is still driving through the
		// body, and the number of seconds it will keep clear of your boots for.
		hits: 0,
		shoveX: 0,
		shoveZ: 0,
		dread: 0,
	};

	return {
		shark: s,
		pose,
		blood,
		get state() {
			return s.state;
		},
		get hits() {
			return s.hits;
		},
		/**
		 * A round has landed at `(x, y, z)`. The animal is thrown, it bleeds, the surface is broken, and it
		 * stops whatever it was in the middle of doing — which is the whole point of the thing: a shark that
		 * carries on with a lunge while being shot at is a machine and not a fish.
		 *
		 * Nothing dies. That was decided and not fallen into: this is a villa with a duck, some koi and a
		 * shark with a grievance, and a dead animal under a sunlounger is not a garden. What a hit costs the
		 * animal is the use of its own temper, and after `SPEC.patience` good hits it has had enough of the
		 * visitor and goes to the deep end to think about the matter.
		 */
		takeHit(power, at) {
			hit(s, power, at);
		},
		/**
		 * A round struck the SURFACE at `(x, y, z)`. Did it go on to strike the animal?
		 *
		 * The honest answer is "only if it was near the top", and that is the rule written here. A line thrown
		 * from the eye stops on the water's sheet — the sheet is a surface and the animal is under it — so the
		 * only animal a visitor can shoot is one they can see the top of: the fin cutting the surface, the snout
		 * coming up for a bite. An animal cruising a metre down is not hit by a round that stopped at the skin
		 * of the pool, and a visitor who cannot hit it there is the reason the animal goes deep when it is
		 * annoyed. The plan is the animal's own length and girth, laid along its own heading.
		 */
		hitIfNear(at) {
			const dx = at.x - s.x;
			const dz = at.z - s.z;
			// Along the animal and across it, in its own axes: a shark is a metre long and a quarter of one
			// broad, and a circle round its middle would let a round a hand wide of the flank count as a hit.
			const along = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw);
			const across = Math.abs(dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw));
			if (Math.abs(along) > s.long * 0.52) return false;
			if (across > SPEC.wide * 0.62) return false;
			// How far the BACK is under the surface. `depth` is measured to the back already, so this is the
			// whole of the question: is the top of the animal within reach of a round that entered the water?
			if (s.depth > SPEC.deep * 0.5 + 0.3) return false;
			hit(s, 1, { x: at.x, y: s.pool.waterY - 0.04, z: at.z });
			return true;
		},
		animate(time, delta) {
			swim(s, time, delta, snoutWorld, strike);
			pose(s.phase, s.open, s.turn);
			// The blood belongs to the animal that spills it, so it is wound here: a spill that is never given a
			// delta is a lump of dye that hangs in the pool for the rest of the day at the size it had when it
			// left the wound.
			blood.animate(time, delta);
		},
	};

	/**
	 * A round lands. `at` is where it struck, in metres of the garden.
	 *
	 * The shove is taken from the shooter to the animal and not from the animal's own heading, because that
	 * is the direction the lead came from and the only one that makes the body move the way a picture of a
	 * hit wants: the shark is driven away from whoever is standing at the coping.
	 */
	function hit(s, power, at) {
		const cam = s.pool.visitor ? s.pool.visitor() : null;
		const fromX = cam ? cam.x : at.x;
		const fromZ = cam ? cam.z : at.z;
		let dx = s.x - fromX;
		let dz = s.z - fromZ;
		const len = Math.hypot(dx, dz) || 1;
		const force = SPEC.shove * (0.6 + power * 0.6);
		s.shoveX = (dx / len) * force;
		s.shoveZ = (dz / len) * force;
		s.hits += 1;
		s.state = "hit";
		s.left = 0.4 + s.rand() * 0.3;
		s.wantOpen = 0;
		s.open = Math.min(s.open, 0.1);
		s.cooldown = Math.max(s.cooldown, 1.5);
		// The mark on the water and the mark under it. A round that misses the animal still makes both, and
		// the animal answers the noise whether the line found it or not — see `src/weapon.js`.
		s.blood.bleed(at.x, Math.min(s.pool.waterY - 0.03, at.y), at.z, 0.55 + power * 0.35);
		if (s.pool.splash) {
			s.pool.splash(at.x, at.z, { across: 0.24, span: 1.6, show: 0.5, life: 1.6 });
		}
	}

	function snoutWorld() {
		snout.computeWorldMatrix(true);
		const at = snout.getAbsolutePosition();
		return { x: at.x, y: at.y, z: at.z };
	}

	/**
	 * The bite: blood from the snout's own place, rings off the surface, and a message to whoever is
	 * watching the camera that something has just happened to them.
	 */
	function strike(at, power) {
		blood.bleed(at.x, at.y - 0.02, at.z, power);
		if (pool.splash) {
			pool.splash(at.x, at.z, { across: 0.4, span: 2.4, show: 0.75, life: 2.2 });
			pool.splash(at.x, at.z, { across: 0.14, span: 1.1, show: 0.55, life: 1.5 });
		}
		if (onBite) onBite({ power, at: { x: at.x, y: at.y, z: at.z } });
	}
}
