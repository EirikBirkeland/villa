import { castPanel, designs } from "./lantern-panels.js";
// A cast bronze pavilion with a pierced screen on each side.
import { faces, casting, curve } from "./lantern-casting.js";
import { finishes } from "./lantern-finishes.js";
import { pedestal, frame } from "./lantern-frame.js";
import { crown } from "./lantern-roof.js";

// The lower jewel rests on a supporting rail. The two long outer
// stems turn into the pointed surround, leaving the centre luminous.
function fretwork({bronze,gold,enamel}) {
	faces(face => {
		for (const side of [-1,1]) {
			const mirror = (x,y,z) => face(side*x,971+y,z);
			const stroke = (metal,z,path,steps) => {
				metal.wire(mirror,z,path,steps,7,side<0);
			};
			const rib = (a,b,c,d,steps=14) => {
				const line = curve(a,b,c,d);
				stroke(bronze,113,line,steps);
				stroke(gold,116,t => {
					const [x,y,width] = line(t);
					return [x,y,width*0.44];
				},steps);
			};
			rib([0,6,7],[103,22,5],[103,104,4],[72,161,4],22);
			rib([72,161,4],[52,197,4],[15,209,4],[0,269,6],18);

			// Paired scrolls meeting the upper corners of the frame.
			rib([99,163,7],[72,186,5],[77,246,4],[39,236,4]);
			rib([39,236,4],[21,230,4],[34,208,3],[46,224,1.3]);
			rib([97,245,6],[74,243,5],[67,265,3],[0,268,3]);
			rib([98,226,6],[83,220,3],[91,190,4],[65,190,3]);
			rib([65,190,3],[77,189,3],[74,175,2],[67,169,1]);
			rib([99,32,6],[76,38,5],[80,4,4],[59,16,3]);

			// Pendant below the top rail.
			rib([0,217,1.4],[9,228,2],[9,242,2],[0,250,2.7]);
		}
		const spine = (a,b,r) => gold.wire(face,114,t=>[0,a+t*(b-a),r],1,8);
		spine(970,1011,4.8);
		spine(1221,1243,3);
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

// Only the central panel changes. Share the frame, post, roof and glass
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
	return (x,y,z,index,design) => {
		const meshes = parts.map(source => index ? source.clone(source.name) : source);
		meshes.push(...castPanel(scene,materials,designs[design]));
		for (const mesh of meshes) mesh.position.set(x,y,z);
		return meshes;
	};
}
