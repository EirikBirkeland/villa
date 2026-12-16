import { poly } from "./mesh.js";
import { randomGenerator } from "./noise.js";

const { sin, cos, PI, pow, abs } = Math;
const turn = 2 * PI;

// Join the surfaces of one material before uploading. Dimensions are in
// millimetres so the filaments and anthers share the same coordinate system.
function surface() {
	const positions = [], indices = [], colors = [], uvs = [];

	function sheet(columns, rows, point) {
		const stride = columns + 1;
		for (let row = 0; row <= rows; row++) {
			for (let col = 0; col <= columns; col++) {
				const u = col / columns, v = row / rows;
				const [x,y,z,tint,s = u,t = v] = point(u,v);
				const a = positions.length / 3;
				positions.push(x/1000,y/1000,z/1000);
				colors.push(...tint,1);
				uvs.push(s,t);
				if (row < rows && col < columns) {
					indices.push(a,a+1,a+stride, a+1,a+stride+1,a+stride);
				}
			}
		}
	}

	function finish(scene,name,mat) {
		const mesh = poly(scene,name,{positions,indices,uvs,mat,updatable:false});
		mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind,colors);
		mesh.receiveShadows = true;
		mesh.isPickable = false;
		return mesh;
	}
	return {sheet,finish};
}

export function makePad(scene,mats,{x,y,z,across,seed,name,shade}) {
	const rand = randomGenerator(seed);
	const leaf = surface();
	const phase = rand()*turn;
	const radius = across*500;
	const age = rand();
	const gap = 0.08 + rand()*0.24;
	function blade(u,v) {
		// Let the two lips of the cleft turn up and draw together near the stalk.
		const a = phase + u*turn + (0.5-u)*gap*v;
		const scallop = 0.009*sin(19*a) + 0.006*cos(29*a+phase);
		const outline = 0.97 + 0.042*sin(3*a+phase) + 0.027*cos(5*a) + scallop;
		const r = radius*v*outline;
		const edge = pow(v,5);
		const lip = pow(abs(2*u-1),36);
		const wave = 0.036*sin(5*a) + 0.019*sin(11*a+phase) + 0.01*sin(16*a);
		const height = radius*(edge*(0.025+wave*0.74+0.041*lip) + v*v*0.021*sin(3*a));
		const shadow = 1-shade*Math.exp(-((r/96)**2));
		const light = shadow*(0.79+0.18*v+0.04*edge);
		const tint = [light*(0.62+age*0.43),light,light*(1.6-age*0.6)];
		return [r*sin(a),height,r*cos(a)*0.94,tint,0.5+0.49*v*sin(a),0.5+0.49*v*cos(a)];
	}
	leaf.sheet(96,16,blade);
	const pad = leaf.finish(scene,name,mats.lilyPad);
	pad.position.set(x,y,z);
	pad.rotation.x = (rand()-0.5)*0.035;
	pad.rotation.z = (rand()-0.5)*0.035;
	// A few beads of spray sit on the curved surface. Use the same leaf
	// coordinates as the pad so they follow the curl at the margin.
	const dew = surface();
	for (let cluster=0; cluster<3; cluster++) {
		const angle = (cluster+0.18+rand()*0.62)/3;
		const distance = 0.55+0.24*rand();
		for (let bead=0; bead<4; bead++) {
			const [px,py,pz] = blade(angle+0.006*bead*(0.6+rand()),distance+0.081*(rand()-0.5));
			const size = (bead===0 ? 3.0 : 0.66+0.93*rand())*Math.min(1,radius/175);
			dew.sheet(10,7,(u,v) => {
				const theta = v*2.03;
				const w = size*sin(theta);
				const h = size*(0.4+cos(theta));
				const shine = 0.35+0.54*v;
				return [px+w*sin(turn*u),py+h,pz+w*cos(turn*u),[0.58*shine,shine,0.76*shine]];
			});
		}
	}
	const drops = dew.finish(scene,name+"Dew",mats.lotusDew);
	drops.parent = pad;
	return {pad,drops};
}

