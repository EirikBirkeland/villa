// Gerrid, facing +Z. All measurements below are in millimetres.
import { LIGHT_SLOTS } from "./materials.js";

const { Color3, Mesh, PBRMaterial, TransformNode, Vector3, VertexData } = BABYLON;
const ink = [0.009, 0.008, 0.009];
const slate = [0.014, 0.021, 0.025];
const bronze = [0.048, 0.028, 0.013];
const honey = [0.23, 0.112, 0.036];
const straw = [0.8, 0.59, 0.28];

// A strip of rings for each contour, joined into one mesh per moving part.
function part(scene, parent, name, material) {
	const data = new VertexData();
	data.positions = [];
	data.indices = [];
	data.colors = [];

	function strip(rows, sides, point) {
		const start = data.positions.length / 3;
		for (let row = 0; row < rows; row++) {
			for (let column = 0; column < sides; column++) {
				const [x, y, z, colour, opacity = 1] = point(row, column * Math.PI * 2 / sides);
				data.positions.push(x, y, z);
				data.colors.push(...colour, opacity);
				if (row === 0) continue;
				const a = start + (row - 1) * sides + column;
				const b = start + (row - 1) * sides + (column + 1) % sides;
				data.indices.push(a, a + sides, b, b, a + sides, b + sides);
			}
		}
	}

	// [x, y, z, half width, colour, half height]. Carry the first ring's
	// axes down the curve so the knee and the finer joints don't twist.
	function tube(path, sides = 9) {
		let up = Vector3.Up();
		const rings = path.map(([x, y, z, width, colour, height = width], index) => {
			const before = path[Math.max(0, index - 1)];
			const after = path[Math.min(index + 1, path.length - 1)];
			const tangent = new Vector3(after[0] - before[0], after[1] - before[1], after[2] - before[2]).normalize();
			const across = Vector3.Cross(up, tangent).normalize();
			up = Vector3.Cross(tangent, across);
			return { x, y, z, across: across.scale(width), rise: up.scale(height), colour };
		});
		strip(rings.length, sides, (index, angle) => {
			const { x, y, z, across, rise, colour } = rings[index];
			const side = Math.cos(angle);
			const top = Math.sin(angle);
			return [
				x + side * across.x + top * rise.x,
				y + side * across.y + top * rise.y,
				z + side * across.z + top * rise.z,
				colour,
			];
		});
	}

	function mesh(water = false) {
		const result = new Mesh("strider" + name, scene);
		data.normals = [];
		VertexData.ComputeNormals(data.positions, data.indices, data.normals);
		data.applyToMesh(result);
		result.parent = parent;
		result.material = material;
		result.hasVertexAlpha = water;
		if (water) result.alphaIndex = 1;
		result.isPickable = false;
		return result;
	}
	return { tube, strip, mesh };
}

