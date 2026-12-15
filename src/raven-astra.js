// Astra raven. Coordinates are millimetres from the feet, with the bill pointing along +Z.
// Each moving part has one mesh per finish. A whole row of feathers shares a draw call.
import { poly, sphere } from "./mesh.js";
import { randomGenerator } from "./noise.js";

const { TransformNode, Vector3, VertexBuffer, Color3, PBRMaterial } = BABYLON;
const point = (x, y, z) => new Vector3(x, y, z);
const up = point(0, 1, 0);
const right = point(1, 0, 0);
const forward = point(0, 0, 1);
const mix = Vector3.Lerp;
const cross = Vector3.Cross;

function joint(scene, name, parent, position) {
	const node = new TransformNode("ravenAstra" + name, scene);
	node.parent = parent;
	node.position.copyFrom(position);
	return node;
}

// Interpolate between measured cross sections. The end rings are deliberately very small.
function profile(rows, t) {
	const index = Math.min(rows.length - 2, Math.floor(t));
	const u = t - index;
	const previous = rows[Math.max(0, index - 1)];
	const next = rows[Math.min(rows.length - 1, index + 2)];
	return rows[index].map((a, column) => {
		const b = rows[index + 1][column];
		const leave = (b - previous[column]) * 0.5;
		const arrive = (next[column] - a) * 0.5;
		return a + u * (leave + u * (3 * (b - a) - 2 * leave - arrive + u * (2 * (a - b) + leave + arrive)));
	});
}

class Surface {
	positions = [];
	indices = [];
	colors = [];

	// A section has a centre and two radii. Choose the winding from the first section
	// so mirrored wings and curved toes always have outward normals.
	sweep(rings, sides, shade = 1) {
		const first = this.positions.length / 3;
		const [centre, a, b] = rings[0];
		const reverse = Vector3.Dot(cross(a, b), rings[1][0].subtract(centre)) < 0;
		const face = (i, j, k) => {
			if (reverse) this.indices.push(i, j, k);
			else this.indices.push(i, k, j);
		};
		rings.forEach(([origin, width, height, tone = 1], row) => {
			const start = first + row * sides;
			for (let i = 0; i < sides; i++) {
				const angle = 2 * Math.PI * i / sides;
				const vertex = origin.add(width.scale(Math.cos(angle))).add(height.scale(Math.sin(angle)));
				this.positions.push(vertex.x, vertex.y, vertex.z);
				const value = shade * tone;
				this.colors.push(value, value, value, 1);
				if (!row) continue;
				const here = start + i;
				const next = start + (i + 1) % sides;
				face(here - sides, next - sides, here);
				face(next - sides, next, here);
			}
		});
		const last = first + (rings.length - 1) * sides;
		for (let i = 1; i < sides - 1; i++) {
			face(first, first + i + 1, first + i);
			face(last, last + i, last + i + 1);
		}
	}

	tube(rows, sides = 8, shade = 1) {
		const path = rows.map(([x, y, z]) => point(x, y, z));
		let across = right;
		const rings = path.map((centre, i) => {
			const tangent = path[Math.min(i + 1, path.length - 1)].subtract(path[Math.max(0, i - 1)]).normalize();
			if (Math.abs(Vector3.Dot(across, tangent)) > 0.98) across = up;
			const normal = cross(tangent, across).normalize();
			across = cross(normal, tangent);
			const radius = rows[i][3];
			return [centre, across.scale(radius), normal.scale(radius)];
		});
		this.sweep(rings, sides, shade);
	}

	// The vane bows away from the surface before its tip sweeps back. Short pointed
	// hackles and broad flight feathers have different outlines along the shaft.
	feather(start, bend, end, normal, width, depth, shade, pointed = false) {
		const across = cross(end.subtract(start), normal).normalize();
		const outline = pointed ? [0.25, 0.87, 1, 0.8, 0.46, 0.18, 0.015] : [0.28, 0.62, 0.91, 1, 0.99, 0.96, 0.87, 0.24];
		const rings = outline.map((size, i) => {
			const t = i / (outline.length - 1);
			const centre = mix(mix(start, bend, t), mix(bend, end, t), t);
			return [centre, across.scale(width * size), normal.scale(depth * size), 0.58 + 0.42 * t];
		});
		this.sweep(rings, 8, shade);
	}

	finish(scene, name, parent, mat) {
		const mesh = poly(scene, "ravenAstra" + name, {
			positions: this.positions, indices: this.indices, parent, mat, updatable: false,
		});
		mesh.setVerticesData(VertexBuffer.ColorKind, this.colors);
		return mesh;
	}
}

