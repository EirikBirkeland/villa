import { box, cylinder, blocker } from "./mesh.js";

// The wings run on the room side of the fixed glass. Keep the pulls on
// the leading edges so the open doors still have a handle within reach.
function frontLeaf(scene, mats, side) {
	const root = new BABYLON.TransformNode(side < 0 ? "frontDoorLeft" : "frontDoorRight", scene);
	root.position.set(side * 2.07, 0, -4.215);
	const piece = (name, mat, x, y, z, px, py, pz = 0) =>
		box(scene, name, { x, y, z, px, py, pz, mat, parent: root });
	piece("doorGlass", mats.glass, 1.28, 2.165, 0.018, 0, 1.89);
	piece("doorFoot", mats.beam, 1.28, 0.2, 0.073, 0, 0.71);
	piece("doorRail", mats.beam, 1.28, 0.105, 0.073, 0, 3.02);
	piece("doorInlay", mats.brass, 1.28, 0.008, 0.075, 0, 0.777);
	for (const end of [-1, 1]) {
		piece("doorStile", mats.teakWall, 0.09, 2.463, 0.078, end * 0.685, 1.8415);
		// A round brass pull on each face, clear of the fixed jamb.
		const px = -side * 0.685;
		cylinder(scene, "doorHandle", {
			diameter: 0.025, height: 0.38, tessellation: 16,
			px, py: 1.64, pz: end * 0.098, parent: root, mat: mats.brass,
		});
		for (const py of [1.49, 1.79]) {
			piece("doorHandleFoot", mats.brass, 0.028, 0.028, 0.061, px, py, end * 0.068);
		}
	}
	return { root, halfWidth: 0.73, closedX: side * 0.73 };
}

export function makeFrontEntry(scene, mats, rearSlide) {
	const parts = [];
	const frame = (name, x, y, z, px, py, pz = -3.95, mat = mats.teakWall) => {
		const mesh = box(scene, name, { x, y, z, px, py, pz, mat });
		parts.push(mesh);
		return mesh;
	};
	frame("frontPier", 0.72, 3.75, 0.26, 6.34, 2.375).checkCollisions = true;
	frame("frontHead", 10.1, 0.26, 0.4, 0.95, 4.13);
	for (const [left, right] of [[-4.1, -1.46], [1.46, 6]]) {
		const x = right - left;
		const px = (left + right) / 2;
		frame("frontGlass", x, 3.2, 0.06, px, 2.4, -3.95, mats.glass).checkCollisions = true;
		frame("frontSill", x, 0.3, 0.4, px, 0.65);
	}
	for (const px of [-4.075, 3.55]) frame("mullion", 0.145, 3.2, 0.3, px, 2.4);
	for (const side of [-1, 1]) {
		frame("entryJamb", 0.15, 3.5, 0.33, side * 1.515, 2.25).checkCollisions = true;
		// Keep walkers clear of the pockets even with the leaves drawn shut.
		blocker(scene, "doorPocket", { x: 1.36, z: 0.29, px: side * 2.12, py: 0.6, pz: -4.12 });
	}
	frame("entryTransom", 2.88, 0.8, 0.04, 0, 3.6, -3.95, mats.glass);
	frame("entryLintel", 2.88, 0.14, 0.37, 0, 3.13, -3.97, mats.beam);
	frame("doorTrack", 5.72, 0.082, 0.12, 0, 3.113, -4.215, mats.darkMetal);
	frame("trackCover", 5.86, 0.146, 0.045, 0, 3.124, -4.29, mats.beam);
	frame("entryThreshold", 2.9, 0.098, 0.44, 0, 0.547, -4.01, mats.wood).checkCollisions = true;
	frame("doorGuide", 5.66, 0.016, 0.026, 0, 0.604, -4.215, mats.brass);

	const leaves = [-1, 1].map(side => frontLeaf(scene, mats, side));
	for (const leaf of leaves) parts.push(...leaf.root.getChildMeshes());
	const casters = parts.filter(mesh => mesh.material !== mats.glass);
	for (const mesh of casters) mesh.receiveShadows = true;

	scene.slidingDoors = [
		slidingDoor(0, leaves),
		slidingDoor(-2.5, [{ root: rearSlide, halfWidth: 0.62, closedX: -2.5 }]),
	];
	return { parts, casters };
}

// The walk reads the same positions the renderer uses, including mid-slide.
function slidingDoor(x, leaves) {
	const z = leaves[0].root.position.z;
	const openX = leaves.map(leaf => leaf.root.position.x);
	const halfWidth = leaves.reduce((sum, leaf) => sum + leaf.halfWidth, 0);
	let position = 1;
	let goal = 1;

	function inOpening(visitor) {
		return visitor.y > 0.5 && visitor.y < 3.1 &&
			Math.abs(visitor.z - z) < 0.39 && Math.abs(visitor.x - x) < halfWidth + 0.32;
	}

	return {
		get opening() {
			return position * position * (3 - 2 * position);
		},
		blocks(px, pz, radius) {
			if (Math.abs(pz - z) >= radius + 0.05) return false;
			return leaves.some(leaf => Math.abs(px - leaf.root.position.x) < leaf.halfWidth + radius);
		},
		toggle(visitor) {
			if (visitor.y < 0.6 || visitor.y > 3.4) return;
			const dx = Math.max(0, Math.abs(visitor.x - x) - halfWidth);
			if (Math.hypot(dx, visitor.z - z) > 2.2) return;
			if (goal === 1 && inOpening(visitor)) return;
			goal = 1 - goal;
			return true;
		},
		step(delta, visitor) {
			if (position === goal) return false;
			if (goal === 0 && inOpening(visitor)) goal = 1;
			const travel = delta / 0.76;
			position = goal ? Math.min(1, position + travel) : Math.max(0, position - travel);
			const eased = this.opening;
			leaves.forEach(({ root, closedX }, index) => {
				root.position.x = closedX + (openX[index] - closedX) * eased;
			});
			return true;
		},
	};
}
