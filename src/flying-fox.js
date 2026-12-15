// Flying fox. Metres, with the shoulders just forward of the origin and +Z towards the nose.
const { Color3, Mesh, MeshBuilder, PBRMaterial, TransformNode, Vector3, VertexBuffer, VertexData } = BABYLON;
const point = (x, y, z) => new Vector3(x, y, z);
const mix = Vector3.Lerp;

function material(scene, name, rgb, roughness, glow = 0.07) {
	const paint = new PBRMaterial("flyingFox" + name, scene);
	paint.albedoColor = new Color3(...rgb);
	paint.emissiveColor = paint.albedoColor.scale(glow);
	paint.roughness = roughness;
	paint.metallic = 0.04;
	paint.specularIntensity = roughness < 0.4 ? 0.86 : 0.26;
	return paint;
}

// Draw the hips, ruff and tapered muzzle in sections from the rear towards the nose.
// Each section gives its position along Z, height of its centre, half width and half height.
function sculpt(parent, name, paint, sections, tuft = 0) {
	const mesh = new Mesh("flyingFox" + name, parent.getScene());
	const data = new VertexData();
	const positions = [], indices = [], normals = [], colors = [];
	const sides = 40;
	sections.forEach(([z, y, width, height], row) => {
		for (let i = 0; i < sides; i++) {
			const angle = 2 * Math.PI * i / sides;
			const fringe = row === 1 && i % 2 === 1 ? tuft * (0.76 + 0.22 * Math.sin(i * 17)) : 0;
			const light = tuft ? [0.19, 0.41, 0.95, 0.78, 0.6, 0.36][row] * (0.95 + 0.12 * Math.sin(i * 13)) : 1;
			colors.push(light, light, light, 1);
			positions.push(Math.sin(angle) * width, y + Math.cos(angle) * (height + fringe * 0.22), z - fringe);
			if (!row) continue;
			const a = (row - 1) * sides + i;
			const b = (row - 1) * sides + (i + 1) % sides;
			indices.push(a, b, a + sides, b, b + sides, a + sides);
		}
	});
	VertexData.ComputeNormals(positions, indices, normals);
	Object.assign(data, { positions, indices, normals, colors });
	data.applyToMesh(mesh);
	mesh.parent = parent;
	mesh.material = paint;
}

function oval(parent, name, mat, centre, radii) {
	const mesh = MeshBuilder.CreateSphere("flyingFox" + name, {
		diameterX: radii.x * 2, diameterY: radii.y * 2, diameterZ: radii.z * 2, segments: 10,
	}, parent.getScene());
	mesh.position.copyFrom(centre);
	mesh.parent = parent;
	mesh.material = mat;
	return mesh;
}

function ear(head, side, mat, lining) {
	const base = new TransformNode("flyingFoxEar" + side, head.getScene());
	base.parent = head;
	base.position.set(side * 0.022, 0.019, -0.007);
	base.rotation.y = side * 0.48;
	base.rotation.z = -side * 0.42;
	base.rotation.x = -0.22;
	const pinna = MeshBuilder.CreateCylinder("flyingFoxPinna", {
		height: 0.052, diameterBottom: 0.036, diameterTop: 0.003, tessellation: 16,
	}, head.getScene());
	pinna.parent = base;
	pinna.material = mat;
	pinna.position.y = 0.022;
	pinna.scaling.z = 0.42;
	const inner = pinna.clone("flyingFoxInnerEar", base);
	inner.material = lining;
	inner.scaling.set(0.65, 0.68, 0.26);
	inner.position.set(0, 0.021, 0.0036);
}

function bone(parent, paint, diameter) {
	const mesh = MeshBuilder.CreateCylinder("flyingFoxFinger", {
		height: 1, diameterBottom: diameter, diameterTop: diameter * 0.69, tessellation: 7,
	}, parent.getScene());
	mesh.parent = parent;
	mesh.material = paint;
	return (a, b) => {
		const axis = b.subtract(a);
		mesh.position.copyFrom(mix(a, b, 0.5));
		mesh.scaling.y = axis.length();
		mesh.rotationQuaternion = BABYLON.Quaternion.RotationAxis(Vector3.Cross(Vector3.Up(), axis).normalize(), Math.acos(axis.normalize().y));
	};
}

