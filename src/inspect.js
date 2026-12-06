// The bench: one thing at a time, on a plinth, under the Villa's own light.
//
// WHY THIS EXISTS. A gecko is fifteen centimetres long, sits eight metres away on a wall, and is half in the
// dark: it cannot be judged there. The master asked to see the animal while it is being sculpted, and asked for
// it as a separate mode rather than a change to the walk — so this is a second page, `inspect.html`, that loads
// one object on a plinth and lets the sight be turned round it with the mouse. Nothing in the walk is touched
// by any of it, and nothing here is fetched from anywhere but this folder.
//
// WHAT IS ON IT
//   ?obj=gecko        what the Villa builds — `src/gecko.js`'s own body builder, the same function, so what is
//                     on the bench is what walks the walls. `OBJECTS` below is the list; the console prints it.
//   ?obj=roach        the cockroach the edict named, `models/cockroach-proplathe.js`, and ?obj=roachvilla the
//                     Villa's own, so the two can be weighed one after the other at the same size and light.
//   ?model=models/x.glb
//                     a model file in this folder, stood next to the bench object (or by itself with `?obj=off`)
//                     and scaled to the same real size, so the two can be compared at arm's length.
//   ?obj=off          no bench object: the model alone.
//   ?cm=15            how big the thing is in real life, nose to tail. Drives the model's scale and the ruler.
//   ?wall=1           hang it on a wall of the Villa's own plaster, the way `src/gecko.js` mounts it, instead
//                     of laying it on the plinth.
//   ?hour=18.6        the hour: the sun, the sky and the lamps are the Villa's (`src/daylight.js`'s table), so
//                     a gecko can be seen in the light it is actually found in.
//   ?lamp=1           a warm reading lamp beside the plinth — what the animals are found by at night.
//   ?az=0.5 ?el=-0.2 ?dist=0.5   where the eye starts, in radians and metres.
//   ?spin=14          the turntable's speed in degrees a second; 0 holds it still.
//   ?wire=1           every surface in wireframe, to see what is actually built.
//   ?grid=0           hide the centimetre grid on the plinth.
//   ?key=1.4          multiply the sun and the lamps — for reading a shadow, not for looks.
//   ?awake=0 ?walk=0.4 ?gait=0.6
//                     the cat only, which is posed here rather than animated: how awake the pose is, how far
//                     into a stride the legs are caught, and where in the sway of the walk it was taken.
//   ?flags=wall,spin  the one-bit switches in a list, for a link shorter than three parameters.
//   ?models=          another name for `?model=`, since it is remembered as a word as often as a path.
//
// THE KEYS: drag to turn it, the wheel to come nearer, `w` wireframe, `g` the grid, `n` night and day,
// `space` the turntable, `r` back to the front. `n` is the one that matters for a gecko: by day it is a
// grey-brown lump and by night it is two beads of eye and a shape.
//
// TOOLS. `window.__villa` is set here too, with the scene, the camera, the engine and the materials, because
// `tools/shot.js`, `tools/cover.js` and `tools/pickat.js` all read it; that is the only reason it is called
// that. `window.__bench` carries the bench's own things and `__bench.report()` prints the line under the picture.

import { createMaterials } from "./materials.js";
import { buildSky, buildLights, sunDirection } from "./world.js";
import { skyAt } from "./daylight.js";
import { buildGeckoBody } from "./gecko.js";
import { makeCat } from "./cat.js";
import { pose as catPose } from "../models/cat-propworkbench.js";
import { makeFrog, makeTurtle, joinParts, makeCockroach, scurry } from "./creatures.js";
import { buildBird } from "./raven.js";
import { buildRavenStone } from "./raven-stone.js";
import { buildRavenFeathers } from "./raven-feathers.js";
import { buildRavenFable } from "./raven-fable.js";
import { build as buildRoachModel } from "../models/cockroach-proplathe.js";
import { box, plane } from "./mesh.js";
import { patchToneCurve } from "./tone.js";

const {
	Engine, Scene, ArcRotateCamera, Vector3, Color3, Color4, TransformNode,
	RenderTargetTexture, HDRFiltering, ShadowGenerator, DynamicTexture, PBRMaterial, VertexBuffer,
} = BABYLON;

const canvas = document.getElementById("view");
const oops = document.getElementById("oops");
const nameLine = document.getElementById("name");
const reportLine = document.getElementById("report");

function reportFailure(error) {
	if (!oops) return;
	oops.hidden = false;
	oops.textContent = `The bench did not stand up: ${error && error.message ? error.message : error}`;
}

