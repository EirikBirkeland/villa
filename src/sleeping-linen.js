import { poly } from "./mesh.js";

const { MeshBuilder, Vector3, VertexBuffer } = BABYLON;
const { sin, cos, max, abs, PI } = Math;
const linen = [0.97, 0.94, 0.86];

function grid(scene, name, mat, columns, rows, colour, point, reverse = false) {
	const positions = [], indices = [], uvs = [], colors = [];
	for (let row = 0; row <= rows; row++) {
		for (let col = 0; col <= columns; col++) {
			const [x, y, z, u, v, tone] = point(col / columns, row / rows);
			positions.push(x, y, z);
			uvs.push(u, v);
			colors.push(colour[0] * tone, colour[1] * tone, colour[2] * tone, 1);
			if (!row || !col) continue;
			const d = row * (columns + 1) + col;
			const a = d - columns - 2;
			indices.push(a, a + 1, d, a, d, d - 1);
		}
	}
	if (reverse) indices.reverse();
	const fabric = poly(scene, name, { positions, indices, uvs, mat, updatable: false });
	fabric.setVerticesData(VertexBuffer.ColorKind, colors);
	return fabric;
}

function cord(scene, mat, paths, radius, colour) {
	const path = paths.map(([x, y, z]) => new Vector3(x, y, z));
	const tube = MeshBuilder.CreateTube("bedPiping", { path, radius, tessellation: 6 }, scene);
	const tint = [];
	for (let $_ = 0; $_ < tube.getTotalVertices(); $_++) tint.push(...colour, 1);
	tube.setVerticesData(VertexBuffer.ColorKind, tint);
	tube.material = mat;
	return tube;
}

// Two pillow faces meet in a narrow piping. Gather the fabric at the edge and
// let the pressure of the filling smooth the creases towards the middle.
function pillow(scene, mat, { x, y, z, width, height, depth, tilt, lean, colour }) {
	function face(u, v, side) {
		const a = 2 * u - 1, b = 1 - 2 * v;
		const sx = 1 - a ** 4, sy = 1 - b ** 4;
		const pressure = (sx * sy) ** 0.48;
		const gathers = 0.005 * (a ** 6 * sin(24 * b + 3 * a) + b ** 6 * sin(32 * a + 4 * b));
		const px = a * width * (0.5 - 0.033 * b ** 8) + 0.008 * sin(b * 7 + a);
		const py = b * height * (0.5 - 0.046 * a ** 6) + 0.006 * cos(7 * a + b + x) - 0.009 * sx;
		const pz = side * pressure * (depth + gathers * 2) - py * lean + 0.013 * sin(5 * a + 2 * x + b);
		const edge = Math.min(sx, sy);
		const shade = (0.67 + 0.32 * pressure + gathers * 6 + b * 0.11) * (0.78 + 0.22 * Math.min(1, 5 * edge));
		return [x + px * cos(tilt) - py * sin(tilt), y + py * cos(tilt) + px * sin(tilt), z + pz, px / 0.32, py / 0.32, shade];
	}
	const halves = [1, -1].map(side => grid(scene, "bedPillow", mat, 42, 24, colour, (u, v) => face(u, v, side), side < 0));
	if (height < 0.3) {
		// Two narrow bands of hand stitching on the lumbar cushion.
		for (const u of [0.16, 0.84]) {
			const stitch = offset => Array.from({ length: 57 }, (_, i) => {
				const [x, y, z] = face(u + offset(i), i / 56, 1);
				return [x, y, z + 0.001];
			});
			for (const edge of [-1, 1]) {
				halves.push(cord(scene, mat, stitch(() => 0.031 * edge), 0.0036, [0.95, 0.65, 0.31]));
				halves.push(cord(scene, mat, stitch(i => 0.024 * edge * sin(i * PI / 8)), 0.0024, linen));
			}
		}
	}
	const seam = [];
	for (const [x0, y0, dx, dy] of [[0, 0, 1, 0], [1, 0, 0, 1], [1, 1, -1, 0], [0, 1, 0, -1]]) {
		for (let $_ = 0; $_ < 32; $_++) seam.push(face(x0 + dx * $_ / 32, y0 + dy * $_ / 32, 1));
	}
	seam.push(seam[0]);
	return [...halves, cord(scene, mat, seam, 0.005, colour.map(c => c * 0.66 + 0.16))];
}

