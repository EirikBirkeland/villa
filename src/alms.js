// One unit is a metre. The visitor faces +Z, carrying the bowl in both hands.
import { Plant } from "./plant-geometry.js";
import { LIGHT_SLOTS } from "./materials.js";
import { bumpCanvas, texture } from "./textures.js";

const { Vector3, TransformNode, PBRMaterial, VertexBuffer } = BABYLON;
const { sin, cos, PI, exp, abs } = Math;
const turn = PI * 2;
const v = (x, y, z) => new Vector3(x, y, z);
const skin = [0.32, 0.143, 0.078],
	lip = [0.246, 0.084, 0.051],
	crease = [0.09, 0.027, 0.015];
const umber = [0.22, 0.046, 0.009],
	saffron = [0.51, 0.119, 0.009],
	turmeric = [0.72, 0.226, 0.023];
const iron = [0.041, 0.034, 0.031],
	copper = [0.37, 0.173, 0.045];

function surface(scene, name, roughness, metallic = 0) {
	const mat = new PBRMaterial(name, scene);
	mat.roughness = roughness;
	mat.metallic = metallic;
	mat.environmentIntensity = 0.53;
	mat.specularIntensity = 0.41;
	mat.maxSimultaneousLights = LIGHT_SLOTS;
	mat.backFaceCulling = false;
	mat.twoSidedLighting = true;
	return mat;
}

function join(scene, parent, name, position) {
	const pivot = new TransformNode(name, scene);
	pivot.parent = parent;
	pivot.position.copyFrom(position);
	return pivot;
}

// Interpolate measured cross sections with a smooth tangent at each ring.
function sample(rows, t) {
	const u = t * (rows.length - 1),
		i = Math.min(rows.length - 2, Math.floor(u)),
		w = u - i;
	const a = rows[Math.max(i - 1, 0)],
		b = rows[i],
		c = rows[i + 1],
		d = rows[Math.min(rows.length - 1, i + 2)];
	return b.map(
		(n, k) => n + 0.5 * w * (c[k] - a[k] + w * (2 * a[k] - 5 * n + 4 * c[k] - d[k] + w * (3 * (n - c[k]) + d[k] - a[k])))
	);
}

class Sculpture extends Plant {
	rings(rows, sides, colour, section) {
		for (let row = 0; row <= rows; row++) {
			const at = section(row / rows);
			for (let col = 0; col < sides; col++) {
				const angle = (turn * col) / sides;
				const [p, shade = 1, tint = colour] = at(angle);
				this.point(p, tint, shade, p.x + p.z * 0.64, p.y + p.z * 0.38);
			}
			if (row) this.join(sides, true);
		}
	}
	oval(colour, x, y, z, rx, ry, rz, sides = 20) {
		this.rings(Math.ceil(sides * 0.58), sides, colour, (t) => (a) => [
			v(x + rx * sin(a) * sin(PI * t), y - ry * cos(PI * t), z + rz * cos(a) * sin(PI * t)),
			0.86 - 0.14 * cos(PI * t),
		]);
	}
	tube(colour, points, sides = 14) {
		let axis;
		this.rings((points.length - 1) * 5, sides, colour, (t) => {
			const [x, y, z, r] = sample(points, t);
			const tangent = Vector3.FromArray(sample(points, Math.min(1, t + 0.002)))
				.subtract(Vector3.FromArray(sample(points, Math.max(0, t - 0.002))))
				.normalize();
			if (!axis) axis = abs(tangent.y) > 0.8 ? Vector3.Forward() : Vector3.Up();
			const across = Vector3.Cross(tangent, axis).normalize();
			axis = Vector3.Cross(across, tangent).normalize();
			return (a) => [
				v(x, y, z)
					.add(axis.scale(r * cos(a)))
					.add(across.scale(r * sin(a))),
			];
		});
	}
	attach(scene, parent, material, name, moving = false) {
		const mesh = this.mesh(scene, material, name);
		mesh.parent = parent;
		if (moving) mesh.markVerticesDataAsUpdatable(VertexBuffer.PositionKind, true);
		return mesh;
	}
}

