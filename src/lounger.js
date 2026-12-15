// The foot of the bed is at +Z. The raised parts share one hinge across X.
import { blocker, cylinder, poly } from "./mesh.js";

const { Mesh, TransformNode, VertexBuffer } = BABYLON;

function pivot(scene, name, parent, x, y, z) {
	const node = new TransformNode(name, scene);
	node.parent = parent;
	node.position.set(x, y, z);
	return node;
}

// Walk around a rectangle with rounded corners, in the same order on every
// layer. Extra samples on the straight runs let the linen ripple between seams.
function outline(halfWidth, halfLength, radius, soft) {
	const arc = soft ? 6 : 2;
	const corners = [
		[halfWidth - radius, halfLength - radius],
		[radius - halfWidth, halfLength - radius],
		[radius - halfWidth, radius - halfLength],
		[halfWidth - radius, radius - halfLength],
	];
	const points = [];
	corners.forEach(([x, z], corner) => {
		const angle = corner * Math.PI / 2;
		for (let $_ = 0; $_ <= arc; $_++) {
			const a = angle + $_ * Math.PI / (2 * arc);
			points.push([x + radius * Math.cos(a), z + radius * Math.sin(a)]);
		}
		if (!soft) return;
		const [nextX, nextZ] = corners[(corner + 1) % 4];
		const [endX, endZ] = points.at(-1);
		const steps = corner % 2 ? 22 : 12;
		for (let $_ = 1; $_ < steps; $_++) {
			points.push([endX + (nextX - x) * $_ / steps, endZ + (nextZ - z) * $_ / steps]);
		}
	});
	return points;
}

// Each layer gives the height above the base, how far the edge draws in,
// and the shade of the fabric along that line. Close both ends with fans.
function solid(parent, name, mat, layers, section) {
	const positions = [], indices = [], uvs = [], colors = [];
	function vertex([x, y, z, u, v, red, green, blue]) {
		positions.push(x, y, z);
		uvs.push(u, v);
		colors.push(red, green, blue, 1);
	}
	let count;
	layers.forEach((layer, row) => {
		const ring = section(...layer);
		count = ring.length;
		ring.forEach(vertex);
		if (!row) return;
		for (let $_ = 0; $_ < count; $_++) {
			const a = (row - 1) * count + $_;
			const b = (row - 1) * count + ($_ + 1) % count;
			indices.push(a, b, a + count, b, b + count, a + count);
		}
	});
	const top = (layers.length - 1) * count;
	const centre = positions.length / 3;
	for (const start of [0, top]) {
		const u = (uvs[2 * start] + uvs[2 * start + count]) / 2;
		const v = (uvs[2 * start + 1] + uvs[2 * start + count + 1]) / 2;
		vertex([0, positions[3 * start + 1], 0, u, v, ...colors.slice(4 * start, 4 * start + 3)]);
	}
	for (let $_ = 0; $_ < count; $_++) {
		const next = ($_ + 1) % count;
		indices.push(centre, next, $_, centre + 1, top + $_, top + next);
	}
	const mesh = poly(parent.getScene(), name, { positions, indices, uvs, mat, parent, updatable: false });
	mesh.setVerticesData(VertexBuffer.ColorKind, colors);
	return mesh;
}

// Ease the cut edges. The grain follows the long axis of each piece.
export function timber(parent, mat, width, height, length, x, y, z, leg = false) {
	const edge = Math.min(0.005, height * 0.16);
	const layers = [
		[0, edge], [edge * 0.3, edge * 0.3], [edge, 0],
		[height - edge, 0], [height - edge * 0.3, edge * 0.3], [height, edge],
	];
	const offset = x * 3 + z * 2;
	const board = solid(parent, "loungerTimber", mat, layers, (h, inset) => {
		const taper = leg ? 0.009 * (1 - h / height) : 0;
		const halfX = width / 2 - inset - taper;
		const halfZ = length / 2 - inset - taper;
		return outline(halfX, halfZ, edge * 1.6 - inset, false).map(([px, pz]) => {
			const along = leg ? h : length > width ? pz : px;
			const across = leg ? px + pz : length > width ? px + h : pz + h;
			const shade = 0.88 + 0.06 * Math.sin(offset * 18);
			return [px, h, pz, along / 0.92, across / 0.58 + offset, shade, shade, shade];
		});
	});
	board.position.set(x, y, z);
	return board;
}

