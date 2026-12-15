import { blocker, poly, revolve } from "./mesh.js";
import { timber, pin } from "./lounger.js";
import { textiles } from "./sitting-fabric.js";
import { place, pad, pillow, pipe, throwBlanket } from "./sitting-upholstery.js";
import { coffeeTable } from "./sitting-table.js";

const { TransformNode } = BABYLON;
const { PI, cos, sin } = Math;

function floorRug(parent, { carpet, trim }) {
	const scene = parent.getScene();
	const rug = place(parent, "handwovenRug", -1.40, 0, -7.1);
	timber(rug, trim, 4.56, 0.014, 3.44, 0, 0, 0);
	poly(scene, "rugPattern", {
		positions: [-2.28,0.015,-1.72, 2.28,0.015,-1.72, 2.28,0.015,1.72, -2.28,0.015,1.72],
		uvs: [0,1, 1,1, 1,0, 0,0], indices: [0,1,2, 0,2,3], parent: rug, mat: carpet,
	});
	const positions = [], indices = [];
	for (const end of [-1, 1]) {
		for (let knot = 0; knot < 200; knot++) {
			const z = -1.70 + knot * 0.017;
			const length = 0.094 + 0.015 * cos(knot * 7);
			for (const strand of [-1, 1]) {
				const start = positions.length / 3;
				const drift = 0.006 * sin(knot) + strand * 0.004;
				for (const [travel, h, spread] of [[0, 0.012, 0.005], [0.23, 0.015, 0.003], [0.65, 0.004, 0.004], [1,0.003,0.0025]]) {
					const x = end * (2.278 + length * travel);
					const at = z + drift * travel + strand * 0.003;
					positions.push(x, h, at - end*spread, x, h, at + end*spread);
				}
				for (let a = start; a < start + 6; a += 2) indices.push(a,a+2,a+1, a+1,a+2,a+3);
			}
		}
	}
	poly(scene, "rugFringe", { positions, indices, mat: trim, parent: rug });
}

function sofa(parent, fabrics, brass) {
	const { teak, linen, blue, spice } = fabrics;
	const base = place(parent, "sofa", -1.04, 0.015, -7.94);
	for (const x of [-1.33, 0, 1.33]) {
		for (const z of [-0.375, 0.375]) {
			timber(base, teak, 0.108, 0.133, 0.096, x, 0, z, true);
			timber(base, brass, 0.108, 0.014, 0.096, x, 0.016, z);
		}
	}
	timber(base, teak, 2.995, 0.078, 0.995, 0, 0.119, 0);
	pad(base, linen, 3.02, 1.035, 0.108, 0.054, false).position.y = 0.241;
	pad(base, linen, 3.03, 0.178, 0.493, 0.068, false).position.set(0, 0.523, -0.431);
	for (const side of [-1, 1]) {
		pad(base, linen, 0.225, 0.914, 0.344, 0.063, false).position.set(side*1.404, 0.457, 0.064);
		const seat = pad(base, linen, 1.278, 0.871, 0.168, 0.072);
		seat.position.set(side*0.643, 0.374, 0.081);
		// Light falls away where the backs and the small pillows rest against the seat.
		const points = seat.getVerticesData("position");
		const tint = seat.getVerticesData("color");
		for (let i = 0; i < seat.getTotalVertices(); i++) {
			const x = points[i*3] + seat.position.x;
			const z = points[i*3+2] + seat.position.z;
			const back = Math.min(1, Math.max(0.33, (z+0.22)*3.7));
			const edge = Math.min(1, 0.58 + (1.29 - Math.abs(x))*4);
			const shade = back * edge;
			for (let c=0; c<3; c++) tint[i*4+c] *= shade;
		}
		seat.setVerticesData("color", tint);
	}
	for (const i of [-1, 0, 1]) {
		const back = place(base, "backCushion", i*0.852, 0.665 + 0.009*i, -0.218, -0.182, i*-0.039, i*0.049);
		pillow(back, linen, 0.868, 0.548, 0.278, true);
	}
	// From the front, the deeper indigo cushions sit diagonally behind the small lumbar cushion.
	pillow(place(base,"cornerCushion",-1.027,0.659,-0.002,-0.31,0.50,-0.184), blue, 0.499,0.486,0.22);
	pillow(place(base,"smallCushion",-0.69,0.581,0.117,-0.38,0.15,-0.06), spice, 0.446,0.315,0.19);
	pillow(place(base,"cornerCushion",1.021,0.67,0.026,-0.28,-0.50,0.235), spice, 0.483,0.47,0.245);
	pillow(place(base,"lumbarCushion",0.227,0.584,0.002,-0.28,-0.109,0.015), blue, 0.555,0.284,0.198);
	throwBlanket(base, fabrics);
}

