// A shallow worktop leaves the width of the doorway clear. Cabinet and
// shelf heights are measured from the pantry floor, depths from the plaster.
import { blocker, poly } from "./mesh.js";
import { workshop, lantern, foliage } from "./house-craft.js";
import { finish as surface } from "./house-finishes.js";
import { group, board, tube, bead, disc, ring, pot, bowl, samples, turn, finish } from "./dining-craft.js";
import { potShadows } from "./ginger-jar.js";

function drawer(root, m, x, y, w, h) {
	const panel = group(root, x, y, 0.518);
	board(panel, m.oak, 0, 0, 0, w, h, 0.03);
	for (const sign of [-1, 1]) {
		board(panel, m.oak, sign * (w / 2 - 0.02), 0, 0.018, 0.04, h, 0.014);
		board(panel, m.oak, 0, sign > 0 ? h - 0.036 : 0, 0.018, w - 0.08, 0.036, 0.014);
	}
	for (const dx of w > 1 ? [-0.283, 0.283] : [0]) {
		const py = h - 0.077;
		tube(panel, m.metal, samples(12, t => [
			dx + 0.084 * Math.cos(Math.PI * t), py, 0.011 + 0.044 * Math.sin(Math.PI * t) ** 0.55,
		]), 0.007);
		for (const side of [-1, 1]) bead(panel, m.metal, dx + side * 0.084, py, 0.016, 0.028, 0.028, 0.01);
	}
}

function dresser(root, m) {
	// A shadow line between the drawer faces, with recessed feet and a
	// rounded stone overhang deep enough to clear the drawer pulls.
	board(root, m.dark, 0, 0, 0.203, 2.27, 0.112, 0.4);
	board(root, m.shadow, 0, 0.108, 0.253, 2.34, 0.747, 0.505);
	for (const sign of [-1, 1]) {
		board(root, m.dark, sign * 1.166, 0.106, 0.267, 0.052, 0.754, 0.534);
		drawer(root, m, sign * 0.854, 0.112, 0.561, 0.733);
		for (let i = 0; i < 15; i++) {
			board(root, m.oak, sign * 0.854 + (i - 7) * 0.0315, 0.15, 0.535, 0.023, 0.658, 0.014);
		}
	}
	for (const y of [0.112, 0.361, 0.61]) drawer(root, m, 0, y, 1.129, 0.235);
	board(root, m.stone, 0, 0.852, 0.295, 2.388, 0.048, 0.59, 0.036);
	board(root, m.stone, 0, 0.9, 0.011, 2.388, 0.515, 0.021);
	for (let i = 0; i < 20; i++) {
		for (let j = 0; j < 3; j++) {
			board(root, m.jade, (i - 9.5) * 0.119, 0.9 + j * 0.17, 0.022, 0.116, 0.167, 0.016);
		}
	}
	// The upper cornice sits below the high strip of glass.
	board(root, m.dark, 0, 1.407, 0.017, 2.376, 0.818, 0.034);
	for (const y of [1.41, 1.801, 2.172]) {
		board(root, m.oak, 0, y, 0.171, 2.38, 0.044, 0.342);
		board(root, m.dark, 0, y, 0.345, 2.38, 0.023, 0.019);
		board(root, m.light, 0, y - 0.009, 0.282, 2.257, 0.01, 0.017);
	}
	board(root, m.dark, 0, 2.216, 0.183, 2.394, 0.022, 0.366);
	for (const side of [-1, 1]) {
		board(root, m.oak, side * 1.164, 1.452, 0.17, 0.05, 0.72, 0.329);
		for (const y of [1.454, 1.845]) {
			disc(root, m.metal, side * 0.437, y, 0.291, 0.011, 0.348);
			disc(root, m.metal, side * 0.437, y, 0.291, 0.022, 0.019);
		}
	}
}