function portrait(face) {
	// From the chin to the crown. The offset of each section gives the jaw
	// and the back of the skull quite different profiles.
	const skull = [
		[-0.125, 0.012, 0.021, 0.055],
		[-0.119, 0.034, 0.041, 0.046],
		[-0.103, 0.051, 0.064, 0.026],
		[-0.082, 0.065, 0.079, 0.011],
		[-0.058, 0.073, 0.089, 0.003],
		[-0.035, 0.079, 0.095, 0],
		[-0.012, 0.081, 0.097, -0.002],
		[0.016, 0.081, 0.101, -0.005],
		[0.039, 0.08, 0.101, -0.007],
		[0.067, 0.073, 0.094, -0.009],
		[0.092, 0.059, 0.078, -0.009],
		[0.112, 0.037, 0.051, -0.008],
		[0.122, 0.001, 0.001, -0.006],
	];
	face.rings(112, 144, skin, (t) => {
		const [y, rx, rz, offset] = sample(skull, t);
		return (a) => {
			const x = rx * sin(a),
				front = cos(a),
				side = abs(x);
			const patch = (u, h, w, r) => exp(-(((side - u) / w) ** 2 + ((y - h) / r) ** 2));
			const socket = patch(0.033, -0.012, 0.022, 0.012);
			const brow = patch(0.03, 0.004, 0.033, 0.011);
			const cheek = patch(0.044, -0.032, 0.023, 0.019);
			const nose =
				0.017 * patch(0, -0.027, 0.011, 0.03) +
				0.021 * patch(0, -0.045, 0.012, 0.011) +
				0.013 * patch(0.013, -0.048, 0.007, 0.007);
			const chin = 0.011 * patch(0, -0.105, 0.027, 0.014);
			const mouth = 0.009 * patch(0, -0.076, 0.032, 0.018);
			const depth = 0.009 * brow - 0.007 * socket + 0.008 * cheek + nose + chin + mouth;
			const z = offset + rz * front + Math.max(front, 0) * depth;
			const hairline = 0.04 + 0.052 * front - 0.025 * sin(a) ** 2;
			const stubble = Math.min(1, Math.max(0, (y - hairline + 0.019) * 26));
			let shade = 0.94 + 0.045 * cos(4 * a) - 0.15 * stubble;
			if (front > 0) shade -= 0.36 * socket + 0.19 * patch(0, -0.055, 0.019, 0.005) + 0.11 * patch(0, -0.089, 0.026, 0.006);
			if (y < -0.094) shade *= 0.76;
			const tint = skin.map((c, i) => c + ([0.152, 0.105, 0.081][i] - c) * stubble);
			if (front > 0) {
				const cheekFold = side - 0.02 + (0.051 + y) * 0.42;
				shade -= 0.16 * exp(-((cheekFold / 0.0019) ** 2) - ((y + 0.067) / 0.019) ** 2);
				shade -= 0.12 * patch(0.034, -0.024, 0.018, 0.0019);
				shade -= 0.14 * patch(0, -0.089, 0.019, 0.002);
				shade -=
					0.095 * patch(0, 0.031 + 0.003 * cos(x * 88), 0.048, 0.0013) +
					0.06 * patch(0, 0.043 + 0.002 * cos(x * 85), 0.047, 0.001);
			}
			return [v(x, y, z), shade, tint];
		};
	});
	for (const s of [-1, 1]) {
		const draw = (color, rows, sides) =>
			face.tube(
				color,
				rows.map(([x, y, z, r]) => [x * s, y, z, r]),
				sides
			);
		face.oval(skin, s * 0.079, -0.025, -0.009, 0.015, 0.031, 0.017);
		face.oval(crease, s * 0.091, -0.023, -0.005, 0.0027, 0.016, 0.009);
		draw(skin, [
			[0.08, -0.045, 0.003, 0.004],
			[0.09, -0.04, -0.012, 0.004],
			[0.093, -0.016, -0.022, 0.004],
			[0.089, 0.001, -0.012, 0.005],
			[0.082, -0.004, 0.004, 0.004],
		]);
		draw(skin, [
			[0.092, -0.03, -0.01, 0.002],
			[0.094, -0.014, -0.011, 0.003],
			[0.09, -0.008, -0.004, 0.001],
		]);
		face.oval(skin, s * 0.085, -0.049, -0.005, 0.009, 0.009, 0.01);
		// Downcast lids with a thin dark lash line.
		draw(
			[0.071, 0.039, 0.022],
			[
				[0.012, 0.005, 0.102, 0.001],
				[0.026, 0.009, 0.098, 0.0021],
				[0.042, 0.012, 0.088, 0.0021],
				[0.056, 0.008, 0.073, 0.0014],
				[0.062, 0.004, 0.064, 0.0002],
			]
		);
		draw(skin, [
			[0.014, -0.013, 0.097, 0.001],
			[0.022, -0.01, 0.093, 0.004],
			[0.034, -0.01, 0.086, 0.0055],
			[0.045, -0.01, 0.079, 0.004],
			[0.051, -0.012, 0.075, 0.001],
		]);
		draw(
			[0.029, 0.012, 0.007],
			[
				[0.014, -0.015, 0.096, 0.0004],
				[0.025, -0.017, 0.092, 0.0013],
				[0.036, -0.017, 0.086, 0.0015],
				[0.046, -0.015, 0.079, 0.001],
				[0.052, -0.012, 0.074, 0.0002],
			]
		);
		draw(skin, [
			[0.015, -0.018, 0.095, 0.001],
			[0.026, -0.021, 0.091, 0.003],
			[0.037, -0.021, 0.086, 0.0028],
			[0.048, -0.017, 0.078, 0.001],
		]);
		// A narrow crescent of the eye remains visible under each lid.
		draw(
			[0.17, 0.102, 0.067],
			[
				[0.016, -0.016, 0.094, 0.0004],
				[0.025, -0.017, 0.091, 0.002],
				[0.036, -0.017, 0.085, 0.002],
				[0.046, -0.015, 0.078, 0.0012],
			]
		);
		draw(
			[0.028, 0.013, 0.006],
			[
				[0.022, -0.0165, 0.093, 0.0005],
				[0.026, -0.0165, 0.092, 0.0024],
				[0.031, -0.0165, 0.09, 0.0027],
				[0.036, -0.016, 0.087, 0.0019],
				[0.04, -0.015, 0.084, 0.0004],
			]
		);
		face.oval([0.76, 0.65, 0.44], s * 0.029, -0.016, 0.0925, 0.00037, 0.0003, 0.0004, 10);
		face.oval(skin, s * 0.013, -0.047, 0.105, 0.008, 0.0067, 0.0075);
		face.oval(crease, s * 0.009, -0.052, 0.111, 0.0043, 0.0016, 0.003);
		draw(lip, [
			[0, -0.072, 0.101, 0.0027],
			[0.007, -0.071, 0.1, 0.0034],
			[0.015, -0.074, 0.096, 0.0027],
			[0.024, -0.075, 0.091, 0.0005],
		]);
		draw(
			[0.287, 0.106, 0.064],
			[
				[0, -0.078, 0.101, 0.0038],
				[0.009, -0.078, 0.099, 0.0037],
				[0.018, -0.077, 0.095, 0.002],
				[0.024, -0.075, 0.09, 0.0004],
			]
		);
		draw(crease, [
			[0, -0.0745, 0.104, 0.0009],
			[0.008, -0.0745, 0.103, 0.0008],
			[0.016, -0.075, 0.098, 0.0008],
			[0.024, -0.074, 0.091, 0.0003],
		]);
	}
}