function plumage(scene, mats) {
	// A soft blue reflection across charcoal, with a narrower highlight on the quills.
	const make = (name, color, roughness, shine) => {
		const mat = new PBRMaterial("astra" + name, scene);
		mat.albedoColor = new Color3(...color);
		mat.metallic = 0.22;
		mat.metallicF0Factor = shine;
		mat.roughness = roughness;
		mat.specularIntensity = shine;
		mat.emissiveColor = mat.albedoColor.scale(0.36);
		return mat;
	};
	return {
		down: make("Down", [0.005, 0.006, 0.009], 0.68, 0.18),
		vane: make("Vane", [0.007, 0.009, 0.014], 0.51, 0.28),
		quill: make("Quill", [0.005, 0.006, 0.011], 0.43, 0.32),
		horn: mats.ravenBill,
		iris: make("Iris", [0.026, 0.014, 0.008], 0.22, 0.7),
		pupil: make("Pupil", [0.001, 0.001, 0.002], 0.12, 1),
	};
}

// The breast and nape follow the same rings as the tips of the small contour feathers.
// Each row is height, back, front, half width.
const trunk = [
	[83, -7, 8, 2], [91, -44, 51, 32], [107, -96, 85, 47],
	[130, -148, 113, 56], [151, -168, 130, 61], [169, -154, 139, 63],
	[191, -99, 143, 62], [211, -35, 147, 56], [229, 14, 147, 49],
	[245, 54, 145, 41], [260, 78, 139, 31], [269, 96, 124, 14], [271, 108, 111, 1],
];
const skull = [
	[-51, -25, 10, 6], [-42, -38, 24, 24], [-27, -48, 36, 34],
	[-9, -52, 45, 39], [7, -51, 45, 39], [22, -43, 38, 35],
	[33, -32, 29, 27], [39, -21, 18, 17], [42, -5, 2, 3],
];

function contour(rows, t, angle) {
	const [y, back, front, width] = profile(rows, t);
	return point(Math.sin(angle) * width, y, (back + front + Math.cos(angle) * (front - back)) / 2);
}

function core(rows, surface) {
	const rings = [];
	for (let t = 0; t <= rows.length - 1; t += 0.5) {
		const [y, back, front, width] = profile(rows, t);
		rings.push([point(0, y, (back + front) / 2), right.scale(width), forward.scale((front - back) / 2)]);
	}
	surface.sweep(rings, 40);
}

function breast(scene, body, mat, rand) {
	const torso = new Surface();
	core(trunk, torso);
	torso.finish(scene, "Breast", body, mat.down);

	const bib = new Surface();
	for (let row = 0; row < 8; row++) {
		const top = 3.2 + row * 0.91;
		const count = 17 + row;
		for (let i = 0; i < count; i++) {
			const a = ((i + (row % 2) * 0.43) / (count - 1) - 0.5) * 2.55;
			const normal = point(Math.sin(a), 0, Math.cos(a));
			const tip = top - 1.35 - rand() * 0.48;
			const start = contour(trunk, top, a).subtract(normal.scale(3));
			const end = contour(trunk, tip, a * 1.1).add(normal.scale(2 + rand() * 4));
			const bend = contour(trunk, (top + tip) / 2, a * 1.04).add(normal.scale(4));
			bib.feather(start, bend, end, normal, 5.5 + rand() * 3, 1.8, 0.62 + rand() * 0.44, true);
		}
	}
	bib.finish(scene, "Bib", body, mat.down);
}

// Point the crown and mantle feathers down the back. Sample the same skin as the core
// so the silhouette stays continuous as the head turns.
function mantle(scene, parent, rows, mat, rand, head) {
	const feathers = new Surface();
	const count = head ? 7 : 10;
	for (let row = 0; row < count; row++) {
		const top = head ? 7.8 - row * 0.8 : 10.5 - row * 0.7;
		const drop = head ? 1.9 : 1.36;
		for (let i = -10; i <= 10; i++) {
			const angle = Math.PI + (i + rand() * 0.65) * 0.142;
			const normal = point(Math.sin(angle), 0.7, Math.cos(angle)).normalize();
			const start = contour(rows, top, angle).subtract(normal.scale(2));
			const end = contour(rows, top - drop - rand() * 0.22, angle).add(normal.scale(2 + rand() * 3));
			const bend = contour(rows, top - drop * 0.55, angle).add(normal.scale(head ? 4 : 7));
			feathers.feather(start, bend, end, normal, head ? 4 : 8, head ? 1.3 : 2.4, 0.49 + rand() * 0.5, true);
		}
	}
	feathers.finish(scene, head ? "Nape" : "Mantle", parent, mat.down);
}

