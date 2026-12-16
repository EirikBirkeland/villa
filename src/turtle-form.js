// Drawing units are millimetres. Babylon nodes and vertex positions use metres.
const { TransformNode, Vector3, VertexData, Mesh } = BABYLON;

export function joint(scene, parent, name, x = 0, y = 0, z = 0) {
	const node = new TransformNode("turtle" + name, scene);
	node.parent = parent;
	node.position.set(x / 1000, y / 1000, z / 1000);
	return node;
}

export const mix = (a, b, t) => a.map((channel, index) => channel + (b[index] - channel) * t);
export const shade = (colour, amount) => colour.map(value => value * amount);

export function smooth(t) {
	const s = Math.max(0, Math.min(1, t));
	return s * s * (3 - 2 * s);
}

// One mesh per moving part. Each point supplies a colour and optionally its
// own texture coordinates. The default is for the small scales on the skin.
export function form(scene, parent, name, mat) {
	const data = new VertexData();
	const positions = data.positions = [];
	const indices = data.indices = [];
	data.colors = [];
	data.uvs = [];
	data.normals = [];

	function patch(rows, columns, point, close = false) {
		const first = positions.length / 3;
		const stride = close ? columns : columns + 1;
		for (let row = 0; row <= rows; row++) {
			for (let column = 0; column < stride; column++) {
				const [x, y, z, colour, u = x / 20, v = (z + y * 0.72) / 20] = point(row / rows, column / columns, row, column);
				positions.push(x / 1000, y / 1000, z / 1000);
				data.colors.push(...colour, 1);
				data.uvs.push(u, v);
				if (row === 0 || column === columns) continue;
				const a = first + (row - 1) * stride + column;
				const b = first + (row - 1) * stride + (column + 1) % stride;
				indices.push(a, a + stride, b, b, a + stride, b + stride);
			}
		}
	}

	// Elliptical cross sections. The first axis is carried along the curve
	// so even a folded ankle retains its orientation.
	function tube(path, sides = 12, tint = null) {
		let up = Vector3.Up();
		let distance = 0;
		const rings = path.map(([x, y, z, width, height, colour], index) => {
			const a = path[Math.max(0, index - 1)];
			const b = path[Math.min(path.length - 1, index + 1)];
			const tangent = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
			const side = Vector3.Cross(up, tangent);
			if (side.lengthSquared() < 1e-6) side.set(1, 0, 0);
			side.normalize();
			up = Vector3.Cross(tangent, side);
			distance += Math.hypot(x - a[0], y - a[1], z - a[2]);
			return { x, y, z, across: side.scale(width), rise: up.scale(height), colour, distance };
		});
		patch(path.length - 1, sides, (t, around, index) => {
			const { x, y, z, across, rise, colour, distance } = rings[index];
			const s = Math.cos(around * Math.PI * 2);
			const h = Math.sin(around * Math.PI * 2);
			return [
				x + across.x * s + rise.x * h, y + across.y * s + rise.y * h, z + across.z * s + rise.z * h,
				tint ? tint(colour, h, s, t, index) : colour, distance / 16, around * 2,
			];
		}, true);
	}

	function ball(x, y, z, wide, high, deep, colour, steps = 14) {
		patch(Math.ceil(steps / 2), steps, (t, around) => {
			const angle = t * Math.PI;
			const s = Math.sin(angle);
			return [
				x + Math.cos(around * Math.PI * 2) * s * wide, y + Math.sin(around * Math.PI * 2) * s * high,
				z - Math.cos(angle) * deep, colour, around, t,
			];
		}, true);
	}

	function mesh() {
		const result = new Mesh("turtle" + name, scene);
		VertexData.ComputeNormals(positions, indices, data.normals);
		data.applyToMesh(result);
		result.material = mat;
		result.parent = parent;
		return result;
	}
	return { patch, tube, ball, mesh };
}
