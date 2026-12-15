// Carp anatomy in fractions of total length, from the lips to the two
// tips of the caudal fin. +Z points to the mouth, +Y to the dorsal fin.
import { carpSkin } from "./carp-skin.js";
import { carpRig } from "./carp-rig.js";
import { carpFins } from "./carp-fins.js";

const { sin, cos, PI } = Math;
const turn = 2 * PI;
// Station, half-width, height of back, drop of belly.
const sections = [
	[0.000, 0.041, -0.016, 0.046],
	[0.034, 0.050, 0.021, 0.053],
	[0.070, 0.064, 0.049, 0.061],
	[0.110, 0.077, 0.067, 0.071],
	[0.166, 0.087, 0.085, 0.083],
	[0.220, 0.093, 0.096, 0.096],
	[0.278, 0.099, 0.117, 0.106],
	[0.350, 0.100, 0.124, 0.113],
	[0.416, 0.095, 0.121, 0.111],
	[0.492, 0.084, 0.111, 0.098],
	[0.575, 0.064, 0.094, 0.075],
	[0.655, 0.040, 0.071, 0.052],
	[0.717, 0.023, 0.054, 0.039],
	[0.759, 0.015, 0.051, 0.037],
	[0.778, 0.010, 0.048, 0.035],
	[0.790, 0.000, 0.044, 0.031],
];

function profile(t, column) {
	let i = 1;
	while (i < sections.length - 1 && sections[i][0] < t) i++;
	const a = sections[i - 1], b = sections[i];
	const before = sections[Math.max(0, i - 2)];
	const after = sections[Math.min(sections.length - 1, i + 1)];
	const span = b[0] - a[0], f = (t - a[0]) / span;
	const start = (b[column] - before[column]) * span / (b[0] - before[0]);
	const end = (after[column] - a[column]) * span / (after[0] - a[0]);
	return a[column] + f * (f * (3 - 2*f) * (b[column] - a[column]) + (1-f) * ((1-f) * start - f * end));
}

function coat(t, angle) {
	const w = profile(t, 1), top = profile(t, 2), bottom = profile(t, 3);
	const c = -cos(angle);
	const cheek = 1 + 0.095 * c * c;
	const x = w * sin(angle) * cheek;
	const y = (top - bottom + c * (top + bottom)) * 0.5;
	return { x, y, t, u: t / 0.79, v: angle / turn };
}

// Rounded upper lip, recessed lower jaw and a crease swept back on either
// side. The same moving outer contour starts the head and finishes the lip.
function mouth(angle, layer) {
	const x = sin(angle), y = -cos(angle);
	const roll = sin(PI * layer);
	const width = 0.041 - 0.010 * layer + 0.002 * roll;
	const height = 0.014 - 0.011 * layer + 0.002 * roll;
	const t = 0.005 + 0.033 * x*x + 0.011 * Math.max(0, -y) - 0.006 * roll;
	return {
		x: x * width, y: -0.032 + y * height - 0.002 * x*x, t,
		dx: -x * 0.003, dy: 0.018 + y * 0.023,
		dt: -0.021 - 0.010 * Math.max(0, -y) + 0.011 * x*x,
	};
}

function open(p, weight = 1) {
	const { x, y, t, dx, dy, dt } = p;
	p.move = (point, state) => {
		point.x = x + weight * state.open * dx;
		point.y = y + weight * state.open * dy;
		point.t = t + weight * state.open * dt;
	};
	return p;
}

function trunk(sheet) {
	sheet("body", "Flank", 52, 67, (v, row) => {
		const angle = turn * v, t = row * 0.79;
		const p = coat(t, angle);
		if (t >= 0.094) return p;
		const lip = mouth(angle, 0);
		const blend = t / 0.094, weight = (1 - blend) ** 2;
		// Spread the short rings at the corners so they cannot double back.
		const station = t + lip.t * (1 - blend);
		const surface = coat(station, angle);
		const edge = coat(lip.t, angle);
		p.t = station;
		p.x = surface.x + weight * (lip.x - edge.x);
		p.y = surface.y + weight * (lip.y - edge.y);
		p.u = station / 0.79;
		return open({ ...p, dx: lip.dx, dy: lip.dy, dt: lip.dt }, weight);
	}, { closed: true });

	sheet("lip", "Lips", 52, 9, (v, layer) => open(mouth(turn * v, layer)), { closed: true, flip: true });
	sheet("gill", "Throat", 52, 5, (v, depth) => {
		const lip = mouth(turn * v, 1);
		const shrink = 1 - depth;
		lip.x *= shrink;
		lip.y = lip.y * shrink - 0.022 * depth;
		lip.t += (0.065 - lip.t) * depth;
		return open(lip, shrink);
	}, { closed: true, flip: true });
}

