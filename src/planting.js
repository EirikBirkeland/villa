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

import { potShadows } from "./ginger-jar.js";
import { cylinder, groundUVs, revolve } from "./mesh.js";
import { growableMarigold } from "./marigold.js";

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
			diameter: 0.238, diameterTop: 0.342, height: 0.28, tessellation: 40,
			px: at.x, py: y + 0.14, pz: at.z, mat: mats.firedClay,
		});
		cast(pot);
		pot.receiveShadows = true;
		// Leave the middle open so you can see wet earth darken around the stem.
		const rim = revolve(scene, "plantPotRim" + i, {
			profile: [[0.163, 0.235], [0.181, 0.24], [0.185, 0.247], [0.185, 0.302],
				[0.178, 0.31], [0.159, 0.31], [0.152, 0.305], [0.152, 0.269]],
			sides: 40, px: at.x, py: y, pz: at.z, mat: mats.firedClay,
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
			diameter: 0.31, height: 0.03, tessellation: 40, px: at.x, py: y + 0.275, pz: at.z, mat: damp, tile: 0.2,
		});
		const root = new TransformNode("plant" + i, scene);
		root.position.set(at.x, y + 0.289, at.z);
		const { stem, leaves, flower } = growableMarigold(scene, mats, i);
		for (const part of [stem, ...leaves, flower]) {
			part.parent = root;
			cast(part);
		}
		flower.setEnabled(false);
		root.setEnabled(false);
		const dish = revolve(scene, "plantDish" + i, {
			profile: [[0, 0], [0.064, 0], [0.092, 0.018], [0.096, 0.031],
				[0.093, 0.035], [0.086, 0.032], [0.076, 0.018], [0.066, 0.013], [0, 0.013]],
			sides: 36, px: at.x + 0.3, py: y, pz: at.z, mat: mats.firedClay,
		});
		cast(soil);
		soil.receiveShadows = true;
		groundUVs(dish, 0.28);
		cast(dish);
		dish.receiveShadows = true;
		const pickedFlowers = [];
		return {
			at, y, root, stem, leaves, flower, pot, rim, soil, damp, dish, pickedFlowers,
			planted: false,
			growth: 0,
			wetHours: 0,
			drySoil: mats.soil.albedoColor.clone(),
		};
	});

	potShadows(scene, made.flatMap(p => [
		[p.at.x, p.y, p.at.z, 0.119],
		[p.dish.position.x, p.y, p.at.z, 0.064],
	]));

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
			// And into the dish, heaped a little with each one, up to six.
			if (p.pickedFlowers.length < 6) {
				const n = p.pickedFlowers.length;
				// Keep the colour and folds of the flower that was actually picked.
				const head = p.flower.clone("plantDishFlower" + n + "_" + p.at.x, null);
				head.parent = null;
				head.scaling.setAll(0.69);
				const tier = Math.floor(n / 3);
				const angle = n * 2.1 + tier;
				head.rotation.set(0.16 * Math.sin(n), n * 2.1, 0.13 * Math.cos(2 * n));
				head.position.set(
					p.dish.position.x + Math.sin(angle) * 0.041,
					p.dish.position.y + 0.015 + tier * 0.024,
					p.dish.position.z + Math.cos(angle) * 0.041,
				);
				head.setEnabled(true);
				cast(head);
				p.pickedFlowers.push(head);
			}
			return true;
		},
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
				// Grow around the root. Each leaf pair stays attached to the stem
				// while it opens, even when a picked plant shrinks back.
				p.root.scaling.setAll(0.17 + 0.83 * g);
				p.leaves.forEach((pair, level) => {
					const opened = Math.max(0, Math.min(1, (g + 0.18 - level * 0.16) / 0.32));
					pair.setEnabled(opened > 0.02);
					pair.scaling.setAll(opened);
				});
				const out = Math.max(0, Math.min(1, (g - 0.7) / 0.3));
				p.flower.setEnabled(out > 0.02);
				p.flower.scaling.setAll(out);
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