function carapace(scene, parent, shell, glass) {
	const body = part(scene, parent, "Body", shell);
	const eyes = part(scene, parent, "Eyes", glass);

	// Overlapping plates, narrower towards the slightly raised tail.
	const tail = [
		[-14.6, 5.3, 0.16], [-13.3, 5.1, 0.93], [-11.8, 4.9, 1.34], [-10, 4.8, 1.62],
		[-8.2, 4.8, 1.79], [-6.4, 4.85, 1.91], [-4.6, 4.95, 1.99], [-2.7, 5, 2.05],
	];
	const plates = [];
	tail.forEach(([z, y, radius], index) => {
		if (index) plates.push([0, y, z - 0.16, radius * 0.97, slate, radius * 0.66]);
		plates.push([0, y, z, radius * 0.96, bronze, radius * 0.61]);
		plates.push([0, y, z + 0.18, radius, ink, radius * 0.65]);
	});
	body.tube(plates, 20);
	body.tube([
		[0, 5, -3.7, 1.4, ink, 0.93], [0, 5, -3.1, 2.13, slate, 1.46], [0, 5.1, -1.5, 2.48, slate, 1.75],
		[0, 5.24, 2.7, 2.52, ink, 1.9], [0, 5.28, 4.9, 2.13, bronze, 1.69], [0, 5.27, 5.1, 2.05, ink, 1.64],
		[0, 5.3, 5.26, 2.21, bronze, 1.82], [0, 5.32, 6.4, 2.28, slate, 1.78],
		[0, 5.33, 8, 1.89, ink, 1.49], [0, 5.33, 8.7, 1.43, ink, 1.1],
	], 24);
	body.tube([
		[0, 5.26, 8.15, 1.25, bronze], [0, 5.38, 9.52, 1.9, ink, 1.56],
		[0, 5.37, 10.74, 1.81, slate, 1.55], [0, 5.25, 11.94, 1.08, bronze],
		[0, 5.16, 12.41, 0.68, ink], [0, 5.14, 12.6, 0, ink],
	], 20);
	body.tube([[0, 4.9, 12, 0.52, bronze], [0, 3.45, 11.45, 0.39, honey], [0, 3.06, 8.7, 0.24, bronze], [0, 3.43, 6, 0, ink]]);
	for (const side of [-1, 1]) {
		const edge = tail.map(([z, y, radius]) => [side * radius * 0.81, y + radius * 0.36, z, 0.108, honey]);
		body.tube(edge);
		// Paired pale marks on the outer edge of each abdominal plate.
		for (const [z, y, radius] of tail.slice(2)) {
			const x = side * radius * 0.93;
			body.tube([
				[x, y + radius * 0.24, z - 0.7, 0, honey],
				[x, y + radius * 0.23, z - 0.47, 0.107, straw],
				[x, y + radius * 0.21, z - 0.13, 0.023, honey],
			], 6);
		}
		body.tube([
			[side * 1.52, 5.75, -3.4, 0, honey], [side * 1.99, 5.85, -2.62, 0.2, straw],
			[side * 2.17, 6.03, -1.34, 0.34, straw], [side * 2.18, 6.24, 2.56, 0.28, straw],
			[side * 1.75, 6.21, 4.9, 0.22, honey], [side * 1.86, 6.31, 5.53, 0.25, straw],
			[side * 1.79, 6.41, 6.65, 0.22, straw], [side * 1.5, 6.23, 8.16, 0.05, honey],
		], 12);
		body.tube([
			[side * 0.76, 6.47, 8.94, 0, bronze], [side * 0.69, 6.77, 9.71, 0.17, honey],
			[side * 0.59, 6.8, 10.54, 0.12, straw], [side * 0.47, 6.64, 11.06, 0, honey],
		]);
		// Warm sockets and a pair of highly reflective compound eyes.
		body.tube([[side * 1.75, 5.55, 8.55, 0, bronze], [side * 1.9, 5.57, 9.48, 1.01, honey],
			[side * 1.88, 5.54, 10.55, 1.04, bronze], [side * 1.74, 5.47, 11.58, 0, honey]], 14);
		const eye = [];
		for (let ring = 0; ring <= 12; ring++) {
			const angle = Math.PI * ring / 12;
			eye.push([side * 2.15, 5.74, 10.1 - Math.cos(angle) * 1.55, Math.sin(angle) * 1.07, ink, Math.sin(angle) * 1.2]);
		}
		eyes.tube(eye, 18);
	}
	const trunk = body.mesh();
	eyes.mesh().parent = trunk;
	return trunk;
}

function antenna(scene, body, shell, side) {
	const feeler = part(scene, body, "Antenna", shell);
	feeler.tube([
		[0, 0, 0, 0.3, honey], [side * 0.45, 0.22, 0.8, 0.21, honey],
		[side * 1.76, 0.56, 3.48, 0.15, ink], [side * 2, 0.56, 4, 0.19, bronze],
		[side * 2.12, 0.51, 4.22, 0.13, honey], [side * 3.83, 0.04, 6.73, 0.12, ink],
		[side * 4, -0.08, 7, 0.15, bronze], [side * 6.4, -1.42, 9.3, 0.11, ink],
		[side * 8, -2.32, 10.31, 0.07, ink], [side * 8.39, -2.51, 10.52, 0, ink],
	]);
	const joint = feeler.mesh();
	joint.position.set(side * 0.9, 5.28, 11.77);
	return joint;
}

// A pressed-in oval of darker water, a bright crescent on its raised rim.
// The very centre stays just above the pond so the foot can touch it.
function dimple(scene, parent, water, width, depth, shadow = false) {
	const impression = part(scene, parent, "Dimple", water);
	const profile = shadow ? [[0, 0.035, ink, 1], [1, 0.05, ink, 0]] : [
		[0, 0.035, ink, 0.55], [0.36, 0.055, ink, 0.52], [0.54, 0.12, slate, 0.38],
		[0.74, 0.24, [0.61, 0.81, 0.79], 0.53], [0.89, 0.21, [0.37, 0.54, 0.51], 0.22], [1, 0.06, slate, 0],
	];
	impression.strip(profile.length, 30, (row, angle) => {
		const [r, y, colour, opacity] = profile[row];
		const gleam = row < 3 ? 1 : (0.64 + 0.36 * Math.sin(angle + 0.66)) ** 2;
		const bend = 1 - 0.08 * Math.cos(angle * 3 + 0.2);
		return [width * r * Math.cos(angle), y, depth * r * Math.sin(angle) * bend, colour, opacity * gleam];
	});
	return impression.mesh(true);
}

