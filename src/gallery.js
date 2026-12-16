// Joinery, polished stone and the enamelled wall panels beneath the garden.
import { box, cylinder, plane } from "./mesh.js";
import { texture, plasterCanvas, timberCanvas } from "./textures.js";
import { mural } from "./gallery-art.js";
import { randomGenerator } from "./noise.js";
import { LIGHT_SLOTS } from "./materials.js";

const { PBRMaterial, Color3 } = BABYLON;
const pi = Math.PI;

function shadeMap() {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 128;
	const ctx = canvas.getContext("2d");
	const image = ctx.createImageData(128, 128);
	for (let i = 0; i < 128 * 128; i++) {
		const x = (i % 128 - 63.5) / 63.5;
		const y = (Math.floor(i / 128) - 63.5) / 63.5;
		const d = Math.hypot(Math.max(0, Math.abs(x) - 0.53), Math.max(0, Math.abs(y) - 0.53));
		image.data[i * 4 + 3] = Math.round(200 * Math.max(0, 1 - d / 0.47) ** 2.3);
	}
	ctx.putImageData(image, 0, 0);
	return canvas;
}

export function galleryKit(scene, hall) {
	const F = hall.floorY;
	function surface(name, colour, rough = 0.56, metal = 0) {
		const mat = new PBRMaterial("gallery" + name, scene);
		mat.maxSimultaneousLights = LIGHT_SLOTS;
		mat.albedoColor = Color3.FromHexString("#" + colour).toLinearSpace();
		mat.roughness = rough;
		mat.metallic = metal;
		mat.specularIntensity = metal ? 0.56 : 0.22;
		mat.environmentIntensity = 0.23;
		return mat;
	}
	const oak = surface("Honey", "e8d0ae");
	oak.albedoTexture = texture(scene, timberCanvas(512, [148, 90, 57]), { name: "quartered mahogany" });
	oak.patternMetres = 1.22;
	oak.patternUp = true;
	const teak = surface("Smoked","ae9281");
	teak.albedoTexture = oak.albedoTexture;
	teak.albedoColor.set(0.44, 0.37, 0.37);
	teak.patternMetres = 1.64;
	teak.patternUp = true;
	const gold = surface("Satin", "c69052", 0.41, 0.54);
	gold.emissiveColor.set(0.039, 0.017, 0.003);
	const rim = surface("Copper", "735032", 0.49, 0.55);
	const black = surface("Ebonite", "1d1f21");
	const leaf = surface("Verdigris", "faf5e6", 0.79);
	leaf.patternMetres = 2.36;
	leaf.albedoTexture = texture(scene, plasterCanvas(512,[30,70,72],0.46), { name: "malachite paint" });
	const jade = surface("Jade", "173b39", 0.45);
	const stone = surface("Limestone", "eee4d9", 0.51);
	stone.albedoTexture = texture(scene, plasterCanvas(768,[181,162,131],0.63), { name: "honed limestone" });
	stone.patternMetres = 1.41;
	const opal = surface("Diffuser", "22170c");
	opal.disableLighting = true;
	opal.emissiveColor.set(2.6,1.73,0.95);
	const pane = surface("LowIron", "183636", 0.23);
	pane.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
	pane.alpha = 0.054;
	pane.useSpecularOverAlpha = false;
	pane.useRadianceOverAlpha = false;
	pane.specularIntensity = 0.08;
	pane.environmentIntensity = 0.09;
	const shade = surface("Penumbra", "000000",1);
	shade.disableLighting = true;
	shade.opacityTexture = texture(scene, shadeMap(), { name: "penumbra", clamp: true });
	shade.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
	shade.disableDepthWrite = true;

	// A local vertical coordinate is the height above the tiles throughout.
	function slab(mat,x,y,z,w,h,d,ry = 0,rx = 0,name = "Joinery") {
		return box(scene, "museum" + name, { mat, x:w,y:h,z:d,px:x,py:F+y,pz:z,ry,rx });
	}
	function round(mat,x,y,z,diameter,height,top = diameter) {
		return cylinder(scene,"museumTurning",{ mat, px:x,py:F+y,pz:z,diameter,diameterTop:top,height,tessellation:36 });
	}
	function shadow(x,y,z,w,d,intensity = 1) {
		const m = plane(scene,"museumShadow", { mat:shade, width:w, height:d, px:x,py:F+y,pz:z, rx:pi/2 });
		m.visibility = intensity;
		m.isPickable = false;
		m.alphaIndex = -2;
	}
	return { scene,hall,F,surface,slab,round,shadow,gold,rim,oak,teak,black,jade,leaf,stone,opal,pane };
}

