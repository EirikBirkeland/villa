import { poly } from "./mesh.js";

// Sections from root to tip. Each holds the span, the leading and
// trailing edges along Z and the half thickness at the fullest point.
const dorsal = [
	[0.081, 0.15, -0.116, 0.023],
	[0.114, 0.119, -0.078, 0.019],
	[0.156, 0.088, -0.047, 0.015],
	[0.2, 0.053, -0.043, 0.011],
	[0.242, 0.012, -0.052, 0.007],
	[0.273, -0.03, -0.066, 0.0045],
	[0.289, -0.064, -0.076, 0.0025],
	[0.29, -0.077, -0.077, 0],
];
const pectoral = [
	[0.064, 0.237, 0.005, 0.025],
	[0.108, 0.215, 0.038, 0.018],
	[0.168, 0.171, 0.035, 0.015],
	[0.234, 0.114, 0.011, 0.011],
	[0.3, 0.048, -0.03, 0.007],
	[0.35, -0.015, -0.068, 0.0048],
	[0.376, -0.064, -0.092, 0.003],
	[0.382, -0.094, -0.094, 0],
];
// The upper lobe extends the axis of the spine past the fork. The
// indentation in its trailing edge is the subterminal notch.
const caudal = [
	[-0.149, -0.838, -0.838, 0],
	[-0.142, -0.809, -0.833, 0.003],
	[-0.108, -0.752, -0.804, 0.006],
	[-0.062, -0.689, -0.76, 0.012],
	[-0.024, -0.623, -0.732, 0.019],
	[0, -0.561, -0.734, 0.023],
	[0.035, -0.63, -0.762, 0.019],
	[0.078, -0.69, -0.81, 0.015],
	[0.114, -0.735, -0.848, 0.01],
	[0.146, -0.779, -0.884, 0.007],
	[0.15, -0.786, -0.857, 0.006],
	[0.159, -0.799, -0.898, 0.006],
	[0.194, -0.857, -0.932, 0.004],
	[0.214, -0.907, -0.95, 0.002],
	[0.222, -0.958, -0.958, 0],
];
const second = [
	[0.029, -0.373, -0.508, 0.009],
	[0.048, -0.395, -0.481, 0.008],
	[0.07, -0.425, -0.468, 0.005],
	[0.089, -0.463, -0.479, 0.003],
	[0.091, -0.482, -0.482, 0],
];
const pelvic = [
	[0.018, -0.168, -0.334, 0.012],
	[0.052, -0.2, -0.307, 0.009],
	[0.085, -0.239, -0.309, 0.007],
	[0.116, -0.293, -0.33, 0.003],
	[0.122, -0.334, -0.334, 0],
];

function sections(rows) {
	const result = [rows[0]];
	rows.slice(1).forEach((end, i) => {
		const a = rows[Math.max(0, i - 1)];
		const start = rows[i];
		const d = rows[Math.min(rows.length - 1, i + 2)];
		for (let j = 1; j <= 5; j++) {
			const t = j / 5;
			result.push(start.map((b, k) => {
				const c = end[k];
				return b + (c - b) * t * t * (3 - 2 * t)
					+ t * (1 - t) * ((c - a[k]) * (1 - t) - (d[k] - b) * t) / 2;
			}));
		}
	});
	return result;
}

const slate = [74, 79, 81], grey = [110, 110, 103], pearl = [211, 207, 192];
const black = [24, 28, 30], silver = [191, 188, 170], band = [226, 221, 202];
function blend(base, other, amount) {
	const t = Math.min(1, Math.max(0, amount));
	return base.map((v, i) => v + (other[i] - v) * t);
}

function pigment(kind, span, chord, height) {
	const wing = kind === "pectoral" || kind === "pelvic";
	let base = wing ? blend(grey, pearl, 0.5 - 0.65 * height) : slate;
	if (kind === "anal") base = pearl;
	if (kind === "caudal") base = blend(slate, grey, 0.42 - 2.5 * span);
	const rim = (chord - 0.895) * 9;
	base = blend(base, silver, rim);
	if (kind === "pelvic" || kind === "anal") return base;
	let tip = span;
	if (kind === "dorsal") tip = (span - 0.105) / 0.185;
	if (kind === "second") tip = (span - 0.04) / 0.051;
	if (kind === "pectoral") tip = (span - 0.07) / 0.312;
	if (kind === "caudal") tip = span > 0 ? span / 0.223 : -span / 0.149;
	tip += 0.078 * (chord - 0.48) + 0.015 * Math.sin(6 * chord);
	const line = kind === "dorsal" ? 0.657 : 0.784;
	const pale = kind === "dorsal" ? 0.106 : 0.056;
	const edged = blend(base, band, (tip - line + pale) / 0.054);
	return blend(edged, black, (tip - line) / 0.032);
}

export function buildFins(scene, mats, parent) {
	const positions = [], indices = [], colors = [];
	// Closed foil with a rounded leading edge and a fine trailing edge.
	const count = 28;
	function fin(kind, rows, project) {
		sections(rows).forEach(([span, front, back, thick], row) => {
			const start = positions.length / 3;
			for (let i = 0; i < count; i++) {
				const angle = 2 * Math.PI * i / count;
				const chord = 0.5 - 0.5 * Math.cos(angle);
				const z = front + chord * (back - front);
				const offset = thick * Math.sin(angle) * (1.32 - 0.89 * chord);
				const [x, y, height] = project(span, offset, chord);
				positions.push(x, y, z);
				const rgb = pigment(kind, span, chord, height);
				colors.push(...rgb.map(value => (value / 255) ** 2.2), 1);
				if (!row) continue;
				const k = start + i, next = start + (i + 1) % count;
				indices.push(k - count, k, next - count, next - count, k, next);
			}
		});
	}
	const vertical = (span, offset) => [offset, span, 0];
	fin("dorsal", dorsal, vertical);
	fin("second", second, vertical);
	fin("caudal", caudal, vertical);
	fin("anal", second.map(([y, a, b, w]) => [y * 0.88, a - 0.025, b - 0.025, w]), (y, x) => [-x, -y, 0]);
	for (const side of [-1, 1]) {
		fin("pectoral", pectoral, (span, offset, chord) => {
			const droop = 0.036 + span * 0.23 - 0.029 * chord;
			return [side * span, -droop - side * offset, -side * Math.sign(offset)];
		});
		fin("pelvic", pelvic, (span, offset) => [side * span, -0.041 - span * 0.34 - side * offset, -side * Math.sign(offset)]);
	}
	const mesh = poly(scene, "sharkFins", { positions, indices, mat: mats.sharkFin, parent });
	mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, new Float32Array(colors));
	return mesh;
}
