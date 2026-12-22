// The red kraken. The camera at the south end of the pool looks along -Z.
export const info = { name: "The Scarlet Kraken", track: "The Sea Runs Red", bpm: 186, color: "#e94132" };

const {sin, cos, PI, abs} = Math;
const tau = 2 * PI;
const v = (x,y,z) => new BABYLON.Vector3(x,y,z);
const cross = (a,b) => BABYLON.Vector3.Cross(a,b).normalize();
const tint = (a,b,f) => a.map((n,i) => n+(b[i]-n)*f);
const scale = (c,x) => c.map(n => n*x);
const limit = t => Math.min(1,Math.max(0,t));
const wine = [.17,.009,.021], blood = [.57,.023,.018], scarlet = [.88,.069,.033], coral = [.94,.285,.128];
const ink = [.007,.0015,.009], hide = [.055,.009,.021], ochre = [.39,.13,.026], bone = [.955,.712,.398];

// A tiled layer of small pigment cells under the specular highlights.
function skinMaterial(scene) {
	const B = BABYLON, size=256, pixels = new Uint8Array(4*size*size);
	const normal = new Uint8Array(pixels.length);
	for(let i=0; i<size*size; i++) {
		const u = tau*(i%size)/size, w = tau*Math.floor(i/size)/size;
		const x = u+.085*sin(w*5+u*2)+.07*cos(u*8-w*3), y = w+.144*cos(x*5+w*2)+.05*cos(u*16+w*3);
		const grain = sin(87*x+32*y)*cos(61*y+7*x);
		const cells = .5+.5*sin(23*x+5*y)*cos(27*y-5*x);
		const large = cos(x*5+sin(3*y))*sin(7*y-2*x);
		const lum = 192+27*large+20*grain+34*cells-72*cells**8;
		pixels.set([lum,lum-9+36*cells**8,lum-7,255],4*i);
	}
	const val=(x,y)=>pixels[4*((x&255)+(y&255)*size)];
	for(let y=0; y<size; y++) for(let x=0; x<size; x++) {
		normal.set([128+(val(x-1,y)-val(x+1,y))*.58,128+(val(x,y-1)-val(x,y+1))*.58,255,255],4*(x+size*y));
	}
	const skin = new B.PBRMaterial("Kraken skin",scene);
	skin.albedoTexture=B.RawTexture.CreateRGBATexture(pixels,size,size,scene,true);
	skin.bumpTexture=B.RawTexture.CreateRGBATexture(normal,size,size,scene,true);
	for (const texture of [skin.albedoTexture,skin.bumpTexture]) {
		texture.wrapU=texture.wrapV=B.Texture.WRAP_ADDRESSMODE;
		texture.anisotropicFilteringLevel=4;
	}
	skin.bumpTexture.gammaSpace=false;
	skin.bumpTexture.level=.56;
	skin.metallic=.094;
	skin.roughness=.325;
	skin.environmentIntensity=.53;
	skin.directIntensity=.52;
	skin.specularIntensity=.47;
	skin.emissiveColor.set(.014,.002,.004);
	skin.backFaceCulling=false;
	skin.twoSidedLighting=true;
	return skin;
}

