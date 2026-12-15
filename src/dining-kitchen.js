// Fitted run on the east half of the rear wall. Local Z measures out from
// the plaster, local Y up from the finished floor.
import { blocker, poly, plane } from "./mesh.js";
import { group, board, tube, bead, disc, ring, pot, bowl, samples, turn } from "./dining-craft.js";
import { randomGenerator } from "./noise.js";

function cabinetFront(wall, m, x, y, z, width, height, fluted = false) {
	const door = group(wall, x, y, z);
	board(door, m.oak, 0, 0, 0, width, height, 0.029);
	for (const sign of [-1, 1]) {
		board(door, m.oak, sign * (width / 2 - 0.02), 0, 0.017, 0.04, height, 0.015);
		board(door, m.oak, 0, sign === 1 ? height - 0.04 : 0, 0.017, width - 0.08, 0.04, 0.015);
	}
	if (fluted) {
		const spacing = (width - 0.086) / 15;
		for (let i = -7; i <= 7; i++) {
			board(door, m.oak, i * spacing, 0.038, 0.017, spacing * 0.75, height - 0.076, 0.015);
		}
	}
	const h = fluted ? 0.081 : height - 0.074;
	tube(door, m.brass, [[-0.079,h,0.01], [-0.079,h,0.049], [-0.072,h,0.056],
		[0.072,h,0.056], [0.079,h,0.049], [0.079,h,0.01]], 0.007);
}

function cabinetry(wall, m) {
	board(wall, m.dark, 2.93, 0, 0.288, 3.24, 0.104, 0.57);
	board(wall, m.dark, 2.93, 0.101, 0.33, 3.334, 0.56, 0.65);
	board(wall, m.dark, 2.93, 0.652, 0.649, 3.334, 0.198, 0.019);
	for (const x of [1.275, 4.585]) board(wall, m.oak, x, 0.101, 0.333, 0.03, 0.751, 0.665);
	for (let i = 0; i < 6; i++) {
		const x = 1.555 + 0.55 * i;
		if (i === 0 || i === 5) {
			for (let n = 0; n < 3; n++) cabinetFront(wall, m, x, 0.105 + n * 0.248, 0.672, 0.544, 0.242);
		} else cabinetFront(wall, m, x, 0.105, 0.672, 0.544, 0.738);
	}

	// Stack-bond celadon tiles set just proud of the pale grout.
	board(wall, m.stone, 2.93, 0.898, 0.009, 3.36, 0.605, 0.018);
	for (let i = 0; i < 32; i++) {
		for (let row = 0; row < 3; row++) {
			board(wall, m.celadon, 1.3025 + 0.105 * i, 0.9 + row * 0.2, 0.02, 0.102, 0.198, 0.013, 0.004);
		}
	}
	for (const y of [1.5, 2.234]) board(wall, m.dark, 2.93, y, 0.179, 3.36, 0.041, 0.356);
	board(wall, m.dark, 2.665, 1.541, 0.011, 1.696, 0.693, 0.022);
	board(wall, m.oak, 2.665, 1.872, 0.162, 1.696, 0.035, 0.319);
	for (const x of [1.535, 4.06]) {
		const single = x < 2;
		board(wall, m.dark, x, 1.541, 0.155, single ? 0.57 : 1.1, 0.693, 0.306);
		for (const dx of single ? [0] : [-0.275, 0.275]) {
			cabinetFront(wall, m, x + dx, 1.545, 0.326, 0.544, 0.685, true);
		}
	}
	for (const x of [1.875, 3.46]) {
		disc(wall, m.brass, x, 1.541, 0.255, 0.009, 0.694);
		for (const y of [1.541, 1.859, 1.907, 2.218]) disc(wall, m.brass, x, y, 0.255, 0.016, 0.016);
	}
	board(wall, m.strip, 2.93, 1.489, 0.273, 3.234, 0.013, 0.029);
	board(wall, m.strip, 2.665, 1.865, 0.268, 1.48, 0.008, 0.014);
}

