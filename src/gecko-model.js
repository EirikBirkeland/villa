import { poly } from "./mesh.js";
import { geckoSkin } from "./gecko-skin.js";
import { limbs } from "./gecko-feet.js";

const { sin, cos, PI } = Math;
const tau = 2 * PI;
const { VertexBuffer, TransformNode, Color3, Vector3, Matrix } = BABYLON;

// Distance from nose, half-width, centre height, vertical radius. The
// whole animal is worked in units of its straightened length.
const shape = [
	[0,0,0.061,0], [0.003,0.018,0.061,0.009], [0.012,0.033,0.063,0.016],
	[0.036,0.046,0.067,0.025], [0.072,0.061,0.069,0.035],
	[0.104,0.067,0.068,0.037], [0.133,0.063,0.064,0.035],
	[0.165,0.047,0.056,0.029], [0.19,0.044,0.050,0.028],
	[0.222,0.056,0.046,0.033], [0.259,0.055,0.044,0.035],
	[0.31,0.062,0.042,0.038], [0.352,0.06,0.041,0.037],
	[0.407,0.049,0.041,0.031], [0.451,0.054,0.038,0.029],
	[0.49,0.036,0.032,0.025], [0.535,0.029,0.029,0.024],
	[0.613,0.024,0.023,0.020], [0.70,0.019,0.020,0.017],
	[0.81,0.014,0.015,0.012], [0.91,0.009,0.011,0.008],
	[0.983,0.004,0.006,0.004], [1,0,0.004,0],
];

function profile(t) {
	let i = 1;
	while (i < shape.length-1 && shape[i][0] < t) i++;
	const a = shape[i-1], b = shape[i];
	const p = shape[Math.max(0,i-2)], q = shape[Math.min(shape.length-1,i+1)];
	const span = b[0]-a[0], f = (t-a[0])/span;
	return [1,2,3].map(j => {
		const start = (b[j]-p[j]) * span / (b[0]-p[0]);
		const end = (q[j]-a[j]) * span / (q[0]-a[0]);
		return a[j] + f * (f*(3-2*f)*(b[j]-a[j]) + (1-f)*((1-f)*start - f*end));
	});
}

function skinPoint(t,angle,pad=0) {
	const [width,y,height] = profile(t);
	const s = -cos(angle);
	const x = (width + pad) * sin(angle) * (1 + 0.1*s*s);
	const top = y + (height + pad) * s * (s<0 ? 0.89 : 1);
	return { x, y:top, z:0.382-t, u:angle/tau, v:1-t };
}

function torso(grid) {
	grid("skin",40,95,(u,v) => {
		// The little nose needs closer rings than the rest of the body.
		const t = 0.13*v + 0.87*v**1.66;
		const ridge = t > 0.53 ? 0.00068*sin(76*PI*t) * (1-t) : 0;
		return skinPoint(t,u*tau,ridge);
	});
}

const linear = hex => Color3.FromHexString("#"+hex).toLinearSpace();
const brown = linear("57362a"), black = linear("100d0b");
const ivory = linear("ffdbb0"), buff = linear("d5ac7d");

