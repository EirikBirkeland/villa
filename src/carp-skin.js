// The belly is the seam (V 0 and 1), the back runs along V 0.5. U starts
// at the lips and reaches 1 at the root of the tail. The tank fish and
// their counterparts in the pond share maps. Each fish retains its own material
// so immersion can change its lighting independently.
import { LIGHT_SLOTS } from "./materials.js";
import { noiseField, randomGenerator } from "./noise.js";

const { Color3, PBRMaterial, RawTexture, Texture } = BABYLON;
const textures = new WeakMap();
const turn = Math.PI * 2;
const mix = (a, b, weight) => a + (b - a) * weight;
const fract = value => value - Math.floor(value);
const squared = value => value * value;
const byte = value => Math.min(255, Math.max(0, value + 0.5));

function fade(low, high, x) {
	const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
	return t * t * (3 - 2 * t);
}

// Each entry is the centre and two radii of a pool of pigment. The lobes
// flow into each other and over the spine, with different shapes either side.
const forms = {
	koiKohaku: {
		base: "F7EAD8",
		red: [
			[0.167, 0.477, 0.089, 0.13], [0.231, 0.415, 0.078, 0.185],
			[0.25, 0.578, 0.065, 0.139], [0.199, 0.652, 0.043, 0.091],
			[0.438, 0.487, 0.102, 0.158], [0.483, 0.639, 0.104, 0.164],
			[0.427, 0.31, 0.062, 0.106], [0.579, 0.565, 0.051, 0.074],
			[0.733, 0.439, 0.094, 0.124], [0.691, 0.294, 0.055, 0.082],
			[0.786, 0.588, 0.066, 0.137], [0.851, 0.534, 0.037, 0.066],
		],
	},
	koiLacery: {
		base: "EBDEC9",
		red: [
			[0.14, 0.53, 0.069, 0.124], [0.212, 0.575, 0.074, 0.147],
			[0.289, 0.482, 0.077, 0.119], [0.336, 0.338, 0.068, 0.132],
			[0.518, 0.584, 0.095, 0.173], [0.587, 0.443, 0.093, 0.124],
			[0.665, 0.345, 0.049, 0.093], [0.843, 0.574, 0.066, 0.131],
		],
		ink: [
			[0.246, 0.386, 0.051, 0.079], [0.319, 0.675, 0.041, 0.111],
			[0.4, 0.531, 0.059, 0.094], [0.435, 0.585, 0.037, 0.073],
			[0.489, 0.327, 0.048, 0.115], [0.553, 0.403, 0.035, 0.072],
			[0.614, 0.682, 0.044, 0.071], [0.691, 0.527, 0.065, 0.111],
			[0.751, 0.385, 0.047, 0.123], [0.877, 0.506, 0.04, 0.072],
		],
	},
	koiGold: { base: "EEAE44" },
	koiPearl: { base: "FBF4E5", red: [[0.151, 0.5, 0.075, 0.126]] },
};

function coverage(lobes, u, v) {
	let edge = 2;
	for (const lobe of lobes) {
		const du = (u - lobe[0]) / lobe[2];
		if (du < -1.1 || du > 1.1) continue;
		edge = Math.min(edge, du * du + squared((v - lobe[1]) / lobe[3]));
	}
	return 1 - fade(0.91, 1.1, edge);
}

// A scale ends in a bowed rim. The next row is half a scale farther
// along the fish, so over much of the flank two different arcs cross
// each scan line. Find the one immediately behind the point we are painting.
// The same rim appears in both the pigment and the normal map.
function scaleAt(result, x, y, tones) {
	const row = Math.round(y);
	const distance = Math.abs(y - row);
	const arc = 0.5 - 0.5 * distance * distance;
	const local = x - (row & 1) * 0.5;
	const a = fract(arc - local);
	const b = fract(arc + distance - local);
	const gap = Math.min(a, b);
	const overlap = 1 - Math.max(a, b);
	const dy = a < b ? distance : 1 - distance;
	const id = a < b ? row : (y < row ? row - 1 : row + 1);
	const column = Math.floor(x + gap - (id & 1) * 0.5 + 0.01);
	const tone = tones[(id + 24) % 24 * 64 + column];
	const joint = 1 - fade(0, 0.149, overlap);
	const rim = 1 - fade(0.015, 0.226, gap);
	const centre = 1 - fade(0.05, 0.78, squared(gap - 0.64) * 2 + squared(dy));
	result.rim = rim;
	const band = 1 - fade(0.014, 0.074, Math.abs(gap - 0.292));
	result.shade = 0.922 + tone * 0.147 - joint * 0.143 + rim * 0.073 - centre * 0.052 + band * 0.024;
	result.centre = centre;
	result.height = (0.74 - 0.56 * gap - 0.33 * dy * dy + 0.11 * tone) * (1 - joint * 0.62);
	result.tone = tone;
}

