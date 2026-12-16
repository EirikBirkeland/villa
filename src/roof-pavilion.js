import { box, hipRoof } from "./mesh.js";
import { casting } from "./lantern-casting.js";
import { tileRoof } from "./roof-tiles.js";
import { carveFinial } from "./chofa.js";

const { PI, sin, cos } = Math;
const mm = (x, y, z, shade = 1) => [x * 1000, y * 1000, z * 1000, shade, x * 0.47, y * 0.47];

export function roofPavilion(scene, mats) {
	const parts = tileRoof(scene, mats, "upper", 0, -7.8, 6.97, 3.84, 5.86, 8.68, 3.36, { sweep: 0.31 });
	const roof = hipRoof(scene, "upperShell", {
		x0: -6.97,
		x1: 6.97,
		z0: -11.64,
		z1: -3.96,
		yBase: 5.76,
		yTop: 7.98,
		ridgeHalf: 3.36,
		mat: mats.roofBronze,
	});
	parts.push(roof);
	function beam(name, x, y, z, px, py, pz, mat = mats.beam) {
		const part = box(scene, name, { x, y, z, px, py, pz, mat });
		parts.push(part);
		return part;
	}
	beam("highSoffit", 13.94, 0.18, 7.68, 0, 5.68, -7.8, mats.soffit);
	beam("highVent", 12.28, 0.79, 5.98, 0, 5.22, -7.8, mats.teakWall);
	const wood = casting(scene, "gableTeak", mats.beam);
	const trim = casting(scene, "gableBronze", mats.roofBronze);
	const gold = casting(scene, "gableGold", mats.roofGold);
	const glaze = casting(scene, "gableGlaze", mats.celadon);
	for (const angle of [0, PI / 2, PI, (3 * PI) / 2]) {
		const span = angle % PI === 0 ? 6.14 : 2.99;
		const offset = angle % PI === 0 ? 2.99 : 6.14;
		const point = (x, y, d) => mm(x * cos(angle) + d * sin(angle), y, -7.8 + d * cos(angle) - x * sin(angle));
		for (let row = 0; row < 5; row++) {
			trim.sheet(1, 2, (u, v) => point((2 * u - 1) * span, 5.09 + row * 0.103 + v * 0.078, offset + 0.098 * (1 - v)));
		}
		const bays = Math.round(span * 1.25);
		for (let stud = 0; stud <= bays; stud++) {
			const [x, y, z] = point(span * ((2 * stud) / bays - 1), 5.32, offset + 0.06);
			beam("ventPost", 0.14, 0.59, 0.14, x / 1000, y / 1000, z / 1000);
		}
	}

	// A projecting pediment, centred on the two inner terrace posts.
	const front = -0.77,
		half = 2.91;
	const profile = (t) => 4.28 + 2.82 * t - 0.275 * sin(PI * t);
	beam("porchSoffit", 5.56, 0.18, 1.58, 0, 4.01, -1.57, mats.soffit);
	beam("porchLintel", 5.66, 0.31, 0.32, 0, 3.91, front - 0.12);
	for (const sign of [-1, 1]) {
		beam("porchReturn", 0.25, 0.28, 1.6, sign * 2.2, 3.82, -1.5);
		beam("porchBrace", 0.16, 0.17, 1.42, sign * 2.2, 3.45, -1.45).rotation.x = -0.55;
		// Side slopes disappear into the two hips at the back.
		const slope = (t, d, h = 0, light = 1) => mm(sign * half * (1 - t), profile(t) + h, front - d, light);
		trim.sheet(1, 36, (u, t) => slope(t, u * 5.6, -0.012));
		for (let row = 0; row < 17; row++) {
			for (let col = 0; col < 29; col++) {
				glaze.sheet(8, 3, (u, v, i) => {
					const t = (row + [0, 0, 0.04, 1.02][i]) / 17;
					return slope(t, (col + u) * 0.195, 0.01 + 0.03 * sin(PI * u) ** 4 + [0, 0.045, 0.05, 0][i], [0.3, 0.82, 1, 0.6][i]);
				});
			}
		}
		trim.sheet(1, 1, (u, v) => slope(0, u * 1.97, -0.32 * v));
		// Scalloped teak bargeboards with raised, double gilt rims.
		trim.sheet(1, 48, (u, t) => slope(t, -0.13, 0.128 - u * 0.4));
		trim.sheet(1, 48, (u, t) => slope(t, -0.13 + u * 0.29, 0.128));
		for (const h of [-0.245, 0.093]) {
			gold.sheet(10, 52, (u, t) => slope(t, -0.143 - 0.024 * sin(PI * u), h + 0.024 * cos(PI * u)));
		}
		for (let i = 0; i < 19; i++) {
			gold.sheet(6, 6, (u, v) => {
				const t = (i + 0.3 + v * 0.7) / 19;
				return slope(t, -0.134 - 0.036 * sin(PI * u) * sin(PI * v), -0.081 + 0.108 * (2 * u - 1) * sin(PI * v));
			});
		}
		carveFinial(
			(r, h, c, l) => mm(sign * (half + 0.77 * r + 0.22 * h), 4.31 + h * 0.84, front - c * 0.78, l),
			gold,
			trim,
			glaze
		);
	}
	wood.sheet(1, 42, (u, v) => mm(half * (2 * u - 1) * (1 - v), profile(v) - 0.16, front - 0.026, 0.76));
	const face = (x, y, z) => mm(x, y, z);
	for (const y of [3.81, 4.04, 4.21]) gold.wire(face, front + 0.05, (t) => [(2 * t - 1) * 2.76, y, 0.022], 2);
	for (const sign of [-1, 1]) {
		for (let rib = 0; rib < 9; rib++) {
			const x = sign * (0.12 + rib * 0.26);
			const top = profile(1 - Math.abs(x) / half) - 0.295;
			trim.wire(face, front, (t) => [x, 4.16 + t * (top - 4.16), 0.029], 2);
		}
		for (let petal = 0; petal < 4; petal++) {
			const width = [0.34, 0.77, 1.13, 1.74][petal];
			const height = [1.95, 1.24, 0.75, 0.36][petal];
			for (const edge of [-1, 1]) {
				gold.wire(
					face,
					front + 0.05,
					(t) => [
						sign * (width * t + edge * 0.16 * sin(PI * t)),
						4.32 + height * t - edge * 0.14 * sin(PI * t),
						0.024 + 0.015 * sin(PI * t),
					],
					25,
					8
				);
			}
		}
	}
	trim.sheet(18, 1, (u, v) => mm(0.15 * cos(u * PI), 7.1 + 0.132 * sin(u * PI), front + 0.09 - v * 5.67));
	carveFinial((r, h, c, l) => mm(c, 7.19 + h, front + r, l), gold, trim, glaze);
	parts.push(wood.finish(), trim.finish(), glaze.finish(), gold.finish());
	return parts;
}
