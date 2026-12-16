// The transverse ribs sit on the four pairs of pilasters. Distances across
// the hall are measured from the centre and heights from the gallery floor.
import { texture, timberCanvas } from "./textures.js";
import { randomGenerator } from "./noise.js";
import { galleryLanterns } from "./gallery-lanterns.js";

const { Color3, Mesh, VertexData, PBRMaterial } = BABYLON;

function finishes(scene) {
	function finish(name, hex, roughness, metal = 0, glow = [0, 0, 0]) {
		const mat = new PBRMaterial("gallery" + name, scene);
		mat.albedoColor = Color3.FromHexString(hex).toLinearSpace();
		mat.emissiveColor = new Color3(...glow);
		mat.metallic = metal;
		mat.roughness = roughness;
		mat.environmentIntensity = 0.17;
		mat.specularIntensity = metal ? 0.46 : 0.15;
		mat.maxSimultaneousLights = 12;
		mat.backFaceCulling = false;
		mat.twoSidedLighting = true;
		return mat;
	}
	const teak = finish("Teak", "#ffffff", 0.61);
	const walnut = finish("Walnut", "#a66e4b", 0.54);
	const green = finish("Petrel", "#153a38", 0.58);
	const brass = finish("Brass", "#cd9250", 0.38, 0.62, [0.047, 0.021, 0.005]);
	const bronze = finish("Bronze", "#5b3921", 0.48, 0.56);
	const warm = finish("Cove", "#000000", 0.9, 0, [2.1, 1.04, 0.36]);
	const glass = finish("Glass", "#000000", 0.8, 0, [1.78, 1.48, 1.05]);
	const paper = finish("Lantern", "#000000", 0.91, 0, [2.67, 1.52, 0.56]);
	for (const mat of [warm, glass, paper]) mat.disableLighting = true;
	if (typeof document !== "undefined") {
		teak.albedoTexture = texture(scene, timberCanvas(512, [166, 107, 63]), { name: "laminated teak" });
		walnut.albedoTexture = teak.albedoTexture;
		glass.emissiveTexture = texture(scene, diffuser(), { name: "frosted glass", clamp: true });
	}
	return { teak, walnut, green, brass, bronze, warm, glass, paper };
}

// Shadow of the bronze edge and faint fibres behind the opal glass.
function diffuser() {
	const random = randomGenerator(2446);
	const canvas = document.createElement("canvas");
	const width = canvas.width = 512;
	const height = canvas.height = 1024;
	const g = canvas.getContext("2d");
	const wash = g.createLinearGradient(0, 0, width, 0);
	for (const [to, colour] of [[0, "#986637"], [0.05, "#eec383"], [0.19, "#fff0da"], [0.4, "#fffdf6"]]) {
		wash.addColorStop(to, colour);
		wash.addColorStop(1 - to, colour);
	}
	g.fillStyle = wash;
	g.fillRect(0, 0, width, height);
	const ends = g.createLinearGradient(0, 0, 0, height);
	for (const to of [0, 1]) {
		ends.addColorStop(to, "rgba(72,34,11,0.68)");
		ends.addColorStop(Math.abs(to - 0.064), "rgba(72,34,11,0)");
	}
	g.fillStyle = ends;
	g.fillRect(0, 0, width, height);
	g.strokeStyle = "rgba(116,68,20,0.09)";
	for (let fibre = 0; fibre < 13000; fibre++) {
		const x = width * random();
		const y = height * random();
		g.beginPath();
		g.moveTo(x, y);
		g.lineTo(x + 3 * random() - 1.5, y + random() * 7);
		g.stroke();
	}
	return canvas;
}

