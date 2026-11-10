// A ginger cat, sitting upright, forty-five centimetres from paw to ear tip: a body and a cream chest, two haunches,
// four paws, a round head with ears, whiskers and green eyes, and a curling tail.
//
// Copied from ../PropWorkbench/props/cutecat/sculpted.js, which was drawn from the PropLathe cat of the owner
// (/work/PropLathe/props/cat, step 37). What changed: the names say cat instead of cc; the squash of each sphere is
// built into its size and not set as scaling, so parts can be joined (src/creatures.js); the small parts are built
// coarser and the sixty-sphere tail is sixteen; the four legs and the head hang from joints of their own, so the cat
// can walk and can drop its head; and the old idle and cheer are replaced by pose. Metres, +y up, facing +z, origin
// on the floor between the paws.

const { MeshBuilder, PBRMaterial, Color3, TransformNode } = BABYLON;

/** Paw to ear tip, in metres, as built. */
export const TALL = 0.45;

// The shape is drawn in units in which the cat is 1.158 tall from paw to ear tip. This turns those units into
// metres; every number below is in those units.
const u = TALL / 1.158;

// Where the head turns on: the neck, a little way in front of the middle of the body.
const NECK = [0, 0.66, 0.05];

export function materials(scene) {
	const make = (name, colour, roughness) => {
		const m = new PBRMaterial(name, scene);
		m.albedoColor = new Color3(...colour);
		m.roughness = roughness;
		m.metallic = 0;
		return m;
	};
	return {
		catGinger: make("catGinger", [0.22, 0.1, 0.026], 0.8),
		catCream: make("catCream", [0.32, 0.28, 0.21], 0.82),
		catPink: make("catPink", [0.26, 0.11, 0.12], 0.45), // a wet nose, not a dry one
		catWhite: make("catWhite", [0.4, 0.4, 0.39], 0.4),
		catGreen: make("catGreen", [0.056, 0.18, 0.085], 0.45),
		catBlack: make("catBlack", [0.04, 0.04, 0.04], 0.4),
	};
}

/**
 * A squashed sphere, which is the whole building block of this cat. seg overrides how many facets it gets; left
 * out, a small part gets few and a big one more.
 */
function blob(scene, name, d, mat, { pos = [0, 0, 0], scale = [1, 1, 1], parent, seg = 0 }) {
	const metres = d * u * 2;
	const biggest = metres * Math.max(...scale);
	const segments = seg || (biggest < 0.012 ? 3 : biggest < 0.03 ? 4 : biggest < 0.06 ? 6 : biggest < 0.1 ? 8 : 10);
	// The squash is the size of the sphere and not the scaling of the mesh: joined parts would be lit with the wrong normals.
	const m = MeshBuilder.CreateSphere(name, {
		diameterX: metres * scale[0], diameterY: metres * scale[1], diameterZ: metres * scale[2], segments,
	}, scene);
	m.position.set(pos[0] * u, pos[1] * u, pos[2] * u);
	m.material = mat;
	m.parent = parent;
	return m;
}

/** Catmull-Rom, for the tail: the same curve the drawing uses, so the tail bends the same way. */
function cr(a, b, c, d, t) {
	const t2 = t * t, t3 = t2 * t;
	return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
}

