// The board rests on the tabletop. Its upper face is the local zero for all the food.
import { poly, sphere } from "./mesh.js";
import { spaceNoise, randomGenerator } from "./noise.js";
import { swissCheese } from "./swiss-cheese.js";

const { Mesh, MeshBuilder, TransformNode, Vector3, VertexBuffer } = BABYLON;

function surface(scene, name, mat, geometry) {
	const mesh = poly(scene, name, { ...geometry, mat, updatable: false });
	mesh.setVerticesData(VertexBuffer.ColorKind, geometry.colors);
	return mesh;
}

// Join horizontal contours from the underside, up the edge, and across the top.
function joinRings(indices, start, count, closed) {
	const end = closed ? count : count - 1;
	for (let $_ = 0; $_ < end; $_++) {
		const a = start + $_;
		const b = start + ($_ + 1) % count;
		indices.push(a, a + count, b, b, a + count, b + count);
	}
}

function board(scene, mat) {
	const positions = [], indices = [], colors = [], uvs = [];
	const layers = [
		[-0.028, 0.006], [-0.027, 0.003], [-0.024, 0], [-0.004, 0],
		[-0.001, 0.002], [0, 0.006], [0, 0.025],
	];
	const count = 36;
	layers.forEach(([y, inset], row) => {
		for (let corner = 0; corner < 4; corner++) {
			const x = corner < 2 ? 0.238 : -0.238;
			const z = corner === 0 || corner === 3 ? 0.143 : -0.143;
			for (let $_ = 0; $_ <= 8; $_++) {
				const angle = (corner + $_ / 8) * Math.PI / 2;
				const px = x + (0.039 - inset) * Math.sin(angle);
				const pz = z + (0.039 - inset) * Math.cos(angle);
				positions.push(px, y, pz);
				uvs.push((px + y) / 0.38, (pz + y) / 0.29);
				colors.push(1.15, 1.07, 0.95, 1);
			}
		}
		if (row) joinRings(indices, (row - 1) * count, count, true);
	});
	const top = count * (layers.length - 1);
	for (let $_ = 1; $_ < count - 1; $_++) {
		indices.push(0, $_, $_ + 1, top, top + $_ + 1, top + $_);
	}
	return surface(scene, "board", mat, { positions, indices, colors, uvs });
}

// A soft wheel bulges a little below the middle. Cut two sectors from
// exactly the same wheel, including the ripples in the white rind.
function wheel(scene, mats, { radius, height, from, to, blue = false }) {
	const positions = [], indices = [], colors = [], uvs = [];
	const layers = [
		[0, 0.91], [0.02, 0.962], [0.07, 0.986], [0.18, 1.006], [0.36, 1.014],
		[0.59, 1.003], [0.84, 0.995], [0.93, 0.98], [0.985, 0.949],
		[1, 0.902], [0.99, 0.78], [0.985, 0.6], [0.98, 0.4], [0.98, 0.2],
	];
	const segments = Math.ceil((to - from) * 16);
	const count = segments + 1;
	layers.forEach(([level, fraction], row) => {
		for (let $_ = 0; $_ <= segments; $_++) {
			const angle = from + (to - from) * $_ / segments;
			const r = radius * fraction;
			const x = r * Math.sin(angle);
			const z = r * Math.cos(angle);
			const y = height * level;
			const grain = spaceNoise(x, y, z, 0.007, 84);
			const billow = spaceNoise(x, y, z, 0.032, 17) - 0.5;
			const bulge = 1 + 0.035 * billow + 0.014 * (grain - 0.5);
			const ripple = 0.0028 * billow + 0.0014 * (grain - 0.5);
			positions.push(x * bulge, y + level * ripple, z * bulge);
			uvs.push((x + 0.7 * y) / 0.14, (z - y) / 0.14);
			const shade = (0.82 + 0.22 * grain) * Math.min(1, 0.59 + level * 2);
			colors.push(shade, shade, shade, 1);
		}
		if (row) joinRings(indices, (row - 1) * count, count, false);
	});
	const centre = positions.length / 3;
	const last = centre - count;
	for (const y of [0, height * 0.98]) {
		positions.push(0, y, 0);
		uvs.push(0.7 * y / 0.14, -y / 0.14);
		colors.push(0.92, 0.92, 0.92, 1);
	}
	for (let $_ = 0; $_ < segments; $_++) {
		indices.push(centre, $_, $_ + 1, centre + 1, last + $_ + 1, last + $_);
	}
	const mat = blue ? mats.cheeseBlue : mats.cheeseRind;
	const rind = surface(scene, blue ? "cheeseRound" : "cheeseWheel", mat, { positions, indices, colors, uvs });
	if (blue) return [rind];

	// Keep a sharp normal on the cut, using the same rim vertices as the rind.
	const cut = { positions: [], indices: [], colors: [], uvs: [] };
	for (const end of [0, segments]) {
		const edge = [centre, ...layers.map((layer, row) => row * count + end), centre + 1];
		const middle = cut.positions.length / 3;
		cut.positions.push(radius / 2 * Math.sin(end ? to : from), height / 2, radius / 2 * Math.cos(end ? to : from));
		cut.uvs.push(0.5, 0.25);
		cut.colors.push(1, 1, 1, 1);
		edge.forEach((index, row) => {
			const [x, y, z] = positions.slice(index * 3, index * 3 + 3);
			cut.positions.push(x, y, z);
			cut.uvs.push(Math.hypot(x, z) / radius, y / radius);
			const pale = y > height * 0.92 || y < 0.003 ? 1.12 : 0.92;
			cut.colors.push(pale, pale, pale, 1);
			const a = middle + 1 + row;
			const b = middle + 1 + (row + 1) % edge.length;
			if (end) cut.indices.push(middle, a, b);
			else cut.indices.push(middle, b, a);
		});
	}
	return [rind, surface(scene, "brieCut", mats.cheesePale, cut)];
}

