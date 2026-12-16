// A miniature forest floor and three raised specimen plates.
import { makeButterfly } from "./creatures.js";
import { cylinder, sphere, plane, poly } from "./mesh.js";
import { randomGenerator } from "./noise.js";
import { texture } from "./textures.js";
const { Vector3, Quaternion, Color3, VertexBuffer } = BABYLON;
const { PI,sin,cos } = Math;

function twig(scene,mat,a,b,radius,end) {
	const start = new Vector3(...a), finish = new Vector3(...b);
	const axis = finish.subtract(start);
	const centre = Vector3.Center(start,finish);
	const stick = cylinder(scene,"museumTwig",{
		px:centre.x,py:centre.y,pz:centre.z,height:axis.length(),
		diameter:radius*2,diameterTop:end*2,tessellation:9,mat,
	});
	stick.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(),axis.normalize(),new Quaternion());
}

// Fine decomposed leaf mould. A little lighter in the clearing, where
// the chestnut wing cases and the fine black legs need to read clearly.
function substrate(kit,x,deckY,z) {
	const canvas = document.createElement("canvas");
	canvas.width = 768;
	canvas.height = 1152;
	const g = canvas.getContext("2d");
	const rand = randomGenerator(57);
	const base = g.createRadialGradient(456,576,64,456,576,580);
	base.addColorStop(0,"#ba976e");
	base.addColorStop(0.6,"#966943");
	base.addColorStop(1,"#593d2d");
	g.fillStyle = base;
	g.fillRect(0,0,768,1152);
	const grains = ["#ffdd9b65","#351f1a62","#fff5d47a","#563b2370","#61331646"];
	for (let i=0;i<94000;i++) {
		const u = 768*rand(), v = 1152*rand();
		const r = 0.7+8*rand()**10;
		g.fillStyle = grains[i%5];
		g.beginPath();
		g.ellipse(u,v,r,r*0.51,rand()*PI,0,2*PI);
		g.fill();
	}
	const pixels = g.getImageData(0,0,768,1152);
	for (let k=0;k<pixels.data.length;k+=4) {
		const change = 49*rand()-24;
		for (let channel=0;channel<3;channel++) pixels.data[k+channel] += change;
	}
	g.putImageData(pixels,0,0);
	const mat = kit.surface("LeafMould","ffffff",0.94);
	mat.albedoTexture = texture(kit.scene,canvas,{ name:"humus",clamp:true });
	const bed = plane(kit.scene,"museumHumus",{
		width:0.967,height:1.486,px:x+0.012,py:deckY+0.0006,pz:z,rx:PI/2,mat,
	});
	bed.setVerticesData(VertexBuffer.UVKind,[0,0,1,0,1,1,0,1]);
}

