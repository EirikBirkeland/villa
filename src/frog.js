// An amphibian in a low crouch, facing +Z. All dimensions and pivots
// are fractions of snout-to-vent length. The origin stays on the stone.
import { potShadows } from "./ginger-jar.js";
import { joint, muscle, oval, sample, sheet, turn } from "./frog-sculpt.js";
import { frogLegs } from "./frog-legs.js";

const { TransformNode } = BABYLON;
const { sin, cos, PI, abs, exp } = Math;

// Stations from the rump to the snout. Z, half-width, centre of flank,
// belly and crown. The side of the head passes through the mouth crease.
const sections = [
	[-0.5, 0.002, 0.116, 0.114, 0.119],
	[-0.475, 0.094, 0.126, 0.057, 0.195],
	[-0.399, 0.155, 0.144, 0.023, 0.265],
	[-0.304, 0.19, 0.162, 0.015, 0.316],
	[-0.18, 0.215, 0.174, 0.017, 0.33],
	[-0.042, 0.221, 0.193, 0.034, 0.341],
	[0.067, 0.215, 0.217, 0.066, 0.36],
	[0.132, 0.222, 0.245, 0.101, 0.367],
	[0.213, 0.239, 0.251, 0.141, 0.37],
	[0.29, 0.222, 0.254, 0.165, 0.375],
	[0.376, 0.186, 0.264, 0.185, 0.359],
	[0.445, 0.13, 0.273, 0.212, 0.333],
	[0.484, 0.072, 0.274, 0.234, 0.311],
	[0.498, 0.032, 0.273, 0.255, 0.291],
	[0.5, 0, 0.273, 0.272, 0.274],
];
const gaussian = x => exp(-x * x);

function torso(parent, m, seed) {
	const warmth = 0.91 + 0.19 * sin(4.2 * seed);
	sheet(parent, "Back", m.frogSkin, 88, 74, (v, t) => {
		const [z, w, axis, low, high] = sample(sections, t);
		const x = sin(turn * v), h = -cos(turn * v);
		const up = Math.max(h, 0);
		const side = abs(v - 0.5);
		const ridge = 0.128 + 0.032 * Math.min(1, Math.max(0, z + 0.09) * 5);
		// The folds rise gradually from the hips to meet the two brows.
		const back = gaussian((z + 0.104) / 0.4);
		const fold = back * gaussian((side - ridge) / 0.014);
		const socket = gaussian((z - 0.277) / 0.119) * gaussian((abs(x) * w - 0.148) / 0.07);
		const y = axis + h * (h > 0 ? high - axis : axis - low) +
			up * (0.018 * fold + 0.092 * socket + 0.007 * back * cos(7 * PI * x));
		const shade = 0.75 + 0.25 * h + 0.12 * fold;
		return [w * x, y, z, z + 0.5, v, shade * warmth, shade, shade * (1.95 - warmth)];
	});
	// Trace the lips on the very same stations. The lower jaw tucks up
	// under a pale margin on the upper lip.
	for (const side of [-1, 1]) {
		const lip = Array.from({ length: 25 }, (_, i) => {
			const [z, w, y] = sample(sections, (7 + 7 * i / 24) / 14);
			return [side * w, y, z, i === 0 ? 0.001 : 0.0042];
		});
		muscle(parent, "Mouth", m.frogMouth, lip, 8, 36);
		muscle(parent, "Lip", m.frogBelly, lip.map(([x, y, z, r]) => [0.996 * x, y + 0.008, z, r * 1.58]), 8, 36);
		const nostril = joint(parent, "Nose", side * 0.069, 0.328, 0.44);
		nostril.rotation.set(-0.87, side * 0.52, 0);
		oval(nostril, "NostrilRim", m.frogSkin, 0, 0, 0, 0.017, 0.012, 0.011);
		oval(nostril, "Nostril", m.frogPupil, 0, 0, 0.008, 0.011, 0.006, 0.005);
		// Thin dark tympanum behind and just below the eye.
		const ear = joint(parent, "Ear", side * 0.206, 0.308, 0.163);
		ear.rotation.set(-0.55, side * 1.736, 0);
		oval(ear, "EarRim", m.frogMouth, 0, 0, 0, 0.044, 0.044, 0.009, 24);
		oval(ear, "EarDisc", m.frogBelly, 0, 0, 0.006, 0.038, 0.038, 0.007, 22, 0.118);
	}
}

