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
		[0.77, "#75cd2272"],
		[1, "#22440000"],
	]) {
		sheen.addColorStop(t, value);
	}
	ctx.fillStyle = sheen;
	ctx.fillRect(-256, -256, 512, 512);
	for (let i = 0; i < 369; i++) {
		ctx.beginPath();
		ctx.strokeStyle = i % 4 ? "#97ff464a" : "#beff73a6";
		ctx.lineWidth = 0.25 + (i % 7) * 0.137;
		const a = i * 2.4;
		ctx.arc(0, 0, 119 + 113 * (0.5 + 0.5 * Math.sin(12 * i)), a, a + 0.04 + 0.123 * Math.sin(i) ** 2);
		ctx.stroke();
	}
	tile.hasAlpha = true;
	tile.update();
	foam.diffuseTexture = tile;
	foam.emissiveColor = new Color3(0.65, 1, 0.5);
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
	motes.color1 = new BABYLON.Color4(0.63, 1, 0.05, 0.9);
	motes.color2 = new BABYLON.Color4(0.1, 0.9, 0.48, 0.85);
	motes.colorDead = new BABYLON.Color4(0.28, 0.62, 0, 0);
	motes.minSize = 0.022;
	motes.maxSize = 0.15;
	motes.minLifeTime = 0.6;
	motes.maxLifeTime = 2.3;
	motes.minEmitPower = 0.51;
	motes.maxEmitPower = 2.5;
	motes.updateSpeed = 0.0167;
	return {
		begin() {
			wake.setEnabled(true);
			motes.start();
		},
		step(t, strength) {
			const pulse = 0.5 + 0.5 * Math.cos(t * 4.4);
			wake.visibility = strength * (0.77 + pulse * 0.22);
			wake.scaling.set(0.93 + 0.05 * pulse, 1, 0.97 - 0.03 * pulse);
			motes.emitRate = strength * (t < 6 ? 230 : 71);
		},
		end() {
			wake.setEnabled(false);
			motes.stop();
			motes.reset();
		},
	};
}