// The cord is part of the sewn edge. The last few rings stretch over
// the crown of the foam, with a little slack where the fabric turns.
function upholstery(parent, mat, { width, length, pillow = false, towel = false }) {
	const linen = [0.67, 0.655, 0.615];
	const teal = [0.035, 0.235, 0.245];
	const tone = pillow ? teal : towel ? [1, 1, 1] : linen;
	const pad = [
		[0, 0.025, 0.55], [0.002, 0.012, 0.66], [0.006, 0.005, 0.8],
		[0.011, 0.002, 0.9], [0.014, -0.002, 1], [0.018, -0.002, 1],
		[0.021, 0.002, 0.64], [0.029, 0.001, 0.93], [0.049, 0, 1],
		[0.069, 0.001, 0.93], [0.075, 0.002, 0.65], [0.078, -0.003, 1],
		[0.082, -0.003, 1], [0.085, 0.002, 0.8], [0.091, 0.006, 0.95],
		[0.096, 0.015, 1], [0.099, 0.03, 1], [0.102, 0.065, 1],
		[0.106, 0.135, 1], [0.108, 0.22, 1], [0.109, 0.29, 1],
	];
	const headrest = [
		[0, 0.044, 0.52], [0.007, 0.024, 0.76], [0.019, 0.012, 0.94],
		[0.045, 0.004, 1], [0.049, 0, 1], [0.052, 0, 1], [0.055, 0.005, 0.7],
		[0.071, 0.012, 0.97], [0.084, 0.024, 1], [0.093, 0.04, 1],
		[0.103, 0.066, 1], [0.108, 0.093, 1], [0.109, 0.107, 1],
	];
	const fold = [
		[0, 0.012, 0.5], [0.001, 0.005, 0.75], [0.005, 0.001, 0.95],
		[0.009, 0, 1], [0.014, 0.002, 1], [0.018, 0.007, 1],
		[0.02, 0.018, 1], [0.022, 0.055, 1], [0.023, 0.1, 1],
	];
	const layers = towel ? fold : pillow ? headrest : pad;
	const radius = towel ? 0.024 : pillow ? 0.052 : 0.046;
	return solid(parent, towel ? "towel" : "loungerCushion", mat, layers, (h, inset, shade) => {
		const halfX = width / 2 - inset;
		const halfZ = length / 2 - inset;
		const r = Math.max(0.008, radius - inset * 0.6);
		return outline(halfX, halfZ, r, true).map(([x, z]) => {
			const wrinkle = Math.sin(41 * x + 24 * z) + 0.48 * Math.cos(78 * z - 17 * x);
			const soft = towel ? 0.0017 : pillow ? 0.003 : 0.0011;
			const y = h + wrinkle * soft * Math.max(0, 1 - 11 * inset);
			const u = (z + y) / 0.245;
			const v = towel ? 0.5 + x / (width * 1.23) : (x + y) / 0.245;
			const colour = pillow && (h === 0.049 || h === 0.052) ? linen : tone;
			return [x, y, z, u, v, ...colour.map(value => value * shade)];
		});
	});
}

export function pin(parent, brass, x, y, z, diameter) {
	return cylinder(parent.getScene(), "loungerPin", {
		diameter, height: 0.009, tessellation: 20,
		px: x, py: y, pz: z, rz: Math.PI / 2, mat: brass, parent,
	});
}

function slats(parent, wood, from, to, amount) {
	const spacing = (to - from) / amount;
	for (let $_ = 0; $_ < amount; $_++) {
		timber(parent, wood, 0.65, 0.022, spacing - 0.012, 0, 0.028, from + spacing * ($_ + 0.5));
	}
}

// Two stays run from the back rails to a crossbar at the chosen stop.
function frame(root, hinge, back, mats) {
	const angle = back.rotation.x;
	const wood = mats.wood;
	const stop = -0.74;
	for (const side of [-1, 1]) {
		const x = side * 0.358;
		timber(root, wood, 0.052, 0.092, 2.04, x, 0.216, 0);
		for (const z of [-0.861, 0.861]) {
			timber(root, wood, 0.074, 0.218, 0.074, side * 0.346, 0, z, true);
			pin(root, mats.brass, side * 0.384, 0.26, z, 0.018);
		}
		pin(hinge, mats.brass, side * 0.385, 0, 0, 0.038);
		// Lower ledgers carry the fixed slats. The inner pair turn with the back.
		timber(hinge, wood, 0.048, 0.054, 1.17, side * 0.309, -0.026, 0.61);
		timber(back, wood, 0.044, 0.054, 0.816, side * 0.307, -0.026, -0.39);
		const topY = Math.sin(angle) * 0.49;
		const topZ = -Math.cos(angle) * 0.49;
		const run = topZ - stop;
		const rise = topY + 0.038;
		const brace = pivot(root.getScene(), "loungerStay", hinge, side * 0.265, -0.038, stop);
		brace.rotation.x = -Math.atan2(rise, run);
		const span = Math.hypot(rise, run);
		timber(brace, wood, 0.032, 0.038, span, 0, -0.019, span / 2);
		pin(back, mats.brass, side * 0.33, 0, -0.49, 0.024);
	}
	for (const z of [-0.995, 0.995]) timber(root, wood, 0.664, 0.092, 0.05, 0, 0.216, z);
	timber(hinge, wood, 0.664, 0.04, 0.052, 0, -0.061, stop);
	slats(hinge, wood, 0.02, 1.195, 13);
	slats(back, wood, -0.802, -0.022, 9);
}

