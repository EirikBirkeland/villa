import { form, joint, mix, shade, smooth } from "./turtle-form.js";

const olive = [0.057, 0.052, 0.025];
const black = [0.0095, 0.0088, 0.0053];
const straw = [0.7, 0.449, 0.082];
const horn = [0.44, 0.285, 0.093];

function section(keys, z) {
	const next = keys.findIndex(row => row[0] >= z);
	if (next === 0) return keys[0];
	if (next === -1) return keys[keys.length - 1];
	const before = keys[next - 1];
	const after = keys[next];
	return mix(before, after, (z - before[0]) / (after[0] - before[0]));
}

// Three yellow bands. The upper one passes over the orbit, the middle
// ends at the eye and the lower follows the jaw to the tip of the beak.
function pattern(z, h, side) {
	const crest = 0.58 + 0.09 * Math.sin(0.26 * z + 1.4);
	const cheek = 0.04 + 0.092 * Math.sin(z * 0.23 - 1);
	const chin = -0.43 - 0.04 * Math.sin(0.32 * z);
	const upper = 0.162 * smooth((32 - z) / 6) - Math.abs(h - crest);
	const middle = 0.142 * smooth((24 - z) / 5) - Math.abs(h - cheek);
	const lower = 0.15 - Math.abs(h - chin);
	const band = smooth((Math.max(upper, middle, lower) + 0.011 * Math.sin(z * 1.53 + side)) * 18);
	const head = mix([0.012, 0.015, 0.01], olive, smooth((h - 0.32) * 1.52));
	const throat = mix(head, horn, smooth((-h - 0.59) * 4.8));
	return mix(throat, straw, band);
}

// The neck is drawn back along its length, with progressively deeper
// transverse creases towards the shell.
function neck(scene, head, mats) {
	const skin = form(scene, head, "Neck", mats.turtleSkin);
	skin.patch(65, 60, (t, round) => {
		const z = -22 + t * 36;
		const h = Math.sin(round * Math.PI * 2);
		const side = Math.cos(round * Math.PI * 2);
		const fold = (0.5 + 0.5 * Math.cos(1.88 * z + 1.43 * h + 0.5 * Math.sin(z * 0.86))) ** 4;
		const width = 9.4 + 2.4 * (1 - t) - 0.62 * fold - 3.2 * smooth((z - 4) / 5);
		const rise = -5.1 + 9.4 * t * t;
		const tone = (0.21 + 0.79 * smooth((z + 6) / 14)) * (1 - fold * 0.49);
		return [width * side, rise + (8.2 - 0.51 * fold - 2.1 * smooth((z - 4) / 6)) * h, z, shade(pattern(z, h, side), tone), z / 15, round * 3];
	}, true);
	return skin.mesh();
}

const skull = [
	// z, centre height, cheek, crown, chin
	[5, 1.18, 7.85, 6.32, 6.72], [9, 3.36, 9.34, 8.34, 8], [14, 6.1, 11.3, 9.67, 9.7],
	[18, 8.54, 12.08, 10.06, 10.37], [22, 10.1, 11.83, 9.85, 10.4],
	[26, 11.42, 10.61, 9.22, 10.27], [30, 12.17, 8.71, 7.68, 9.1],
	[33, 12.36, 7.35, 6.14, 8.17], [35, 12.37, 6.2, 5.34, 7.41],
	[37, 12.51, 4.63, 4.66, 6.15], [38, 12.55, 3.48, 4.15, 5.1],
	[38.76, 12.51, 2.21, 3.36, 3.78], [39, 12.47, 1.42, 2.36, 2.91], [39.2, 12.46, 0, 0, 0],
];

