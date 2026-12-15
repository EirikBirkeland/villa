// The cat: one, ginger, who naps on a cushion in the sala and follows the visitor about.
//
// The owner asked for a resident animal, a cat that naps in the sala and follows the visitor. So it has two
// lives. Asleep, it lies curled on the south cushion of the sala. Come within about three and a half metres and it
// wakes, stretches up, turns to look, and comes after you: trotting when you are far off, walking when you are
// near, until it is a pace and a half away, where it sits and watches you. Stand still for a long time and it lies
// down again where it is; it wakes when you move off and come back. Go right away for half a minute and it walks
// home to its cushion.
//
// It walks where a visitor may walk and keeps out of the water, because it asks the same ground (src/ground.js)
// with a narrower body, so it goes through doors and round pots. The tabby is drawn in
// models/cat-propworkbench.js. In the address, ?cat=34 sets its height in centimetres sitting up, and ?cat=0 leaves it out.

import { build as buildCatModel, pose as catPose, TALL as CAT_MODEL_TALL } from '../models/cat-propworkbench.js';

/** Its height sitting up, in centimetres. A real cat is about thirty; this one is shown a little larger so it is found. */
export const CAT_SHOWN_CM = 34;

/** Where it sleeps: the south cushion in the sala, facing the steps. The seat height is measured from the deck. */
export const CAT_HOME = { x: 10.6, z: 6.25, face: -2.3, seat: 0.16 };

/**
 * The sala and its steps, fence included. Blockers fence its north, east and south sides (src/villa.js); the way on
 * and off is the steps on the west side. Inside this box the cat walks straight; from outside it goes by the steps.
 */
const SALA = { x0: 7.7, x1: 13.2, z0: 2.8, z1: 8.0 };
const BERTH = 0.6; // how wide it goes round the sala's corners
const CORNERS = [
	[SALA.x0 - BERTH, SALA.z0 - BERTH], [SALA.x1 + BERTH, SALA.z0 - BERTH],
	[SALA.x1 + BERTH, SALA.z1 + BERTH], [SALA.x0 - BERTH, SALA.z1 + BERTH],
];
const STEPS = { x: 7.4, z: 5.4 }; // the foot of the steps
const inSala = (x, z) => x > SALA.x0 && x < SALA.x1 && z > SALA.z0 && z < SALA.z1;

/** Whether the straight line between two points goes through the sala's box. */
function crossesSala(ax, az, bx, bz) {
	const e = 0.01;
	let t0 = 0;
	let t1 = 1;
	for (const [p, d, lo, hi] of [[ax, bx - ax, SALA.x0 + e, SALA.x1 - e], [az, bz - az, SALA.z0 + e, SALA.z1 - e]]) {
		if (Math.abs(d) < 1e-9) {
			if (p <= lo || p >= hi) return false;
		} else {
			let a = (lo - p) / d;
			let b = (hi - p) / d;
			if (a > b) [a, b] = [b, a];
			t0 = Math.max(t0, a);
			t1 = Math.min(t1, b);
			if (t0 >= t1) return false;
		}
	}
	return true;
}

/** The next place to head for on the way to goal from outside the sala: goal itself, or the corner that gets round it. */
function roundSala(c, goal) {
	if (!crossesSala(c.x, c.z, goal.x, goal.z)) return goal;
	let best = goal;
	let cost = Infinity;
	for (const [x, z] of CORNERS) {
		if (crossesSala(c.x, c.z, x, z)) continue;
		// A corner that still has the sala between it and the goal is charged six metres for the next corner.
		const rest = Math.hypot(goal.x - x, goal.z - z) + (crossesSala(x, z, goal.x, goal.z) ? 6 : 0);
		const total = Math.hypot(x - c.x, z - c.z) + rest;
		if (total < cost) {
			cost = total;
			best = { x, z };
		}
	}
	return best;
}

/** Where to walk to reach a target: straight at it, unless the sala is in the way, and then by its steps or round it. */
function waypoint(c, target) {
	const inside = inSala(c.x, c.z);
	const there = inSala(target.x, target.z);
	if (inside && there) return target;
	if (inside) return STEPS;
	if (there) return Math.hypot(c.x - STEPS.x, c.z - STEPS.z) < 0.6 ? target : roundSala(c, STEPS);
	return roundSala(c, target);
}

const wrapAngle = (a) => {
	while (a > Math.PI) a -= 2 * Math.PI;
	while (a < -Math.PI) a += 2 * Math.PI;
	return a;
};

/**
 * One cat. tall is its height sitting up in metres, ground is the visitor ground (heightAt and free), visitor is a
 * function giving the visitor eye, and join is the function that folds an animal's small parts into one mesh per
 * paint (joinParts in src/creatures.js). home is where it sleeps.
 */
