// A little teak daybed, facing the aisle. Local +z points to the glass.
import { board, tube, bead, samples, turn, finish } from "./dining-craft.js";
import { poly, revolve } from "./mesh.js";
import { texture } from "./textures.js";
import { randomGenerator } from "./noise.js";

function cotton(kit) {
	const cloth = kit.surface("IndigoCotton", "fff4e7", 0.91);
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 512;
	const context = canvas.getContext("2d");
	const pixels = context.createImageData(512, 512);
	const rand = randomGenerator(436);
	const indigo = [44,85,110], ivory = [242,205,145], madder = [159,67,40];
	for (let y = 0; y < 512; y++) {
		const thread = rand() * 0.14;
		for (let x = 0; x < 512; x++) {
			const side = Math.abs(x - 256);
			const band = Math.abs(side - 190);
			const diamond = band + Math.abs(y % 32 - 16);
			const motif = diamond < 5 || Math.abs(diamond - 14) < 2;
			const stripe = Math.abs(band - 22) < 2 || Math.abs(band - 28) < 1;
			let dye = stripe || (band < 19 && motif) ? ivory : band < 19 ? madder : indigo;
			const stitch = Math.abs(x % 32 - 16) + Math.abs(y % 32 - 16);
			if (side < 155 && stitch < 3) dye = [125,161,169];
			// Soft contact shadows on the cotton under the two rolls and the sleeping cat.
			const cat = Math.exp(-((side/51)**2 + ((y-256)/78)**2));
			const roll = Math.exp(-(((side-156)/31)**2 + ((y-247)/120)**8));
			const light = (1 - 0.51*cat - 0.54*roll) * (0.68 + thread + rand() * 0.36 + ((x+y) % 2) * 0.18);
			const i = (y * 512 + x) * 4;
			for (let channel = 0; channel < 3; channel++) pixels.data[i+channel] = dye[channel] * light;
			pixels.data[i+3] = 255;
		}
	}
	context.putImageData(pixels, 0, 0);
	cloth.albedoTexture = texture(kit.scene, canvas, {name:"Handwoven cotton"});
	return cloth;
}

function bolsters(kit, root, piping, mats) {
	const red = kit.surface("Madder","bb5035",0.86);
	red.albedoTexture = mats.museLinen.albedoTexture;
	const profile = [[0,-0.236],[0.034,-0.249],[0.066,-0.247],[0.075,-0.237],[0.08,-0.208],
		[0.083,0],[0.08,0.208],[0.075,0.237],[0.066,0.247],[0.034,0.249],[0,0.236]];
	for (const x of [-0.343,0.343]) {
		const y = 0.282, z = -0.02;
		const roll = revolve(kit.scene,"Bolster",{parent:root,mat:red,px:x,py:y,pz:z,profile,sides:36,tile:0.48});
		roll.rotation.x = Math.PI/2;
		for (const end of [-1,1]) {
			bead(root,piping,x,y,z+end*0.24,0.03,0.03,0.016);
			for (const [at,r,thick] of [[0.237,0.075,0.003],[0.194,0.08,0.004],[0.184,0.081,0.002]]) {
				tube(root,piping,samples(36,t=>[x+r*Math.cos(t*turn),y+r*Math.sin(t*turn),z+end*at]),thick,6);
			}
		}
	}
}

