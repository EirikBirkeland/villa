// The narrow walk curves behind the bench, skirts the fan palm and
// widens into a flat place to stand beside the fish.
import { Plant } from "./plant-geometry.js";
import { randomGenerator } from "./noise.js";

const { Vector3, Curve3 } = BABYLON;
const { sin, cos, PI } = Math;

function route(points) {
	const control = points.map(([x, z]) => new Vector3(x, 0, z));
	const curve = Curve3.CreateCatmullRomSpline(control, 20);
	const count = Math.round(curve.length() / 0.625);
	const nodes = curve.getPoints();
	const path = new BABYLON.Path3D(nodes);
	return Array.from({ length: count * 4 + 1 }, (_, index) => {
		const t = index / (count * 4);
		const point = path.getPointAt(t);
		// Use a one-sided tangent at the two ends so the final edge
		// follows the walk even where the curve has no next segment.
		const tangent = path.getPointAt(Math.min(1, t + 0.003)).subtract(path.getPointAt(Math.max(0, t - 0.003)));
		const normal = new Vector3(tangent.z, 0, -tangent.x).normalize();
		return { point, normal, t, index };
	});
}

const walk = route([
	[-1.68, 19.11],
	[-4.3, 19.07],
	[-7.5, 19.46],
	[-11.3, 18.86],
	[-13.3, 18.18],
	[-14.79, 16.53],
	[-15.55, 15.2],
	[-17.11, 14.8],
]);
const spur = route([
	[-11.88, 13.2],
	[-13.27, 13.37],
	[-14.22, 14.04],
	[-15.35, 15.27],
]);
const routes = [walk, spur];

export function onWalk(x, z, extra = 0) {
	if (x > -1 || x < -18.5 || z < 12 || z > 21) return false;
	const width = 0.68 + extra;
	return routes.some((path) => path.some(({ point }) => (x - point.x) ** 2 + (z - point.z) ** 2 < width * width));
}

// A worn top and a narrower foot, each following the same chipped outline.
export function cobble(batch, centre, yaw, width, length, height, tone, rand, slab = false) {
	const sides = slab ? 22 : 8;
	const phase = rand() * PI;
	const shape = slab ? 0.43 + 0.31 * sin(phase * 4) ** 2 : 1;
	const signed = (value) => Math.sign(value) * Math.abs(value) ** shape;
	const edges = Array.from({ length: sides }, (_, index) => {
		const angle = (index * 2 * PI) / sides;
		const radius = 0.47 + 0.056 * sin(3 * angle + phase) + 0.045 * rand();
		const x = signed(sin(angle)) * radius * width,
			z = signed(cos(angle)) * radius * length;
		return new Vector3(x * cos(yaw) + z * sin(yaw), 0, z * cos(yaw) - x * sin(yaw));
	});
	const tint = [tone * 1.05, tone, tone * 0.91];
	const profile = slab
		? [
				[0.94, -0.24],
				[1, 0.46],
				[0.96, 0.84],
				[0.91, 0.98],
				[0.001, 1],
		  ]
		: [
				[1, -0.14],
				[0.79, 0.62],
				[0.38, 0.94],
				[0.001, 1],
		  ];
	for (const [radius, lift] of profile) {
		for (const edge of edges) {
			const p = centre.add(edge.scale(radius));
			p.y += height * (lift + radius * 0.075 * rand());
			batch.point(p, tint, 0.6 + 0.44 * lift, p.x / 0.84, p.z / 0.84);
		}
		if (lift > 0) batch.join(sides, true);
	}
}

export function gardenWalk(scene, mats) {
	const rand = randomGenerator(2124);
	const stones = new Plant();
	const landing = spur.at(-1).point;
	const gravel = new Plant();
	for (const path of routes) {
		const main = path === walk;
		for (const { point, normal, t, index } of path) {
			const width = (main ? 0.61 : 0.52) + 0.075 * sin(t * 17) + (main ? 0.18 * t ** 14 : 0);
			const yaw = Math.atan2(-normal.z, normal.x);
			const fromLanding = Vector3.Distance(landing, point);
			for (const side of [1, -1]) {
				const p = point.add(normal.scale(side * (width + rand() * 0.055)));
				p.y = main ? 0.009 : 0.006;
				gravel.point(p, [2.52, 2.42, 2.34], 0.93, p.x / 0.66, p.z / 0.66);
				// Continue the edging round the outside of the junction.
				if (fromLanding < 1.45) {
					const other = main ? spur : walk;
					const clearance = main ? 0.55 : 0.61;
					if (other.some(({ point }) => Vector3.DistanceSquared(point, p) < clearance ** 2)) continue;
				}
				for (let pebble = 0; pebble < 5; pebble++) {
					const at = p.add(normal.scale((rand() - 0.35) * 0.15 * side));
					at.y = 0;
					at.x += 0.16 * (rand() - 0.5);
					at.z += 0.16 * (rand() - 0.5);
					const size = 0.055 + rand() ** 2 * 0.12;
					cobble(stones, at, rand() * PI, size, size * 0.76, size * 0.4, 1.31 + rand() * 1.85, rand);
				}
			}
			if (index) gravel.join(2);
			if (index % 4 !== 2 || fromLanding < 0.84) continue;
			const centre = point.add(normal.scale((rand() - 0.5) * 0.11));
			cobble(
				stones,
				centre,
				yaw + 0.24 * (rand() - 0.5),
				width * (1.22 + 0.41 * rand()),
				0.456 + rand() * 0.096,
				0.048,
				2.22 + rand() * 0.81,
				rand,
				true
			);
		}
	}
	cobble(stones, landing, 0.29, 1.17, 1.06, 0.056, 2.68, rand, true);
	const bed = gravel.mesh(scene, mats.streamEarth, "gardenWalkGravel");
	const steps = stones.mesh(scene, mats.lawnStone, "gardenWalkStone");
	bed.noShadow = steps.noShadow = true;
	return [bed, steps];
}