function sink(wall, m) {
	// Four cuts of stone frame an open, recessed ceramic bowl.
	board(wall, m.stone, 1.745, 0.85, 0.38, 0.99, 0.05, 0.76);
	board(wall, m.stone, 3.745, 0.85, 0.38, 1.73, 0.05, 0.76);
	const basin = group(wall, 2.56, 0, 0);
	board(basin, m.stone, 0, 0.85, 0.101, 0.645, 0.05, 0.202);
	board(basin, m.stone, 0, 0.85, 0.691, 0.645, 0.05, 0.138);
	board(basin, m.ivory, 0, 0.664, 0.412, 0.665, 0.028, 0.452);
	for (const side of [-1, 1]) {
		board(basin, m.ivory, side * 0.322, 0.68, 0.412, 0.025, 0.172, 0.448);
		board(basin, m.ivory, 0, 0.68, 0.412 + side * 0.212, 0.64, 0.172, 0.025);
	}
	disc(basin, m.brass, 0, 0.692, 0.361, 0.044, 0.004);
	disc(basin, m.pan, 0, 0.696, 0.361, 0.031, 0.001);
	disc(basin, m.brass, 0, 0.697, 0.361, 0.024, 0.004);

	const faucet = group(basin, -0.126 * Math.sin(0.34), 0, 0.126 * (1 - Math.cos(0.34)), 0.34);
	const arch = samples(20, t => [0, 1.165 + 0.124 * Math.sin(t * Math.PI), 0.25 - 0.124 * Math.cos(t * Math.PI)]);
	tube(faucet, m.brass, [[0,0.9,0.126], ...arch, [0,1.124,0.374]], 0.014, 16);
	disc(faucet, m.brass, 0, 0.9, 0.126, 0.036, 0.012);
	disc(faucet, m.brass, 0, 0.908, 0.126, 0.024, 0.133);
	disc(faucet, m.brass, 0, 1.099, 0.374, 0.022, 0.053);
	disc(faucet, m.pan, 0, 1.098, 0.374, 0.016, 0.002);
	tube(faucet, m.brass, [[0,0.968,0.126], [0.052,0.968,0.126]], 0.02);
	tube(faucet, m.brass, [[0.05,0.966,0.126], [0.07,1.075,0.126]], 0.007);
}

function cooktop(wall, m) {
	const hob = group(wall, 4.08, 0.9, 0.39);
	board(hob, m.pan, 0, 0, 0, 0.741, 0.012, 0.505, 0.033);
	for (const x of [-0.171, 0.171]) {
		ring(hob, m.brass, x, 0.012, -0.02, 0.136, 0.0018);
		disc(hob, m.brass, x, 0.012, 0.192, 0.023, 0.017);
		board(hob, m.pan, x, 0.028, 0.179, 0.003, 0.002, 0.017);
	}
	const pan = group(hob, -0.171, 0.012, -0.02, -0.37);
	pot(pan, m.indigo, 0, 0, 0, [[0,0],[0.083,0],[0.104,0.009],[0.115,0.032],[0.119,0.118],[0,0.118]]);
	ring(pan, m.brass, 0, 0.119, 0, 0.117, 0.0045);
	bead(pan, m.indigo, 0, 0.121, 0, 0.235, 0.059, 0.235);
	disc(pan, m.brass, 0, 0.146, 0, 0.015, 0.017);
	bead(pan, m.dark, 0, 0.166, 0, 0.056, 0.023, 0.056);
	for (const side of [-1,1]) tube(pan, m.brass, samples(8, t => [
		side * (0.104 + 0.052 * Math.sin(Math.PI * t)), 0.088, 0.042 * Math.cos(Math.PI * t),
	]), 0.008);
}

function herbs(wall, m, x, y, z) {
	const herb = group(wall, x, y, z);
	pot(herb, m.ivory, 0, 0, 0, [[0,0],[0.073,0],[0.078,0.012],[0.094,0.151],[0.09,0.162],[0.082,0.162],[0.081,0.136]]);
	ring(herb, m.indigo, 0, 0.131, 0, 0.092, 0.004);
	disc(herb, m.soil, 0, 0.135, 0, 0.086, 0.011);
	const rand = randomGenerator(871);
	for (let i = 0; i < 9; i++) {
		const stem = group(herb, 0, 0.14, 0, 2.4 * i);
		const tall = 0.15 + rand() * 0.11;
		const reach = i * 0.013;
		tube(stem, m.leaf, [[0,0,0],[0,tall,reach]], 0.0024, 5);
		for (let n = 1; n <= 6; n++) {
			const u = 0.24 + 0.125 * n;
			const leaf = group(stem, 0, u * tall, u * reach, n * 2.63);
			const positions = [], indices = [];
			for (let j = 0; j <= 6; j++) {
				const t = j / 6;
				const width = 0.022 * Math.sin(Math.PI * t);
				const h = 0.038 * Math.sin(t * 2.7);
				positions.push(-width,h,t * 0.087, 0,h - width * 0.38,t * 0.087, width,h,t * 0.087);
				if (j === 0) continue;
				for (const a of [j * 3 - 3, j * 3 - 2]) indices.push(a,a + 1,a + 3,a + 1,a + 4,a + 3);
			}
			poly(wall.getScene(), "basil", { positions, indices, mat: m.leaf, parent: leaf, updatable: false });
		}
	}
}

