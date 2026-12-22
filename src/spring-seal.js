import { guardianIntroduction } from "./guardian-introduction.js";
import { springSpray } from "./spring-spray.js";
import { decodeScore, duration, guardianModule, original, retire, scoreInfo, variants, wardenInfo } from "./guardian-library.js";
import { buildWarden } from "./spring-warden.js";
// The story of this spring belongs to Baan Kaew.
const { Vector3, Color3, MeshBuilder, StandardMaterial, DynamicTexture } = BABYLON;
const turn = Math.PI * 2;
const centre = new Vector3(0, 0.155, 13.45);

function seal(scene, mats) {
	const bronze = MeshBuilder.CreateCylinder("SpringSealRim", { height: 0.025, diameter: 1.42, tessellation: 96 }, scene);
	bronze.position.copyFrom(centre);
	bronze.material = mats.roofBronze;
	bronze.receiveShadows = true;
	const disc = MeshBuilder.CreateGround("SpringSeal", { width: 1.4, height: 1.4 }, scene);
	disc.position.copyFrom(centre);
	disc.position.y += 0.014;
	const mat = new StandardMaterial("Inlaid brass", scene);
	const tile = new DynamicTexture("Seal engraving", 1024, scene, true);
	const pen = tile.getContext();
	pen.translate(512, 512);
	pen.fillStyle = "#112b29";
	pen.beginPath();
	pen.arc(0, 0, 509, 0, turn);
	pen.fill();
	pen.strokeStyle = "#dba85e";
	pen.lineCap = "round";
	for (const r of [505, 483, 405, 391, 330]) {
		pen.lineWidth = r === 505 ? 18 : 6;
		pen.beginPath();
		pen.arc(0, 0, r, 0, turn);
		pen.stroke();
	}
	for (let i = 0; i < 32; i++) {
		pen.rotate(turn / 32);
		pen.lineWidth = 6;
		pen.stroke(new Path2D("M0 410 Q-56 439 0 478 Q56 439 0 410 M0 365 L0 340"));
	}
	pen.fillStyle = "#ebbd6d";
	function bead(x, y, w, h, tilt = 0) {
		pen.beginPath();
		pen.ellipse(x, y, w, h, tilt, 0, turn);
		pen.fill();
	}
	for (const side of [-1, 1]) {
		pen.save();
		pen.scale(side, 1);
		pen.lineWidth = 14;
		for (let leg = 0; leg < 4; leg++) {
			const y = leg * 40 - 42;
			pen.beginPath();
			pen.moveTo(48, y);
			pen.lineTo(105, y - 20);
			pen.lineTo(168, y + 20);
			pen.lineTo(202, y + 15);
			pen.stroke();
		}
		pen.stroke(new Path2D("M 35 -56 L95 -121 L136 -98 L177 -143"));
		pen.fill(new Path2D("M165 -100 Q273 -170 144 -255 L181 -181 L104 -218 Q99 -136 165 -100"));
		pen.restore();
	}
	for (let i = 0; i < 6; i++) bead(0, -70 + 32 * i, 68 - i * 4, 14);
	for (let i = 0; i < 7; i++) bead(98 - 98 * Math.cos(i * 0.4), 100 + 129 * Math.sin(i * 0.4), 16, 23, -i * 0.4);
	pen.fill(new Path2D("M160 210 Q240 202 238 100 L179 139 Z"));
	pen.fillStyle = "#adff4a";
	bead(-22, -81, 13, 8);
	bead(22, -81, 13, 8);
	tile.hasAlpha = true;
	tile.update();
	mat.diffuseTexture = tile;
	mat.useAlphaFromDiffuseTexture = true;
	mat.emissiveTexture = tile;
	mat.emissiveColor = new Color3(0.16, 0.11, 0.055);
	disc.material = mat;
	disc.receiveShadows = true;
	disc.isPickable = bronze.isPickable = false;
	return mat;
}

