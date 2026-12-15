// Teak dining furniture. The table runs along Z and faces the window.
import { blocker, poly } from "./mesh.js";
import { potShadows } from "./ginger-jar.js";
import { randomGenerator } from "./noise.js";
import { group, finishes, finish, board, tube, bead, disc, ring, bowl, pot, turn, samples } from "./dining-craft.js";
import { kitchen } from "./dining-kitchen.js";

const { TransformNode, VertexBuffer } = BABYLON;
const cx = 4.03, cz = -7.25;

// Split cane alternates over and under at each crossing. Both sets follow
// the same curve so the strips stay interlocked across the seat and back.
function weave(parent, mat, across, along, surface) {
	const positions = [], indices = [], colors = [];
	const rand = randomGenerator(882);
	for (const reverse of [false, true]) {
		const [strips, crossings] = reverse ? [along, across] : [across, along];
		for (let strip = 0; strip < strips; strip++) {
			const shade = 0.69 + rand() * 0.31;
			for (let row = 0; row <= crossings * 2; row++) {
				const v = row / (crossings * 2);
				const wave = (reverse ? -1 : 1) * Math.sin(Math.PI * (row / 2 + strip));
				for (const side of [-1, 1]) {
					const u = (strip + 0.5 + side * 0.394) / strips;
					const h = wave * 0.00165;
					positions.push(...(reverse ? surface(v, u, h) : surface(u, v, h)));
					const value = shade * (0.88 + 0.11 * wave);
					colors.push(value, value, value, 1);
				}
				if (row) {
					const a = positions.length / 3 - 4;
					indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
				}
			}
		}
	}
	const cane = poly(parent.getScene(), "wovenCane", { positions, indices, parent, mat, updatable: false });
	cane.setVerticesData(VertexBuffer.ColorKind, colors);
}

function chair(root, m, side, end) {
	// The local front edge is -Z. One chair has been pulled out a little.
	const out = side === -1 && end === 1;
	const x = cx + side * (out ? 0.824 : 0.725);
	const z = cz + end * (0.465 + 0.016 * side);
	const base = group(root, x, 0, z, side * Math.PI / 2 + (out ? 0.19 : -end * side * 0.052));
	blocker(root.getScene(), "diningChairBlock", { px: x, pz: z, py: root.position.y, x: 0.535, y: 0.93, z: 0.54 });
	const back = (u, v, h) => {
		const a = u * 2 - 1;
		return [a * (0.215 + v * 0.008), 0.572 + v * 0.252 + 0.014 * (1 - a * a),
			0.177 + 0.048 * v + 0.078 * (1 - a * a) + h];
	};
	for (const sign of [-1, 1]) {
		// Rear legs run all the way to the curved rail, with a waist just
		// above the seat. A low stretcher joins each pair of legs.
		tube(base, m.dark, [
			[sign * 0.227, 0.003, 0.228], [sign * 0.214, 0.325, 0.185],
			[sign * 0.214, 0.457, 0.165], back((sign + 1) / 2, 0, 0),
			back((sign + 1) / 2, 1, 0),
		], 0.023);
		tube(base, m.dark, [[sign * 0.23, 0.0015, -0.224], [sign * 0.21, 0.436, -0.195]], 0.021);
		tube(base, m.dark, [[sign * 0.222, 0.184, -0.217], [sign * 0.222, 0.184, 0.206]], 0.012);
		board(base, m.oak, sign * 0.215, 0.396, 0, 0.042, 0.059, 0.45, 0.017);
		board(base, m.oak, 0, 0.397, sign * 0.205, 0.427, 0.057, 0.04, 0.017);
		for (const pz of [-0.195, 0.176]) bead(base, m.brass, sign * 0.236, 0.425, pz, 0.006, 0.011, 0.011);
	}
	for (const v of [0, 1]) {
		const rail = samples(20, u => back(u, v, 0));
		tube(base, m.oak, rail, v ? 0.026 : 0.016, 14);
		for (const point of [rail[0], rail.at(-1)]) bead(base, m.oak, ...point, v ? 0.052 : 0.034);
	}
	weave(base, m.cane, 32, 19, back);
	weave(base, m.cane, 32, 30, (u, v, h) => [
		(u - 0.5) * 0.421, 0.449 + h - 0.011 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), (v - 0.5) * 0.409,
	]);
}

function trestle(parent, m) {
	// Two pairs of shaped legs, each spreading to a pair of feet. The
	// long stretcher through their waists is secured with brass pins.
	for (const end of [-1, 1]) {
		const z = end * 0.601;
		board(parent, m.dark, 0, 0.008, z, 0.737, 0.052, 0.107, 0.049);
		board(parent, m.dark, 0, 0.632, z, 0.796, 0.071, 0.106, 0.046);
		for (const side of [-1, 1]) {
			board(parent, m.brass, side * 0.28, 0, z, 0.1, 0.012, 0.09, 0.029);
			tube(parent, m.oak, samples(14, t => [
				side * (0.101 + 0.156 * (2 * t - 1) ** 2), 0.053 + 0.598 * t, z,
			]), 0.054, 16);
			bead(parent, m.brass, side * 0.101, 0.348, z + end * 0.054, 0.026, 0.026, 0.009);
		}
		board(parent, m.dark, 0, 0.295, z, 0.226, 0.099, 0.09, 0.018);
	}
	board(parent, m.oak, 0, 0.307, 0, 0.073, 0.074, 1.446, 0.014);
	board(parent, m.dark, 0, 0.676, 0, 0.917, 0.028, 1.868, 0.118);
	board(parent, m.brass, 0, 0.7, 0, 0.935, 0.007, 1.883, 0.124);
	board(parent, m.oak, 0, 0.706, 0, 0.98, 0.054, 1.94, 0.134);
}

