// A marsh frog (Pelophylax ridibundus) sitting on its haunches, fourteen centimetres from snout to vent.
//
// Copied from ../PropWorkbench/props/frog/sculpted.js, which is our own sculpt (the downloaded frog it was
// compared with there is not used here). What changed: the material and mesh names say `frog` instead of `fr`;
// the tiny parts (toes, pads, nostrils) and the body are built coarser, because five of these stand in the garden;
// and `LONG` and `lids` are new. The Workbench's own idle and cheer animations were left behind: the Villa's
// frogs move by `croak` in src/creatures.js. Metres, +y up, facing +z, origin on the ground between the feet.

const { MeshBuilder, PBRMaterial, Color3, TransformNode, Vector3 } = BABYLON;

// The body is one lathe laid along z, pitched so the snout rides higher than the haunches.
const TILT = 0.25; // radians the body axis rises toward the snout
const BODY_Y = 0.0312; // height of the body axis at its middle
const FLAT = 0.6; // the body is 0.6 times as tall as it is wide
// Profile along the body axis (a, metres from the middle) and half-width r: 13.1 cm long, 7.3 cm wide at the haunches.
const PROFILE_A = [-0.06552, -0.06006, -0.0468, -0.02808, -0.00624, 0.01716, 0.03588, 0.04992, 0.06006, 0.06552];
const PROFILE_R = [0, 0.02028, 0.03198, 0.03666, 0.0351, 0.02964, 0.0234, 0.01638, 0.00936, 0];

export const LID_OPEN = -1.0;
export const LID_SHUT = 0.9;
/** Nose to vent, in metres: the length of the body before the eyes and toes are added. */
export const LONG = 0.131;

function radiusAt(a) {
	if (a <= PROFILE_A[0]) return 0;
	for (let i = 1; i < PROFILE_A.length; i++) {
		if (a <= PROFILE_A[i]) {
			const f = (a - PROFILE_A[i - 1]) / (PROFILE_A[i] - PROFILE_A[i - 1]);
			return PROFILE_R[i - 1] + (PROFILE_R[i] - PROFILE_R[i - 1]) * f;
		}
	}
	return 0;
}

// A point in the body's frame: a along the axis, x across, v up from the axis, in world metres.
function bodyAt(a, x, v) {
	const s = Math.sin(TILT);
	const c = Math.cos(TILT);
	return new Vector3(x, BODY_Y + a * s + v * c, a * c - v * s);
}

