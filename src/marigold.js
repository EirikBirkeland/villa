// Marigold stems, divided leaves and ruffled petals share a single mesh in the jar.
// The planting pots also use the individual parts so a picked head can be moved.
import { poly } from "./mesh.js";
import { randomGenerator } from "./noise.js";

const { Vector3, VertexBuffer } = BABYLON;
const turn = Math.PI * 2;
const up = Vector3.Up();
const radial = (angle, reach, height) => new Vector3(Math.cos(angle) * reach, height, Math.sin(angle) * reach);

class Plant {
	positions = [];
	indices = [];
	colors = [];

	point(position, [red, green, blue], shade) {
		this.positions.push(position.x, position.y, position.z);
		this.colors.push(red * shade, green * shade, blue * shade, 1);
	}

	// Connect the last two rows of a petal, leaflet or stem.
	join(width, closed = false) {
		const first = this.positions.length / 3 - width;
		for (let edge = 0; edge < (closed ? width : width - 1); edge++) {
			const a = first + edge;
			const b = first + (edge + 1) % width;
			this.indices.push(a - width, a, b - width, b - width, a, b);
		}
	}

	mesh(scene, mats, name) {
		const mesh = poly(scene, name, { positions: this.positions, indices: this.indices, mat: mats.marigoldPlant, updatable: false });
		mesh.setVerticesData(VertexBuffer.ColorKind, this.colors);
		mesh.receiveShadows = true;
		mesh.isPickable = false;
		return mesh;
	}
}

// Each pair is a centre and a radius. Overlap the ends of joining stems.
function stem(plant, nodes, tint = [0.122, 0.34, 0.028]) {
	const sides = 6;
	const direction = nodes.at(-1)[0].subtract(nodes[0][0]).normalize();
	const across = Vector3.Cross(direction, Vector3.Right()).normalize();
	const along = Vector3.Cross(direction, across);
	nodes.forEach(([centre, radius], row) => {
		for (let edge = 0; edge < sides; edge++) {
			const angle = turn * edge / sides;
			const point = centre.add(across.scale(radius * Math.cos(angle))).add(along.scale(radius * Math.sin(angle)));
			plant.point(point, tint, (0.6 + 0.4 * row / (nodes.length - 1)) * (edge % 2 ? 1 : 0.84));
		}
		if (row) plant.join(sides, true);
	});
}

// Opposite pairs of narrow, toothed leaflets on a slightly drooping central rib.
function leaf(plant, base, angle, length, rand) {
	const bend = 0.24 + rand() * 0.42;
	const joint = t => base.add(radial(angle, length * t, length * t * (bend - 0.56 * t)));
	const tint = [0.041 + rand() * 0.046, 0.163 + rand() * 0.144, 0.022];
	stem(plant, [0, 0.2, 0.42, 0.64, 1].map(t => [joint(t), 0.012 * length * (1 - t * 0.74)]));
	function blade(start, yaw, span) {
		const cross = radial(yaw + Math.PI / 2, 1, 0);
		const slope = rand() * 0.62 - 0.39;
		const roll = rand() - 0.5;
		for (let row = 0; row <= 10; row++) {
			const t = row / 10;
			const centre = start.add(radial(yaw, t * span, span * t * (slope + 0.5 - 0.7 * t)));
			const width = span * (0.008 + Math.sin(Math.PI * t) * (row % 2 ? 0.159 : 0.115));
			for (const side of [-1, 0, 1]) {
				const point = centre.add(cross.scale(width * side));
				point.y += width * (side * roll - Math.abs(side) * 0.37);
				plant.point(point, tint, (0.56 + t * 0.49) * (side === 0 ? 1.43 : 0.83));
			}
			if (row) plant.join(3);
		}
	}
	for (const t of [0.2, 0.42, 0.64]) {
		for (const side of [-1, 1]) blade(joint(t), angle + side * (1.47 - t), length * (0.64 - 0.36 * t));
	}
	blade(joint(0.64), angle, length * 0.52);
}

// The base is the stem tip. All distances here are fractions of the flower radius.
// The outer petals flare and turn down, the inner ones curl over the centre.
function bloom(plant, base, axis, radius, gold, rand) {
	const right = Vector3.Cross(axis, Vector3.Forward()).normalize();
	const front = Vector3.Cross(right, axis);
	const centre = h => base.add(axis.scale(h * radius));
	stem(plant, [[centre(-0.1), 0.09 * radius], [centre(0.12), 0.15 * radius], [centre(0.22), 0.28 * radius], [centre(0.35), 0.36 * radius]]);
	const fullness = 0.68 + 0.23 * rand();
	const rows = [17, 16, 15, 14, 12, 10, 8, 6];
	rows.forEach((count, ring) => {
		const inward = ring / (rows.length - 1);
		const start = rand() * turn;
		for (let petal = 0; petal < count; petal++) {
			const angle = start + (petal + rand() * 0.26) * turn / count;
			const ray = right.scale(Math.cos(angle)).add(front.scale(Math.sin(angle)));
			const cross = Vector3.Cross(ray, axis);
			const reach = (1.01 - inward * 0.95 + 0.168 * Math.sin(Math.PI * inward)) * (0.93 + 0.13 * rand());
			const lift = 0.45 + fullness * Math.sin(inward * 1.69) + (rand() - 0.5) * 0.12;
			const half = (0.29 - inward * 0.16) * (0.9 + 0.22 * rand());
			const fold = rand() * turn;
			const orange = 0.155 + gold * 0.42 + 0.1 * rand();
			for (let row = 0; row <= 4; row++) {
				const t = row / 4;
				const extent = 0.18 * (1 - inward) * (1 - t) + reach * t + 0.09 * Math.sin(Math.PI * t);
				const height = 0.25 + (lift - 0.25) * t + (0.22 - inward * 0.015) * Math.sin(Math.PI * t);
				const width = half * (0.13 + 0.87 * Math.sin(1.77 * t));
				const shade = (0.28 + t * t * 1.09) * (1 - 0.12 * inward);
				for (let edge = -3; edge <= 3; edge++) {
					const u = edge / 3;
					const pleat = Math.sin(fold + 6.4 * u);
					const ripple = t * t * (0.038 * pleat + (0.054 - 0.12 * inward) * u * u);
					const tip = extent + ripple * 0.37 - 0.085 * t * u * u;
					const point = centre(height + ripple).add(ray.scale(tip * radius)).add(cross.scale((u * width + 0.064 * t * t) * radius));
					plant.point(point, [0.99, orange * (0.32 + 0.76 * t), 0.004 + 0.01 * gold * t], shade * (1 + pleat * 0.09));
				}
				if (row) plant.join(7);
			}
		}
	});
}