function forehead(scene, head, mat, rand) {
	const cap = new Surface();
	// Fine overlapping feathers comb back from the nose and around the eye.
	for (let row = 0; row < 5; row++) {
		for (let i = -19; i <= 19; i++) {
			const a = (i + rand() * 0.52) * 0.082;
			const normal = point(Math.sin(a), 0.85, Math.cos(a)).normalize();
			const top = 4.55 + 0.58 * row + rand() * 0.2;
			const start = contour(skull, top - 0.65, a).subtract(normal.scale(4));
			const bend = contour(skull, top + 0.14, a * 1.15).add(normal.scale(2.6));
			const end = contour(skull, top + 0.97 + rand() * 0.32, a * 1.42).add(normal.scale(1.4));
			cap.feather(start, bend, end, normal, 3.5, 0.68, 0.69 + rand() * 0.32, true);
		}
	}
	cap.finish(scene, "Cap", head, mat.down);
}

function face(scene, head, mat, rand) {
	const crown = new Surface();
	core(skull, crown);
	crown.finish(scene, "Crown", head, mat.down);

	forehead(scene, head, mat, rand);
	const fringe = new Surface();
	// The long, loose throat feathers turn with the head. They lift together during a call.
	const throat = joint(scene, "Throat", head, point(0, -21, 22));
	const hackles = new Surface();
	for (let layer = 0; layer < 3; layer++) {
		for (let i = -12; i <= 12; i++) {
			const a = (i + rand() * 0.55) * 0.105;
			const normal = point(Math.sin(a), 0, Math.cos(a));
			const base = point(28 * normal.x, 7 + layer * 5, -21 + 29 * normal.z);
			const bend = point(42 * normal.x, -14, -15 + (38 + layer * 3) * normal.z);
			const end = point(45 * normal.x, -48 + layer * 8 + 13 * Math.abs(a) - rand() * 15, -21 + (45 + rand() * 6) * normal.z);
			hackles.feather(base, bend, end, normal, 4.5 + rand() * 2, 1.7, 0.42 + rand() * 0.45, true);
		}
	}
	hackles.finish(scene, "Hackles", throat, mat.down);

	const eyes = [];
	for (const side of [-1, 1]) {
		const eye = joint(scene, "Eye" + side, head, point(34.8 * side, 5, 17));
		eye.rotation.y = -side * 0.47;
		eyes.push(eye);
		const lens = (name, x, w, h, d, material) => sphere(scene, "ravenAstra" + name + side, {
			parent: eye, px: x * side, diameterX: w, diameterY: h, diameterZ: d, mat: material, segments: 14,
		});
		lens("Rim", 0, 8, 16, 19, mat.horn);
		lens("Iris", 1.5, 8, 12.2, 13, mat.iris);
		lens("Pupil", 3.4, 5, 9.8, 10, mat.pupil);

		const outward = point(side, 0, 0);
		// A lowered brow flowing back into the ear coverts.
		for (let i = 0; i < 9; i++) {
			const y = 9 + i * 1.35;
			fringe.feather(point(side * 18, y - 3, 33), point(side * (44 - i * 0.8), y + 2, 13),
				point(side * (36 - i * 0.85), y + 3 + rand() * 4, -18 - i), outward, 4, 2.6, 0.8, true);
		}
		for (let i = 0; i < 29; i++) {
			const y = -25 + i * 1.35;
			fringe.feather(point(side * 28, y, y > -5 ? 9 : 24), point(side * 48, y - 3, -5),
				point(side * (28 + rand() * 6), y - 11 - rand() * 8, -32 - rand() * 9),
				outward, 4.5, 1.8, 0.55 + rand() * 0.42, true);
		}
	}
	// Bristles lie on the bill, reaching forward from the forehead.
	for (let i = -14; i <= 14; i++) {
		const a = (i + rand() * 0.55) / 14;
		fringe.feather(point(a * 21, 21 - a * a * 13, 26), point(a * 19, 17 - a * a * 16, 46),
			point(a * 14, 12 - a * a * 16, 56 - Math.abs(a) * 10 + rand() * 10), up, 2.2, 1.4, 0.6 + rand() * 0.4, true);
	}
	fringe.finish(scene, "Cheeks", head, mat.down);
	return { eyes, throat };
}

