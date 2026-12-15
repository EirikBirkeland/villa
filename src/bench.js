// A teak seat facing local -Z. All dimensions are in metres above the feet.
import { blocker } from "./mesh.js";
import { timber, pin } from "./lounger.js";

const { Mesh, TransformNode, VertexBuffer, VertexData } = BABYLON;

// Bend the finished stock, keeping the grain and eased edges of the original.
function shape(board, cuts, curve) {
	const tint = board.getVerticesData(VertexBuffer.ColorKind).slice(0, 4);
	board.increaseVertices(cuts);
	const points = board.getVerticesData(VertexBuffer.PositionKind);
	const colors = [];
	for (let i = 0; i < points.length; i += 3) {
		const [x, y, z] = curve(points[i], points[i + 1], points[i + 2]);
		points[i] = x;
		points[i + 1] = y;
		points[i + 2] = z;
		colors.push(...tint);
	}
	const normals = [];
	VertexData.ComputeNormals(points, board.getIndices(), normals);
	board.setVerticesData(VertexBuffer.PositionKind, points);
	board.setVerticesData(VertexBuffer.NormalKind, normals);
	board.setVerticesData(VertexBuffer.ColorKind, colors);
}

function seat(root, { wood, brass }) {
	// Front posts run straight through from feet to armrests. The rear
	// posts meet the reclining back at the top of the apron.
	for (const side of [-1, 1]) {
		const x = side * 0.786;
		timber(root, wood, 0.086, 0.647, 0.086, x, 0, -0.236, true);
		timber(root, wood, 0.086, 0.419, 0.086, x, 0, 0.18, true);
		timber(root, wood, 0.062, 0.076, 0.414, x, 0.34, -0.028);
		timber(root, wood, 0.043, 0.048, 0.414, x, 0.145, -0.028);
		for (const z of [-0.236, 0.18]) {
			pin(root, brass, side * 0.824, 0.373, z, 0.019);
			pin(root, brass, side * 0.822, 0.169, z, 0.014);
		}
		// A palm-width nose, a narrower waist and a tenon in the rear post.
		const arm = timber(root, wood, 0.128, 0.046, 0.52, x, 0.642, -0.05);
		shape(arm, 5, (u, h, z) => {
			const t = (z + 0.26) / 0.52;
			const waist = Math.sin(Math.PI * t);
			return [u * (1 - 0.24 * waist - 0.19 * t), h + 0.009 * waist, z];
		});
	}
	// Cross rails under the seat span the aprons and carry every slat.
	for (const z of [-0.236, 0.18]) {
		timber(root, wood, 1.51, 0.094, 0.055, 0, 0.322, z);
	}
	for (const x of [-0.704, 0, 0.704]) {
		timber(root, wood, 0.055, 0.069, 0.378, x, 0.347, -0.028);
	}
	for (let slat = 0; slat < 7; slat++) {
		timber(root, wood, 1.48, 0.032, 0.06, 0, 0.415, -0.269 + slat * 0.07);
	}
}

function backrest(root, { wood, brass }) {
	const back = new TransformNode("benchBack", root.getScene());
	back.parent = root;
	back.position.set(0, 0.409, 0.18);
	back.rotation.x = 0.164;
	for (const side of [-1, 1]) {
		const x = side * 0.786;
		timber(back, wood, 0.086, 0.483, 0.086, x, 0, 0);
		timber(back, wood, 0.098, 0.018, 0.098, x, 0.481, 0);
		for (const y of [0.114, 0.259, 0.43]) pin(back, brass, side * 0.828, y, 0, 0.018);
	}
	timber(back, wood, 1.51, 0.06, 0.05, 0, 0.086, 0);
	// The slats follow the arch of the top rail and bow towards the sitter.
	const arch = x => 1 - (x / 0.755) ** 2;
	const crown = timber(back, wood, 1.51, 0.082, 0.054, 0, 0.388, 0);
	shape(crown, 11, (x, y, z) => [x, y + arch(x) * (0.042 + y * 0.36), z]);
	for (let i = -6; i <= 6; i++) {
		const x = i * 0.112;
		const height = 0.26 + 0.042 * arch(x);
		const slat = timber(back, wood, i === 0 ? 0.1 : 0.075, height, 0.029, x, 0.139, 0);
		shape(slat, 2, (u, y, z) => {
			const bow = Math.sin(Math.PI * y / height);
			return [u * (1 - 0.17 * bow), y, z - 0.019 * bow];
		});
	}
}

export function makeBench(scene, mats, { x, y = 0, z, ry = 0 }) {
	const root = new TransformNode("bench", scene);
	root.position.set(x, y, z);
	root.rotation.y = ry;
	seat(root, mats);
	backrest(root, mats);
	const pieces = root.getChildMeshes();
	for (const piece of pieces) piece.computeWorldMatrix(true);
	const visible = [mats.wood, mats.brass].map(material => {
		const mesh = Mesh.MergeMeshes(pieces.filter(piece => piece.material === material), true, true);
		mesh.name = "bench-" + material.name;
		mesh.receiveShadows = true;
		return mesh;
	});
	blocker(scene, "benchBlock", { x: 1.7, y: 0.95, z: 0.62, parent: root });
	return visible;
}
