import { LIGHT_SLOTS } from "./materials.js";
import { box, sphere, revolve, poly } from "./mesh.js";

const { Vector3, Color3, Mesh, MeshBuilder, PBRMaterial, DynamicTexture } = BABYLON;
const turn = Math.PI * 2;
const { sin, cos, abs, pow } = Math;

function randomStream() {
	let state = 2391;
	return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function finish(scene, name, colour, roughness, paint, size = 512) {
	const mat = new PBRMaterial("sala" + name, scene);
	mat.roughness = roughness;
	mat.metallic = 0;
	mat.directIntensity = 0.65;
	mat.maxSimultaneousLights = LIGHT_SLOTS;
	mat.environmentIntensity = 0.56;
	mat.albedoColor = Color3.FromHexString(colour).toLinearSpace();
	if (paint) {
		const texture = new DynamicTexture(mat.name, size, scene, true);
		paint(texture.getContext(), size, randomStream());
		texture.wrapU = texture.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
		texture.update();
		texture.anisotropicFilteringLevel = 8;
		mat.albedoTexture = texture;
	}
	return mat;
}

function timber(ctx, size, random, boards) {
	const width = size / boards;
	for (let board = 0; board < boards; board++) {
		const start = board * width;
		ctx.fillStyle = "hsl(" + (24 + random() * 6) + " 44% " + (43 + 8 * random()) + "%)";
		ctx.fillRect(0, start, size, width + 1);
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, start, size, width);
		ctx.clip();
		const knot = size * random();
		for (let line = -10; line < width + 10; line += 0.55) {
			ctx.strokeStyle = random() < 0.48 ? "#40150044" : "#ffcb8935";
			ctx.lineWidth = 0.3 + random() * 1.5;
			ctx.beginPath();
			for (let x = 0; x <= size; x += 8) {
				const bend = Math.exp(-(((x - knot) / 135) ** 2)) * sin(line * 0.067);
				ctx.lineTo(x, start + line + 6 * bend + 1.3 * sin(x / 87 + board + line * 0.036) + random());
			}
			ctx.stroke();
		}
		ctx.restore();
		if (boards > 1) {
			ctx.fillStyle = "#371f16";
			ctx.fillRect(0, start, size, 1.7);
			ctx.fillStyle = "#ebc289";
			ctx.fillRect(0, start + 2, size, 0.8);
		}
	}
}

export function salaBoards(scene) {
	return finish(scene, "Floorboards", "#ffffff", 0.51, (ctx, size, random) => timber(ctx, size, random, 24), 2048);
}

// A repeating diamond with eight petals, framed by two bands of silk.
function weave(base, thread, border, rush = false) {
	return (ctx, size, random) => {
		ctx.fillStyle = base;
		ctx.fillRect(0, 0, size, size);
		const count = rush ? 24 : 6;
		const unit = size / count;
		ctx.strokeStyle = thread;
		ctx.lineWidth = 1.5;
		for (let row = 0; row < count; row++) {
			for (let column = 0; column < count; column++) {
				ctx.save();
				ctx.translate((column + 0.5) * unit, (row + 0.5) * unit);
				ctx.rotate(Math.PI / 4);
				const edge = unit * 0.68;
				ctx.strokeRect(-edge / 2, -edge / 2, edge, edge);
				if (!rush) {
					for (let petal = 0; petal < 8; petal++) {
						ctx.rotate(turn / 8);
						ctx.fillStyle = petal % 2 ? thread : border;
						ctx.beginPath();
						ctx.moveTo(0, 3);
						ctx.quadraticCurveTo(10, 14, 0, 26);
						ctx.quadraticCurveTo(-10, 14, 0, 3);
						ctx.fill();
						ctx.fillRect(-2, 32, 4, 4);
					}
				}
				ctx.restore();
			}
		}
		for (let side = 0; side < (rush ? 4 : 2); side++) {
			ctx.fillStyle = border;
			ctx.fillRect(0, 0, size, 38);
			ctx.fillStyle = "#f1c578";
			for (const line of [4, 9, 30, 35]) ctx.fillRect(0, line, size, 2);
			for (let x = 0; x < size; x += 16) {
				ctx.save();
				ctx.translate(x, 20);
				ctx.rotate(Math.PI / 4);
				ctx.fillRect(-4, -4, 8, 8);
				ctx.restore();
			}
			ctx.translate(size, 0);
			ctx.rotate(Math.PI / 2);
			if (!rush) {
				ctx.translate(size, 0);
				ctx.rotate(Math.PI / 2);
			}
		}
		for (let line = 0; line < size; line += 2) {
			ctx.fillStyle = "rgba(18,8,3," + (0.08 + random() * 0.16) + ")";
			ctx.fillRect(0, line, size, 1);
			ctx.fillStyle = "#fff6c51c";
			ctx.fillRect(line, 0, 1, size);
		}
	};
}

