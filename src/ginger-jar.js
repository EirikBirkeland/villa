// The profile follows the clay from the foot over the lip to the inside.
// Each row gives radius and height, then the shade left in a recess.
import { poly } from "./mesh.js";
import { noiseField, randomGenerator, spaceNoise } from "./noise.js";

const { PBRMaterial, RawTexture, VertexBuffer } = BABYLON;

const profile = [
	// A short foot ring and the hollow beneath the belly.
	[0.106, 0.009, 0.45], [0.113, 0.002, 0.5], [0.116, 0, 0.55], [0.128, 0, 0.56],
	[0.132, 0.003, 0.65], [0.133, 0.011, 0.7], [0.131, 0.017, 0.68],
	[0.125, 0.023, 0.56], [0.126, 0.029, 0.65], [0.135, 0.04, 0.74],
	[0.153, 0.057, 0.79], [0.173, 0.074, 0.86], [0.2, 0.099, 0.92],
	[0.226, 0.13, 0.97], [0.249, 0.166], [0.265, 0.2], [0.277, 0.234],
	[0.285, 0.269], [0.289, 0.302], [0.29, 0.332], [0.289, 0.353],
	// Two shallow cuts and a wave drawn between them while the clay was soft.
	[0.287, 0.368], [0.286, 0.372], [0.283, 0.375, 0.58], [0.285, 0.378],
	[0.284, 0.383], [0.282, 0.392], [0.278, 0.395, 0.61], [0.28, 0.398],
	[0.2775, 0.407], [0.276, 0.412], [0.272, 0.415, 0.58], [0.274, 0.418],
	// Round shoulder, neck and rolled rim.
	[0.272, 0.425], [0.264, 0.444], [0.252, 0.465], [0.235, 0.488],
	[0.213, 0.513], [0.191, 0.538], [0.175, 0.56], [0.165, 0.58],
	[0.16, 0.601], [0.158, 0.624], [0.158, 0.641, 0.86], [0.16, 0.65, 0.7],
	[0.167, 0.655, 0.77], [0.175, 0.659, 0.89], [0.182, 0.665],
	[0.186, 0.676], [0.187, 0.692], [0.185, 0.702], [0.181, 0.709],
	[0.175, 0.713], [0.167, 0.715], [0.16, 0.714], [0.154, 0.711],
	[0.149, 0.705, 0.92], [0.146, 0.697, 0.82], [0.144, 0.676, 0.73],
	[0.14, 0.625, 0.54], [0.14, 0.6, 0.4], [0.141, 0.582, 0.34],
	[0.136, 0.562, 0.28], [0.119, 0.55, 0.23],
];

