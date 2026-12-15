// Ginger tabby. The drawing is in centimetres. Its paws rest at Y = 0 and its nose points along +Z.
const { TransformNode, Mesh, MeshBuilder, VertexData, VertexBuffer, Vector3, PBRMaterial, Color3 } = BABYLON;
export const TALL = 0.34;

const mix = (a, b, t) => a + (b - a) * t;
const clamp = value => Math.min(1, Math.max(0, value));
const smooth = value => {
	const t = clamp(value);
	return t * t * (3 - 2 * t);
};
const blend = (a, b, t) => a.map((value, i) => mix(value, b[i], t));
const vector = (x, y, z) => new Vector3(x, y, z);

export function materials(scene) {
	function paint(name, rgb, roughness = 0.89) {
		const mat = new PBRMaterial(name, scene);
		mat.albedoColor = new Color3(...rgb);
		mat.roughness = roughness;
		mat.metallic = 0;
		mat.specularIntensity = roughness > 0.6 ? 0.12 : 0.45;
		return mat;
	}
	const glint = paint("catWhite", [0.46, 0.46, 0.43], 0.26);
	glint.emissiveColor = new Color3(0.45, 0.48, 0.45);
	return {
		catGinger: paint("catGinger", [0.17, 0.165, 0.155]),
		catCream: paint("catCream", [0.185, 0.152, 0.112]),
		catPink: paint("catPink", [0.26, 0.066, 0.044], 0.55),
		catBlack: paint("catBlack", [0.002, 0.001, 0.001]),
		catGreen: paint("catGreen", [0.13, 0.19, 0.15], 0.27),
		catWhite: glint,
	};
}

const ginger = [0.85, 0.32, 0.079];
const stripe = [0.235, 0.054, 0.016];
const cream = [1, 0.845, 0.61];
const dark = [0.027, 0.012, 0.008];

function tabby(marking, bib = 0) {
	const fur = blend(ginger, stripe, clamp(marking));
	return blend(fur, cream, clamp(bib));
}

function joint(scene, parent, name, x = 0, y = 0, z = 0) {
	const node = new TransformNode(name, scene);
	node.parent = parent;
	node.position.set(x, y, z);
	return node;
}

function oval(parent, name, mat, xyz, radii, segments = 10) {
	const mesh = MeshBuilder.CreateSphere(name, {
		diameterX: 2 * radii[0], diameterY: 2 * radii[1], diameterZ: 2 * radii[2], segments,
	}, parent.getScene());
	mesh.parent = parent;
	mesh.position.set(...xyz);
	mesh.material = mat;
	return mesh;
}

// Coordinates, widths and the inclination of each section share one smooth curve.
function sample(rows, t) {
	const at = t * (rows.length - 1);
	const i = Math.min(rows.length - 2, Math.floor(at));
	const u = at - i;
	const before = rows[Math.max(0, i - 1)];
	const after = rows[Math.min(rows.length - 1, i + 2)];
	return rows[i].map((a, j) => {
		const b = rows[i + 1][j];
		const slopeA = (b - before[j]) * 0.5;
		const slopeB = (after[j] - a) * 0.5;
		return mix(a, b, smooth(u)) + u * (1 - u) * ((1 - u) * slopeA - u * slopeB);
	});
}

