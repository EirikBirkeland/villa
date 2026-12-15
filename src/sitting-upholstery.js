import { poly } from "./mesh.js";
const { TransformNode, MeshBuilder, Vector3, VertexBuffer } = BABYLON;
const { PI, sin, cos, abs } = Math;

export function place(parent, name, x, y, z, rx = 0, ry = 0, rz = 0) {
	const node = new TransformNode(name, parent.getScene());
	node.parent = parent;
	node.position.set(x, y, z);
	node.rotation.set(rx, ry, rz);
	return node;
}

export function pipe(parent, mat, path, radius, sides = 7) {
	const tube = MeshBuilder.CreateTube("binding", {
		path: path.map(p => Vector3.FromArray(p)),
		radius, tessellation: sides, cap: BABYLON.Mesh.CAP_ALL,
	}, parent.getScene());
	tube.parent = parent;
	tube.material = mat;
	if (mat.name === "sittingTeak") {
		// Follow the bend of the rail with the grain, leaving the ends exposed.
		const uv = tube.getVerticesData(VertexBuffer.UVKind);
		for (let i = 0; i < uv.length; i += 2) {
			const across = uv[i];
			uv[i] = uv[i+1] * 1.32;
			uv[i+1] = across * radius * 8 + 0.23;
		}
		tube.setVerticesData(VertexBuffer.UVKind, uv);
	}
	return tube;
}

function surface(parent, name, mat, stepsAcross, stepsUp, vertex, reverse = false) {
	const positions = [], indices = [], uvs = [], colours = [];
	for (let row = 0; row <= stepsUp; row++) {
		for (let column = 0; column <= stepsAcross; column++) {
			const [x, y, z, u, v, shade] = vertex(column / stepsAcross, row / stepsUp);
			positions.push(x, y, z);
			uvs.push(u, v);
			colours.push(shade, shade, shade, 1);
			if (!row || !column) continue;
			const a = positions.length / 3 - stepsAcross - 3;
			const b = a + 1, c = a + stepsAcross + 1, d = c + 1;
			if (reverse) indices.push(a, b, c, b, d, c);
			else indices.push(a, c, b, b, c, d);
		}
	}
	const mesh = poly(parent.getScene(), name, { positions, indices, uvs, mat, parent, updatable: false });
	mesh.setVerticesData(VertexBuffer.ColorKind, colours);
	return mesh;
}

// A cushion with a boxed edge. Rounded corners follow each row through
// the raised piping, around the hollow seam and up to the seat crown.
export function pad(parent, mat, width, length, depth, radius, seam = true) {
	const rise = depth / 2;
	const roll = Math.min(0.036, depth * 0.22, radius * 0.7);
	const profile = [
		[-rise, roll + 0.018, 0.29], [-rise + roll * 0.28, roll * 0.48, 0.51],
		[-rise + roll, 0, 0.71], [0, -0.004, 0.91],
		[rise - roll, 0, 0.84], [rise - roll * 0.42, roll * 0.22, 0.92],
		[rise - roll * 0.11, roll * 0.66, 0.96], [rise, roll, 1],
	];
	if (seam) profile.splice(4, 0,
		[rise - roll - 0.008, 0.003, 0.37],
		[rise - roll - 0.006, -0.002, 0.74],
		[rise - roll - 0.003, -0.003, 1.05],
	);
	const ring = [];
	for (let corner = 0; corner < 4; corner++) {
		const x = (corner === 0 || corner === 3 ? 1 : -1) * (width / 2 - radius);
		const z = (corner < 2 ? 1 : -1) * (length / 2 - radius);
		for (let step = 0; step <= 6; step++) {
			const a = (corner + step / 6) * PI / 2;
			ring.push([x, z, cos(a), sin(a)]);
		}
		for (let step = 1; step < 12; step++) {
			const run = 1 - 2 * step / 12;
			ring.push(corner % 2 ? [x, z * run, Math.sign(x), 0] : [x * run, z, 0, Math.sign(z)]);
		}
	}
	const positions = [], indices = [], uvs = [], colours = [];
	const count = ring.length;
	function layer(y, inset, shade, size = 1) {
		const start = positions.length / 3;
		ring.forEach(([u, v, dx, dz], index) => {
			const x = size * (u + dx * (radius - inset));
			const z = size * (v + dz * (radius - inset));
			const ripple = (sin(31*x+25*z) + sin(57*x-20*z)) * 0.0012 * size;
			positions.push(x, y + ripple, z);
			uvs.push((x + y * dx) / 0.46, (z + y * dz) / 0.46);
			colours.push(shade, shade, shade, 1);
			const a = start + index, b = start + (index + 1) % count;
			if (start) indices.push(a - count, b - count, a, b - count, b, a);
		});
	}
	for (const row of profile) layer(...row);
	for (const size of [0.87, 0.68, 0.43, 0.2, 0.001]) layer(rise + 0.009 * (1 - size * size), roll, 1, size);
	const last = positions.length / 3 - count;
	for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1);
	const mesh = poly(parent.getScene(), "upholstery", { positions, indices, uvs, mat, parent, updatable: false });
	mesh.setVerticesData(VertexBuffer.ColorKind, colours);
	return mesh;
}

