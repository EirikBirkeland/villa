// Fan a membrane along its rays. Each moves less at its root than at the
// tip. Slight fluting keeps the ribs visible even when seen edge-on.
const { sin, cos, PI } = Math;
function flute(u, v, rays) {
	return 0.0017 * sin(PI * v * 0.8) * cos(2 * PI * u * rays);
}
function edge(u, rays) {
	return 0.0031 * sin(PI * u * rays) ** 2;
}

export function carpFins(sheet, profile) {
	sheet("tail", "TailFin", 80, 13, (u, v) => {
		const h = 2 * u - 1;
		const lobe = Math.abs(h);
		// The sweep peaks just short of the outermost ray, making
		// rounded lobes. The lower lobe is slightly shorter.
		const reach = 0.894 + 0.158 * lobe ** 1.72 - 0.099 * lobe ** 11 - 0.017 * Math.max(-h, 0);
		const t = 0.738 + v * (reach - 0.738 - edge(u, 20));
		const y = 0.005 + h * (0.033 + (0.099 + h * 0.006) * (v + 0.129 * sin(PI * v)));
		const x = flute(u, v, 20);
		return { t, x, y, move(p, { phase, beat }) {
			p.x = x + 0.019 * v * v * (0.2 + beat) * sin(phase - 6.4 - 0.9 * lobe);
			p.y = y - 0.011 * h * v * (1 - beat);
		} };
	});

	sheet("dorsal", "Dorsal", 72, 8, (u, v) => {
		const base = 0.336 + 0.339 * u;
		const t = base + v * (0.062 - 0.032 * u);
		const root = profile(base, 2) - 0.008;
		const peak = 0.054 * Math.exp(-6.5 * u) + 0.011 * Math.exp(-((u - 0.05) ** 2) / 0.0025);
		const height = peak + 0.022 + 0.01 * u - 0.022 * u ** 12 - edge(u, 18);
		const span = profile(t, 2) + height - root;
		const x = flute(u, v, 18);
		return { t, x, y: root + span * v, move(p, { phase, beat, bend }) {
			p.y = root + span * v * (0.8 + 0.18 * beat + 0.04 * cos(phase - 2 * u));
			p.x = x + v * v * (0.013 * sin(phase - 1.9 * u) - 0.015 * bend);
		} };
	});

	sheet("fin", "Fins", 36, 6, (u, v) => {
		const base = 0.602 + u * 0.063;
		const t = base + v * (0.079 - u * 0.046 + 0.013 * sin(PI * u) - edge(u, 12));
		const y = -profile(base, 3) + 0.008 - v * (0.048 - u * 0.042 + 0.01 * sin(PI * u));
		return { t, x: flute(u, v, 12), y };
	});

	for (const side of [-1, 1]) {
		// Fold the inside paddle on a turn. The leading ray pulls first,
		// then the membrane twists as the trailing edge catches up.
		for (const pelvic of [false, true]) {
			sheet("fin", "Fins", 48, 8, (u, v) => {
				const root = (pelvic ? 0.457 : 0.209) + u * 0.044;
				const shoulder = pelvic ? 0.04 : 0.073;
				const length = pelvic ? 0.108 : 0.166;
				const radius = length * v * (0.89 + 0.15 * sin(PI * u) - 0.15 * (1-u) ** 8 - 0.18 * u ** 5 - edge(u, 12) * 6);
				const sweep = 0.59 + 0.99 * u + (pelvic ? 0.38 : 0);
				const y = (pelvic ? -0.087 : -0.041) - u * 0.02 + flute(u, v, 12);
				return {
					t: root, x: side * shoulder, y,
					move(p, { phase, beat, bend, breath }) {
						const stroke = phase - 0.96 * u - 0.82 * v - (pelvic ? 1.7 : 0);
						const fold = 0.14 * (beat + sin(stroke)) + 0.16 * side * bend;
						const angle = sweep + fold;
						p.t = root + radius * sin(angle);
						p.x = side * (shoulder + radius * cos(angle) + 0.012 * v);
						p.y = y + radius * (0.24 * cos(stroke) + 0.075 * sin(breath) - 0.19 - 0.08 * side * bend);
					},
				};
			}, { flip: side < 0 });
		}
	}
}
