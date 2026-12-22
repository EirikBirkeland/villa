// The tiger rises with one foreleg already raised. +Z faces the pool steps.
export const info = { name: "The Winter Huntress", track: "Hoarfrost Pursuit", bpm: 164, color: "#66eaff" };

const { PI, cos, sin, abs, sqrt, pow, min, max, floor } = Math;
const turn = 2 * PI;
const white = [.91, .96, 1], silver = [.52, .69, .85], blue = [.032, .09, .21];
const midnight = [.007, .017, .052], ink = [.004, .004, .015], gold = [1, .475, .104];
const rose = [.34, .071, .113], wine = [.053, .007, .023], frost = [.25, .74, 1];

// Local coordinates keep the grain still on each moving part. The band angle
// follows the muscle, allowing a stripe to fork and taper on a curved surface.
function tigerMaterial(scene) {
	const vertexSource = `
		precision highp float;
		attribute vec3 position,normal;
		attribute vec4 color;
		attribute vec2 uv,uv2;
		uniform mat4 world,worldViewProjection;
		varying vec3 pos,n,p;
		varying vec4 dye,detail;
		void main(){
			pos=(world*vec4(position,1.)).xyz;
			p=position;
			n=mat3(world)*normal;
			dye=color;
			detail=vec4(uv,uv2);
			gl_Position=worldViewProjection*vec4(position,1.);
		}`;
	const fragmentSource = `
		precision highp float;
		uniform vec3 eye,sun;
		uniform float power,pulse;
		varying vec3 pos,n,p;
		varying vec4 dye,detail;
		float hash(vec2 r){
			vec3 h=fract(r.xyx*vec3(.1031,.103,.0973));
			h+=dot(h,h.yzx+33.33);
			return fract((h.x+h.y)*h.z);
		}
		float noise(vec2 a){
			vec2 g=floor(a),w=fract(a);
			w=w*w*(3.-2.*w);
			return mix(mix(hash(g),hash(g+vec2(1,0)),w.x),mix(hash(g+vec2(0,1)),hash(g+1.),w.x),w.y);
		}
		void main(){
			vec3 N=normalize(n),V=normalize(eye-pos),R=reflect(-V,N);
			float edge=pow(1.-clamp(dot(V,N),0.,1.),3.);
			vec3 c=dye.rgb;
			float kind=detail.z;
			vec2 a=detail.xy;
			float glare=pow(max(0.,dot(R,normalize(vec3(-.35,.77,.54)))),86.);
			if(kind>4.5){
				// A gold starburst under a cut topaz. Refract the facets
				// independently in front of a single continuous pupil.
				vec2 q=a+detail.w*.079*(N.xy-V.xy);
				float r=length(q),h=atan(q.y,q.x+.000001);
				float blade=hash(floor(vec2(h*7.,r*3.+sin(h*4.))));
				float fibre=.5+.21*sin(h*133.+sin(r*16.))+.18*cos(h*47.+r*3.)+.11*cos(h*87.);
				float iris=.48+.7*blade+1.12*fibre;
				float slit=abs(q.x)*4.55+pow(abs(q.y),1.8)*1.95;
				float ring=exp(-5.*abs(slit-1.));
				c=mix(vec3(.01,.88,1.44),vec3(.004,.067,.20),smoothstep(.27,.98,r))*iris;
				c+=vec3(2.6,1.07,.16)*(ring+fibre*max(0.,.72-r));
				c*=pulse*(1.-.78*smoothstep(.8,1.,length(a)));
				c=mix(vec3(.001,.003,.016),c,smoothstep(.93,1.04,slit));
				c+=vec3(.48,.82,1.)*(.46*edge+glare*2.+.16*blade);
				c+=vec3(3.)*(1.-smoothstep(.048,.10,length(q-vec2(-.15,.31))));
				gl_FragColor=vec4(c,1.);
				return;
			}
			float sheen=.03;
			vec3 glow=vec3(0.);
			if(kind<1.5){
				vec2 uv=vec2(p.x+.36*p.z,p.y-.43*p.z);
				float w=noise(uv*22.);
				float hair=noise(uv*vec2(243.,23.)+vec2(w*1.54,0.));
				hair=.63*hair+.37*noise(p.zy*vec2(199.,29.)+9.*p.x);
				if(kind>.5){
					float f=a.x+.096*sin(a.y*3.+.62*a.x)+.045*sin(6.*a.y-1.15*a.x)+.061*(hair-.5);
					float width=.137+.083*sin(2.*a.y+.83*a.x)+.054*sin(a.x*1.34+a.y);
					float d=abs(fract(f)-.5);
					float fork=abs(fract(f+.34*sin(a.y*1.51+.54*a.x))-.5);
					d=min(d,fork+.104);
					vec3 dark=mix(vec3(.007,.016,.051), vec3(.026,.11,.27),.43+.33*sin(9.*f)+.23*hair);
					c=mix(dark,c,smoothstep(width-.025,width+.025,d));
				}
				c*=.71+.39*hair+.17*w;
			} else if(kind<2.5){
				sheen=.10;
			} else if(kind<3.5){
				sheen=.84;
				c*=.4+.65*max(0.,N.y)+.24*noise(p.xy*91.);
			} else {
				sheen=.52;
				// A different reflected tone for every triangular cut, with a
				// broken sliver of the white core visible along its ridge.
				float facets=a.y*1.91;
				float wedge=floor(facets-.5*a.x);
				float back=hash(vec2(wedge,floor(1.7*a.x+fract(facets))));
				float facet=hash(vec2(wedge,0.));
				float flash=pow(max(0.,cos(7.*a.y+1.1*sin(a.x*6.))),13.);
				float striae=pow(abs(sin(a.y*37.-a.x*7.+sin(3.*a.x))),21.);
				c*=vec3(.33,.54,.83)+vec3(.8,.72,.4)*facet;
				c*=.62+.58*back;
				glow=pulse*(c*(.15+edge*.67)+vec3(.25,.74,1.)*(striae*.096+flash*.31));
			}
			float key=max(0.,dot(N,sun));
			float fill=clamp(.54+.46*N.y,0.,1.);
			float front=max(0.,dot(N,normalize(vec3(-.45,.48,.69))));
			vec3 light=vec3(.11,.16,.27)+vec3(.20,.19,.17)*front;
			light+=power*(vec3(.46,.49,.56)*fill+vec3(.83,.72,.6)*key);
			vec3 shine=(vec3(1.)*glare+pow(max(0.,dot(R,sun)),48.)*power)*sheen*2.1;
			shine+=vec3(.25,.48,.69)*edge*(.15+sheen);
			gl_FragColor=vec4(c*light+shine+glow,1.);
		}`;
	const mat = new BABYLON.ShaderMaterial("Snow and lapis",scene,{vertexSource,fragmentSource},{
		attributes:["position","normal","color","uv","uv2"],
		uniforms:["world","worldViewProjection","eye","sun","power","pulse"],
	});
	mat.backFaceCulling = false;
	return mat;
}