// A loose bunch of grapes. The back row is supported by two rows beneath it.
function grapes(scene, mats) {
	const random = randomGenerator(429);
	const berries = [];
	const rows = [
		[-0.154, -0.102, 5, 0.014],
		[-0.13, -0.082, 5, 0.014],
		[-0.106, -0.041, 3, 0.014],
		[-0.082, -0.026, 2, 0.014],
		[-0.061, -0.034, 1, 0.014],
		[-0.142, -0.091, 5, 0.036],
		[-0.119, -0.054, 3, 0.036],
		[-0.094, -0.039, 2, 0.036],
		[-0.128, -0.072, 3, 0.057],
	];
	for (const [z, start, count, y] of rows) {
		for (let $_ = 0; $_ < count; $_++) {
			const diameter = 0.025 + random() * 0.005;
			const grape = sphere(scene, "grape", {
				px: start + $_ * 0.027 + random() * 0.003, py: y, pz: z + random() * 0.004,
				diameterX: diameter, diameterY: 0.029, diameterZ: 0.026, segments: 8, mat: mats.grape,
			});
			grape.rotation.set(random(), random(), random());
			const tint = 0.5 + random();
			const colors = [];
			for (let vertex = 0; vertex < grape.getTotalVertices(); vertex++) {
				colors.push(tint, 0.78 + 0.2 * tint, 1.4 - tint * 0.5, 1);
			}
			grape.setVerticesData(VertexBuffer.ColorKind, colors);
			berries.push(grape);
		}
	}
	const bunch = Mesh.MergeMeshes(berries, true, true);
	bunch.name = "grapes";
	const stem = MeshBuilder.CreateTube("grapeStem", {
		path: [
			new Vector3(-0.071, 0.035, -0.141), new Vector3(-0.046, 0.069, -0.132),
			new Vector3(-0.012, 0.074, -0.108), new Vector3(0.006, 0.088, -0.108),
		],
		radius: 0.0023, tessellation: 8, cap: Mesh.CAP_ALL,
	}, scene);
	stem.material = mats.wood;
	return [bunch, stem];
}

export function makePlatter(scene, mats, { x, y, z, sala = false }) {
	const root = new TransformNode("cheeseBoard", scene);
	root.position.set(x, y + 0.028, z);
	const wedge = surface(scene, "cheeseWedge", mats.cheeseGold, swissCheese());
	wedge.position.set(-0.154, 0, 0.115);
	wedge.rotation.y = -0.12;

	const brie = { radius: 0.091, height: 0.055, from: -1.24, to: -0.29 };
	const round = wheel(scene, mats, { ...brie, from: brie.to, to: brie.from + 2 * Math.PI });
	for (const piece of round) piece.position.set(0.141, 0, -0.06);
	const slice = wheel(scene, mats, brie);
	for (const piece of slice) {
		piece.position.set(0.096, 0, -0.008);
		piece.rotation.y = -0.08;
	}
	const blue = wheel(scene, mats, { radius: 0.065, height: 0.044, from: 0, to: 2 * Math.PI, blue: true });
	blue[0].position.set(0.171, 0, 0.106);
	const pieces = [board(scene, mats.wood), wedge, ...round, ...slice, ...blue, ...grapes(scene, mats)];
	for (const piece of pieces) {
		piece.parent = root;
		if (sala) piece.name = "sala-" + piece.name;
	}
	return pieces;
}