function bill(scene, head, mat) {
	const jaw = joint(scene, "Jaw", head, point(0, -9, 23));
	// Distance forward, top, bottom, half width. The curved upper bill hangs over the lower tip.
	function mandible(name, parent, rows, offset) {
		const surface = new Surface();
		const rings = [];
		for (let t = 0; t <= rows.length - 1; t += 0.5) {
			const [z, top, bottom, width] = profile(rows, t);
			rings.push([point(0, (top + bottom) / 2, z).subtract(offset), right.scale(width), up.scale((top - bottom) / 2)]);
		}
		surface.sweep(rings, 24);
		surface.finish(scene, name, parent, mat.horn);
	}
	mandible("Bill", head, [
		[20, 10, -9, 15], [36, 15, -9, 18], [55, 13, -8, 14], [79, 9, -8, 10],
		[96, 3, -10, 7], [108, -5, -13, 4.5], [114, -12, -17, 2.5], [116, -19, -20, 0.5],
	], Vector3.Zero());
	mandible("LowerBill", jaw, [
		[21, -7, -22, 14], [41, -8, -23, 15], [62, -7, -21, 12],
		[83, -7, -17, 8], [103, -10, -15, 4], [111, -12, -14.8, 0.6],
	], jaw.position);
	return jaw;
}

// The shoulder rolls over the flank. Each row is Z, X, Y, half width and half height.
const wingShape = [
	[93, 39, 196, 2, 4], [80, 45, 193, 16, 29], [50, 49, 185, 24, 46],
	[7, 47, 178, 29, 48], [-43, 43, 172, 27, 41], [-94, 38, 165, 22, 31],
	[-136, 31, 154, 15, 17], [-174, 24, 143, 4, 4],
];

function wing(scene, body, side, mat, rand) {
	const shoulder = point(41 * side, 201, 56);
	const node = joint(scene, "Wing" + side, body, shoulder);
	const folded = joint(scene, "Elbow" + side, node, Vector3.Zero());
	function section(t) {
		const [z, x, y, wide, high] = profile(wingShape, t);
		return [point(x * side, y, z).subtract(shoulder), right.scale(wide * side), point(-high * 0.25 * side, high, 0)];
	}
	const arm = new Surface();
	const rings = [];
	for (let t = 0; t <= 7; t += 0.5) rings.push(section(t));
	arm.sweep(rings, 28);
	arm.finish(scene, "Shoulder" + side, folded, mat.down);

	// Lay the coverts down in staggered rows. Each tip clears the row below it.
	function onWing(t, a, lift) {
		const [centre, width, height] = section(t);
		return centre.add(width.scale(Math.cos(a))).add(height.scale(Math.sin(a)))
			.add(point(side * Math.cos(a), Math.sin(a), 0).scale(lift));
	}
	const coverts = new Surface();
	for (let row = 0; row < 5; row++) {
		const start = 0.45 + row * 0.85;
		for (let i = 0; i < 13; i++) {
			const a = (i - 5.6 + row % 2 * 0.5) * 0.25;
			const end = start + 1.8 + row * 0.12 + rand() * 0.28;
			const normal = point(side * Math.cos(a), Math.sin(a), 0);
			coverts.feather(onWing(start, a, -1), onWing((start + end) / 2, a - 0.04, 9),
				onWing(end, a - 0.15, 2 + rand() * 3), normal, 8 + rand() * 3, 2.7, 0.48 + rand() * 0.58);
		}
	}
	coverts.finish(scene, "Coverts" + side, folded, mat.vane);

	const primaries = new Surface();
	for (let i = 0; i < 9; i++) {
		const f = i / 8;
		const start = onWing(3.4, f * 1.9 - 1.2, -6);
		const bend = point(side * (63 - 21 * f), 132 + 55 * f, -140).subtract(shoulder);
		const end = point(side * (33 - f * 27), 108 + f * 32, -237 + f * 65).subtract(shoulder);
		primaries.feather(start, bend, end, point(side * 0.8, 0.6, 0), 11, 2.4, 0.68 + rand() * 0.4);
	}
	primaries.finish(scene, "Primaries" + side, folded, mat.quill);
	// Separate the long outer feathers in flight. They fold inside the wing at rest.
	const wrist = joint(scene, "Wrist" + side, node, Vector3.Zero());
	const spread = new Surface();
	for (let i = 0; i < 17; i++) {
		const f = i / 16;
		const x = 4 + f * 342;
		const z = -175 + 31 * f + 126 * Math.pow(f, 4);
		const base = point(side * (x * 0.65), -18, 24);
		const tip = point(side * (x + 121 * Math.pow(f, 2)), -48 + 8 * f, z);
		const bend = mix(base, tip, 0.55).add(point(0, -8, 5));
		spread.feather(base, bend, tip, up, 31 - 11 * f, 3.2, 0.97 - 0.38 * f);
	}
	spread.finish(scene, "Flight" + side, wrist, mat.quill);
	wrist.setEnabled(false);
	return { node, side, folded, wrist };
}

