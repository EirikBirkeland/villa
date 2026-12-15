// The collecting basket is drawn once and shared by all five plants.
// A basket's origin is ten centimetres above the surface it stands on.
import { randomGenerator } from "./noise.js";
import { LIGHT_SLOTS } from "./materials.js";

const { Mesh, VertexData, Color3, PBRMaterial } = BABYLON;
const turn = Math.PI * 2;
const stakes = 56;
const courses = 16;
const bottom = 0.011;
const rise = 0.009;
const rim = bottom + courses * rise;
const cane = [0.78, 0.46, 0.185];
const straw = [1, 0.68, 0.32];
const bark = [0.29, 0.092, 0.031];
const cord = [0.51, 0.24, 0.078];

function radius(y) {
	const t = (y - bottom) / (rim - bottom);
	return 0.134 + 0.061 * t + 0.012 * Math.sin(Math.PI * t);
}

function around(angle, r, y) {
	return [Math.sin(angle) * r, y - 0.1, Math.cos(angle) * r];
}

// A surface is a grid of points. The sides of the thin split bamboo are visible
// from either side, so every strip contributes to the lining as well as the outside.
function geometry() {
	const positions = [], indices = [], colors = [];
	const vertex = (point, tint, value = 1) => {
		positions.push(...point);
		colors.push(tint[0] * value, tint[1] * value, tint[2] * value, 1);
	};
	function grid(length, width, draw) {
		const begin = positions.length / 3;
		for (let i = 0; i <= length; i++) {
			for (let j = 0; j <= width; j++) {
				draw(i / length, j / width);
				if (!i || !j) continue;
				const a = begin + i * (width + 1) + j;
				const b = a - width - 1;
				indices.push(a, b, a - 1, a - 1, b, b - 1);
			}
		}
	}
	function create(scene, name, material) {
		const mesh = new Mesh(name, scene);
		const data = new VertexData();
		const normals = [];
		VertexData.ComputeNormals(positions, indices, normals);
		Object.assign(data, { positions, normals, colors, indices });
		data.applyToMesh(mesh);
		mesh.material = material;
		mesh.receiveShadows = true;
		return mesh;
	}
	return { grid, vertex, create };
}

function weave({ grid, vertex }, rand) {
	// Interlace split uprights and horizontal strands, a half wave apart at every crossing.
	for (let i = 0; i < stakes; i++) {
		const shade = 0.8 + rand() * 0.25;
		grid(courses * 2, 2, (t, across) => {
			const y = bottom + t * rise * courses;
			const wave = Math.sin(Math.PI * (t * courses + i));
			const angle = turn * (i + (across - 0.5) * 0.93) / stakes;
			const edge = across === 0.5 ? 1 : 0.69;
			const diamond = Math.abs(i % 8 - 4) + Math.abs(2 * courses * t - courses) / 2;
			const color = diamond > 2.5 && diamond < 4.5 ? bark : cane;
			vertex(around(angle, radius(y) + wave * 0.0021, y), color, edge * shade * (0.88 + wave * 0.12));
		});
	}
	for (let row = 0; row < courses; row++) {
		const shade = 0.81 + rand() * 0.19;
		const color = row === 2 || row === 13 ? bark : row % 3 ? straw : cane;
		grid(stakes * 2, 2, (t, across) => {
			const y = bottom + (row + 0.5 + (across - 0.5) * 0.96) * rise;
			const wave = -Math.cos(Math.PI * (t * stakes + row));
			const edge = across === 0.5 ? 1 : 0.73;
			vertex(around(t * turn, radius(y) + wave * 0.0021, y), color, edge * shade * (0.87 + 0.13 * wave));
		});
	}

	// The floor is a square weave clipped to a circle and tucked into the foot ring.
	const spacing = 0.011;
	for (let strip = -12; strip <= 12; strip++) {
		for (const reverse of [false, true]) {
			const shade = 0.54 + rand() * 0.18;
			grid(48, 2, (t, across) => {
				const x = (strip + (across - 0.5) * 0.98) * spacing;
				const z = (t * 2 - 1) * Math.sqrt(0.139 ** 2 - x ** 2);
				const wave = Math.cos(Math.PI * (z / spacing + strip)) * (reverse ? -1 : 1);
				const y = bottom - 0.1 + wave * 0.0017;
				vertex(reverse ? [z, y, x] : [x, y, z], cane, shade * (across === 0.5 ? 1 : 0.74));
			});
		}
	}
}

