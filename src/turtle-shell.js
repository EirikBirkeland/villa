import { form, shade, smooth } from "./turtle-form.js";
import { randomGenerator } from "./noise.js";

// Map the whole carapace into a disc. The plates and their growth rings
// share this drawing so a groove always falls at the edge of a scute.
const border = 0.823;
function rim(step, radius = border) {
	const angle = step * Math.PI / 12;
	return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}
function arc(a, b, radius = border) {
	const count = Math.abs(b - a) * 3;
	return Array.from({ length: count + 1 }, (_, i) => rim(a + (b - a) * i / count, radius));
}

function plates() {
	const shapes = [];
	const corners = [rim(1), [0.207, -0.49], [0.223, -0.162], [0.205, 0.167], [0.22, 0.48], rim(11)];
	const peaks = [[0.256, -0.655], [0.304, -0.344], [0.32, 0], [0.306, 0.333], [0.24, 0.646]];
	const mirror = ([x, z]) => [-x, z];
	for (const [index, peak] of peaks.entries()) {
		const back = corners[index];
		const front = corners[index + 1];
		const behind = index === 0 ? arc(-1, 1) : [mirror(back), back];
		const ahead = index === 4 ? arc(11, 13) : [front, mirror(front)];
		shapes.push([...behind, peak, ...ahead, mirror(peak)]);
	}
	const seams = [1, 3, 6, 9, 11];
	for (let plate = 0; plate < 4; plate++) {
		const outside = arc(seams[plate], seams[plate + 1]);
		const shape = [peaks[plate], ...outside, peaks[plate + 1], corners[plate + 1]];
		shapes.push(shape, shape.map(mirror).reverse());
	}
	for (let plate = 0; plate < 24; plate++) {
		shapes.push([...arc(plate + 1, plate), ...arc(plate, plate + 1, 1)]);
	}
	return shapes.map((polygon, index) => {
		const bounds = polygon.reduce(([a, b, c, d], [x, z]) =>
			[Math.min(a, x), Math.max(b, x), Math.min(c, z), Math.max(d, z)], [1, -1, 1, -1]);
		const [left, right, back, front] = bounds;
		const outer = index >= 13;
		const centre = [(left + right) / 2, back * 0.6 + front * 0.4];
		return { polygon, centre, outer };
	});
}
const scutes = plates();

// Concentric growth marks wander and cross one another. Keep the older,
// central scales dull and let worn ochre show through at the outer edges.
export function shellCanvas() {
	const canvas = document.createElement("canvas");
	const size = canvas.width = canvas.height = 1024;
	const g = canvas.getContext("2d");
	const random = randomGenerator(763);
	g.fillStyle = "#241c11";
	g.fillRect(0, 0, size, size);
	g.translate(size / 2, size / 2);
	g.scale(size * 0.494, -size * 0.494);
	for (const { polygon, centre: [cx, cz], outer } of scutes) {
		function ring(scale, noise) {
			const points = polygon.map(([x, z]) => {
				const growth = scale * (1 + noise * (random() - 0.5));
				return [cx + (x - cx) * growth, cz + (z - cz) * growth];
			});
			g.beginPath();
			g.moveTo(...points[0]);
			for (let index = 0; index < points.length; index++) {
				const [x, z] = points[index];
				const [x2, z2] = points[(index + 1) % points.length];
				const inset = 0.32 * (1 - scale);
				g.lineTo(x + inset * (x2 - x), z + inset * (z2 - z));
				g.quadraticCurveTo((x + x2) / 2 + (random() - 0.5) * noise, (z + z2) / 2, x2, z2);
			}
			g.closePath();
		}
		g.save();
		ring(1, 0);
		g.clip();
		const warmth = random();
		const gradient = g.createRadialGradient(cx, cz, 0, cx, cz, outer ? 0.12 : 0.23);
		gradient.addColorStop(0, warmth > 0.49 ? "#634c2d" : "#524426");
		gradient.addColorStop(0.56, warmth > 0.36 ? "#4c4127" : "#433d23");
		gradient.addColorStop(1, outer ? "#735336" : "#342d21");
		g.fillStyle = gradient;
		g.fill();
		const count = outer ? 5 : 9;
		for (let band = 1; band <= count; band++) {
			const size = (band + random() * 0.45) / (count + 1);
			for (let layer = 0; layer < 3; layer++) {
				g.lineWidth = layer === 0 ? 0.007 : 0.0025;
				g.strokeStyle = ["rgba(31,21,10,0.42)", "rgba(189,157,84,0.47)", "rgba(31,23,10,0.61)"][layer];
				ring(size + layer * 0.008, 0.033);
				g.stroke();
			}
		}
		for (let mark = 0; mark < 380; mark++) {
			const angle = random() * Math.PI * 2;
			const r = Math.sqrt(random()) * 0.275;
			const x = cx + Math.cos(angle) * r;
			const z = cz + Math.sin(angle) * r;
			const growth = 0.02 + random() * 0.32;
			g.strokeStyle = random() < 0.56 ? "rgba(215,187,125,0.12)" : "rgba(9,7,1,0.21)";
			g.lineWidth = random() * 0.0032;
			g.beginPath();
			g.moveTo(x, z);
			g.lineTo(x + (x - cx) * growth, z + (z - cz) * growth);
			g.stroke();
		}
		for (const [scale, colour, width] of [[0.967, "#876437", 0.0038], [1, "#1c150d", 0.0065]]) {
			ring(scale, 0);
			g.strokeStyle = colour;
			g.lineWidth = width;
			g.stroke();
		}
		g.restore();
	}
	return canvas;
}

