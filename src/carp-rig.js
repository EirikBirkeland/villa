// Longitudinal stations t are measured from the lips (0) to the tail tips
// (1). Build in body lengths, then fit all surfaces to one moving centreline.
import { poly } from "./mesh.js";

const { VertexBuffer, BoundingInfo, Vector3 } = BABYLON;
const samples = 256;

function spine() {
	const x = new Float32Array(samples + 2), z = x.slice();
	const sine = x.slice(), cosine = x.slice();
	cosine[0] = 1;
	z[0] = 0.5;

	function swim({ phase, beat, bend }) {
		for (let i = 1; i <= samples + 1; i++) {
			const t = i / samples;
			// The skull holds its heading. The bend passes into the narrow
			// tailstock, then the trailing edge follows a fraction later.
			const s = Math.max(0, (t - 0.215) / 0.785);
			const wave = (0.065 + 0.83 * beat) * s ** 1.48;
			const angle = 1.08 * bend * s + wave * Math.sin(phase - 5.2 * s - 1.3 * s ** 6);
			sine[i] = Math.sin(angle);
			cosine[i] = Math.cos(angle);
			x[i] = x[i - 1] - (sine[i] + sine[i - 1]) / (2 * samples);
			z[i] = z[i - 1] - (cosine[i] + cosine[i - 1]) / (2 * samples);
		}
	}
	function place(point, out, offset, long) {
		const t = point.t;
		const d = Math.max(t, 0) * samples;
		const i = Math.floor(d), f = d - i;
		const cos = cosine[i] + f * (cosine[i + 1] - cosine[i]);
		const sin = sine[i] + f * (sine[i + 1] - sine[i]);
		out[offset] = long * (x[i] + f * (x[i + 1] - x[i]) + point.x * cos);
		out[offset + 1] = long * point.y;
		out[offset + 2] = long * (z[i] + f * (z[i + 1] - z[i]) - point.x * sin - Math.min(t, 0));
	}
	return { place, swim };
}

// Neighbours along each direction of the sheet give two tangents and
// therefore the normal. Wrap them across the UV seam on closed rings.
// This visits each vertex once, even on the fin rays shared by six faces.
function surfaceNormals(positions, normals, neighbours) {
	for (let k = 0, i = 0; k < neighbours.length; k += 4, i += 3) {
		const left = neighbours[k], right = neighbours[k+1];
		const above = neighbours[k+2], below = neighbours[k+3];
		const x = positions[below] - positions[above];
		const y = positions[below+1] - positions[above+1];
		const z = positions[below+2] - positions[above+2];
		const u = positions[right] - positions[left];
		const v = positions[right+1] - positions[left+1];
		const w = positions[right+2] - positions[left+2];
		const nx = y*w - z*v, ny = z*u - x*w, nz = x*v - y*u;
		const sq = nx*nx + ny*ny + nz*nz;
		if (sq < 1e-20) continue;
		const scale = 1 / Math.sqrt(sq);
		normals[i] = nx * scale;
		normals[i+1] = ny * scale;
		normals[i+2] = nz * scale;
	}
}

export function carpRig(scene, root, long, skin) {
	const backbone = spine();
	const batches = new Map();
	function sheet(key, name, columns, rows, point, { flip = false, closed = false } = {}) {
		const mat = skin[key];
		if (!batches.has(mat)) batches.set(mat, {
			name, points: [], indices: [], uvs: [], neighbours: [],
		});
		const { points, indices, uvs, neighbours } = batches.get(mat);
		const start = points.length, stride = columns + 1;
		for (let row = 0; row <= rows; row++) {
			for (let column = 0; column <= columns; column++) {
				const u = column / columns, v = row / rows;
				const p = point(u, v);
				const i = start + row * stride + column;
				const left = column ? i - 1 : closed ? i + columns - 1 : i;
				const right = column < columns ? i + 1 : closed ? i - columns + 1 : i;
				const above = row ? i - stride : i;
				const below = row < rows ? i + stride : i;
				if (flip) neighbours.push(3*right, 3*left, 3*above, 3*below);
				else neighbours.push(3*left, 3*right, 3*above, 3*below);
				// Keep the same fields in the same order on every point the fish moves.
				points.push({ x: p.x, y: p.y, t: p.t, move: p.move ?? null });
				uvs.push(p.u ?? u, p.v ?? v);
				if (row && column) {
					const d = points.length - 1, a = d - columns - 2;
					const b = a + 1, c = d - 1;
					if (flip) indices.push(a, c, b, b, c, d);
					else indices.push(a, b, c, b, d, c);
				}
			}
		}
	}
	// A material's pieces share one draw, including left and right fins.
	function build() {
		const moving = [];
		const parts = {};
		backbone.swim({ phase: 0, beat: 0, bend: 0 });
		for (const [mat, batch] of batches) {
			const { name, points, indices, uvs } = batch;
			const positions = new Float32Array(points.length * 3);
			const animated = points.some(p => p.t > 0.215 || p.move);
			points.forEach((p, i) => backbone.place(p, positions, i * 3, long));
			const mesh = poly(scene, root.name + name, { positions, indices, uvs, mat, parent: root, updatable: animated });
			parts[name] = mesh;
			if (!animated) continue;
			const normals = new Float32Array(mesh.getVerticesData(VertexBuffer.NormalKind));
			const neighbours = new Uint16Array(batch.neighbours);
			// Include even a full tail sweep in the frustum test.
			const box = mesh.getBoundingInfo().boundingBox;
			const margin = new Vector3(0.46, 0.09, 0.34).scaleInPlace(long);
			mesh.setBoundingInfo(new BoundingInfo(box.minimum.subtract(margin), box.maximum.add(margin)));
			moving.push(state => {
				for (let i = 0; i < points.length; i++) {
					const p = points[i];
					if (p.move) p.move(p, state);
					backbone.place(p, positions, i * 3, long);
				}
				surfaceNormals(positions, normals, neighbours);
				mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
				mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
			});
		}
		function pose({ phase = 0, beat = 0, bend = 0, gulp = 0, breath = 0 }) {
			const pulse = (1 + Math.sin(breath)) * 0.5;
			const state = {
				phase, beat, bend, breath,
				open: gulp + (1 - gulp) * 0.13 * pulse,
				flare: (1 + Math.sin(breath - 1.55)) * 0.5 + gulp * 0.6,
			};
			backbone.swim(state);
			for (const deform of moving) deform(state);
		}
		pose({});
		return { pose, parts };
	}
	return { sheet, build };
}