function relief(heights, size) {
	const normal = new Uint8Array(size * size * 4);
	for (let i = 0; i < heights.length; i++) {
		const x = i % size;
		const left = x ? i - 1 : i;
		const right = x < size - 1 ? i + 1 : i;
		const above = (i + size) % heights.length;
		const below = (i - size + heights.length) % heights.length;
		const dx = (heights[left] - heights[right]) * 0.62;
		const dy = (heights[below] - heights[above]) * 0.72;
		const gain = 127 / Math.sqrt(1 + dx * dx + dy * dy);
		normal[4 * i] = 128 + dx * gain;
		normal[4 * i + 1] = 128 + dy * gain;
		normal[4 * i + 2] = 128 + gain;
		normal[4 * i + 3] = 255;
	}
	return normal;
}

function bodyMaps({ mat, seed }, size) {
	const form = forms[mat];
	const gold = mat === "koiGold";
	const tricolour = mat === "koiLacery";
	const pearl = mat === "koiPearl";
	const pixels = new Uint8Array(size * size * 4);
	const heights = new Float32Array(size * size);
	const broad = noiseField(size, 8, 5, seed);
	const fine = noiseField(size, 27, 4, seed + 79);
	const rand = randomGenerator(seed);
	const tones = Float32Array.from({ length: 24 * 64 }, rand);
	const scale = {};
	for (let j = 0; j < size; j++) {
		const v = (j + 0.5) / size;
		const side = Math.abs(v - 0.5);
		const back = 1 - fade(0.03, 0.27, side);
		const belly = fade(0.255, 0.44, side);
		const cheek = 1 - fade(0.02, 0.133, Math.abs(side - 0.278));
		// Follow the gill cover and eye socket on the head, leaving the
		// pearly plate smooth up to the point where it overlaps the side.
		const angle = (0.5 - side) * turn;
		const socket = squared((angle - 1.735) / 0.291);
		const gill = Math.min(1, Math.max(0, (angle - 1.02) / 1.66));
		const arch = Math.sin(Math.PI * gill);
		const gillEnd = (0.148 + 0.04 * gill + 0.05 * arch) / 0.79;
		for (let i = 0; i < size; i++) {
			const index = j * size + i;
			const u = (i + 0.5) / size;
			const n = broad[index] - 0.5;
			const grain = fine[index] - 0.5;
			const speck = rand() - 0.5;
			const tail = fade(0.76, 1, u);
			// The first scales follow the curved rear edge of the gill cover.
			const first = Math.max(gillEnd, 0.232 + 0.026 * cheek - 0.023 * back) + n * 0.013;
			const scaled = fade(first, first + 0.047, u) * (1 - belly * 0.84) * (1 - 0.42 * tail);
			const x = 36 * u + 5.7 * u ** 5 + n * 0.32 + grain * 0.15 + side * side * 3;
			const y = 24 * v + n * 0.486 + grain * 0.122 + Math.sin(u * turn) * 0.22;
			scaleAt(scale, x, y, tones);

			// The red forehead disc is smoother than the broken saddles. On
			// the flanks the colour stops at slightly different scale edges.
			const warp = pearl ? 0.28 : 1;
			const du = n * 0.082 + grain * 0.04 + (scale.tone - 0.5) * scaled * 0.012;
			const dv = (broad[(index + 911) % broad.length] - 0.5) * 0.155 + grain * 0.059;
			const red = gold ? 0 : coverage(form.red, u + warp * du, v + warp * dv);
			const ink = tricolour ? coverage(form.ink, u - dv * 0.46, v + du * 1.82) : 0;
			const blush = cheek * (1 - fade(0.015, 0.076, Math.abs(u - 0.211)));
			const pink = blush * 0.69 + (1 - fade(0.014, 0.065, u));
			const nacre = 0.5 + 0.5 * Math.sin(28 * v + u * 8 + n * 4);
			let r = 237 + 9 * belly - 11 * back + pink * 7;
			let g = 230 + 8 * belly - 7 * back - pink * 29;
			let b = 212 + 9 * belly + nacre * 17 - pink * 23;
			if (gold) {
				r = 241 - 47 * back + 9 * belly;
				g = 164 - 52 * back + 52 * belly;
				b = 49 - 19 * back + 82 * belly;
			} else {
				r = mix(mix(r, 220 + 14 * n, red), 23, ink);
				g = mix(mix(g, (pearl ? 35 : 54) + 24 * n, red), 28, ink);
				b = mix(mix(b, 17 + 8 * grain, red), 35, ink);
			}
			// A line of pores follows the curve through the flank.
			const lateral = Math.abs(side - 0.246 - Math.sin(u * turn + 1.2) * 0.009 - n * 0.005);
			const line = 1 - fade(0.001, 0.008, lateral);
			const pore = (1 - fade(0.036, 0.146, Math.abs(fract(x) - 0.5))) * line * line;
			const eye = 1 - fade(0.65, 2.35, squared((u - 0.138) / 0.025) + socket);
			const seam = arch * (1 - fade(0.001, 0.021, Math.abs(u - gillEnd - 0.002)));
			const silver = arch * (1 - fade(0.002, 0.015, Math.abs(u - gillEnd + 0.013)));
			const net = gold ? 0.281 : tricolour ? 0.202 : 0.019;
			const tone = 1 - eye * 0.192 - seam * 0.192 + silver * 0.092 + n * 0.221 + grain * 0.148 + speck * 0.038 +
				scaled * (scale.shade - 1 - net * scale.centre + line * 0.042 - pore * 0.29);
			const glint = scaled * scale.rim * (0.39 + scale.tone) * (gold ? 32 : 12);
			pixels[4 * index] = byte(r * tone + glint);
			pixels[4 * index + 1] = byte(g * tone + glint);
			pixels[4 * index + 2] = byte(b * tone + glint * 0.93);
			pixels[4 * index + 3] = 255;
			heights[index] = scaled * (scale.height - 0.29 * pore) + grain * 0.06 + speck * 0.013;
		}
	}
	return { pixels, normal: relief(heights, size) };
}