// The address bar. Same plain style as the walk: `?name`, `?name=value`.
const query = new URLSearchParams(location.search);
const switches = new Set((query.get("flags") || "").split(",").filter(Boolean));
for (const [key, value] of query) if (value === "") switches.add(key);
const has = (name) => {
	if (switches.has(name)) return true;
	const raw = query.get(name);
	// `?wall` and `?wall=1` both mean yes, and `?wall=0` means no. Treating a name with a value on it as no
	// switch at all is how a bench switch sits in the address bar doing nothing while its owner argues with a
	// picture.
	return raw !== null && raw !== "" && Number(raw) > 0;
};
const num = (name, at) => {
	const raw = query.get(name);
	if (raw === null || raw === "") return at;
	const n = Number(raw);
	return Number.isFinite(n) ? n : at;
};

// What can be stood on the bench. Add to this list and it can be looked at; each builder gets the materials,
// the real length in metres and a parent node, and it is put down with its belly on the plinth's top.
const OBJECTS = {
	gecko: (scene, mats, long, parent) => buildGeckoBody(scene, mats, { long, tag: 0, parent }),
	frog: (scene, mats, long, parent) => {
		const f = makeFrog(scene, mats, { tag: 0, perch: { x: 0, z: 0, top: 0, out: 0 }, perches: [], long, seed: 12 });
		f.root.parent = parent;
		return f;
	},
	turtle: (scene, mats, long, parent) => {
		const t = makeTurtle(scene, mats, { tag: 0, perch: { x: 0, z: 0, top: 0, out: 0 }, long, seed: 71 });
		t.root.parent = parent;
		return t;
	},
	cat: (scene, mats, long, parent) => {
		const c = makeCat(scene, mats, { tall: long, ground: { heightAt: () => 0, free: () => true }, join: joinParts, home: { x: 0, z: 0, face: 0, seat: 0 } });
		c.root.parent = parent;
		catPose(c.nodes, { time: 1, awake: num("awake", 1), walk: num("walk", 0), gait: num("gait", 0.6) });
		return c;
	},
	roach: (scene, mats, long, parent) => {
		// The cockroach from the master's list, `models/cockroach-proplathe.js`. It is built in true metres and
		// takes no size, so it is weighed and then scaled here: `?cm=4.5` has to mean 4.5 cm nose to tail for it
		// as plainly as it does for the animals the Villa builds itself.
		//
		// The weighing is done out of the raw vertices rather than with `boundsOf`, because this model hangs its
		// legs and antennae off turned nodes three deep and, before the first frame is drawn, the world boxes of
		// those come back short — measured at 2.6 cm for an animal that is really 5.5, so scaling off that made a
		// 4.5 cm cockroach come out 11 cm across.
		const root = buildRoachModel(scene);
		root.computeWorldMatrix(true);
		let min = new Vector3(1e9, 1e9, 1e9);
		let max = new Vector3(-1e9, -1e9, -1e9);
		for (const m of root.getChildMeshes(false)) {
			const positions = m.getVerticesData(VertexBuffer.PositionKind);
			if (!positions) continue;
			m.computeWorldMatrix(true);
			const world = m.getWorldMatrix();
			for (let i = 0; i < positions.length; i += 3) {
				const v = Vector3.TransformCoordinates(new Vector3(positions[i], positions[i + 1], positions[i + 2]), world);
				min = Vector3.Minimize(min, v);
				max = Vector3.Maximize(max, v);
			}
		}
		const depth = Math.max(1e-4, max.z - min.z);
		root.scaling.scaleInPlace(long / depth);
		root.parent = parent;
		return root;
	},
	raven: (scene, mats, long, parent) => {
		// The Villa's own bird, the one that calls from the ridge and drops coins. `buildBird` starts it switched
		// off, so it has to be woken here as the Museum wakes it.
		const bird = buildBird(scene, mats);
		bird.root.setEnabled(true);
		bird.root.scaling.scaleInPlace(long / 0.52);
		bird.root.parent = parent;
		return bird;
	},
	ravenstone: (scene, mats, long, parent) => {
		const stone = buildRavenStone(scene, mats, { long, tag: 0 });
		stone.root.parent = parent;
		return stone;
	},
	ravenfeathers: (scene, mats, long, parent) => {
		const bird = buildRavenFeathers(scene, mats, { long, tag: 0, rows: num("rows", 7) });
		bird.root.parent = parent;
		return bird;
	},
	ravenfable: (scene, mats, long, parent) => {
		// The bird Claude Fable 5.2 was asked for: realistic, slightly menacing, because the master said the raven
		// is the face of the Villa. Lofted wings and primaries rather than plates, and a throat pouch.
		const bird = buildRavenFable(scene, mats, { long, tag: 0 });
		bird.root.parent = parent;
		return bird;
	},
	rroachvilla_UNUSED: null,
	roachvilla: (scene, mats, long, parent) => {
		// The Villa's own cockroach, so the two can be looked at one after the other on the same plinth in the
		// same light. It walks on the visitor's ground and turns back at the edge of its own paving, so here it
		// gets paving that refuses nothing and a region wider than the bench, and one step to be put on its feet.
		const flat = { heightAt: () => 0, free: () => true };
		const r = makeCockroach(scene, mats, { x: 0, z: 0, seed: 7, region: { x0: -5, x1: 5, z0: -5, z1: 5 }, ground: flat, long, tag: 9 });
		scurry(r, 0, 0.016);
		r.root.parent = parent;
		return r;
	},
};

