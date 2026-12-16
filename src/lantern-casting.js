// Model in millimetres about the foot of a lantern. Machined and cast
// details sharing a finish are collected into a single indexed mesh.
import { poly } from "./mesh.js";

const { sin, cos, PI } = Math;
export const turn = 2*PI;

// Work facing +Z. Local X follows the front edge of a panel and Z points
// out of it. Repeat the same joinery on each quarter turn.
export function faces(draw) {
	for (const angle of [0, PI/2, PI, 3*PI/2]) {
		const c = cos(angle), s = sin(angle);
		draw((x, y, z, ...rest) => [c*x+s*z, y, c*z-s*x, ...rest]);
	}
}

export function casting(scene, name, mat) {
	const positions = [], indices = [], uvs = [], colours = [];

	// A sampled sheet, with an optional closed seam for turned metal.
	function sheet(cols, rows, point, closed = false, reverse = false) {
		const start = positions.length / 3;
		const stride = closed ? cols : cols+1;
		for (let row = 0; row <= rows; row++) {
			for (let col = 0; col < stride; col++) {
				const u = col/cols, v = row/rows;
				const [x, y, z, shade = 1, texU = u, texV = v] = point(u,v,row,col);
				positions.push(x/1000, y/1000, z/1000);
				colours.push(shade,shade,shade,1);
				uvs.push(texU,texV);
				if (row === rows || col === cols) continue;
				const a = start + row*stride + col;
				const b = start + row*stride + (col+1)%stride;
				if (reverse) indices.push(a,b,a+stride,b,b+stride,a+stride);
				else indices.push(a,a+stride,b,b,a+stride,b+stride);
			}
		}
	}

	// A profile ordered from bottom to top, rows of [height,radius,shade].
	function turnProfile(profile, sides = 32, flutes = 0) {
		sheet(sides,profile.length-1,(u,v,row) => {
			const [y, radius, shade = 1, depth = 0] = profile[row];
			const valley = 0.5-0.5*cos(turn*flutes*u);
			const r = radius - valley*depth;
			return [r*sin(turn*u),y,r*cos(turn*u),shade*(1-valley*depth*0.065),u*3,y/120];
		},true);
	}

	function moulding(profile) {
		faces(face => sheet(1,profile.length-1,(u,v,row) => {
			const [y, r, shade] = profile[row];
			return face((2*u-1)*r,y,r,shade);
		}));
	}

	// Sweep a round wire along a curve in the plane of the fretwork.
	// The third channel of the curve is the local half width.
	function wire(face, z, path, steps, facets = 6, reverse = false) {
		const samples = Array.from({length:steps+1}, ($_,i) => path(i/steps));
		const cross = samples.map((point,i) => {
			const a = samples[Math.max(0,i-1)], b = samples[Math.min(steps,i+1)];
			return Math.atan2(b[1]-a[1],b[0]-a[0]) - PI/2;
		});
		sheet(facets,steps,(u,v,i) => {
			const [x,y,r] = samples[i];
			const offset = r*sin(turn*u);
			return face(x+offset*cos(cross[i]),y+offset*sin(cross[i]),z+r*cos(turn*u));
		},true,reverse);
	}

	function finish() {
		const mesh = poly(scene,name,{positions,indices,uvs,mat,updatable:false});
		mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind,colours);
		mesh.receiveShadows = true;
		return mesh;
	}

	return {sheet, turnProfile, moulding, wire, finish};
}

// Cubic in the plane of a panel, also used for tapered gilding.
export function curve(a,b,c,d) {
	return t => {
		const p = 1-t;
		return a.map((value,i) => p*p*p*value + 3*p*p*t*b[i] + 3*p*t*t*c[i] + t*t*t*d[i]);
	};
}
