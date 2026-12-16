// Turned shaft, stepped square foot and the lotus cup below the glass.
import { faces, turn } from "./lantern-casting.js";

const { sin, cos, PI } = Math;

// Each leaf has a raised spine, a scalloped outer edge and a dark
// root where it enters the next ring of the casting.
function calyx(metal, count, foot, neck, rise, reach, bow) {
	for (let petal=0; petal<count; petal++) {
		metal.sheet(6,7,(u,t) => {
			const side = 2*u-1;
			const spread = (1-t**2.4)**0.74;
			const angle = turn*(petal+0.5+side*spread*0.54)/count;
			const ridge = 1-Math.abs(side);
			const bump = bow + 2.8*ridge**4 - 3.2*side*side;
			const r = neck + reach*t + bump*sin(t*PI);
			return [sin(angle)*r,foot+t*rise,cos(angle)*r,0.46+0.5*t+0.32*ridge];
		});
	}
}

export function pedestal({bronze,gold,enamel}) {
	bronze.moulding([
		[-6,121,0.5],[8,121,0.66],[14,119],[17,112],[24,112],[26,107,0.5],
		[30,105,0.52],[37,104],[57,88],[61,85],[63,83],[64,0],
	]);
	gold.moulding([[18,112],[19,114],[23,114],[25,111]]);
	bronze.turnProfile([
		[62,81],[68,81],[72,77],[76,75,0.57],[79,77],[90,77],[94,72],
		[119,55],[130,49],[139,49],[142,46,0.54],[153,46],[161,43],
		[169,41,0.53],[193,43,0.84,3],[673,34,0.91,3],[701,35,0.54],
		[710,40],[718,40],[728,36],[736,36],[744,43],[752,44],[760,41,0.6],
		[776,49],[797,62],[825,82],[837,89],[855,89],[861,83,0.6],[867,89],
		[871,96],[878,97],[881,91],[886,89,0.62],[892,94],[898,104],[911,105],
	],48,12);
	gold.turnProfile([[72,76],[75,79],[79,79],[82,76]]);
	gold.turnProfile([[137,49],[140,51],[148,51],[151,46]]);
	// Slender ribs rise out of the socket and stop at alternating heights.
	for (let i=0; i<12; i++) {
		const height = i%2 ? 62 : 139;
		gold.sheet(4,6,(u,v) => {
			const a = turn*i/12 + (u-0.5)*0.23*(1-v**1.5);
			const y = 160 + v*height;
			const radius = 43.3 - Math.max(0,y-193)*0.019 + Math.sin(u*PI)*2.7;
			return [sin(a)*radius,y,cos(a)*radius,0.69+Math.sin(u*PI)*0.35];
		});
	}
	gold.turnProfile([[646,34],[648,36],[652,36],[654,34]]);
	gold.turnProfile([[659,34],[661,36],[665,36],[667,34]]);
	gold.turnProfile([[705,38],[709,41],[715,41],[718,39]]);
	gold.turnProfile([[738,39],[746,46],[751,46],[754,43]]);
	enamel.turnProfile([[152,46],[156,47],[166,44],[168,42]]);
	enamel.turnProfile([[719,40],[723,40],[732,39],[735,36]]);
	calyx(gold,12,756,41,90,49,11);
	gold.turnProfile([[841,87],[844,94],[848,95],[855,95],[859,86]]);
	gold.turnProfile([[873,96],[875,99],[878,99],[881,91]]);
	bronze.moulding([
		[898,0,0.58],[898,87,0.62],[905,101],[925,132],[933,141],
		[946,141],[951,133,0.6],[955,128],[961,128],[963,133],[970,133],[972,0],
	]);
	gold.moulding([[926,133],[929,141],[933,143],[936,140]]);
	gold.moulding([[961,130],[964,135],[967,135],[969,132]]);
	enamel.moulding([[937,142],[943,142],[946,140]]);
}

export function frame({bronze,gold,enamel,glass}) {
	faces(face => {
		glass.sheet(1,1,(u,v) => face(220*u-110,971+278*v,108,1,u,v));
		// Chamfered corner posts with a gilded inner reveal and an
		// enamel insert running up their outer corners.
		const profile = [[99,107],[99,116],[101,120],[113,120],[120,113],[120,99],[107,99]];
		bronze.sheet(profile.length-1,1,(u,v,row,i) => {
			const [x,z] = profile[i];
			return face(x,970+v*290,z,i===0 ? 0.54 : 1);
		});
		gold.sheet(3,1,(u,v,row,i) => {
			const [x,z] = [[95,108],[96,114],[99,116],[101,115]][i];
			return face(x,970+v*281,z);
		});
		gold.sheet(3,1,(u,v,row,i) => {
			const [x,z] = [[-101,115],[-99,116],[-96,114],[-95,108]][i];
			return face(x,970+v*281,z);
		});
		enamel.sheet(1,1,(u,v) => face(114+6*u,991+v*236,120-6*u));
		for (const y of [970,1217]) {
			bronze.sheet(3,1,(u,v,row,i) => {
				const [x,z] = [[96,108],[96,124],[116,124],[124,116]][i];
				return face(x,y+v*33,z);
			});
			gold.sheet(3,1,(u,v,row,i) => {
				const [x,z] = [[95,109],[95,125],[116,125],[125,116]][i];
				return face(x,y+v*6+(y===970?27:0),z);
			});
		}
	});
	bronze.moulding([[1247,0],[1247,124],[1251,128],[1259,128],[1264,137],[1272,139],[1277,146]]);
	gold.moulding([[1252,127],[1254,130],[1257,130],[1259,126]]);
}