function drape(robe) {
	// The wrap curves up from one hip to the other shoulder. Each ridge
	// is part of the cloth so the trailing edge has the same folds as the front.
	const outline = [
		[0.215, 0.177],
		[0.212, 0.171],
		[0.203, 0.163],
		[0.185, 0.144],
		[0.179, 0.143],
		[0.199, 0.147],
		[0.212, 0.131],
		[0.196, 0.104],
		[0.129, 0.089],
		[0.073, 0.068],
	];
	robe.rings(136, 168, saffron, (t) => {
		const [w, d] = sample(outline, t);
		return (a) => {
			const x = sin(a),
				z = cos(a);
			const y =
				0.736 + 0.728 * t + (0.102 * x + 0.037 * cos(2 * a)) * (1 - t) ** 2 - 0.037 * z ** 4 * t ** 7 + 0.018 * x * t ** 4;
			const slant = y - 0.114 * x + 0.051 * cos(2 * a) + 0.048 * sin(a + 0.56) * sin(5 * t);
			const line = slant * 61 + 1.8 * sin(18 * slant + 1.4 * x);
			const rolls = 0.52 * sin(line) + 0.25 * cos(2 * line + 0.4) + 0.15 * sin(line * 2.8);
			const vertical = 0.56 * sin(17 * a - 5 * t) + 0.3 * cos(29 * a + 7 * t);
			const collar = exp(-(((y - 1.289 - 0.161 * x + 0.033 * cos(2 * a)) / 0.054) ** 2)) * z ** 4;
			const fold = rolls * (0.62 + 0.38 * t) + vertical * (1 - t) * 0.91;
			const border = t < 0.035 || t > 0.97;
			const seam = t < 0.019 || t > 0.985;
			const shift = (0.014 * fold + 0.017 * collar) * (1 - t ** 8) + (border ? 0.003 : 0);
			const shade = (0.8 + 0.265 * fold + 0.1 * collar) * (0.8 + 0.2 * t);
			return [v(x * (w + shift), y, z * (d + shift)), shade, seam ? turmeric : border ? umber : saffron];
		};
	});
	// Raised, turned edge running over the shoulder and down the chest.
	for (const z of [-1, 1]) {
		for (let line = 0; line < 3; line++) {
			const y = 1.404 - line * 0.022;
			robe.tube(line === 0 ? [0.58, 0.146, 0.012] : saffron, [
				[0.089, y - 0.003, z * 0.031, 0.004],
				[0.108, y - 0.027, z * 0.081, 0.017],
				[0.086, y - 0.065, z * 0.118, 0.015],
				[0.016, y - 0.124, z * 0.15, 0.015],
				[-0.104, y - 0.18, z * 0.126, 0.015],
				[-0.171, y - 0.229, z * 0.09, 0.009],
				[-0.176, y - 0.249, z * 0.05, 0.001],
			]);
		}
	}
}