export function roachHabitat(kit,mats,x,deckY,z) {
	const { scene,shadow,F,surface } = kit;
	substrate(kit,x,deckY,z);
	const rand = randomGenerator(3133);
	const bark = surface("Cork","8d6244",0.91);
	bark.albedoTexture = mats.pondStone.albedoTexture;
	bark.bumpTexture = mats.pondStone.bumpTexture;
	bark.patternMetres = 0.16;
	const leaf = surface("Undergrowth","ffffff",0.86);
	leaf.backFaceCulling = false;
	leaf.twoSidedLighting = true;
	leaf.bumpTexture = mats.soil.bumpTexture;
	const positions = [], indices = [], colors = [], uvs = [];
	const palette = ["9d602f","6f4124","ddb35f","977431","be6d32","6f7b36","3a734c","7b983e"].map(hex=>Color3.FromHexString("#"+hex).toLinearSpace());
	// A raised midrib with an asymmetric blade and a curled tip.
	function blade(ox,oy,oz,angle,length,rise,width,tone) {
		const paint = palette[tone], wave = 2*PI*rand();
		for (let i=0; i<=10; i++) {
			const t = i/10;
			const u = length*t;
			const v = width*sin(t*PI)**0.72;
			for (const edge of [-1,-0.08,0,0.08,1]) {
				const w = edge*v*(0.85+0.2*rand());
				const y = rise*t + length*0.11*sin(PI*t) + Math.abs(w)*(0.23+0.24*sin(wave+t*6));
				const light = (0.64+t*0.43)*(edge===0 ? 1.65 : 1 + edge*0.15);
				const k = positions.length/3;
				positions.push(ox+u*cos(angle)-w*sin(angle),oy+y,oz+u*sin(angle)+w*cos(angle));
				uvs.push(2*w,2*u);
				colors.push(paint.r*light,paint.g*light,paint.b*light,1);
				if (i && edge!==-1) indices.push(k-6,k-5,k-1,k-5,k,k-1);
			}
		}
	}
	function branch(a,b,r,s) {
		twig(scene,bark,[x+a[0],deckY+a[1],z+a[2]],[x+b[0],deckY+b[1],z+b[2]],r,s);
	}
	const root = [-0.36,0.036,0.5], bend = [-0.35,0.115,0.07], fork = [-0.33,0.23,-0.19];
	branch(root,bend,0.089,0.065);
	branch(bend,fork,0.071,0.058);
	branch(fork,[-0.34,0.46,-0.49],0.052,0.016);
	branch(fork,[-0.23,0.35,-0.17],0.034,0.006);
	branch(bend,[-0.32,0.34,0.19],0.04,0.022);
	branch([-0.32,0.34,0.19],[-0.36,0.43,0.41],0.022,0.005);
	branch([-0.32,0.34,0.19],[-0.27,0.45,0.18],0.019,0.003);
	for (const side of [-1,1]) {
		branch([0.3,0.018,0.63*side],[-0.12,0.048,0.555*side],0.012,0.027);
		shadow(x-0.32,deckY-F+0.001,z+side*0.28,0.39,0.73,0.74);
		shadow(x+0.05,deckY-F+0.001,z+side*0.57,0.84,0.29,0.68);
	}
	for (let i=0; i<134; i++) {
		const atBack = i<58;
		const ox = atBack ? -0.35+0.13*rand() : -0.25+0.61*rand();
		const oz = atBack ? (rand()-0.5)*1.08 : (i%2 ? 1 : -1)*(0.54+0.091*rand());
		const angle = atBack ? (rand()-0.5)*PI : (rand()-0.5)*0.92+(ox>0.21 ? PI : 0);
		blade(ox,0.002+0.012*rand(),oz,angle,0.072+0.098*rand(),0.02*rand(),0.019+0.026*rand(),Math.floor(rand()*6));
	}
	for (const [ox,oz] of [[-0.3,-0.56],[-0.32,0.53],[-0.36,-0.07],[-0.4,0.27],[0.25,-0.63]]) {
		const h = ox>0 ? 0.18 : 0.39 + rand()*0.16;
		for (let i=0; i<16; i++) {
			const angle = rand()*PI-PI/2;
			blade(ox,0,oz,angle,0.039+0.078*rand(),h*(0.17+0.83*rand()),0.017+rand()*0.019,5+i%3);
		}
		for (let i=0; i<73; i++) {
			const angle = rand()*PI*2;
			const shift = 0.064*rand();
			blade(ox+shift*cos(angle),0.002,oz+shift*sin(angle),angle,0.026,0.018+0.035*rand(),0.009,5+i%3);
		}
	}
	// Young ferns overhang the fork. Pairs of pinnae get shorter at the tip.
	for (const side of [-1,1]) {
		const start = [-0.34,0.025,0.52*side];
		for (let j=0; j<3; j++) {
			const height = 0.395+0.125*rand(), span = 0.14 + 0.12*rand();
			let previous = start;
			for (let i=1; i<=13; i++) {
				const t = i/13;
				const end = [start[0]+t*t*0.05,height*sin(t*1.96),start[2]-side*t*t*span];
				branch(previous,end,0.003,0.0025);
				previous = end;
				if (i<=3) continue;
				for (const s of [-1,1]) {
					const size = 0.021+0.084*sin((t-0.1)*PI);
					blade(...end,s*1.22+j*0.49,size,0.044-0.068*t,0.013,5+j);
				}
			}
			start[2] -= 0.083*side;
		}
	}

	// Little shelves of bracket fungus on bark and ragged moss on its top.
	const cap = surface("Fungus","b1764e",0.83);
	const lip = surface("FungusRim","f8d594",0.89);
	for (let i=0;i<9;i++) {
		const t = 0.08+rand()*0.82;
		const radius = 0.042+0.061*rand();
		const py = deckY+0.112+0.196*t;
		for (const [mat,offset,h] of [[lip,0,0.013],[cap,0.0045,0.014]]) {
			sphere(scene,"museumPolypore",{
				px:x-0.299,py:py+offset,pz:z+0.07-0.38*t,
				diameterX:radius,diameterY:h,diameterZ:radius*1.1,segments:8,mat,
			});
		}
	}
	for (let i=0;i<195;i++) {
		const t = rand();
		const ox = -0.328+0.036*rand(), oy = 0.109+0.052*t;
		blade(ox,oy,0.49-0.405*t,rand()*PI*2,0.026,0.018+rand()*0.017,0.009,5+i%3);
	}
	// The front lip has only low, scattered dry leaf fragments.
	for (let i=0; i<27; i++) {
		const ox = 0.297+0.158*rand();
		blade(ox,0.001,(0.435+0.194*rand())*(i%2?1:-1),PI+(rand()-0.5)*3.2,0.025+0.045*rand(),0.005*rand(),0.013,i%5);
	}
	const mesh = poly(scene,"museumLeafLitter",{ positions,indices,uvs,mat:leaf,updatable:false });
	mesh.setVerticesData(VertexBuffer.ColorKind,new Float32Array(colors));
	mesh.position.set(x,deckY,z);
}