// A pair of low curling ripples drawn from the pressure point of a moving
// foot. They stay level as the oars lift clear on the return stroke.
function wake(scene, parent, water, footSide) {
	const waves = part(scene, parent, "Wake", water);
	for (const side of [-1, 1]) {
		waves.strip(15, 6, (row, angle) => {
			const t = row / 14;
			const cross = Math.cos(angle);
			const x = side * (0.9 + 10 * t ** 1.62 + cross * (0.72 + 1.83 * t));
			const outside = side === footSide;
			const z = -t * (outside ? 31 : 21);
			const above = Math.sin(angle);
			const alpha = Math.sin(t * Math.PI) ** 0.73 * (1 - 0.86 * t);
			const glint = above > 0.4 && cross > 0;
			return [x, 0.1 + 0.08 * above, z, glint ? [0.67, 0.79, 0.76] : slate, alpha * (outside ? 1 : 0.38) * (1 - Math.abs(cross) ** 3)];
		});
	}
	return waves.mesh(true);
}

// Outward along the leg, height above the pond, bend, radius, colour.
// The long middle pair rows. The rear pair trails on the water for balance,
// and the short, stout front pair folds underneath the head.
const limbs = [
	{
		shoulder: [1.77, 4.59, 6.39], angle: 1.03, pressure: 12, width: 3.8, depth: 2.6,
		path: [
			[0, 4.59, 0, 0.75, honey], [1.45, 4.18, 0, 0.6, bronze], [1.84, 4.22, 0, 0.74, honey],
			[4.74, 4.52, -0.27, 0.69, bronze], [7.35, 4.22, -1.2, 0.43, ink],
			[7.84, 3.94, -1.32, 0.47, honey], [8.24, 3.44, -1.28, 0.35, bronze],
			[10.58, 0.75, -0.17, 0.29, ink], [11.14, 0.28, 0, 0.27, bronze],
			[12.7, 0.19, 0, 0.17, ink], [13.45, 0.36, -0.37, 0, ink],
		],
	},
	{
		shoulder: [2.02, 4.68, 1.43], angle: 0.18, pressure: 39, width: 9.7, depth: 4.63,
		path: [
			[0, 4.68, 0, 0.84, honey], [1.69, 4.91, 0, 0.61, bronze], [2.27, 5.14, 0, 0.58, honey],
			[6, 6.64, 0.38, 0.53, bronze], [16.4, 9.23, 1.05, 0.39, ink],
			[18.9, 9.58, 0.93, 0.36, bronze], [19.22, 9.61, 0.83, 0.47, honey],
			[19.71, 9.42, 0.75, 0.43, bronze], [20.22, 9.09, 0.69, 0.35, ink],
			[32.06, 1.78, 0.42, 0.27, ink], [34.7, 0.42, 0.3, 0.31, bronze],
			[35.5, 0.25, 0.21, 0.28, ink], [40.86, 0.2, -0.1, 0.21, ink],
			[44.2, 0.34, -0.64, 0.11, bronze], [45.44, 0.51, -0.93, 0, ink],
		],
	},
	{
		shoulder: [1.78, 4.63, -2.1], angle: -1.16, pressure: 36, width: 9.2, depth: 3.92,
		path: [
			[0, 4.63, 0, 0.77, honey], [1.84, 4.78, 0, 0.64, bronze], [2.52, 5.1, 0, 0.51, honey],
			[7.43, 6.67, 0.39, 0.43, bronze], [15.21, 8.21, 0.45, 0.32, ink],
			[16.19, 8.3, 0.42, 0.43, honey], [16.73, 8.09, 0.39, 0.36, bronze],
			[17.39, 7.71, 0.37, 0.31, ink], [29.7, 1.43, 0.23, 0.24, ink],
			[31.75, 0.34, 0.19, 0.27, bronze], [32.57, 0.23, 0.09, 0.23, ink],
			[38.84, 0.2, -0.1, 0.19, ink], [42.16, 0.33, -0.41, 0.13, bronze],
			[43.4, 0.54, -0.65, 0, ink],
		],
	},
];

