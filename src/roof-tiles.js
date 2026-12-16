// The hip roof underneath keeps out rain and closes the ceiling. Lay the
// tiles in level courses, cutting the last tile in each row at the hip.
import { carveFinial } from "./chofa.js";
import { casting } from "./lantern-casting.js";

const { PI, sin, cos, hypot } = Math;

export function tileRoof(scene, mats, name, x, z, width, depth, eave, ridge, crest, { stop = 1, sweep = 0 } = {}) {
	const glaze = casting(scene, name + "Glaze", mats.celadon);
	const trim = casting(scene, name + "Trim", mats.roofBronze);
	const gold = casting(scene, name + "Gold", mats.roofGold);
	const rise = ridge - eave;
	const heightAt = t => rise*t - sweep*sin(PI*t);

	function side(angle, span, run, top) {
		const c = cos(angle), s = sin(angle);
		function point(across, height, out, shade) {
			return [1000*(x+c*across+s*out), 1000*(eave+height), 1000*(z+c*out-s*across), shade];
		}
		const rows = Math.round(hypot(run, rise) / 0.253);
		const pitch = 0.195;
		const length = t => span - (span - top) * t;
		const edge = angle === 0 || angle === PI ? depth : width;
		for (let row = 0; row < Math.ceil(rows*stop); row++) {
			const half = length(row/rows);
			const count = Math.ceil(half/pitch);
			for (let col = -count; col < count; col++) {
				const seed = sin(col * 147.13 + row * 56.83) * 43758.545;
				const tint = 0.78 + (seed - Math.floor(seed)) * 0.27;
				// The rolled shoulder catches light. Turn the exposed nose
				// down over the course below and darken the recessed joint.
				glaze.sheet(8, 4, (u,v,i) => {
					const roll = sin(PI*u) ** 4;
					const nose = 0.032 * sin(PI*u);
					const step = [0, 0, 0.012, 0.043, 1.015][i];
					const t = (row + step) / rows - nose * (1-step) / run;
					const end = length(t);
					const across = Math.max(-end, Math.min(end, (col+u)*pitch));
					const lift = [0.005,0.042,0.048,0.05,0.012][i] + 0.031*roll;
					const light = [0.24,0.65,1.04,1,0.57][i] * (0.8+0.2*sin(PI*u));
					return point(across, heightAt(t)+lift, edge-run*t, tint*light);
				});
			}
		}

		// Bronze drip edge, a narrow gold bead and a carved lotus border.
		const lip = edge + 0.085;
		const profile = [[-0.32,-0.11],[-0.32,-0.025],[-0.298,0],[-0.264,-0.014],
			[-0.246,-0.036],[-0.114,-0.036],[-0.092,0],[-0.055,0.015],[0.012,-0.01],[0.015,-0.09]];
		trim.sheet(1,profile.length-1,(u,v,i) => {
			const [y,d] = profile[i];
			return point((2*u-1)*(span+0.085+d), y, lip+d, i===4 ? 0.44 : 1);
		});
		for (const height of [-0.294,-0.09]) {
			gold.sheet(1,6,(u,v) => point((2*u-1)*(span+0.09), height+0.014*cos(PI*v), lip+0.008+0.014*sin(PI*v), 1));
		}
		const repeats = Math.round(2*span/0.26);
		for (let i = 0; i < repeats; i++) {
			const middle = span*((2*i+1)/repeats-1);
			for (const lean of [-1,0,1]) {
				gold.sheet(4,7,(u,v) => {
					const bulge = sin(PI*v);
					const offset = lean*(0.016+0.093*v) + (u-0.5)*0.061*bulge;
					const y = -0.233 + v*(lean ? 0.081 : 0.115);
					return point(middle+offset,y,lip-0.032+0.023*sin(PI*u)*bulge,0.55+0.45*v);
				});
			}
		}
	}
	side(0, width, depth, crest);
	side(PI, width, depth, crest);
	side(PI/2, depth, width-crest, 0);
	side(-PI/2, depth, width-crest, 0);

	// Fit overlapping rounded caps along the four diagonals and the ridge.
	function cap(ax, az, bx, bz, level) {
		const length = hypot(bx-ax,bz-az);
		const dx = (bx-ax)/length, dz = (bz-az)/length;
		function along(t, cross, height, light) {
			const y = eave + (level ? rise : heightAt(t));
			return [1000*(x+ax+dx*length*t-dz*cross),1000*(y+height),1000*(z+az+dz*length*t+dx*cross),light];
		}
		const count = Math.ceil(length/0.31);
		const radius = level ? 0.185 : 0.157;
		for (let i = 0; i < Math.ceil(count*stop); i++) {
			for (const band of [false,true]) {
				const material = band ? gold : trim;
				material.sheet(14,3,(u,v,j) => {
					const theta = (u-0.5)*PI;
					const r = radius + (band ? 0.011+0.008*sin(PI*v) : 0.009*(1-v));
					const t = (i + v*(band ? 0.09 : 1.012))/count;
					return along(t,r*sin(theta),0.012+r*cos(theta)*(level ? 0.57 : 1),0.71+0.29*cos(theta));
				});
			}
		}
		for (const sign of [-1,1]) {
			gold.sheet(8,18,(u,v) => along(v*stop,sign*radius*0.87+0.02*sin(2*PI*u),(level ? 0.066 : 0.101)+0.02*cos(2*PI*u),1));
		}
		// Keep the silhouette upright at the ridge. At the lower end of
		// each hip the smaller carving leans out over the corner.
		for (const end of level ? [0,1] : [0]) {
			const scale = (level ? 1.26 : 0.82) * (name === "sala" ? 0.86 : 1);
			const direction = end ? 1 : -1;
			function place(reach, height, cross, light) {
				const lean = level ? 0 : height*0.24;
				const t = end + direction*(reach+lean)*scale/length;
				const base = level ? 0.063 : 0.118-heightAt(t);
				return along(t,cross*scale,base+height*scale,light);
			}
			carveFinial(place,gold,trim,glaze);
		}
	}
	for (const sx of [-1,1]) {
		for (const sz of [-1,1]) cap(sx*width,sz*depth,sx*crest,0,false);
	}
	if (stop === 1) cap(-crest,0,crest,0,true);
	return [glaze.finish(),trim.finish(),gold.finish()];
}