function canister(parent, glaze, m, x, y, radius, height) {
	const jar = group(parent, x, y, 0.181);
	pot(jar, glaze, 0, 0, 0, [
		[0, 0], [0.68, 0], [0.73, 0.034], [0.87, 0.072], [0.965, 0.18], [1, 0.43],
		[0.992, 0.66], [0.94, 0.79], [0.85, 0.864], [0.675, 0.924], [0.675, 1], [0, 1],
	].map(([r, h]) => [r * radius, h * height]));
	for (const h of [0.421, 0.475, 0.509]) ring(jar, m.metal, 0, height * h, 0, radius, 0.0017);
	disc(jar, m.oak, 0, height, 0, radius * 0.754, 0.017);
	ring(jar, m.dark, 0, height + 0.01, 0, radius * 0.75, 0.0024);
	bead(jar, m.metal, 0, height + 0.025, 0, 0.032, 0.024, 0.032);
}

function servingPlate(root, m) {
	// A blue and white lotus plate, held on edge in a slotted stand.
	board(root, m.dark, 0, 1.845, 0.146, 0.198, 0.023, 0.153);
	const plate = group(root, 0, 2.005, 0.136);
	plate.rotation.x = 1.34;
	pot(plate, m.porcelain, 0, 0, 0, [
		[0, -0.012], [0.072, -0.012], [0.076, -0.005], [0.11, -0.001],
		[0.144, 0.014], [0.151, 0.022], [0.148, 0.028], [0.111, 0.007], [0.087, 0], [0, 0],
	]);
	for (const [radius, y] of [[0.146, 0.027], [0.141, 0.024], [0.093, 0.002], [0.087, 0]]) {
		ring(plate, m.ink, 0, y, 0, radius, 0.002);
	}
	for (let i = 0; i < 12; i++) {
		const petal = group(plate, 0, 0.001, 0, turn * i / 12);
		bead(petal, i % 2 ? m.ink : m.jade, 0, 0, 0.048, 0.018, 0.002, 0.059);
	}
	disc(plate, m.ink, 0, 0, 0, 0.013, 0.0015);
}

function shelves(root, m) {
	servingPlate(root, m);
	for (const [x, y, glaze, count] of [
		[-0.94, 1.454, m.jade, 4], [-0.636, 1.454, m.porcelain, 3],
		[0.649, 1.845, m.porcelain, 3], [0.955, 1.845, m.jade, 4],
	]) {
		for (let i = 0; i < count; i++) bowl(root, glaze, m.ink, x, y + 0.037 * i, 0.183, 0.128, 0.084);
	}
	for (const [x, y, glaze, r, h] of [
		[-0.97, 1.845, m.ink, 0.134, 0.237], [-0.674, 1.845, m.porcelain, 0.125, 0.189],
		[-0.284, 1.454, m.porcelain, 0.11, 0.207], [-0.018, 1.454, m.jade, 0.124, 0.261],
		[0.267, 1.454, m.porcelain, 0.113, 0.185], [0.637, 1.454, m.ink, 0.136, 0.247],
		[0.956, 1.454, m.clay, 0.127, 0.216],
	]) canister(root, glaze, m, x, y, r, h);
}

function teaService(root, m) {
	const tray = group(root, 0.075, 0.9, 0.329, 0.057);
	board(tray, m.dark, 0, 0, 0, 0.637, 0.019, 0.361, 0.055);
	board(tray, m.oak, 0, 0.018, 0, 0.604, 0.005, 0.329, 0.048);
	for (const side of [-1, 1]) {
		tube(tray, m.metal, samples(12, t => [
			side * 0.308, 0.015 + 0.027 * Math.sin(t * Math.PI), 0.077 * Math.cos(t * Math.PI),
		]), 0.005);
	}
	const kettle = group(tray, -0.096, 0.023, -0.009, -0.3);
	pot(kettle, m.ink, 0, 0, 0, [
		[0, 0], [0.061, 0], [0.086, 0.014], [0.108, 0.048], [0.111, 0.076],
		[0.101, 0.103], [0.068, 0.128], [0.061, 0.141], [0, 0.141],
	]);
	ring(kettle, m.metal, 0, 0.141, 0, 0.063, 0.004);
	bead(kettle, m.ink, 0, 0.141, 0, 0.126, 0.031, 0.126);
	bead(kettle, m.metal, 0, 0.163, 0, 0.034, 0.024, 0.034);
	tube(kettle, m.ink, [[0.073, 0.051, 0], [0.119, 0.062, 0], [0.14, 0.1, 0], [0.162, 0.126, 0]], 0.019, 16);
	tube(kettle, m.black, [[0.161, 0.125, 0], [0.163, 0.127, 0]], 0.014, 16);
	const arch = samples(22, t => [0.119 * Math.cos(Math.PI * t), 0.14 + 0.123 * Math.sin(Math.PI * t), 0]);
	tube(kettle, m.cane, [[0.098, 0.089, 0], ...arch, [-0.098, 0.089, 0]], 0.009);
	for (const sign of [-1, 1]) {
		bead(kettle, m.metal, sign * 0.1, 0.094, 0, 0.026);
		const x = 0.183 + sign * 0.027, z = sign * 0.083;
		disc(tray, m.dark, x, 0.023, z, 0.061, 0.008);
		bowl(tray, m.jade, m.ink, x, 0.031, z, 0.05, 0.063);
	}
}

