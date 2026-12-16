// Each hand has five spreading toes. The tips flatten and broaden at
// the adhesive pads. A tiny curled claw projects beyond the longer toes.
const { sin,cos,PI } = Math;
const tau = 2*PI;
const pale = BABYLON.Color3.FromHexString("#eac294").toLinearSpace();
const nail = BABYLON.Color3.FromHexString("#977159").toLinearSpace();

export function limbs(grid) {
	const legs = [];
	for (const side of [-1,1]) for (const fore of [true,false]) {
		const leg = { side,fore };
		legs.push(leg);
		const sign = fore ? 1 : -1;
		const shoulder = fore ? 0.158 : -0.064;
		const wrist = fore ? 0.195 : -0.11;
		const hand = fore ? 0.147 : 0.154;
		// Two muscle bellies, a flexed elbow or knee, then the wrist.
		const bones = [
			[0.032,0.045,shoulder,0.019,0],
			[0.063,0.044,shoulder-0.011*sign,0.022,0.06],
			[0.088,0.035,shoulder-0.032*sign,0.019,0.17],
			[0.105,0.030,shoulder-0.038*sign,0.014,0.28],
			[0.116,0.028,shoulder-0.031*sign,0.013,0.4],
			[0.126,0.023,shoulder-0.011*sign,0.016,0.61],
			[0.136,0.014,wrist-0.018*sign,0.010,0.83],
			[hand,0.008,wrist,0.011,1],
			[hand+0.006,0.006,wrist+0.007*sign,0.015,1],
			[hand+0.013,0.005,wrist+0.013*sign,0.003,1],
		];
		grid("skin",12,27,(u,v) => {
			const along = v*(bones.length-1), i = Math.min(Math.floor(along),bones.length-2);
			const tangent = [];
			const [x,y,z,r,weight] = bones[i].map((a,j) => {
				const b = bones[i+1][j], f = along-i;
				const start = (b-bones[Math.max(0,i-1)][j])/2;
				const end = (bones[Math.min(bones.length-1,i+2)][j]-a)/2;
				tangent.push(6*f*(1-f)*(b-a) + start*(1-f)*(1-3*f) + end*f*(3*f-2));
				return a + (b-a)*f*f*(3-2*f) + f*(1-f)*((1-f)*start-f*end);
			});
			const angle = Math.atan2(tangent[2],tangent[0]);
			const a = u*tau, across = side*r*cos(a);
			return {
				x:side*(x - sin(angle)*across), y:y+Math.min(y,r*0.8)*sin(a), z:z+cos(angle)*across,
				u:0.29+u*0.24, v:0.76-0.184*v, weight,
			};
		},leg);
		for (let finger=0; finger<5; finger++) {
			const angle = sign*(0.76+(finger-2)*0.60);
			const length = [0.040,0.052,0.059,0.054,0.038][finger];
			const dx = cos(angle), dz = sin(angle);
			grid("detail",8,13,(u,v) => {
				const r = 0.004 + 0.0024*Math.exp(-((v-0.66)**2)/0.038);
				const width = v>0.85 ? 0.0016*(1-v)/0.15 : r*Math.min(1,0.3+4*v);
				const across = side*width*cos(tau*u);
				const s = length*v;
				const y = 0.0032+0.0032*(1-v)**4+0.0025*Math.max(0,sin(PI*(v-0.85)/0.15))*(v>0.85);
				return {
					x:side*(hand+0.004+s*dx-across*dz), y:y+width*0.44*sin(tau*u),
					z:wrist+0.004*sign+s*dz+across*dx,colour:v>0.86 ? nail : pale, weight:1,
				};
			},leg);
		}
	}
	return legs;
}