function lowerCloth(cloth) {
	cloth.rings(65, 168, saffron, (t) => (a) => {
		const angle = a + 0.1 * t + 0.046 * sin(3 * a + 6 * t);
		const fan = 0.55 * cos(16 * angle) + 0.26 * cos(31 * angle) + 0.19 * sin(8 * angle);
		const crease = 0.016 * fan + 0.004 * cos(36 * a + 4 * t);
		const hem = t < 0.028 || t > 0.965;
		const x = (0.202 - 0.059 * t + crease) * sin(a);
		const y = 0.208 + 0.74 * t + (0.025 * sin(a * 3) + 0.014 * cos(7 * a)) * (1 - t);
		const z = (0.174 - 0.068 * t + crease) * cos(a);
		const shade = (0.79 + 0.28 * fan) * (0.7 + 0.3 * sin(t * PI));
		return [v(x, y, z), shade, hem ? turmeric : cos(a + 0.39) > 0.9 ? umber : saffron];
	});
}

function arms(cloth, hands) {
	for (const side of [-1, 1]) {
		const mirror = (rows) => rows.map(([x, y, z, r]) => [x * side, y, z, r]);
		// Soft taper at the elbows, with the weight of the wrap hanging below.
		cloth.rings(56, 70, saffron, (t) => {
			const [x, y, z, r] = sample(
				[
					[0.212, 0.943, 0.085, 0.002],
					[0.218, 0.978, 0.077, 0.065],
					[0.224, 1.057, 0.068, 0.089],
					[0.207, 1.2, 0.028, 0.077],
					[0.185, 1.304, 0.012, 0.082],
					[0.16, 1.352, 0, 0.073],
					[0.119, 1.391, 0, 0.051],
					[0.082, 1.406, 0, 0.003],
				],
				t
			);
			return (a) => {
				const fan = 0.54 * sin(11 * a + 5 * t) + 0.46 * sin(t * 36 + 2 * sin(3 * a));
				const fold = r * (1 + 0.11 * fan);
				return [v(side * x + fold * sin(a), y, z + fold * cos(a)), 0.77 + 0.18 * fan + 0.14 * t];
			};
		});
		hands.tube(
			skin,
			mirror([
				[0.213, 1.059, 0.062, 0.047],
				[0.212, 1.016, 0.133, 0.051],
				[0.187, 0.995, 0.199, 0.046],
				[0.147, 0.988, 0.26, 0.033],
				[0.106, 0.982, 0.297, 0.029],
			]),
			30
		);
		cloth.tube(
			umber,
			mirror([
				[0.215, 1.056, 0.057, 0.073],
				[0.216, 1.029, 0.094, 0.071],
				[0.21, 1.018, 0.147, 0.063],
			]),
			38
		);
		cloth.tube(
			turmeric,
			mirror([
				[0.211, 1.02, 0.137, 0.064],
				[0.21, 1.018, 0.145, 0.066],
				[0.209, 1.018, 0.154, 0.061],
			]),
			38
		);
		hands.oval(skin, side * 0.107, 0.988, 0.316, 0.042, 0.035, 0.046, 28);
		for (let finger = 0; finger < 4; finger++) {
			const y = 1.012 - finger * 0.016;
			const z = 0.344 - finger * 0.006;
			const x = 0.105 - finger * 0.006;
			const end = 0.031 + abs(finger - 1) * 0.008;
			hands.tube(
				skin,
				mirror([
					[x, y, z - 0.023, 0.01],
					[x - 0.004, y, z, 0.0095],
					[x - 0.026, y - 0.003, z + 0.017, 0.0088],
					[end + 0.011, y - 0.004, z + 0.022, 0.0082],
					[end, y - 0.001, z + 0.019, 0.006],
					[end - 0.005, y, z + 0.016, 0.001],
				])
			);
			hands.oval([0.43, 0.217, 0.146], side * (end + 0.01), y - 0.003, z + 0.029, 0.007, 0.0044, 0.0012, 12);
		}
		hands.tube(
			skin,
			mirror([
				[0.123, 1, 0.309, 0.016],
				[0.132, 1.026, 0.318, 0.015],
				[0.122, 1.048, 0.337, 0.012],
				[0.101, 1.059, 0.355, 0.011],
				[0.094, 1.059, 0.356, 0.002],
			]),
			18
		);
	}
}

