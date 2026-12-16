import { joint, muscle, oval, sheet } from "./frog-sculpt.js";

// Each finger bends at the knuckle and spreads to a soft terminal disc.
// Hind toes have a scalloped web across their first two joints.
function foot(parent, m, side, rear) {
	const digits = rear ? [
		[-0.076, 0.145], [-0.042, 0.207], [0.018, 0.254], [0.105, 0.263], [0.156, 0.164],
	] : [[-0.104, 0.071], [-0.044, 0.155], [0.05, 0.17], [0.127, 0.106]];
	const fingers = [];
	oval(parent, "Palm", m.frogBelly, 0, 0, 0, 0.055, 0.021, 0.058, 16, 0.193);
	digits.forEach(([x, z], i) => {
		const bend = (i % 2 ? 1 : -1) * 0.011;
		const path = [
			[side * x * 0.22, 0.003, 0.009, 0.014],
			[side * x * 0.52, 0.007, z * 0.43, 0.011],
			[side * (x * 0.75 + bend), -0.006, z * 0.74, 0.009],
			[side * x, -0.011, z, 0.007],
		];
		fingers.push(path);
		muscle(parent, "Finger", m.frogBelly, path, 8, 9, 0.215);
		oval(parent, "ToePad", m.frogBelly, side * x, -0.012, z, 0.014, 0.009, 0.016, 10, 0.318);
	});
	if (!rear) return;
	for (let i = 1; i < fingers.length; i++) {
		const [left, right] = [fingers[i - 1], fingers[i]];
		sheet(parent, "ToeWeb", m.frogBelly, 8, 4, (u, v) => {
			const ratio = v * (0.96 - 0.28 * Math.sin(Math.PI * u));
			const x = (1 - u) * left[1][0] + u * right[1][0];
			const z = (1 - u) * left[1][2] + u * right[1][2];
			return [x * (0.4 + 0.6 * ratio), ratio * 0.003, z * ratio, u, v, 0.218];
		}, { closed: false, flip: side < 0 });
	}
}

function hind(root, m, side) {
	const hip = joint(root, "Hip", side * 0.123, 0.176, -0.32);
	const knee = joint(hip, "Knee", side * 0.192, -0.053, 0.309);
	const ankle = joint(knee, "Ankle", side * 0.032, -0.062, -0.461);
	const heel = joint(ankle, "HindFoot", side * 0.084, -0.04, 0.25);
	muscle(hip, "Thigh", m.frogLeg, [
		[-side * 0.038, -0.028, -0.085, 0.002, 0.002],
		[side * 0.03, 0.005, -0.057, 0.091, 0.081],
		[side * 0.096, 0.032, 0.036, 0.131, 0.107],
		[side * 0.14, 0.031, 0.143, 0.119, 0.096],
		[side * 0.175, 0.006, 0.244, 0.096, 0.076],
		[side * 0.194, -0.048, 0.31, 0.065, 0.061],
		[side * 0.198, -0.064, 0.353, 0.002, 0.002],
	], 22, 26);
	muscle(knee, "Shin", m.frogLeg, [
		[-side * 0.042, 0.003, 0.019, 0.003],
		[0, 0, 0, 0.061],
		[side * 0.058, 0.002, -0.103, 0.079],
		[side * 0.066, -0.012, -0.224, 0.068],
		[side * 0.057, -0.034, -0.334, 0.047],
		[side * 0.032, -0.062, -0.461, 0.039],
		[side * 0.032, -0.068, -0.491, 0.002],
	], 18, 23, 0.91);
	muscle(ankle, "Instep", m.frogLeg, [
		[0, 0.005, -0.018, 0.022], [side * 0.021, -0.017, 0.018, 0.038],
		[side * 0.066, -0.028, 0.134, 0.032], [side * 0.084, -0.04, 0.25, 0.02],
	], 12, 12, 0.81);
	foot(heel, m, side, true);
	return { hip, knee, ankle, heel };
}