/** Builds the cat in metres, facing +z. Returns the root and the nodes pose moves. */
export function build(scene, mats, { parent = null } = {}) {
	const root = new TransformNode("cat", scene);
	root.parent = parent;

	// A joint: a node standing at the place at (in the units of the drawing, measured from from) under up.
	const joint = (name, up, from, at) => {
		const n = new TransformNode(name, scene);
		n.parent = up;
		n.position.set((at[0] - from[0]) * u, (at[1] - from[1]) * u, (at[2] - from[2]) * u);
		return n;
	};
	// A part drawn at the place at in the units of the frame, hung from a joint that stands at from.
	const part = (name, d, mat, holder, from, at, extra = {}) =>
		blob(scene, name, d, mat, { pos: [at[0] - from[0], at[1] - from[1], at[2] - from[2]], parent: holder, ...extra });
	const ORIGIN = [0, 0, 0];

	// The whole animal, lifted by the little the belly dips under the floor, so it rests on its paws.
	const frame = new TransformNode("catFrame", scene);
	frame.parent = root;
	frame.position.y = -0.00375 * u;

	// ---- the body: the part that breathes
	const TORSO = [0, 0.3, 0];
	const torso = joint("catTorso", frame, ORIGIN, TORSO);
	part("catBody", 0.275, mats.catGinger, torso, TORSO, [0, 0.32, 0], { scale: [1, 1.15, 0.95] });
	part("catChest", 0.21, mats.catCream, torso, TORSO, [0, 0.3, 0.16], { scale: [0.72, 0.95, 0.55] });

	// ---- the legs, each from its own hip
	const legs = {};
	for (const [side, sx] of [["L", -1], ["R", 1]]) {
		// Front: a long leg and a paw at its foot.
		const shoulder = [sx * 0.12, 0.3, 0.16];
		const front = joint(`catFront${side}`, frame, ORIGIN, shoulder);
		part(`catLeg${side}`, 0.065, mats.catGinger, front, shoulder, [sx * 0.12, 0.2, 0.16], { scale: [1, 1.7, 1] });
		part(`catPaw${side}`, 0.075, mats.catCream, front, shoulder, [sx * 0.12, 0.06, 0.2], { scale: [1, 0.7, 1.3] });
		legs["front" + side] = front;
		// Hind: the haunch, and the paw that comes out of it.
		const hip = [sx * 0.25, 0.28, -0.02];
		const hind = joint(`catHind${side}`, frame, ORIGIN, hip);
		part(`catHaunch${side}`, 0.15, mats.catGinger, hind, hip, [sx * 0.24, 0.22, -0.02], { scale: [1, 1.1, 1] });
		part(`catHindPaw${side}`, 0.075, mats.catCream, hind, hip, [sx * 0.26, 0.06, 0.1], { scale: [1, 0.7, 1.3] });
		legs["hind" + side] = hind;
	}

	// ---- the head, on a neck joint
	const head = joint("catHead", frame, ORIGIN, NECK);
	const onHead = (name, d, mat, at, extra) => part(name, d, mat, head, NECK, at, extra);
	onHead("catSkull", 0.23, mats.catGinger, [0, 0.8, 0.05], { scale: [1.05, 1, 0.95] });
	onHead("catMuzzle", 0.055, mats.catCream, [0, 0.73, 0.26], { scale: [1.1, 0.85, 0.7] });
	onHead("catNose", 0.0225, mats.catPink, [0, 0.76, 0.29], { scale: [1.3, 0.9, 1] });
	onHead("catMouth", 0.03, mats.catBlack, [0, 0.722, 0.3], { scale: [0.8, 0.12, 0.25] });
	// The short vertical mark under the nose: the mouth of a cat is a Y, and the stem of it is this.
	onHead("catMouthTick", 0.02, mats.catBlack, [0, 0.74, 0.295], { scale: [0.12, 0.5, 0.25] });

	// Each whole eye in a node of its own, because a blink flattens the node and not one part.
	const eyes = [];
	for (const sx of [-1, 1]) {
		const at = [sx * 0.11, 0.85, 0.235];
		const eye = joint(`catEye${sx}`, head, NECK, at);
		part(`catEyeWhite${sx}`, 0.065, mats.catWhite, eye, at, at, { scale: [1, 1.1, 0.6] });
		part(`catIris${sx}`, 0.0425, mats.catGreen, eye, at, [at[0], at[1], at[2] + 0.05], { scale: [1, 1.2, 0.5] });
		part(`catPupil${sx}`, 0.02, mats.catBlack, eye, at, [at[0], at[1], at[2] + 0.07], { scale: [0.6, 1.3, 0.5] });
		part(`catGlint${sx}`, 0.0125, mats.catWhite, eye, at, [at[0] + sx * 0.02, at[1] + 0.025, at[2] + 0.08]);
		eyes.push(eye);
	}

	// Ears, each one so it can twitch on its own.
	const ears = [];
	for (const sx of [-1, 1]) {
		const at = [sx * 0.16, 1.02, 0.02];
		const ear = joint(`catEar${sx}`, head, NECK, at);
		ear.rotation.z = sx * 0.35;
		part(`catEarOut${sx}`, 0.09, mats.catGinger, ear, at, at, { scale: [0.9, 1.3, 0.4] });
		part(`catEarIn${sx}`, 0.05, mats.catPink, ear, at, [at[0] - sx * 0.01, at[1] - 0.02, at[2] + 0.03], { scale: [0.6, 0.9, 0.25] });
		ears.push(ear);
	}

	// Whiskers: thin long parts, splayed, so they catch the light. Their roots are buried in the cheek.
	for (const sx of [-1, 1]) {
		for (let i = 0; i < 3; i++) {
			const w = onHead(`catWhisker${sx}${i}`, 0.14, mats.catWhite, [sx * 0.115, 0.74 + (i - 1) * 0.03, 0.235], { scale: [0.02, 0.02, 1], seg: 4 });
			w.rotation.y = sx * 0.9;
			w.rotation.z = (i - 1) * 0.25;
		}
	}

	// ---- the tail
	// Sixteen little spheres along a Catmull-Rom curve: a tube cannot bend in two places at once and keep its taper.
	const TAIL = [0, 0.3, -0.26];
	const tail = joint("catTail", frame, ORIGIN, TAIL);
	const ctrl = [
		[0, 0, -0.02], [0, 0.05, -0.1], [0, 0.12, -0.16],
		[0, 0.2, -0.18], [0, 0.28, -0.14], [0, 0.34, -0.06],
		[0, 0.36, 0.02],
	];
	const N = 16;
	for (let i = 0; i < N; i++) {
		const s = i / (N - 1);
		const f = s * (ctrl.length - 1);
		const i0 = Math.min(ctrl.length - 2, Math.floor(f));
		const p0 = ctrl[Math.max(0, i0 - 1)], p1 = ctrl[i0], p2 = ctrl[i0 + 1], p3 = ctrl[Math.min(ctrl.length - 1, i0 + 2)];
		const at = (n) => cr(p0[n], p1[n], p2[n], p3[n], f - i0);
		const r = 0.06 + (0.025 - 0.06) * s; // 0.12 across at the root to 0.05 at the tip
		blob(scene, `catTailSeg${i}`, r, s > 0.9 ? mats.catCream : mats.catGinger, { pos: [at(0), at(1), at(2)], parent: tail, seg: 5 });
	}

	return { root, frame, torso, head, eyes, ears, tail, legs };
}

