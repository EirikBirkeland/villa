// The planting pots: four of them in a row on the west deck, and what a visitor can do with them.
//
// The edict asks for a gardening loop — the visitor plants something, waters it, and watches it grow over in-game days.
// So: stand at a pot and tap `P` to put a seedling in, tap `H` to water it, and it grows while its soil stays damp.
// Growth is measured in villa hours, not frames: six wet hours to a full plant, which at the Villa's six-minute day is
// ninety seconds of real time. A plant that is not watered does not grow; a plant watered twice is not two plants.
//
// The pots stand on the paving rather than in a bed, because the beds already hold the garden's own planting and a
// seedling dropped in among it would be a seedling nobody could tell from the bushes. Four terracotta pots in a row say
// "these are the visitor's" without a sign.

import { cylinder, sphere } from "./mesh.js";

const { TransformNode } = BABYLON;

/** Where the pots stand: on the west deck, at the paving's own height (0.14). */
export const POTS = [
	// In a line ALONG the west edge of the deck and not across it. They are solid (a person walks round a pot), and four pots
	// abreast at 0.6 m put a two-metre wall across the walk from the terrace to the pool: measured, the ring half a metre
	// round each of them was blocked in all sixteen directions. Along the edge they fence nothing that anybody was going to
	// walk on.
	{ x: -8.25, z: 12.4 },
	{ x: -8.25, z: 13.2 },
	{ x: -8.25, z: 14.0 },
	{ x: -8.25, z: 14.8 },
];

/** Villa hours of wet soil to grow from a seedling to a flowering plant. */
const HOURS_TO_GROW = 6;
/** Villa hours a watering lasts. */
const WATER_LASTS = 8;
/** How near a visitor has to stand to plant or water. */
export const REACH = 1.6;

const smooth = (x) => x * x * (3 - 2 * x);