// A carved lens, with a submerged iris and a slit that narrows on each lunge.
function eyeMaterial(scene) {
	return new BABYLON.ShaderMaterial("Kraken sapphire",scene,{
		vertexSource: `
			precision highp float;
			attribute vec3 position, normal;
			attribute vec2 uv;
			uniform mat4 world, worldViewProjection;
			uniform vec3 cameraPosition;
			varying vec3 view, facet;
			varying vec2 glass;
			void main(){
				view=cameraPosition-(world*vec4(position,1.)).xyz;
				facet=mat3(world)*normal;
				glass=uv;
				gl_Position=worldViewProjection*vec4(position,1.);
			}
		`,
		fragmentSource: `
			precision highp float;
			varying vec3 view,facet;
			varying vec2 glass;
			uniform float pulse;
			void main(){
				vec3 n=normalize(facet), v=normalize(view);
				vec3 r=reflect(-v,n);
				vec2 p=glass-refract(-v,n,.625).xy*.095;
				float a=atan(p.y,p.x+.00001), d=length(p);
				float fibres=sin(a*101.+d*4.)+sin(37.*a-4.*d)+sin(152.*a+11.*d);
				float plates=pow(.5+.5*cos(18.*a+d*5.),3.);
				float width=5.4+1.4*pulse;
				float slit=abs(p.x)*width+p.y*p.y*1.19;
				float glow=exp(-abs(slit-1.)*1.8);
				vec3 rim=vec3(.83,.21,.026)*(.8+.3*sin(56.*a));
				vec3 ice=vec3(.009,.418,.68)*(.68+.19*fibres+.56*plates);
				ice+=vec3(.41,1.,.65)*glow*1.01;
				vec3 c=mix(ice*pulse,rim,smoothstep(.78,.85,d));
				c*=smoothstep(.97,1.07,slit)*(1.-smoothstep(.88,1.,d));
				c+=vec3(.04,.19,.32)*pow(1.-abs(dot(n,v)),2.);
				c+=vec3(.91,1.,.96)*(3.*pow(max(dot(r,normalize(vec3(-.62,.66,.48))),0.),38.)
					+1.24*pow(max(dot(r,normalize(vec3(.63,.33,.63))),0.),74.));
				gl_FragColor=vec4(c,1.);
			}
		`
	},{attributes:["position","normal","uv"],uniforms:["world","worldViewProjection","cameraPosition","pulse"]});
}

// Rows of vertices join all the anatomy that moves together into one mesh.
class Surface {
	constructor() {
		this.data = new BABYLON.VertexData();
		for (const key of ["positions","indices","uvs","colors"]) this.data[key]=[];
	}
	ring(n, row, sample, fraction=0) {
		const d=this.data, first=d.positions.length/3;
		for(let i=0; i<n; i++) {
			const [p,c,uv]=sample(i*tau/n,i);
			d.positions.push(p.x,p.y,p.z);
			d.colors.push(...c,1);
			d.uvs.push(...(uv || [p.x*1.18+p.z*.33,p.y*1.18-p.z*.53]));
			if(this.skeleton) {
				const progress=limit(fraction/.6)*(this.skeleton.bones.length-1);
				const a=Math.min(Math.floor(progress),this.skeleton.bones.length-2);
				d.matricesIndices.push(a,a+1,0,0);
				d.matricesWeights.push(1-progress+a,progress-a,0,0);
			}
			if(row) {
				const a=first+i,b=first+(i+1)%n;
				d.indices.push(a-n,a,b-n,b-n,a,b);
			}
		}
	}
	oval(center,color,w,h,depth,tilt=0,n=24) {
		for(let j=0; j<=n/2;j++) {
			const a=2*PI*j/n;
			this.ring(n,j,u=>{
				const x=w*sin(a)*sin(u), y=-h*cos(a);
				return [center.add(v(x*cos(tilt)-y*sin(tilt),y*cos(tilt)+x*sin(tilt),depth*sin(a)*cos(u))),
					scale(color,.78-.28*cos(a))];
			});
		}
	}
	spine(path,start,end,sides=15,rows=16,progress=0) {
		const points=sampleCurve(path,rows);
		let normal=abs(points[0].dir.y)>.95?v(1,0,0):v(0,1,0);
		points.forEach(({p,r,dir,t},j)=>{
			const across=cross(dir,normal);
			normal=cross(across,dir);
			this.ring(sides,j,a=>{
				const flute=cos(a*6+3*t);
				const delta=normal.scale(cos(a)).add(across.scale(sin(a)));
				return [p.add(delta.scale(r*(1+.043*flute))),scale(tint(start,end,t),.84+.12*flute+.15*delta.y)];
			},progress);
		});
	}
	mount(scene,parent,material,name,faceted=false) {
		const d=this.data, mesh=new BABYLON.Mesh(name,scene);
		d.normals=[];
		BABYLON.VertexData.ComputeNormals(d.positions,d.indices,d.normals);
		d.applyToMesh(mesh);
		if(faceted) mesh.convertToFlatShadedMesh();
		mesh.isPickable=false;
		mesh.material=material;
		mesh.parent=parent;
		if(this.skeleton) mesh.skeleton=this.skeleton;
		return mesh;
	}
}