function paper(seed) {
	const canvas = document.createElement("canvas");
	canvas.width = 768;
	canvas.height = 1100;
	const g = canvas.getContext("2d");
	const rand = randomGenerator(seed);
	g.fillStyle = "#edd8ad";
	g.fillRect(0,0,768,1100);
	for (let i=0;i<56000;i++) {
		g.fillStyle = rand()>0.5 ? "#fff7e634" : "#64442514";
		g.fillRect(768*rand(),1100*rand(),rand()*4,1.2);
	}
	g.strokeStyle = "#8f713f";
	for (const inset of [25,36]) {
		g.lineWidth = inset===25 ? 4 : 1;
		g.strokeRect(inset,inset,768-2*inset,1100-2*inset);
	}
	// Copperplate fern sprigs in diagonally opposite corners.
	g.strokeStyle = "#566245";
	g.lineWidth = 1.35;
	for (let corner=0;corner<2;corner++) {
		g.save();
		if (corner) { g.translate(768,1100); g.rotate(PI); }
		g.translate(42,1058);
		for (const axis of [-1.18,-0.73,-0.31]) {
			g.save();
			g.rotate(axis);
			g.beginPath();
			g.moveTo(0,0);
			g.quadraticCurveTo(125,28,266,0);
			g.stroke();
			for (let j=2;j<21;j++) for (const side of [-1,1]) {
				const a = j/21;
				const w = 22+35*sin(a*PI);
				g.save();
				g.translate(266*a,56*a*(1-a));
				g.rotate(side*0.91);
				g.beginPath();
				g.moveTo(0,0);
				g.quadraticCurveTo(0.51*w,-12,w,0);
				g.quadraticCurveTo(0.34*w,9,0,0);
				g.fillStyle = "#6e854935";
				g.fill();
				g.stroke();
				g.beginPath();
				g.moveTo(0,0); g.lineTo(w,0); g.stroke();
				g.restore();
			}
			g.restore();
		}
		g.restore();
	}
	g.strokeStyle = "#9168348a";
	g.lineWidth = 1.6;
	for (const radius of [310,315]) {
		g.beginPath(); g.arc(384,550,radius,0,PI*2); g.stroke();
	}
	g.fillStyle = "#74512e";
	for (let i=0;i<80;i++) {
		const a = i*PI/40;
		g.fillRect(382+300*cos(a),548+300*sin(a),i%10===0 ? 6 : 2,2);
	}
	return canvas;
}

