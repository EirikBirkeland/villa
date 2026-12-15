import { blocker } from "./mesh.js";
import { workshop, foliage } from "./house-craft.js";
import { potShadows } from "./ginger-jar.js";
import { journal } from "./field-journal.js";

function stool(shop, m, x, y, z) {
	const { rod, round, lathe } = shop;
	for (const a of [-1, 1]) {
		for (const b of [-1, 1]) {
			const end = [x + 0.155 * a, y, z + 0.155 * b];
			const start = [x + 0.123 * a, y + 0.386, z + 0.123 * b];
			rod("stoolLeg", m.oak, end, start, 0.038, 0.06);
			rod("stoolFoot", m.metal, end, [end[0] - a * 0.003, y + 0.039, end[2] - b * 0.003], 0.04, 0.042);
		}
	}
	lathe("stoolRing", m.dark, x, y, z, [[0.18, 0.155], [0.213, 0.155], [0.216, 0.179], [0.18, 0.19], [0.18, 0.155]]);
	round("stoolSeat", m.oak, x, y + 0.389, z, 0.411, 0.053, 0.445);
	round("stoolWelt", m.clay, x, y + 0.426, z, 0.442, 0.024);
	lathe("stoolCushion", m.silk, x, y, z, [
		[0.205, 0.428], [0.217, 0.437], [0.216, 0.463], [0.203, 0.481], [0.18, 0.487], [0.08, 0.492], [0, 0.49],
	]);
}

function readingLamp(shop, m, x, y, z) {
	const { lathe, round, ball, rod } = shop;
	lathe("lampBase", m.ink, x, y, z, [[0, 0], [0.107, 0], [0.11, 0.021], [0.083, 0.033], [0, 0.037]]);
	round("baseBead", m.metal, x, y + 0.016, z, 0.222, 0.006);
	const hinge = [x - 0.078, y + 0.45, z];
	const shade = [x + 0.172, y + 0.55, z - 0.14];
	rod("stem", m.metal, [x, y + 0.024, z], hinge, 0.016);
	rod("brassArm", m.metal, hinge, shade, 0.015);
	for (const point of [hinge, shade]) ball("pivot", m.metal, ...point, 0.042, 0.042, 0.042);
	const [sx, sy, sz] = shade;
	round("socket", m.metal, sx, sy - 0.028, sz, 0.047, 0.057);
	lathe("enamelHood", m.ink, sx, sy - 0.19, sz, [
		[0.15, 0], [0.152, 0.005], [0.15, 0.013], [0.084, 0.068], [0.054, 0.119], [0.05, 0.14], [0, 0.14],
	]);
	round("lampRim", m.metal, sx, sy - 0.19, sz, 0.308, 0.008);
	round("diffuser", m.light, sx, sy - 0.193, sz, 0.284, 0.007);
}

function binoculars(shop, m, x, y, z) {
	const { beam, rod } = shop;
	for (const side of [-1, 1]) {
		const at = t => [x + t * 0.97, y + 0.034 - 0.053 * t, z + t * 0.24 + side * 0.037];
		rod("fieldGlasses", m.black, at(-0.078), at(0.042), 0.074, 0.053);
		rod("barrel", m.shadow, at(-0.015), at(0.043), 0.07, 0.061);
		rod("barrelTrim", m.metal, at(0.041), at(0.046), 0.06);
		rod("eyeCup", m.black, at(0.046), at(0.071), 0.043, 0.051);
		rod("glass", m.ink, at(0.071), at(0.073), 0.041);
		rod("objective", m.ink, at(-0.079), at(-0.078), 0.059);
	}
	beam("bridge", m.black, x, y + 0.032, z, 0.081, 0.025, 0.1, -0.245);
	rod("focus", m.metal, [x, y + 0.061, z], [x + 0.024, y + 0.061, z + 0.006], 0.024);
}

