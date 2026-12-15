import { poly, sphere } from "./mesh.js";

// All the soft parts are traced on the very same sections as the skin.
// The two palates meet at the rear, where the hinge connects to the belly.
function surface(scene, name, mat, parent) {
	const positions = [], indices = [], colors = [];
	function strip(rows, a = 1, b = 1) {
		const start = positions.length / 3;
		rows.forEach(([left, right], i) => {
			positions.push(...left, ...right);
			colors.push(a, a, a, 1, b, b, b, 1);
			if (!i) return;
			const k = start + i * 2;
			indices.push(k - 2, k, k - 1, k - 1, k, k + 1);
		});
	}
	function tooth(left, right, tip, root) {
		const k = positions.length / 3;
		positions.push(...left, ...right, ...tip, ...root);
		indices.push(k, k + 1, k + 2, k + 3, k + 2, k + 1, k + 3, k, k + 2);
	}
	function finish() {
		for (let i = 0; i < positions.length; i += 3) {
			positions[i + 1] -= parent.position.y;
			positions[i + 2] -= parent.position.z;
		}
		const mesh = poly(scene, name, { positions, indices, mat, parent, updatable: false });
		if (colors.length) mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, new Float32Array(colors));
		return mesh;
	}
	return { strip, tooth, finish };
}

function mouth(scene, mats, parent, point, arc, gape, lower) {
	const inside = surface(scene, "sharkPalate", mats.sharkMouth, parent);
	const enamel = surface(scene, "sharkTeeth", mats.sharkTooth, parent);
	const sign = lower ? 1 : -1;
	const lipAt = z => point(z, gape(z));
	const edge = arc.map(lipAt);
	const mid = edge.map(([x, y, z]) => [0, y - sign * 0.014 * x / 0.082, z]);
	for (const side of [-1, 1]) {
		const rim = edge.map(([x, y, z]) => [x * side, y, z]);
		const gum = rim.map(([x, y, z]) => [x * 0.9, y + sign * Math.abs(x) * 0.035, z]);
		const roof = rim.map(([x, y, z]) => [x * 0.71, y - sign * Math.abs(x) * 0.082, z]);
		inside.strip(rim.map((v, i) => [v, gum[i]]), 0.35, 0.95);
		inside.strip(gum.map((v, i) => [v, roof[i]]), 0.95, 0.32);
		inside.strip(roof.map((v, i) => [v, mid[i]]), 0.32, 0.04);
		// A sliver of dark gum defines the mouth in profile at rest.
		inside.strip(rim.map(([x, y, z]) => [[x, y, z], [x * 0.993, y + sign * 0.0024, z]]));
		// Space the teeth by distance around the curved lip. The crowns
		// point into the mouth, tucked inside the opposing jaw at rest.
		const [start] = rim;
		let last = start;
		for (const v of rim.slice(1)) {
			const length = Math.hypot(...v.map((value, i) => value - last[i]));
			if (length < 0.011) continue;
			const [x, y, z] = v;
			const t = (z - arc[0]) / (arc.at(-1) - arc[0]);
			const [px, py, pz] = last;
			const size = (0.0035 + t * 0.006) * (lower ? 0.8 : 1);
			const left = [px * 0.96, py - sign * 0.001, pz - 0.003];
			const right = [x * 0.96, y - sign * 0.001, z - 0.003];
			const tip = [(x + px) * 0.423, (y + py) / 2 + sign * size, (z + pz) / 2 - 0.009];
			const root = [(x + px) * 0.434, (y + py) / 2 - sign * 0.002, (z + pz) / 2 - 0.009];
			enamel.tooth(left, right, tip, root);
			last = v;
		}
	}
	if (!lower) {
		const [w, y, z] = edge[0];
		inside.strip(Array.from({ length: 21 }, (_, i) => {
			const t = i / 10 - 1;
			return [[t * w, y + 0.021 * (1 - t * t), z + 0.0005], point(z, gape(z) * t)];
		}), 0.04, 0.08);
	}
	inside.finish();
	return enamel.finish();
}

export function buildFace(scene, mats, fore, jaw, point, arc, gape) {
	const upper = mouth(scene, mats, fore, point, arc, gape, false);
	const lower = mouth(scene, mats, jaw, point, arc, gape, true);
	const lines = surface(scene, "sharkGills", mats.sharkSlit, fore);
	for (const side of [-1, 1]) {
		// Five distinct curved openings just ahead of each pectoral.
		for (let i = 0; i < 5; i++) {
			const top = 1.99 - i * 0.038;
			const bottom = 1.19 + i * 0.014;
			lines.strip(Array.from({ length: 17 }, (_, j) => {
				const t = j / 16;
				const angle = side * (top + t * (bottom - top));
				const arc = Math.sin(Math.PI * t);
				const z = 0.305 - i * 0.0205 - 0.01 * arc + 0.009 * t;
				const half = 0.00225 * (1.08 - i * 0.05) * arc ** 0.72;
				return [z + half, z - half].map(at => {
					const [x, y] = point(at, angle);
					return [x * 1.007, y * 1.007, at];
				});
			}));
		}
		const [ex, ey, ez] = point(0.417, side * 1.8);
		// A low oval orbit with a narrow bronze iris and a dark, wet cornea.
		function eye(name, mat, depth, height, width, rise) {
			sphere(scene, name, {
				px: ex + side * rise, py: ey + rise * 0.3, pz: ez + rise * 0.34,
				diameterX: depth, diameterY: height, diameterZ: width,
				segments: 16, ry: -side * 0.33, mat, parent: fore,
			}).rotation.z = side * 0.27;
		}
		eye("sharkOrbit", mats.sharkSlit, 0.012, 0.021, 0.027, -0.0015);
		eye("sharkIris", mats.sharkIris, 0.01, 0.017, 0.0187, 0.002);
		eye("sharkEye", mats.sharkEye, 0.01, 0.0138, 0.014, 0.0034);
		const [nx, ny, nz] = point(0.481, side * 0.87);
		const nostril = sphere(scene, "sharkNostril", {
			px: nx, py: ny, pz: nz, diameterX: 0.014, diameterY: 0.004,
			diameterZ: 0.005, segments: 10, mat: mats.sharkSlit, parent: fore,
		});
		nostril.rotation.z = side * 0.55;
		nostril.rotation.y = side * 0.43;
	}
	lines.finish();
	// Retract the crowns behind the lips over the last few degrees of closure.
	return open => {
		const tuck = Math.max(0, 1 - open / 0.18);
		upper.position.y = 0.011 * tuck;
		lower.position.y = -0.004 * tuck;
		upper.setEnabled(open > 0.055);
		lower.setEnabled(open > 0.055);
	};
}
