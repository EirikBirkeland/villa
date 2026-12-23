// Press 1 to draw or holster the AUG. Click once or hold to fire.
// The round follows the centre of the view. Recoil moves only the model.
import { buildAUG } from "./aug.js?v=0315";
import { augEffects } from "./aug-effects.js";
import { randomGenerator } from "./noise.js";
import { plane } from "./mesh.js";

const { Vector3, Ray, TransformNode, Mesh } = BABYLON;

/** How far the sight can throw a hit. Past this a round is noise and nothing else. */
const RANGE = 90;
const INTERVAL = 0.08;
/** How long a spurt hangs in the air, in seconds. */
const SPURT = 0.34;

// Num Lock can change the keypad key to End. Some keyboards send only the character.
export function isWeaponKey(event) {
	return event.code === "Digit1" || event.code === "Numpad1" || event.key === "1";
}

export function buildWeapon(scene, mats, { camera, pool, shark, sound, ground, night = () => 0, defeated = () => false } = {}) {
	let armed = false;
	let firing = false;
	const rand = randomGenerator(293);
	let cooldown = 0, rounds = 0, elapsed = 0, raise = 0;
	let kick = 0, speed = 0, climb = 0, roll = 0, side = 0;
	let stride = 0, pace = 0, swayX = 0, swayY = 0;
	let yaw = camera.rotation.y, pitch = camera.rotation.x;
	const last = camera.position.clone();
	let flashAge = 1;

	const gun = new TransformNode("gun", scene);
	gun.parent = camera;
	gun.position.set(0.123, -0.168, 0.4);
	gun.rotation.set(0.02, -0.17, -0.036);
	gun.setEnabled(false);
	const finish = buildAUG(scene, gun);
	const effects = augEffects(scene, camera, gun, mats, finish, ground);
	const sight = document.createElement("div");
	sight.id = "aug-sight";
	sight.hidden = true;
	document.body.append(sight);

	// The hot core and the two side jets sit just beyond the barrel.
	const flashNode = new TransformNode("gunFlash", scene);
	flashNode.parent = gun;
	flashNode.position.set(0, 0.028, 0.452);
	flashNode.setEnabled(false);
	for (const [name, opts] of [
		["gunFlash0", { width: 0.26, height: 0.092, rz: 0.25 }],
		["gunFlash1", { width: 0.165, height: 0.114, rz: -0.53 }],
		["gunFlashBall", { width: 0.115, height: 0.115 }],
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
		rounds++;
		speed = Math.min(100, speed + 81);
		kick += 0.28;
		climb = Math.min(1, climb + 0.32);
		side = (rand() - 0.47) * 0.027;
		roll = roll * 0.48 + 0.02 + 0.032 * rand();
		flashAge = 0;
		flashNode.setEnabled(true);
		flashNode.rotation.z = rand() * Math.PI;
		flashNode.scaling.setAll(0.95 + rand() * 0.47);
		finish.setFloat("flash", 1);
		effects.eject();
		sound?.play("shot", camera.position);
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
		if (pool && hit.pickedMesh === pool.water) {
			// A round into the water throws a ring and a crown — and if the animal's back is near the surface
			// under that mark, it throws the animal too (`src/shark.js` says why only a shallow shark can be
			// struck from the bank). The creature under there hears the report whether the line found it or not,
			// and being shot at from a dry deck is its problem to solve.
			if (shark && shark.hitIfNear && shark.hitIfNear(p)) {
				spurt(p, 0.3, mats.spurtBlood);
				return;
			}
			effects.water(p);
			pool.splash(p.x, p.z, { across: 0.31, span: 1.62, show: 0.86, life: 0.91 });
			spurt(p, 0.32, mats.spurtWater);
			return;
		}
		effects.strike(hit);
		spurt(p, 0.28, mats.spurtDust);
	}

	function setArmed(on) {
		if (armed === on) return;
		armed = on;
		gun.setEnabled(on);
		sight.hidden = !on || defeated();
		firing = false;
		kick = speed = climb = side = roll = pace = swayX = swayY = 0;
		flashAge = 1;
		flashNode.setEnabled(false);
		finish.setFloat("flash", 0);
		effects.light(0, 0);
		if (on) {
			last.copyFrom(camera.position);
			yaw = camera.rotation.y;
			pitch = camera.rotation.x;
			raise = 0;
			sound?.play("augDraw", camera.position);
		}
	}

	window.addEventListener("keydown", (event) => {
		if (!isWeaponKey(event) || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
		if (defeated() || event.target?.isContentEditable || event.target?.closest?.("input:not([type=range]), select, textarea")) return;
		event.preventDefault();
		setArmed(!armed);
	}, { capture: true });

	const canvas = scene.getEngine().getRenderingCanvas();
	if (canvas) {
		canvas.addEventListener("pointerdown", (event) => {
			if (!armed || firing || defeated() || event.button !== 0) return;
			firing = true;
			if (cooldown <= 0) {
				fire();
				cooldown = INTERVAL;
			}
		});
	}
	// Let go is listened for on the window and not the canvas, for the same reason the drag is: a person who
	// releases the button past the edge of the picture tells the window and not the canvas, and a gun that
	// keeps spraying after that is a gun fired by a bug.
	window.addEventListener("pointerup", (event) => {
		if (event.button === 0) firing = false;
	});
	const release = () => { firing = false; };
	window.addEventListener("blur", release);
	window.addEventListener("pointercancel", release);
	document.addEventListener("pointerlockchange", () => {
		if (!document.pointerLockElement) release();
	});

	return {
		get rounds() { return rounds; },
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
			sight.hidden = !armed || defeated();
			if (defeated()) release();
			const dt = Math.min(0.1, Math.max(0, delta));
			effects.step(dt);
			cooldown -= dt;
			if (firing && cooldown <= 0) {
				fire();
				cooldown += INTERVAL;
			}
			cooldown = Math.max(0, cooldown);
			if (!armed) return;

			// Integrate a damped spring in short steps so a single shot still
			// kicks and returns at low frame rates. Only the weapon moves.
			for (let left = dt; left > 0; left -= 0.004) {
				const h = Math.min(0.004, left);
				speed -= (74 * speed + 2540 * kick) * h;
				kick += speed * h;
			}
			climb *= Math.exp(-5 * dt);
			roll *= Math.exp(-15 * dt);
			elapsed += dt;
			raise = Math.min(1, raise + dt / 0.24);
			const draw = (1 - raise) ** 3;
			const distance = Math.hypot(camera.position.x - last.x, camera.position.z - last.z);
			last.copyFrom(camera.position);
			pace += (Math.min(1, distance / Math.max(0.001, dt * 4)) - pace) * (1 - Math.exp(-10 * dt));
			stride += Math.min(distance, 0.4) * 3.12;
			const lag = Math.exp(-14 * dt);
			const limit = x => Math.min(0.018, Math.max(-0.018, x));
			swayX = limit(swayX * lag + 0.12 * (yaw - camera.rotation.y));
			swayY = limit(swayY * lag + 0.10 * (camera.rotation.x - pitch));
			yaw = camera.rotation.y;
			pitch = camera.rotation.x;
			gun.position.set(
				0.123 + swayX + 0.006 * Math.sin(stride) * pace + side * kick * 0.45,
				-0.168 + swayY + 0.005 * Math.cos(stride * 2) * pace + 0.0014 * Math.sin(elapsed * 2.4) + 0.009 * kick - 0.23 * draw,
				0.4 - 0.033 * kick - 0.013 * climb - 0.07 * draw
			);
			gun.rotation.set(
				0.02 - 0.068 * kick - 0.041 * climb + 0.48 * draw,
				-0.17 + side * kick + 0.004 * climb,
				-0.036 - roll - 0.32 * draw + 0.012 * pace * Math.cos(stride)
			);
			finish.setFloat("night", night());
			const power = Math.exp(-flashAge * 84);
			finish.setFloat("flash", power);
			effects.light(power, rounds);
			flashNode.setEnabled(flashAge < 0.019);
			flashAge += dt;
		},
	};
}