const WANT = (query.get("obj") || "gecko").toLowerCase();
const CM = num("cm", 15);
const HOUR = num("hour", 18.6);
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
const scene = new Scene(engine);
engine.enableSmoothFrameRate = true;

// The sky, the sun and the two fills, from the Villa's own files, so that what is seen here is the light the
// thing lives in and not a studio. The shadow map is small: there is one object on the plinth.
const day = skyAt(HOUR);
const sun = sunDirection(day.az, day.el);
const { sky: skyMat, dome } = buildSky(scene, sun);
skyMat.luminance = day.lum;
skyMat.rayleigh = day.rayl;
skyMat.turbidity = day.turb;
const { light, hemi, bounce, shadows } = buildLights(scene, sun, { mapSize: 1024 });
light.intensity = day.sun;
light.diffuse = new Color3(...day.sunD);
light.specular = new Color3(...day.sunS);
hemi.intensity = day.hemi;
hemi.diffuse = new Color3(...day.hemiD);
hemi.groundColor = new Color3(...day.hemiG);
bounce.intensity = day.bounce;
bounce.diffuse = new Color3(...day.bounceD);
for (const dialName of ["key"]) {
	const mul = num(dialName, 1);
	if (mul !== 1) {
		light.intensity *= mul;
		hemi.intensity *= mul;
		bounce.intensity *= mul;
	}
}

// The reflected sky, one cube, exactly as `src/main.js` makes it: without this every glossy surface on the
// bench reads a flat grey and the eyes of the animal stop being eyes. HALF FLOAT, for the reason written out
// at length by the cube beside it in `src/main.js` — the sixth word of this constructor is the texture TYPE,
// and `engine.TEXTUREFORMAT_FLOAT` is not a name this build answers to, so the cube used to be eight-bit and
// the sky in the mirror was clipped.
const envCube = new RenderTargetTexture("skyCube", { width: 256, height: 256 }, scene, true, true, Engine.TEXTURETYPE_HALF_FLOAT, true);
envCube.renderList = [dome];
const skyCamera = new ArcRotateCamera("skyCamera", 0, 1.2, 10, Vector3.Zero(), scene);
skyCamera.minZ = 1;
skyCamera.maxZ = 900;
envCube.activeCamera = skyCamera;
envCube.render();
envCube.refreshRate = 0;
scene.environmentTexture = envCube;
scene.environmentIntensity = num("env", 0.4);
new HDRFiltering(engine, { lodGenerationScale: 0.8, lodGenerationOffset: -0.5 }).prefilter(envCube).catch(() => {});

// ---- the eye --------------------------------------------------------------------------------
// Built early, because the post chain is built on it. Where it stands and what it looks at are settled further
// down, once there is something on the plinth to look at.
const START = { az: num("az", 0.55), el: num("el", -0.18), dist: num("dist", Math.max(0.28, CM / 100 * 2.6)) };
const camera = new ArcRotateCamera("eye", START.az, Math.PI / 2 - START.el, START.dist, new Vector3(0, 0.02, 0), scene);
camera.minZ = 0.01;
camera.maxZ = 900;
camera.lowerRadiusLimit = 0.03;
camera.upperRadiusLimit = 12;
camera.attachControl(canvas, true);
camera.wheelPrecision = 6;
// The eye of the picture. Babylon hands `activeCamera` to the first camera built, and the first one built here
// is the cube's own sky camera, ten metres off: leave this line out and the bench photographs from the middle
// of nowhere, which is exactly what it did.
scene.activeCamera = camera;

