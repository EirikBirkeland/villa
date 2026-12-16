// The water garden gives way to stands of bamboo at the edge of the lawn.
import { blocker, crumple, poly, skinTint, sphere } from "./mesh.js";
import { bedTop } from "./court.js";
import { randomGenerator } from "./noise.js";
import { halfAtRun, inStream, stations } from "./stream.js";
import { inPond, pondRect } from "./pond.js";

const { Vector3, VertexBuffer } = BABYLON;
const turn = Math.PI * (3 - Math.sqrt(5));
const around = (p, angle, reach, rise) => new Vector3(
	p.x + Math.cos(angle) * reach, p.y + rise, p.z + Math.sin(angle) * reach,
);

// Keep each stand in a few meshes. From the pool, most of these beds are out of sight.
class Planting {
	positions = [];
	indices = [];
	uvs = [];
	colors = [];

	point(p, u, v, tint, light) {
		this.positions.push(p.x, p.y, p.z);
		this.uvs.push(u, v);
		this.colors.push(tint[0] * light, tint[1] * light, tint[2] * light, 1);
	}

	// A folded blade. The centre line follows a parabola and the margins curl
	// below it. U follows the midrib in the garden's leaf textures.
	blade(base, angle, reach, rise, arch, width, tint, rows = 5, twist = 0) {
		const dx = Math.sin(angle);
		const dz = -Math.cos(angle);
		for (let row = 0; row <= rows; row++) {
			const t = row / rows;
			const middle = around(base, angle, t * reach, t * (rise + 4 * arch * (1 - t)));
			const half = width * (0.014 + Math.pow(Math.sin(Math.PI * t), 0.76));
			const light = 0.46 + 0.54 * Math.sqrt(t);
			const first = this.positions.length / 3;
			for (const edge of [-1, 0, 1]) {
				const y = middle.y + half * (edge * twist * t - Math.abs(edge) * 0.32);
				this.point(new Vector3(middle.x + edge * half * dx, y, middle.z + edge * half * dz),
					t, 0.5 + edge * 0.49, tint, light);
			}
			if (!row) continue;
			for (const start of [first - 3, first - 2]) {
				this.indices.push(start, start + 3, start + 1, start + 3, start + 4, start + 1);
			}
		}
	}

	gingerLeaf(base, angle, reach, rise, arch, width, tint, twist) {
		const {sin, PI} = Math;
		const veins = [-1, -0.78, -0.46, -0.14, -0.025, 0, 0.025, 0.14, 0.46, 0.78, 1];
		const stride = veins.length;
		for (let row = 0; row <= 32; row++) {
			const t = row / 32;
			const middle = around(base, angle, t * reach, t * (rise + 4 * arch * (1 - t)));
			const half = width * (0.012 + sin(PI * t) ** 0.79);
			const first = this.positions.length / 3;
			veins.forEach((u, col) => {
				const edge = Math.abs(u);
				const wave = 0.048 * sin(34 * t + 4 * u + angle) * edge ** 3;
				const fold = 0.24 * sin(edge * PI) - 0.19 * edge + twist * t * u;
				const rib = edge < 0.03;
				const point = around(middle, angle + PI / 2, half * u, half * (fold + wave + (u === 0 ? 0.04 : 0)));
				const light = (0.51 + 0.49 * Math.sqrt(t)) * (rib ? 1.4 : 1 - 0.17 * edge);
				this.point(point, t, 0.5 + 0.49 * u, rib ? [1.42,1.05,0.63] : tint, light);
				if (!row || col === 0) return;
				const a = first + col;
				this.indices.push(a-stride-1,a-1,a, a-stride-1,a,a-stride);
			});
		}
	}