function bowl(metal) {
	const profile = [
		[0.001, 0.958],
		[0.066, 0.958],
		[0.084, 0.97],
		[0.119, 1.012],
		[0.142, 1.072],
		[0.139, 1.127],
		[0.126, 1.164],
		[0.121, 1.174],
		[0.128, 1.18],
		[0.128, 1.19],
		[0.109, 1.2],
		[0.061, 1.209],
		[0.001, 1.21],
	];
	metal.rings(60, 100, iron, (t) => {
		const [r, y] = sample(profile, t);
		return (a) => [v(r * sin(a), y, 0.259 + r * cos(a)), 0.8 + 0.17 * t, t > 0.63 && t < 0.68 ? copper : iron];
	});
	for (const [r, y, thick] of [
		[0.128, 1.183, 0.003],
		[0.119, 1.17, 0.002],
		[0.142, 1.094, 0.002],
		[0.062, 1.208, 0.0012],
		[0.081, 0.968, 0.003],
	]) {
		metal.rings(12, 96, copper, (t) => (a) => [
			v((r + thick * cos(turn * t)) * sin(a), y + thick * sin(turn * t), 0.259 + (r + thick * cos(turn * t)) * cos(a)),
		]);
	}
	metal.oval(copper, 0, 1.214, 0.259, 0.022, 0.01, 0.022);
	metal.oval(iron, 0, 1.225, 0.259, 0.017, 0.009, 0.017);
}