// The outer petals turn down over the calyx. The innermost ones remain
// upright and curl towards the centre. A bud closes over its seed head.
function corolla(batch,rand,open,blush) {
	const whorls = [
		// count, reach, tip height, half width, arch
		[9,118,21,32,12],
		[8,100,41,31,8],
		[7,80,57,26,6],
		[6,59,67,21,2],
	];
	const phase = turn*rand();
	whorls.forEach(([count,reach,rise,width,arch],ring) => {
		for (let petal=0; petal<count; petal++) {
			const angle = phase + turn*(petal+0.44*ring+0.13*rand())/count;
			const twist = (rand()-0.5)*0.46;
			const length = 0.90+0.18*rand();
			const pink = blush*(0.78+0.24*rand());
			const spread = open**1.35;
			batch.sheet(12,16,(u,v) => {
				const side = 2*u-1;
				const bow = sin(PI*v);
				const blade = pow(Math.max(0,bow),0.65)*(0.96+0.35*v-0.36*v*v);
				const half = width*blade*(0.69+0.31*spread);
				const rim = side*side;
				const cross = side*half + twist*9*v*v;
				const cup = half*(0.31*rim+twist*side*v+0.025*cos(PI*side*3));
				const unfurl = 12 + (reach*length-12)*v + (ring-1)*5*bow;
				const closed = 8*(1-v) + (30-4*ring)*bow + 1.8*v;
				const r = closed*(1-spread) + spread*unfurl - cup*(1-spread+ring*0.15*spread);
				const tip = (1-spread)*(109-ring*3) + spread*rise*(length+0.075*sin(angle*3));
				const h = 3+ring*2.8 + tip*v + arch*bow*spread + cup*spread + 2*bow*sin(angle+side*3);
				const edge = pow(v,3.3) + 0.16*rim;
				const pigment = Math.min(1,pink*(edge+0.063*(3-ring)+0.10*(1-spread)));
				const light = (0.63+0.37*Math.sqrt(v))*(1-0.08*rim);
				const tint = [light*(1-0.1*pigment),light*pow(1-0.75*pigment,2),light*(1-0.58*pigment)];
				return [sin(angle)*r+cos(angle)*cross,h,cos(angle)*r-sin(angle)*cross,tint];
			});
		}
	});
}

function centre(batch,rand) {
	// A flat-topped, widening seed head with inset olive eyes.
	batch.sheet(36,9,(u,v) => {
		const r = 10+7*v+0.32*cos(turn*13*u);
		return [r*sin(turn*u),7+31*v,r*cos(turn*u),[0.74,0.55+0.37*v,0.1]];
	});
	batch.sheet(36,5,(u,v) => [17*v*sin(turn*u),40-2*v*v,17*v*cos(turn*u),[0.85,0.96,0.17]]);
	for (let seed=0; seed<17; seed++) {
		const a = seed*2.39996;
		const r = 3.27*Math.sqrt(seed);
		batch.sheet(8,4,(u,v) => {
			const w = v*2.24;
			const tint = v<0.65 ? [0.16,0.16,0.04] : [1,0.84,0.2];
			return [r*sin(a)+w*sin(turn*u),40.3-2*(r/17)**2+0.73*sin(PI*v),r*cos(a)+w*cos(turn*u),tint];
		});
	}
	for (let stamen=0; stamen<94; stamen++) {
		const a = stamen*2.39996;
		const outside = stamen/94;
		const reach = 18 + 18*outside + rand()*3;
		const height = 42 - 17*outside + rand()*6;
		batch.sheet(6,7,(u,v) => {
			const head = Math.max(0,(v-4/7)*7/3);
			const width = 0.79 + 1.12*sin(PI*head) - 0.74*head**6;
			const r = 13+(reach-13)*v**1.68;
			const h = 8+(height-8)*v;
			const tint = head>0 ? [1,0.44+0.43*head,0.035] : [0.94,0.38+0.54*v,0.19];
			return [r*sin(a)+width*sin(turn*u),h,r*cos(a)+width*cos(turn*u),tint];
		});
	}
}

export function makeFlower(scene,mats,{seed,open,name,blush = 0.85}) {
	const root = new BABYLON.TransformNode(name,scene);
	const rand = randomGenerator(seed);
	const petals = surface();
	const heart = surface();
	const sepals = surface();
	const bud = open < 0.2;
	const size = bud ? 0.83 : 0.92+0.16*rand();
	corolla(petals,rand,open,blush);
	if (!bud) centre(heart,rand);

	// Turn the green sepals up around a closed bud.
	for (let leaf=0; leaf<6; leaf++) {
		const angle = turn*leaf/6;
		const length = 63+rand()*28;
		sepals.sheet(10,16,(u,v) => {
			const side = 2*u-1;
			const bow = sin(PI*v);
			const h = bud ? length*v : 1+8*bow+6*v;
			const r = bud ? 9+30*sin(PI*h/109)+3*bow : 9+59*v;
			const a = angle+side*(bud ? 0.69 : 0.42)*pow(bow,0.57)+v*0.13;
			const light = 0.6+0.36*v+0.08*cos(4*PI*u);
			const tint = [0.56+0.33*v**4,0.85-0.51*v**4,0.55];
			return [r*sin(a),h,r*cos(a),tint.map($_ => $_*light)];
		});
	}
	sepals.sheet(16,4,(u,v) => {
		const radius = 5+6*v**4;
		return [radius*sin(turn*u),-23+31*v,radius*cos(turn*u),[0.6,0.8,0.59]];
	});
	root.scaling.setAll(size);
	root.position.y = bud ? 0.021 : 0.008;
	const parts = [
		petals.finish(scene,name+"Petal",mats.lilyFlower),
		sepals.finish(scene,name+"Calyx",mats.lilyPad),
	];
	if (!bud) parts.push(heart.finish(scene,name+"Heart",mats.lilyHeart));
	for (const mesh of parts) mesh.parent = root;
	return {root,parts};
}
