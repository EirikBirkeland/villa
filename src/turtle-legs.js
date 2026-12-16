import { form, joint, shade, mix } from "./turtle-form.js";

const hide = [0.069, 0.061, 0.031];
const ridge = [0.113, 0.081, 0.043];
const ochre = [0.284, 0.165, 0.058];
const dark = [0.015, 0.013, 0.009];

function tint(colour, h) {
	return shade(mix(colour, ochre, Math.max(0, -h) ** 3 * 0.64), 0.64 + 0.31 * (h + 0.5));
}

function limb(scene, body, mats, side, end) {
	const front = end === 1;
	const shoulder = joint(scene, body, "Shoulder", side * 31, 20.8, end * 32.5);
	const arm = form(scene, shoulder, "Leg", mats.turtleSkin);
	const forearm = [
		[-7, -0.4, -7, 8, 8.6, dark], [-0.8, 1, -1, 9.5, 9.62, hide],
		[5, 0.8, 1, 9.7, 9.2, hide], [10, 0, 2.6, 9.1, 8.6, ridge], [13.5, -1.6, 3.6, 8.27, 7.9, hide],
		[15.9, -3.24, 5.42, 7.9, 7.8, ridge], [17.12, -4.22, 6.66, 7.92, 7.71, hide],
		[17.8, -5.53, 8.28, 7.92, 7.16, ridge], [18.8, -7.7, 11.61, 7.81, 6.93, hide],
		[19.64, -10.02, 14.72, 7.33, 6.62, ridge], [20.1, -12.2, 18.4, 7.26, 5.4, hide],
		[20.12, -14, 20.58, 7.12, 4.31, hide], [20.1, -15.5, 22.22, 5.72, 3.4, dark],
	];
	arm.tube(forearm.map(([x, y, z, w, h, colour]) => [side * x, y, end * z, w, h, colour]), 24, tint);
	// Enlarged armour scales on the leading edge of the forearm.
	for (let row = 0; row < 5; row++) {
		const along = row / 4;
		for (let scale = -1; scale <= 1; scale++) {
			const angle = 0.71 + scale * 0.48;
			const x = side * (17.2 + 3.1 * along + 6.61 * Math.sin(angle));
			const y = -4 - 8.52 * along + (6.2 - 1.44 * along) * Math.cos(angle);
			const z = end * (8.7 + 11.07 * along + (scale === 0 ? 1.21 : 0));
			arm.ball(x, y, z, 1.91 - 0.49 * along, 1.34, 2.03, scale === 0 ? shade(ridge, 1.22) : shade(hide, 1.15), 9);
		}
	}
	arm.mesh();

	const palm = joint(scene, shoulder, "Foot", side * 20, -15.75, end * 20.9);
	const digits = form(scene, palm, "Toes", mats.turtleSkin);
	const claws = form(scene, palm, "Claws", mats.turtleCream);
	digits.ball(0, 0.72, 1.35 * end, 7.83, 4.29, 7.69, hide, 22);
	const count = front ? 5 : 4;
	const tips = [];
	for (let digit = 0; digit < count; digit++) {
		const spread = digit / (count - 1) * 2 - 1;
		const x = side * spread;
		const length = (front ? 13.41 : 15.13) - 3.9 * spread * spread + 0.48 * Math.sin(digit * 3.8);
		const toe = [
			[4.2, 0.1, 0.12, 2.6, 2.73, dark],
			[6.3, -0.48, 0.36, 2.44, 2.34, ridge],
			[7.1, -0.64, 0.49, 2.06, 2.31, hide],
			[7.82, -1.19, 0.64, 2, 2.06, ridge],
			[8.64, -1.81, 0.79, 1.93, 1.87, hide],
			[9.5, -2.58, 0.92, 1.54, 1.51, ridge],
			[10, -2.92, 1, 1.16, 1.03, dark],
		];
		digits.tube(toe.map(([offset, rise, extent, w, h, colour]) => [x * offset, rise, end * length * extent, w, h, colour]), 12, tint);
		tips.push([x * 10, length]);
		claws.tube([
			[x * 9.35, -2.53, end * (length - 1.4), 1.09, 1.13, dark],
			[x * 10.1, -2.45, end * length, 1.04, 1.06, [0.163, 0.105, 0.048]],
			[x * 11.35, -2.88, end * (length + 1.9), 0.76, 0.81, [0.363, 0.261, 0.124]],
			[x * 12.41, -3.78, end * (length + 3.15), 0.38, 0.46, [0.505, 0.423, 0.272]],
			[x * 12.87, -4.84, end * (length + 3.82), 0, 0, [0.458, 0.353, 0.211]],
		], 10);
	}
	// A thin, scalloped web joins the toes behind their last knuckle.
	for (let index = 1; index < count; index++) {
		const [a, b] = tips[index - 1], [c, d] = tips[index];
		digits.patch(3, 6, (t, u) => {
			const arch = Math.sin(u * Math.PI);
			const forward = 0.2 + t * (0.71 - 0.149 * arch);
			return [(a + (c - a) * u) * (0.57 + 0.39 * t), -1.55 - t * 1.44 - 0.52 * arch,
				end * forward * (b + (d - b) * u), shade(hide, 0.73 + 0.45 * t)];
		});
	}
	digits.mesh();
	claws.mesh();
	return { shoulder, palm, side, end };
}

export function limbs(scene, body, mats) {
	const belly = form(scene, body, "Flank", mats.turtleSkin);
	belly.ball(0, 26, 0, 51.96, 16.78, 62.8, [0.021, 0.018, 0.01], 48);
	for (const side of [-1, 1]) {
		belly.ball(side * 29, 22.1, 0, 23.1, 14.11, 28.25, dark, 22);
	}
	belly.mesh();
	const tail = joint(scene, body, "Tail", 0, 21, -53);
	const tip = form(scene, tail, "TailSkin", mats.turtleSkin);
	tip.tube([[0, 0, 5, 6.8, 6.62, dark], [0, 0, -1, 6.8, 6.1, hide], [0.2, -1.4, -8, 5.12, 5.02, hide],
		[1, -3, -14, 4.21, 3.98, ridge], [2.21, -5.4, -18.6, 3.12, 2.9, hide],
		[4.61, -6.6, -23, 1.61, 1.92, hide], [7.62, -7.1, -26.76, 0, 0, dark]], 16, tint);
	tip.mesh();
	const legs = [-1, 1].flatMap(side => [-1, 1].map(end => limb(scene, body, mats, side, end)));
	return { tail, legs };
}
