import { poly, blocker } from "./mesh.js";
import { potShadows } from "./ginger-jar.js";
import { foliage, lantern, workshop } from "./house-craft.js";

const TAU = Math.PI * 2;

// Wind through the open doors only catches the two inner drops. A ripple
// travels down from the tieback, lifting the hem as it swings into the room.
function inBreeze(fabric, positions, sign) {
	const base = new Float32Array(positions);
	const bent = base.slice();
	const kind = BABYLON.VertexBuffer.PositionKind;
	const reach = new Float32Array(base.length / 3);
	let count = 0;
	while (base[3 * count + 1] < 1.77) {
		reach[count] = (1.77 - base[3 * count + 1]) ** 1.67;
		count++;
	}
	let resting = true;
	return (time, opening) => {
		if (fabric.isDisposed() || (!opening && resting)) return;
		resting = !opening;
		const gust = opening * (0.49 + 0.28 * Math.sin(0.69 * time) + 0.22 * Math.sin(1.22 * time + sign));
		for (let i = 0; i < count; i++) {
			const k = i * 3;
			const phase = 2.76 * time + 3.1 * base[k + 1] + 3 * base[k];
			const swing = reach[i] * gust;
			const push = swing * (0.094 + 0.061 * Math.sin(phase) + 0.02 * Math.cos(1.71 * phase));
			bent[k] = base[k] + 0.036 * sign * swing * Math.sin(phase - 1.4);
			bent[k + 1] = base[k + 1] + 0.46 * push * push;
			bent[k + 2] = base[k + 2] - push;
		}
		fabric.updateVerticesData(kind, bent);
	};
}

// Pull linen into a loose waist at the tie. The pleats spread back
// out at the hem and the outer edge hangs slightly lower.
function curtain(shop, m, x, z, alongX, sign, width) {
	const { scene, keep } = shop;
	const positions = [], indices = [], colors = [], uvs = [];
	const count = 72;
	for (let i = 0; i <= 28; i++) {
		const t = i / 28;
		const bunch = Math.exp(-(((t - 0.395) / 0.154) ** 2));
		for (let j = 0; j <= count; j++) {
			const s = j / count;
			const angle = TAU * (s * 5 + 0.095 * Math.sin(t * 4 + s * 6));
			const depth = (0.055 - 0.023 * bunch) * (Math.cos(angle) + 0.23 * Math.sin(2 * angle));
			const drift = sign * width * ((s - 0.32) * (1 - 0.45 * bunch) + 0.11 * Math.sin(t * 2.9) - 0.25 * bunch);
			const y = 0.624 + t * 2.984 + 0.022 * (1 - t) * Math.cos(angle + 0.6);
			positions.push(x + (alongX ? drift : depth), y, z + (alongX ? depth : drift));
			uvs.push(s * width / 0.26, t * 8);
			const shade = (0.79 + 0.17 * Math.sin(angle + 0.24)) * (i === 27 || i === 1 ? 0.82 : 1);
			colors.push(shade, shade, shade, 1);
			if (!i || !j) continue;
			const k = positions.length / 3 - 1;
			indices.push(k - count - 2, k - 1, k, k - count - 2, k, k - count - 1);
		}
	}
	const nearDoor = alongX && Math.abs(x) < 2;
	const fabric = keep(poly(scene, "linenFold", { positions, indices, uvs, mat: m.silk, updatable: nearDoor }));
	if (nearDoor) {
		fabric.stir = inBreeze(fabric, positions, sign);
		scene.curtains.push(fabric);
	}
	fabric.setVerticesData(BABYLON.VertexBuffer.ColorKind, new Float32Array(colors));
	const tie = sign * -0.048 * width;
	const cx = x + (alongX ? tie : 0), cz = z + (alongX ? 0 : tie);
	for (const h of [1.777, 1.797, 1.817]) {
		const ring = shop.round("braidedTie", m.cane, cx, h, cz, 0.13, 0.021);
		ring.scaling[alongX ? "x" : "z"] = width * 0.61 / 0.13;
	}
}

function windowTrim(shop, m, side, centre, span) {
	const { beam, rod, ball } = shop;
	const plane = side * 6.604, track = side * 6.442;
	for (const sign of [-1, 1]) {
		const z = centre + sign * (span / 2 + 0.032);
		beam("windowCasing", m.oak, plane, 2.2, z, 0.088, 2.55, 0.078);
		beam("windowStop", m.dark, plane - side * 0.045, 2.2, z, 0.016, 2.45, 0.019);
		beam("windowRailBracket", m.black, side * 6.53, 3.607, z + sign * 0.22, 0.186, 0.043, 0.042);
		curtain(shop, m, track, z + sign * 0.09, false, -sign, 0.45);
		ball("finial", m.metal, track, 3.607, z + sign * 0.35, 0.068, 0.068, 0.093);
	}
	rod("drapeRail", m.black, [track, 3.607, centre - span / 2 - 0.38], [track, 3.607, centre + span / 2 + 0.38], 0.031);
	beam("windowSill", m.oak, plane, 1.002, centre, 0.21, 0.076, span + 0.24);
	beam("windowCasing", m.oak, plane, 3.415, centre, 0.089, 0.087, span + 0.18);
	beam("windowTransom", m.dark, plane, 2.97, centre, 0.064, 0.039, span);
	if (span > 1.4) beam("casement", m.oak, plane, 2.18, centre, 0.056, 2.34, 0.044);
}

