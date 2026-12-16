// Pierced panels in millimetres. The bottom jewel is at (0,36), the
// upper rail at (0,269). Each panel repeats on all four faces of its lamp.
import { casting, curve, faces, turn } from "./lantern-casting.js";

function panel(face, bronze, gold, enamel) {
	// A brass bead runs along the face of each dark bronze rib.
	function stroke(path, width, steps, side) {
		function line(t) {
			const [x,y] = path(t);
			return [side*x,y,width];
		}
		bronze.wire(face,113,line,steps,7,side<0);
		gold.wire(face,113+width*0.86,t => {
			const [x,y] = line(t);
			return [x,y,width*0.47];
		},steps,6,side<0);
	}

	// Round the cut ends of the wire, including the inside of sharp bends.
	function joint(x,y,r) {
		bronze.sheet(8,5,(u,v) => {
			const w = r*Math.sin(Math.PI*v);
			return face(x+w*Math.sin(turn*u),y-r*Math.cos(Math.PI*v),113+w*Math.cos(turn*u));
		},true);
	}

	function pen(side) {
		// Start with a point, then give two handles and an end for each arc.
		function draw(width,x,y,...arcs) {
			joint(side*x,y,width);
			for (const [a,b,c,d,endX,endY] of arcs) {
				stroke(curve([x,y],[a,b],[c,d],[endX,endY]),width,12,side);
				x = endX;
				y = endY;
				joint(side*x,y,width);
			}
		}
		function oval(x,y,rx,ry,angle=0,width=2) {
			stroke(t => {
				const u = rx*Math.cos(turn*t), v = ry*Math.sin(turn*t);
				return [x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)];
			},width,32,side);
		}
		function jewel(x,y,r) {
			for (const [metal,z,size] of [[bronze,115,r+2],[gold,117,r+1],[enamel,119,r]]) {
				metal.sheet(16,8,(u,v) => {
					const w = size*Math.sin(Math.PI*v);
					return face(side*x+w*Math.sin(turn*u),y-size*Math.cos(Math.PI*v),z+w*Math.cos(turn*u)*0.55);
				},true);
			}
		}
		return {draw,oval,jewel};
	}
	return {...pen(1), pair: draw => { draw(pen(1)); draw(pen(-1)); }};
}

function lotus({pair,jewel}) {
	pair(({draw}) => {
		draw(3.2,0,37,[40,66,24,118,0,149]);
		draw(1.6,0,48,[15,68,13,98,0,118]);
		draw(2.8,17,60,[24,84,36,89,47,110],[48,84,48,46,0,37]);
		draw(2.5,0,37,[38,37,52,43,64,70],[49,67,44,62,37,59]);
		draw(1.5,0,39,[22,24,52,30,64,45]);
		draw(2,0,167,[16,182,10,201,0,217]);
	});
	jewel(0,182,4);
}

function peacock({draw,pair,jewel}) {
	// The fan opens behind a narrow neck with a sideways glance.
	pair(({draw,oval,jewel}) => {
		draw(2.5,0,37,[23,50,26,74,14,98]);
		draw(2.2,18,69,[69,87,86,125,58,130],[70,159,55,175,33,165],
			[38,186,18,198,0,202]);
		draw(1.7,16,87,[41,112,50,126,58,130]);
		draw(1.7,14,97,[28,129,33,147,33,165]);
		for (const [x,y,a] of [[53,113,-0.79],[43,145,-0.45],[17,171,-0.18]]) {
			oval(x,y,8,13,a,1.6);
			jewel(x,y,3.8);
		}
		draw(1.5,0,40,[5,61,12,67,17,71]);
	});
	draw(2.8,-14,98,[-8,114,-22,130,-8,142],[4,154,14,140,19,131],
		[1,136,-4,119,14,98]);
	draw(1.7,-5,144,[-7,150,-10,153,-15,155]);
	jewel(-15,155,3);
	jewel(2,137,2.7);
}

function koi({draw,oval,jewel,pair}) {
	// Swept tail, paired fins and a stream of bubbles.
	draw(2.9,-6,78,[-46,103,-44,158,14,173],[35,151,40,118,2,81]);
	draw(2.6,-6,78,[-25,80,-43,72,-50,54],[-24,63,-15,43,0,37],
		[8,56,37,48,45,76],[24,69,15,90,2,81]);
	draw(2,-7,79,[-22,71,-18,62,-33,60]);
	draw(2,1,80,[13,73,16,62,29,64]);
	draw(2.4,-31,132,[-11,120,14,129,26,141]);
	draw(1.65,-3,167,[0,161,11,160,18,165]);
	draw(2,-31,131,[-54,129,-58,113,-56,96],[-43,109,-39,99,-26,102]);
	draw(2,25,133,[52,139,58,120,58,110],[44,122,31,103,16,101]);
	draw(1.6,-16,128,[-15,118,-1,116,3,129],[9,120,20,122,21,137]);
	draw(1.6,-24,117,[-20,110,-11,110,-8,121],[-5,110,6,112,10,123]);
	jewel(9,153,4);
	oval(-4,187,6,6);
	oval(-18,203,4,4,0,1.5);
	pair(({draw}) => draw(1.8,0,37,[23,26,41,31,54,43]));
}