// A closed skin with oval sections. The rings keep their original colour when the animal moves.
function skin(parent, name, mat, rows, tint, count, sides, mobile = false, arch = 0) {
	const mesh = new Mesh(name, parent.getScene());
	mesh.material = mat;
	mesh.parent = parent;
	const data = new VertexData();
	const length = (count + 1) * sides;
	const coords = new Float32Array(length * 3);
	const normals = new Float32Array(length * 3);
	const triangles = [];
	const colors = [];
	const circle = Array.from({ length: sides }, ($_, j) => {
		const angle = 2 * Math.PI * j / sides;
		return [Math.sin(angle), Math.cos(angle)];
	});
	for (let i = 0; i <= count; i++) {
		const t = i / count;
		const section = sample(rows, t);
		circle.forEach(([sin, cos], j) => {
			const a = i * sides + j;
			const b = i * sides + (j + 1) % sides;
			if (i < count) triangles.push(a, b, a + sides, b, b + sides, a + sides);
			const color = tint(t, sin, cos, section);
			colors.push(...color, 1);
		});
	}

	function shape(controls, curved = false) {
		let axis = vector(1, 0, 0);
		const sections = Array.from({ length: count + 1 }, ($_, i) => sample(controls, i / count));
		sections.forEach(([x, y, z, radius, depth, angle = 0], i) => {
			let dorsal = vector(0, Math.sin(angle), -Math.cos(angle));
			if (curved) {
				// Carry the tail's section along the curve without a twist at its tip.
				const a = Vector3.FromArray(sections[Math.max(0, i - 1)]);
				const b = Vector3.FromArray(sections[Math.min(count, i + 1)]);
				const tangent = b.subtract(a).normalize();
				dorsal = Vector3.Cross(tangent, axis).normalize();
				axis = Vector3.Cross(dorsal, tangent).normalize();
			}
			let index = i * sides * 3;
			for (const [sin, cos] of circle) {
				coords[index++] = x + radius * sin * axis.x + depth * cos * dorsal.x;
				coords[index++] = y + radius * sin * axis.y + depth * cos * dorsal.y * (1 - arch * sin * sin);
				coords[index++] = z + radius * sin * axis.z + depth * cos * dorsal.z;
			}
		});
		VertexData.ComputeNormals(coords, triangles, normals);
	}
	shape(rows);
	Object.assign(data, { positions: coords, normals, colors, indices: triangles });
	data.applyToMesh(mesh, mobile);
	return {
		mesh,
		set(controls, curved = false) {
			shape(controls, curved);
			mesh.updateVerticesData(VertexBuffer.PositionKind, coords, true);
			mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
			// A deformed limb can cross the edge of the previous pose's bounding box.
			mesh.computeWorldMatrix(true);
		},
	};
}

function stroke(parent, name, mat, points, radius, taper = false) {
	const path = points.map($_ => vector(...$_));
	const mesh = MeshBuilder.CreateTube(name, {
		path, tessellation: 6, cap: Mesh.CAP_ALL,
		radiusFunction: i => radius * (taper ? 1 - 0.9 * i / (path.length - 1) : 1),
	}, parent.getScene());
	mesh.parent = parent;
	mesh.material = mat;
	return mesh;
}

function buildEar(head, side, mats) {
	const ear = joint(head.getScene(), head, "catEar" + side, side * 3.74, 2.6, -0.65);
	ear.rotation.y = side * 0.56;
	ear.rotation.z = -side * 0.045;
	const rows = [
		[0, -1.3, 0, 2.63, 1.38], [0, 0.2, 0, 2.49, 1.29],
		[side * 0.4, 2, -0.26, 1.89, 1.13], [side * 0.88, 4, -0.41, 1.05, 0.74],
		[side * 1.19, 5.48, -0.39, 0.4, 0.28], [side * 1.27, 5.81, -0.42, 0.03, 0.02],
	];
	skin(ear, "catPinna" + side, mats.catGinger, rows, (t, x, back) => {
		const lining = smooth((-back - 0.59) * 12) * smooth((t - 0.18) * 9) * smooth((0.84 - t) * 18);
		const rim = smooth((-back - 0.4) * 6) * smooth((0.9 - t) * 12);
		const pink = blend([0.31, 0.06, 0.042], [0.98, 0.38, 0.28], t);
		return blend(tabby(0.22 + t * 0.43, rim * 0.75), pink, lining);
	}, 24, 36);
	return ear;
}