function eye(parent, m, side) {
	// The globe faces out, up and forward. Leave skin all the way round
	// its rim and a raised arch above it even with the lid fully open.
	const eye = joint(parent, "Eye", side * 0.146, 0.366, 0.288);
	eye.rotation.set(-0.16, side * 0.725, 0);
	const brow = oval(eye, "Brow", m.frogSkin, 0, -0.012, -0.018, 0.099, 0.103, 0.104, 32);
	function skin(mesh) {
		const uv = mesh.getVerticesData("uv");
		for (let i = 0; i < uv.length; i += 2) {
			uv[i] = 0.79 + uv[i] * 0.163;
			uv[i + 1] = 0.419 + uv[i + 1] * 0.095;
		}
		mesh.setVerticesData("uv", uv);
	}
	skin(brow);
	const lens = joint(eye, "Lens", 0, 0.004, 0.05);
	lens.scaling.setAll(0.86);
	sheet(lens, "Iris", m.frogIris, 48, 17, (u, v) => {
		const angle = (1 - v) * 1.73;
		const x = sin(angle) * cos(u * turn), y = sin(angle) * sin(u * turn);
		return [0.078 * x, 0.069 * y, 0.057 * cos(angle), 0.5 + 0.5 * x, 0.5 + 0.5 * y];
	});
	// Two tiny reflections follow the curvature of the eye.
	for (const [x, y, radius] of [[-0.023, 0.021, 0.0072], [-0.009, 0.028, 0.0029]]) {
		const z = 0.057 * Math.sqrt(1 - (x / 0.078) ** 2 - (y / 0.069) ** 2);
		oval(lens, "Glint", m.frogGlint, side * x, y, z, radius, radius, radius * 0.56);
	}
	// The eyelids slide over the globe, rotating about its horizontal
	// diameter. Their roots remain behind the brow throughout the blink.
	const lids = [];
	for (const sign of [1, -1]) {
		const lid = joint(lens, "Lid");
		lids.push(lid);
		sheet(lid, "Eyelid", m.frogSkin, 32, 11, (u, v) => {
			const h = v * PI / 2, a = PI * (u - 0.5);
			return [0.081 * cos(h) * sin(a), sign * 0.071 * sin(h), 0.071 * cos(h) * cos(a),
				0.76 + u * 0.19, 0.404 + v * 0.093, 0.81 + 0.19 * v];
		}, { closed: false, flip: sign < 0 });
	}
	return { eye, blink(amount) {
		lids[0].rotation.x = -0.979 + amount * 1.008;
		lids[1].rotation.x = 0.814 - amount * 0.846;
	} };
}

export function buildFrog(scene, mats, seed) {
	const root = new TransformNode("frog", scene);
	const chest = joint(root, "Body");
	torso(chest, mats, seed);
	const throat = joint(chest, "Throat", 0, 0.205, 0.314);
	oval(throat, "ThroatSac", mats.frogBelly, 0, 0, 0, 0.146, 0.068, 0.147, 36);
	const left = eye(chest, mats, -1), right = eye(chest, mats, 1);
	const limbs = [-1, 1].map(side => frogLegs(root, mats, side));
	const shade = potShadows(scene, [
		[0, 0, -0.09, 0.201],
		...[-1, 1].flatMap(side => [
			[side * 0.288, 0, -0.225, 0.153], [side * 0.302, 0, 0.251, 0.063],
			[side * 0.414, 0, -0.222, 0.064],
		]),
	]);
	shade.name = "frogShadow";
	shade.parent = root;
	shade.position.y = 0.006;
	function pose({ breath = 0, blink = 0, call = 0, swell = 0, push = 0, reach = 0, perch = null }) {
		const pump = 0.5 + 0.5 * breath;
		chest.scaling.set(1 + 0.014 * breath, 1 + 0.02 * breath, 1);
		chest.rotation.x = -call * 0.12 - 0.013 * breath;
		chest.position.y = call * 0.043;
		throat.scaling.set(1 + 0.046 * pump + 0.265 * swell, 1 + 0.26 * pump + 1.43 * swell, 1 + 0.3 * swell);
		throat.position.set(0, 0.222 - 0.019 * pump - 0.062 * swell, 0.274 + 0.065 * swell);
		for (const side of [left, right]) {
			side.blink(blink);
			side.eye.position.y = 0.366 - 0.016 * blink;
		}
		shade.material.alpha = Math.max(0, 0.9 - 4 * push - 6 * reach);
		for (const legs of limbs) legs.flex(push, reach, call, perch);
	}
	pose({});
	return { root, throat, eyeL: left.eye, eyeR: right.eye, pose };
}

