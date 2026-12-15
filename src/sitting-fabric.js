import { texture, timberCanvas, bumpFromCanvas } from "./textures.js";
import { randomGenerator } from "./noise.js";

const flax = "#ebdec5", ink = "#243f59", denim = "#517e8e", clay = "#b75432", saffron = "#daa45b";

function sheet(width, height, base) {
	const c = document.createElement("canvas");
	c.width = width;
	c.height = height;
	const g = c.getContext("2d");
	g.fillStyle = base;
	g.fillRect(0, 0, width, height);
	return g;
}

// A stepped motif worked from the outside in, with a narrow thread of the
// previous colour showing between successive diamonds.
function diamond(g, x, y, radius, colours) {
	const step = Math.max(2, Math.round(radius / 13));
	colours.forEach((colour, layer) => {
		const r = Math.round(radius * (1 - layer / colours.length));
		g.fillStyle = colour;
		for (let row = 0; row < r; row += step) {
			const half = r - row;
			g.fillRect(x - half, y - row - step, half * 2, step);
			g.fillRect(x - half, y + row, half * 2, step);
		}
	});
}

function weave(g, drift = 0) {
	const { width, height } = g.canvas;
	const rand = randomGenerator(1209);
	const image = g.getImageData(0, 0, width, height);
	const before = image.data.slice();
	const warp = Array.from({ length: width }, () => (rand() - 0.5) * 0.11);
	for (let y = 0; y < height; y++) {
		const slip = Math.round((rand() - 0.5) * drift);
		const weft = 0.94 + rand() * 0.12;
		let slub = 0;
		for (let x = 0; x < width; x++) {
			if (rand() < 0.075) slub = (rand() - 0.5) * 0.14;
			const thread = ((x ^ y) & 2) ? 0.08 : -0.08;
			const shade = weft + warp[x] + thread + slub + 0.14 * (rand() - 0.5);
			const index = 4 * (y * width + x);
			const src = 4 * (y * width + (x + slip + width) % width);
			for (let c = 0; c < 3; c++) image.data[index + c] = before[src + c] * shade;
		}
	}
	g.putImageData(image, 0, 0);
	return g.canvas;
}

function ikat(rust) {
	const ground = rust ? clay : ink;
	const yarn = rust ? saffron : denim;
	const g = sheet(512, 512, ground);
	for (let y = 0; y <= 512; y += 128) {
		for (let x = 0; x <= 512; x += 128) {
			if (rust) {
				diamond(g, x, y, 57, [yarn, ground, flax, ground, ink, saffron]);
				diamond(g, x + 64, y + 64, 25, [flax, clay, saffron]);
			} else {
				diamond(g, x, y, 54, [denim, ink, flax, ink, denim, flax, ink]);
				diamond(g, x + 64, y + 64, 39, [denim, flax, ink, denim, ink]);
			}
		}
	}
	for (const x of [24, 488]) {
		g.fillStyle = ground;
		g.fillRect(x - 18, 0, 36, 512);
		g.fillStyle = flax;
		for (const dx of [-13, -8, 8, 13]) g.fillRect(x + dx, 0, 2, 512);
		for (let y = 0; y < 512; y += 17) diamond(g, x, y, 5, [yarn]);
	}
	return weave(g, 8);
}

function shawl() {
	const g = sheet(256, 512, "#31596c");
	for (let x = 0; x < 256; x += 16) {
		g.fillStyle = "#456d77";
		g.fillRect(x, 0, 3, 512);
	}
	for (const y of [28, 464]) {
		for (const d of [-14, -9, -4, 24, 29, 34]) {
			g.fillStyle = flax;
			g.fillRect(0, y + d, 256, 2);
		}
		for (let x = 0; x < 256; x += 20) diamond(g, x, y + 11, 9, [flax, ink, saffron]);
	}
	return weave(g, 2);
}