function pantry(wall, m) {
	// Stepped stacks leave visible feet and lips between the bowls.
	for (const [x, y, count] of [[2.07,1.541,4], [2.376,1.541,3], [3.25,1.907,4]]) {
		for (let i = 0; i < count; i++) bowl(wall, x > 2.1 ? m.ivory : m.celadon, m.indigo, x, y + i * 0.031, 0.161, 0.132, 0.073);
	}
	for (const [x, y, h, glaze] of [
		[2.74,1.541,0.21,m.indigo], [2.951,1.541,0.159,m.ivory], [3.16,1.541,0.166,m.ivory],
		[2.265,1.907,0.223,m.celadon], [2.514,1.907,0.144,m.indigo], [3.106,0.9,0.176,m.celadon],
	]) {
		const jar = group(wall, x, y, 0.17);
		pot(jar, glaze, 0, 0, 0, [[0,0],[0.063,0],[0.087,0.021],[0.093,h * 0.62],[0.085,h * 0.81],[0.061,h * 0.95],[0.061,h],[0,h]]);
		ring(jar, m.brass, 0, h, 0, 0.061, 0.003);
		disc(jar, m.oak, 0, h, 0, 0.067, 0.014);
		bead(jar, m.brass, 0, h + 0.024, 0, 0.029);
	}
	for (const [x,h,w,z] of [[1.619,0.38,0.265,0.108],[1.829,0.26,0.193,0.163]]) {
		const paddle = group(wall, x, 0.902, z);
		paddle.rotation.x = -0.146;
		board(paddle, m.oak, 0, 0, 0, w, h, 0.031, 0.014);
		board(paddle, m.oak, 0, h - 0.021, 0, 0.056, 0.116, 0.03, 0.014);
		bead(paddle, m.dark, 0, h + 0.069, 0.015, 0.018, 0.018, 0.003);
	}
	herbs(wall, m, 1.58, 0.9, 0.439);

	// Cruets with a raised foot and turned stoppers, on a small teak tray.
	const tray = group(wall, 3.396, 0.9, 0.244, -0.28);
	board(tray, m.dark, 0, 0, 0, 0.257, 0.016, 0.154, 0.056);
	for (const side of [-1, 1]) {
		const body = group(tray, side * 0.056, 0.016, 0);
		const h = side === 1 ? 0.212 : 0.176;
		pot(body, side === 1 ? m.indigo : m.ivory, 0, 0, 0, [
			[0, 0], [0.036, 0], [0.047, 0.013], [0.047, h - 0.063],
			[0.041, h - 0.05], [0.017, h - 0.031], [0.017, h], [0, h],
		]);
		ring(body, m.brass, 0, h - 0.003, 0, 0.017, 0.003);
		disc(body, m.oak, 0, h, 0, 0.014, 0.015);
		bead(body, m.oak, 0, h + 0.014, 0, 0.043, 0.021, 0.043);
	}
}

// The rounded fronts are made in the plane of the door, then stood upright.
// Keep a straight route between the dining chairs and the pantry opening.
function refrigerator(root, m) {
	const unit = group(root, 6.59, 0, -9.94, -Math.PI / 2);
	blocker(root.getScene(), "fridgeBlock", { px: 6.286, py: root.position.y, pz: -9.94, x: 0.61, y: 1.78, z: 0.739 });
	board(unit, m.pan, 0, 0, 0.29, 0.676, 0.086, 0.494, 0.022);
	board(unit, m.celadon, 0, 0.069, 0.25, 0.736, 1.723, 0.50, 0.034);
	board(unit, m.pan, 0, 0.078, 0.505, 0.714, 1.687, 0.016);
	for (const [low, high, handle] of [[0.069, 1.228, 1.128], [1.244, 1.792, 1.344]]) {
		const door = group(unit, 0, (low + high) / 2, 0.509);
		door.rotation.x = Math.PI / 2;
		board(door, m.celadon, 0, 0, 0, 0.737, 0.076, high - low, 0.047);
		tube(unit, m.brass, [
			[-0.31, handle, 0.578], [-0.31, handle, 0.611], [-0.303, handle, 0.627],
			[-0.286, handle, 0.634], [-0.123, handle, 0.634], [-0.112, handle, 0.624], [-0.112, handle, 0.58],
		], 0.012);
		for (const x of [-0.31, -0.112]) bead(unit, m.brass, x, handle, 0.585, 0.046, 0.046, 0.019);
	}
	// A print from the same series as the one above the bed.
	const picture = root.getScene().getMaterialByName("bedPrint");
	if (picture) {
		const card = group(unit, 0.152, 1.014, 0.587);
		card.rotation.z = 0.164;
		board(card, m.ivory, 0, -0.061, 0, 0.175, 0.122, 0.002);
		plane(root.getScene(), "postcard", { width: 0.155, height: 0.078, mat: picture, py: 0.009, pz: 0.002, ry: Math.PI, parent: card });
		bead(card, m.indigo, 0.009, 0.049, 0.003, 0.026, 0.026, 0.017);
	}
	bead(unit, m.brass, 0, 1.651, 0.587, 0.144, 0.048, 0.013);
	bead(unit, m.indigo, 0, 1.651, 0.591, 0.129, 0.038, 0.012);
	for (let i = -3; i <= 3; i++) {
		bead(unit, m.brass, 0.012 * i, 1.651, 0.598, 0.006, 0.021 - 0.003 * Math.abs(i), 0.002);
	}
}

export function kitchen(root, m) {
	refrigerator(root, m);
	const wall = group(root, 0, 0, -11.57);
	blocker(root.getScene(), "kitchenBlock", {
		px: 2.93, py: root.position.y, pz: -11.19, x: 3.36, y: 1, z: 0.76,
	});
	cabinetry(wall, m);
	sink(wall, m);
	cooktop(wall, m);
	pantry(wall, m);
}