// Tone mapping, the Villa's own curve, through the same one post chain the Villa uses — and only that chain.
// A second chain laid on afterwards drops the tone mapping (see `NOTES.md`, session eighty-four, on why there is
// no ambient occlusion pass either), so there is one chain here too. The film grain, the glow and the vignette
// are off: the bench is for reading a surface, and grain is a lie told on purpose over the top of one.
const post = new BABYLON.DefaultRenderingPipeline("benchPost", true, scene, [camera]);
patchToneCurve(BABYLON, "villa", {});
post.imageProcessing.toneMappingEnabled = true;
post.imageProcessing.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
post.imageProcessing.exposure = num("exposure", 0.76);
post.imageProcessing.contrast = num("contrast", 1.1);
post.imageProcessing.vignetteEnabled = false;
post.grainEnabled = false;
post.glowEnabled = false;
scene.clearColor = new Color4(0.05, 0.06, 0.07, 1);

const mats = createMaterials(scene);

// ---- the plinth -----------------------------------------------------------------------------
// A grey block with a centimetre grid painted on it, so that "about the size of a hand" can be checked
// against the picture instead of argued about. One grid square is one centimetre; every tenth line is
// thicker and every fiftieth is the edge of a metre.
const GRID_PX = 1024;
const GRID_METRES = 1;
const gridTexture = new DynamicTexture("benchGrid", { width: GRID_PX, height: GRID_PX }, scene, true);
{
	// The grid is drawn straight into the texture's own 2d context and never touched again.
	const g = gridTexture.getContext();
	g.fillStyle = "#6d6a63";
	g.fillRect(0, 0, GRID_PX, GRID_PX);
	const px = GRID_PX / GRID_METRES;
	for (let cm = 0; cm <= GRID_METRES * 100; cm++) {
		const p = Math.round((cm / 100) * px) + 0.5;
		const major = cm % 10 === 0;
		g.strokeStyle = major ? "rgba(24,24,22,0.95)" : "rgba(40,40,36,0.5)";
		g.lineWidth = major ? 2 : 1;
		g.beginPath();
		g.moveTo(p, 0);
		g.lineTo(p, GRID_PX);
		g.moveTo(0, p);
		g.lineTo(GRID_PX, p);
		g.stroke();
	}
	g.fillStyle = "rgba(20,20,18,0.9)";
	g.font = `${Math.max(10, Math.round(px * 0.045))}px Georgia`;
	for (let cm = 10; cm < GRID_METRES * 100; cm += 10) g.fillText(`${cm}`, (cm / 100) * px + 4, GRID_PX - 8);
	gridTexture.update();
}

const benchTop = new PBRMaterial("benchTop", scene);
benchTop.albedoColor = new Color3(0.44, 0.43, 0.4);
benchTop.albedoTexture = gridTexture;
benchTop.roughness = 0.72;
benchTop.metallic = 0;
benchTop.environmentIntensity = 0.35;

const benchFloor = new PBRMaterial("benchFloor", scene);
benchFloor.albedoColor = new Color3(0.16, 0.16, 0.17);
benchFloor.roughness = 0.9;
benchFloor.environmentIntensity = 0.3;

const PLINTH = { x: 0.7, z: 0.7, y: 0.42 };
const plinth = box(scene, "plinth", {
	x: PLINTH.x, y: PLINTH.y, z: PLINTH.z, py: -PLINTH.y / 2, mat: benchTop,
});
plinth.receiveShadows = true;
const floor = plane(scene, "benchFloor", { width: 12, height: 12, py: -PLINTH.y, rx: Math.PI / 2, mat: benchFloor, bothSides: true });
floor.receiveShadows = true;

// ---- what stands on it ----------------------------------------------------------------------
const turn = new TransformNode("turntable", scene);
const things = [];

if (WANT !== "off" && OBJECTS[WANT]) {
	const holder = new TransformNode(`${WANT}OnBench`, scene);
	holder.parent = turn;
	const built = OBJECTS[WANT](scene, mats, CM / 100, holder);
	things.push({ name: WANT, root: holder, built });
	if (has("wall")) {
		// The Villa's own mounting: the animal is built lying flat and the mount turns its back out from the
		// face. `src/gecko.js` does the same with the wall's normal; here the face is the plaster behind.
		holder.rotation = Vector3.RotationFromAxis(new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0));
		plinth.setEnabled(false);
		const wall = plane(scene, "benchWall", {
			width: 2.2, height: 1.6, pz: -0.02, py: 0.5, mat: mats.plaster, bothSides: false,
		});
		wall.receiveShadows = true;
		things[0].root.position.z = 0.012;
		things[0].root.position.y = 0.1;
	}
} else if (WANT !== "off" && WANT !== "none") {
	console.warn(`No bench object called "${WANT}". The list is: ${Object.keys(OBJECTS).join(", ")}.`);
}

