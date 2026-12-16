import { poly } from "./mesh.js";
const { TransformNode, Vector3, VertexBuffer } = BABYLON;
export const turn = 2 * Math.PI;

export function joint(parent, name, x = 0, y = 0, z = 0) {
	const node = new TransformNode("frog" + name, parent.getScene());
	node.parent = parent;
	node.position.set(x, y, z);
	return node;
}

// Smooth a list of stations along the length of a muscle or a body.
export function sample(stations, t) {
	const n = stations.length - 1;
	const i = Math.min(n - 1, Math.floor(n * t));
	const a = stations[Math.max(0, i - 1)], b = stations[i];
	const c = stations[i + 1], d = stations[Math.min(n, i + 2)];
	const f = t * n - i;
	return b.map((p, k) => p + f * f * (3 - 2 * f) * (c[k] - p)
		+ 0.5 * f * (1 - f) * ((1 - f) * (c[k] - a[k]) - f * (d[k] - p)));
}

// Wrap a cross section around the long axis. Average the normals along
// the seam while retaining distinct UVs for the two sides.
export function sheet(parent, name, mat, columns, rows, point, { flip = false, closed = true } = {}) {
	const positions = [], indices = [], colors = [], uvs = [];
	for (let row = 0; row <= rows; row++) {
		for (let col = 0; col <= columns; col++) {
			const u = col / columns, v = row / rows;
			const [x, y, z, s = v, t = u, r = 1, g = r, b = r] = point(u, v);
			positions.push(x, y, z);
			colors.push(r, g, b, 1);
			uvs.push(s, t);
			if (!row || !col) continue;
			const d = row * (columns + 1) + col, a = d - columns - 2;
			if (flip) indices.push(a, a + 1, d - 1, a + 1, d, d - 1);
			else indices.push(a, d - 1, a + 1, a + 1, d - 1, d);
		}
	}
	const mesh = poly(parent.getScene(), "frog" + name, { parent, mat, positions, indices, uvs, updatable: false });
	mesh.setVerticesData(VertexBuffer.ColorKind, colors);
	if (closed) {
		const normals = mesh.getVerticesData(VertexBuffer.NormalKind);
		for (let row = 0; row <= rows; row++) {
			for (let c = 0; c < 3; c++) {
				const start = row * (columns + 1) * 3 + c, end = start + columns * 3;
				normals[start] = normals[end] = (normals[start] + normals[end]) * 0.5;
			}
		}
		mesh.setVerticesData(VertexBuffer.NormalKind, normals);
	}
	return mesh;
}

// Sweep a tapered section along a bent path, keeping the cross sections
// parallel through the bends. Positions and radii are in body lengths.
export function muscle(parent, name, mat, points, sides = 14, length = 16, shade = 1) {
	let axis = Vector3.Up(), tangent, across, section;
	return sheet(parent, name, mat, sides, length, (v, t) => {
		if (v === 0) {
			section = sample(points, t);
			const a = sample(points, Math.max(0, t - 0.003));
			const b = sample(points, Math.min(1, t + 0.003));
			tangent = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
			if (Math.abs(Vector3.Dot(axis, tangent)) > 0.995) axis = Vector3.Right();
			across = Vector3.Cross(tangent, axis).normalize();
			axis = Vector3.Cross(across, tangent);
		}
		const [x, y, z, radius, width = radius] = section;
		const a = Math.cos(v * turn) * radius, b = Math.sin(v * turn) * width;
		const dy = a * axis.y + b * across.y;
		const tone = shade * (0.78 + 0.225 * dy / Math.max(0.001, radius));
		return [x + a * axis.x + b * across.x, y + dy, z + a * axis.z + b * across.z,
			t, 0.5 * v + 0.14, tone, tone, tone];
	});
}

export function oval(parent, name, mat, x, y, z, w, h, d, steps = 12, tone = 1) {
	const mesh = sheet(parent, name, mat, steps, Math.ceil(steps * 0.64), (v, u) => {
		const r = Math.sin(Math.PI * u);
		return [w * r * Math.sin(turn * v), -h * r * Math.cos(turn * v), -d * Math.cos(u * Math.PI), u, v, tone];
	});
	mesh.position.set(x, y, z);
	return mesh;
}
