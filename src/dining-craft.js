// All positions in a piece of furniture are measured from its own floor or shelf.
import { cylinder, poly, revolve, sphere } from "./mesh.js";
import { LIGHT_SLOTS } from "./materials.js";
import { noiseField, randomGenerator } from "./noise.js";

const { Color3, Mesh, MeshBuilder, PBRMaterial, RawTexture, Texture, TransformNode, Vector3 } = BABYLON;
export const turn = 2 * Math.PI;
export const samples = (steps, fn) => Array.from({ length: steps + 1 }, (_, i) => fn(i / steps));

export function finishes(scene, mats) {
	function surface(name, hex, roughness, shine = 0.22, metallic = 0) {
		const mat = new PBRMaterial(name, scene);
		mat.albedoColor = Color3.FromHexString(hex).toLinearSpace();
		mat.metallic = metallic;
		mat.roughness = roughness;
		mat.specularIntensity = shine;
		mat.maxSimultaneousLights = LIGHT_SLOTS;
		return mat;
	}
	const oak = surface("oiledTeak", "#FFDFBB", 0.56);
	const dark = surface("walnut", "#B29588", 0.6);
	for (const mat of [oak, dark]) {
		mat.albedoTexture = mats.wood.albedoTexture;
		mat.bumpTexture = mats.wood.bumpTexture;
	}
	const cane = surface("splitCane", "#E0AC6D", 0.81, 0.16);
	cane.backFaceCulling = false;
	cane.twoSidedLighting = true;
	const leaf = surface("basilLeaf", "#5C8E40", 0.61);
	leaf.backFaceCulling = false;
	leaf.twoSidedLighting = true;
	const stone = surface("honedLimestone", "#E9D5B8", 0.59);
	if (typeof document !== "undefined") {
		// The pores and layers run across the slab in the direction of the cut.
		const width = 256;
		const stratum = noiseField(width, 8, 4, 347);
		const bend = noiseField(width, 3, 4, 83);
		const rand = randomGenerator(892);
		const pixels = new Uint8Array(width * width * 4);
		for (let i = 0; i < stratum.length; i++) {
			const row = Math.round(5 * Math.floor(i / width) + bend[i] * 37) % width;
			const limestone = stratum[row * width + i % width];
			const pore = rand() < 0.032 && limestone < 0.5 ? 55 : 0;
			const tone = 207 + 40 * limestone + 26 * (bend[i] - 0.5) - pore + rand() * 8;
			pixels.fill(Math.min(tone, 255), 4 * i, 4 * i + 3);
			pixels[4 * i + 3] = 255;
		}
		const tile = RawTexture.CreateRGBATexture(pixels, width, width, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
		tile.wrapU = tile.wrapV = Texture.WRAP_ADDRESSMODE;
		tile.anisotropicFilteringLevel = 16;
		tile.gammaSpace = true;
		stone.albedoTexture = tile;
	}
	const strip = surface("shelfDiffuser", "#FFE8C8", 0.73);
	strip.emissiveColor = new Color3(2.35, 1.43, 0.67);
	const linen = surface("handwovenIndigo", "#486272", 0.91, 0.1);
	linen.albedoTexture = mats.cloth.albedoTexture;
	const citrus = surface("mandarin", "#F29119", 0.66);
	citrus.albedoTexture = mats.citrus.albedoTexture;
	citrus.bumpTexture = mats.citrus.bumpTexture;
	return {
		oak, dark, stone, cane, strip, linen, leaf,
		brass: surface("agedBrass", "#EFB461", 0.34, 0.73, 0.76),
		pan: surface("blackenedSteel", "#26262B", 0.32, 0.46, 0.43),
		ivory: surface("riceGlaze", "#F2E7CA", 0.28, 0.35),
		celadon: surface("celadonGlaze", "#79ACA2", 0.29, 0.43),
		indigo: surface("deepIndigo", "#24445C", 0.26, 0.46),
		tea: surface("steepedTea", "#562A13", 0.18, 0.5),
		citrus,
		soil: mats.soil,
	};
}

export function group(parent, x, y, z, yaw = 0) {
	const node = new TransformNode("joinery", parent.getScene());
	node.parent = parent;
	node.position.set(x, y, z);
	node.rotation.y = yaw;
	return node;
}

// Plan a rounded corner, then ease the upper and lower edges separately.
// The wood grain follows the length of the board.
export function board(parent, mat, x, y, z, width, height, depth, radius = 0.007) {
	const positions = [], uvs = [], indices = [];
	const r = Math.min(radius, width * 0.49, depth * 0.49);
	const bevel = Math.min(r * 0.58, height * 0.28);
	const layers = [
		[0, bevel], [bevel * 0.35, bevel * 0.18], [bevel, 0],
		[height - bevel, 0], [height - bevel * 0.35, bevel * 0.18], [height, bevel],
	];
	const steps = r > 0.035 ? 7 : 2;
	const stride = 4 * (steps + 1);
	function corner(px, h, pz) {
		positions.push(px, h, pz);
		const tall = height > Math.max(width, depth);
		const along = tall ? h : depth > width ? pz + h * 0.25 : px + h * 0.25;
		const across = tall ? px + pz : (depth > width ? px : pz) + h;
		uvs.push((along + x) / 1.23, (across + z + y) / 0.69);
	}
	layers.forEach(([h, inset], row) => {
		for (let quadrant = 0; quadrant < 4; quadrant++) {
			const cx = (quadrant === 0 || quadrant === 3 ? 1 : -1) * (width / 2 - r);
			const cz = (quadrant < 2 ? 1 : -1) * (depth / 2 - r);
			for (let step = 0; step <= steps; step++) {
				const angle = (quadrant + step / steps) * Math.PI / 2;
				corner(cx + Math.cos(angle) * (r - inset), h, cz + Math.sin(angle) * (r - inset));
			}
		}
		if (!row) return;
		for (let i = 0; i < stride; i++) {
			const a = (row - 1) * stride + i;
			const b = (row - 1) * stride + (i + 1) % stride;
			indices.push(a, b, a + stride, b, b + stride, a + stride);
		}
	});
	const top = (layers.length - 1) * stride;
	const centre = top + stride;
	corner(0, 0, 0);
	corner(0, height, 0);
	for (let i = 0; i < stride; i++) {
		const next = (i + 1) % stride;
		indices.push(centre, next, i, centre + 1, top + i, top + next);
	}
	const mesh = poly(parent.getScene(), "board", { positions, uvs, indices, mat, parent, updatable: false });
	// Keep the face flat where the bevel begins. Averaging the two
	// normals makes a large enamel door look like a cut gemstone.
	const normals = mesh.getVerticesData(BABYLON.VertexBuffer.NormalKind);
	for (const edge of [0, top]) {
		for (let i = edge; i < edge + stride; i++) {
			normals[3 * i] = normals[3 * i + 2] = 0;
			normals[3 * i + 1] = edge === 0 ? -1 : 1;
		}
	}
	mesh.setVerticesData(BABYLON.VertexBuffer.NormalKind, normals);
	mesh.position.set(x, y, z);
	return mesh;
}

export function tube(parent, mat, points, radius, sides = 10) {
	const path = points.map(p => new Vector3(...p));
	const mesh = MeshBuilder.CreateTube("bentWood", {
		path, radius, tessellation: sides, cap: Mesh.CAP_ALL,
	}, parent.getScene());
	mesh.parent = parent;
	mesh.material = mat;
	return mesh;
}

export function bead(parent, mat, x, y, z, w, h = w, d = w) {
	return sphere(parent.getScene(), "bead", { px: x, py: y, pz: z, diameterX: w, diameterY: h, diameterZ: d, segments: 6, parent, mat });
}

export function disc(parent, mat, x, y, z, radius, height) {
	return cylinder(parent.getScene(), "disc", {
		diameter: radius * 2, height, px: x, py: y + height / 2, pz: z, parent, mat, tessellation: 36,
	});
}

export function pot(parent, mat, x, y, z, profile) {
	return revolve(parent.getScene(), "wheelThrown", { px: x, py: y, pz: z, profile, sides: 36, parent, mat });
}

export function ring(parent, mat, x, y, z, radius, wire) {
	const mesh = MeshBuilder.CreateTorus("rim", { diameter: radius * 2, thickness: wire * 2, tessellation: 24 }, parent.getScene());
	mesh.position.set(x, y, z);
	mesh.material = mat;
	mesh.parent = parent;
	return mesh;
}

export function bowl(parent, glaze, lip, x, y, z, radius, height) {
	const profile = [
		[0, 0], [0.44, 0], [0.47, 0.11], [0.58, 0.15], [0.72, 0.26], [0.86, 0.46],
		[0.951, 0.72], [1, 0.96], [0.995, 1], [0.955, 1], [0.908, 0.74], [0.812, 0.5],
		[0.67, 0.34], [0.46, 0.24], [0, 0.24],
	];
	pot(parent, glaze, x, y, z, profile.map(([r, h]) => [r * radius, h * height]));
	ring(parent, lip, x, y + height, z, radius * 0.98, 0.0026);
}

// Preserve the placement of each member so shadeFloor sees the actual
// feet on the floor. The whole room is merged by material after that.
export function finish(root) {
	const visible = root.getChildMeshes();
	for (const mesh of visible) {
		mesh.computeWorldMatrix(true);
		mesh.setParent(null);
		mesh.receiveShadows = true;
	}
	root.dispose();
	return visible;
}
