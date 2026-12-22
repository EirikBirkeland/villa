// Cast and engraved parts share a shader. The fourth colour channel distinguishes
// metal, ivory, hot enamel, and cut sunstone. Lengths are in metres.
export const info = { name: "The Brass Maharaja", track: "The Thirteenth Stroke", bpm: 168, color: "#ffb338" };

const { PI, sin, cos, sqrt } = Math;
const turn = 2 * PI;
const oxide = [.036,.235,.208,0], sea = [.085,.387,.325,0], black = [.026,.042,.054,0];
const bronze = [.424,.184,.072,0], brass = [.74,.39,.115,0], gold = [.94,.63,.248,0];
const copper = [.591,.196,.057,0], dark = [.147,.073,.047,0], bone = [1,.89,.66,1];
const fire = [1,.36,.047,2], blue = [.16,.98,.83,2], stone = [1,.52,.09,3], eye = [1,.48,.04,4];

function casting(B, scene) {
	const vertexSource = `
	precision highp float;
	attribute vec3 position,normal;
	attribute vec4 color;
	attribute vec2 uv;
	uniform mat4 world,worldViewProjection;
	uniform vec3 eyePosition;
	varying vec4 tint;
	varying vec3 sight,rawNormal,point;
	varying vec2 lens;
	void main(){
		gl_Position=worldViewProjection*vec4(position,1.);
		sight=eyePosition-(world*vec4(position,1.)).xyz;
		rawNormal=mat3(world)*normal;
		tint=color;
		point=position;
		lens=uv;
	}`;
	const fragmentSource = `
	precision highp float;
	varying vec4 tint;
	varying vec3 sight,rawNormal,point;
	varying vec2 lens;
	uniform float pulse;
	${scene.environmentTexture ? "uniform samplerCube sky;" : ""}
	float hash(vec3 p){
		p=fract(p*vec3(.1031,.103,.0973));
		p+=dot(p,p.yzx+33.33);
		return fract((p.x+p.y)*p.z);
	}
	float grain(vec3 p){
		vec3 i=floor(p), u=fract(p);
		u=u*u*(3.-2.*u);
		return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),u.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),u.x),u.y),
			mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),u.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),u.x),u.y),u.z);
	}
	void main(){
		vec3 N=rawNormal*inversesqrt(max(dot(rawNormal,rawNormal),1.e-10));
		vec3 V=sight*inversesqrt(max(dot(sight,sight),1.e-10));
		if(dot(N,V)<0.)N=-N;
		vec3 R=reflect(-V,N);
		float edge=pow(clamp(1.-abs(dot(N,V)),0.,1.),3.);
		float skyLight=clamp(.55+.55*R.y,0.,1.);
		vec3 garden=${scene.environmentTexture ? "min(textureCube(sky,R).rgb,vec3(2.1))" : "vec3(.25,.35,.5)*skyLight"};
		float strip=pow(max(0.,dot(R,normalize(vec3(-.62,.82,.53)))),18.);
		float spark=pow(max(0.,dot(R,normalize(vec3(.68,.32,.61)))),59.);
		float light=dot(N,normalize(vec3(-.37,.84,.61)));
		vec3 c=tint.rgb;
		if(tint.a>2.5){
			// A dark pupil behind a transparent, step-cut crown. Rotate each
			// neighbouring internal reflection into the next spoke of the iris.
			vec2 p=lens+.13*(N.xy-V.xy)*(1.-min(1.,length(lens)));
			float r=length(p), a=atan(p.y,p.x+.00001);
			float facet=hash(floor(vec3(13.*a,9.*r,21.*N.z)));
			float rays=pow(max(.0,.5+.5*cos(38.*a+4.*r+3.*N.x)),4.);
			float thread=sin(155.*a+2.*sin(7.*r))+sin(101.*a-4.*r);
			vec3 amber=mix(vec3(.27,.046,.015),vec3(1.24,.52,.036),.12+.57*facet+.43*rays+.09*thread);
			amber+=pulse*vec3(.66,.27,.01)*(1.-smoothstep(.48,.9,r));
			amber=mix(amber,vec3(.25,.077,.034),smoothstep(.67,.95,r));
			if(tint.a>3.5){
				float pupil=abs(p.x)*4.7+p.y*p.y*1.9;
				amber+=pulse*vec3(1.,.87,.25)*exp(-2.7*abs(pupil-1.))*(1.+thread*.23);
				amber=mix(vec3(.027,.011,.02),amber,smoothstep(.93,1.03,pupil));
			}
			c=amber+(.09+.52*edge)*garden+vec3(.89,.96,1.)*(1.75*spark+2.7*strip*strip*strip+.27*edge);
		}else if(tint.a>1.5){
			c*=pulse*1.14;
		}else{
			float patina=grain(point*7.)*.58+grain(point*24.)*.32+grain(point*63.)*.1;
			float fleck=grain(point*208.);
			float polish=.72+.34*patina+.16*fleck;
			if(tint.a<.5){
				float verdigris=smoothstep(.63,.84,patina+.15*(fleck-.5));
				c=mix(c,vec3(.09,.42,.36),verdigris*.76);
				c*=polish*(.42+.39*max(light,0.)+.095*N.y+.19*skyLight);
				vec3 metal=sqrt(max(c,vec3(.0)))*(.91-.48*verdigris);
				c+=metal*(.19*garden+.38*edge+.72*strip+1.12*spark+.2*smoothstep(.81,.96,R.y));
				c+=vec3(.56,.74,.79)*edge*(.2+.19*skyLight);
			}else{
				float lines=sin(95.*point.x+31.*point.y+28.*patina);
				c*=vec3(.86,.93,.97)*(.7+.31*light+.1*skyLight)*(.95+.1*patina+.026*lines);
				c+=.095*garden+.26*strip+.4*spark+.21*edge;
			}
		}
		gl_FragColor=vec4(clamp(c,vec3(0.),vec3(6.)),1.);
	}`;
	const material = new B.ShaderMaterial("Burnished copper",scene,{vertexSource,fragmentSource},{
		attributes:["position","normal","color","uv"],uniforms:["world","worldViewProjection","eyePosition","pulse"],
		samplers:scene.environmentTexture ? ["sky"] : []
	});
	if (scene.environmentTexture) material.setTexture("sky",scene.environmentTexture);
	material.backFaceCulling=false;
	return material;
}

