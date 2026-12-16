// Dwarf ixora by the bench. Opposite leaves grow in alternating pairs.
import { Plant, stem } from "./plant-geometry.js";
import { randomGenerator } from "./noise.js";

const { Vector3 } = BABYLON;
const { sin, cos, PI } = Math;
const radial = (a) => new Vector3(cos(a), 0, sin(a));
const up = Vector3.Up();
const golden = 2.39996;

function bloom(batch, tip, rand) {
	const coral = [0.94, 0.042 + rand() * 0.084, 0.014];
	for (let bud = 0; bud < 31; bud++) {
		const r = Math.sqrt(bud / 31);
		const head = tip.add(radial(bud * golden).scale(0.051 * r)).add(up.scale(0.052 - 0.029 * r * r + rand() * 0.007));
		stem(
			batch,
			[
				[tip, 0.0014],
				[head, 0.002],
			],
			coral,
			4
		);
		for (let petal = 0; petal < 4; petal++) {
			const a = bud * golden + (petal * PI) / 2;
			const axis = radial(a);
			const side = radial(a + PI / 2);
			for (let row = 0; row <= 4; row++) {
				const t = row / 4;
				const mid = head.add(axis.scale(0.012 * t)).add(up.scale(0.009 * t - 0.008 * t * t));
				const width = 0.0045 * sin(PI * t) + 0.00035;
				for (const edge of [-1, 1]) batch.point(mid.add(side.scale(width * edge)), coral, 0.7 + 0.4 * t);
				if (row) batch.join(2);
			}
		}
	}
}

export function ixora(scene, mats, x, z) {
	const rand = randomGenerator(188);
	const leaves = new Plant(),
		branches = new Plant();
	const base = new Vector3(x, -0.008, z);
	for (let arm = 0; arm < 12; arm++) {
		const angle = arm * golden;
		const reach = 0.35 * Math.sqrt((arm + 1) / 12);
		const fork = base.add(radial(angle).scale(reach * 0.52)).add(up.scale(0.21 + 0.11 * rand()));
		stem(
			branches,
			[
				[base, 0.013],
				[fork, 0.007],
			],
			[0.16, 0.077, 0.03]
		);
		for (const spread of [-1, 0, 1]) {
			const yaw = angle + spread * 0.76;
			const tip = fork.add(radial(yaw).scale(reach * 0.56 + 0.045)).add(up.scale(0.39 - 0.68 * reach + rand() * 0.12));
			stem(
				branches,
				[
					[fork, 0.006],
					[tip, 0.0028],
				],
				[0.105, 0.16, 0.026]
			);
			for (let pair = 0; pair < 6; pair++) {
				const node = Vector3.Lerp(fork, tip, pair / 5);
				for (const sign of [-1, 1]) {
					const a = yaw + (pair * PI) / 2 + rand() * 0.42;
					const forward = radial(a).scale(sign),
						side = radial(a + PI / 2);
					const length = 0.098 + rand() * 0.068;
					const lift = 0.34 + 0.13 * pair + rand() * 0.34;
					const tint = pair === 5 ? [0.18, 0.36, 0.038] : [0.031 + rand() * 0.05, 0.14 + rand() * 0.16, 0.037];
					for (let row = 0; row <= 8; row++) {
						const t = row / 8;
						const centre = node.add(forward.scale(t * length)).add(up.scale(length * t * (lift - 0.78 * t)));
						const width = length * 0.235 * sin(PI * t ** 1.24) ** 0.76;
						for (const edge of [-1, -0.38, 0, 0.38, 1]) {
							const p = centre.add(side.scale(width * edge));
							p.y += width * (0.37 * Math.abs(edge) - 0.48 * edge * edge + 0.28 * edge * sin(a));
							leaves.point(p, tint, 0.53 + 0.53 * t, t, (edge + 1) / 2);
						}
						if (row) leaves.join(5);
					}
				}
			}
			if (arm % 2 === 0 && spread === 0) bloom(branches, tip, rand);
		}
	}
	return [branches.mesh(scene, mats.plant, "ixoraFlowers"), leaves.mesh(scene, mats.citrusLeaf, "ixoraLeaves")];
}
