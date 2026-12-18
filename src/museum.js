// The natural history collection beneath Baan Kaew. The animals share
// their builders with the garden. Only the room and its lighting are local.
import { galleryKit, decorate } from "./gallery.js";
import { galleryTank } from "./gallery-aquarium.js";
import { galleryRoof } from "./gallery-roof.js";
import { backdrop } from "./gallery-art.js";
import { displays } from "./gallery-cases.js";
import { undergrowth } from "./gallery-habitat.js";
import { box, cylinder, revolve } from "./mesh.js";
import { catBed } from "./gallery-cat.js";
import { butterflies, roachHabitat } from "./gallery-insects.js";
import { makeCockroach, makeFrog, makeTurtle, scurry, croak, bask, joinParts } from "./creatures.js";
import { makeCat, catAbout } from "./cat.js";
import { buildKoi } from "./koi.js";
import { buildShark } from "./shark.js";
import { buildDuck } from "./duck.js";
import { buildGeckos } from "./gecko.js";
import { buildBird } from "./raven.js";
import { buildFireflies } from "./fireflies.js";
import { mergeStatic } from "./merge.js";

const { Vector3, HemisphericLight, PointLight, SpotLight } = BABYLON;

/**
 * The hall's own plan, in the Villa's metres. `x1 - x0` is the width and `z1 - z0` the length: the long
 * way runs north-south under the east lawn, and you arrive at the south (`z1`) end looking north.
 * `floorY` is where the tiles are and `high` is the clear height under the ceiling slab.
 */
export const HALL = { x0: 11.5, x1: 22.5, z0: -17.5, z1: 4.5, floorY: -6.3, high: 4.3 };

/** Where the key puts you, and which way you are facing: dead on the plaque, up the length of the hall. */
export const ARRIVAL = { x: 17, z: 3.1, yaw: Math.PI, pitch: 0.02 };

const EYE = 1.6; // soles to eye — the same measure the walk uses upstairs

/** A place inside the hall, and `at` metres away from its walls. */
function within(x, z, at = 0) {
	return x > HALL.x0 + at && x < HALL.x1 - at && z > HALL.z0 + at && z < HALL.z1 - at;
}

/**
 * Builds the Museum and hands back what `main.js` needs: the key's `enter`/`leave`, a ground for the
 * visitor's own feet while they are down here, and `animate`.
 *
 * `camera` and `walk` are handed in because teleporting is the one thing this file does to the visitor: it
 * sets the sight down in the hall and puts them back where they were, and it asks the walk to let go of
 * the garden's floor while they are gone.
 */