	// Each bract wraps around the cone, then opens out at the lip.
	// Older outer bracts curl further and shade the base of the next whorl.
	gingerSpike(base, az, size) {
		const { sin, cos, PI } = Math;
		for (let layer = 0; layer < 42; layer++) {
			const age = 1 - layer / 42;
			const angle = az + layer * turn;
			const heart = around(base, az, size * 0.034 * (1 - age) ** 2, size * 0.138 * (1 - age));
			const scale = size * (0.45 + 0.55 * Math.sqrt(age));
			const flush = 0.5 + 0.5 * sin(layer * 13.7);
			for (let row = 0; row <= 9; row++) {
				const t = row / 9;
				const spread = 0.036 * Math.sin(PI * (0.14 + 0.86 * t)) ** 0.62;
				const reach = 0.034 * sin(t * 2.2) + 0.006 * t ** 5 + age ** 3 * 0.035 * t ** 4;
				const start = this.positions.length / 3;
				for (let col = -4; col <= 4; col++) {
					const u = col / 4;
					const rim = Math.abs(u) ** 4;
					const lift = t * (0.068 - 0.029 * age ** 4 * t * t) + spread * 0.24 * u * u;
					const fold = spread * (0.46 * u * u + 0.045 * cos(PI * u * 3));
					const front = around(heart, angle, scale * (reach - fold), lift * scale);
					const point = around(front, angle + PI / 2, scale * u * spread, 0);
					const blush = t ** 4 + rim * 0.38;
					const color = [0.68 + flush * 0.36, 0.028 + blush * 0.43, 0.032 + blush * 0.095];
					this.point(point, u, t, color, 0.26 + 0.74 * t);
					if (row && col < 4) {
						const a = start + col + 4;
						this.indices.push(a-9,a,a+1, a-9,a+1,a-8);
					}
				}
			}
		}
	}

	stem(path, radius, tint) {
		const sides = 6;
		path.forEach((centre, row) => {
			const t = row / (path.length - 1);
			const first = this.positions.length / 3;
			for (let edge = 0; edge < sides; edge++) {
				const angle = edge * Math.PI * 2 / sides;
				const p = around(centre, angle, radius * (1 - t * 0.65), 0);
				this.point(p, edge / sides, centre.y * 2, tint, 0.52 + t * 0.48);
				if (!row) continue;
				const a = first + edge;
				const b = first + (edge + 1) % sides;
				this.indices.push(a - sides, b - sides, a, a, b - sides, b);
			}
		});
	}

	mesh(scene, name, mat) {
		const mesh = poly(scene, name, { positions: this.positions, indices: this.indices, uvs: this.uvs, mat, updatable: false });
		mesh.setVerticesData(VertexBuffer.ColorKind, this.colors);
		mesh.receiveShadows = true;
		mesh.isPickable = false;
		return mesh;
	}
}

function bamboo(scene, mats, base, height, rand) {
	const blades = new Planting();
	const stems = new Planting();
	const count = 5 + Math.floor(rand() * 4);
	const phase = rand() * Math.PI * 2;
	for (let stalk = 0; stalk < count; stalk++) {
		const angle = phase + stalk * turn;
		const foot = around(base, angle, rand() * 0.52, -0.05);
		const h = height * (0.58 + 0.42 * rand());
		const lean = (0.09 + 0.27 * rand()) * h;
		const path = [];
		for (let node = 0; node <= 10; node++) {
			const t = node / 10;
			const tip = around(foot, angle, lean * t * (0.4 + 0.6 * t), h * t);
			path.push(tip);
			if (node < 4) continue;
			const branch = angle + node * turn;
			const length = (0.11 + rand() * 0.12) * height;
			const bend = around(tip, branch, length * 0.42, length * 0.4);
			const end = around(tip, branch, length, length * 0.27);
			stems.stem([tip, bend, end], 0.017, [0.66, 0.78, 0.33]);
			const tint = [0.5 + 0.65 * rand(), 0.52 + rand() * 0.41, 0.62 + 0.38 * rand()];
			for (let leaf = 0; leaf < 14; leaf++) {
				const p = Vector3.Lerp(bend, end, leaf / 14);
				const az = branch + (leaf % 2 ? 1 : -1) * (0.38 + rand() * 1.36);
				const size = 0.36 + rand() * 0.52;
				blades.blade(p, az, size, (rand() - 0.77) * size, size * 0.22,
					0.06 + rand() * 0.055, tint, 2, rand() * 1.6 - 0.8);
			}
		}
		stems.stem(path, 0.043 + rand() * 0.033, [0.85, 0.78, 0.42]);
	}
	blocker(scene, "bambooBase", { px: base.x, pz: base.z, x: 1, y: 1.6, z: 1 });
	return [blades.mesh(scene, "bambooLeaves", mats.palmLeaf), stems.mesh(scene, "bamboo", mats.stalk)];
}

