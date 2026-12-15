// The peppers and the leaves have different finishes. Keep one mesh for each.
import { Plant, stem } from "./plant-geometry.js";
import { randomGenerator } from "./noise.js";

const { Vector3 } = BABYLON;
const radial = (angle, reach, height) => new Vector3(Math.cos(angle) * reach, height, Math.sin(angle) * reach);
const green = [0.091, 0.24, 0.019];

function leaf(batch, joint, angle, length, slope, rand) {
	const base = joint.add(radial(angle, length * 0.16, length * 0.11));
	stem(batch, [[joint, 0.0015], [base, 0.00085]]);
	const across = radial(angle + Math.PI / 2, 1, 0);
	const width = length * (0.2 + 0.082 * rand());
	const roll = rand() * 0.92 - 0.46;
	const color = [0.016 + rand() * 0.035, 0.097 + rand() * 0.114, 0.014 + rand() * 0.018];
	const rib = [0.115, color[1] * 1.44, 0.039];
	const columns = [-1, -0.53, -0.052, 0, 0.052, 0.53, 1];
	for (let row = 0; row <= 10; row++) {
		const t = row / 10;
		const centre = base.add(radial(angle, length * t, length * t * (slope + 0.69 * (1 - t))));
		const half = width * (0.012 + Math.sin(Math.PI * t) ** 0.85 * (1.33 - 0.8 * t));
		for (const side of columns) {
			const point = centre.add(across.scale(side * half));
			const edge = Math.abs(side);
			point.y += half * (roll * side * t + 0.18 * edge - 0.4 * edge ** 3);
			const shade = (0.58 + 0.54 * t) * (row % 2 && edge === 0.53 ? 1.14 : 1);
			batch.point(point, side === 0 ? rib : color, shade);
		}
		if (row) batch.join(columns.length, false);
	}
}

function pepper(plant, fruit, joint, angle, ripe, upright, rand) {
	// The stalk turns upwards from the fork and ends in a green cup. Even
	// the downward hanging fruit starts at that same cup.
	const length = 0.053 + rand() * 0.025;
	const width = length * (0.11 + rand() * 0.038);
	const bend = joint.add(radial(angle, 0.017, 0.019));
	const base = bend.add(radial(angle, 0.011, upright ? 0.011 : -0.008));
	const axis = radial(angle, 0.32 + 0.72 * rand(), upright ? 1 : -1).normalize();
	const bendSide = rand() - 0.5;
	const cross = radial(angle + Math.PI / 2, Math.sign(bendSide) * (0.14 + Math.abs(bendSide) * 0.44) * length, 0);
	const tip = t => base.add(axis.scale(t * length)).add(cross.scale(t * t * (1.45 * t - 0.45)));
	stem(plant, [[joint, 0.0019], [bend, 0.00165], [base, 0.0023]]);
	stem(plant, [[base, 0.0022], [tip(0.04), width * 0.73], [tip(0.12), width * 0.87]], green, 10);
	const red = [0.53 + rand() * 0.21, 0.009 + rand() * 0.025, 0.004];
	const young = [0.11 + rand() * 0.082, 0.35, 0.018];
	const profile = [
		[0.075, 0.58], [0.12, 0.84], [0.18, 0.99], [0.26, 1], [0.39, 0.94],
		[0.55, 0.79], [0.7, 0.63], [0.85, 0.43], [0.955, 0.22], [1, 0.015],
	];
	stem(fruit, profile.map(([t, r]) => [tip(t), width * r]), ripe ? red : young, 12);
}

export function chilliPlant(scene, mats, { x, y, z, size, seed }) {
	const plant = new Plant();
	const fruit = new Plant();
	const rand = randomGenerator(seed);
	const trunk = [
		new Vector3(0, -0.018, 0), new Vector3(0.01, 0.073, -0.004),
		new Vector3(-0.008, 0.156, 0.003), new Vector3(0.014, 0.218, 0.006),
		new Vector3(0.013, 0.296, -0.013), new Vector3(0.021, 0.381, -0.007),
	];
	stem(plant, trunk.map((point, i) => [point, 0.009 - 0.00115 * i]), [0.15, 0.206, 0.034], 8);
	// Alternate sides as the trunk rises. The lowest forks spread inside
	// the neck of the pot, then lift their leaves above the rolled rim.
	for (let i = 0; i < 11; i++) {
		const angle = 0.18 + i * 2.39996 + rand() * 0.27;
		const fork = trunk[1 + Math.floor(i / 3)];
		const reach = 0.211 - i * 0.011 + rand() * 0.027;
		const tip = radial(angle, reach, 0.259 + i * 0.012 + rand() * 0.042);
		const middle = Vector3.Lerp(fork, tip, 0.51);
		middle.y = Math.max(middle.y, 0.202);
		const elbow = Vector3.Lerp(middle, tip, 0.67);
		elbow.addInPlace(radial(angle + 1.4, 0.023, -0.017));
		stem(plant, [[fork, 0.0045], [middle, 0.0036], [elbow, 0.0028], [tip, 0.0022]]);
		leaf(plant, middle, angle - 0.76, 0.12, -0.27, rand);
		leaf(plant, middle, angle + 1.27, 0.124, -0.29, rand);
		leaf(plant, elbow, angle + 0.49, 0.106, -0.38, rand);
		leaf(plant, elbow, angle + 1.82, 0.11, -0.18, rand);
		leaf(plant, tip, angle - 1.35, 0.089, 0.08, rand);
		leaf(plant, tip, angle + 0.92, 0.083, -0.03, rand);
		pepper(plant, fruit, tip, angle, i % 4 !== 3, true, rand);

		const lateral = middle.add(radial(angle - 1.21, 0.088, 0.041 + rand() * 0.031));
		stem(plant, [[middle, 0.003], [lateral, 0.002]]);
		leaf(plant, lateral, angle - 2.12, 0.092, 0.18, rand);
		leaf(plant, lateral, angle - 0.52, 0.107, -0.29, rand);
		if (i % 3 !== 1) pepper(plant, fruit, lateral, angle - 1.2, i % 3 === 0, i > 5, rand);
	}
	const crown = trunk.at(-1);
	for (let i = 0; i < 5; i++) leaf(plant, crown, i * 2.4, 0.082, 0.34, rand);
	pepper(plant, fruit, crown, 0.77, true, true, rand);

	const parts = [plant.mesh(scene, mats.plant, "chilliLeaves"), fruit.mesh(scene, mats.chilli, "chillies")];
	for (const mesh of parts) {
		mesh.position.set(x, y, z);
		mesh.scaling.setAll(size);
	}
	return parts;
}