function bareFoot(foot, side) {
	foot.tube(
		skin,
		[
			[0, 0.035, 0, 0.032],
			[0, 0.094, 0, 0.034],
			[0, 0.18, -0.008, 0.039],
			[0, 0.32, -0.014, 0.057],
			[0, 0.5, 0, 0.053],
			[0, 0.57, 0, 0.025],
		],
		24
	);
	foot.oval(skin, 0, 0.038, 0.045, 0.04, 0.036, 0.092);
	foot.oval(skin, 0, 0.027, 0.113, 0.049, 0.025, 0.051);
	foot.oval(skin, 0, 0.056, 0.031, 0.036, 0.039, 0.055);
	for (let toe = 0; toe < 5; toe++) {
		const x = side * (0.035 - toe * 0.018);
		const z = 0.153 - 0.002 * toe * toe;
		foot.oval(skin, x, 0.017, z, 0.012 - 0.001 * toe, 0.014, 0.025 - toe * 0.001);
		foot.oval([0.45, 0.25, 0.16], x, 0.028, z + 0.011, 0.007 - toe * 0.0007, 0.002, 0.008, 12);
	}
}

// The robe bends every step, but its triangles never change. Keep Babylon's
// winding and give each face equal weight, including at the stitched seams.
function updateRobeNormals(positions, offsets, normals) {
	normals.fill(0);
	for (let i = 0; i < offsets.length; i += 3) {
		const a = offsets[i], b = offsets[i + 1], c = offsets[i + 2];
		const ax = positions[a] - positions[b];
		const ay = positions[a + 1] - positions[b + 1];
		const az = positions[a + 2] - positions[b + 2];
		const cx = positions[c] - positions[b];
		const cy = positions[c + 1] - positions[b + 1];
		const cz = positions[c + 2] - positions[b + 2];
		let x = ay * cz - az * cy;
		let y = az * cx - ax * cz;
		let z = ax * cy - ay * cx;
		const length = Math.sqrt(x * x + y * y + z * z) || 1;
		x /= length;
		y /= length;
		z /= length;
		for (let j = i; j < i + 3; j++) {
			const k = offsets[j];
			normals[k] += x;
			normals[k + 1] += y;
			normals[k + 2] += z;
		}
	}
	for (let i = 0; i < normals.length; i += 3) {
		const x = normals[i], y = normals[i + 1], z = normals[i + 2];
		const length = Math.sqrt(x * x + y * y + z * z) || 1;
		normals[i] = x / length;
		normals[i + 1] = y / length;
		normals[i + 2] = z / length;
	}
}

