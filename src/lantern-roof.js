// Two swept hips. Follow one valley from eave to ridge, then
// carry it up at each corner so the silhouette reads against the sky.
import { faces, curve } from "./lantern-casting.js";

function tier({bronze,gold,tile}, bottom, span, neck, rise, lift) {
	faces(face => {
		function roof(u,t,offset = 0, shade = 1) {
			const r = span+(neck-span)*t;
			const side = 2*u-1;
			const corner = lift*side**4*Math.max(0,1-t)**2.2;
			const y = bottom+rise*(t*0.34+0.66*t*t)+corner;
			return face(r*side,y+offset,r,shade,2*u,t);
		}
		// Soffit and stepped edge. Close the underside into the body.
		bronze.sheet(20,4,(u,v) => {
			const r = span - v*span*0.39;
			const corner = lift*(2*u-1)**4*(1-v)**2;
			return face((2*u-1)*r,bottom-20+corner,r,0.6+0.25*v);
		},false,true);
		bronze.sheet(1,1,(u,v) => {
			const r = span*0.61*(1-v);
			return face((2*u-1)*r,bottom-20,r,0.62);
		},false,true);
		bronze.sheet(20,1,(u,v) => roof(u,0,-20+v*21,0.7));
		for (const y of [-16,-4]) {
			gold.sheet(20,2,(u,v) => {
				const [x,h,z] = roof(u,0,y+v*5);
				return [x*1.009,h,z*1.009];
			});
		}
		// Overlapping courses of glazed scales. Each lower edge catches
		// a narrow highlight and casts a line of shade on the row below.
		const courses = span>160 ? 5 : 4;
		for (let i=0;i<courses;i++) {
			tile.sheet(24,3,(u,v,row,col) => {
				const t = (i+[0,0.045,0.39,1.02][row])/courses;
				const ridge = (col%2)*0.52;
				const [x,y,z] = roof(u,t,[0,3.8,2.5,0][row]+ridge);
				const count = courses*3-2*i;
				return [x,y,z,[0.39,1.16,0.96,0.62][row],(u*count+0.5*(i%2))/4,v];
			});
		}
		// Rounded brass hip cap, lying diagonally along the join.
		gold.sheet(6,11,(u,t) => {
			const [x,y,z] = roof(1,t);
			const [dx,dy,dz] = face(Math.cos(Math.PI*u)*5,3+Math.sin(Math.PI*u)*5,-Math.cos(Math.PI*u)*5);
			return [x+dx,y+dy,z+dz];
		},false,true);

		// A pendant row of pointed petals under each fascia.
		for (let i=-6; i<=6; i++) {
			const width = span/14;
			const x = i*width*2;
			const length = (i%2===0 ? 1.18 : 0.78)*width;
			const y = bottom-18 + lift*(x/span)**4;
			gold.sheet(4,4,(u,v) => {
				const r = (2*u-1)*width*0.91;
				const taper = v**0.68;
				const bow = 1-Math.abs(2*u-1);
				return face(x+r*taper,y-length*(1-v),span-4+3*bow*v,0.65+0.51*bow);
			});
		}

		// A tapered, upswept fin at the tip. Two faces meet on a keel.
		const top = bottom+lift;
		const h = lift*2.47;
		const outside = curve([span,top-17],[span+7,top-9],[span+12,top+0.52*h],[span+24,top+h]);
		const inside = curve([span-31,top-5],[span+9,top+11],[span-5,top+0.46*h],[span+24,top+h]);
		for (const side of [-1,1]) {
			gold.sheet(4,12,(u,v) => {
				const [a,b] = outside(v), [c,d] = inside(v);
				const r = a+(c-a)*u;
				const width = 7*Math.sin(Math.PI*u)**0.5*(1-v**2)*side;
				return face(r-width,b+(d-b)*u,r+width,0.8+0.4*Math.sin(Math.PI*u));
			},false,side<0);
		}
	});
}

export function crown(metals) {
	const { bronze,gold,enamel } = metals;
	tier(metals,1290,194,70,94,20);
	bronze.moulding([[1354,87],[1369,87],[1373,81],[1383,81],[1391,93],[1400,93]]);
	gold.moulding([[1370,85],[1373,89],[1378,89],[1381,81]]);
	tier(metals,1397,127,26,78,14);
	bronze.moulding([[1460,38],[1473,38],[1479,34],[1480,0]]);
	gold.moulding([[1468,38],[1470,40],[1473,40],[1476,35]]);
	// Turned finial, blue-green collar, fluted lotus bud and point.
	gold.turnProfile([[1478,35],[1481,37],[1489,36],[1494,29],[1498,24],[1509,20],[1513,14],[1523,14]],24);
	enamel.turnProfile([[1496,26],[1500,27],[1509,23],[1512,17]],24);
	gold.turnProfile([
		[1511,20],[1515,22],[1519,21],[1522,15,0.68],[1527,20,0.95,3],
		[1537,23,1,4],[1546,21,1,4],[1556,15,1,2],[1568,9],[1573,7],
		[1576,11],[1580,10],[1584,6],[1624,0.25],
	],32,8);
}
