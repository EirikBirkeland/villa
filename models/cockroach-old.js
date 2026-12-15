// The original Villa cockroach, kept on the inspection bench for comparison.
import { sphere, cylinder } from "../src/mesh.js";

export function build(scene, mats, long) {
	const { TransformNode } = BABYLON;
	const wide = long * 0.44;
	const n = (what) => `cockroach9${what}`;
	const root = new TransformNode(n(""), scene);

	// The body, laid along z with its head towards +z, and flatter than its width. It stands up off the
	// paving on its legs, the way a roach does, rather than lying flat on it.
	sphere(scene, n("Shell"), {
		diameterX: wide, diameterY: wide * 0.4, diameterZ: long, segments: 8,
		mat: mats.cockroachShell, parent: root, tile: 0.02,
	});
	// The shield over the head: a plate, narrower and flatter than the belly, sitting forward on it. Flat
	// is the point — a dome of it is a second body growing out of the first.
	sphere(scene, n("Shield"), {
		diameterX: wide * 0.76, diameterY: wide * 0.16, diameterZ: long * 0.3,
		px: 0, py: long * 0.055, pz: long * 0.36, mat: mats.cockroachShield, parent: root, tile: 0.02,
	});
	// The head itself, tucked under the shield's front lip, and two dark eyes on it.
	sphere(scene, n("Head"), {
		diameterX: wide * 0.44, diameterY: wide * 0.34, diameterZ: long * 0.15,
		px: 0, py: -long * 0.015, pz: long * 0.48, mat: mats.cockroachLeg, parent: root, tile: 0.02,
	});

	// Two antennae: a thigh out in front and a whip beyond it, each turned a little further than the
	// last, so the pair sweeps forward and out the way a roach's do. They are longer than the body,
	// which is the first thing about a big cockroach and the one shape nobody mistakes for anything else.
	for (const side of [1, -1]) {
		const shoulder = new TransformNode(n(`Antenna${side}`), scene);
		shoulder.parent = root;
		shoulder.position.set(side * wide * 0.2, long * 0.13, long * 0.5);
		const thigh = cylinder(scene, n(`AntennaThigh${side}`), {
			diameter: long * 0.034, height: long * 0.45, tessellation: 4, mat: mats.cockroachLeg, parent: shoulder,
			rx: Math.PI / 2 - 0.18, pz: long * 0.22, py: long * 0.03, tile: 0.01,
		});
		cylinder(scene, n(`AntennaWhip${side}`), {
			diameter: long * 0.024, height: long * 0.6, tessellation: 4, mat: mats.cockroachLeg, parent: thigh,
			rx: Math.PI / 2 - 0.4, pz: long * 0.47, py: long * 0.04, tile: 0.01,
		});
		shoulder.rotation.y = side * 0.5;
	}

	// Six legs, three a side, each in two pieces so it can lift and put down. They are as thick as a
	// sewing needle and are only ever seen from half a metre, but a leg that moves is the difference
	// between a brown oval and an insect.
	for (const side of [1, -1]) {
		for (let i = 0; i < 3; i++) {
			const hip = new TransformNode(n(`Hip${side}${i}`), scene);
			hip.parent = root;
			hip.position.set(side * wide * 0.4, -wide * 0.18, long * (0.26 - i * 0.26));
			// The thigh hangs from its hip rather than being centred on it, so turning the hip swings the
			// foot, which is what a leg does. Short: a roach's legs are not longer than its body is wide,
			// and a needle of one reads as a scratch on the picture.
			const thigh = cylinder(scene, n(`Leg${side}${i}`), {
				diameter: long * 0.03, height: long * 0.3, tessellation: 4, mat: mats.cockroachLeg, parent: hip,
				py: -long * 0.15, tile: 0.01,
			});
			thigh.rotation.z = side * 0.62;
			hip.rotation.z = side * 0.62;
		}
	}

	// The old scurry pose at rest, facing the same direction as the new specimen.
	root.position.y = long * 0.32;
	return root;
}
