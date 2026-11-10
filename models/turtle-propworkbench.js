// A little pond turtle, eighteen centimetres from tail tip to the front of its eyes: a dome of shell with seven
// darker scutes laid on it, a cream underside, four stubby legs, a tail, and a head on a neck that goes in and out.
//
// Copied from ../PropWorkbench/props/cuteturtle/sculpted.js, which was drawn from the owner's own PropLathe turtle
// (/work/PropLathe/props/cat, step 37). What changed: the names say `turtle` instead of `ct`, the small parts are built
// coarser, the paints are brought into the Villa in src/materials.js, the Workbench's idle and cheer are replaced by
// `pose` below, and `LONG` is new. Metres, +y up, facing +z, origin where it rests on its stone.

const { MeshBuilder, PBRMaterial, Color3, TransformNode } = BABYLON;

/** Tail tip to the front of the eyes, in metres, as built. */
export const LONG = 0.18;

// The shape is drawn in units in which the turtle measures 0.489 from tail tip to the front of the eyes.
// This turns those units into metres; every number below is in the drawing's units.
const u = LONG / 0.489;

export function materials(scene) {
	const make = (name, colour, roughness) => {
		const m = new PBRMaterial(name, scene);
		m.albedoColor = new Color3(...colour);
		m.roughness = roughness;
		m.metallic = 0;
		return m;
	};
	return {
		turtleShell: make("turtleShell", [0.015, 0.068, 0.015], 0.75),
		turtleShellDark: make("turtleShellDark", [0.009, 0.044, 0.011], 0.75),
		turtleSkin: make("turtleSkin", [0.068, 0.118, 0.032], 0.8),
		turtleCream: make("turtleCream", [0.287, 0.251, 0.188], 0.82),
		turtleWhite: make("turtleWhite", [0.284, 0.281, 0.279], 0.4),
		turtleBrown: make("turtleBrown", [0.029, 0.014, 0.008], 0.4),
		turtleBlack: make("turtleBlack", [0.024, 0.024, 0.024], 0.4),
	};
}

/** A squashed sphere, which is the whole building block of this turtle. Small ones get fewer facets. */
function blob(scene, name, d, mat, { pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], parent }) {
	const metres = d * u * 2;
	const segments = metres < 0.012 ? 4 : metres < 0.03 ? 6 : metres < 0.06 ? 8 : 12;
	// The squash is built into the sphere's own size and not set as the mesh's scaling: parts are joined into one
	// mesh per paint (src/creatures.js), and a joined mesh would light a squashed sphere with the wrong normals.
	const m = MeshBuilder.CreateSphere(name, { diameterX: metres * scale[0], diameterY: metres * scale[1], diameterZ: metres * scale[2], segments }, scene);
	m.position.set(pos[0] * u, pos[1] * u, pos[2] * u);
	m.rotation.set(rot[0], rot[1], rot[2]);
	m.material = mat;
	m.parent = parent;
	return m;
}