// Uniform cubic interpolation of centre and muscle thickness.
function sampleCurve(path,rows) {
	const samples=[];
	for(let j=0;j<=rows;j++) {
		const t=j/rows, f=t*(path.length-1), k=Math.min(path.length-2,Math.floor(f)), s=f-k;
		const [x,y,z,r]=path[k].map((b,h)=>{
			const a=path[Math.max(0,k-1)][h], c=path[k+1][h], d=path[Math.min(k+2,path.length-1)][h];
			return b+.5*s*(c-a+s*(2*a-5*b+4*c-d+s*(3*(b-c)+d-a)));
		});
		samples.push({t,p:v(x,y,z),r:Math.max(.0008,r)});
	}
	samples.forEach((sample,i)=>sample.dir=samples[Math.min(rows,i+1)].p.subtract(samples[Math.max(0,i-1)].p).normalize());
	return samples;
}

function eye(lenses,center,side,scale) {
	// The pupil stays upright while the eye socket slopes upward.
	const rings=[[1,0],[.965,.32],[.83,.62],[.63,.82],[.39,.938],[.16,.99],[0,1]];
	rings.forEach(([r,z],j)=>lenses.ring(38,j,a=>{
		const x=r*cos(a), y=r*sin(a), rise=side*x*.187+y*.261;
		return [center.add(v(x*.477*scale,rise*scale,z*.212*scale)),bone,[x,y]];
	}));
}

function mantle(head,spots) {
	// A continuous skirt, pinched neck and fluted mantle. The high end bends
	// away from the viewer, leaving a deep overhang above the eyes.
	const sections=[
		[0,-.74,-.52,.41],[0,.33,-.41,1.4],[0,1.47,-.15,1.54],[0,2.28,.07,1.33],
		[0,2.77,.02,1.45],[0,3.26,-.06,1.35],[0,3.94,-.37,1.515],
		[0,4.64,-.64,1.22],[0,5.12,-.86,.61],[0,5.33,-1.03,.001]
	];
	function at({t,p,r},a) {
		const rib=cos(14*a+2*sin(4*t))+.46*cos(25*a+5*t)+.25*cos(43*a-12*t);
		const speck=cos(93*t+9*sin(3*a))*sin(17*a+16*t);
		const ridge=.92+.035*rib+.016*speck;
		const depth=r*ridge*(1+.13*cos(8*t));
		const pt=p.add(v(r*sin(a)*ridge,0,depth*cos(a)));
		const c=tint(wine,scarlet,limit(.32+.15*rib+.15*speck+.16*sin(t*38+9*cos(a))+.21*t));
		return [pt,scale(c,.73+.22*cos(a)+.17*t)];
	}
	const rings=sampleCurve(sections,108);
	rings.forEach((r,i)=>head.ring(144,i,a=>at(r,a)));
	for(let k=0;k<20;k++) {
		const a=tau*k/20;
		const ridge=[];
		for(let j=0;j<9;j++) {
			const u=.545+j*.05;
			const [p]=at(rings[Math.round(108*u)],a+.04*cos(8*u));
			ridge.push([p.x,p.y,p.z,.003+.075*sin(PI*j/8)]);
			if(j>0&&j<7) {
				const size=(.035+.027*sin(j*9+k*7))*(1.21-.081*j);
				spots.oval(p.add(v(sin(a)*.062,.016,cos(a)*.062)),bone,size*.78,size*1.32,size,0,8);
			}
		}
		head.spine(ridge,scarlet,wine,12,30);
		const [p]=at(rings[78+(k%2)*6],a);
		const h=k%2===0?.97:.66;
		head.spine([[p.x*.9,p.y,p.z,.21],[p.x+.105*sin(a),p.y+.24,p.z+.16*cos(a),.157],
			[p.x+.27*sin(a),p.y+h*.66,p.z-.1+.31*cos(a),.078],
			[p.x+.2*sin(a),p.y+h,p.z-.29+.34*cos(a),.001]],blood,ochre,17,18);
	}
	for(const side of [-1,1]) {
		for(let k=0;k<3;k++) {
			const x=.36+k*.43, y=4.44-.49*k;
			head.spine([[side*x*.8,y,-.44,.34],[side*(x+.28),y+.36,-.45,.25],
				[side*(x+.62),y+.94,-.63,.141],[side*(x+.74),y+1.48-.14*k,-1,.052],
				[side*(x+.68),y+1.69-.17*k,-1.28,.002]],wine,coral,25,26);
		}
	}
	head.spine([[0,4.52,-.37,.365],[0,5.09,-.41,.267],[0,5.57,-.65,.18],[0,6.08,-1.32,.003]],blood,coral,24,26);
}

