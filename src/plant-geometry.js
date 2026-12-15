// Build each material as one mesh, even on a plant with hundreds of leaves.
import { poly } from "./mesh.js";

const { Vector3, VertexBuffer } = BABYLON;
const turn = 2 * Math.PI;

export class Plant {
	positions = [];
	indices = [];
	colors = [];
	uvs = [];

	point(position, [red, green, blue], shade, u = 0.5, v = 0.5) {
		this.uvs.push(u, v);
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

	mesh(scene, mat, name) {
		const mesh = poly(scene, name, { positions: this.positions, indices: this.indices, uvs: this.uvs, mat, updatable: false });
		mesh.setVerticesData(VertexBuffer.ColorKind, this.colors);
		mesh.receiveShadows = true;
		mesh.isPickable = false;
		return mesh;
	}
}

// Each pair is a centre and a radius. Overlap the ends of joining stems.
export function stem(plant, nodes, tint = [0.122, 0.34, 0.028], sides = 6) {
	const direction = nodes.at(-1)[0].subtract(nodes[0][0]).normalize();
	const reference = Math.abs(direction.x) > 0.995 ? Vector3.Up() : Vector3.Right();
	const across = Vector3.Cross(direction, reference).normalize();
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
