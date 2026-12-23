import { buildWarden } from "../spring-warden.js";
import { wardenInfo } from "../guardian-library.js";
import { shellMaterials } from "./crab-shell.js";

export const info = { ...wardenInfo, name: "The Jade Regent", color: "#39ffe5" };
const { sin, cos, PI } = Math;
const v = (x, y, z) => new BABYLON.Vector3(x, y, z);

function face({ sweep, oval, gem, gold, bronze, acid, jade, shell }) {
	for (const side of [-1, 1]) {
		const p = (x, y, z) => v(side * x, y, z);
		// The crown opens out like the stepped gables of the house.
		for (let i = 0; i < 6; i++) {
			const foot = p(0.11 + 0.17 * i, 2.31 - 0.079 * i, 1.84 - 0.076 * i);
			const point = p(0.46 + i * 0.438, 4.04 - i * 0.29, 0.88 - 0.09 * i);
			const path = [
				foot,
				p(0.14 + 0.29 * i, 2.69 - 0.104 * i, 1.84 - 0.091 * i),
				p(0.34 + 0.358 * i, 3.19 - 0.23 * i, 1.62 - 0.114 * i),
				point.add(p(0.09, -0.42, 0.24)),
				point,
			];
			sweep(jade, path, [0.14, 0.212, 0.143, 0.084, 0.001], 32, 36, 0.06);
			for (const edge of [-1, 1]) {
				const rim = path.map((at, j) => at.add(p(edge * [0.075, 0.13, 0.11, 0.046, 0][j], 0, [0.105, 0.157, 0.092, 0.057, 0][j])));
				sweep(edge === 1 ? gold : acid, rim, [0.034, 0.043, 0.029, 0.012, 0.001], 12, 20);
			}
			gem(path[1].add(p(0, 0, 0.217)), [0.069, 0.149, 0.067], -0.17 * side * i, 0, 12, true);
		}
		// Gold cheek fins and very long sensory filaments.
		for (let i = 0; i < 4; i++) {
			const path = [
				p(0.79, 1.39, 0.98),
				p(1.24, 1.49 + 0.12 * i, 1.89),
				p(1.87, 1.33 + 0.21 * i, 1.52),
				p(2.34 - 0.11 * i, 1.55 + 0.26 * i, 0.96),
			];
			sweep(shell, path, [0.112, 0.195, 0.087, 0.001], 22, 24);
			sweep(
				gold,
				path.map((pt, k) => pt.add(p(0, 0.04, [0, 0.172, 0.083, 0][k]))),
				[0.02, 0.04, 0.019, 0.002],
				12,
				18
			);
		}
		const whisker = [
			p(0.63, 1.27, 2.38),
			p(1.06, 1.55, 2.65),
			p(1.58, 2.31, 2.41),
			p(2.21, 2.46, 2.13),
			p(2.73, 2.24, 1.91),
			p(2.96, 2.44, 1.82),
			p(2.84, 2.63, 1.91),
			p(2.7, 2.52, 1.98),
		];
		sweep(gold, whisker, [0.052, 0.048, 0.044, 0.036, 0.028, 0.019, 0.012, 0.001], 18, 64);
		gem(whisker.at(-1), [0.09, 0.117, 0.076], 0, 0, 14);
		sweep(
			acid,
			[p(0.09, 1.91, 2.18), p(0.39, 1.71, 2.21), p(0.85, 1.76, 2.17), p(1.15, 2.07, 1.99)],
			[0.005, 0.022, 0.017, 0.001],
			9,
			26
		);
	}
	oval(bronze, v(0, 2.98, 1.59), [0.24, 0.65, 0.2], 0, 40);
	sweep(gold, [v(0, 2.41, 1.86), v(0, 3.14, 1.74), v(0, 3.78, 1.59), v(0, 4.48, 1.18)], [0.15, 0.171, 0.082, 0.002], 36, 45, 0.11);
	gem(v(0, 3.17, 1.91), [0.152, 0.416, 0.187], 0, 0, 21, true);
}

function palm({ sweep, gem, oval, gold, bronze, jade, acid }, centre, side) {
	const p = (x, y, z) => centre.add(v(side * x, y, z));
	// A sun wheel set in each moving palm.
	oval(bronze, p(0.16, 0.105, 0.78), [0.487, 0.475, 0.138], 0, 41);
	for (let i = 0; i < 12; i++) {
		const a = (Math.PI * i) / 6;
		const at = (r, z, d = 0) => p(0.16 + r * cos(a + d), 0.105 + r * sin(a + d), z);
		const path = [at(0.168, 0.93), at(0.39, 0.954, 0.09), at(0.57, 0.83, 0.23), at(0.714, 0.54, 0.36)];
		sweep(i % 2 ? jade : gold, path, [0.056, 0.097, 0.054, 0.005], 16, 19);
		sweep(acid, [at(0.208, 0.974), at(0.385, 1.04, 0.09), at(0.55, 0.89, 0.23)], [0.012, 0.024, 0.001], 8, 12);
	}
	gem(p(0.16, 0.105, 0.956), [0.222, 0.222, 0.174], 0, 0, 20);
	for (let i = 0; i < 4; i++) {
		const start = p(0.79 - 0.088 * i, 0.32 + 0.078 * i, 0.24 - 0.128 * i);
		sweep(
			jade,
			[
				start,
				start.add(v(side * 0.29, 0.29, 0.019)),
				start.add(v(side * 0.38, 0.72 + 0.104 * i, -0.14)),
				start.add(v(side * 0.23, 1.01 + 0.155 * i, -0.295)),
			],
			[0.187, 0.115, 0.078, 0.002],
			24,
			28,
			0.055
		);
	}
}

function finger({ sweep, gold, acid }, point) {
	for (const edge of [-1, 1]) {
		const path = [
			point(0.13, edge * 0.27, 0.12),
			point(0.43, edge * 0.341, 0.53),
			point(0.31, edge * 0.198, 1.2),
			point(-0.19, 0, 1.74),
		];
		sweep(edge > 0 ? acid : gold, path, [0.038, 0.052, 0.043, 0.002], 14, 34);
	}
}

function sting({ sweep, gem, gold, jade, acid }) {
	for (let i = 0; i < 8; i++) {
		const a = (i * PI) / 4;
		const p = (r, y) => v(r * sin(a), y, r * cos(a));
		sweep(jade, [p(0.18, -0.02), p(0.53, 0.46), p(0.46, 0.83), p(0.17, 1.29)], [0.14, 0.169, 0.116, 0.002], 24, 27);
		sweep(i % 2 ? gold : acid, [p(0.29, 0), p(0.69, 0.46), p(0.57, 0.83), p(0.18, 1.29)], [0.028, 0.044, 0.025, 0.001], 10, 21);
		gem(p(0.69, 0.49), [0.067, 0.137, 0.132], 0, 0, 9);
	}
}

export function buildGuardian(scene) {
	return buildRegent(scene, info, false);
}

export function buildRegent(scene, { name, color }, fel) {
	return buildWarden(scene, {
		name,
		glow: color,
		materials: (scene) => shellMaterials(scene, fel),
		face,
		palm,
		finger,
		sting,
		spread: 0.54,
		detail: 1.4,
		tailLean: -0.125,
		pose(arm, digit, t, surge, side) {
			arm.rotation.x -= 0.117 + 0.086 * sin(t * 1.7 + side);
			arm.rotation.y += side * 0.085;
			arm.rotation.z += side * 0.064;
			digit.rotation.y -= side * (0.14 + 0.13 * surge);
		},
	});
}
