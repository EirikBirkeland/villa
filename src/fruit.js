import { randomGenerator } from "./noise.js";
import { LIGHT_SLOTS } from "./materials.js";
// Bananas on the garden's own banana plants: a bunch that ripens, drops its fruit one at a time, and can be picked up.
//
// The edict asks for fruit trees "whose fruit ripens, drops, and can be picked". The garden already grows banana plants
// with the hanging purple bud that says what they are (src/garden.js), and a bunch of bananas hangs just above that bud
// — so nothing new is planted: `scene.bananaTops` says where the crowns came to rest, and this hangs fruit on the first
// few of them.
//
// Time is the Villa's, as it is for the planting pots: a bunch takes FRUIT_RIPENS villa hours to go from green to
// yellow, then its bananas drop to the grass one by one. `G` picks up the nearest fallen one within reach. A picked
// bunch is gone; the plant is not given another, because a banana plant fruits once and then dies in the ground.

const { MeshBuilder, PBRMaterial, Color3, TransformNode, Vector3, Ray } = BABYLON;

/** Villa hours from a green bunch to a ripe one. */
const FRUIT_RIPENS = 18;
/** Villa hours between two bananas letting go, once the bunch is ripe. */
const DROP_EVERY = 0.8;
/** How many plants carry a bunch. */
const BUNCHES = 5;
/** How near a visitor must stand to pick up a fallen banana. */
export const PICK_REACH = 2.2;

const GREEN = [0.05, 0.13, 0.025];
const RIPE = [0.78, 0.55, 0.035];

const mix = (a, b, t) => a + (b - a) * t;

