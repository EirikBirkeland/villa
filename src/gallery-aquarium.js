import { box, cylinder, plane, poly } from "./mesh.js";
import { texture } from "./textures.js";
import { randomGenerator } from "./noise.js";
import { habitat } from "./gallery-reef.js";

const { Color3, PBRMaterial, VertexBuffer } = BABYLON;
const paints = new WeakMap();

function finishes(scene, mats) {
	if (paints.has(scene)) return paints.get(scene);
	function finish(name, hex, roughness = 0.5, metal = 0) {
		const mat = new PBRMaterial("museumTank" + name, scene);
		mat.albedoColor = Color3.FromHexString("#" + hex).toLinearSpace();
		mat.roughness = roughness;
		mat.metallic = metal;
		mat.environmentIntensity = 0.19;
		mat.specularIntensity = 0.36;
		mat.maxSimultaneousLights = 12;
		return mat;
	}
	const brass = finish("Bronze","9d7340",0.32,0.53);
	const enamel = finish("Peacock","0e3031",0.34,0.19);
	const dark = finish("Foot","172327",0.46);
	const reefMat = finish("Coral","8d9c9a",0.83);
	reefMat.backFaceCulling = false;
	reefMat.twoSidedLighting = true;
	reefMat.bumpTexture = mats.pondStone.bumpTexture;
	reefMat.emissiveColor.set(0.016,0.042,0.053);
	const poolShade = finish("Shade","010606",1);
	poolShade.alpha = 0.86;
	poolShade.specularIntensity = 0;
	const bead = finish("Air","cffdff",0.13);
	bead.alpha = 0.63;
	bead.emissiveColor.set(0.26,0.67,0.76);

	function water(reef) {
		const glass = finish("Window","234b56",0.19);
		glass.specularIntensity = 0.12;
		glass.alpha = reef ? 0.135 : 0.085;
		glass.emissiveColor.set(0.005,0.08,0.12);
		const depth = finish("Depth","071820",0.81);
		depth.alpha = reef ? 0.985 : 0.92;
		depth.emissiveColor.set(0.54,0.67,0.84);
		if (typeof document !== "undefined") {
			const canvas = document.createElement("canvas");
			canvas.width = 1024;
			canvas.height = 512;
			const g = canvas.getContext("2d");
			const fade = g.createLinearGradient(0,0,0,512);
			fade.addColorStop(0,reef ? "#45d3e0" : "#85bf9c");
			fade.addColorStop(0.22,reef ? "#1189ae" : "#276e64");
			fade.addColorStop(1,reef ? "#042943" : "#0b302e");
			g.fillStyle = fade;
			g.fillRect(0,0,1024,512);
			const rand = randomGenerator(431);
			for (let i = 0; i < 76; i++) {
				const x = 1180*rand(), width = 6+110*rand();
				const beam = g.createLinearGradient(x,0,x-130,450);
				beam.addColorStop(0,"rgba(160,255,255,"+(0.07*rand())+")");
				beam.addColorStop(1,"rgba(70,220,239,0)");
				g.fillStyle = beam;
				g.beginPath();
				g.moveTo(x,0);
				g.lineTo(x+width,0);
				g.lineTo(x+0.4*width-130,450);
				g.lineTo(x-155,450);
				g.fill();
			}
			depth.emissiveTexture = texture(scene,canvas,{ name:"Aquarium light", clamp:true });
		}
		const surface = finish("Surface",reef ? "319fc2" : "469c89",0.26);
		surface.alpha = 0.18;
		surface.specularIntensity = 0.09;
		surface.emissiveColor.set(0.03,0.24,0.30);
		surface.bumpTexture = mats.pondWater.bumpTexture;
		const glow = finish("Seal","163136",0.28);
		glow.emissiveColor.set(0.36,reef ? 1.21 : 0.83,reef ? 1.54 : 0.77);
		return { glass, surface, depth, glow };
	}
	const set = { brass, enamel, dark, reefMat, poolShade, bead, reef:water(true), pond:water(false) };
	paints.set(scene,set);
	return set;
}