// A shadow on the water surrounded by a luminous wake. Draw the two
// ellipses on a single sheet so the edge fades out before the coping.
function well(scene, pool) {
	let spray;
	const wake = MeshBuilder.CreateGround("SpringWake", { width: 9.92, height: 4.92 }, scene);
	wake.position.set(0, pool.bounds.waterY + 0.012, 4.6);
	wake.alphaIndex = Infinity;
	wake.isPickable = false;
	const foam = new StandardMaterial("WellLight", scene);
	const tile = new DynamicTexture("Wake", { width: 1024, height: 512 }, scene, true);
	const ctx = tile.getContext();
	ctx.translate(512, 256);
	ctx.scale(2, 1);
	const sheen = ctx.createRadialGradient(0, 0, 0, 0, 0, 254);
	for (const [t, value] of [
		[0, "#020909f8"],
		[0.42, "#031817f0"],
		[0.63, "#296515cb"],
		[0.77, "#6db45252"],
		[1, "#22440000"],
	]) {
		sheen.addColorStop(t, value);
	}
	ctx.fillStyle = sheen;
	ctx.fillRect(-256, -256, 512, 512);
	for (let i = 0; i < 369; i++) {
		ctx.beginPath();
		ctx.strokeStyle = i % 4 ? "#bbef6740" : "#beff73a6";
		ctx.lineWidth = 0.25 + (i % 7) * 0.137;
		const a = i * 2.4;
		ctx.arc(0, 0, 119 + 113 * (0.5 + 0.5 * Math.sin(12 * i)), a, a + 0.04 + 0.123 * Math.sin(i) ** 2);
		ctx.stroke();
	}
	tile.hasAlpha = true;
	tile.update();
	foam.diffuseTexture = tile;
	foam.emissiveColor = new Color3(0.58, 0.76, 0.5);
	foam.backFaceCulling = false;
	foam.disableLighting = true;
	foam.useAlphaFromDiffuseTexture = true;
	wake.material = foam;
	const spark = new DynamicTexture("Spore", 64, scene, true);
	const brush = spark.getContext();
	const halo = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
	halo.addColorStop(0, "#ffffff");
	halo.addColorStop(0.17, "#ffffffbd");
	halo.addColorStop(1, "#ffffff00");
	brush.fillStyle = halo;
	brush.fillRect(0, 0, 64, 64);
	spark.hasAlpha = true;
	spark.update();
	const motes = new BABYLON.ParticleSystem("Spring spores", 480, scene);
	motes.particleTexture = spark;
	motes.emitter = new Vector3(0, 0, 4.6);
	motes.minEmitBox = new Vector3(-3.8, 0, -1.8);
	motes.maxEmitBox = new Vector3(3.8, 0, 1.8);
	motes.direction1 = new Vector3(-0.38, 1, -0.32);
	motes.direction2 = new Vector3(0.38, 1, 0.32);
	motes.color1 = new BABYLON.Color4(0.74, 1, 0.29, 0.64);
	motes.color2 = new BABYLON.Color4(0.12, 0.66, 0.49, 0.55);
	motes.colorDead = new BABYLON.Color4(0.28, 0.62, 0, 0);
	motes.minSize = 0.022;
	motes.maxSize = 0.081;
	motes.minLifeTime = 0.6;
	motes.maxLifeTime = 2.3;
	motes.minEmitPower = 0.51;
	motes.maxEmitPower = 2.5;
	motes.updateSpeed = 0.0167;
	return {
		begin(colour = wardenInfo.color) {
			const tone = Color3.FromHexString(colour);
			if (colour !== wardenInfo.color) {
				spray ??= springSpray(scene, pool);
				spray.tint(tone);
			}
			motes.color1.set(tone.r, tone.g, tone.b, 0.72);
			motes.color2.set(tone.r * 0.5, tone.g * 0.7, tone.b, 0.55);
			motes.colorDead.set(tone.r * 0.4, tone.g * 0.7, tone.b * 0.7, 0);
			foam.emissiveColor.copyFrom(tone);
			if (colour === wardenInfo.color) {
				motes.color1.set(0.74, 1, 0.29, 0.64);
				motes.color2.set(0.12, 0.66, 0.49, 0.55);
				motes.colorDead.set(0.28, 0.62, 0, 0);
				foam.emissiveColor.set(0.58, 0.76, 0.5);
			}
			wake.setEnabled(true);
			motes.start();
		},
		step(t, strength, splashing = false) {
			if (splashing) spray?.step(t);
			const pulse = 0.5 + 0.5 * Math.cos(t * 4.4);
			wake.visibility = strength * (0.77 + pulse * 0.22);
			wake.scaling.set(0.93 + 0.05 * pulse, 1, 0.97 - 0.03 * pulse);
			motes.emitRate = strength * (t < 6 ? 230 : 71);
		},
		end() {
			spray?.step(0);
			wake.setEnabled(false);
			motes.stop();
			motes.reset();
		},
	};
}