// Catmull-Rom interpolation through the centres and radii of the sections.
function at(points,t) {
	const q = min(1,max(0,t))*(points.length-1), i = min(points.length-2,floor(q)), f = q-i;
	const a = points[max(0,i-1)], b = points[i], c = points[i+1], d = points[min(points.length-1,i+2)];
	return b.map((x,k) => x + .5*f*(c[k]-a[k] + f*(2*a[k]-5*x+4*c[k]-d[k]+f*(3*(x-c[k])+d[k]-a[k]))));
}

export async function buildGuardian(scene) {
	const { VertexData, Vector3, TransformNode, Mesh } = BABYLON;
	const v = (x=0,y=0,z=0) => new Vector3(x,y,z);
	const material = tigerMaterial(scene);
	const batches = new Map(),seams = new Map();
	function joint(parent,name,x=0,y=0,z=0) {
		const node = new TransformNode(name,scene);
		node.parent = parent;
		node.position.set(x,y,z);
		return node;
	}
	const root = joint(null,info.name);
	root.setEnabled(false);
	const body = joint(root,"Shoulders");
	const head = joint(body,"Skull",0,3.78,.53);
	let mesh, triangles = 0;
	function draw(part) {
		if(!batches.has(part)) {
			const data = new VertexData();
			for(const key of ["positions","colors","uvs","uvs2","indices"]) data[key]=[];
			batches.set(part,data);
			seams.set(data,[]);
		}
		mesh = batches.get(part);
	}
	function grid(rows,cols,kind,fn,closed=true) {
		// The first and last points of a ring share a normal. Split the
		// texture coordinates so the angle never runs backwards on a seam.
		const start=mesh.positions.length/3;
		if(closed) cols++;
		for(let j=0;j<=rows;j++) {
			if(closed) seams.get(mesh).push([start+j*cols,start+(j+1)*cols-1]);
			for(let k=0;k<cols;k++) {
				const t=j/rows, a=k/(cols-1);
				const [p,c,tone=1,u=t,w=a*turn,h=0]=fn(t,a*turn,k,j);
				mesh.positions.push(p.x,p.y,p.z);
				mesh.colors.push(c[0]*tone,c[1]*tone,c[2]*tone,1);
				mesh.uvs.push(u,w);
				mesh.uvs2.push(kind,h);
				if(j>0 && k+1<cols) {
					const idx=start+j*cols+k, next=idx+1;
					mesh.indices.push(idx-cols,idx,next-cols,next-cols,idx,next);
				}
			}
		}
	}
	function oval(color,centre,rx,ry,rz,tilt=0,cols=28,kind=0) {
		grid(Math.ceil(cols*.62),cols,kind,(t,a)=>{
			const x=rx*sin(PI*t)*sin(a),y=-ry*cos(PI*t);
			return [centre.add(v(x*cos(tilt)-y*sin(tilt),y*cos(tilt)+x*sin(tilt),rz*sin(PI*t)*cos(a))),color,.68+.41*t];
		});
	}
	// Carry the transverse frame around bends. A second radius flattens
	// locks of hair and the long front surfaces of the sabre teeth.
	function sweep(color,path,cols=14,rows=15,kind=0,bandCount=0,first=v(0,1,0)) {
		let radial=first,other,centre,radius,depth;
		grid(rows,cols,kind,(t,a,k)=>{
			if(!k) {
				const [x,y,z,r,d=r]=at(path,t);
				centre=v(x,y,z);
				radius=max(.0005,r);
				depth=max(.0005,d);
				const tangent=v(...at(path,t+.005)).subtract(v(...at(path,t-.005))).normalize();
				if(abs(Vector3.Dot(radial,tangent))>.999) radial=abs(tangent.x)<.95?v(1):v(0,0,1);
				other=Vector3.Cross(tangent,radial).normalize();
				radial=Vector3.Cross(other,tangent).normalize();
			}
			const p=centre.add(radial.scale(cos(a)*radius)).addInPlace(other.scale(sin(a)*depth));
			return [p,color,.84+.1*cos(a)+.11*sin(PI*t),t*(bandCount||1),a];
		});
	}
	function loft(color,sections,cols,rows,kind=0,tilt=0,s=1) {
		let x,y,z,w,d;
		grid(rows,cols,kind,(t,a,k)=>{
			if(!k) [x,y,z,w,d]=at(sections,t);
			const rx=s*w*sin(a);
			return [v(x+s*(rx*cos(tilt)-y*sin(tilt)),rx*sin(tilt)+y*cos(tilt),z+d*cos(a)),color,.67+.37*t+.04*cos(a)];
		});
	}

	draw(body);
	sweep(silver,[[0,-1.45,-3,.73,.99],[0,-.14,-2.63,1.3,1.46],[0,1.2,-2.3,1.18,1.29],[0,2.3,-1.45,1.54,1.76],[0,2.85,-.65,1.25,1.45],[0,3.77,.42,.75,.88]],112,134,1,9);
	loft(white,[[0,-.8,-1.56,.61,.4],[0,.5,-1.31,.82,.49],[0,1.78,-.65,1.24,.72],[0,2.74,-.29,1.19,.7],[0,3.28,.18,.74,.47]],68,46);
	for(const s of [-1,1]) {
		sweep(silver,[[s*.88,-1.15,-1.3,.62],[s*1.55,.03,-1.45,.89],[s*1.35,.91,-1.99,.98],[s*.92,1.54,-2.38,.71],[s*.62,1.81,-2.54,.22]],62,68,1,5);
		// Winter coat falling away from the collar.
		for(let i=0;i<7;i++) {
			const a=(i+.55)*.209;
			const x=s*sin(a),z=cos(a);
			sweep(i%3===1?silver:white,[
				[x*.83,2.71,.23*z,.15,.18],[x*1.17,2.15,z-.65,.32,.36],
				[x*1.39,1.52+.19*sin(i*2),z-.78,.23,.21],[x*1.51,.78+.26*sin(i*2.21),z*1.33-.96,0,0]
			],18,21,0,0,v(1,0,0));
			for(let j=0;j<4;j++){
				const m=i*4+j,dx=x+.042*j*s;
				sweep(j%2?silver:white,[
					[dx*1.28,1.945+.221*sin(m*3),z-.71,.068],
					[dx*1.39,1.39+.194*cos(m*4.13),z-.51-.077*j,.108],
					[dx*1.52+.11*sin(m),.79+.37*cos(m*2.22),z*1.33-.85+.146*sin(m),0]
				],10,12);
			}
		}
	}
	// A chased gorget sits on top of the cape of winter fur. The rows
	// are fitted to the breast and climb over the shoulder on each side.
	for(const s of [-1,1]) {
		for(const [off,r,c,kind] of [[0,.118,midnight,2],[.092,.044,gold,3],[-.094,.044,gold,3]]) {
			sweep(c,[
				[s*.09,1.58+off,.821,r],[s*.693,1.83+off,.654,r],[s*1.16,2.161+off,.302,r],
				[s*1.48,2.73+off,-.24,r],[s*1.31,3.32+off,-1.12,r]
			],16,45,kind);
		}
		for(let i=0;i<6;i++){
			const x=.354+i*.148,y=1.669+.055*i+.006*i*i,z=.913-.029*i-.009*i*i;
			oval(gold,v(s*x,y,z),.05,.055,.039,0,12,3);
			const height=.29-.033*i;
			sweep(i%2?gold:blue,[
				[s*(x-.077),y-.086,z-.055,.013,.019],[s*(x-.037),y-.218,z-.011,.068,.047],
				[s*(x+.093),y-height-.214,z-.061,.001,.001]
			],12,14,i%2?3:2,0,v(1));
		}
		sweep(gold,[[0,1.854,.863,.028],[s*.257,1.538,.878,.061],[s*.181,1.247,.89,.042],[0,.974,.895,.018]],14,22,3);
	}
	oval(midnight,v(0,1.444,.852),.245,.37,.126,0,23,2);
	loft(frost,[[0,1.089,.949,.002,.001],[0,1.346,.954,.157,.152],[0,1.55,.954,.179,.142],[0,1.758,.949,.002,.001]],10,7,4);
	oval(gold,v(0,.962,.904),.071,.086,.074,0,16,3);
	// The tail rises like a breaking wave behind the raised paw.
	const tail = joint(body,"Tail",.72,.074,-2.55);
	draw(tail);
	sweep(white,[[0,0,0,.38],[1.58,.88,-.74,.33],[3.06,2.11,-.61,.29],[3.42,3.68,-.55,.267],[2.83,4.67,-.27,.246],[1.94,4.98,-.02,.24],[1.71,5.43,.28,.225],[1.92,5.72,.45,.15],[2.12,5.71,.58,0]],42,184,1,16);
	sweep(midnight,[[1.786,5.194,.125,.18],[1.71,5.43,.28,.24],[1.92,5.72,.45,.17],[2.14,5.74,.58,0]],28,28);
	await new Promise(resolve=>setTimeout(resolve,0));

	const legs=[],ears=[],whiskers=[];
	for(const s of [-1,1]) {
		const shoulder = joint(body,"Foreleg",s*1.09,2.69,-.95);
		draw(shoulder);
		const lift = s===1?.33:-.41;
		sweep(white,[
			[s*-.79,.15,-.68,.19,.23],[s*-.23,.13,-.35,.85,.89],
			[s*.42,-.06,-.16,.94,1.01],[s*1.02,-.64,.32,.75,.78],
			[s*1.41,-.94+lift*.5,1.01,.69,.72],[s*1.61,-.97+lift*.85,1.76,.65,.59],
			[s*1.67,-.96+lift,2.32,.53,.55],[s*1.66,-1+lift,2.62,.49,.49]
		],72,104,1,6.3);
		// Pair of chased gold armlets and dark fur behind them.
		for(const [z,r,width,c,k] of [[1.94,.625,.15,midnight,2],[1.79,.751,.048,gold,3],[1.96,.76,.042,gold,3],[2.08,.72,.042,gold,3]]) {
			const y=-.965+lift*.92;
			const ring=[];
			for(let j=0;j<=22;j++) {
				const a=j*turn/22;
				ring.push([s*(1.63+r*sin(a)),y+r*cos(a),z-.12*sin(a)-lift*.2*cos(a),width]);
			}
			sweep(c,ring,10,68,k);
		}
		const palm=joint(shoulder,"Wrist",s*1.68,-.97+lift,2.41);
		draw(palm);
		oval(white,v(0,0,.12),.9,.67,.649,0,46);
		oval(midnight,v(0,-.43,.27),.61,.295,.46,0,32,2);
		for(let i=0;i<4;i++) {
			const q=i-1.5, x=q*.446,y=.077-.084*q*q,z=.59-.10*q*q;
			oval(white,v(x,y,z),.31,.466,.414,-q*.195,36);
			oval(blue,v(x,y-.284,z+.092),.221,.196,.274,-q*.155,24,2);
			oval(midnight,v(x,y-.005,z+.24),.216,.27,.191,-q*.23,20,2);
			sweep(frost,[
				[x,y+.092,z+.235,.15,.165],[x+.026*q,y+.077,z+.422,.161,.136],
				[x+.056*q,y-.034,z+.589,.119,.09],[x+.087*q,y-.314,z+.71,.067,.057],
				[x+.104*q,y-.63,z+.734,0,0]
			],12,24,4,0,v(1));
			// Dark streak from wrist to nail.
			sweep(midnight,[[x*.72,.45,.031,.028],[x*.86,y+.437,z-.16,.077],[x,y+.457,z,.052],[x,y+.386,z+.23,0]],12,12);
		}
		legs.push({s,shoulder,palm});
		await new Promise(resolve=>setTimeout(resolve,0));
	}

	draw(head);
	// These rings define the zygomatic arch, temples and round crown.
	const skull = [
		[0,-1.15,.02,.12,.14],[0,-.93,.03,.92,.76],[0,-.56,.033,1.331,1.015],
		[0,-.13,.02,1.476,1.132],[0,.27,.012,1.434,1.137],[0,.64,-.002,1.306,1.086],
		[0,.98,-.049,1.097,.937],[0,1.225,-.082,.672,.627],[0,1.35,-.12,.001,.001]
	];
	loft(white,skull,144,82);
	// Lay the markings on the skull in cylindrical coordinates so the forks
	// stay flush over the temples and out of the eyes.
	function stripe(s,path,color=midnight) {
		let theta,y,w;
		grid(39,8,0,(t,a,k)=>{
			if(!k) [theta,y,w]=at(path,t);
			const u=a/turn*2-1;
			const Y=y+w*u;
			let low=0, high=1;
			for(let i=0;i<12;i++) {
				const m=(low+high)*.5;
				if(at(skull,m)[1]>Y) high=m;
				else low=m;
			}
			const [,,z,rx,rz]=at(skull,(low+high)*.5);
			const d=.006+.009*(1-u*u);
			return [v(s*sin(theta)*(rx+d),Y,z+cos(theta)*(rz+d)),color,.9+.2*u];
		},false);
	}
	function eye(s) {
		const tilt=s*.273,C=cos(tilt),S=sin(tilt);
		const centre=v(s*.609,.126,1.059);
		oval(midnight,centre,.509,.272,.154,tilt,46);
		oval(ink,centre.add(v(0,0,.046)),.421,.226,.14,tilt,42,2);
		// A double row of alternating triangular facets under the upper lid.
		let prev;
		for(const [row,[r,z]] of [[1,0],[.92,.43],[.72,.77],[.47,.943],[.21,.992],[0,1]].entries()) {
			const ring=[];
			for(let k=0;k<24;k++) {
				const a=turn*(k+.5*(row%2))/24;
				const x=r*cos(a),y=r*sin(a)*pow(max(.001,abs(sin(a))),.29);
				const dx=x*.381*C-y*.198*S,dy=y*.198*C+x*.381*S;
				const pt=centre.add(v(dx,dy,.096+.172*z-s*.14*dx));
				ring.push([pt,dx/.347,dy/.211,z]);
			}
			function facet(...corners) {
				const start=mesh.positions.length/3;
				for(const [point,u,w,h] of corners) {
					mesh.positions.push(point.x,point.y,point.z);
					mesh.uvs.push(u,w);
					mesh.uvs2.push(5,h);
					mesh.colors.push(1,1,1,1);
				}
				mesh.indices.push(start,start+1,start+2);
			}
			if(prev) for(let k=0;k<24;k++) {
				const next=(k+1)%24;
				facet(prev[k],ring[k],prev[next]);
				if(r>0) facet(ring[k],ring[next],prev[next]);
			}
			prev=ring;
		}
	}
	for(const s of [-1,1]) {
		draw(head);
		stripe(s,[[.09,.41,0],[.16,.602,.071],[.34,.704,.099],[.57,.644,.057],[.84,.73,0]]);
		stripe(s,[[0,.881,.058],[.24,.922,.083],[.44,.872,.067],[.74,.945,0]]);
		stripe(s,[[0,1.163,.091],[.33,1.12,.065],[.67,1.163,.033],[1.28,.975,.12],[1.87,.67,.179],[2.25,.354,0]]);
		stripe(s,[[.31,.356,0],[.62,.47,.09],[.92,.637,.115],[1.34,.73,.078],[1.52,.842,0]]);
		stripe(s,[[.46,.03,0],[.75,.165,.065],[.98,.32,.096],[1.27,.388,.116],[1.53,.53,.06],[1.69,.5,0]]);
		stripe(s,[[.49,-.374,0],[.68,-.204,.064],[.923,-.154,.083],[1.209,.012,.127],[1.44,.089,.082],[1.77,.375,0]]);
		stripe(s,[[.68,-.709,0],[.825,-.546,.062],[1.125,-.384,.115],[1.41,-.263,.069],[1.74,-.09,0]]);
		stripe(s,[[1.18,-.77,0],[1.72,-.56,.14],[2.26,-.04,.096],[2.85,.04,0]]);
		stripe(s,[[1.87,-.82,0],[2.55,-.405,.18],[PI,-.31,.07]]);
		stripe(s,[[1.68,.867,0],[2.06,.743,.106],[2.5,.426,.115],[PI,.288,.064]]);
		stripe(s,[[.78,1.203,0],[1.74,1.02,.058],[2.62,.842,.116],[PI,.89,.032]]);
		// Combed cheek fur, with a dark centre layer and finer white tips.
		for(let i=0;i<8;i++) {
			const y=.46-i*.157,z=.44+.185*sin(i*.65),len=.68+.14*sin(i*.95);
			const base=[s*1.02,y,z,.139,.221], tip=[s*(1.295+len-.059*i),y-.04-i*.086,z-.545,0,0];
			const mid=[s*1.45,y-.13,z-.147,.202,.28];
			sweep(i===2||i===5?midnight:i%3?silver:white,[base,mid,tip],23,25);
			for(let k=-1;k<=1;k++) {
				const c=i===2||i===5?blue:k===1?silver:white;
				sweep(c,[[s*1.05,y+.046*k,z+.088,.048],[s*(1.364+.042*k),y-.087+.079*k,z+.111,.086],[s*(1.76+len*.29-.051*i+.091*k),y-.19-i*.096+.139*k,z-.308+.041*k,.001]],11,13);
			}
		}
		eye(s);
		// The lid follows the taper of the outer corner.
		sweep(ink,[[s*.165,.018,1.196,.02],[s*.33,.207,1.239,.052],[s*.662,.313,1.207,.073],[s*.949,.332,1.079,.081],[s*1.264,.505,.62,0]],18,28);
		sweep(white,[[s*.122,.295,1.101,.049],[s*.38,.381,1.092,.129],[s*.726,.466,.985,.134],[s*1.122,.582,.737,.116],[s*1.54,.84,.171,0]],22,32);
		sweep(midnight,[[s*.37,.065,1.142,.067],[s*.325,-.097,1.17,.066],[s*.46,-.262,1.19,.054],[s*.913,-.487,.912,0]],16,24);
		const ear=joint(head,"Ear",s*.996,.76,-.12);
		ears.push({s,ear});
		draw(ear);
		// Cup of the pinna, with a dark rim and a white spot on its back.
		loft(midnight,[[0,-.31,0,.31,.27],[0,.1,0,.57,.317],[0,.6,-.032,.455,.245],[0,.91,-.067,.292,.163],[0,1.01,-.075,.006,.004]],42,32,0,-.54,s);
		loft(rose,[[0,.006,.247,.195,.092],[0,.263,.223,.392,.094],[0,.60,.166,.316,.068],[0,.806,.11,.165,.071],[0,.871,.098,.003,.002]],34,27,0,-.54,s);
		oval(white,v(s*.314,.537,-.248),.199,.231,.081,s*-.54,24);
		for(let i=-2;i<=2;i++) {
			sweep(i%2?white:silver,[[s*(.076+.086*i),-.114,.217,.087],[s*(.197+.131*i),.102,.326,.125],[s*(.44+.125*i),.591-.069*i*i,.237,0]],13,14);
		}
		await new Promise(resolve=>setTimeout(resolve,0));
	}

	draw(head);
	// The high nasal bridge splits the inner corners of the eyes.
	loft(silver,[[0,-.61,1.252,.382,.242],[0,-.276,1.357,.432,.389],[0,-.032,1.239,.304,.301],[0,.297,1.025,.208,.181],[0,.521,.995,.001,.002]],64,38);
	loft(midnight,[[0,.218,1.109,.001,.001],[0,.408,1.069,.058,.108],[0,.716,.977,.083,.092],[0,.936,.878,.083,.067],[0,1.157,.56,.101,.11],[0,1.342,-.028,.013,.003]],24,24);
	// Small gold setting for the forehead stone.
	for(const s of [-1,1]) {
		sweep(gold,[[0,.373,1.173,.012],[s*.121,.658,1.109,.034],[s*.083,.864,.974,.022],[0,1.063,.783,0]],12,21,3);
	}
	oval(frost,v(0,.702,1.086),.081,.181,.083,0,10,4);
	oval(ink,v(0,-.945,.883),.798,.656,.556,0,54,2);
	oval(wine,v(0,-.939,1.14),.707,.429,.331,0,42,2);
	oval(ink,v(0,-1.061,1.223),.557,.32,.276,0,42);
	for(const s of [-1,1]) {
		// Gum, lips and whisker pads.
		oval(ink,v(s*.42,-.588,1.293),.511,.284,.488,s*.18,45,2);
		oval(white,v(s*.396,-.473,1.328),.511,.327,.509,s*.145,56);
		for(let j=0;j<3;j++) {
			const x=s*(.065+.115*j);
			sweep(white,[[x,-.64,1.641,.05],[x,-.796,1.692,.074],[x,-.902-.027*j,1.67,0]],12,13,2);
		}
		sweep(frost,[[s*.487,-.63,1.485,.128,.132],[s*.53,-.793,1.563,.153,.155],[s*.516,-1.066,1.642,.118,.131],[s*.48,-1.316,1.618,.081,.081],[s*.386,-1.58,1.526,0,0]],14,29,4,0,v(1));
		sweep(white,[[s*.439,-.77,1.68,.029],[s*.437,-1.044,1.746,.026],[s*.399,-1.347,1.653,.013],[s*.386,-1.578,1.527,0]],8,14,4);
		const fan=joint(head,"Whiskers",s*.537,-.442,1.74);
		whiskers.push({s,fan});
		for(let row=-1;row<=1;row++) {
			for(let i=-2;i<=2;i++) {
				const x=.524+i*.11,y=-.478+row*.079+i*.032;
				const z=1.327+.51*sqrt(max(.01,1-pow((x-.396)/.511,2)-pow((y+.473-.14*(x-.396))/.327,2)));
				oval(midnight,v(s*x,y,z),.026,.019,.016,0,10);
				if(i!==1 && i!==-1) continue;
				draw(fan);
				sweep(frost,[[s*(x-.537),y+.442,z-1.74-.081,.012],[s*.549,.048+.201*row+.048*i,.152+.038*i,.014],[s*(1.326+.096*i),.095+row*.421+.106*i,.121+.093*i,.011],[s*(2.14-.1*row*row+.24*i),-.16+row*.658+.191*i,-.145+.151*i,0]],8,25,4);
				draw(head);
			}
		}
	}
	loft(ink,[[0,-.513,1.743,.023,.03],[0,-.38,1.759,.206,.106],[0,-.248,1.754,.37,.135],[0,-.134,1.711,.334,.115],[0,-.102,1.666,.031,.037]],52,35,2);
	loft(rose,[[0,-.436,1.849,.002,.005],[0,-.325,1.833,.12,.07],[0,-.197,1.792,.286,.091],[0,-.146,1.757,.228,.081],[0,-.119,1.732,.002,.003]],42,31,2);
	for(const s of [-1,1]) {
		sweep(ink,[[s*.064,-.361,1.887,.006],[s*.158,-.265,1.877,.041],[s*.262,-.226,1.834,.057],[s*.327,-.267,1.795,.027]],15,19,2);
	}
	sweep(ink,[[0,-.399,1.791,.025],[0,-.558,1.687,.024],[0,-.693,1.591,.013]],10,11);
	const jaw=joint(head,"Jaw",0,-.631,.361);
	draw(jaw);
	oval(white,v(0,-.677,.523),.737,.391,.786,0,53);
	oval(midnight,v(0,-.551,.61),.73,.275,.762,0,45);
	oval(wine,v(0,-.432,.633),.652,.19,.663,0,41);
	oval(rose,v(0,-.392,.799),.461,.16,.527,0,44,2);
	sweep(wine,[[0,-.211,.467,0],[0,-.235,.816,.018],[0,-.29,1.191,.007]],11,18);
	for(const s of [-1,1]) {
		sweep(white,[[s*.476,-.492,1.055,.094],[s*.473,-.347,1.115,.107],[s*.497,-.059,1.06,0]],14,19,4);
		for(let j=0;j<3;j++) {
			const x=s*(.064+j*.117);
			sweep(white,[[x,-.501,1.226,.043],[x,-.408,1.252,.067],[x,-.345-.013*j,1.22,.008]],12,11,2);
		}
	}

	for(const [part,data] of batches) {
		data.normals=[];
		VertexData.ComputeNormals(data.positions,data.indices,data.normals);
		for(const [a,b] of seams.get(data)) {
			for(let k=0;k<3;k++) {
				const n=(data.normals[a*3+k]+data.normals[b*3+k])*.5;
				data.normals[a*3+k]=data.normals[b*3+k]=n;
			}
		}
		const render = new Mesh(part.name+" sculpture",scene);
		data.applyToMesh(render);
		render.parent=part;
		render.material=material;
		render.isPickable=false;
		triangles+=data.indices.length/3;
		if(data.indices.length>100000) await new Promise(resolve=>setTimeout(resolve,0));
	}
	batches.clear();
	seams.clear();

	const sun=scene.getLightByName("sun");
	const daylight=v(.3,.78,.47).normalize();
	const lightDirection=v();
	function animate(t,surge=0) {
		const breath=sin(t*2.41);
		const roar=pow(max(0,cos(t*1.34-1.38)),3);
		body.position.y=.072*breath+.117*surge;
		body.rotation.z=.029*sin(t*1.32);
		body.position.z=-.09+.037*breath+.125*surge;
		head.rotation.x=.165-.086*roar+.042*cos(t*2.41)-.032*surge;
		head.rotation.y=.094*sin(t*.871)+.037*sin(t*2.15);
		head.rotation.z=-.047*sin(t*1.18)-.068*roar;
		head.position.y=3.78+.08*roar+.039*sin(t*2.41-.9);
		jaw.rotation.x=.117+.346*roar+.173*surge+.045*cos(t*3.19);
		tail.rotation.z=.083*cos(t*.978)+.044*sin(t*1.71);
		tail.rotation.y=.142*sin(t*.97);
		for(const {s,ear} of ears) {
			ear.rotation.z=s*(-.12*roar+.13*pow(max(0,cos(4.32*t+s)),9));
			ear.rotation.x=-.17*surge+.09*sin(2.21*t+s);
		}
		for(const {s,fan} of whiskers) fan.rotation.z=s*(.044*sin(4.81*t+s)+.137*roar);
		for(const {s,shoulder,palm} of legs) {
			shoulder.rotation.x=.087*sin(2.2*t+s*1.31)-.141*surge;
			shoulder.rotation.y=s*(.042*sin(1.17*t+s*.77)-.042*surge);
			palm.rotation.x=.11+.123*sin(2.41*t+s*1.33)+.12*surge;
			palm.rotation.z=-s*(.264+.092*sin(1.76*t+s));
		}
		lightDirection.copyFrom(sun?.direction||daylight);
		if(sun?.direction) lightDirection.scaleInPlace(-1);
		material.setVector3("sun",lightDirection.normalize());
		material.setFloat("power",min(1,.32+.46*(sun?.intensity??1.45)));
		material.setFloat("pulse",.95+.075*sin(3.71*t)+.57*surge);
		if(scene.activeCamera) material.setVector3("eye",scene.activeCamera.globalPosition);
	}
	animate(0,0);
	return {root,triangles,animate};
}