function wing(kit,colour,tint,tip) {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 512;
	const g = canvas.getContext("2d");
	const ink = "#201a1d";
	const fore = "M 14 220 Q 195 30 474 18 C 530 63 425 229 365 254 Q 236 286 14 239 Z";
	const hind = "M 12 226 Q 159 176 364 227 C 397 309 311 398 243 407 Q 185 478 154 430 Q 47 424 15 286 Z";
	const field = g.createRadialGradient(12,235,10,12,235,443);
	field.addColorStop(0,ink);
	field.addColorStop(0.31,tint);
	field.addColorStop(0.7,colour);
	field.addColorStop(1,ink);
	for (const [shape,centres] of [[hind,[[128,426],[183,445],[237,407],[280,380],[326,340],[352,290]]],[fore,[[259,73],[355,43],[464,35],[458,110],[422,176],[371,217],[323,254]]]]) {
		const path = new Path2D(shape);
		g.save();
		g.clip(path);
		g.fillStyle = field;
		g.fill(path);
		g.strokeStyle = ink;
		g.lineWidth = 51;
		g.stroke(path);
		for (const [x,y] of centres) {
			g.lineWidth = 5;
			g.beginPath();
			g.moveTo(8,229);
			g.quadraticCurveTo(x*0.62,y*0.64+86,x,y);
			g.stroke();
			g.fillStyle = ink;
			g.beginPath(); g.arc(x,y,22,0,2*PI); g.fill();
			g.fillStyle = tip;
			g.beginPath(); g.arc(x*0.94,231+(y-231)*0.94,7,0,2*PI); g.fill();
		}
		g.restore();
	}
	const mat = kit.surface("Specimen","ffffff",0.58);
	mat.albedoTexture = texture(kit.scene,canvas,{ name:"butterfly scales",clamp:true });
	mat.albedoTexture.hasAlpha = true;
	mat.useAlphaFromAlbedoTexture = true;
	mat.transparencyMode = BABYLON.PBRMaterial.PBRMATERIAL_ALPHATEST;
	mat.backFaceCulling = false;
	mat.twoSidedLighting = true;
	return mat;
}

export function butterflies(kit,mats,mount) {
	const {scene,F,teak,slab,gold} = kit;
	const frame = mount(-1,-1.1,1.88,0.92,teak);
	const kinds = [
		["#fd9d21","#cb4815","#ffeeca"],
		["#fff2b2","#d6bf83","#ed5918"],
		["#529de4","#084cb6","#e2faff"],
	];
	kinds.forEach(([colour,tint,tip],i) => {
		const z = -1.1+0.607*(i-1), y = F+1.54, x = frame.face+0.042;
		const stock = kit.surface("Paper"+i,"ffffff",0.88);
		stock.albedoTexture = texture(scene,paper(382+i),{ name:"pressed paper",clamp:true });
		slab(gold,frame.face+0.004,1.54,z,0.006,0.834,0.582);
		const card = plane(scene,"museumSpecimenPrint",{
			px:frame.face+0.009,py:y,pz:z,width:0.57,height:0.823,ry:-PI/2,mat:stock,
		});
		card.setVerticesData(VertexBuffer.UVKind,[0,0,1,0,1,1,0,1]);
		const plate = wing(kit,colour,tint,tip);
		const fly = makeButterfly(scene,{...mats,plate},{
			x,y,z,eastWest:0,northSouth:0,colour:"plate",flap:4,size:i===1 ? 3.37 : 3.64,seed:3+2*i,yaw:0,
		});
		fly.root.rotationQuaternion = Quaternion.RotationQuaternionFromAxis(Vector3.Forward(),Vector3.Right(),Vector3.Up());
		fly.root.scaling.set(1,0.53,1.54);
		for (const item of fly.wings) item.mesh.rotation.z = item.side*0.147;
		for (const part of fly.root.getChildMeshes()) {
			if (part.name.includes("Wing")) continue;
			part.scaling.x = 0.53;
			part.scaling.z = 0.97;
		}
		for (const side of [-1,1]) {
			twig(scene,kit.black,[x,y+0.09,z],[x+0.008,y+0.148,z+side*0.043],0.0019,0.001);
			sphere(scene,"museumClub",{ px:x+0.008,py:y+0.148,pz:z+side*0.043,diameter:0.006,segments:6,mat:kit.black });
		}
		sphere(scene,"museumPin",{ px:x+0.013,py:y,pz:z,diameter:0.006,segments:6,mat:gold });
	});
	frame.label("Butterflies","Look for all three above the pool.");
}
