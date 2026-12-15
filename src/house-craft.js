import { box, cylinder, sphere, revolve, poly } from "./mesh.js";
import { randomGenerator } from "./noise.js";

const { Vector3, VertexBuffer } = BABYLON;

// All dimensions are in metres in the house coordinate system. Collect
// the visible meshes here so each room gets just its own lights.
export function workshop(scene, meshes) {
	function keep(mesh) {
		meshes.push(mesh);
		return mesh;
	}
	function beam(name, mat, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) {
		return keep(box(scene, name, { mat, x: w, y: h, z: d, px: x, py: y, pz: z, ry, rz, rx }));
	}
	function round(name, mat, x, y, z, diameter, height, top = diameter, sides = 32) {
		return keep(cylinder(scene, name, {
			px: x, py: y, pz: z, diameter, diameterTop: top, height, tessellation: sides, mat,
		}));
	}
	function ball(name, mat, x, y, z, w, h, d) {
		return keep(sphere(scene, name, {
			px: x, py: y, pz: z, diameterX: w, diameterY: h, diameterZ: d, mat, segments: 16,
		}));
	}
	function lathe(name, mat, x, y, z, profile) {
		return keep(revolve(scene, name, { px: x, py: y, pz: z, profile, sides: 44, mat }));
	}
	function rod(name, mat, a, b, width, end = width) {
		const [x, y, z] = b.map((n, i) => (n + a[i]) * 0.5);
		const v = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
		const bar = round(name, mat, x, y, z, width, v.length(), end, 10);
		bar.rotationQuaternion = BABYLON.Quaternion.FromUnitVectorsToRef(Vector3.Up(), v.normalize(), new BABYLON.Quaternion());
		return bar;
	}
	return { scene, keep, beam, round, ball, lathe, rod };
}

// A double basket of split bamboo strips. Each strip twists around
// the shade. The two layers cross in diamonds over a rice-paper core.
export function lantern(shop, m, x, z, centre, radius, height, ceiling) {
	const { scene, keep, round, lathe } = shop;
	const bottom = centre - height / 2, top = bottom + height;
	const drop = ceiling - top;
	round("pendantCap", m.black, x, ceiling - 0.023, z, 0.14, 0.046);
	round("pendantFlex", m.black, x, ceiling - drop / 2, z, 0.012, drop);
	round("pendantSocket", m.metal, x, top + 0.008, z, 0.074, 0.08);
	const shape = t => radius * (0.58 + 0.43 * Math.sin(Math.PI * t ** 0.77) - 0.33 * t * t);
	const paper = [[0, 0.038]];
	for (let i = 0; i <= 16; i++) {
		const t = i / 16;
		paper.push([shape(t) * 0.69, height * (0.09 + 0.87 * t)]);
	}
	paper.push([0, height * 0.96]);
	lathe("pendantLiner", m.light, x, bottom, z, paper);
	for (const sign of [-1, 1]) {
		const positions = [], indices = [];
		const n = Math.round(32 + radius * 54);
		for (let i = 0; i < n; i++) {
			for (let j = 0; j <= 22; j++) {
				const t = j / 22;
				const centreAngle = 2 * Math.PI * i / n + sign * 1.16 * t;
				const r = shape(t) + sign * 0.0028;
				const k = positions.length / 3;
				for (const edge of [-1, 1]) {
					const a = centreAngle + edge * 1.09 / n;
					positions.push(x + r * Math.cos(a), bottom + t * height, z + r * Math.sin(a));
				}
				if (j) indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
			}
		}
		const mat = sign < 0 ? m.cane : m.rattan;
		mat.backFaceCulling = false;
		mat.twoSidedLighting = true;
		keep(poly(scene, "pendantBraid", { positions, indices, mat, updatable: false }));
	}
	for (const t of [0, 0.042, 0.3, 0.34, 0.893, 0.937, 0.99]) {
		const r = shape(t) + 0.004;
		const y = t * height;
		const h = t === 0 || t === 0.99 ? 0.009 : 0.0035;
		lathe("pendantBinding", t > 0.9 ? m.dark : m.cane, x, bottom, z, [
			[r - 0.008, y - h], [r + 0.004, y - h], [r + 0.006, y],
			[r + 0.004, y + h], [r - 0.008, y + h], [r - 0.008, y - h],
		]);
	}
}

// An arching leaf has a curved midrib, a fold and a little twist at its tip.
export function foliage(shop, m, x, y, z, size, seed) {
	const { scene, keep, rod } = shop;
	const rand = randomGenerator(seed);
	const positions = [], colors = [], indices = [];
	for (let i = 0; i < 22; i++) {
		const az = i * 2.4 + rand() * 0.45;
		const dx = Math.sin(az), dz = Math.cos(az);
		const reach = 0.18 + 0.79 * rand();
		const lift = 1.35 - reach * 0.88 + 0.33 * rand();
		const blade = size * (0.06 + rand() * 0.075);
		const tint = 0.38 + rand() * 0.76;
		const at = (t) => {
			const radius = size * reach * (0.11 + t * 0.91);
			return [x + dx * radius, y + size * (lift * (0.54 + 0.43 * t) + 0.21 * Math.sin(3.36 * t) - reach * t * t * 0.39), z + dz * radius];
		};
		rod("leafStalk", m.stem, [x, y - 0.02, z], at(0.01), 0.012 * size, 0.007 * size);
		for (let j = 0; j <= 14; j++) {
			const t = j / 14, width = blade * Math.sin(t * Math.PI) ** 0.69;
			const [px, py, pz] = at(t);
			const k = positions.length / 3;
			for (const side of [-1, -0.032, 0.032, 1]) {
				const across = width * side;
				positions.push(px + across * dz, py + width * (0.42 * Math.abs(side) + side * (0.51 - t)), pz - across * dx);
				const value = (Math.abs(side) < 0.1 ? 1.24 : 0.73) * tint * (0.62 + 0.55 * t);
				colors.push(value * 0.041, value * 0.174, value * 0.044, 1);
			}
			if (j) for (let a = k; a < k + 3; a++) indices.push(a - 4, a - 3, a, a, a - 3, a + 1);
		}
	}
	const leaves = keep(poly(scene, "houseLeaves", { positions, indices, mat: m.leaf, updatable: false }));
	leaves.setVerticesData(VertexBuffer.ColorKind, new Float32Array(colors));
}