function face(head,lenses,spots,jaw) {
	for(const side of [-1,1]) {
		const p=(x,y,z)=>v(side*x,y,z);
		const crest=(path,c,d,n=20)=>head.spine(path.map(([x,y,z,r])=>[side*x,y,z,r]),c,d,n,24);
		head.oval(p(.773,2.79,.853),blood,.89,.705,.697,side*.27,48);
		head.oval(p(.702,2.878,1.35),hide,.693,.49,.329,side*.36,40);
		head.oval(p(.69,2.86,1.54),ink,.593,.343,.178,side*.371,40);
		eye(lenses,p(.671,2.849,1.611),side,1);
		crest([[.014,2.84,1.62,.04],[.36,3.05,1.58,.178],[.94,3.354,1.422,.276],
			[1.41,3.579,1.04,.233],[1.734,3.89,.51,.134],[1.946,4.42,-.04,.002]],blood,coral,32);
		crest([[.04,2.986,1.64,.002],[.419,3.19,1.71,.062],[.91,3.47,1.65,.079],
			[1.38,3.656,1.24,.053],[1.71,3.97,.61,.002]],coral,ochre,14);
		crest([[.072,2.789,1.54,.031],[.592,2.478,1.581,.144],[1.13,2.625,1.462,.18],
			[1.55,2.98,1.24,.146],[1.871,3.43,.71,.001]],wine,scarlet);
		for(let j=0;j<5;j++) {
			const y=2.67-j*.277, x=1.15-j*.03;
			crest([[x*.67,y,1.06,.185],[x,y-.15,1.22,.205],[x+.423,y-.002,.955,.124],
				[x+.805,y+.396,.53,.053],[x+.909,y+.61,.16,.001]],wine,j%2?scarlet:coral,17);
			spots.oval(p(x+.226,y-.063,1.302),bone,.048,.051,.045,0,10);
		}
		for(let j=0;j<5;j++) {
			const x=.36+j*.176, y=3.25+j*.105;
			crest([[x,y-.25,1.38,.086],[x,y+.05,1.44,.117],[x+.19,y+.53,1.02,.072],[x+.28,y+1,.37,.002]],blood,scarlet,14);
			spots.oval(p(x+.035,y+.128,1.536),bone,.042,.065,.053,-side*.33,10);
		}
		for(let j=0;j<2;j++) {
			const x=1.378+j*.24, y=3.122+j*.192,z=1.318-j*.208;
			head.oval(p(x,y,z),ink,.212-j*.041,.139-j*.03,.127,side*.51,20);
			eye(lenses,p(x,y,z+.088),side,.344-j*.073);
		}
	}
	head.spine([[0,2.492,1.719,.011],[0,2.87,1.436,.23],[0,3.39,1.341,.255],
		[0,3.907,1.142,.133],[0,4.41,.738,.005]],wine,scarlet,32,27);

	// The throat recedes behind two rows of inward-curving teeth.
	const section=[[.01,.42,wine],[.23,.87,hide],[.55,1.21,ink],[.79,1.46,ink],[.86,1.685,hide],
		[.96,1.85,wine],[1,1.836,blood],[1.06,1.729,blood],[1.211,1.346,wine],[1.28,.813,wine]];
	const lip=(a,r,z)=>v(.878*r*sin(a)*(1+.17*cos(a)),1.559+.967*r*cos(a),z-.14*sin(a)**2);
	section.forEach(([r,z,c],j)=>head.ring(106,j,a=>[lip(a,r+.016*cos(a*21),z+.041*cos(a*11)),scale(c,.79+.16*cos(24*a))]));
	head.oval(v(0,1.49,1.281),ink,.788,.844,.121,0,42);
	for(let k=0;k<22;k++) {
		const a=k*tau/22;
		const reach=.39+.065*sin(k*16.712);
		const tendon=[[.836,1.496,.122],[.639,1.559,.093],[.457,1.529,.044],[reach,1.38,.001]];
		head.spine(tendon.map(([r,z,w])=>[...lip(a+.17*(1-r),r,z+.106*sin(a)**2).asArray(),w]),wine,ink,11,12);
		const spur=[[.598,1.506,.043],[.529,1.58,.036],[reach,1.56,.001]];
		head.spine(spur.map(([r,z,w])=>[...lip(a+.08,r,z+.092*sin(a)**2).asArray(),w]),hide,ochre,10,8);
	}
	for(const count of [30,25]) for(let k=0;k<count;k++) {
		const angle=(k+(count===30?.5:0))*tau/count;
		const outer=count===30, r=outer?1:.836, z=outer?1.813:1.595;
		const size=(outer?.29:.23)*(.84+.49*sin(17*k)**2)+.235*(outer&&k%5===2);
		const pts=[[r+.014,z-.066,.099],[r-.073,z+.105,.091],[r-size*.61,z+.168,.052],[r-size,z+.098,.001]];
		const path=pts.map(([f,d,w])=>[...lip(angle,f,d).asArray(),w*(outer?1:.794)]);
		(cos(angle)<-.36?jaw:head).spine(path,outer?ochre:wine,bone,13,13);
	}
	for(const side of [-1,1]) {
		jaw.spine([[side*.36,.617,1.49,.207],[side*.676,.74,1.942,.165],[side*.802,1.02,2.167,.095],
			[side*.722,1.397,2.124,.003]],hide,bone,24,21);
		head.spine([[side*.489,2.386,1.479,.248],[side*.673,2.155,1.91,.173],
			[side*.587,1.923,2.15,.108],[side*.367,1.694,2.176,.001]],wine,bone,24,24);
	}
}