/** Builds the turtle in metres, facing +z. Returns the root and the nodes `pose` moves. */
export function build(scene, mats, { parent = null } = {}) {
	const root = new TransformNode("turtle", scene);
	root.parent = parent;

	// Its feet are the lowest part, at 0.05 - 0.06 * 0.8; the body is dropped by 0.002 so they just touch the stone.
	const body = new TransformNode("turtleBody", scene);
	body.parent = root;
	body.position.y = -0.002 * u;

	// Shell and underside.
	blob(scene, "turtleDome", 0.18, mats.turtleShell, { pos: [0, 0.16, 0], scale: [1, 0.7, 0.9], parent: body });
	blob(scene, "turtlePlastron", 0.17, mats.turtleCream, { pos: [0, 0.1, 0], scale: [1.05, 0.4, 0.95], parent: body });

	// Seven scutes: one on the crown and six round it, each pushed up onto the dome so they lie on it.
	const dome = { cy: 0.16, rx: 0.18, ry: 0.126, rz: 0.162 };
	const scutePts = [[0, 0]];
	for (let i = 0; i < 6; i++) {
		const a = (i * Math.PI) / 3;
		scutePts.push([0.62 * Math.cos(a), 0.62 * Math.sin(a)]);
	}
	scutePts.forEach(([fx, fz], i) => {
		blob(scene, `turtleScute${i}`, 0.035, mats.turtleShellDark, {
			pos: [dome.rx * fx, dome.cy + dome.ry * Math.sqrt(Math.max(0, 1 - fx * fx - fz * fz)), dome.rz * fz],
			scale: [1, 0.5, 1],
			parent: body,
		});
	});

	// Four stubby legs, and a tail that comes out under the back rim of the shell.
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			blob(scene, `turtleLeg${sx}${sz}`, 0.06, mats.turtleSkin, { pos: [sx * 0.13, 0.05, sz * 0.1], scale: [1, 0.8, 1], parent: body });
		}
	}
	blob(scene, "turtleTail", 0.03, mats.turtleSkin, { pos: [0, 0.1, -0.18], scale: [0.6, 0.6, 1.2], parent: body });

	// One node for the whole head and neck, because they go in and out together.
	const head = new TransformNode("turtleHead", scene);
	head.parent = body;
	head.position.set(0, 0.14 * u, 0.18 * u);
	blob(scene, "turtleNeck", 0.05, mats.turtleSkin, { pos: [0, -0.01, -0.05], scale: [1, 0.9, 1.2], parent: head });
	blob(scene, "turtleSkull", 0.07, mats.turtleSkin, { scale: [1, 0.95, 1], parent: head });

	// Each whole eye in a node of its own, because a blink flattens the node and not one part.
	const eyes = [];
	for (const sx of [-1, 1]) {
		const g = new TransformNode(`turtleEye${sx}`, scene);
		g.parent = head;
		g.position.set(sx * 0.045 * u, 0.02 * u, 0.06 * u);
		blob(scene, `turtleEyeWhite${sx}`, 0.02, mats.turtleWhite, { scale: [1, 1.1, 0.6], parent: g });
		blob(scene, `turtleIris${sx}`, 0.012, mats.turtleBrown, { pos: [0, 0, 0.016], scale: [1, 1.2, 0.5], parent: g });
		blob(scene, `turtlePupil${sx}`, 0.006, mats.turtleBlack, { pos: [0, 0, 0.024], scale: [0.6, 1.3, 0.5], parent: g });
		blob(scene, `turtleGlint${sx}`, 0.005, mats.turtleWhite, { pos: [sx * 0.008, 0.008, 0.028], parent: g });
		eyes.push(g);
	}

	// Two nostrils on the tip of the snout and a flat black mouth across the front of the face.
	for (const sx of [-1, 1]) {
		blob(scene, `turtleNose${sx}`, 0.006, mats.turtleBlack, { pos: [sx * 0.015, 0.012, 0.072], parent: head });
	}
	blob(scene, "turtleMouth", 0.02, mats.turtleBlack, { pos: [0, -0.022, 0.068], scale: [0.9, 0.12, 0.3], parent: head });

	return { root, body, head, eyes };
}

/**
 * Put the turtle in a pose. `time` is the clock, for the slow bob; `tuck` is 0 with the head out and 1 with it
 * drawn into the shell; `shut` is 0 with the eyes open and 1 shut.
 */
export function pose(nodes, time, tuck = 0, shut = 0) {
	const out = 1 - tuck;
	nodes.body.position.y = -0.002 * u + Math.sin(time * 1.2) * 0.004 * u;
	nodes.body.rotation.z = Math.sin(time * 0.8) * 0.015;
	nodes.head.position.set(0, (0.14 - 0.035 * tuck) * u, (0.18 - 0.14 * tuck + out * Math.sin(time * 0.9) * 0.012) * u);
	nodes.head.rotation.x = out * Math.sin(time * 0.6) * 0.05 + tuck * 0.2;
	nodes.head.scaling.setAll(1 - 0.12 * tuck);
	const lid = 1 - 0.9 * Math.max(shut, tuck);
	for (const eye of nodes.eyes) eye.scaling.y = lid;
}
