// A raven built by Claude Fable 5.2, asked for a realistic and slightly menacing bird because the master said the
// raven is going to be the face of the whole Villa.
//
// WHY THIS ONE IS SHAPED THE WAY IT IS. The three earlier candidates each failed in a way that only a look could
// catch, and the failures are written down in `pictures/tmp/fable-brief.txt` so they are not repeated:
//
//   - lumps and plates read as a toy;
//   - a bird cut from flat planes reads as slabs, with matchstick legs and a rake for a tail;
//   - "feather by feather" spent 117 meshes and still put a stapler on the face and cardboard wings on the flanks.
//
// So this one is built the way a modeller works rather than the way a pile of primitives works. The body is a
// teardrop of four overlapping ellipsoids — torso, chest, rump, neck — and the wings, the tail and the primaries
// are LOFTED: a closed skin run through rings of four points, front to back. That is what gives a folded wing its
// taper and its dihedral, and it is why the primaries can be stacked blades whose tips cross the midline over the
// tail instead of sticking out sideways like plates.
//
// The head is the part all three earlier attempts got wrong, and it is the part that makes a raven a raven: an
// ovoid skull rather than a ball, a heavy brow, and a THROAT POUCH with a fan of hackles across it — the bristly
// bib a raven puffs. The bill is lofted through four tapering cross-sections with a straight upper ridge and a
// hooked tip, not a box.
//
// Nothing here moves. A specimen is a specimen.
import { sphere, poly, cylinder } from "./mesh.js";

const { TransformNode } = BABYLON;