// Each strip runs between two edges. Separate faces give the small bevels
// a crisp highlight and allow the grain to follow a bend in the timber.
function surfaces(scene, centre, floor) {
	const batches = new Map();
	function strip(material, points, edges) {
		if (!batches.has(material)) batches.set(material, { positions: [], colors: [], uvs: [], indices: [] });
		const { positions, colors, uvs, indices } = batches.get(material);
		for (let index = 0; index < points.length; index++) {
			for (const [x, y, z, u, v, light = 1] of edges(points[index], index)) {
				positions.push(centre + x, floor + y, z);
				uvs.push(u, v);
				colors.push(light, light, light, 1);
			}
			if (index === 0) continue;
			const a = positions.length / 3 - 4;
			indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
		}
	}

	// A straight bar between plan coordinates. Its upper face is buried.
	function bar(mat, x0, z0, x1, z1, y, width, high) {
		const length = Math.hypot(z1 - z0, x1 - x0);
		const dx = (z1 - z0) * width / (2 * length);
		const dz = (x0 - x1) * width / (2 * length);
		const ends = [[x0, z0, 0], [x1, z1, length / 2]];
		const lower = y - high / 2;
		const upper = y + high / 2;
		strip(mat, ends, ([x, z, u]) => [[x - dx, lower, z - dz, u, 0], [x + dx, lower, z + dz, u, width / 0.7]]);
		for (const sign of [-1, 1]) {
			strip(mat, ends, ([x, z, u]) => [
				[x + sign * dx, lower, z + sign * dz, u, 0, 0.92],
				[x + sign * dx, upper, z + sign * dz, u, high / 0.6, 0.55],
			]);
			const [x, z] = ends[sign > 0 ? 1 : 0];
			strip(mat, [lower, upper], h => [[x - dx, h, z - dz, 0, h, 0.67], [x + dx, h, z + dz, width, h, 0.67]]);
		}
	}

	function build() {
		for (const [mat, faces] of batches) {
			const mesh = new Mesh(mat.name, scene);
			const data = Object.assign(new VertexData(), faces);
			data.normals = [];
			VertexData.ComputeNormals(data.positions, data.indices, data.normals);
			data.applyToMesh(mesh);
			mesh.material = mat;
		}
	}
	return { strip, bar, build };
}

function vault(x) {
	const t = (x - 0.93) / 4.55;
	return 4.14 - 0.19 * t * t - 0.58 * t ** 7 - 0.12 * t ** 14;
}

function lining({ strip }, { teak }, side, bays) {
	const boards = 23;
	const random = randomGenerator(944);
	for (let board = 0; board < boards; board++) {
		const left = 0.96 + board * 4.54 / boards;
		const right = left + 4.54 / boards;
		const tone = (0.66 + random() * 0.21) * (1 + 0.44 * Math.exp(-((left - 5.02) ** 2) * 4));
		const offset = random();
		for (const [start, end] of bays) {
			const sections = [start, start + 0.14, start + 0.27, start + 0.43, start + 0.8,
				end - 0.8, end - 0.43, end - 0.27, end - 0.14, end];
			// A dark groove between two bevels and the flat below each plank.
			const profile = [[left, 0.026, 0.13], [left + 0.009, 0, 0.82], [right - 0.012, 0, 1], [right, 0.026, 0.13]];
			for (let edge = 1; edge < profile.length; edge++) {
				const pair = [profile[edge - 1], profile[edge]];
				strip(teak, sections, z => pair.map(([x, rise, level]) => {
					const shade = 1 - 0.93 * Math.exp(-Math.min(z - start, end - z) * 4.6);
					return [side * x, vault(x) + rise, z, z / 3.8 + offset, x / 0.92, level * tone * shade];
				}));
			}
		}
	}
}

function arch({ strip, bar }, { teak, walnut, brass, green }, side, z, end) {
	const span = Array.from({ length: 39 }, (_, step) => 1.03 + step * 4.29 / 38);
	// A laminated beam with a continuous lower chord. The beam deepens
	// as it approaches the face of the pilaster.
	function rib(at, width, size) {
		const half = width / 2;
		const depth = x => (0.235 + 0.43 * (x / 5.3) ** 9) * size;
		const bottom = x => vault(x) - depth(x);
		function soffit(mat, down, wide, level) {
			strip(mat, span, x => [-1, 1].map(hand => [
				x * side, bottom(x) - down, at + hand * wide / 2, x / 2.7 + z * 0.8, hand * wide, level,
			]));
		}
		soffit(teak, 0, width, 1);
		for (const front of [-1, 1]) {
			const edge = at + front * half;
			const layers = [
				[0, 0, 1.15], [0.05, 0.011, 1], [0.22, 0.011, 0.9],
				[0.25, 0.005, 0.33], [0.28, 0.011, 0.8], [0.76, 0.011, 0.72], [1.06, 0.011, 0.25],
			];
			for (let layer = 1; layer < layers.length; layer++) {
				const pair = [layers[layer - 1], layers[layer]];
				strip(teak, span, x => pair.map(([rise, bevel, tone]) => [
					x * side, bottom(x) + rise * depth(x), edge + front * bevel, x / 2.6, rise * depth(x) / 0.72 + z, tone,
				]));
			}
			if (size === 1) {
				strip(brass, span, x => [0.021, 0.041].map(rise => [
					x * side, bottom(x) + rise, edge + front * 0.013, x, rise,
				]));
			}
		}
		if (size === 1) {
			soffit(walnut, 0.003, width * 0.58, 0.76);
			soffit(brass, 0.006, 0.019, 1);
		}
	}
	rib(z, 0.31, 1);
	for (const offset of [-0.264, 0.264]) rib(z + offset, 0.075, 0.59);

	if (end) return;
	const centre = side * 5.23;
	bar(green, centre, z - 0.34, centre, z + 0.34, 3.114, 0.536, 0.175);
	bar(teak, centre, z - 0.395, centre, z + 0.395, 3.226, 0.565, 0.073);
	bar(brass, centre, z - 0.354, centre, z + 0.354, 3.047, 0.545, 0.019);
}