// The inset represents a lotus seen from above. Each layer has a different
// number of petals so that the tips reveal the stone of the previous layer.
function lotus(kit,x,z) {
	const { scene, F, gold, jade, stone, round } = kit;
	round(gold,x,0.001,z,1.79,0.002);
	round(jade,x,0.002,z,1.735,0.002);
	round(gold,x,0.003,z,1.55,0.002);
	round(jade,x,0.004,z,1.53,0.002);
	for (const [count,r,mat,h] of [[24,0.731,gold,0.006],[24,0.679,jade,0.007],[12,0.524,stone,0.008],[12,0.465,gold,0.009]]) {
		const position = [], triangles = [];
		for (let i = 0; i < count; i++) {
			const a = (i + 0.5) * 2*pi/count;
			const n = position.length/3;
			for (const [distance,side] of [[0,0],[0.61,-0.11],[1,0],[0.61,0.11]]) {
				position.push(x + r*(distance*Math.sin(a) + side*Math.cos(a)), F+h, z + r*(distance*Math.cos(a) - side*Math.sin(a)));
			}
			triangles.push(n,n+1,n+2,n,n+2,n+3);
		}
		const data = new BABYLON.VertexData();
		data.positions = position;
		data.indices = triangles;
		data.normals = [];
		BABYLON.VertexData.ComputeNormals(position,triangles,data.normals);
		if (data.normals[1] < 0) {
			triangles.reverse();
			BABYLON.VertexData.ComputeNormals(position,triangles,data.normals);
		}
		data.uvs = [];
		for (let i=0; i<position.length; i+=3) data.uvs.push(position[i],position[i+2]);
		const mesh = new BABYLON.Mesh("museumLotus",scene);
		data.applyToMesh(mesh);
		mesh.material = mat;
	}
	round(jade,x,0.01,z,0.31,0.004);
	round(gold,x,0.013,z,0.22,0.004);
}

function paving(kit) {
	const { scene, hall, slab, jade, surface, gold, black } = kit;
	const rand = randomGenerator(410);
	const tones = ["dfdbc9","d7d3c4","e7dec9","d7d8ce","d3c7bb"].map((colour,i) => {
		const mat = surface("Travertine" + i, colour, 0.49);
		mat.albedoTexture = texture(scene,plasterCanvas(384,[155,143,124],0.63),{ name:"sandstone" + i });
		mat.patternMetres = 1.3;
		mat.specularIntensity = 0.19;
		return mat;
	});
	const grout = surface("Mortar","504638",0.78);
	slab(grout,17,-0.202,-6.5,11.1,0.4,22.1,0,0,"Floor");
	for (let row=0; row<20; row++) {
		for (let col=0; col<10; col++) {
			slab(tones[Math.floor(rand()*tones.length)], hall.x0+0.55+col*1.1,-0.015,hall.z0+0.55+row*1.1,1.095,0.03,1.095);
		}
	}
	for (const sign of [-1,1]) {
		const x = 17+3.12*sign;
		slab(jade,x,0.0005,-6.5,0.19,0.002,17.6);
		for (const edge of [-1,1]) slab(gold,x+edge*0.077,0.002,-6.5,0.013,0.002,17.6);
		const z = -6.5+8.8*sign;
		slab(jade,17,0.001,z,6.43,0.002,0.19);
		for (const edge of [-1,1]) slab(gold,17,0.0025,z+edge*0.077,6.43,0.002,0.013);
		for (const at of [-3.12,3.12]) slab(black,17+at,0.004,z,0.265,0.003,0.265,pi/4);
	}
	lotus(kit,17,-0.34);
	lotus(kit,17,-11.45);
}

function framedScreen(kit,mat,x,y,z,w,h,yaw) {
	const { scene, F, slab, gold, rim, teak } = kit;
	const dx = Math.sin(yaw), dz = Math.cos(yaw);
	slab(teak,x,y,z,w+0.16,h+0.16,0.082,yaw);
	slab(rim,x-dx*0.043,y,z-dz*0.043,w+0.073,h+0.073,0.016,yaw);
	slab(gold,x-dx*0.053,y,z-dz*0.053,w+0.033,h+0.033,0.009,yaw);
	plane(scene,"museumPrint",{mat,width:w,height:h,px:x-dx*0.059,py:F+y,pz:z-dz*0.059,ry:yaw});
}