// Loose fill bulges between the two sewn faces. Each face pulls in near
// the corners, with short gathering folds at the seam.
export function pillow(parent, mat, width, height, depth, tailored = false) {
	const power = tailored ? 5 : 2;
	const seed = parent.position.x * 9;
	function point(u, v, face) {
		const edge = (1 - abs(u) ** power) * (1 - abs(v) ** power);
		const stuffed = Math.max(0, edge) ** (tailored ? 0.21 : 0.38);
		const fold = sin(23*u+v+seed) * sin(15*v + u + seed) * edge * Math.exp(-5*edge);
		const sag = tailored ? 0.04 : 0.105;
		const x = u * width * 0.5 * (1 - sag * (1 - v*v));
		const y = v * height * 0.5 * (1 - sag * (1 - u*u)) + 0.006 * sin(u*7 + seed) * v;
		const z = face * depth * 0.5 * (stuffed + fold * 1.4) + 0.009 * sin(4*u + 3*v + seed);
		return [x, y, z, (u+1)*0.5, (v+1)*0.5, (0.53 + 0.47*stuffed + fold) * (1 - 0.44*Math.max(0,-v))];
	}
	for (const side of [-1, 1]) {
		surface(parent, "pillow", mat, 32, 24, (u, v) => point(-cos(u*PI), -cos(v*PI), side), side < 0);
	}
	const border = [];
	for (const edge of [(u) => [u,-1], (v) => [1,v], (u) => [-u,1], (v) => [-1,-v]]) {
		for (let step = 0; step < 28; step++) border.push(point(...edge(step/14-1), 1));
	}
	pipe(parent, mat, [...border, border[0]], 0.0036);
}

export function throwBlanket(parent, { blanket, trim }) {
	const cloth = place(parent, "foldedShawl", 0.68, 0, 0);
	function drape(u, v) {
		const x = (u - 0.5)*0.51 + 0.06*v;
		const ripple = 0.016 + 0.009*sin(21*u+v) + 0.005*sin(38*u-4*v) + 0.002*sin(56*u);
		const distance = v * (0.936 + 0.02*cos(7*u)) - 0.076;
		const angle = Math.min(PI/2, Math.max(0, (distance - 0.47) / 0.083));
		const drop = Math.max(0, distance - 0.47 - PI * 0.083 / 2);
		const y = 0.390 + (0.083 + ripple)*cos(angle) - drop;
		const z = Math.min(0.47, distance) - 0.022 + (0.083 + ripple)*sin(angle) + 0.02*drop;
		return [x, y, z, u, v, 0.68 + 13*ripple];
	}
	blanket.backFaceCulling = false;
	blanket.twoSidedLighting = true;
	for (const edge of [0, 1]) {
		const hem = Array.from({length: 44}, (_, step) => drape(edge,step/43));
		pipe(cloth, trim, hem, 0.002);
	}
	surface(cloth, "shawl", blanket, 52, 45, drape, true);
	for (let step = 0; step < 42; step++) {
		const [x, y, z] = drape(step/41, 1);
		pipe(cloth, trim, [[x,y,z], [x,y-0.015,z], [x+0.006*cos(step),y-0.041-0.007*sin(step),z-0.003]], 0.0028, 4);
	}
}
