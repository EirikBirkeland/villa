// Blacktip reef shark, in metres. +Z is forward. The skin and every fin
// follow the same spine, with a rigid head from the last gill forward.
import { poly } from "./mesh.js";
import { buildFins } from "./reef-fins.js";
import { buildFace } from "./reef-face.js";

const { VertexBuffer, TransformNode } = BABYLON;
const TAU = Math.PI * 2;
const hinge = 0.31;
const lip = 0.464;
const pivot = [0, -0.032, hinge];

// z, half breadth, back height, belly depth. Closely spaced sections at
// both ends let the peduncle tuck in and the rounded nose flatten out.
const stations = [
	[-0.64, 0.016, 0.028, 0.022], [-0.57, 0.023, 0.03, 0.025],
	[-0.49, 0.028, 0.041, 0.032], [-0.37, 0.043, 0.06, 0.046],
	[-0.22, 0.066, 0.088, 0.069], [-0.075, 0.09, 0.109, 0.092],
	[0.085, 0.108, 0.116, 0.11], [0.19, 0.107, 0.109, 0.105],
	[0.26, 0.099, 0.095, 0.091], [hinge, 0.09, 0.083, 0.076],
	[0.37, 0.079, 0.071, 0.059], [0.42, 0.066, 0.054, 0.044],
	[0.452, 0.056, 0.041, 0.035], [0.48, 0.043, 0.031, 0.025],
	[0.502, 0.03, 0.021, 0.016], [0.515, 0.016, 0.011, 0.008],
	[0.52, 0, 0, 0],
];

function profile(z) {
	const i = Math.max(1, stations.findIndex(row => row[0] >= z));
	const a = stations[Math.max(0, i - 2)];
	const b = stations[i - 1];
	const c = stations[i];
	const d = stations[Math.min(stations.length - 1, i + 1)];
	const length = c[0] - b[0];
	const t = (z - b[0]) / length;
	return [1, 2, 3].map(k => {
		const inSlope = (c[k] - a[k]) / (c[0] - a[0]);
		const outSlope = (d[k] - b[k]) / (d[0] - b[0]);
		return b[k] + (c[k] - b[k]) * t * t * (3 - 2 * t)
			+ length * t * (1 - t) * ((1 - t) * inSlope - t * outSlope);
	});
}

function point(z, angle, section = profile(z)) {
	const [width, upper, lower] = section;
	const down = Math.cos(angle);
	return [width * Math.sin(angle), -(down > 0 ? lower : upper) * down, z];
}

// Both lips trace this same curve. Its end closes on the centreline
// underneath the snout, leaving an overhang in front of the teeth.
function gape(z) {
	const t = Math.max(0, (z - hinge) / (lip - hinge));
	return 1.13 * Math.sqrt(Math.max(0, 1 - t * t));
}

function skin(scene, mat, fore, jaw) {
	const sections = [-0.64];
	stations.slice(1).forEach(([end], i) => {
		const start = stations[i][0];
		const count = Math.ceil((end - start) / 0.02);
		for (let j = 1; j <= count; j++) sections.push(j === count ? end : start + (end - start) * j / count);
	});
	const arc = Array.from({ length: 29 }, (_, i) => hinge + (lip - hinge) * Math.sin(i * Math.PI / 56));
	const trunk = sections.filter(z => z <= hinge);
	const back = [...trunk.slice(0, -1), ...arc, ...sections.filter(z => z > lip)];

	function panel(name, rows, count, ventral, parent) {
		const positions = [], uvs = [], indices = [], normals = [];
		rows.forEach((z, row) => {
			const section = profile(z);
			const before = profile(Math.max(-0.64, z - 0.0005));
			const after = profile(Math.min(0.52, z + 0.0005));
			const opening = gape(z);
			for (let j = 0; j <= count; j++) {
				const t = j / count;
				const angle = ventral ? opening * (2 * t - 1) : opening + (TAU - 2 * opening) * t;
				const [x, y] = point(z, angle, section);
				// The chin curves below the teeth and tapers into the lip.
				const fullness = parent === jaw ? 0.012 * Math.sin(Math.PI * (z - hinge) / (lip - hinge)) : 0;
				const chin = fullness * Math.sin(Math.PI * t);
				positions.push(x, y - chin - parent.position.y, z - parent.position.z);
				uvs.push((z + 0.64) / 1.16, Math.abs(angle) / TAU);
				// Analytic normals keep the joins smooth across UVs and at the jaw hinge.
				const [w, upper, lower] = section;
				const nx = Math.sin(angle) * (Math.cos(angle) > 0 ? lower : upper);
				const ny = -Math.cos(angle) * w;
				const [ax, ay] = point(z, angle, before);
				const [bx, by] = point(z, angle, after);
				const span = Math.min(0.52, z + 0.0005) - Math.max(-0.64, z - 0.0005);
				const slope = parent === jaw ? 0.012 * Math.PI / (lip - hinge)
					* Math.cos(Math.PI * (z - hinge) / (lip - hinge)) * Math.sin(Math.PI * t) : 0;
				const nz = -(nx * (bx - ax) + ny * (by - ay)) / span + ny * slope;
				const length = Math.hypot(nx, ny, nz);
				if (length > 0) normals.push(nx / length, ny / length, nz / length);
				else normals.push(0, 0, 1);
				if (!row || !j) continue;
				const k = row * (count + 1) + j;
				indices.push(k - count - 2, k - 1, k - count - 1, k - count - 1, k - 1, k);
			}
		});
		const mesh = poly(scene, name, { positions, indices, uvs, mat, parent });
		mesh.updateVerticesData(VertexBuffer.NormalKind, new Float32Array(normals));
		return mesh;
	}
	const body = panel("sharkBack", back, 64, false, fore);
	const belly = panel("sharkBelly", trunk, 24, true, fore);
	const chin = panel("sharkChin", arc, 24, true, jaw);
	return { body, belly, chin, arc };
}

