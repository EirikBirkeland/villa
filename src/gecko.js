// Small geckos on the villa walls, out after dark.
//
// WHY THEY ARE HERE. The master asked for geckos on the walls — small ones, cute, sitting there and walking
// about, and making the sound they make — and asked that they be discoverable rather than obvious, which is
// exactly the right instruction and exactly the hard part. A tokay's call is the sound of every Thai house at
// ten at night; a villa that is dark and silent is a rendering, and a villa with something piping on the wall
// over there is a house somebody lives in.
//
// THE RULE THE OTHER SMALL ANIMALS LIVE BY (`src/creatures.js`): a creature has to be FOUND. For a gecko
// that is a different problem from a butterfly's, because a gecko's own camouflage is the problem — the
// animal is the colour of the wall it sits on. So:
//
//   SIZE     fifteen centimetres nose to tail-tip, which is a real house gecko and about the size of the
//            cockroach the master also asked for. Not three times over like the roach: at night there is a lamp
//            and a dark wall and the eyes do the finding.
//   LIGHT    two amber beads with a vertical slit in them and a little shine, brighter than anything else on
//            the wall. That is how a gecko is actually found at night: you do not see the animal, you see two
//            beads in the dark and then you know where the animal is. `mats.geckoEye` carries the whole of
//            this and `NOTES.md` should be believed about it until a night picture says otherwise.
//   PLACES   where a lamp reaches and where a person stands: the front of the house over the terrace, the pier
//            of wall at the end of the front glass, a side wall over a walk. Not high up under the eaves,
//            because a gecko two centimetres under the roof is a gecko in the top line of a picture and no
//            picture is looked at there.
//   AGAINST  a face the lamp is actually lighting. A gecko on a shadowed wall is a shapeless dark and the
//            eyes are the only thing that survives, which is the difference between discoverable and invisible.
//
// HOW THE ANIMAL IS BUILT NOW, AND WHY. The first cuts were spheres and cones, because that is what is to hand:
// a loaf for the trunk, a bun for the head, a cone for the tail, four sausages with plates on them for legs.
// Photographed on the bench at arm's length (`inspect.html?obj=gecko`) that came out as a potato with a carrot
// in front of it and two fried eggs on top, and the master's review was, correctly, that the gecko looked like
// shit. So the animal is built the way an animal is: as a spine with rings on it. `ringLoft` takes a station
// list — where along the back, how wide, how tall — and puts a skin over it, which is the only way to get a
// body that narrows at the neck, spreads at the shoulders and draws to a point at the snout, and it is also how
// a real lizard is put together. The limbs are bones with joints now, not props: hip, elbow, wrist, and five
// splayed toes at the end, because a gecko's foot is the most gecko-ish thing about a gecko. A free model was
// fetched and stood on the bench beside this one to see whether a bought animal was better than a built one
// (`models/gecko-dook.glb`, 846 triangles); the notes on what that comparison showed are in `NOTES.md`.
//
// WHAT THEY DO. A gecko on a wall does not walk, it waits and then scuttles: three or four quick moves with a
// pause between, and then nothing for a long while. So each of these sits for a couple of seconds to as much as
// eight, then runs a short way in the wall's own plane — up, along, sideways — with a stutter in the middle of
// the run, and sits again. When a boot comes within a metre it makes for the highest place it can reach, which
// is what they do in real life and which is also the polite thing for a visitor to see: an animal that runs AWAY
// is an animal that was really there.
//
// THE SOUND is in `src/sound.js` and not here: this file only says "I am a gecko, here is where I am", at
// intervals of eight to twenty-six seconds of night, and lifts its head while the noise lasts. No sound comes
// out of a browser until the visitor has touched the page, so on a first visit they may see the beads before
// they hear anything.

import { sphere, poly } from "./mesh.js";
import { randomGenerator } from "./noise.js";

const { TransformNode, Vector3, MeshBuilder, Mesh } = BABYLON;

/**
 * How big, in metres nose to tail-tip. A house gecko of this climate is 12 to 16 cm; fifteen is the middle of
 * that, and it is shown as it is — no exaggeration, because the eyes and the call do the work at this size.
 */
const GECKO_CM = 15;

/** How near a boot has to be before the animal decides the wall is no longer safe. */
const SHY_M = 1.25;

/**
 * A skin stretched over a spine: one ellipse ring per station, sewn together, capped at both ends.
 *
 * `rings` run in order along the animal's own z, and each is `{ at, y, hw, hh }`: where along the back, how
 * high its middle is, and its half-width and half-height. The belly half of every ring is flattened by
 * `belly`, because an animal pressed against a wall has a flat side and not an oval one — and it is that flat
 * side, and not the whole shape, that makes it read as a lizard and not as a sausage.
 *
 * The UVs are laid in metres of the skin's own pattern, so one `tile` is the same size everywhere on the
 * animal no matter how wide the ring is: the last thing this animal needs is the pattern running larger at the
 * hips than at the neck.
 */
