import { groundNoise, randomGenerator } from "./noise.js";
import { texture, clothCanvas, bumpFromCanvas, timberCanvas } from "./textures.js";
import { LIGHT_SLOTS } from "./materials.js";

const { Color3, PBRMaterial } = BABYLON;

function canvas(width, height) {
	const sheet = document.createElement("canvas");
	sheet.width = width;
	sheet.height = height;
	return sheet.getContext("2d");
}

// A woodcut of the hills across the water. Each ridge has a long outline,
// then a broken tree line and dry flecks in the ink.
function print() {
	const ctx = canvas(1024, 512);
	const random = randomGenerator(739);
	const sky = ctx.createLinearGradient(0, 0, 0, 360);
	sky.addColorStop(0, "#afc3b2");
	sky.addColorStop(0.58, "#e9d5aa");
	sky.addColorStop(1, "#f1c181");
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, 1024, 512);
	ctx.fillStyle = "#d15c32";
	ctx.beginPath();
	ctx.arc(678, 155, 88, 0, 2 * Math.PI);
	ctx.fill();

	for (let $_ = 0; $_ < 200; $_++) {
		ctx.fillStyle = "rgba(255,238,201,0.24)";
		ctx.fillRect(random() * 1024, 75 + random() * 144, random() * 80, 0.3 + random());
	}
	const inks = ["#b9a689", "#889986", "#457275", "#2c5863", "#163949"];
	inks.forEach((ink, layer) => {
		for (let x = 0; x < 1024; x++) {
			const sample = wave => groundNoise(x, 0, wave, 551 + 59 * layer + wave);
			const slope = (layer % 2 ? x : 1024 - x) / 1024;
			const tree = (1 + layer) * (0.8 * random() + 1.9 * sample(6));
			const y = 242 + layer * 48 - slope * 164 + sample(150) * 82 + sample(33) * 14 - tree;
			ctx.fillStyle = ink;
			ctx.fillRect(x, y, 1, 512 - y);
			if (random() < 0.32) {
				ctx.fillStyle = "rgba(249, 215, 161, 0.13)";
				ctx.fillRect(x, y + random() * 42, 1, random() * 8);
			}
		}
	});
	// Cut fine, glinting steps back through the ink on the near slope.
	ctx.lineWidth = 1.6;
	for (let row = 0; row < 11; row++) {
		ctx.strokeStyle = row % 3 ? "#709284" : "#dfac64";
		ctx.beginPath();
		const y = 342 + row * 14;
		ctx.moveTo(0, y);
		ctx.bezierCurveTo(115, y - 44, 136 + row * 21, y + 53, 430 + row * 26, y + 23);
		ctx.stroke();
	}
	// Bamboo in the margin, with leaves cut in pairs from each thin branch.
	function branch(x, y, length, angle, depth) {
		const tipX = x + Math.cos(angle) * length;
		const tipY = y + Math.sin(angle) * length;
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.quadraticCurveTo(x + 0.6 * (tipX - x), y + 0.25 * (tipY - y), tipX, tipY);
		ctx.lineWidth = depth * 1.7 + 0.9;
		ctx.strokeStyle = "#142f35";
		ctx.stroke();
		if (depth) {
			for (const tilt of [-0.63, 0.05, 0.66]) branch(tipX, tipY, length * (0.58 + random() * 0.17), angle + tilt, depth - 1);
		} else {
			for (let leaf = 0; leaf < 6; leaf++) {
				const t = (leaf + 1) / 6;
				ctx.save();
				ctx.translate(x + t * (tipX - x), y + t * (tipY - y));
				ctx.rotate(angle + (leaf % 2 ? -0.86 : 0.76) + random() * 0.56);
				ctx.scale(0.6 + random() * 0.6, 1);
				ctx.fillStyle = random() > 0.2 ? "#132f37" : "#2b4444";
				ctx.beginPath();
				ctx.moveTo(0, 0);
				ctx.quadraticCurveTo(24, -11, 63, 9);
				ctx.quadraticCurveTo(22, 2, 0, 0);
				ctx.fill();
				ctx.restore();
			}
		}
	}
	branch(-9, 36, 145, 0.16, 3);
	branch(-14, 186, 92, 0.35, 2);
	const image = ctx.getImageData(0, 0, 1024, 512);
	for (let index = 0; index < image.data.length; index += 4) {
		const fleck = (random() - 0.5) * 21 + (random() > 0.988 ? 34 : 0);
		for (let channel = 0; channel < 3; channel++) image.data[index + channel] += fleck;
	}
	ctx.putImageData(image, 0, 0);
	return ctx.canvas;
}

