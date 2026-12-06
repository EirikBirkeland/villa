// A raven whose feathers are laid on in rows, the way a taxidermist works and the way a carver does not.
//
// Stood up on the bench by `src/inspect.js`, and hung beside the cage in the Museum when the owner has chosen.
//
// WHAT IT IS DOING THAT THE OTHERS ARE NOT. The Villa's bird is three lumps and a pair of plates; the stone bird
// is one block with its corners moved. Neither gives a visitor anything to look AT from a foot away, because both
// are smooth where a bird is not: a raven is a thousand overlapping blades, coverts over primaries, and the sheen
// that makes a crow look oily at all is that stack catching a light at grazing angles. So: the body, the head,
// the neck and the breast are laid with short rows of plates that overlap going back toward the tail, the wings
// carry a row of coverts over a row of secondaries over a row of primaries, and the tail is nine blades rather
// than one wedge. Every plate is angled off the surface it lies on by a few degrees, which is what makes a stack
// of flat things read as a bird and not as a pine cone.
//
// Nothing here moves. A specimen is a specimen.
import { box, sphere } from "./mesh.js";

const { TransformNode } = BABYLON;

/** One feather: a thin blade lying on a surface, tilted off it by `lift` radians and swept by `sweep`. */
function feather(scene, name, { x = 0.03, y = 0.004, z = 0.09, lift = 0, sweep = 0, mat, parent, tile = 0.09 }) {
	const mesh = box(scene, name, { x, y, z, mat, tile });
	mesh.rotation.x = lift;
	mesh.rotation.y = sweep;
	mesh.parent = parent;
	return mesh;
}

/**
 * A row of blades along an arc around a body: `count` of them, spread over `spread` radians, at radius `radius`
 * from the node's centre, each lying along the surface and lifted a little off it.
 */
function row(scene, tag, { parent, mat, radius, y, count, spread, start, blade, lift, sweep, taper = 0.35, tile }) {
	const out = [];
	for (let i = 0; i < count; i++) {
		const t = count === 1 ? 0.5 : i / (count - 1);
		const a = start + t * spread;
		const shrink = 1 - taper * t;
		const f = feather(scene, `${tag}${i}`, {
			x: blade.x * shrink,
			y: blade.y,
			z: blade.z * shrink,
			lift,
			sweep,
			mat,
			parent,
			tile,
		});
		f.position.set(Math.sin(a) * radius, y + Math.cos(a) * 0.0, Math.cos(a) * radius);
		// The blade points along the body's length, so it is turned to face away from the axis rather than out of it.
		f.rotation.y = -a;
		out.push(f);
	}
	return out;
}

/**
 * The feathered raven. `long` is its length from the tip of the tail to the tip of the bill, in metres, measured
 * on the bird alone and not on the plinth.
 */