function elephant({pair,draw,jewel}) {
	pair(({draw,jewel}) => {
		draw(2.7,13,90,[18,115,34,121,30,148],[28,167,10,163,0,174]);
		draw(2.8,30,144,[53,172,77,147,66,122],[61,108,62,87,43,81],
			[38,101,29,93,23,113]);
		draw(1.6,31,138,[49,152,63,140,56,126],[49,115,54,108,44,99]);
		draw(2,14,106,[19,95,26,89,31,80],[33,95,29,107,22,111]);
		draw(1.8,30,149,[17,148,9,141,0,130]);
		draw(2,0,174,[14,183,8,197,0,217]);
		draw(1.5,10,123,[15,128,20,127,24,124]);
		jewel(16,121,2.8);
		draw(2.2,0,37,[21,31,41,42,47,65],[29,60,20,73,11,62]);
	});
	draw(2.8,-13,90,[-12,48,24,54,15,79],[8,81,7,74,5,76],[1,78,13,83,13,90]);
	draw(1.7,-12,95,[-2,91,4,92,14,95]);
	draw(1.7,-11,85,[-4,82,2,82,11,85]);
	jewel(0,150,6);
}

function butterfly({pair,oval,jewel}) {
	oval(0,107,6,39,0,2.5);
	jewel(0,148,5);
	pair(({draw,jewel,oval}) => {
		draw(3,5,131,[16,155,39,160,59,174],[67,139,62,115,30,109],
			[53,106,62,62,28,62],[16,63,11,76,4,84]);
		draw(1.7,5,111,[23,116,33,131,59,174]);
		draw(1.7,6,109,[18,109,24,107,30,109]);
		draw(1.8,5,101,[21,99,40,78,28,62]);
		draw(1.6,0,150,[9,176,28,171,20,183],[15,190,10,184,14,182]);
		draw(2,0,37,[17,38,19,48,28,62]);
		oval(45,135,6,11,-0.5,1.5);
		jewel(45,135,3);
		jewel(29,89,4);
	});
}

function sun({pair,oval,jewel,draw}) {
	oval(0,126,29,29,0,2.4);
	oval(0,126,20,20,0,1.8);
	jewel(0,126,9);
	for (let ray=0; ray<12; ray++) {
		const angle = turn*ray/12;
		const x = Math.cos(angle), y = Math.sin(angle);
		const reach = ray%2 ? 47 : 62;
		for (const side of [-1,1]) {
			const at = (r,w) => [r*x-side*w*y,126+r*y+side*w*x];
			draw(1.75,...at(28,7),[...at(39,9),...at(reach-8,2),...at(reach,0)]);
		}
	}
	pair(({draw}) => {
		draw(2.6,0,37,[15,20,51,33,46,49],[42,62,27,55,36,48]);
		draw(2,0,37,[23,54,9,60,0,65]);
		draw(1.7,0,188,[10,200,4,207,0,217]);
	});
}

function orchid({pair,draw,jewel}) {
	draw(2.8,0,37,[-23,83,19,82,0,122]);
	pair(({draw,jewel}) => {
		draw(2.6,0,185,[33,180,29,153,14,142]);
		draw(1.5,0,129,[6,149,15,154,0,174]);
		draw(2.8,4,126,[24,167,70,157,65,129],[65,108,39,104,18,116]);
		draw(1.6,8,126,[29,141,47,136,56,129]);
		draw(2.5,4,126,[21,117,52,116,43,87],[25,84,16,94,10,100]);
		draw(2.3,0,93,[10,91,21,106,10,110],[4,113,10,119,0,124]);
		draw(2.6,0,37,[26,32,47,56,54,77],[36,65,16,80,0,37]);
		draw(1.5,0,37,[19,43,30,62,40,64]);
		jewel(38,126,3.3);
	});
	jewel(0,125,6);
}

function flame({pair,draw,jewel}) {
	draw(3.2,0,37,[-39,49,-54,87,-25,117],[-29,102,-19,96,-16,92],
		[-18,139,34,148,0,208],[56,164,21,135,26,117],
		[35,120,41,130,41,137],[65,90,29,48,0,37]);
	draw(2.4,0,37,[-17,55,-23,78,0,102],[12,116,17,126,17,144],
		[34,96,37,64,0,37]);
	draw(1.8,0,37,[18,62,2,77,6,89],[-4,75,-13,62,0,37]);
	pair(({draw}) => {
		draw(2.3,0,37,[25,28,53,51,62,89],[52,78,46,76,39,76]);
		draw(1.6,0,37,[19,24,46,28,61,48]);
	});
	jewel(3,65,4.5);
}

export const designs = {lotus,peacock,koi,elephant,butterfly,sun,orchid,flame};

export function castPanel(scene,materials,design) {
	const bronze = casting(scene,"panelBronze",materials.bronze);
	const gold = casting(scene,"panelBrass",materials.gold);
	const enamel = casting(scene,"panelEnamel",materials.enamel);
	faces(face => {
		const local = (x,y,z) => face(x,971+y,z);
		design(panel(local,bronze,gold,enamel));
	});
	return [bronze.finish(),gold.finish(),enamel.finish()];
}