export function springSeal(scene, camera, mats, sound, pool, switches, pipeline) {
	const image = pipeline.imageProcessing;
	let effects, lighting;
	let strength = 0;

	// Changing the pipeline configuration each frame rebuilds post-processing
	// during the rise and retreat. Override just the two uniforms after Babylon
	// binds its defaults. Removing the observer restores the live garden lighting.
	function shadeSpring(effect) {
		const { r, g, b } = image.vignetteColor;
		effect.setFloat("exposureLinear", image.exposure * (1 - 0.29 * strength));
		if (image.vignetteEnabled) {
			effect.setFloat4("vignetteSettings2", r, g, b, -2 * (image.vignetteWeight + 1.3 * strength));
		}
	}
	const pad = seal(scene, mats);
	const intro = guardianIntroduction();
	let name = wardenInfo.name, startedAt = 0;
	let state = "rest",
		model,
		score,
		gain,
		clock = 0,
		source,
		ring = 0,
		inside = false;
	const preview = switches.get("warden") === "preview";
	const fixed = switches.has("still");
	let decoder, warden, firstScore;
	let selected = original, music = original, bpm = wardenInfo.bpm, colour = wardenInfo.color;
	let pending = 0, request = 0, problem = "";

	async function prepare(audioDecoder, render) {
		decoder = audioDecoder;
		const track = decodeScore(decoder, original).catch(error => console.warn("Spring score", error));
		model = warden = await buildWarden(scene);
		effects = well(scene, pool);
		const position = camera.position.clone();
		const rotation = camera.rotation.clone();
		try {
			camera.position.set(0, 1.74, 14.86);
			camera.rotation.set(-0.135, Math.PI, 0);
			model.root.position.set(0, 0, 4.47);
			model.root.setEnabled(true);
			model.animate(9, 0);
			effects.begin();
			effects.step(9, 1);
			await render();
		} finally {
			model.root.setEnabled(false);
			effects.end();
			camera.position.copyFrom(position);
			camera.rotation.copyFrom(rotation);
		}
		score = firstScore = await track;
		if (preview && !variants.includes(switches.get("guardian"))) wake(9, true);
	}

	function silence() {
		if (!source) return;
		const now = source.context.currentTime;
		gain.gain.cancelScheduledValues(now);
		gain.gain.setValueAtTime(gain.gain.value, now);
		gain.gain.linearRampToValueAtTime(0, now + 0.08);
		source.stop(now + 0.08);
		source = null;
	}

	function startAudio() {
		silence();
		if (!sound || state !== "awake" || !score) return;
		const ctx = sound.arm("seal");
		if (!ctx) return;
		ctx.resume();
		source = ctx.createBufferSource();
		source.buffer = score;
		gain = ctx.createGain();
		const now = ctx.currentTime;
		gain.gain.setValueAtTime(0, now);
		gain.gain.linearRampToValueAtTime(0.74, now + 0.04);
		source.connect(gain);
		sound.connectToMaster(gain);
		const bus = gain;
		source.onended = () => bus.disconnect();
		startedAt = now - clock;
		source.start(now, clock);
	}

	function wake(offset = 0, pose = false) {
		if (state === "rest") {
			document.body.classList.add("summoning");
			lighting = image.onBeforeRenderObservable.add(shadeSpring);
			effects.begin(colour);
		}
		clock = offset;
		state = pose ? "preview" : "awake";
		ring = 0;
		startAudio();
	}

	function sleep() {
		pending = 0;
		if (state === "rest") return;
		document.body.classList.remove("summoning");
		intro.hide();
		state = "rest";
		model.root.setEnabled(false);
		effects.end();
		image.onBeforeRenderObservable.remove(lighting);
		lighting = null;
		strength = 0;
		silence();
	}

	// A new selection supersedes an unfinished load. Keep playing the old
	// choice until both the score and the sculpture are ready for the cut.
	async function play(id, trackId = id, offset = 0, pose = false) {
		const ticket = pending = ++request;
		problem = "";
		let next;
		try {
			if (!pose && sound) sound.arm("seal")?.resume();
			const [creature, song, buffer] = await Promise.all([
				guardianModule(id), scoreInfo(trackId),
				trackId === music ? score : trackId === original ? firstScore : decodeScore(decoder, trackId),
			]);
			if (pending !== ticket) return false;
			if (id !== selected && id !== original) {
				next = await creature.buildGuardian(scene);
				next.root.setEnabled(false);
				for (const mesh of next.root.getChildMeshes()) mesh.isPickable = false;
				if (pending !== ticket) {
					retire(next);
					return false;
				}
			}
			// A/B during a phrase retains the playhead. Switching just the
			// recording leaves the pose, ripples and particles uninterrupted.
			const start = offset === null && state === "awake" ? clock : offset ?? 0;
			if (id !== selected) {
				sleep();
				if (model !== warden) retire(model);
				model = next || warden;
			}
			selected = id;
			name = creature.info.name;
			music = trackId;
			score = buffer;
			bpm = song.bpm;
			colour = creature.info.color;
			wake(start, pose);
			return true;
		} catch (error) {
			if (ticket !== request || scene.isDisposed) return false;
			problem = "Could not load this guardian or score. Try again.";
			console.error("Spring guardian", id, trackId, error);
			return false;
		} finally {
			if (pending === ticket) pending = 0;
		}
	}
	function key(e) {
		if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
		if (e.code === "KeyJ") {
			if (!pending && state !== "awake" && camera.position.y > -1) wake();
			else sleep();
		}
		if (e.code === "KeyR") sleep();
	}
	window.addEventListener("keydown", key);
	scene.onDisposeObservable.add(() => {
		sleep();
		window.removeEventListener("keydown", key);
	});
	const smooth = (t) => {
		const x = Math.min(1, Math.max(0, t));
		return x * x * (3 - 2 * x);
	};
	function step(dt) {
		const pos = camera.position;
		const distance = Math.hypot(pos.x - centre.x, pos.z - centre.z);
		const contact = pos.y > 0.22 && pos.y < 2.1 && distance < 0.63;
		// The whole foot must clear the rim before a new approach can
		// interrupt a performance. Turning on the spot never redraws it.
		if (contact && !inside && !fixed && !pending) player.onPlate();
		inside = contact || (inside && distance < 1.15);
		if (pos.y < -1 && (pending || state !== "rest")) sleep();
		if (state === "rest") {
			pad.emissiveColor.set(0.16, 0.11, 0.055);
			return;
		}
		if (state === "awake") {
			if (source && source.context.state === "running") clock = source.context.currentTime - startedAt;
			else clock += Math.min(dt, 0.25);
		}
		const t = clock;
		intro.update(selected, name, state === "awake" ? t : 0);
		if (t >= duration) {
			if (pending) return;
			sleep();
			player.onFinish?.();
			return;
		}
		pad.emissiveColor.set(0.7, 1.6 + 0.4 * Math.sin(5 * t), 0.17);
		const lift = smooth((t - 2.25) / 3.6) * (1 - smooth((t - 42.7) / 3.7));
		// Accent each sixteen-beat phrase in the selected score.
		const beat = (t * bpm) / 60;
		const surge = Math.pow(Math.max(0, Math.cos((beat * turn) / 16)), 5);
		strength = smooth(t / 2.85) * (1 - smooth((t - 44) / 4));
		effects.step(t, strength, selected !== original);
		const root = model.root;
		root.setEnabled(lift > 0);
		root.position.set(0.36 * Math.sin(t * 0.69), -7.8 * (1 - lift) + 0.025, 4.47 + 0.16 * Math.cos(t * 0.81) + 0.21 * surge);
		root.rotation.y = 0.105 * Math.sin(0.72 * t);
		model.animate(t, surge);
		ring -= dt;
		if (ring <= 0 && state === "awake") {
			ring = lift < 1 ? 0.12 : 0.42;
			pool.splash(root.position.x + 2.3 * Math.sin(t * 8), 4.6 + 1.2 * Math.cos(t * 6), {
				across: 0.32,
				span: 2.85,
				life: 1.65,
				show: 0.8,
			});
		}
	}
	const player = {
		onPlate: wake,
		onFinish: null,
		prepare,
		step,
		play,
		stop: sleep,
		get selected() { return selected; },
		get music() { return music; },
		get loading() { return !!pending; },
		get problem() { return problem; },
		get state() {
			return state;
		},
		get time() {
			return clock;
		},
		get triangles() {
			return model ? model.triangles : 0;
		},
	};
	return player;
}