function binding({ grid, vertex }) {
	const hoop = (radius, y, thickness, tint) => {
		grid(112, 8, (t, s) => {
			const r = radius + Math.cos(s * turn) * thickness;
			vertex(around(t * turn, r, y + Math.sin(s * turn) * thickness), tint);
		});
	};
	hoop(0.134, 0.008, 0.008, cord);
	hoop(0.139, 0.017, 0.0035, bark);
	hoop(0.195, rim, 0.0075, straw);
	hoop(0.196, rim - 0.008, 0.0038, bark);
	// Short loops of darker cane lash the rolled lip to the last course.
	for (let i = 0; i < stakes; i++) {
		grid(10, 1, (t, s) => {
			const angle = turn * (i + s * 0.24 + 0.17 * Math.sin(t * turn)) / stakes;
			vertex(around(angle, 0.195 + Math.cos(t * turn) * 0.0081, rim - 0.002 + Math.sin(t * turn) * 0.0108), cord);
		});
	}
	for (const side of [-1, 1]) {
		// Both feet of each loop overlap the binding. Each loop is a pair of bent canes.
		for (const offset of [-0.0031, 0.0031]) {
			grid(32, 7, (t, s) => {
				const angle = t * Math.PI;
				const y = rim - 0.012 + Math.sin(angle) * 0.076;
				const z = Math.cos(angle) * 0.061;
				const r = Math.sin(s * turn) * 0.0037;
				const x = 0.184 + offset + Math.sin(angle) * 0.018 + Math.cos(s * turn) * 0.0037;
				vertex([side * x, y - 0.1 + r * Math.sin(angle), z + r * Math.cos(angle)], offset > 0 ? cane : straw);
			});
		}
		for (const end of [-1, 1]) {
			for (let i = 0; i < 4; i++) {
				grid(9, 1, (t, s) => {
					const y = rim + 0.005 + (i + s * 0.8) * 0.0035;
					const x = 0.188 + (y - rim) * 0.24 + Math.sin(t * turn) * 0.0074;
					const z = 0.059 - (y - rim) * 0.21 + Math.cos(t * turn) * 0.0048;
					vertex([side * x, y - 0.1, end * z], bark);
				});
			}
		}
	}
}

export function buildBasket(scene, name) {
	const mat = new PBRMaterial("basketBamboo", scene);
	mat.albedoColor = new Color3(0.123, 0.092, 0.076);
	mat.emissiveColor = new Color3(0.014, 0.007, 0.002);
	mat.roughness = 0.83;
	mat.specularIntensity = 0.17;
	mat.metallic = 0;
	mat.backFaceCulling = false;
	mat.twoSidedLighting = true;
	mat.maxSimultaneousLights = LIGHT_SLOTS;
	const basket = geometry();
	weave(basket, randomGenerator(4836));
	binding(basket);
	return basket.create(scene, name, mat);
}

// A curved finger with a short brown stalk and a dark blossom end. The long axis
// hangs along Y on the tree and lies along Z after a quarter turn on the ground.
export function buildBanana(scene, name, skin) {
	const banana = geometry();
	const gold = [0.4, 0.3, 0.16];
	const end = [0.042, 0.013, 0.01];
	const rows = [
		[-0.083, -0.028, 0.0002, end], [-0.081, -0.025, 0.0041, end],
		[-0.078, -0.022, 0.0048, end], [-0.073, -0.017, 0.011, gold],
		[-0.061, -0.01, 0.017, gold], [-0.041, -0.004, 0.021, gold],
		[-0.02, -0.001, 0.022, gold], [0, 0, 0.022, gold],
		[0.021, -0.002, 0.021, gold], [0.043, -0.009, 0.02, gold],
		[0.063, -0.021, 0.018, gold], [0.077, -0.036, 0.013, gold],
		[0.084, -0.045, 0.0066, [0.3, 0.19, 0.06]],
		[0.089, -0.053, 0.0054, [0.117, 0.069, 0.04]],
		[0.092, -0.063, 0.006, end], [0.093, -0.065, 0.0002, end],
	];
	banana.grid(rows.length - 1, 16, (t, s) => {
		const index = Math.round(t * (rows.length - 1));
		const [y, z, radius, color] = rows[index];
		const before = rows[Math.max(0, index - 1)];
		const after = rows[Math.min(rows.length - 1, index + 1)];
		const slope = Math.atan2(after[1] - before[1], after[0] - before[0]);
		const x = Math.sin(s * turn) * radius;
		const depth = Math.cos(s * turn) * radius;
		banana.vertex([x, y - Math.sin(slope) * depth, z + Math.cos(slope) * depth], color, 0.88 + Math.cos(s * turn * 4) * 0.12);
	});
	return banana.create(scene, name, skin);
}

// Three loosely aligned on the base, a pair resting against them, one across the top.
// Offsets in metres from the centre, height from the ground, yaw and roll in radians.
const seats = [
	[0, 0.034, 0.008, 0.08, -0.34],
	[-0.054, 0.034, -0.017, -0.06, 0.4],
	[0.058, 0.034, 0.008, 3.2, 0.62],
	[-0.028, 0.078, -0.012, -0.32, 0.46],
	[0.031, 0.078, 0.026, -0.23, -0.27],
	[0.01, 0.126, -0.01, 1.08, 0.68],
];

export function layInBasket(fruit, bunch) {
	const [x, y, z, yaw, roll] = seats[bunch.inBasket.length];
	const centre = bunch.basket.position;
	fruit.position.set(centre.x + x, bunch.foot + y, centre.z + z);
	fruit.rotationQuaternion = BABYLON.Quaternion.RotationYawPitchRoll(yaw, Math.PI / 2, 0)
		.multiply(BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Y, roll));
}