export function almsRound(scene, root) {
	const linen = surface(scene, "monkRobe", 0.94);
	linen.bumpTexture = texture(scene, bumpCanvas(256, 104, 682, 1.5, 2), { name: "Cotton weave", scale: 4, gamma: false });
	linen.bumpTexture.level = 0.19;
	const flesh = surface(scene, "monkSkin", 0.74);
	flesh.bumpTexture = texture(scene, bumpCanvas(256, 75, 72, 2.5, 2), { name: "Skin grain", scale: 7, gamma: false });
	flesh.bumpTexture.level = 0.1;
	const lacquer = surface(scene, "monkBowl", 0.32, 0.66);
	const body = join(scene, root, "Shoulders", v(0, 0, 0));
	const head = join(scene, body, "Quiet gaze", v(0, 1.58, 0.024));
	head.rotation.x = 0.135;
	const face = new Sculpture(),
		hands = new Sculpture(),
		cloth = new Sculpture(),
		metal = new Sculpture(),
		lower = new Sculpture();
	portrait(face);
	face.attach(scene, head, flesh, "monkHead");
	hands.tube(
		skin,
		[
			[0, 1.372, -0.01, 0.078],
			[0, 1.45, -0.004, 0.064],
			[0, 1.504, 0.003, 0.055],
			[0, 1.552, 0.013, 0.052],
		],
		42
	);
	drape(cloth);
	arms(cloth, hands);
	bowl(metal);
	hands.attach(scene, body, flesh, "monkHands");
	cloth.attach(scene, body, linen, "monkShoulder");
	metal.attach(scene, body, lacquer, "monkBowl");
	lowerCloth(lower);
	const hem = lower.attach(scene, root, linen, "monkRobe", true);
	const rest = new Float32Array(lower.positions),
		moving = rest.slice();
	const normals = new Float32Array(rest.length);
	const robeOffsets = Uint32Array.from(lower.indices, index => 3 * index);
	hem.markVerticesDataAsUpdatable(VertexBuffer.NormalKind, true);
	let previousDistance;
	const feet = [-1, 1].map((side) => {
		const foot = new Sculpture();
		bareFoot(foot, side);
		const mesh = foot.attach(scene, root, flesh, "monkFoot", true);
		mesh.rotation.y = side * 0.09;
		return {mesh, rest: new Float32Array(foot.positions), bent: new Float32Array(foot.positions)};
	});
	for (const mesh of root.getChildMeshes()) {
		mesh.receiveShadows = true;
		mesh.isPickable = false;
	}
	const stride = 0.8;
	return (distance, ground, y, z) => {
		const phase = distance / stride + 0.09;
		const sway = sin(turn * phase);
		if (distance === previousDistance) return abs(sway);
		previousDistance = distance;
		body.position.x = -0.014 * sway;
		body.position.y = -0.009 * cos(2 * turn * phase);
		body.rotation.y = 0.04 * cos(turn * phase);
		head.rotation.y = -body.rotation.y * 0.6;
		feet.forEach(({mesh: foot, rest, bent}, index) => {
			const t = (phase + index * 0.5) % 1;
			const swing = Math.max(0, 2 * t - 1);
			// The sole stays planted through stance. The other foot clears the path.
			const reach = stride * (0.25 - t + swing * swing * (3 - 2 * swing));
			const x = index === 0 ? -0.081 : 0.081;
			// Sample the two planted positions. Crossing the edge of a paving
			// stone in mid-air must not drop the foot by the height of the step.
			const from = z + stride * (0.25 - t);
			const startY = ground ? ground.heightAt(x, from) : y;
			const endY = ground && swing > 0 ? ground.heightAt(x, from + stride) : startY;
			const height = startY + (endY - startY) * swing ** 2 * (3 - 2 * swing) - y;
			foot.position.set(x, height + 0.069 * sin(PI * swing), reach);
			foot.rotation.x = 0.16 * sin(2 * PI * swing);
			// Bring each shin back towards its knee under the moving wrap.
			// Cancel the foot pitch progressively above the ankle.
			for (let i = 0; i < rest.length; i += 3) {
				const h = rest[i + 1];
				const bend = Math.min(1, Math.max(0, (h - 0.095) / 0.39));
				bent[i + 2] = rest[i + 2] - bend * (reach * 0.9 + h * sin(foot.rotation.x));
			}
			foot.updateVerticesData(VertexBuffer.PositionKind, bent, true);
		});
		for (let i = 0; i < rest.length; i += 3) {
			const h = (rest[i + 1] - 0.2) / 0.75;
			const blend = (1 - h) ** 2;
			const side = Math.max(0, Math.min(1, 0.5 + rest[i] * 4));
			const lead = feet[0].mesh.position.z * (1 - side) + feet[1].mesh.position.z * side;
			moving[i] = rest[i] + body.position.x * h;
			moving[i + 1] = rest[i + 1] + body.position.y * h + 0.04 * blend * abs(sway);
			moving[i + 2] = rest[i + 2] + blend * (lead * 0.79 + 0.017 * sin(turn * phase + rest[i] * 11));
		}
		hem.updateVerticesData(VertexBuffer.PositionKind, moving, true);
		updateRobeNormals(moving, robeOffsets, normals);
		hem.updateVerticesData(VertexBuffer.NormalKind, normals);
		return abs(sway);
	};
}