// Each bony ray divides towards the tip. The web between the rays
// transmits more light than the leading edge, joints and fine outer rim.
function membrane({ mat, seed }, name, count, width, height) {
	const pixels = new Uint8Array(width * height * 4);
	const gold = mat === "koiGold", ink = mat === "koiLacery";
	const rand = randomGenerator(seed + count);
	const forks = Array.from({ length: count + 1 }, () => 0.46 + rand() * 0.29);
	for (let j = 0; j < height; j++) {
		const v = (j + 0.5) / height;
		const root = 1 - fade(0.04, 0.76, v);
		const fringe = fade(0.923, 0.999, v);
		for (let i = 0; i < width; i++) {
			const u = (i + 0.5) / width;
			const leading = name === "tail" ? Math.min(u, 1 - u) : u;
			const edge = 1 - fade(0.005, 0.042, leading);
			const phase = count * u;
			const branch = forks[Math.round(phase)];
			const gap = Math.abs(phase - Math.round(phase));
			const split = 0.218 * fade(branch, 1.19, v);
			const ray = 1 - fade(0.018, 0.172 - 0.064 * v, Math.abs(gap - split));
			const joint = 0.83 + 0.17 * Math.cos(turn * (v * 24 + 0.18 * Math.sin(phase)));
			const spine = Math.max(ray * joint, edge);
			const wash = 0.47 * root + 0.56 * (1 - spine) - 0.24 * fringe;
			const fleck = (rand() - 0.5) * 8;
			const dark = ink && name !== "dorsal" ? fade(0.22, 0.84, root) * fade(0.16, 0.42, u) : 0;
			const k = (j * width + i) * 4;
			pixels[k] = byte(mix(245 - wash * (gold ? 22 : 49), 43, dark) + fleck);
			pixels[k + 1] = byte(mix((gold ? 201 : 236) - wash * (gold ? 74 : 63), 46, dark) + fleck);
			pixels[k + 2] = byte(mix((gold ? 114 : 225) - wash * (gold ? 81 : 69), 49, dark) + fleck);
			pixels[k + 3] = byte(103 + 62 * root + 93 * spine + 35 * fringe + 36 * dark);
		}
	}
	return pixels;
}

// The eye mesh is circular, with U around its edge and V from pupil
// to rim. Broken radial fibres pass from honey brown to cool slate.
function irisMap({ seed, mat }, width, height) {
	const gold = mat === "koiGold";
	const pixels = new Uint8Array(width * height * 4);
	const rand = randomGenerator(seed + 213);
	const strands = Float32Array.from({ length: width }, rand);
	for (let j = 0; j < height; j++) {
		const radius = (j + 0.5) / height;
		const edge = fade(0.815, 0.991, radius);
		const ring = 1 - fade(0.005, 0.049, Math.abs(radius - 0.682));
		for (let i = 0; i < width; i++) {
			const theta = turn * i / width;
			const fibre = (strands[i] + strands[(i + 1) % width] - 1) * 0.29;
			const tone = 1 + fibre + Math.cos(21 * theta + radius * 4) * 0.12 - 0.15 * Math.sin(theta);
			const k = (j * width + i) * 4;
			pixels[k] = byte(mix((208 + ring * 38) * tone, 61, edge));
			pixels[k + 1] = byte(mix(((gold ? 133 : 170) + ring * 29) * tone, 81, edge));
			pixels[k + 2] = byte(mix(((gold ? 58 : 101) + ring * 22) * tone, 92, edge));
			pixels[k + 3] = 255;
		}
	}
	return pixels;
}