// The opposite pane supplies the colour of the water column. Facing the
// rear panes inward leaves all four viewing windows equally clear.
function windows(scene,plan,water,name,list) {
	const { x0,x1,z0,z1,floorY,waterY,cx,cz } = plan;
	for (const rear of [true,false]) {
		const positions = [], indices = [], uvs = [];
		const corners = [[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
		corners.forEach(([x,z],i) => {
			const [a,b] = corners[(i+1)%4];
			const p = positions.length/3;
			positions.push(x,floorY,z, a,floorY,b, x,waterY,z, a,waterY,b);
			uvs.push(0,0,1,0,0,1,1,1);
			if (rear) indices.push(p,p+2,p+1,p+1,p+2,p+3);
			else indices.push(p,p+1,p+2,p+1,p+3,p+2);
		});
		const mesh = poly(scene,name+(rear ? "Water" : "Glass"),{
			positions, indices, uvs, mat:rear ? water.depth : water.glass, updatable:false,
		});
		mesh.alphaIndex = rear ? -5 : 2;
		list.push(mesh);
	}
	const sheet = plane(scene,name+"Surface",{
		width:x1-x0, height:z1-z0, px:cx,py:waterY,pz:cz,rx:Math.PI/2,mat:water.surface,tile:0.62,
	});
	sheet.alphaIndex = 1;
	list.push(sheet);
}

function shadow(scene,mats,plan,list) {
	const positions = [0,0,0], indices = [], colors = [1,1,1,0.96];
	for (let i = 0; i < 40; i++) {
		const a = i*Math.PI/20;
		positions.push(0.31*Math.sin(a),0,0.71*Math.cos(a));
		colors.push(1,1,1,0);
		indices.push(0,1+(i+1)%40,i+1);
	}
	const shade = poly(scene,"museumReefShade",{ positions, indices, mat:mats.museShadow, updatable:false });
	shade.setVerticesData(VertexBuffer.ColorKind,new Float32Array(colors));
	shade.hasVertexAlpha = true;
	shade.isPickable = false;
	shade.alphaIndex = -2;
	shade.position.set(plan.cx,plan.floorY+0.006,plan.cz);
	list.push(shade);
	return shark => {
		shade.position.set(shark.x,plan.floorY+0.006,shark.z);
		shade.rotation.y = shark.yaw;
	};
}

// A single stream of tiny moving beads behind each island. Build their
// latitude rings once, then lift them together in a single vertex buffer.
function aeration(scene,plan,reef,mat,list) {
	const random = randomGenerator(Math.round(1023*plan.cx));
	const beads = [], positions = [], indices = [];
	const depth = plan.waterY - plan.floorY;
	const count = reef ? 76 : 21;
	for (let i = 0; i < count; i++) {
		const side = i % 2 === 0 ? 1 : -1;
		const x = reef ? side*1.69 : 0.6;
		const z = reef ? (side === 1 ? -1.29 : 1.12) : -0.26;
		const r = (0.003 + random()**2 * 0.009) * (reef ? 1 : 0.67);
		beads.push({ x,z,r, phase:random(), speed:0.13 + r * 13 });
		for (let j = 0; j <= 4; j++) {
			const latitude = Math.PI * (j/4 - 0.5);
			for (let k = 0; k <= 7; k++) {
				const angle = Math.PI*2*k/7;
				positions.push(r*Math.cos(latitude)*Math.cos(angle), r*Math.sin(latitude), r*Math.cos(latitude)*Math.sin(angle));
				const a = positions.length/3 - 10;
				if (j && k) indices.push(a,a+1,a+8,a+1,a+9,a+8);
			}
		}
	}
	const mesh = poly(scene,"museumAeration",{ positions,indices,mat });
	const moving = new Float32Array(positions.length);
	mesh.position.set(plan.cx,plan.floorY,plan.cz);
	mesh.alphaIndex = 0;
	list.push(mesh);
	function drift(time) {
		let k = 0;
		for (const {x,z,r,phase,speed} of beads) {
			const progress = (phase + time*speed/depth)%1;
			const a = 68*phase + 10*progress;
			const xx = x + 0.04*Math.cos(a) + 0.063*progress*Math.sin(a*0.43);
			const zz = z + 0.042*Math.sin(a);
			const y = progress*(depth-2*r);
			for (let i = 0; i < 40; i++) {
				moving[k] = positions[k] + xx;
				moving[k+1] = positions[k+1] + y;
				moving[k+2] = positions[k+2] + zz;
				k += 3;
			}
		}
		mesh.updateVerticesData(VertexBuffer.PositionKind,moving);
	}
	drift(0);
	mesh.setBoundingInfo(new BABYLON.BoundingInfo(new BABYLON.Vector3(-2,0,-1.6),new BABYLON.Vector3(2,depth,1.6)));
	return drift;
}

function bedShade(scene,plan,reef,mat,list) {
	const positions = [], indices = [], colors = [];
	function fade(x,z,rx,rz) {
		const first = positions.length/3;
		positions.push(x,0,z);
		colors.push(1,1,1,1);
		for (let i = 0; i < 24; i++) {
			const angle = i*Math.PI/12;
			const dx = Math.max(0.01+plan.x0-plan.cx,Math.min(plan.x1-plan.cx-0.01,x+rx*Math.cos(angle)));
			const dz = Math.max(0.01+plan.z0-plan.cz,Math.min(plan.z1-plan.cz-0.01,z+rz*Math.sin(angle)));
			positions.push(dx,0,dz);
			colors.push(1,1,1,0);
			indices.push(first,first+i+1,first+1+(i+1)%24);
		}
	}
	for (const side of [-1,1]) {
		if (reef) {
			for (const end of [-1,1]) {
				fade(side*1.83,end*1.12,0.95,0.64);
				fade(side*1.96,end*0.74,0.68,1.02);
			}
		} else fade(side*0.63,-0.18,0.52,0.44);
	}
	const mesh = poly(scene,"museumBedShade",{ positions,indices,mat,updatable:false });
	mesh.setVerticesData(VertexBuffer.ColorKind,new Float32Array(colors));
	mesh.hasVertexAlpha = true;
	mesh.alphaIndex = -2;
	mesh.position.set(plan.cx,plan.floorY+0.005,plan.cz);
	list.push(mesh);
}

export function galleryTank(scene,mats,F,block,options) {
	const { x0,x1,z0,z1,base,waterBottom=0.08,reef=false } = options;
	const n = "museumTank" + Math.round(x0*10) + Math.round(z0*10);
	const wide = x1-x0, deep = z1-z0;
	const cx = (x0+x1)/2, cz = (z0+z1)/2;
	const level = reef ? 1.48 : 1.07;
	const plan = { x0,x1,z0,z1,cx,cz,floorY:F+base+waterBottom,waterY:F+level };
	const list = [];
	const m = finishes(scene,mats);
	const water = reef ? m.reef : m.pond;
	function slab(name,mat,pad,low,high) {
		list.push(box(scene,n+name,{
			x:wide+2*pad,y:high-low,z:deep+2*pad,px:cx,py:F+(low+high)/2,pz:cz,mat,tile:0.72,
		}));
	}
	function rail(name,mat,reach,thick,low,high) {
		for (const side of [-1,1]) {
			const inset = reach - thick/2;
			const py = F + (low+high)/2;
			list.push(box(scene,n+name,{ x:wide+2*reach,y:high-low,z:thick,px:cx,py,pz:cz+side*(deep/2+inset),mat }));
			list.push(box(scene,n+name,{ x:thick,y:high-low,z:deep+2*(reach-thick),px:cx+side*(wide/2+inset),py,pz:cz,mat }));
		}
	}
	slab("Foot",m.dark,-0.03,0,0.066);
	slab("Toe",m.brass,0.015,0.066,0.08);
	slab("Base",reef ? mats.musePlinth : mats.musePanel,0.039,0.08,base-0.044);
	slab("Inset",m.dark,0.026,base-0.044,base-0.02);
	slab("Skirt",m.brass,0.063,base-0.02,base);
	slab("Floor",reef ? mats.reefBed : mats.streamEarth,0,base,base+waterBottom);
	const bed = base+waterBottom;
	rail("Sill",m.enamel,0.053,0.058,base,bed+0.014);
	rail("Fillet",m.brass,0.055,0.06,bed+0.014,bed+0.026);
	rail("Seal",water.glow,0.003,0.015,level-0.009,level);
	rail("Rim",m.enamel,0.028,0.065,level,level+0.033);
	rail("Cap",m.brass,0.038,0.081,level+0.033,level+0.053);
	rail("Crown",m.dark,0.024,0.056,level+0.053,level+0.064);
	for (const px of [x0,x1]) for (const pz of [z0,z1]) {
		list.push(cylinder(scene,n+"Edge",{
			px,py:F+(level+bed)/2,pz,height:level-bed,diameter:0.041,mat:m.brass,
		}));
	}
	windows(scene,plan,water,n,list);
	const ripples = plane(scene,n+"Light",{
		width:wide-0.02,height:deep-0.02,px:cx,py:plan.floorY+0.003,pz:cz,
		mat:mats.caustics,rx:Math.PI/2,tile:reef ? 1.05 : 0.64,
	});
	ripples.visibility = reef ? 0.39 : 0.23;
	ripples.alphaIndex = -3;
	list.push(ripples, habitat(scene,plan,reef,m.reefMat));
	bedShade(scene,plan,reef,m.poolShade,list);
	const drift = aeration(scene,plan,reef,m.bead,list);
	const follow = reef && shadow(scene,mats,plan,list);
	block(x0-0.07,x1+0.07,z0-0.07,z1+0.07);
	return {
		plan,list,
		animate(time,dt,shark) {
			drift(time);
			if (follow && shark) follow(shark);
		},
	};
}