// The inner panels span the arm from the body to the wrist. The outer four fan
// from the wrist between long fingers. The same points drive the skin and bones.
function wing(root, side, paint, skeleton, seam) {
	const mesh = new Mesh("flyingFoxMembrane" + side, root.getScene());
	mesh.parent = root;
	mesh.material = paint;
	const panels = 6;
	const rows = 9;
	const columns = panels * 8 + 1;
	const positions = new Float32Array(rows * columns * 3);
	const normals = new Float32Array(positions.length);
	const colors = [], indices = [];
	for (let row = 0; row < rows; row++) {
		for (let col = 0; col < columns; col++) {
			const a = row * columns + col;
			const b = a + columns;
			const ridge = Math.abs(Math.cos(Math.PI * col / 8));
			const tone = 0.52 + row * 0.048 + 0.12 * ridge;
			colors.push(tone, tone, tone, 1);
			if (row === rows - 1 || col === columns - 1) continue;
			indices.push(a, a + 1, b, a + 1, b + 1, b);
		}
	}
	if (side > 0) indices.reverse();
	const data = new VertexData();
	Object.assign(data, { positions, normals, colors, indices });
	data.applyToMesh(mesh, true);
	const upperArm = bone(root, skeleton, 0.019);
	const forearm = bone(root, skeleton, 0.014);
	const thumb = bone(root, seam, 0.007);
	const fingers = Array.from({ length: 5 }, () => [bone(root, seam, 0.0063), bone(root, seam, 0.0039)]);

	return function spread(beat, bend, pull) {
		const shoulder = point(side * 0.009, 0.004, 0.055);
		const elbow = point(side * (0.024 + 0.13 * Math.cos(beat)), 0.016 + 0.13 * Math.sin(beat), 0.025 - pull * 0.032);
		const wrist = elbow.add(point(side * 0.153 * Math.cos(beat), 0.152 * Math.sin(beat), 0.12));
		const palm = (span, chord, dip) => wrist.add(point(side * span * Math.cos(bend), span * Math.sin(bend) - dip, chord));
		const roots = [shoulder, elbow, wrist, wrist, wrist, wrist, wrist];
		const ends = [
			point(side * 0.057, -0.011, -0.155),
			point(side * 0.117, 0.011 + 0.093 * Math.sin(beat), -0.138),
			palm(-0.086, -0.308, 0.044),
			palm(0.047, -0.284, 0.033),
			palm(0.174, -0.226, 0.026),
			palm(0.267, -0.157, 0.018),
			palm(0.299, -0.081, 0.009),
		];
		upperArm(shoulder, elbow);
		forearm(elbow, wrist);
		thumb(wrist, palm(0.005, 0.031, -0.012));
		const knuckles = ends.map((end, i) => {
			const midway = mix(roots[i], end, 0.5);
			midway.z += i === 6 ? 0.025 : 0.009;
			if (i === 0) midway.x = side * 0.008;
			midway.y += i ? 0.008 : 0;
			midway.x += side * (i >= 2 ? 0.012 : 0);
			if (i >= 2) {
				const [first, last] = fingers[i - 2];
				first(roots[i], midway);
				last(midway, end);
			}
			return midway;
		});
		let index = 0;
		for (let row = 0; row < rows; row++) {
			const t = row / (rows - 1);
			const rays = roots.map((root, i) => t <= 0.5 ? mix(root, knuckles[i], 2 * t) : mix(knuckles[i], ends[i], 2 * t - 1));
			for (let col = 0; col < columns; col++) {
				const panel = Math.min(Math.floor(col / 8), panels - 1);
				const v = col / 8 - panel;
				const arch = 4 * v * (1 - v);
				const p = mix(rays[panel], rays[panel + 1], v);
				positions[index++] = p.x;
				positions[index++] = p.y + arch * 0.013 * Math.sin(t * Math.PI);
				positions[index++] = p.z + arch * t * t * (panel < 2 ? 0.01 : 0.028);
			}
		}
		VertexData.ComputeNormals(positions, indices, normals);
		mesh.updateVerticesData(VertexBuffer.PositionKind, positions, true);
		mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
		mesh.computeWorldMatrix(true);
	};
}