function setting(table, m, side, end, shade) {
	shade.push([side * 0.273, 0.764, end * 0.472, 0.092], [side * 0.17, 0.764, end * 0.472 - side * 0.182, 0.049]);
	const place = group(table, side * 0.267, 0.76, end * 0.472, side * Math.PI / 2);
	board(place, m.linen, 0, 0, 0, 0.56, 0.004, 0.355, 0.029);
	for (const side of [-1, 1]) {
		for (const line of [0.244, 0.252, 0.263]) {
			board(place, m.cane, line * side, 0.0035, 0, 0.002, 0.001, 0.337);
		}
	}
	pot(place, m.ivory, 0, 0.004, 0.006, [
		[0, 0], [0.085, 0], [0.087, 0.005], [0.123, 0.012], [0.143, 0.024],
		[0.143, 0.028], [0.139, 0.029], [0.102, 0.014], [0.087, 0.009], [0, 0.009],
	]);
	ring(place, m.indigo, 0, 0.032, 0.006, 0.139, 0.0024);
	if (end > 0) {
		bowl(place, m.celadon, m.indigo, 0, 0.013, 0.006, 0.088, 0.061);
		// Chopsticks and a small glazed rest.
		bead(place, m.ivory, -0.185, 0.009, -0.056, 0.052, 0.011, 0.023);
		for (const x of [-0.193, -0.18]) {
			tube(place, m.dark, [[x, 0.017, -0.101], [x, 0.008, 0.117]], 0.0036, 8);
			tube(place, m.brass, [[x, 0.0085, 0.088], [x, 0.008, 0.099]], 0.0038, 8);
		}
	} else {
		const folded = group(place, 0, 0.016, 0, -0.084);
		board(folded, m.linen, 0, 0, 0, 0.092, 0.015, 0.175, 0.008);
		for (const x of [-0.038, 0.038]) board(folded, m.ivory, x, 0.014, 0, 0.002, 0.002, 0.164);
		tube(folded, m.brass, samples(20, t => [0.053 * Math.cos(turn * t), 0.006 + 0.017 * Math.sin(turn * t), 0]), 0.004);
	}
	const cup = group(place, 0.182, 0.004, -0.097);
	disc(cup, m.dark, 0, 0, 0, 0.055, 0.006);
	bowl(cup, m.indigo, m.brass, 0, 0.006, 0, 0.042, 0.059);
	if (end > 0) disc(cup, m.tea, 0, 0.047, 0, 0.038, 0.001);
	// A dessert spoon lying alongside the dish.
	tube(place, m.brass, [[0.177, 0.012, -0.014], [0.174, 0.007, 0.141]], 0.0043);
	bead(place, m.brass, 0.177, 0.013, -0.023, 0.029, 0.008, 0.047);
}

function centrepiece(table, m) {
	const tray = group(table, 0, 0.76, 0);
	bowl(tray, m.celadon, m.indigo, 0, 0, 0, 0.194, 0.078);
	const rand = randomGenerator(1199);
	for (let i = 0; i < 10; i++) {
		const stack = i >= 7;
		const angle = i * turn / (stack ? 3 : 7);
		const r = stack ? 0.053 : 0.112;
		const orange = group(tray, r * Math.cos(angle), stack ? 0.124 : 0.066, r * Math.sin(angle));
		orange.rotation.x = rand() - 0.5;
		orange.rotation.z = rand() - 0.5;
		bead(orange, m.citrus, 0, 0, 0, 0.092, 0.085, 0.092);
		bead(orange, m.dark, 0, 0.041, 0, 0.012, 0.007, 0.012);
		if (i % 3 === 1) bead(orange, m.leaf, 0.02, 0.046, 0, 0.055, 0.007, 0.018).rotation.z = 0.22;
	}
	// A pair of small salt and pepper jars at the end facing the garden.
	for (const side of [-1, 1]) {
		const x = side * 0.044;
		bowl(tray, side === 1 ? m.ivory : m.celadon, m.brass, x, 0, 0.775, 0.04, 0.054);
		disc(tray, m.oak, x, 0.055, 0.775, 0.041, 0.009);
		bead(tray, m.brass, x, 0.067, 0.775, 0.014);
	}
}

export function diningRoom(scene, mats, room) {
	const root = new TransformNode("dining", scene);
	root.position.y = room.floor;
	const m = finishes(scene, mats);
	const table = group(root, cx, 0, cz);
	const shade = [[0, 0.76, 0, 0.1], [-0.044, 0.76, 0.775, 0.019], [0.044, 0.76, 0.775, 0.019]];
	trestle(table, m);
	for (const side of [-1, 1]) {
		for (const end of [-1, 1]) {
			chair(root, m, side, end);
			setting(table, m, side, end, shade);
		}
	}
	centrepiece(table, m);
	blocker(scene, "diningTableBlock", { px: cx, py: room.floor, pz: cz, x: 0.98, y: 0.81, z: 1.94 });
	kitchen(root, m);
	// Keep the contact shade on the dishes even when the sun is low.
	const contacts = potShadows(scene, shade.map(([x, y, z, radius]) => [cx + x, room.floor + y, cz + z, radius]));
	contacts.material.alpha = 0.64;
	return [...finish(root), contacts];
}
