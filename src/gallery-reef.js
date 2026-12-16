// Keep the middle clear for the blacktip's turning circle. The rock
// islands rise in the corners, each with a different colony on top.
import { poly } from "./mesh.js";
import { randomGenerator } from "./noise.js";

const { cos, sin, PI } = Math;
const turn = PI * 2;
const colour = hex => BABYLON.Color3.FromHexString("#" + hex).toLinearSpace();

export function habitat(scene, plan, reef, mat) {
	const { cx, cz, floorY } = plan;
	const rand = randomGenerator(Math.round(cx * 117));
	const positions = [], indices = [], colors = [], uvs = [];

	function surface(columns, rows, plot) {
		for (let row = 0; row <= rows; row++) {
			for (let column = 0; column <= columns; column++) {
				const [x,y,z,paint,light] = plot(column / columns, row / rows);
				const d = positions.length / 3;
				positions.push(x, y, z);
				colors.push(paint.r * light, paint.g * light, paint.b * light, 1);
				uvs.push((x + 0.63*z) * 4, (y + 0.4*z) * 4);
				if (row && column) {
					const a = d - columns - 2;
					indices.push(a, a+1, d-1, a+1, d, d-1);
				}
			}
		}
	}

	function stone(x, y, z, radius, h) {
		const rocky = reef ? ["526889", "776b89", "506f78", "735678"] : ["3e4642", "725f51", "677376"];
		const paint = colour(rocky[Math.floor(rand() * rocky.length)]);
		const phase = 6 * rand();
		const spread = 0.62 + rand() * 0.34;
		surface(radius > 0.1 ? 16 : 8, radius > 0.1 ? 9 : 4, (u,v) => {
			const a = u * turn;
			const fold = sin(a*4 + v*5 + phase) + cos(a*7 - v*3) + sin(v*19 + phase);
			const r = radius * (1 + 0.066*fold) * sin(PI*v) ** 0.59;
			const top = h * (v + 0.045*fold * sin(PI*v));
			return [x + r*cos(a), y + top - 0.1*h, z + r*sin(a)*spread, paint, 0.18 + v * (0.89+0.24*rand())];
		});
	}

	function cabbage(x,y,z,radius,paint) {
		const rim = colour("ffd997");
		for (let shelf = 0; shelf < 5; shelf++) {
			const phase = shelf * 3.89;
			const width = radius * (1 - 0.12 * shelf);
			surface(40, 9, (u,v) => {
				const angle = turn*u;
				const r = width * v * (1 + 0.12*sin(6*angle+phase) + 0.05*cos(13*angle));
				const rise = 0.24*v*v + 0.055*cos(angle*8 + phase) + 0.04*sin(19*angle) + 0.23*cos(angle + phase);
				return [x + r*cos(angle), y + shelf*0.24*radius + rise*r, z + r*sin(angle),
					v === 1 ? rim : paint, 0.34 + 0.66*v + 0.15*rand()];
			});
		}
	}

	// A twisted staghorn branch tapers into pale, fresh growth.
	function antler(x,y,z,angle,h,thick,paint,level) {
		const pale = colour("ffedc5");
		const spread = 0.27 + 0.85 * rand();
		const dx = h * spread * cos(angle), dz = h * spread * sin(angle);
		surface(7, 6, (u,v) => {
			const r = thick * (1 - 0.4*v) * (v === 1 ? 0.06 : 0.85 + 0.23*rand());
			return [x + dx*v + r*cos(u*turn), y + h*v, z + dz*v + r*sin(u*turn),
				v > 0.82 ? pale : paint, 0.49 + v * 0.55 + 0.15*rand()];
		});
		if (level === 0) return;
		for (let branch = 0; branch < 3; branch++) {
			const t = 0.39 + 0.22 * branch;
			antler(x+dx*t, y+h*t, z+dz*t, angle+branch*2.4+rand(), h*(0.43+0.32*rand()), thick*0.62, paint, level-1);
		}
	}

	function leaves(x,y,z,scale) {
		const count = reef ? 13 : 22;
		for (let leaf = 0; leaf < count; leaf++) {
			const angle = leaf * 2.4 + rand() * 0.4;
			const dx = cos(angle), dz = sin(angle);
			const reach = scale * (0.11 + 0.31*rand());
			const h = scale * (0.47 + 0.61*rand());
			const width = scale * (reef ? 0.017 : 0.029 + 0.046*rand());
			const paint = colour(reef ? "36a995" : ["66913d","238066","a1b946","55a668"][leaf % 4]);
			surface(4, 10, (u,v) => {
				const across = (2*u-1)*width*sin(PI*v)**(reef ? 0.38 : 0.82);
				const r = reach*v*(v+0.47) + scale*0.035*sin(v*7+angle)*v;
				const rise = h*(sin(v*1.77) - v*v*reach) + Math.abs(across)*0.42;
				return [x + dx*r + dz*across, y+rise, z+dz*r - dx*across, paint,
					(0.14+0.96*v) * (u === 0.5 ? 1.32 : 0.7 + 0.36*u)];
			});
		}
	}

	if (reef) {
		for (const [x,z,height,tint] of [
			[-1.95, -1.25, 0.67, "f58055"], [1.95,-1.22,0.53,"f9989e"],
			[-1.95,1.22,0.31,"dc57a1"], [1.98,1.24,0.40,"f49b51"],
		]) {
			const paint = colour(tint);
			stone(x,0,z,0.32,height);
			stone(x*1.02,0,z*0.69,0.304,height*0.68);
			for (let j = 0; j < 23; j++) {
				const r = 0.08 + rand()*0.13;
				const xx = x - Math.sign(x)*(rand()*0.68-0.1);
				const zz = z - Math.sign(z)*(rand()*0.51-0.09);
				stone(xx,0,zz,r,r*(1 + rand()));
			}
			for (let j = 0; j < 7; j++) antler(x,height*0.77,z,2.4*j,0.12 + 0.104*rand(),0.022,paint,2);
			cabbage(x*0.835,0.18,z,0.23,paint);
			const crown = colour(z < 0 ? "df6f4e" : "ffe394");
			for (let j = 0; j < 6; j++) {
				antler(x*0.97,height*0.54,z*0.66,2.4*j,0.11 + 0.053*rand(),0.015,crown,1);
				antler(x*0.748,0.07,z*0.94,2.2*j,0.08 + 0.05*rand(),0.016,paint,1);
			}
			leaves(x*1.017,0.025,z*0.37,0.46);
			leaves(x*0.89,0.125,z*1.035,0.45);
			cabbage(x,0.12,z*0.77,0.163,colour("e97555"));
			leaves(x*0.73,0.04,z*1.08,0.39);
			leaves(x*1.06,0.04,z*0.55,0.35);
		}
	} else {
		const high = cx === 17 ? -1 : 1;
		for (const side of [-1,1]) {
			for (let j = 0; j < 9; j++) {
				const x = (0.26 + 0.54*rand()) * side;
				const r = 0.06 + rand()*0.09;
				stone(x,0,-0.31+rand()*0.24,r,0.08 + (side === high ? 0.14 : 0.065)*rand());
			}
			leaves(side*0.72,0,-0.27,side === high ? 0.51 : 0.35);
			leaves(side*0.49,0,-0.29,0.35);
			leaves(side*0.84,0,0.19,0.21);
			leaves(side*0.46,0,0.08,0.13);
			leaves(side*0.28,0.007,-0.32,0.23);
			leaves(side*0.68,0.012,-0.09,0.26);
		}
	}
	for (let i = 0; i < (reef ? 164 : 84); i++) {
		const x = (rand()-0.5) * (plan.x1-plan.x0-0.16);
		const z = (rand()-0.5) * (plan.z1-plan.z0-0.16);
		const r = 0.008 + 0.05 * rand()**3;
		stone(x,0,z,r,r*0.67);
	}
	const mesh = poly(scene, "museumHabitat", { positions, indices, uvs, mat, updatable: false });
	mesh.setVerticesData(BABYLON.VertexBuffer.ColorKind, new Float32Array(colors));
	mesh.position.set(cx,floorY,cz);
	return mesh;
}