function fruit(root, m) {
	const basket = group(root, -0.661, 0.9, 0.331);
	bowl(basket, m.porcelain, m.ink, 0, 0, 0, 0.199, 0.091);
	const mango = surface(root.getScene(), "ripeMango", "f2ae30", 0.62);
	const lime = surface(root.getScene(), "lime", "8aa137", 0.66);
	for (let i = 0; i < 7; i++) {
		const placement = group(basket, 0, 0, 0, i * turn / 7);
		if (i % 3 === 0) {
			bead(placement, lime, 0, 0.071, 0.121, 0.078, 0.075, 0.077);
		} else {
			bead(placement, mango, 0, 0.078, 0.098, 0.088, 0.086, 0.144).rotation.x = -0.36;
		}
	}
	bead(basket, lime, 0, 0.063, 0, 0.087, 0.085, 0.089);
	bead(basket, mango, -0.053, 0.137, 0.024, 0.151, 0.086, 0.091).rotation.y = -0.48;
	bead(basket, lime, 0.056, 0.131, -0.022, 0.083, 0.076, 0.08);
}

function teaTowel(root, m) {
	// Two lengths of linen hang either side of the rail. A rounded fold
	// joins the faces over the brass bar, with the long end towards the room.
	const rack = group(root, -1.198, 1.36, 1.036, Math.PI / 2);
	tube(rack, m.metal, [[-0.246, 0, 0], [-0.246, 0, 0.066], [-0.238, 0, 0.074],
		[0.238, 0, 0.074], [0.246, 0, 0.066], [0.246, 0, 0]], 0.009);
	for (const side of [-1, 1]) bead(rack, m.metal, side * 0.246, 0, 0.004, 0.052, 0.052, 0.014);
	const positions = [], indices = [], colors = [], uvs = [];
	const arc = samples(10, t => [0.013 * Math.sin(t * Math.PI), -0.013 * Math.cos(t * Math.PI)]);
	const front = samples(48, t => [-0.448 * t, 0.013]);
	const rows = [[-0.294, -0.013], [-0.134, -0.013], ...arc, ...front.slice(1)];
	const border = [37, 38, 41, 42, 43, 44];
	rows.forEach(([y, z], row) => {
		const stripe = border.includes(row - arc.length - 1);
		for (let column = 0; column <= 36; column++) {
			const u = column / 36;
			const fold = Math.sin(19 * u + 2.5 * y);
			const ripple = -y * (0.027 * fold + 0.009 * Math.sin(41 * u));
			positions.push((u - 0.5) * (0.304 - y * 0.044), y * (1 + 0.01 * fold), z + 0.074 + ripple);
			uvs.push(u * 0.85, y * 3);
			if (stripe || column === 2 || column === 34) colors.push(0.71, 0.602, 0.433, 1);
			else colors.push(0.042, 0.101, 0.153, 1);
			if (!row || !column) continue;
			const i = row * 37 + column;
			indices.push(i - 38, i - 37, i, i, i - 1, i - 38);
		}
	});
	const linen = poly(root.getScene(), "teaTowel", { positions, indices, uvs, mat: m.silk, parent: rack, updatable: false });
	linen.setVerticesData(BABYLON.VertexBuffer.ColorKind, colors);
}

