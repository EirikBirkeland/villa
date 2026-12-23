import { randomGenerator } from "./noise.js";

const { Color3, MeshBuilder, StandardMaterial, DynamicTexture, TransformNode } = BABYLON;
const turn = 2 * Math.PI;

// A broken arc and a folded stroke inlaid in the stone. This is a sign
// invented for the spring, with no translation or pictorial subject.
function glyph(pen) {
	const gold = pen.createLinearGradient(-111, -212, 81, 236);
	for (const [stop, color] of [
		[0, "#b17532"],
		[0.21, "#fff1b6"],
		[0.36, "#c48032"],
		[0.57, "#f9d68a"],
		[0.77, "#af702b"],
		[1, "#ffdc91"],
	])
		gold.addColorStop(stop, color);
	const inlay = new Path2D(
		[
			// The small suspended disc and the open arc underneath it.
			"M-34 -197 A34 34 0 1 0 34 -197 A34 34 0 1 0 -34 -197 Z",
			"M-124 -219 C-95 -90 69 -85 137 -222 C122 -130 38 -79 -34 -90 C-101 -100 -126 -161 -124 -219 Z",
			// A tapered reed doubles back on itself, leaving an open channel.
			"M-196 -59 L115 -59 L88 -30 L29 -30 L29 76 L-4 108 L-4 -30 L-129 -30 L-98 3 L-137 3 Z",
			"M-94 38 L-60 38 L-60 121 L155 -79 L192 -79 L46 61 L46 161 L-37 239 L-37 202 L15 152 L15 91 L-94 194 Z",
			// Two short cuts end the stroke.
			"M85 64 L111 39 L111 137 L85 162 Z M141 11 L161 -8 L161 85 L141 104 Z",
		].join(" ")
	);
	pen.save();
	pen.lineJoin = "miter";
	pen.miterLimit = 2;
	pen.strokeStyle = "#020f11";
	pen.lineWidth = 12;
	pen.stroke(inlay);
	pen.strokeStyle = "#f9dc94";
	pen.lineWidth = 3;
	pen.stroke(inlay);
	pen.fillStyle = gold;
	pen.fill(inlay);
	pen.strokeStyle = "#93551e";
	pen.lineWidth = 2;
	pen.stroke(new Path2D("M-23 -197 A23 23 0 1 0 23 -197 A23 23 0 1 0 -23 -197 Z M-157 -45 H4 M-79 157 L131 -41"));
	pen.restore();
}

// A stone sliding in a narrow socket, then hitting the stop. The short bursts
// of grit and the low knock share the game's volume and mute controls.
const pressTime = 0.225,
	releaseTime = 0.32;
function movement(ctx, down) {
	const rate = ctx.sampleRate,
		rand = randomGenerator(down ? 705 : 706);
	const end = down ? pressTime : releaseTime;
	const buffer = ctx.createBuffer(1, Math.ceil(rate * (end + 0.29)), rate);
	const samples = buffer.getChannelData(0);
	let low = 0,
		high = 0;
	const knock = (u, pitch) =>
		u < 0
			? 0
			: Math.exp(-21 * u) *
				(0.31 * Math.sin(turn * pitch * u * (1 - 0.44 * u)) +
					0.13 * Math.sin(turn * pitch * 1.81 * u) +
					0.1 * Math.sin(turn * pitch * 3.17 * u) +
					1.16 * high * Math.exp(-86 * u) +
					1.25 * low);
	for (let i = 0; i < samples.length; i++) {
		const t = i / rate,
			x = Math.min(1, t / end);
		const noise = 2 * rand() - 1;
		low += 0.031 * (noise - low);
		high += 0.24 * (noise - high);
		const scrape = Math.sin(Math.PI * x) * (0.74 + 0.16 * Math.sin(107 * t) + 0.1 * Math.cos(241 * t));
		const grit = (1.07 * low + 0.13 * high + 0.011 * noise) * scrape * (0.79 + 0.21 * Math.cos(53 * t + 16 * t * t));
		samples[i] =
			(down ? 0.76 : 0.36) *
			(grit +
				0.36 * knock(t, 133) +
				knock(t - end, down ? 83 : 109) +
				0.24 * knock(t - end - 0.046, 172) +
				0.11 * knock(t - end - 0.089, 144));
	}
	return buffer;
}