export function makeCat(scene, mats, { tall, ground, join, visitor = null, home = CAT_HOME }) {
	const nodes = buildCatModel(scene, mats, {});
	const root = nodes.root;
	root.name = 'cat1';
	join(root);
	// It naps under a roof, so it has to be able to stand in the roof's shade.
	for (const mesh of root.getChildMeshes(false)) mesh.receiveShadows = true;
	const scale = tall / CAT_MODEL_TALL;
	root.scaling.setAll(scale);
	const y = ground.heightAt(home.x, home.z) + home.seat;
	root.position.set(home.x, y, home.z);
	root.rotation.y = home.face;
	catPose(nodes, { awake: 0 });
	return {
		kind: 'cat', root, nodes, scale, ground, visitor, home,
		x: home.x, z: home.z, y, heading: home.face,
		state: 'nap', next: null, seen: null,
		awake: 0, walk: 0, gait: 0, speed: 0,
		sat: 0, cool: 0, lonely: 0, bias: 1, stuck: 0, lastX: home.x, lastZ: home.z,
		phase: 1.7, look: 0, turn: 0,
	};
}

/**
 * What the cat does. States: nap (asleep, here or at home), wake (stretching up), follow (after the visitor),
 * sit (watching the visitor), home (walking back to its cushion).
 */
