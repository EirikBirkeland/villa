// Positions are at mid-length. Depth is measured down from the surface.
// The museum is a much smaller enclosure, with a continuous oval to turn in.
import { randomGenerator } from "./noise.js";

const turn = Math.PI * 2;
const clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

// The waterfall projects well past the edge of the basin. Trace the
// submerged rock faces once, then soften the gaps too small to swim into.
export function inletBoundary(plan, stream) {
	const { x0, x1, z0, waterY } = plan;
	if (!stream) return () => z0;
	const step = 0.035;
	const bins = new Float32Array(1 + Math.ceil((x1 - x0) / step)).fill(z0);
	const slot = x => clip(Math.round((x - x0) / step), 0, bins.length - 1);
	for (const rock of stream.meshes) {
		if (!/^stream(Ledge|LandingStone)/.test(rock.name)) continue;
		const world = rock.computeWorldMatrix(true);
		const vertices = rock.getVerticesData("position");
		for (let i = 0; i < vertices.length; i += 3) {
			const point = BABYLON.Vector3.TransformCoordinates(BABYLON.Vector3.FromArray(vertices, i), world);
			if (point.y > waterY + 0.15) continue;
			const index = slot(point.x);
			bins[index] = Math.max(bins[index], point.z + 0.04);
		}
	}
	// Limit the slope to one metre per metre from both sides.
	for (let i = 1; i < bins.length; i++) bins[i] = Math.max(bins[i], bins[i - 1] - step);
	for (let i = bins.length - 2; i >= 0; i--) bins[i] = Math.max(bins[i], bins[i + 1] - step);
	return x => bins[slot(x)];
}

export function swimmer(spec, index, count, p) {
	const rand = randomGenerator(spec.seed);
	const start = [[-0.82, 0.39, 1.15], [0.35, -0.52, -0.55], [0.54, 0.6, -1.2], [-0.48, -0.42, -1.87]];
	const [dx, dz, yaw] = start[index % start.length];
	const x = p.cx + dx;
	const z = p.inlet ? Math.max(p.cz + dz, p.inlet(x) + 0.41) : p.cz + dz;
	return {
		spec, rand, long: spec.long,
		x, z, yaw, pitch: 0, bank: 0, depth: 0.119 + 0.064 * rand(),
		phase: rand() * turn, breath: rand() * turn, beat: 0.45, bend: 0, gulp: 0,
		speed: spec.speed, going: spec.speed, wantDepth: 0.146, state: "cruise", target: null,
		left: 0, coast: rand() * turn, wakeLeft: rand(), circuit: index * turn / count + 0.8,
	};
}

// Distance from the tip of the lips to a morsel on the surface. A positive
// pitch lifts the head. Opening the mouth also extends it a little.
export function lips(f) {
	const forward = f.long * (0.5 + 0.021 * f.gulp);
	const down = f.long * (0.032 - 0.019 * f.gulp);
	const reach = forward * Math.cos(f.pitch) + down * Math.sin(f.pitch);
	return {
		x: f.x + Math.sin(f.yaw) * reach,
		z: f.z + Math.cos(f.yaw) * reach,
		depth: f.depth + down * Math.cos(f.pitch) - forward * Math.sin(f.pitch),
	};
}

function strokes(f, rate, dt) {
	const effort = Math.min(1, 0.1 + 0.61 * f.speed / f.long + 0.21 * Math.abs(rate));
	f.beat = ease(f.beat, effort, 5, dt);
	f.bend = ease(f.bend, clip(rate * 0.53, -1, 1), 7, dt);
	f.bank = ease(f.bank, clip(-rate * f.speed * 0.39, -0.26, 0.26), 6, dt);
	f.phase = (f.phase + dt * turn * (0.47 + f.beat * 1.38)) % turn;
	f.breath = (f.breath + dt * (4.4 + 2.8 * f.beat)) % turn;
}

export function tankSwim(f, p, dt) {
	// Arc length, rather than angle, keeps their speed even through
	// the tight turns. Opposite fish stay half a circuit apart.
	const a = (p.x1 - p.x0) / 2 - 0.334, b = (p.z1 - p.z0) / 2 - 0.302;
	const advance = 0.154 / Math.hypot(a * Math.cos(f.circuit), b * Math.sin(f.circuit));
	f.circuit = (f.circuit + advance * dt) % turn;
	const cos = Math.cos(f.circuit), sin = Math.sin(f.circuit);
	f.x = p.cx + a * sin;
	f.z = p.cz + b * cos;
	const next = Math.atan2(a * cos, -b * sin);
	const rate = dt ? angle(next - f.yaw) / dt : 0;
	f.yaw = next;
	f.depth = (p.waterY - p.floorY) * 0.48 + 0.041 * Math.sin(f.circuit + 2);
	f.pitch = -0.061 * Math.cos(f.circuit + 2);
	strokes(f, rate, dt);
}