export function salaFurniture(scene, { x, z, floorY }) {
	const random = randomStream();
	const groups = new Map();
	function keep(mesh) {
		const mat = mesh.material;
		if (!groups.has(mat)) groups.set(mat, []);
		groups.get(mat).push(mesh);
		return mesh;
	}
	const solid = (name, colour, roughness = 0.57) => finish(scene, name, colour, roughness);
	const gold = solid("Gilt", "#f5bc61", 0.32);
	gold.metallic = 0.52;
	gold.environmentIntensity = 0.7;
	const dark = solid("Lacquer", "#552419", 0.38);
	const teak = finish(scene, "Rosewood", "#ce9b78", 0.39, (ctx, size, rand) => timber(ctx, size, rand, 1), 1024);
	const indigo = finish(scene, "Indigo", "#ffffff", 0.73, weave("#174b55", "#c4b987", "#812d30"));
	const garnet = finish(scene, "Garnet", "#ffffff", 0.7, weave("#9c343c", "#eaba72", "#272f49"));
	const flax = finish(scene, "Flax", "#ffffff", 0.85, weave("#eacda1", "#ad7647", "#8d3524"));
	const rush = finish(scene, "Rush", "#ffffff", 0.91, weave("#cb9960", "#ae7641", "#413433", true), 1024);
	const block = (mat, px, py, pz, width, height, depth) =>
		keep(box(scene, "salaPanel", { mat, px, py, pz, x: width, y: height, z: depth }));
	const oval = (mat, px, py, pz, width, height, depth, segments = 12) =>
		keep(
			sphere(scene, "salaOval", {
				mat,
				px,
				py,
				pz,
				diameterX: width,
				diameterY: height,
				diameterZ: depth,
				segments: segments <= 6 ? 3 : segments,
			}),
		);
	const lathe = (mat, px, py, pz, profile, sides = 40) =>
		keep(revolve(scene, "salaTurned", { mat, px, py, pz, profile, sides }));
	function cord(mat, points, radius, sides = 6) {
		const path = points.map((point) => new Vector3(...point));
		const mesh = MeshBuilder.CreateTube("salaCord", { path, radius, tessellation: sides, cap: Mesh.CAP_ALL }, scene);
		mesh.material = mat;
		return keep(mesh);
	}
	function surface(mat, across, along, point, reverse = false) {
		const positions = [],
			uvs = [],
			indices = [];
		const stride = across + 1;
		for (let row = 0; row <= along; row++) {
			for (let column = 0; column <= across; column++) {
				const u = column / across,
					v = row / along;
				const [px, py, pz, s = u, t = v] = point(u, v);
				positions.push(px, py, pz);
				uvs.push(s, t);
				if (!row || !column) continue;
				const a = row * stride + column - stride - 1;
				const b = a + stride;
				if (reverse) indices.push(a, b, a + 1, b, b + 1, a + 1);
				else indices.push(a, a + 1, b, b, a + 1, b + 1);
			}
		}
		return keep(poly(scene, "salaSurface", { positions, indices, uvs, mat, updatable: false }));
	}
	// Rounded rectangular outlines, sampled evenly along each corner.
	function outline(width, depth, radius) {
		const points = [];
		for (let corner = 0; corner < 4; corner++) {
			const angle = (corner * turn) / 4;
			const cx = Math.sign(cos(angle + 0.5)) * (width / 2 - radius);
			const cz = Math.sign(sin(angle + 0.5)) * (depth / 2 - radius);
			for (let step = 0; step <= 8; step++) {
				const a = angle + (step * turn) / 32;
				points.push([cx + radius * cos(a), cz + radius * sin(a)]);
			}
		}
		return [...points, points[0]];
	}
	function rim(mat, width, depth, y, radius, thickness, offset = 0) {
		cord(
			mat,
			outline(width, depth, radius).map(([x, z]) => [x, y, z + offset]),
			thickness,
		);
	}

	// Only the upward faces need a fine grid for the traced penumbrae.
	function panel(mat, y, width, height, depth, across, along) {
		block(mat, 0, y - height / 2 - 0.0006, 0, width, height, depth);
		surface(mat, across, along, (u, v) => [width * (u - 0.5), y, depth * (v - 0.5)]);
	}
	panel(rush, 0.01, 2.54, 0.01, 3.48, 144, 192);
	for (const sign of [-1, 1]) {
		for (let thread = 0; thread < 115; thread++) {
			const pos = (thread - 57) * 0.022;
			cord(
				flax,
				[
					[pos, 0.006, sign * 1.73],
					[pos + 0.004, 0.004, sign * (1.78 + random() * 0.025)],
				],
				0.005,
				4,
			);
		}
	}
	const power = (value, exponent) => Math.sign(value) * pow(abs(value), exponent);
	function seat(z, mat) {
		// Each pad has a compressed seam, a domed top and shallow button dimples.
		const shape = (u, v) => {
			const px = power(u * 2 - 1, 0.92),
				pz = power(v * 2 - 1, 0.92);
			const edge = pow((1 - px * px) * (1 - pz * pz), 0.26);
			const tuck = Math.exp(-((abs(px) - 0.5) ** 2 * 180 + pz * pz * 53));
			return [
				0.71 * px * (1 - 0.066 * pz ** 8),
				0.095 + edge * (0.07 - 0.024 * tuck + 0.003 * cos(46 * px) * pz ** 6),
				z + 0.526 * pz * (1 - 0.08 * px ** 8),
				u,
				v,
			];
		};
		surface(mat, 80, 64, shape);
		surface(
			mat,
			24,
			20,
			(u, v) => {
				const [x, y, depth] = shape(u, v);
				return [x, 0.19 - y - 0.02 * sin(Math.PI * u) * sin(Math.PI * v), depth];
			},
			true,
		);
		const seam = [];
		for (let step = 0; step <= 160; step++) {
			const t = step / 40;
			const u = Math.max(0, Math.min(1, t, 3 - t));
			const v = Math.max(0, Math.min(1, t - 1, 4 - t));
			seam.push(shape(u, v).slice(0, 3));
		}
		cord(gold, seam, 0.005);
		for (const sign of [-1, 1]) oval(dark, 0.355 * sign, 0.143, z, 0.037, 0.01, 0.037);
	}
	function bolster(z, y, mat) {
		// One stuffed roll. Gold braid follows the ends and the two fabric joins.
		const radius = 0.081;
		surface(mat, 48, 24, (u, v) => {
			const a = turn * v;
			const r = radius * (1 - 0.13 * pow(abs(2 * u - 1), 16) + 0.018 * cos(12 * a) * pow(abs(2 * u - 1), 6));
			return [1.24 * (u - 0.5), y + r * cos(a), z + r * sin(a), v, u * 2];
		});
		for (const side of [-1, 1]) {
			oval(mat, 0.617 * side, y, z, 0.039, 0.147, 0.147);
			for (const offset of [0.62, 0.529, 0.51, 0.297]) {
				const r = offset === 0.62 ? 0.071 : radius;
				cord(
					gold,
					Array.from({ length: 25 }, ($_, i) => [side * offset, y + r * cos((i * turn) / 24), z + r * sin((i * turn) / 24)]),
					0.003,
				);
			}
			for (let petal = 0; petal < 8; petal++) {
				const a = (petal * turn) / 8;
				oval(gold, 0.635 * side, y + 0.032 * cos(a), z + 0.032 * sin(a), 0.007, 0.043, 0.013, 6).rotation.x = a;
			}
			oval(dark, 0.64 * side, y, z, 0.012, 0.032, 0.032, 8);
		}
	}
	for (const sign of [-1, 1]) {
		const silk = sign > 0 ? indigo : garnet;
		seat(sign * 1.03, sign > 0 ? flax : indigo);
		for (let row = 0; row < 4; row++) {
			for (let roll = 0; roll < 4 - row; roll++) {
				const distance = 1.312 + (roll - (3 - row) / 2) * 0.152;
				bolster(sign * distance, 0.199 + row * 0.13, row === 1 ? flax : silk);
			}
		}
	}

	// A low, stepped table with turned feet, petal carving and a pierced apron.
	const top = 0.412;
	panel(teak, top, 1.47, 0.048, 0.87, 96, 58);
	rim(dark, 1.47, 0.87, top - 0.024, 0.025, 0.026);
	for (const inset of [0.032, 0.045]) rim(gold, 1.47 - inset, 0.87 - inset, top, 0.037, 0.0024);
	rim(gold, 1.515, 0.915, top - 0.018, 0.045, 0.003);
	rim(dark, 1.42, 0.82, 0.354, 0.04, 0.019);
	rim(gold, 1.446, 0.846, 0.352, 0.04, 0.004);
	for (const side of [-1, 1]) {
		for (const end of [-1, 1]) {
			const x = side * 0.62,
				z = end * 0.326;
			lathe(teak, x, 0, z, [
				[0, 0.01],
				[0.075, 0.01],
				[0.078, 0.023],
				[0.068, 0.035],
				[0.052, 0.044],
				[0.043, 0.068],
				[0.047, 0.092],
				[0.066, 0.112],
				[0.065, 0.129],
				[0.043, 0.147],
				[0.034, 0.201],
				[0.043, 0.248],
				[0.064, 0.265],
				[0.071, 0.284],
				[0.055, 0.305],
				[0.072, 0.334],
				[0.076, 0.37],
				[0, 0.37],
			]);
			for (const [y, r] of [
				[0.034, 0.071],
				[0.124, 0.067],
				[0.261, 0.063],
				[0.296, 0.067],
			]) {
				lathe(gold, x, y, z, [
					[r - 0.006, 0],
					[r, 0.002],
					[r, 0.008],
					[r - 0.006, 0.011],
				]);
			}
			for (let flute = 0; flute < 12; flute++) {
				const a = (turn * flute) / 12;
				oval(dark, x + 0.035 * cos(a), 0.197, z + 0.035 * sin(a), 0.013, 0.113, 0.013, 8);
			}
		}
		for (const across of [false, true]) {
			const length = across ? 1.24 : 0.652;
			const edge = side * (across ? 0.333 : 0.627);
			const point = (distance, y, offset = 0) =>
				across ? [distance, y, edge + side * offset] : [edge + side * offset, y, distance];
			const scallop = (t) => 0.265 - 0.057 * pow(abs(t), 6) + 0.019 * cos(t * Math.PI * 3);
			surface(
				teak,
				96,
				3,
				(u, v) => {
					const t = u * 2 - 1;
					return point((t * length) / 2, 0.366 * (1 - v) + scallop(t) * v);
				},
				across ? side < 0 : side > 0,
			);
			cord(
				gold,
				Array.from({ length: 97 }, ($_, i) => point((i / 96 - 0.5) * length, scallop(i / 48 - 1), 0.002)),
				0.005,
			);
			const count = across ? 9 : 5;
			for (let motif = 0; motif < count; motif++) {
				const centre = length * ((motif + 0.5) / count - 0.5);
				for (let petal = -2; petal <= 2; petal++) {
					const a = petal * 0.56;
					const pos = point(centre + 0.026 * sin(a), 0.289 + 0.024 * cos(a), 0.006);
					const leaf = oval(gold, ...pos, across ? 0.012 : 0.009, 0.046, across ? 0.009 : 0.012, 6);
					if (across) leaf.rotation.z = -a;
					else leaf.rotation.x = a;
				}
			}
		}
	}
	panel(garnet, top + 0.004, 1.42, 0.004, 0.56, 174, 70);

	const porcelain = solid("Celadon", "#80ab98", 0.23);
	const blue = solid("Cobalt", "#183955", 0.25);
	const milk = solid("Ivory", "#fff1d3", 0.58);
	const leaf = solid("Leaf", "#477331");
	const peel = solid("YoungCoconut", "#92a340");
	const yellow = solid("Mango", "#ffac19");
	const pink = solid("Dragonfruit", "#e22866");
	const violet = solid("Mangosteen", "#501f34");
	const hot = solid("Hibiscus", "#fa554e");
	const table = top + 0.005;
	function band(mat, x, y, z, r, thickness = 0.002) {
		lathe(
			mat,
			x,
			y,
			z,
			[
				[r - thickness, -thickness],
				[r, 0],
				[r - thickness, thickness],
			],
			48,
		);
	}
	function dish(x, z, r) {
		lathe(
			porcelain,
			x,
			table,
			z,
			[
				[0, 0],
				[r * 0.62, 0],
				[r * 0.68, 0.009],
				[r * 0.88, 0.014],
				[r, 0.035],
				[r, 0.04],
				[r * 0.96, 0.04],
				[r * 0.8, 0.022],
				[r * 0.64, 0.015],
				[0, 0.015],
			],
			64,
		);
		band(gold, x, table + 0.04, z, r + 0.001, 0.003);
		band(blue, x, table + 0.03, z, r * 0.88, 0.004);
		for (let i = 0; i < 36; i++) {
			const a = (turn * i) / 36;
			oval(blue, x + r * 0.926 * sin(a), table + 0.037, z + r * 0.926 * cos(a), 0.009, 0.006, r * 0.07, 5).rotation.y = a;
		}
	}
	function blossom(x, y, z, r) {
		for (let petal = 0; petal < 5; petal++) {
			const a = (turn * petal) / 5;
			const pet = oval(milk, x + 0.46 * r * sin(a), y, z + 0.46 * r * cos(a), r * 0.57, 0.012, r * 1.14, 10);
			pet.rotation.set(-0.24, a, 0.3);
		}
		oval(yellow, x, y + 0.004, z, 0.47 * r, 0.017, 0.47 * r);
	}
	// A trimmed young coconut, its cap cut away to show the white husk.
	const coconutX = -0.49,
		coconutZ = 0.116;
	dish(coconutX, coconutZ, 0.137);
	const base = table + 0.015;
	lathe(
		peel,
		coconutX,
		base,
		coconutZ,
		[
			[0, 0],
			[0.069, 0],
			[0.09, 0.025],
			[0.103, 0.073],
			[0.104, 0.113],
			[0.097, 0.15],
			[0.089, 0.166],
			[0, 0.166],
		],
		32,
	);
	lathe(
		milk,
		coconutX,
		base,
		coconutZ,
		[
			[0.098, 0.144],
			[0.096, 0.168],
			[0.055, 0.212],
			[0.028, 0.212],
			[0.022, 0.196],
			[0.022, 0.177],
		],
		12,
	);
	oval(dark, coconutX, base + 0.184, coconutZ, 0.046, 0.006, 0.046);
	cord(
		flax,
		[
			[coconutX, base + 0.18, coconutZ],
			[-0.53, base + 0.341, 0.14],
			[-0.582, base + 0.39, 0.15],
		],
		0.006,
		12,
	);
	blossom(-0.441, base + 0.211, 0.129, 0.044);

	// The tea service, with a curved spout and a loop handle.
	const teaX = 0.489,
		teaZ = -0.105;
	lathe(
		blue,
		teaX,
		table,
		teaZ,
		[
			[0, 0],
			[0.064, 0],
			[0.068, 0.012],
			[0.093, 0.03],
			[0.105, 0.072],
			[0.102, 0.108],
			[0.083, 0.135],
			[0.057, 0.146],
			[0.058, 0.16],
			[0, 0.16],
		],
		56,
	);
	for (const [y, r] of [
		[0.015, 0.074],
		[0.045, 0.1],
		[0.11, 0.103],
		[0.152, 0.06],
	])
		band(gold, teaX, table + y, teaZ, r, 0.003);
	oval(porcelain, teaX, table + 0.162, teaZ, 0.123, 0.038, 0.123);
	oval(gold, teaX, table + 0.192, teaZ, 0.029, 0.028, 0.029);
	for (let i = 0; i < 16; i++) {
		const a = (turn * i) / 16;
		oval(porcelain, teaX + 0.104 * sin(a), table + 0.078, teaZ + 0.104 * cos(a), 0.018, 0.048, 0.005, 8).rotation.y = a;
	}
	cord(
		blue,
		Array.from({ length: 25 }, ($_, i) => {
			const a = (i / 24 - 0.5) * 3.95;
			return [teaX + 0.094 + 0.061 * cos(a), table + 0.09 + 0.061 * sin(a), teaZ];
		}),
		0.012,
		10,
	);
	surface(blue, 32, 20, (u, v) => {
		const r = 0.014 + 0.035 * (1 - v) ** 3;
		return [teaX - 0.072 - 0.119 * v, table + 0.066 + 0.086 * v * v + r * cos(turn * u), teaZ + r * sin(turn * u)];
	});
	for (const x of [0.35, 0.549]) {
		dish(x, 0.149, 0.083);
		lathe(porcelain, x, base, 0.149, [
			[0, 0],
			[0.033, 0],
			[0.035, 0.009],
			[0.048, 0.029],
			[0.054, 0.073],
			[0.05, 0.075],
			[0.045, 0.032],
			[0, 0.014],
		]);
		band(gold, x, base + 0.074, 0.149, 0.055);
		oval(dark, x, base + 0.063, 0.149, 0.099, 0.005, 0.099);
	}
	// Fruit on a banana leaf, with cut surfaces facing the pavilion entrance.
	dish(-0.063, -0.028, 0.274);
	surface(
		leaf,
		112,
		34,
		(u, v) => {
			const a = turn * u;
			return [-0.063 + 0.237 * v * cos(a), base + 0.014 - 0.004 * v * v, -0.028 + 0.209 * v * sin(a)];
		},
		true,
	);
	const fruitY = base + 0.014;
	for (const [x, z, y] of [
		[0.071, -0.088, 0],
		[0.059, 0.016, 0],
		[0.012, -0.042, 0.069],
	]) {
		oval(violet, x, fruitY + y + 0.052, z, 0.113, 0.106, 0.11, 18);
		for (let i = 0; i < 4; i++) {
			const a = (turn * i) / 4;
			oval(leaf, x + 0.017 * cos(a), fruitY + y + 0.101, z + 0.017 * sin(a), 0.05, 0.017, 0.028, 8).rotation.y = -a;
		}
	}
	lathe(violet, -0.098, fruitY, 0.104, [
		[0, 0],
		[0.036, 0.008],
		[0.053, 0.03],
		[0.056, 0.051],
		[0, 0.051],
	]);
	oval(hot, -0.098, fruitY + 0.052, 0.104, 0.101, 0.009, 0.101);
	for (let i = 0; i < 6; i++) {
		const a = (turn * i) / 6;
		oval(milk, -0.098 + 0.022 * sin(a), fruitY + 0.056, 0.104 + 0.022 * cos(a), 0.023, 0.037, 0.044).rotation.y = a;
	}
	// Score the mango cheeks and turn the cubes out on the curved skin.
	for (const [x, z] of [
		[-0.207, -0.038],
		[0.024, 0.134],
	]) {
		oval(yellow, x, fruitY + 0.021, z, 0.114, 0.045, 0.175, 18);
		for (let row = -2; row <= 2; row++) {
			for (let column = -1; column <= 1; column++) {
				const height = 0.05 - 0.004 * row * row - 0.006 * column * column;
				const cube = oval(yellow, x + column * 0.034, fruitY + height, z + row * 0.031, 0.032, 0.036, 0.029, 8);
				const coords = cube.getVerticesData("position");
				const half = [0.016, 0.018, 0.0145];
				for (let i = 0; i < coords.length; i++) {
					const r = half[i % 3];
					coords[i] = r * power(coords[i] / r, 0.38);
				}
				cube.setVerticesData("position", coords);
				cube.createNormals();
				cube.rotation.set(row * 0.19, 0, -column * 0.19);
			}
		}
	}
	for (let slice = 0; slice < 3; slice++) {
		const x = -0.116 + slice * 0.056,
			z = -0.156 + slice * 0.014;
		const y = fruitY + 0.023 + slice * 0.023;
		oval(pink, x, y, z, 0.134, 0.047, 0.119, 18);
		oval(milk, x, y + 0.014, z, 0.116, 0.029, 0.101, 24);
		for (let seed = 0; seed < 39; seed++) {
			const a = random() * turn,
				r = Math.sqrt(random()) * 0.9;
			oval(
				blue,
				x + 0.058 * r * sin(a),
				y + 0.014 + 0.0145 * Math.sqrt(1 - r * r),
				z + 0.05 * r * cos(a),
				0.003,
				0.002,
				0.004,
				4,
			);
		}
	}
	blossom(-0.28, table + 0.03, 0.231, 0.051);
	blossom(-0.341, table + 0.02, 0.278, 0.034);

	// Consolidate the joinery, stitching and tableware before registering shadows.
	return Array.from(groups, ([mat, pieces]) => {
		const mesh = pieces.length === 1 ? pieces[0] : Mesh.MergeMeshes(pieces, true, true);
		mesh.name = mat.name;
		mesh.position.addInPlace(new Vector3(x, floorY, z));
		return mesh;
	});
}