function gills(sheet, side) {
	// A breathing plate closes over the dark slit on the flank. Its
	// hinge runs from behind the eye to the underside of the jaw.
	function cover(u, v, slit) {
		const arc = 1.02 + 1.66 * u;
		const angle = side === 1 ? arc : turn - arc;
		const bulge = sin(PI * u);
		const edge = 0.148 + 0.04 * u + 0.05 * bulge;
		const t = slit ? edge + v * 0.0045 * bulge : edge - (1 - v) * 0.066 * bulge;
		const p = coat(t, angle);
		const lift = (slit ? 0.0035 - v * 0.0036 : 0.0035 * (1.3 * v - 0.3)) * bulge;
		const x = p.x + lift * sin(angle);
		const y = p.y - lift * cos(angle);
		const pressure = bulge * (slit ? (1-v) : v**2) * 0.003;
		p.x = x;
		p.y = y;
		p.move = (point, { flare }) => {
			point.x = x + side * pressure * flare;
			point.y = y - 0.32 * pressure * flare;
		};
		return p;
	}
	sheet("body", "Flank", 28, 10, (u, v) => cover(u, v, false), { flip: side < 0 });
	sheet("gill", "Throat", 28, 3, (u, v) => cover(u, v, true), { flip: side < 0 });
}

// Concentric convex lenses, each tilted slightly forward and upward.
// All circles are drawn in the plane perpendicular to the viewing axis.
function eyes(sheet, side) {
	const spot = coat(0.109, side * 1.735);
	const across = side * 0.944, rise = 0.153, front = 0.296;
	function lens(key, radius, height, rim, offsetX = 0, offsetY = 0) {
		sheet(key, key, 28, 5, (u, v) => {
			const x = offsetX + radius * v * cos(turn * u);
			const y = offsetY + radius * v * sin(turn * u);
			const z = height + (rim - height) * v * v;
			return {
				x: spot.x + front * x - across * rise * y + across * z,
				y: spot.y + 0.984 * y + rise * z,
				t: spot.t + across * x + front * rise * y - front * z,
			};
		}, { closed: true });
	}
	lens("eye", 0.019, 0.009, -0.003);
	lens("iris", 0.0147, 0.0107, 0.0041);
	lens("pupil", 0.0095, 0.0116, 0.008);
	lens("glint", 0.00185, 0.0124, 0.011, -0.0034, 0.0041);
	lens("glint", 0.00085, 0.0118, 0.0106, 0.0046, 0.0021);
	// The slightly raised orbital fold meets the eye from below the iris.
	sheet("body", "Flank", 36, 7, (u, v) => {
		const r = 0.0156 + 0.011 * v;
		const a = 1.735 + r * sin(turn * u) / 0.071;
		const p = coat(0.109 + r * cos(turn * u), side === 1 ? a : turn - a);
		const height = 0.0024 * sin(PI * v) + 0.0011 - 0.0024 * v;
		p.x += side * height;
		p.y -= height * cos(a);
		return p;
	}, { closed: true, flip: side < 0 });

	function nostril(u, v, rim) {
		const scale = rim ? (1 + 0.8 * v) : v;
		const a = 2.31 + 0.055 * scale * cos(turn * u);
		const p = coat(0.076 + 0.005 * scale * sin(turn * u), side === 1 ? a : turn - a);
		const height = rim ? 0.0027 * (1 - v) + 0.002 * sin(PI * v) - 0.0011 * v : 0.0015 + 0.0012 * v;
		p.x += height * side * sin(a);
		p.y -= height * cos(a);
		return p;
	}
	sheet("eye", "eye", 16, 3, (u, v) => nostril(u, v, false), { closed: true, flip: side > 0 });
	sheet("body", "Flank", 16, 5, (u, v) => nostril(u, v, true), { closed: true, flip: side > 0 });
}

function whiskers(sheet, side) {
	for (const short of [false, true]) {
		const base = mouth(short ? 2.05 : 1.49, 0.31);
		sheet("barbel", "Barbels", 9, 12, (u, v) => {
			const radius = (short ? 0.0022 : 0.0033) * (1 - 0.97 * v);
			const x = side * (base.x + (short ? 0.017 : 0.03) * v ** 0.66 + radius * cos(turn * u));
			const y = base.y - (short ? 0.025 : 0.038) * sin(1.99 * v) + radius * sin(turn * u);
			const t = base.t + (short ? 0.018 : 0.058) * v ** 1.6;
			return { x, y, t, move(p, { phase, open, breath }) {
				p.x = x + side * base.dx * open + 0.006 * v * v * sin(phase - v);
				p.t = t + base.dt * open;
				p.y = y + base.dy * open + 0.005 * v * sin(breath - 1.6 * v);
			} };
		}, { closed: true, flip: side > 0 });
	}
}

export function makeCarp(scene, spec, tag) {
	const root = new BABYLON.TransformNode("koi" + tag, scene);
	const skin = carpSkin(scene, spec);
	const { build, sheet } = carpRig(scene, root, spec.long, skin);
	trunk(sheet);
	for (const side of [-1, 1]) {
		eyes(sheet, side);
		gills(sheet, side);
		whiskers(sheet, side);
	}
	carpFins(sheet, profile);
	const { pose, parts } = build();
	for (const part of [parts.Fins, parts.Dorsal, parts.TailFin]) {
		if (part) part.alphaIndex = -1;
	}
	return {
		root, pose, parts, body: parts.Flank,
		wide: spec.long * 0.20, deep: spec.long * 0.237,
	};
}