export function buildFruit(scene, mats, { ground, daySeconds = 360, tops = null, shadows = null } = {}) {
	// Seeded, so which banana lets go which way is the same on every load of the same visit.
	const dice = randomGenerator(1013);
	// The plants NEAREST the place a visitor arrives, not the first five in the garden's own order. Measured from the standing
	// cameras before this: the first five put fruit on plants 12 to 20 metres away and every bunch was either out of frame or a
	// forty-pixel dot from every one of them — the fruit existed and could not be found, which is the fault this folder keeps a
	// rule about. The nearest five are beside the pool and along the south path, which is where a visitor walks.
	const ARRIVAL = { x: 2.4, z: 10.5 };
	const crowns = (tops || scene.bananaTops || [])
		.slice()
		.sort((a, b) => Math.hypot(a.x - ARRIVAL.x, a.z - ARRIVAL.z) - Math.hypot(b.x - ARRIVAL.x, b.z - ARRIVAL.z))
		.slice(0, BUNCHES);
	// Every part casts, added as it is made: the basket and the stalk used to be missing from the sun's list entirely.
	const cast = (mesh) => {
		if (mesh && shadows) {
			mesh.castShadow = true; // see the note in src/planting.js: the list is rebuilt from this flag
			shadows.addShadowCaster(mesh);
		}
		return mesh;
	};
	const bunches = [];
	for (let i = 0; i < crowns.length; i++) {
		const crown = crowns[i];
		// Where the bunch hangs: under the crown, above the bud, a little to one side so it is not inside the stem.
		const root = new TransformNode(`bananaBunch${i}`, scene);
		// Just under the crown's top and out over its edge, and this is measured rather than chosen: five plants, four hang
		// positions, three metres of viewing distance, and the pixels each bunch painted there. Hung 35 cm out and 5 cm down
		// it painted 195 to 433 px on EVERY plant; at 55 cm out and 5 cm down three plants were better (up to 1,303) and one
		// fell to 61; and both positions 20 cm down painted 0 px on one plant each, because the leaf rosette swallowed the
		// fruit whole. The worst plant matters more than the best one when five of them have to be found.
		const side = i * 2.4 + 0.7; // its own side of the stem, per plant
		const out = 0.35 * crown.scale;
		root.position.set(crown.x + Math.sin(side) * out, crown.y - 0.05 * crown.scale, crown.z + Math.cos(side) * out);
		// A physically based paint, like everything else the Villa shades: a plain material saturated under this sun and
		// the green and the ripe yellow came out the same bright cream (measured (191,210,53) against (210,210,92)).
		const skin = new PBRMaterial(`bananaFruit${i}`, scene);
		skin.albedoColor = new Color3(...GREEN);
		skin.roughness = 0.55;
		skin.metallic = 0;
		skin.environmentIntensity = 0.6;
		skin.maxSimultaneousLights = LIGHT_SLOTS;
		const bananas = [];
		for (let k = 0; k < 6; k++) {
			// A hand of bananas: two rows of three, each one a short bent finger. A squashed sphere reads as a banana at
			// the distance a plant is seen from, and a tube would cost more than it is worth on a 12 cm fruit.
			const angle = (k / 6) * Math.PI * 2;
			const out = 0.05 + (k % 3) * 0.035;
			const fruit = MeshBuilder.CreateSphere(`bananaFruit${i}${k}`, { diameterX: 0.045, diameterY: 0.13, diameterZ: 0.045, segments: 6 }, scene);
			fruit.position.set(Math.sin(angle) * out, -0.06 - (k % 3) * 0.02, Math.cos(angle) * out);
			fruit.rotation.z = Math.sin(angle) * 0.3;
			fruit.rotation.x = Math.cos(angle) * 0.3;
			fruit.material = skin;
			fruit.parent = root;
			cast(fruit);
			bananas.push({ mesh: fruit, home: fruit.position.clone(), state: "green", fall: 0, y: 0, x: 0, z: 0 });
		}
		// The stalk the hand hangs from, so six loose bananas are not floating in the air.
		const stalk = MeshBuilder.CreateCylinder(`bananaStalk${i}`, { diameter: 0.03, height: 0.16, tessellation: 5 }, scene);
		stalk.position.y = 0.04;
		stalk.material = mats.stalk;
		stalk.parent = root;
		cast(stalk);
		root.scaling.setAll(crown.scale);
		// A basket at the foot of the plant, so that a picked banana goes somewhere instead of out of the world.
		// It is the one thing in this file with no clock to it: what is in it is what the visitor put there.
		// Where to stand the basket, asked of the scene rather than chosen: twelve places round the plant, and for each one
		// four rays from a standing eye 1.4 m away. A place is good if at least three of those rays reach the basket without
		// meeting something first. The first version used a fixed offset and the fifth basket stood inside a clump of
		// planting, painting no pixels at all; the second faced every basket at the middle of the garden, which buried two
		// others. Neither a compass direction nor a rule of thumb survives five different plants — this does.
		let bx = crown.x + 0.5;
		let bz = crown.z + 0.5;
		if (ground) {
			const tryAt = (tx, tz) => {
				if (!ground.free(tx, tz, 0.25)) return -1;
				if (Math.abs(ground.heightAt(tx, tz)) > 0.2) return -1;
				let clear = 0;
				for (let e = 0; e < 4; e++) {
					const a = e * (Math.PI / 2) + i;
					const eye = new Vector3(tx + Math.sin(a) * 1.4, ground.heightAt(tx, tz) + 1.5, tz + Math.cos(a) * 1.4);
					const to = new Vector3(tx, ground.heightAt(tx, tz) + 0.15, tz);
					const dir = to.subtract(eye);
					const reach = dir.length();
					const hit = scene.pickWithRay(new Ray(eye, dir.normalize(), reach + 0.4));
					// Nothing at all, or the ground the basket stands on, counts as a clear sightline.
					if (!hit || !hit.hit || hit.distance > reach - 0.05) clear++;
				}
				return clear;
			};
			let best = -1;
			for (const reach of [1.1, 1.5, 0.8]) {
				for (let k = 0; k < 8; k++) {
					const a = k * (Math.PI / 4);
					const tx = crown.x + Math.sin(a) * reach;
					const tz = crown.z + Math.cos(a) * reach;
					const clear = tryAt(tx, tz);
					if (clear > best) {
						best = clear;
						bx = tx;
						bz = tz;
					}
				}
			}
		}
		const foot = ground ? ground.heightAt(bx, bz) : 0;
		const basket = MeshBuilder.CreateCylinder(`bananaBasket${i}`, { diameterTop: 0.4, diameterBottom: 0.3, height: 0.2, tessellation: 12 }, scene);
		basket.position.set(bx, foot + 0.1, bz);
		basket.material = mats.pot;
		// Pickable like everything else the Villa builds: a basket a pick cannot name is a basket no tool can find.
		basket.receiveShadows = true;
		cast(basket);
		bunches.push({ root, skin, bananas, crown, ripeness: 0, timer: 0, basket, inBasket: [], foot });
	}

	/** The nearest banana lying on the ground, if a visitor is within reach of it. */
	function nearestFallen(x, z) {
		let best = null;
		let gap = PICK_REACH;
		for (const bunch of bunches) {
			for (const b of bunch.bananas) {
				if (b.state !== "fallen") continue;
				const d = Math.hypot(b.x - x, b.z - z);
				if (d < gap) {
					gap = d;
					best = b;
				}
			}
		}
		return best;
	}

	return {
		bunches,
		nearestFallen,
		/** Pick up one fallen banana. Answers how many are left lying about afterwards. */
		pick(x, z) {
			const b = nearestFallen(x, z);
			if (!b) return null;
			b.state = "picked";
			b.mesh.setEnabled(false);
			// Into the basket of the plant it fell from, heaped a little higher with each one.
			const bunch = bunches.find((one) => one.bananas.includes(b));
			if (bunch && bunch.inBasket.length < 14) {
				const pile = bunch.inBasket.length;
				const fruit = MeshBuilder.CreateSphere(`bananaBasketFruit${bunch.basket.name}-${pile}`, { diameterX: 0.045, diameterY: 0.1, diameterZ: 0.045, segments: 5 }, scene);
				const angle = pile * 2.4;
				const out = 0.04 + (pile % 3) * 0.03;
				fruit.position.set(bunch.basket.position.x + Math.sin(angle) * out, bunch.foot + 0.16 + Math.floor(pile / 4) * 0.035, bunch.basket.position.z + Math.cos(angle) * out);
				fruit.rotation.set(Math.PI / 2.4, angle, 0);
				fruit.material = bunch.skin;
				bunch.inBasket.push(fruit);
				cast(fruit);
			}
			let left = 0;
			for (const bunch of bunches) for (const other of bunch.bananas) if (other.state === "fallen") left++;
			return { took: 1, left };
		},
		/** How many are ripe and still hanging, and how many are lying on the grass. */
		count() {
			let hanging = 0;
			let fallen = 0;
			for (const bunch of bunches) {
				for (const b of bunch.bananas) {
					if (b.state === "green" || b.state === "ripe") hanging++;
					if (b.state === "fallen") fallen++;
				}
			}
			return { hanging, fallen, picked: bunches.reduce((n, b) => n + b.bananas.filter((x) => x.state === "picked").length, 0), inBaskets: bunches.reduce((n, b) => n + b.inBasket.length, 0) };
		},

		/**
		 * One frame. `delta` is the frame's seconds; a bunch ripens and drops in villa hours, so the day length decides
		 * how fast it all happens and a stopped clock (daySeconds 0) stops it entirely.
		 */
		animate(delta) {
			const hours = daySeconds > 0 ? (delta * 24) / daySeconds : 0;
			if (hours <= 0) return;
			for (const bunch of bunches) {
				if (bunch.ripeness < 1) {
					bunch.ripeness = Math.min(1, bunch.ripeness + hours / FRUIT_RIPENS);
					const t = bunch.ripeness;
					bunch.skin.albedoColor.set(mix(GREEN[0], RIPE[0], t), mix(GREEN[1], RIPE[1], t), mix(GREEN[2], RIPE[2], t));
					if (bunch.ripeness >= 1) for (const b of bunch.bananas) b.state = "ripe";
				} else {
					// One banana lets go every DROP_EVERY hours until the hand is empty.
					bunch.timer += hours;
					if (bunch.timer >= DROP_EVERY) {
						bunch.timer -= DROP_EVERY;
						const next = bunch.bananas.find((b) => b.state === "ripe");
						if (next) {
							next.state = "falling";
							next.fall = 0;
							// It falls from where it hangs, out from under the plant and not straight down into the stem.
							const a = dice() * Math.PI * 2;
							next.x = bunch.crown.x + Math.sin(a) * 0.35 * bunch.crown.scale;
							next.z = bunch.crown.z + Math.cos(a) * 0.35 * bunch.crown.scale;
							next.mesh.parent = null;
							next.mesh.setEnabled(true);
							next.mesh.position.copyFromFloats(next.x, bunch.crown.y - 0.05 * bunch.crown.scale, next.z);
							next.mesh.rotation.set(Math.PI / 2, a, 0);
						}
					}
				}
				// The falling ones: down to the grass and then still.
				for (const b of bunch.bananas) {
					if (b.state !== "falling") continue;
					b.fall += delta;
					const floor = (ground ? ground.heightAt(b.x, b.z) : 0) + 0.02;
					const y = b.mesh.position.y - 4.5 * delta;
					if (y <= floor) {
						b.mesh.position.y = floor;
						b.state = "fallen";
						b.y = floor;
					} else {
						b.mesh.position.y = y;
					}
				}
			}
		},
	};
}