function ringLoft(scene, name, { rings, mat, parent, tile = 0.03, sides = 16, belly = 0.8 }) {
	const positions = [];
	const uvs = [];
	const indices = [];
	let v = 0;
	let previous = null;
	for (const ring of rings) {
		const perimeter = Math.PI * (ring.hw + ring.hh);
		const step = Math.hypot(ring.at - (previous ? previous.at : ring.at), ring.y - (previous ? previous.y : ring.y));
		v += step / tile;
		previous = ring;
		for (let j = 0; j < sides; j++) {
			const t = (j / sides) * Math.PI * 2;
			const s = Math.sin(t);
			positions.push(
				ring.hw * Math.cos(t),
				ring.y + ring.hh * s * (s < 0 ? belly : 1),
				ring.at
			);
			uvs.push(((t / (Math.PI * 2)) * perimeter) / tile, v);
		}
	}
	const ringCount = rings.length;
	for (let i = 0; i + 1 < ringCount; i++) {
		for (let j = 0; j < sides; j++) {
			const j2 = (j + 1) % sides;
			const a = i * sides + j;
			const a2 = i * sides + j2;
			const b = (i + 1) * sides + j;
			const b2 = (i + 1) * sides + j2;
			// Wound so the face looks OUT of the skin. The rings run from the snout towards the tail, and the
			// angle goes against the clock as seen from ahead; the cross product of (to the next angle) against
			// (to the next ring) then points away from the middle, which is (a, a2, b) and not (a, b, a2). It is
			// written out here because getting it the other way round does not tear the skin: the whole animal
			// turns inside out, keeps looking solid because a smooth shell seen from the inside is nearly the
			// same shape as from the outside, and shows one lens of sky through the back where the two walls of
			// the twist are farthest apart. Two days of arguing with a hole in a gecko, and the hole was the
			// gecko's own inside.
			indices.push(a, a2, b, a2, b2, b);
		}
	}
	// Both ends closed with a fan to the middle of the end ring. The tail's root hides the trunk's back seam
	// and the neck hides the head's, so these caps are only ever seen on the bench — but an open end is a hole
	// you can see the inside of, and the inside of a gecko is not a thing anyone should see.
	const caps = [0, (ringCount - 1) * sides];
	for (const start of caps) {
		const centre = positions.length / 3;
		let cx = 0;
		let cy = 0;
		const cz = positions[start * 3 + 2];
		let uSum = 0;
		let vSum = 0;
		for (let j = 0; j < sides; j++) {
			cx += positions[(start + j) * 3];
			cy += positions[(start + j) * 3 + 1];
			uSum += uvs[(start + j) * 2];
			vSum += uvs[(start + j) * 2 + 1];
		}
		positions.push(cx / sides, cy / sides, cz);
		uvs.push(uSum / sides, vSum / sides);
		for (let j = 0; j < sides; j++) {
			const j2 = (j + 1) % sides;
			if (start === 0) indices.push(centre, start + j, start + j2);
			else indices.push(centre, start + j2, start + j);
		}
	}
	// One face per place, wound outward: the front cap's fan faces the snout and the rear cap's faces the tail,
	// which is worked out from the same rule the tube's quads use — go round the ring against the clock as seen
	// from where the normal points. Getting this backwards does not tear the skin, it turns it inside out, and an
	// inside-out skin is a hole you can see the warts through.
	return poly(scene, name, { positions, indices, uvs, mat, parent, updatable: false });
}

/**
 * One bone: a tapered cylinder from `from` to `to`, with its fat end at `from`.
 *
 * Written out as a helper because a limb is four of these and a mouth-line is another two, and because the
 * rotation that points a cylinder's own axis where you want it is not worth repeating four times inline.
 */
