// Common maps for the garden and the terrarium. The body's U coordinate
// runs from rump to snout. V wraps from the belly seam over the spine.
import { noiseField, randomGenerator } from "./noise.js";

const { RawTexture, Texture, Color3, PBRMaterial } = BABYLON;
const fade = (a, b, x) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};

function texture(scene, name, size, pixels, linear = false) {
	const map = RawTexture.CreateRGBATexture(pixels, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
	map.name = name;
	map.anisotropicFilteringLevel = 12;
	map.gammaSpace = !linear;
	map.wrapU = map.wrapV = Texture.WRAP_ADDRESSMODE;
	return map;
}

// The same scattered pigment cells break up the leg bars, cheek stripe
// and irregular islands of dark green on the back.
function coats(scene, mats) {
	const n = 512;
	const spots = noiseField(n, 12, 5, 889);
	const flecks = noiseField(n, 51, 3, 575);
	const grains = noiseField(n, 106, 2, 587);
	const rand = randomGenerator(223);
	const height = new Float32Array(n * n);
	const pixels = new Uint8ClampedArray(n * n * 4);
	const body = pixels.slice(), legs = pixels.slice(), throat = pixels.slice();
	const green = [98, 147, 63], moss = [54, 102, 55], gold = [210, 196, 86];
	const umber = [68, 51, 32], black = [28, 28, 18], ivory = [241, 220, 166];
	function tint(at, colour, amount) {
		for (let c = 0; c < 3; c++) body[at + c] += (colour[c] - body[at + c]) * amount;
	}
	for (let i = 0; i < height.length; i++) {
		const k = i * 4;
		const u = (i % n + 0.5) / n;
		const v = Math.abs((Math.floor(i / n) + 0.5) / n - 0.5);
		const patch = spots[i] + (flecks[i] - 0.5) * 0.25;
		const pore = grains[i] - 0.5;
		const noise = (rand() - 0.5) * 22 + pore * 48 + (flecks[i] - 0.5) * 54;
		const freckle = fade(0.714, 0.848, flecks[i] + 0.11 * pore);
		const temple = fade(0.48, 0.73, u);
		const ridge = 0.125 + 0.046 * temple + (patch - 0.5) * 0.021;
		const edge = Math.abs(v - ridge);
		const mask = fade(ridge, ridge + 0.026, v) * (1 - fade(0.2, 0.23, v));
		body[k + 3] = legs[k + 3] = throat[k + 3] = 255;
		tint(k, green, 1);
		tint(k, moss, fade(0.12, 0.42, patch) * (1 - fade(0.49, 0.65, patch)));
		tint(k, gold, fade(0.293, 0.04, v) * 0.35);
		const islands = 1 - fade(0.65, 0.81, u);
		tint(k, black, fade(0.571, 0.621, patch) * islands);
		tint(k, umber, fade(0.622, 0.676, patch) * islands);
		tint(k, black, mask * (0.33 + temple * 0.65));
		tint(k, gold, (1 - fade(0.003, 0.015, edge)) * (1 - fade(0.81, 0.95, u)));
		tint(k, ivory, (1 - fade(0.002, 0.007, v)) * islands * 0.75);
		tint(k, ivory, fade(0.221 + (patch - 0.5) * 0.042, 0.251, v));
		tint(k, umber, freckle * (v > 0.31 ? 0.16 : 0.76));
		const bar = Math.sin(5.7 * Math.PI * u + 2.43 * patch + Math.sin(v * 6.28));
		const stripe = fade(0.43, 0.84, bar + 1.85 * (patch - 0.5));
		for (let c = 0; c < 3; c++) {
			body[k + c] += noise + 27 * (patch - 0.5);
			legs[k + c] = green[c] * (1 - stripe) + umber[c] * stripe + noise + 72 * (patch - 0.5) - 43 * freckle;
			throat[k + c] = ivory[c] + noise * 0.59 - 47 * freckle + 28 * (patch - 0.5);
		}
		height[i] = 0.51 * pore + 0.32 * flecks[i] + 0.23 * fade(0.58, 0.735, flecks[i]);
	}
	for (let i = 0; i < height.length; i++) {
		const x = i % n;
		pixels[4 * i] = 128 + 96 * (height[x ? i - 1 : i] - height[x < n - 1 ? i + 1 : i]);
		pixels[4 * i + 1] = 128 + 96 * (height[(i + height.length - n) % height.length] - height[(i + n) % height.length]);
		pixels[4 * i + 2] = 253;
		pixels[4 * i + 3] = 255;
	}
	const bump = texture(scene, "frog pores", n, new Uint8Array(pixels.buffer), true);
	bump.level = 0.46;
	for (const [mat, colour] of [[mats.frogSkin, body], [mats.frogLeg, legs], [mats.frogBelly, throat]]) {
		mat.albedoTexture = texture(scene, mat.name, n, new Uint8Array(colour.buffer));
		mat.bumpTexture = bump;
		mat.albedoColor.setAll(mat === mats.frogSkin ? 0.238 : 0.206);
		mat.emissiveTexture = mat.albedoTexture;
		mat.emissiveColor.setAll(0.035);
	}
}

// A horizontal pupil with broken gold fibres, dark amber at the rim.
function eyeMap(scene) {
	const n = 256;
	const pixels = new Uint8ClampedArray(n * n * 4);
	const specks = noiseField(n, 52, 3, 709);
	const rand = randomGenerator(93);
	for (let i = 0; i < n * n; i++) {
		const x = 2 * (i % n + 0.5) / n - 1, y = 2 * (Math.floor(i / n) + 0.5) / n - 1;
		const radius = Math.hypot(x, y);
		const pupil = Math.hypot(x / 0.675, y / 0.311);
		const angle = Math.atan2(y, x);
		const fibres = 0.12 * Math.cos(angle * 54 + radius * 6) + 0.08 * Math.sin(angle * 117);
		const grain = (specks[i] - 0.5) * 1.7 + 0.23 * rand();
		const gold = (1 + 0.24 * y + fibres + grain) * fade(0.97, 1.003, pupil) * (1 - fade(0.77, 0.943, radius));
		pixels.set([7 + gold * 216, 10 + gold * 148, 9 + gold * 55, 255], 4 * i);
	}
	return texture(scene, "frog iris", n, new Uint8Array(pixels.buffer));
}

export function frogMaterials(scene) {
	function surface(name, hex, roughness, shine = 0.19) {
		const mat = new PBRMaterial(name, scene);
		mat.albedoColor = Color3.FromHexString("#" + hex).toLinearSpace();
		mat.roughness = roughness;
		mat.metallic = 0;
		mat.maxSimultaneousLights = 8;
		mat.environmentIntensity = 0.33;
		mat.specularIntensity = shine;
		return mat;
	}
	const mats = {
		frogSkin: surface("frogSkin", "78963E", 0.42),
		frogLeg: surface("frogLeg", "809646", 0.46),
		frogBelly: surface("frogBelly", "D9C786", 0.51),
		frogIris: surface("frogIris", "CE8C31", 0.241, 0.097),
		frogPupil: surface("frogPupil", "181812", 0.37),
		frogMouth: surface("frogMouth", "382216", 0.57, 0.095),
		frogGlint: surface("frogGlint", "FFF6DE", 0.2),
	};
	mats.frogGlint.emissiveColor.set(0.55, 0.57, 0.54);
	if (typeof document !== "undefined") {
		coats(scene, mats);
		const iris = mats.frogIris;
		iris.albedoColor.setAll(0.35);
		iris.albedoTexture = iris.emissiveTexture = eyeMap(scene);
		iris.emissiveColor.set(0.146, 0.115, 0.07);
	}
	return mats;
}