function buildEye(head, side, mats) {
	const socket = joint(head.getScene(), head, "catEye" + side, side * 2.39, 0.18, 4.09);
	socket.rotation.y = side * 0.32;
	socket.rotation.z = side * 0.18;
	const eye = joint(head.getScene(), socket, "catOpenEye" + side);

	// Rings along the depth of the eye. Narrowing each corner makes the almond-shaped lid.
	const rings = [
		[0, 0, -0.32, 1.63, 1.15, 1.57], [0, 0, 0.18, 1.64, 1.23, 1.57],
		[0, 0, 0.3, 1.52, 1.11, 1.57], [0, 0, 0.51, 1.2, 0.98, 1.57],
		[0, 0, 0.68, 0.65, 0.68, 1.57], [0, 0, 0.74, 0.01, 0.01, 1.57],
	];
	skin(eye, "catIris" + side, mats.catGreen, rings, (t, sin, cos) => {
		const depth = clamp((t - 0.39) * 19);
		const light = 0.52 - 0.36 * cos + t * 0.22;
		const iris = blend([0.062, 0.29, 0.24], [0.76, 0.95, 0.46], clamp(light));
		return blend(dark, iris, depth);
	}, 24, 40, false, 0.29);
	oval(eye, "catPupil" + side, mats.catBlack, [-side * 0.09, 0.01, 0.58], [0.64, 0.98, 0.28]);
	oval(eye, "catGlint" + side, mats.catWhite, [-0.33, 0.45, 0.8], [0.21, 0.2, 0.09], 6);
	oval(eye, "catSpark" + side, mats.catWhite, [0.15, 0.28, 0.87], [0.065, 0.065, 0.04], 5);
	const lid = stroke(socket, "catLid" + side, mats.catBlack,
		[[-1.45, 0.18, 0.12], [-0.72, -0.12, 0.39], [0, -0.21, 0.48], [0.72, -0.12, 0.39], [1.45, 0.18, 0.12]], 0.083);
	return { eye, lid };
}

function buildFace(frame, mats) {
	const head = joint(frame.getScene(), frame, "catHead");
	const skull = [
		[0, -5, 1.6, 0.1, 0.1], [0, -4.72, 1.52, 2.4, 2.7], [0, -3.62, 0.16, 4.65, 4.22],
		[0, -2, -0.14, 5.95, 4.85], [0, -0.46, -0.31, 6.09, 5.18], [0, 1, -0.4, 5.88, 5.12],
		[0, 2.72, -0.71, 5.42, 5.05], [0, 4.32, -0.68, 4.1, 3.84], [0, 5.18, -0.64, 2.46, 2.26],
		[0, 5.5, -0.62, 0.05, 0.05],
	];
	skin(head, "catFace", mats.catGinger, skull, (t, sin, cos, row) => {
		const x = Math.abs(sin * row[3]);
		const y = row[1];
		const front = smooth((-cos - 0.26) * 2);
		const blaze = smooth((0.51 - y - x * 0.7) * 2) * front;
		const chin = smooth((-y - 3.1) * 1.5) * front;
		const brow = smooth((y - 1.48 - Math.sin(x * 1.7) * 0.56) * 2);
		const bars = smooth((Math.cos(x * 3.42 - y * 0.44) - 0.51) * 2.4);
		const cheek = smooth((x - 3.2) * 2) * smooth((-y + 0.25) * 3);
		const check = smooth((Math.cos(y * 4 - x * 1.15) - 0.53) * 4);
		return tabby(brow * bars * 0.86 + cheek * check * 0.82, Math.max(blaze, chin));
	}, 72, 124);

	oval(head, "catChin", mats.catCream, [0, -3.91, 4.06], [1.86, 1.02, 1.63]);
	oval(head, "catBridge", mats.catCream, [0, -1.35, 4.74], [1.16, 1.51, 1.24]);
	const eyes = [], ears = [];
	for (const side of [-1, 1]) {
		eyes.push(buildEye(head, side, mats));
		ears.push(buildEar(head, side, mats));
		oval(head, "catCheek", mats.catCream, [side * 1.28, -2.74, 4.6], [1.75, 1.24, 1.7]);
		stroke(head, "catMouth", mats.catBlack,
			[[0, -3.05, 5.98], [side * 0.46, -3.48, 5.89], [side * 1, -3.61, 5.8], [side * 1.6, -3.55, 5.68]], 0.067, true);
		for (let i = 0; i < 4; i++) {
			const y = -2.38 - 0.29 * i;
			const z = 6.18 - i * 0.086;
			oval(head, "catFollicle", mats.catBlack, [side * (1.65 + (i % 2) * 0.28), y, z], [0.07, 0.065, 0.055], 4);
			stroke(head, "catWhisker", mats.catCream, [
				[side * 1.7, y, z - 0.1], [side * 3.9, y + 0.26 - i * 0.1, z + 0.25],
				[side * 6, y + 0.46 - i * 0.22, z + 0.19], [side * (9.7 - i * 0.3), y + 0.4 - i * 0.61, z - 0.71],
			], 0.055, true);
		}
	}
	skin(head, "catNose", mats.catPink, [
		[0, -2.75, 6.06, 0.04, 0.05], [0, -2.39, 6.16, 0.56, 0.37],
		[0, -1.96, 6.12, 1.02, 0.5], [0, -1.7, 6.06, 0.91, 0.36], [0, -1.6, 6, 0.04, 0.04],
	], () => [1, 1, 1], 12, 18);
	stroke(head, "catMouth", mats.catBlack, [[0, -2.63, 6.18], [0, -3.08, 6.07]], 0.073);
	return { head, eyes, ears };
}

