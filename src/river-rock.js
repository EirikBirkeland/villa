import { noiseField, randomGenerator, bumpFromField } from "./noise.js";

const { VertexBuffer, Vector3 } = BABYLON;

// Draw colour and relief together. The quartz seams follow the bedding,
// while mica and small pits interrupt it at the scale of a few millimetres.
export function riverRock(size = 1024) {
	const tile = document.createElement("canvas");
	tile.width = tile.height = size;
	const ctx = tile.getContext("2d");
	const image = ctx.createImageData(size, size);
	const relief = new Float32Array(size * size);
	const bedding = noiseField(size, 5, 6, 303);
	const cracks = noiseField(size, 8, 5, 681);
	const flecks = noiseField(size, 131, 3, 73);
	const lichen = noiseField(size, 12, 5, 131);
	const rand = randomGenerator(784);
	for (let index = 0; index < relief.length; index++) {
		const x = (index % size) / size;
		const y = Math.floor(index / size) / size;
		const band = Math.sin(Math.PI * 2 * (x + 3 * y + 0.68 * bedding[index] + 0.13 * cracks[index]));
		const vein = Math.max(0, 1 - Math.abs(band) * 14) * Math.max(0, cracks[index] - 0.34);
		const fault = Math.max(0, 1 - 162 * Math.abs(cracks[index] - 0.43)) * Math.max(0, bedding[index] - 0.29);
		const grain = flecks[index] - 0.5;
		const salt = rand() - 0.5;
		const moss = Math.min(1, Math.max(0, (lichen[index] + grain * 0.21 + salt * 0.08 - 0.63) * 9));
		const value = 121 + 68 * (bedding[index] - 0.5) + band * 6 + grain * 79 + salt * 31 + vein * 192 - fault * 175;
		image.data[index * 4] = value - moss * 15;
		image.data[index * 4 + 1] = value - 6 + moss * 2;
		image.data[index * 4 + 2] = value - 13 - moss * 24;
		image.data[index * 4 + 3] = 255;
		relief[index] = bedding[index] * 1.6 + grain * 0.15 + salt * 0.018 - fault * 0.23 + vein * 0.041 + moss * 0.025;
	}
	ctx.putImageData(image, 0, 0);
	return { tile, normal: bumpFromField(relief, size, 6) };
}

// Project each broken face in metres. The old spherical wrap converged at
// the top of every rock and pulled mineral grains into long streaks.
export function dressRock(mesh) {
	const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
	const normals = mesh.getVerticesData(VertexBuffer.NormalKind);
	const tint = mesh.getVerticesData(VertexBuffer.ColorKind);
	if (!tint) return;
	const world = mesh.computeWorldMatrix(true);
	const uvs = new Float32Array((positions.length / 3) * 2);
	const point = new Vector3();
	const local = new Vector3();
	const scale = 1 / 0.82;
	for (let index = 0; index < positions.length / 3; index++) {
		Vector3.FromArrayToRef(positions, index * 3, local);
		Vector3.TransformCoordinatesToRef(local, world, point);
		const nx = Math.abs(normals[index * 3]);
		const ny = Math.abs(normals[index * 3 + 1]);
		const nz = Math.abs(normals[index * 3 + 2]);
		const top = ny >= Math.max(nx, nz);
		uvs[index * 2] = (top || nz > nx ? local.x : local.z) * scale + mesh.position.x;
		uvs[index * 2 + 1] = (top ? local.z : local.y) * scale + mesh.position.z;
		const dry = Math.max(0, Math.min(1, (point.y + 0.035) / 0.16));
		tint[index * 4] *= 0.59 + 0.52 * dry;
		tint[index * 4 + 1] *= 0.68 + 0.47 * dry;
		tint[index * 4 + 2] *= 0.76 + 0.47 * dry;
	}
	// Soften adjacent facets without carrying the light around a sharp break.
	const groups = new Map();
	for (let offset = 0; offset < positions.length; offset += 3) {
		const key = [positions[offset], positions[offset + 1], positions[offset + 2]].map((v) => Math.round(v * 10000)).join(",");
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(offset);
	}
	for (const offsets of groups.values()) {
		const shared = new Vector3();
		for (const offset of offsets) shared.addInPlace(Vector3.FromArray(normals, offset));
		shared.normalize();
		for (const offset of offsets) {
			const n = Vector3.FromArray(normals, offset);
			const influence = Vector3.Dot(n, shared) > 0.18 ? 0.39 : 0.09;
			n.scale(influence)
				.add(shared.scale(1 - influence))
				.normalize()
				.toArray(normals, offset);
		}
	}
	mesh.setVerticesData(VertexBuffer.NormalKind, normals);
	mesh.setVerticesData(VertexBuffer.UVKind, uvs);
	mesh.setVerticesData(VertexBuffer.ColorKind, tint);
}
