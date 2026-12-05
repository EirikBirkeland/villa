import { LIGHT_SLOTS } from "./materials.js";
// The afternoon shower: a short, heavy fall of rain over the garden, the light gone flat while it falls, and
// the ground left wet afterwards.
//
// The owner asked for it in the edict: tropical afternoon showers, puddles on the terrace, frogs coming out,
// wet leaves catching the light afterwards. This file is the water and the light. The puddles are a second
// step on top of it, and the frogs already live on the pond's stones.
//
//   ?rain=1     it is raining now, whatever the hour
//   ?rain=0     it never rains
//   (nothing)   it rains once an afternoon, at the hour in SHOWERS below
//
// Under `?still=1` the shower stands still with everything else, so two pictures are the same picture.

import { randomGenerator } from "./noise.js";

const { MeshBuilder, StandardMaterial, Color3 } = BABYLON;

/** When it rains, in villa hours from midnight, and for how long. */
const SHOWERS = [
	// Two a day, because a Thai wet season gives more than one and because a visitor who arrives at the Villa's own half
	// past five has missed the afternoon one entirely: the morning shower is the one they can still catch.
	{ start: 9.4, length: 0.9 },
	{ start: 15.0, length: 1.2 },
];
/** How long the garden stays wet after the last drop, in villa hours. */
const WET_AFTER = 0.9;

// One seeded generator for the whole module: where the drops start and where the rings land. `rand()` was used here at
// first and two still pictures of the same rain came back 3.73% different (13,435 pixels), which breaks the rule this folder keeps
// everywhere else — a picture drawn twice has to mean the same thing.
const rand = randomGenerator(4711);

const DROPS = 1400;
const SPREAD = 26; // metres across the box of rain that follows the visitor
const TOP = 15; // where a drop starts, in metres up
const FALL_MIN = 9; // metres a second
const FALL_MAX = 13;
const WIND = 1.6; // metres a second the drops are blown sideways

/** How hard it is raining at an hour, nought to one. */
export function rainAt(hour) {
	let hardest = 0;
	for (const shower of SHOWERS) {
		const t = (hour - shower.start + 24) % 24;
		if (t >= shower.length) continue;
		const u = t / shower.length;
		// It arrives quickly and leaves slowly, the way a downpour starts on a roof and thins to a drizzle.
		hardest = Math.max(hardest, Math.min(1, u / 0.1, (1 - u) / 0.2));
	}
	return Math.max(0, Math.min(1, hardest));
}

/** How wet the ground is at an hour, nought to one: full while it rains, then drying off over WET_AFTER. */
export function wetAt(hour) {
	let wettest = 0;
	for (const shower of SHOWERS) {
		const t = (hour - shower.start + 24) % 24;
		if (t < shower.length) wettest = Math.max(wettest, 1);
		else if (t < shower.length + WET_AFTER) wettest = Math.max(wettest, 1 - (t - shower.length) / WET_AFTER);
	}
	return wettest;
}

/**
 * The rain itself. `camera` is the visitor, so the box of rain is always around them; `hourNow` says what
 * time the Villa keeps; `force` is 1 to rain anyway, 0 never to, and -1 to keep to the clock.
 */