export async function buildGuardian(scene) {
	const B=BABYLON, V=B.Vector3;
	const vec=(...p)=>new V(...p);
	const asVec=p=>Array.isArray(p)?vec(...p):p;
	const material=casting(B,scene);
	const motion=[];
	const root=new B.TransformNode(info.name,scene);
	root.setEnabled(false);
	let triangles=0;

	function joint(name,parent,x=0,y=0,z=0){
		const pivot=new B.TransformNode(name,scene);
		pivot.parent=parent;
		pivot.position.set(x,y,z);
		return pivot;
	}
	// Construct one vertex buffer for every moving assembly. Each row is a
	// closed contour, including the flanges, grooves and bevels of gear teeth.
	function part(parent) {
		const data=new B.VertexData();
		const pos=data.positions=[],idx=data.indices=[],colors=data.colors=[],uv=data.uvs=[];
		function put(v,color,k=1,u=0,w=0){
			pos.push(v.x,v.y,v.z);
			colors.push(k*color[0],k*color[1],k*color[2],color[3]);
			uv.push(u,w);
		}
		function join(n){
			const i=pos.length/3-2*n;
			for(let j=0;j<n;j++){
				const a=i+j,b=i+(j+1)%n;
				idx.push(a,b,a+n,b,b+n,a+n);
			}
		}
		function ellipse(c,p,rx,ry,rz,tilt=0,n=24,rows=Math.ceil(n*.6)){
			const o=asVec(p), gem=c===stone||c===eye;
			const layers=gem?[-1,-.63,0,.34,.71,.902,.982,1]:Array.from({length:rows+1},(_,i)=>-cos(PI*i/rows));
			layers.forEach((z,i)=>{
				const r=sqrt(Math.max(.000001,1-z*z));
				for(let j=0;j<n;j++){
					const a=turn*(j+(gem?i%2*.5:0))/n;
					const x=cos(a)*r*rx, y=sin(a)*r*ry;
					put(vec(o.x+x*cos(tilt)-y*sin(tilt),o.y+x*sin(tilt)+y*cos(tilt),o.z+z*rz),c,1,cos(a)*r,sin(a)*r);
				}
				if(i)join(n);
			});
		}
		// A lathe along a fixed vector. The optional radial multiplier cuts teeth
		// along selected rows of the profile.
		function lathe(c,p,axis,profile,n=24,teeth=0){
			const o=asVec(p), d=asVec(axis).normalize();
			const x=V.Cross(Math.abs(d.y)<.94?V.Up():V.Forward(),d).normalize(), y=V.Cross(d,x);
			profile.forEach(([z,r,tone=1,tooth=0],i)=>{
				const centre=o.add(d.scale(z));
				for(let j=0;j<n;j++){
					const a=j*turn/n;
					const s=r+tooth*(teeth&&[0,.02,.98,1,1,.98,.02,0][j%8]);
					put(centre.add(x.scale(cos(a)*s)).add(y.scale(sin(a)*s)),c,tone);
				}
				if(i)join(n);
			});
		}
		function cap(c,p,axis,r,h,n=20){
			lathe(c,p,axis,[[-h/2,0],[-h/2,.9*r],[-.36*h,r,.74],[.34*h,r],[h/2,.91*r,1.12],[h/2,0]],n);
		}
		function ring(c,p,r,w,h=w,n=48,axis=[0,0,1]){
			const h2=h/2;
			lathe(c,p,axis,[[-h2,r-w],[-h2,r],[-.54*h2,r+w],[.5*h2,r+w],[h2,r+w*.52,1.1],[h2,r-w*.52],[.46*h2,r-w],[-h2,r-w]],n);
		}
		function line(c,pts,radii,n=10,sub=3,flute=0){
			const ctrl=pts.map(asVec);
			const widths=typeof radii==="number"?[radii,radii]:radii;
			const path=sub>1?B.Curve3.CreateCatmullRomSpline(ctrl,sub).getPoints():ctrl;
			let a;
			path.forEach((p,i)=>{
				const t=i/(path.length-1), u=t*(widths.length-1);
				const j=Math.min(widths.length-2,Math.floor(u));
				const r=widths[j]+(u-j)*(widths[j+1]-widths[j]);
				const d=path[Math.min(path.length-1,i+1)].subtract(path[Math.max(i-1,0)]).normalize();
				const b=V.Cross(d,a||(Math.abs(d.y)<.96?V.Up():V.Right())).normalize();
				a=V.Cross(b,d);
				for(let m=0;m<n;m++){
					const angle=m*turn/n;
					const s=r*(1+flute*cos(angle*9+t*6));
					put(p.add(a.scale(s*cos(angle))).add(b.scale(s*sin(angle))),c,.94+.06*cos(angle));
				}
				if(i)join(n);
			});
		}
		function panel(c,pts,centre,depth){
			const o=asVec(centre);
			for(const [r,z,k] of [[0,-depth,.44],[1,-depth,.5],[1,-.052,.74],[.961,0,1.12],[.84,.035,1],[.42,.065,.77],[0,.09,.56]]){
				for(const p of pts) put(V.Lerp(o,asVec(p),r).add(vec(0,0,z)),c,k);
				if(r||z>0)join(pts.length);
			}
		}
		function finish(){
			triangles+=idx.length/3;
			const normals=data.normals=[];
			B.VertexData.ComputeNormals(pos,idx,normals);
			// Facets on the gems meet at sharp edges. Keep their normal constant
			// within each triangle so polished highlights can jump between cuts.
			for(let i=0;i<idx.length;i+=3){
				if(colors[4*idx[i]+3]<2.5)continue;
				const [a,b,c]=idx.slice(i,i+3).map(j=>V.FromArray(pos,j*3));
				const normal=V.Cross(b.subtract(a),c.subtract(a)).normalize();
				for(let k=i;k<i+3;k++){
					const j=idx[k];
					idx[k]=pos.length/3;
					pos.push(...pos.slice(j*3,j*3+3));
					colors.push(...colors.slice(j*4,j*4+4));
					uv.push(uv[j*2],uv[j*2+1]);
					normals.push(normal.x,normal.y,normal.z);
				}
			}
			const mesh=new B.Mesh(parent.name+" casting",scene);
			data.applyToMesh(mesh);
			mesh.parent=parent;
			mesh.material=material;
			mesh.isPickable=false;
		}
		return {ellipse,line,ring,lathe,cap,panel,finish};
	}
	const front=[0,0,1], up=[0,1,0], down=[0,-1,0];
	const sides=[-1,1];
	const body=joint("Boiler",root);
	const head=joint("Head",body,0,3.32,.16);
	const hull=part(body), face=part(head);
	let deadline=performance.now()+8;
	async function pause(){
		if(performance.now()<deadline)return;
		if(globalThis.scheduler?.yield)await scheduler.yield();
		else await new Promise(resolve=>setTimeout(resolve,0));
		deadline=performance.now()+8;
	}
	// One notch of the ratchet falls on each eighth note.
	function wheel(parent,x,y,z,r,n,speed,phase=0,c=brass){
		const gear=joint("Escapement",parent,x,y,z);
		const f=part(gear),step=r*PI/n;
		const h=.068;
		f.lathe(c,[0,0,0],front,[
			[-h,.76*r],[-h,r-step*.46,.7,step],[-.83*h,r-step*.44,.8,step],
			[.72*h,r-step*.44,.86,step],[h,r-step*.52,1.22,step],[h,.77*r],[.72*h,.73*r],[-h,.76*r]
		],n*8,n);
		f.ring(gold,[0,0,h],.81*r,.017,.026,n*3);
		f.cap(black,[0,0,0],front,.32*r,.19);
		f.cap(brass,[0,0,.108],front,.26*r,.05,12);
		f.cap(oxide,[0,0,.147],front,.18*r,.046,6);
		f.ellipse(stone,[0,0,.174],.108*r,.108*r,.054,0,10);
		for(let k=0;k<6;k++){
			const a=(k+.5)*turn/6;
			const p=(d,z,da=0)=>[r*d*cos(a+da),r*d*sin(a+da),z];
			f.line(c,[p(.21,0,-.24),p(.48,0,-.07),p(.8,0,0)],[r*.119,r*.068,r*.108],10,3);
			f.line(gold,[p(.25,r*.089,-.24),p(.48,r*.064,-.07),p(.8,r*.083,0)],.012,6,3);
			f.cap(k%2?black:gold,p(.858,.078),front,.032,.035,6);
		}
		f.finish();
		motion.push((t,s,beat)=>{
			const tick=beat*2-.55*sin(beat*turn*2)/turn;
			gear.rotation.z=phase+speed*tick*turn/n;
		});
		return gear;
	}
	// The ear shells open on hinges behind the temples. A slider and connecting
	// rod take their motion from a crank pin on the large gear.
	for(const side of sides){
		const ear=joint("Ear",head,side*1.04,0,-.27);
		ear.scaling.x=side;
		const e=part(ear);
		const border=[
			[-.19,.97,-.15],[.15,1.48,-.12],[.72,1.83,-.24],[1.33,2.04,-.36],[2.1,2.05,-.45],
			[2.76,1.89,-.51],[3.19,1.48,-.58],[3.39,1.05,-.68],[3.42,.51,-.73],
			[3.21,-.13,-.73],[2.89,-.51,-.7],[2.74,-.98,-.66],[2.44,-1.31,-.61],
			[2.1,-1.41,-.52],[1.78,-1.81,-.46],[1.39,-2.06,-.36],[.91,-2.16,-.32],
			[.56,-1.89,-.21],[.31,-1.39,-.19],[.06,-.76,-.17]
		];
		const centre=vec(1.54,.24,-.39);
		e.panel(oxide,border,centre,.28);
		const outline=(scale,z)=>[...border,border[0]].map(p=>V.Lerp(centre,vec(...p),scale).add(vec(0,0,z)));
		e.line(bronze,outline(1,0),.092,16,3);
		e.line(gold,outline(.997,.077),.033,10,3);
		e.line(brass,outline(.9,.049),.038,10,3);
		e.line(blue,outline(.875,.052),.012,7,3);
		e.line(brass,outline(.9,-.276),.038,10,3);
		e.line(copper,outline(.6,-.275),.054,10,3);
		for(let j=1;j<18;j++){
			const p=vec(...border[j]);
			e.line(j%2?bronze:brass,[.16,.57,.74,.91].map(f=>V.Lerp(centre,p,f).add(vec(0,0,-.277))),[.073,.044,.03,.009],10,2);
		}
		e.cap(bronze,[1.54,.24,-.745],front,.505,.187,32);
		e.ring(gold,[1.54,.24,-.839],.408,.026,.051);
		e.cap(black,[1.54,.24,-.828],front,.337,.075,32);
		e.ring(blue,[1.54,.24,-.866],.279,.016,.018);
		e.cap(brass,[1.54,.24,-.88],front,.21,.087,8);
		for(let i=1;i<border.length;i++){
			const a=vec(...border[i]),b=vec(...border[i-1]);
			for(let j=0;j<3;j++){
				const p=V.Lerp(centre,V.Lerp(a,b,j/3),.95).add(vec(0,0,.058));
				e.cap(j===0?gold:copper,p,front,j===0?.051:.025,.057,8);
			}
		}
		// Overlapping enamel vanes, each with a central gilded rib.
		for(let i=1;i<17;i++){
			const p=(j,f,z)=>V.Lerp(centre,vec(...border[j]),f).add(vec(0,0,z));
			const a=p(i,.875,.069),b=p(i+1,.875,.069);
			const mid=V.Lerp(a,b,.5);
			e.panel(i%2?sea:oxide,[p(i,.47,.08),a,mid.add(vec(.015,.025,.09)),b,p(i+1,.47,.08)],V.Lerp(centre,mid,.64),.046);
			e.line(i%2?brass:bronze,[p(i,.42,.1),p(i,.65,.13),a],[.012,.043,.024],10,4);
			e.line(gold,[V.Lerp(centre,mid,.52),V.Lerp(centre,mid,.65).add(vec(0,0,.158)),mid.add(vec(0,0,.075))],[.008,.028,.008],8,4);
		}
		const train=[[1.37,.28,.69,24,1,0],[2.405,.28,.345,12,-1,PI/12],[1.945,-.716,.46,16,-1,PI/16-.13],[1.37,1.315,.345,12,-1,PI/12]];
		for(const [x,y,r,n,rate,phase] of train){
			e.cap(black,[x,y,-.297],front,r*.82,.514,28);
			e.cap(dark,[x,y,-.12],front,r*1.04,.31,40);
			e.cap(black,[x,y,.024],front,r*.82,.058,40);
			e.ring(bronze,[x,y,.06],r*.64,.024,.029);
			e.ring(blue,[x,y,.067],r*.54,.012,.017);
			e.cap(copper,[x,y,.08],front,r*.21,.24,12);
			wheel(ear,x,y,.182,r,n,rate,phase,n===24?brass:copper);
		}
		for(const x of [.7,.99]){
			e.cap(black,[x,-.68,.16],up,.138,1.75);
			e.cap(brass,[x,-.76,.31],up,.073,1.49);
			e.cap(oxide,[x,-1.24,.335],up,.129,.67);
			for(const y of [-1.52,-1.41,-1.04,-.939])e.cap(gold,[x,y,.33],up,.137,.042);
		}
		e.finish();
		const rod=joint("Connecting rod",ear), slider=joint("Piston",ear);
		const pin=part(rod),piston=part(slider);
		pin.line(bronze,[[0,0,0],[0,-.73,0],[0,-1.27,0]],[.119,.062,.089],16,2);
		pin.line(gold,[[0,0,.091],[0,-.73,.05],[0,-1.27,.065]],.022,8,2);
		for(const y of [0,-1.27]){
			pin.cap(brass,[0,y,0],front,.131,.2,16);
			pin.cap(black,[0,y,.096],front,.087,.062,12);
			pin.cap(gold,[0,y,.143],front,.056,.045,6);
		}
		pin.finish();
		for(const x of [-.145,.145]){
			piston.cap(copper,[x,-.15,0],up,.106,.41,12);
			for(const y of [-.34,-.29,-.04,.035])piston.cap(brass,[x,y,0],up,.123,.037,12);
		}
		piston.line(black,[[-.23,0,0],[.23,0,0]],.112,12,1);
		piston.finish();
		motion.push((t,s,beat)=>{
			const angle=(beat*2-.55*sin(beat*turn*2)/turn)*turn/24+PI/6;
			ear.rotation.y=side*(.184+.164*sin(t*1.66+.21*side)-.21*s+.16*sin(t*.73));
			ear.rotation.z=side*(.035*sin(t*1.42)+.072*s);
			const x=1.37+.4*cos(angle),y=.28+.4*sin(angle);
			const dx=.845-x;
			rod.position.set(x,y,.43);
			rod.rotation.z=Math.asin(dx/1.27);
			slider.position.set(.845,y-sqrt(1.27**2-dx**2),.31);
		});
		await pause();
		if(scene.isDisposed)return null;
	}

	// Fluted breastplate and overlapping boiler courses.
	hull.ellipse(black,[0,2.16,-1.24],1.89,1.78,2.28,0,56);
	for(let i=0;i<6;i++){
		const z=.16-.513*i, w=2.04-.061*(i-2)**2;
		hull.ellipse(i%2?oxide:sea,[0,2.4,z],w,1.79-.04*(i-2)**2,.694,0,46);
		const arc=Array.from({length:21},(_,k)=>{
			const a=turn*k/20;
			return [w*cos(a),2.4+(1.79-.04*(i-2)**2)*sin(a),z+.165];
		});
		hull.line(bronze,arc,.091,14);
		hull.line(gold,arc.map(([x,y,z])=>[x,y,z+.086]),.024,8);
	}
	hull.ellipse(bronze,[0,1.78,.51],1.55,1.15,.621,0,44);
	for(let i=0;i<9;i++){
		const w=1.5-.071*i,y=2.41-.176*i;
		hull.line(i%2?oxide:dark,[[-w,y,.88],[-w*.61,y-.09,1.12],[0,y-.211,1.17],[w*.61,y-.09,1.12],[w,y,.88]],.144,16);
		hull.line(brass,[[-w,y,.99],[-w*.61,y-.09,1.233],[0,y-.211,1.303],[w*.61,y-.09,1.233],[w,y,.99]],.026,10);
	}
	for(const side of sides){
		for(const back of [0,1]){
			const leg=joint("Pillar",body,side*1.25,2.32,back?-2.35:.14);
			const foot=part(leg);
			foot.ellipse(dark,[0,-.44,0],.808,1.17,.91,0,34);
			foot.lathe(oxide,[0,0,0],down,[[.13,.57],[.44,.82],[.88,.89],[1.14,.731],[1.47,.68],[1.58,.55],[1.93,.56],[2.18,.71],[2.55,.8],[3,.8],[3,0]],40);
			for(const [y,r] of [[.66,.877],[1.31,.719],[1.53,.61],[1.95,.609],[2.12,.684],[2.56,.81]]){
				foot.ring(brass,[0,-y,0],r,.043,.13,36,up);
				foot.ring(gold,[0,-y+.024,0],r+.04,.015,.02,36,up);
			}
			for(let i=0;i<12;i++){
				const a=i*turn/12;
				foot.cap(i%2?bronze:brass,[.55*sin(a),-1.73,.55*cos(a)],up,.074,.56,10);
				foot.ellipse(bronze,[.706*sin(a),-2.4,.706*cos(a)],.115,.29,.134,0,12);
			}
			foot.cap(bronze,[0,-.8,.81],front,.54,.233,16);
			foot.cap(black,[0,-.8,.943],front,.448,.1,24);
			foot.ring(gold,[0,-.8,.99],.42,.03,.048,28);
			foot.ring(blue,[0,-.8,.99],.334,.014,.041,28);
			wheel(leg,0,-.8,1.101,.332,16,side);
			foot.finish();
			motion.push((t,s)=>{
				const phase=t*1.61+side*1.57+back*PI;
				leg.rotation.x=.057*cos(phase)-.11*s;
				leg.rotation.z=side*(.14+.034*sin(phase));
				leg.position.y=2.32+.31*Math.max(0,sin(phase))**3;
			});
			await pause();
			if(scene.isDisposed)return null;
		}
	}
	// A sprung tail with a cable tassel, slung below the rear flywheel.
	const rear=joint("Flywheel",body,0,2.63,-3.32);
	rear.rotation.y=PI;
	const hub=part(rear);
	hub.cap(oxide,[0,0,-.087],front,.777,.443,48);
	hub.cap(black,[0,0,.124],front,.701,.124,48);
	hub.ring(brass,[0,0,.177],.707,.05,.098);
	hub.ring(blue,[0,0,.187],.413,.021,.033);
	hub.finish();
	wheel(rear,0,0,.294,.55,24,-.76);
	const tail=joint("Tail",rear,0,-.745,.158), cable=part(tail);
	const path=[[0,.172,0],[0,-.194,.179],[0,-.681,.211],[0,-1.086,.169],[0,-1.553,.32]];
	cable.line(bronze,path,[.142,.13,.085,.077,.092],24,8,.059);
	const chain=B.Curve3.CreateCatmullRomSpline(path.map(asVec),8).getPoints();
	for(let j=0;j<4;j++){
		cable.line(j%2?gold:oxide,chain.map((p,i)=>p.add(vec(.087*cos(i*.49+j*1.57),0,.087*sin(i*.49+j*1.57)))),.024,8,1);
	}
	cable.cap(brass,[0,-1.54,.308],up,.143,.192,12);
	for(let j=-4;j<=4;j++)cable.line(j%2?copper:sea,[[0,-1.6,.32],[.033*j,-1.85,.372],[.045*j,-2.15+.042*Math.abs(j),.517]],[.051,.034,.009],9,5);
	cable.finish();
	motion.push(t=>{
		tail.rotation.z=.345*sin(t*1.81)+.24*cos(t*.69);
		tail.rotation.x=-.16+.096*sin(t*2.19);
	});
	hull.finish();
	// Cast brow pieces surround a central clock with two independently driven hands.
	face.ellipse(black,[0,.191,-.03],1.675,1.74,1.14,0,66);
	face.ellipse(oxide,[0,.51,.12],1.596,1.545,1.18,0,64);
	face.ellipse(bronze,[0,-.68,.169],1.26,.938,.86,0,38);
	for(let i=-4;i<=4;i++){
		const x=i*.265, y=2.789-.21*Math.abs(i),z=.033-.066*Math.abs(i);
		face.lathe(i%2?bronze:brass,[x,1,z],up,[[0,.15],[y-1.49,.161],[y-1.38,.113],[y-1.31,.15],[y-1.21,.131],[y-1.1,.055],[y-1,.003]],20);
		face.cap(gold,[x,y-.48,z],up,.171,.057);
		face.cap(oxide,[x,y-.334,z],up,.127,.16);
		face.ellipse(blue,[x,y-.328,z+.117],.026,.066,.021,0,10);
	}
	const clock=joint("Clock",head,0,0,.114),dial=part(clock);
	dial.cap(dark,[0,1.23,.943],front,.764,.43,40);
	dial.cap(bronze,[0,1.23,1.106],front,.686,.245,48);
	dial.ring(gold,[0,1.23,1.201],.651,.032,.079,60);
	dial.cap(black,[0,1.23,1.197],front,.565,.105,48);
	dial.ring(blue,[0,1.23,1.246],.469,.015,.029,48);
	for(let i=0;i<60;i++){
		const a=turn*i/60;
		const p=r=>[r*sin(a),1.23+r*cos(a),1.271];
		dial.line(i%5?brass:gold,[p(i%5?.555:.513),p(.622)],i%5?.009:.023,8,1);
		if(i%5===0)dial.ellipse(fire,p(.579),.019,.031,.019,-a,8);
	}
	wheel(clock,0,1.23,1.342,.399,24,-.5);
	dial.ring(gold,[0,1.23,1.582],.156,.027,.065,16);
	dial.ellipse(stone,[0,1.23,1.62],.143,.143,.123,0,16);
	for(const short of [0,1]){
		const spindle=joint("Hand",clock,0,1.23,1.467+.079*short), hand=part(spindle);
		const reach=short?.405:.574;
		hand.line(short?copper:gold,[[0,-.195,0],[0,.116,0],[0,reach*.72,0],[0,reach,0]],[.004,.043,.049,.002],10,2);
		hand.ellipse(short?blue:fire,[0,reach*.72,.048],.019,.065,.019,0,12);
		hand.finish();
		motion.push((t,s,beat)=>{spindle.rotation.z=(short?-1.37:.48)-(beat-.12*sin(beat*turn))*turn/(short?68:12);});
	}

	dial.finish();

	for(const side of sides){
		const p=(x,y,z)=>vec(x*side,y,z);
		const points=a=>a.map(x=>p(...x));
		const carving=(c,pts,r,n=16,k=4,flute=0)=>face.line(c,points(pts),r,n,k,flute);
		face.ellipse(oxide,p(.943,-.249,.663),.649,.946,.514,side*-.29,40);
		face.ellipse(bronze,p(1.385,.27,.397),.29,.875,.411,-.17*side,34);
		face.ellipse(black,p(.88,.138,1.148),.574,.368,.231,.349*side,40);
		face.ellipse(brass,p(.881,.124,1.235),.496,.293,.182,.349*side,40);
		face.ellipse(black,p(.881,.125,1.253),.455,.274,.18,.349*side,42);
		const iris=joint("Sunstone eye",head,.881*side,.125,1.365);
		const lens=part(iris);
		lens.ellipse(eye,[0,0,0],.384,.236,.189,.339*side,26);
		lens.finish();
		motion.push(t=>{
			iris.rotation.y=.106*side+.078*sin(t*.92);
			iris.rotation.x=.134+.05*cos(t*1.13);
		});
		// Raised brows and tusk sockets share the same taper as the ear plates.
		carving(bronze,[[.16,.143,1.263],[.5,.354,1.28],[.988,.664,1.134],[1.397,.884,.868],[1.615,1.28,.503],[1.606,1.702,.26]],[.117,.187,.264,.192,.102,.002],30,6,.051);
		carving(gold,[[.202,.101,1.383],[.537,.297,1.456],[1.084,.561,1.334],[1.46,.81,1.006],[1.68,1.29,.551],[1.606,1.702,.26]],[.049,.049,.064,.056,.029,.003],14,5);
		carving(sea,[[.58,.555,1.122],[.866,1.021,.887],[1.113,1.412,.639],[1.39,2.225,.117]],[.21,.29,.23,.002],32,5,.133);
		carving(gold,[[.686,.571,1.254],[.893,1.012,1.136],[1.141,1.437,.835],[1.391,2.225,.117]],[.074,.057,.036,.002],12,6);
		carving(copper,[[.407,-.138,1.192],[.826,-.228,1.26],[1.282,-.117,1.122],[1.567,.33,.766]],[.081,.139,.171,.025],24,6);
		carving(gold,[[.421,-.114,1.252],[.795,-.182,1.382],[1.272,-.052,1.272],[1.586,.33,.766]],[.026,.036,.044,.001],12,6);
		for(let j=0;j<7;j++){
			const x=.457+.123*j;
			face.ellipse(j%2?gold:brass,p(x,.36+.56*(x-.4),1.448-.325*(x-.52)**2),.036,.039,.027,0,10);
		}
		for(let j=0;j<5;j++){
			carving(j===0?brass:sea,[[.764,-.51-.098*j,1.091],[1.184+.051*j,-.387-.104*j,.957-.058*j],[1.451+.09*j,-.12-.118*j,.79-.057*j],[1.735+.045*j,.04-.074*j,.311-.063*j]],[.128,.166,.107,.008],20,4);
			face.ellipse(j%2?blue:gold,p(1.302+.054*j,-.304-.114*j,.997-.059*j),.058,.037,.038,.66*side,10);
		}
		// Double-curved ivory tusks, with engraved ferrules at the sockets.
		const controls=points([[.828,-.498,.729],[.905,-1.158,1.302],[1.458,-1.798,1.725],[2.229,-1.936,1.911],[2.997,-1.577,2.246],[3.426,-.966,2.404],[3.542,-.214,2.391]]);
		const radius=t=>.334*(1-t**1.45)+.004;
		const rail=B.Curve3.CreateCatmullRomSpline(controls,15).getPoints();
		const tube=(start,end,c,k=1)=>{
			const path=rail.slice(start,end+1);
			face.line(c,path,path.map((_,i)=>k*radius((start+i)/90)),40,1,.013);
		};
		tube(0,90,bone);
		tube(0,19,bronze,1.279);
		tube(5,17,oxide,1.309);
		for(const [index,color,r] of [[5,gold,1.302],[7,copper,1.309],[11,gold,1.313],[15,copper,1.307],[18,gold,1.3],[21,brass,1.045],[40,bronze,1.028],[42,gold,1.021],[68,brass,1.05]]){
			const direction=rail[index+1].subtract(rail[index-1]).normalize();
			const w=index>19?.022:.037;
			face.ring(color,rail[index],radius(index/90)*r,w,w*2.2,36,direction);
			if(index===11){
				const a=V.Cross(direction,V.Right()).normalize(), b=V.Cross(a,direction);
				for(let j=0;j<12;j++){
					const theta=turn*j/12;
					const q=rail[index].add(a.scale(.445*cos(theta))).add(b.scale(.445*sin(theta)));
					face.ellipse(j%2?gold:stone,q,.052,.052,.052,0,10);
				}
			}
		}
		await pause();
		if(scene.isDisposed)return null;
	}
	face.finish();

	// The trunk has overlapping sockets. Integrating tangent directions keeps
	// every link the same length while the curl travels from base to tip.
	const links=[];
	const count=23, length=.185;
	for(let i=0;i<count;i++){
		const link=joint("Trunk joint",head);
		link.rotationQuaternion=B.Quaternion.Identity();
		links.push(link);
		const seg=part(link), f=i/(count-1);
		const r=.174+.398*(1-f)**1.82;
		seg.ellipse(black,[0,0,0],r*.958,r*.959,r*.958,0,20);
		seg.lathe(i%4===0?copper:oxide,[0,0,0],down,[
			[-.085,.88*r],[-.048,.989*r],[-.024,1.04*r],[.052,1.057*r],[.102,r],[.116,.93*r],[.116,.82*r]
		],32);
		seg.ring(i%4?brass:gold,[0,.013,0],r*1.036,.02,.031,32,up);
		seg.ring(bronze,[0,-.085,0],r*1.01,.017,.032,32,up);
		for(let j=0;j<10;j++){
			const a=j*turn/10;
			const c=j%5===0?blue:brass;
			seg.ellipse(c,[r*1.044*sin(a),-.044,r*1.044*cos(a)],j%5?r*.093:r*.157,.036,j%5?r*.093:.044,0,8);
		}
		if(i===count-1){
			seg.lathe(bronze,[0,0,0],down,[[.05,.15],[.18,.192],[.23,.235],[.29,.242],[.303,.216],[.303,0]],32);
			seg.ring(gold,[0,-.26,0],.227,.019,.038,32,up);
			for(const side of sides){
				seg.cap(black,[.101*side,-.298,0],down,.095,.021,24);
				seg.ring(blue,[.101*side,-.315,0],.059,.008,.012,24,up);
			}
		}
		seg.finish();
		await pause();
		if(scene.isDisposed)return null;
	}
	const forward=V.Forward(), right=V.Right(), bend=B.Quaternion.Identity();
	function animate(t,surge=0){
		const beat=t*info.bpm/60;
		material.setVector3("eyePosition",scene.activeCamera?.globalPosition||vec(0,2,11));
		material.setFloat("pulse",.906+.092*cos(turn*beat)+.243*surge);
		body.rotation.z=.021*sin(t*.93);
		body.position.y=.046*sin(t*2.07)+.075*surge;
		head.rotation.x=.041+.066*sin(t*1.61)-.121*surge;
		head.rotation.y=.085*sin(t*.839+.43);
		head.rotation.z=.058*cos(.816*t);
		head.position.y=3.32+.059*cos(t*1.641)+.105*surge;
		for(const move of motion)move(t,surge,beat);
		const curl=.71+.185*cos(.784*t-.81)+.039*surge;
		let x=0,y=.041,z=1.323;
		for(let i=0;i<count;i++){
			const link=links[i], f=i/(count-1);
			const theta=(.27*sin(1.315*t-5.7*f)-.21*sin(.72*t))*(.206+.92*f)-3.48*curl*f**3.46;
			const pitch=.31*(1-f)**3+.192+.72*head.rotation.x+.017*sin(.953*t+5.1*f)+.65*f**14;
			link.position.set(x,y,z);
			B.Quaternion.RotationAxisToRef(forward,theta,link.rotationQuaternion);
			B.Quaternion.RotationAxisToRef(right,-pitch,bend);
			link.rotationQuaternion.multiplyInPlace(bend);
			x+=length*sin(theta)*cos(pitch);
			y-=length*cos(theta)*cos(pitch);
			z+=length*sin(pitch);
		}
	}
	animate(0,0);
	return {root,triangles,animate};
}
