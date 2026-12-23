// Type G U N to draw or holster the AUG. Click once or hold to fire.
// The round follows the centre of the view. Recoil moves only the model.
import { buildAUG } from "./aug.js";
import { plane } from "./mesh.js";

const { Vector3, Ray, TransformNode, Mesh } = BABYLON;

/** How far the sight can throw a hit. Past this a round is noise and nothing else. */
const RANGE = 90;
/** Rounds in a second while the button is held. */
const PER_SECOND = 8.5;
/** How far back the gun is driven by a shot, in metres, and how fast the spring lets it back. */
const KICK = 0.026;
const RECOVER = 9;
/** How long a spurt hangs in the air, in seconds. */
const SPURT = 0.34;
/** The word that arms the gun, and puts it away again. */
const WORD = ["g", "u", "n"];

export function buildWeapon(scene, mats, { camera, pool, shark, sound, launcher = null, night = () => 0, defeated = () => false } = {}) {
	let armed = false;
	let firing = false;
	let since = 0;
	let kick = 0;
	let flash = 0;
	let step = 0;

	const gun = new TransformNode("gun", scene);
	gun.parent = camera;
	gun.position.set(0.123, -0.168, 0.4);
	gun.rotation.set(0.02, -0.17, -0.036);
	gun.setEnabled(false);
	const finish = buildAUG(scene, gun);
	const sight = document.createElement("div");
	sight.id = "aug-sight";
	sight.hidden = true;
	document.body.append(sight);

	// The muzzle flash: a cross of two thin sheets and a ball, self-lit and orange, alive for two frames. It
	// is not a lamp. A real flash would be a light switching on and off eight times a second, and this renderer
	// would spend the whole frame budget on shadow maps for the pleasure of one orange flicker. A bright quad
	// at the muzzle, over the bloom's threshold, is what the eye is actually looking for.
	const flashNode = new TransformNode("gunFlash", scene);
	flashNode.parent = gun;
	flashNode.position.set(0, 0.028, 0.436);
	flashNode.setEnabled(false);
	for (const [name, opts] of [
		["gunFlash0", { width: 0.18, height: 0.05, rz: 0.4 }],
		["gunFlash1", { width: 0.18, height: 0.05, rz: -0.4 }],
		["gunFlashBall", { width: 0.07, height: 0.07 }],
	]) {
		const mesh = plane(scene, name, { ...opts, bothSides: true, mat: mats.muzzleFlash, parent: flashNode });
		mesh.isPickable = false;
	}

	// Where rounds land. Six marks, reused, so a burst of thirty throws six spurts instead of building thirty
	// meshes in a frame that is already busy. Each carries its own visibility, because one material's alpha is
	// one number written sixty times and this Villa has already learned that lesson once (`src/blood.js`).
	const spurts = [];
	for (let i = 0; i < 6; i++) {
		const mesh = plane(scene, `spurt${i}`, { width: 1, height: 1, bothSides: true, mat: mats.spurtDust });
		mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
		mesh.isVisible = false;
		mesh.isPickable = false;
		spurts.push({ mesh, left: 0, life: SPURT, size: 0.24 });
	}
	let nextSpurt = 0;

	/**
	 * A mark where a round arrived. The material is what says what was struck — water throws pale and bright,
	 * plaster and soil throw dust, a shark throws red — because a spurt the wrong colour is a sticker.
	 */
	function spurt(at, size, which) {
		const s = spurts[nextSpurt];
		nextSpurt = (nextSpurt + 1) % spurts.length;
		s.mesh.position.set(at.x, at.y, at.z);
		s.mesh.material = which;
		s.mesh.isVisible = true;
		s.life = s.left = SPURT * (0.8 + Math.random() * 0.4);
		s.size = size;
		s.mesh.visibility = 1;
	}

	/**
	 * One round: throw the line, ask what it hit, answer, and make the noise. Public through `shoot()` so a
	 * tool can pull the trigger without a hand on it (`tools/shoot.js`).
	 */
	function fire() {
		if (defeated()) return;
		kick = 1;
		flash = 1;
		flashNode.setEnabled(true);
		if (sound) sound.play("shot", camera.position, 1);
		const forward = new Vector3(0, 0, 0);
		// `getDirectionToRef` WRITES INTO the vector you hand it and hands back nothing — measured in this build,
		// where `const f = camera.getDirectionToRef(Vector3.Forward(), new Vector3())` is a `f` of `undefined` and
		// a ray built on it is a ray with no direction at all. One vector per round, reused, and read by name.
		camera.getDirectionToRef(Vector3.Forward(), forward);
		const ray = new Ray(camera.position.clone(), forward, RANGE);
		const hit = scene.pickWithRay(ray, (mesh) => mesh.isVisible && (mesh.isPickable || mesh.metadata?.onBulletHit) && mesh.isEnabled());
		if (!hit || !hit.hit || !hit.pickedPoint) return;
		const p = hit.pickedPoint;
		if (hit.pickedMesh.metadata?.onBulletHit?.(p)) {
			spurt(p, 0.52, mats.spurtBlood);
			return;
		}
		const name = (hit.pickedMesh && hit.pickedMesh.name) || "";
		if (/^shark/i.test(name) && shark && shark.takeHit) {
			shark.takeHit(1, p);
			spurt(p, 0.3, mats.spurtBlood);
			return;
		}
		if (/^(water|pool|splash)/i.test(name) && pool && pool.splash) {
			// A round into the water throws a ring and a crown — and if the animal's back is near the surface
			// under that mark, it throws the animal too (`src/shark.js` says why only a shallow shark can be
			// struck from the bank). The creature under there hears the report whether the line found it or not,
			// and being shot at from a dry deck is its problem to solve.
			if (shark && shark.hitIfNear && shark.hitIfNear(p)) {
				spurt(p, 0.3, mats.spurtBlood);
				return;
			}
			pool.splash(p.x, p.z, { across: 0.26, span: 1.7, show: 0.55, life: 1.7 });
			spurt(p, 0.32, mats.spurtWater);
			return;
		}
		spurt(p, 0.19, mats.spurtDust);
	}

	function setArmed(on) {
		if (armed === on) return;
		armed = on;
		gun.setEnabled(on);
		if (!on) firing = false;
		// The launcher goes away with the gun: `5` is a choice made while a weapon is in your hands, and a tube
		// left across the sight after the gun has been put away is a piece of machinery with no owner.
		if (launcher) launcher.setMode(false);
		// The bolt. There is no such sound in the garden, and the coin is the one voice in the ear that is
		// metal — short and dry enough to pass for a bolt going home at a metre's distance.
		if (on && sound) sound.play("coin", camera.position, 0.6);
	}

	window.addEventListener("keydown", (event) => {
		const key = (event.key || "").toLowerCase();
		// `5` while a weapon is in hand: the gun for the tube and the tube for the gun. One number, one swap, and
		// nothing at all when the visitor is unarmed — a key that does something different depending on what is in
		// your hands is only fair if it does nothing when your hands are empty.
		if (launcher && armed && key === "5") {
			launcher.setMode(launcher.mode !== "rocket");
			// The two weapons do not share the sight: whichever is out is the one the eye sees.
			gun.setEnabled(launcher.mode !== "rocket");
			firing = false;
			return;
		}
		if (key === WORD[step]) {
			step++;
			if (step === WORD.length) {
				step = 0;
				setArmed(!armed);
			}
			return;
		}
		// Wrong letter, start again: the word is a word and not a bag of letters. A typed word that also
		// counts a letter from the middle of itself ("GUGUN" arming a gun) is a word that arms itself by
		// accident on the way to somewhere else.
		step = key === WORD[0] ? 1 : 0;
	});

	const canvas = scene.getEngine().getRenderingCanvas();
	if (canvas) {
		canvas.addEventListener("pointerdown", (event) => {
			if (!armed || defeated() || event.button !== 0) return;
			if (launcher && launcher.rocketOut) {
				// One rocket to a press, and holding the button does nothing further: a launcher that empties
				// itself eight times a second like the gun is a firework display and not a weapon.
				launcher.fire();
				return;
			}
			firing = true;
			since = 0;
			fire();
		});
	}
	// Let go is listened for on the window and not the canvas, for the same reason the drag is: a person who
	// releases the button past the edge of the picture tells the window and not the canvas, and a gun that
	// keeps spraying after that is a gun fired by a bug.
	window.addEventListener("pointerup", (event) => {
		if (event.button === 0) firing = false;
	});
	window.addEventListener("blur", () => { firing = false; });

	return {
		get armed() { return armed; },
		get firing() { return firing; },
		arm: setArmed,
		shoot: fire,
		get spurtsOut() { return spurts.filter((s) => s.left > 0).length; },
		animate(delta) {
			// The marks are wound whether the gun is out or not: a spurt put away mid-air would be a puff
			// frozen on the lawn until the visitor felt like shooting again.
			for (const s of spurts) {
				if (s.left <= 0) continue;
				s.left -= delta;
				const left = Math.max(0, s.left / s.life);
				s.mesh.scaling.setAll(s.size * (1.6 - left * 0.7));
				s.mesh.visibility = left * 0.9;
				if (s.left <= 0) s.mesh.isVisible = false;
			}
			sight.hidden = !armed || defeated() || !!launcher?.rocketOut;
			if (defeated()) firing = false;
			if (!armed) return;
			finish.setFloat("night", night());
			if (launcher && launcher.rocketOut) return; // the tube is fired by the press and not by the clock
			since += Math.min(delta, 0.2);
			const every = 1 / PER_SECOND;
			while (firing && since >= every) {
				since -= every;
				fire();
			}
			if (!firing) since = 0;
			// The kick is a spring: driven back to full in one frame and spent over three, with the gun
			// climbing up the sight as it goes because that is what a gun does in a shoulder.
			kick = Math.max(0, kick - delta * RECOVER);
			flash = Math.max(0, flash - delta * 22);
			if (flash <= 0) flashNode.setEnabled(false);
			gun.position.z = 0.4 - KICK * kick;
			gun.rotation.x = 0.02 - 0.047 * kick;
			flashNode.rotation.z += delta * 26;
			flashNode.scaling.setAll(0.7 + kick * 0.55);
		},
	};
}
