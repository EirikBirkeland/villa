// Spreading shade trees. Branches share their fork points with the leaf clusters.
import { Plant } from "./plant-geometry.js";
import { blocker } from "./mesh.js";
import { cardRank } from "./canopy.js";
import { randomGenerator } from "./noise.js";

const { Vector3 } = BABYLON;
const { sin, cos, PI } = Math;
const up = Vector3.Up();
const radial = (angle) => new Vector3(sin(angle), 0, cos(angle));
const bark = [0.56, 0.68, 0.73];

// Keep the grain running along the limb through each change of direction.
function branch(wood, nodes, tint, sides = 7) {
	let distance = 0;
	let across;
	nodes.forEach(([centre, radius], row) => {
		const previous = nodes[Math.max(0, row - 1)][0];
		const next = nodes[Math.min(nodes.length - 1, row + 1)][0];
		const axis = next.subtract(previous).normalize();
		distance += Vector3.Distance(previous, centre);
		if (!row) across = Math.abs(axis.x) > 0.9 ? up : Vector3.Right();
		const along = Vector3.Cross(axis, across).normalize();
		across = Vector3.Cross(along, axis);
		for (let edge = 0; edge <= sides; edge++) {
			const u = edge / sides;
			const angle = 2 * PI * u;
			const fold = sin(angle * 5 + distance * 0.64) + 0.65 * cos(angle * 3);
			const normal = across.scale(cos(angle)).add(along.scale(sin(angle)));
			const point = centre.add(normal.scale(radius * (1 + 0.092 * fold)));
			wood.point(point, tint, 0.85 + 0.13 * fold, distance / 1.3, u);
		}
		if (row) wood.join(sides + 1);
	});
}

// The outer leaves arch down, the narrow young leaves stand in the centre.
function nestFern(leaves, base, size, rand) {
	const phase = rand() * 6;
	for (let blade = 0; blade < 17; blade++) {
		const age = blade / 17;
		const angle = phase + blade * 2.4 + rand() * 0.25;
		const forward = radial(angle);
		const side = radial(angle + PI / 2);
		const length = size * (0.75 + 0.38 * rand());
		const twist = rand() - 0.5;
		const tint = [1.22 - age * 0.54, 1.23 - age * 0.43, 0.54 + age * 0.22];
		for (let row = 0; row <= 13; row++) {
			const t = row / 13;
			const width = length * 0.087 * (0.05 + sin(PI * t ** 1.45) ** 0.65);
			const centre = base
				.add(forward.scale(length * (0.12 + age) * t ** 1.45))
				.add(up.scale(length * (1.21 * t - (0.13 + age * 0.91) * t * t)));
			for (const edge of [-1, 0, 1]) {
				const ripple = 0.26 * sin(t * 29 + angle + edge);
				const p = centre.add(side.scale(width * edge));
				p.y += width * (Math.abs(edge) * (0.32 + ripple) + twist * edge * t);
				leaves.point(p, tint, (0.43 + 0.62 * t) * (edge ? 0.9 : 1.15), t, (edge + 1) / 2);
			}
			if (row) leaves.join(3);
		}
	}
}

function shadeTree(scene, mats, [x, z, height, spread], seed) {
	const rand = randomGenerator(seed);
	const wood = new Plant();
	const leaves = new Plant();
	const base = new Vector3(x, -0.045, z);
	const radius = height * 0.029;
	const lean = radial(rand() * 6).scale(height * 0.063);
	const trunk = (t) => base.add(lean.scale(t)).add(up.scale(t * height * 0.46));
	const crowns = [];
	const light = 0.86 + 0.64 * rand();
	branch(
		wood,
		[
			[base, radius * 1.85],
			[trunk(0.16), radius * 1.15],
			[trunk(0.58), radius],
			[trunk(1), radius * 0.74],
		],
		bark,
		13
	);
	for (let root = 0; root < 8; root++) {
		const out = radial((root * PI) / 4 + rand() * 0.37);
		const foot = base.add(out.scale(radius * (3 + rand() * 3)));
		branch(
			wood,
			[
				[trunk(0.29), radius * 0.48],
				[base.add(out.scale(radius * 1.6)), radius * 0.79],
				[foot, 0.035],
			],
			bark
		);
		if (rand() < 0.55) nestFern(leaves, foot, 0.51 + rand() * 0.57, rand);
	}
	const phase = rand() * 6;
	for (let limb = 0; limb < 7; limb++) {
		const angle = phase + limb * 2.4 + rand() * 0.4;
		const outward = radial(angle);
		const reach = spread * (0.68 - 0.078 * limb + rand() * 0.37);
		const start = trunk(0.64 + limb * 0.06);
		const bend = start.add(outward.scale(reach * 0.44)).add(up.scale(height * (0.105 + 0.1 * rand())));
		const knuckle = Vector3.Lerp(start, bend, 0.52).add(radial(angle + PI / 2).scale(0.28));
		const fork = bend.add(radial(angle + 0.29).scale(reach * 0.43)).add(up.scale(height * (0.04 + rand() * 0.21)));
		branch(
			wood,
			[
				[start, radius * 0.62],
				[knuckle, radius * 0.54],
				[bend, radius * 0.44],
				[fork, radius * 0.28],
			],
			bark,
			9
		);
		for (const side of [-1, 0, 1]) {
			const direction = radial(angle + side * 1.18);
			const tip = fork.add(direction.scale(spread * (0.2 + rand() * 0.19)));
			tip.y += height * (0.08 + 0.12 * rand() + (side ? 0 : 0.07));
			const elbow = Vector3.Lerp(fork, tip, 0.62).add(direction.scale(0.22));
			branch(
				wood,
				[
					[fork, radius * 0.29],
					[elbow, radius * 0.14],
					[tip, 0.018],
				],
				bark
			);
			const spur = elbow.add(radial(angle - side * 1.76).scale(spread * 0.18));
			spur.y += 0.27;
			branch(
				wood,
				[
					[elbow, 0.042],
					[spur, 0.012],
				],
				bark,
				5
			);
			crowns.push({ x: spur.x, y: spur.y, z: spur.z, width: spread * 0.29, height: 0.84, light: light * 0.8 });
			const width = spread * (0.49 + 0.43 * rand());
			crowns.push({ x: tip.x, y: tip.y, z: tip.z, width, height: width * (0.36 + 0.32 * rand()), light });
		}
	}
	blocker(scene, "treeFoot", { x: radius * 3, y: 2, z: radius * 3, px: x, pz: z });
	const canopy = cardRank(scene, "shadeCanopy", crowns, mats.jungle, { seed, cluster: 0.68, cover: 1.76 });
	canopy.isPickable = false;
	canopy.receiveShadows = true;
	const meshes = [wood.mesh(scene, mats.wood, "shadeTree"), canopy];
	if (leaves.positions.length) meshes.push(leaves.mesh(scene, mats.bananaLeaf, "nestFern"));
	return meshes;
}

export function growGrove(scene, mats) {
	return [
		[-28, 5, 10, 4.8],
		[-27, -14, 13, 5],
		[-28, 19, 8, 3.9],
		[-14, -18.7, 10, 4.6],
		[-5, -19, 12, 5.4],
		[5, -18, 7, 3.1],
		[18, -16, 11, 5.2],
		[27, -9, 14, 6],
		[28, 5, 9, 4.1],
		[26, 15, 11, 4.9],
		[19, 22, 7, 3.8],
		[-5, 24, 8, 3.8],
	].flatMap((spec, index) => shadeTree(scene, mats, spec, 442 + index));
}