export function buildRavenFable(scene, mats, { long = 0.52, tag = 0 } = {}) {
	const root = new TransformNode(`ravenFable${tag}`, scene);
	// Everything is built at the size the brief asked for and then scaled about the root, so the feet stay on y = 0
	// whatever `long` is. Scaling the root itself would move the feet off the table.
	const body = new TransformNode(`ravenFableBody${tag}`, scene);
	body.parent = root;
	body.scaling.setAll(long / 0.52);

	// WHERE THE BIRD MOVES. `src/raven.js` animates four nodes and nothing else — a head that turns and lifts when
	// it calls, a tail that cocks, and two wings that flap — so the wings and the tail are hung on nodes of their
	// own at the joint they turn about, and the geometry under them is written relative to that joint. A wing
	// parented straight to the body would rotate about the middle of the bird and swing out across the room.
	// These are the three pivots, in the same units as everything below.
	const SHOULDER = { x: 0.045, y: 0.2, z: 0.03 };
	const TAILROOT = { y: 0.14, z: -0.1 };
	const tail = new TransformNode(`ravenFableTail${tag}`, scene);
	tail.parent = body;
	tail.position.set(0, TAILROOT.y, TAILROOT.z);
	const wings = [];
	for (const side of [1, -1]) {
		const node = new TransformNode(`ravenFableWing${side}${tag}`, scene);
		node.parent = body;
		node.position.set(side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
		wings.push({ node, side });
	}

	const parts = [];
	const F = mats.ravenFeather;

	// ---- the head, on its own node so the whole bird can be given a posture later -------------------------
	const head = new TransformNode(`ravenFableHead${tag}`, scene);
	head.parent = body;
	head.position.set(0, 0.275, 0.115);

	const ball = (name, o, parent = head, mat = F) => {
		const m = sphere(scene, `ravenFable${name}${tag}`, { mat, parent, ...o });
		parts.push(m);
		return m;
	};

	// The teardrop. Overlapping ellipsoids rather than one, because a single ellipsoid shades as one clean
	// gradient and reads as a ball; four of them give a shoulder, a breast and a rump.
	//
	// The proportions were looked at and changed. The first cut was 0.125 wide by 0.13 deep over a 0.24 length,
	// which made the body very nearly a circle from the side and a sphere from the front: a fat pigeon, not a
	// raven. A raven is a WEDGE — deep through the shoulders, narrow on the flank, and drawn in toward the tail.
	// So the body is shallower top to bottom, narrower across, and the breast is pushed forward of the shoulder
	// rather than sitting on top of it. The rump used to be the widest part of the whole bird, which is backwards:
	// a bird tucks in at the rear, it does not flare.
	ball("Torso", { diameterX: 0.108, diameterY: 0.116, diameterZ: 0.245, py: 0.168 }, body);
	ball("Chest", { diameterX: 0.1, diameterY: 0.112, diameterZ: 0.155, py: 0.176, pz: 0.062 }, body);
	ball("Rump", { diameterX: 0.078, diameterY: 0.072, diameterZ: 0.16, py: 0.152, pz: -0.092 }, body);
	ball("Neck", { diameterX: 0.07, diameterY: 0.1, diameterZ: 0.075, py: 0.235, pz: 0.095 }, body);

	// The skull is an ovoid, deeper at the back of the jaw than a ball would be.
	ball("Skull", { diameterX: 0.058, diameterY: 0.06, diameterZ: 0.078 });
	ball("Jaw", { diameterX: 0.05, diameterY: 0.05, diameterZ: 0.06, py: -0.014, pz: -0.008 });

	// The throat pouch, and the fan of hackles across it. This is the single most recognisable raven feature and
	// all three earlier attempts were missing it.
	ball("Pouch", { diameterX: 0.046, diameterY: 0.05, diameterZ: 0.056, py: -0.034, pz: 0.004 });
	for (let k = 0; k < 7; k++) {
		const a = (k - 3) * 0.4;
		ball(`Hackle${k}`, {
			diameterX: 0.009, diameterY: 0.03, diameterZ: 0.009, segments: 6,
			px: Math.sin(a) * 0.021, py: -0.046 - (k % 2) * 0.005, pz: 0.004 + Math.cos(a) * 0.024,
		});
	}
	for (const s of [-1, 1]) {
		ball(`Brow${s < 0 ? "L" : "R"}`, { diameterX: 0.016, diameterY: 0.01, diameterZ: 0.034, px: s * 0.021, py: 0.014, pz: 0.012 });
		ball(`Eye${s < 0 ? "L" : "R"}`, { diameter: 0.01, segments: 8, px: s * 0.024, py: 0.004, pz: 0.014 }, head, mats.ravenEye);
	}
	// Bristles lying over the base of the bill — the shaggy front of a raven's face.
	for (let k = 0; k < 4; k++) {
		const d = Math.abs(k - 1.5);
		ball(`Bristle${k}`, {
			diameterX: 0.007, diameterY: 0.007, diameterZ: 0.03, segments: 6,
			px: (k - 1.5) * 0.006, py: 0.012 - d * 0.0045, pz: 0.042,
		});
	}

	// The bill: lofted through four cross-sections that taper, closed to a hooked tip. A straight upper ridge and
	// a hook are what separate a raven's head from a sparrow's. A box cannot do either.
	{
		const st = [[0.03, 0.012, -0.016, 0.013], [0.055, 0.009, -0.012, 0.01], [0.078, 0.006, -0.007, 0.006], [0.092, 0.004, -0.003, 0.003]];
		const pos = [], idx = [], uvs = [];
		for (const [z, t, b, w] of st) pos.push(0, t, z, w, (t + b) / 2, z, 0, b, z, -w, (t + b) / 2, z);
		pos.push(0, -0.007, 0.097); // the hook
		for (let k = 0; k < pos.length; k += 3) uvs.push(pos[k] * 20 + 0.5, pos[k + 2] * 10);
		for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
			const a = i * 4 + j, b = i * 4 + (j + 1) % 4;
			if (i < 3) idx.push(a, b, a + 4, b, b + 4, a + 4); else idx.push(a, b, 16);
		}
		parts.push(poly(scene, `ravenFableBill${tag}`, { positions: pos, indices: idx, uvs, mat: mats.ravenBill, parent: head }));
	}

	// ---- the rest: lofted wings, primaries, tail, legs ---------------------------------------------------
	// A closed skin run through rings of four points (top, outer, bottom, inner), the rings running front to back.
	// `onto` says which node carries it, so a wing hangs off its shoulder and the tail off its root.
	const loft = (name, rings, flip, onto = body) => {
		const positions = rings.flat(2), indices = [], uvs = [];
		rings.forEach((r, i) => r.forEach((_, j) => {
			uvs.push(j / 4, i / (rings.length - 1));
			if (i === rings.length - 1) return;
			const a = i * 4 + j, b = i * 4 + (j + 1) % 4, c = a + 4, d = b + 4;
			indices.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
		}));
		parts.push(poly(scene, `ravenFable${name}${tag}`, { positions, indices, uvs, mat: mats.ravenSheen, parent: onto }));
	};

	// The tail: long, narrow, a shallow diamond section, sloping slightly down. A raven does not fan.
	//
	// It was a needle. The last ring closed to w=0, h=0 — the trick that seals a loft, since four points in one
	// place make a cap — but it sealed it from a width of 0.026, so the whole rear of the bird came to a thorn.
	// Seen from the side that is what the picture showed: a spike off the back of a pigeon. A raven's tail is
	// CUNEIFORM, wedge-shaped: narrow where it leaves the body, broadening as it goes back, and ending broad and
	// nearly square. So it now holds its full width to two thirds of the way along and only seals over the last
	// couple of centimetres. Written relative to TAILROOT so the node can cock it.
	loft("Tail", [[-0.1, 0.148, 0.021, 0.011], [-0.2, 0.136, 0.031, 0.009], [-0.27, 0.127, 0.037, 0.0075], [-0.322, 0.12, 0.04, 0.006], [-0.345, 0.117, 0, 0]]
		.map(([z, y, w, h]) => [[0, y + h - TAILROOT.y, z - TAILROOT.z], [w, y - TAILROOT.y, z - TAILROOT.z], [0, y - h - TAILROOT.y, z - TAILROOT.z], [-w, y - TAILROOT.y, z - TAILROOT.z]]), false, tail);

	for (const s of [1, -1]) {
		const side = s > 0 ? "R" : "L";
		const fx = s * 0.034;

		// The folded wing: wrist at the shoulder, fullest on the flank, top edge leaning in onto the back, tapering
		// over the tail. Not a plate stuck out sideways. Every point is written relative to SHOULDER, because the
		// wing node sits there and the wing has to turn about it.
		const rel = (x, y, z) => [s * (x - SHOULDER.x), y - SHOULDER.y, z - SHOULDER.z];
		loft(`Wing${side}`, [[0.09, 0.049, 0.197, 0.049, 0.197, 0.049, 0.197], [0.05, 0.032, 0.23, 0.067, 0.196, 0.058, 0.15],
			[-0.03, 0.024, 0.224, 0.069, 0.18, 0.056, 0.136], [-0.11, 0.012, 0.198, 0.051, 0.168, 0.042, 0.14], [-0.17, 0.018, 0.168, 0.018, 0.168, 0.018, 0.168]]
			.map(([z, xt, yt, xo, yo, xb, yb]) => [rel(xt, yt, z), rel(xo, yo, z), rel(xb, yb, z), rel(xt + xb - xo, yt + yb - yo, z)]), s < 0, wings.find((w) => w.side === s).node);

		// The primaries: stacked overlapping blades, each longer, lower and further in, tips crossing the midline
		// over the tail. This is what a folded wing actually shows.
		for (let k = 0; k < 4; k++) {
			const a = [0.052 - 0.005 * k, 0.184 - 0.007 * k, -0.06 - 0.012 * k];
			const b = [0.022 - 0.009 * k, 0.168 - 0.006 * k + s * 0.003, -0.185 - 0.018 * k];
			loft(`Primary${k}${side}`, [[0, 0.7], [0.5, 1], [0.85, 0.7], [1, 0]].map(([t, w]) => {
				const [x, y, z] = a.map((v, i) => v + (b[i] - v) * t);
				return [rel(x - 0.004 * w, y + 0.012 * w, z), rel(x + 0.003 * w, y, z), rel(x + 0.004 * w, y - 0.012 * w, z), rel(x - 0.003 * w, y, z)];
			}), s < 0, wings.find((w) => w.side === s).node);
		}

		// A feathered thigh, so the joint where the leg leaves the belly is hidden.
		parts.push(sphere(scene, `ravenFableThigh${side}${tag}`, {
			diameterX: 0.042, diameterY: 0.075, diameterZ: 0.055, segments: 8,
			px: s * 0.03, py: 0.108, pz: -0.025, rx: 0.3, mat: F, parent: body,
		}));
		// The tarsus: short, thick, heel back and foot forward. Not a matchstick.
		parts.push(cylinder(scene, `ravenFableTarsus${side}${tag}`, {
			diameter: 0.013, diameterTop: 0.018, height: 0.088, tessellation: 8,
			px: fx, py: 0.05, pz: -0.027, rx: -0.15, mat: mats.ravenBill, parent: body,
		}));
		parts.push(sphere(scene, `ravenFableFoot${side}${tag}`, { diameter: 0.02, segments: 6, px: fx, py: 0.01, pz: -0.02, mat: mats.ravenBill, parent: body }));
		// Three long front toes and a hallux, lying on the ground.
		[[-0.5, 0.05], [0, 0.062], [0.5, 0.05], [Math.PI, 0.038]].forEach(([ang, L], i) => {
			const ry = s * ang;
			parts.push(cylinder(scene, `ravenFableToe${i}${side}${tag}`, {
				diameter: 0.01, diameterTop: 0.004, height: L, tessellation: 8,
				px: fx + Math.sin(ry) * L / 2, py: 0.0035, pz: -0.02 + Math.cos(ry) * L / 2, rx: Math.PI / 2 + 0.06, ry, mat: mats.ravenBill, parent: body,
			}));
		});
	}

	return { root, body, head, tail, wings, parts };
}