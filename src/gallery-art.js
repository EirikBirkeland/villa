// The wall panels and the little enamel nameplates share a small palette.
// Work at print resolution so individual veins still show from the aisle.
import { randomGenerator } from "./noise.js";
import { texture } from "./textures.js";
import { LIGHT_SLOTS } from "./materials.js";

function panel(w, h) {
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext("2d");
	const wash = ctx.createLinearGradient(0, 0, 0, h);
	wash.addColorStop(0, "#0b272c");
	wash.addColorStop(0.44, "#19444a");
	wash.addColorStop(1, "#0a2528");
	ctx.fillStyle = wash;
	ctx.fillRect(0, 0, w, h);
	return ctx;
}

function enamel(scene, ctx, name, strength) {
	const mat = new BABYLON.PBRMaterial(name, scene);
	mat.roughness = 0.74;
	mat.metallic = 0;
	mat.specularIntensity = 0.06;
	mat.maxSimultaneousLights = LIGHT_SLOTS;
	mat.environmentIntensity = 0.14;
	mat.albedoTexture = texture(scene, ctx.canvas, { name, clamp: true });
	mat.albedoColor.setAll(0.34);
	mat.emissiveTexture = mat.albedoTexture;
	mat.emissiveColor.setAll(strength);
	return mat;
}

function type(ctx, text, y, font, size, limit, colour) {
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.font = size + "px " + font;
	const fit = Math.min(1, limit / ctx.measureText(text).width);
	ctx.font = Math.floor(size * fit) + "px " + font;
	ctx.fillStyle = colour;
	ctx.fillText(text, ctx.canvas.width * 0.5, y);
}

export function caption(scene, title, note, number) {
	const ctx = panel(1024, 320);
	type(ctx, "B A A N   K A E W     /     " + String(number).padStart(2, "0"), 48, "sans-serif", 26, 760, "#edbe76");
	type(ctx, title, 143, "Georgia, serif", 96, 840, "#fff4d5");
	ctx.fillStyle = "#cfab6c";
	ctx.fillRect(456, 211, 112, 2);
	type(ctx, note, 259, "Georgia, serif", 44, 855, "#f6ead3");
	return enamel(scene, ctx, "galleryCaption" + number, 0.59);
}

function trace(ctx, path, fill, stroke, weight = 1.3) {
	const line = new Path2D(path);
	if (fill) {
		ctx.fillStyle = fill;
		ctx.fill(line);
	}
	if (stroke) {
		ctx.lineWidth = weight;
		ctx.strokeStyle = stroke;
		ctx.stroke(line);
	}
}

function plant(ctx, x, y, angle, size, light) {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(angle);
	ctx.scale(size, size);
	const gold = light ? "#ad935c" : "#457068";
	const blade = "M0 0 Q-128 -226 12 -451 Q107 -311 72 -162 Q51 -66 0 0 Z";
	trace(ctx, blade, light ? "#275349" : "#103237", gold, 2);
	ctx.save();
	ctx.clip(new Path2D(blade));
	for (let i = 0; i < 39; i++) {
		const v = -11 * i;
		const u = -17 * Math.sin(i / 11) + 4 * i / 39;
		trace(ctx, "M" + u + " " + v + " q-50 -62 -135 -92 M" + u + " " + v + " q63 -83 144 -87", null, gold, 0.95);
	}
	ctx.restore();
	trace(ctx, "M26 69 Q-34 -103 12 -451", null, gold, 3);
	ctx.restore();
}

// A pair of ornamental carp in the style of an inlaid screen.
function fish(ctx, x, y, yaw, size, colour) {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(yaw);
	ctx.scale(size, size);
	const gold = "#d5ae67";
	for (const side of [1, -1]) {
		ctx.save();
		ctx.scale(1, side);
		trace(ctx, "M-44 36 Q-6 134 70 127 Q64 80 38 28", "#926439", gold, 3);
		trace(ctx, "M167 -5 C251 -1 257 53 344 30 Q290 119 160 31", "#426462", gold, 3);
		for (let i = 0; i < 10; i++) {
			trace(ctx, "M175 11 Q244 " + (11 + i * 8) + " " + (338 - i * 6) + " " + (35 + i * 4), null, gold);
			trace(ctx, "M-34 37 Q-2 " + (77 + i * 4) + " " + (10 + i * 6) + " " + (108 + 1.6 * i), null, gold);
		}
		ctx.restore();
	}
	const body = "M-162 1 Q-157 -57 -79 -70 C18 -88 69 -30 186 3 L181 34 C65 25 -47 113 -132 46 Q-158 30 -162 1";
	trace(ctx, body, colour, gold, 3);
	ctx.save();
	ctx.clip(new Path2D(body));
	for (let i = 0; i < 14; i++) {
		for (let j = -5; j < 6; j++) {
			trace(ctx, "M" + (i * 21 - 72) + " " + (j * 26 + i % 2 * 13) + " q24 13 0 26", null, "#edcd8a", 1.6);
		}
	}
	ctx.restore();
	trace(ctx, "M-84 -67 Q-46 -3 -89 59 Q-106 45 -115 44 M-86 -62 Q-55 -9 -91 52", colour, gold, 3);
	for (const side of [1, -1]) {
		ctx.beginPath();
		ctx.arc(-129, side * 32, 9, 0, Math.PI * 2);
		ctx.fillStyle = "#10252b";
		ctx.fill();
		ctx.stroke();
		trace(ctx, "M-158 " + 12 * side + " q-26 " + 7 * side + " -20 " + 32 * side + " t-25 " + 27 * side, null, gold, 2);
	}
	ctx.restore();
}