// Cotton diamonds on a dark warp. Stagger the dye edge a thread at a time.
function runner() {
	const ctx = canvas(512, 512);
	const random = randomGenerator(109);
	ctx.fillStyle = "#213a50";
	ctx.fillRect(0, 0, 512, 512);
	for (let y = 0; y < 512; y += 2) {
		const edge = Math.min(y, 510 - y);
		for (let x = 0; x < 512; x += 2) {
			const shift = random() * 5 - 2.5;
			const cross = Math.abs(((x + shift + 128) % 128) - 64);
			const diamond = cross + Math.abs(((y + 64) % 128) - 64);
			let colour = (x % 4 === y % 4) ? "#2b465b" : "#23374d";
			if (diamond < 47 || diamond > 84) colour = "#36546a";
			if (Math.abs(diamond - 32) < 3 || cross + Math.abs(64 - edge) < 21) colour = "#c49661";
			if (edge < 18 || (edge > 34 && edge < 88)) colour = "#622d27";
			if (Math.abs(cross - 32) + Math.abs(62 - edge) < 21) colour = "#dba76d";
			if (Math.abs(cross - 32) + Math.abs(62 - edge) < 10) colour = "#4c3740";
			if ([16, 26, 34, 88, 98, 112].some(line => Math.abs(edge - line) < 2)) colour = "#e8d3a1";
			ctx.fillStyle = colour;
			ctx.fillRect(x, y, 2, 2);
		}
	}
	for (let x = 0; x < 512; x += 3) {
		ctx.fillStyle = "rgba(243,222,181,0.1)";
		ctx.fillRect(x, 0, 1, 512);
		ctx.fillStyle = "rgba(29,15,23,0.12)";
		ctx.fillRect(0, x, 512, 1);
	}
	return ctx.canvas;
}

function basketWeave() {
	const ctx = canvas(256, 256);
	const rand = randomGenerator(72);
	ctx.fillStyle = "#61391e";
	ctx.fillRect(0, 0, 256, 256);
	for (let row = 0; row < 16; row++) {
		for (let col = 0; col < 16; col++) {
			ctx.save();
			ctx.translate(col * 16 + 8, row * 16 + 8);
			if ((col + row) % 2) ctx.rotate(Math.PI * 0.5);
			ctx.fillStyle = rand() < 0.5 ? "#b78b54" : "#c39561";
			ctx.fillRect(-8, -7, 16, 14);
			ctx.fillStyle = "rgba(84,46,16,.4)";
			ctx.fillRect(-8, -7, 4, 14);
			ctx.fillRect(5, -7, 3, 14);
			ctx.fillStyle = "rgba(249,201,145,.46)";
			ctx.fillRect(-5, -6, 10, 2);
			ctx.fillRect(-5, 2, 10, 1);
			ctx.restore();
		}
	}
	return ctx.canvas;
}

function lampSilk() {
	const cloth = clothCanvas(256, [246, 225, 188]);
	const ctx = cloth.getContext("2d");
	for (let x = 0; x < 256; x += 16) {
		ctx.fillStyle = "rgba(106,56,29,0.32)";
		ctx.fillRect(x, 0, 3, 256);
		ctx.fillStyle = "rgba(150,70,27,0.14)";
		ctx.fillRect(x + 3, 0, 4, 256);
	}
	return cloth;
}

export function bedroomMaterials(scene) {
	function surface(name, hex, roughness = 0.79) {
		const mat = new PBRMaterial(name, scene);
		mat.albedoColor = Color3.FromHexString(hex).toLinearSpace();
		mat.metallic = 0;
		mat.roughness = roughness;
		mat.maxSimultaneousLights = LIGHT_SLOTS;
		mat.specularIntensity = 0.25;
		mat.environmentIntensity = 0.28;
		return mat;
	}
	const teak = surface("bedTeak", "#ffffff", 0.58);
	const walnut = surface("bedTrim", "#795445", 0.63);
	const linen = surface("bedLinen", "#ffffff");
	const indigo = surface("bedIndigo", "#ffffff");
	const picture = surface("bedPrint", "#ffffff");
	const brass = surface("bedBrass", "#eab967", 0.33);
	brass.metallic = 0.62;
	brass.specularIntensity = 0.63;
	const ceramic = surface("bedCeladon", "#769e8a", 0.34);
	ceramic.specularIntensity = 0.52;
	const shade = surface("bedLampSilk", "#ffe2ac");
	shade.emissiveColor = new Color3(1.78, 1.13, 0.58);
	const cane = surface("bedCane", "#ffffff");
	const materials = { teak, walnut, linen, indigo, picture, brass, ceramic, shade, cane };
	if (typeof document === "undefined") return materials;

	const wood = timberCanvas(256, [158, 100, 61]);
	teak.albedoTexture = texture(scene, wood, { name: "bed timber" });
	walnut.albedoTexture = teak.albedoTexture;
	const cotton = clothCanvas(256, [248, 247, 241]);
	linen.albedoTexture = texture(scene, cotton, { name: "bed cotton" });
	linen.bumpTexture = texture(scene, bumpFromCanvas(cotton, 0.9), { name: "bed weave", gamma: false });
	linen.bumpTexture.level = 0.32;
	linen.patternMetres = 0.32;
	linen.backFaceCulling = false;
	linen.twoSidedLighting = true;
	indigo.albedoTexture = texture(scene, runner(), { name: "indigo diamonds" });
	indigo.backFaceCulling = false;
	indigo.twoSidedLighting = true;
	cane.albedoTexture = texture(scene, basketWeave(), { name: "bedside mat" });
	cane.patternMetres = 0.265;
	shade.albedoTexture = texture(scene, lampSilk(), { name: "raw silk" });
	shade.emissiveTexture = shade.albedoTexture;
	shade.patternMetres = 0.31;
	picture.albedoTexture = texture(scene, print(), { name: "hills at dawn", clamp: true });
	return materials;
}
