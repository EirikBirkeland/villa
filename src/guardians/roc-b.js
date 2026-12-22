// Thunder owl. Coordinates are in metres. The owl looks down the positive Z axis.
export const info = { name: "The Monsoon Roc", track: "Toccata of the Tempest", bpm: 164, color: "#67d9ff" };

// A round pupil behind a crown of cut ice. The refracted ray travels a short
// distance to the pupil and farther to the streaks on the back of the iris.
function ice(scene) {
	const vertexSource = `
		precision highp float;
		attribute vec3 position, normal;
		attribute vec2 uv;
		uniform mat4 world, view, worldViewProjection;
		varying vec2 eye;
		varying vec3 sight, surface, ray;
		void main(){
			mat3 frame = mat3(view*world);
			surface = frame*normal;
			sight = -(view*world*vec4(position,1.)).xyz;
			eye = uv;
			ray = refract(-normalize(sight), normalize(surface), .64)*frame;
			gl_Position = worldViewProjection*vec4(position,1.);
		}`;
	const fragmentSource = `
		precision highp float;
		varying vec2 eye;
		varying vec3 sight, surface, ray;
		uniform float charge;
		void main(){
			vec3 N = normalize(surface), V = normalize(sight);
			vec3 R = reflect(-V,N);
			vec2 p = eye + .075*ray.xy, back = eye + .29*ray.xy;
			float r = length(p), a = atan(p.y, p.x+.00001);
			float s = length(back), b = atan(back.y, back.x+.00001);
			float facet = fract(sin(dot(floor(vec2(7.*b, 6.*s)), vec2(12.9898,78.233)))*417.27);
			float thread = .5+.20*sin(133.*a+1.8*sin(13.*r+11.*a))+.17*sin(95.*a-7.*r)+.13*cos(51.*a+5.*r);
			float crack = pow(.5+.5*cos(21.*b-5.*s+sin(21.*s+8.*b)),12.);
			vec3 deep = vec3(.002,.017,.065);
			vec3 iris = mix(deep,vec3(.046,.38,1.),.17+facet*.68);
			iris += vec3(.03,.57,.78)*(thread+.35*crack);
			float rim = .44-.083*charge;
			float flame = exp(-9.*abs(r-rim-.065));
			iris += (vec3(.25,.78,.98)+charge*vec3(.48,.61,.83))*flame*(.8+thread+.42*crack);
			iris += vec3(.23,.74,1.)*exp(-42.*abs(r-.869));
			iris *= (1.-smoothstep(.82,.994,r))*(.33+.43*facet);
			iris += vec3(.14,.49,.76)*exp(-39.*abs(r-rim-.045));
			iris = mix(vec3(.002,.006,.018),iris,smoothstep(rim,rim+.018,r));
			float edge = pow(1.-clamp(dot(N,V),0.,1.),3.);
			float sky = smoothstep(.17,.4,R.y);
			float sun = pow(max(0.,dot(R,normalize(vec3(-.57,.63,-.61)))),70.);
			float glint = pow(max(0.,dot(R,normalize(vec3(.71,.34,-.37)))),110.);
			iris += vec3(.54,.86,1.)*(.093*sky+.51*edge+3.2*sun+2.*glint);
			float flash = pow(max(0.,dot(R,normalize(vec3(-.3,.23,-1.)))),138.);
			float star = exp(-32.*length(eye+vec2(.19,-.179)));
			iris += vec3(.83,1.,1.)*(1.35*flash+2.25*star);
			gl_FragColor = vec4(iris,1.);
		}`;
	return new BABYLON.ShaderMaterial("Storm ice", scene, { vertexSource, fragmentSource }, {
		attributes: ["position", "normal", "uv"], uniforms: ["world", "view", "worldViewProjection", "charge"]
	});
}