function face(grid,side) {
	// Slender cream upper jaw and a gently upswept crease from nose to ear.
	const mirror = angle => side > 0 ? angle : tau-angle;
	grid("detail",45,4,(u,v) => {
		const t = 0.0001 + 0.121*u;
		const a = 1.27 - 0.154*sin(PI*u) + 0.24*u**5;
		const p = skinPoint(t,mirror(a + (v-0.5)*0.215*(1-u**7)),0.0011);
		p.colour = v === 0.5 ? brown : ivory;
		return p;
	});
	for (const ear of [false,true]) {
		grid("detail",18,5,(u,v) => {
			const t = (ear ? 0.136 : 0.023) + (ear ? 0.0044 : 0.0034)*v*cos(tau*u);
			const a = (ear ? 1.60 : 2.21) + (ear ? 0.225 : 0.128)*v*sin(tau*u);
			const p = skinPoint(t,mirror(a),0.00075+0.0008*sin(v*PI));
			p.colour = v<0.65 ? brown : buff;
			return p;
		});
	}

	const centre = skinPoint(0.073,mirror(2.09),-0.0007);
	const across = side * 0.719, up = 0.381, forward = 0.581;
	function lens(x,y,z,colour) {
		return {
			x:centre.x+0.628*x-across*up*y+across*z,
			y:centre.y+0.925*y+up*z,
			z:centre.z-side*0.778*x-forward*up*y+forward*z,
			colour,
		};
	}
	// Brow and rim taper into the slope of the cheek.
	grid("detail",48,9,(u,v) => {
		const a = u*tau;
		const r = 0.021 + 0.014*v;
		const depth = 0.005 - 0.027*v*v + (0.005+0.002*sin(a))*sin(PI*v);
		return lens(r*cos(a),r*0.94*sin(a),depth,v<0.13 ? brown : v<0.6 ? ivory : buff);
	});
	const gold = linear("e6af61"), bronze = linear("996638");
	grid("iris",88,16,(u,v) => {
		const a = u*tau;
		const r = 0.0232*v;
		const striation = 0.54 + 0.25*sin(62*a+2*v) + 0.2*cos(37*a);
		const colour = v>0.91 ? brown : Color3.Lerp(bronze,gold,striation);
		return lens(r*cos(a),r*0.98*sin(a),0.015 - 0.010*v*v,colour);
	});
	// The dark vertical pupil broadens at night, with a scalloped margin.
	grid("iris",44,9,(u,v) => {
		const a = u*tau;
		const x = 0.0139*v*cos(a)*(1+0.052*cos(4*PI*sin(a))) - side*0.0024;
		const y = 0.0191*v*sin(a);
		return lens(x,y,0.0156-18*(x*x+y*y),black);
	});
	for (const [x0,y0,radius] of [[-0.006,0.009,0.0034],[0.001,0.011,0.00125]]) {
		grid("glint",16,3,(u,v) => {
			const x = x0-side*0.0024+radius*v*cos(tau*u), y = y0+radius*v*sin(tau*u);
			return lens(x,y,0.0162-18*(x*x+y*y),Color3.White());
		});
	}
}

// Subtle, soft contact beneath the animal. These small overlapping
// shadows follow the tail and hands even on the museum's unlit board.
function shade(grid,legs) {
	function spot(x,z,rx,rz,alpha,leg=null) {
		grid("shade",18,3,(u,v) => ({
			x:x+v*rx*cos(tau*u),y:0.00025,z:z-v*rz*sin(tau*u),
			alpha:alpha*(1-v)**1.45,weight:1,
		}),leg);
	}
	spot(0,0.276,0.106,0.142,0.78);
	spot(0,0.064,0.105,0.237,0.82);
	for (let i=0; i<10; i++) {
		const scale = 1-i/12;
		spot(0,-0.099-i*0.052,0.069*scale,0.09*scale+0.02,0.53);
	}
	for (const leg of legs) {
		spot(0.151*leg.side,leg.fore ? 0.209 : -0.125,0.063,0.047,0.54,leg);
		spot(0.098*leg.side,leg.fore ? 0.132 : -0.028,0.07,0.047,0.52,leg);
	}
}

function surfaces(scene,body,tag,skin) {
	const groups = new Map();
	function grid(key,columns,rows,plot,leg=null) {
		if (!groups.has(key)) groups.set(key,{ points:[], indices:[], uvs:[], colours:[] });
		const { points,indices,uvs,colours } = groups.get(key);
		for (let row=0; row<=rows; row++) {
			for (let column=0; column<=columns; column++) {
				const p = plot(column/columns,row/rows);
				const index = points.length;
				if (leg) p.leg = leg;
				// Keep a uniform layout for the points visited on every pose.
				points.push({ x: p.x, y: p.y, z: p.z, leg: p.leg ?? null, weight: p.weight ?? 0 });
				uvs.push(p.u ?? 0,p.v ?? 0);
				const c = p.colour || Color3.White();
				colours.push(c.r,c.g,c.b,p.alpha ?? 1);
				if (row && column) {
					const a = index-columns-2;
					indices.push(a,a+1,index-1,a+1,index,index-1);
				}
			}
		}
	}
	function make() {
		const parts = [];
		for (const [key,{points,indices,uvs,colours}] of groups) {
			const positions = new Float32Array(points.length*3);
			points.forEach((p,i) => positions.set([p.x,p.y,p.z],i*3));
			const mesh = poly(scene,"gecko"+tag+key,{ positions,indices,uvs,mat:skin[key],parent:body });
			mesh.setVerticesData(VertexBuffer.ColorKind,new Float32Array(colours));
			// One bound for the whole sweep. Rebuilding the eye's bounding box in
			// local coordinates during a nod can cull it before the parent moves.
			mesh.setBoundingInfo(new BABYLON.BoundingInfo(new Vector3(-0.44,-0.04,-0.68),new Vector3(0.44,0.24,0.425)));
			const normals = new Float32Array(mesh.getVerticesData(VertexBuffer.NormalKind));
			const initial = normals.slice();
			const contact = key === "shade";
			if (contact) {
				mesh.hasVertexAlpha = true;
				mesh.isPickable = false;
			}
			parts.push({ points,mesh,positions,normals,initial,contact });
		}
		return parts;
	}
	return { grid,make };
}

