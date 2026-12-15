// Materials shared by the window joinery, lighting, desk and pantry.
import { texture, clothCanvas, timberCanvas, plasterCanvas, bumpFromCanvas } from "./textures.js";
import { LIGHT_SLOTS } from "./materials.js";
import { randomGenerator } from "./noise.js";

const { Color3, PBRMaterial, VertexBuffer } = BABYLON;
const linear = hex => Color3.FromHexString("#" + hex).toLinearSpace();

export function finish(scene, name, hex, roughness = 0.66, metal = 0, glow = null) {
	const mat = new PBRMaterial(name, scene);
	mat.albedoColor = linear(hex);
	mat.maxSimultaneousLights = LIGHT_SLOTS;
	mat.metallic = metal;
	mat.roughness = roughness;
	mat.environmentIntensity = 0.22;
	mat.specularIntensity = metal ? 0.72 : 0.25;
	if (glow) mat.emissiveColor = linear(glow);
	return mat;
}

function skin(scene, mat, canvas, scale, relief) {
	mat.albedoTexture = texture(scene, canvas, { name: mat.name });
	mat.patternMetres = scale;
	if (relief) {
		mat.bumpTexture = texture(scene, bumpFromCanvas(canvas, 4), { name: mat.name + " relief", gamma: false });
		mat.bumpTexture.level = relief;
	}
}

// Stagger the end joints independently on each course. Short dark strokes
// follow the fibres and wander around the occasional pin knot.
function boards() {
	const rand = randomGenerator(373);
	const canvas = document.createElement("canvas");
	const w = canvas.width = 2048, h = canvas.height = 1024;
	const g = canvas.getContext("2d");
	const pitch = h / 41;
	g.fillStyle = "#452d20";
	g.fillRect(0, 0, w, h);
	for (let row = 0; row < 41; row++) {
		let x = -240 * rand();
		const y = row * pitch;
		while (x < w) {
			const len = 190 + rand() * 252;
			const warmth = Math.floor(26 * rand()) - 13;
			g.fillStyle = "rgb(" + [158 + warmth, 105 + warmth * 0.85, 66 + warmth * 0.62].join(",") + ")";
			g.fillRect(x + 0.5, y + 0.55, len - 0.45, pitch - 0.55);
			g.fillStyle = "rgba(238,196,131,0.36)";
			g.fillRect(x + 0.6, y + 0.7, len - 1, 0.8);
			g.save();
			g.beginPath();
			g.rect(x + 0.6, y + 0.6, len - 0.7, pitch - 0.7);
			g.clip();
			const knot = x + len * rand(), offset = 2 * rand() - 1;
			for (let i = 0; i < 58; i++) {
				const sy = y + pitch * rand();
				const start = x + (rand() - 0.56) * len;
				g.strokeStyle = rand() < 0.55 ? "rgba(72,29,7,0.18)" : "rgba(255,220,161,0.14)";
				g.lineWidth = 0.22 + 1.15 * rand() ** 3;
				g.beginPath();
				g.moveTo(start, sy);
				g.bezierCurveTo(knot, sy + offset * 6, knot, sy - offset * 2, start + len, sy + rand() * 2);
				g.stroke();
			}
			g.restore();
			x += len;
		}
	}
	return canvas;
}

// Paint soft indirect shade into the floor before merging the furniture.
// Near the ground each foot has a tight shadow of its own. The larger
// area beneath a raised seat or cabinet receives a softer penumbra.
function shadeFloor(canvas, meshes) {
	const g = canvas.getContext("2d");
	const sx = canvas.width / 14, sz = canvas.height / 7.6;
	const marks = [[], [], []];
	for (const mesh of meshes) {
		if (!mesh.isVisible || !mesh.isEnabled()) continue;
		mesh.computeWorldMatrix(true);
		const { minimumWorld: a, maximumWorld: b } = mesh.getBoundingInfo().boundingBox;
		const width = b.x - a.x, depth = b.z - a.z;
		if (a.y > 1.46 || b.y < 0.64 || width * depth > 8 || b.y - a.y < 0.021) continue;
		const foot = a.y < 0.67 && Math.min(width, depth) < 0.24;
		const level = foot ? 0 : a.y < 1.08 ? 1 : 2;
		marks[level].push([(7 + a.x) * sx, (-4.2 - b.z) * sz, width * sx, depth * sz]);
	}
	const bands = [[4, 0.58], [20, 0.40], [36, 0.27]];
	bands.forEach(([radius, opacity], level) => {
		g.beginPath();
		for (const mark of marks[level]) g.rect(...mark);
		g.save();
		g.filter = "blur(" + radius + "px)";
		g.globalAlpha = opacity;
		g.fillStyle = "#170d09";
		g.fill();
		g.restore();
	});
	const fade = g.createLinearGradient(0, 0, 0, canvas.height);
	fade.addColorStop(0, "rgba(21,11,5,0.22)");
	fade.addColorStop(0.08, "rgba(21,11,5,0)");
	fade.addColorStop(0.83, "rgba(21,11,5,0)");
	fade.addColorStop(1, "rgba(21,11,5,0.55)");
	g.fillStyle = fade;
	g.fillRect(0, 0, canvas.width, canvas.height);
}

export function layBoards(scene, floor, meshes) {
	if (typeof document === "undefined") return;
	const mat = finish(scene, "honeyTeakFloor", "ffffff", 0.48);
	const canvas = boards();
	shadeFloor(canvas, meshes);
	mat.albedoTexture = texture(scene, canvas, { name: "living room boards", clamp: true });
	const pos = floor.getVerticesData(VertexBuffer.PositionKind);
	const uv = [];
	for (let i = 0; i < pos.length; i += 3) uv.push(0.5 + pos[i] / 14, 0.5 + pos[i + 2] / 7.6);
	floor.setVerticesData(VertexBuffer.UVKind, new Float32Array(uv));
	floor.material = mat;
}

