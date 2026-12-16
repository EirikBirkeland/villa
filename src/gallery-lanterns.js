import { cylinder } from "./mesh.js";
import { texture } from "./textures.js";
import { randomGenerator } from "./noise.js";

const { Mesh, VertexData } = BABYLON;

function shadePaper() {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 512;
	const g = canvas.getContext("2d");
	const gradient = g.createLinearGradient(0, 0, 0, 512);
	for (const [t, shade] of [[0, "#ad6029"], [0.14, "#eec47b"], [0.42, "#fffffb"],
		[0.66, "#fff8e3"], [0.84, "#ffd98b"], [1, "#c77438"]]) gradient.addColorStop(t, shade);
	g.fillStyle = gradient;
	g.fillRect(0, 0, 512, 512);
	const random = randomGenerator(472);
	for (let y = 7; y < 512; y += 21) {
		g.fillStyle = "rgba(110,47,15,0.13)";
		g.fillRect(0, y, 512, 1.75);
	}
	for (let x = 0; x < 512; x += 64) {
		const shade = g.createLinearGradient(x, 0, x + 64, 0);
		shade.addColorStop(0, "rgba(111,53,18,0.42)");
		shade.addColorStop(0.2, "rgba(111,53,18,0.02)");
		shade.addColorStop(0.8, "rgba(111,53,18,0.04)");
		shade.addColorStop(1, "rgba(111,53,18,0.42)");
		g.fillStyle = shade;
		g.fillRect(x, 0, 64, 512);
	}
	g.fillStyle = "rgba(97,55,15,0.11)";
	for (let fibre = 0; fibre < 5200; fibre++) g.fillRect(random() * 512, random() * 512, random() * 6, 1);
	return canvas;
}

// The paper bows slightly out between eight bent brass stays. The stays
// follow each change of section, from the top collar to the lower ring.
const shape = [[-0.222, 0.105], [-0.155, 0.156], [0.008, 0.248], [0.081, 0.229], [0.168, 0.16], [0.209, 0.083]];

function shade(scene, x, y, z, mat, stays) {
	const data = new VertexData();
	data.positions = [];
	data.uvs = [];
	data.indices = [];
	data.normals = [];
	const steps = stays ? 1 : 5;
	for (let section = 0; section < 8; section++) {
		for (const [rise, radius] of shape) {
			const first = data.positions.length / 3;
			for (let index = 0; index <= steps; index++) {
				const t = index / steps;
				const angle = (section + (stays ? 0 : t)) * Math.PI / 4;
				const width = radius + (stays ? 0.002 : -0.008 * Math.sin(Math.PI * t));
				const offset = stays ? (t - 0.5) * 0.009 : 0;
				data.positions.push(x + Math.sin(angle) * width + Math.cos(angle) * offset, y + rise,
					z + Math.cos(angle) * width - Math.sin(angle) * offset);
				data.uvs.push((section + t) / 8, (rise + 0.222) / 0.431);
				if (rise === shape[0][0] || index === 0) continue;
				const b = first + index;
				const a = b - steps - 1;
				data.indices.push(a - 1, b - 1, a, a, b - 1, b);
			}
		}
	}
	VertexData.ComputeNormals(data.positions, data.indices, data.normals);
	const mesh = new Mesh(stays ? "galleryStays" : "gallerySilk", scene);
	data.applyToMesh(mesh);
	mesh.material = mat;
}

export function galleryLanterns(scene, centre, floor, bays, { brass, bronze, paper }) {
	if (typeof document !== "undefined") paper.emissiveTexture = texture(scene, shadePaper(), { name: "mulberry paper" });
	for (const [start, end] of bays) {
		for (const hand of [-1, 1]) {
			const x = centre + 3 * hand;
			const z = (start + end) / 2;
			const y = floor + 3.25;
			const round = (mat, rise, height, diameter, top = diameter) => cylinder(scene, "galleryPendant", {
				px: x, py: y + rise, pz: z, height, diameter, diameterTop: top, tessellation: 32, mat,
			});
			round(bronze, 0.828, 0.07, 0.193);
			round(brass, 0.789, 0.014, 0.172);
			round(bronze, 0.505, 0.57, 0.018);
			round(brass, 0.252, 0.063, 0.096, 0.034);
			round(bronze, 0.215, 0.031, 0.192);
			round(brass, 0.203, 0.011, 0.198);
			shade(scene, x, y, z, paper, false);
			shade(scene, x, y, z, brass, true);
			round(brass, 0.007, 0.009, 0.5);
			round(bronze, -0.219, 0.026, 0.23);
			round(brass, -0.232, 0.009, 0.232);
			round(paper, -0.235, 0.008, 0.195);
			round(brass, -0.251, 0.034, 0.02, 0.073);
		}
	}
}
