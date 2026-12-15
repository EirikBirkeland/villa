// An open spread from the guest's sketchbook. The two wings are inked
// from one outline, then coloured with translucent washes.
import { texture } from "./textures.js";
import { finish } from "./house-finishes.js";

function butterfly(g, x, y, tilt, scale, colours) {
	g.save();
	g.translate(x, y);
	g.rotate(tilt);
	g.scale(scale, scale);
	g.lineWidth = 1.35;
	g.lineCap = "round";
	const ink = "#2d2d2c";
	const [blue, sea, rust] = colours;

	function path(d, fill) {
		const p = new Path2D(d);
		if (fill) {
			g.fillStyle = fill;
			g.fill(p);
		}
		g.strokeStyle = ink;
		g.stroke(p);
	}

	for (const sign of [-1, 1]) {
		g.save();
		g.scale(sign, 1);
		path("M0 8Q123 -15 114 22Q108 39 116 45Q97 48 104 60Q84 65 91 75Q75 73 89 111Q80 110 68 88Q58 96 50 88Q31 95 31 84Q3 77 0 8", ink);
		path("M4 5Q52 -76 154 -99Q168 -68 142 -26Q127 11 96 27Q62 32 4 15", ink);
		path("M5 5Q37 -36 122 -84L63 -28L148 -74Q117 -44 98 -31L132 -41Q117 -24 82 -11L119 -17L91 0L12 10Z", blue);
		path("M5 12L114 0L96 13L51 10L90 16L72 22L20 16Z", sea);
		path("M5 16Q28 24 88 29L63 51L58 41L54 55L36 40L33 48Q16 39 5 16", blue);
		for (let k = 0; k < 6; k++) {
			g.fillStyle = "#ece6cc";
			g.beginPath();
			g.ellipse(151 - k * 3 - k * k * 1.45, -79 + k * 18, 2.2, 6, k / 6, 0, Math.PI * 2);
			g.fill();
			g.fillStyle = k % 2 ? rust : sea;
			g.beginPath();
			g.ellipse(95 - k * 12, 39 + k * 11 - k * k, 3, 6.4, -0.3, 0, Math.PI * 2);
			g.fill();
		}
		path("M0 -7Q10 -53 32 -60");
		path("M0 -8Q-16 -16 0 -23Q10 -18 6 1Q8 32 0 56Z", ink);
		g.restore();
	}
	g.restore();
}

function sketches(scene) {
	const paper = document.createElement("canvas");
	paper.width = 1024;
	paper.height = 768;
	const g = paper.getContext("2d");
	const tint = g.createLinearGradient(0, 0, 1024, 0);
	[[0, "#ecdfbd"], [0.42, "#fff8e0"], [0.5, "#b19873"], [0.55, "#f8ebd3"], [1, "#fff6de"]]
		.forEach(([at, colour]) => tint.addColorStop(at, colour));
	g.fillStyle = tint;
	g.fillRect(0, 0, 1024, 768);
	g.fillStyle = "#403830";
	g.font = "italic 34px Georgia, serif";
	g.fillText("At the forest edge", 54, 93);
	g.font = "italic 24px Georgia, serif";
	g.fillText("Above the stream,  7 am", 94, 653);
	g.fillText("By the banana leaves", 672, 390);
	g.fillText("At dusk", 712, 690);
	g.fillRect(58, 115, 372, 1);
	butterfly(g, 250, 361, -0.32, 1.25, ["#36748a", "#97c9b6", "#dc8d34"]);
	butterfly(g, 775, 213, 0.16, 1.06, ["#ce743a", "#eeb041", "#e8dbba"]);
	butterfly(g, 763, 546, -0.18, 0.73, ["#70864a", "#d0cb87", "#ba632d"]);
	return texture(scene, paper, { name: "butterflies in ink", clamp: true });
}

export function journal(shop, m, x, y, z) {
	const { scene, beam, keep, rod } = shop;
	beam("clothboundCover", m.ink, x, y + 0.003, z, 0.317, 0.006, 0.425);
	for (const side of [-1, 1]) {
		beam("leaves", m.porcelain, x, y + 0.014, z + side * 0.103, 0.306, 0.016, 0.204);
	}
	const sheet = finish(scene, "watercolourPaper", "ffffff", 0.97);
	if (typeof document !== "undefined") sheet.albedoTexture = sketches(scene);
	const spread = keep(BABYLON.MeshBuilder.CreateGround("openJournal", { width: 0.411, height: 0.306 }, scene));
	spread.position.set(x, y + 0.0225, z);
	spread.rotation.y = -Math.PI / 2;
	spread.material = sheet;
	beam("ribbon", m.clay, x + 0.114, y + 0.024, z + 0.017, 0.183, 0.001, 0.009, -0.16);

	const line = (a, b, d, end, mat) => {
		const at = t => [x - 0.07 + t, y + 0.005, z + 0.27 - t * 0.14];
		rod("pencil", mat, at(a), at(b), d, end);
	};
	line(-0.016, -0.011, 0.0004, 0.0025, m.shadow);
	line(-0.011, 0, 0.0025, 0.009, m.rattan);
	line(0, 0.148, 0.009, 0.009, m.clay);
	line(0.148, 0.161, 0.0095, 0.0095, m.metal);
	line(0.161, 0.17, 0.009, 0.009, m.shadow);
}