export function jarMarigolds(scene, mats, { x, y, z, size, seed }) {
	const plant = new Plant();
	const rand = randomGenerator(seed);
	const root = new Vector3(0, -0.015, 0);
	const fork = new Vector3(0.009, 0.127, -0.008);
	stem(plant, [[root, 0.01], [fork, 0.007]]);
	// Place the stems first. Their actual endpoints support the green cups of
	// the flowers, including when a head leans out over the side of the pot.
	const branches = [
		// Angle around the rim, reach, height, flower radius and tint.
		[0.24, 0.18, 0.341, 0.053, 0.82], [1.25, 0.205, 0.388, 0.046, 0.12],
		[2.41, 0.196, 0.304, 0.047, 0.48], [3.29, 0.159, 0.362, 0.054, 0.88],
		[4.53, 0.192, 0.386, 0.044, 0.06], [5.35, 0.17, 0.296, 0.041, 0.84],
		[1.94, 0.091, 0.465, 0.052, 0.92], [3.84, 0.084, 0.428, 0.045, 0.24],
		[5.96, 0.053, 0.486, 0.05, 0.47],
	];
	for (const [angle, reach, height, radius, gold] of branches) {
		const axis = radial(angle + rand() * 0.42, reach * (1.4 + rand() * 1.8), 1).normalize();
		const tip = radial(angle, reach, height);
		const lower = radial(angle, reach * 0.38, 0.17 + rand() * 0.035);
		const upper = tip.subtract(axis.scale(0.084));
		const middle = Vector3.Lerp(lower, upper, 0.54);
		middle.addInPlace(radial(angle + 1, 0.019, 0));
		stem(plant, [[fork, 0.0052], [lower, 0.004], [middle, 0.0036], [upper, 0.003], [tip, 0.0028]]);
		leaf(plant, lower, angle - 0.48, 0.179, rand);
		if (reach > 0.14) leaf(plant, lower, angle + 0.44, 0.166, rand);
		leaf(plant, middle, angle + 1.11, 0.147, rand);
		leaf(plant, upper, angle - 1.01, 0.102, rand);
		leaf(plant, upper, angle + 0.59, 0.083, rand);
		bloom(plant, tip, axis, radius, gold, rand);
		if (reach < 0.18) continue;
		const bud = middle.add(radial(angle + 0.72, 0.119, 0.073));
		const neck = bud.subtract(up.scale(0.023));
		const elbow = middle.add(radial(angle + 0.63, 0.08, 0.024));
		stem(plant, [[middle, 0.0027], [elbow, 0.0025], [neck, 0.002], [bud, 0.003]]);
		leaf(plant, neck, angle + 1.65, 0.069, rand);
		const above = distance => bud.add(up.scale(distance));
		stem(plant, [[bud, 0.004], [above(0.009), 0.009], [above(0.018), 0.011], [above(0.025), 0.009]]);
		stem(plant, [[above(0.024), 0.009], [above(0.029), 0.007], [above(0.031), 0.0001]], [0.87, 0.27, 0.011]);
	}
	const mesh = plant.mesh(scene, mats, "marigold");
	mesh.position.set(x, y, z);
	mesh.scaling.setAll(size);
	return mesh;
}

// A single plant for the four pots on the west deck. Each pair of leaves
// unfolds about its joint. The head is a separate mesh for picking.
export function growableMarigold(scene, mats, index) {
	const rand = randomGenerator(331 + index);
	const stalk = new Plant();
	const height = 0.405 + rand() * 0.086;
	const nodes = [0.18, 0.34, 0.49, 0.63, 0.78].map(t =>
		radial(1.2 + index + t * 2, 0.037 * t, height * t));
	const tip = nodes.at(-1).add(radial(2.2 + index, 0.022, height * 0.22));
	const line = [new Vector3(0, -0.015, 0), ...nodes, tip];
	stem(stalk, line.map((point, level) => [point, 0.006 - level * 0.0005]));
	const leaves = nodes.map((point, level) => {
		const pair = new Plant();
		const angle = index + level * 1.46 + rand() * 0.28;
		const length = 0.17 - 0.004 * level * level;
		leaf(pair, Vector3.Zero(), angle, length, rand);
		leaf(pair, Vector3.Zero(), angle + Math.PI, length * 0.92, rand);
		const mesh = pair.mesh(scene, mats, "plantLeaf" + index + level);
		mesh.position.copyFrom(point);
		return mesh;
	});
	const head = new Plant();
	const axis = tip.subtract(nodes.at(-1)).normalize();
	bloom(head, Vector3.Zero(), axis, 0.055, 0.1 + 0.8 * rand(), rand);
	const flower = head.mesh(scene, mats, "plantFlower" + index);
	flower.position.copyFrom(tip);
	return { stem: stalk.mesh(scene, mats, "plantStem" + index), leaves, flower };
}