function front(root, m, side) {
	const shoulder = joint(root, "Shoulder", side * 0.165, 0.232, 0.112);
	const elbow = joint(shoulder, "Elbow", side * 0.125, -0.086, -0.098);
	const wrist = joint(elbow, "ForeFoot", side * 0.013, -0.125, 0.23);
	muscle(shoulder, "UpperArm", m.frogLeg, [
		[-side * 0.04, 0.021, 0.042, 0.025], [side * 0.028, 0.001, 0.006, 0.071],
		[side * 0.092, -0.048, -0.052, 0.056], [side * 0.129, -0.088, -0.097, 0.04],
		[side * 0.138, -0.097, -0.117, 0.003],
	], 14, 15);
	muscle(elbow, "ForeArm", m.frogLeg, [
		[0, 0.013, -0.027, 0.009], [0, 0, 0, 0.046],
		[side * 0.013, -0.029, 0.063, 0.065], [side * 0.015, -0.063, 0.124, 0.054],
		[side * 0.009, -0.096, 0.177, 0.032], [side * 0.013, -0.125, 0.23, 0.018],
	], 17, 17);
	foot(wrist, m, side, false);
	return { shoulder, elbow, wrist };
}

// Rest each palm on its own patch of stone. Test a few points at the
// wrist and tips, since a ridge can sit under just one hand. Cache the
// angles until the frog changes perches or turns on the stone.
function grip(foot, perch, length) {
	const { Ray, Vector3 } = BABYLON;
	const matrix = foot.computeWorldMatrix(true);
	function gap(x, z) {
		const pad = Vector3.TransformCoordinates(new Vector3(x, -0.021, z), matrix);
		const ray = new Ray(new Vector3(pad.x, pad.y + length, pad.z), Vector3.Down(), 2 * length);
		const hit = ray.intersectsMesh(perch.mesh);
		return hit.hit ? (pad.y - hit.pickedPoint.y) / length : 0;
	}
	const high = Math.min(gap(-0.036, 0), gap(0.036, 0), gap(0, 0.04));
	const tips = Math.min(gap(-0.041, 0.105), gap(0.046, 0.139));
	return {
		bend: Math.max(-0.39, Math.min(0.245, (high - 0.006) / 0.238)),
		tilt: Math.max(-0.47, Math.min(0.51, (tips - high) / 0.13)),
	};
}

export function frogLegs(root, mats, side) {
	const { hip, knee, ankle, heel } = hind(root, mats, side);
	const { shoulder, elbow, wrist } = front(root, mats, side);
	let stone = null, yaw = 0, rear, hand;
	function flex(push, reach, brace, perch) {
		// Unfold the Z of the hind limb. The ankle turns independently of
		// the knee so the toes stream behind rather than pointing forward.
		hip.rotation.y = side * 1.97 * push;
		knee.rotation.y = -side * 2.08 * push;
		ankle.rotation.y = side * 2.57 * push;
		heel.rotation.x = 0.16 * push;
		shoulder.rotation.y = side * (0.63 * push - 0.65 * reach);
		shoulder.rotation.x = -0.33 * push + 0.19 * reach;
		elbow.rotation.x = -0.64 * push - 0.22 * reach;
		elbow.rotation.y = -side * (0.51 * push - 0.34 * reach);
		wrist.rotation.x = 0.69 * push + 0.22 * reach;
		shoulder.position.y = 0.232 + brace * 0.017;
		elbow.rotation.z = -side * brace * 0.22;
		ankle.rotation.x = 0;
		if (!perch || !perch.mesh || perch.mesh.isDisposed()) return;
		if (stone !== perch || Math.abs(root.rotation.y - yaw) > 0.084) {
			stone = perch;
			yaw = root.rotation.y;
			rear = grip(heel, perch, root.scaling.x);
			hand = grip(wrist, perch, root.scaling.x);
		}
		ankle.rotation.x += rear.bend;
		heel.rotation.x += rear.tilt - rear.bend;
		elbow.rotation.x += hand.bend;
		wrist.rotation.x += hand.tilt - hand.bend;
	}
	return { shoulder, knee, flex };
}