export function springSeal(scene, camera, mats, sound, pool, switches, pipeline) {
	const image = pipeline.imageProcessing;
	let effects, look;
	const pad = seal(scene, mats);
	const hint = document.getElementById("hint");
	let hintDisplay = "",
		startedAt = 0;
	const caption = document.createElement("div");
	caption.style.cssText =
		"position:fixed;bottom:10%;left:50%;transform:translateX(-50%);font:clamp(14px,1.3vw,22px) Georgia,serif;color:#ffedc6;text-align:center;background:linear-gradient(90deg,transparent,#0a120ee8 12% 88%,transparent);padding:14px 6vw;max-width:95%;width:max-content;pointer-events:none;z-index:6;letter-spacing:.035em";
	caption.hidden = true;
	document.body.append(caption);
	function say(text) {
		if (caption.textContent === text) return;
		caption.textContent = text;
		caption.style.bottom = state === "rest" ? "78%" : "10%";
		caption.hidden = !text;
	}
	let state = "rest",
		model,
		score,
		gain,
		clock = 0,
		source,
		ring = 0,
		near = false,
		inside = false;
	const preview = switches.get("warden") === "preview";
	let invitation = switches.has("summon");
	const fixed = switches.has("still");
	let generation = 0;
	async function wake() {
		if (state !== "rest") return;
		const request = ++generation;
		state = "calling";
		invitation = false;
		hintDisplay = hint.style.display;
		hint.style.display = "none";
		if (!preview) say("A forest god bound a guardian to this spring.");
		const ctx = sound && !preview ? sound.arm("seal") : null;
		if (ctx) {
			ctx.resume();
			if (!score)
				score = fetch(new URL("../sounds/root-well.mp3", import.meta.url))
					.then((response) => response.arrayBuffer())
					.then((data) => ctx.decodeAudioData(data))
					.catch((error) => {
						console.warn("Spring score", error);
						score = null;
						return null;
					});
		}
		try {
			const { buildWarden } = await import("./spring-warden.js");
			if (generation !== request) return;
			if (!model) model = buildWarden(scene);
			model.root.setEnabled(false);
			const track = await score;
			if (generation !== request) return;
			if (!effects) effects = well(scene, pool);
			look = { exposure: image.exposure, vignette: image.vignetteWeight };
			effects.begin();
			clock = preview ? 9 : 0;
			state = "awake";
			ring = 0;
			if (track) {
				source = ctx.createBufferSource();
				source.buffer = track;
				gain = ctx.createGain();
				gain.gain.value = 0.74;
				source.connect(gain);
				sound.connectToMaster(gain);
				const bus = gain;
				source.onended = () => bus.disconnect();
				startedAt = ctx.currentTime;
				source.start();
			}
		} catch (error) {
			console.warn("Spring guardian", error);
			sleep();
		}
	}
	function sleep() {
		if (state === "rest") return;
		hint.style.display = hintDisplay;
		generation++;
		state = "rest";
		if (model) model.root.setEnabled(false);
		if (effects) effects.end();
		if (look) {
			image.exposure = look.exposure;
			image.vignetteWeight = look.vignette;
			look = null;
		}
		if (source) {
			const end = source.context.currentTime + 0.28;
			gain.gain.linearRampToValueAtTime(0, end);
			source.stop(end);
			source = null;
		}
		say("");
	}
	function key(e) {
		if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
		if (e.code === "KeyJ") {
			if (state === "rest" && camera.position.y > -1) wake();
			else sleep();
		}
		if (e.code === "KeyR" && state !== "rest") sleep();
	}
	window.addEventListener("keydown", key);
	scene.onDisposeObservable.add(() => {
		sleep();
		caption.remove();
		window.removeEventListener("keydown", key);
	});
	if (preview) wake();
	const smooth = (t) => {
		const x = Math.min(1, Math.max(0, t));
		return x * x * (3 - 2 * x);
	};
	function step(dt) {
		const pos = camera.position;
		const distance = Math.hypot(pos.x - centre.x, pos.z - centre.z);
		near = pos.y > 0.22 && pos.y < 2.1 && distance < 2.45;
		const contact = near && distance < 0.63;
		if (contact && !inside && !fixed && state === "rest") wake();
		inside = contact;
		if (pos.y < -1 && state !== "rest") sleep();
		if (state === "rest") {
			if (!fixed) say((near || invitation) && pos.y > 0 ? "Seal of the Spring   ·   J to awaken the guardian" : "");
			pad.emissiveColor.set(0.16, 0.11, 0.055);
			return;
		}
		if (state === "calling") return;
		if (!preview) {
			if (source && source.context.state === "running") clock = source.context.currentTime - startedAt;
			else clock += Math.min(dt, 0.25);
		}
		const t = clock;
		if (t >= 49.1) {
			sleep();
			return;
		}
		if (!preview)
			say(
				t < 2.9
					? "A forest god bound a guardian to this spring."
					: t < 5.4
					? "You have broken the seal."
					: t < 9
					? "WARDEN OF THE SPRING    ·    J to dismiss"
					: t > 44
					? "The spring falls silent."
					: ""
			);
		pad.emissiveColor.set(0.7, 1.6 + 0.4 * Math.sin(5 * t), 0.17);
		const lift = smooth((t - 2.25) / 3.6) * (1 - smooth((t - 42.7) / 3.7));
		// The lead enters after four bars at 168 beats per minute.
		const beat = (t * 168) / 60;
		const surge = Math.pow(Math.max(0, Math.cos((beat * turn) / 16)), 5);
		const strength = smooth(t / 2.85) * (1 - smooth((t - 44) / 4));
		image.exposure = look.exposure * (1 - 0.29 * strength);
		image.vignetteWeight = look.vignette + 1.3 * strength;
		effects.step(t, strength);
		const root = model.root;
		root.setEnabled(lift > 0);
		root.position.set(0.36 * Math.sin(t * 0.69), -7.8 * (1 - lift) + 0.025, 4.47 + 0.16 * Math.cos(t * 0.81) + 0.21 * surge);
		root.rotation.y = 0.105 * Math.sin(0.72 * t);
		model.animate(t, surge);
		ring -= dt;
		if (ring <= 0 && !preview) {
			ring = lift < 1 ? 0.12 : 0.42;
			pool.splash(root.position.x + 2.3 * Math.sin(t * 8), 4.6 + 1.2 * Math.cos(t * 6), {
				across: 0.32,
				span: 2.85,
				life: 1.65,
				show: 0.8,
			});
		}
	}
	return {
		step,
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
}