/** Bounds of a node and everything under it, in world metres. */
function boundsOf(node) {
	const min = new Vector3(Infinity, Infinity, Infinity);
	const max = new Vector3(-Infinity, -Infinity, -Infinity);
	let meshes = 0;
	let triangles = 0;
	for (const m of node.getChildMeshes(false)) {
		if (!m.geometry) continue;
		meshes++;
		const indices = m.getIndices();
		triangles += indices ? indices.length / 3 : m.getTotalVertices() / 3;
		m.refreshBoundingInfo();
		const b = m.getBoundingInfo().boundingBox;
		for (const p of [b.minimumWorld, b.maximumWorld]) {
			min.minimizeInPlaceFromFloats(p.x, p.y, p.z);
			max.maximizeInPlaceFromFloats(p.x, p.y, p.z);
		}
	}
	return { min, max, meshes, triangles };
}

/**
 * A model from `models/`, stood next to the bench object at the same real size. The point is comparison: the
 * same light, the same plinth, the same ruler underneath, so the question "is a downloaded animal better than
 * the one we build?" can be answered by looking and not by hoping.
 */
async function addModel(path) {
	const cut = path.lastIndexOf("/");
	const folder = cut < 0 ? "" : path.slice(0, cut + 1);
	const file = cut < 0 ? path : path.slice(cut + 1);
	const container = await BABYLON.SceneLoader.LoadAssetContainerAsync(folder, file, scene);
	const root = new TransformNode("modelRoot", scene);
	root.parent = turn;
	for (const m of container.meshes) {
		m.parent = root;
		m.receiveShadows = true;
		m.castShadow = true;
	}
	container.materials.forEach((m) => {
		if (m.environmentIntensity !== undefined) m.environmentIntensity = 0.4;
	});
	container.addAllToScene();
	let b = boundsOf(root);
	const size = b.max.subtract(b.min);
	const longest = Math.max(size.x, size.z, 0.0001);
	const scale = CM / 100 / longest;
	root.scaling.scaleInPlace(scale);
	// One draw, so the world matrices are real before the thing is measured and moved: a node whose scale has
	// just been changed has not told its children, and measuring before this reads the model at its raw size
	// and parks it two hundred units off the plinth.
	scene.render();
	b = boundsOf(root);
	root.position.x += -((b.min.x + b.max.x) / 2) + (things.length ? CM / 100 * 0.9 : 0);
	root.position.y += -b.min.y + 0.002;
	root.position.z += -((b.min.z + b.max.z) / 2);
	things.push({ name: file, root, model: true });
	return b;
}