// Integrate heading along the spine. Each cross section keeps its width
// and follows the tangent, even at the narrow root of the tail.
function backbone(meshes) {
	const count = 320;
	const step = 1.2 / count;
	const x = new Float32Array(count + 1);
	const z = new Float32Array(count + 1);
	const sine = new Float32Array(count + 1);
	const cosine = new Float32Array(count + 1);
	z[0] = 0.2;
	cosine[0] = 1;
	const parts = meshes.map(mesh => {
		const pos = new Float32Array(mesh.getVerticesData(VertexBuffer.PositionKind));
		const norm = new Float32Array(mesh.getVerticesData(VertexBuffer.NormalKind));
		const moving = pos.slice(), rotated = norm.slice();
		// A conservative bound keeps the tail visible at the edge of the camera.
		const box = mesh.getBoundingInfo().boundingBox;
		const margin = new BABYLON.Vector3(0.48, 0, 0.24);
		mesh.setBoundingInfo(new BABYLON.BoundingInfo(box.minimum.subtract(margin), box.maximum.add(margin)));
		return { mesh, pos, norm, moving, rotated };
	});
	return (phase, turn) => {
		const bend = Math.max(-0.41, Math.min(0.41, turn * 0.27));
		for (let i = 1; i <= count; i++) {
			const d = i * step;
			const yaw = 0.56 * d ** 1.55 * Math.sin(phase - 4.8 * d) - bend * d;
			sine[i] = Math.sin(yaw);
			cosine[i] = Math.cos(yaw);
			x[i] = x[i - 1] - step * (sine[i - 1] + sine[i]) / 2;
			z[i] = z[i - 1] - step * (cosine[i - 1] + cosine[i]) / 2;
		}
		for (const { mesh, pos, norm, moving, rotated } of parts) {
			for (let i = 0; i < pos.length; i += 3) {
				const f = (0.2 - pos[i + 2]) / step;
				if (f <= 0) continue;
				const j = Math.floor(f), a = f - j;
				const s = sine[j] + a * (sine[j + 1] - sine[j]);
				const c = cosine[j] + a * (cosine[j + 1] - cosine[j]);
				moving[i] = x[j] + a * (x[j + 1] - x[j]) + c * pos[i];
				moving[i + 2] = z[j] + a * (z[j + 1] - z[j]) - s * pos[i];
				rotated[i] = c * norm[i] + s * norm[i + 2];
				rotated[i + 2] = c * norm[i + 2] - s * norm[i];
			}
			mesh.updateVerticesData(VertexBuffer.PositionKind, moving);
			mesh.updateVerticesData(VertexBuffer.NormalKind, rotated);
		}
	};
}

export function buildReefShark(scene, mats) {
	const root = new TransformNode("shark", scene);
	const fore = new TransformNode("sharkHead", scene);
	fore.parent = root;
	const jaw = new TransformNode("sharkJaw", scene);
	jaw.parent = fore;
	jaw.position.set(...pivot);
	const snout = new TransformNode("sharkSnout", scene);
	snout.parent = fore;
	snout.position.z = 0.52;
	const { body, belly, chin, arc } = skin(scene, mats.sharkSkin, fore, jaw);
	const fins = buildFins(scene, mats, fore);
	const flex = backbone([body, belly, fins]);
	const showTeeth = buildFace(scene, mats, fore, jaw, point, arc, gape);
	function pose(phase, open = 0, turn = 0) {
		fore.rotation.y = 0.028 * Math.sin(phase + 1.2);
		jaw.rotation.x = 0.018 + 0.57 * open;
		showTeeth(open);
		flex(phase, turn);
	}
	pose(0);
	return { root, fore, head: fore, snout, jaw, jawMesh: chin, body, belly, fins, pose };
}
