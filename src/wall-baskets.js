// Five coiled trays on the plaster beside the dining window. Each course
// is bound with short stitches of dyed cane. The count grows with the
// circumference so the stitches stay about a centimetre apart.
import { poly, cylinder } from "./mesh.js";
import { finish } from "./house-finishes.js";
import { texture, bumpFromCanvas } from "./textures.js";
import { randomGenerator } from "./noise.js";

const wall = 6.625;
const turn = Math.PI * 2;
const ink = [45, 36, 29], indigo = [42, 65, 85], straw = [213, 155, 88], ivory = [246, 222, 174];
const triangle = t => Math.abs(t - Math.round(t)) * 2;

function sun(r, a) {
	if (r < 0.10) return ink;
	if (r < 0.18) return straw;
	if (r < 0.23) return ink;
	if (r < 0.28) return ivory;
	if (r > 0.93) return ink;
	if (r > 0.86) return triangle(48 * a) < 0.5 ? ink : straw;
	if (r > 0.81) return ivory;
	const ray = triangle(12 * a);
	if (r < 0.29 + ray * 0.34) return ink;
	if (r < 0.45 + ray * 0.33) return ivory;
	return ink;
}

function diamonds(r, a) {
	if (r < 0.14 || r > 0.90) return straw;
	if (r < 0.34) return indigo;
	if (r > 0.83) return ivory;
	const band = triangle(9 * a) + Math.abs(r - 0.58) * 4.2;
	if (band < 0.48) return indigo;
	return band < 1.04 ? ivory : indigo;
}

function rings(r, a) {
	if (r > 0.91 || Math.abs(r - 0.44) < 0.043 || r < 0.19) return indigo;
	if (Math.abs(r - 0.57) < 0.033) return ivory;
	if (r > 0.66 && r < 0.8 && triangle(a * 25) < 0.35) return ink;
	return straw;
}

function chevrons(r, a) {
	if (r < 0.35 || r > 0.92) return straw;
	if (r < 0.44) return ink;
	const bend = r - 0.20 * triangle(10 * a);
	return bend > 0.46 && bend < 0.69 ? ivory : ink;
}

function spokes(r, a) {
	if (r > 0.84 || r < 0.19) return ink;
	return r > 0.42 && triangle(16 * a) < 0.40 ? straw : ivory;
}

const trays = [
	{ z: -5.85, y: 2.43, radius: 0.462, lift: 0.014, depth: 0.091, rows: 39, dye: sun, rim: straw },
	{ z: -5.25, y: 2.81, radius: 0.345, lift: 0.106, depth: 0.072, rows: 30, dye: diamonds, rim: indigo },
	{ z: -6.425, y: 2.05, radius: 0.315, lift: 0.112, depth: 0.065, rows: 27, dye: rings, rim: ink },
	{ z: -6.275, y: 2.932, radius: 0.250, lift: 0.094, depth: 0.053, rows: 22, dye: chevrons, rim: straw },
	{ z: -5.04, y: 2.335, radius: 0.215, lift: 0.022, depth: 0.051, rows: 18, dye: spokes, rim: ink },
];

// One horizontal strip per tray. Across the strip is one revolution,
// down it is the distance from the hub. A final narrow strip wraps the lip.
const size = 1024;
function cane(scene) {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = size;
	const g = canvas.getContext("2d");
	const pigment = g.createImageData(size, size);
	const relief = g.createImageData(size, size);
	const random = randomGenerator(5378);
	let y = 0;
	function paint(course, rows, dye, rim) {
		const stitches = 8 + 6 * course;
		const offset = random();
		const thread = Array.from({ length: stitches }, (_, index) => {
			const angle = (index + 0.5 - offset) / stitches;
			const binding = triangle(angle * 12) < 0.20 ? ivory : dye;
			const colour = rim ? binding : dye((course + 0.5) / rows, angle + 0.017);
			const tone = 0.87 + random() * 0.25;
			return colour.map(value => value * tone);
		});
		const lines = rim ? 20 : 6;
		for (let line = 0; line < lines; line++, y++) {
			const v = (line + 0.5) / lines;
			const roll = rim ? 1 : Math.sin(Math.PI * v);
			for (let x = 0; x < size; x++) {
				const u = x * stitches / size + offset + 0.28 * v;
				const colour = thread[Math.floor(u) % stitches];
				const wrap = Math.sin(Math.PI * (u % 1));
				const light = 0.52 + 0.27 * Math.sqrt(roll) + 0.26 * Math.sqrt(wrap) + random() * 0.11;
				const height = 116 * roll + 90 * wrap;
				const pixel = (y * size + x) * 4;
				for (let channel = 0; channel < 3; channel++) {
					pigment.data[pixel + channel] = colour[channel] * light;
					relief.data[pixel + channel] = height;
				}
				pigment.data[pixel + 3] = relief.data[pixel + 3] = 255;
			}
		}
	}
	const strips = trays.map(({ rows, dye, rim }) => {
		paint(0, rows, dye, false);
		const hub = y;
		for (let row = 0; row < rows; row++) paint(row, rows, dye, false);
		const edge = y;
		paint(rows, rows, rim, true);
		return { hub, edge };
	});
	const mat = finish(scene, "boundCane", "ffffff", 0.79);
	mat.backFaceCulling = false;
	mat.twoSidedLighting = true;
	g.putImageData(pigment, 0, 0);
	mat.albedoTexture = texture(scene, canvas, { name: "dyed rattan" });
	g.putImageData(relief, 0, 0);
	mat.bumpTexture = texture(scene, bumpFromCanvas(canvas, 2.6), { name: "cane stitches", gamma: false });
	mat.bumpTexture.level = 0.46;
	g.putImageData(pigment, 0, 0);
	return { mat, strips };
}