// A steam-bent horseshoe rail, held on turned spindles. The seat is low
// enough to let the teak show between the cushion and the handrail.
function armchair(parent, { teak, linen, blue, ochre }, brass) {
	const chair = place(parent, "teakChair", -2.80, 0.015, -6.38, 0, 1.94);
	const scene = parent.getScene();
	for (const x of [-0.328, 0.328]) {
		for (const z of [-0.255, 0.248]) {
			const leg = revolve(scene, "chairLeg", {
				mat: teak, parent: chair, px: x, pz: z,
				profile: [[0,0],[0.022,0],[0.025,0.012],[0.029,0.22],[0.042,0.31],[0.041,0.322],[0,0.322]],
			});
			leg.rotation.z = x*0.36;
			leg.rotation.x = -z*0.42;
		}
	}
	pad(chair, teak, 0.814, 0.76, 0.071, 0.16, false).position.y = 0.304;
	pad(chair, linen, 0.705, 0.684, 0.129, 0.149).position.set(0, 0.406, 0.035);
	const rail = [];
	for (let i = -32; i <= 32; i++) {
		const angle = i * PI / 64;
		const x = 0.395 * sin(angle);
		const z = -0.383 * cos(angle) - 0.022;
		const y = 0.626 + 0.231 * cos(angle);
		rail.push([x,y,z]);
		if (i % 2 === 0) pipe(chair, teak, [[x*0.926,0.325,z*0.827],[x,y,z]], 0.011);
	}
	for (const side of [-1,1]) {
		const forward = [];
		for (let i = 1; i <= 15; i++) {
			const t = i/15;
			forward.push([side*(0.395-0.038*t*t), 0.626-0.053*sin(2*t), -0.022+0.366*t]);
		}
		if (side < 0) rail.unshift(...forward.reverse());
		else rail.push(...forward);
		pipe(chair, teak, [[side*0.361,0.303,0.228], [side*0.372,0.576,0.241]], 0.027, 14);
		pin(chair, brass, side*0.4, 0.568, 0.24, 0.018);
	}
	pipe(chair, teak, rail, 0.035, 16);
	pillow(place(chair,"chairBack",0,0.678,-0.217,-0.298), blue, 0.613,0.509,0.21,true);
	pillow(place(chair,"armchairPillow",0.043,0.565,-0.027,-0.34,-0.16,0.09), ochre, 0.426,0.266,0.17);
}

export function sittingRoom(scene, mats, room) {
	const py = room.floor;
	blocker(scene, "sofaBlock", { x: 3.04, z: 1.06, px: -1.04, py, pz: -7.94 });
	blocker(scene, "tableBlock", { x: 1.52, z: 0.86, px: -1.13, py, pz: -6.44 });
	blocker(scene, "chairBlock", { x: 0.92, z: 0.91, px: -2.8, py, pz: -6.38 });
	if (typeof document === "undefined") return [];
	const fabrics = textiles(scene);
	const root = new TransformNode("sittingRoom", scene);
	root.position.y = py;
	floorRug(root, fabrics);
	sofa(root, fabrics, mats.brass);
	armchair(root, fabrics, mats.brass);
	coffeeTable(root, fabrics, mats.brass);
	const pieces = root.getChildMeshes();
	for (const mesh of pieces) {
		if (mesh.name === "loungerTimber") mesh.name = "sittingTimber";
		if (mesh.name === "loungerPin") mesh.name = "chairPin";
		mesh.computeWorldMatrix(true);
		mesh.bakeCurrentTransformIntoVertices();
		mesh.parent = null;
		mesh.receiveShadows = true;
	}
	root.dispose();
	return pieces;
}
