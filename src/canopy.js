import { poly } from "./mesh.js";
import { randomGenerator } from "./noise.js";
import { canopyAtlas } from "./textures.js";

const { VertexBuffer } = BABYLON;

export function cardRank(
	scene,
	name,
	spots,
	mat,
	{ cluster = canopyAtlas.cluster, cols = canopyAtlas.cols, size = canopyAtlas.size, seed = 901, cover = 1.5 }
) {
	const rand = randomGenerator(seed);
	// One cell of the atlas, and the half-texel the corners are pulled in by so no cluster next door can
	// be dragged into this one by the filter.
	const cell = 1 / cols;
	const inset = 0.5 / size;
	const positions = [];
	const uvs = [];
	const normals = [];
	const indices = [];
	const colours = [];
	for (const s of spots) {
		const rx = s.width / 2;
		const ry = s.height / 2;
		const rz = rx * (0.76 + rand() * 0.42);
		const cy = s.y ?? s.height * 0.5;
		// One tree to a crown, and not one tree cloned four hundred times: this one pale and
		// sun-yellow, that one a shade darker and cooler. A crowd of crowns all of one tone is one
		// balloon with bumps on it. The tone is written at every corner of every card of the crown, so
		// the tone changes where one crown ends and the next begins.
		const pale = rand() * 2 - 1;
		const tone = (s.light ?? 1) * (1 + pale * 0.22);
		const tint = [tone * (1 + pale * 0.1), tone, tone * (1 - pale * 0.12)];
		// Cards about a third of the crown across, and enough of them to lay about the crown's own skin
		// in leaf. Fewer and the sky comes through the middle of a crown; more closes the mass up and
		// throws away the ragged edge that is the whole point.
		const side = cluster * (0.95 + rand() * 0.5);
		const skin = 4 * Math.PI * ((rx * ry + ry * rz + rz * rx) / 3);
		const count = Math.max(10, Math.min(90, Math.round((skin * cover) / (side * side))));
		for (let k = 0; k < count; k++) {
			// A direction on the sphere — even in height, which is what a ball of leaf is — and a card
			// sat on the ellipsoid along it, a little past the skin so the outline shingles.
			const azimuth = rand() * Math.PI * 2;
			const height = 1 - 2 * rand();
			const ring = Math.sqrt(Math.max(0, 1 - height * height));
			const dx = Math.cos(azimuth) * ring;
			const dy = height;
			const dz = Math.sin(azimuth) * ring;
			const reach = 0.82 + rand() * 0.3 + 0.3 * Math.max(0, dy);
			const px = s.x + dx * rx * reach;
			const py = cy + dy * ry * reach;
			const pz = s.z + dz * rz * reach;
			// The way the card looks: out along its own radius, tilted up off it — but not near the crest.
			// A card laid flat on top of a crown makes a table of green shingle, and a row of tables read
			// as one turf roof across the belt (`pictures/tmp-cards4-south.png`); up there the cards are
			// pushed further out and turned more upright, so the crest is a bush and not a surface.
			const crest = Math.max(0, dy);
			let nx = dx;
			let ny = dy * 0.6 + 0.4 * (1 - 0.75 * crest);
			let nz = dz;
			const nl = Math.hypot(nx, ny, nz) || 1;
			nx /= nl;
			ny /= nl;
			nz /= nl;
			// Its own right is horizontal and across the face; its own up is what is left of the sky
			// once the face has taken its share. Both are then rolled about the face, so no two cards
			// in the belt are hung alike.
			let ux = -dz;
			let uz = dx;
			const ul = Math.hypot(ux, uz) || 1;
			ux /= ul;
			uz /= ul;
			const vx = ny * uz;
			const vy = nz * ux - nx * uz;
			const vz = -ny * ux;
			const vl = Math.hypot(vx, vy, vz) || 1;
			const roll = rand() * Math.PI;
			const cos = Math.cos(roll);
			const sin = Math.sin(roll);
			const rightX = ux * cos + (vx / vl) * sin;
			const rightY = (vy / vl) * sin;
			const rightZ = uz * cos + (vz / vl) * sin;
			const upX = (vx / vl) * cos - ux * sin;
			const upY = (vy / vl) * cos;
			const upZ = (vz / vl) * cos - uz * sin;
			const half = side * (0.45 + rand() * 0.3) * (1 - 0.15 * crest);
			const tall = half * (0.8 + rand() * 0.5);
			// Which cluster this card wears, and which of the eight ways of hanging it: a cluster that is
			// only ever seen upright and right-way-up is a stamp, and a stamp is the one thing a wood never
			// is. Sixteen clusters times eight orientations, before the card's own size, roll and tilt.
			const u0 = Math.floor(rand() * cols) * cell;
			const v0 = Math.floor(rand() * cols) * cell;
			const flipU = rand() < 0.5;
			const flipV = rand() < 0.5;
			const cross = rand() < 0.5;
			const at = positions.length / 3;
			for (const [cu, cv, su, sv] of [
				[-half, -tall, 0, 0],
				[half, -tall, 1, 0],
				[-half, tall, 0, 1],
				[half, tall, 1, 1],
			]) {
				positions.push(px + rightX * cu + upX * cv, py + rightY * cu + upY * cv, pz + rightZ * cu + upZ * cv);
				normals.push(nx, ny, nz);
				colours.push(tint[0], tint[1], tint[2], 1);
				const fu = (flipU ? 1 - su : su) * (cell - 2 * inset) + inset;
				const fv = (flipV ? 1 - sv : sv) * (cell - 2 * inset) + inset;
				uvs.push(u0 + (cross ? fv : fu), v0 + (cross ? fu : fv));
			}
			// Wound so the plain cross product points BACK along the face — that is what looking along
			// the normal means in this library, and `skylineBand` below has the same lesson written out.
			indices.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
		}
	}
	const mesh = poly(scene, name, { positions, indices, uvs, mat });
	// `poly` works its normals out of the triangles. For a loose card that is the same way the face
	// already looked, minus the tilt up, and the tilt is the whole of the light on a crown: these are
	// the directions the cards were hung to look along, and the sun and the sky are read against them.
	mesh.setVerticesData(VertexBuffer.NormalKind, normals, true);
	mesh.setVerticesData(VertexBuffer.ColorKind, colours, true);
	return mesh;
}
