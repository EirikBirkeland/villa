import { bumpFromField, groundNoise, noiseField, randomGenerator } from "./noise.js";
import { texture } from "./textures.js";

function smooth(low, high, value) {
	const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
	return t * t * (3 - 2 * t);
}

function patch(distance, radius) {
	return 1 - smooth(0, radius, Math.abs(distance));
}

// A detached pale streak runs from the tail towards the pectoral fins.
// The ivory below rises towards the jaw and narrows on the tail stalk.
function flank(u, side) {
	const shoulder = patch(u - 0.62, 0.26);
	const head = smooth(0.75, 0.95, u);
	const tail = 1 - smooth(0, 0.28, u);
	const ripple = groundNoise(u, side, 0.042, 87) - 0.5;
	const edge = -0.36 - 0.11 * tail + 0.082 * shoulder + 0.17 * head
		+ 0.074 * ripple + 0.035 * (groundNoise(u, side, 0.009, 50) - 0.5);
	const stripe = -0.09 + 0.12 * tail - 0.07 * shoulder + 0.019 * ripple;
	const span = smooth(0.035, 0.29, u) * (1 - smooth(0.55, 0.735, u));
	return { shoulder, head, tail, edge, stripe, span };
}

function skin() {
	const canvas = document.createElement("canvas");
	const width = 2048;
	const height = 1024;
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	const image = ctx.createImageData(width, height);
	const pixels = image.data;
	const rand = randomGenerator(791);
	const cloud = noiseField(height, 12, 5, 240);
	const fine = noiseField(512, 118, 2, 185);
	const profiles = [0, 1].map(side => Array.from({ length: width }, (_, x) => flank(x / width, side)));

	for (let y = 0; y < height; y++) {
		// Height on the curved cross section, from -1 on the belly to 1 on the back.
		const h = -Math.cos((y + 0.5) * 2 * Math.PI / height);
		const profile = profiles[y < height / 2 ? 0 : 1];
		const top = smooth(-0.12, 0.96, h);
		const side = patch(h - 0.43, 0.53);
		for (let x = 0; x < width; x++) {
			const { shoulder, head, tail, edge, stripe, span } = profile[x];
			const haze = cloud[y * height + (x % height)] - 0.5;
			const speck = fine[(y % 512) * 512 + (x % 512)] - 0.5;
			const grain = rand() - 0.5;
			const boundary = h - edge - haze * 0.05 - speck * 0.028;
			const pale = 1 - 0.72 * smooth(-0.045, 0.032, boundary) - 0.28 * smooth(-0.18, 0.18, boundary);
			const band = patch(h - stripe - haze * 0.023, 0.034 + 0.061 * span) * span;
			const saddle = shoulder * top;
			const light = 21 * haze + 13 * speck + 14 * grain - 8 * tail - 7 * head;
			const silver = band * (54 + 19 * haze) + 9 * patch(boundary - 0.052, 0.092);
			const tint = light + silver;
			const red = 147 - 71 * top - 13 * saddle + 5 * side + tint;
			const green = 141 - 59 * top - 11 * saddle + 2 * side + tint;
			const blue = 128 - 45 * top - 8 * saddle - 3 * side + tint + 8 * band;
			const offset = 4 * (y * width + x);
			pixels[offset] = red + (226 + light * 0.45 - red) * pale;
			pixels[offset + 1] = green + (222 + light * 0.45 - green) * pale;
			pixels[offset + 2] = blue + (209 + light * 0.45 - blue) * pale;
			pixels[offset + 3] = 255;
		}
	}
	ctx.putImageData(image, 0, 0);

	// The sensory pores follow short arcs around the snout. Spread them out
	// around the muzzle as its circumference shrinks towards the nose.
	for (const side of [-1, 1]) {
		for (const [u, v, count] of [[0.926, 0.29, 16], [0.95, 0.245, 13], [0.914, 0.135, 19], [0.951, 0.085, 11]]) {
			for (let index = 0; index < count; index++) {
				const t = index / count;
				const x = width * (u + 0.045 * t + 0.008 * (rand() - 0.5));
				const y = height * (0.5 + side * (0.5 - v - 0.065 * t * t + 0.025 * (rand() - 0.5)));
				const radius = 0.48 + rand() * 0.86;
				ctx.fillStyle = "rgba(39, 40, 37, 0.53)";
				ctx.beginPath();
				ctx.ellipse(x, y, radius, radius * (1.45 + t), 0, 0, Math.PI * 2);
				ctx.fill();
			}
		}
	}
	return canvas;
}

// A small relief map held apart from the pigment. Stagger the tiny shields
// and give each three ridges narrowing to a point towards the tail.
function denticles() {
	const size = 256;
	const field = new Float32Array(size * size);
	const rand = randomGenerator(362);
	const bend = noiseField(size, 12, 3, 712);
	const drift = noiseField(size, 21, 2, 427);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const index = y * size + x;
			const line = y + 8 + 5.5 * (bend[index] - 0.5);
			const row = Math.floor(line / 8);
			const across = Math.abs((line % 8) - 4);
			const along = ((x + 16 + 8 * (row % 2) + 9 * (drift[index] - 0.5)) % 16) / 16;
			const spread = 1.3 + 2.7 * smooth(0, 0.55, along);
			const shield = patch(across, spread) * patch(along - 0.6, 0.65);
			const ridge = patch(across - spread * 0.58, 1.2) * patch(along - 0.56, 0.44);
			field[index] = shield + 0.68 * ridge + rand() * 0.52;
		}
	}
	return bumpFromField(field, size, 0.58);
}

export function reefSkin(scene, lightSlots) {
	const material = new BABYLON.PBRMaterial("reefSkin", scene);
	material.albedoTexture = texture(scene, skin(), { name: "reef shark skin", clamp: true });
	material.emissiveTexture = material.albedoTexture;
	material.emissiveColor = new BABYLON.Color3(0.175, 0.185, 0.2);
	material.bumpTexture = texture(scene, denticles(), { name: "denticles", gamma: false });
	material.bumpTexture.uScale = 37;
	material.bumpTexture.vScale = 15;
	material.bumpTexture.level = 0.17;
	material.maxSimultaneousLights = lightSlots;
	material.microSurface = 0.38;
	material.reflectivityColor.setAll(0.95);
	material.roughness = 0.47;
	material.environmentIntensity = 0.55;
	material.specularIntensity = 0.09;
	material.backFaceCulling = false;
	material.twoSidedLighting = true;
	return material;
}
