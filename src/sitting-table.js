import { revolve, poly } from "./mesh.js";
import { timber } from "./lounger.js";
import { place, pipe } from "./sitting-upholstery.js";

const { VertexBuffer } = BABYLON;
const { PI, cos, sin } = Math;

function turned(parent, name, mat, profile, x = 0, y = 0, z = 0, sides = 40) {
	const mesh = revolve(parent.getScene(), name, { px: x, py: y, pz: z, mat, parent, profile, sides });
	if (mat.name === "sittingCeladon") {
		// Darker glaze collects along the foot, under the lid and inside the spout.
		const colours = [];
		const high = Math.max(...profile.map(point => point[1]));
		profile.forEach(([radius, height], row) => {
			const inside = name === "pouringSpout" && row >= 8;
			const glaze = 0.58 + 0.4 * height / high;
			const shade = inside ? 0.17 : glaze;
			for (let i = 0; i < sides; i++) colours.push(shade,shade,shade,1);
		});
		mesh.setVerticesData(VertexBuffer.ColorKind, colours);
	}
	return mesh;
}

// Preserve the grain across the oval top and softly darken the areas
// beneath the books and tea tray. The rim has a thumb-wide cove.
function tableTop(table, wood) {
	const mesh = turned(table, "carvedTop", wood, [
		[0,0.341],[0.644,0.341],[0.711,0.343],[0.748,0.351],[0.763,0.361],
		[0.757,0.368],[0.759,0.377],[0.786,0.387],[0.795,0.399],[0.794,0.408],
		[0.783,0.416],[0.75,0.416],[0.741,0.412],[0.73,0.408],[0.72,0.408],
		...Array.from({length: 28}, (_,i) => [0.72 * (27-i)/28,0.408]),
	], 0, 0, 0, 80);
	const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
	const uv = [], colours = [];
	for (let i=0; i<positions.length; i+=3) {
		const x = positions[i], y = positions[i+1], z = positions[i+2] * 0.574;
		const tray = Math.hypot(x - 0.24, z);
		const book = Math.hypot(x + 0.285, z);
		const shade = Math.min(1, Math.max(0.2, (tray-0.126)*6.5), Math.max(0.22, (book-0.064)*6.2));
		colours.push(shade,shade,shade,1);
		uv.push(x/1.62, z/1.16 + y);
	}
	mesh.scaling.z = 0.574;
	mesh.setVerticesData(VertexBuffer.UVKind, uv);
	mesh.setVerticesData(VertexBuffer.ColorKind, colours);
}

function pot(tray, { jade, tea }, brass) {
	const pot = place(tray, "teapot", 0.032, 0.019, -0.064, 0, -0.21);
	turned(pot, "teapotBody", jade, [
		[0,0],[0.043,0],[0.045,0.005],[0.045,0.009],[0.062,0.013],
		[0.079,0.027],[0.088,0.044],[0.089,0.061],[0.085,0.078],
		[0.075,0.091],[0.061,0.099],[0.053,0.10],[0.054,0.106],[0.05,0.109],[0,0.109],
	]);
	turned(pot, "lidJoint", tea, [[0.052,0.105],[0.055,0.108],[0.055,0.111],[0,0.111]]);
	turned(pot, "potLid", jade, [
		[0,0.109],[0.058,0.109],[0.059,0.112],[0.052,0.118],[0.038,0.124],[0.013,0.129],[0,0.129],
	]);
	turned(pot, "lidKnob", brass, [[0.008,0.127],[0.009,0.134],[0.015,0.14],[0.013,0.146],[0,0.148]]);
	const handle = [];
	for (let i=0; i<=24; i++) {
		const angle = -1.73 + i * 3.46/24;
		handle.push([-0.076 - 0.053*cos(angle), 0.064 + 0.039*sin(angle), 0]);
	}
	pipe(pot, jade, handle, 0.009, 12);

	// Narrow the neck and sweep it forward, then turn the lip back in.
	const spout = turned(pot, "pouringSpout", jade, [
		[0.028,0],[0.024,0.013],[0.020,0.027],[0.016,0.041],[0.012,0.057],[0.011,0.071],
		[0.014,0.081],[0.013,0.084],[0.009,0.084],[0.007,0.079],[0.006,0.063],[0.003,0.045],[0,0.044],
	], 0.065, 0.044, 0, 24);
	const vertices = spout.getVerticesData(VertexBuffer.PositionKind);
	for (let i = 0; i < vertices.length; i += 3) {
		const t = vertices[i+1]/0.084;
		vertices[i] += 0.085 * (t + 0.053*sin(t*2*PI));
	}
	const normals = [];
	BABYLON.VertexData.ComputeNormals(vertices, spout.getIndices(), normals);
	spout.setVerticesData(VertexBuffer.PositionKind, vertices);
	spout.setVerticesData(VertexBuffer.NormalKind, normals);
}

