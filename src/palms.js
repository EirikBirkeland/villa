import { Plant, stem } from "./plant-geometry.js";
import { blocker } from "./mesh.js";
import { randomGenerator } from "./noise.js";

const { Vector3 } = BABYLON;
const { sin, cos, PI } = Math;
const goldenAngle = PI * (3 - Math.sqrt(5));
const horizontal = (angle) => new Vector3(sin(angle), 0, cos(angle));
const up = Vector3.Up();

// Continuous bark around a bowed trunk. Leaf scars thicken the older
// sections and the foot flares as it meets the ground.
function bole(wood, base, height, lean, angle, radius, far, rand) {
	const drift = horizontal(angle);
	const bend = horizontal(angle + PI / 2);
	const sway = (rand() - 0.5) * 0.11;
	const count = Math.round(height / (far ? 0.78 : 0.157));
	const sides = far ? 8 : 16;
	const rows = far ? count : count * 3;
	let centre;
	for (let row = 0; row <= rows; row++) {
		const t = row / rows;
		const scar = !far && row % 3 === 1;
		const reach = height * lean * (0.28 * t + 0.29 * t * t - 0.11 * t ** 5);
		centre = base.add(drift.scale(reach)).add(bend.scale(height * sway * sin(PI * t)));
		centre.y += height * t * (1 - 0.11 * lean * lean);
		const r = radius * (1 - 0.31 * t + 0.64 * Math.exp(-t * 22) + 0.16 * t ** 10) * (scar ? 1.045 : 1);
		for (let edge = 0; edge <= sides; edge++) {
			const u = edge / sides;
			const a = 2 * PI * u;
			const ridges = 1 + 0.043 * cos(6 * a + t * 4) + 0.035 * sin(3 * a - t);
			const p = centre.add(horizontal(a).scale(r * ridges));
			p.y += 0.011 * sin(3 * a + t * 14) + 0.014 * cos(a - t * 38);
			const light = (0.64 + 0.3 * sin(PI * t)) * (scar ? 0.69 : 1);
			wood.point(p, [0.88, 0.81, 0.74], light, u * 2, centre.y / 1.15);
		}
		if (row) wood.join(sides + 1);
	}
	return centre;
}

function feather(blades, origin, azimuth, age, size, rand, far, areca) {
	const forward = horizontal(azimuth);
	const across = horizontal(azimuth + PI / 2);
	const length = size * (2.4 + 1.92 * sin(PI * age * 0.76) + rand() * 0.46);
	const pitch = 1.43 - 1.72 * age + 0.22 * (rand() - 0.5);
	const sag = 0.34 + 1.12 * Math.sqrt(age) + rand() * 0.34;
	const twist = (rand() - 0.5) * 0.84;
	const tone = 1.09 - 0.43 * age + 0.16 * rand();
	const tint = age > 0.9 && rand() < 0.55 ? [1.78, 0.66, 0.51] : [tone, 0.91 * tone, 1.08];
	const steps = far ? 14 : areca ? 25 : 36;
	const rib = [];
	let p = origin;
	for (let row = 0; row <= steps; row++) {
		const t = row / steps;
		const slope = pitch - sag * t ** 1.43;
		const tangent = forward.scale(cos(slope)).add(up.scale(sin(slope)));
		const normal = up.scale(cos(slope)).subtract(forward.scale(sin(slope)));
		const roll = twist * (t - 0.22) + 0.13 * sin(6 * t + azimuth);
		const wing = across.scale(cos(roll)).add(normal.scale(sin(roll)));
		rib.push([p, (0.006 + 0.046 * (1 - t) ** 2) * size]);
		if (row > steps * 0.12 && row < steps) {
			for (const side of [-1, 1]) {
				// Stagger the two rows. The tips trail the midrib and twist
				// down independently under their own weight.
				const root = p.add(tangent.scale(((rand() - 0.5) * length * 0.62) / steps));
				const spread = (0.31 + 0.69 * sin(PI * t) ** 0.72) * (0.78 + rand() * 0.33) * size;
				const sweep = 0.22 + 0.4 * t + 0.18 * rand();
				const droop = 0.39 + 0.59 * rand() + 0.22 * age;
				const lift = rand() * 0.41 + 0.07;
				const halfWidth = (far ? 0.095 : 0.035 + 0.015 * rand()) * size;
				const shade = 0.76 + rand() * 0.35;
				const divisions = far ? 2 : 4;
				for (let station = 0; station <= divisions; station++) {
					const v = station / divisions;
					const mid = root
						.add(wing.scale(side * spread * (v - 0.21 * v ** 3)))
						.add(tangent.scale(sweep * spread * v))
						.add(normal.scale(lift * spread * v * (1 - v)))
						.subtract(up.scale(droop * spread * v * v * 0.77));
					const width = halfWidth * (0.016 + sin(PI * (0.22 + 0.78 * v)) ** 0.61);
					for (const edge of [-1, 0, 1]) {
						const fold = edge === 0 ? 0.31 : -0.2 + side * edge * (v - 0.3);
						const pos = mid.add(tangent.scale(width * edge)).add(normal.scale(width * fold));
						blades.point(pos, tint, shade * (0.55 + 0.58 * v), v, 0.5 + edge * 0.48);
					}
					if (station) blades.join(3);
				}
			}
		}
		p = p.add(tangent.scale(length / steps)).add(across.scale((twist * t * length * 0.24) / steps));
	}
	stem(blades, rib, [1.6, 1.08, 0.66], far ? 3 : 5);
}

