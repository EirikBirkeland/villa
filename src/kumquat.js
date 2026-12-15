// A compact citrus tree trained over the mouth of a ginger jar.
import { Plant, stem } from "./plant-geometry.js";
import { randomGenerator } from "./noise.js";

const { Vector3 } = BABYLON;
const turn = Math.PI * 2;
const bark = [0.33, 0.20, 0.104];
const twig = [0.144, 0.175, 0.042];
const green = [0.115, 0.245, 0.033];

function offset(base, angle, length, rise) {
	return new Vector3(base.x + Math.cos(angle) * length, base.y + rise, base.z + Math.sin(angle) * length);
}

// The central vein runs the length of the blade. Twist it about this line
// as it grows out from the twig. New growth is paler and points up.
function leaf(tree, node, angle, young) {
	const { rand } = tree;
	const rise = rand() * 0.91 + (young ? 0.34 : -0.29);
	const length = (young ? 0.044 : 0.061) + rand() * 0.036;
	tree.blades.push({
		node, angle, length, rise,
		halfWidth: length * (0.166 + rand() * 0.069),
		fold: rand() * 0.33 + 0.28,
		roll: (rand() - 0.5) * 1.89,
		bend: 0.14 + rand() * 0.39,
		tint: young ? [0.176, 0.364, 0.036] : [0.038 + rand() * 0.047, 0.157 + rand() * 0.161, 0.028],
	});
}

// Open the leaves after all the fruit is in place. Turn the blade on its
// stalk if it would grow through the skin of a neighbouring kumquat.
function openLeaf(tree, blade) {
	const { node, angle, rise, length, halfWidth, fold, roll, bend, tint } = blade;
	const nearby = tree.centres.filter(p => Vector3.DistanceSquared(node, p) < 0.032);
	const light = Math.min(1.18, 0.24 + node.y * 0.89 + Math.hypot(node.x, node.z) * 0.98);
	for (const shift of [0, 0.55, -0.55, 1.25, -1.25, Math.PI]) {
		const yaw = angle + shift;
		const base = offset(node, yaw, 0.008, rise * 0.008);
		const rows = [];
		for (let row = 0; row <= 8; row++) {
			const t = row / 8;
			const centre = offset(base, yaw, t * length, length * t * (rise - bend * t));
			const width = halfWidth * (0.01 + Math.pow(Math.sin(Math.PI * t), 0.81));
			if (nearby.some(p => Vector3.DistanceSquared(p, centre) < (0.025 + width) ** 2)) break;
			rows.push({ centre, width, t });
		}
		if (rows.length < 9) continue;
		stem(tree.wood, [[node, 0.0012], [base, 0.00085]], green, 4);
		for (const { centre, width, t } of rows) {
			const twist = roll * (0.32 + t);
			for (const side of [-1, -0.44, 0, 0.44, 1]) {
				const curl = width * (side * Math.sin(twist) + fold * (Math.abs(side) - 1.28 * side * side));
				const point = offset(centre, yaw + Math.PI / 2, side * width * Math.cos(twist), curl);
				tree.leaves.point(point, tint, light * (0.63 + 0.51 * t), t, (side + 1) / 2);
			}
			if (t > 0) tree.leaves.join(5);
		}
		return;
	}
}

