// Low drifts of strap leaves and spider lilies among tumbled stones.
import { Plant, stem } from "./plant-geometry.js";
import { randomGenerator } from "./noise.js";
import { courtBeds, bedTop } from "./court.js";
import { stations, halfAtRun, bermAtRun, deckAtRun } from "./stream.js";
import { cobble, onWalk } from "./garden-walk.js";

const { Vector3 } = BABYLON;
const { PI, sin, cos } = Math;
const up = Vector3.Up();
const radial = (angle) => new Vector3(cos(angle), 0, sin(angle));
const golden = PI * (3 - Math.sqrt(5));

function flowers(batch, base, size, rand) {
	const head = base.add(up.scale(size * 0.94)).add(radial(rand() * 6).scale(size * 0.12));
	stem(
		batch,
		[
			[base, size * 0.019],
			[head, size * 0.012],
		],
		[0.17, 0.32, 0.03],
		5
	);
	for (let flower = 0; flower < 4; flower++) {
		const yaw = flower * golden;
		const centre = head.add(radial(yaw).scale(0.104 * size)).add(up.scale(size * (0.085 + rand() * 0.13)));
		stem(
			batch,
			[
				[head, 0.006],
				[centre, 0.003],
			],
			[0.43, 0.52, 0.08],
			4
		);
		for (let petal = 0; petal < 6; petal++) {
			const angle = (petal * PI) / 3 + yaw + rand() * 0.23;
			const out = radial(angle);
			const across = radial(angle + PI / 2);
			const length = size * (0.128 + rand() * 0.068);
			const fall = 0.67 + 0.78 * rand();
			for (let row = 0; row <= 6; row++) {
				const t = row / 6;
				const width = length * (0.011 + 0.105 * sin(PI * t) ** 0.7);
				const p = centre
					.add(out.scale(length * (t + 0.21 * sin(t * PI))))
					.add(up.scale(length * (0.96 * t - fall * t * t)))
					.add(across.scale(length * 0.26 * t * t));
				for (const side of [-1, 1])
					batch.point(p.add(across.scale(side * width)), [0.92, 0.88, 0.24 + 0.61 * t], 0.68 + 0.31 * t);
				if (row) batch.join(2);
			}
		}
	}
}

function clump(batch, base, size, flowering, rand) {
	const phase = rand() * 6;
	const variegated = rand() < 0.39;
	const tint = variegated ? [0.18, 0.33, 0.058] : [0.049, 0.21, 0.052];
	for (let leaf = 0; leaf < 15; leaf++) {
		const age = leaf / 15;
		const angle = leaf * golden + phase + rand() * 0.51;
		const forward = radial(angle);
		const across = radial(angle + PI / 2);
		const length = size * (0.7 + 0.52 * rand());
		const roll = rand() - 0.5;
		const spread = 0.16 + 0.74 * age;
		const bend = 0.24 + rand() * 0.19 + 0.73 * age;
		for (let row = 0; row <= 8; row++) {
			const t = row / 8;
			const rib = base
				.add(forward.scale(length * spread * (0.08 + 1.26 * t - 0.29 * t * t)))
				.add(up.scale(length * (1.19 * t - bend * t ** 2.1)));
			const width = length * (0.003 + 0.054 * sin(PI * (0.16 + 0.84 * t)) ** 0.69);
			for (const side of [-1, 0, 1]) {
				const p = rib.add(across.scale(width * side));
				p.y += width * (0.32 * Math.abs(side) + side * roll);
				const colour = variegated && side === 1 ? [0.45, 0.49, 0.13] : tint;
				batch.point(p, colour, (0.32 + 0.74 * t) * (side ? 1 : 0.78));
			}
			if (row) batch.join(3);
		}
	}
	if (flowering) flowers(batch, base, size, rand);
}

