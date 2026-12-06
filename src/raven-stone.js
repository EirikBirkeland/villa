// A raven cut from one block of black stone, standing on its own plinth.
//
// Stood up on the bench by `src/inspect.js`, and hung beside the cage in the Museum when the owner has chosen.
//
// WHY IT IS SHAPED THE WAY IT IS. Every other bird here is a lump with things added to it: an ellipsoid for the
// body, boxes for the wings, a ball for the head. That reads as a toy at close range, and the way out is the way a
// carver works — take a block and cut the bird out of it. So the body is one faceted block whose eight corners are
// placed by hand where a bird's hip, breast, shoulder and rump actually sit; the head is a wedge cut out of the
// front of that, flat on the crown, with the brow overhanging the bill; the bill is a wedge with a nearly straight
// top edge and flat sides, which is the shape that separates a crow's head from a sparrow's; the folded wings are
// flat slabs lying along the flanks, because a folded wing is a plane and not a tube; and the tail is a shallow
// wedge square at the tip, because a raven does not fan.
//
// Nothing here moves. A specimen is a specimen.
import { box, sphere, metricUVs, patternUp } from "./mesh.js";

const { TransformNode, VertexData, Mesh } = BABYLON;

/** A block with its eight corners placed by hand: four below, four above, given in fractions of the bird's length. */
function block(scene, name, corners, mat, parent, tile) {
	const positions = [];
	for (const c of corners) positions.push(c[0], c[1], c[2]);
	// Eight corners, six faces, twelve triangles, every face flat. A box with its corners moved is the same thing
	// with a better name, and a faceted bird needs the facets: a smooth-shaded block is a bag of stone.
	const faces = [
		[0, 1, 3, 2], // under
		[4, 6, 7, 5], // over
		[0, 2, 6, 4], // behind
		[1, 5, 7, 3], // before
		[0, 4, 5, 1], // left
		[2, 3, 7, 6], // right
	];
	const indices = [];
	for (const [a, b, c, d] of faces) indices.push(a, c, b, a, d, c);
	const normals = [];
	VertexData.ComputeNormals(positions, indices, normals);
	const data = new VertexData();
	data.positions = positions;
	data.indices = indices;
	data.normals = normals;
	// NO texture coordinates of my own. `metricUVs` in `src/mesh.js` writes them in metres afterwards, and it
	// needs four vertices to a face or it walks away untouched: the first version of this file wrote its own UVs
	// first and `metricUVs` then returned early, leaving an empty array where the coordinates should have been.
	// Every vertex then came out NaN, every bounding box came out infinite, and the bench reported a clean frame
	// with a bird made of nothing in it.
	const mesh = new Mesh(name, scene);
	data.applyToMesh(mesh);
	mesh.material = mat;
	mesh.parent = parent;
	if (tile) metricUVs(mesh, tile, patternUp(mat));
	return mesh;
}

/**
 * The stone raven. `long` is its length from the tip of the tail to the tip of the bill, in metres, measured on
 * the block alone and not on the plinth.
 */