// The stalk ends in a star of five sepals. The fruit grows down from the
// very same point. Both poles turn back in slightly around their scars.
function kumquat(tree, node, angle, spread) {
	const { wood, fruit, rand } = tree;
	const elbow = offset(node, angle, spread * 0.56, -0.009);
	const bend = offset(node, angle, spread * 0.9, -0.019);
	const cap = offset(node, angle, spread, -0.03 - rand() * 0.014);
	const axis = offset(Vector3.Zero(), angle, rand() * 0.24, -1).normalize();
	const right = Vector3.Cross(axis, Vector3.Forward()).normalize();
	const front = Vector3.Cross(axis, right);
	const radius = 0.0151 + rand() * 0.0042;
	const height = radius * (2.29 + 0.39 * rand());
	const centre = t => cap.add(axis.scale(height * t));
	tree.centres.push(centre(0.5));
	const ripe = rand();
	const tint = ripe < 0.12 ? [0.38, 0.48, 0.026] : [1.08, 0.165 + 0.235 * ripe, 0.009];
	stem(wood, [[node, 0.00185], [elbow, 0.00166], [bend, 0.00153], [cap, 0.00181], [centre(0.034), 0.0042]], green);
	for (let lobe = 0; lobe < 5; lobe++) {
		const a = angle + lobe * turn / 5;
		const base = wood.positions.length / 3;
		wood.point(centre(-0.026), green, 0.56);
		for (const side of [-1, 0, 1]) {
			const reach = radius * (side ? 0.249 : 0.52);
			const end = centre(side ? -0.038 : 0.013);
			const point = end.add(right.scale(Math.cos(a + side * 0.66) * reach)).add(front.scale(Math.sin(a + side * 0.66) * reach));
			wood.point(point, green, side ? 0.84 : 1.1);
		}
		wood.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
	}
	const profile = [
		[0, 0.005], [-0.01, 0.2], [0.013, 0.386], [0.064, 0.586],
		[0.16, 0.802], [0.29, 0.945], [0.46, 1], [0.64, 0.987],
		[0.785, 0.893], [0.89, 0.742], [0.96, 0.527], [0.998, 0.27],
		[1.004, 0.082], [0.988, 0.012],
	];
	const sides = 20;
	profile.forEach(([t, width], row) => {
		const light = 0.49 + 0.55 * Math.sin(Math.PI * t) + 0.15 * t;
		const pigment = row >= profile.length - 2 ? [0.21, 0.071, 0.018] : tint;
		for (let side = 0; side <= sides; side++) {
			const a = side * turn / sides;
			const r = radius * width * (1 + 0.012 * Math.sin(5 * a + angle + t));
			const point = centre(t).add(right.scale(Math.cos(a) * r)).add(front.scale(Math.sin(a) * r));
			fruit.point(point, pigment, light, 2 * side / sides + angle, row / (profile.length - 1));
		}
		if (row) fruit.join(sides + 1);
	});
}

// One flush of alternating leaves and, on the older shoots, one or two fruit.
function spray(tree, start, angle, length, rise, count) {
	const { wood, rand } = tree;
	const points = [start];
	const curve = (rand() - 0.5) * 0.48;
	for (let joint = 1; joint <= 6; joint++) {
		const t = joint / 6;
		points.push(offset(start, angle + t * curve, t * length, t * rise + 0.022 * Math.sin(Math.PI * t)));
	}
	stem(wood, points.map((p, index) => [p, 0.0034 - 0.00041 * index]), twig);
	const side = rand() > 0.5 ? 1 : -1;
	points.slice(1).forEach((node, index) => {
		const yaw = side * (index % 2 ? 1 : -1) * (1.54 - 0.16 * index);
		leaf(tree, node, angle + yaw + rand() * 0.31, index === 5 && rand() < 0.33);
	});
	leaf(tree, points.at(-1), angle + curve, rand() < 0.26);
	const shoot = offset(points[2], angle - side * 1.24, 0.064, 0.014 + rand() * 0.072);
	const elbow = Vector3.Lerp(points[2], shoot, 0.5);
	stem(wood, [[points[2], 0.0023], [elbow, 0.0017], [shoot, 0.00093]], green);
	leaf(tree, elbow, angle - side * 2.65, false);
	leaf(tree, elbow, angle + side * 0.43, false);
	leaf(tree, shoot, angle - side * 0.28, false);
	leaf(tree, shoot, angle - side * 1.74, rand() < 0.41);
	if (count > 0) kumquat(tree, points[5], angle + side * 0.72, 0.025 + rand() * 0.014);
	if (count > 1) kumquat(tree, points[4], angle - side * 0.88, 0.034);
}

// Smooth the thicker branches through their joints so new shoots
// still meet the wood exactly. Interpolate the radius along the curve.
function branch(wood, nodes, radii, sides) {
	const points = BABYLON.Curve3.CreateCatmullRomSpline(nodes, 4, false).getPoints();
	const path = points.map((p, index) => {
		const joint = Math.min(Math.floor(index / 4), radii.length - 2);
		const radius = BABYLON.Scalar.Lerp(radii[joint], radii[joint + 1], index / 4 - joint);
		return [p, radius];
	});
	stem(wood, path, bark, sides);
}