export function buildRain(scene, { camera, hourNow, force = -1, ground = null, waters = [] }) {
	// The roofs, so no drop falls through one into the room or the sala. Read off the meshes themselves, so
	// moving a roof moves the rain's idea of it: this is every mesh called a roof, which is the villa's and the
	// sala's (`src/villa.js`).
	const roofs = scene.meshes
		.filter((m) => /^(roof|salaRoof)$/.test(m.name) && m.isEnabled())
		.map((m) => {
			m.computeWorldMatrix(true);
			const box = m.getBoundingInfo().boundingBox;
			return { x0: box.minimumWorld.x, x1: box.maximumWorld.x, z0: box.minimumWorld.z, z1: box.maximumWorld.z, top: box.maximumWorld.y };
		});
	const underRoof = (x, z) => roofs.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
	// Which roof, if any, is over this spot — and how high its tiles stand. The drops need the height: rain that has
	// reached the top of a roof has landed on it, and where it is from then on matters.
	const roofOver = (x, z) => roofs.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) || null;

	// One thin box, and the rest of the rain is copies of it. A drop is a streak rather than a ball because that
	// is what a falling drop is to the eye at ten paces, and a thin box is still a streak from any side, which
	// saves turning every one of them to face the visitor.
	const streak = MeshBuilder.CreateBox("rainStreak", { width: 0.012, height: 0.42, depth: 0.012 }, scene);
	const skin = new StandardMaterial("rainSkin", scene);
	skin.disableLighting = true;
	skin.emissiveColor = new Color3(0.6, 0.66, 0.74);
	skin.alpha = 0.42;
	skin.backFaceCulling = false;
	skin.disableDepthWrite = true;
	// The Villa's own cap, or these two would be lit by the four nearest lamps while everything beside them takes eight.
	skin.maxSimultaneousLights = LIGHT_SLOTS;
	streak.material = skin;
	streak.rotation.z = 0.06; // the lean the wind gives every drop
	streak.isPickable = false;
	streak.receiveShadows = false;

	// Where each drop is: its own place in the box, absolute in the world, wrapped round the visitor each frame.
	const drop = [];
	for (let i = 0; i < DROPS; i++) {
		drop.push({
			x: (rand() - 0.5) * SPREAD,
			z: (rand() - 0.5) * SPREAD,
			y: rand() * TOP,
			fall: FALL_MIN + rand() * (FALL_MAX - FALL_MIN),
		});
	}
	const copies = [];
	for (let i = 0; i < DROPS; i++) {
		const m = i === 0 ? streak : streak.createInstance(`rainStreak${i}`);
		m.isPickable = false;
		m.receiveShadows = false;
		copies.push(m);
	}

	// ---- the puddles
	//
	// A tropical downpour leaves standing water on the stone, and the stone is what a visitor walks on, so the
	// puddles go there and nowhere else: a spot is used only if the ground under it stands at the paving's own
	// height and a person could walk there, and never under a roof. The places are chosen once, from a seeded
	// set, so the same puddles are in the same places on every visit.
	const puddles = [];
	if (ground) {
		// A plain material, not a physically based one. The first cut was a PBR mirror with almost no colour and
		// almost no roughness, and on this flat sliver of stone it drew nothing at all, frame after frame, while the
		// same meshes in a bright red drew perfectly — so it is a paint that mirrors the sky by its own highlight,
		// which is what a thin sheet of water looks like from above anyway.
		// Measured in the paving view at half past three in the rain: the puddles came out at (147,154,156) where
		// the stone under them was (78,84,86), so they read as the pale sky lying on the stone.
		const skin = new StandardMaterial("rainPuddle", scene);
		skin.diffuseColor = new Color3(0.02, 0.024, 0.03);
		skin.emissiveColor = new Color3(0.006, 0.008, 0.01);
		skin.specularColor = new Color3(0.28, 0.3, 0.34);
		skin.specularPower = 140;
		// Drawn from both sides: the wobbled cylinder's top faces away from the camera as built, and a culled
		// puddle is no puddle at all — it measured as drawn, ready and invisible until this line.
		skin.backFaceCulling = false;
		skin.maxSimultaneousLights = LIGHT_SLOTS;
		let seed = 20261110;
		const rand = () => {
			seed = (seed + 0x6d2b79f5) >>> 0;
			let t = seed;
			t = Math.imul(t ^ (t >>> 15), t | 1);
			t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
		const PAVING = 0.14; // the height the court's stone and the terrace stand at (src/court.js)
		const taken = [];
		for (let tries = 0; tries < 900 && puddles.length < 22; tries++) {
			const x = -9.4 + rand() * 18.8;
			const z = -1.6 + rand() * 17.4;
			if (Math.abs(ground.heightAt(x, z) - PAVING) > 0.02) continue;
			if (!ground.free(x, z, 0.05)) continue;
			if (underRoof(x, z)) continue;
			if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < 1.5)) continue;
			taken.push({ x, z });
			const across = 0.35 + rand() * 0.55;
			// A thin cylinder, not a flat disc: a disc has no height in its bounds at all, and the library then
			// threw it away as a zero-size box and a ray passed straight through it (measured: the puddle was
			// never drawn and never picked). Six millimetres of height is all a puddle needs.
			const disc = MeshBuilder.CreateCylinder(`rainPuddle${puddles.length}`, { diameter: 2, height: 0.006, tessellation: 20 }, scene);
			const pos = disc.getVerticesData("position");
			const phases = [rand() * 6.28, rand() * 6.28, rand() * 6.28];
			for (let v = 0; v < pos.length; v += 3) {
				const r = Math.hypot(pos[v], pos[v + 2]);
				if (r < 0.01) continue;
				const ang = Math.atan2(pos[v + 2], pos[v]);
				const wobble = 1 + 0.22 * Math.sin(ang * 3 + phases[0]) + 0.12 * Math.sin(ang * 5 + phases[1]) + 0.07 * Math.sin(ang * 7 + phases[2]);
				pos[v] *= wobble;
				pos[v + 2] *= wobble;
			}
			disc.updateVerticesData("position", pos);
			// Three centimetres up, not four millimetres: at ground level a puddle four millimetres above the stone was
			// beaten by it in the depth buffer at a standing eye, and the puddle was simply not drawn (measured).
			disc.position.set(x, PAVING + 0.03, z);
			// Squashed across, so no two read as the same coin: the long way is the way water runs.
			const stretch = 1 + rand() * 0.7;
			disc.scaling.set(across * stretch, 1, across);
			// A flat disc reads as a box with no height to the culler, which then throws the puddle away: it is always kept
			// in the draw list instead, and there are never more than a couple of dozen of them.
			disc.alwaysSelectAsActiveMesh = true;
			// It receives shadows like every other surface on the ground. A puddle in the shade of a palm that stays bright
			// under it is a sticker, not water.
			disc.receiveShadows = true;
			disc.isPickable = false;
			disc.setEnabled(false);
			disc.puddleSize = { across, stretch };
						puddles.push(disc);
		}
	}

	let strength = 0;
	let wet = 0;
	// How long until the next ring is spent on a basin, and which basin is next.
	let ringIn = 0;
	let ringAt = 0;
	// `rings` counts the rings this rain has spent on the water. Two basins keep rings of their own and the shark and the koi
	// spend them too, so a count of rings showing cannot say whether it is raining on the water — this can.
	const state = { raining: false, strength: 0, wet: 0, puddles: puddles.length, rings: 0 };

	return {
		/** How much the rain is dimming the garden, nought to one. `src/main.js` multiplies the day's lights by it. */
		get shade() {
			return strength * 0.8;
		},
		/** How wet the ground is, nought to one: for puddles and for the shine on the leaves. */
		get wetness() {
			return wet;
		},
		state,

		animate(time, delta) {
			const hour = hourNow();
			const want = force > 0 ? 0.85 : force === 0 ? 0 : rainAt(hour);
			// It comes on over about a third of a second and goes off the same way, so a still picture is not taken
			// in the middle of the switch. A still picture has no delta at all, so there it simply stands at whatever
			// the hour says — otherwise `?still=1&rain=1` would be a dry picture of a shower.
			if (delta > 0) strength += Math.max(-delta / 0.35, Math.min(delta / 0.35, want - strength));
			else strength = want;
			// The wetness follows the clock, down as well as up: this used to be a running maximum, and a garden that was
			// once rained on stayed wet for ever, which showed as leaves still glossy two villa days later. `force` is the
			// only thing that pins it, because that is what `?rain=1` asks for.
			wet = force === 0 ? 0 : force > 0 ? 1 : wetAt(hour);
			state.raining = strength > 0.02;
			state.strength = strength;
			state.wet = wet;
			// The puddles fill while it rains and dry off from the middle of themselves outwards.
			if (puddles.length) {
				const shown = wet > 0.25;
				for (const p of puddles) {
					p.setEnabled(shown);
					if (!shown) continue;
					// They fill in as the stone wets and shrink as it dries.
					const grow = 0.55 + 0.45 * wet;
					p.scaling.set(p.puddleSize.across * p.puddleSize.stretch * grow, 1, p.puddleSize.across * grow);
				}
			}

			const live = strength > 0.01;
			for (let i = 0; i < copies.length; i++) copies[i].setEnabled(live);
			skin.alpha = 0.5 * strength;
			if (!live) return;

			// Rain on the water. A basin with rain on it and a glassy surface is a basin under a photograph, so while it falls a
			// ring is spent every third of a second, on the pond and the pool by turns. Both basins keep six rings and reuse the
			// oldest, so the rate is what decides whether they read as rain or as a fountain.
			if (waters.length && strength > 0.05) {
				ringIn -= delta;
				if (ringIn <= 0) {
					ringIn = 0.32;
					const water = waters[ringAt++ % waters.length];
					const box = water.box;
					const x = box.x0 + 0.25 + rand() * Math.max(0.1, box.x1 - box.x0 - 0.5);
					const z = box.z0 + 0.25 + rand() * Math.max(0.1, box.z1 - box.z0 - 0.5);
					if (water.splash) water.splash(x, z, { across: 0.08, span: 0.3, show: 0.3 * strength, life: 0.9 });
			state.rings++;
				}
			}

			const cam = camera.position;
			for (let i = 0; i < copies.length; i++) {
				const d = drop[i];
				d.y -= d.fall * delta;
				d.x += WIND * delta;
				if (d.y < 0) d.y += TOP;
				// Kept in the box around the visitor: a shower is not left behind when they walk on.
				let x = cam.x + ((((d.x - cam.x + SPREAD / 2) % SPREAD) + SPREAD) % SPREAD) - SPREAD / 2;
				let z = cam.z + ((((d.z - cam.z + SPREAD / 2) % SPREAD) + SPREAD) % SPREAD) - SPREAD / 2;
				// Nothing falls through a roof. This used to move such a drop sideways out of the roof's footprint, and
				// the escape did not work: the villa's roof is 17.6 m across and the sideways shove was half the box,
				// 13 m, so the drop landed inside the same roof again and came to rest under the tiles. Measured, with
				// a visitor standing under the villa's cover in a downpour, 39 drops hung below the tiles and 22 of
				// them between the floor and head height — rain indoors. The sala got clear only because its roof is
				// 7.4 m across, narrower than the shove.
				//
				// So a drop that reaches the top of a roof has landed on it, which is what rain does to a roof: it runs
				// off and is not to be seen under it. The drop goes back to the top of the box to fall again somewhere
				// else, which keeps the field the same weight of rain and leaves the air under a roof empty, where it
				// belongs. Hiding the drop was tried first and cannot be done: an instance of this field will not go away
				// on its own — hiding every other one of 1,400 changed the frame's bright pixels by 2%, which is the
				// noise floor, not a hiding.
				const over = roofOver(x, z);
				if (over && d.y < over.top) {
					d.y = TOP;
					copies[i].position.set(x, d.y, z);
					continue;
				}
				copies[i].position.set(x, d.y, z);
			}
		},
	};
}