const arms=[
	// Two high searching arms.
	[[.62,1.427,-.67,.65],[1.55,1.08,-.754,.637],[2.51,1.68,-.586,.51],[2.752,2.945,-.957,.45],
		[2.44,4.16,-.82,.36],[2.792,5.25,-.437,.27],[3.577,5.696,.009,.199],[4.2,5.456,.18,.134],
		[4.28,4.949,.365,.085],[3.965,4.708,.389,.04],[3.72,4.9,.348,.001]],
	[[.69,1.449,-.56,.692],[1.754,1.218,-.732,.637],[2.38,2.064,-.74,.505],[2.564,3.449,-.636,.425],
		[3.37,4.163,-.39,.354],[3.501,4.95,.011,.266],[3.05,5.55,.22,.195],
		[2.543,5.478,.321,.131],[2.428,5.04,.513,.071],[2.735,4.81,.653,.036],[2.91,5.021,.719,.001]],
	// Two wider arms break the water before curling back inward.
	[[.56,1.405,-.103,.69],[1.57,.407,-.257,.679],[2.943,.149,-.412,.596],[4.064,1.078,-.382,.495],
		[4.292,2.26,.159,.41],[3.88,3.206,.576,.361],[3.706,3.96,.746,.26],
		[3.923,4.454,.787,.147],[4.406,4.391,.788,.067],[4.485,4.134,.762,.001]],
	[[.55,1.172,-.21,.692],[1.62,.436,-.194,.676],[2.92,.073,-.268,.579],[3.959,.91,-.151,.529],
		[4.155,2.16,.201,.414],[4.503,3.252,.4,.337],[4.34,4.308,.502,.235],
		[4.587,4.999,.615,.124],[4.962,5.241,.498,.003]],
	// The near arms reach across the surface.
	[[.724,1.43,.37,.66],[1.533,1.11,.569,.604],[2.322,1.791,.601,.513],[3.101,1.907,1.14,.483],
		[3.575,1.235,1.642,.377],[3.566,.387,2.129,.273],[3.167,-.109,2.46,.216],[2.37,-.261,2.679,.151],
		[1.807,-.12,2.769,.066],[1.617,.21,2.74,.001]],
	[[.778,1.52,.42,.668],[1.559,1.961,.47,.563],[2.254,2.64,.693,.491],[2.944,2.69,1.084,.403],
		[3.411,2.162,1.365,.365],[3.411,1.524,1.639,.292],[3.056,1.138,1.984,.211],
		[2.636,1.253,2.196,.127],[2.504,1.599,2.412,.07],[2.751,1.839,2.53,.002]],
	[[.856,1.52,.381,.583],[1.21,1.402,1.08,.53],[1.733,.495,1.474,.468],[2.424,.583,1.967,.367],
		[2.676,1.019,2.186,.273],[2.467,1.412,2.341,.184],[2.113,1.401,2.526,.107],[1.983,1.159,2.656,.067],[2.142,1.026,2.688,.001]],
	[[.905,1.425,.375,.662],[1.277,1.173,1.137,.571],[1.808,.24,1.443,.456],[2.66,.201,1.74,.411],
		[3.431,.477,1.76,.331],[3.699,1.26,1.832,.24],[3.975,1.843,1.976,.181],[4.298,1.84,2.165,.104],
		[4.418,1.517,2.417,.061],[4.237,1.419,2.551,.001]],
	// Two short feeding tentacles either side of the beak.
	[[.936,2.316,1.178,.23],[1.18,1.977,1.543,.234],[1.16,1.439,1.713,.203],[1.256,.918,1.874,.152],
		[1.126,.477,2.162,.108],[.791,.29,2.326,.049],[.665,.466,2.426,.003]],
	[[.936,2.316,1.178,.23],[1.18,1.977,1.543,.234],[1.16,1.439,1.713,.203],[1.256,.918,1.874,.152],
		[1.307,.538,2.112,.108],[1.046,.18,2.326,.049],[.862,.29,2.426,.003]]
];