export function buildFlyingFox(scene, mats) {
	const root = new TransformNode("flyingFox", scene);
	const fur = material(scene, "Fur", [0.021, 0.013, 0.011], 0.88);
	const rust = material(scene, "Ruff", [0.215, 0.061, 0.011], 0.9, 0.11);
	const velvet = material(scene, "Velvet", [0.016, 0.008, 0.009], 0.7);
	velvet.backFaceCulling = false;
	velvet.twoSidedLighting = true;
	const earSkin = material(scene, "EarSkin", [0.13, 0.041, 0.026], 0.76);
	const eyes = mats.ravenEye;
	const glint = material(scene, "Glint", [0.34, 0.26, 0.16], 0.24, 0.88);
	const horn = mats.ravenBill;
	sculpt(root, "Body", fur, [
		[-0.125, 0, 0.002, 0.002], [-0.107, 0, 0.024, 0.023],
		[-0.077, 0, 0.033, 0.032], [-0.041, 0, 0.038, 0.04],
		[0.006, 0, 0.047, 0.049], [0.046, 0, 0.047, 0.05], [0.087, 0.003, 0.018, 0.021],
	]);
	sculpt(root, "Collar", rust, [
		[0.002, 0, 0.04, 0.039], [0.032, -0.003, 0.053, 0.055],
		[0.049, -0.003, 0.055, 0.057], [0.072, 0.002, 0.046, 0.047],
		[0.092, 0.007, 0.036, 0.038], [0.106, 0.009, 0.025, 0.024],
	], 0.017);
	const head = new TransformNode("flyingFoxHead", scene);
	head.parent = root;
	head.position.set(0, 0.009, 0.106);
	sculpt(head, "Mask", fur, [
		[-0.044, 0, 0.004, 0.004], [-0.024, 0.002, 0.036, 0.036],
		[-0.005, 0.001, 0.041, 0.039], [0.016, 0, 0.038, 0.035],
		[0.027, -0.004, 0.029, 0.028], [0.038, -0.009, 0.021, 0.02],
		[0.057, -0.013, 0.015, 0.013], [0.065, -0.012, 0.01, 0.008],
	]);
	oval(head, "Nose", horn, point(0, -0.007, 0.062), point(0.014, 0.008, 0.009));
	const wings = [];
	for (const side of [-1, 1]) {
		ear(head, side, fur, earSkin);
		oval(head, "Eye", eyes, point(side * 0.026, 0.003, 0.024), point(0.008, 0.008, 0.009));
		oval(head, "Glint", glint, point(side * 0.03, 0.005, 0.031), point(0.0016, 0.0015, 0.0016));
		const ankle = point(side * 0.057, -0.011, -0.155);
		bone(root, fur, 0.017)(point(side * 0.018, 0, -0.076), ankle);
		oval(root, "Foot", horn, ankle, point(0.006, 0.008, 0.015));
		wings.push(wing(root, side, velvet, fur, horn));
	}
	function pose(time) {
		// The fingers trail the downstroke, then fold slightly on the recovery.
		// Ease into a glide between bursts of flapping.
		const phase = time * (2 * Math.PI * 3.22);
		const power = Math.min(1, Math.max(0, 0.92 + 1.62 * Math.sin(time * 1.38)));
		const beat = 0.11 + power * 0.84 * Math.sin(phase);
		const bend = -0.065 + power * 0.97 * Math.sin(phase - 0.76);
		const pull = power * Math.max(0, Math.cos(phase));
		for (const spread of wings) spread(beat, bend, pull);
		head.rotation.x = 0.14 + 0.05 * Math.sin(time * 2.04) - beat * 0.06;
		head.rotation.y = 0.16 * Math.sin(time * 1.48);
	}
	pose(0);
	return { root, pose };
}
