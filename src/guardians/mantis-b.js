// A mantis in jade and gilt armour. The front of the mask faces +Z.
export const info = { name: "The Jade General", track: "Edict of the Twin Blades", bpm: 164, color: "#44edb0" };

const { sin, cos, PI, abs, pow } = Math;
const tau = PI * 2;
const ink = [.011, .027, .038, 0], iron = [.021, .084, .084, 0], pine = [.018, .156, .135, 0],
	jade = [.032, .439, .248, 0], leaf = [.135, .61, .248, 0], teal = [.023, .315, .266, 0],
	brass = [.39, .135, .022, 1], gold = [.98, .47, .078, 1], edge = [1.36, .95, .44, 1],
	spark = [1, .195, .021, 2], eye = [1, .23, .02, 3];

// Crystal under a hexagonal cornea. Light and the offset of the pupil change
// with the view, so the narrow pupil appears to sit behind the polished surface.
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world, worldViewProjection;
uniform vec3 cameraPosition;
varying vec3 N, V, local;
varying vec2 lens;
varying vec4 pigment;
void main(){
 gl_Position=worldViewProjection*vec4(position,1.);
 N=mat3(world)*normal;
 V=cameraPosition-(world*vec4(position,1.)).xyz;
 local=position;
 lens=uv;
 pigment=color;
}`;
const fragmentSource = `
precision highp float;
varying vec3 N,V,local;
varying vec2 lens;
varying vec4 pigment;
uniform float pulse, daylight;
uniform vec3 sunlight;
float noiseAt(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+31.32);
 return fract((q.x+q.y)*q.z);
}
float grain(vec2 p){
 vec2 a=floor(p), f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(noiseAt(a),noiseAt(a+vec2(1,0)),f.x),mix(noiseAt(a+vec2(0,1)),noiseAt(a+vec2(1)),f.x),f.y);
}
vec3 ruby(vec3 v,vec3 reflection,float rim){
 vec2 uv=lens+.13*v.xy;
 vec2 lattice=lens*vec2(12.,8.);
 vec2 stepSize=vec2(1.,1.732);
 vec2 a=mod(lattice,stepSize)-stepSize*.5;
 vec2 b=mod(lattice-stepSize*.5,stepSize)-stepSize*.5;
 vec2 cell=dot(a,a)<dot(b,b)?a:b;
 float facet=noiseAt(floor((lattice-cell)*4.+.5));
 vec2 h=abs(cell);
 float line=smoothstep(.445,.5,max(h.x,dot(h,vec2(.5,.866))));
 float angle=atan(uv.y,uv.x+.0001);
 float radius=length(uv);
 float fibre=.36+.22*sin(angle*63.+sin(radius*5.))+.19*cos(angle*127.+radius*11.);
 float glimmer=pow(max(0.,sin(16.*angle+radius*3.)),5.);
 float slit=5.1*abs(uv.x)+1.55*uv.y*uv.y;
 float aureole=exp(-3.*abs(slit-1.));
 vec3 fire=mix(vec3(.05,.001,.028),vec3(1.13,.085,.007),.94-.94*radius+.49*facet);
 fire+=vec3(1.,.42,.034)*(glimmer*.48+fibre+.12+1.9*aureole)*(1.-smoothstep(.4,1.,radius));
 fire=mix(vec3(.004,.001,.012),pulse*fire,smoothstep(.9,1.06,slit));
 fire*=1.-.31*line;
 vec2 back=lens-.22*v.xy;
 float ray=atan(back.y,back.x+.0001);
 float stone=noiseAt(vec2(floor(ray*5.),floor(length(back)*5.)));
 fire+=vec3(.32,.082,.017)*stone*stone*smoothstep(.8,1.3,slit);
 fire+=vec3(.71,.132,.037)*rim+vec3(.05,.013,.033)*facet;
 vec3 r=normalize(reflection+.08*vec3(cell,0.));
 float shine=pow(max(0.,dot(r,normalize(vec3(-.72,.85,.6)))),70.);
 float dotLight=pow(max(0.,dot(r,normalize(vec3(.35,.5,.91)))),200.);
 return fire+vec3(1.,.94,.79)*(3.*shine+1.65*dotLight)+vec3(.12,.22,.24)*smoothstep(.74,.96,r.y);
}
void main(){
 vec3 v=normalize(V),n=normalize(N);
 if(dot(v,n)<0.) n=-n;
 vec3 r=reflect(-v,n);
 float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
 if(pigment.a>2.5){
  gl_FragColor=vec4(ruby(v,r,rim),1.);
  return;
 }
 vec2 p=vec2(local.x-.48*local.z,local.y+.53*local.z);
 float patina=grain(16.*p+.44*sin(33.*p.yx))*.72+grain(92.*p)*.28;
 float metal=step(.5,pigment.a);
 vec3 base=pigment.rgb*(.69+patina*.56);
 vec3 l=normalize(sunlight);
 float diffuse=.29+.22*n.y+.51*max(dot(n,l),0.)+.23*max(dot(n,normalize(vec3(-.5,.6,1.))),0.);
 float spec=pow(max(dot(l,r),0.),mix(52.,100.,metal));
 float strip=pow(max(0.,dot(r,normalize(vec3(-.68,.65,.28)))),42.);
 float gleam=pow(max(0.,1.-abs(r.y-.29+.027*patina)),17.);
 vec3 light=base*diffuse;
 light+=mix(vec3(.72,.97,1.),vec3(1.,.76,.39),metal)*(.73*spec+.31*strip+.1*gleam);
 light+=base*metal*(.54*gleam+.2*smoothstep(.35,.53,r.y)+.16*patina);
 light+=rim*mix(vec3(.13,.41,.32),vec3(.74,.42,.13),metal);
 light*=daylight;
 if(pigment.a>1.5) {
  float radius=length(lens);
  float angle=atan(lens.y,lens.x+.0001);
  float facet=noiseAt(vec2(floor(2.54*angle),floor(3.*radius)));
  float flash=pow(max(0.,cos(8.*angle+radius*3.)),5.);
  vec3 fire=mix(vec3(.167,.004,.042),vec3(1.,.16,.012),.28*facet+.47*flash+.52*(1.-radius*radius));
  light=fire*pulse+vec3(.92,.57,.35)*(spec+strip+.055*gleam+.31*rim);
 }
 gl_FragColor=vec4(light,1.);
}`;

function spline(rows, n) {
	const path = [];
	for (let k = 0; k < rows.length - 1; k++) {
		const a = rows[Math.max(0, k - 1)], b = rows[k], c = rows[k + 1], d = rows[Math.min(k + 2, rows.length - 1)];
		for (let j = 0; j < n; j++) {
			const t = j / n;
			path.push(b.map((x, i) => x + .5*t*((c[i]-a[i])+t*((2*a[i]-5*x+4*c[i]-d[i])+t*(-a[i]+3*x-3*c[i]+d[i])))));
		}
	}
	path.push(rows.at(-1));
	return path;
}

export async function buildGuardian(scene) {
	const { Vector3, VertexData, TransformNode, ShaderMaterial, Mesh } = BABYLON;
	const material = new ShaderMaterial("Mantis lacquer", scene, { vertexSource, fragmentSource }, {
		attributes: ["position","normal","color","uv"],
		uniforms: ["world", "worldViewProjection", "cameraPosition", "pulse", "sunlight", "daylight"],
	});
	material.backFaceCulling = false;
	const motions = [];
	let triangles = 0;
	function joint(parent, name, x = 0, y = 0, z = 0) {
		const node = new TransformNode(name, scene);
		node.parent = parent;
		node.position.set(x,y,z);
		return node;
	}
	const root = joint(null, "Jade General");
	root.setEnabled(false);

	// Accumulate each articulated piece directly in local coordinates. The
	// last two numbers of each section give the width and depth radii.
	function armour(node, side = 1) {
		const data = new VertexData();
		const pos = data.positions = [], indices = data.indices = [], colours = data.colors = [], uvs = data.uvs = [];
		function point(x,y,z,colour,tone,u=0,v=0) {
			pos.push(side*x,y,z);
			colours.push(colour[0]*tone,colour[1]*tone,colour[2]*tone,colour[3]);
			uvs.push(u,v);
		}
		function join(n) {
			const start = pos.length / 3 - n;
			for (let i=0;i<n;i++) {
				const a=start+i, b=start+(i+1)%n;
				indices.push(a-n,a,b-n,b-n,a,b);
			}
		}
		function oval(colour, x,y,z, rx,ry,rz, tilt=0, n=28) {
			const c=cos(tilt), s=sin(tilt), rows=Math.ceil(n*.57);
			for(let i=0;i<=rows;i++){
				const a=PI*i/rows, radius=sin(a), yy=-cos(a);
				for(let k=0;k<n;k++) {
					const xx=radius*cos(tau*k/n), zz=radius*sin(tau*k/n);
					point(x+c*xx*rx-s*yy*ry,y+s*xx*rx+c*yy*ry,z+zz*rz,colour,.84+.24*yy,
						side*(xx*c-yy*s*ry/rx),yy*c+xx*s*.6);
				}
				if(i) join(n);
			}
		}
		// Offset fillets, inlays and spurs use the same moving frame as the plate.
		function plate(colour, sections, n=24, steps=5, rib=0) {
			const path=spline(sections,steps);
			const rings=path.map(([x,y,z,w,d=w],i)=>{
				const b=path[Math.min(path.length-1,i+1)], a=path[Math.max(0,i-1)];
				const axis=new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
				const across=Vector3.Cross(axis,new Vector3(0,0,1)).normalize(), front=Vector3.Cross(across,axis);
				const width=Math.max(.0001,w), depth=Math.max(.0001,d);
				return (u,v,r=0)=>[x+u*width*across.x+v*depth*front.x,y+u*width*across.y+v*depth*front.y,z+v*depth*front.z,r];
			});
			rings.forEach((ring,i)=>{
				for(let k=0;k<n;k++){
					const a=tau*k/n, flute=cos(a*8+.67*i/rings.length);
					const factor=1+rib*flute;
					const [x,y,z]=ring(cos(a)*factor,sin(a)*factor);
					point(x,y,z,colour,.81+.23*sin(a)+rib*flute*2.7);
				}
				if(i)join(n);
			});
			function sample(t,u,v,r){
				return rings[Math.round(t*(rings.length-1))](u,v,r);
			}
			function trim(c,u,r,lo=.04,hi=.94,flare=0) {
				const band=[];
				rings.forEach((ring,i)=>{
					const t=i/(rings.length-1);
					if(t<lo||t>hi)return;
					const f=sin(PI*(t-lo)/(hi-lo)), s=u+flare*f;
					band.push(ring(s,Math.sqrt(Math.max(0,1-s*s)),r*(.13+.87*f)));
				});
				if(band.length>1)plate(c,band,8,1);
			}
			return { sample, trim };
		}
		function rivet(x,y,z,size) {
			oval(ink,x,y,z,size*1.25,size*1.25,size*.66,0,20);
			oval(gold,x,y,z+size*.18,size,size,size*.63,0,24);
			oval(spark,x,y,z+size*.48,size*.68,size*.68,size*.55,0,24);
		}
		function finish() {
			data.normals=[];
			VertexData.ComputeNormals(pos,indices,data.normals);
			const mesh=new Mesh(node.name+" plates",scene);
			data.applyToMesh(mesh);
			mesh.parent=node;
			mesh.isPickable=false;
			mesh.material=material;
			triangles+=indices.length/3;
		}
		return {oval, plate, rivet, finish};
	}

	const body=joint(root,"Thorax");
	body.scaling.setAll(.945);
	const chest=armour(body);
	chest.oval(ink,0,.562,-1.44,.933,.879,1.62,0,52);
	chest.plate(iron,[[0,.36,-.32,.81,.61],[0,1.48,-.42,.63,.49],[0,2.68,-.27,.49,.38],
		[0,3.21,-.02,.74,.56],[0,3.62,.24,.37,.37],[0,4.19,.75,.39,.37]],48,8,.065);
	// Scale skirts overlap at the waist. Each top edge catches a thin line of gold.
	for(let k=0;k<8;k++){
		const y=2.92-.376*k, z=-.12-.053*k, w=[.86,.69,.57,.53,.77,.98,1.11,1.16][k];
		const d=.34+.36*w;
		const plate=chest.plate(k%2?pine:teal,[[0,y+.36,z-.06,w*.48,d*.57],[0,y+.22,z,w*.91,d*.88],
			[0,y+.05,z,w,d],[0,y-.15,z,w*.78,d*.99],[0,y-.39,z+.14,.005,.01]],48,6,.025);
		for(const s of [-1,1]){
			const line=[];
			for(let j=0;j<=16;j++){
				const a=j*(PI/2)/16;
				line.push([s*w*.967*sin(a),y+.18-.26*cos(a),z+d*cos(a)*1.037,.031]);
			}
			chest.plate(k%2?brass:gold,line,10,2);
			plate.trim(jade,s*.57,.027,.12,.89);
		}
	}
	for(let k=0;k<4;k++){
		const y=1.54-.417*k,z=.182-.023*k;
		const shield=chest.plate(k%2?jade:teal,[[0,y-.63,z+.22,.001,.001],[0,y-.36,z+.17,.26,.133],
			[0,y-.06,z+.102,.53,.27],[0,y+.173,z,.424,.223],[0,y+.259,z-.043,.075,.08]],40,6,.051);
		for(const s of [-1,1]){
			shield.trim(gold,.74*s,.036,.03,.84);
			shield.trim(leaf,.23*s,.023,.09,.91);
		}
		if(!k)chest.rivet(0,y-.048,z+.372,.156);
	}
	for(let k=0;k<5;k++){
		const y=3.2+k*.14;
		chest.oval(k%2?gold:pine,0,y,k*.137,.48-k*.026,.126,.43-k*.02,0,32);
	}
	chest.finish();

	const head=joint(body,"Mask",0,4.21,.88);
	const mask=armour(head);
	const skull=mask.plate(pine,[[0,-.68,.25,.02,.08],[0,-.52,.18,.32,.35],[0,-.28,.11,.69,.49],
		[0,.16,.01,1.15,.61],[0,.44,-.07,1.06,.57],[0,.63,-.14,.61,.43],[0,.71,-.15,.01,.01]],64,6,.021);
	skull.trim(gold,0,.052,.18,.95);
	mask.oval(ink,0,-.58,.44,.36,.26,.26);
	mask.plate(jade,[[0,-.57,.62,.001,.002],[0,-.38,.59,.25,.12],[0,-.01,.52,.42,.19],
		[0,.39,.36,.49,.21],[0,.65,.06,.33,.24],[0,.78,-.32,.002,.001]],48,6,.045);
	mask.plate(gold,[[0,-.51,.69,.002],[0,-.25,.71,.066],[0,.15,.69,.143],[0,.52,.53,.162],
		[0,.85,.21,.085],[0,1.15,-.17,.001]],24,5,.04);
	mask.oval(ink,0,.29,.729,.129,.211,.076);
	mask.oval(spark,0,.29,.776,.102,.185,.089,0,28);
	mask.finish();

	for (const s of [-1,1]){
		// Paired cutting jaws, palps and a smaller inner row of teeth.
		const jaw=joint(head,"Mandible",s*.25,-.44,.43);
		const bite=armour(jaw,s);
		bite.plate(iron,[[.01,.11,0,.063],[.14,-.07,.11,.148],[.14,-.24,.19,.11],[.04,-.39,.29,.054],[-.12,-.41,.34,.001]],26,6,.05)
			.trim(gold,.15,.028,.04,.96);
		bite.plate(brass,[[.1,-.13,.23,.076],[.08,-.29,.3,.061],[-.13,-.41,.34,.001]],20,6);
		for(let i=0;i<3;i++){
			const x=.05-i*.071;
			bite.plate(edge,[[x,-.061,.17,.044],[x-.035,-.146,.23,.037],[x-.086,-.225,.265,.001]],14,5);
		}
		bite.plate(jade,[[.16,.09,-.07,.059],[.29,-.12,.035,.08],[.31,-.3,.15,.036],[.21,-.5,.21,.001]],18,4,.057);
		bite.finish();
		const skirt=armour(body,s);
		for(let i=0;i<4;i++){
			const y=1.43-i*.335, x=.14*i;
			const guard=skirt.plate(i%2?pine:teal,[[.189+x,y,.021,.096,.104],[.48+x,y-.087,-.06,.282,.342],
				[.79+x,y-.235,-.112,.283,.312],[1.149+x,y-.325,-.178,.166,.163],
				[1.428+x,y-.286,-.343,.001,.001]],30,6,.054);
			guard.trim(gold,.14,.041,.02,.99);
			guard.trim(jade,.567,.04);
			for(let j=0;j<4;j++){
				const [a,b,c]=guard.sample(.38+j*.078,-.369,.958);
				skirt.oval(gold,a,b,c,.032,.032,.024,0,12);
			}
		}
		for(let i=0;i<5;i++){
			const z=-.79-.42*i, y=1.415-.023*i*i;
			skirt.plate(i%2?pine:teal,[[0,y,z,.19,.28],[.491,y-.1,z,.256,.353],
				[.886,y-.391,z,.289,.371],[.984,y-.91,z-.12,.174,.266],[.843,y-1.66,z-.298,.002,.001]],
				28,5,.029).trim(brass,-.63,.036);
		}
		skirt.finish();
		const face=armour(head,s);
		face.oval(iron,.824,.112,.19,.592,.455,.434,.41,40);
		face.oval(gold,.83,.096,.347,.58,.418,.338,.41,48);
		face.oval(ink,.83,.083,.424,.55,.38,.312,.41,48);
		face.oval(eye,.84,.092,.509,.491,.328,.284,.41,66);
		const brow=face.plate(jade,[[.147,.073,.654,.004,.002],[.396,.31,.547,.125,.134],[.784,.543,.378,.181,.184],
			[1.102,.619,.081,.166,.174],[1.344,.771,-.251,.078,.091],[1.427,1.01,-.489,.001,.001]],32,6,.04);
		brow.trim(gold,.59,.043,0,.98);
		brow.trim(leaf,-.32,.023,.03,.88);
		face.plate(gold,[[.272,.116,.633,.002],[.526,.392,.47,.06],[.88,.578,.153,.075],[1.18,.747,-.135,.033],[1.291,.997,-.342,.001]],18,6,.04);
		const cheek=face.plate(teal,[[.212,-.575,.43,.018,.02],[.35,-.333,.487,.115,.102],
			[.758,-.267,.375,.131,.122],[1.139,-.142,.151,.096,.111],[1.462,.09,-.08,.002,.001]],24,6,.032);
		cheek.trim(gold,.43,.032);
		for(let i=0;i<4;i++){
			const k=i*.094;
			face.plate(i===0?gold:iron,[[.373+k,-.298,.507-.29*k,.035],[.31+k,-.299-i*.022,.538-.3*k,.024],
				[.23+k,-.417-i*.014,.553-.39*k,.002]],12,4);
		}
		for(let k=0;k<3;k++){
			const f=.081*k;
			face.plate(k===1?jade:teal,[[.375-f,.112-k*.044,.636+f*.369,.017],[.286-f*.51,-.063-k*.05,.684+f*.18,.029],
				[.144,-.28-k*.042,.692-.12*f,.012],[.031,-.401-k*.025,.687-.082*f,.002]],12,4);
		}
		face.oval(iron,.325,.57,.3,.162,.175,.139);
		face.finish();
		const antenna=joint(head,"Antenna",s*.325,.57,.3);
		const feeler=armour(antenna,s);
		const stem=feeler.plate(iron,[[0,0,0,.117],[.107,.397,.11,.079],[.398,.796,.184,.049],
			[.868,1.136,.065,.035],[1.419,1.315,-.258,.027],[1.907,1.29,-.641,.013],[2.229,1.125,-.95,.002]],16,12,.026);
		stem.trim(gold,0,.017,0,.92);
		for(let i=0;i<16;i++){
			const f=i/18;
			const r=.094*pow(1-f,1.86)+.019;
			const band=[stem.sample(f,0,0,r),stem.sample(f+.014,0,0,r*1.035),stem.sample(f+.028,0,0,r*.77)];
			feeler.plate(i===1||i%4===0?gold:jade,band,12,2,.048);
		}
		feeler.plate(gold,[[1.857,1.298,-.58,.015],[2.019,1.244,-.724,.04],[2.267,1.069,-.973,.001]],14,5);
		feeler.finish();

		// Four legs meet the water at different depths. The more distant knees
		// stand above the front pair and frame the folded forelimbs.
		for(let i=0;i<2;i++){
			const hip=joint(body,"Walking leg",s*.67,.91-i*.16,-.2-i*1.09);
			const thigh=armour(hip,s);
			const x=i?2.82:1.64, y=i?1.33:.43, z=i?-.63:.73;
			thigh.oval(iron,0,0,0,.44,.38,.43,.23);
			const upper=thigh.plate(i?teal:jade,[[0,0,0,.1],[x*.18,.03,z*.25,.295],[x*.44,y*.51,z*.5,.254],
				[x*.72,y*.86,z*.74,.203],[x,y,z,.119]],28,7,.053);
			upper.trim(gold,-.69,.042);
			upper.trim(pine,.23,.061);
			for(let k=0;k<6;k++){
				const [a,b,c]=upper.sample(.3+k*.086,-.81,.22,.082);
				thigh.plate(k%2?pine:brass,[[a,b,c,.106],[a+.137,b+.112,c,.076],[a+.277,b+.201,c-.078,.002]],13,4,.033);
			}
			thigh.oval(ink,x,y,z,.235,.222,.232);
			thigh.rivet(x,y,z+.177,.126);
			thigh.finish();

			const knee=joint(hip,"Shin",s*x,y,z);
			const lower=armour(knee,s);
			const length=y+1.6, stride=i?1.06:.76;
			const shin=lower.plate(i?pine:teal,[[0,0,0,.126],[.26,-.33,.06,.231],[stride*.68,-.48*length,.25,.158],
				[stride,-length*.82,.52,.086],[stride+.31,-length,.82,.002]],24,6,.056);
			shin.trim(gold,.32,.035);
			shin.trim(leaf,-.34,.021);
			lower.plate(gold,[[.13,-.326,.092,.078],[.15,-.042,.07,.113],[.256,.152,.009,.078],[.459,.346,-.071,.001]],18,5,.04);
			for(let k=0;k<5;k++){
				const [a,b,c]=shin.sample(.28+k*.097,-.78,.15,.092);
				lower.plate(pine,[[a,b,c,.088],[a+.157,b-.127,c,.054],[a+.196,b-.294,c+.03,.002]],12,4,.03);
			}
			lower.finish();
			motions.push((t,surge)=>{
				const step=.079*sin(t*2.18+s*1.58+i*2.5);
				hip.rotation.z=s*(step+.054*surge);
				knee.rotation.z=-s*(step*1.26+.092*surge);
				hip.rotation.y=s*(.063*cos(t*1.84+s+i*2.77));
			});
		}

		// Long folded wings with branching veins. Their dark bases separate
		// the narrow neck and fighting arms when the fan opens.
		const wing=joint(body,"Wing",s*.49,1.29,-.71);
		const fan=armour(wing,s);
		for(let i=0;i<3;i++){
			const x=1.36+i*.81, y=3.76-i*.55;
			const w=fan.plate([pine,teal,pine][i],[[0,0,-.28*i,.108,.11],[x*.19,y*.23,-.42-.28*i,.307,.143],
				[x*.52,y*.59,-.91-.28*i,.537,.165],[x*.878,y*.89,-1.133-.28*i,.36,.117],
				[x,y,-1.21-.28*i,.021,.019],[x+.02,y+.015,-1.25-.28*i,.002,.001]],40,7,.036);
			w.trim(i?brass:gold,-.915,.045,.06,.81);
			w.trim(jade,.02,.051,.08,.82);
			w.trim(leaf,-.081,.018,.18,.81);
			for(let j=1;j<8;j++){
				for(const direction of [-1,1]){
					const t=.096+j*.072;
					fan.plate(j%3===0?gold:jade,[w.sample(t,0,1,.018),w.sample(t+.079,direction*.36,.935,.013),w.sample(t+.122,direction*.89,.49,.001)],8,3);
				}
			}
		}
		fan.finish();

		// The coxa drops away from the neck. The femur folds back up and the
		// serrated tibia swings down across its row of opposing spines.
		const shoulder=joint(body,"Shoulder",s*.66,2.965,.018);
		const upper=armour(shoulder,s);
		const arm=upper.plate(iron,[[0,0,0,.288],[.39,-.176,.151,.368],[.88,-.685,.298,.257],[1.37,-1.063,.522,.196]],36,9,.064);
		arm.trim(gold,.57,.059,.12,1);
		arm.trim(teal,-.24,.053,.02,.86);
		for(let k=0;k<3;k++){
			const x=.164*k, y=-.225*k;
			const guard=upper.plate(k===0?jade:teal,[[-.277+x,-.249+y,.14+.098*k,.072,.107],
				[-.053+x,.016+y,.107+.126*k,.416,.384],[.272+x,.057+y,.059+.131*k,.39-.043*k,.364-.029*k],
				[.637+x,.182+y,-.013+.141*k,.247,.211],[.982+x,.489+y,-.219+.182*k,.003,.001]],32,7,.044);
			guard.trim(gold,.63,.049,.03,.992);
			guard.trim(leaf,-.54,.033);
		}
		upper.rivet(.221,.035,.522,.158);
		upper.oval(ink,1.37,-1.063,.522,.327,.321,.31);
		upper.finish();

		const elbow=joint(shoulder,"Femur",s*1.37,-1.063,.522);
		const femur=armour(elbow,s);
		const shaft=femur.plate(jade,[[0,0,0,.166,.181],[.254,.38,.085,.346,.304],[.636,.978,.182,.431,.322],
			[.982,1.665,.306,.326,.281],[1.167,2.279,.428,.189,.188],[1.198,2.494,.486,.148,.166]],44,8,.033);
		shaft.trim(gold,-.72,.051,.01,.98);
		shaft.trim(iron,.46,.072,.01,.98,.132);
		shaft.trim(gold,.367,.029,.01,.98,.132);
		shaft.trim(leaf,.104,.034,.01,.98);
		femur.rivet(0,0,.232,.205);
		for(let k=0;k<9;k++){
			const t=.242+.069*k;
			const [x,y,z]=shaft.sample(t,.85,.31);
			const f=k%2?.197:.32;
			femur.plate(k%2?brass:gold,[[x,y,z,.086],[x+.163,y+.036,z+.033,.079],
				[x+f,y+.181,z+.078,.003]],16,5,.037);
			const [a,b,c]=shaft.sample(t,-.184,.975);
			femur.oval(k%2?pine:gold,a,b,c,.038,.063,.024,-.48,14);
		}
		for(let i=0;i<3;i++){
			const [x,y,z]=shaft.sample(.21+i*.204,-.83,.31);
			femur.plate(pine,[[x,y,z,.092],[x-.021,y+.21,z,.123],[x-.042,y+.461,z-.104,.001]],18,6,.051)
				.trim(gold,.236,.031);
		}
		femur.oval(iron,1.198,2.494,.486,.31,.32,.284);
		femur.finish();
		const wrist=joint(elbow,"Sickle",s*1.198,2.494,.486);
		const sword=armour(wrist,s);
		// A continuous bright ground edge runs beneath a darker, fuller spine.
		const steel=sword.plate(edge,[[0,0,0,.166,.142],[.371,-.146,.104,.267,.143],[.714,-.552,.248,.344,.127],
			[.892,-1.106,.358,.309,.099],[.87,-1.777,.446,.25,.073],[.64,-2.413,.514,.162,.068],
			[.143,-2.958,.592,.093,.031],[-.465,-3.334,.673,.001,.001]],32,9);
		const fuller=sword.plate(gold,[[0,0,0,.203,.177],[.377,-.097,.096,.29,.193],[.783,-.526,.245,.324,.187],
			[.969,-1.087,.344,.269,.146],[.926,-1.75,.44,.224,.111],[.682,-2.397,.508,.139,.088],
			[.167,-2.937,.583,.074,.05],[-.465,-3.334,.673,.001,.001]],16,9);
		fuller.trim(brass,-.187,.028,.048,.894);
		fuller.trim(edge,-.364,.023,.03,.96);
		const groove=[];
		for(let i=0;i<=52;i++){
			const u=i/52;
			groove.push(fuller.sample(.049+.821*u,-.176,1.105,.027*sin(PI*u)+.002));
		}
		sword.plate(teal,groove,8,1);
		for(let i=0;i<5;i++){
			const t=.161+i*.067;
			const [x,y,z]=fuller.sample(t,-.18,1.17);
			sword.oval(pine,x,y,z,.057-i*.003,.08-i*.004,.021,.62-.17*i,16);
			sword.oval(edge,x,y,z+.02,.021,.031,.014,.62-.17*i,14);
		}
		fuller.trim(edge,.371,.02,.012,.917);
		for(let k=0;k<9;k++){
			const t=.248+.052*k;
			const [x,y,z]=steel.sample(t,.905,.21);
			const length=.199-.01*k;
			sword.plate(k%3===0?edge:gold,[[x,y,z,.081,.043],[x-length*.64,y-.091,z,.051,.03],[x-length,y-.221,z+.039,.001,.001]],12,4);
		}
		const pommel=sword.plate(teal,[[-.058,-.171,.044,.111,.128],[.022,.016,.001,.36,.308],[.201,.307,-.026,.238,.193],
			[.426,.503,-.081,.11,.084],[.546,.812,-.212,.002,.001]],32,6,.062);
		pommel.trim(gold,-.64,.036);
		sword.rivet(.019,.049,.266,.206);
		sword.plate(brass,[[.139,-.082,.201,.037],[.281,-.07,.212,.089],[.582,-.003,.206,.036],[.769,.161,.095,.001]],20,5,.044);
		sword.finish();

		motions.push((t,surge,left,right)=>{
			const [stroke,lift]=s>0?left:right;
			const flick=sin(t*3.7+s*1.471);
			jaw.rotation.z=s*(.093*flick+.193*stroke+.08*surge);
			jaw.rotation.y=s*(.123*sin(t*3.02+s)+.082);
			antenna.rotation.z=s*(.072*sin(t*2.82+s*.46)+.085*surge-.103*stroke);
			antenna.rotation.x=.147*sin(t*2.08+s*1.36)+.125*lift;
			wing.rotation.z=s*(.104*cos(1.31*t+.47*s)-.15*surge-.177*lift);
			wing.rotation.y=s*(-.11+.1*sin(3.04*t-.37*s)+.095*stroke+.31*lift);
			shoulder.rotation.z=s*(.094*sin(t*1.83+s*1.69)+.177*lift-.294*stroke);
			shoulder.rotation.y=s*(.058*sin(t*1.31+s*1.147)-.118*stroke);
			elbow.rotation.z=s*(-.049*sin(1.97*t+s)-.185*lift+.083*stroke+.037*surge);
			elbow.rotation.x=.044*cos(2.14*t+s)+.096*stroke;
			wrist.rotation.z=s*(.073*sin(t*2.76+s*1.57)+.213*lift-.623*stroke);
			wrist.rotation.x=.071*sin(t*2.26+s*1.71)-.036*stroke;
			wrist.rotation.y=s*(.146*sin(t*1.623+s)+.148*stroke);
		});
		if(globalThis.scheduler?.yield) await scheduler.yield();
		if(scene.isDisposed)return null;
	}

	// The pickups to each cut have a longer backswing. The last attack is
	// a pair of almost simultaneous inward slashes at the final cadence.
	const sun=scene.getLightByName("sun");
	const key=new Vector3(.64,.88,.62);
	const strikes=[
		[16,24,30,37.5,48,54.5,63,74,80,90,94,102,108.75,116,120,125],
		[19,26,32,40,46.5,51,56,67.5,79.5,86,92,96,104,110,116.5,121.5,125.5],
	];
	function attack(beat,beats) {
		let cut=0,lift=0;
		for(const at of beats){
			const t=beat-at;
			if(t < -2.5 || t > 3) continue;
			lift+=Math.exp(-4*(t+.85)**2);
			cut+=Math.exp(-(t<0?12:1.71)*t*t);
		}
		return [cut,lift];
	}
	function animate(t,surge=0){
		const beat=t*info.bpm/60;
		const left=attack(beat,strikes[0]),right=attack(beat,strikes[1]);
		const cut=left[0]+right[0], lift=left[1]+right[1], twist=left[0]-right[0];
		const breath=sin(t*2.06);
		body.position.y=.075*breath+.066*surge-.081*cut;
		body.rotation.z=.033*cos(t*1.32)-.036*twist;
		body.rotation.x=.018*breath+.045*cut-.024*lift;
		body.rotation.y=.055*sin(t*.93)-.042*twist;
		head.rotation.y=.122*sin(t*1.58)+.081*Math.tanh(5*sin(t*1.06))+.108*twist;
		head.rotation.z=.094*cos(t*1.26)-.082*twist;
		head.rotation.x=.071*sin(t*2.09)+.071*cut-.074*lift;
		for(const move of motions)move(t,surge,left,right);
		if(sun?.direction) key.copyFrom(sun.direction).scaleInPlace(-1);
		material.setVector3("sunlight",key);
		material.setFloat("daylight",sun?.intensity==null?1:Math.min(1.1,.47+.33*sun.intensity));
		material.setFloat("pulse",.82+.15*surge+.085*sin(t*3.41)+.31*cut);
	}
	animate(0);
	return {root, triangles, animate};
}