// Pleated fans divide into ribbons beyond the middle. Their bent ends
// hang below the rest of the fan on the lower, older leaves.
function fan(blades, origin, azimuth, age, size, rand) {
	const along = horizontal(azimuth);
	const side = horizontal(azimuth + PI / 2);
	const pitch = 1.34 - 1.91 * age;
	const axis = along.scale(cos(pitch)).add(up.scale(sin(pitch)));
	const normal = up.scale(cos(pitch)).subtract(along.scale(sin(pitch)));
	const neck = origin.add(axis.scale((1.1 + 0.46 * rand()) * size));
	stem(
		blades,
		[
			[origin, 0.05 * size],
			[neck, 0.018 * size],
		],
		[1.48, 1.17, 0.77],
		6
	);
	const radius = (1.04 + rand() * 0.35) * size;
	const tint = [0.79 + 0.32 * rand(), 0.86 + rand() * 0.19, 1.52];
	const segments = 30;
	const curl = 0.29 + age * 0.37;
	for (let finger = 0; finger < segments; finger++) {
		const length = 0.86 + 0.21 * rand();
		const droop = curl * (0.5 + rand());
		for (let row = 0; row <= 7; row++) {
			const t = row / 7;
			const tip = Math.max(0, (t - 0.47) / 0.53);
			for (const edge of [-1, 0, 1]) {
				const u = (finger + 0.5 + edge * 0.5 * (1 - tip ** 2)) / segments;
				const a = 2.15 * (2 * u - 1);
				const distance = radius * t * (1 + tip * (length - 1) - 0.15 * tip ** 2);
				const fold = (edge === 0 ? 0.052 : -0.022) * sin(t * 2.9);
				const p = neck
					.add(axis.scale(distance * cos(a)))
					.add(side.scale(distance * sin(a)))
					.add(normal.scale(radius * (fold - 0.24 * t * t * sin(a) ** 2)))
					.subtract(up.scale(radius * droop * tip ** 2));
				blades.point(p, tint, (0.59 + 0.42 * t) * (edge === 0 ? 1.07 : 0.83), t, 0.5 + edge * 0.43);
			}
			if (row) blades.join(3);
		}
	}
}

function fruit(wood, origin, scale, rand) {
	for (let nut = 0; nut < 9; nut++) {
		const angle = nut * goldenAngle;
		const centre = origin.add(horizontal(angle).scale(0.19 * scale));
		centre.y -= scale * (0.13 + 0.044 * nut);
		const tone = 0.72 + 0.42 * rand();
		for (let row = 0; row <= 8; row++) {
			const t = row / 8;
			const r = scale * 0.112 * sin(PI * t) * (1.16 - 0.37 * t);
			for (let edge = 0; edge < 10; edge++) {
				const a = (edge * PI) / 5;
				const p = centre.add(horizontal(a).scale(r * (1 + 0.08 * sin(3 * a))));
				p.y -= scale * 0.15 * cos(PI * t);
				wood.point(p, [0.84, 1.3, 0.24], tone * (0.5 + 0.5 * t), 0.4 + edge / 80, 0.3 + 0.06 * t);
			}
			if (row) wood.join(10, true);
		}
	}
}

export function makePalm(scene, mats, { x, z, height, lean, twist, seed, scale = 1, foot = true, kind = "coconut" }) {
	const rand = randomGenerator(seed * 71);
	const wood = new Plant();
	const blades = new Plant();
	const areca = kind === "areca";
	const stems = areca ? 3 : 1;
	for (let index = 0; index < stems; index++) {
		const a = twist + index * goldenAngle;
		const base = horizontal(a).scale(areca ? 0.175 : 0);
		base.y = -0.08;
		const h = height * (areca ? 1 - index * 0.19 : 1);
		const crown = bole(wood, base, h, areca ? lean * 0.52 : lean, a, scale * (areca ? 0.078 : 0.164), !foot, rand);
		const count = foot ? (areca ? 10 : 20 + Math.floor(rand() * 4)) : 12;
		for (let leaf = 0; leaf < count; leaf++) {
			const az = a + goldenAngle * leaf + 0.22 * rand();
			const age = (leaf + rand()) / count;
			const origin = crown.subtract(up.scale(age * 0.49 * scale));
			if (kind === "fan") fan(blades, origin, az, age, scale, rand);
			else feather(blades, origin, az, age, scale * (areca ? 0.56 : 1), rand, !foot, areca);
		}
		if (foot && kind === "coconut") fruit(wood, crown, scale, rand);
	}
	const meshes = [blades.mesh(scene, mats.palmLeaf, "palmLeaves"), wood.mesh(scene, mats.palmBark, "palmTrunk")];
	for (const mesh of meshes) mesh.position.set(x, 0, z);
	if (foot) blocker(scene, "palmFoot", { x: 0.75, y: 1.5, z: 0.75, px: x, pz: z });
	return meshes;
}