export function plantUnderstory(scene, mats) {
	const rand = randomGenerator(86214);
	// A single mesh across the whole lawn would draw every blade indoors and
	// put every local lamp on it. Group by the same 12 m cells as the static garden.
	const beds = new Map();
	function bedAt(p) {
		const key = Math.floor(p.x / 12) + "," + Math.floor(p.z / 12);
		if (!beds.has(key)) beds.set(key, { foliage: new Planting(), stems: new Planting(), blossoms: new Planting() });
		return beds.get(key);
	}

	function ginger(p, size, flowers) {
		const { foliage, stems, blossoms } = bedAt(p);
		const phase = rand() * Math.PI * 2;
		for (let i = 0; i < 15; i++) {
			const az = phase + i * turn;
			const age = (i + rand()) / 15;
			const h = (1 - 0.8 * age) * size;
			const run = (0.22 + 0.48 * age + rand() * 0.19) * size;
			const tint = [0.46 + rand() * 0.5, 0.62 + rand() * 0.36, 0.88 + rand() * 1.05];
			const root = around(p, az, rand() * 0.11 * size, 0);
			const neck = around(root, az, run * 0.28, h * 0.46);
			stems.stem([root, neck], size * 0.01, tint);
			const width = (0.054 + rand() * 0.038) * size;
			const blade = [neck, az, run * 0.72, h * 0.54, size * (0.07 + age * 0.18), width, tint];
			if (flowers) foliage.gingerLeaf(...blade, rand() - 0.5);
			else foliage.blade(...blade, 8, rand() - 0.5);
		}
		for (let i = 0; i < flowers; i++) {
			const az = phase + i * turn;
			const tip = around(p, az, size * (0.22 + rand() * 0.25), size * (0.74 + 0.21 * rand()));
			const neck = around(p, az, size * (0.15 + 0.035 * i), size * 0.46);
			stems.stem([p, neck, tip, around(tip, az, size * 0.031, size * 0.132)], 0.012 * size, [0.9, 0.79, 0.47]);
			blossoms.gingerSpike(tip, az, size);
		}
	}

	// The long sedges spill over the edge. The shortest ones leave the frogs
	// on the south bank visible to someone leaning over to feed the koi.
	function sedge(p, size) {
		const { foliage } = bedAt(p);
		const offset = rand() * Math.PI * 2;
		const tint = [0.9 + rand() * 0.73, 0.7 + rand() * 0.35, 0.75 + rand() * 0.62];
		for (let i = 0; i < 17; i++) {
			const a = offset + i * turn;
			const age = i / 17;
			const run = (0.12 + age * 0.73) * size;
			foliage.blade(around(p, a, rand() * 0.16 * size, 0), a, run, size * (1 - age * 0.97),
				size * (0.12 + age * 0.26), size * (0.025 + rand() * 0.032), tint, 5, 0.6);
		}
	}

	// Assemble the boundary in separate clumps, leaving gaps for the mountains.
	const stands = [
		[-30, 21, 9], [-31, 13, 6], [-28, 8, 11], [-32, 3, 7], [-30, -6, 7],
		[-29, -16, 10], [-24, -19, 7], [-16, -20, 10], [-8, -21, 6], [7, -20, 8],
		[17, -20, 11], [22, -17, 6], [31, -16, 10], [28, -9, 7], [31, 2, 10],
		[26, 10, 7], [30, 16, 10], [23, 23, 9], [16, 24, 6], [6, 24, 7],
		[-9, 24, 9], [-20, 23, 6], [-26, 24, 11],
		[-24.6, 9.4, 6.3], [-17, 4.1, 5.3], [-24.5, -7, 8.8], [-16, -12.5, 5.6],
		[17, 1.1, 6.8], [19, 12.8, 5.2], [13.5, 18.6, 4.3],
	];
	const meshes = [];
	for (const [x, z, height] of stands) {
		const base = new Vector3(x, 0, z);
		meshes.push(...bamboo(scene, mats, base, height, rand));
		const az = rand() * Math.PI * 2;
		for (let i = 0; i < 6; i++) {
			const p = around(base, az + i * turn, 0.5 + rand() * 1.1, -0.04);
			if (inStream(p.x, p.z, 0.45) || inPond(p.x, p.z)) continue;
			ginger(p, 0.8 + rand() * 1.65, 0);
		}
	}

	const groups = [
		[-23.7, 13.9, 1.2], [-22.7, 11.1, 1.8], [-21.6, 12.15, 1.05],
		[-17.1, 12.2, 1.7], [-16.2, 11.7, 1.25], [-16.6, 8.6, 2],
		[-16.65, 15.96, 0.85], [-17.6, 17.2, 0.7], [-24.9, 16.5, 1.3],
		[-14.6, 3.7, 1.1], [-15.9, 1, 1.45], [-13, -16, 1.5],
		[-10.5, 17.2, 1.2], [8.8, 17.8, 1.45], [15.8, 8.5, 1.5], [14.1, -4.3, 1.2],
		[-6.8, 3, 0.9], [6.8, 2.75, 0.84],
	];
	for (const [x, z, height] of groups) {
		const p = new Vector3(x, Math.abs(x) === 6.8 ? bedTop - 0.025 : -0.035, z);
		ginger(p, height, 3);
		for (let i = 0; i < 7; i++) {
			const stem = around(p, i * turn, height * (0.33 + rand() * 0.42), 0);
			if (inPond(stem.x, stem.z) || inStream(stem.x, stem.z, 0.28)) continue;
			sedge(stem, height * (0.21 + rand() * 0.36));
		}
	}

	for (const station of stations(0.36)) {
		for (const side of [-1, 1]) {
			if (rand() < 0.18) continue;
			const d = side * (halfAtRun(station.run) + 0.29 + rand() * 0.42);
			const p = new Vector3(station.x + station.nx * d, -0.05, station.z + station.nz * d);
			sedge(p, 0.34 + rand() * 0.56);
			if (rand() < 0.18 && station.run < 30) ginger(p, 0.72 + rand() * 0.77, 2);
		}
	}
	const { x0, x1, z0, z1 } = pondRect;
	for (const side of [-1, 1]) {
		for (let z = z0; z <= z1; z += 0.24) {
			const gap = 0.22 + rand() * 0.34;
			sedge(new Vector3(side < 0 ? x0 - gap : x1 + gap, -0.02, z), 0.23 + rand() * 0.49);
		}
		for (let x = x0; x <= x1; x += 0.22) {
			const z = side < 0 ? z0 - 0.38 : z1 + 0.33;
			if (!inStream(x, z, 0.1)) sedge(new Vector3(x, -0.02, z), 0.18 + rand() * (side < 0 ? 0.5 : 0.19));
		}
	}
	for (const bed of beds.values()) {
		meshes.push(bed.foliage.mesh(scene, "gingerLeaves", mats.bananaLeaf));
		if (bed.stems.positions.length) meshes.push(bed.stems.mesh(scene, "gingerStems", mats.stalk));
		if (bed.blossoms.positions.length) meshes.push(bed.blossoms.mesh(scene, "gingerFlowers", mats.gingerBloom));
	}
	meshes.push(...hedgeBorder(scene, mats, rand));
	return meshes;
}