function tailCurve() {
	const bank = Array.from({length:102},()=>({}));
	return (time,gait,walk,tag) => {
		let x = 0, z = -0.118;
		for (let i=0; i<bank.length; i++) {
			const f = i/100;
			const curve = 0.9*sin(5.4*f + tag*0.75) + 0.21*sin(time*1.6-5*f) + 0.46*walk*sin(gait-4*f);
			const yaw = Math.min(1,f*3.7) * curve;
			const p = bank[i];
			p.x=x; p.z=z; p.s=sin(yaw); p.c=cos(yaw);
			x -= p.s*0.005;
			z -= p.c*0.005;
		}
		return bank;
	};
}

export function buildGeckoBody(scene,mats,{ long,tag=0,parent=null }) {
	const body = new TransformNode("gecko"+tag+"Body",scene);
	body.parent = parent;
	const model = new TransformNode("gecko"+tag+"Spine",scene);
	model.parent = body;
	model.scaling.setAll(long);
	const { grid,make } = surfaces(scene,model,tag,geckoSkin(scene));
	torso(grid);
	for (const side of [-1,1]) face(grid,side);
	const legs = limbs(grid);
	shade(grid,legs);
	const parts = make();
	const curve = tailCurve();
	const head = new TransformNode("gecko"+tag+"Head",scene);
	head.parent = model;
	head.position.set(0,0.053,0.201);
	const rotation = new Matrix();
	const scratch = new Vector3();
	function pose(time,walk,gait,breath,nod,look) {
		const air = sin(breath);
		const tail = curve(time,gait,walk,tag);
		head.rotation.y = 0.084*sin(time*1.32+tag) + 0.21*look + 0.09*walk*sin(gait);
		head.rotation.x = -nod*0.57 - 0.022*air;
		Matrix.RotationYawPitchRollToRef(head.rotation.y,head.rotation.x,0,rotation);
		for (const leg of legs) {
			const step = gait + (leg.fore === (leg.side>0) ? 0 : PI);
			leg.forward = 0.045 * sin(step)*walk;
			leg.lift = 0.021 * Math.max(0,cos(step))*walk;
			leg.out = leg.side*0.011 * walk * cos(step);
		}
		for (const { mesh,points,positions,normals,initial,contact } of parts) {
			for (let i=0,k=0;i<points.length;i++,k+=3) {
				const p = points[i];
				const t = 0.382-p.z;
				let x=p.x, y=p.y, z=p.z;
				if (p.leg) {
					x += p.leg.out*p.weight;
					y += p.leg.lift*p.weight;
					z += p.leg.forward*p.weight;
				} else if (t<0.216) {
					const w = Math.min(1,(0.216-t)/0.069);
					Vector3.TransformNormalFromFloatsToRef(x,y-0.053,z-0.201,rotation,scratch);
					x += w*(scratch.x-x);
					y += w*(scratch.y-y+0.053);
					z += w*(scratch.z-z+0.201);
					Vector3.TransformNormalFromFloatsToRef(initial[k],initial[k+1],initial[k+2],rotation,scratch);
					normals[k]=scratch.x; normals[k+1]=scratch.y; normals[k+2]=scratch.z;
				} else if (t>=0.5) {
					const f = (t-0.5)*200, j = Math.floor(f);
					const a=tail[j], b=tail[j+1];
					x = a.x + (b.x-a.x)*(f-j) + a.c*p.x;
					z = a.z + (b.z-a.z)*(f-j) - a.s*p.x;
					normals[k] = initial[k]*a.c + initial[k+2]*a.s;
					normals[k+2] = initial[k+2]*a.c - initial[k]*a.s;
				} else {
					const trunk = sin(PI*(t-0.216)/0.284);
					x += trunk*(0.012*walk*sin(gait)+air*0.021*x);
					y += trunk*air*0.0015;
				}
				positions[k]=x; positions[k+1]=contact ? 0.00025 : y; positions[k+2]=z;
			}
			mesh.updateVerticesData(VertexBuffer.PositionKind,positions);
			if (!contact) mesh.updateVerticesData(VertexBuffer.NormalKind,normals);
		}
	}
	let clock = 0;
	function animate(dt) {
		clock += dt;
		pose(clock,0,0,clock*2.35,0,0.35*sin(clock*1.25));
	}
	animate(0);
	return { body,head,long,wide:long*0.4,thick:long*0.118,pose,animate };
}
