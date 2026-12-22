// A sunbird in vermilion lacquer and repoussé gold. Model coordinates are
// in metres. Each group keeps its own pivot and a single set of buffers.
export const info = { name: "The Vermilion Roc", track: "The Sun Has Talons", bpm: 164, color: "#ff6633" };

const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
attribute vec2 uv,uv2;
uniform mat4 world,worldViewProjection;
varying vec4 pigment;
varying vec3 N,P;
varying vec2 coords,kind;
void main(){
 gl_Position=worldViewProjection*vec4(position,1.);
 P=(world*vec4(position,1.)).xyz;
 N=mat3(world)*normal;
 pigment=color; coords=uv; kind=uv2;
}`;

const fragmentSource = `
precision highp float;
uniform vec3 eye;
uniform float pulse;
varying vec4 pigment;
varying vec3 N,P;
varying vec2 coords,kind;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float wave(float phase){
 return sin(phase)*exp(-.4*fwidth(phase));
}
void main(){
 vec3 V=normalize(eye-P), n=normalize(N);
 if(dot(n,V)<0.) n=-n;
 vec3 light=normalize(vec3(-.56,.81,.64));
 float u=coords.x,t=coords.y;
 float f=kind.x;
 vec3 c=pigment.rgb;
 float metal=pigment.w;
 float shine=.0;
 float grain=hash(floor(coords*vec2(232.,557.)))-.5;
 if(f>1.5){
  // A rose cut over an iris. The fibres below the glass slide against
  // the facets as the head turns. The small gems have the same cut.
  vec3 facet=normalize(cross(dFdx(P),dFdy(P)));
  if(dot(facet,V)<0.) facet=-facet;
  vec3 R=reflect(-V,facet);
  vec2 uv=coords+.09*(V.xy-facet.xy);
  float r=length(uv),ph=atan(uv.y,uv.x+.000001);
  float cell=hash(floor(facet.xy*77.));
  float glint=pow(max(0.,dot(R,light)),30.);
  float window=pow(max(0.,dot(R,normalize(vec3(.78,.49,-.22)))),30.);
  float silk=.27*wave(71.*ph+6.*r)+.16*wave(90.*ph-13.*r)+.17*wave(139.*ph+11.*r);
  float star=pow(abs(cos(ph*8.+1.3*r)),8.);
  vec3 gem=c*(.13+.56*cell+.64*star+.19*silk);
  if(f>2.5){
   uv.x+=.068*kind.y;
   float iris=length(uv*vec2(1.34,1.));
   float inner=exp(-7.*abs(iris-.50));
   gem=mix(gem*.19,c*(.37+.37*cell+silk+.22*star),1.-smoothstep(.31,.97,r));
   gem+=vec3(.51,.83,.59)*inner*(1.+silk)*pulse;
   gem*=.21+.79*(1.-smoothstep(.74,1.,r));
   float pupil=length(uv*vec2(1.6,1.));
   gem=mix(vec3(.001,.006,.017),gem,smoothstep(.44-.06*pulse,.46-.06*pulse,pupil));
  }
  // The polished outer surface also reflects a broader, softer
  // patch of sky than the individual facets beneath.
  vec3 gloss=reflect(-V,n);
  vec3 sky=normalize(vec3(.13,.65,.78));
  gem+=vec3(1.,1.28,1.49)*pow(max(0.,dot(gloss,sky)),61.);
  gem+=vec3(.53,.96,1.)*(.02+.4*pow(1.-max(0.,dot(facet,V)),3.))*(.23+cell);
  gem+=vec3(1.3,1.8,2.1)*(glint+window+.2*pow(max(0.,R.y),8.));
  gl_FragColor=vec4(gem,1.);return;
 }
 if(f>.5){
  // Paired vanes with individual barbs, notches and a gold rachis.
  float a=abs(u);
  float phi=(t-.092*a-.11*a*a+.006*sin(t*14.))*211.;
  float tooth=wave(phi)+.62*wave(phi*2.54)+.42*wave(phi*5.21);
  c*=.88+.085*tooth+.065*grain+.15*wave(phi*.31);
  float mid=1.-smoothstep(.018,.045+.014*(1.-t),a);
  c=mix(c,vec3(1.,.56,.16)*(.24+.65*t),mid*.89);
  metal+=.32*mid;
  if(kind.y>.5){
   float edge=smoothstep(.80,.99,a);
   float line=1.-smoothstep(.008,.021,abs(t-.76-.075*a*a));
   c=mix(c,vec3(1.,.56,.124),.69*line+.4*edge);
   shine=.21*edge+.33*line+.75*pow(t,7.);
  }
 }else{
  c*=.96+.13*grain+.05*wave(u*34.+sin(t*40.))+.06*wave(t*37.+u*4.);
 }
 vec3 R=reflect(-V,n);
 float sky=.46+.47*n.y;
 float lambert=.27+.35*sky+.76*max(0.,dot(n,light));
 float rim=pow(1.-clamp(dot(n,V),0.,1.),3.);
 float spec=pow(max(0.,dot(R,light)),36.)+.52*pow(max(0.,dot(R,normalize(vec3(.74,.6,-.38)))),22.);
 float band=pow(max(0.,.5+.5*sin(6.*R.y+2.*R.x)),6.);
 vec3 gold=mix(vec3(.81,.88,1.),vec3(1.,.73,.34),metal);
 vec3 lit=c*lambert+gold*(.04+.42*metal)*(rim+.43*band+2.4*spec);
 lit+=c*(shine*pulse+.17*metal*band);
 gl_FragColor=vec4(lit,1.);
}`;

const { sin, cos, PI, abs, pow } = Math;
const tau = PI*2;
const ink = [0.009, 0.006, 0.027, 0.12], wine = [0.137, 0.008, 0.026, 0.03], red = [0.64, 0.018, 0.025, 0.08],
	scarlet = [0.99, 0.066, 0.014, 0.11], copper = [0.47, 0.111, 0.013, 0.59], gold = [1.0, 0.464, 0.067, 0.8],
	amber = [1.0, 0.27, 0.017, 0.39], pale = [1.0, 0.733, 0.31, 0.73], blue = [0.009, 0.066, 0.109, 0.24],
	ocean = [0.005, 0.42, 0.53, 0.23], ice = [0.017, 1.05, 1.24, 0.17];
const mix = (a, b, t) => a.map((x, i) => x+(b[i]-x)*t);
const shift = (p, x, y, z) => [p[0]+x, p[1]+y, p[2]+z];

// Catmull-Rom interpolation also carries radii and pigment through a bend.
function sample(points, t) {
	const f = Math.min(1, Math.max(0, t))*(points.length-1), i = Math.min(points.length-2, Math.floor(f)), u = f-i;
	const a = points[i ? i-1 : 0], b = points[i], c = points[i+1], d = points[i+2] || c;
	return b.map((v, j) => v+0.5*u*(c[j]-a[j]+u*(2*a[j]-5*v+4*c[j]-d[j]+u*(3*(v-c[j])+d[j]-a[j]))));
}

export async function buildGuardian(scene) {
	const {Mesh, TransformNode, VertexData, Vector3, ShaderMaterial} = BABYLON;
	const mat = new ShaderMaterial("Sunbird", scene, {vertexSource, fragmentSource}, {
		attributes: ["position", "normal", "color", "uv", "uv2"], uniforms: ["world", "worldViewProjection", "eye", "pulse"]
	});
	mat.backFaceCulling = false;
	mat.onBindObservable.add(() => mat.getEffect().setVector3("eye", scene.activeCamera.globalPosition));
	const root = new TransformNode("Vermilion Roc", scene);
	root.setEnabled(false);
	const motions = [];
	let tick = performance.now();
	async function rest() {
		if (performance.now()-tick<6) return;
		if (globalThis.scheduler?.yield) await scheduler.yield();
		else await new Promise(resolve => setTimeout(resolve, 0));
		tick = performance.now();
	}

	// Draw in one shared coordinate frame, converting to joint space as
	// vertices are emitted. Only the joint moves on subsequent frames.
	function part(name, parent, origin = [0, 0, 0]) {
		const pivot = new TransformNode(name, scene);
		pivot.parent = parent.pivot || parent;
		const offset = parent.origin || [0, 0, 0];
		pivot.position.set(...origin.map((x, i) => x-offset[i]));
		const data = new VertexData();
		const pos = data.positions = [], idx = data.indices = [], col = data.colors = [], uv = data.uvs = [], kinds = data.uvs2 = [];
		function point(p, c, shade, u, t, f = 0, k = 0) {
			pos.push(p[0]-origin[0], p[1]-origin[1], p[2]-origin[2]);
			col.push(c[0]*shade, c[1]*shade, c[2]*shade, c[3]);
			uv.push(u, t);
			kinds.push(f, k);
		}
		function rings(rows, sides, row) {
			for (let i = 0; i<=rows; i++) {
				const start = pos.length/3;
				const section = row(i/rows, i);
				for (let j = 0; j<sides; j++) {
					section(tau*j/sides, j);
					if (i) {
						const a = start+j, b = start+(j+1)%sides;
						idx.push(a-sides, b-sides, b, a-sides, b, a);
					}
				}
			}
		}
		function oval(p, r, c, tilt = 0, cut = 0, sides = 24) {
			const s = sin(tilt), q = cos(tilt);
			rings(cut ? 9 : Math.round(sides*0.65), sides, (t, i) => (a) => {
				a += cut ? PI*(i%2)/sides : 0;
				const x = cos(a)*sin(t*PI), y = sin(a)*sin(t*PI), z = -cos(t*PI);
				const v = shift(p, r[0]*x*q-r[1]*y*s, r[1]*y*q+r[0]*x*s, r[2]*z);
				if (cut) point(v, c, 1, x, y, cut, Math.sign(p[0]));
				else point(v, c, 0.72+0.23*y+0.18*z, a, t);
			});
		}
		function sweep(path, colour, sides = 12, steps = 4, flutes = 0) {
			let across = Vector3.Right();
			const rows = (path.length-1)*steps;
			rings(rows, sides, (t) => {
				const p = sample(path, t), a = sample(path, Math.max(0, t-0.001)), b = sample(path, Math.min(1, t+0.001));
				const axis = Vector3.FromArray(b).subtract(Vector3.FromArray(a)).normalize();
				if (abs(Vector3.Dot(axis, across))>0.998) across = Vector3.Up();
				const depth = Vector3.Cross(axis, across).normalize();
				across = Vector3.Cross(depth, axis).normalize();
				const c = typeof colour === "function" ? colour(t) : colour;
				return angle => {
					const flute = 1+flutes*cos(9*angle);
					const x = cos(angle)*flute*Math.max(0.0001, p[3]);
					const y = sin(angle)*flute*Math.max(0.0001, p[4]??p[3]);
					const v = shift(p, x*across.x+y*depth.x, x*across.y+y*depth.y, x*across.z+y*depth.z);
					point(v, c, 0.84+0.13*sin(PI*t)+flutes*0.71*cos(9*angle), angle, t);
				};
			});
		}
		function trunk(profile, colour) {
			rings((profile.length-1)*4, 32, t => {
				const [y, w, z, d] = sample(profile, t);
				return a => point([w*sin(a), y, z+d*cos(a)], colour, 0.69+0.24*t, a, t);
			});
		}
		function feather(path, width, palette, long = false, depth = 0.24, slant = 0, angle = 0) {
			const rows = long ? 35 : 14;
			rings(rows, long ? 18 : 12, t => {
				const p = sample(path, t);
				const [x, y, z0] = sample(path, Math.max(0, t-0.001)), [u, v, z1] = sample(path, Math.min(1, t+0.001));
				const axis = new Vector3(u-x, v-y, z1-z0).normalize();
				const widthAxis = Vector3.Cross(axis, new Vector3(sin(angle), 0, cos(angle))).normalize();
				const face = Vector3.Cross(widthAxis, axis);
				const spread = width*pow(Math.max(0.00001, sin(PI*pow(t, 0.89))), long ? 1.11 : 0.72)*(1.06-0.22*t);
				const c = sample(palette, t);
				return a => {
					const w = cos(a), h = sin(a), d = abs(w);
					const notch = long && t>0.4 && t<0.95 && d>0.84 ? 1-0.24*pow(Math.max(0, sin(t*52+2*slant+w)), 12) : 1;
					const k = spread*w*notch;
					const z = spread*(depth*h*(0.44+0.56*pow(1-d, 2))+slant*w-0.24*d*d);
					point(shift(p, widthAxis.x*k+face.x*z, widthAxis.y*k+face.y*z, widthAxis.z*k+face.z*z), c, (0.47+0.53*sin(PI*t*0.81))*(1-0.27*d), w, t, 1, long ? 1 : 0);
				};
			});
		}
		function finish() {
			const mesh = new Mesh(name+" plumage", scene);
			data.normals = new Float32Array(pos.length);
			VertexData.ComputeNormals(pos, idx, data.normals);
			// Keep the same compact buffers on the mesh and in the builder.
			// The temporary growable arrays can go once the part is finished.
			for (const key of ["positions", "colors", "uvs", "uvs2"]) {
				const values = data[key];
				data[key] = new Float32Array(values);
				values.length = 0;
			}
			data.indices = data.positions.length<65536*3 ? new Uint16Array(idx) : new Uint32Array(idx);
			idx.length = 0;
			data.applyToMesh(mesh);
			mesh.material = mat;
			mesh.parent = pivot;
			mesh.isPickable = false;
			mesh.hasVertexAlpha = false;
		}
		return {origin, pivot, oval, sweep, trunk, feather, finish};
	}

	const body = part("Breast", root);
	const profile = [
		[0.87, 0.014, -0.83, 0.02], [1.23, 0.45, -0.64, 0.53], [1.59, 0.64, -0.41, 0.8],
		[1.95, 0.78, -0.16, 0.914], [2.31, 0.943, 0, 1.032], [2.67, 1.024, 0.085, 1.078],
		[3.03, 1, 0.172, 1.025], [3.39, 0.875, 0.302, 0.877], [3.75, 0.672, 0.52, 0.701], [4.11, 0.182, 0.684, 0.1]
	];
	body.trunk(profile, wine);
	// Layer the scallops outwards so each tip overlaps the base of the
	// row below it, all the way around the curved back and breast.
	for (let i = 0; i<8; i++) {
		const n = 14+Math.min(i, 4)*4;
		for (let j = 0; j<n; j++) {
			const a = (j+0.5*(i%2))*tau/n;
			const path = (row, offset) => {
				const [y, w, z, d] = sample(profile, (row+i)/9);
				return [(w+offset)*sin(a), y+0.076*abs(sin(a)), z+(d+offset)*cos(a)];
			};
			const band = i === 4 ? [wine, red, scarlet, amber] : [wine, red, i%3 ? scarlet : copper];
			body.feather([path(3.01, -0.12), path(2.2, 0.018), path(1.45, 0.128), path(0.79, 0.153)], 0.219, band, false, 0.43, 0.094, a);
		}
		await rest();
	}
	for (const s of [-1, 1]) {
		// Collar sweeps up into the shoulders from a central pectoral.
		for (let i = 0; i<8; i++) {
			const t = i/8, x = 0.11+t*0.89;
			body.feather([[s*x, 3.41, 1.19-t*t*0.47],
				[s*(x+0.13), 3.04+0.36*t, 1.32-0.38*t*t],
				[s*(x+0.25), 2.4+0.85*t, 1.15-0.51*t*t]], 0.146, [wine, blue, ocean, gold], false, 0.4);
		}
		for (let j = 0; j<3; j++) {
			const y = 2.86+j*0.084;
			body.sweep([[0, y, 1.31, 0.059],
				[s*0.5, y+0.153, 1.25, 0.048],
				[s*0.92, y+0.47, 0.75, 0.04],
				[s*0.72, y+0.5, -0.3, 0.005]], j === 1 ? copper : gold, 12, 6);
		}
		const chain = [];
		for (let j = 0; j<=9; j++) {
			const a = (j-1)/7;
			const bead = [s*(0.22+0.63*a), 3.04+0.34*a*a, 1.38-0.37*a*a];
			chain.push([...bead, 0.019]);
			if (j>0 && j<9) body.oval(bead, [0.046, 0.052, 0.05], pale, 0, 0, 10);
		}
		body.sweep(chain, gold, 8, 2);
	}
	body.oval([0, 2.91, 1.36], [0.299, 0.376, 0.119], gold);
	body.oval([0, 2.91, 1.433], [0.24, 0.306, 0.13], ink);
	body.oval([0, 2.91, 1.49], [0.209, 0.285, 0.152], ocean, 0, 2);
	body.finish();

	// The train draws out the silhouette below the feet and trails into water.
	for (let i = -6; i<=6; i++) {
		const tail = part("Train", body, [0, 1.74, -0.58]), s = Math.sign(i), a = i/6;
		tail.feather([[0.23*a, 1.89, -0.42],
			[1.25*a, 1.17, -1.14],
			[2.54*a, 0.44, -1.55+0.44*a*a],
			[2.78*a+0.26*s, -0.66+1.08*pow(a, 4), -1.33+0.47*a*a]],
			0.36, i%3 === 0 ? [wine, blue, ocean, gold] : [wine, red, scarlet, amber, gold], true, 0.23, 0.16*a);
		tail.finish();
		motions.push(t => {
			tail.pivot.rotation.z = 0.08*sin(2*t+i*0.46);
			tail.pivot.rotation.x = 0.16*cos(1.4*t+i*0.33);
		});
	}
	await rest();

	for (const s of [-1, 1]) {
		const wing = part("Wing", body, [s*0.71, 3.13, 0.04]);
		const hand = part("Wrist", wing, [s*2.05, 3.91, -0.25]);
		wing.sweep([[s*0.37, 3.08, 0.18, 0.35],
			[s*1.03, 3.38, 0.12, 0.44],
			[s*1.45, 3.42, -0.05, 0.39],
			[s*2.25, 4.08, -0.23, 0.32],
			[s*2.56, 4.3, -0.36, 0.05]], red, 24, 6);
		// Fan of primaries. Their tips spread from the high leading edge into
		// a concave trailing edge, with a separate arc of shorter secondaries.
		const tips = [
			[2.18, 5.54], [2.88, 5.76], [3.56, 5.61], [4.12, 5.41],
			[4.51, 5.04], [4.71, 4.54], [4.7, 3.98], [4.56, 3.41],
			[4.22, 2.97], [3.95, 2.57], [3.57, 2.26], [3.1, 1.99], [2.68, 1.84],
			[2.32, 1.69], [1.9, 1.59], [1.55, 1.54]
		];
		for (let i = 0; i<tips.length; i++) {
			const [x, y] = tips[i];
			const h = i/15;
			const r = [s*(2.22-0.97*h*h), 4.02-0.87*h, -0.28+0.34*h];
			const tip = [s*x, y, -0.14-0.53*sin(PI*h)];
			const arc = [r, shift(mix(r, tip, 0.38), s*(0.08+0.13*h), 0.05+0.12*h, 0.123), shift(mix(r, tip, 0.76), s*0.05, -0.17, -0.103), tip];
			(i<10 ? hand : wing).feather(arc, 0.345-0.06*h, [wine, scarlet, amber, gold, pale], true, 0.272, -s*0.205);
			if (i%5 === 0) await rest();
		}
		for (let i = 0; i<18; i++) {
			const h = i/17;
			const [x, y] = sample(tips, h);
			const r = [s*(2.06-1.04*h*h), 4.03-0.86*h, -0.16+0.47*h];
			const end = mix(r, [x*s, y, -0.17], 0.627);
			(i<11 ? hand : wing).feather([r, shift(mix(r, end, 0.49), 0.13*s, 0.096, 0.15), end], 0.285, [wine, red, scarlet, amber, copper], true, 0.3, -s*0.2);
		}
		await rest();
		for (let i = 0; i<16; i++) {
			const h = i/15;
			const [x, y] = sample(tips, h);
			const r = [s*(1.99-1.13*h), 4.02-0.78*h, 0.04+0.38*h];
			const end = mix(r, [x*s, y, 0.07], 0.436);
			(i<9 ? hand : wing).feather([r, shift(mix(r, end, 0.6), 0.19*s, 0.04, 0.15), end], 0.245, [ink, blue, ocean, blue, gold], false, 0.32, -s*0.21);
		}
		for (let i = 0; i<12; i++) {
			const h = i/11;
			const r = [s*(0.69+1.35*h), 3.29+0.52*h, 0.47-0.19*h];
			wing.feather([r, shift(r, s*0.44, 0.07+0.2*h, 0), shift(r, s*(0.37+0.51*h), -0.77+0.75*h, -0.21)], 0.24, [red, scarlet, gold, amber], false, 0.39, -s*0.18);
			wing.feather([r, shift(r, s*0.23, 0.37+0.07*h, -0.04), shift(r, s*0.25, 0.65+0.47*h, -0.17)], 0.19, [wine, red, scarlet, gold], false, 0.41, -s*0.12);
		}
		for (let j = 0; j<3; j++) {
			const y = 3.15+j*0.088;
			wing.sweep([[s*0.69, y+0.04, 0.51, 0.12],
				[s*1.46, y+0.19, 0.49, 0.062],
				[s*2.16, y+0.64, 0.34, 0.048],
				[s*2.32, y+1.04, 0.14, 0.028],
				[s*2.29, y+1.32, 0.02, 0.001]], j === 1 ? copper : gold);
		}
		for (let j = 0; j<11; j++) {
			const h = j/10;
			const p = [s*(0.65+1.49*h), 3.43+0.54*h, -0.142-0.38*h];
			wing.feather([shift(p, -0.21*s, 0.18, 0.144), p, shift(p, 0.29*s, -0.16, -0.176), shift(p, 0.54*s, -0.66+0.29*h, -0.265)], 0.267, [wine, red, scarlet, gold], false, 0.31, -0.15*s, PI);
		}
		wing.oval([s*1.49, 3.46, 0.567], [0.209, 0.284, 0.092], gold, s*0.58);
		wing.oval([s*1.49, 3.46, 0.614], [0.155, 0.216, 0.087], ocean, s*0.58, 2);
		wing.finish();
		hand.finish();
		motions.push((t, surge, beat) => {
			const phase = beat+0.065*s;
			wing.pivot.rotation.z = s*(-0.046+0.131*cos(phase)+0.062*surge);
			wing.pivot.rotation.y = s*(0.035+0.227*sin(phase)-0.16*surge);
			wing.pivot.rotation.x = -0.089*sin(phase+0.7);
			hand.pivot.rotation.z = s*(-0.043+0.152*cos(phase-0.79)+0.077*surge);
			hand.pivot.rotation.y = s*0.135*sin(phase-0.88);
		});
		await rest();
	}

	const head = part("Nape", body, [0, 3.61, 0.84]);
	const jaw = part("Mandible", head, [0, 3.56, 1.65]);
	head.sweep([[0, 3.2, 0.86, 0.24, 0.31],
		[0, 3.51, 0.99, 0.61, 0.63],
		[0, 3.88, 1.01, 0.727, 0.733],
		[0, 4.28, 0.95, 0.655, 0.665],
		[0, 4.56, 0.86, 0.37, 0.48],
		[0, 4.67, 0.86, 0.004, 0.02]], red, 40, 6);
	// Two nested bills. The front of the upper bill turns sharply down
	// over the lower, graduating from gold to dark horn at the point.
	head.sweep([[0, 3.7, 1.46, 0.41, 0.18],
		[0, 3.73, 1.78, 0.318, 0.239],
		[0, 3.71, 2.02, 0.216, 0.238],
		[0, 3.62, 2.19, 0.152, 0.158],
		[0, 3.46, 2.29, 0.093, 0.102],
		[0, 3.28, 2.254, 0.032, 0.051],
		[0, 3.22, 2.177, 0.002, 0.002]], t => sample([copper, gold, gold, amber, copper, ink, ink], t), 28, 6);
	jaw.sweep([[0, 3.545, 1.31, 0.33, 0.136],
		[0, 3.48, 1.68, 0.289, 0.137],
		[0, 3.415, 1.93, 0.221, 0.092],
		[0, 3.475, 2.16, 0.015, 0.006]], t => mix(copper, ink, t*t), 24);
	jaw.sweep([[0, 3.52, 1.42, 0.33, 0.093], [0, 3.56, 1.78, 0.265, 0.073], [0, 3.52, 2.088, 0.08, 0.003]], ink, 20);
	jaw.sweep([[0, 3.545, 1.42, 0.185, 0.109], [0, 3.61, 1.72, 0.176, 0.066], [0, 3.58, 2.02, 0.02, 0.004]], wine);
	for (const s of [-1, 1]) {
		head.oval([s*0.201, 3.825, 2.034], [0.049, 0.03, 0.041], ink, -s*0.36, 0, 16);
		// A back-swept ruff with flame-shaped ears.
		for (let i = 0; i<14; i++) {
			const h = i/13, y = 3.44+h*0.79;
			const p = [s*(0.42+0.083*sin(h*PI)), y, 1.39-h*0.11];
			head.feather([p, shift(p, s*0.33, 0.07, -0.17), shift(p, s*(0.54+0.24*sin(PI*h)), 0.85*h-0.53, -0.52), shift(p, s*(0.48+0.28*sin(PI*h)), 1.52*h-0.83, -0.91)], 0.18, i%4 ? [wine, red, scarlet, amber] : [wine, scarlet, gold, pale], false, 0.45, s*0.23);
		}
		head.sweep([[s*0.34, 3.56, 1.49, 0.115],
			[s*0.695, 3.8, 1.44, 0.165],
			[s*0.965, 4.29, 0.99, 0.13],
			[s*1.074, 4.66, 0.72, 0.066],
			[s*1.01, 4.865, 0.54, 0.001]], t => mix(amber, gold, t), 16, 5, 0.09);
		const centre = [s*0.394, 3.921, 1.632];
		const tilt = s*0.385;
		head.oval(centre, [0.39, 0.277, 0.165], ink, tilt);
		head.oval(shift(centre, 0, 0.003, 0.056), [0.335, 0.217, 0.144], copper, tilt);
		head.oval(shift(centre, 0, 0.002, 0.078), [0.317, 0.212, 0.15], ink, tilt);
		head.oval(shift(centre, 0, 0, 0.099), [0.273, 0.177, 0.149], ice, tilt, 3, 24);
		// The arc of the lower lid continues back towards the temple.
		head.sweep([[s*0.17, 3.717, 1.757, 0.04],
			[s*0.4, 3.684, 1.704, 0.049],
			[s*0.71, 3.81, 1.641, 0.038],
			[s*0.876, 4.125, 1.393, 0.014],
			[s*0.94, 4.241, 1.191, 0.001]], gold, 12, 4);
		const brow = [[s*0.018, 3.934, 1.793, 0.046],
			[s*0.242, 4.072, 1.794, 0.094],
			[s*0.544, 4.2, 1.693, 0.112],
			[s*0.822, 4.337, 1.406, 0.092],
			[s*1.067, 4.694, 1.086, 0.061],
			[s*1.055, 5.043, 0.907, 0.001]];
		head.sweep(brow, gold, 20, 6, 0.06);
		head.sweep(brow.map(([x, y, z, r]) => [x, y+0.134, z-0.081, r*0.65]), scarlet, 16);
		for (let j = 1; j<8; j++) {
			const [x, y, z, r] = sample(brow, j/10);
			head.oval([x, y, z+r], [0.025, 0.025, 0.019], pale, 0, 0, 10);
		}
		await rest();
	}

	for (let i = 0; i<14; i++) {
		const a = 1.87+i*0.2;
		const p = [0.738*sin(a), 4.057, 1.023+0.756*cos(a)];
		head.feather([shift(p, 0, 0.37, 0.177), p, shift(p, 0.094*sin(a), -0.28, -0.014), shift(p, 0.087*sin(a), -0.75, -0.263)], 0.211, [wine, red, scarlet, copper], false, 0.32, 0.16, a);
	}
	// Five stepped bands on a high tapered crown, edged in lotus buds.
	const rings = [[4.23, 0.624],
		[4.31, 0.653],
		[4.388, 0.639],
		[4.496, 0.58],
		[4.555, 0.632],
		[4.616, 0.499],
		[4.75, 0.414],
		[4.812, 0.46],
		[4.873, 0.329],
		[4.96, 0.269],
		[5.04, 0.308],
		[5.11, 0.191],
		[5.21, 0.163],
		[5.265, 0.202],
		[5.336, 0.091],
		[5.48, 0.061],
		[5.787, 0.001]];
	head.sweep(rings.map(([y, r]) => [0, y, 0.911-0.19*(y-4.23), r]), t => sample([copper, gold, red, gold, copper, gold, amber, pale], t), 45, 3, 0.042);
	for (let i = 0; i<16; i++) {
		const a = i*tau/16;
		const p = (radius, y, d) => [radius*sin(a), y, 0.911+radius*cos(a)-0.19*(y-4.23), d];
		head.sweep([p(0.574, 4.302, 0.085), p(0.642, 4.434, 0.112), p(0.64, 4.603, 0.063), p(0.664, 4.736+(i%2)*0.148, 0.001)], gold, 12, 4, 0.066);
		head.oval(p(0.723, 4.461).slice(0, 3), [0.054, 0.083, 0.054], i%2 ? red : ocean, 0, 2, 10);
		head.sweep([p(0.343, 4.68, 0.07), p(0.405, 4.789, 0.08), p(0.426, 4.999, 0.002)], gold, 10, 4, 0.054);
	}
	for (const s of [-1, 1]) {
		head.sweep([[0, 4.007, 1.796, 0.024],
			[s*0.18, 4.236, 1.737, 0.047],
			[s*0.142, 4.45, 1.674, 0.048],
			[s*0.041, 4.668, 1.599, 0.039],
			[s*0.059, 4.84, 1.48, 0.002]], gold, 12);
	}
	head.oval([0, 4.285, 1.672], [0.179, 0.268, 0.102], ink);
	head.oval([0, 4.288, 1.727], [0.143, 0.228, 0.105], ocean, 0, 2, 17);
	head.finish();
	jaw.finish();
	await rest();

	for (const s of [-1, 1]) {
		const leg = part("Thigh", body, [s*0.568, 1.935, 0.21]);
		const foot = part("Foot", leg, [s*0.88, 1.18, 0.892]);
		leg.sweep([[s*0.446, 2.28, 0.03, 0.24],
			[s*0.737, 1.895, 0.44, 0.438],
			[s*0.893, 1.657, 0.711, 0.412],
			[s*0.866, 1.368, 0.736, 0.228],
			[s*0.896, 1.208, 0.883, 0.147]], wine, 26, 5);
		for (let j = 0; j<15; j++) {
			const a = j*tau/15;
			const p = [s*0.86+0.486*sin(a), 1.739, 0.662+0.448*cos(a)];
			const ridge = shift(p, 0.03*s, -0.33, 0.147);
			leg.feather([shift(p, -0.196*s, 0.439, -0.243), p, ridge, shift(ridge, 0.091*s-0.13*sin(a), -0.388, -0.16*cos(a))], 0.214, [wine, red, scarlet, copper], false, 0.56, 0.134, a);
			leg.feather([shift(p, -0.21*s, 0.63, -0.32), shift(p, -0.081*s, 0.285, -0.075), shift(p, 0.084*sin(a), -0.088, 0.11+0.103*cos(a))], 0.203, [wine, red, amber], false, 0.41, 0.102, a);
		}
		leg.sweep([[s*0.887, 1.458, 0.742, 0.138],
			[s*0.868, 1.295, 0.819, 0.191],
			[s*0.89, 1.18, 0.894, 0.168],
			[s*0.904, 1.081, 0.991, 0.163]], gold, 16, 4, 0.072);
		foot.sweep([[s*0.871, 1.267, 0.82, 0.164],
			[s*0.909, 1.024, 1.127, 0.174],
			[s*0.919, 0.851, 1.387, 0.235],
			[s*0.926, 0.798, 1.581, 0.131]], copper, 18, 5, 0.06);
		for (let j = 0; j<5; j++) foot.oval([s*0.91, 1.164-0.074*j, 1.043+0.114*j], [0.164+0.008*j, 0.106, 0.13], j === 1 ? blue : gold, 0, 0, 16);
		// Hinged, scalloped ankle cuffs above the armoured toes.
		for (let i = 0; i<12; i++) {
			const a = tau*i/12;
			const x = s*0.89+0.18*sin(a);
			const y = 1.127+0.135*cos(a);
			const z = 1.014+0.124*cos(a);
			foot.sweep([[x, y+0.105, z-0.08, 0.031],
				[x, y, z, 0.066],
				[x, y-0.125, z+0.088, 0.044],
				[x, y-0.181, z+0.127, 0.004]], i%2 ? copper : gold, 10, 3);
			if (i%2 === 0) foot.oval([x+0.038*sin(a), y+0.037*cos(a), z+0.042*cos(a)], [0.04, 0.053, 0.04], ocean, 0, 2, 10);
		}
		for (let i = -1; i<=1; i++) {
			const x = 0.908+0.302*i, z = 1.98-0.236*abs(i);
			const toe = [[s*(0.909+i*0.107), 0.833, 1.38, 0.129],
				[s*(x-0.102*i), 0.794, 1.595, 0.132],
				[s*x, 0.823, z, 0.119],
				[s*(x+i*0.037), 0.727, z+0.172, 0.089]];
			foot.sweep(toe, t => mix(copper, gold, sin(PI*t)), 14, 5, 0.088);
			for (let j = 1; j<=6; j++) {
				const [x, y, z, r] = sample(toe, j/7);
				foot.oval([x, y+0.037, z], [r*0.964, r*0.92, r*0.69], j%2 ? amber : gold, 0, 0, 12);
			}
			foot.sweep([[s*x, 0.792, z+0.086, 0.113],
				[s*(x+0.069*i), 0.701, z+0.226, 0.104],
				[s*(x+0.066*i), 0.51, z+0.281, 0.068],
				[s*(x+0.015*i), 0.356, z+0.197, 0.038],
				[s*(x-0.039*i), 0.284, z+0.053, 0.001]], t => sample([copper, ink, ink, blue, ink], t), 18, 5, 0.04);
		}
		foot.sweep([[s*0.78, 0.816, 1.337, 0.107],
			[s*0.681, 0.661, 1.164, 0.096],
			[s*0.69, 0.47, 1.086, 0.056],
			[s*0.721, 0.343, 1.166, 0.002]], t => mix(copper, ink, t), 13);
		leg.finish();
		foot.finish();
		motions.push((t, surge, beat) => {
			leg.pivot.rotation.x = -0.139*s+0.064*sin(beat-0.8*s)-0.189*surge;
			leg.pivot.rotation.z = 0.061*s*cos(beat);
			foot.pivot.rotation.x = 0.073*s+0.078*sin(beat-1.2)+0.159*surge;
			foot.pivot.rotation.y = s*(0.076+0.074*cos(beat+0.54));
		});
		await rest();
	}
	const triangles = root.getChildMeshes().reduce((sum, m) => sum+m.getTotalIndices()/3, 0);
	function animate(t, surge = 0) {
		const phase = t*tau*info.bpm/(60*4)+0.13*sin(t*1.27);
		const call = pow(Math.max(0, sin(t*1.06+1.37)), 13);
		body.pivot.position.y = -0.113*cos(phase-0.8)+0.127*surge;
		body.pivot.rotation.x = 0.027*sin(phase)-0.046*surge;
		body.pivot.rotation.z = 0.027*sin(0.97*t);
		head.pivot.rotation.x = 0.089+0.042*sin(phase+0.35)-0.181*call+0.113*surge;
		head.pivot.rotation.y = 0.138*sin(t*1.67)+0.056*sin(t*2.21)-0.039;
		head.pivot.rotation.z = 0.056*sin(t*1.48)-body.pivot.rotation.z;
		jaw.pivot.rotation.x = 0.015+0.045*sin(t*3.25)+0.32*call+0.17*surge;
		mat.setFloat("pulse", 0.79+0.34*surge+0.14*cos(t*5.2));
		for (const move of motions) move(t, surge, phase);
	}
	animate(0);
	return {root, triangles, animate};
}
