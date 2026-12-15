// The display alcove stays in its original position, between the two doorways.
import { blocker, box, cylinder, sphere, zWallWithOpenings } from "./mesh.js";
import { buildRavenStone } from "./raven-stone.js";
import { finishShell } from "./house-shell.js";
import { sittingRoom } from "./sitting-room.js";
import { sleepingRoom } from "./sleeping-room.js";
import { diningRoom } from "./dining-room.js";
import { mergeStatic } from "./merge.js";
import { layBoards } from "./house-finishes.js";
import { furnishPantry } from "./pantry.js";
import { wallBaskets } from "./wall-baskets.js";
import { fieldDesk } from "./field-desk.js";

export function fitRoom(scene, mats, room) {
	const F = room.floor;
	const built = [
		...finishShell(scene, room.finishes, room),
		...sittingRoom(scene, mats, room),
		...sleepingRoom(scene, mats, room),
		...diningRoom(scene, mats, room),
		...wallBaskets(scene, room.finishes),
		...fieldDesk(scene, room.finishes, F),
	];
	const add = (...meshes) => built.push(...meshes);
	const ax = 0;
	const az = room.back + 0.335; // the case is 0.55 m deep, off the plaster
	blocker(scene, "alcoveBlock", { x: 1.8, z: 0.55, px: ax, py: F, pz: az });
	add(
		box(scene, "alcoveSideWest", { x: 0.08, y: 1.86, z: 0.55, px: ax - 0.86, py: F + 1.0, pz: az, mat: mats.teakWall }),
		box(scene, "alcoveSideEast", { x: 0.08, y: 1.86, z: 0.55, px: ax + 0.86, py: F + 1.0, pz: az, mat: mats.teakWall }),
		box(scene, "alcoveBottom", { x: 1.8, y: 0.1, z: 0.55, px: ax, py: F + 0.1, pz: az, mat: mats.teakWall }),
		box(scene, "alcoveTop", { x: 1.96, y: 0.09, z: 0.55, px: ax, py: F + 1.95, pz: az, mat: mats.teakWall }),
		// The inside of the back is the room's own pale plaster and not teak: it is the face the lamp falls
		// on, and a dark one would swallow the only light in there.
		box(scene, "alcoveBack", { x: 1.72, y: 1.8, z: 0.04, px: ax, py: F + 1.0, pz: room.back + 0.02, mat: mats.interiorPlaster }),
		box(scene, "alcoveShelf", { x: 1.72, y: 0.05, z: 0.5, px: ax, py: F + 0.98, pz: az + 0.02, mat: mats.teakWall }),
		box(scene, "alcoveLamp", { x: 0.6, y: 0.05, z: 0.3, px: ax, py: F + 1.78, pz: az, mat: mats.interiorGlow }),
		// Two things standing in it. A bowl on the shelf and a tall jar on the floor of the case: brass for
		// the one, because it is the only metal in the room and it takes the lamp high, terracotta for the
		// other, because it is the same clay as the pots outside.
		sphere(scene, "alcoveBowl", { diameter: 0.32, diameterY: 0.16, segments: 10, px: ax - 0.42, py: F + 1.08, pz: az + 0.02, mat: mats.brass }),
		cylinder(scene, "alcoveJar", { diameter: 0.26, diameterTop: 0.16, height: 0.44, tessellation: 12, px: ax + 0.44, py: F + 0.37, pz: az + 0.04, mat: mats.pot }),
	);

	// A raven cut from one block of black stone, standing on the shelf of the alcove. The master asked for this
	// one to be kept, but as an art piece and not as a bird: it was one of three candidates stood side by side on
	// a table in the Museum, and it lost. It lost deservedly — flat planes all over, matchstick legs, a rake for
	// a tail and no wings at all, so it reads as a bird-shaped arrangement of slabs rather than as a bird. But it
	// is a good *object*, and a lit teak recess with a brass bowl in it is exactly where a strange dark object
	// belongs: the alcove lamp is fixed above the shelf, so the bird is lit from above the way a sculpture is.
	//
	// It is turned a quarter way round rather than squared to the room. A bird facing straight out of the alcove
	// shows the visitor its bill end-on, and the bill is the one part of this bird that is worth looking at.
	//
	// `long` is 0.38 rather than the 0.52 the bench uses: the shelf is 0.5 m deep and the bird is 0.66 m long at
	// full size, so at 0.38 it is 0.48 m and stands wholly on the shelf instead of hanging over its edge.
	{
		const bird = buildRavenStone(scene, mats, { long: 0.38, tag: 0 });
		bird.root.position.set(ax + 0.34, F + 1.005, az + 0.02);
		bird.root.rotation.y = -0.7;
		for (const m of bird.root.getChildMeshes(false)) m.name = `alcoveRaven${m.name.replace(/^ravenStone/, "")}`;
	}

	layBoards(scene, room.boards, built);
	for (const mesh of built) mesh.receiveShadows = true;
	const grouped = mergeStatic(scene, built, {
		name: "inside", cell: 7, skip: mesh => mesh.name.startsWith("alcove") || mesh.checkCollisions || mesh.stir,
	});
	const lamps = [
		{ name: "roomLampWest", x: -1.06, y: 2.89, z: -6.78, intensity: 9.5 },
		{ name: "roomLampEast", x: 4.03, y: 2.47, z: -6.8, intensity: 3.15 },
		{ name: "roomLampEastRear", x: 4.03, y: 2.47, z: -7.7, intensity: 3.15 },
		{ name: "bedsideWest", x: -6.075, y: 1.56, z: -11.215, intensity: 1.55, range: 2.55 },
		{ name: "bedsideEast", x: -3.825, y: 1.56, z: -11.215, intensity: 1.55, range: 2.55 },
		{ name: "kitchenLight", x: 3.06, y: 2.02, z: -10.93, intensity: 2.25, range: 3.8 },
		{ name: "deskLight", x: -6.09, y: 1.685, z: -5.811, intensity: 0.9, range: 2.45 },
		{ name: "alcoveLamp", x: ax, y: F + 1.66, z: az + 0.06, intensity: 2.4, range: 3.0 },
	];
	return { meshes: grouped.made, lamps };
}