export function catAbout(c, time, delta) {
	// A slow frame must not carry the cat a long way in one step, through a post or into the water: its walls are
	// only checked where each step ends.
	delta = Math.min(delta, 0.1);
	const SEE = 3.5; // a sleeping cat wakes for a visitor this near, in metres
	const NEAR = 1.6; // it comes up to about this far from the visitor and sits
	const LOST = 10; // a visitor this far off for half a minute, and it goes home
	const SIZE = 0.11; // half its width, for the walls
	const FAR = 14; // it follows a visitor this near and no further: beyond that it sits, and in time goes home
	const eye = c.visitor ? c.visitor() : null;
	// The Museum is under the lawn: a visitor down there is not in the garden at all.
	const here = eye && eye.y > -1 ? eye : null;
	const gap = here ? Math.hypot(here.x - c.x, here.z - c.z) : Infinity;
	const atHome = Math.hypot(c.x - c.home.x, c.z - c.home.z) < 0.4;
	const swing = (target, rate) => {
		c.heading += Math.max(-rate * delta, Math.min(rate * delta, wrapAngle(target - c.heading)));
	};
	let goal = null;
	let want = 0; // metres a second it is trying to make

	if (c.state === 'nap') {
		// It wakes when a visitor comes near and was not already near when it went to sleep: a cat that dozed off at
		// your feet does not wake because you are still standing there, only when you have moved off and come back.
		const moved = c.seen && here ? Math.hypot(here.x - c.seen.x, here.z - c.seen.z) : Infinity;
		if (here && gap < SEE && moved > 2) {
			c.state = 'wake';
			c.next = null;
		} else if (!atHome && gap > LOST) {
			c.lonely += delta;
			if (c.lonely > 30) {
				c.state = 'wake';
				c.next = 'home';
			}
		} else {
			c.lonely = 0;
		}
		if (atHome) swing(c.home.face, 1.2);
	} else if (c.state === 'wake') {
		if (here && gap < 8) swing(Math.atan2(here.x - c.x, here.z - c.z), 1.6);
		if (c.awake >= 0.98) {
			if (c.next === 'home') {
				c.state = 'home';
			} else if (here && gap < FAR) {
				c.state = 'follow';
			} else {
				c.state = 'sit';
				c.sat = 0;
			}
			c.next = null;
		}
	} else if (c.state === 'follow') {
		if (!here || gap > FAR || gap < NEAR) {
			c.state = 'sit';
			c.sat = 0;
		} else {
			goal = waypoint(c, here);
			want = gap > 6 ? 2.4 : gap > 3 ? 1.3 : 0.75;
		}
	} else if (c.state === 'sit') {
		c.sat += delta;
		c.cool = Math.max(0, c.cool - delta);
		if (here && gap < 8) swing(Math.atan2(here.x - c.x, here.z - c.z), 1.6);
		if (here && gap > NEAR + 0.9 && gap < FAR && c.cool <= 0) {
			c.state = 'follow';
		} else if (c.sat > 25) {
			c.state = 'nap';
			c.seen = here && gap < 6 ? { x: here.x, z: here.z } : null;
			c.lonely = 0;
		}
	} else if (c.state === 'home') {
		if (here && gap < SEE) {
			c.state = 'follow';
		} else if (Math.hypot(c.home.x - c.x, c.home.z - c.z) < 0.25) {
			c.state = 'nap';
			c.seen = null;
			c.lonely = 0;
		} else {
			goal = waypoint(c, c.home);
			want = 1.0;
		}
	}

	// Walking: straight at the goal if the way is clear, else a little to one side, then more; and it keeps going
	// round the way that worked, so it does not dither in front of a wall.
	let pace = 0;
	if (goal) {
		const aim = Math.atan2(goal.x - c.x, goal.z - c.z);
		let heading = aim + Math.PI;
		for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.4, -2.4]) {
			const h = aim + off * c.bias;
			if (c.ground.free(c.x + Math.sin(h) * 0.4, c.z + Math.cos(h) * 0.4, SIZE)) {
				heading = h;
				if (off < 0) c.bias = -c.bias;
				break;
			}
		}
		const turn = wrapAngle(heading - c.heading);
		c.heading += Math.max(-5 * delta, Math.min(5 * delta, turn));
		pace = want * Math.max(0, Math.cos(turn));
		const nx = c.x + Math.sin(c.heading) * pace * delta;
		const nz = c.z + Math.cos(c.heading) * pace * delta;
		if (c.ground.free(nx, nz, SIZE)) {
			c.x = nx;
			c.z = nz;
		} else if (c.ground.free(nx, c.z, SIZE)) {
			// Blocked on the diagonal: it slides along the wall, more slowly, the way a cat goes round a corner.
			c.x = nx;
			pace *= 0.6;
		} else if (c.ground.free(c.x, nz, SIZE)) {
			c.z = nz;
			pace *= 0.6;
		} else {
			pace = 0;
		}
		// Three seconds of trying and no further than a few paces: give up for a while and sit.
		c.stuck += delta;
		if (c.stuck > 3) {
			if (Math.hypot(c.x - c.lastX, c.z - c.lastZ) < 0.25) {
				c.state = 'sit';
				c.sat = 0;
				c.cool = 5;
				c.bias = -c.bias;
			}
			c.stuck = 0;
			c.lastX = c.x;
			c.lastZ = c.z;
		}
	} else {
		c.stuck = 0;
		c.lastX = c.x;
		c.lastZ = c.z;
	}

	// How it holds itself: it lies down slowly and gets up faster, and the legs only swing while it is going somewhere.
	c.speed += (pace - c.speed) * Math.min(1, delta * 8);
	c.walk += ((pace > 0.2 ? 1 : 0) - c.walk) * Math.min(1, delta * 6);
	const rate = (c.state === 'nap' ? 0.5 : 0.8) * delta;
	c.awake += Math.max(-rate, Math.min(rate, (c.state === 'nap' ? 0 : 1) - c.awake));
	// Match a full step cycle to the distance covered, lengthening the stride at a trot.
	if (c.walk < 0.0001) c.walk = 0;
	const stride = (0.29 + Math.max(0, Math.min(1, (c.speed - 0.82) / 0.6)) * 0.086) * c.scale;
	c.gait += (2 * Math.PI * pace * delta) / stride;
	// Whether the cat is on its cushion is asked HERE, after it has moved, and not reused from `atHome` at the top of the frame,
	// which is measured before the step. Measured both ways, the two give the same picture — a cat walking home approaches at floor
	// height and has nothing to sink from — so this is a tidy and not a cure: the height of the thing it stands on should follow
	// where it is now, not where it was.
	const onCushion = Math.hypot(c.x - c.home.x, c.z - c.home.z) < 0.4;
	const floor = c.ground.heightAt(c.x, c.z) + (onCushion ? c.home.seat : 0);
	c.y += (floor - c.y) * Math.min(1, delta * 9);
	c.root.position.set(c.x, c.y, c.z);
	c.root.rotation.y = c.heading;
	const clock = time + c.phase;
	// Follow the visitor with the eyes and head. The feet can take their time turning.
	const watching = here && gap < 7 && c.state !== 'home';
	let look = 0, turn = 0;
	if (watching) {
		look = Math.min(0.64, Math.atan2(here.y - c.y - 0.25 * c.scale, gap)) * (1 - c.walk * 0.63);
		const offset = wrapAngle(Math.atan2(here.x - c.x, here.z - c.z) - c.heading);
		turn = Math.max(-0.72, Math.min(0.72, offset));
	}
	c.look += (look - c.look) * Math.min(1, delta * 5);
	c.turn += (turn - c.turn) * Math.min(1, delta * 7);
	const blink = Math.max(0, 1 - Math.abs(clock % 4.33 - 3.82) / 0.13);
	catPose(c.nodes, {
		time: clock, awake: c.awake, walk: c.walk, gait: c.gait, shut: blink,
		look: c.look, turn: c.turn, speed: c.speed,
	});
}