// Map each run of plaster continuously across door and window openings.
// Bake diffuse shade around the heavy joinery into the colour of the lime.
export function shadeWalls(scene, back, west, east) {
	if (typeof document === "undefined") return;
	const canvas = document.createElement("canvas");
	canvas.width = 2048;
	canvas.height = 1024;
	const g = canvas.getContext("2d");
	g.fillStyle = g.createPattern(plasterCanvas(512, [229, 222, 203], 0.46), "repeat");
	g.fillRect(0, 0, 2048, 1024);
	const walls = finish(scene, "warmPlaster", "ffffff", 0.93);
	const scale = 128;
	function section(meshes, x, y, side, bounds) {
		for (const mesh of meshes) {
			const matrix = mesh.computeWorldMatrix(true);
			const points = mesh.getVerticesData(VertexBuffer.PositionKind);
			const uv = [];
			for (let i = 0; i < points.length; i += 3) {
				const pt = BABYLON.Vector3.TransformCoordinates(BABYLON.Vector3.FromArray(points, i), matrix);
				uv.push((x + (side ? pt.z : pt.x)) / 16, 1 - (y - pt.y) / 8);
			}
			mesh.setVerticesData(VertexBuffer.UVKind, new Float32Array(uv));
			mesh.material = walls;
		}
		g.save();
		g.beginPath();
		g.rect((bounds[0] + x - 0.1) * scale, (y - 4.12) * scale, (bounds[1] - bounds[0] + 0.2) * scale, 3.75 * scale);
		g.clip();
		g.fillStyle = "#251205";
		function shade(left, right, low, high, blur, strength) {
			g.filter = "blur(" + (blur * scale) + "px)";
			g.globalAlpha = strength;
			g.fillRect((x + left) * scale, (y - high) * scale, (right - left) * scale, (high - low) * scale);
		}
		const [start, end] = bounds;
		shade(start, end, 3.8, 4.53, 0.24, 0.51);
		shade(start, end, 0.1, 0.755, 0.19, 0.56);
		shade(start - 0.6, start, 0.4, 4.15, 0.21, 0.56);
		shade(end, end + 0.6, 0.4, 4.15, 0.21, 0.53);
		if (!side) {
			shade(-5.88, -4.04, 2.16, 3.15, 0.043, 0.57);
			shade(-6.35, -3.56, 0.55, 1.91, 0.145, 0.58);
			shade(-0.94, 0.94, 0.51, 2.55, 0.133, 0.54);
			shade(1.22, 4.63, 0.54, 2.86, 0.15, 0.58);
			for (const centre of [-2.5, 5.6]) shade(centre - 0.8, centre + 0.8, 0.55, 3.02, 0.076, 0.52);
		} else {
			for (const edge of side < 0 ? [-10.42, -8.37, -7.21, -5.16] : [-8.41, -7.19]) {
				shade(edge - 0.17, edge + 0.17, 0.58, 3.57, 0.16, 0.59);
			}
			if (side > 0) shade(-10.45, -9.53, 0.52, 2.36, 0.135, 0.78);
		}
		g.restore();
	}
	section(back, 8, 4.28, 0, [-6.635, 6.635]);
	section(west, 11.88, 8.28, -1, [-11.58, -4.15]);
	section(east, 19.88, 8.28, 1, [-11.58, -4.15]);
	walls.albedoTexture = texture(scene, canvas, { name: "plaster behind joinery", clamp: true });
}

export function finishes(scene) {
	const material = (...args) => finish(scene, ...args);
	const m = {
		plaster: material("ivoryLime", "fffdf7", 0.92),
		oak: material("oiledTeak", "ffffff", 0.49),
		dark: material("smokedTeak", "955f42", 0.55),
		black: material("bronzedIron", "382b23", 0.39, 0.55),
		metal: material("agedBrass", "d49c52", 0.34, 0.65),
		shadow: material("joineryRecess", "302623", 0.94),
		cane: material("splitBamboo", "b87c42", 0.72, 0, "63360f"),
		rattan: material("paleBamboo", "deaa64", 0.66, 0, "995a21"),
		silk: material("rawSilk", "ffffff", 0.87),
		light: material("ricePaper", "fff4dd", 0.96, 0, "ffca80"),
		clay: material("unglazedStoneware", "ad6247", 0.82),
		porcelain: material("creamPorcelain", "f8e9cc", 0.28),
		jade: material("celadon", "70aaa0", 0.29),
		ink: material("blueGlaze", "1d4454", 0.25),
		stem: material("stalk", "536b28"),
		leaf: material("forestLeaf", "ffffff", 0.66),
	};
	m.silk.backFaceCulling = m.leaf.backFaceCulling = false;
	m.silk.twoSidedLighting = m.leaf.twoSidedLighting = true;
	m.light.disableLighting = true;
	m.light.emissiveColor.scaleInPlace(1.7);
	if (typeof document !== "undefined") {
		skin(scene, m.plaster, plasterCanvas(512, [227, 220, 202], 0.48), 1.8, 0.07);
		skin(scene, m.oak, timberCanvas(512, [144, 91, 53]), 1.15, 0.09);
		skin(scene, m.silk, clothCanvas(256, [241, 236, 220]), 0.37, 0.12);
		m.dark.albedoTexture = m.oak.albedoTexture;
		m.dark.patternMetres = 1.1;
	}
	return m;
}
