// Common house gecko. The belly is almost translucent ivory, the back
// buff with broken bands, small pale tubercles and a darker eye stripe.
import { texture, bumpFromCanvas } from "./textures.js";
import { noiseField, randomGenerator } from "./noise.js";

const cache = new WeakMap();
const { sin, cos, PI } = Math;

function scales() {
	const size = 768;
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = size;
	const g = canvas.getContext("2d");
	const image = g.createImageData(size,size);
	const relief = document.createElement("canvas");
	relief.width = relief.height = size;
	const bump = relief.getContext("2d").createImageData(size,size);
	const rough = noiseField(size,21,5,38);
	const broad = noiseField(size,8,4,1467);
	const rand = randomGenerator(911);
	const bell = x => Math.exp(-x*x);
	for (let j = 0; j < size; j++) {
		const t = j/size;
		const row = Math.floor(t*182);
		for (let i = 0; i < size; i++) {
			const u = i/size;
			const k = j*size + i;
			const grain = rough[k] - 0.5;
			const patch = broad[k] - 0.5;
			const height = -cos(2*PI*u);
			const back = Math.min(1,Math.max(0,height + 0.62));
			const band = t > 0.505 ? sin(2*PI*t*16 + cos(8*PI*u) + 2*patch) : sin(2*PI*t*9 + 6*patch + 3*grain);
			const dark = Math.max(0,band + 2*grain - 0.21) * (t < 0.12 ? 0.16 : 1);
			const stripe = bell((height - 0.18 + 0.27*grain)/0.24) * bell((t-0.126)/0.083);
			const ridge = bell((height-0.78)/0.14) * Math.max(0,0.6 + 2*grain);
			// Broken staggered courses of fine scales, a little larger on the belly.
			const x = (u*72 + 0.5*(row%2) + 0.32*grain + 1)%1;
			const y = t*182 - row;
			const pebble = Math.sqrt(sin(PI*x)*sin(PI*y));
			const shade = (31*patch + 64*grain - 51*dark - 82*stripe + 20*ridge - 8)*back;
			const value = shade + 24*(pebble-0.55) + rand()*8;
			image.data[4*k] = 242 - 41*back + value;
			image.data[4*k+1] = 208 - 46*back + value;
			image.data[4*k+2] = 171 - 52*back + value;
			image.data[4*k+3] = 255;
			const reliefValue = 66 + 98*pebble + grain*47;
			bump.data[4*k] = bump.data[4*k+1] = bump.data[4*k+2] = reliefValue;
			bump.data[4*k+3] = 255;
		}
	}
	g.putImageData(image,0,0);
	const b = relief.getContext("2d");
	b.putImageData(bump,0,0);
	for (let i = 0; i < 950; i++) {
		const x = 0.24 + rand()*0.52, y = rand();
		const radius = 0.9 + rand()**2 * 3.6;
		for (const ctx of [g,b]) {
			ctx.fillStyle = ctx === b ? "#dbdbdb" : (rand()<0.76 ? "rgba(255,233,196,0.59)" : "rgba(89,54,41,0.45)");
			ctx.beginPath();
			ctx.ellipse(x*size,y*size, radius, radius*0.56,0,0,2*PI);
			ctx.fill();
		}
	}
	return { canvas, relief };
}

export function geckoSkin(scene) {
	if (cache.has(scene)) return cache.get(scene);
	function finish(name,colour,roughness) {
		const m = new BABYLON.PBRMaterial("houseGecko"+name,scene);
		m.maxSimultaneousLights = 12;
		m.albedoColor = BABYLON.Color3.FromHexString("#"+colour).toLinearSpace();
		m.roughness = roughness;
		m.metallic = 0;
		m.environmentIntensity = 0.26;
		m.specularIntensity = 0.24;
		return m;
	}
	const skin = finish("Skin","c3c5c3",0.62);
	if (typeof document !== "undefined") {
		const { canvas,relief } = scales();
		skin.albedoTexture = texture(scene,canvas,{name:"buff scales"});
		skin.bumpTexture = texture(scene,bumpFromCanvas(relief,2.1),{name:"pebbled skin",gamma:false});
		skin.bumpTexture.level = 0.54;
		skin.emissiveTexture = skin.albedoTexture;
		skin.emissiveColor.set(0.047,0.036,0.024);
	}
	const iris = finish("Eye","cccaba",0.24);
	const glint = finish("Catchlight","ffffff",0.19);
	glint.emissiveColor.set(0.71,0.76,0.77);
	const detail = finish("Fold","bfbebb",0.67);
	detail.backFaceCulling = false;
	detail.twoSidedLighting = true;
	const shade = finish("Shade","0c0503",1);
	shade.unlit = true;
	shade.alpha = 0.65;
	shade.disableDepthWrite = true;
	const set = { skin, iris, glint, detail, shade };
	cache.set(scene,set);
	return set;
}