// Section through the stem, flared rim, and inner cavity of a sucker.
const cup=[[1.09,-.63,wine],[.73,-.16,blood],[.84,.25,coral],[1,.6,coral],[.974,.81,bone],
	[.779,.9,bone],[.6,.82,coral],[.518,.59,wine],[.425,.24,hide],[.04,.182,ink]];

function tentacle(scene,index,parent,skin,moves) {
	const B=BABYLON, surface=new Surface(), side=index%2?1:-1;
	const small=index>=8, label="Kraken arm "+(index+1);
	const path=arms[index].map(([x,y,z,r])=>[side*x,y,z,r]);
	const samples=sampleCurve(path,small?56:116);
	const chain=new B.Skeleton(label,label,scene);
	const segments=10;
	// A wave travels down the arm. Absolute positions along the spline keep
	// the coiled ends from drifting through the neighbouring arms.
	for(let k=0;k<=segments;k++) {
		const f=.6*k/segments;
		const center=samples[Math.round(f*(samples.length-1))].p;
		const joint=new B.Bone("Arm joint "+k,chain,null,B.Matrix.Translation(center.x,center.y,center.z));
		const arc=small?.175:index<4?.491:.32, amount=arc*f**.84;
		const offset=v(0,0,0), angle=v(0,0,0);
		moves.push((t,surge)=>{
			const wave=t*(1.935+.365*cos(index*1.236)) - f*7.4 + index*2.641;
			const x=.69*sin(wave)+.46*cos(.61*t+index*3.434);
			const y=1.019*cos(1.125*wave)+.72*surge;
			const z=sin(.83*wave+t*.34)+.45*surge;
			joint.position=offset.set(center.x+amount*x,center.y+amount*y,center.z+amount*z);
			joint.rotation=angle.set(.024*sin(wave)*f,.105*x*f,-side*.24*f*cos(wave));
		});
	}
	surface.skeleton=chain;
	surface.data.matricesIndices=[];
	surface.data.matricesWeights=[];
	const attachments=[];
	let toNext=index===6||index===7?1.43:.76, number=0;
	samples.forEach(({p,dir,r,t},j)=>{
		const left=cross(dir,v(0,0,1)), front=cross(left,dir);
		const twist=1.57*sin(6.3*t+1.79*index)+.21*cos(11*t+index);
		const radial=a=>front.scale(cos(twist+a)).add(left.scale(sin(twist+a)));
		surface.ring(small?24:40,j,a=>{
			const ribs=cos(a*11+t*5)+.38*sin(21*a-t*13);
			const hue=sin(15*a+3*cos(37*t))*cos(71*t+7*a);
			const ventral=limit((cos(a)-.65)*4.5);
			const c=tint(tint(wine,scarlet,.48+.16*hue+.12*ribs+.159*cos(t*34)),coral,ventral*.67);
			const rr=r*(1+.021*ribs+.019*hue+.023*cos(t*125)+.056*cos(a*2));
			return [p.add(radial(a).scale(rr)),scale(c,.9+.22*radial(a).y)];
		},t);
		if(j) toNext-=p.subtract(samples[j-1].p).length();
		if(toNext>0||r<.065||t>.94) return;
		toNext=Math.max(.075,.828*r);
		attachments.push({p,dir,r,t,radial});
	});
	attachments.forEach(({p,dir,r,t,radial})=>{
		for(const sign of [-1,1]) {
			const out=radial(sign*.358), across=cross(out,dir);
			const base=p.add(out.scale(r*1.031));
			const size=r*(.338+.018*cos(number*17+sign));
			cup.forEach(([radius,z,color],k)=>{
				surface.ring(r>.27?16:11,k,a=>{
					const angle=dir.scale(cos(a)).add(across.scale(sin(a)));
					const rim=base.add(out.scale(z*size)).add(angle.scale(size*radius*(1+.05*sin(a*7))));
					return [rim,scale(color,.91+.15*cos(7*a))];
				},t);
			});
			if(small||r<.137) continue;
			// Keratinous spurs on either flank.
			const spur=radial(sign*1.832);
			const path=[[.85,0,.28],[1.164,.151,.172],[1.31,.483,.066],[1.285,.77,.001]].map(([d,h,w])=>{
				const pt=p.add(spur.scale(r*d)).add(dir.scale(h*r));
				return [pt.x,pt.y,pt.z,w*r];
			});
			surface.spine(path,wine,number%3===1?coral:scarlet,10,8,t);
		}
		number++;
	});
	surface.mount(scene,parent,skin,label);
}

