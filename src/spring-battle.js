import { hatchlings } from "./spring-hatchlings.js";
import { springMagic } from "./spring-magic.js";

const { Vector3 } = BABYLON;
const BUBBLE_SPEED = 12; // metres per second
const clamp = (x) => Math.max(0, Math.min(1, x));
function ease(x) {
	const u = clamp(x);
	return u * u * (3 - 2 * u);
}

// Closest approach to the visitor's vertical body during a frame. A projectile
// can cross the entire body between frames, especially on the way down.
function touches(a, b, feet, head, radius) {
	const x = b.x - a.x,
		z = b.z - a.z;
	const u = clamp(((feet.x - a.x) * x + (feet.z - a.z) * z) / (x * x + z * z || 1));
	const y = a.y + (b.y - a.y) * u;
	return Math.hypot(a.x + u * x - feet.x, a.z + u * z - feet.z, Math.max(0, feet.y - y, y - head.y)) < radius;
}

export function scorpionBattle(scene, camera, sound, pool, centre, visitor) {
	const magic = springMagic(scene, sound);
	const young = hatchlings(scene, pool, visitor, sound);
	const cast = { tail: 0, side: 1, breath: 0, snap: null };
	const orbs = [0, 1].map(() => ({
		pos: new Vector3(), velocity: new Vector3(), target: new Vector3(), state: "ready", round: -1,
	}));
	const mark = new Vector3();
	let feet,
		aiming,
		phrase = -1,
		phase,
		last,
		dt,
		exposedSince = null;
	function stop() {
		if (phrase === -1) return;
		magic.clear();
		for (const orb of orbs) {
			orb.state = "ready";
			orb.round = -1;
		}
		phrase = -1;
		cast.snap = null;
		exposedSince = null;
		young.clear();
	}
	function level(x, z) {
		const { x0, x1, z0, z1, waterY } = pool.bounds;
		if (x > x0 && x < x1 && z > z0 && z < z1) return waterY;
		if (Math.hypot(x - centre.x, z - centre.z) < 0.715) return centre.y + 0.058;
		return visitor.heightAt(x, z);
	}
	// Three 32-beat phrases between the rise and the dive. The poses are set
	// before reading the mouth and tail positions for this frame.
	function prepare(t, beat) {
		feet = visitor.feet();
		// The terrace limits new attacks only. Never clear the encounter
		// because a visitor has stepped into the garden or taken flight.
		if (beat < 20) return null;
		const round = Math.min(2, Math.floor((beat - 20) / 32));
		phase = beat - 20 - 32 * round;
		const inRange = feet && Math.abs(feet.x) <= 11 && feet.z >= 1 && feet.z <= 20 && phase < 32;
		if (round !== phrase) {
			phrase = round;
			exposedSince = null;
			aiming = false;
			cast.side = round % 2 ? -1 : 1;
			last = t;
		}
		dt = Math.min(0.2, Math.max(0, t - last));
		last = t;
		if (inRange && !aiming && phase < 4) {
			aiming = true;
			mark.set(feet.x - cast.side * 2.8, feet.y, feet.z - 0.48);
		}
		cast.tail = aiming ? ease(phase / 3) * ease((16 - phase) / 2) : 0;
		cast.breath = 0;
		for (let i = 0; i < orbs.length; i++) {
			const orb = orbs[i];
			const age = (orb.age = phase - (16 + 4 * i));
			// An orb may still be flying when the next phrase begins.
			if (inRange && orb.state === "ready" && orb.round !== round && age >= -3 && age <= 0.75) {
				orb.round = round;
				orb.state = "forming";
			}
			if (orb.state === "forming") {
				cast.breath += ease((age + 3) / 2) * ease(1 - age);
				if (inRange) orb.target.set(feet.x, feet.y + (camera.position.y - feet.y) * 0.67, feet.z);
			}
		}
		if (!feet || phase >= 32) {
			cast.snap = null;
			return cast;
		}
		// One claw commits to the visitor's position. Backing away or
		// sidestepping during the wind-up escapes the strike.
		const x = feet.x - pool.bounds.cx,
			z = feet.z - pool.bounds.z1;
		if (cast.snap && t - cast.snap.start > 1.35) cast.snap = null;
		if (!cast.snap && z > -0.45 && z < 2.28 && Math.abs(x) < 3.85 && feet.y > -0.5) {
			const target = new Vector3(feet.x, feet.y + 1.07, feet.z);
			cast.snap = { start: t, side: x >= 0 ? 1 : -1, target, struck: false };
		}
		if (cast.snap) {
			const snap = cast.snap;
			const age = t - snap.start;
			snap.open = ease(age / 0.16) * ease((0.37 - age) / 0.12);
			snap.reach = ease((age - 0.09) / 0.27) * ease((0.93 - age) / 0.45);
			snap.close = ease((age - 0.28) / 0.08) * ease((0.76 - age) / 0.24);
		}
		return cast;
	}
	function laser(origin, t) {
		// The same ray builds over three beats. Only continuous contact
		// at full strength counts towards the two seconds.
		if (!aiming || phase < 1 || phase >= 14) {
			exposedSince = null;
			magic.beamOff();
			return false;
		}
		const power = ease((phase - 1) / 3);
		const dx = feet ? feet.x - mark.x : 0,
			dz = feet ? feet.z - mark.z : 0;
		const portion = Math.min(1, (dt * 1.8 * power) / (Math.hypot(dx, dz) || 1));
		mark.x += portion * dx;
		mark.z += portion * dz;
		mark.y = level(mark.x, mark.z) + 0.026;
		magic.beam(origin, mark, t, power);
		if (!feet || power < 1 || !touches(origin, mark, feet, camera.position, 0.46)) {
			exposedSince = null;
			return false;
		}
		// Leaving the beam clears all exposure. Red edges deepen as the
		// uninterrupted two seconds run out.
		exposedSince ??= t;
		const elapsed = t - exposedSince;
		visitor.hit(0.38 + 0.42 * elapsed);
		return elapsed >= 2;
	}
	function water(i, mouth, t) {
		const orb = orbs[i];
		if (orb.state === "ready") return;
		const { pos, velocity, target, age } = orb;
		if (orb.state === "forming") {
			// Keep the last aim if the visitor retreats while the shot forms.
			pos.copyFrom(mouth);
			if (age < 0) {
				magic.orb(i, pos, t, 0.34 * ease(1 + age / 3), false);
				return;
			}
			orb.state = "flying";
			const flight = Math.max(2.25, Vector3.Distance(target, pos)) / BUBBLE_SPEED;
			velocity
				.copyFrom(target)
				.subtractInPlace(pos)
				.scaleInPlace(1 / flight);
			velocity.y += 0.46 * flight;
			sound?.play("wade", pos, 1.55);
		}
		const from = pos.clone();
		pos.addInPlace(velocity.scale(dt));
		pos.y -= 0.46 * dt * dt;
		velocity.y -= 0.92 * dt;
		const hit = feet && touches(from, pos, feet, camera.position, 0.59);
		if (hit || pos.y <= level(pos.x, pos.z) + 0.27) {
			orb.state = "ready";
			if (hit) visitor.hit(0.91);
			magic.burst(i, pos);
			if (pos.y < pool.bounds.waterY + 0.3) pool.splash(pos.x, pos.z, { across: 0.24, span: 1.1, life: 1.1, show: 0.75 });
			sound?.play("wade", pos, 1.65);
		} else magic.orb(i, pos, t, 0.34, true);
	}
	return {
		prepare,
		stop,
		get active() {
			return phrase !== -1;
		},
		step(weapons, t) {
			const snap = cast.snap;
			if (snap && !snap.struck && t - snap.start >= 0.36) {
				snap.struck = true;
				magic.crack();
				if (Math.hypot(feet.x - snap.target.x, feet.z - snap.target.z) < 1.13) {
					visitor.hit(1.6);
					return true;
				}
			}
			if (laser(weapons.sting(), t)) return true;
			young.step(t, dt, feet);
			const mouth = weapons.mouth();
			for (let i = 0; i < orbs.length; i++) water(i, mouth, t);
			return false;
		},
	};
}