const MODEL = query.get("model") || query.get("models") || "";
if (MODEL) {
	try {
		await addModel(MODEL.replace(/^\//, ""));
	} catch (error) {
		console.warn(`the model "${MODEL}" did not come: ${error && error.message ? error.message : error}`);
	}
}

for (const t of things) for (const m of t.root.getChildMeshes(false)) { m.castShadow = true; shadows.addShadowCaster(m); }

// `?only=Tail` hides everything on the plinth whose name does not say that: the way to find out which part of
// an animal a hole in the picture belongs to, without pulling the file apart.
if (query.has("only")) {
	const keep = String(query.get("only") || "");
	for (const m of scene.meshes) {
		if (m.name === "plinth" || m.name === "benchFloor" || m.name === "benchWall" || m.name === "skyDome") continue;
		if (!m.name.includes(keep)) m.setEnabled(false);
	}
}

// A reading lamp, because that is how a gecko is found: the animal is the colour of the wall and the eyes are
// not. Placed up and to the left, where a wall lamp over a terrace would be.
let lamp = null;
if (has("lamp") || day.night > 0.5) {
	lamp = new BABYLON.PointLight("benchLamp", new Vector3(-0.45, 0.6, 0.45), scene);
	lamp.diffuse = new Color3(1, 0.72, 0.42);
	lamp.intensity = num("lamp", 1.2);
	lamp.range = 4;
}

// ---- putting the eye where the thing is -----------------------------------------------------
/** Put the eye back where the address bar asked for, centred on what is on the plinth. */
function frame() {
	// The world matrices have not been worked out yet the first time this runs — nothing has been drawn — so do
	// it by hand, or the bounds come back as whatever the meshes carried before they were placed and the eye
	// frames a goose egg.
	for (const m of scene.meshes) m.computeWorldMatrix(true);
	const b = things.length ? boundsOf(things[0].root) : null;
	const target = b
		? new Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2)
		: new Vector3(0, 0.02, 0);
	const span = b ? Math.max(...b.max.subtract(b.min).asArray()) : 0.2;
	camera.setTarget(target);
	// An address-bar distance is taken literally; without one the thing is framed at about twice its own size.
	camera.radius = query.has("dist") ? START.dist : Math.max(0.06, span * 1.9);
	camera.alpha = START.az;
	camera.beta = Math.PI / 2 - START.el;
}
frame();

// ---- the keys -------------------------------------------------------------------------------
let spinning = num("spin", 14);
let wire = has("wire");
let gridOn = num("grid", 1) > 0;
let nightNow = HOUR >= 19.2 || HOUR < 5.6;
plinth.setEnabled(gridOn && !has("wall"));

function setWire(on) {
	wire = on;
	// `wireframe` belongs to the mesh and not to the material: setting it on the material looked harmless and
	// did nothing at all, which is how one wastes an afternoon believing a wireframe.
	for (const m of scene.meshes) m.wireframe = on;
}
setWire(wire);

window.addEventListener("keydown", (ev) => {
	const k = ev.key.toLowerCase();
	if (k === "w") setWire(!wire);
	else if (k === "g") {
		gridOn = !gridOn;
		plinth.setEnabled(gridOn && !has("wall"));
	} else if (k === " ") spinning = spinning ? 0 : 14;
	else if (k === "r") frame();
	else if (k === "n") setHour(nightNow ? 15 : 21.5);
});

/** Move the whole bench to another hour: the sun, the sky, the lamp and the tone all come with it. */
function setHour(hour) {
	const s = skyAt(hour);
	nightNow = hour >= 19.2 || hour < 5.6;
	const dir = sunDirection(s.az, s.el);
	light.direction = dir.scale(-1);
	light.intensity = s.sun * num("key", 1);
	light.diffuse = new Color3(...s.sunD);
	hemi.intensity = s.hemi * num("key", 1);
	hemi.diffuse = new Color3(...s.hemiD);
	hemi.groundColor = new Color3(...s.hemiG);
	bounce.intensity = s.bounce * num("key", 1);
	skyMat.luminance = s.lum;
	skyMat.rayleigh = s.rayl;
	skyMat.turbidity = s.turb;
	skyMat.sunPosition = dir.scale(skyMat.distance);
	if (lamp) lamp.intensity = (nightNow ? num("lamp", 1.2) : num("lamp", 0.25));
	nameLine.textContent = `${WANT} · ${CM} cm · ${hour.toFixed(1)} h`;
}
setHour(HOUR);

// ---- what the picture says about itself -----------------------------------------------------
function report() {
	const lines = things.map((t) => {
		const b = boundsOf(t.root);
		const s = b.max.subtract(b.min);
		return `${t.name}: ${b.meshes} meshes, ${b.triangles} triangles, ${Math.round(s.x * 100)} × ${Math.round(s.y * 100)} × ${Math.round(s.z * 100)} cm`;
	});
	if (!lines.length) lines.push("nothing on the plinth");
	return lines.join("   ·   ");
}
reportLine.textContent = report();
window.__bench = {
	engine, scene, camera, mats, things, report, frame, setHour, setWire,
	get bounds() {
		return things.length ? boundsOf(things[0].root) : null;
	},
};
// Under this name too, so the tools in `tools/` that read the Villa can read the bench.
window.__villa = { engine, scene, camera, mats, sun: light, hemi, bounce, pipeline: null, walk: null, bench: true };
console.log(`bench: objects [${Object.keys(OBJECTS).join(", ")}], showing "${WANT}"${MODEL ? ` plus ${MODEL}` : ""}`);

engine.runRenderLoop(() => {
	const delta = engine.getDeltaTime() / 1000;
	if (spinning) turn.rotation.y += (spinning * Math.PI / 180) * delta;
	scene.render();
});
window.addEventListener("resize", () => engine.resize());
window.addEventListener("error", (ev) => reportFailure(ev.error || ev.message));
reportFailure.done = true;
