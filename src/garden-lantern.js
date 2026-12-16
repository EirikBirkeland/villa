// A small garden pavilion in cast bronze with a pierced lotus screen.
import { faces, casting, curve } from "./lantern-casting.js";
import { finishes } from "./lantern-finishes.js";
import { pedestal, frame } from "./lantern-frame.js";
import { crown } from "./lantern-roof.js";

// The flower grows out of a supporting rail. The two long outer
// stems turn into the pointed surround, leaving the centre luminous.
function fretwork({bronze,gold,enamel}) {
	faces(face => {
		for (const side of [-1,1]) {
			const mirror = (x,y,z) => face(side*x,971+y,z);
			const stroke = (metal,z,path,steps) => {
				metal.wire(mirror,z,path,steps,5,side<0);
			};
			const rib = (a,b,c,d,steps=9) => {
				const line = curve(a,b,c,d);
				stroke(bronze,113,line,steps);
				stroke(gold,116,t => {
					const [x,y,width] = line(t);
					return [x,y,width*0.44];
				},steps);
			};
			rib([0,6,7],[103,22,5],[103,104,4],[72,161,4],15);
			rib([72,161,4],[52,197,4],[15,209,4],[0,269,6],12);

			// Paired scrolls meeting the upper corners of the frame.
			rib([99,163,7],[72,186,5],[77,246,4],[39,236,4]);
			rib([39,236,4],[21,230,4],[34,208,3],[46,224,1.3]);
			rib([97,245,6],[74,243,5],[67,265,3],[0,268,3]);
			rib([98,226,6],[83,220,3],[91,190,4],[65,190,3]);
			rib([65,190,3],[77,189,3],[74,175,2],[67,169,1]);
			rib([99,32,6],[76,38,5],[80,4,4],[59,16,3]);

			// Central spear, side petals and the open outer sepals.
			rib([0,37,3.7],[39,60,3],[24,106,3],[0,137,2.2],11);
			stroke(gold,114,curve([0,48,2.1],[15,68,1.8],[13,89,1.7],[0,108,0.7]),10);
			rib([17,60,3],[24,84,3],[36,86,3],[47,105,2.4]);
			rib([47,105,2.4],[48,84,3],[48,46,3],[0,37,4]);
			rib([0,37,3],[38,37,3],[52,43,3],[64,70,1.9]);
			rib([64,70,1.9],[49,67,2.2],[44,62,2.5],[37,59,3]);
			stroke(gold,114,curve([0,39,2],[22,24,2],[52,30,1.8],[64,45,0.65]),11);
			stroke(gold,114,curve([0,184,1.2],[12,201,2.3],[10,213,2.7],[0,232,3]),11);
		}
		const spine = (a,b,r) => gold.wire(face,114,t=>[0,a+t*(b-a),r],1,8);
		spine(970,1011,4.8);
		spine(1201,1243,3);
		// A single cabochon held in the foot of the screen.
		for (const [metal,z,radius] of [[bronze,115,13],[gold,117,11],[enamel,119,8]]) {
			metal.sheet(12,6,(u,v) => {
				const a = 2*Math.PI*u, b = Math.PI*v;
				const w = radius*Math.sin(b);
				return face(w*Math.sin(a),1007-radius*Math.cos(b),z+w*Math.cos(a)*0.45);
			},true);
		}
	});
}

// Cast once. Each post shares the vertex buffers and surface finishes
// until the static garden is batched into its usual spatial cells.
export function gardenLantern(scene,mats) {
	const materials = finishes(scene,mats);
	const metals = {
		bronze:casting(scene,"lampPost",materials.bronze),
		gold:casting(scene,"lampTrim",materials.gold),
		enamel:casting(scene,"lampInlay",materials.enamel),
		tile:casting(scene,"lampShade",materials.tile),
		glass:casting(scene,"lampBulb",materials.glass),
	};
	pedestal(metals);
	frame(metals);
	fretwork(metals);
	crown(metals);
	const parts = Object.values(metals).map(batch => batch.finish());
	return (x,y,z,index) => parts.map(source => {
		const mesh = index ? source.clone(source.name) : source;
		mesh.position.set(x,y,z);
		return mesh;
	});
}