function dish(scene, tray, mat, { hub, edge }) {
	const { radius, lift, depth } = tray;
	const positions = [], indices = [], uvs = [], colours = [];
	const steps = 96;
	const neighbours = trays.filter(other => other.lift > lift);
	function ring(r, height, line, first) {
		for (let step = 0; step <= steps; step++) {
			const theta = turn * step / steps;
			const ripple = 0.005 * Math.sin(5 * theta + tray.z) + 0.003 * Math.cos(9 * theta);
			const y = tray.y + r * (1 + ripple) * Math.sin(theta);
			const z = tray.z - r * (1 + ripple) * Math.cos(theta);
			const index = positions.length / 3;
			positions.push(wall - lift - height - r * ripple, y, z);
			uvs.push(step / steps, 1 - line / size);
			// Staggered pegs let the outer trays overlap the large one.
			const t = r / radius;
			const lip = line < edge && r === radius;
			let light = 1 - 0.23 * Math.sin(theta) * t * t - (lip ? 0.36 : 0);
			for (const other of neighbours) {
				const gap = Math.hypot(z - other.z, y - other.y + 0.016) - other.radius;
				light *= 1 - 0.74 * Math.max(0, Math.min(1, 0.82 - gap / 0.087));
			}
			colours.push(light, light, light, 1);
			if (first || step === 0) continue;
			const inner = index - steps - 2;
			indices.push(inner, index - 1, inner + 1, inner + 1, index - 1, index);
		}
	}
	for (let row = 0; row <= 18; row++) {
		const t = row / 18;
		ring(radius * t, depth * t ** 2.7, hub + 1 + t * (edge - hub - 2), row === 0);
	}
	// Roll the binding around a stout cane hoop, including its underside.
	const hoop = 0.007 + 0.008 * radius;
	for (let spoke = 0; spoke <= 10; spoke++) {
		const angle = Math.PI - turn * spoke / 10;
		ring(radius + hoop * Math.cos(angle), depth + hoop * Math.sin(angle), edge + 1 + spoke * 1.8, spoke === 0);
	}
	const mesh = poly(scene, "wovenTray", { positions, indices, uvs, mat, updatable: false });
	mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, colours);
	return mesh;
}

function shade(scene) {
	const mat = new BABYLON.StandardMaterial("basketShade", scene);
	mat.disableLighting = true;
	mat.disableDepthWrite = true;
	mat.alpha = 0.99;
	const positions = [], indices = [], colours = [];
	for (const { z, y, lift, radius, depth } of trays) {
		const blur = (lift + depth) * 0.76;
		for (const [offset, opacity] of [[-radius, 0.66], [-blur, 0.62], [0, 0.31], [blur * 0.56, 0.08], [blur, 0]]) {
			const r = radius + offset;
			for (let step = 0; step <= 48; step++) {
				const angle = step * turn / 48;
				const index = positions.length / 3;
				positions.push(wall - 0.004, y + r * Math.sin(angle) - blur * 0.39, z - r * Math.cos(angle) + blur * 0.16);
				colours.push(0, 0, 0, opacity);
				if (r > 0 && step > 0) indices.push(index - 50, index - 1, index - 49, index - 49, index - 1, index);
			}
		}
	}
	const mesh = poly(scene, "shadeBehindBaskets", { positions, indices, mat, updatable: false });
	mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, colours);
	mesh.hasVertexAlpha = true;
	return mesh;
}

export function wallBaskets(scene, m) {
	if (typeof document === "undefined") return [];
	const { mat, strips } = cane(scene);
	const built = [shade(scene)];
	trays.forEach((tray, index) => {
		built.push(dish(scene, tray, mat, strips[index]));
		const peg = cylinder(scene, "trayPeg", {
			px: wall - tray.lift / 2, py: tray.y, pz: tray.z, height: tray.lift - 0.001, diameter: 0.07,
			tessellation: 12, mat: m.shadow,
		});
		peg.rotation.z = Math.PI / 2;
		built.push(peg);
	});
	return built;
}
