// The moon serpent. The body, scutes and fins share a coordinate along
// the spine so the entire coil can undulate without opening seams.
export const info = { name: "Veil of the Moon", track: "Tide of the Black Moon", bpm: 156, color: "#bb91ff" };

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec2 uv, uv2;
attribute vec4 color;
uniform mat4 world, worldViewProjection;
uniform vec3 eyePosition, offset;
uniform float time, surge;
varying vec3 sight, surface, local;
varying vec2 cut;
varying vec4 paint;
varying float light;
void main() {
 vec3 p = position;
 float s = uv2.x;
 if (s >= 0.) {
  float neck = 1. - smoothstep(.6,6.7,s);
  float tail = smoothstep(14.,21.,s);
  float a = 2.01*time-s*.92;
  p += neck*offset;
  p += vec3(.12*sin(a),.135*sin(a+.9),.12*cos(a))*(1.-neck);
  p += tail*vec3(.34*sin(1.45*time-s*.53), .12*cos(a)+surge*.25, .47*cos(1.45*time-s*.53));
 } else if (s < -1.) {
  float f = -s-1.;
  p.z += f*(.16*sin(3.*time-4.*f+p.y)+surge*.21);
  p.y += f*.09*cos(2.*time-5.*f);
 }
 gl_Position = worldViewProjection*vec4(p,1.);
 surface = mat3(world)*normal;
 sight = eyePosition-(world*vec4(p,1.)).xyz;
 local = position;
 paint = color;
 cut = uv;
 light = uv2.y;
}
`;

const fragmentSource = `
precision highp float;
uniform float time, surge;
varying vec3 sight, surface, local;
varying vec2 cut;
varying vec4 paint;
varying float light;
float sat(float x) { return clamp(x,0.,1.); }
float hash(vec2 p) {
 vec3 q=fract(p.xyx*vec3(.11369,.1031,.13787));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
            mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
void main(){
 vec3 V=normalize(sight), N=normalize(surface);
 if(dot(N,V)<0.) N=-N;
 vec3 R=reflect(-V,N);
 float edge=pow(1.-sat(dot(N,V)),3.);
 float key=sat(dot(N,normalize(vec3(-.51,.78,.51))));
 float rim=sat(dot(N,normalize(vec3(.84,.43,-.41))));
 float white=pow(sat(dot(R,normalize(vec3(-.44,.68,.62)))),65.);
 float blue=pow(sat(dot(R,normalize(vec3(.91,.31,-.27)))),26.);
 float pulse=.91+.12*sin(3.*time)+.36*surge;
 vec2 p=local.xy+local.z*vec2(.58,-.73);
 float grain=noise(17.*p+.42*noise(8.*p))+.64*noise(79.*p);
 float veil=sin(7.*local.z+3.7*local.x+17.*dot(N,V)+grain*2.);
 vec3 albedo=paint.rgb*(.79+.26*grain);
 float metal=paint.a;
 albedo*=1.+metal*vec3(.23*veil,-.2*veil,-.04*veil);
 vec3 col=albedo*(vec3(.39,.38,.51)+1.03*key+rim*vec3(.52,.65,.83));
 col+=metal*(.24*edge+.04*rim)*vec3(.37,.7,1.);
 col+=metal*(white*vec3(.87,.93,1.)+blue*vec3(.36,.56,.93))*(.41+.46*grain);
 col+=max(0.,light)*paint.rgb*pulse;
 if(light < -.5) {
  // Refract a ring of amber fibres under each cut cornea. The streaks
  // through the centre of the facets remain bright as the lids narrow.
  vec2 q=cut+(.055*refract(-V,N,.64).xy);
  float angle=atan(q.y,q.x+.00001), r=length(q);
  float ray=.5+.5*sin(87.*angle+4.*sin(12.*r+angle)+sin(152.*angle));
  float facet=hash(floor(vec2(angle*4.45,r*4.+.15)));
  float ice=pow(sat(cos(17.*angle+7.*r)),6.);
  float flash=.24+.61*facet+.57*ice+.29*ray;
  if (light > -1.5) {
   float slit=abs(q.x)*5.2+q.y*q.y*(1.57+surge*.31);
   vec3 iris=mix(vec3(2.4,1.15,.18),vec3(.55,.023,.047),smoothstep(.29,.93,r));
   iris*=flash*pulse*(1.-smoothstep(.75,1.08,r));
   iris+=vec3(2.4,1.9,.82)*exp(-3.*abs(slit-1.))*pulse;
   col=mix(vec3(.004,.002,.014),iris,smoothstep(.9,1.03,slit));
  } else {
   col=flash*pulse*mix(vec3(.41,1.47,1.84),vec3(.25,.06,.72),smoothstep(.09,1.,r));
  }
  col+=vec3(.65,.87,1.)*(.37*edge+.06*facet+white*3.7+blue*2.);
  col+=2.3*vec3(1.,.92,.76)*(1.-smoothstep(.02,.081,distance(cut,vec2(-.31,.43))));
 }
 gl_FragColor=vec4(col,1.);
}
`;

const {sin, cos, PI, abs, min, max, pow} = Math;
const tau=2*PI;
const black=[.007,.006,.023], ink=[.013,.025,.067], midnight=[.033,.065,.145],
	tide=[.047,.25,.32], opal=[.26,.54,.62], pale=[.67,.76,.91],
	lilac=[.39,.22,.83], dusk=[.102,.036,.31], glow=[.25,.72,1.],
	brass=[.43,.17,.057], gold=[.92,.51,.18], ivory=[.93,.8,.63];
const mix=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const tint=(a,t)=>[a[0]*t,a[1]*t,a[2]*t];
const clamp=x=>min(1,max(0,x));

// Interpolate positions, widths and depths together.
function spline(points,s){
	const i=max(0,min(points.length-2,Math.floor(s))), f=max(0,min(1,s-i));
	const a=points[max(0,i-1)], b=points[i], c=points[i+1], d=points[min(points.length-1,i+2)];
	return b.map((v,k)=>v+.5*f*(c[k]-a[k]+f*(2*a[k]-5*v+4*c[k]-d[k]+f*(3*(v-c[k])+d[k]-a[k]))));
}

export async function buildGuardian(scene) {
	const {Vector3:V, Mesh, VertexData, TransformNode, ShaderMaterial}=BABYLON;
	const v=(x,y,z)=>new V(x,y,z);
	const joint=(name,parent)=>{
		const node=new TransformNode(name,scene);
		node.parent=parent;
		return node;
	};
	const root=joint("Moon serpent",null);
	root.setEnabled(false);
	const head=joint("Crowned head",root), jaw=joint("Lower jaw",head);
	const mat=new ShaderMaterial("Lunar opal",scene,{vertexSource,fragmentSource},{
		attributes:["position","normal","uv","uv2","color"],
		uniforms:["world","worldViewProjection","eyePosition","offset","time","surge"],
	});
	mat.backFaceCulling=false;
	const offset=v(0,0,0);
	let data, triangles=0;
	function begin(){
		data=new VertexData();
		for(const k of ["positions","indices","uvs","uvs2","colors","normals"]) data[k]=[];
	}
	function point(p,c,metal=.45,shine=0,s=-1,u=0,w=0){
		data.positions.push(p.x,p.y,p.z);
		data.colors.push(...c,metal);
		data.uvs.push(u,w);
		data.uvs2.push(s,shine);
	}
	function grid(rows,sides,sample,wrap=true){
		const n=sides+(wrap?0:1);
		for(let i=0;i<=rows;i++){
			const first=data.positions.length/3;
			for(let k=0;k<n;k++) sample(i/rows,k/sides,i,k);
			if(i) for(let j=0;j<sides;j++){
				const a=first+j,b=first+(j+1)%n;
				data.indices.push(a-n,b-n,b,a-n,b,a);
			}
		}
	}
	function finish(parent,name){
		const mesh=new Mesh(name,scene);
		VertexData.ComputeNormals(data.positions,data.indices,data.normals);
		data.applyToMesh(mesh);
		mesh.isPickable=false;
		mesh.parent=parent;
		mesh.material=mat;
		// The tail and hood can extend outside their resting bounds.
		mesh.alwaysSelectAsActiveMesh=true;
		triangles+=data.indices.length/3;
		begin();
	}
	// Sweep a ridged taper along a curved centre line. The fifth entry in
	// each control point is its place along the spine, or the length of a fin.
	function horn(path,c,end=c,sides=14,rows=16,flutes=0,light=0){
		let across,along,o,r,t;
		grid(rows,sides,(f,u,i,k)=>{
			if(!k){
				const s=f*(path.length-1);
				const [x,y,z,width,bone]=spline(path,s);
				o=v(x,y,z); r=max(.0003,width); t=bone??-1;
				const axis=v(...spline(path,s+.01)).subtract(v(...spline(path,s-.01))).normalize();
				across??=abs(axis.y)<.8?V.Up():V.Right();
				along=V.Cross(axis,across).normalize();
				across=V.Cross(along,axis);
			}
			const a=tau*u, h=cos(7*a+2*f), radius=r*(1+flutes*(h+.3*cos(29*f)));
			const p=o.add(across.scale(radius*cos(a))).add(along.scale(radius*sin(a)));
			point(p,tint(blend(c,end,f**1.5),.88+.11*sin(a)+flutes*h),.55,light,t);
		});
	}
	// Cut individual facets to retain their sharp edges. Leave each pupil
	// upright in the slanting socket.
	function jewel(x,y,z,rx,ry,rz,tilt,eye=false,side=1){
		const layers=[[.001,-.8],[.84,-.34],[1,0],[.91,.44],[.63,.81],[.29,.966],[.001,1]];
		let last;
		const sides=eye?24:10;
		layers.forEach(([r,h],i)=>{
			const ring=Array.from({length:sides},(_,k)=>{
				const a=tau*(k+.5*(i%2))/sides;
				const dx=rx*r*cos(a), dy=ry*r*sin(a)*(eye?1-.29*abs(cos(a)):1);
				return [v(x+dx,y+dy+tilt*dx,z+h*rz-(eye?.5*side*dx:0)),r*cos(a),r*sin(a)+tilt*dx/ry];
			});
			function face(...q){
				const k=data.positions.length/3;
				for(const [p,u,w] of q) point(p,opal,1,eye?-1:-2,-1,u,w);
				data.indices.push(k,k+1,k+2);
			}
			if(last) ring.forEach((p,k)=>{
				const j=(k+1)%sides;
				if(i%2){face(last[k],p,last[j]);face(last[j],p,ring[j]);}
				else {face(last[k],p,ring[j]);face(last[j],last[k],ring[j]);}
			});
			last=ring;
		});
	}
	let deadline=performance.now()+7;
	async function pause(){
		if(performance.now()<deadline)return;
		if(globalThis.scheduler?.yield)await scheduler.yield();
		else await new Promise(done=>setTimeout(done,0));
		deadline=performance.now()+7;
	}
	begin();

	const spine=[
		[-.27,3.82,.39,.63],[-.94,3.68,-.36,.68],[-1.29,3.05,-.54,.68],
		[-1.12,2.43,-.31,.65],[-.37,1.93,.24,.69],[.26,1.36,.78,.76],
		[.21,.61,1.19,.81],[-.6,.22,1.47,.84],[-1.99,.23,1.54,.8],
		[-3.03,.63,1.22,.69],[-3.54,1.26,.32,.65],[-3.26,1.57,-.84,.66],
		[-2.08,.78,-1.65,.64],[-.04,.19,-1.71,.62],[1.95,.18,-1.19,.55],
		[3.04,.68,-.61,.5],[3.64,1.63,.12,.45],[3.64,2.36,.07,.38],
		[3.32,2.97,-.14,.32],[2.86,3.6,-.45,.23],[2.87,4.24,-.54,.15],
		[3.46,4.91,-.53,.006]
	];
	const frames=[],steps=24, end=spine.length-1;
	let front=V.Forward();
	for(let i=0;i<=steps*end;i++){
		const s=i/steps, [x,y,z,r]=spline(spine,s);
		const axis=v(...spline(spine,s+.01)).subtract(v(...spline(spine,s-.01))).normalize();
		const side=V.Cross(front,axis).normalize();
		front=V.Cross(axis,side);
		frames.push({p:v(x,y,z),r,front,side});
	}
	function scaleAt(s,a,height=0){
		const t=clamp(s/end)*end*steps, i=min(frames.length-2,Math.floor(t));
		function at({p,r,front,side}){
			return p.add(front.scale(cos(a)*r*(1+height))).add(side.scale(sin(a)*r*(1+height)));
		}
		return V.Lerp(at(frames[i]),at(frames[i+1]),t-i);
	}
	grid(320,48,(f,u)=>point(scaleAt(end*f,tau*u),ink,.25,0,end*f));
	// A broad nacre breast in the middle of every row, then two offset
	// ranks of overlapping, convex kite-shaped scales around the flanks.
	const ranks=18;
	for(let s=.075, row=0;s<20.95;row++){
		const speed=v(...spline(spine,s+.04)).subtract(v(...spline(spine,s-.04))).length()/.08;
		const r=spline(spine,s)[3], step=max(.071,.29*r/speed);
		for(let i=0;i<ranks;i++){
			const a=.655+(i+.5)*(tau-1.31)/ranks;
			const centre=s+step*.53*(i%2);
			const strength=.48+.19*sin(3.3*a+row*.31)+.24*cos(6.5*a-row*.51);
			const c=blend(midnight,tide,strength);
			const flame=i===1||i===ranks-2, stars=flame&&row%4===0;
			grid(7,6,(f,u)=>{
				const x=2*u-1, w=pow(sin(PI*f),.69)*(.92+.34*f);
				const time=max(0,centre+(f-.44)*step*1.95);
				const edge=abs(x),ridge=(1-.77*edge)*sin(PI*f);
				const p=scaleAt(time,a+x*.171*w,.004+.087*ridge+.087*f*f);
				const coat=blend(c,flame?lilac:opal,min(1,.24*ridge+.36*f*f+.31*edge**6));
				point(p,tint(coat,.47+.49*f+.25*ridge),.64,stars?ridge*.84:0,time);
			},false);
			if(stars){
				// A four-point star follows the curve of every fourth violet scale.
				grid(4,16,(f,u)=>{
					const radius = f*(.82+.14*cos(row*.46))*(.28+.72*pow(abs(cos(2*tau*u)),3));
					const t = centre+step*(.26+.54*radius*cos(tau*u));
					const p = scaleAt(t,a+.114*radius*sin(tau*u),.16-.039*f*f);
					point(p,blend(pale,glow,f),.4,1.17-f,t);
				});
			}
		}
		grid(6,22,(f,u)=>{
			const x=2*u-1;
			const time=max(0,s+step*(1.25*(f-.5)-.73*abs(x)**1.6));
			const p=scaleAt(time,.693*x,.014+.075*sin(PI*f)+.019*cos(9*x)*sin(PI*f));
			const color=blend(pale,opal,.42-.24*cos(x*4)+.17*sin(3*s));
			point(p,tint(abs(x)>.95?gold:color,.36+.43*sin(f*PI*.83)),.47,0,time);
		},false);
		if(row%2===0){
			const h=.83+.39*sin(2*s);
			const path=[[0,.88,.142],[.37,1.18,.11],[.89,1.36,.057],[1.63,1.46,.002]].map(([u,k,w])=>{
				const t=s+u*step, p=scaleAt(t,PI,(k-1)*h);
				return [p.x,p.y,p.z,r*w,t];
			});
			horn(path,dusk,lilac,11,9,.09,.18);
		}
		s+=step;
		if(row%5===0){
			await pause();
			if(scene.isDisposed)return null;
		}
	}
	finish(root,"Scales of the tide");
	// A fan has an articulated leading ray, a scalloped membrane between
	// every pair of rays, and a line of small lights along its trailing edge.
	function fan(rays,tail=false){
		const bones=rays.map(curve=>curve.map(([x,y,z,t],k)=>[x,y,z,tail?t:-1-k/(curve.length-1)]));
		function ray(i,f){return spline(bones[i],f*(bones[i].length-1));}
		function sail(i,f,u){
			const t=f*(1-.19*sin(u*PI)*f);
			const a=ray(i,t), b=ray(i+1,t);
			const [x,y,z,s]=a.map((value,j)=>mix(value,b[j],u));
			return [x,y,z+sin(u*PI)*sin(t*PI)*(.1+.015*sin(9*u)),s];
		}
		bones.forEach((curve,i)=>{
			horn(curve.map(([x,y,z,s],k)=>[x,y,z,[.11,.085,.043,.002][k],s]),midnight,opal,14,24,.11);
			horn(curve.map(([x,y,z,s],k)=>[x,y,z+[.094,.071,.04,0][k],[.041,.029,.014,.001][k],s]),brass,gold,9,21,.06,.22);
			if(!i)return;
			grid(27,20,(f,u)=>{
				const [x,y,z,s]=sail(i-1,f,u);
				const streak=sin(16*u+f*4)*.2+.08*sin(67*u-2*f);
				const c=blend(dusk,lilac,clamp((f-.28)*1.25+streak));
				point(v(x,y,z),tint(c,.42+.47*sin(u*PI)),.27,.07+.5*f**2,s);
			},false);
			const hem=[];
			for(let j=0;j<9;j++){
				const [x,y,z,s]=sail(i-1,.99,j/8);
				hem.push([x,y,z,.012*sin(j/8*PI)+.001,s]);
			}
			horn(hem,lilac,glow,8,16,0,.98);
			for(let j=1;j<8;j++){
				const [x,y,z,s]=sail(i-1,.89-.03*sin(j*2),j/8);
				const r=j===4?.026:.013;
				grid(4,7,(f,u)=>{
					const h=r*sin(PI*f);
					point(v(x+h*cos(tau*u),y-1.5*r*cos(PI*f),z+h*sin(tau*u)),glow,.3,1.25,s);
				});
			}
		});
	}
	fan([
		[[2.87,3.61,-.45,19],[2.96,4.38,-.5,20],[3.59,4.82,-.54,21],[3.59,5.7,-.61,21]],
		[[2.92,3.67,-.46,19],[3.24,4.17,-.52,20],[3.83,4.52,-.48,21],[4.24,5.23,-.52,21]],
		[[3.01,3.47,-.44,19],[3.39,3.96,-.28,20],[4.16,4.2,-.12,20.6],[4.82,4.99,.05,21]],
		[[3.03,3.38,-.34,18.9],[3.63,3.78,-.18,19.6],[4.16,3.87,-.12,20.4],[4.68,4.28,.07,21]],
		[[3.13,3.31,-.26,18.7],[3.57,3.53,-.08,19.5],[4.02,3.53,-.06,20],[4.53,3.72,-.02,20.6]]
	],true);
	finish(root,"Tail fan");
	await pause();
	if(scene.isDisposed)return null;

	// Cross sections of the upper and lower jaws. Shape the palate too,
	// since it is visible whenever the head rises above the pool.
	function loft(path,lower=false){
		grid(58,68,(f,u)=>{
			const [z,w,b,t]=spline(path,f*(path.length-1)), a=tau*u;
			const x=w*cos(a), h=sin(a), top=lower?h>0:h<0;
			const y=mix(b,t,.5+.5*Math.sign(h)*abs(h)**.74);
			const c=top?blend(black,[.16,.019,.063],abs(cos(a))):blend(midnight,tide,.43+.29*h+.16*cos(9*a));
			point(v(x,y,z),tint(c,.84+.11*sin(23*f+7*a)+.12*cos(19*a)),top?.08:.6);
		});
	}
	loft([[-.85,.01,-.1,.08],[-.57,.69,-.39,.59],[0,.91,-.39,.77],
							[.41,.85,-.34,.63],[.75,.64,-.32,.32],[1.01,.46,-.34,.16],
							[1.34,.51,-.32,.15],[1.59,.47,-.29,.22],[1.74,.30,-.28,.08],[1.79,.001,-.22,-.16]]);
	horn([[0,.18,1.44,.035],[0,.26,1.05,.14],[0,.43,.77,.22],[0,.66,.39,.29],[0,.81,-.11,.17],[0,.85,-.57,.001]],midnight,opal,30,38,.09);
	horn([[0,.57,.56,.21],[0,.87,.28,.17],[0,1.12,0,.12],[0,1.39,-.29,.001]],brass,gold,26,28,.14);
	grid(20,36,(f,u)=>{
		const height=-cos(PI*f), width=sin(PI*f);
		point(v(.207*width*cos(tau*u),.72+.35*height,.715+.077*width*sin(tau*u)),brass,.67);
	});
	jewel(0,.72,.79,.157,.283,.17,0);
	// Gilded setting on the brow, worked in two fine ridges.
	for(const ring of [0,1]){
		const path=[];
		for(let k=0;k<=22;k++){
			const a=tau*k/22;
			path.push([(.165+.032*ring)*sin(a),.72+(.294+.045*ring)*cos(a),.799-.062*ring,.022+.004*sin(10*a)]);
		}
		horn(path,ring?brass:gold,ring?gold:ivory,11,56,.033,.17);
	}
	for(const side of [-1,1]){
		const sweep=(path,...args)=>horn(path.map(([x,...rest])=>[side*x,...rest]),...args);
		// Bony sockets, flared brows and cheek spines taper into the hood.
		const x=.597*side;
		sweep([[.14,.05,.93,.07],[.37,.085,.8,.25],[.68,.18,.58,.28],[.88,.27,.31,.16],[1.08,.43,-.06,.001]],black,ink,24,30);
		jewel(x,.139,.96,.329,.193,.14,side*.385,true,side);
		sweep([[.075,.208,1.01,.027],[.29,.252,.949,.103],[.61,.42,.758,.156],[.92,.563,.41,.127],[1.34,.92,.04,.002]],brass,gold,25,35,.105);
		sweep([[.19,.19,.995,.014],[.42,.293,.929,.036],[.77,.464,.666,.056],[1.19,.757,.166,.001]],pale,opal,12,25);
		sweep([[.22,-.01,.945,.007],[.51,-.07,.888,.047],[.81,.054,.648,.089],[1.08,.22,.31,.031],[1.34,.5,.08,.001]],opal,tide,18,30,.08);
		for(let k=0;k<4;k++){
			const a=k*.125;
			sweep([[.42,-.16-a*.18,.855-a,.041],[.76,-.164-a*.6,.688-a,.116],
					[1.02,-.124-a,.37-a,.081],[1.43-a*.38,.087-1.86*a,-.03-a,.001]],k%2?midnight:tide,opal,18,22,.145);
		}
		// Thin lines of nacre mark the edges of the orbital plates.
		sweep([[.31,.018,1.068,.008],[.53,-.051,.995,.025],[.793,.033,.839,.039],
				[1.034,.242,.46,.021],[1.28,.453,.113,.001]],ivory,gold,12,28,.051,.13);
		sweep([[.256,.221,1.058,.006],[.406,.309,1.026,.027],[.69,.472,.865,.026],
				[1.013,.647,.416,.019],[1.34,.92,.04,.002]],gold,pale,13,26,.056,.22);
		// Upturned nostril and rolled, gold-edged lip.
		sweep([[.175,.063,1.707,.01],[.271,.084,1.65,.076],[.385,.106,1.53,.084],[.474,.054,1.32,.006]],ink,black,20,19);
		sweep([[.14,-.027,1.741,.012],[.228,.122,1.69,.035],[.36,.191,1.56,.051],[.437,.219,1.415,.039],[.46,.238,1.24,.001]],brass,gold,15,24,.08);
		sweep([[-.012,-.189,1.756,.041],[.335,-.19,1.698,.061],[.512,-.161,1.47,.064],[.469,-.169,1.04,.059],
				[.733,-.227,.661,.086],[.91,-.25,.33,.04],[1.07,-.21,.19,.001]],tide,opal,18,34,.081);
		sweep([[-.011,-.229,1.757,.02],[.313,-.245,1.69,.028],[.509,-.218,1.47,.025],[.463,-.216,1.04,.026],
				[.73,-.288,.661,.036],[.895,-.294,.33,.001]],gold,brass,10,31);
		for(const [x,z] of [[.18,1.762],[.31,1.729],[.427,1.641]]){
			jewel(side*x,-.11,z,.021,.03,.025,0);
		}
		sweep([[.34,-.237,1.574,.103],[.355,-.391,1.61,.079],[.344,-.589,1.588,.047],[.302,-.796,1.455,.002]],ivory,pale,22,23,.045);
		for(let k=0;k<8;k++){
			const x=k<2?.063+.118*k:.391+.15*max(0,k-5)/2, z=k<2?1.692-k*.022:1.38-(k-2)*.137;
			sweep([[x,-.235,z,.052],[x+.011,-.344,z,.042],[x-.018,-.429-.03*cos(k*3),z-.06,.001]],ivory,pale,12,12);
		}
		// Inward crescents with a raised gilded groove.
		sweep([[.41,.475,.08,.31],[.76,.78,-.086,.262],[1.084,1.176,-.39,.19],[1.065,1.663,-.713,.108],[.663,2.115,-.977,.001]],brass,ivory,42,43,.11);
		sweep([[.44,.598,.33,.034],[.802,.915,.133,.071],[1.113,1.264,-.234,.055],[1.049,1.717,-.645,.031],[.663,2.115,-.977,.001]],gold,pale,16,38,.063,.27);
		sweep([[.788,.747,-.145,.135],[1.12,.993,-.36,.087],[1.402,1.446,-.573,.001]],brass,gold,19,23,.11);
		sweep([[.072,.282,.978,.023],[.21,.519,.809,.052],[.221,.836,.553,.05],[.383,1.101,.19,.001]],gold,ivory,13,23,.08);
		for(let i=0;i<5;i++){
			const y=.14*i-.18;
			sweep([[.742,y,.1,.1],[.956,y+.023,-.142,.123],[1.21,y+.054,-.37,.001]],tide,opal,18,18,.13);
		}
		await pause();
		if(scene.isDisposed)return null;
	}
	finish(head,"Mask and eyes");

	const fins=[],whiskers=[];
	for(const side of [-1,1]){
		const hood=joint("Gill fan",head);
		fins.push({hood,side});
		fan([
			[[.48,.47,-.18],[1.03,.86,-.53],[1.62,1.21,-.91],[1.88,1.84,-1.28]],
			[[.62,.37,-.12],[1.26,.67,-.42],[1.93,.89,-.86],[2.45,1.53,-1.27]],
			[[.71,.26,-.09],[1.36,.48,-.35],[2.02,.53,-.75],[2.82,.99,-1.17]],
			[[.72,.07,-.03],[1.43,.23,-.27],[2.19,.14,-.69],[2.86,.32,-.91]],
			[[.71,-.08,-.04],[1.34,-.11,-.26],[2.17,-.41,-.64],[2.76,-.49,-.75]],
			[[.6,-.21,-.1],[1.17,-.39,-.27],[1.9,-.88,-.49],[2.55,-1.09,-.66]],
			[[.5,-.26,-.22],[.97,-.53,-.33],[1.52,-1.24,-.49],[1.97,-1.72,-.67]],
			[[.46,-.33,-.24],[.79,-.74,-.34],[.98,-1.31,-.46],[1.33,-2.02,-.55]]
		].map(path=>path.map(([x,y,z])=>[x*side,y,z])));
		finish(hood,"Violet gills");
		const w=joint("Barbels",head);
		w.position.set(.429*side,-.033,1.381);
		whiskers.push({w,side});
		for(let k=0;k<2;k++){
			const line=k?[[0,0,0,.052],[.46,-.158,.03,.04],[.89,-.667,-.17,.028],[1.72,-1.25,-.42,.019],[1.95,-1.72,-.78,.013],[1.73,-1.98,-.75,.002]]:
				[[0,0,0,.065],[.307,-.03,.139,.046],[.856,-.324,.11,.036],[1.456,-.416,-.04,.025],[2.17,-.26,-.29,.018],[2.88,.171,-.39,.015],[3.2,.15,-.29,.013],[3.26,-.11,-.09,.009],[3.12,-.19,.013,.001]];
			horn(line.map(([x,y,z,r],i)=>[side*x,y,z,r,-1-i/(line.length-1)]),k?lilac:gold,k?glow:ivory,12,58,.03,.49);
		}
		finish(w,"Trailing light");
		await pause();
		if(scene.isDisposed)return null;
	}
	loft([[-.34,.002,-.45,-.35],[.04,.671,-.71,-.247],[.43,.737,-.733,-.33],[.94,.42,-.64,-.39],
		[1.38,.434,-.682,-.39],[1.57,.353,-.632,-.349],[1.704,.004,-.53,-.376]],true);
	horn([[0,-.452,.04,.295],[0,-.393,.68,.182],[0,-.393,1.28,.103],[0,-.418,1.53,.003]],[.103,.013,.042],[.62,.07,.21],24,27,.065);
	for(const side of [-1,1]){
		horn([[-.011*side,-.431,1.674,.034],[.331*side,-.443,1.592,.047],[.453*side,-.476,1.27,.047],
			[.435*side,-.47,.91,.054],[.737*side,-.398,.43,.083],[.79*side,-.242,.21,.001]],opal,tide,15,28,.101);
		for(let i=0;i<9;i++){
			const x=side*(i<3?.058+i*.104:.371+max(0,i-6)*.049),z=i<3?1.601-.023*i:1.35-(i-3)*.143;
			horn([[x,-.469,z,.049],[x,-.376,z,.041],[x*.946,-.268-(i%2)*.056,z-.039,.002]],ivory,pale,12,11,.03);
		}
		for(let i=0;i<3;i++){
			const x=side*(.17+i*.108);
			horn([[x,-.573,1.49-i*.131,.056],[x*1.19,-.698,1.313-i*.117,.048],[x*1.54,-.815,1.03-i*.117,.001]],gold,opal,12,15,.07);
		}
	}
	horn([[0,-.425,1.672,.032],[0,-.493,1.671,.071],[0,-.608,1.566,.043],[0,-.737,1.396,.001]],brass,gold,12,16,.04);
	jewel(0,-.487,1.718,.041,.053,.043,0);
	finish(jaw,"Chin and tongue");
	jaw.setPivotPoint(v(0,-.34,.11));
	function animate(t,surge=0){
		const rise=sin(t*1.72);
		offset.set(.217*sin(t*1.24)+.092*cos(2.38*t),.118*rise-.071*surge,.074*cos(1.97*t)+.29*surge);
		head.position.set(-.27+offset.x,3.82+offset.y,.39+offset.z);
		head.rotation.set(.278+rise*.037-.132*surge,.039+.089*sin(.89*t)-.064*offset.x,.073*cos(1.22*t));
		jaw.rotation.x=.169+.092*sin(t*2.37)+.308*surge;
		for(const {hood,side} of fins) hood.rotation.y=side*(.035+.097*sin(t*1.88)-.117*surge);
		for(const {w,side} of whiskers) w.rotation.z=side*(.074*sin(2.13*t+side)+.041*surge);
		mat.setFloat("time",t);
		mat.setFloat("surge",surge);
		mat.setVector3("offset",offset);
		mat.setVector3("eyePosition",scene.activeCamera?.globalPosition??V.ZeroReadOnly);
	}
	animate(0,0);
	return {root,triangles,animate};
}
