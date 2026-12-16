import { texture } from "./textures.js";
import { randomGenerator } from "./noise.js";
import { LIGHT_SLOTS } from "./materials.js";

function canvas(width,height) {
	const sheet = document.createElement("canvas");
	sheet.width = width;
	sheet.height = height;
	return sheet.getContext("2d");
}

// Slubs in the silk trapped between two sheets of warm opal glass.
// The dim margins are where the timber frame masks the light source.
function diffuser() {
	const ctx = canvas(512,640);
	const rand = randomGenerator(208);
	ctx.fillStyle = "#fffbf0";
	ctx.fillRect(0,0,512,640);
	for (let i=0; i<2100; i++) {
		const x = rand()*512, y = rand()*640;
		ctx.fillStyle = "rgba(103,55,18,"+(0.025+0.12*rand())+")";
		if (i%4) ctx.fillRect(x,y,0.8,16+rand()*110);
		else ctx.fillRect(x,y,44+rand()*144,0.65);
	}
	const glow = ctx.createRadialGradient(256,323,34,256,316,400);
	glow.addColorStop(0,"#ffefc600");
	glow.addColorStop(0.44,"#ffbb5846");
	glow.addColorStop(0.8,"#d366167d");
	glow.addColorStop(1,"#79300afb");
	ctx.fillStyle = glow;
	ctx.fillRect(0,0,512,640);
	for (const horizontal of [true,false]) {
		const edge = ctx.createLinearGradient(0,0,horizontal?512:0,horizontal?0:640);
		for (const [t,opacity] of [[0,0.87],[0.12,0.085],[0.25,0],[0.75,0],[0.9,0.09],[1,0.87]]) {
			edge.addColorStop(t,"rgba(90,35,6,"+opacity+")");
		}
		ctx.fillStyle = edge;
		ctx.fillRect(0,0,512,640);
	}
	// Small four-petal motifs in the weave, barely visible when lit.
	ctx.fillStyle = "rgba(172,67,12,0.12)";
	for (let row=0; row<23; row++) {
		for (let col=0; col<11; col++) {
			ctx.save();
			ctx.translate(16+col*48+(row%2)*24,8+row*29);
			for (let petal=0; petal<4; petal++) {
				ctx.rotate(Math.PI/2);
				ctx.beginPath();
				ctx.ellipse(0,4.8,1.8,3.5,0,0,Math.PI*2);
				ctx.fill();
			}
			ctx.restore();
		}
	}
	return ctx.canvas;
}

// Keep the mottling subdued even when the torch is right next to the post.
function patina() {
	const ctx = canvas(256,256);
	const rand = randomGenerator(151);
	ctx.fillStyle = "#e7ddc6";
	ctx.fillRect(0,0,256,256);
	for (let i=0; i<13000; i++) {
		const x = rand()*256, y = rand()*256;
		const radius = i < 250 ? 3+rand()*15 : 0.3+rand()*1.2;
		ctx.fillStyle = ["#164d4619","#300f0925","#ffefb54a","#ffffff49"][i%4];
		ctx.beginPath();
		ctx.arc(x,y,radius,0,2*Math.PI);
		ctx.fill();
	}
	return ctx.canvas;
}

// Four tiles per repeat, mapped one course at a time. The glaze
// gathers at the turned edges and wears thin at the rounded lip.
function glazedTiles() {
	const ctx = canvas(512,128);
	const rand = randomGenerator(351);
	ctx.fillStyle = "#272b23";
	ctx.fillRect(0,0,512,128);
	for (let i=0; i<4; i++) {
		const x = 128*i;
		const glaze = ctx.createLinearGradient(x,0,x+128,0);
		glaze.addColorStop(0,"#334244");
		glaze.addColorStop(0.075,"#86979a");
		glaze.addColorStop(0.2,"#c5d6ce");
		glaze.addColorStop(0.54,"#eff4ed");
		glaze.addColorStop(0.95,"#a8b8ac");
		glaze.addColorStop(1,"#394346");
		ctx.fillStyle = glaze;
		ctx.beginPath();
		ctx.moveTo(x+2,0);
		ctx.lineTo(x+126,0);
		ctx.lineTo(x+126,96);
		ctx.quadraticCurveTo(x+64,150,x+2,96);
		ctx.fill();
		ctx.strokeStyle = "#d3dbb5";
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.moveTo(x+6,90);
		ctx.quadraticCurveTo(x+64,143,x+121,90);
		ctx.stroke();
	}
	for (let i=0; i<3200; i++) {
		ctx.fillStyle = i%2 ? "#fff8ba28" : "#00231a29";
		ctx.fillRect(rand()*512,rand()*128,rand()*2,rand()*4);
	}
	return ctx.canvas;
}

export function finishes(scene,mats) {
	const { Color3, PBRMaterial } = BABYLON;
	const patinaMap = texture(scene,patina(),{name:"Burnished metal"});
	function finish(name,colour,roughness,metallic,warmth) {
		const mat = new PBRMaterial(name,scene);
		mat.albedoColor = Color3.FromHexString(colour).toLinearSpace();
		mat.roughness = roughness;
		mat.metallic = metallic;
		mat.specularIntensity = 0.62;
		mat.environmentIntensity = 0.45;
		mat.maxSimultaneousLights = LIGHT_SLOTS;
		mat.albedoTexture = patinaMap;
		mat.emissiveColor = mat.albedoColor.scale(warmth);
		return mat;
	}
	const bronze = finish("Lantern bronze","#51382b",0.45,0.52,0.13);
	const gold = finish("Lantern brass","#e6ae62",0.39,0.63,0.16);
	const tile = finish("Lantern celadon","#18403d",0.39,0.32,0.52);
	tile.albedoTexture = texture(scene,glazedTiles(),{name:"Celadon scales"});
	tile.emissiveTexture = tile.albedoTexture;
	const enamel = finish("Lantern enamel","#16605c",0.32,0.22,0.11);
	const glass = finish("Lantern silk","#b48a51",0.57,0,0);
	glass.albedoTexture = texture(scene,diffuser(),{name:"Silk diffuser",clamp:true});
	glass.emissiveTexture = glass.albedoTexture;
	// Daylight writes into this same colour every frame. Never copy it.
	glass.emissiveColor = mats.lampGlow.emissiveColor;
	glass.specularIntensity = 0.12;
	return { bronze,gold,enamel,glass,tile };
}