export function buildRavenFeathers(scene, mats, { long = 0.52, tag = 0, rows = 7 } = {}) {
	const root = new TransformNode(`ravenFeathered${tag}`, scene);
	const k = long;
	const body = new TransformNode(`ravenFeatheredBody${tag}`, scene);
	body.parent = root;
	body.position.y = k * 0.3;

	// The core. It is only ever a stand-in: what the eye sees is the stack on top of it, but without a body under
	// the feathers the rows would be a gap and the visitor would see through the bird.
	sphere(scene, `ravenFeatheredCore${tag}`, {
		diameterX: k * 0.34,
		diameterY: k * 0.32,
		diameterZ: k * 0.86,
		segments: 12,
		mat: mats.ravenFeather,
		parent: body,
		tile: 0.14,
	});

	// The neck and the head, the two things a visitor actually looks at. The head is a ball with a crown of
	// short blades over it, because a raven's forehead is bristly and flat rather than round.
	const head = new TransformNode(`ravenFeatheredHead${tag}`, scene);
	head.parent = body;
	head.position.set(0, k * 0.19, k * 0.4);
	sphere(scene, `ravenFeatheredHeadBall${tag}`, { diameter: k * 0.28, segments: 12, mat: mats.ravenFeather, parent: head, tile: 0.09 });
	sphere(scene, `ravenFeatheredNape${tag}`, {
		diameterX: k * 0.26,
		diameterY: k * 0.22,
		diameterZ: k * 0.24,
		segments: 8,
		pz: -k * 0.1,
		py: -k * 0.01,
		mat: mats.ravenFeather,
		parent: head,
		tile: 0.09,
	});

	// The bill, heavy, its top edge nearly straight, in the same material the Villa's bird already wears.
	const bill = new TransformNode(`ravenFeatheredBill${tag}`, scene);
	bill.parent = head;
	bill.position.set(0, k * 0.01, k * 0.13);
	bill.rotation.x = 0.16;
	// PARENTED TO THE BILL, like everything else here. Unparented they would have been left at the world origin:
	// the bird would have been carried to the hall with no bill on it, and the two missing pieces would have been
	// lying in the grass under the east lawn. `box()` will not tell you — see the note in `src/raven-stone.js`.
	box(scene, `ravenFeatheredBillUpper${tag}`, {
		x: k * 0.1,
		y: k * 0.085,
		z: k * 0.3,
		pz: k * 0.15,
		mat: mats.ravenBill,
		parent: bill,
	});
	box(scene, `ravenFeatheredBillLower${tag}`, {
		x: k * 0.075,
		y: k * 0.05,
		z: k * 0.2,
		py: -k * 0.05,
		pz: k * 0.11,
		mat: mats.ravenBill,
		parent: bill,
	});
	for (const side of [-1, 1]) {
		sphere(scene, `ravenFeatheredEye${side}${tag}`, {
			diameter: k * 0.055,
			segments: 8,
			px: side * k * 0.108,
			py: k * 0.04,
			pz: k * 0.1,
			mat: mats.ravenEye,
			parent: head,
		});
	}

	// The body's feathers: rows around the barrel, from the shoulders back to the rump, each row slightly shorter
	// than the one before it so the stack narrows toward the tail. Blades lie along the bird, tips back.
	const feathers = [];
	const n = Math.max(3, Math.round(rows));
	for (let i = 0; i < n; i++) {
		const t = i / (n - 1);
		const z = k * (0.3 - t * 0.62);
		const radius = k * (0.16 + 0.03 * Math.sin(t * Math.PI));
		const blade = { x: k * 0.075, y: k * 0.008, z: k * (0.2 - t * 0.04) };
		const made = row(scene, `ravenFeatheredBack${i}-`, {
			parent: body,
			mat: mats.ravenFeather,
			radius,
			y: k * 0.02,
			count: 7,
			spread: 2.5,
			start: -1.25,
			blade,
			lift: 0.16,
			sweep: 0,
			taper: 0.3,
			tile: 0.09,
		});
		for (const f of made) {
			f.position.z += z;
			f.rotation.x = 0.22 + t * 0.1;
		}
		feathers.push(...made);
	}

	// The wings: coverts over secondaries over primaries, three rows on each side, fanning back. This is the part
	// of a bird a visitor looks at, and a plate cannot stand in for it.
	for (const side of [-1, 1]) {
		const wing = new TransformNode(`ravenFeatheredWing${side}${tag}`, scene);
		wing.parent = body;
		wing.position.set(side * k * 0.17, k * 0.02, -k * 0.02);
		wing.rotation.set(0, 0, side * 0.14);
		const layers = [
			{ tag: "Covert", count: 5, blade: k * 0.13, width: k * 0.06, y: k * 0.05, back: -k * 0.16, lift: 0.3, x: side * 0.0 },
			{ tag: "Secondary", count: 5, blade: k * 0.19, width: k * 0.055, y: k * 0.02, back: -k * 0.3, lift: 0.22, x: side * 0.008 },
			{ tag: "Primary", count: 6, blade: k * 0.26, width: k * 0.045, y: -k * 0.01, back: -k * 0.42, lift: 0.14, x: side * 0.016 },
		];
		for (const layer of layers) {
			for (let i = 0; i < layer.count; i++) {
				const t = layer.count === 1 ? 0.5 : i / (layer.count - 1);
				const f = feather(scene, `ravenFeathered${layer.tag}${side}${i}${tag}`, {
					x: layer.width,
					y: k * 0.007,
					z: layer.blade * (1 - t * 0.22),
					mat: mats.ravenSheen,
					parent: wing,
					tile: 0.08,
				});
				// Each blade steps back and in, so the wing is a fan rather than a stack of parallels.
				f.position.set(layer.x + side * t * k * 0.012, layer.y - t * k * 0.035, layer.back - t * k * 0.05);
				f.rotation.set(layer.lift + t * 0.05, side * (0.1 + t * 0.22), 0);
			}
		}
		// The shoulder flash: the one place a raven is not flat black.
		sphere(scene, `ravenFeatheredShoulder${side}${tag}`, {
			diameterX: k * 0.12,
			diameterY: k * 0.2,
			diameterZ: k * 0.34,
			segments: 8,
			pz: k * 0.1,
			py: k * 0.04,
			mat: mats.ravenSheen,
			parent: wing,
			tile: 0.1,
		});
	}

	// The tail: nine blades, fanning, square at the tip — a crow's tail is a fan that has not been opened.
	const tail = new TransformNode(`ravenFeatheredTail${tag}`, scene);
	tail.parent = body;
	tail.position.set(0, k * 0.02, -k * 0.42);
	for (let i = 0; i < 9; i++) {
		const t = i / 8 - 0.5;
		const f = feather(scene, `ravenFeatheredTailBlade${i}${tag}`, {
			x: k * 0.05,
			y: k * 0.008,
			z: k * 0.34,
			mat: mats.ravenFeather,
			parent: tail,
			tile: 0.09,
		});
		f.position.set(t * k * 0.14, -Math.abs(t) * k * 0.012, -k * 0.17);
		f.rotation.set(0.05, t * 0.5, 0);
	}

	// Feet: shanks, three forward toes and one behind, each toe a chain of two small blades rather than a spike.
	for (const side of [-1, 1]) {
		const leg = new TransformNode(`ravenFeatheredLeg${side}${tag}`, scene);
		leg.parent = body;
		leg.position.set(side * k * 0.085, -k * 0.14, k * 0.02);
		box(scene, `ravenFeatheredShank${side}${tag}`, { x: k * 0.05, y: k * 0.28, z: k * 0.05, mat: mats.ravenBill, parent: leg });
		for (let i = 0; i < 4; i++) {
			const a = (i - 1.5) * 0.62;
			const toe = new TransformNode(`ravenFeatheredToe${side}${i}${tag}`, scene);
			toe.parent = leg;
			toe.position.y = -k * 0.14;
			toe.rotation.y = a;
			box(scene, `ravenFeatheredToeUpper${side}${i}${tag}`, { x: k * 0.028, y: k * 0.022, z: k * 0.11, pz: k * 0.055, mat: mats.ravenBill, parent: toe });
			box(scene, `ravenFeatheredToeLower${side}${i}${tag}`, { x: k * 0.024, y: k * 0.02, z: k * 0.08, pz: k * 0.15, py: -k * 0.02, rx: 0.3, mat: mats.ravenBill, parent: toe });
		}
	}

	return { root, body, head, tail, kind: "feathers" };
}