function teaService(table, fabrics, brass) {
	const { teak, jade, tea } = fabrics;
	const tray = place(table, "teaService", 0.237, 0.408, 0, 0, -0.32);
	const saucer = turned(tray, "teaTray", teak, [
		[0,0],[0.192,0],[0.211,0.007],[0.224,0.024],[0.225,0.032],
		[0.222,0.034],[0.213,0.034],[0.207,0.021],[0.199,0.019],
		...Array.from({length:15}, (_,i)=>[0.199*(14-i)/15,0.019]),
	],0,0,0,64);
	const points = saucer.getVerticesData(VertexBuffer.PositionKind);
	const tint = [], uv = [];
	for (let i=0; i<points.length; i+=3) {
		const x = points[i], z = points[i+2];
		const potFoot = Math.hypot(x-0.032, z+0.064);
		const cupFoot = Math.min(Math.hypot(x+0.102,z-0.077), Math.hypot(x-0.054,z-0.109));
		const shade = Math.max(0.12, Math.min(1, 10*potFoot, 14*cupFoot));
		tint.push(shade, shade, shade, 1);
		uv.push(x*2.5, z*2.5);
	}
	saucer.setVerticesData(VertexBuffer.ColorKind, tint);
	saucer.setVerticesData(VertexBuffer.UVKind, uv);
	turned(tray, "trayInlay", brass, [[0.208,0.032],[0.216,0.035],[0.212,0.035],[0.207,0.032]],0,0,0,64);
	pot(tray, fabrics, brass);
	for (const side of [-1,1]) {
		const cup = place(tray, "teaCup", 0.078*side-0.024, 0.019, 0.093 + 0.016*side);
		turned(cup,"saucer",jade,[[0,0],[0.04,0],[0.062,0.009],[0.064,0.012],[0.062,0.014],[0.036,0.006],[0,0.006]]);
		turned(cup,"cup",jade,[
			[0,0.006],[0.024,0.006],[0.024,0.012],[0.032,0.016],[0.039,0.025],
			[0.042,0.043],[0.044,0.062],[0.043,0.065],[0.040,0.065],[0.039,0.06],[0.035,0.026],[0,0.017],
		]);
		turned(cup,"greenTea",tea,[[0.039,0.051],[0.037,0.05],[0,0.05]]);
	}
}

function reading(table, { trim, linen, book, tea }) {
	const volumes = place(table, "books", -0.303, 0.408, 0.014, 0, 0.32);
	for (const [y,w,h,d,yaw,cover] of [[0,0.25,0.041,0.33,0.07,tea],[0.041,0.207,0.028,0.305,-0.18,trim]]) {
		const volume = place(volumes, "clothbound", 0, y, 0, 0, yaw);
		timber(volume, cover, w, 0.004, d, 0, 0, 0);
		timber(volume, linen, w - 0.009, h-0.008, d-0.012, 0, 0.004, 0);
		timber(volume, cover, w, 0.004, d, 0, h-0.004, 0);
		timber(volume, cover, 0.009, h, d, w/2-0.004, 0, 0);
		if (y > 0) {
			const a = w / 2, b = d / 2, top = h + 0.0006;
			poly(table.getScene(),"bookCover",{
				positions: [-a,top,-b, a,top,-b, a,top,b, -a,top,b],
				uvs:[1,1, 0,1, 0,0, 1,0], indices:[0,1,2, 0,2,3], parent:volume, mat:book,
			});
		}
	}
}

export function coffeeTable(parent, fabrics, brass) {
	const { teak } = fabrics;
	const table = place(parent, "coffeeTable", -1.13, 0.015, -6.44);
	const drum = place(table, "flutedBase", 0,0,0);
	drum.scaling.z = 0.579;
	turned(drum, "tableBase", teak, [
		[0,0],[0.496,0],[0.517,0.009],[0.519,0.026],[0.515,0.037],[0.491,0.049],
		[0.476,0.054],[0.476,0.307],[0.50,0.310],[0.54,0.334],[0.54,0.344],[0,0.344],
	],0,0,0,72);
	turned(drum, "brassFillet", brass, [[0.488,0.046],[0.501,0.048],[0.50,0.054],[0.477,0.055]],0,0,0,64);
	for (let i=0; i<80; i++) {
		const a = i * 2*PI / 80;
		const x = sin(a)*0.479, z = cos(a)*0.479;
		pipe(drum, teak, [[x,0.052,z],[x,0.312,z]], 0.0175, 9);
	}
	tableTop(table, teak);
	teaService(table, fabrics, brass);
	reading(table, fabrics);
}