// Canvas straps hold the head cushion against the sloping pad. They wrap
// over its top edge and tuck through the gap behind the last teak slat.
function headrestStraps(back, mat) {
	const path = [
		[-0.687, 0.157], [-0.727, 0.156], [-0.76, 0.154], [-0.785, 0.149],
		[-0.795, 0.139], [-0.798, 0.126], [-0.801, 0.076], [-0.8, 0.052],
		[-0.802, 0.035], [-0.8, 0.028], [-0.792, 0.023], [-0.72, 0.024],
		[-0.715, 0.028], [-0.715, 0.043],
	];
	for (const x of [-0.155, 0.155]) {
		const positions = [], indices = [], uvs = [], colors = [];
		path.forEach(([z, y], row) => {
			for (const side of [-1, 1]) {
				positions.push(x + side * 0.024, y, z);
				uvs.push(0.1 * side, row * 0.12);
				colors.push(0.042, 0.22, 0.225, 1);
			}
			if (!row) return;
			const start = (row - 1) * 2;
			indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
		});
		const belt = poly(back.getScene(), "headrestStrap", { positions, indices, uvs, mat, parent: back });
		belt.setVerticesData(VertexBuffer.ColorKind, colors);
	}
}

function foldedTowel(parent, mat) {
	const towel = pivot(parent.getScene(), "foldedTowel", parent, -0.045, 0.153, 0.91);
	towel.rotation.y = -0.105;
	for (const [layer, length] of [0.32, 0.312, 0.264].entries()) {
		const cloth = upholstery(towel, mat, { width: 0.413, length, towel: true });
		cloth.position.set(0.003 * layer, 0.018 * layer, layer === 2 ? -0.023 : 0);
		cloth.rotation.y = 0.017 * layer;
	}
}

export function makeLounger(scene, mats, { x, y, z, ry, angle = 34, towel = true }) {
	const root = pivot(scene, "lounger", null, x, y, z);
	root.rotation.y = ry;
	const hinge = pivot(scene, "loungerHinge", root, 0, 0.278, -0.21);
	const back = pivot(scene, "loungerBack", hinge, 0, 0, 0);
	back.rotation.x = angle * Math.PI / 180;
	frame(root, hinge, back, mats);

	// Leave room for the front corners of the pads to meet as the back rises.
	const gap = 0.14 * Math.tan(back.rotation.x / 2) + 0.005;
	const seat = upholstery(hinge, mats.cloth, { width: 0.68, length: 1.165 - gap });
	seat.position.set(0, 0.05, (1.165 + gap) / 2);
	const rest = upholstery(back, mats.cloth, { width: 0.68, length: 0.79 - gap });
	rest.position.set(0, 0.05, -(0.79 + gap) / 2);
	const pillow = upholstery(back, mats.cloth, { width: 0.5, length: 0.24, pillow: true });
	pillow.position.set(0, 0.147, -0.61);
	headrestStraps(back, mats.cloth);
	if (towel) foldedTowel(hinge, mats.towel);

	// Bake the fixed pose once, keeping one draw per material on each lounger.
	const groups = new Map();
	for (const mesh of root.getChildMeshes()) {
		mesh.computeWorldMatrix(true);
		if (!groups.has(mesh.material)) groups.set(mesh.material, []);
		groups.get(mesh.material).push(mesh);
	}
	const parts = [];
	for (const [material, pieces] of groups) {
		const mesh = Mesh.MergeMeshes(pieces, true, true);
		mesh.name = "lounger-" + material.name;
		parts.push(mesh);
	}
	blocker(scene, "loungerBlock", { x: 0.8, y: 0.95, z: 2.08, parent: root });
	return parts;
}