function bitmap(scene, name, pixels, w, h, { normal = false, fin = false } = {}) {
	const texture = RawTexture.CreateRGBATexture(pixels, w, h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
	texture.name = name;
	texture.wrapU = Texture.CLAMP_ADDRESSMODE;
	texture.wrapV = fin ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
	texture.gammaSpace = !normal;
	texture.hasAlpha = fin;
	texture.anisotropicFilteringLevel = 8;
	return texture;
}

function paint(scene, spec) {
	const { mat } = spec;
	const size = 704;
	const { pixels, normal } = bodyMaps(spec, size);
	const iris = bitmap(scene, mat + " iris", irisMap(spec, 128, 64), 128, 64);
	iris.wrapU = Texture.WRAP_ADDRESSMODE;
	iris.wrapV = Texture.CLAMP_ADDRESSMODE;
	const bump = bitmap(scene, mat + " scales", normal, size, size, { normal: true });
	bump.level = 0.58;
	const fin = (name, rays) => bitmap(scene, mat + " " + name, membrane(spec, name, rays, 384, 128), 384, 128, { fin: true });
	return {
		body: bitmap(scene, mat + " colour", pixels, size, size),
		bump, iris, tail: fin("tail", 20), dorsal: fin("dorsal", 18), fin: fin("fin", 12),
	};
}

function sharedMaps(scene, spec) {
	if (typeof document === "undefined") return null;
	if (!textures.has(scene)) textures.set(scene, new Map());
	const cache = textures.get(scene);
	const key = spec.mat + "-" + spec.seed;
	if (!cache.has(key)) cache.set(key, paint(scene, spec));
	return cache.get(key);
}

export function carpSkin(scene, spec) {
	const { mat } = spec;
	const gold = mat === "koiGold";
	const maps = sharedMaps(scene, spec);
	function surface(part, colour, roughness = 0.44, sheen = 0.22, reflectance = 0.68) {
		const material = new PBRMaterial(mat + part, scene);
		material.albedoColor = Color3.FromHexString("#" + colour).toLinearSpace().scale(reflectance);
		material.metallic = 0;
		material.roughness = roughness;
		material.specularIntensity = sheen;
		material.environmentIntensity = 0.31;
		material.maxSimultaneousLights = LIGHT_SLOTS;
		return material;
	}
	// Keep some headroom for the direct sun and the warm tank lamps.
	// Otherwise the pale scales and the membranes both bloom solid white.
	const base = maps ? "FFFFFF" : forms[mat].base;
	const body = surface("Scales", base, gold ? 0.375 : 0.427, 0.207, gold ? 0.387 : 0.252);
	if (maps) {
		body.albedoTexture = maps.body;
		body.bumpTexture = maps.bump;
		// Replace a little of the colour absorbed by the surface of the pond.
		body.emissiveTexture = body.albedoTexture;
		body.emissiveColor.set(0.062, 0.058, 0.052);
	}
	function fin(name) {
		const material = surface(name, base, 0.5, 0.13, gold ? 0.367 : 0.29);
		material.backFaceCulling = false;
		material.twoSidedLighting = true;
		material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
		if (maps) {
			material.albedoTexture = maps[name];
			material.useAlphaFromAlbedoTexture = true;
			material.emissiveTexture = material.albedoTexture;
			material.emissiveColor.set(0.066, 0.061, 0.054);
		} else material.alpha = 0.68;
		return material;
	}
	const iris = surface("Iris", maps ? "FFFFFF" : "C19A58", 0.32);
	if (maps) iris.albedoTexture = maps.iris;
	const glint = surface("Catchlight", "FAF8EE", 0.34);
	glint.emissiveColor.set(0.59, 0.61, 0.63);
	return {
		body,
		tail: fin("tail"),
		dorsal: fin("dorsal"),
		fin: fin("fin"),
		lip: surface("Lip", gold ? "E9A45B" : "E4AB9A"),
		barbel: surface("Barbel", gold ? "C08248" : "DCC1A6"),
		gill: surface("Gill", "391921", 0.66, 0.12),
		eye: surface("Eye", "363737", 0.29, 0.13),
		iris,
		pupil: surface("Pupil", "0B1015", 0.19, 0.32),
		glint,
	};
}