export function kumquatTree(scene, mats, { x, y, z, size, seed }) {
	const rand = randomGenerator(seed);
	const tree = { wood: new Plant(), leaves: new Plant(), fruit: new Plant(), blades: [], centres: [], rand };
	const trunk = [
		new Vector3(0, -0.027, 0), new Vector3(0.003, 0.027, 0.002),
		new Vector3(0.027, 0.132, -0.015), new Vector3(0.016, 0.222, -0.02),
		new Vector3(-0.017, 0.303, 0.003), new Vector3(-0.021, 0.385, 0.006),
		new Vector3(0.027, 0.459, 0.028), new Vector3(0.018, 0.547, 0.013),
	];
	const radii = [0.041, 0.029, 0.024, 0.022, 0.018, 0.014, 0.01, 0.006];
	branch(tree.wood, trunk, radii, 16);
	for (let root = 0; root < 5; root++) {
		const toe = offset(trunk[0], root * 1.27, 0.09 + rand() * 0.039, 0.018);
		stem(tree.wood, [[trunk[1], 0.018], [Vector3.Lerp(trunk[1], toe, 0.5), 0.012], [toe, 0.006]], bark);
	}

	// The low branches reach out over the jar. Leave room for light to
	// pass between the upright shoots in the middle of the crown.
	const branches = [
		// Trunk joint, heading, reach, height above soil, fruit on the end.
		[3, 0.36, 0.247, 0.43, 2], [3, 2.86, 0.218, 0.394, 1],
		[4, 1.64, 0.243, 0.506, 2], [4, 4.09, 0.234, 0.465, 1],
		[5, 5.32, 0.215, 0.592, 2], [5, 2.55, 0.19, 0.626, 2],
		[6, 0.73, 0.175, 0.66, 1], [6, 3.64, 0.109, 0.713, 0],
	];
	for (const [joint, angle, reach, height, count] of branches) {
		const start = trunk[joint];
		const tip = offset(Vector3.Zero(), angle, reach, height);
		const low = offset(Vector3.Lerp(start, tip, 0.4), angle - 1.1, 0.026, 0.022);
		const high = offset(Vector3.Lerp(start, tip, 0.75), angle + 1.48, 0.028, 0.006);
		branch(tree.wood, [start, low, high, tip], [0.011, 0.008, 0.0053, 0.0036], 10);
		spray(tree, low, angle - 0.71, 0.117, 0.084 + rand() * 0.066, 0);
		spray(tree, high, angle + 1.04, 0.126, 0.056 + rand() * 0.063, 1);
		spray(tree, tip, angle - 0.96, 0.116, 0.049 + rand() * 0.078, rand() < 0.58 ? 1 : 0);
		spray(tree, tip, angle + 0.09, 0.105, 0.021 + rand() * 0.084, count);
	}
	for (const angle of [1.6, 3.95, 5.8]) {
		spray(tree, trunk.at(-1), angle, 0.113, 0.204 + rand() * 0.07, 1);
	}
	for (const blade of tree.blades) openLeaf(tree, blade);
	// Run the finer grain along the height of the trunk.
	for (let index = 0; index < tree.wood.positions.length / 3; index++) {
		const point = Vector3.FromArray(tree.wood.positions, index * 3);
		tree.wood.uvs[index * 2] = 8 * (point.x + 0.7 * point.z);
		tree.wood.uvs[index * 2 + 1] = point.y * 1.85;
	}
	const meshes = [
		tree.wood.mesh(scene, mats.citrusBark, "kumquatTrunk"),
		tree.leaves.mesh(scene, mats.citrusLeaf, "kumquatLeaves"),
		tree.fruit.mesh(scene, mats.citrus, "kumquat"),
	];
	for (const mesh of meshes) {
		mesh.position.set(x, y, z);
		mesh.scaling.setAll(size / 1.32);
	}
	return meshes;
}