function makeDice(seed) {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function pbr(name, scene, r, g, b, roughness) {
	const m = new PBRMaterial(name, scene);
	m.albedoColor = new Color3(r, g, b);
	m.roughness = roughness;
	m.metallic = 0;
	return m;
}

export function materials(scene, mats) {
	return {
		frogSkin: pbr("frogSkin", scene, 0.33, 0.32, 0.16, 0.35),
		frogFlank: pbr("frogFlank", scene, 0.55, 0.5, 0.3, 0.38),
		frogBelly: pbr("frogBelly", scene, 0.85, 0.8, 0.62, 0.42),
		frogLeg: pbr("frogLeg", scene, 0.42, 0.36, 0.2, 0.36),
		frogMottle: pbr("frogMottle", scene, 0.14, 0.11, 0.06, 0.4),
		frogIris: pbr("frogIris", scene, 0.72, 0.52, 0.18, 0.2),
		frogPupil: pbr("frogPupil", scene, 0.02, 0.02, 0.02, 0.15),
		frogMouth: pbr("frogMouth", scene, 0.12, 0.09, 0.05, 0.5),
	};
}

export function build(scene, mats, { parent = null } = {}) {
	const root = new TransformNode("frog", scene);
	root.parent = parent;

	const tube = (name, pts, radii, mat, node) => {
		const m = MeshBuilder.CreateTube(name, {
			path: pts, radius: radii[0], radiusFunction: (i) => radii[i], tessellation: Math.max(...radii) < 0.002 ? 4 : 10, cap: BABYLON.Mesh.CAP_ALL,
		}, scene);
		m.material = mat;
		m.parent = node;
		return m;
	};
	const ball = (name, dx, dy, dz, pos, mat, node) => {
		const m = MeshBuilder.CreateSphere(name, { diameterX: dx, diameterY: dy, diameterZ: dz, segments: Math.max(dx, dy, dz) < 0.006 ? 4 : 10 }, scene);
		m.position.copyFrom(pos);
		m.material = mat;
		m.parent = node;
		return m;
	};

	// Body: one long mass, widest at the haunches, sloping to the snout. No neck.
	const shape = PROFILE_A.map((a, i) => new Vector3(PROFILE_R[i], a, 0));
	const body = MeshBuilder.CreateLathe("frogBody", { shape, tessellation: 28 }, scene);
	body.rotation.x = Math.PI / 2 - TILT;
	body.scaling.set(1, 1, FLAT);
	body.position.copyFrom(bodyAt(0, 0, 0));
	body.material = mats.frogSkin;
	body.parent = root;

	// Paler flanks: a flatter, slightly wider copy that shows only along the sides.
	const flank = MeshBuilder.CreateLathe("frogFlank", { shape, tessellation: 28 }, scene);
	flank.rotation.x = Math.PI / 2 - TILT;
	flank.scaling.set(1.03, 1, 0.42);
	flank.position.copyFrom(bodyAt(0, 0, -0.0039));
	flank.material = mats.frogFlank;
	flank.parent = root;

	// Cream belly: a flat sheet wrapping the underside, its top kept well below the mouth crease.
	// Kept inside the body silhouette at both ends: when it ran to the snout it stuck out in front of the
	// mouth as a white wedge, which reads as an underbite rather than as a pale underside.
	const belly = ball("frogBelly", 0.0468, 0.016, 0.08424, bodyAt(-0.00312, 0, -0.01248), mats.frogBelly, root);
	belly.rotation.x = -TILT;

	// Throat: its own node so it can pump while the frog breathes.
	const throat = new TransformNode("frogThroat", scene);
	throat.parent = root;
	throat.position.copyFrom(bodyAt(0.04056, 0, -0.0095));
	throat.rotation.x = -TILT;
	ball("frogThroatSac", 0.02184, 0.0085, 0.021008, Vector3.Zero(), mats.frogBelly, throat);

	// Mouth: a shallow dark crease round the front of the head, a little below the axis.
	const mouthA = [0.0156, 0.02808, 0.04056, 0.05148, 0.05928, 0.06318];
	const mouthPts = [];
	for (const a of mouthA) mouthPts.push(bodyAt(a, -0.98 * radiusAt(a), -0.2 * FLAT * radiusAt(a)));
	for (let i = mouthA.length - 1; i >= 0; i--) {
		const a = mouthA[i];
		mouthPts.push(bodyAt(a, 0.98 * radiusAt(a), -0.2 * FLAT * radiusAt(a)));
	}
	tube("frogMouth", mouthPts, mouthPts.map(() => 0.0008), mats.frogMouth, root);

	const nodes = { root, throat };

	// Lid profile: an upper hemisphere shell, run from the rim to the crown.
	const lidR = 0.0069;
	const lidShape = [];
	for (let i = 0; i <= 8; i++) {
		const phi = (i / 8) * Math.PI / 2;
		lidShape.push(new Vector3(lidR * Math.cos(phi), lidR * Math.sin(phi), 0));
	}

	for (const [side, s] of [["L", -1], ["R", 1]]) {
		// Nostril.
		ball("frogNostril" + side, 0.002, 0.002, 0.002, bodyAt(0.05772, s * 0.00437, 0.00562), mats.frogPupil, root);

		// Eye: 1.3 cm across, its centre set above the head surface so the ball bulges clear of the silhouette.
		const eyeR = 0.0065;
		const eyeA = 0.033;
		const eyeX = 0.0115;
		const headR = radiusAt(eyeA);
		const skinV = FLAT * headR * Math.sqrt(1 - (eyeX / headR) * (eyeX / headR));
		const eye = new TransformNode("frogEye" + side, scene);
		eye.parent = root;
		eye.position.copyFrom(bodyAt(eyeA, s * eyeX, skinV + 0.003));
		ball("frogEyeball" + side, 2 * eyeR, 2 * eyeR, 2 * eyeR, Vector3.Zero(), mats.frogIris, eye);
		const look = new Vector3(s * 0.3, 0.35, 1).normalize();
		const pupil = ball("frogPupil" + side, 0.0056, 0.00293, 0.0016, look.scale(eyeR - 0.0004), mats.frogPupil, eye);
		pupil.rotation.y = Math.atan2(look.x, look.z);
		pupil.rotation.x = -Math.asin(look.y);
		const lid = new TransformNode("frogLid" + side, scene);
		lid.parent = eye;
		lid.rotation.x = LID_OPEN;
		const lidMesh = MeshBuilder.CreateLathe("frogLidSkin" + side, {
			shape: lidShape, tessellation: 24, sideOrientation: BABYLON.Mesh.DOUBLESIDE,
		}, scene);
		lidMesh.material = mats.frogSkin;
		lidMesh.parent = lid;
		nodes["eye" + side] = eye;
		nodes["lid" + side] = lid;

		// Front leg: short and thin, down and slightly out, from the front third of the body.
		const shoulder = bodyAt(0.02184, s * 0.02184, -0.00936);
		const arm = new TransformNode("frogArm" + side, scene);
		arm.parent = root;
		arm.position.copyFrom(shoulder);
		const wrist = new Vector3(s * 0.02964, 0.002808, 0.03276);
		const armPts = [shoulder, new Vector3(s * 0.02964, 0.01482, 0.02808), wrist].map((p) => p.subtract(shoulder));
		tube("frogArmLimb" + side, armPts, [0.004056, 0.002964, 0.002496], mats.frogLeg, arm);
		// Four front toes, 9 mm long, splayed on the ground.
		[-0.5, -0.1, 0.35, 0.8].forEach((ang, k) => {
			const tip = new Vector3(wrist.x + s * Math.sin(ang) * 0.00936, 0.001404, wrist.z + Math.cos(ang) * 0.00936);
			tube("frogHandToe" + side + k, [wrist.subtract(shoulder), tip.subtract(shoulder)], [0.00078, 0.00078], mats.frogLeg, arm);
			ball("frogHandPad" + side + k, 0.002028, 0.002028, 0.002028, tip.subtract(shoulder), mats.frogLeg, arm);
		});
		nodes["arm" + side] = arm;

		// Hind leg, folded: thigh along the body pointing back, shin forward and down, long foot flat.
		const hip = bodyAt(-0.00624, s * 0.02496, -0.00468);
		const leg = new TransformNode("frogLeg" + side, scene);
		leg.parent = root;
		leg.position.copyFrom(hip);
		const thigh = new TransformNode("frogThigh" + side, scene);
		thigh.parent = leg;
		const knee = new Vector3(s * 0.036, 0.0135, -0.0465);
		// Thigh: 4.5 cm long and 2 cm thick at its middle, the fattest part after the body.
		const thighR = [0.0075, 0.0095, 0.01, 0.0088, 0.0068];
		const thighPts = [];
		for (let i = 0; i < 5; i++) {
			const t = i / 4;
			const bulge = Math.sin(Math.PI * t);
			thighPts.push(new Vector3(
				hip.x + (knee.x - hip.x) * t + s * 0.004 * bulge,
				hip.y + (knee.y - hip.y) * t + 0.003 * bulge,
				hip.z + (knee.z - hip.z) * t,
			));
		}
		tube("frogThighMass" + side, thighPts.map((p) => p.subtract(hip)), thighR, mats.frogLeg, thigh);

		// Shin: 3 cm, folded forward and down from the knee.
		const shin = new TransformNode("frogShin" + side, scene);
		shin.parent = thigh;
		shin.position.copyFrom(knee.subtract(hip));
		const shinMid = new Vector3(s * 0.0405, 0.0095, -0.033);
		const ankle = new Vector3(s * 0.042, 0.0045, -0.019);
		const shinR = [0.0064, 0.0052, 0.0038];
		tube("frogShinLimb" + side, [knee, shinMid, ankle].map((p) => p.subtract(knee)), shinR, mats.frogLeg, shin);
		ball("frogKnee" + side, 0.013, 0.013, 0.013, Vector3.Zero(), mats.frogLeg, shin);
		// Foot: 2.7 cm from ankle to the root of the toes, flat on the ground.
		const footTip = new Vector3(s * 0.046, 0.0028, 0.008);
		tube("frogFoot" + side, [ankle, new Vector3(s * 0.0445, 0.0032, -0.006), footTip].map((p) => p.subtract(knee)),
			[0.0038, 0.003, 0.0026], mats.frogLeg, shin);
		[[-0.55, 0.01092], [-0.25, 0.01404], [0.05, 0.01872], [0.35, 0.0156], [0.7, 0.01248]].forEach(([ang, len], k) => {
			const tip = new Vector3(footTip.x + s * Math.sin(ang) * len, 0.001404, footTip.z + Math.cos(ang) * len);
			tube("frogFootToe" + side + k, [footTip.subtract(knee), tip.subtract(knee)], [0.000858, 0.000858], mats.frogLeg, shin);
			ball("frogFootPad" + side + k, 0.002184, 0.002184, 0.002184, tip.subtract(knee), mats.frogLeg, shin);
		});

		// Dark mottling on the leg, set almost flush with the skin.
		const dice = makeDice(side === "L" ? 9071 : 4423);
		for (let k = 0; k < 6; k++) {
			const t = 0.2 + dice() * 0.6;
			const f = t * 4;
			const i0 = Math.min(3, Math.floor(f));
			const u = f - i0;
			const p = Vector3.Lerp(thighPts[i0], thighPts[i0 + 1], u);
			const rt = thighR[i0] + (thighR[i0 + 1] - thighR[i0]) * u;
			const phi = 0.2 + dice() * 1.4;
			const dir = new Vector3(s * Math.cos(phi), Math.sin(phi), 0);
			const c = p.add(dir.scale(rt - 0.0022)).subtract(hip);
			ball("frogThighSpot" + side + k, 0.005, 0.005, 0.005, c, mats.frogMottle, thigh);
		}
		for (let k = 0; k < 2; k++) {
			const u = 0.2 + dice() * 0.6;
			const p = Vector3.Lerp(knee, shinMid, u);
			const rt = shinR[0] + (shinR[1] - shinR[0]) * u;
			const phi = 0.3 + dice() * 1.2;
			const dir = new Vector3(s * Math.cos(phi), Math.sin(phi), 0);
			const c = p.add(dir.scale(rt - 0.0015)).subtract(knee);
			ball("frogShinSpot" + side + k, 0.0036, 0.0036, 0.0036, c, mats.frogMottle, shin);
		}
		nodes["leg" + side] = leg;
		nodes["thigh" + side] = thigh;
		nodes["shin" + side] = shin;
	}

	return nodes;
}

/** Open or close both eyelids: 0 is open, 1 is shut. */
export function lids(nodes, shut) {
	for (const lid of [nodes.lidL, nodes.lidR]) lid.rotation.x = LID_OPEN + (LID_SHUT - LID_OPEN) * shut;
}