function tailFan(scene, body, mat) {
	const tail = joint(scene, "Tail", body, point(0, 151, -102));
	const fan = new Surface();
	for (let i = 0; i < 12; i++) {
		const f = (i - 5.5) / 5.5;
		const edge = Math.abs(f);
		fan.feather(point(16 * f, -edge * 11, 0), point(30 * f, -22 - edge * 11, -100),
			point(39 * f, -55 - edge * 4, -192 + edge * 22), up, 12, 3.1, 1 - edge * 0.36);
	}
	fan.finish(scene, "TailFan", tail, mat.quill);
	return tail;
}

function feet(scene, body, mat) {
	const shanks = new Surface();
	const claws = new Surface();
	const trousers = new Surface();
	const ankles = joint(scene, "Legs", body, point(0, 89, -24));
	for (const side of [-1, 1]) {
		const x = side * 33;
		trousers.tube([[x, 128, 19, 22], [x, 106, 4, 24], [x, 85, -16, 20], [x, 70, -30, 12], [x, 68, -32, 7]], 18);
		shanks.tube([[x, -8, -4, 7], [x, -17, -9, 8.5], [x, -25, -7, 6], [x, -66, 16, 5.4], [x, -79, 22, 8], [x, -84, 24, 5]], 12);
		for (const toe of [-1, 0, 1, 2]) {
			const back = toe === 2;
			const reach = back ? -34 : toe === 0 ? 49 : 36;
			const spread = back ? -5 : toe * 20;
			const digit = (t, y, radius) => [x + spread * t, y - 89, 24 + reach * t, radius];
			shanks.tube([digit(0, 9, 4.6), digit(0.3, 5.5, 4), digit(0.58, 4, 3.2),
				digit(0.78, 5, 3.6), digit(0.98, 5, 2.5)], 10);
			claws.tube([digit(0.92, 5, 2.9), digit(1.06, 5.3, 2), digit(1.16, 3.5, 1.2), digit(1.22, 0.2, 0.16)]);
		}
	}
	trousers.finish(scene, "Thighs", body, mat.down);
	shanks.finish(scene, "Shanks", ankles, mat.horn);
	claws.finish(scene, "Claws", ankles, mat.pupil);
	return ankles;
}

export function buildRavenAstra(scene, mats, { long = 0.52 } = {}) {
	const rand = randomGenerator(631);
	const root = new TransformNode("ravenAstra", scene);
	const body = joint(scene, "Body", root, Vector3.Zero());
	body.scaling.setAll(long / 520);
	const mat = plumage(scene, mats);
	breast(scene, body, mat, rand);
	const head = joint(scene, "Head", body, point(0, 245, 116));
	const { eyes, throat } = face(scene, head, mat, rand);
	const jaw = bill(scene, head, mat);
	mantle(scene, head, skull, mat, rand, true);
	mantle(scene, body, trunk, mat, rand, false);
	const wings = [-1, 1].map(side => wing(scene, body, side, mat, rand));
	const tail = tailFan(scene, body, mat);
	const ankles = feet(scene, body, mat);

	function pose(time, call = 0, spread = 0) {
		const blink = Math.max(0, 1 - Math.abs(time % 5.83 - 4.8) * 13);
		for (const eye of eyes) eye.scaling.y = 1 - blink * 0.96;
		jaw.rotation.x = 0.32 * call;
		throat.rotation.x = -0.2 * call - 0.025 * Math.sin(time * 3.2);
		ankles.rotation.x = spread * 1.44;
		for (const { side, node, folded, wrist } of wings) {
			node.rotation.z = side * spread * (0.15 + Math.sin(time * 25) * 0.75);
			wrist.setEnabled(spread > 0);
			wrist.rotation.y = side * (1 - spread) * 1.35;
			wrist.scaling.setAll(Math.max(0.001, spread));
			folded.rotation.y = -side * spread * 1.45;
			folded.rotation.z = side * spread * 1.32;
			folded.scaling.z = 1 + spread * 0.19;
		}
	}
	return { root, body, head, tail, wings, pose, parts: root.getChildMeshes() };
}