// A bounding box includes the stone's highest corner. Sample the stone
// beneath the feet once and fit a plane through a ring of points instead.
// Only the visible pose changes, leaving all call and splash coordinates alone.
const footing = new WeakMap();
function support(perch) {
	if (footing.has(perch)) return footing.get(perch);
	const { Ray, Vector3 } = BABYLON;
	const down = Vector3.Down();
	const height = (dx, dz) => {
		const start = new Vector3(perch.x + dx, perch.top + 0.18, perch.z + dz);
		const hit = new Ray(start, down, 0.6).intersectsMesh(perch.mesh);
		return hit.hit ? hit.pickedPoint.y - perch.top : null;
	};
	const samples = [];
	const radius = 0.052;
	let dx = 0, dz = 0;
	for (let i = 0; i < 8; i++) {
		const angle = i * PI / 8;
		const x = radius * cos(angle), z = radius * sin(angle);
		const a = height(x, z), b = height(-x, -z);
		if (a === null || b === null) continue;
		dx += (a - b) * cos(angle) / radius;
		dz += (a - b) * sin(angle) / radius;
		samples.push([x, z, a], [-x, -z, b]);
	}
	const divisor = Math.max(1, samples.length / 2);
	dx /= divisor;
	dz /= divisor;
	// The broad pads reach the high parts of the stone. Give the upper
	// points a little more weight than the narrow cracks between them.
	const centre = height(0, 0) ?? 0;
	const heights = [centre, ...samples.map(([x, z, y]) => y - dx * x - dz * z)];
	heights.sort((a, b) => a - b);
	const y = heights[Math.floor(heights.length * 0.8)];
	const plane = { y, dx: Math.atan(dx), dz: Math.atan(dz) };
	footing.set(perch, plane);
	return plane;
}

function rest(f, perch, weight) {
	if (!perch.mesh || perch.mesh.isDisposed()) return;
	const slope = support(perch);
	const yaw = f.root.rotation.y;
	f.root.position.y += weight * slope.y;
	f.root.rotation.z += weight * (slope.dx * cos(yaw) - slope.dz * sin(yaw));
	f.root.rotation.x -= weight * (slope.dz * cos(yaw) + slope.dx * sin(yaw));
}

// All timing, calls and destinations remain with the garden behaviour.
// The new pose only reads the state, including each phase of a leap.
export function poseFrog(f, time, delta, swell = 0) {
	const diving = f.state === "dive";
	const hopping = f.state === "hop";
	const u = hopping ? f.hop : diving ? f.dive : 0;
	const arc = Math.sin(PI * u);
	const call = f.state === "croak" ? Math.min(1, f.croak * 4) : 0;
	const since = (time + f.phase) % 3.7;
	const blink = since < 0.18 ? sin(since * PI / 0.18) : 0;
	f.root.position.set(f.x, f.y, f.z);
	f.root.rotation.z = 0;
	f.root.rotation.x = diving ? 0.55 * arc : -0.25 * sin(turn * u);
	if (hopping || diving) {
		f.root.rotation.y = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z);
	} else if (f.turnTo !== undefined) {
		const difference = f.facing + f.turnTo - f.root.rotation.y;
		f.root.rotation.y += Math.atan2(sin(difference), cos(difference)) * Math.min(1, delta * 2.2);
	}
	if (!diving && !hopping) rest(f, f.to, 1);
	else {
		rest(f, f.perch, 1 - u);
		if (hopping) rest(f, f.to, u);
	}
	f.nodes.pose({
		breath: sin(time * 2.1 + f.phase), call, swell,
		perch: diving || hopping ? null : f.to,
		blink: Math.max(blink, Math.min(1, call * 1.5)),
		push: diving ? Math.min(1, u * 3) : arc * (1.13 - 0.49 * u),
		reach: Math.max(0, sin((u - 0.47) * PI / 0.53)),
	});
}