function pillow(kit, root, mats) {
	const cloth = cotton(kit);
	const piping = kit.surface("OchreCord", "dfa467", 0.86);
	const positions = [], indices = [], uvs = [];
	const sides = 112;
	function edge(t, r, y) {
		const angle = turn*t;
		const power = n => Math.sign(n)*Math.pow(Math.abs(n), 0.52);
		const ripple = r*r*(0.003*Math.sin(angle*13)+0.002*Math.cos(angle*22));
		return [0.538*r*power(Math.cos(angle)), y+ripple, 0.365*r*power(Math.sin(angle))];
	}
	// The stuffed edge rises slightly around the flattened hollow in which the cat sleeps.
	const section = [[0,0.075],[0.86,0.075],[0.95,0.082],[0.986,0.102],[1,0.13],
		[0.994,0.144],[1,0.156],[0.982,0.184],[0.945,0.2],[0.88,0.211],[0.78,0.214],
		[0.67,0.209],[0.56,0.201],[0.47,0.198],[0.32,0.198],[0,0.198]];
	section.forEach(([r,y], row) => {
		for (let i = 0; i < sides; i++) {
			const [x,h,z] = edge(i/sides,r,y);
			positions.push(x,h,z);
			uvs.push(0.5+x/1.12,0.5+z/1.12);
			const a = (row-1)*sides+i, b = (row-1)*sides+(i+1)%sides;
			if (row) indices.push(a,b,a+sides,b,b+sides,a+sides);
		}
	});
	poly(kit.scene,"museumCatCushion",{positions, indices, uvs, mat:cloth, parent:root, updatable:false});
	tube(root,piping,samples(sides,t=>edge(t,0.999,0.144)),0.005,8);
	bolsters(kit,root,piping,mats);
	return 0.198;
}

// Split cane alternating over and under at every crossing.
function screen(kit, root) {
	const cane = kit.surface("Reed","b68850",0.84);
	cane.backFaceCulling = false;
	cane.twoSidedLighting = true;
	const positions = [], indices = [], colours = [];
	for (const vertical of [true,false]) {
		const [across,along] = vertical ? [74,34] : [34,74];
		for (let i = 0; i < across; i++) {
			const fixed = (i-(across-1)/2)*0.018;
			for (let j = -1; j <= along; j++) {
				const at = (j-(along-1)/2)*0.018;
				const z = -0.469+0.003*(vertical ? 1 : -1)*Math.cos(Math.PI*(i+j));
				const a = positions.length/3;
				const x = Math.abs(vertical ? fixed : at), y = Math.abs(vertical ? at : fixed);
				const clearance = Math.max(0, Math.min(0.65-x,0.29-y,Math.abs(x-0.473)-0.018));
				const light = (vertical ? 1 : 0.74) * (1-0.52*Math.exp(-clearance*42));
				for (const side of [-1,1]) {
					const edge = fixed + side*0.007;
					colours.push(light,light,light,1);
					if (vertical) positions.push(edge,0.376+at,z);
					else positions.push(at,0.376+edge,z);
				}
				if (j >= 0) indices.push(a-2,a-1,a,a-1,a+1,a);
			}
		}
	}
	const screen = poly(kit.scene,"museumCatCane",{positions,indices,mat:cane,parent:root,updatable:false});
	screen.setVerticesData("color",colours);
	for (const y of [0.025,0.665]) {
		board(root,kit.oak,0,y,-0.471,1.427,0.062,0.071);
		board(root,kit.gold,0,y+0.027,-0.435,1.414,0.005,0.004);
	}
	for (const x of [-0.672,-0.473,0.473,0.672]) {
		board(root,kit.oak,x,0,-0.469,0.041,0.708,0.056);
		board(root,kit.rim,x,0.086,-0.439,0.012,0.578,0.006);
	}
}

export function catBed(kit, mats, x, deckY, z) {
	const root = new BABYLON.TransformNode("catBed",kit.scene);
	root.position.set(x,deckY,z);
	root.rotation.y = Math.PI/2;
	screen(kit,root);
	for (const side of [-1,1]) {
		for (const end of [-1,1]) board(root,kit.teak,side*0.492,0,end*0.31,0.074,0.056,0.074,0.019);
	}
	board(root,kit.teak,0,0.03,0,1.118,0.03,0.756,0.034);
	board(root,kit.gold,0,0.058,0,1.124,0.005,0.761,0.034);
	board(root,kit.oak,0,0.063,0,1.15,0.015,0.79,0.056);
	kit.shadow(x,deckY-kit.F+0.002,z,1.12,1.57);
	const seat = pillow(kit,root,mats);
	for (const mesh of finish(root)) mesh.name = "museumCat" + mesh.name.replace(/^museumCat/,"");
	return deckY + seat;
}