function skylight({ strip, bar }, { glass, brass, bronze, walnut, green, warm, teak }, bays, z0, z1) {
	// Boxed rails stand below the light and receive the ends of the arches.
	for (const hand of [-1, 1]) {
		const rail = (mat, x, y, w, h) => bar(mat, hand * x, z0, hand * x, z1, y, w, h);
		rail(walnut, 0.994, 4.09, 0.188, 0.392);
		rail(green, 0.976, 3.922, 0.217, 0.097);
		rail(brass, 0.974, 3.876, 0.228, 0.019);
		rail(teak, 0.974, 3.853, 0.184, 0.034);
		rail(warm, 0.889, 4.062, 0.033, 0.035);
		rail(bronze, 0.757, 4.167, 0.019, 0.06);
		rail(green, 5.22, 3.267, 0.526, 0.151);
		rail(walnut, 5.197, 3.193, 0.59, 0.086);
		rail(brass, 5.185, 3.211, 0.594, 0.018);
		rail(warm, 4.985, 3.36, 0.081, 0.066);
	}

	// Overlapping diamonds surround a smaller four-petal figure. The dark
	// upper lattice and its brass lower edge sit clear of the frosted glass.
	const inlay = (x, z, x2, z2, width) => bar(bronze, x, z, x2, z2, 4.177, width, 0.035);
	function diamond(z, a, b, width) {
		for (const hand of [-1, 1]) {
			inlay(hand * a, z, 0, z + b, width);
			inlay(hand * a, z, 0, z - b, width);
		}
	}
	for (const [start, end] of bays) {
		strip(glass, [start, end], (z, v) => [[-0.939, 4.238, z, 0, v], [0.939, 4.238, z, 1, v]]);
		const count = Math.round((end - start) / 1.65);
		const step = (end - start) / count;
		for (let unit = 0; unit < count; unit++) {
			const centre = start + (unit + 0.5) * step;
			diamond(centre, 0.76, step / 2, 0.026);
			diamond(centre, 0.614, step * 0.404, 0.013);
			diamond(centre, 0.142, step * 0.107, 0.026);
			for (const hand of [-1, 1]) {
				for (const mirror of [-1, 1]) {
					inlay(0, centre + hand * step * 0.25, mirror * 0.115, centre + hand * step * 0.06, 0.018);
					inlay(0.33 * mirror, centre, 0.076 * mirror, centre + hand * step * 0.069, 0.018);
					inlay(0.76 * mirror, centre + hand * step * 0.19, 0.422 * mirror, centre + hand * step * 0.5, 0.022);
				}
			}
		}
	}
}

export function galleryRoof(scene, mats, hall) {
	const { x0, x1, z0, z1, floorY } = hall;
	const centre = (x0 + x1) / 2;
	const piers = [-13.6, -8.6, -3.6, 1.4];
	const boundaries = [z0, ...piers, z1];
	const bays = boundaries.slice(1).map((end, index) => [boundaries[index], end]);
	const surfacesOfHall = surfaces(scene, centre, floorY);
	const materials = finishes(scene);
	const { bar } = surfacesOfHall;
	const { green, brass, walnut } = materials;
	for (const side of [-1, 1]) lining(surfacesOfHall, materials, side, bays);
	for (const boundary of boundaries) {
		const end = boundary === z0 || boundary === z1;
		const z = end ? boundary + (boundary === z0 ? 0.317 : -0.317) : boundary;
		for (const side of [-1, 1]) arch(surfacesOfHall, materials, side, z, end);
		bar(walnut, -0.92, z, 0.92, z, 4.101, 0.18, 0.319);
		bar(green, -0.923, z, 0.923, z, 3.95, 0.214, 0.063);
		bar(brass, -0.922, z, 0.922, z, 3.918, 0.038, 0.015);
	}
	skylight(surfacesOfHall, materials, bays, z0, z1);
	surfacesOfHall.build();
	galleryLanterns(scene, centre, floorY, bays, materials);
}