export function buildPlanting(scene, mats, { ground, pots = POTS, daySeconds = 360, shadows = null } = {}) {
	// Every part casts, added as it is made. This used to be done in src/main.js by walking the things it had been handed,
	// and that loop passed a MESH to `getChildMeshes`, which answers with the mesh's children and not with the mesh itself —
	// so the pot, its rim and its soil cast no shadow at all while the plant in it did (measured: nought of sixteen parts in
	// the shadow list). A part that appears later, like a picked flower, cannot be added from outside at all.
	const cast = (mesh) => {
		if (mesh && shadows) {
			// The flag as well as the list: `refreshShadowCasters` in src/merge.js rebuilds the list from `castShadow`, and
			// a part that is only in the list is dropped by the next rebuild. Measured: a forced rebuild took all sixteen
			// pot parts, five baskets and five monk parts out of the sun at once.
			mesh.castShadow = true;
			shadows.addShadowCaster(mesh);
		}
		return mesh;
	};
	const made = pots.map((at, i) => {
		const y = ground ? ground.heightAt(at.x, at.z) : 0.14;
		// The pot itself, and the soil in it. The soil has a material of its own so it can go dark when it is watered.
		const pot = cylinder(scene, `plantPot${i}`, {
			diameter: 0.34, height: 0.3, tessellation: 12, px: at.x, py: y + 0.15, pz: at.z, mat: mats.pot, tile: 0.4,
		});
		cast(pot);
		pot.receiveShadows = true;
		const rim = cylinder(scene, `plantPotRim${i}`, {
			diameter: 0.37, height: 0.04, tessellation: 12, px: at.x, py: y + 0.29, pz: at.z, mat: mats.pot, tile: 0.4,
		});
		cast(rim);
		rim.receiveShadows = true;
		const damp = mats.soil.clone(`plantSoil${i}`);
		// Cloning a material COPIES its textures, and a texture copy falls back to the engine's default anisotropy of 4:
		// measured, these four soils were the only surfaces in the whole garden not at 16. The original soil's textures are
		// shared back, so the pots filter like everything else.
		//
		// Sharing a texture back does not let go of the copy it replaced, and that was left standing. Measured on the live
		// page: eight textures worn by nothing — a pair of soil and soil bump for each of the four pots, 327,680 pixels of
		// them, all at anisotropy 4. That is also why an audit asking "is every ground texture at sixteen?" kept finding
		// soil: the pots were never the fault, the leftovers were. So each copy is let go of here. Measured before doing
		// it, because a dispose that takes a canvas with it would strip the pots of their soil: the original's canvas holds
		// the same ink before and after (11,687,150 and 7,509,177 summed), it is still ready, and plantSoil0 still wears
		// both originals.
		for (const key of ["albedoTexture", "bumpTexture", "emissiveTexture", "metallicTexture"]) {
			if (!mats.soil[key]) continue;
			const copy = damp[key];
			damp[key] = mats.soil[key];
			// Only the clone's own copy is let go of. If the two are already one texture there is nothing to dispose, and
			// disposing a texture another material wears would take it off that material.
			if (copy && copy !== mats.soil[key]) copy.dispose();
		}
		const soil = cylinder(scene, `plantSoil${i}`, {
			diameter: 0.3, height: 0.03, tessellation: 12, px: at.x, py: y + 0.275, pz: at.z, mat: damp, tile: 0.2,
		});
		// The plant: a stem that grows, four leaves that open, and a flower that only comes out when it is grown.
		const root = new TransformNode(`plant${i}`, scene);
		root.position.set(at.x, y + 0.28, at.z);
		const stem = cylinder(scene, `plantStem${i}`, {
			diameter: 0.02, height: 1, tessellation: 6, py: 0.5, mat: mats.stalk, parent: root, tile: 0.06,
		});
		stem.scaling.y = 0.0001;
		cast(stem);
		const leaves = [];
		for (let k = 0; k < 4; k++) {
			const leaf = sphere(scene, `plantLeaf${i}${k}`, {
				diameterX: 0.16, diameterY: 0.02, diameterZ: 0.09, segments: 6,
				py: 0.3 + k * 0.14, pz: 0.05, mat: mats.bushLeaf, parent: root, tile: 0.1,
			});
			leaf.rotation.set(0.35, (k * Math.PI) / 2, 0.2 * (k % 2 ? 1 : -1));
			leaf.setEnabled(false);
			leaves.push(leaf);
		}
		const flower = sphere(scene, `plantFlower${i}`, {
			diameter: 0.13, segments: 8, py: 0.86, mat: mats.marigold, parent: root, tile: 0.05,
		});
		flower.setEnabled(false);
		cast(flower);
		const heart = cylinder(scene, `plantFlowerHeart${i}`, {
			diameter: 0.07, height: 0.03, tessellation: 8, py: 0.92, mat: mats.marigoldDeep, parent: root,
		});
		heart.setEnabled(false);
		cast(heart);
		root.setEnabled(false);
		// A small dish beside the pot for the flowers that get picked. Picked bananas go into a basket (src/fruit.js) and a
		// picked marigold went nowhere at all: it simply ceased to exist, which is the one thing a harvest should not do.
		// It stands on the open side of the pot, 0.3 m out, which clears the pot's own rim.
		const dish = cylinder(scene, `plantDish${i}`, {
			diameter: 0.19, height: 0.035, tessellation: 10, px: at.x + 0.3, py: y + 0.018, pz: at.z, mat: mats.pot, tile: 0.2,
		});
		// Both stand in the sun with everything else: soil under a pot rim takes the shade of its own pot, and a dish
		// on the paving takes the shade of whatever is over it.
		cast(soil);
		soil.receiveShadows = true;
		cast(dish);
		dish.receiveShadows = true;
		const pickedFlowers = [];
		return {
			at, y, root, stem, leaves, flower, heart, pot, rim, soil, damp, dish, pickedFlowers,
			planted: false,
			growth: 0,
			wetHours: 0,
			drySoil: mats.soil.albedoColor.clone(),
		};
	});

	const potAt = (i) => made[i];

	/** The nearest pot to a place, if it is within REACH; otherwise none. */
	function nearest(x, z) {
		let best = null;
		let gap = REACH;
		for (const p of made) {
			const d = Math.hypot(p.at.x - x, p.at.z - z);
			if (d < gap) {
				gap = d;
				best = p;
			}
		}
		return best;
	}

	return {
		pots: made,
		nearest,
		/** Put a seedling in a pot. Answers whether there was room. */
		plant(p) {
			if (!p || p.planted) return false;
			p.planted = true;
			p.growth = 0;
			p.wetHours = 0;
			p.root.setEnabled(true);
			return true;
		},
		/** Water a planted pot. Answers whether anything was there to water. */
		water(p) {
			if (!p || !p.planted) return false;
			p.wetHours = WATER_LASTS;
			return true;
		},
		/**
		 * Pick the flower off a plant that has come into bloom. It goes back to leaves and will bloom again after another
		 * watering and another spell of growing, which is what a marigold and a watering can actually do. Answers whether
		 * there was a flower to pick.
		 */
		harvest(p) {
			if (!p || !p.planted || p.growth < 0.9) return false;
			// Back among the leaves and WELL short of flowering again: at 0.72 the plant was still above the 0.7 line where the
			// flower switches on, so the flower was back on the next frame and the pick looked as if it had done nothing.
			p.growth = 0.45;
			p.flower.setEnabled(false);
			p.heart.setEnabled(false);
			// And into the dish, heaped a little with each one, up to six.
			if (p.pickedFlowers.length < 6) {
				const n = p.pickedFlowers.length;
				const head = sphere(scene, `plantDishFlower${p.pickedFlowers.length}${p.at.x}`, {
					diameter: 0.075, segments: 6,
					px: p.dish.position.x + Math.sin(n * 2.1) * 0.035,
					py: p.dish.position.y + 0.05 + Math.floor(n / 3) * 0.03,
					pz: p.dish.position.z + Math.cos(n * 2.1) * 0.035,
					mat: mats.marigold, tile: 0.05,
				});
				head.receiveShadows = true;
				cast(head);
				p.pickedFlowers.push(head);
			}
			return true;
		},
		// How far grown a plant is, in words, for whoever asks: growth runs nought to one, the stem comes up at nought, the four
		// leaves open between about a fifth and a half, and the marigold switches on at seven tenths. Those are the only
		// thresholds there are, and they live in `animate` below and in `harvest` above. The `stageOf` and `wetOf` helpers that
		// used to sit here were read by nothing at all, and were taken out rather than left to rot.
		/**
		 * One frame: the hours go by, a watered plant grows, and the pot shows what state it is in. `delta` is the frame's
		 * seconds and `daySeconds` how long a whole villa day takes, which is the only clock a plant keeps.
		 */
		animate(delta) {
			const hours = daySeconds > 0 ? (delta * 24) / daySeconds : 0;
			for (const p of made) {
				if (!p.planted) continue;
				if (p.wetHours > 0) {
					const spent = Math.min(p.wetHours, hours);
					p.wetHours -= spent;
					p.growth = Math.min(1, p.growth + spent / HOURS_TO_GROW);
				}
				const g = smooth(p.growth);
				// The stem comes up and the leaves open on it; the flower waits until the plant is nearly grown.
				p.stem.scaling.y = Math.max(0.0001, g);
				p.stem.position.y = g * 0.5;
				for (let k = 0; k < p.leaves.length; k++) {
					const opened = Math.max(0, Math.min(1, (g - 0.15 - k * 0.08) / 0.35));
					const leaf = p.leaves[k];
					leaf.setEnabled(opened > 0.02);
					leaf.scaling.set(opened, opened, opened);
					leaf.position.y = 0.22 + k * 0.16 * g;
					leaf.position.z = 0.05 * opened;
				}
				const out = Math.max(0, Math.min(1, (g - 0.7) / 0.3));
				p.flower.setEnabled(out > 0.02);
				p.heart.setEnabled(out > 0.02);
				p.flower.scaling.set(out, out, out);
				p.heart.scaling.set(out, out, out);
				p.flower.position.y = 0.78 + g * 0.08;
				p.heart.position.y = 0.84 + g * 0.08;
				// Wet soil is darker earth, and it dries back to the colour `src/materials.js` chose.
				const wet = Math.min(1, p.wetHours / 1.5);
				p.damp.albedoColor.set(
					p.drySoil.r * (1 - 0.45 * wet),
					p.drySoil.g * (1 - 0.45 * wet),
					p.drySoil.b * (1 - 0.45 * wet),
				);
			}
		},
	};
}
