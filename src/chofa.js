const { PI, sin, cos } = Math;

// Chofa profile in the plane of the ridge. Each section gives the height,
// outward reach, half width and half thickness of the carving in metres.
// The breast narrows into a neck, then bends back above the hooked beak.
const chofa = [
	[-0.04,-0.075,0.146,0.113],
	[0.035,-0.064,0.207,0.161],
	[0.133,-0.024,0.175,0.136],
	[0.218,0.018,0.123,0.098],
	[0.315,0.055,0.074,0.064],
	[0.406,0.09,0.044,0.041],
	[0.49,0.14,0.046,0.038],
	[0.557,0.194,0.067,0.045],
	[0.634,0.227,0.05,0.034],
	[0.74,0.246,0.032,0.025],
	[0.86,0.242,0.021,0.018],
	[0.958,0.22,0.013,0.012],
	[1.03,0.192,0.003,0.003],
];

// Interpolate between neighbouring sections with a smooth tangent.
function section(profile, t) {
	const last = profile.length - 1;
	const index = Math.min(last-1, Math.floor(t*last));
	const u = t*last - index;
	const a = profile[Math.max(0,index-1)];
	const b = profile[index];
	const c = profile[index+1];
	const d = profile[Math.min(last,index+2)];
	return b.map((value,i) => {
		const slope = (c[i]-a[i])/2;
		const next = (d[i]-value)/2;
		const delta = c[i]-value;
		return value + u*(slope + u*(3*delta-2*slope-next + u*(slope+next-2*delta)));
	});
}

export function carveFinial(point, gold, bronze, glaze, miniature = false) {
	// The lamps use the same outline with fewer subdivisions. Their brass
	// has one visible face, so wind each side of the inlay outwards.
	const facets = miniature ? 16 : 28;
	const steps = miniature ? 2 : 5;
	// A raised keel down either cheek and fluted gilding around the throat.
	function carving(material, profile, light) {
		material.sheet(facets,(profile.length-1)*steps,(u,v) => {
			const [height,reach,width,depth] = section(profile,v);
			const angle = 2*PI*u;
			const flute = 0.955 + 0.045*cos(8*angle);
			return point(reach+width*cos(angle)*flute, height, depth*sin(angle)*flute,
				light*(0.53+0.29*cos(8*angle)+0.09*v));
		},true,miniature);
	}
	carving(gold,chofa,1);
	carving(gold,[
		[0.449,0.268,0.002,0.003],
		[0.485,0.252,0.024,0.017],
		[0.531,0.226,0.05,0.03],
		[0.585,0.209,0.047,0.032],
		[0.615,0.212,0.019,0.016],
	],0.81);
	carving(bronze,[
		[-0.126,-0.055,0.001,0.001],
		[-0.096,-0.056,0.112,0.086],
		[-0.048,-0.066,0.18,0.143],
		[0.012,-0.064,0.226,0.181],
		[0.05,-0.062,0.224,0.178],
		[0.109,-0.039,0.185,0.145],
	],0.78);

	// Nested flame-shaped inlays follow the breast on both sides.
	for (const side of [-1,1]) {
		function leaf(material, scale, offset, light) {
			material.sheet(miniature ? 6 : 10,miniature ? 12 : 30,(u,v) => {
				const t = 0.24 + scale*(v-0.5)*0.3;
				const [height,reach,width,depth] = section(chofa,t);
				const angle = (2*u-1)*scale*0.76*sin(PI*v)**0.75;
				const radius = 1+offset+0.05*cos(angle*8);
				return point(reach+width*sin(angle)*radius, height,
					side*depth*cos(angle)*radius, light*(0.62+0.38*sin(PI*u)));
			},false,miniature && side < 0);
		}
		leaf(bronze,1,0.035,0.78);
		leaf(gold,0.85,0.085,1);
		leaf(glaze,0.64,0.13,0.57);
		leaf(gold,0.34,0.18,1);
	}
}