export function buildMuseum(scene, mats, { camera, walk = null, sound = null, birdBuilder } = {}) {
	// Capture the gallery meshes for lighting and visibility.
	const before = new Set(scene.meshes);

	const blocks = []; // rectangles a visitor may not walk through: tanks, cases, the cage
	const F = HALL.floorY;
	const kit = galleryKit(scene, HALL);
	const block = (x0,x1,z0,z1) => {
		blocks.push([x0,x1,z0,z1]);
		kit.shadow((x0+x1)/2,0.005,(z0+z1)/2,(x1-x0+0.18)*1.42,(z1-z0+0.18)*1.42);
	};
	decorate(kit);
	blocks.push([15.82,18.18,4.015,4.5]);
	for (const side of [-1,1]) {
		for (const z of [1.4, -3.6, -8.6, -13.6]) {
			blocks.push([17+side*5.33-0.17,17+side*5.33+0.17,z-0.31,z+0.31]);
			box(scene, "museumPilaster", {
				x: 0.34, y: 3.14, z: 0.62, px: 17+side*5.33, py:F+1.57, pz:z, mat:kit.teak,
			});
		}
	}
	galleryRoof(scene, mats, HALL);

	// Keep one of the twelve material light slots free for the torch.
	const wash = new HemisphericLight("museumWash", new Vector3(0, 1, 0), scene);
	wash.intensity = 1.41;
	wash.diffuse.set(0.82, 0.93, 1);
	wash.groundColor.set(0.48, 0.36, 0.25);
	wash.specular.setAll(0.03);
	// Aim the warm beams from the aisle into the cases. The two tanks
	// light the stone in front of the glass in cooler colours.
	// Put the bird and duck beams first for materials with fewer light slots.
	const lanterns = [
		[19.22,-10.26,20.55,-11.22,105],
		[14.02,1.03,12.48,2.08,46], [19.9,1.08,20.65,2.38,65],
		[13.9,-4.15,12.38,-4.94,88], [20,-4.03,21.57,-4.94,170],
		[13.62,-7.78,12.25,-8.16,42],
		[13.86,-13.06,12.47,-13.82,26], [20.22,-6.9,22.4,-6.88,32],
	];
	const lamps = lanterns.map(([x,z,u,v,power],i) => {
		const position = new Vector3(x,F+3.1,z);
		const aim = new Vector3(u,F+1.12,v).subtract(position).normalize();
		const lamp = new SpotLight("museumBeam"+i,position,aim,1.94,2.4,scene);
		lamp.innerAngle = 0.63;
		lamp.intensity = power;
		lamp.range = 6.5;
		lamp.diffuse.set(1,0.846,0.674);
		lamp.specular.set(0.35,0.31,0.255);
		lamp.radius = 0.135;
		const head = kit.round(kit.black,x,3.10,z,0.119,0.196);
		const lens = kit.round(kit.opal,x,3.10,z,0.082,0.013);
		head.rotationQuaternion = BABYLON.Quaternion.FromUnitVectorsToRef(Vector3.Up(),aim,BABYLON.Quaternion.Identity());
		lens.rotationQuaternion = head.rotationQuaternion;
		lens.position.addInPlace(aim.scale(0.1));
		kit.round(kit.rim,x,3.52,z,0.019,0.8);
		return lamp;
	});
	for(const [z,strength] of [[-6.74,30],[-15.42,33]]) {
		const light = new PointLight("museumAquarium"+z,new Vector3(17,F+2.88,z),scene);
		light.intensity = strength;
		light.range = 7.3;
		light.diffuse.set(0.46,0.91,1);
		light.specular.set(0.19,0.31,0.32);
		light.radius = 0.31;
		lamps.push(light);
	}
	const own = new Set([wash, ...lamps]);
	const hallDial = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
	if (hallDial.has("hall")) {
		const asked = Number(hallDial.get("hall"));
		if (Number.isFinite(asked)) for (const light of own) light.intensity *= asked;
	}

	const { card, cabinet, bench, mount, basin } = displays(kit,block);
	const { bank, border, urn } = undergrowth(kit,mats);
	const tankOf = options => galleryTank(scene, mats, F, block, options);
	const beasts = [];
	const { slab, rim, gold, oak, pane } = kit;

	card("The Museum","A living collection from the villa gardens",11.65,1.68,3.57,-Math.PI/2,0.03,1.09);

	{
		const at = { x: 12.55, z: 2.3 };
		const c = cabinet({ x: at.x, z: at.z, wide: 1.5, deep: 1.0, base: 0.95, top: 1.8, deckMat: mats.soil });
		roachHabitat(kit, mats, at.x, c.deckY, at.z);
		const floorY = c.deckY;
		const roach = makeCockroach(scene, mats, {
			x: at.x, z: at.z, seed: 91, tag: 9, long: 0.14,
			region: { x0: at.x - 0.08, x1: at.x + 0.258, z0: at.z - 0.39, z1: at.z + 0.39 },
			ground: { heightAt: () => floorY, free: () => true },
		});
		c.label("Cockroach","Three hunt for scraps by the pool.");
		beasts.push((time, delta) => scurry(roach, time, delta));
	}

	{
		const at = { x: 20.6, z: 2.3 };
		const waterY = F + 1.0; // the waterline, a hand's width below the lip of the bowl
		basin(at);
		cylinder(scene, "museumBasin", {
			diameter: 1.0, height: 0.3, tessellation: 28, px: at.x, py: F + 0.93, pz: at.z, mat: pane,
		});
		cylinder(scene, "museumBasinWater", {
			diameter: 0.9, height: 0.2, tessellation: 28, px: at.x, py: waterY - 0.1, pz: at.z, mat: mats.museWater, tile: 0.4,
		});
		cylinder(scene, "museumBasinFloor", {
			diameter: 0.98, height: 0.06, tessellation: 28, px: at.x, py: F + 0.81, pz: at.z, mat: mats.museSlate, tile: 0.5,
		});
		revolve(scene, "museumBasinBrass", {
			profile: [[0.5, 0], [0.55, 0.015], [0.55, 0.075], [0.5, 0.06], [0.5, 0]],
			sides: 28, px: at.x, py: F + 1.03, pz: at.z, mat: gold, tile: 0.5,
		});
		const duck = buildDuck(scene, mats, {
			x0: at.x - 0.36, x1: at.x + 0.36, z0: at.z - 0.36, z1: at.z + 0.36, waterY,
		}, { x: at.x, z: at.z, seed: 23 });
		block(at.x - 0.55, at.x + 0.55, at.z - 0.55, at.z + 0.55);
		beasts.push((time) => duck.animate(time));
	}

	butterflies(kit, mats, mount);

	{
		const frame = mount(1,-6.82,1.4,1.05,backdrop(scene,"wall"));
		const geckos = buildGeckos(scene, mats, {
			spots: [
				{ x: frame.face - 0.0006, y: F + 1.64, z: -7.085, face: [-1,0,0], seed: 71, cm: 17, range: 0.145 },
				{ x: frame.face - 0.0006, y: F + 1.44, z: -6.555, face: [-1,0,0], seed: 83, cm: 16.5, range: 0.145 },
			],
		});
		geckos.night(true);
		frame.label("House geckos","Four hunt on the villa walls after dark.");
		beasts.push((time, delta) => geckos.animate(time, delta));
	}

	{
		const t = tankOf({ reef: true, x0: 14.6, x1: 19.4, z0: -8.6, z1: -5.2, base: 0.24, waterBottom: 0.06 });
		// The visitor is outside the glass, so the shark just cruises.
		const shark = buildShark(scene, mats, { ...t.plan, visitor: () => null }, { seed: 29 });
		card("Blacktip reef shark","Look for the pale band below the black tip.",17,0.17,-5.042,Math.PI,0.67,0.87);
		beasts.push((time, delta) => {
			shark.animate(time, delta);
			t.animate(time, delta, shark.shark);
		});
	}

	// Both ledges have a flat area level with the animal's toes.
	const wetland = backdrop(scene,"wetland");
	for (const kind of ["frog", "turtle"]) {
		const x = kind === "frog" ? 12.5 : 21.5;
		const z = -4.9;
		const c = cabinet({ x,z,wide:1.5,deep:1.05,base:1.05,top:1.91,deckMat:mats.soil,scenery:wetland });
		const perch = bank(x,c.deckY,z,kind);
		if (kind === "frog") {
			const frog = makeFrog(scene, mats, {
				tag: 9, perch, perches: [perch], long: 0.13, seed: 31,
				pond: null, bold: true, sound, isNight: () => true,
			});
			c.label("Pond frog","Watch the throat swell just before a call.");
			beasts.push((time, delta) => croak(frog, time, delta));
		} else {
			const turtle = makeTurtle(scene, mats, { tag: 10, perch, long: 0.2, seed: 71 });
			turtle.root.name = "museumTurtle";
			c.label("Box turtle","Two bask on the warm stones by the pond.");
			beasts.push((time, delta) => bask(turtle, time, delta));
		}
	}

	{
		const at = { x: 12.5, z: -8.2 };
		const c = cabinet({ x: at.x, z: at.z, wide: 1.5, deep: 1.1, base: 0.95, top: 1.8, deckMat: mats.museLinen });
		const cushion = catBed(kit, mats, at.x, c.deckY, at.z);
		const cat = makeCat(scene, mats, {
			tall: 0.34,
			ground: { heightAt: () => cushion, free: () => true },
			join: joinParts,
			visitor: null,
			home: { x: at.x, z: at.z, face: Math.PI / 2, seat: 0 },
		});
		cat.root.name = "museumCat";
		c.label("The cat","At home in the shade of the sala.");
		beasts.push((time, delta) => catAbout(cat, time, delta));
	}

	{
		const at = { x: 20.5, z: -11.2 };
		const floorAt = F + 0.55;
		const aviary = cabinet({x:at.x,z:at.z,wide:1.51,deep:1.71,base:0.5,top:2.59,deckMat:mats.soil,scenery:backdrop(scene,"ridge")});
		border(at.x+0.46,floorAt,at.z,1.18,0.85);
		cylinder(scene,"museumCagePerch",{
			diameter:0.046,height:1.45,tessellation:18,px:at.x,py:floorAt+0.977,pz:at.z,rx:Math.PI/2,mat:oak,tile:0.64,
		});
		for(const end of [-1,1]) {
			const z = at.z + end*0.666;
			slab(oak,at.x,1.041,z,0.064,0.985,0.063);
			slab(rim,at.x,1.484,z,0.084,0.074,0.084);
		}
		const bird = buildBird(scene, mats, birdBuilder);
		bird.root.setEnabled(true);
		bird.root.position.set(at.x, floorAt + 1.0, at.z);
		// Three-quarters on, not broadside to the visitor's nose. Squared up to the sightline the bill points
		// straight out of the face and reads as a dark diamond glued to it, the body flattens to an egg, and the
		// tail is hidden behind it (`pictures/tmp-raven-perch-c.png`). Turned aside half a radian the visitor sees
		// the bill in profile, the length of the body and the tail beyond it — and the head still swivels to look
		// at them, which is the whole pleasure of a caged bird.
		bird.root.rotation.y = -Math.PI / 2 + 0.55;
		aviary.label("Raven","It calls from the ridge and drops coins.");
		beasts.push((time) => {
			// A caged bird is not idle: it looks round, and it cocks its tail. Nothing else — it has no
			// room to fly and the Villa does not pretend otherwise.
			if (bird.pose) bird.pose(time);
			bird.head.rotation.y = Math.sin(time * 0.41) * 0.55;
			bird.head.rotation.x = 0.05 + Math.sin(time * 0.87 + 1.2) * 0.08;
			bird.tail.rotation.x = Math.sin(time * 0.63) * 0.14;
			bird.body.rotation.z = Math.sin(time * 0.37) * 0.03;
		});
	}

	{
		const at = { x: 12.5, z: -13.4 };
		const c = cabinet({ x: at.x, z: at.z, wide: 1.1, deep: 0.9, base: 0.85, top: 1.95, dark: true, deckMat: mats.soil });
		// Dark lining keeps the glow visible under the gallery lights.
		box(scene, "museumFireflyLiningBack", {
			x: 0.05, y: 1.06, z: 1.04, px: at.x - 0.42, py: (c.deckY + F + 1.9) / 2, pz: at.z, mat: mats.museNight,
		});
		box(scene, "museumFireflyLiningTop", {
			x: 0.86, y: 0.04, z: 1.04, px: at.x, py: F + 1.91, pz: at.z, mat: mats.museNight,
		});
		// The moss on the deck: the pair are told the ground is there, and they drop onto it
		// and go dark between flights like they do over the lawn.
		box(scene, "museumFireflyMoss", {
			x: 0.84, y: 0.06, z: 1.02, px: at.x, py: c.deckY + 0.03, pz: at.z, mat: mats.soil, tile: 0.35,
		});
		const flies = buildFireflies(scene, mats, { heightAt: () => c.deckY + 0.06, free: () => true }, {
			// `hover` is measured off the moss, and the pair bob about 0.4 m above and below the number, with a
			// quarter-metre of random lift on top, and they land on the moss between flights. The numbers are set so
			// that neither the bob nor the lift can push one through the brass cap: the glass ends at F + 1.95 and
			// the highest either of them reaches is about F + 1.9. Where they dip below the moss on the way down the
			// moss hides them, which is what a landing looks like from outside a case.
			spots: [
				{ x: at.x - 0.12, z: at.z - 0.18, roam: 0.2, hover: 0.22, seed: 11, bold: 1.0, period: 1.9 },
				{ x: at.x + 0.12, z: at.z + 0.2, roam: 0.18, hover: 0.3, seed: 23, bold: 0.9, period: 2.4 },
			],
		});
		flies.night(true);
		border(at.x-0.26,c.deckY+0.06,at.z,0.94,0.29);
		c.label("Fireflies","Two lights pulse in the long grass.");
		beasts.push((time, delta) => flies.animate(time, delta));
	}

	{
		const tanks = [
			{ at: 14.1, specs: [{ long: 0.52, mat: "koiKohaku", speed: 0.13, bold: 1.0, seed: 11 }], title: "Kohaku", note: "the biggest of the pond's four" },
			{ at: 17.0, specs: [
				{ long: 0.44, mat: "koiLacery", speed: 0.15, bold: 0.8, seed: 23 },
				{ long: 0.4, mat: "koiGold", speed: 0.17, bold: 0.7, seed: 37 },
			], title: "Lacery and Gold", note: "they come to the bank when you stand at it" },
			{ at: 19.9, specs: [{ long: 0.34, mat: "koiPearl", speed: 0.2, bold: 0.2, seed: 51 }], title: "Pearl", note: "the small one, and the shy one" },
		];
		for (const t of tanks) {
				const basin = tankOf({
				x0: t.at - 1.0, x1: t.at + 1.0, z0: -16.6, z1: -15.5,
				base: 0.34, waterBottom: 0.06,
			});
			const school = buildKoi(scene, mats, {
				tank: true,
				plan: basin.plan,
				middle: { x: t.at, z: -16.05 },
				waterY: basin.plan.waterY,
				splash: null,
				visitor: () => camera.position,
			}, { specs: t.specs });
			card(t.title,t.note,t.at,0.227,-15.347,Math.PI,0.65,0.7);
			beasts.push((time, delta) => {
				school.animate(time, delta);
				basin.animate(time, delta);
			});
		}
	}

	bench(15.31,-2.55);
	bench(18.78,-10.85);
	for(const x of [12.65,21.35]) {
		urn(x,-15.76,1.42);
		block(x-0.23,x+0.23,-16,-15.52);
	}
	for (const x of [15.15,18.85]) {
		urn(x,3.77,1.06);
		block(x-0.21,x+0.21,3.55,3.99);
	}

	let made = scene.meshes.filter((m) => !before.has(m));
	for (const m of made) {
		// The glass and the water are already named for what they are; the animals are not, so the prefix
		// goes on everything and a console that says `koi1Flank` is not left wondering whether it is
		// looking at the pond or at the museum.
		if (!/^museum/.test(m.name)) m.name = `museum${m.name.charAt(0).toUpperCase()}${m.name.slice(1)}`;
		m.applyFog = false; // the garden's haze is outdoors; this room's air is still
		m.castShadow = false; // nothing above shines down, so nothing here may throw a shadow up there
	}
	// Merge static furniture only. The animated animals have parent nodes.
	if (Number(hallDial.get("fold") ?? 1) > 0) {
		const fold = mergeStatic(scene, made, { name: "museumFolded", cell: 8, skip: /^museum(WallWest|WallEast|Floor|Pilaster)$/ });
		made = fold.made;
	}

	// Keep the gallery lights separate from the garden.
	for (const lamp of scene.lights) {
		if (own.has(lamp)) continue;
		if (lamp.includedOnlyMeshes && lamp.includedOnlyMeshes.length) continue;
		lamp.excludedMeshes = [...(lamp.excludedMeshes || []), ...made];
	}
	for (const lamp of [wash, ...lamps]) lamp.includedOnlyMeshes = made;

	// ---- the key -------------------------------------------------------------
	// Where the visitor was before they came down, so the same key that brought them can put them back.
	let inside = false;
	let was = null;
	// Hide the hall upstairs, retaining enabled meshes for ray picks.
	const shown = made.filter((m) => m.isVisible);
	let visibleNow = true;
	const syncVisible = (want) => {
		if (want === visibleNow) return;
		visibleNow = want;
		for (const m of shown) m.isVisible = want;
	};
	syncVisible(false);
	scene.onBeforeRenderObservable.add(() => {
		syncVisible(inside || (camera ? camera.position.y < -1.5 : false));
	});

	const comeDown = () => {
		was = { p: camera.position.clone(), r: camera.rotation.clone(), flying: walk ? walk.flying() : false };
		if (walk && walk.flying()) walk.fly(false);
		camera.position.set(ARRIVAL.x, F + EYE, ARRIVAL.z);
		camera.rotation.set(ARRIVAL.pitch, ARRIVAL.yaw, 0);
		// Set the floor first so the walk starts on the tiles immediately.
		inside = true;
		if (walk) walk.settle();
		syncVisible(true);
	};
	const goUp = ({ restore = true } = {}) => {
		if (restore && was) {
			camera.position.copyFrom(was.p);
			camera.rotation.copyFrom(was.r);
		}
		inside = false;
		if (walk && restore && was) {
			if (walk.flying() !== was.flying) walk.fly(was.flying);
			if (!was.flying) walk.settle();
		} else if (walk) walk.settle();
		syncVisible(camera ? camera.position.y < -1.5 : false);
	};

	return {
		meshes: made,
		lamps: [wash, ...lamps],
		blocks,
		hall: HALL,
		inside: () => inside,
		contains: ({ x, y, z }) => within(x, z) && y > F && y < F + HALL.high,
		toggle: () => (inside ? goUp() : comeDown()),
		leave: goUp,
		/** A ground for the visitor's feet down here: the tiles everywhere, and no tanks. */
		ground: {
			heightAt: () => F,
			free: (x, z) => {
				if (!within(x, z, 0.25)) return false;
				for (const [x0, x1, z0, z1] of blocks) {
					if (x > x0 - 0.2 && x < x1 + 0.2 && z > z0 - 0.2 && z < z1 + 0.2) return false;
				}
				return true;
			},
			// The way out of a rectangle this room refuses, and the reason is the same as `nearestFree` in
			// src/ground.js: the walk asks for one step at a time, so a visitor standing inside a tank or a case finds
			// every step's destination inside it too and can never walk toward its edge. The room keeps a visitor in
			// (see `animate` below), so the search stops at the hall's own walls rather than reaching for the garden.
			// It asks `this.free` rather than copying the rules, so the two can never disagree about what is standable.
			nearestFree: function (x, z) {
				if (this.free(x, z)) return { x, z, distance: 0 };
				for (let reach = 0.5; reach <= 40; reach *= 2) {
					const step = Math.max(0.5, reach / 6);
					let best = null;
					for (let dx = -reach; dx <= reach; dx += step) {
						for (let dz = -reach; dz <= reach; dz += step) {
							if (Math.max(Math.abs(dx), Math.abs(dz)) < reach - step) continue;
							const px = x + dx, pz = z + dz;
							if (!this.free(px, pz)) continue;
							const distance = Math.hypot(dx, dz);
							if (!best || distance < best.distance) best = { x: px, z: pz, distance };
						}
					}
					if (best) return best;
				}
				return null;
			},
		},
		animate(time, delta) {
			// Confined while they are down here. On the wing the walk lets go of every keep-off rectangle in
			// the garden, which is right upstairs and ruinous here: without this a visitor who took the air in
			// the hall would go up through the ceiling and come down inside the earth above the roof, or out
			// through a wall and into the same. The room keeps them, walls and ceiling both.
			if (inside) {
				const pad = 0.35;
				camera.position.x = Math.min(HALL.x1 - pad, Math.max(HALL.x0 + pad, camera.position.x));
				camera.position.z = Math.min(HALL.z1 - pad, Math.max(HALL.z0 + pad, camera.position.z));
				camera.position.y = Math.min(F + 2.72, Math.max(F + 0.4, camera.position.y));
			}
			if (inside || (camera && camera.position.y < -1.5)) {
				for (const move of beasts) move(time, delta);
			}
		},
	};
}