export function springPlate(scene, centre, sound) {
	const fixed = new TransformNode("Spring seal surround", scene);
	fixed.position.copyFrom(centre);
	const piston = new TransformNode("Spring seal piston", scene);
	piston.parent = fixed;
	function trim(parent, name, radius, height, top, brass) {
		const mesh = MeshBuilder.CreateCylinder(name, { height, diameter: radius * 2, tessellation: 128 }, scene);
		mesh.position.y = top - height / 2;
		mesh.parent = parent;
		mesh.isPickable = false;
		mesh.material = brass;
	}
	function material(name, hex) {
		const mat = new StandardMaterial(name, scene);
		mat.diffuseColor = Color3.FromHexString(hex);
		mat.disableLighting = true;
		mat.emissiveColor = mat.diffuseColor.scale(0.71);
		mat.specularColor.set(0.14, 0.099, 0.042);
		return mat;
	}
	const brass = material("Seal edge", "#a87329");
	const stone = material("Greenstone", "#152b25");
	const dark = material("Socket", "#070e0d");
	// A hollow rim leaves room for the centre to drop below its upper edge.
	const rim = MeshBuilder.CreateLathe(
		"SpringSealRim",
		{
			shape: [
				[0.542, 0.007],
				[0.542, 0.048],
				[0.55, 0.053],
				[0.705, 0.053],
				[0.715, 0.042],
				[0.715, -0.014],
			].map(([r, y]) => new BABYLON.Vector3(r, y, 0)),
			tessellation: 144,
			sideOrientation: BABYLON.Mesh.DOUBLESIDE,
		},
		scene
	);
	rim.parent = fixed;
	rim.material = brass;
	rim.isPickable = false;
	trim(fixed, "Recess", 0.55, 0.019, 0.009, dark);
	trim(piston, "Plunger", 0.519, 0.109, -0.004, stone);
	trim(piston, "Bevel", 0.521, 0.014, -0.002, brass);
	function inlay(parent, name, radius, y, draw) {
		const tile = new DynamicTexture(name, 1024, scene, true);
		const pen = tile.getContext();
		pen.translate(512, 512);
		pen.lineCap = pen.lineJoin = "round";
		pen.fillStyle = "#112b29";
		pen.fillRect(-512, -512, 1024, 1024);
		draw(pen);
		tile.hasAlpha = parent === fixed;
		tile.update();
		tile.anisotropicFilteringLevel = 8;
		const mat = material(name, "#ffffff");
		mat.disableLighting = false;
		mat.diffuseTexture = mat.emissiveTexture = tile;
		if (tile.hasAlpha) {
			mat.useAlphaFromDiffuseTexture = true;
			mat.transparencyMode = BABYLON.Material.MATERIAL_ALPHATEST;
		}
		const mesh = MeshBuilder.CreateDisc(name, { radius, tessellation: 144 }, scene);
		mesh.rotation.x = Math.PI / 2;
		mesh.parent = parent;
		mesh.position.y = y;
		mesh.material = mat;
		mesh.isPickable = false;
		return mat;
	}
	const surround = inlay(fixed, "Seal border", 0.704, 0.054, (pen) => {
		pen.save();
		pen.globalCompositeOperation = "destination-out";
		pen.beginPath();
		pen.arc(0, 0, 398, 0, turn);
		pen.fill();
		pen.restore();
		pen.strokeStyle = "#dba85e";
		for (const r of [505, 483, 405]) {
			pen.lineWidth = r === 505 ? 14 : 6;
			pen.beginPath();
			pen.arc(0, 0, r, 0, turn);
			pen.stroke();
		}
		pen.lineWidth = 6;
		for (let i = 0; i < 32; i++) {
			pen.rotate(turn / 32);
			pen.stroke(new Path2D("M0 410 Q-56 439 0 478 Q56 439 0 410"));
		}
	});
	const face = inlay(piston, "SpringSeal", 0.518, 0, (pen) => {
		pen.scale(512 / 377, 512 / 377);
		const gradient = pen.createRadialGradient(0, 0, 45, 0, 0, 370);
		gradient.addColorStop(0, "#19433b");
		gradient.addColorStop(1, "#071d1e");
		pen.fillStyle = gradient;
		pen.fillRect(-380, -380, 760, 760);
		pen.strokeStyle = "#dba85e";
		for (const r of [373, 330]) {
			pen.lineWidth = 5;
			pen.beginPath();
			pen.arc(0, 0, r, 0, turn);
			pen.stroke();
		}
		for (let i = 0; i < 32; i++) {
			pen.rotate(turn / 32);
			pen.stroke(new Path2D("M0 363 L0 340"));
		}
		glyph(pen);
		// Weather both the dark stone and the gold leaf.
		const rand = randomGenerator(543);
		for (let n = 0; n < 15500; n++) {
			pen.fillStyle = n % 3 ? "#06151924" : "#c3b47518";
			pen.fillRect(750 * rand() - 375, 750 * rand() - 375, 0.6 + 2 * rand(), 0.6 + 2 * rand());
		}
	});
	const clunks = new Map();
	let travel = 0,
		held = false;
	piston.position.y = 0.119;
	return (contact, dt) => {
		if (contact !== held) {
			held = contact;
			const ctx = sound?.arm("seal");
			if (ctx) {
				if (!clunks.has(held)) clunks.set(held, movement(ctx, held));
				const source = ctx.createBufferSource();
				source.buffer = clunks.get(held);
				sound.connectToMaster(source);
				source.start();
			}
		}
		travel = Math.max(0, Math.min(1, travel + dt / (held ? pressTime : -releaseTime)));
		const press = travel * travel * (3 - 2 * travel);
		piston.position.y = 0.119 - 0.096 * press;
		face.emissiveColor.set(0.23 + 0.41 * press, 0.2 + 0.7 * press, 0.155 + 0.21 * press);
		surround.emissiveColor.set(0.23 + 0.16 * press, 0.2 + 0.24 * press, 0.155 + 0.04 * press);
	};
}