export function decorate(kit) {
	const {scene,hall,F,slab,oak,teak,gold,black,rim,opal,jade,leaf,stone} = kit;
	paving(kit);
	slab(black,17,hall.high+0.18,-6.5,11.8,0.36,22.8,0,0,"Ceiling");
	const painting = mural(scene,"grove");
	framedScreen(kit,mural(scene,"pond"),17,2.18,-17.39,7.18,2.36,pi);
	for (const side of [-1,1]) {
		const x = 17+side*5.5;
		const z = -6.5+side*11;
		slab(leaf,x+side*0.22,2.14,-6.5,0.44,4.32,22.08,0,0,side>0 ? "WallEast":"WallWest");
		slab(leaf,17,2.14,z+side*0.22,11.8,4.32,0.44);
		for (const [y,h,d,material] of [[0.48,0.96,0.11,teak],[0.09,0.18,0.2,black],[0.18,0.025,0.217,gold],[0.93,0.12,0.19,oak],[1,0.035,0.2,gold],[3.06,0.1,0.22,teak],[3.13,0.032,0.24,gold]]) {
			slab(material,x,y,-6.5,d,h,22.04);
			slab(material,17,y,z,11.06,h,d);
		}
		for (let i=0;i<22;i++) {
			slab(oak,x-side*0.071,0.525,i-17,0.04,0.67,0.044);
			slab(rim,x-side*0.081,0.842,i-16.5,0.012,0.018,0.96);
		}
		for (const bay of [1.4,-3.6,-8.6,-13.6]) {
			for (const edge of [-1,1]) {
				slab(gold,x-side*0.344,1.75,bay+edge*0.268,0.013,2.61,0.028);
				slab(oak,x-side*0.2,1.75,bay+edge*0.305,0.314,2.64,0.071);
			}
			for (let i=-4;i<=4;i++) slab(oak,x-side*0.343,1.72,bay+i*0.05,0.028,2.61,0.026);
			for (const [y,h,deep,wide,material] of [[0.19,0.38,0.4,0.76,stone],[0.4,0.038,0.41,0.78,gold],[3,0.16,0.44,0.8,oak],[2.905,0.038,0.412,0.78,rim]]) {
				slab(material,x-side*deep/2,y,bay,deep,h,wide);
			}
		}
		// Pairs of recessed panels around the full-height uprights.
		for (const at of [-1.1,-6.1,-11.1,-15.56]) {
			const w = at < -15 ? 2.77 : 3.86;
			for (const edge of [-1,1]) {
				slab(rim,x-side*0.03,2.012,at+edge*w/2,0.046,1.78,0.026);
				slab(rim,x-side*0.03,2.012+edge*0.89,at,0.046,0.026,w);
			}
		}
		framedScreen(kit,painting,x-side*0.104,2.008,-15.6,1.85,1.62,side*pi/2);
		framedScreen(kit,painting,17+side*3.36,2.009,4.385,2.09,1.76,0);
	}
	// Entrance. Twin stile-and-rail doors framed in black wood, pierced
	// transom, bronze handles and long satin inset panels.
	slab(black,17,1.472,4.36,2.47,2.944,0.18);
	for (const side of [-1,1]) {
		const x = 17+side*0.52;
		slab(teak,x,1.19,4.23,1.022,2.38,0.13);
		for (const [h,y] of [[0.58,0.474],[1.15,1.572]]) {
			slab(oak,x,y,4.15,0.776,h,0.06);
			slab(rim,x,y,4.11,0.641,h-0.106,0.034);
			slab(teak,x,y,4.084,0.602,h-0.15,0.025);
		}
		slab(oak,17+side*1.133,1.43,4.205,0.16,2.86,0.29);
		slab(gold,17+side*1.133,1.43,4.055,0.045,2.86,0.017);
		slab(gold,17+side*0.147,1.08,4.041,0.034,0.523,0.046);
		for(const y of [0.877,1.29]) slab(rim,17+side*0.147,y,4.106,0.042,0.051,0.142);
	}
	slab(opal,17,2.59,4.21,2.061,0.314,0.11);
	for(let i=-10;i<=10;i++) slab(teak,17+0.097*i,2.59,4.14,0.023,0.351,0.067);
	slab(oak,17,2.877,4.151,2.61,0.17,0.39);
	slab(gold,17,2.773,4.135,2.53,0.04,0.37);
}