function dome(x, z, lift, tint) {
	const r = Math.hypot(x, z);
	const spread = r < 0.00001 ? 1.34 : Math.sin(1.29 * r) / (Math.sin(1.29) * r);
	const neck = smooth((z - 0.655) / 0.345) * Math.exp(-6 * x * x);
	const keel = Math.exp(-Math.abs(x) * 25) + 0.33 * Math.exp(-Math.abs(Math.abs(x) - 0.436) * 28);
	const lip = 1.35 * Math.cos(24 * Math.atan2(x, z)) * smooth((r - 0.92) / 0.08);
	const y = 27 + 51 * Math.cos(Math.PI * r / 2) + 9 * neck + lift + 2.5 * keel * (1 - r * r);
	return [x * (54 - z * 3.2) * spread, y, z * (66 + lip) * spread, shade([1, 1, 1], tint), 0.5 + x * 0.494, 0.5 + z * 0.494];
}

export function shell(scene, body, mats) {
	const shell = form(scene, body, "Dome", mats.turtleShell);
	const rings = [[0, 1.45, 1.06], [0.16, 1.44, 1.08], [0.3, 1.42, 1.08], [0.56, 1.28, 1], [0.79, 1.08, 1],
		[0.91, 0.81, 1.11], [0.969, 0.56, 1], [1, 0, 0.5]];
	for (const { centre: [cx, cz], polygon, outer } of scutes) {
		const edge = [];
		for (const [index, [x, z]] of polygon.entries()) {
			const [nextX, nextZ] = polygon[(index + 1) % polygon.length];
			const pieces = Math.max(2, Math.round(Math.hypot(nextX - x, nextZ - z) * 22));
			for (let piece = 0; piece < pieces; piece++) {
				edge.push([x + (nextX - x) * piece / pieces, z + (nextZ - z) * piece / pieces]);
			}
		}
		shell.patch(rings.length - 1, edge.length, (t, u, row, column) => {
			const [r, lift, light] = rings[row];
			const [x, z] = edge[column];
			return dome(cx + (x - cx) * r, cz + (z - cz) * r, lift * (outer ? 0.52 : 1), light);
		}, true);
	}
	shell.mesh();

	const base = form(scene, body, "Plastron", mats.turtleCream);
	const rimProfile = [[1, 0], [0.999, -1.3], [0.987, -2.79], [0.926, -3.4], [0.79, -3.1]];
	base.patch(4, 144, (t, u, row) => {
		const [x, z] = rim(24 * u, 1);
		const [px, py, pz] = dome(x, z, 0, 1);
		const [r, drop] = rimProfile[row];
		const join = Math.abs(Math.sin(24 * Math.PI * u));
		const shadeAt = [0.12, 0.46, 0.93, 0.72, 0.28][row] * (0.35 + 0.65 * smooth(join * 6));
		return [px * r, py + drop, pz * r, shade([0.48, 0.296, 0.097], shadeAt)];
	}, true);

	const hull = [[0.03, 5.6], [0.5, 6.2], [0.84, 8.6], [0.99, 13.8], [1, 17.6], [0.975, 21.2], [0.8, 23.7]];
	base.patch(hull.length - 1, 96, (t, u, row) => {
		const [radius, y] = hull[row];
		const angle = 2 * Math.PI * u;
		const x = Math.sin(angle) * radius;
		const z = Math.cos(angle) * radius;
		const mark = 0.12 + 0.88 * smooth((0.91 - Math.abs(x) + Math.cos(z * 23) * 0.16) * 6);
		const suture = 0.61 + 0.39 * smooth(12 * Math.abs(Math.sin(z * 9.85)));
		const shadeAt = (0.32 + 0.45 * Math.sin(t * Math.PI)) * mark * suture;
		return [47 * x, y + 2 * z ** 4, 60 * z, shade([0.24, 0.141, 0.046], shadeAt)];
	}, true);
	base.mesh();
}