// RGB holds diffuse visibility. The fourth channel stores the fraction of
// the pendant visible from each vertex, independent of the daylight cycle.
class SalaLight extends BABYLON.MaterialPluginBase {
	constructor(material, lamp) {
		super(material, "SalaLight", 211, {}, true, true);
		this.lamp = lamp;
		// The moving cat cannot be baked into the fabric. Track its contact
		// separately, even when it leaves the cushion and crosses the mat.
		this.cat = null;
		if (["salaFlax", "salaRush", "salaIndigo"].includes(material.name)) {
			const scene = material.getScene();
			scene.onBeforeRenderObservable.addOnce(() => {
				this.cat = scene.getNodeByName("cat1");
			});
		}
	}

	getUniforms() {
		return {
			ubo: [{ name: "salaLight", size: 4, type: "vec4" }],
			vertex: "#ifndef WEBGL2\nuniform vec4 salaLight;\n#endif\n",
		};
	}

	bindForSubMesh(buffer) {
		const light = Math.min(1, this.lamp.intensity / this.lamp.baseIntensity);
		const position = this.cat ? this.cat.position : Vector3.ZeroReadOnly;
		buffer.updateFloat4("salaLight", light, position.x, position.y, position.z);
	}

	getCustomCode(stage) {
		if (stage !== "vertex") return null;
		return {
			CUSTOM_VERTEX_MAIN_END: `#ifdef VERTEXCOLOR
				vColor.rgb *= mix(1.0, 0.18 + 0.82 * color.a, salaLight.x);
				vec3 offset = (worldPos.xyz - salaLight.yzw) * vec3(3.4, 9.0, 4.2);
				vColor.rgb *= 1.0 - 0.78 * exp(-dot(offset, offset));
				vColor.a = 1.0;
			#endif`,
		};
	}
}

export async function loadSalaLight() {
	const response = await fetch(new URL("../assets/sala-light.bin", import.meta.url));
	if (!response.ok) throw new Error("Could not load the sala lighting");
	return new Uint8Array(await response.arrayBuffer());
}

export function lightSala(parts, light, lamp) {
	const count = parts.reduce((total, mesh) => total + mesh.getTotalVertices(), 0);
	if (light.length !== count * 4) throw new Error("The sala geometry changed. Rebuild the lighting with tools/sala-light.cpp.");
	let offset = 0;
	for (const mesh of parts) {
		const colours = new Float32Array(mesh.getTotalVertices() * 4);
		for (let i = 0; i < colours.length; i++) colours[i] = light[offset++] / 255;
		mesh.setVerticesData("color", colours);
		mesh.hasVertexAlpha = false;
		new SalaLight(mesh.material, lamp);
	}
}