function face(scene, head, mats) {
	const skin = form(scene, head, "Skull", mats.turtleSkin);
	const details = form(scene, head, "Beak", mats.turtleCream);
	const crease = form(scene, head, "Mouth", mats.turtleShellDark);
	skin.patch(82, 84, (t, round) => {
		const z = 5 + 34.2 * (1 - (1 - t) ** 1.49);
		const [, height, width, top, jaw] = section(skull, z);
		const h = Math.sin(round * Math.PI * 2);
		const side = Math.cos(round * Math.PI * 2);
		const x = side * width;
		const y = height + h * (h > 0 ? top : jaw);
		const orbit = Math.exp(-0.052 * ((z - 26.6) ** 2 + (y - 13.35) ** 2));
		const brow = Math.exp(-0.088 * ((z - 25.6) ** 2 + (y - 17.02) ** 2));
		let colour = pattern(z, h, side);
		const beak = smooth((z - 27) / 8) * (1 - smooth((y - 9.32) / 1.87));
		colour = mix(colour, horn, beak);
		const fold = (0.5 + 0.5 * Math.cos(z * 2 + h * 2)) ** 5 * smooth((14 - z) / 6);
		const value = 1 - 0.52 * orbit - 0.35 * fold;
		const snout = smooth((z - 34) / 5);
		return [x * (1 - 0.073 * orbit + 0.053 * brow - 0.05 * fold), y, z, shade(colour, value), (z - snout * y * 0.4) / 19, round * 4];
	}, true);

	// The hooked upper jaw fits over a narrower lower one. A dark furrow
	// follows both halves of the bill right around the front.
	const lip = [], bill = [];
	for (const side of [-1, 1]) {
		for (let step = side < 0 ? 0 : 1; step <= 37; step++) {
			const t = side < 0 ? step / 37 : 1 - step / 37;
			const z = 21.6 + 17.4 * (1 - (1 - t) ** 1.48);
			const [, height, width, , jaw] = section(skull, z);
			const target = 9.52 - 1.58 * smooth((t - 0.64) / 0.36);
			const h = Math.max(-0.91, (target - height) / jaw - 0.33 * (1 - smooth(t / 0.49)));
			const x = side * (width * Math.sqrt(1 - h * h) + 0.04) * smooth((1 - t) * 8.1);
			const y = height + h * jaw - 0.84 * smooth((t - 0.85) / 0.15);
			const depth = 0.095 + 0.195 * smooth(t * 4);
			lip.push([x, y, z, depth, depth, black]);
			const rim = smooth((z - 24) / 6);
			bill.push([x * 1.011, y + depth + 0.16, z, 0.34 * rim, 0.49 * rim, mix(straw, horn, rim)]);
		}

		// The tympanum sits under the rear of the eye.
		skin.ball(side * 11.82, 8.76, 17.22, 0.35, 1.93, 2.14, [0.151, 0.101, 0.026]);
		details.ball(side * 2.49, 14.04, 38.13, 0.97, 0.88, 0.61, olive);
		crease.ball(side * 2.56, 14.14, 38.59, 0.63, 0.56, 0.38, black);
	}
	crease.tube(lip, 8);
	details.tube(bill, 10);
	skin.mesh();
	details.mesh();
	crease.mesh();
}

function eye(scene, head, mats, side) {
	const socket = joint(scene, head, "Orbit", side * 9.44, 13.32, 26.7);
	socket.rotation.y = side * 1.132;
	socket.rotation.x = -0.087;
	const rim = form(scene, socket, "EyeRim", mats.turtleSkin);
	rim.ball(0, 0, -0.875, 3.81, 3.64, 2.68, black, 28);
	rim.mesh();
	const visible = joint(scene, socket, "Eye");
	const iris = form(scene, visible, "Iris", mats.turtleBrown);
	iris.patch(20, 48, (t, around, row) => {
		const angle = Math.PI * around * 2;
		const r = 3.17 * t;
		const p = Math.cos(angle);
		const h = Math.sin(angle);
		const glimmer = 0.69 + 0.21 * Math.sin(angle * 19) + 0.09 * Math.sin(angle * 37);
		const copper = mix([0.196, 0.096, 0.024], [0.349, 0.275, 0.108], glimmer);
		const edge = row >= 17 ? 0.09 : row === 16 ? 0.55 : 1;
		const pigment = shade(copper, glimmer * edge * (0.24 + 0.76 * smooth(Math.abs(h) * 3.1)));
		return [p * r, 0.93 * h * r, 0.21 + 2.45 * Math.cos(t * Math.PI / 2), pigment, t, around];
	}, true);
	iris.mesh();
	const pupil = form(scene, visible, "Pupil", mats.turtleBlack);
	pupil.ball(0, 0, 2.21, 1.87, 1.83, 0.59, [0.002, 0.0018, 0.0011], 28);
	pupil.mesh();
	const gleam = form(scene, visible, "Reflection", mats.turtleWhite);
	gleam.ball(-0.67, 0.86, 2.72, 0.32, 0.23, 0.095, [0.84, 0.91, 1], 14);
	gleam.ball(0.92, 0.34, 2.7, 0.125, 0.125, 0.093, [0.54, 0.67, 0.7], 10);
	gleam.mesh();

	const lids = [-1, 1].map(sign => {
		const lid = joint(scene, socket, "Lid");
		const skin = form(scene, lid, "Eyelid", mats.turtleSkin);
		skin.patch(14, 28, (t, u) => {
			const longitude = (u - 0.5) * Math.PI;
			const angle = t * Math.PI * 0.74;
			const radius = Math.cos(longitude);
			const colour = t < 0.05 ? [0.13, 0.09, 0.033] : t < 0.12 ? black : olive;
			return [3.48 * Math.sin(longitude), sign * 3.21 * radius * Math.sin(angle), 3.08 * radius * Math.cos(angle), colour];
		});
		skin.mesh();
		return lid;
	});
	return { visible, lids };
}

export function makeHead(scene, body, mats) {
	const head = joint(scene, body, "Head");
	const throat = neck(scene, head, mats);
	face(scene, head, mats);
	const eyes = [-1, 1].map(side => eye(scene, head, mats, side));
	return { head, throat, eyes };
}