function strut(scene, name, from, to, startAt, endAt, mat, parent) {
	const dir = to.subtract(from);
	const length = dir.length();
	if (length <= 0) return null;
	const axis = dir.scale(1 / length);
	const stand = Math.abs(axis.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
	const side = Vector3.Cross(stand, axis).normalize();
	const ahead = Vector3.Cross(side, axis);
	const mesh = MeshBuilder.CreateCylinder(
		name,
		{ diameterTop: endAt, diameterBottom: startAt, height: length, tessellation: 7 },
		scene
	);
	mesh.rotation = Vector3.RotationFromAxis(side, axis, ahead);
	const mid = from.add(to).scale(0.5);
	mesh.position.copyFrom(mid);
	mesh.material = mat;
	mesh.parent = parent;
	return mesh;
}

/**
 * A foot: five toes fanned out from the wrist, each one a bone with a flattened pad on the end of it.
 *
 * This is the most gecko-ish thing about a gecko and the first cut had none of it — a round plate on the end
 * of a sausage, which reads at fifteen centimetres as a four-legged loaf. The pads are flattened because a
 * gecko's toe is a leaf of a thing, wide and thin, and the fan is wide because a lizard that walks on walls
 * spreads itself.
 */
function footOf(scene, name, at, heading, unit, mat, parent) {
	const built = [];
	for (let k = 0; k < 5; k++) {
		const turn = heading + (k - 2) * 0.52;
		const tip = new Vector3(
			at.x + Math.cos(turn) * unit * 0.80,
			// The toes go DOWN to the wall and out along it, not level with the wrist: a gecko's foot is flat on
		// the face it is standing on, and toes that float at wrist height read as little bouquets.
			at.y - unit * 0.30,
			at.z + Math.sin(turn) * unit * 0.80
		);
		built.push(strut(scene, `${name}Toe${k}`, at, tip, unit * 0.40, unit * 0.30, mat, parent));
		// The pad is bigger than it was, and thicker: a gecko's toe pad is the widest thing on its foot and the
		// one thing nobody mistakes for any other animal, and at this size a stubby little spatula reads as a
		// foot where a thin flat plate reads as a crack in the picture.
		const pad = sphere(scene, `${name}Pad${k}`, {
			diameterX: unit * 0.72, diameterY: unit * 0.34, diameterZ: unit * 0.66, segments: 8,
			px: tip.x, py: tip.y, pz: tip.z, mat, parent, tile: 0.008,
		});
		pad.rotation.y = turn;
		built.push(pad);
	}
	return built.filter(Boolean);
}

/**
 * Sew the finished pieces into as few meshes as there are materials among them, and hand the list back.
/**
 * Sew the finished pieces into as few meshes as there are materials among them, and hand the list back.
 *
 * The animal is dozens of small meshes at first — twenty warts, four feet, twenty toes — and four geckos on
 * four walls is not a thing the scene should be carrying mesh by mesh when each animal could be three. A
 * merge takes one material, so the pieces are sorted by what they are made of first: the skin goes into one
 * mesh and the dark of the lips and the nostrils into another. (`useMultiMaterials` would do this in one pass
 * and is broken in the library build this Villa carries — it fails on two spheres, let alone on an animal, and
 * it took a fifteen-line page to prove it was the library and not the gecko.) Anything tinted or tangented on
 * its own has that taken off first, and if a merge still refuses, the pieces are kept as they are rather than
 * losing the animal altogether.
 */
function mergeParts(name, parts) {
	const VB = BABYLON.VertexBuffer;
	const groups = new Map();
	for (const m of parts.filter(Boolean)) {
		for (const kind of [VB.ColorKind, VB.TangentKind]) {
			if (m.getVerticesData(kind)) m.removeVerticesData(kind);
		}
		const key = m.material ? m.material.name : "no material";
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(m);
	}
	const out = [];
	let n = 0;
	for (const list of groups.values()) {
		if (list.length === 1) {
			out.push(list[0]);
			continue;
		}
		const merged = Mesh.MergeMeshes(list, true, true, false);
		if (merged) {
			merged.name = `${name}${n}`;
			out.push(merged);
			n++;
		} else {
			console.warn(`could not merge ${name}; leaving the pieces as they are`);
			out.push(...list);
		}
	}
	return out;
}

/**
 * The animal itself, on its own, lying flat in its own box: belly on its own y = 0, head toward its own +z,
 * tail toward -z, and everything measured off `long`, the nose-to-tail-tip length in metres.
 *
 * This is the sculpting bench's subject as well as the villa's animal (`inspect.html?obj=gecko`), which is the
 * only reason it is a function of its own: a gecko on a wall at fifteen centimetres, half in lamp-light and
 * eight metres from the eye, cannot be judged; the same gecko on a plinth under a lamp at arm's length can.
 *
 * PROPORTIONS, all of them fractions of `long`, and all of them from a tokay: the snout sits at +0.48 and the
 * tail tip at -0.52, so the animal is exactly as long as it is said to be — which it was not before, the parts
 * each overshooting by a centimetre and a half and the "fifteen centimetre" gecko measuring twenty-one. From
 * the snout to the vent is a little over half the length, and the tail is the other part: a tokay's tail is
 * as long again as its body is thick, and it is the thing that is remembered.
 *
 * Returns the nodes the animation needs: `body` (what moves along the wall), `head` (what lifts for the call)
 * and `tailNode` (what is late by one move), with the trunk's own width and thickness and the head's resting
 * height for anyone who wants them.
 */
export function buildGeckoBody(scene, mats, { long, tag = 0, parent }) {
	const L = long;
	// `?wart=0` in the address bar leaves the warts off, which is how the skin was read while it was being set;
	// it costs nothing and it saves the next person from wondering whether a bump in the picture is a wart or a
	// hole in the skin. It was indeed a hole.
	// Guarded the way `src/textures.js` guards it: the tools that stand the Villa up in node have a window,
	// and one day one of them will not, and this file is read by all of them.
	const query = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
	// A row count that is not a number would be built into the geometry, so an unusable `?wart=` leaves the shipped five
	// rows in place rather than building a gecko out of NaN.
	const wartRows = query.has("wart") && Number.isFinite(Number(query.get("wart"))) ? Number(query.get("wart")) : 5;
	const u = (n) => n * L;
		// A skin of its own for this animal, and double-sided: the skin is one closed shell from the outside, but the
	// tails and the neck pass through it, and a single-sided shell shows its empty inside wherever a second shell
	// crosses it. One experiment is worth a page of reasoning here — see NOTES.md, session eighty-six.
	const skin = mats.geckoSkin;
	const dark = mats.geckoPupil;

	const body = new TransformNode(`gecko${tag}Body`, scene);
	// THE PARENT IS NOT PUT ON YET, and that is the whole of a bug that cost this animal its legs. A merge bakes
	// where its pieces stand IN THE WORLD into their vertices; the pieces are children of `body`, so if `body`
	// already hangs off a wall's mount, the bake takes the wall's position and turning, and the line a few lines
	// below that hangs the merged mesh back off `body` applies them a SECOND time. On the bench the mount is the
	// origin and nothing shows; on a wall the limbs, the warts and the mouth line fly off to somewhere else in
	// the garden — measured, at x 26.9, y -11.2, z -29.1 for a gecko that stands at 22.4, -4.6, -6.5 — and what
	// is left on the wall is a trunk, a skull, two eyes and a tail: a seed with a spike on it, which is exactly
	// what the master called a snail. The head has the same rule written by its own loft and was quietly wrong
	// in the same way. So: build and merge while `body` is at the origin and belongs to nothing, and only then
	// hang it where it lives.
	body.parent = null;

	// ---- the trunk: neck to vent, one skin over six stations --------------------------------
	// Narrow at the neck, humped at the shoulder — a tokay carries its head on a raised withers — widest in
	// the flats, and then away down the hips into the tail's root.
	const trunk = ringLoft(scene, `gecko${tag}Trunk`, {
		mat: skin,
		parent: body,
		tile: 0.055,
		rings: [
			// The neck: narrower than the head's rear ring, so the head's skin comes over the trunk's end like a
			// sleeve over a cuff. The vent has the same note under it, and for the same wound — where one shell
			// ends inside another and is wider than the hole it goes into, it leaves a shelf, and a shelf is a
			// lens of sky showing clean through the animal.
			//
			// THE TRUNK IS NO LONGER THE FATTEST THING ON THE ANIMAL. It was: shoulders humped, flats 0.108 wide
			// against a head 0.082, which is a sausage with a grape on the end of it, and the master's review of
			// the finished picture was that it was a snail and not a gecko. So the trunk is narrower and rounder
			// (thickness is now eight-tenths of width and not two-thirds), the hump is off the shoulders, and the
			// head is wider than the body it sits on: which is not sentiment, it is what a young animal looks
			// like, and a young animal is what a person calls cute.
			// THE WIDEST PLACE IS THE SHOULDERS, NOT THE HIP. The trunk used to be widest at its middle and narrow
			// at both ends, and the tail then grew out of the narrow end at nearly the same width — so the animal
			// was a barrel pinched at the waist with a cone behind it: one teardrop, which is the read the master
			// objected to. A gecko is broad across the ribs and throws its width away behind them.
			{ at: u(0.235), y: u(0.044), hw: u(0.046), hh: u(0.036) },
			{ at: u(0.185), y: u(0.052), hw: u(0.092), hh: u(0.062) },
			{ at: u(0.100), y: u(0.056), hw: u(0.090), hh: u(0.060) },
			{ at: u(0.010), y: u(0.054), hw: u(0.080), hh: u(0.054) },
			{ at: u(-0.070), y: u(0.050), hw: u(0.070), hh: u(0.048) },
			// The vent is narrower than the tail's root, so the tail's skin wraps over the trunk's end like a sleeve
			// over a cuff — but not by much, because the OTHER fault at this join was a notch in the silhouette: the
			// hips flared to 0.082 and the tail came out at 0.058, and a flare followed by a narrower thing is a
			// concave crease, and a concave crease at the hip is a dark ring round the animal whatever the skin does.
			// Hips, vent and tail-root now step down by a few millimetres each, which is one line and not three.
			{ at: u(-0.130), y: u(0.042), hw: u(0.058), hh: u(0.044) },
		],
	});
	// The trunk is left as a mesh of its own — one more mesh on an animal of four, which is nothing — because
	// when something goes wrong in the skin it goes wrong in the trunk, and `inspect.html?only=Trunk` is the
	// difference between finding that in ten seconds and finding it by pulling the file to pieces.
	const parts = [];
	const wide = u(0.200);
	const thick = u(0.128);

	// The tubercles. A gecko is not smooth, but a young one is not a toad either: the first cut of this put
	// twenty-two blisters on it, rice-grain and in rows, and a blistered lizard is a sick lizard; the cut after
	// that left thirty-odd bumps a millimetre across, which read as texture but did nothing for the face. So
	// now: fewer, smaller, over the back and the flanks only, and the pattern of spots is left to the skin's
	// own canvas, where it can be pale and neat — which is what a small gecko's spots are.
	const rand = randomGenerator(77 + tag * 13);
	for (let row = 0; row < wartRows; row++) {
		for (let sideOf = -1; sideOf <= 1; sideOf++) {
			const at = u(0.185 - row * 0.046 + (rand() - 0.5) * 0.014);
			const ringAt = at > u(0.185) ? 0 : at > u(0.1) ? 1 : at > u(0.01) ? 2 : at > u(-0.07) ? 3 : 4;
			const rings = [
				{ hw: u(0.052), hh: u(0.040), y: u(0.044) },
				{ hw: u(0.092), hh: u(0.062), y: u(0.052) },
				{ hw: u(0.090), hh: u(0.060), y: u(0.056) },
				{ hw: u(0.080), hh: u(0.054), y: u(0.054) },
				{ hw: u(0.070), hh: u(0.048), y: u(0.050) },
			][ringAt];
			// Where on the ring: on the crown of the back and down the flank, never on the belly, which is the
			// side that never sees the light.
			const t = (0.2 + rand() * 0.62) * Math.PI;
			const bump = u(0.0030 + rand() * 0.0022);
			const wart = sphere(scene, `gecko${tag}Wart${row}${sideOf}`.replace("-", "m"), {
				diameter: bump * 2.2, segments: 4,
				px: Math.cos(t) * rings.hw * sideOf * 0.96,
				py: rings.y + Math.sin(t) * rings.hh * 0.96,
				pz: at,
				mat: skin, parent: body, tile: 0.005,
			});
			wart.scaling.y = 0.5;
			parts.push(wart);
		}
	}

	// ---- the limbs: hip, knee, ankle, five toes ------------------------------------------------
	// The sprawl of a lizard: the upper bone lies out sideways and a little back, the lower comes forward and
	// down, and the foot is planted ahead of the elbow. All of it is worked in the plane of the wall, because
	// that is the plane the animal presses itself into — on a wall these limbs are sideways, and the animal's
	// own "down" is the wall.
	const limbParts = [];
	for (const [name, shoulder, elbow, wrist, heading] of [
		["Fore", [0.072, 0.046, 0.150], [0.148, 0.030, 0.110], [0.196, 0.018, 0.170], 0.62],
		["Hind", [0.068, 0.044, -0.062], [0.146, 0.030, -0.102], [0.194, 0.018, -0.040], 0.52],
	]) {
		for (const side of [1, -1]) {
			const at = (p) => new Vector3(side * u(p[0]), u(p[1]), u(p[2]));
			const S = at(shoulder);
			const E = at(elbow);
			const W = at(wrist);
			limbParts.push(strut(scene, `gecko${tag}${name}Upper${side}`, S, E, u(0.046), u(0.036), skin, body));
			limbParts.push(strut(scene, `gecko${tag}${name}Lower${side}`, E, W, u(0.036), u(0.028), skin, body));
			// The knee is a knob, and a joint that is not a knob reads as a broken twig at this size.
			limbParts.push(sphere(scene, `gecko${tag}${name}Knee${side}`, {
				diameter: u(0.046), segments: 5, px: E.x, py: E.y, pz: E.z, mat: skin, parent: body, tile: 0.007,
			}));
			limbParts.push(...footOf(scene, `gecko${tag}${name}Foot${side}`, W, side > 0 ? heading : Math.PI - heading, u(0.086), skin, body));
		}
	}
	parts.push(...limbParts.filter(Boolean));

	const bodyMeshes = mergeParts(`gecko${tag}Body`, parts);
	for (const m of bodyMeshes) m.parent = body;

	// ---- the head: its own node, because it lifts when the animal calls ----------------------
	const head = new TransformNode(`gecko${tag}Head`, scene);
	head.parent = body;
	// Built at the origin and merged there, and only then moved out to the neck: merging bakes where the parts
	// stand in the world, so a node that has already been moved would be moved twice.
	// Built from the snout back to the neck, and not the other way about: every loft here is wound for rings that
	// run toward -z, and a shell whose stations run the other way comes out inside-out — the geometry is all
	// there and every face of it is culled, so you look straight through the head at the wall behind it.
	const headRings = ringLoft(scene, `gecko${tag}Skull`, {
		mat: skin,
		parent: head,
		tile: 0.04,
		rings: [
			// THE NOSE IS BLUNT AND THE HEAD IS WIDER THAN THE BODY. Both of those are the whole of what makes a
			// small animal cute, and both were wrong here: the snout used to close to a 0.008 nub, which is a
			// wedge, and a wedge head on a fat body is a snake coming out of a potato. So the front ring is a
			// broad, low lip of a muzzle — big enough to be a face, small enough not to be a shelf of bare shell
			// catching the sky, which is the fault the nub was cut to hide — and the cheek rings are the widest
			// thing on the animal, so the two great eyes sit on a head and not on a flank.
			{ at: u(0.212), y: u(0.020), hw: u(0.050), hh: u(0.030) },
			{ at: u(0.188), y: u(0.026), hw: u(0.080), hh: u(0.048) },
			{ at: u(0.150), y: u(0.034), hw: u(0.098), hh: u(0.062) },
			{ at: u(0.086), y: u(0.040), hw: u(0.106), hh: u(0.070) },
			{ at: u(0.022), y: u(0.038), hw: u(0.094), hh: u(0.062) },
			{ at: u(-0.040), y: u(0.034), hw: u(0.070), hh: u(0.048) },
		],
	});
	const headParts = [headRings];
	const sockets = []; // the two eye nodes, so the animal can blink: see `creep`
	for (const side of [1, -1]) {
		// The jaw: a thin lip of a darker line from the corner of the mouth back to the hinge. A head with no
		// mouth line is a stone; with one it is a face, and it is wider than a visitor expects. It now runs UP
		// toward the hinge — three hundredths of the animal's length over its whole span — which is the smallest
		// possible thing that can be done to a face to make it look pleased with itself, and it is the difference
		// between a gecko and a dead fish.
		const lip = strut(
			scene, `gecko${tag}Lip${side}`,
			new Vector3(side * u(0.044), u(0.022), u(0.196)),
			new Vector3(side * u(0.088), u(0.046), u(0.020)),
			u(0.010), u(0.013), dark, head
		);
		if (lip) headParts.push(lip);
		// The nostril, on the top of the blunt muzzle: nearer the tip than the middle, and high enough that it
		// is not buried in the lip.
		headParts.push(sphere(scene, `gecko${tag}Nose${side}`, {
			diameter: u(0.012), segments: 4,
			px: side * u(0.024), py: u(0.042), pz: u(0.192), mat: dark, parent: head, tile: 0.004,
		}));
	}
	const headMeshes = mergeParts(`gecko${tag}Head`, headParts);
	for (const m of headMeshes) m.parent = head;

	// The eyes, left as separate meshes on purpose: they are the two things the animal is found by, in the
	// dark, and anything that can be lost in a merge should not be one of them.
	for (const side of [1, -1]) {
		const socket = new TransformNode(`gecko${tag}Eye${side}`, scene);
		sockets.push(socket);
		socket.parent = head;
		socket.position.set(side * u(0.072), u(0.056), u(0.082));
		// Turned about a quarter of a radian to look forward instead of straight out to the side. This is the
		// single biggest thing that was done to this animal: eyes that are set sideways look at the world, and
		// eyes that look a little toward the person looking at them look like somebody is home. The master asked
		// for a cute gecko; a gecko with its eyes turned your way is a cute gecko.
		socket.rotation.y = -side * 0.42;
		// The bead is now as wide as a fifth of the head: big for the head, high in it, and the only part of the
		// animal with a wet shine on it. It used to be a 0.058 bead on the side of a flat head, which is what a
		// lizard looks like; this is what a *baby* looks like, which is the whole of the argument.
		sphere(scene, `gecko${tag}EyeBall${side}`, {
			diameterX: u(0.092), diameterY: u(0.096), diameterZ: u(0.092), segments: 12,
			px: side * u(0.016), mat: mats.geckoEye, parent: socket, tile: 0.006,
		});
		// The lid: a ring of the animal's own skin around the bead, which is what makes it a socket instead
		// of a sticker. Aimed outward along the cheek.
		const lid = MeshBuilder.CreateTorus(`gecko${tag}Lid${side}`, {
			diameter: u(0.090), thickness: u(0.022), tessellation: 12,
		}, scene);
		lid.material = skin;
		lid.parent = socket;
		lid.position.set(side * u(0.018), 0, u(0.006));
		lid.rotation = Vector3.RotationFromAxis(
			new Vector3(0, 1, 0), new Vector3(side, 0, 0.25).normalize(), new Vector3(0, 0, 1)
		);
		// The slit: upright, which is the mark of a night animal, and set into the bead rather than painted
		// on it, so it is still there when the sight rakes round. Narrow against the big amber of the eye,
		// because a big eye with a big pupil is a cow's, and a big eye with a slim slit is a gecko's.
		sphere(scene, `gecko${tag}Slit${side}`, {
			diameterX: u(0.019), diameterY: u(0.072), diameterZ: u(0.082), segments: 6,
			px: side * u(0.046), mat: dark, parent: socket, tile: 0.005,
		});
	}

	head.position.set(0, 0, u(0.248));

	// ---- the tail ----------------------------------------------------------------------------
	// Thick at the root — a tokay stores its winter there — and then away down to a whip, with a bend up over
	// the vent and a lazy wave along it. The wave is built in and not animated: at fifteen centimetres a still
	// curve reads as a tail in motion and an animated one reads as a wound-up spring.
	const tailNode = new TransformNode(`gecko${tag}Tail`, scene);
	tailNode.parent = body;
	tailNode.position.set(0, u(0.044), u(-0.140));
	const tail = ringLoft(scene, `gecko${tag}Tail0`, {
		mat: skin,
		parent: tailNode,
		tile: 0.05,
		sides: 12,
		// The first ring sits inside the trunk, so the seam between the two is under the body and not on top of
		// it, and it is wider than the vent it grows out of: the tail's skin wraps over the trunk's end and there
		// is no shelf for the eye to fall down. A tail that starts wider than the hips is a traffic cone bolted
		// to a sausage, which is what the first cut was, so it stops short of that too.
		// The first ring is DEEP inside the trunk, where the trunk is wide, and narrower than the trunk at that
		// station: the tail's skin then grows out from under the back and there is no step between the two. Put
		// it level with the vent, as this used to be, and the tail's own root bursts through the top of the
		// animal and lays a pale band across its back wherever the sun is — the ring was two centimetres wider
		// than the trunk it stood in, and a wider thing inside a narrower one is a fault line.
		rings: [
			// PLUMP, AND SHORTER THAN IT WAS. The tail used to be 1.3 times the length of the whole body, and a
			// body that runs into a taper of the same width is not two shapes but one — a teardrop, a seed, a
			// snail's shell — which is the read the master objected to. A young gecko carries its winter in the
			// root of its tail, so the first three rings hold nearly the hip's width; what goes is the last third
			// of the length, and the taper is saved for the end, where a gecko's tail really does throw away its
			// width.
			//
			// The root is kept NARROWER than the trunk at the same station, so the tail's skin wraps over the
			// trunk's end like a sleeve over a cuff and the trunk's closing cap is never seen.
			{ at: u(0.055), y: u(0.000), hw: u(0.064), hh: u(0.050) },
			{ at: u(-0.030), y: u(0.002), hw: u(0.062), hh: u(0.048) },
			{ at: u(-0.110), y: u(0.006), hw: u(0.057), hh: u(0.045) },
			{ at: u(-0.180), y: u(0.010), hw: u(0.050), hh: u(0.040) },
			{ at: u(-0.245), y: u(0.010), hw: u(0.041), hh: u(0.033) },
			{ at: u(-0.295), y: u(0.006), hw: u(0.028), hh: u(0.023) },
			{ at: u(-0.330), y: u(0.000), hw: u(0.014), hh: u(0.013) },
			{ at: u(-0.355), y: u(-0.006), hw: u(0.005), hh: u(0.005) },
		],
	});
	tail.rotation.y = 0.09;

	// Everything is merged and hung by this point, so the mount may go on now: it is applied once, to the nodes,
	// and not twice.
	body.parent = parent || null;

	return { body, head, tailNode, sockets, wide, thick, headRest: 0, long: L };
}

/**
 * One gecko on one wall.
 *
 * `spot` is `{ x, y, z, face, seed }`: a place on the wall's face, and `face` the wall's own outward normal.
 * The animal is built by `buildGeckoBody`, lying flat in its own box, and the mount turns that box so that its
 * back stands out from the wall and its head points up the wall. Nothing below has to know which way the wall
 * is, and the bench does not need a wall at all.
 */
function makeGecko(scene, mats, spot, tag) {
	const long = (spot.cm || GECKO_CM) / 100;
	const rand = randomGenerator((spot.seed || 7) * 31 + tag);
	const face = new Vector3(spot.face[0], spot.face[1], spot.face[2]);
	const up = new Vector3(0, 1, 0);
	// A right-handed set: with these three as the local axes, the animal's back stands off the wall and its
	// head runs up it. Worked out once here and never looked at again.
	const right = Vector3.Cross(face, up);

	const mount = new TransformNode(`gecko${tag}`, scene);
	mount.position.set(spot.x, spot.y, spot.z);
	mount.rotation = Vector3.RotationFromAxis(right, face, up);

	const { body, head, tailNode, sockets, headRest } = buildGeckoBody(scene, mats, { long, tag, parent: mount });

	const g = {
		tag,
		root: mount,
		body,
		head,
		tailNode,
		rand,
		face,
		right,
		up,
		base: { x: spot.x, y: spot.y, z: spot.z },
		// Where it has got to along the wall, in metres: `u` along the wall and `v` up it.
		u: 0,
		v: 0,
		heading: rand() * Math.PI * 2,
		state: "sit",
		left: 0.4 + rand() * 2,
		going: 0,
		called: 0,
		nod: 0,
		sockets,
		// The blink: a gecko licks its own eyeballs, but a blink is what the visitor sees, and a glass eye that
		// never shuts is a doll's. `blinkIn` counts down to the next one; `blink` is how shut they are now, 0 to 1.
		blinkIn: 2 + rand() * 6,
		blink: 0,
		// The breathing: a slow sine, one phase per animal so a wall of four does not breathe in company.
		breath: rand() * 6.28,
		hides: 0,
		long,
		// The head's resting height, remembered so the nod below has something to come back to. The head now
		// hangs off the neck at the height the sculpt gave it, which is what `headRest` carries.
		headRest,
		soundAt: { x: spot.x, y: spot.y, z: spot.z },
	};
	mount.setEnabled(false);
	return g;
}

/** One animal's next few seconds: sit, scuttle a short way, sit. */
function creep(g, time, delta, night, visitor) {
	const near = visitor ? Math.hypot(visitor.x - g.soundAt.x, visitor.y - g.soundAt.y, visitor.z - g.soundAt.z) : Infinity;
	g.left -= delta;
	g.nod = Math.max(0, g.nod - delta * 2.2);

	if (g.state === "sit") {
		if (g.left <= 0) {
			if (near < SHY_M && g.hides < 2) {
				// A boot close under the wall: make for high ground. Two attempts only, so a person standing
				// under a gecko cannot drive it off the wall and out of the scene for the evening.
				g.hides++;
				g.heading = Math.PI * 0.5 + (g.rand() - 0.5) * 0.8; // up the wall
				g.going = 0.34;
			} else if (g.rand() < 0.34) {
				g.heading += (g.rand() - 0.5) * 2.4;
				g.going = 0.13 + g.rand() * 0.1;
			} else {
				g.left = 0.8 + g.rand() * 6;
				return;
			}
			g.state = "scuttle";
			g.left = 0.3 + g.rand() * 0.5;
		}
		// The call. Only at night — a gecko that pipes in the daylight is a clock that has not been wound — and
		// never two at once from the same animal.
		if (night && g.called <= 0 && g.nod <= 0) {
			g.called = 8 + g.rand() * 18;
			if (g.soundPlay) g.soundPlay(g);
			g.nod = 0.4;
		}
	} else {
		// The scuttle: quick, and with a stutter in the middle, because lizards do not glide, they go.
		const step = g.going * delta;
		g.u += Math.cos(g.heading) * step;
		g.v += Math.sin(g.heading) * step;
		// The wall has a limit, and so does the lamp's reach: kept inside a hand's width of where it was put.
		const lim = g.long * 2.4;
		if (Math.abs(g.u) > lim || g.v > lim || g.v < -lim) {
			g.heading += Math.PI;
			g.u = Math.max(-lim, Math.min(lim, g.u));
			g.v = Math.max(-lim, Math.min(lim, g.v));
		}
		g.body.position.z = g.u;
		g.body.position.y = g.v;
		// The head leads, and the tail is late by one move, which is the whole of what a crawling animal is.
		g.body.rotation.y = Math.sin(g.heading) * 0.5;
		g.tailNode.rotation.y = -Math.sin(g.heading) * 0.5 + Math.sin(time * 3.1 + g.tag) * 0.06;
		if (g.left <= 0) {
			g.state = "sit";
			g.left = 0.5 + g.rand() * 4;
			if (g.rand() < 0.3) g.left += 2 + g.rand() * 4;
		}
	}
	// The nod that goes with the call: the head comes up and a little forward, and comes back down.
	g.head.rotation.x = -g.nod * 0.55;
	g.head.position.y = g.headRest + g.nod * g.long * 0.02;
	// The breath: a flank rising and falling about one per cent and a half, twice a minute's work at this size.
	// The whole animal is scaled, not the trunk alone — the trunk is one mesh among several sewn into the skin
	// and scaling one of them would open the seams. At fifteen centimetres a millimetre of movement is a breath.
	g.breath += delta * 1.5;
	const breath = 1 + 0.014 * Math.sin(g.breath);
	g.body.scaling.set(breath, breath, breath);
	// The blink: the lids and the bead go flat together for about a tenth of a second. Squashing the socket
	// squashes bead, lid and slit at once, which is what shuts an eye.
	g.blinkIn -= delta;
	if (g.blinkIn <= 0) {
		g.blink = 1;
		g.blinkIn = 2.5 + g.rand() * 7;
	}
	if (g.blink > 0) {
		g.blink = Math.max(0, g.blink - delta * 7);
		// Shut at the middle of the blink and open at either end: a down-and-up curve, not a snap.
		const shut = Math.sin(Math.PI * (1 - g.blink));
		for (const socket of g.sockets) socket.scaling.y = 1 - 0.85 * shut;
	}
	g.called = Math.max(0, g.called - delta);
	// The sound's place follows the animal, not the spot it started from.
	g.soundAt.x = g.base.x + g.right.x * g.u + g.up.x * g.v;
	g.soundAt.y = g.base.y + g.right.y * g.u + g.up.y * g.v + g.long * 0.2;
	g.soundAt.z = g.base.z + g.right.z * g.u + g.up.z * g.v;
}

export function buildGeckos(scene, mats, { spots = [], sound = null } = {}) {
	const geckos = spots.map((spot, i) => {
		const g = makeGecko(scene, mats, spot, i + 1);
		g.soundPlay = sound ? (who) => sound.play("gecko", who.soundAt, 1) : null;
		return g;
	});
	let night = false;
	let visitor = null;

	return {
		geckos,
		get count() {
			return geckos.length;
		},
		get abroad() {
			return night;
		},
		night(isNight2) {
			night = isNight2;
			for (const g of geckos) {
				g.root.setEnabled(night);
				// Out of hiding when the light goes: they come back to the same patch of wall they were on.
				if (!night) g.hides = 0;
			}
		},
		/** The visitor's place, so the animals can be shy about it. */
		visit(at) {
			visitor = at;
		},
		animate(time, delta) {
			if (!night) return;
			for (const g of geckos) creep(g, time, delta, night, visitor);
		},
	};
}