export function fitStoreRoom(scene, mats, { inside, window: win, finishes }) {
	const built = [];
	const add = (...meshes) => {
		built.push(...meshes);
		return meshes;
	};

	const skin = 0.05; // the same plaster skin the room's walls wear
	const F = inside.y0; // the floor's top, level with the room's
	const cx = (inside.x0 + inside.x1) / 2;
	const z0 = inside.z0 + skin; // the face of the plaster a visitor looks at
	const fz1 = -11.8; // where the room's own teak floor begins: the two meet under the doorway

	// The floor runs north under the doorway and up to the plaster, so the two floors read as one
	// floor with a wall going through it, which is what they are.
	const floor = box(scene, "storeFloor", {
		x: inside.x1 - inside.x0,
		y: 0.1,
		z: fz1 - inside.z0,
		px: cx,
		py: F - 0.05,
		pz: (inside.z0 + fz1) / 2,
		mat: mats.teakWall,
	});
	floor.checkCollisions = true;
	add(floor);

	// Three walls of plaster, a ceiling, and a hole in the back wall for the window the villa.js cuts.
	// The ceiling is new: the eye that looks through the doorway never gets high enough to see over the
	// lintel, so for as long as the room was only looked at from inside the house a skin over the cement
	// roof was a mesh for nobody. Now the room has a band of glass high in its back wall, and a visitor
	// on the lawn behind the house looks UP through it: every ray that passes that band is rising, and
	// the first thing it meets is the underside of the roof — bare cement, lit by no lamp in this file,
	// and drawn black. Lined and lit, that same band of glass shows the lit ceiling of a room.
	//
	// The lining's hole is the window's own, and not a hair smaller: two holes 5 cm apart on one sight
	// line is a step in the reveal, and a step that catches the light at one edge and not the other.
	const northLining = win
		? zWallWithOpenings(scene, "storeLining", {
			z: inside.z0 + skin / 2,
			thickness: skin,
			x0: inside.x0,
			x1: inside.x1,
			y0: F,
			y1: inside.y1,
			openings: [win],
			mat: finishes.plaster,
			collide: false,
		})
		: [box(scene, "storeLiningNorth", { x: inside.x1 - inside.x0, y: inside.y1 - F, z: skin, px: (inside.x0 + inside.x1) / 2, py: (F + inside.y1) / 2, pz: inside.z0 + skin / 2, mat: finishes.plaster })];
	add(
		...northLining,
		box(scene, "storeLiningCeiling", { x: inside.x1 - inside.x0, y: skin, z: inside.z1 - inside.z0, px: cx, py: inside.y1 - skin / 2, pz: (inside.z0 + inside.z1) / 2, mat: finishes.plaster }),
		box(scene, "storeLiningWest", { x: skin, y: inside.y1 - F, z: inside.z1 - z0, px: inside.x0 + skin / 2, py: (F + inside.y1) / 2, pz: (z0 + inside.z1) / 2, mat: finishes.plaster }),
		box(scene, "storeLiningEast", { x: skin, y: inside.y1 - F, z: inside.z1 - z0, px: inside.x1 - skin / 2, py: (F + inside.y1) / 2, pz: (z0 + inside.z1) / 2, mat: finishes.plaster }),
	);

	const lamps = furnishPantry(scene, built, finishes, inside, win);
	for (const mesh of built) mesh.receiveShadows = true;
	const grouped = mergeStatic(scene, built, { name: "pantry", cell: 7, skip: mesh => mesh.checkCollisions });
	return { meshes: grouped.made, lamps };
}