// The quilt and runner follow one curved surface. A strip first rounds the
// mattress edge, then hangs vertically. At the corners both edges turn under
// gravity and gather into longer folds.
function blankets(scene, cloth, cx, top, cz) {
	function drape(u, v, runner = false) {
		const x = (2 * u - 1) * (runner ? 1.076 : 1.048);
		const turn = -0.56 + 0.027 * sin(x * 6 + 2) - 0.016 * cos(13 * x);
		const z = runner ? 0.34 + v * 0.486 - 0.046 * x + 0.009 * sin(x * 7) : turn + v * (1.231 - turn);
		const dx = max(0, abs(x) - 0.768), dz = max(0, z - 0.941);
		const length = Math.hypot(dx, dz);
		const radius = 0.077;
		const arc = Math.min(PI / 2, length / radius);
		const down = max(0, length - radius * PI / 2);
		// Cloth caught by the timber lip flares out onto it at the corners.
		const lip = max(0, down - 0.163);
		const fall = radius * (1 - cos(arc)) + down - lip * 0.9;
		const corner = Math.atan2(dz, dx);
		const wave = 0.65 * sin(16 * z + 22 * x + 8 * corner + 1.6 * cos(12 * x - 5 * z))
			+ 0.36 * sin(29 * x - 35 * z + 6 * corner);
		const gather = wave * (0.003 * sin(arc) + down * 0.06);
		const extra = runner ? 0.009 + 0.002 * sin(7 * x + v * 5) : 0;
		const bend = (radius + extra) * sin(arc) + gather + down * 0.075 + 0.67 * lip;
		const px = x + Math.sign(x) * dx * (length ? bend / length - 1 : 0);
		const pz = z + dz * (length ? bend / length - 1 : 0);
		const rumple = 0.005 * sin(12 * x + z * 5) + 0.004 * cos(21 * z + x * 5)
			+ 0.003 * sin(33 * x + 10 * z) + 0.002 * wave;
		const fold = Math.exp(-((z - turn - 0.053) ** 2) / 0.004);
		const ridge = Math.exp(-((z - turn - 0.218) ** 2) / 0.00085);
		const py = top - fall + rumple + extra * cos(arc) + fold * 0.034 + ridge * 0.009;
		const overhang = 1 - 0.25 * sin(arc) - 0.87 * down + gather * 5;
		const crease = 1 - 0.21 * ridge - 0.2 * Math.exp(-((z - turn - 0.25) ** 2) / 0.0008);
		const press = 1 - 0.36 * Math.exp(-((z + 0.51) ** 2) / 0.010);
		const tone = overhang * crease * press * (1 + rumple * 7 - 0.2 * (1 - v));
		return [cx + px, py, cz + pz, x / (runner ? 0.486 : 0.32), runner ? v : z / 0.32, tone];
	}
	const meshes = [
		grid(scene, "bedQuilt", cloth.linen, 106, 108, linen, drape),
		grid(scene, "bedRunner", cloth.indigo, 110, 28, [1, 1, 1], (u, v) => drape(u, v, true)),
	];
	for (const [at, radius] of [[0, 0.022], [0.116, 0.008], [1, 0.006]]) {
		const path = Array.from({ length: 107 }, (_, i) => drape(i / 106, at));
		meshes.push(cord(scene, cloth.linen, path, radius, at === 0.116 ? [0.59, 0.49, 0.34] : linen));
	}
	for (const edge of [0, 1]) {
		const path = Array.from({ length: 109 }, (_, i) => drape(edge, i / 108));
		meshes.push(cord(scene, cloth.linen, path, 0.007, linen));
	}
	return meshes;
}

export function bedding(scene, cloth, x, top, z) {
	const sheets = blankets(scene, cloth, x, top, z);
	// Contact shade under the platform softens across the rush mat.
	sheets.push(grid(scene, "bedMat", cloth.cane, 64, 32, [1, 1, 1], (u, v) => {
		const px = (u - 0.5) * 2.244, pz = (v - 0.5) * 1.03;
		const outside = Math.hypot(max(0, abs(px) - 0.814), max(0, pz + 0.07));
		const light = 0.086 + 0.91 * (1 - Math.exp(-outside * 6.5));
		return [x + px, top - 0.57, z + 1.065 + pz, px / 0.27, pz / 0.27, light];
	}));
	for (const sign of [-1, 1]) {
		sheets.push(...pillow(scene, cloth.linen, {
			x: x + 0.402 * sign, y: top + 0.188, z: z - 0.798,
			width: 0.796, height: 0.54, depth: 0.112, tilt: sign * 0.036, lean: 0.3, colour: linen,
		}));
		sheets.push(...pillow(scene, cloth.linen, {
			x: x + 0.334 * sign, y: top + 0.163, z: z - 0.598,
			width: 0.642, height: 0.392, depth: 0.104, tilt: -sign * 0.052, lean: 0.4,
			colour: sign < 0 ? [0.13, 0.3, 0.275] : [0.049, 0.116, 0.18],
		}));
	}
	sheets.push(...pillow(scene, cloth.linen, {
		x: x + 0.028, y: top + 0.127, z: z - 0.392, width: 0.574, height: 0.255,
		depth: 0.101, tilt: 0.014, lean: 0.24, colour: [0.49, 0.124, 0.063],
	}));
	return sheets;
}