function rug() {
	const g = sheet(1536, 1152, "#d7bf99");
	const sand = "#d7bf99", earth = "#99553d", faded = "#af875f", blue = "#4c626b";
	for (let y = 96; y < 1152; y += 96) {
		for (let x = 96; x < 1536; x += 96) {
			if ((x + y) % 192 === 0) {
				diamond(g, x, y, 87, [faded, flax, sand, flax, sand]);
				diamond(g, x, y, 28, [blue, sand, earth, sand]);
			} else {
				diamond(g, x, y, 24, [earth, sand, faded]);
			}
		}
	}
	for (const [edge, width, colour] of [
		[0, 258, sand], [5, 10, earth], [20, 4, faded], [28, 7, blue], [69, 54, ink],
		[98, 8, earth], [109, 3, earth], [119, 5, flax],
	]) {
		g.strokeStyle = colour;
		g.lineWidth = width;
		g.strokeRect(edge, edge, 1536 - 2 * edge, 1152 - 2 * edge);
	}
	for (let x = 72; x < 1510; x += 48) {
		for (const y of [69, 1083]) diamond(g, x, y, 21, [flax, earth, saffron]);
	}
	for (let y = 120; y < 1060; y += 48) {
		for (const x of [69, 1467]) diamond(g, x, y, 21, [flax, earth, saffron]);
	}
	// Contact shadows from the low furniture, in the coordinates of the rug.
	g.save();
	g.scale(1536 / 4.56, 1152 / 3.44);
	g.translate(1.4 + 2.28, 7.10 + 1.72);
	function shadow(x, z, w, d, opacity, core = 0.23) {
		g.save();
		g.translate(x, z);
		g.scale(w, d);
		const gradient = g.createRadialGradient(0, 0, core, 0, 0, 1);
		gradient.addColorStop(0, "rgba(29,14,7," + opacity + ")");
		gradient.addColorStop(1, "rgba(29,14,7,0)");
		g.fillStyle = gradient;
		g.fillRect(-1, -1, 2, 2);
		g.restore();
	}
	// The plinth casts one long, soft rectangle, with short dark patches
	// inside it where each brass-shod foot compresses the pile.
	g.save();
	g.filter = "blur(35px)";
	g.fillStyle = "rgba(22,15,8,0.73)";
	g.fillRect(-2.54, -8.45, 3, 1.02);
	g.restore();
	shadow(-2.80, -6.38, 0.76, 0.72, 0.70, 0.30);
	for (const x of [-0.328, 0.328]) {
		for (const z of [-0.255, 0.248]) {
			const px = -2.80 + Math.cos(1.94) * x + Math.sin(1.94) * z;
			const pz = -6.38 + Math.cos(1.94) * z - Math.sin(1.94) * x;
			shadow(px, pz, 0.132, 0.12, 0.67);
			shadow(px, pz, 0.054, 0.05, 0.87, 0.45);
		}
	}
	for (const x of [-2.37, -1.04, 0.29]) {
		for (const z of [-8.315, -7.565]) shadow(x, z, 0.17, 0.161, 0.83, 0.37);
	}
	shadow(-1.13, -6.44, 1.02, 0.68, 0.77);
	shadow(-1.13, -6.44, 0.71, 0.418, 0.67, 0.65);
	shadow(-1.13, -6.44, 0.551, 0.327, 0.88, 0.91);
	g.restore();
	return weave(g, 4);
}

function cover() {
	const g = sheet(256, 384, "#1f4150");
	g.strokeStyle = saffron;
	g.lineWidth = 2;
	g.strokeRect(10, 10, 236, 364);
	g.fillStyle = flax;
	g.font = "26px Georgia";
	g.textAlign = "center";
	g.fillText("L A N N A", 128, 71);
	g.font = "italic 13px Georgia";
	g.fillText("The art of weaving", 128, 98);
	diamond(g, 128, 224, 88, [saffron, ink, flax, ink, clay, saffron, ink]);
	return g.canvas;
}

export function textiles(scene) {
	function material(name, colour, roughness, canvas) {
		const mat = new BABYLON.PBRMaterial("sitting" + name, scene);
		mat.albedoColor = BABYLON.Color3.FromHexString(colour).toLinearSpace();
		mat.metallic = 0;
		mat.roughness = roughness;
		mat.environmentIntensity = 0.40;
		mat.maxSimultaneousLights = 12;
		if (canvas) mat.albedoTexture = texture(scene, canvas, { name: mat.name });
		return mat;
	}
	const slub = weave(sheet(512, 512, "#f4eadb"));
	const linen = material("Linen", "#e3d8c9", 0.94, slub);
	linen.bumpTexture = texture(scene, bumpFromCanvas(slub, 18), { name: "linenWeave", gamma: false });
	linen.bumpTexture.level = 0.24;
	return {
		linen,
		trim: material("Cord", "#c7af87", 0.87),
		teak: material("Teak", "#d8cec2", 0.51, timberCanvas(512, [130, 76, 45])),
		blue: material("Indigo", "#ffffff", 0.92, ikat(false)),
		ochre: material("Ochre", "#d5834f", 0.87, slub),
		spice: material("Clay", "#e4d4bb", 0.93, ikat(true)),
		blanket: material("Shawl", "#ffffff", 0.91, shawl()),
		carpet: material("Rug", "#ede7dc", 0.98, rug()),
		jade: material("Celadon", "#7e9e88", 0.26),
		tea: material("Tea", "#4d240c", 0.21),
		book: material("Book", "#ffffff", 0.83, cover()),
	};
}