// Each section gives the centre, half width, half depth and angle of the spine
// from upright to horizontal. Keep the same sections as the animal changes posture.
const sleeping = [
	[0, 6.7, -16.1, 0.08, 0.08, 1.57], [0, 6.7, -14.5, 4.8, 4.7, 1.57],
	[0, 6.9, -10, 7.6, 6.8, 1.57], [0, 6.67, -4, 7.8, 6.64, 1.57],
	[0, 6.52, 1, 7.3, 6.39, 1.57], [0, 6.4, 6, 6.3, 6.3, 1.57],
	[0, 6.7, 9, 5.9, 5.9, 1.48], [0, 7.25, 12, 4.66, 4.8, 1.31],
	[0, 7.4, 14, 2.2, 3, 1.2], [0, 7.4, 14.6, 0.1, 0.1, 1.2],
];
const seated = [
	[0, 0.1, -5, 0.1, 0.1, 0], [0, 1.1, -5, 5.3, 7.1, 0],
	[0, 5.5, -4, 7.3, 9.25, 0.08], [0, 9.8, -2.7, 6.95, 9.03, 0.32],
	[0, 13.95, 0.5, 6.42, 8.02, 0.47], [0, 17.1, 3.4, 6.4, 7.1, 0.54],
	[0, 20.05, 6.02, 5.65, 5.59, 0.55], [0, 22.76, 7.3, 4.92, 4.92, 0.36],
	[0, 25.26, 8.54, 3.55, 3.67, 0.1], [0, 26.24, 8.55, 0.1, 0.1, 0],
];
const standing = [
	[0, 16.9, -17.01, 0.1, 0.1, 1.57], [0, 17.35, -15.44, 4.58, 4.82, 1.57],
	[0, 17.25, -10, 6.18, 6.57, 1.57], [0, 16.9, -5, 5.67, 6.49, 1.57],
	[0, 16.67, 1, 5.49, 6.17, 1.57], [0, 16.13, 6.82, 6.13, 6.85, 1.43],
	[0, 17.12, 10.9, 5.93, 6.55, 1.1], [0, 19.3, 13.98, 4.68, 5.31, 0.94],
	[0, 21.1, 16.25, 3, 3.6, 0.7], [0, 22.2, 17.24, 0.1, 0.1, 0.5],
];

function coat(t, x, back) {
	// The saddle darkens along the spine. Bars run partway down each flank.
	const bib = smooth((-back - 0.42) * 3.1) * smooth((t - 0.32) * 6);
	const marks = Math.cos(59 * t + 1.57 * x * x + 0.48 * Math.sin(15 * t + x * 4));
	const bars = smooth((marks - 0.55) * 3) * smooth((back + 0.28) * 3);
	const saddle = smooth((back - 0.83) * 6) * 0.3;
	return tabby(bars * 0.83 + saddle, bib);
}

// At rest the tail curls round one haunch. On a walk its weight follows the hips.
const tailRest = [
	[0, 6.4, -11], [1, 4.45, -15.5], [6.31, 2.4, -16], [10.1, 1.84, -12.1],
	[11.7, 1.72, -7.2], [11.5, 1.61, -1.45], [10, 1.45, 4.6], [7.1, 1.3, 8.14],
	[5.93, 1.08, 8.87], [5.27, 1.06, 9.21],
];
const tailUp = [
	[0, 18.4, -14], [0, 18.23, -19], [0, 21.21, -23.4], [0, 25.1, -26.3],
	[0, 30.42, -27.7], [0, 35.53, -28.28], [0, 39.28, -27.42], [0, 41.2, -24.9],
	[0, 41.7, -23.54], [0, 41.73, -22.75],
];

