// The flower wings, claws and head turn about their own sockets.
// Coordinates are in metres with +Z toward the garden.
export const info = {
	name: "Orchid Reaper",
	track: "Toccata for Two Blades",
	bpm: 164,
	color: "#f53f88",
};

const { sin, cos, PI, pow, abs, exp } = Math;
const turn = PI * 2;
const mix = (a, b, t) => a * (1 - t) + b * t;
const blend = (a, b, t) => a.map((n, i) => mix(n, b[i], t));
const origin = [0, 0, 0];
const dark = [.029, .009, .036], wine = [.23, .008, .063], pink = [.92, .062, .194];
const ruby = [.58, .012, .079], ivory = [.99, .8, .64], blush = [.95, .43, .42];
const gold = [.88, .407, .082], bronze = [.31, .099, .028], jade = [.016, .32, .24];
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world, worldViewProjection;
uniform vec3 eye;
varying vec3 sight, surface, local, pigment;
varying vec2 coord;
void main() {
	gl_Position = worldViewProjection*vec4(position,1.);
	sight = eye-(world*vec4(position,1.)).xyz;
	surface = mat3(world)*normal;
	pigment = color.rgb;
	local = position;
	coord = uv;
}`;
const fragmentSource = `
precision highp float;
varying vec3 sight, surface, local, pigment;
varying vec2 coord;
uniform vec3 sun;
uniform float pulse, daylight;
float hash(vec2 p){
	vec3 v=fract(p.xyx*vec3(.1021,.1137,.1057));
	v+=dot(v,v.yzx+32.37);
	return fract((v.x+v.y)*v.z);
}
float noise(vec2 p) {
	vec2 z=floor(p), f=fract(p);
	f*=f*(3.-2.*f);
	return mix(mix(hash(z),hash(z+vec2(1.,0.)),f.x),
		mix(hash(z+vec2(0.,1.)),hash(z+1.),f.x),f.y);
}
float cells(vec2 p) {
	const vec2 pitch=vec2(1.,1.732051);
	vec2 a=mod(p,pitch)-pitch*.5, b=mod(p+pitch*.5,pitch)-pitch*.5;
	vec2 c=dot(a,a)<dot(b,b) ? a:b;
	c=abs(c);
	return max(c.x,dot(c,vec2(.5,.866)));
}
float gloss(vec3 r,vec3 l,float power) {
	return pow(max(0.,dot(r,normalize(l))),power);
}
void main() {
	vec3 V=normalize(sight);
	vec3 N=normalize(surface);
	if(dot(N,V)<0.) N=-N;
	vec3 R=reflect(-V,N);
	float edge=pow(1.-max(0.,dot(N,V)),3.);
	vec3 tint=pigment;
	float spec=.52;
	vec3 bloom=vec3(0.);
#ifdef PETAL
	// Fine veins branch off broader troughs. Clusters of mulberry spots
	// grow in the pale strip just in from the ruffled outer rim.
	float t=coord.y, w=coord.x*(1.-smoothstep(.93,1.,coord.y));
	vec2 st=vec2(w,t);
	float grain=noise(st*vec2(310.,52.));
	float dapple=noise(st*vec2(12.,7.))+.28*noise(st*30.);
	float path=w*(.72+.38*t)+.008*sin(29.*t+8.*w)+.01*dapple;
	float vein=abs(sin(19.*path));
	float ribs=exp(-vein*11.)+.21*pow(abs(cos(116.*path+.22*sin(t*59.))),9.);
	float rim=max(abs(w)*.98,t);
	float fade=smoothstep(.24,1.,t+.24*dapple-.13*abs(w)-.23*ribs);
	tint=mix(vec3(.23,.002,.048),vec3(1.1,.032,.242),fade);
	tint=mix(tint,vec3(1.,.58,.57),smoothstep(.62,.91,fade-.13*dapple-.08*vein)*.93);
	float blot=noise(st*vec2(21.,18.))+.24*noise(st*vec2(87.,45.));
	float freckles=smoothstep(.91,1.04,blot)*smoothstep(.25,.6,t)*(1.-smoothstep(.78,.94,t));
	tint=mix(tint,vec3(.22,.002,.061),.88*freckles);
	tint=mix(tint,vec3(.8,.005,.136),smoothstep(.89,.985,rim+.04*dapple)*.91);
	tint=mix(tint,vec3(1.,.57,.39),smoothstep(.978,1.,rim+.031*dapple)*.86);
	tint*=pigment*(.76+.35*grain+.18*dapple-.27*ribs);
	bloom=tint*(.1+pulse*.13)*(.75+edge);
	spec=.09;
#elif defined(STONE)
	// A curved pupil seen through a faceted cornea. Internal reflections
	// move faster than the iris under changes of view.
	vec3 F=normalize(cross(dFdx(local),dFdy(local)));
	vec2 p=coord;
	float radius=length(p);
	vec3 face=normalize(cross(dFdx(sight),dFdy(sight)));
	if(dot(face,V)<0.) face=-face;
	R=reflect(-V,normalize(mix(N,face,.66)));
	vec2 ray=p+.28*F.xy*sign(F.z)+.23*R.xy;
	float a=atan(ray.y,ray.x+.0001);
	float fan=pow(abs(cos(7.*a+3.*length(ray))),6.);
	float tile=hash(floor(vec2(a*3.82,length(ray)*5.)));
	vec3 col=mix(vec3(.003,.028,.094),vec3(.009,.39,.41),.22+.64*tile);
	col+=vec3(.06,.26,.34)*fan;
	if(pigment.x>.5){
		p+=.055*R.xy;
		p.x-=pigment.y*.31*p.y;
		float phi=atan(p.y,p.x+.0001);
		float silk=.48+.22*sin(68.*phi+radius*7.)+.16*sin(149.*phi-radius*5.)+.13*sin(211.*phi);
		float pupil=abs(p.x)*4.41+pow(abs(p.y),1.61)*1.58;
		float iris=1.-smoothstep(.19,.96,radius);
		col+=vec3(.026,.67,.44)*silk*iris;
		col+=vec3(.39,1.39,1.19)*pulse*(.34+.88*silk)*exp(-2.7*abs(pupil-1.));
		col=mix(vec3(.001,.003,.016),col,smoothstep(.9,1.04,pupil));
		col*=1.-.24*smoothstep(.4,.495,cells(coord*19.))*smoothstep(.21,.8,radius);
	}
	col*=1.-.76*smoothstep(.7,1.,radius);
	col+=vec3(.04,.58,.53)*pulse*exp(-54.*abs(radius-.82));
	col+=vec3(.23,.58,.93)*edge*(.34+.52*tile);
	col+=vec3(.68,1.,.99)*(3.5*gloss(R,vec3(-.6,.86,.43),62.)+2.*gloss(R,vec3(.71,.55,-.2),121.));
	col+=vec3(.13,.25,.23)*smoothstep(.32,.44,R.y)*(.37+tile)*smoothstep(.08,.23,radius);
#else
	vec2 st=vec2(local.x+.65*local.z,local.y-.72*local.z);
	float pore=noise(st*222.);
	float stain=noise(st*15.)+.4*noise(st*52.);
	tint*=.72+.27*pore+.19*stain;
	spec*=.61+.57*pore;
#endif
#ifndef STONE
	float up=max(dot(N,normalize(vec3(-.52,.73,.59))),0.);
	float key=max(0.,dot(N,sun));
	float shade=.22+.45*up+.37*key*daylight+.21*daylight;
	vec3 col=tint*shade;
	col+=vec3(.99,.61,.5)*spec*(.8*gloss(R,vec3(-.56,.89,.65),31.)+1.63*gloss(R,sun,77.)*daylight);
	col+=vec3(.119,.24,.32)*spec*pow(max(0.,R.y),4.);
	col+=vec3(.26,.072,.113)*edge*(.4+.31*pulse);
	col+=bloom;
#endif
#ifdef DIRECT
	col=pow(max(vec3(0.),col),vec3(.4545));
#endif
	gl_FragColor=vec4(col,1.);
}`;

// Catmull-Rom interpolation through varying widths as well as positions.
function sample(values, t) {
	const u = t * (values.length - 1);
	const k = Math.min(Math.floor(u), values.length - 2), s = u - k;
	const a = values[Math.max(0, k - 1)], b = values[k], c = values[k + 1], d = values[Math.min(values.length - 1, k + 2)];
	return b.map((x, i) => x + .5 * s * (c[i] - a[i] + s * (2 * a[i] - 5 * x + 4 * c[i] - d[i] + s * (3 * (x - c[i]) - a[i] + d[i]))));
}

export async function buildGuardian(scene) {
	const { TransformNode, Vector3, VertexData, ShaderMaterial, Mesh } = BABYLON;
	const joint = (name, parent, at = origin) => {
		const node = new TransformNode(name, scene);
		node.parent = parent;
		node.position.set(...at);
		return node;
	};
	const root = joint("Orchid mantis", null);
	root.setEnabled(false);
	const motions = [];
	const materials = ["CUTICLE", "PETAL", "STONE"].map((type) => {
		const mat = new ShaderMaterial("Mantis " + type, scene, { vertexSource, fragmentSource }, {
			attributes: ["position", "normal", "uv", "color"],
			uniforms: ["world", "worldViewProjection", "eye", "sun", "pulse", "daylight"],
			defines: ["#define " + type, scene.imageProcessingConfiguration.applyByPostProcess ? "#define LINEAR_OUTPUT" : "#define DIRECT"],
		});
		mat.backFaceCulling = false;
		mat.onBindObservable.add(() => mat.getEffect().setVector3("eye", scene.activeCamera.globalPosition));
		return mat;
	});
	const sun = scene.getLightByName("sun");
	const lightDirection = new Vector3(.64, .84, .38).normalize();
	let triangles = 0;
	function section(parent) {
		const batches = [];
		function grid(layer, rows, columns, close, point) {
			let data = batches[layer];
			if (!data) {
				data = batches[layer] = new VertexData();
				for (const key of ["positions", "normals", "indices", "uvs", "colors"]) data[key] = [];
			}
			for (let i = 0; i <= rows; i++) {
				const start = data.positions.length / 3;
				for (let j = 0; j < columns; j++) {
					const u = j / (close ? columns : columns - 1);
					const [position, color, tone = 1, uv = [u, i / rows]] = point(i / rows, u);
					data.positions.push(...position);
					data.colors.push(color[0] * tone, color[1] * tone, color[2] * tone, 1);
					data.uvs.push(...uv);
					if (i && (close || j < columns - 1)) {
						const a = start + j, b = start + (j + 1) % columns;
						data.indices.push(a - columns, a, b - columns, b - columns, a, b);
					}
				}
			}
		}
		// A spine has points [x,y,z,half-width,half-depth]. Carry the
		// elliptical section around its bends without reversing the ridges.
		function spine(color, line, rows = 16, sides = 14, ribs = 0, tip = color) {
			let normal = Vector3.Forward(), across, centre, width, depth;
			grid(0, rows, sides, true, (t, u) => {
				if (!u) {
					const q = sample(line, t);
					centre = Vector3.FromArray(q);
					const a = sample(line, Math.min(1, t + .001)), b = sample(line, Math.max(0, t - .001));
					const tangent = Vector3.FromArray(a).subtract(Vector3.FromArray(b)).normalize();
					across = Vector3.Cross(tangent, normal);
					if (across.lengthSquared() < .001) across = Vector3.Cross(tangent, Vector3.Right());
					across.normalize();
					normal = Vector3.Cross(across, tangent);
					width = Math.max(.0004, q[3]);
					depth = Math.max(.0004, q[4] ?? width);
				}
				const a = turn * u;
				const f = 1 + ribs * cos(8 * a + t) + ribs * .45 * cos(13 * a - t * 2);
				const pos = centre.add(across.scale(width * f * cos(a))).add(normal.scale(depth * f * sin(a)));
				return [pos.asArray(), blend(color, tip, t * t), .86 + .14 * sin(a) + .08 * sin(t * PI) + .7 * (f - 1)];
			});
		}
		function oval(color, at, [rx, ry, rz], tilt = 0, sides = 20, stone = false, pupil = 0) {
			grid(stone ? 2 : 0, Math.round(sides * .59), sides, true, (t, u) => {
				const a = u * turn + (stone ? (Math.round(t * Math.round(sides * .59)) % 2) * PI / sides : 0);
				const x = cos(a) * sin(PI * t), y = sin(a) * sin(PI * t), z = -cos(PI * t);
				return [[at[0] + rx*x*cos(tilt) - ry*y*sin(tilt), at[1] + ry*y*cos(tilt) + rx*x*sin(tilt), at[2] + rz*z],
					stone ? [abs(pupil), pupil, 0] : color, stone ? 1 : .83 + .14 * y + .12 * z, [x, y]];
			});
		}
		function jewel(at, size, tilt = 0, pupil = 0) {
			oval(jade, at, size, tilt, pupil ? 30 : 12, true, pupil);
		}
		function finish() {
			batches.forEach((data, i) => {
				const mesh = new Mesh(parent.name + " " + materials[i].name, scene);
				VertexData.ComputeNormals(data.positions, data.indices, data.normals);
				data.applyToMesh(mesh);
				mesh.material = materials[i];
				mesh.parent = parent;
				mesh.isPickable = false;
				triangles += data.indices.length / 3;
			});
		}
		return { grid, spine, oval, jewel, finish };
	}

	// Ruffled, cupped lobes. Veins are raised above the blade and follow
	// the same folds as the membrane all the way to the curled tip.
	function petal(part, side, at, length, angle, width, lean, phase, large = false) {
		const p = (t, w) => {
			const span = width * pow(Math.max(0, sin(PI * pow(t, 1.38))), .58);
			const along = length * t - width * .18 * t * t * cos(6 * w + phase) * sin(PI * t);
			const ruffle = sin(13 * w + phase + 2 * t) + .51 * cos(26 * w + t * 5);
			const across = span * (w * (1 + .043 * sin(15 * t + phase)) + .23 * sin(t * 4 + phase));
			const curl = span * (.26 * w*w + .13 * w * cos(8 * t) + .068 * ruffle + .087 * cos(w * 18));
			return [at[0] + side * (along * cos(angle) - across * sin(angle)),
				at[1] + along * sin(angle) + across * cos(angle),
				at[2] + lean * t + curl + width * (.23 * sin(t * turn) + .055 * t * sin(t*PI) * ruffle)];
		};
		part.grid(1, large ? 62 : 29, large ? 49 : 23, false, (t, u) => {
			const w = 2 * u - 1;
			return [p(t, w), [1, .84 + .2 * sin(phase), .96], .44 + .58 * t, [w, t]];
		});
		for (const ridge of large ? [-.72, -.37, 0, .37, .72] : [0]) {
			const line = Array.from({ length: 21 }, (_, i) => {
				const t = .045 + .915 * i / 20;
				return [...p(t, ridge * (.71 + .25 * t)), (.004 + (1 - t) * (ridge ? .014 : .031)) * (large ? 1 : .61)];
			});
			part.spine(ridge ? ruby : gold, line, 38, 7, 0, blush);
		}
	}

	const body = joint("Thorax", root);
	const trunk = section(body);
	trunk.spine(dark, [[0,.53,-.96,.38],[0,1.43,-.42,.69],[0,2.17,.18,.46],[0,2.87,.62,.32],[0,3.67,1.18,.29]], 42, 40, .043, wine);
	// The overlapping ventral plates narrow toward the collar.
	for (let i = 0; i < 8; i++) {
		const t = i / 7, y = .74 + 2.52 * t, z = -.54 + 1.49 * t;
		const r = .57 + .15 * sin(t * turn) - t * .13;
		trunk.oval(wine, [0,y,z], [r,.37,r*.84], 0, 32);
		trunk.spine(i % 3 ? blush : ivory, [[0,y+.16,z+r*.54,r*.72,.17],[0,y,z+r*.79,r*.76,.23],[0,y-.28,z+r*.81,.018,.034]], 17, 22, .047, pink);
		for (const s of [-1,1]) {
			trunk.spine(i % 2 ? gold : bronze, [[0,y-.18,z+r*.93,.017],[s*r*.52,y-.04,z+r*.84,.046],[s*r*.93,y+.14,z+.16,.029],[s*r*.77,y+.28,z-.34,.004]], 18, 9);
		}
	}
	// The chest and the forelegs repeat the hooked pattern of the jaws.
	for (let i=0;i<5;i++) {
		const t=i/7, y=.74+2.52*t, z=-.54+1.49*t;
		const r=.57+.15*sin(t*turn)-t*.13;
		for (const s of [-1,1]) {
			trunk.spine(bronze,[[0,y-.175,z+r*.78+.125,.009],[s*.28*r,y-.09,z+r*.77+.221,.033],[s*.56*r,y+.023,z+r*.77+.169,.041],[s*.734*r,y+.17,z+r*.722,.003]],17,10,.047,gold);
			trunk.oval(gold,[s*.191*r,y+.057,z+r*.79+.21],[.045,.067,.033],-s*.41,11);
		}
	}
	trunk.oval(bronze,[0,2.58,1.02],[.28,.44,.21],0,32);
	trunk.jewel([0,2.59,1.17],[.194,.341,.134]);
	trunk.finish();
	const abdomen = joint("Abdomen", body, [0,1.32,-.47]);
	const back = section(abdomen);
	for (let i = 0; i < 8; i++) {
		const t = i / 7, z = -t * 2.96, y = .34*t - .49*sin(PI*t), width = .58+.36*sin(PI*t)-.31*t;
		back.oval(i % 2 ? wine : ruby, [0,y,z], [width,.83*width,.59],0,36);
		for(const s of [-1,1]) {
			back.spine(blush,[[0,y+.78*width,z,.11],[s*width*.8,y+.5*width,z-.11,.21],[s*width,y,z-.22,.105],[s*width*.85,y-width*.55,z-.44,.001]],18,12,.046,ivory);
		}
	}
	back.finish();
	const head = joint("Head", body, [0,3.93,1.11]);
	const face = section(head);
	face.spine(wine, [[0,-.69,.25,.08,.06],[0,-.53,.14,.31,.28],[0,-.07,.012,.84,.54],[0,.32,-.06,.97,.48],[0,.51,-.17,.53,.34],[0,.54,-.2,.02,.02]], 36, 52, .017, dark);
	face.spine(blush, [[0,-.61,.47,.13,.071],[0,-.34,.49,.32,.18],[0,.02,.47,.39,.21],[0,.4,.35,.34,.14],[0,.59,.13,.06,.04]], 34, 44, .035, ivory);
	face.spine(gold, [[0,-.48,.604,.012,.01],[0,-.3,.692,.038,.027],[0,-.03,.699,.074,.05],[0,.29,.631,.125,.09],[0,.66,.36,.021,.024],[0,.86,.1,.001,.001]], 26, 16, .072, bronze);
	face.jewel([0,.2,.739],[.086,.129,.059]);
	face.oval(dark,[0,-.58,.43],[.26,.13,.16]);
	for (const s of [-1,1]) {
		const p = (x, ...rest) => [s*x, ...rest];
		face.oval(bronze,p(.68,.106,.225),[.583,.452,.399],s*.44,44);
		face.oval(dark,p(.687,.102,.276),[.548,.422,.411],s*.44,40);
		face.jewel(p(.684,.102,.366),[.491,.359,.373],s*.44,s);
		face.spine(ivory,[p(.052,.013,.665,.038),p(.32,.324,.557,.126),p(.82,.573,.31,.117),p(1.159,.767,-.06,.081),p(1.32,.96,-.43,.001)],37,23,.06,pink);
		face.spine(gold,[p(.087,.018,.667,.008),p(.37,.34,.68,.03),p(.85,.586,.424,.035),p(1.16,.79,-.002,.022),p(1.29,.93,-.31,.001)],28,9);
		for(let i=0;i<4;i++){
			face.spine(i%2 ? pink:blush,[p(.31+i*.182,-.352+.159*i,.25-i*.06,.12),p(.61+i*.174,-.36+i*.149,.137-i*.076,.137),p(.96+i*.146,-.3+i*.17,-.08-i*.099,.074),p(1.1+.109*i,-.15+i*.196,-.5-i*.089,.001)],22,14,.05,ivory);
		}
		// Trace the eyelid along its tilted socket, including the row of
		// amber nodules beside the iris.
		const lower=[];
		for(let i=0;i<=18;i++) {
			const a=-2.72+i*.167;
			const x=.687+.525*cos(a)*cos(.44)-.407*sin(a)*sin(.44);
			const y=.104+.525*cos(a)*sin(.44)+.407*sin(a)*cos(.44);
			lower.push(p(x,y,.408,.042+.037*sin(PI*i/18)));
			if(i%2) face.oval(gold,p(x,y,.48),[.028,.033,.024],s*.45,12);
		}
		face.spine(ruby,lower,34,14,.067,blush);
		for(let k=0;k<4;k++) {
			face.spine(k===3 ? pink:ivory,[
				p(.986+.046*k,.026+.144*k,.242-.095*k,.092),
				p(1.213+.036*k,.133+.15*k,.184-.13*k,.097),
				p(1.36+.031*k,.271+.16*k,.045-.148*k,.042),
				p(1.424+.024*k,.443+.18*k,-.202-.161*k,.001)
			],18,14,.073,gold);
		}
		face.spine(gold,[p(.242,-.02,.665,.009),p(.19,-.187,.676,.034),p(.09,-.341,.676,.029),p(.038,-.453,.621,.006)],19,9);
		face.spine(wine,[p(.279,-.03,.645,.003),p(.232,-.179,.653,.037),p(.156,-.31,.642,.027),p(.127,-.368,.635,.002)],19,9);
		face.jewel(p(.125,-.116,.702),[.034,.064,.031],s*-.27);
		face.spine(bronze,[p(.37,-.26,.443,.084),p(.284,-.475,.62,.121),p(.229,-.689,.7,.071),p(.036,-.83,.663,.001)],22,17,.063,ivory);
		face.spine(dark,[p(.21,-.47,.49,.081),p(.16,-.614,.62,.069),p(.047,-.721,.694,.004)],17,14,.05,gold);
		const palp=joint("Palp",head,p(.405,-.296,.359));
		const jaw=section(palp);
		jaw.spine(pink,[p(0,0,0,.051),p(.085,-.244,.151,.063),p(.225,-.384,.311,.034),p(.145,-.616,.511,.004)],20,12,.058,ivory);
		jaw.oval(gold,p(.22,-.376,.3),[.049,.061,.049],s*.31,14);
		jaw.finish();
		motions.push(t=>{
			palp.rotation.z=s*(.16*sin(6.1*t+s)+.075*cos(9.8*t));
			palp.rotation.x=.19*cos(4.5*t+s);
		});
		for(let k=0;k<3;k++) {
			petal(face,s,p(.22+.16*k,.36,-.12),.83-.045*k,1.35-.32*k,.21,-.55,k*.91);
		}
		const antenna = joint("Antenna",head,p(.269,.453,.093));
		const stem = section(antenna);
		const line = [p(0,0,0,.073),p(.114,.553,.105,.041),p(.506,1.106,.203,.029),p(1.158,1.39,.177,.024),p(1.66,1.425,.064,.008)];
		stem.spine(wine,line,47,12,.08,gold);
		for(let i=0;i<9;i++) {
			const base=sample(line,.29+.065*i);
			stem.oval(i%2 ? pink:gold,base,[.039,.049,.04],-s*.36,10);
		}
		stem.jewel(line.at(-1),[.091,.043,.056],-s*.18);
		stem.finish();
		motions.push(t=>{
			antenna.rotation.x=.134*sin(2.66*t+s);
			antenna.rotation.z=s*(.079*sin(3.1*t+s)+.039*cos(6.7*t));
		});
	}
	face.finish();
	for (const s of [-1,1]) {
		const p = (x, ...rest) => [s*x, ...rest];
		// Layer the fans behind the shoulders. The upper wings fold back
		// on the rise, then spread in sequence on the first downbeat.
		for (const [i, [length,angle,width,lean]] of [
			[4.67,1.128,.779,-.36], [4.95,.763,.87,-.42], [4.91,.378,.846,-.59],
			[4.39,-.023,.728,-.63], [3.29,-.459,.556,-.68],
		].entries()) {
			const wing=joint("Wing",body,p(.23,1.79,-.74-.112*i));
			const lobe=section(wing);
			petal(lobe,s,origin,length,angle,width,lean,.62*i+.3,true);
			lobe.finish();
			motions.push((t,surge)=>{
				const fold = Math.min(1,Math.max(0,(5.64+.052*i-t)*.73,(t-42.39-.076*i)*.66));
				const flutter=sin(3.52*t-.38*i+.17*s);
				wing.rotation.y=s*(.13*flutter+.081*cos(t*1.7+i)-.125*surge+.85*fold);
				wing.rotation.z=s*(.027*flutter+.049*cos(t*1.62-.57*i)+.044*surge*(2-i)-.34*fold);
				wing.rotation.x=.14*flutter-.31*fold;
			});
		}
		for(let i=0;i<2;i++) {
			const leg=joint("Walking leg",body,p(.373,1.214,-.017-1.23*i));
			const thigh=section(leg);
			const knee = p(1.63+1.03*i,.42-.12*i,.37-i*1.28);
			const [x,y,z]=knee;
			thigh.spine(wine,[[0,0,0,.17],[x*.42,y*.67,z*.73,.276],[x*.79,y*1.1,z*.81,.18],[...knee,.118]],25,21,.08,ruby);
			petal(thigh,s,p(.086,.07,.06),abs(x)*.91,.36-.1*i,.37,z*.71,i);
			thigh.oval(bronze,knee,[.24,.229,.212],s*.55,23);
			thigh.jewel([x,y,z+.195],[.108,.119,.073]);
			thigh.spine(ivory,[[x,y+.1,z,.118],[x+s*.184,y+.28,z,.067],[x+s*.268,y+.48,z-.12,.001]],12,11,.04,pink);
			thigh.finish();
			const shin=joint("Shin",leg,knee);
			const foot=section(shin);
			foot.spine(wine,[p(0,0,0,.156),p(.38,-.41,.15,.184),p(.734,-1.22,.282,.118),p(.857,-1.77,.42,.094),p(.702,-2.23,.541,.003)],32,22,.08,bronze);
			foot.spine(blush,[p(.03,-.059,.127,.041),p(.392,-.408,.317,.063),p(.74,-1.21,.401,.021),p(.852,-1.676,.511,.003)],24,11,.06,gold);
			petal(foot,s,p(.065,-.09,.039),1.395,-.792,.313,.09,i+.4);
			for(let j=0;j<6;j++) {
				const n=j/6;
				foot.spine(gold,[p(.347+.443*n,-.39-.95*n,.117+n*.2,.076),p(.561+.452*n,-.56-.91*n,.22+n*.23,.044),p(.674+.426*n,-.737-.91*n,.252+n*.21,.002)],10,9,0,ivory);
			}
			foot.finish();
			motions.push((t,surge)=>{
				const step=sin(2.55*t+s*1.571+i*PI);
				leg.rotation.z=s*(.041+.07*surge)*step;
				leg.rotation.y=s*(.093+.045*surge)*step;
				shin.rotation.z=-s*.12*step;
			});
		}

		const shoulder=joint("Foreleg",body,p(.349,2.882,.57));
		const arm=section(shoulder);
		const elbow=p(.974,-1.506,.604);
		arm.spine(wine,[p(0,0,0,.263),p(.365,-.564,.181,.201),p(.631,-1.184,.418,.176),[...elbow,.18]],29,22,.063,dark);
		arm.spine(ivory,[p(.045,.155,.032,.097),p(.266,-.243,.24,.285),p(.524,-.768,.41,.159),p(.662,-1.142,.58,.009)],26,23,.047,pink);
		arm.spine(gold,[p(.052,.176,.093,.012),p(.266,-.233,.505,.047),p(.525,-.767,.553,.028),p(.702,-1.18,.585,.003)],23,10);
		for(let j=0;j<4;j++) {
			const a=j/4;
			arm.spine(bronze,[p(.304+a*.299,-.21-.72*a,.27,.103),p(.592+a*.299,-.146-.847*a,.206,.086),p(.815+a*.321,.052-.891*a,.027,.001)],14,13,.04,gold);
		}
		arm.spine(ruby,[p(.102,-.032,.38,.004),p(.141,-.25,.494,.041),p(.302,-.603,.512,.031),p(.58,-1.014,.534,.001)],22,12,.04,bronze);
		arm.spine(bronze,[p(.254,-.083,.427,.002),p(.421,-.25,.46,.037),p(.516,-.476,.489,.028),p(.532,-.668,.554,.003)],22,12,.04,gold);
		arm.oval(bronze,elbow,[.275,.253,.247],0,27);
		arm.jewel(p(.975,-1.52,.818),[.135,.138,.104]);
		arm.finish();
		const femur=joint("Serrated femur",shoulder,elbow);
		const limb=section(femur);
		const wrist=p(1.66,1.93,.381);
		limb.spine(wine,[p(0,0,0,.19),p(.819,.51,.169,.38),p(1.33,1.21,.316,.369),[...wrist,.224]],37,30,.053,dark);
		limb.spine(blush,[p(.18,-.025,.06,.082),p(.957,.378,.274,.302),p(1.56,1.205,.375,.26),p(1.762,1.871,.4,.081)],28,23,.06,ivory);
		limb.spine(gold,[p(.122,.014,.165,.023),p(.954,.365,.562,.072),p(1.555,1.176,.625,.054),p(1.754,1.88,.477,.012)],26,12,.03,bronze);
		petal(limb,s,p(.127,-.016,-.085),2.26,.338,.511,.04,.9);
		petal(limb,s,p(.592,.163,-.086),2.077,.721,.442,.144,2.47);
		for(let k=0;k<10;k++){
			const t=k/10;
			const base=p(.196+1.148*t,.293+1.565*t,.174+.253*t);
			const len=.295+.106*cos(k*PI)+.091*t;
			limb.spine(k%2 ? bronze:gold,[[...base,.112-.031*t],[base[0]-s*len*.5,base[1]+len*.51,base[2]+.07,.062],[base[0]-s*len,base[1]+len*.83,base[2]+.114,.001]],11,11,.04,ivory);
			limb.oval(k%2?pink:gold,p(.49+1.006*t,.294+1.361*t,.423+.249*t),[.063,.097,.06],-s*.6,10);
		}
		limb.oval(gold,wrist,[.269,.273,.248],s*.38,30);
		limb.oval(wine,p(1.66,1.93,.588),[.212,.206,.093],s*.38,22);
		limb.jewel(p(1.66,1.93,.642),[.148,.153,.108],s*.38);
		limb.spine(ruby,[p(1.721,1.871,.32,.13),p(1.93,2.121,.234,.086),p(2.064,2.45,.042,.001)],18,18,.09,ivory);
		limb.finish();

		// A hinged blade with a hollow inside edge. The alternating long
		// and short teeth close against the spines of the femur.
		const tibia=joint("Scythe",femur,wrist);
		const claw=section(tibia);
		const curve=[p(0,0,0,.167,.157),p(-.393,.156,.223,.259,.181),p(-.94,.045,.454,.206,.144),p(-1.414,-.352,.628,.121,.09),p(-1.757,-1.025,.762,.001,.001)];
		claw.spine(dark,curve,48,28,.053,ruby);
		claw.spine(ivory,[p(.012,.031,.057,.103,.094),p(-.338,.33,.251,.167,.108),p(-.993,.211,.48,.126,.096),p(-1.491,-.295,.661,.082,.05),p(-1.76,-1.034,.762,.001,.001)],44,22,.056,blush);
		claw.spine(gold,[p(.077,.032,.112,.015),p(-.38,.223,.38,.052),p(-.97,.101,.59,.042),p(-1.453,-.347,.717,.027),p(-1.752,-1.008,.761,.001)],35,11,.033,ivory);
		for(let i=0;i<10;i++) {
			const t=.128+.064*i;
			const [x,y,z,w]=sample(curve,t);
			const len=w*(1.49+.525*cos(PI*i));
			claw.spine(i%2 ? gold : ruby,[[x,y-w*.53,z,.074],[x+s*len*.12,y-w*.78-len*.52,z+.012,.044],[x+s*len*.34,y-w*.8-len,z+.021,.001]],11,11,.036,ivory);
		}
		claw.finish();
		motions.push((t,surge)=>{
			const cycle=t*info.bpm/60+ (s===1?0:6);
			const strike=exp(-73*pow(sin(PI*(cycle-2)/16),2));
			const draw=exp(-29*pow(sin(PI*(cycle-.88)/16),2));
			shoulder.rotation.z=s*(.054*sin(2.47*t+s)+.074*surge-.051*strike);
			shoulder.rotation.x=.105*sin(2.12*t-s)-.247*strike;
			femur.rotation.z=s*(.098*cos(2.19*t+s)-.2*draw+.176*strike-.12*surge);
			femur.rotation.y=s*(.054*sin(t*2.96)-.186*strike);
			tibia.rotation.z=s*(.104*cos(2.51*t+s)-.073-.425*draw+.265*strike-.294*surge);
			tibia.rotation.x=.078*sin(3.1*t+s);
		});
	}
	function animate(t,surge) {
		const breath=sin(2.07*t);
		body.position.y=.063*breath+.115*surge;
		body.rotation.x=.024*breath-.054*surge;
		body.rotation.z=.022*sin(t*1.54);
		abdomen.rotation.x=.147*cos(2.29*t)+.16*surge;
		abdomen.rotation.y=.094*sin(1.4*t);
		head.rotation.z=.079*sin(t*1.41)+.082*Math.tanh(4*cos(t*1.08));
		head.rotation.x=.079+.061*cos(t*2.25)-.051*surge;
		head.rotation.y=-.135*sin(t*.72)+.067*Math.tanh(3.6*sin(t*1.93));
		for (const move of motions) move(t,surge);
		if(sun) lightDirection.copyFrom(sun.direction).normalize().negateInPlace();
		for(const mat of materials) {
			mat.setVector3("sun",lightDirection);
			mat.setFloat("daylight",sun ? Math.min(1,Math.sqrt(sun.intensity*.28)) : .89);
			mat.setFloat("pulse",.86+.13*sin(t*4.18)+.42*surge);
		}
	}
	animate(0,0);
	// Finish the three shader variants before the first visible frame, even
	// when the host starts playback halfway through the encounter.
	const meshes=root.getChildMeshes();
	await Promise.all(materials.map(mat => mat.forceCompilationAsync(meshes.find(mesh=>mesh.material===mat))));
	return { root, triangles, animate };
}