function paddles(root, m) {
	const rack = group(root, 1.198, 1.659, 1.068, -Math.PI / 2);
	board(rack, m.dark, 0, -0.046, 0.014, 0.629, 0.092, 0.028);
	for (const side of [-1, 1]) {
		const paddle = group(rack, 0.149 * side, 0, 0.047);
		const tray = group(paddle, 0, side < 0 ? -0.307 : -0.364, 0);
		tray.rotation.x = Math.PI / 2;
		const radius = side < 0 ? 0.147 : 0.123;
		board(paddle, m.oak, 0, tray.position.y - 0.041, 0, 0.053, 0.216, 0.025);
		pot(tray, m.oak, 0, 0, 0, [
			[0, -0.014], [radius - 0.008, -0.014], [radius, -0.008], [radius, 0.008], [radius - 0.008, 0.014], [0, 0.014],
		]);
		ring(tray, m.dark, 0, 0.014, 0, radius - 0.016, 0.0024);
		tube(paddle, m.metal, [[0, 0, -0.03], [0, 0, 0.036]], 0.009);
		bead(paddle, m.metal, 0, 0, 0.036, 0.034);
		const end = tray.position.y + 0.143;
		tube(paddle, m.cane, [[0, end, 0], [-0.01, 0, 0], [0, 0.01, 0], [0.01, 0, 0], [0, end, 0.013]], 0.003, 6);
	}
}

export function furnishPantry(scene, built, m, inside, win) {
	const shop = workshop(scene, built);
	const cx = (inside.x0 + inside.x1) / 2;
	const z0 = inside.z0 + 0.05;
	const floor = inside.y0;
	const root = new BABYLON.TransformNode("pantry", scene);
	root.position.set(cx, floor, z0);
	const stone = scene.getMaterialByName("honedLimestone") || m.plaster;
	dresser(root, { ...m, stone });
	shelves(root, m);
	teaService(root, m);
	fruit(root, m);
	teaTowel(root, m);
	paddles(root, m);

	const planter = group(root, 0.862, 0.9, 0.299);
	pot(planter, m.jade, 0, 0, 0, [[0, 0], [0.087, 0], [0.102, 0.012], [0.124, 0.176], [0.115, 0.187], [0.1, 0.187], [0.095, 0.15]]);
	ring(planter, m.ink, 0, 0.165, 0, 0.123, 0.003);
	disc(planter, m.shadow, 0, 0.147, 0, 0.104, 0.015);
	foliage(shop, m, cx + 0.862, floor + 1.062, z0 + 0.299, 0.22, 218);
	const contact = potShadows(scene, [
		[cx - 0.661, floor + 0.9, z0 + 0.331, 0.109],
		[cx + 0.862, floor + 0.9, z0 + 0.299, 0.092],
	]);
	contact.material.alpha = 0.63;
	built.push(...finish(root), contact);
	blocker(scene, "storeShelfBlock", { x: 2.388, y: 0.9, z: 0.59, px: cx, py: floor, pz: z0 + 0.295 });

	const lampZ = z0 + 1;
	lantern(shop, m, cx, lampZ, 2.88, 0.228, 0.34, inside.y1 - 0.05);
	// The small brass light is visible through the clerestory, just to
	// the side of the mullion. Keep the glass itself clear above the shelves.
	const x = (win ? win.x1 : inside.x1 - 0.25) - 0.311, y = inside.y1 - 0.05, z = z0 + 0.475;
	shop.round("storeShelfLampPlate", m.metal, x, y - 0.031, z, 0.236, 0.062);
	shop.ball("storeShelfLamp", m.light, x, y - 0.062, z, 0.202, 0.133, 0.202);
	return [
		{ name: "storeLampLight", x: cx, y: 2.68, z: lampZ, intensity: 3.62, range: 5.6 },
		{ name: "storeShelfLampLight", x, y: y - 0.156, z, intensity: 1.65, range: 3.5 },
	];
}