function leg(scene, parent, shell, water, side, limb) {
	const { shoulder, pressure, path, width, depth } = limb;
	const [x, y, z] = shoulder;
	const shape = part(scene, parent, "Leg", shell);
	const long = pressure > 20;
	const thickness = long ? 1.24 : 1.08;
	shape.tube(path.map(([distance, height, bend, radius, colour]) => [
		distance * side, height - y, bend, radius * thickness, colour,
	]), 12);
	// Fine hairs trail from each oar. One tawny edge catches light down
	// the shin so a moving leg is still visible against the dark water.
	const shin = path.slice(-8, -3);
	shape.tube(shin.map(([distance, height, bend, radius], index) => [
		side * distance, height - y + 1.09 * radius, bend + 0.14 * radius,
		index === 0 || index === shin.length - 1 ? 0 : 0.155, [0.39, 0.22, 0.08],
	]), 6);
	const start = path[path.length - 4];
	const end = path[path.length - 3];
	const count = long ? 15 : 5;
	for (let hair = 0; hair < count; hair++) {
		const t = hair / count;
		const x = side * (start[0] + (end[0] - start[0]) * t);
		const z = start[2] + (end[2] - start[2]) * t;
		const fringe = (long ? 0.9 : 0.53) * (1 + Math.sin(hair * 7.8) * 0.14 - t * 0.2);
		shape.tube([[x, 0.24 - y, z, 0.053, bronze], [x + side * fringe * 0.68, 0.19 - y, z - fringe, 0, ink]], 5);
	}
	const joint = shape.mesh();
	joint.position.set(x * side, y, z);
	const mark = dimple(scene, parent, water, width, depth);
	const trail = long ? wake(scene, parent, water, side) : null;

	return (sweep, lift, glide, push) => {
		const angle = limb.angle + sweep;
		joint.rotation.y = -side * angle;
		joint.rotation.z = side * lift;
		mark.rotation.y = joint.rotation.y;
		mark.position.set(side * (x + pressure * Math.cos(angle)), 0, z + pressure * Math.sin(angle));
		const touch = Math.max(0, 1 - lift * pressure / 0.85);
		mark.visibility = touch;
		mark.scaling.set(1 + 0.2 * push, 1, 1 + 0.45 * push);
		if (!trail) return;
		trail.position.copyFrom(mark.position);
		trail.scaling.set(0.52 + 0.48 * glide, 1, 0.21 + 0.79 * glide);
		trail.visibility = touch * (0.29 * glide + 0.09 * push);
		trail.isVisible = trail.visibility > 0.01;
	};
}

function ease(value) {
	const t = Math.min(1, Math.max(value, 0));
	return t * t * (3 - 2 * t);
}

export function makeStrider(scene) {
	const root = new TransformNode("strider", scene);
	const insect = new TransformNode("striderMillimetres", scene);
	insect.parent = root;
	// A slight allowance for the fine legs disappearing between pixels
	// from the bank. The body comes to just under three centimetres.
	insect.scaling.setAll(0.0011);

	const shell = new PBRMaterial("striderShell", scene);
	shell.albedoColor = new Color3(0.39, 0.39, 0.39);
	shell.metallic = 0;
	shell.specularIntensity = 0.095;
	shell.environmentIntensity = 0.55;
	shell.roughness = 0.54;
	shell.maxSimultaneousLights = LIGHT_SLOTS;
	const glass = shell.clone("striderEyes");
	glass.roughness = 0.18;
	glass.specularIntensity = 0.42;
	const water = shell.clone("striderSurface");
	water.albedoColor = new Color3(0.23, 0.26, 0.25);
	water.specularIntensity = 0.015;
	water.useSpecularOverAlpha = false;
	water.useRadianceOverAlpha = false;
	water.roughness = 0.28;
	water.backFaceCulling = false;
	water.twoSidedLighting = true;
	water.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;

	const body = carapace(scene, insect, shell, glass);
	const shadow = dimple(scene, insect, water, 4.6, 14.2, true);
	shadow.visibility = 0.59;
	const sides = [-1, 1].map(side => ({
		side,
		feeler: antenna(scene, body, shell, side),
		legs: limbs.map(limb => leg(scene, insect, shell, water, side, limb)),
	}));

	function pose({ stroke, speed, time }) {
		const catchUp = ease(stroke / 0.15);
		const drive = ease((stroke - 0.15) / 0.36);
		const recovery = ease((stroke - 0.51) / 0.49);
		const push = 4 * drive * (1 - drive);
		const lift = 4 * recovery * (1 - recovery);
		const glide = Math.min(1, speed / 0.48);
		const sweep = 0.21 * catchUp - 1.04 * drive + 0.83 * recovery;
		body.rotation.x = -0.028 * push + 0.009 * lift;
		body.position.y = 0.17 * push - 0.12 * lift;
		for (const { side, feeler, legs } of sides) {
			const quiver = Math.sin(time * 4.8 + side) * 0.5 + Math.sin(time * 8.7 + side * 2) * 0.15;
			feeler.rotation.y = side * (0.075 * quiver + 0.06 * glide);
			feeler.rotation.x = 0.11 * quiver - 0.04 * push;
			const [front, middle, rear] = legs;
			front(0.08 * push, 0, glide, 0);
			middle(sweep, 0.092 * lift, glide, push);
			rear(-0.14 * glide - 0.035 * push, 0, glide, 0);
		}
	}

	pose({ stroke: 1, speed: 0, time: 0 });
	return { root, pose };
}