export function mural(scene, subject) {
	const pond = subject === "pond";
	const width = pond ? 3072 : 1152, height = 1024;
	const ctx = panel(width, height);
	const random = randomGenerator(pond ? 13 : 71);
	// Concentric arcs behind the leaves are rings in the water.
	for (let i = 0; i < 28; i++) {
		const x = random() * width, y = random() * height;
		for (let j = 0; j < 5; j++) {
			ctx.beginPath();
			ctx.ellipse(x, y, 116 + j * 19, 52 + j * 8, 0, 0, Math.PI * 2);
			ctx.strokeStyle = "#78987c46";
			ctx.lineWidth = 1.6;
			ctx.stroke();
		}
	}
	for (const side of [1,-1]) {
		ctx.save();
		if (side < 0) { ctx.translate(width, 0); ctx.scale(-1, 1); }
		for (let i = 0; i < 15; i++) {
			plant(ctx, random() * (pond ? 890 : 500) - 100, 1100 + random() * 160,
				random() * 1.78 - 0.87, 0.83 + random() * 1.53, i >= 10);
		}
		for (let i = 0; i < 7; i++) plant(ctx, -26, 50 + random() * 690, random() * 1.35 + 0.26, random() + 0.35, i > 4);
		ctx.restore();
	}
	if (pond) {
		fish(ctx, 913, 417, Math.PI - 0.42, 1.48, "#a54b2f");
		fish(ctx, 2240, 604, -0.37, 1.53, "#447472");
		for (const r of [324, 339, 355]) {
			ctx.beginPath();
			ctx.arc(1536, 511, r, 0, Math.PI * 2);
			ctx.strokeStyle = "#e3bd76";
			ctx.lineWidth = r === 339 ? 1 : 3;
			ctx.fillStyle = "#0d3135";
			if (r === 324) ctx.fill();
			ctx.stroke();
		}
		type(ctx, "B A A N   K A E W", 424, "Georgia, serif", 46, 505, "#edd89e");
		type(ctx, "The Pond", 529, "Georgia, serif", 115, 502, "#f0ce8e");
		type(ctx, "C A R P    /    0 4", 623, "sans-serif", 28, 338, "#d6bb7d");
	} else {
		// One sun glimpsed through the canopy.
		ctx.beginPath();
		ctx.arc(600, 301, 119, 0, Math.PI * 2);
		ctx.fillStyle = "#e7b969";
		ctx.fill();
		for (let i = 0; i < 8; i++) plant(ctx, 1110 - random() * 280, 986, -0.95 * random(), random() * 0.77 + 0.98, true);
	}
	return enamel(scene, ctx, "museumScreen" + subject, 0.25);
}

// Painted backdrops fit the rear pane exactly, with clear space in the
// centre so a resting animal keeps its silhouette against the scenery.
export function backdrop(scene, habitat) {
	const sky = habitat === "ridge";
	const w = sky ? 768 : 1280;
	const h = sky ? 1024 : 800;
	const ctx = panel(w,h);
	const random = randomGenerator(sky ? 79 : 135);
	if (habitat !== "wall") {
		const haze = ctx.createLinearGradient(0,0,0,h);
		haze.addColorStop(0, sky ? "#46808a" : "#21454a");
		haze.addColorStop(0.48, sky ? "#ffd398" : "#639588");
		haze.addColorStop(1,"#385f56");
		ctx.fillStyle = haze;
		ctx.fillRect(0,0,w,h);
		if (sky) {
			ctx.beginPath();
			ctx.arc(w*0.33,h*0.26,69,0,Math.PI*2);
			ctx.fillStyle = "#ffeaa7";
			ctx.fill();
		}
		["#79918c","#527876","#345856","#1f4144"].forEach((colour,layer) => {
			ctx.fillStyle = colour;
			ctx.beginPath();
			ctx.moveTo(0,h);
			let noise = 0;
			for (let x = 0; x <= w; x += 2) {
				noise = noise*0.86 + (random()-0.5)*(3+layer);
				const a = x/w * 6 + 7.9 * layer;
				const peak = 0.08*Math.sin(a) + 0.026*Math.sin(3.6*a) + 0.017*Math.sin(6.8*a);
				ctx.lineTo(x,h*(0.53 + 0.089*layer + peak) + noise);
			}
			ctx.lineTo(w,h);
			ctx.fill();
		});
	} else {
		ctx.strokeStyle = "#c8bf8866";
		ctx.lineWidth = 2;
		ctx.strokeRect(32,32,w-64,h-64);
		ctx.strokeRect(40,40,w-80,h-80);
	}
	for (const side of [-1,1]) {
		ctx.save();
		if (side === -1) {ctx.translate(w,0);ctx.scale(-1,1);}
		for (let i=0; i<9; i++) {
			const fromTop = i > 5;
			const angle = fromTop ? 2.35 + random()*0.7 : random()*0.93;
			const y = fromTop ? -6 : h + 26;
			plant(ctx,random()*110-55,y,angle,0.41+random()*0.57,i%4===0);
		}
		ctx.restore();
	}
	const material = enamel(scene,ctx,"galleryScenery"+habitat,sky ? 0.63 : 0.41);
	material.albedoColor.setAll(0.069);
	return material;
}