export function finishShell(scene, m, room) {
	scene.curtains = [];
	const meshes = [];
	const shop = workshop(scene, meshes);
	const { beam, rod, lathe, round } = shop;
	const F = room.floor, top = room.ceiling;

	// The large beams carry smaller joists. A recessed strip on each
	// side of the beam breaks the line where wood meets lime plaster.
	for (const z of [-4.67, -6.38, -8.12, -9.86, -11.37]) {
		beam("overheadBeam", m.oak, 0, top - 0.109, z, 13.25, 0.22, 0.168);
		beam("beamCap", m.dark, 0, top - 0.027, z, 13.25, 0.054, 0.26);
		for (const side of [-1, 1]) {
			beam("beamRebate", m.dark, 0, top - 0.173, z + side * 0.086, 13.24, 0.019, 0.012);
		}
	}
	for (let i = -9; i <= 9; i++) beam("ceilingBatten", m.oak, i * 0.698, top - 0.026, -7.846, 0.051, 0.052, 7.45);
	for (const side of [-1, 1]) {
		beam("wallPlate", m.dark, side * 6.548, top - 0.125, -7.835, 0.157, 0.257, 7.47);
		beam("wallSkirt", m.oak, side * 6.597, F + 0.071, -7.856, 0.05, 0.142, 7.43);
		beam("skirtBead", m.dark, side * 6.607, F + 0.154, -7.856, 0.034, 0.023, 7.43);
	}
	// Teak jambs with a small shadow line. Leave the sliding leaf's
	// travel and the route through to the back garden entirely clear.
	for (const [cx, width, head] of [[-2.5, 1.25, 2.86], [5.6, 1.4, 2.85]]) {
		for (const side of [-1, 1]) {
			const x = cx + side * (width / 2 + 0.061);
			beam("doorCasing", m.oak, x, (F + head) / 2, -11.519, 0.122, head - F, 0.11);
			beam("casingBead", m.dark, x + side * 0.045, (F + head) / 2, -11.454, 0.021, head - F, 0.021);
		}
		beam("doorCrown", m.oak, cx, head + 0.075, -11.516, width + 0.3, 0.15, 0.109);
		beam("doorCrownLip", m.dark, cx, head + 0.16, -11.492, width + 0.37, 0.032, 0.16);
		beam("transomRecess", m.shadow, cx, head + 0.48, -11.56, width, 0.57, 0.026);
		for (const edge of [-1, 1]) {
			beam("grilleRail", m.dark, cx, head + 0.48 + edge * 0.277, -11.509, width + 0.096, 0.058, 0.088);
			beam("grilleStile", m.oak, cx + edge * (width / 2 + 0.011), head + 0.48, -11.512, 0.072, 0.496, 0.084);
		}
		for (let i = -5; i <= 5; i++) {
			beam("transomSlats", m.oak, cx + i * (width / 12), head + 0.48, -11.513, 0.038, 0.5, 0.058);
		}
	}
	for (const [a, b] of [[-6.59,-3.19],[-1.81,4.83],[6.37,6.61]]) {
		beam("rearSkirt", m.oak, (a + b) / 2, F + 0.075, -11.55, b - a, 0.15, 0.05);
	}
	windowTrim(shop, m, -1, -6.2, 1.9);
	windowTrim(shop, m, -1, -9.4, 1.9);
	windowTrim(shop, m, 1, -7.8, 1);
	for (const [start, end] of [[-4.17, -1.69], [1.69, 5.98]]) {
		rod("frontRail", m.black, [start - 0.04, 3.61, -4.47], [end + 0.04, 3.61, -4.47], 0.035);
		for (const x of [start, end]) {
			beam("railSupport", m.black, x, 3.61, -4.25, 0.043, 0.04, 0.46);
			curtain(shop, m, x, -4.47, true, x === start ? 1 : -1, 0.6);
		}
	}

	lantern(shop, m, -1.06, -6.78, 3.03, 0.52, 0.58, top);
	for (const z of [-6.8, -7.7]) lantern(shop, m, 4.03, z, 2.53, 0.326, 0.454, top);
	// A broad-leaved indoor plant brings the garden up to the glass.
	const pots = [[5.884, -5.34, 177], [-5.95, -4.72, 212]];
	for (const [x, z, seed] of pots) {
		lathe("handThrownPot", m.clay, x, F, z, [
			[0, 0], [0.16, 0], [0.17, 0.04], [0.195, 0.061], [0.227, 0.22],
			[0.229, 0.3], [0.217, 0.386], [0.23, 0.39], [0.23, 0.42], [0.21, 0.42], [0.2, 0.36],
		]);
		round("soil", m.shadow, x, F + 0.375, z, 0.407, 0.03);
		foliage(shop, m, x, F + 0.385, z, x > 0 ? 0.68 : 0.55, seed);
		blocker(scene, "terracottaPot", { x: 0.44, z: 0.44, px: x, py: F, pz: z });
	}
	// A pot of herbs on the refrigerator, just clear of the ventilation gap.
	lathe("herbCrock", m.clay, 6.312, F + 1.792, -9.795, [
		[0, 0], [0.096, 0], [0.116, 0.016], [0.136, 0.148], [0.148, 0.149],
		[0.149, 0.177], [0.129, 0.177], [0.129, 0.156],
	]);
	round("soil", m.shadow, 6.312, F + 1.95, -9.795, 0.26, 0.012);
	foliage(shop, m, 6.312, F + 1.956, -9.795, 0.342, 503);
	meshes.push(potShadows(scene, pots.map(([x, z]) => [x, F, z, 0.166])));
	return meshes;
}