export async function buildGuardian(scene) {
	const { TransformNode, Vector3, Mesh, VertexData, DynamicTexture, PBRMaterial, StandardMaterial } = BABYLON;
	const { PI, sin, cos, pow, abs } = Math, turn = 2*PI;
	const v = (x,y,z) => new Vector3(x,y,z);
	const front = v(0,0,1);
	const jet = [.004,.007,.023], ink = [.006,.016,.058], navy = [.012,.046,.165];
	const blue = [.021,.145,.468], steel = [.129,.305,.575], frost = [.36,.627,.88];
	const silver = [.64,.78,.89], snow = [.9,.975,1], brass = [.49,.21,.053], honey = [.98,.61,.158];
	const pale = [.68,1,1], cyan = [.16,.73,1];
	let seed = 313;
	const random = () => ((seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296);
	const between = (one, two, amount) => one.map((c,i) => c + (two[i]-c)*amount);

	// Fine individual barbs follow the camber of each feather in UV space.
	const vane = new DynamicTexture("Silk", {width:256,height:512}, scene, true);
	const ctx = vane.getContext();
	const silk = ctx.createImageData(256,512);
	for (let y=0; y<512; y++) for (let x=0; x<256; x++) {
		const w = abs(x-127.5)/128, t = y/512;
		const a = 504*t - w*(55-27*t) + sin(w*12+36*t)*.65 + .6*sin(173*t);
		const tone = 213 + 16*cos(a) + 9*cos(a*1.61) + 12*random() - 39*pow(w,8)
			- 35*pow(abs(cos(.21*a)),13) + 56*Math.exp(-w*96);
		const k = 4*(256*y+x);
		silk.data.set([tone,tone,tone,255],k);
	}
	ctx.putImageData(silk,0,0);
	vane.update(false);
	vane.anisotropicFilteringLevel = 8;
	function finish(name, metal, rough) {
		const m = new PBRMaterial(name,scene);
		m.metallic=metal;
		m.roughness=rough;
		m.environmentIntensity=.52;
		m.directIntensity=.54;
		m.specularIntensity=.37;
		m.emissiveColor.set(.003,.008,.019);
		m.backFaceCulling=false;
		m.twoSidedLighting=true;
		return m;
	}
	const down=finish("Barred feathers",.18,.46);
	down.albedoTexture=vane;
	const horn=finish("Polished horn",.43,.34);
	const arc=new StandardMaterial("Lightning",scene);
	arc.disableLighting=true;
	arc.backFaceCulling=false;
	const iris=ice(scene);

	function joint(parent,name,pos=v(0,0,0)) {
		const node=new TransformNode(name,scene);
		node.parent=parent;
		node.position.copyFrom(pos);
		return node;
	}
	const root=joint(null,info.name);
	root.setEnabled(false);
	const body=joint(root,"Chest");
	const motions=[];
	// Emit geometry directly into one mesh per animated part and material.
	function sculpt(part) {
		const batches=new Map();
		function batch(mat) {
			if (!batches.has(mat)) {
				const d=new VertexData();
				d.indices=[]; d.positions=[]; d.colors=[]; d.uvs=[];
				batches.set(mat,d);
			}
			return batches.get(mat);
		}
		function point(d,p,color,k,u=.5,w=.5) {
			d.positions.push(p.x,p.y,p.z);
			d.colors.push(color[0]*k,color[1]*k,color[2]*k,1);
			d.uvs.push(u,w);
		}
		function strip(d,n) {
			const start=d.positions.length/3-n;
			for (let j=0;j<n;j++) {
				const a=start+j,b=start+(j+1)%n;
				d.indices.push(a-n,a,b-n,b-n,a,b);
			}
		}
		function oval(color,c,rx,ry,rz,tilt=0,n=24,mat=horn) {
			const d=batch(mat);
			const rows=Math.ceil(n*.56);
			for(let i=0;i<=rows;i++) {
				const t=i/rows,y=-cos(PI*t)*ry;
				for(let j=0;j<n;j++) {
					const a=j*turn/n,u=sin(PI*t),x=rx*sin(a)*u;
					point(d,c.add(v(x*cos(tilt)-y*sin(tilt),y*cos(tilt)+x*sin(tilt),rz*u*cos(a))),color,.58+.49*t+.06*random(),j/n,t);
				}
				if(i) strip(d,n);
			}
		}
		function tube(color,path,radii,n=12,segments=4,mat=horn) {
			const d=batch(mat);
			const curve=segments===1?path:BABYLON.Curve3.CreateCatmullRomSpline(path,segments).getPoints();
			let right;
			for(let i=0;i<curve.length;i++) {
				const t=i/(curve.length-1), ri=t*(radii.length-1),j=Math.min(radii.length-2,Math.floor(ri));
				const radius=radii[j]+(radii[j+1]-radii[j])*(ri-j);
				const axis=curve[Math.min(i+1,curve.length-1)].subtract(curve[Math.max(i-1,0)]).normalize();
				right??=abs(axis.y)<.91?v(0,1,0):v(1,0,0);
				const up=Vector3.Cross(axis,right).normalize();
				right=Vector3.Cross(up,axis);
				for(let m=0;m<n;m++) {
					const a=m*turn/n;
					const p=curve[i].add(right.scale(cos(a)*radius)).add(up.scale(sin(a)*radius));
					point(d,p,color,.87+.12*cos(2*a+t)+.052*random(),m/n,t);
				}
				if(i) strip(d,n);
			}
		}

		// Each quill has a bowed shaft, two vanes, a ridge and a tapered reverse.
		// Long flight feathers have a second bar and an electric blue tip.
		function feather(base,tip,bow,width,color,edge,out=front,flight=false) {
			const d=batch(down), shaft=tip.subtract(base);
			const rows=flight?32:shaft.length()>1?16:10, n=flight?16:12;
			const stripe=random()*.05, rag=random()*8;
			const spine=[];
			for(let i=0;i<=rows;i++) {
				const t=i/rows;
				const mid=base.add(shaft.scale(t)).add(bow.scale(4*t*(1-t)));
				const direction=shaft.add(bow.scale(4-8*t)).normalize();
				const across=Vector3.Cross(out,direction).normalize(), up=Vector3.Cross(direction,across);
				const w=width*pow(Math.max(.00001,sin(PI*pow(t,.87))),flight?.83:.726)*(.88+.196*t);
				const h=w*(flight?.198:.36);
				for(let j=0;j<n;j++) {
					const theta=j*turn/n, u=cos(theta), z=sin(theta), f=abs(u);
					const nick=f*f*f*(.03*cos(33*t+rag)+.075*sin(74*t-rag));
					const p=mid.add(across.scale(w*u*(1+nick))).add(up.scale(h*(z*(1-.53*f)-.44*u*u+.15*u)));
					const progress=t-.143*f;
					let shade=.33+.7*Math.min(1,2.18*t)+.09*random()-.23*f*f;
					if(flight) {
						shade*=1-.45*pow(.5+.5*cos(36*progress+stripe),4);
						if(abs(progress-.65-stripe)<.036) shade+=.54;
						if(abs(progress-.74-stripe)<.021) shade+=.37;
					}
					const fade=Math.min(1,Math.max(0,(progress-(flight?.73:.55))*4.1));
					const tone=between(color,edge,fade);
					point(d,p,tone,shade,.5+.49*u,t);
				}
				if(i) strip(d,n);
				if(flight && i%2===0) spine.push(mid.add(up.scale(h+.002)));
			}
			if(flight) {
				tube(frost,spine,[.021,.014,.007,.001],6,1);
				tube(cyan,spine.slice(-7),[.004,.014,.002],6,1,arc);
			}
		}
		function mount() {
			for(const [mat,d] of batches) {
				const mesh=new Mesh(part.name+" "+mat.name,scene);
				d.normals=[];
				VertexData.ComputeNormals(d.positions,d.indices,d.normals);
				d.applyToMesh(mesh);
				mesh.parent=part;
				mesh.material=mat;
				mesh.isPickable=false;
				mesh.receiveShadows=mat===horn||mat===down;
			}
			batches.clear();
		}
		return {oval,tube,feather,mount};
	}

	// The short undercoat shows between longer, overlapping rows. The white
	// bib narrows to a point so it stays readable against the spread wings.
	const chest=sculpt(body);
	chest.oval(ink,v(0,2.02,0),1.13,1.49,1,0,42,down);
	for(let row=0;row<7;row++) {
		const y=3.29-.342*row;
		const level=(y-2.02)/1.49, low=(y-.54-2.02)/1.49;
		const top=Math.sqrt(1-level*level), bottom=Math.sqrt(Math.max(.09,1-low*low));
		const count=26-Math.max(0,row-4)*4;
		for(let j=0;j<count;j++) {
			const a=turn*(j+.5*(row%2))/count;
			const out=v(sin(a),0,cos(a));
			const bib=cos(a)>.21+.12*row;
			const end=bottom+.18+.14*abs(sin(a));
			const start=v(1.11*top*sin(a),y,top*cos(a));
			const tip=v(1.14*end*sin(a+.061*sin(2*a)),y-.62-.24*random()-.2*cos(a),end*cos(a));
			const color=bib?(row%2?steel:frost):[ink,navy,navy,blue][(row+j)%4];
			chest.feather(start,tip,out.scale(.198+.063*random()),.23+.063*random(),color,bib?snow:steel,out);
		}
	}
	for(const s of [-1,1]) for(let i=0;i<9;i++) {
		const q=i/8;
		const x=.069+.891*q,y=2.689+.241*q;
		chest.feather(v(s*x,y,.93-.48*q*q),v(s*(x+.243*q),y-.837-.22*cos(4*q),1.306-.641*q*q),
			v(s*.046,.092,.331),.163,i%3?navy:blue,i%2?steel:frost);
	}
	chest.mount();

	const tail=joint(body,"Train",v(0,1.4,-.47));
	const fan=sculpt(tail);
	for(let i=-7;i<=7;i++) {
		const q=i/7;
		fan.feather(v(.47*q,.47,0),v(1.85*q,-1.82+.73*q*q,-2.51+.77*q*q),
			v(.24*q,.13,.02),.37,i%2?navy:ink,frost,v(0,-1,.4),true);
	}
	fan.mount();

	const head=joint(body,"Face",v(0,3.43,.77));
	const mask=sculpt(head);
	mask.oval(ink,v(0,.03,-.13),1.22,1.01,1.04,0,48,down);
	for(let row=0;row<5;row++) for(let i=0;i<16;i++) {
		const a=PI*(i+.5*(row%2)-8)/16;
		const start=.27*(row+1), end=start+.49;
		const dir=v(sin(a),0,-cos(a));
		const p=(t,d)=>v((1.26*sin(t)+d)*sin(a),1.06*cos(t),-(1.1*sin(t)+d)*cos(a)-.15);
		mask.feather(p(start,-.08),p(end,.19),dir.scale(.11),.21,navy,row<2?frost:steel,dir);
	}
	// Hooked upper bill, grooved cere and dark cutting edge.
	mask.tube(brass,[v(0,.08,.65),v(0,-.17,1.01),v(0,-.36,1.31),v(0,-.65,1.39),v(0,-.9,1.26)],
		[.19,.232,.184,.101,.002],36,9);
	mask.tube(honey,[v(0,.15,.83),v(0,-.047,1.137),v(0,-.302,1.424),v(0,-.59,1.469),v(0,-.87,1.29)],
		[.058,.127,.094,.032,.001],24,8);
	for(const s of [-1,1]) {
		const p=(x,y,z)=>v(s*x,y,z);
		mask.oval(jet,p(.169,-.171,1.206),.046,.084,.063,.47*s,18);
		mask.tube(honey,[p(.164,-.082,1.176),p(.214,-.166,1.197),p(.182,-.307,1.245),p(.109,-.493,1.305)],
			[.019,.022,.017,.001],9,6);
		for(let i=0;i<12;i++) {
			const q=i/11;
			mask.feather(p(.14+.19*q,.4+.037*q,.33),p(.19+.92*q,1.059-.16*q+.11*sin(q*8),-.184-.01*q),
				p(.04,.031,.24),.132,i%2?navy:ink,i%3?steel:silver);
		}
		mask.oval(jet,p(.46,-.022,.767),.494,.485,.243,.23*s,38,down);
		// Ring of dark feathers inside a sharply defined silver facial disc.
		for(let i=0;i<23;i++) {
			const a=1.94-4.24*i/22;
			const x=cos(a),y=sin(a),r=.71+.075*random()+.13*x;
			mask.feather(p(.46+.337*x,-.02+.33*y,.79-.066*x),
				p(.466+r*x+.056*y,-.05+r*y-.113*x,.59-.17*x-.09*y),
				p(.044*x,.049*y,.119),.109,steel,snow);
			mask.feather(p(.46+.31*x,-.02+.29*y,.789-.041*x),
				p(.46+.603*x,-.042+.59*y,.807-.095*x),
				p(.025*x,.02*y,.088),.093,jet,i%3?ink:blue);
		}
		// Wind-swept ear tufts rise above two sweeps of the brows.
		for(let i=0;i<10;i++) {
			const a=i/9;
			mask.feather(p(.41+.26*a,.28-.08*a,.13-.23*a),
				p(1.38+.49*a,1.81-1.16*a-.14*cos(9*a),-.79+.33*a),p(.045,-.121,.105),.159,
				i%2?blue:navy,i%3?frost:silver);
			mask.feather(p(.84,.24-.54*a,.38),p(1.54-.15*a,.97-1.95*a,-.52),
				p(.18,.067,.132),.195,ink,steel);
		}
		for(let i=0;i<6;i++) {
			const q=i/5;
			mask.feather(p(.037+.139*q,-.043+.36*q,.934-.07*q),p(1.62-.32*q,.666+.93*q-.085*sin(7*q),-.058-.37*q),
				p(.096,-.029,.337),.169,steel,snow);
		}
		const brow=[p(.041,-.046,.998),p(.29,.197,1.079),p(.694,.341,1.011),p(1.06,.503,.779),p(1.473,.93,.3)];
		mask.tube(silver,brow,[.018,.11,.128,.1,.002],20,6,down);
		mask.tube(ink,brow.map((q,i)=>q.add(v(0,-.082+.016*i,.023))),[.038,.069,.09,.042,.001],20,6);
		mask.tube(cyan,brow.map((q,i)=>q.add(v(0,-.072,.059+.044*sin(PI*i/4)))),[.001,.013,.019,.011,.001],8,6,arc);
		for(let i=0;i<8;i++) {
			const q=i/7;
			mask.feather(p(.186+.27*q,.258+.109*q,.784),p(.695+.682*q,.677+.217*q+.086*cos(8*q),.61-.175*q),
				p(.088,.013,.167),.104,i%2?ink:navy,i%2?steel:frost);
			const y=.586-.026*q+.082*q*q;
			mask.oval(i%3?frost:cyan,p(.307+.719*q,y,.929-.063*q-.086*q*q),.025,.045,.031,-s*.52,10,i%3?horn:arc);
		}
		for(let i=0;i<7;i++) {
			const q=i/6;
			mask.feather(p(.189+.2*q,-.25-.282*q,.76),p(.42+.76*q,-1.166+.296*q,.855-.265*q),
				p(.073,.039,.237),.165,steel,q>.73?blue:silver);
		}
		const eye=joint(head,"Iris",p(.456,-.047,.915));
		const globe=sculpt(eye);
		globe.oval(jet,v(0,0,0),.389,.369,.186,0,38);
		globe.mount();

		const cut=new VertexData();
		cut.positions=[]; cut.uvs=[]; cut.indices=[];
		const n=26;
		let row=0;
		for(const [r,z] of [[1,.06],[.969,.29],[.854,.56],[.658,.789],[.426,.929],[.23,.987],[0,1]]) {
			for(let k=0;k<n;k++) {
				const a=turn*(k+(row%2)*.5)/n;
				const x=r*cos(a),y=r*sin(a);
				cut.positions.push(.364*x,.341*y,.054+.176*z);
				cut.uvs.push(x,y);
				if(row) {
					const i=row*n+k,j=row*n+(k+1)%n;
					if(row%2) cut.indices.push(i-n,i,j-n,j-n,i,j);
					else cut.indices.push(i-n,i,j,i-n,j,j-n);
				}
			}
			row++;
		}
		cut.normals=[];
		VertexData.ComputeNormals(cut.positions,cut.indices,cut.normals);
		const gem=new Mesh("Faceted iris",scene);
		cut.applyToMesh(gem);
		gem.convertToFlatShadedMesh();
		gem.parent=eye; gem.material=iris; gem.isPickable=false;
		motions.push((t,surge)=>{
			const blink=pow(Math.max(0,cos(t*1.17+sin(t*.54))),520);
			eye.scaling.y=1-.976*blink;
			eye.rotation.x=.108+.045*sin(t*2.07)+.041*surge;
			eye.rotation.y=-.065*s-.11*sin(t*.88);
			eye.rotation.z=.132*s;
		});
	}
	for(let j=-5;j<=5;j++) {
		const q=j/5;
		mask.feather(v(.354*q,.56,.12),v(.46*q,1.025-.21*q*q,-.76),v(.064*q,.218,0),.142,navy,steel,v(0,1,0));
		mask.feather(v(.49*q,.69,.41),v(.242*q,.03+.252*abs(q),1.04-.071*q*q),v(0,0,.162),.105,steel,silver);
	}
	// Long, ice-edged crest feathers meet above the bill.
	for(let i=-3;i<=3;i++) {
		const q=i/3;
		mask.feather(v(.021*q,.161+.13*abs(q),1.008-.02*q*q),
			v(.542*q,1.243-.147*q*q,-.016+.223*q*q),v(.085*q,.181,.237),.112,navy,frost);
	}
	mask.oval(ink,v(0,.336,1.036),.126,.224,.065,0,18);
	mask.oval(silver,v(0,.335,1.089),.092,.183,.023,0,16);
	mask.oval(cyan,v(0,.333,1.107),.067,.141,.031,0,12,arc);
	mask.oval(pale,v(0,.318,1.134),.021,.076,.008,0,10,arc);
	mask.mount();
	const jaw=joint(head,"Lower beak",v(0,-.435,.786));
	const lower=sculpt(jaw);
	lower.tube(ink,[v(0,.007,0),v(0,-.174,.193),v(0,-.231,.443)],[.241,.192,.029],24,7);
	lower.tube(brass,[v(0,-.103,.004),v(0,-.271,.195),v(0,-.231,.469)],[.16,.141,.019],22,7);
	lower.mount();

	const bar=240/info.bpm;
	const beat=t=>turn*t/bar;
	const lift=t=>sin(beat(t)*.5+.35*sin(beat(t)*.125)+.83);
	for(const s of [-1,1]) {
		const p=(x,y,z)=>v(s*x,y,z);
		// Work in the spread pose, then give each joint its own local origin.
		const shoulder=p(.747,2.92,-.2), wrist=p(2.34,4.04,-.134);
		const arm=joint(body,"Secondaries",shoulder);
		arm.scaling.set(.908,.88,1);
		const inner=sculpt(arm);
		const a=(...xyz)=>p(...xyz).subtract(shoulder);
		inner.tube(navy,[a(.45,2.74,-.09),a(1.17,3.09,-.22),a(1.73,3.34,-.58),a(2.41,4.117,-.12)],
			[.52,.665,.593,.433,.196],30,8,down);
		// Long secondaries curve down, shorter coverts mask their roots.
		for(let i=0;i<13;i++) {
			const q=i/12;
			inner.feather(a(.72+1.62*q,2.77+1.31*q,-.25-.33*sin(PI*q)),
				a(.963+2.82*q,1.29+.36*q+.5*q*q,-1.33+.26*q),
				p(.178+.19*q,.074,-.064),.294+.118*sin(PI*q),i%3?navy:blue,frost,front,true);
		}
		for(let rank=0;rank<3;rank++) for(let i=0;i<=11;i++) {
			const q=i/11, x=.81+q*1.48, y=2.926+.88*q+.411*q*q;
			const depth=.19+.11*rank-.42*sin(PI*q);
			const length=1.24-rank*.32;
			inner.feather(a(x,y+.092*rank,depth-.11),a(x+(.32+.71*q)*length,y-length+.039*sin(16*q),depth-.389*length),
				p(.18,.047,.146),.25, [blue,ink,steel][rank], [frost,blue,silver][rank]);
		}
		for(let i=0;i<13;i++) {
			const q=i/12;
			inner.feather(a(.82+q*1.44,3.03+1.04*q,-.31-.3*sin(q*PI)),
				a(1.37+1.53*q,3.76+.83*q,-.42-.1*q),
				p(.061,.079,.237),.193,i%2?ink:navy,steel);
		}
		for(let i=0;i<10;i++) {
			const q=i/9;
			inner.feather(a(.91+q*1.46,3.054+.94*q,-.49-.46*sin(q*PI)),
				a(1.57+1.56*q,2.05+.97*q,-1.07-.43*sin(q*PI)),p(.137,.066,-.15),.254,navy,frost,v(0,0,-1));
		}
		for(let i=0;i<13;i++) {
			const q=i/12;
			inner.feather(a(.978+.261*q,3.411-.24*q,.014),a(1.287+.831*q,2.26+q*.749,.05+.019*sin(q*6)),
				p(.05,.054,.523-.087*q),.186,i%3?ink:navy,i%2?steel:frost);
		}
		for(let i=0;i<8;i++) {
			const q=i/7;
			inner.feather(a(1.051+.39*q,3.249,.238),a(1.485+.703*q,3.939+.229*q-.041*sin(13*q),-.183),
				p(.048,.121,.217),.162,navy,i%2?frost:silver);
		}
		inner.mount();

		const hand=joint(arm,"Wrist",wrist.subtract(shoulder));
		const outer=sculpt(hand);
		const w=(...xyz)=>p(...xyz).subtract(wrist);
		outer.oval(navy,w(2.419,3.963,-.144),.472,.502,.414,-.531*s,27,down);
		const tips=[
			[3.76,5.69,-.43],[4.32,5.76,-.32],[4.71,5.471,-.158],[4.93,5.048,0],
			[4.98,4.493,.05],[4.947,3.944,.061],[4.85,3.366,.032],[4.682,2.844,-.074],
			[4.52,2.38,-.29],[4.31,2.028,-.51],[4.12,1.787,-.69],[3.814,1.697,-.85],[3.507,1.603,-1.04],
		];
		const pinions=[];
		for(let i=0;i<tips.length;i++) {
			const q=i/(tips.length-1);
			const quill=joint(hand,"Pinion",w(.05+2.26+.155*sin(q*PI),4.22-.644*q,-.232-.251*q));
			pinions.push(quill);
			const blade=sculpt(quill);
			const bladeTip=w(...tips[i]).subtract(quill.position);
			blade.feather(v(0,0,0),bladeTip,p(.047+.39*q,-.31+.5*q,.161-.555*q),
				.24+.076*sin(PI*q),[ink,navy,blue,navy][i%4],i%4===0?silver:frost,front,true);
			blade.mount();
			motions.push((t,surge)=>{
				quill.rotation.x=.108*sin(beat(t)*.5-i*.26-.87)+.067*surge;
				quill.rotation.y=s*(.041*cos(beat(t)*.5-i*.155)+.036*sin(beat(t)+q));
				quill.rotation.z=s*((.056-q*.122)*lift(t)+.016*cos(beat(t)*1.5-q*7));
			});
		}
		for(let rank=0;rank<3;rank++) for(let i=0;i<14;i++) {
			const q=i/13;
			const x=2.19+.138*sin(PI*q), y=4.236-.775*q;
			const end=Vector3.Lerp(p(x,y,-.156),p(...tips[Math.min(i,12)]),.602-rank*.149);
			const z=.024+.107*rank-.343*q;
			outer.feather(w(x,y,z-.096),end.subtract(wrist).add(p(0,.041,z+.298)),p(.13*q,-.183+.26*q,.141),
				.222-.026*rank,[blue,ink,steel][rank],[silver,steel,snow][rank]);
		}
		for(let i=0;i<11;i++) {
			const q=i/10;
			outer.feather(w(2.085+.287*q,3.65+.51*q,-.069),w(2.96+.156*q,4.021+1.234*q,-.047-.33*q),
				p(.184,-.124,.178),.214,i%3?blue:navy,silver);
		}
		for(let i=0;i<6;i++) {
			const q=i/5;
			outer.feather(w(1.913+.38*q,3.761+.275*q,.162),w(2.29+.61*q,4.417+.516*q,.112),
				p(.141,-.023,.076),.132,navy,frost);
		}
		for(let i=0;i<7;i++) {
			const q=i/6;
			outer.feather(w(2.2,4.09-.568*q,-.38),w(3.67,4.815-2.13*q,-.774),
				p(.064,-.193,-.175),.278,blue,steel,v(0,0,-1));
		}
		outer.mount();

		// Three branching paths keep successive strikes distinct. A stroke
		// travels from a flight feather to the water, then briefly restrikes.
		for(let branch=0;branch<3;branch++) {
			const pinion=pinions[7+branch];
			const bolt=joint(pinion,"Forked lightning",w(...tips[7+branch]).subtract(pinion.position));
			const fork=sculpt(bolt);
			const path=[v(0,0,0)];
			for(let k=1;k<=19;k++) {
				const t=k/19;
				path.push(path[0].add(p(.07*sin(t*25)+random()*.39-.46*t,-4.83*t,.578*t+.16*random())));
			}
			fork.tube(pale,path,[.017,.021,.008,.001],6,1,arc);
			for(let k=2;k<=10;k+=3) {
				const lateral=[path[k]];
				for(let j=1;j<6;j++) lateral.push(path[k].add(p((k%2?.147:-.145)*j+.19*random(),-.109*j+.19*random(),.1*j)));
				fork.tube(cyan,lateral,[.014,.001],5,1,arc);
			}
			fork.mount();
			motions.push((t,surge)=>{
				const cycle=t/bar*2+(s===1?.041:0);
				const tick=Math.floor(cycle);
				const flash=cycle-tick;
				const hit=tick%4===0 || (tick%8===3 && surge>.33);
				bolt.setEnabled(hit&&Math.floor(t*24)%3===branch&&(flash<.181||flash>.236&&flash<.316));
			});
		}
		motions.push((t,surge)=>{
			const u=lift(t), phase=beat(t)*.5;
			arm.rotation.z=s*(.174*u-.098+.079*surge+.033*sin(t*3+s));
			arm.rotation.y=s*(.119*cos(phase-.29)-.128*surge);
			arm.rotation.x=.081*sin(phase+.61)+.073*surge;
			hand.rotation.z=s*(.104*sin(phase-.8)-.022+.084*surge);
			hand.rotation.y=s*(.138*cos(phase-.94)-.12*surge);
			hand.rotation.x=.184*cos(phase-.63);
		});

		// Folded thighs, scale plates and a backward hallux opposed to three
		// grasping toes. The claws turn inward individually during a dive.
		const thigh=joint(body,"Thigh",p(.673,1.7,.256));
		const leg=sculpt(thigh);
		leg.tube(ink,[p(-.12,.25,-.17),p(.137,-.242,.324),p(.19,-.662,.495)],[.39,.53,.312],30,7,down);
		for(let row=0;row<3;row++) for(let i=0;i<12;i++) {
			const a=(i+row*.5)*turn/12, dir=p(sin(a),0,cos(a));
			const start=p(.132,-.24*row,.267+.09*row).add(dir.scale(.361-.035*row));
			const end=p(.19,-.59-.234*row,.545).add(dir.scale(.553-.093*row));
			leg.feather(start,end,dir.scale(.141),.169,row===0?navy:steel,row===2?silver:frost,dir);
		}
		leg.tube(brass,[p(.19,-.524,.529),p(.212,-.898,.722),p(.178,-1.137,.922)],[.254,.204,.162],24,6);
		for(let i=0;i<6;i++) {
			const q=i/5;
			leg.oval(i%2?honey:brass,p(.19,-.66-.46*q,.69+.296*q),.234-.051*q,.079,.152,-.114*s,14);
		}
		leg.mount();
		const foot=joint(thigh,"Talons",p(.178,-1.067,.921));
		const toes=sculpt(foot);
		toes.oval(brass,p(0,0,.026),.287,.196,.211,0,24);
		toes.tube(brass,[p(0,0,0),p(.013,.063,-.211),p(.03,-.087,-.373)],[.142,.11,.073],16,6);
		toes.tube(ink,[p(.03,-.087,-.373),p(.042,-.206,-.408),p(.025,-.386,-.294)],[.087,.059,.001],14,6);
		toes.mount();
		for(let i=-1;i<=1;i++) {
			const toe=joint(foot,"Claw",p(.167*i,0,.1));
			const finger=sculpt(toe);
			const reach=.502-.11*i*i;
			const line=[p(0,0,0),p(.093*i,.061,.208),p(.165*i,.018,reach)];
			finger.tube(brass,line,[.119,.117,.084],18,7);
			for(let j=0;j<6;j++) {
				const q=j/5;
				finger.oval(honey,p(.165*i*q,.047+.051*sin(PI*q),q*reach),.112-.032*q,.089-.026*q,.055,-.094*s,14);
			}
			const nail=[line[2],p(.198*i,-.038,reach+.152),p(.186*i,-.251,reach+.212),p(.081*i,-.429,reach+.075)];
			finger.tube(jet,nail,[.107,.098,.068,.001],18,8);
			finger.tube(frost,nail.map((q,j)=>q.add(p(0,[.092,.065,.014,0][j],[0,.069,.067,0][j]))),[.034,.024,.015,.001],10,5);
			finger.mount();
			motions.push((t,surge)=>{
				toe.rotation.x=.077+.101*sin(2.2*t+i+s)-.27*surge;
				toe.rotation.y=s*i*(.103+.059*cos(2.1*t+i)+.111*surge);
			});
		}
		motions.push((t,surge)=>{
			thigh.rotation.x=.109*sin(t*2.144+s)-.178*surge-.14*s;
			thigh.rotation.z=s*(.073*sin(t*2.03+s)+.2*surge);
			foot.rotation.x=.085*cos(t*3+s)+.092*surge;
		});
	}
	function animate(t,surge) {
		const strike=Math.max(0,cos(beat(t)*.25))**12;
		const charge=.13+.21*cos(beat(t)*.5)+.38*strike+.51*surge;
		const turnHead=.16*sin(t*.874)+.104*Math.tanh(3.4*sin(t*1.48));
		body.position.y=.153-.135*lift(t)+.067*sin(t*3.51)+.14*surge;
		body.position.z=.125*cos(t*1.04)+.338*surge;
		body.rotation.x=.017*cos(t*1.52)+.074*surge;
		body.rotation.z=.019*sin(t*1.5);
		tail.rotation.x=.098*sin(t*2.14-.628)-.05*surge;
		tail.rotation.y=.121*cos(t*1.47);
		head.rotation.y=turnHead*(1-.64*surge);
		head.rotation.x=.157+.057*sin(t*2.68)-.085*surge;
		head.rotation.z=.07*cos(t*1.54)+.098*sin(t*.61);
		jaw.rotation.x=.036*(1+sin(t*5.28))+.41*strike+.39*surge;
		iris.setFloat("charge",charge);
		arc.emissiveColor.set(.62+.36*charge,1.19+.57*charge,1.62+.85*charge);
		for(const move of motions) move(t,surge);
	}
	animate(0,0);
	const triangles=root.getChildMeshes().reduce((sum,m)=>sum+m.getTotalIndices()/3,0);
	return {root,triangles,animate};
}
