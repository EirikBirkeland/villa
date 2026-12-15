// All measurements here are millimetres. Two radial cuts meet at the origin.
// The back of the wedge follows the rind of a 424 mm wheel.
import { spaceNoise } from "./noise.js";

function boundary(x, y, z) {
	const sides = (Math.abs(x) * 2 + z) / Math.sqrt(5);
	const rind = Math.sqrt(x * x + z * z) - 212;
	return Math.max(sides, rind, -y, y - 78);
}

// Centre and radius of the bubbles split by the three cuts. Let a few open
// on two faces so the silhouette breaks at the edge too.
const eyes = [
	[-7, 75, -41, 8], [19, 79, -73, 12], [-28, 73, -94, 14],
	[-4, 79, -116, 6], [49, 76, -116, 10], [17, 75, -154, 16],
	[-51, 82, -137, 9], [-28, 75, -177, 13], [-64, 77, -176, 6],
	[58, 80, -173, 10], [8, 77, -191, 5], [-70, 72, -143, 9],
	[-13, 41, -26, 8], [-28, 16, -61, 7], [-31, 56, -64, 14],
	[-44, 36, -96, 10], [-61, 56, -119, 7], [-64, 20, -130, 13],
	[-79, 42, -164, 16], [-91, 66, -180, 7], [-89, 15, -178, 5],
	[22, 52, -48, 9], [35, 25, -72, 14], [53, 63, -104, 11],
	[62, 38, -121, 8], [75, 51, -157, 15], [85, 15, -172, 9],
];

// Sample the cheese once for both boards. Negative distances are inside.
// Each bubble affects only the small box surrounding it.
const step = 2.2;
const origin = [-103.5, -5.1, -218.1];
const size = [95, 42, 104];
const [width, height, depth] = size;
const slice = width * height;
function distances() {
	const field = new Float32Array(slice * depth);
	for (let k = 0; k < depth; k++) {
		for (let j = 0; j < height; j++) {
			for (let i = 0; i < width; i++) {
				field[i + width * j + slice * k] = boundary(origin[0] + i * step, origin[1] + j * step, origin[2] + k * step);
			}
		}
	}
	for (const [x, y, z, radius] of eyes) {
		const centre = [x, y, z].map((v, axis) => (v - origin[axis]) / step);
		const reach = radius / step + 2;
		const low = centre.map(v => Math.max(0, Math.floor(v - reach)));
		const high = centre.map((v, axis) => Math.min(size[axis], Math.ceil(v + reach)));
		for (let k = low[2]; k < high[2]; k++) {
			for (let j = low[1]; j < high[1]; j++) {
				for (let i = low[0]; i < high[0]; i++) {
					const index = i + width * j + slice * k;
					const dx = (i - centre[0]) * step;
					const dy = (j - centre[1]) * step * 1.08;
					const dz = (k - centre[2]) * step;
					const uneven = 1.2 * (spaceNoise(i, j, k, 3.5, 87) - 0.5);
					field[index] = Math.max(field[index], radius + uneven - Math.sqrt(dx * dx + dy * dy + dz * dz));
				}
			}
		}
	}
	return field;
}

// Surface nets. Where a cell straddles the surface, average the crossings
// on its twelve edges. Each crossed edge joins the four cells around it.
function cutWedge() {
	const field = distances();
	const cells = new Int32Array(field.length);
	const strides = [1, width, slice];
	const corners = [0, 1, width, width + 1, slice, slice + 1, slice + width, slice + width + 1];
	const positions = [], uvs = [], indices = [], colors = [];
	function cell(index, i, j, k) {
		const inside = field[index] < 0;
		let uniform = true;
		for (const offset of corners) {
			if ((field[index + offset] < 0) !== inside) {
				uniform = false;
				break;
			}
		}
		if (uniform) return;
		cells[index] = positions.length / 3;
		let hits = 0;
		const sum = [0, 0, 0];
		for (let axis = 0; axis < 3; axis++) {
			const along = strides[axis];
			const across = strides[(axis + 1) % 3];
			const up = strides[(axis + 2) % 3];
			for (let side = 0; side < 4; side++) {
				const right = side % 2;
				const high = side >> 1;
				const start = index + across * right + up * high;
				const a = field[start], b = field[start + along];
				if ((a < 0) === (b < 0)) continue;
				sum[axis] += a / (a - b);
				sum[(axis + 1) % 3] += right;
				sum[(axis + 2) % 3] += high;
				hits++;
				if (side !== 0) continue;
				const p = cells[index], q = cells[index - across];
				const r = cells[index - across - up], s = cells[index - up];
				if (inside) indices.push(p, r, q, p, s, r);
				else indices.push(p, q, r, p, r, s);
			}
		}
		const x = origin[0] + step * (i + sum[0] / hits);
		const y = origin[1] + step * (j + sum[1] / hits);
		const z = origin[2] + step * (k + sum[2] / hits);
		positions.push(x / 1000, y / 1000, z / 1000);
		uvs.push((x + 0.35 * y) / 90, (z + 0.91 * y) / 90);

		// The rim darkens from straw to amber. Light falls off inside each hollow.
		const grain = spaceNoise(x, y, z, 8, 331);
		const rim = Math.min(1, Math.max(0, (Math.hypot(x, z) - 206 + grain * 2) / 5));
		const light = (0.9 + grain * 0.15) * (0.22 + 0.78 * Math.exp(boundary(x, y, z) / 7));
		colors.push(light * (1 - rim * 0.28), light * (1 - rim * 0.59), light * (1 - rim * 0.81), 1);
	}
	for (let k = 0; k < depth - 1; k++) {
		for (let j = 0; j < height - 1; j++) {
			for (let i = 0; i < width - 1; i++) cell(i + width * j + slice * k, i, j, k);
		}
	}
	return { positions, indices, uvs, colors };
}

let wedge;
export function swissCheese() {
	if (!wedge) wedge = cutWedge();
	return wedge;
}