export function plantBorders(scene, mats) {
	const rand = randomGenerator(1939);
	const groups = new Map();
	const low = randomGenerator(5094);
	function bed(p) {
		const cell = Math.floor(p.x / 9) + "," + Math.floor(p.z / 9);
		if (!groups.has(cell)) groups.set(cell, { stones: new Plant(), leaves: new Plant() });
		return groups.get(cell);
	}
	function stone(p, size) {
		cobble(
			bed(p).stones,
			p,
			rand() * PI,
			size,
			size * (0.48 + rand() * 0.47),
			size * (0.21 + rand() * 0.27),
			1.06 + rand() * 1.39,
			rand
		);
	}
	function plant(p, size, bloom) {
		clump(bed(p).leaves, p, size, bloom, rand);
	}

	// Small washed stones hide the straight joint between earth and paving.
	for (const { x0, x1, z0, z1 } of courtBeds) {
		for (const side of [-1, 1]) {
			for (let z = z0 + 0.09; z < z1 - 0.08; z += 0.11 + rand() * 0.075) {
				const x = side < 0 ? x0 + 0.13 : x1 - 0.13;
				const p = new Vector3(x + side * (rand() - 0.5) * 0.09, bedTop, z);
				stone(p, 0.15 + rand() * 0.13);
				const q = p.add(new Vector3(-side * (0.15 + rand() * 0.15), 0, 0));
				stone(q, 0.075 + rand() * 0.115);
				if (rand() < 0.4) plant(q, 0.26 + rand() * 0.25, rand() < 0.23);
			}
		}
	}

	// Plant in groups, leaving open grass between the sweeps and at the bench.
	const islands = [
		[-3.7, 18.06, 1.15, 0.37],
		[-6.6, 17.82, 1.64, 0.67],
		[-9.9, 17.14, 1.47, 0.78],
		[-12.36, 15.47, 0.59, 1.2],
		[-12.65, 11.4, 0.67, 1.21],
		[-14.3, 12.25, 1.25, 0.42],
		[-14.58, 18.97, 1.2, 0.53],
		[-16.1, 16.6, 0.83, 0.58],
		[-18.67, 16.98, 1.56, 0.45],
		[-22.12, 16.96, 1.12, 0.58],
		[-23.64, 14.8, 0.56, 1.71],
		[-22.92, 12.36, 1.12, 0.61],
		[-17.44, 12.27, 0.85, 0.53],
		[-5.58, 20.96, 1.53, 0.48],
		[-9.45, 20.93, 1.75, 0.58],
		[2.5, 19.24, 0.68, 1.88],
		[4.92, 17.05, 2.13, 0.74],
		[8.6, 17.32, 1.54, 0.83],
		[12.72, 14.42, 0.71, 1.83],
		[12.59, 9.92, 0.58, 2.02],
		[13.21, 4.91, 1.17, 2.9],
		[-12.61, 5.82, 0.59, 1.98],
		[-13.0, 1.56, 0.89, 1.68],
	];
	for (const [x, z, rx, rz] of islands) {
		const phase = rand() * 6;
		const density = Math.ceil(13 + rx * rz * 14);
		for (let index = 0; index < density; index++) {
			const distance = Math.sqrt(index / density);
			const angle = index * golden + phase;
			const p = new Vector3(x + rx * cos(angle) * distance, 0, z + rz * sin(angle) * distance);
			if (onWalk(p.x, p.z, 0.22)) continue;
			const size = (0.35 + rand() * 0.42) * (1.1 - distance * 0.47);
			// Small rosettes spread between the larger clumps.
			if (index % 2 === 0) {
				for (let offset = 0; offset < 2; offset++) {
					const root = p.add(radial(phase + offset * PI).scale(0.12));
					clump(bed(root).leaves, root, 0.14 + low() * 0.12, false, low);
				}
			}
			if (index < 3 || rand() < 0.38) stone(p, size * (index < 3 ? 1.14 : 0.58));
			else plant(p, size, rand() < 0.105);
		}
	}

	// Follow the actual bank cross-section. Keep the last raised section
	// clear of the waterfall and leave open stretches beside the water.
	const banks = scene.getMeshByName("streamWater") ? stations(0.43) : [];
	for (const s of banks) {
		if (s.run < 1.3 || s.run > 30.9) continue;
		for (const side of [-1, 1]) {
			const swell = sin(s.run * 1.16 + side * 2.1) + 0.66 * sin(2.35 * s.run + side);
			if (swell < 0.16) continue;
			const berm = bermAtRun(s.run);
			for (let index = 0; index < 4; index++) {
				const t = 0.14 + 0.26 * index;
				const off = side * (halfAtRun(s.run) + berm * t);
				const h = (1 - t) * deckAtRun(s.run) + t * 0.015;
				const p = new Vector3(s.x + s.nx * off, h - 0.033, s.z + s.nz * off);
				if (index === 3) plant(p, 0.42 + rand() * 0.43, rand() < 0.18);
				else stone(p, (0.24 + rand() * 0.35) * (0.58 + 0.51 * swell));
			}
		}
	}

	// Group loose cobbles in small shoals along the waterline. Their feet
	// sit under the surface even where the bank steps up above the water.
	const shoal = randomGenerator(4502);
	for (const station of banks) {
		const { run, x, z, nx, nz } = station;
		if (run < 1.1 || run > 30.6) continue;
		for (const side of [-1, 1]) {
			const depth = 0.5 + 0.27 * sin(run * 1.89 + side * 1.5) + 0.23 * cos(run * 0.77 + side * 2.45);
			if (depth < 0.13) continue;
			const line = halfAtRun(run);
			const level = deckAtRun(run) - 0.055;
			for (let rock = 0; rock < 5; rock++) {
				const reach = (shoal() - 0.39) * depth * 0.39;
				const along = (shoal() - 0.5) * 0.53;
				const off = side * (line - reach);
				const p = new Vector3(x + nx * off + nz * along, level - 0.022, z + nz * off - nx * along);
				const size = rock === 0 ? 0.14 + depth * (0.18 + 0.43 * shoal()) : 0.086 + shoal() * 0.21;
				cobble(
					bed(p).stones,
					p,
					shoal() * PI,
					size,
					size * (0.51 + shoal() * 0.46),
					size * (0.21 + 0.23 * shoal()),
					0.74 + 1.31 * shoal(),
					shoal
				);
			}
		}
	}
	const meshes = [];
	for (const { leaves, stones } of groups.values()) {
		if (leaves.positions.length) meshes.push(leaves.mesh(scene, mats.plant, "gardenLilies"));
		if (stones.positions.length) {
			const edge = stones.mesh(scene, mats.lawnStone, "borderStones");
			edge.noShadow = true;
			meshes.push(edge);
		}
	}
	return meshes;
}
