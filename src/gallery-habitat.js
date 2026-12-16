// Small stream-bank habitats for the climbing and basking animals.
import { sphere, crumple, poly, cylinder } from "./mesh.js";
import { randomGenerator } from "./noise.js";

export function undergrowth(kit,mats) {
	const { scene, F, shadow, surface } = kit;
	const tau = Math.PI*2;
	const leaves = ["445b21","7b9036","1c5840","347346","9eab52"].map((colour,i) => {
		const mat = surface("Blade"+i,colour,0.59);
		mat.albedoTexture = mats.bananaLeaf.albedoTexture;
		mat.albedoColor.scaleInPlace(2.4);
		mat.backFaceCulling = false;
		mat.twoSidedLighting = true;
		return mat;
	});
	const rock = surface("Sandstone","cdc6bc");
	rock.albedoTexture = mats.pondStone.albedoTexture;
	rock.bumpTexture = mats.pondStone.bumpTexture;
	rock.albedoColor.set(0.14,0.161,0.155);
	rock.specularIntensity = 0.18;
	rock.roughness = 0.76;
	const amber = surface("Ginger","c95323");
	const moss = surface("Moss","405820",0.87);
	const water = surface("Pool","122f2c",0.25);
	water.bumpTexture = mats.pondWater.bumpTexture;
	water.specularIntensity = 0.19;
	water.emissiveColor.set(0.002,0.013,0.011);
	const fernStem = surface("Stem","676526");
	const tint = (value) => [value*0.91,value,value*0.8,1];

	function clump(rand,x,y,z,size,lean,flower = false) {
		const count = 9 + Math.floor(rand()*6);
		for (let i=0;i<count;i++) {
			const az = i*2.4 + x;
			const rise = size*(0.47+0.54*rand())*(1.25-i/count*0.76);
			const spread = size*(0.11+i/count*0.36);
			const width = size*(0.039+rand()*0.059);
			const positions=[],indices=[],uvs=[],colours=[];
			for(let j=0;j<=12;j++) {
				const t = j/12;
				const w = width*Math.sin(Math.PI*t)**0.73;
				const r = spread*(0.22*t+0.78*t*t);
				const h = rise*(1.72*t-0.75*t*t) - 0.33*spread*t**5;
				const turn = az+0.23*t;
				const base = positions.length/3;
				for (const side of [-1,-0.065,0,0.065,1]) {
					const crease = (Math.abs(side)*0.27 + side*Math.sin(az+t*1.6)*0.42)*w;
					positions.push(x+lean*t+r*Math.sin(turn)+side*w*Math.cos(turn),
						y+h+crease,z+r*Math.cos(turn)-side*w*Math.sin(turn));
					colours.push(...tint((0.23+0.78*t**0.48)*(side===0?1.72:side>0?0.86:1.1)));
					uvs.push((side+1)/2,t);
				}
				if (j>0) for(let k=0;k<4;k++) {
					const b=base+k;
					indices.push(b-5,b,b+1,b+1,b-4,b-5);
				}
			}
			const mat = leaves[Math.floor(rand()*leaves.length)];
			const blade = poly(scene,"museumSedge",{positions,indices,uvs,mat,updatable:false});
			blade.setVerticesData(BABYLON.VertexBuffer.ColorKind,colours);
		}
		if (!flower) return;
		cylinder(scene,"museumStem",{diameter:0.005,height:size,px:x,py:y+0.5*size,pz:z,mat:fernStem});
		for (let i=0;i<14;i++) {
			const az = i*2.4;
			const r = 0.018*(1-i/16);
			const bract = sphere(scene,"museumGinger",{diameterX:0.019,diameterY:0.051,diameterZ:0.015,
				px:x+r*Math.sin(az),py:y+size-0.081+i*0.006,pz:z+r*Math.cos(az),segments:7,mat:amber});
			bract.rotation.set(0.32+0.29*(1-i/14),az,0);
		}
	}

	function bank(x,deck,z,kind) {
		const rand = randomGenerator(kind==="frog" ? 34 : 97);
		const side = x<17 ? 1 : -1;
		const height = deck-F;
		const pool = sphere(scene,"museumShallows",{mat:water,segments:30,diameterX:0.86,diameterZ:1.18,diameterY:0.024,px:x,py:deck+0.003,pz:z});
		pool.isPickable = false;
		for(let i=0;i<94;i++) {
			const a=i*2.4;
			const u = (0.375+0.07*rand())*Math.sin(a);
			const v = (0.575+0.095*rand())*Math.cos(a);
			const r=0.034+0.107*rand();
			const mat=i%6===0 ? moss : i%5===0 ? mats.lawnStone : rock;
			const pebble=sphere(scene,"museumShingle",{mat,px:x+u,py:deck+r*0.16,pz:z+v,segments:6,
				diameterX:r*1.03,diameterY:r*0.66,diameterZ:r*1.2,tile:0.24});
			crumple(pebble,{at:0.14,seed:47+i,lobes:5});
		}
		for (const end of [-1,1]) {
			clump(rand,x-side*0.29,deck,z+end*0.45,0.47,side*0.03,end===1);
			clump(rand,x-side*0.31,deck,z+end*0.175,0.36,side*0.024);
			clump(rand,x+side*0.085,deck,z+end*0.596,0.226,-side*0.036);
			clump(rand,x+side*0.336,deck,z+end*0.437,0.126,-side*0.038);
		}
		// An eroded ledge, with a flat crown exactly level with the toes.
		const top = deck+0.18;
		const boulder=sphere(scene,"museumBaskingRock",{mat:rock,diameterX:0.48,diameterY:0.475,diameterZ:0.423,
			px:x,py:deck,pz:z,segments:29,tile:0.22});
		crumple(boulder,{at:0.166,seed:88,lobes:6});
		const key=BABYLON.VertexBuffer.PositionKind;
		const points=boulder.getVerticesData(key);
		const colours = [];
		for (let i=1;i<points.length;i+=3) {
			const y = Math.min(top-deck, Math.max(-0.03,points[i]));
			points[i] = y;
			const undercut = 0.79 + 0.21*Math.min(1,Math.max(0,y)/0.144);
			const grain = 0.1 * Math.sin(120*y - points[i-1]*8);
			const scale = undercut + grain * Math.max(0,1-y/0.145);
			points[i-1] *= scale;
			points[i+1] *= scale;
			colours.push(...tint(0.25 + 0.77*Math.max(0,y)/0.18 + grain));
		}
		boulder.setVerticesData(BABYLON.VertexBuffer.ColorKind,colours);
		boulder.setVerticesData(key,points);
		const normals=[];
		BABYLON.VertexData.ComputeNormals(points,boulder.getIndices(),normals);
		boulder.setVerticesData(BABYLON.VertexBuffer.NormalKind,normals);
		// Smaller pieces of wet slate collect at the waterline.
		for (let i=0; i<24; i++) {
			const angle = i*2.4;
			const u = x+Math.cos(angle)*(0.184+0.041*rand());
			const v = z+Math.sin(angle)*(0.163+0.064*rand());
			const r = 0.037 + 0.102 * rand();
			const pebble = sphere(scene,"museumSpall", {
				mat:i%7===0 ? moss : rock, px:u, py:deck+r*0.18, pz:v, ry:angle,
				diameterX:r, diameterY:0.65*r, diameterZ:1.37*r, tile:0.174, segments:7,
			});
			crumple(pebble,{at:0.21,seed:135+i,lobes:6});
		}
		const turtle = kind==="turtle";
		shadow(x,height+0.181,z,turtle?0.257:0.181,turtle?0.172:0.125,0.87);
		return {x,z,top,out:side*Math.PI/2 - (turtle ? 0.46 : 0.21)};
	}

	function border(x,deck,z,span,size) {
		const rand=randomGenerator(505);
		const side=x<17?1:-1;
		for(let i=-2;i<=2;i++) clump(rand,x,deck,z+i*span*0.193,size*(0.61+0.41*rand()),0.036*side);
	}

	function urn(x,z,size) {
		const pot=surface("Celadon"+x+z,"336463",0.31);
		const round=(h,d,top,y,mat)=>cylinder(scene,"museumJar",{mat,px:x,py:F+y,pz:z,height:h,diameter:d,diameterTop:top,tessellation:40});
		round(0.091,0.318,0.343,0.046,kit.black);
		round(0.417,0.33,0.505,0.297,pot);
		round(0.047,0.539,0.533,0.527,kit.gold);
		round(0.018,0.487,0.49,0.552,mats.soil);
		shadow(x,0.004,z,0.714,0.714);
		const rand=randomGenerator(13+Math.abs(Math.floor(x*47)));
		clump(rand,x,F+0.536,z,size,0);
		clump(rand,x-0.09,F+0.54,z+0.01,size*0.66,0.05);
	}
	return {bank,border,urn};
}
