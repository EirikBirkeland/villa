import { LIGHT_SLOTS } from "./materials.js";
// The dawn visitor: a monk on his alms round walks up the path past the house at first light, and is gone by breakfast.
//
// The edict's last item: "visitors at dawn: a monk on his alms round passing the gate, or a vendor's cart on the road outside
// the wall". A cart outside the wall has nowhere to be — the boundary is a two-metre hedge with no road behind it — so this is
// the monk, walking the south path from the gate towards the house and out of sight again.
//
// He is built to be read at TEN to FIFTEEN metres, in the half light, from the villa's side: a saffron robe that is one shape,
// a shaved head, the folded shoulder cloth, and a bowl at his waist. No face, no hands, no feet in detail, because at that
// distance nobody has ever seen a monk's face and the outline is the whole of him. `?monk=0` leaves him out.

const { MeshBuilder, PBRMaterial, Color3, TransformNode } = BABYLON;

/** The window he walks in, in villa hours, and the stretch of path he walks. */
const DAWN_FROM = 5.5;
const DAWN_TO = 6.9;
const PATH_FROM = 17.6; // by the house, where he comes round the corner
const PATH_TO = 26.6; // and on off the paving and into the boundary hedge, which closes over him

export function buildVisitor(scene, mats, { ground }) {
	const robe = new PBRMaterial("monkRobe", scene);
	robe.albedoColor = new Color3(0.42, 0.15, 0.03);
	robe.roughness = 0.75;
	robe.metallic = 0;
	robe.environmentIntensity = 0.5;
	const cloth = new PBRMaterial("monkCloth", scene);
	cloth.albedoColor = new Color3(0.34, 0.11, 0.02);
	cloth.roughness = 0.8;
	cloth.metallic = 0;
	cloth.environmentIntensity = 0.5;
	const skin = new PBRMaterial("monkSkin", scene);
	skin.albedoColor = new Color3(0.2, 0.12, 0.07);
	skin.roughness = 0.6;
	skin.metallic = 0;
	skin.environmentIntensity = 0.4;
	const bowlMat = new PBRMaterial("monkBowl", scene);
	bowlMat.albedoColor = new Color3(0.12, 0.1, 0.08);
	bowlMat.roughness = 0.4;
	bowlMat.metallic = 0.4;

	const root = new TransformNode("dawnMonk", scene);
	// Robe: a cone from the shoulders to the ankles. One shape, which is what a robe is at fifteen metres.
	const body = MeshBuilder.CreateCylinder("monkRobe", { diameterTop: 0.34, diameterBottom: 0.62, height: 1.22, tessellation: 12 }, scene);
	body.position.y = 0.61;
	body.material = robe;
	body.parent = root;
	// The shoulder cloth folded across him, a little wider than the robe at the top.
	const shoulder = MeshBuilder.CreateCylinder("monkShoulder", { diameterTop: 0.2, diameterBottom: 0.44, height: 0.26, tessellation: 12 }, scene);
	shoulder.position.y = 1.3;
	shoulder.material = cloth;
	shoulder.parent = root;
	// The head: shaved, so a plain ball, and a neck to keep it off the shoulders.
	const head = MeshBuilder.CreateSphere("monkHead", { diameterX: 0.19, diameterY: 0.22, diameterZ: 0.2, segments: 10 }, scene);
	head.position.y = 1.53;
	head.material = skin;
	head.parent = root;
	const neck = MeshBuilder.CreateCylinder("monkNeck", { diameter: 0.08, height: 0.06, tessellation: 6 }, scene);
	neck.position.y = 1.42;
	neck.material = skin;
	neck.parent = root;
	// The alms bowl, carried in front at the waist where a monk holds it.
	const bowl = MeshBuilder.CreateCylinder("monkBowl", { diameterTop: 0.26, diameterBottom: 0.18, height: 0.12, tessellation: 12 }, scene);
	bowl.position.set(0, 0.92, 0.24);
	bowl.material = bowlMat;
	// At dawn there are few lamps on him, but the cap is the same rule for every surface in the Villa and he is a surface:
	// without this the four nearest lamps would light him while the hedge behind him took eight.
	for (const mat of [robe, cloth, skin, bowlMat]) mat.maxSimultaneousLights = LIGHT_SLOTS;
	bowl.parent = root;
	for (const mesh of root.getChildMeshes(false)) {
		mesh.receiveShadows = true;
		mesh.isPickable = false;
	}
	root.setEnabled(false);

	let shown = 0; // 0 to 1, so he can settle in and out of being there rather than popping
	return {
		root,
		/** Where he is this frame, for a tool to look at: his hour's place on the path, and whether he is out. */
		state: { out: false, hour: 0, z: PATH_FROM, walk: 0 },
		animate(hour, delta) {
			const window = DAWN_TO - DAWN_FROM;
			const here = hour >= DAWN_FROM && hour <= DAWN_TO;
			const t = here ? (hour - DAWN_FROM) / window : 0;
			// A still frame has no delta, so there he simply stands where the hour puts him; without this the monk was
			// invisible in every `?still=1` picture, which is every picture taken of him.
			if (delta > 0) shown += Math.max(-delta * 2, Math.min(delta * 2, (here ? 1 : 0) - shown));
			else shown = here ? 1 : 0;
			const live = shown > 0.02;
			root.setEnabled(live);
			this.state.out = live;
			this.state.hour = hour;
			if (!live) return;
			// He walks the whole way across the window and is into the hedge as it ends, so the path is empty again by the time
			// the sun is up. Both ends of that are measured: the paving stops at z 21.5 and the boundary hedge stands at z 26,
			// so the first version of this path, which ended at 21.2, had him fade away on open lawn four metres short of the
			// cover he was supposed to disappear into.
			const z = PATH_FROM + (PATH_TO - PATH_FROM) * t;
			const y = (ground ? ground.heightAt(0, z) : 0.12);
			// A slow walk: a rise and fall of a couple of centimetres and a lean with each step.
			const step = hour * 24 * 6;
			root.position.set(0, y + Math.abs(Math.sin(step)) * 0.02, z);
			root.rotation.y = 0; // facing south, away down the path and out to the hedge
			root.rotation.z = Math.sin(step) * 0.02;
			body.rotation.x = Math.sin(step) * 0.02;
			this.state.z = +z.toFixed(2);
			this.state.walk = +Math.abs(Math.sin(step)).toFixed(2);
		},
	};
}