export function fieldDesk(scene, m, floor) {
	const meshes = [];
	const shop = workshop(scene, meshes);
	const { beam, lathe, round, rod, ball } = shop;
	const x = -6.138, z = -6.217;
	const y = floor + 0.76;
	blocker(scene, "deskBlock", { x: 0.69, z: 1.51, px: x, py: floor, pz: z });
	blocker(scene, "stoolBlock", { x: 0.42, z: 0.42, px: -5.486, py: floor, pz: -6.088 });
	stool(shop, m, -5.486, floor, -6.088);

	beam("deskTop", m.oak, x, y - 0.024, z, 0.708, 0.048, 1.516);
	beam("deskLip", m.dark, x, y - 0.056, z, 0.691, 0.018, 1.494);
	beam("deskCarcass", m.dark, x, y - 0.114, z, 0.611, 0.111, 1.4);
	for (const side of [-1, 1]) {
		const end = z + side * 0.674;
		for (const dx of [-0.279, 0.279]) {
			const px = x + dx;
			const base = [px, floor, end];
			rod("leg", m.oak, base, [px, y - 0.06, end], 0.052, 0.089);
			round("toe", m.metal, px, floor + 0.04, end, 0.055, 0.08, 0.059);
			round("turnedLeg", m.dark, px, y - 0.21, end, 0.088, 0.052, 0.096);
		}
		beam("deskStretcher", m.oak, x, floor + 0.16, end, 0.56, 0.044, 0.036);
		const centre = z + side * 0.326;
		beam("drawerFace", m.oak, x + 0.317, y - 0.116, centre, 0.027, 0.098, 0.642);
		for (const h of [-0.026, 0.026]) {
			beam("drawerBead", m.dark, x + 0.332, y - 0.116 + h, centre, 0.005, 0.007, 0.581);
		}
		beam("drawerPull", m.metal, x + 0.349, y - 0.116, centre, 0.037, 0.014, 0.089);
		ball("keyhole", m.black, x + 0.331, y - 0.116, centre + side * 0.11, 0.006, 0.017, 0.011);
	}
	beam("backStretcher", m.oak, x - 0.278, floor + 0.16, z, 0.039, 0.055, 1.346);
	beam("leatherBlotter", m.shadow, x + 0.074, y + 0.002, z, 0.477, 0.004, 0.842);
	journal(shop, m, x + 0.096, y + 0.004, z - 0.008);
	readingLamp(shop, m, x - 0.123, y, z + 0.546);
	lathe("deskPot", m.jade, x - 0.198, y, z - 0.584, [
		[0, 0], [0.07, 0], [0.072, 0.018], [0.094, 0.047], [0.098, 0.12], [0.081, 0.15], [0.081, 0.171], [0.07, 0.171], [0.07, 0.145],
	]);
	round("pottingSoil", m.shadow, x - 0.198, y + 0.151, z - 0.584, 0.145, 0.014);
	foliage(shop, m, x - 0.198, y + 0.157, z - 0.584, 0.223, 317);
	binoculars(shop, m, x + 0.135, y, z - 0.557);
	const cx = x + 0.15, cz = z + 0.555;
	round("coaster", m.clay, cx, y + 0.004, cz, 0.152, 0.008);
	lathe("teaCup", m.porcelain, cx, y + 0.008, cz, [
		[0, 0], [0.033, 0], [0.034, 0.009], [0.043, 0.019], [0.05, 0.074], [0.046, 0.074], [0.042, 0.044],
	]);
	round("tea", m.dark, cx, y + 0.067, cz, 0.089, 0.003);
	const contacts = potShadows(scene, [
		[cx, y, cz, 0.074], [x - 0.198, y, z - 0.584, 0.074], [x - 0.123, y, z + 0.546, 0.103],
		[x + 0.135, y, z - 0.557, 0.056],
	]);
	contacts.material.alpha = 0.63;
	return [...meshes, contacts];
}