function tailShape(time, live, stride) {
	return tailRest.map((start, i) => {
		const [x, y, z] = blend(start, tailUp[i], stride);
		const t = i / (tailRest.length - 1);
		const wag = Math.sin(time * 2.2 - t * 1.86) * t * t;
		const radius = (1.92 - t * 0.81) * (1 - smooth((t - 0.79) / 0.22));
		return [x + wag * stride * 5.4, y + Math.abs(wag) * live * 0.95, z + wag * live, radius, radius];
	});
}

function buildLeg(frame, front, side, mats) {
	const suffix = side < 0 ? "L" : "R";
	const name = (front ? "catPaw" : "catHindPaw") + suffix;
	const paw = joint(frame.getScene(), frame, name);
	oval(paw, name + "Foot", mats.catCream, [0, 1.44, 0.18], [1.93, 1.42, 2.65]);
	for (let i = -1; i <= 1; i++) {
		oval(paw, name + "Toe", mats.catCream, [i * 1.07, 0.98, 2.03 - Math.abs(i) * 0.35], [0.87, 0.97, 1.15], 6);
	}
	const leg = joint(frame.getScene(), frame, (front ? "catFront" : "catHind") + suffix);
	const tint = (t, x, back) => {
		const sock = smooth((0.3 - t + 0.036 * x) * 22);
		const bands = smooth((Math.sin(39 * t + back) - 0.42) * 3);
		return tabby(bands * 0.66, sock);
	};
	const rows = legShape(front, side, 1, 0, 0, 0, 0);
	const limb = skin(leg, "catLeg", mats.catGinger, rows, tint, 32, 18, true);
	return { leg, limb, paw, front, side };
}

function legShape(front, side, live, stride, reach, lift, bob) {
	const x = side * (front ? 3.04 : mix(5.69, 3.08, stride));
	const at = (y, z, width, depth, inset = 0) => [x - side * inset, y, z, width, depth];
	const foot = front ? mix(14.3, 8.65, live) : mix(1.7, -0.46, live);
	const step = (front ? 9.69 : -9.88) + reach;
	const z = mix(foot, step, stride);

	if (front) {
		const elbow = mix(mix(4.7, 6.61, live), 7.05 + reach * 0.67, stride);
		const shoulder = mix(mix(4.68, 6.14, live), 9.1 + reach * 0.19, stride);
		const high = mix(mix(7.32, 17.32, live), 17.85 + bob, stride);
		return [
			at(1.35 + lift, z, 1.46, 1.78),
			at(2.48 + lift, z - 1.1, 1.67, 1.96),
			at(mix(2.42, 5.06, live) + lift, z - mix(5.32, 1.28, live), 1.77, 1.89),
			at(mix(2.78, 9.64, live) + lift * 0.6, elbow, 2.11, 2.61),
			at(high * 0.84, shoulder - 0.08, 2.53, 3.48, 0.17),
			at(high, shoulder, 2.68, 3.77, 0.62),
			at(high + 3.14, shoulder, 1.74, 2.28, 1.2),
			at(high + 4.64, shoulder, 0.11, 0.21, 1.56),
		];
	}
	const hock = mix(-5.72, -13.2 + reach * 0.91, stride);
	const knee = mix(-3.87, -7.65 + reach * 0.49, stride);
	const hip = mix(-4.75, -10.6 + reach * 0.14, stride);
	const high = mix(mix(6.9, 8.86, live), 17.7 + bob, stride);
	return [
		at(1.31 + lift, z, 1.6, 1.84),
		at(2.18 + lift, (z + hock) / 2, 1.95, mix(4.21, 2.18, stride)),
		at(mix(2.93, 6.34, stride) + lift, hock, 2.21, mix(4.06, 2.21, stride)),
		at(high * 0.51 + lift * 0.67, mix(hock, knee, 0.53), 2.92, mix(5.48, 3.44, stride)),
		at(high * 0.73 + lift * 0.52, mix(knee, hip, 0.14), 3.45, mix(6.02, 4.67, stride)),
		at(high, hip, 3.49, mix(5.87, 5.43, stride), 0.42 * stride),
		at(high + 3.12, hip, 2.61, 4.26, 0.66),
		at(high + 5.64, hip, 0.12, 0.21, 1.88),
	];
}