export async function buildGuardian(scene) {
	const B=BABYLON;
	const root=new B.TransformNode(info.name,scene);
	root.setEnabled(false);
	const swimmer=new B.TransformNode("Kraken",scene);
	swimmer.parent=root;
	swimmer.scaling.set(.936,.982,1);
	const body=new B.TransformNode("Mantle",scene), jaw=new B.TransformNode("Lower jaw",scene);
	body.parent=swimmer;
	jaw.parent=body;
	const skin=skinMaterial(scene), gem=eyeMaterial(scene), moves=[];
	const head=new Surface(), eyes=new Surface(), spots=new Surface(), teeth=new Surface();
	const markers=new B.StandardMaterial("Kraken markings",scene);
	markers.disableLighting=true;
	const pause=async()=>{
		if(globalThis.scheduler?.yield) await globalThis.scheduler.yield();
		else await new Promise(r=>setTimeout(r,0));
	};
	mantle(head,spots);
	await pause();
	if(scene.isDisposed) return null;
	face(head,eyes,spots,teeth);
	head.mount(scene,body,skin,"Kraken mantle");
	eyes.mount(scene,body,gem,"Kraken eyes",true);
	spots.mount(scene,body,markers,"Kraken light organs");
	teeth.mount(scene,jaw,skin,"Kraken lower teeth");
	for(let i=0;i<arms.length;i++) {
		await pause();
		if(scene.isDisposed) return null;
		tentacle(scene,i,i<8?swimmer:body,skin,moves);
	}
	const triangles=root.getChildMeshes().reduce((n,m)=>n+m.getTotalIndices()/3,0);
	function animate(t,surge=0) {
		const breath=sin(2.077*t), lean=sin(.78*t+.717);
		body.rotation.set(.022*breath+.052*surge,.06*lean,.038*cos(1.067*t));
		body.position.set(.087*lean,.06*breath+.123*surge,.04*breath);
		jaw.position.y=.076*sin(4.41*t)-.1*surge;
		body.scaling.x=1+.021*breath;
		const pulse=.98+.13*cos(3*t)+.33*surge;
		gem.setFloat("pulse",pulse);
		markers.emissiveColor.set(.99*pulse,.65*pulse,.24*pulse);
		for(const move of moves) move(t,surge);
	}
	animate(0,0);
	return {root,triangles,animate};
}