export function firedClay(scene, lightSlots) {
	const mat = new PBRMaterial("firedClay", scene);
	mat.maxSimultaneousLights = lightSlots;
	mat.patternMetres = 0.4;
	mat.roughness = 0.91;
	mat.specularIntensity = 0.11;
	// Fine grit and flecks of pale grog. Larger differences in firing are
	// painted on the mesh itself, so they never repeat round the vessel.
	const width = 256;
	const grit = noiseField(width, 24, 3, 73);
	const rand = randomGenerator(73);
	const pixels = new Uint8Array(width * width * 4);
	for (let i = 0; i < grit.length; i++) {
		const dust = rand();
		const fleck = dust < 0.013 ? -28 : dust > 0.989 ? 38 : 0;
		const grain = 23 * (grit[i] - 0.5) + (rand() - 0.5) * 16 + fleck;
		pixels[4 * i] = 165 + grain;
		pixels[4 * i + 1] = 104 + grain;
		pixels[4 * i + 2] = 73 + grain * 0.85;
		pixels[4 * i + 3] = 255;
	}
	const tile = RawTexture.CreateRGBATexture(pixels, width, width, scene, true, false, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
	tile.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
	tile.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
	tile.name = "clayGrain";
	tile.gammaSpace = true;
	tile.anisotropicFilteringLevel = 16;
	mat.albedoTexture = tile;
	return mat;
}

export function gingerJar(scene, mats, { x, y = 0, z, size = 1, seed = 73 }) {
	const sides = 96;
	const stride = sides + 1;
	const positions = [], uvs = [], indices = [], colors = [];
	let distance = 0;
	profile.forEach(([radius, height, shade = 1], row) => {
		if (row) {
			const [r, h] = profile[row - 1];
			distance += Math.hypot(radius - r, height - h);
		}
		// The texture runs along the surface even where the lip folds over.
		// Double the seam with distinct U coordinates to close the last face.
		for (let side = 0; side <= sides; side++) {
			const u = side / sides;
			const angle = u * 2 * Math.PI;
			const wave = height >= 0.392 && height <= 0.398 ? 0.007 * Math.sin(12 * angle) : 0;
			const r = radius - wave * 0.27 + 0.0015 * Math.sin(3 * angle + height * 5);
			const px = Math.sin(angle) * r;
			const pz = Math.cos(angle) * r;
			const fired = spaceNoise(px, height, pz, 0.104, seed) - 0.5;
			const warmth = spaceNoise(px, height, pz, 0.22, seed + 5) - 0.5;
			const tone = shade * (1 + fired * 0.39);
			colors.push(tone * 1.03, tone * (1 + warmth * 0.39), tone * (0.91 + warmth * 0.48), 1);
			positions.push(px, height + wave, pz);
			uvs.push(4 * u, distance * 2.5);
			if (!row || !side) continue;
			const d = row * stride + side;
			indices.push(d - stride - 1, d - 1, d - stride, d - stride, d - 1, d);
		}
	});

	// Close the recessed base and the floor below the soil.
	for (const start of [0, (profile.length - 1) * stride]) {
		const centre = positions.length / 3;
		positions.push(0, positions[start * 3 + 1], 0);
		uvs.push(0, 0);
		colors.push(0.28, 0.22, 0.2, 1);
		for (let i = start; i < start + sides; i++) {
			if (start === 0) indices.push(centre, i, i + 1);
			else indices.push(centre, i + 1, i);
		}
	}
	const jar = poly(scene, "potjar" + seed, { positions, uvs, indices, mat: mats.firedClay, updatable: false });
	jar.setVerticesData(VertexBuffer.ColorKind, colors);
	// Both sides of the seam share a normal as well as a position.
	const normals = jar.getVerticesData(VertexBuffer.NormalKind);
	for (let row = 0; row < profile.length; row++) {
		for (let axis = 0; axis < 3; axis++) {
			const a = 3 * row * stride + axis;
			const b = a + 3 * sides;
			normals[a] = normals[b] = (normals[a] + normals[b]) / 2;
		}
	}
	jar.setVerticesData(VertexBuffer.NormalKind, normals);
	jar.position.set(x, y, z);
	jar.scaling.setAll(size);
	jar.receiveShadows = true;
	return jar;
}

// A little diffuse shade where clay meets stone, even outside direct sunlight.
// Each group of pots and dishes uses a single transparent mesh.
export function potShadows(scene, footprints) {
	const positions = [], indices = [], colours = [];
	const sides = 32;
	const rings = [[0.82, 0.64], [1.02, 0.54], [1.19, 0.27], [1.48, 0.08], [1.83, 0]];
	for (const [x, y, z, radius] of footprints) {
		rings.forEach(([scale, opacity], row) => {
			const start = positions.length / 3;
			for (let side = 0; side < sides; side++) {
				const angle = 2 * Math.PI * side / sides;
				positions.push(x + Math.sin(angle) * radius * scale, y + 0.0015, z + Math.cos(angle) * radius * scale);
				colours.push(1, 1, 1, opacity);
				if (!row) continue;
				const a = start + side;
				const b = start + (side + 1) % sides;
				indices.push(a - sides, b, a, b, a - sides, b - sides);
			}
		});
	}
	const mat = new BABYLON.StandardMaterial("potShade", scene);
	mat.disableLighting = true;
	mat.specularColor = BABYLON.Color3.Black();
	mat.zOffset = -1;
	const shade = poly(scene, "potShade", { positions, indices, mat, updatable: false });
	shade.setVerticesData(VertexBuffer.ColorKind, colours);
	shade.hasVertexAlpha = true;
	shade.isPickable = false;
	shade.noShadow = true;
	return shade;
}