const smooth = (x) => x * x * (3 - 2 * x);

/**
 * Put the cat in a pose. Everything is a number between nought and one, or an angle, so the Villa can blend.
 *	 time		the clock, for breathing and the tail
 *	 awake	1 sitting up and looking about, 0 curled down asleep with its eyes shut
 *	 walk		0 standing, 1 walking: the legs swing and the cat leans into it
 *	 gait		where in the stride the legs are, in radians
 *	 shut		1 for the moment of a blink
 */
export function pose(nodes, { time = 0, awake = 1, walk = 0, gait = 0, shut = 0 } = {}) {
	const curl = smooth(Math.min(1, Math.max(0, 1 - awake)));
	const live = 1 - curl;

	// Asleep it settles into a loaf: lower, wider, head down on its chest and tail wrapped round.
	nodes.frame.scaling.set(1 + 0.1 * curl, 1 - 0.3 * curl, 1 + 0.08 * curl);
	nodes.frame.rotation.x = walk * 0.26;
	nodes.frame.position.y = -0.00375 * u + walk * Math.abs(Math.sin(gait)) * 0.03 * u;

	// The body breathes: slow and deep when asleep.
	const breath = Math.sin(time * (2.2 - 0.9 * curl)) * (0.02 + 0.02 * curl);
	nodes.torso.scaling.set(1, 1 + breath, 1 + breath);

	// The head stays level when the body leans, drops when asleep, and looks about a little when awake.
	nodes.head.rotation.x = -walk * 0.26 + curl * 0.6;
	nodes.head.rotation.y = Math.sin(time * 0.5) * 0.15 * live;

	nodes.tail.rotation.y = Math.sin(time * 1.4) * 0.35 * live + curl * 1.2;
	nodes.tail.rotation.x = Math.sin(time * 0.9) * 0.12 * live;

	// One ear twitches now and then, about halfway between blinks.
	const phase = time % 4;
	nodes.ears[1].rotation.x = Math.sin(time * 6) * (phase > 1.5 && phase < 1.8 ? 0.25 : 0) * live;

	// Eyes: shut for a blink, and shut for good once it is mostly asleep.
	const lid = 1 - 0.9 * Math.max(shut, smooth(Math.min(1, curl * 2)));
	for (const eye of nodes.eyes) eye.scaling.y = lid;

	// The legs swing in pairs, corner to corner, the way a cat walks.
	const swing = (leg, offset, amount) => {
		leg.rotation.x = walk * amount * Math.sin(gait + offset);
	};
	swing(nodes.legs.frontL, 0, 0.7);
	swing(nodes.legs.frontR, Math.PI, 0.7);
	swing(nodes.legs.hindL, Math.PI, 0.5);
	swing(nodes.legs.hindR, 0, 0.5);
}