export function buildRavenStone(scene, mats, { long = 0.52, tag = 0 } = {}) {
	const root = new TransformNode(`ravenStone${tag}`, scene);
	const plinth = new TransformNode(`ravenStonePlinth${tag}`, scene);
	plinth.parent = root;
	// THESE TWO MUST BE PARENTED TO THE PLINTH. They were not, and `box()` does not complain: a mesh with no parent
	// is simply left where it was made, at the world origin, which in the garden is under the lawn and invisible.
	// On the bench the bird stands at the origin too, so the plinth looked perfectly built and the fault was
	// invisible — it only showed in the hall, where the bird was carried to the museum and its plinth was left
	// behind in the grass. The stone raven therefore stood on nothing, 25 cm above the table it was meant to stand
	// on, and two of its twenty-five parts were somewhere else in the world altogether.
	box(scene, `ravenStoneBase${tag}`, { x: 0.36, y: 0.06, z: 0.66, py: 0.03, pz: 0.04, mat: mats.musePlinth, tile: 0.8, parent: plinth });
	box(scene, `ravenStoneStem${tag}`, { x: 0.28, y: 0.18, z: 0.44, py: 0.15, pz: 0.04, mat: mats.musePlinth, tile: 0.8, parent: plinth });

	const body = new TransformNode(`ravenStoneBody${tag}`, scene);
	body.parent = root;
	// The plinth is scaled by the bird's own size (see the end of this function), so the height the bird stands at
	// has to be scaled by the same amount or the bird hovers over its plinth. At `long` 0.52 the two agree and the
	// gap is zero, which is why this was never wrong on the bench; at the 0.447 the hall asked for, the plinth's top
	// came to 0.206 while the bird was set at 0.24 and floated 3.4 cm above it.
	body.position.y = 0.24 * (long / 0.52);

	const k = long; // the block below is drawn at fractions of one metre and then scaled
	// Eight corners, each scaled by the bird's own length. Written the flat way once — `a.map((v) => v * k)` — and
	// that turns eight corners into eight NUMBERS, so every corner read for its coordinates was undefined and the
	// whole bird was made of undefined positions: 21 meshes, all of them finite-looking in the count and empty in
	// the geometry, and a bench that reported a clean frame. A flat list of numbers does not survive `.map` into
	// a list of corners, and nothing in the drawing says so unless the mesh is weighed.
	const p = (corners) => corners.map((c) => [c[0] * k, c[1] * k, c[2] * k]);
	const slate = mats.museSlate;

	// The trunk. Hips narrow at the keel, shoulders wide, the back a little above the breast so the bird sits
	// with its weight forward, as a perched bird does.
	block(
		scene,
		`ravenStoneTrunk${tag}`,
		p([
			[-0.15, -0.10, -0.26],
			[0.15, -0.10, -0.26],
			[-0.17, -0.10, 0.18],
			[0.17, -0.10, 0.18],
			[-0.12, 0.22, -0.30],
			[0.12, 0.22, -0.30],
			[-0.15, 0.26, 0.16],
			[0.15, 0.26, 0.16],
		]),
		slate,
		body,
		0.16
	);

	// The head, cut out of the front of the block: a wedge, flat on the crown, brow overhanging the bill.
	block(
		scene,
		`ravenStoneHead${tag}`,
		p([
			[-0.10, 0.20, 0.10],
			[0.10, 0.20, 0.10],
			[-0.11, 0.20, 0.30],
			[0.11, 0.20, 0.30],
			[-0.08, 0.44, 0.06],
			[0.08, 0.44, 0.06],
			[-0.06, 0.42, 0.26],
			[0.06, 0.42, 0.26],
		]),
		slate,
		body,
		0.16
	);

	// The bill: a wedge from between the eyes, top edge nearly straight, coming to a point past the face. The
	// corners go in as eight pairs, not as twenty-four numbers in a line — the first version of this did that and
	// every one of these blocks came out with no vertices at all, which is a bird made of nothing and a bench
	// that reports a clean frame.
	block(
		scene,
		`ravenStoneBill${tag}`,
		p([
			[-0.05, 0.24, 0.28],
			[0.05, 0.24, 0.28],
			[-0.05, 0.30, 0.30],
			[0.05, 0.30, 0.30],
			[-0.045, 0.265, 0.60],
			[0.045, 0.265, 0.60],
			[-0.012, 0.275, 0.61],
			[0.012, 0.275, 0.61],
		]),
		mats.ravenBill,
		body,
		0.16
	);
	// The lower mandible, shorter and thinner, so the bill has a seam and is not one blade.
	block(
		scene,
		`ravenStoneGullet${tag}`,
		p([
			[-0.04, 0.205, 0.30],
			[0.04, 0.205, 0.30],
			[-0.035, 0.235, 0.32],
			[0.035, 0.235, 0.32],
			[-0.022, 0.215, 0.50],
			[0.022, 0.215, 0.50],
			[-0.014, 0.232, 0.50],
			[0.014, 0.232, 0.50],
		]),
		mats.ravenBill,
		body,
		0.16
	);

	// The folded wings: two slabs down the flanks, from the shoulder back past the hips, with a raised shoulder
	// lump where the feather folds catch the light.
	for (const side of [-1, 1]) {
		block(
			scene,
			`ravenStoneWing${side}${tag}`,
			p([
				[side * 0.15, -0.12, -0.28],
				[side * 0.19, -0.12, -0.28],
				[side * 0.16, -0.12, 0.16],
				[side * 0.20, -0.12, 0.16],
				[side * 0.13, 0.20, -0.30],
				[side * 0.16, 0.20, -0.30],
				[side * 0.14, 0.24, 0.12],
				[side * 0.17, 0.24, 0.12],
			]),
			slate,
			body,
			0.16
		);
		// The primaries: three blades stepping down and back past the rump, so the folded wing has an end and is
		// not a plank cut off square.
		for (let i = 0; i < 3; i++) {
			const y = -0.14 - i * 0.035;
			const z = -0.30 - i * 0.05;
			block(
				scene,
				`ravenStonePrimary${side}${i}${tag}`,
				p([
					[side * 0.15, y, z],
					[side * 0.20, y, z],
					[side * 0.16, y, z + 0.22],
					[side * 0.21, y, z + 0.22],
					[side * 0.14, y - 0.02, z - 0.06],
					[side * 0.19, y - 0.02, z - 0.06],
					[side * 0.15, y + 0.01, z + 0.2],
					[side * 0.20, y + 0.01, z + 0.2],
				]),
				slate,
				body,
				0.16
			);
		}
	}

	// The tail: a shallow wedge, square at the tip.
	block(
		scene,
		`ravenStoneTail${tag}`,
		p([
			[-0.09, 0.06, -0.28],
			[0.09, 0.06, -0.28],
			[-0.09, 0.10, -0.28],
			[0.09, 0.10, -0.28],
			[-0.12, 0.03, -0.62],
			[0.12, 0.03, -0.62],
			[-0.11, 0.05, -0.62],
			[0.11, 0.05, -0.62],
		]),
		slate,
		body,
		0.16
	);

	// The legs: cut into the stone rather than hung on it, with three flat toes each and no back toe — a perched
	// bird's grip is forward and around.
	for (const side of [-1, 1]) {
		block(
			scene,
			`ravenStoneShank${side}${tag}`,
			p([
				[side * 0.08 - 0.03, -0.26, -0.02],
				[side * 0.08 + 0.03, -0.26, -0.02],
				[side * 0.08 - 0.03, -0.26, 0.04],
				[side * 0.08 + 0.03, -0.26, 0.04],
				[side * 0.08 - 0.02, -0.10, -0.01],
				[side * 0.08 + 0.02, -0.10, -0.01],
				[side * 0.08 - 0.02, -0.10, 0.03],
				[side * 0.08 + 0.02, -0.10, 0.03],
			]),
	slate,
			body,
			0.16
		);
		for (let i = 0; i < 3; i++) {
			const spread = (i - 1) * 0.6;
			block(
				scene,
				`ravenStoneToe${side}${i}${tag}`,
				p([
					[side * 0.08 + spread * 0.03 - 0.016, -0.27, 0.0],
					[side * 0.08 + spread * 0.03 + 0.016, -0.27, 0.0],
					[side * 0.08 + spread * 0.03 - 0.016, -0.24, 0.0],
					[side * 0.08 + spread * 0.03 + 0.016, -0.24, 0.0],
					[side * 0.08 + spread * 0.09, -0.275, 0.15 - Math.abs(spread) * 0.04],
					[side * 0.08 + spread * 0.09 + 0.012, -0.275, 0.15 - Math.abs(spread) * 0.04],
					[side * 0.08 + spread * 0.09, -0.255, 0.15 - Math.abs(spread) * 0.04],
					[side * 0.08 + spread * 0.09 + 0.012, -0.255, 0.15 - Math.abs(spread) * 0.04],
				]),
	slate,
				body,
				0.16
			);
		}
	}

	// One eye of polished stone. A carved bird has only this much life in it, and it is the part the visitor
	// looks for first.
	sphere(scene, `ravenStoneEye${tag}`, { diameter: k * 0.055, segments: 8, px: k * 0.088, py: k * 0.36, pz: k * 0.28, mat: mats.ravenEye, parent: root });
	sphere(scene, `ravenStoneEyeL${tag}`, { diameter: k * 0.055, segments: 8, px: -k * 0.088, py: k * 0.36, pz: k * 0.28, mat: mats.ravenEye, parent: root });

	// The plinth takes the block's own scale, so the bird stands on the top of it and not through it.
	plinth.scaling.setAll(k / 0.52);
	body.position.y += k * 0.26 + 0.02;
	return { root, body, plinth, kind: "stone" };
}
