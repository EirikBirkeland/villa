import { plane } from "./mesh.js";
import { caption } from "./gallery-art.js";

const pi = Math.PI;

// Set the cards into the front of the furniture. Keep the entire line of
// sight between the reader and a small animal free of stands and clips.
export function displays(kit,block) {
	const { scene, F, slab, round, shadow, oak, teak, jade, gold, rim, opal, black, pane, stone } = kit;
	let serial = 0;
	function card(title, note, x, y, z, yaw, tilt = 0.5, wide = 0.63) {
		const name = "museumPlate" + title.replace(/[^a-z]/gi, "");
		const high = wide * 0.3125;
		const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
		const back = (mat, depth, extra, gap) => {
			const offset = (gap+depth/2)*Math.cos(tilt);
			slab(mat,x-dx*offset,y-(gap+depth/2)*Math.sin(tilt),z-dz*offset,
				wide+extra,high+extra,depth,yaw,tilt);
		};
		back(gold,0.015,0.024,0.002);
		back(teak,0.069,0.038,0.017);
		const face = plane(scene,name+"Card",{
			width:wide,height:high,px:x,py:F+y,pz:z,ry:yaw,rx:tilt,mat:caption(scene,title,note,++serial),
		});
		face.reader = {x:dx,z:dz};
	}

	function plinth(x,z,deep,wide,h) {
		slab(black,x,0.058,z,deep-0.08,0.116,wide-0.08);
		slab(rim,x,0.125,z,deep+0.01,0.03,wide+0.01);
		slab(teak,x,0.14+(h-0.18)/2,z,deep,h-0.18,wide);
		// Fluted front, recessed back, narrow corner stiles.
		for (const side of [-1,1]) {
			const front = x+side*(deep/2+0.006);
			slab(jade,front,0.14+(h-0.18)/2,z,0.02,h-0.21,wide-0.09);
			const count = Math.round(wide/0.042);
			for (let i=1;i<count;i++) {
				slab(teak,front+side*0.017,(0.126+h-0.03)/2,z+(i/count-0.5)*(wide-0.07),0.027,h-0.239,0.025);
			}
			for (const end of [-1,1]) slab(oak,front,(0.1+h)/2,z+end*(wide/2-0.031),0.076,h-0.115,0.075);
		}
		slab(gold,x,h-0.047,z,deep+0.105,0.021,wide+0.105);
		slab(teak,x,h-0.013,z,deep+0.125,0.047,wide+0.125);
	}

	function cabinet({ x, z, wide, deep, base, top, deckMat, dark = false, scenery }) {
		const side = x < 17 ? 1 : -1;
		plinth(x,z,deep,wide,base);
		slab(deckMat,x,base+0.03,z,deep+0.029,0.04,wide+0.029);
		slab(rim,x,base+0.024,z,deep+0.043,0.025,wide+0.043);
		const mid = (base+top)/2;
		const h = top-base;
		slab(pane,x+side*deep/2,mid,z,0.005,h,wide);
		slab(dark?black:jade,x-side*(deep/2-0.014),mid,z,0.022,h,wide-0.022);
		if (scenery) {
			plane(scene,"museumBackdrop", {
				width:wide-0.035, height:h-0.062, px:x-side*(deep/2-0.027), py:F+mid+0.018, pz:z,
				ry:-side*pi/2, mat:scenery,
			});
		}
		for (const edge of [-1,1]) {
			slab(pane,x,mid,z+edge*wide/2,deep,h,0.005);
			for (const end of [-1,1]) {
				const u = x + end * deep/2;
				const v = z + edge * wide/2;
				round(rim,u,mid,v,0.032,h);
				for (const y of [base+0.071,top-0.052]) round(gold,u,y,v,0.041,0.103);
			}
		}
		// The shade is deeper than its recessed light source.
		slab(teak,x,top+0.027,z,deep+0.075,0.086,wide+0.075);
		slab(rim,x,top+0.064,z,deep+0.088,0.024,wide+0.088);
		slab(oak,x,top+0.09,z,deep+0.037,0.037,wide+0.037);
		slab(gold,x,top-0.013,z,deep+0.078,0.014,wide+0.078);
		if (!dark) slab(opal,x+side*deep*0.22,top-0.023,z,0.049,0.027,wide*0.84);
		const front = x+side*(deep/2+0.108);
		const label = (title,note) => card(title,note,front,base-0.185,z,-side*pi/2,0.47);
		block(x-deep/2-0.076,x+deep/2+0.076,z-wide/2-0.055,z+wide/2+0.055);
		return {deckY:F+base+0.05,label};
	}

	function bench(x,z) {
		const long = 1.66;
		for (const side of [-1,1]) {
			const u = x+0.57*side;
			slab(black,u,0.049,z,0.17,0.092,0.432);
			slab(gold,u,0.101,z,0.156,0.021,0.415);
			slab(teak,u,0.255,z,0.135,0.3,0.407);
			slab(rim,u,0.385,z,0.185,0.025,0.418);
			shadow(u,0.008,z,0.39,0.73);
		}
		slab(teak,x,0.333,z,long-0.24,0.071,0.165);
		slab(rim,x,0.398,z,long-0.06,0.033,0.454);
		for(let i=-3;i<=3;i++) slab(oak,x,0.444,z+i*0.067,long,0.062,0.06);
		block(x-long/2,x+long/2,z-0.24,z+0.24);
	}

	// Glazed niches for the climbing geckos and the spreading wings.
	function mount(side,z,w,h,lining) {
		const x = 17+5.5*side;
		const y = 1.54;
		slab(teak,x-side*0.077,y,z,0.14,h+0.154,w+0.154);
		slab(rim,x-side*0.15,y,z,0.038,h+0.075,w+0.075);
		slab(lining,x-side*0.18,y,z,0.046,h,w);
		for (const edge of [-1,1]) {
			slab(teak,x-side*0.197,y+edge*(h/2+0.021),z,0.238,0.045,w+0.148);
			slab(gold,x-side*0.307,y+edge*(h/2+0.021),z,0.02,0.02,w+0.154);
			slab(rim,x-side*0.185,y,z+edge*(w/2+0.016),0.074,h,0.032);
		}
		slab(opal,x-side*0.266,y+h/2-0.003,z,0.048,0.012,w-0.12);
		block(Math.min(x,x-side*0.3),Math.max(x,x-side*0.3),z-w/2-0.05,z+w/2+0.05);
		const label = (title,note) => card(title,note,x-side*0.194,y-h/2-0.197,z,side*pi/2,0.32);
		return {face:x-side*0.203,label};
	}

	function basin({x,z}) {
		round(black,x,0.045,z,0.93,0.09);
		round(gold,x,0.102,z,0.877,0.027);
		round(teak,x,0.47,z,0.82,0.721,0.57);
		for(let i=0; i<32;i++) {
			const a = 2*pi*i/32;
			const rib = round(oak,x+0.341*Math.sin(a),0.458,z+0.341*Math.cos(a),0.046,0.7,0.029);
			rib.rotation.set(-0.17,a,0);
		}
		round(rim,x,0.777,z,0.74,0.036);
		round(jade,x,0.81,z,1.08,0.06);
		round(stone,x,0.85,z,1.084,0.029);
		round(gold,x,0.874,z,1.1,0.02);
		card("The Duck","It paddles over when you step in.",x-0.445,0.555,z,pi/2,0.37,0.54);
	}
	return {card,cabinet,bench,mount,plinth,basin};
}
