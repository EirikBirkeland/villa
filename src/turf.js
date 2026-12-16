import { onWalk } from "./garden-walk.js";
// Short blades only need a silhouette close to the visitor. Scatter roots
// once and repeat the patch in quarter turns, fixed to the ground grid.
import { randomGenerator, groundNoise } from "./noise.js";
import { inStream } from "./stream.js";
import { poolShell } from "./court.js";
import { pondRect } from "./pond.js";
import { poly } from "./mesh.js";

const { Matrix, Vector3, Quaternion, VertexBuffer } = BABYLON;
const spacing = 0.72;
const range = 4.3;

function grassPatch(scene, material) {
	const rand = randomGenerator(7184);
	const positions = [],
		colors = [],
		indices = [],
		normals = [];
	for (let clump = 0; clump < 304; clump++) {
		const x = spacing * (rand() - 0.5);
		const z = spacing * (rand() - 0.5);
		const direction = 2 * Math.PI * rand();
		const length = 0.014 + 0.031 * rand();
		const straw = rand() < 0.055;
		const tint = straw ? [0.94, 0.63, 0.23] : [0.31 + rand() * 0.21, 0.72 + rand() * 0.38, 0.26 + rand() * 0.18];
		for (let blade = 0; blade < 5; blade++) {
			const angle = direction + blade * 2.4 + rand();
			const dx = Math.sin(angle),
				dz = Math.cos(angle);
			const height = length * (0.58 + 0.55 * rand());
			const lean = height * (0.32 + 0.69 * rand());
			const half = 0.00125 + 0.0017 * rand();
			const first = positions.length / 3;
			function point(t, edge) {
				const reach = 0.004 + lean * (0.3 * t + 0.7 * t * t);
				const width = edge * half * (1 - t ** 3);
				positions.push(x + dx * reach + dz * width, height * t - 0.002, z + dz * reach - dx * width);
				const light = 0.28 + 0.89 * t;
				colors.push(tint[0] * light, tint[1] * light, tint[2] * light, 1);
				normals.push(dx * 0.44, 0.9, dz * 0.44);
			}
			point(0, -1);
			point(0, 1);
			point(0.58, -1);
			point(0.58, 1);
			point(1, 0);
			indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3, first + 2, first + 3, first + 4);
		}
	}
	const mesh = poly(scene, "shortGrass", { positions, indices, mat: material, updatable: false });
	mesh.setVerticesData(VertexBuffer.ColorKind, colors);
	mesh.setVerticesData(VertexBuffer.NormalKind, normals);
	mesh.isPickable = false;
	mesh.receiveShadows = true;
	return mesh;
}

export function growGrass(scene, material, soil) {
	const mesh = grassPatch(scene, material);
	const radius = Math.ceil(range / spacing);
	const matrices = new Float32Array((radius * 2 + 1) ** 2 * 16);
	const rotations = [0, 1, 2, 3].map(($_) => Quaternion.RotationYawPitchRoll(($_ * Math.PI) / 2, 0, 0));
	const positions = new Map();
	// Cache dry land on first approach. Stone and water keep their clear edges.
	function dryLand(i, j) {
		const key = i * 256 + j;
		if (positions.has(key)) return positions.get(key);
		const x = i * spacing,
			z = j * spacing;
		const nearPond = x > pondRect.x0 - 0.42 && x < pondRect.x1 + 0.42 && z > pondRect.z0 - 0.42 && z < pondRect.z1 + 0.42;
		const overPool = Math.abs(x) < poolShell.x + 0.42 && z > poolShell.z0 - 0.42 && z < poolShell.z1 + 0.42;
		const clear =
			!overPool &&
			!onWalk(x, z, 0.42) &&
			Math.abs(x) < 32.7 &&
			Math.abs(z - 2) < 23.5 &&
			!nearPond &&
			!inStream(x, z, 0.51) &&
			soil.heightAt(x, z) < 0.01;
		const patch = clear
			? {
					position: new Vector3(x, 0, z),
					rotation: rotations[(i * 31 + j * 13 + i * j) & 3],
					height: 0.56 + 0.87 * groundNoise(x, z, 1.92, 723),
			  }
			: null;
		positions.set(key, patch);
		return patch;
	}
	mesh.thinInstanceSetBuffer("matrix", matrices, 16, false);
	const last = new Vector3(0, -100, 0);
	const scale = Vector3.One();
	const transform = Matrix.Identity();
	scene.onBeforeRenderObservable.add(() => {
		const eye = scene.activeCamera.position;
		if (Vector3.DistanceSquared(last, eye) < 0.09) return;
		last.copyFrom(eye);
		const cx = Math.round(eye.x / spacing),
			cz = Math.round(eye.z / spacing);
		let count = 0;
		if (eye.y < range && eye.y > -1 && Math.abs(eye.x) < 39 && Math.abs(eye.z) < 32) {
			for (let i = cx - radius; i <= cx + radius; i++) {
				for (let j = cz - radius; j <= cz + radius; j++) {
					const patch = dryLand(i, j);
					if (!patch) continue;
					const distance = Vector3.Distance(eye, patch.position);
					if (distance >= range) continue;
					scale.y = patch.height * Math.min(1, (range - distance) / 1.8);
					Matrix.ComposeToRef(scale, patch.rotation, patch.position, transform);
					transform.copyToArray(matrices, count * 16);
					count++;
				}
			}
		}
		mesh.isVisible = count > 0;
		mesh.thinInstanceCount = count;
		if (!count) return;
		mesh.thinInstanceBufferUpdated("matrix");
		mesh.thinInstanceRefreshBoundingInfo();
	});
}
