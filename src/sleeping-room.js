// A sleeping alcove facing the garden, with a clear aisle beside the rear door.
import { blocker, box, cylinder, plane, revolve, sphere } from "./mesh.js";
import { timber } from "./lounger.js";
import { bedroomMaterials } from "./sleeping-art.js";
import { bedding } from "./sleeping-linen.js";

const { TransformNode } = BABYLON;

export function sleepingRoom(scene, mats, room) {
	const built = [];
	const cx = -4.95;
	const floor = room.floor;
	const wall = room.back;
	const centre = wall + 1.22;
	const fabric = bedroomMaterials(scene);
	const { teak, walnut, linen, indigo, brass, cane, ceramic, shade, picture } = fabric;
	const add = mesh => {
		mesh.receiveShadows = true;
		built.push(mesh);
		return mesh;
	};

	// The lounger joinery already has eased edges and timber cut with the grain.
	// Its boards normally share a hinge. These can be merged individually.
	const bench = new TransformNode("bedJoinery", scene);
	function board(name, mat, x, y, z, width, height, depth, upright = false) {
		const piece = timber(bench, mat, width, height, depth, x, y, z, upright);
		piece.name = name;
		piece.parent = null;
		if (name === "bedBase" || name === "bedRail") {
			const colors = piece.getVerticesData(BABYLON.VertexBuffer.ColorKind);
			const points = piece.getVerticesData(BABYLON.VertexBuffer.PositionKind);
			for (let index = 0; index < piece.getTotalVertices(); index++) {
				const t = points[index * 3 + 1] / height;
				const shade = name === "bedBase" ? 0.28 + 0.34 * t : 0.76 + 0.22 * t;
				for (let channel = 0; channel < 3; channel++) colors[4 * index + channel] *= shade;
			}
			piece.setVerticesData(BABYLON.VertexBuffer.ColorKind, colors);
		}
		return add(piece);
	}
	function piece(name, mat, px, py, pz, x, y, z) {
		return add(box(scene, name, { x, y, z, px, py, pz, mat }));
	}

	// A low plinth, recessed in shadow under two broad rails.
	blocker(scene, "sleepingPlatformBlock", { x: 1.88, z: 2.19, px: cx, py: floor, pz: centre });
	function surround(name, mat, base, width, depth, height, rim) {
		for (const sign of [-1, 1]) {
			board(name, mat, cx, floor + base, centre + sign * (depth - rim) / 2, width, height, rim);
			board(name, mat, cx + sign * (width - rim) / 2, floor + base, centre, rim, height, depth - 2 * rim);
		}
	}
	surround("bedBase", walnut, 0, 1.56, 1.91, 0.163, 0.11);
	surround("bedRail", teak, 0.163, 1.87, 2.16, 0.103, 0.18);
	surround("bedRebate", walnut, 0.265, 1.81, 2.11, 0.013, 0.17);
	surround("bedLip", teak, 0.277, 1.89, 2.18, 0.029, 0.182);
	board("bedMattress", linen, cx, floor + 0.306, centre, 1.589, 0.235, 2.005);
	bedding(scene, fabric, cx, floor + 0.586, centre).forEach(add);

	// Bound rush mat at the foot, with indigo cloth wrapped along its short ends.
	piece("bedMat", cane, cx, floor + 0.005, centre + 1.065, 2.244, 0.01, 1.03);
	for (const sign of [-1, 1]) {
		piece("bedMatBinding", indigo, cx + sign * 1.066, floor + 0.012, centre + 1.065, 0.085, 0.015, 1.026);
	}

	// Teak battens return around a framed cane panel. Keep a fine shadow
	// between battens and a separate brass line under the cap.
	piece("bedHeadboard", walnut, cx, floor + 0.678, wall + 0.037, 2.724, 1.336, 0.069);
	for (let index = -20; index <= 20; index++) {
		board("bedBatten", teak, cx + index * 0.066, floor + 0.02, wall + 0.084,
			0.055, 1.325, 0.037, true);
	}
	board("bedHeadCap", teak, cx, floor + 1.347, wall + 0.083, 2.764, 0.047, 0.164);
	piece("bedInlay", brass, cx, floor + 1.339, wall + 0.108, 2.73, 0.009, 0.014);
	board("bedPanelEdge", walnut, cx, floor + 0.385, wall + 0.131, 1.875, 0.884, 0.087);
	piece("bedCane", cane, cx, floor + 0.838, wall + 0.177, 1.786, 0.782, 0.014);

	// Floating print and paper mount inside a shadow gap.
	const artY = floor + 2.093;
	piece("bedPictureBack", walnut, cx, artY, wall + 0.021, 1.812, 0.985, 0.035);
	piece("bedPaperMount", linen, cx, artY, wall + 0.04, 1.745, 0.923, 0.011);
	add(plane(scene, "bedPicture", { width: 1.588, height: 0.794, px: cx, py: artY, pz: wall + 0.048, ry: Math.PI, mat: picture }));
	for (const sign of [-1, 1]) {
		board("bedFrame", teak, cx + sign * 0.9, artY - 0.5, wall + 0.053, 0.033, 1, 0.063);
		board("bedFrame", teak, cx, artY + sign * 0.483 - 0.017, wall + 0.053, 1.769, 0.034, 0.063);
	}

	function readingLamp(x, y, z) {
		const turn = (name, mat, profile) => add(revolve(scene, name, { mat, profile, sides: 40, px: x, py: y, pz: z }));
		turn("lampVase", ceramic, [
			[0.052, 0], [0.055, 0.009], [0.049, 0.016], [0.069, 0.039], [0.086, 0.079],
			[0.088, 0.096], [0.086, 0.115], [0.079, 0.134], [0.064, 0.152], [0.041, 0.171],
			[0.035, 0.19], [0.035, 0.207], [0.038, 0.212], [0.036, 0.217], [0.001, 0.217],
		]);
		turn("lampFootRing", brass, [[0.054, 0], [0.057, 0.004], [0.056, 0.012], [0.047, 0.012]]);
		turn("lampGlazeBand", brass, [[0.088, 0.098], [0.089, 0.101], [0.088, 0.104]]);
		turn("lampSocket", brass, [
			[0.037, 0.216], [0.037, 0.225], [0.012, 0.231], [0.009, 0.441], [0.001, 0.442],
		]);
		for (const height of [0.242, 0.441]) {
			const radius = height < 0.4 ? 0.148 : 0.109;
			turn("lampRim", brass, [
				[radius, height - 0.005], [radius, height + 0.005],
				[radius - 0.008, height + 0.005], [radius - 0.008, height - 0.005],
			]);
		}
		turn("lampSilk", shade, [[0.147, 0.245], [0.108, 0.442], [0.104, 0.442], [0.143, 0.245]]);
		add(sphere(scene, "bedBulb", { diameter: 0.085, diameterY: 0.113, px: x, py: y + 0.339, pz: z, mat: shade }));
		add(cylinder(scene, "lampDiffuser", { diameter: 0.213, height: 0.003, px: x, py: y + 0.431, pz: z, mat: shade }));
	}
	for (const sign of [-1, 1]) {
		const x = cx + 1.125 * sign;
		const z = wall + 0.418;
		blocker(scene, "bedsideBlock", { x: 0.393, z: 0.55, px: x, py: floor, pz: z });
		for (const dx of [-0.145, 0.145]) {
			for (const dz of [-0.197, 0.197]) board("bedsideLeg", walnut, x + dx, floor, z + dz, 0.046, 0.395, 0.046, true);
		}
		board("bedsideShelf", teak, x, floor + 0.112, z, 0.364, 0.022, 0.477);
		board("bedsideCabinet", walnut, x, floor + 0.351, z, 0.371, 0.23, 0.488);
		board("bedsideDrawer", teak, x, floor + 0.369, z + 0.247, 0.34, 0.181, 0.036);
		board("bedsideTop", teak, x, floor + 0.581, z - 0.021, 0.396, 0.043, 0.503);
		board("bedsideApron", teak, x, floor + 0.581, z + 0.251, 0.396, 0.043, 0.042);
		add(sphere(scene, "bedsidePull", { diameter: 0.039, diameterZ: 0.032, px: x, py: floor + 0.465, pz: z + 0.277, mat: brass }));
		readingLamp(x, floor + 0.624, wall + 0.36);
	}
	// A small book with paper edges and a brass bookmark on the right.
	const right = cx + 1.125;
	const bookZ = wall + 0.594;
	for (const y of [0.627, 0.655]) piece("bedBook", walnut, right, floor + y, bookZ, 0.195, 0.006, 0.129);
	piece("bedPages", linen, right, floor + 0.641, bookZ, 0.184, 0.023, 0.12);
	piece("bedBookSpine", walnut, right + 0.094, floor + 0.64, bookZ, 0.01, 0.026, 0.129);
	piece("bedBookFoil", brass, right, floor + 0.659, bookZ, 0.077, 0.001, 0.031);
	piece("bedBookmark", brass, right - 0.043, floor + 0.649, bookZ + 0.065, 0.014, 0.0018, 0.041);
	add(revolve(scene, "bedsideDish", { px: cx - 1.125, pz: bookZ, py: floor + 0.624, mat: ceramic, sides: 30,
		profile: [[0.048, 0], [0.05, 0.006], [0.076, 0.02], [0.08, 0.032], [0.075, 0.034], [0.069, 0.024], [0.041, 0.013], [0, 0.011]],
	}));

	// A short screen keeps the pillows out of sight from the writing chair.
	// The end nearest the centre of the room is open for a full stride.
	const screenZ = -7.864;
	const height = room.ceiling - floor;
	blocker(scene, "bedScreenBlock", { x: 0.605, z: 0.105, px: -5.96, py: floor, pz: screenZ });
	for (let index = 0; index < 8; index++) {
		const x = -6.23 + index * 0.078;
		const slat = board("bedScreen", teak, x, floor + 0.039, screenZ, 0.031, height - 0.078, 0.085, true);
		slat.rotation.y = -0.19;
	}
	for (const level of [0, height - 0.04]) board("screenRail", walnut, -5.96, floor + level, screenZ, 0.607, 0.04, 0.114);
	bench.dispose();
	return built;
}