function choose(f, p, visitor) {
	const { rand, spec } = f;
	const reach = visitor ? Math.hypot(visitor.x - f.x, visitor.z - f.z) : Infinity;
	f.left = 2.5 + rand() * 4.5;
	f.going = spec.speed * (0.82 + 0.88 * rand());
	f.wantDepth = 0.108 + rand() * 0.13;
	if (reach < 1.32 && spec.bold < 0.5 && rand() < 0.74) {
		f.state = "bolt";
		f.target = { x: p.cx, z: p.cz };
		f.wantDepth = 0.277;
		f.going = 0.59;
		f.left = 1.7;
	} else if (reach < 6.3 && rand() < 0.51 * spec.bold) {
		f.state = "forage";
		f.target = {
			x: clip(visitor.x + rand() - 0.5, p.x0 + 0.68, p.x1 - 0.68),
			z: clip(visitor.z + rand() - 0.5, p.z0 + 0.68, p.z1 - 0.68),
		};
		f.wantDepth = f.long * 0.21 + rand() * 0.034;
	} else {
		// Pause with the head down over the silt between longer swims.
		const graze = rand() < 0.22;
		f.state = graze ? "graze" : "cruise";
		const heading = f.yaw + (rand() - 0.5) * 3.3;
		const reach = graze ? 0.35 : 1.2 + rand() * 2.1;
		f.target = {
			x: clip(f.x + Math.sin(heading) * reach, p.x0 + 0.67, p.x1 - 0.67),
			z: clip(f.z + Math.cos(heading) * reach, p.z0 + 0.67, p.z1 - 0.67),
		};
		if (graze) {
			f.wantDepth = 0.33;
			f.going = 0.054;
			f.left = 2 + rand() * 2;
		}
	}
	f.target.z = Math.max(f.target.z, p.inlet(f.target.x) + 0.44);
}

function stayInPond(f, p) {
	const edge = f.long * 0.57 + 0.12;
	f.x = clip(f.x, p.x0 + edge, p.x1 - edge);
	f.z = clip(f.z, p.inlet(f.x) + edge, p.z1 - edge);
}

// The approach slows down a body length out. The last few centimetres
// are a short upward stroke with the pectoral fins spread to brake.
export function pondSwim(f, p, visitor, morsel, dt) {
	f.left -= dt;
	f.coast += dt * 1.87;
	if (morsel) {
		f.target = morsel;
		f.state = morsel.insect ? "hunt" : "feed";
		f.left = 0;
	} else if (f.left <= 0) choose(f, p, visitor);
	const dx = f.target.x - f.x, dz = f.target.z - f.z;
	const gap = Math.hypot(dx, dz);
	const error = angle(Math.atan2(dx, dz) - f.yaw);
	const appetite = morsel ? 1 : 0;
	const maxRate = morsel ? 2.85 : f.state === "bolt" ? 2.6 : 1.51;
	const rate = clip(error * (3.7 + 3 * appetite), -maxRate, maxRate);
	f.yaw += rate * dt;
	const stride = 0.82 + 0.18 * Math.cos(f.coast) + 0.09 * Math.sin(f.phase);
	let speed = f.going * stride;
	let pitch = f.state === "graze" ? -0.37 : clip(2.2 * (f.depth - f.wantDepth), -0.26, 0.24);
	let depth = f.wantDepth;
	let gulp = 0;
	if (morsel) {
		const run = gap / f.long - 0.45;
		const facing = Math.max(0, Math.cos(error));
		const rise = clip(1.35 - 1.48 * run, 0, 1) * facing;
		const surge = morsel.insect ? 0.74 : 0.56;
		speed = clip((gap - 0.44 * f.long) * 2.75, -0.13, surge);
		depth = 0.176 + (f.long * 0.253 - 0.176) * rise;
		pitch = rise * 0.54;
		gulp = clip(1.24 - 5.5 * Math.abs(run), 0, 1) * facing;
	} else if (gap < 0.26 && f.state !== "graze") f.left = 0;
	if (gap < 0.09 && !morsel) speed *= 0.3;
	speed *= 0.05 + 0.95 * Math.max(0, Math.cos(error));
	f.speed = ease(f.speed, speed, morsel ? 10 : 3, dt);
	f.depth = ease(f.depth, depth, morsel ? 7.8 : 2, dt);
	f.pitch = ease(f.pitch, pitch, morsel ? 7.8 : 3, dt);
	f.gulp = ease(f.gulp, gulp, 14, dt);
	f.x += dt * f.speed * Math.sin(f.yaw);
	f.z += dt * f.speed * Math.cos(f.yaw);
	stayInPond(f, p);
	strokes(f, rate, dt);
}

// Approximate each fish with overlapping circles from the head to the
// narrow part of the tail. Let neighbours pass above or below each other.
export function separate(fish, p) {
	for (let i = 1; i < fish.length; i++) {
		for (let j = 0; j < i; j++) {
			const a = fish[i], b = fish[j];
			if (Math.hypot(a.x - b.x, a.z - b.z) > 0.65) continue;
			const ax = Math.sin(a.yaw), az = Math.cos(a.yaw);
			const bx = Math.sin(b.yaw), bz = Math.cos(b.yaw);
			for (const u of [-0.24, -0.06, 0.12, 0.30, 0.416]) {
				for (const v of [-0.24, -0.06, 0.12, 0.30, 0.416]) {
					const dx = a.x - b.x + ax * u * a.long - bx * v * b.long;
					const dz = a.z - b.z + az * u * a.long - bz * v * b.long;
					const dy = a.depth - b.depth - Math.sin(a.pitch) * a.long * u + Math.sin(b.pitch) * b.long * v;
					const gap = Math.hypot(dx, dz, dy * 0.7);
					const space = (0.147 - 0.21 * Math.abs(u - 0.1)) * a.long + (0.147 - 0.21 * Math.abs(v - 0.1)) * b.long;
					if (gap >= space || gap < 0.0001) continue;
					const shift = 0.52 * (space - gap) / gap;
					a.x += dx * shift;
					a.z += dz * shift;
					b.x -= dx * shift;
					b.z -= dz * shift;
				}
			}
		}
	}
	for (const f of fish) stayInPond(f, p);
}