// Wild growth pushes over the trimmed boundary in loose clusters. Leave an
// opening at the end of the path and keep all of the woody growth outside.
function hedgeBorder(scene, mats, rand) {
	const plants = [];
	const sides = [
		[-33, -22, 66, 0], [33, 26, -66, 0], [33, -22, 0, 48], [-33, 26, 0, -48],
	];
	for (const [x, z, dx, dz] of sides) {
		const length = Math.hypot(dx, dz);
		for (let run = 0; run < length; run += 1.2 + 2.3 * rand()) {
			const out = 1.1 + 2.7 * rand();
			const px = x + (dx * run + dz * out) / length;
			const pz = z + (dz * run - dx * out) / length;
			if (z === 26 && Math.abs(px) < 4.2) continue;
			const width = 3.2 + 4.9 * rand();
			const height = 2.6 + rand() * 3.8;
			const bush = sphere(scene, "wildHedge", {
				diameterX: width, diameterY: height, diameterZ: width * (0.64 + rand() * 0.53),
				px, py: height * 0.34, pz, ry: rand() * Math.PI, segments: 6, mat: mats.bushEdge,
			});
			const tips = crumple(bush, { seed: plants.length + 4581, at: 0.36, lobes: 6, leafy: 0.1, leafSize: 0.54 });
			// Project the leaf texture diagonally through each thicket. A sphere's
			// latitude lines bunch into conspicuous rings on top when flying.
			const points = bush.getVerticesData(VertexBuffer.PositionKind);
			const uvs = [];
			for (let i = 0; i < points.length; i += 3) {
				const y = points[i + 1];
				uvs.push((points[i] + 0.43 * y) / 1.64, (points[i + 2] - 0.71 * y) / 1.64);
			}
			bush.setVerticesData(VertexBuffer.UVKind, uvs);
			skinTint(bush, tips, { tone: 0.67 + rand() * 0.61, low: 0.44 });
			bush.receiveShadows = true;
			bush.isPickable = false;
			plants.push(bush);
		}
	}
	return plants;
}