export function build(scene, mats, { parent = null } = {}) {
	const root = joint(scene, parent, "cat");
	const frame = joint(scene, root, "catFrame");
	frame.scaling.setAll(0.01);

	const torso = joint(scene, frame, "catTorso");
	const body = skin(torso, "catBody", mats.catGinger, seated, coat, 72, 36, true);
	const face = buildFace(frame, mats);
	const tailNode = joint(scene, frame, "catTail");
	const tail = skin(tailNode, "catBrush", mats.catGinger, tailShape(0, 1, 0), t => {
		const ring = smooth((Math.cos(49 * t) - 0.19) * 3);
		return tabby(0.13 + 0.89 * ring, smooth((t - 0.78) * 27));
	}, 64, 14, true);

	const legs = {};
	const limbs = [];
	for (const side of [-1, 1]) {
		const suffix = side < 0 ? "L" : "R";
		const front = buildLeg(frame, true, side, mats);
		const hind = buildLeg(frame, false, side, mats);
		legs["front" + suffix] = front.leg;
		legs["hind" + suffix] = hind.leg;
		limbs.push(front, hind);
	}
	return { root, frame, torso, body, tail, legs, limbs, ...face };
}

export function pose(nodes, { time = 0, awake = 1, walk = 0, gait = 0, shut = 0, look = 0, turn = 0, speed = 0 } = {}) {
	const live = smooth(awake);
	const stride = smooth(walk) * live;
	const breath = Math.sin(time * (1.52 + live * 0.78)) * 0.18;
	const bob = Math.cos(gait * 2) * 0.48 * stride;
	// In a nap, a shift of the chest is enough to breathe. Leave the limb and spine
	// buffers alone until the pose actually changes.
	const moving = stride > 0 || live !== nodes.live || stride !== nodes.stride;
	nodes.torso.scaling.y = 1 + breath * 0.005;
	if (moving) {
		const body = seated.map((sitting, i) => {
			const row = blend(blend(sleeping[i], sitting, live), standing[i], stride);
			row[1] += bob;
			return row;
		});
		nodes.body.set(body);
		nodes.live = live;
		nodes.stride = stride;
	}
	if (moving || live > 0) nodes.tail.set(tailShape(time, live, stride), true);
	const head = nodes.head;
	head.position.set(0, mix(7.42, 25.56, live) - stride * 4.28 + bob * 0.53 + breath, mix(14.57, 9.64, live) + stride * 8.42);
	head.rotation.x = 0.21 * (1 - live) - look * live + 0.032 * Math.sin(time * 1.92);
	head.rotation.y = -0.29 * (1 - live) + live * (turn + 0.11 * Math.sin(time * 0.66));
	head.rotation.z = 0.077 * Math.sin(time * 0.72) * live;
	const twitch = Math.sin(Math.PI * clamp(((time % 5.6) - 2.12) / 0.32));
	nodes.ears[0].rotation.x = twitch * 0.31;
	nodes.ears[1].rotation.y = 0.56 + (1 - live) * 0.28;

	const open = smooth((awake - 0.09) / 0.36) * (1 - shut);
	for (const { eye, lid } of nodes.eyes) {
		eye.scaling.y = Math.max(0.02, open);
		eye.setEnabled(open > 0.08);
		lid.setEnabled(open <= 0.08);
	}

	if (!moving) return;
	const trot = smooth((speed - 0.82) / 0.6);
	for (const { limb, paw, front, side } of nodes.limbs) {
		const phase = gait + (side < 0 ? 0 : Math.PI) + (front ? 0 : mix(2.1, Math.PI, trot));
		// The planted paw travels back at nearly constant speed.
		const reach = Math.asin(0.96 * Math.sin(phase)) / 1.287 * (7.24 + trot * 2.15);
		const lift = Math.max(0, Math.cos(phase)) * stride * (3.05 + trot);
		const rows = legShape(front, side, live, stride, reach, lift, bob);
		const [x, , z] = rows[0];
		paw.position.set(x, lift, z);
		paw.rotation.x = lift * Math.sin(phase) * -0.054;
		limb.set(rows);
	}
}
