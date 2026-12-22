// The three elephants on the storm cloud
export const info = { name: "Erawan of the Monsoon", track: "March of the Thunder Kings", bpm: 164, color: "#61edff" };

const { PI, sin, cos, exp, abs, pow, floor } = Math;
const tau = 2 * PI;
const sides = [-1, 1];
const white = [.83, .805, .79], blush = [.8, .405, .297], ash = [.33, .255, .25];
const gold = [1, .545, .135], light = [1, .76, .29], bronze = [.42, .141, .032];
const ivory = [.99, .85, .565], pearl = [.98, .926, .806];
const black = [.018, .009, .022], blue = [.009, .06, .115], red = [.455, .014, .017];
const aqua = [.015, .84, 1], ruby = [1, .018, .087];
const blend = (a, b, t) => a.map((val, i) => val + (b[i] - val) * t);

// The iris sits under the cut surface. Parallax moves the radial fibres with
// the viewing ray, while the reflection breaks at the edge of each facet.
function crystal(scene) {
	const vertexSource = `
	precision highp float;
	attribute vec3 position, normal;
	attribute vec4 color;
	attribute vec2 uv;
	uniform mat4 world, worldViewProjection;
	uniform vec3 cameraPosition;
	varying vec3 view, face, tint;
	varying vec2 stone;
	varying float eye;
	void main(){
	 gl_Position = worldViewProjection * vec4(position,1.);
	 view = cameraPosition - (world * vec4(position,1.)).xyz;
	 face = mat3(world)*normal;
	 tint = color.rgb;
	 eye = color.a;
	 stone = uv;
	}`;
	const fragmentSource = `
	precision highp float;
	varying vec3 view, face, tint;
	varying vec2 stone;
	varying float eye;
	uniform float pulse;
	void main(){
	 vec3 N = normalize(face), V = normalize(view), R = reflect(-V,N);
	 float rim = pow(1.-clamp(dot(N,V),0.,1.),2.8);
	 vec2 p = stone + .125*refract(-V,N,.61).xy;
	 float a = atan(p.y,p.x+1e-6), d = length(p);
	 float sparkle = pow(max(0.,cos(12.*a+R.y*9.-d*4.)),6.);
	 vec3 c = tint*(.14+.66*max(0.,R.y)+sparkle*.41+.36*rim)*pulse;
	 if(eye>.5){
	  float fibres = .47 + .2*sin(115.*a+d*9.) + .16*cos(81.*a-6.*d) + .17*sin(47.*a);
	  float pupil = length(p*vec2(1.25,.88));
	  float fire = (fibres+.65)*exp(-9.*abs(pupil-.37));
	  c += pulse*(vec3(.045,.49,1.)*(fibres+.26*sparkle)+vec3(.62,1.85,1.7)*fire);
	  c += vec3(1.,.48,.06)*smoothstep(.75,.85,d);
	  c *= .08+.92*(1.-smoothstep(.79,.99,d));
	  c = mix(vec3(.003,.006,.021),c,smoothstep(.302,.345,pupil));
	 }
	 c += vec3(.67,1.,1.)*(.19*rim + 2.7*pow(max(0.,dot(R,normalize(vec3(-.31,.68,.72)))),52.));
	 c += vec3(1.,.86,.62)*pow(max(0.,dot(R,normalize(vec3(.74,.02,.67)))),70.);
	 gl_FragColor=vec4(c,1.);
	}`;
	return new BABYLON.ShaderMaterial("Sapphire and spinel", scene, {vertexSource, fragmentSource}, {
		attributes: ["position", "normal", "uv", "color"],
		uniforms: ["world", "worldViewProjection", "cameraPosition", "pulse"]
	});
}

export async function buildGuardian(scene) {
	const {Vector3: V, VertexData, VertexBuffer, Mesh, TransformNode, PBRMaterial} = BABYLON;
	const v = (x=0, y=0, z=0) => new V(x,y,z);
	const joint = (parent, name, position=v()) => {
		const node = new TransformNode(name, scene);
		node.parent = parent;
		node.position.copyFrom(position);
		return node;
	};
	const root = joint(null, info.name);
	root.setEnabled(false);
	const body = joint(root, "Shoulders");
	body.scaling.x = .952;
	body.position.z = -.046;
	const movement = [];
	const materials = [new PBRMaterial("Hide", scene), new PBRMaterial("Gilt", scene), crystal(scene), new PBRMaterial("Ivory",scene)];
	materials[3].metallic=.09;
	materials[3].roughness=.37;
	materials[0].roughness = .64;
	materials[0].metallic = .02;
	materials[0].emissiveColor.set(.032,.028,.033);
	materials[1].roughness = .255;
	materials[1].metallic = .53;
	materials[1].emissiveColor.set(.046,.018,.003);
	// The folds are geometry. Smaller cracks and spots on the hide come
	// from a tileable pattern in its own local coordinates.
	const hide = new Uint8Array(256*256*4);
	for(let y=0; y<256; y++) for(let x=0; x<256; x++){
		const u=x*tau/256, w=y*tau/256;
		const wrinkle=pow(.5+.5*sin(w*26+1.4*sin(6*u+w)+.6*cos(16*u-3*w)),6);
		const cross=pow(.5+.5*sin(u*18+.9*sin(5*w-u)+.8*cos(19*w+u)),9);
		const spot=sin(9*u+7*w)+cos(16*w-13*u)+sin(28*u+5*w);
		const grain=sin(1378.3*sin(1234*x+654*y));
		const value=238+grain*11-17*wrinkle-9*cross;
		const k=(x+256*y)*4;
		hide[k]=value;
		hide[k+1]=value-Math.max(0,spot-1.96)*27;
		hide[k+2]=value-Math.max(0,spot-1.88)*29;
		hide[k+3]=255;
	}
	const texture=BABYLON.RawTexture.CreateRGBATexture(hide,256,256,scene,true);
	texture.wrapU=texture.wrapV=BABYLON.Texture.WRAP_ADDRESSMODE;
	texture.anisotropicFilteringLevel=8;
	materials[0].albedoTexture=texture;
	const metal = [gold, light, bronze];
	function batch(parent) {
		const parts = materials.map(() => {
			const d = new VertexData();
			d.positions=[]; d.indices=[]; d.colors=[]; d.uvs=[]; d.normals=[];
			return d;
		});
		function grid(color, rows, edges, sample, reverse=false) {
			const d=parts[metal.includes(color) ? 1 : (color===ivory || color===pearl ? 3 : 0)];
			for(let i=0; i<=rows; i++){
				const first=d.positions.length/3;
				for(let k=0; k<edges; k++){
					const [p, shade=1, tint=color]=sample(i/rows, tau*k/edges, i, k);
					const n=.031*sin(36*p.x+45*p.y+19*p.z)*sin(28*p.z-12*p.y);
					d.positions.push(p.x,p.y,p.z);
					d.uvs.push(p.x+.54*p.z,p.y-.36*p.z);
					d.colors.push(tint[0]*(shade+n),tint[1]*(shade+n),tint[2]*(shade+n),1);
					if(i){
						const a=first+k, b=first+(k+1)%edges;
						if(reverse) d.indices.push(a-edges,b-edges,a,b-edges,b,a);
						else d.indices.push(a-edges,a,b-edges,b-edges,a,b);
					}
				}
			}
		}
		function oval(color, center, x, y, z, tilt=0, edges=16) {
			grid(color,Math.ceil(edges*.56),edges,(t,a)=>{
				const u=x*sin(a)*sin(PI*t), h=-y*cos(PI*t);
				return [center.add(v(u*cos(tilt)-h*sin(tilt),u*sin(tilt)+h*cos(tilt),z*cos(a)*sin(PI*t))),.65+.39*t];
			});
		}
		function line(color, control, radius, edges=9, steps=3, flutes=0) {
			const points=BABYLON.Curve3.CreateCatmullRomSpline(control,steps).getPoints();
			let u, w, r;
			grid(color,points.length-1,edges,(t,a,i,k)=>{
				if(k===0){
					const axis=points[Math.min(i+1,points.length-1)].subtract(points[Math.max(i-1,0)]).normalize();
					w=V.Cross(axis,u || (abs(axis.y)>.9 ? V.Right() : V.Up())).normalize();
					u=V.Cross(w,axis);
					if(typeof radius === "number") r=radius;
					else{
						const f=t*(radius.length-1), j=Math.min(floor(f),radius.length-2);
						r=radius[j]+(radius[j+1]-radius[j])*(f-j);
					}
				}
				const size=r*(1+flutes*cos(a*7));
				return [points[i].add(u.scale(size*cos(a))).add(w.scale(size*sin(a))),.88+.12*cos(a)];
			});
		}
		function stone(color, c, x, y, z, tilt=0, eye=false, edges=10) {
			const d=parts[2];
			function facet(A,B,C) {
				const normal=V.Cross(B[0].subtract(A[0]),C[0].subtract(A[0])).normalize();
				if(V.Dot(A[0].subtract(c),normal)<0) normal.scaleInPlace(-1);
				const amount=.87+.38*sin(131*normal.y+58*normal.x);
				const n=d.positions.length/3;
				for(const [p,u,w] of [A,B,C]){
					d.positions.push(p.x,p.y,p.z);
					d.normals.push(normal.x,normal.y,normal.z);
					d.uvs.push(u,w);
					d.colors.push(color[0]*amount,color[1]*amount,color[2]*amount,eye?1:0);
				}
				d.indices.push(n,n+1,n+2);
			}
			let last;
			const rings=eye ? [[0,-1],[1,-.14],[.98,.25],[.84,.58],[.65,.79],[.36,.95],[0,1]] :
				[[0,-1],[1,0],[.68,.71],[0,1]];
			rings.forEach(([r,h],i)=>{
				const ring=Array.from({length:edges},(_,k)=>{
					const a=(k+i*.5)*tau/edges, u=cos(a)*r, w=sin(a)*r;
					return [c.add(v(x*u*cos(tilt)-y*w*sin(tilt),y*w*cos(tilt)+x*u*sin(tilt),h*z)),u,w];
				});
				if(last) for(let k=0;k<edges;k++){
					const j=(k+1)%edges;
					if(i>1) facet(last[k],ring[k],last[j]);
					if(r) facet(last[j],ring[k],ring[j]);
				}
				last=ring;
			});
		}
		function finish(dynamic=false) {
			let first;
			parts.forEach((d,i)=>{
				if(!d.indices.length) return;
				if(!d.normals.length) VertexData.ComputeNormals(d.positions,d.indices,d.normals);
				const mesh=new Mesh(parent.name+" "+materials[i].name,scene);
				mesh.parent=parent;
				mesh.material=materials[i];
				mesh.isPickable=false;
				d.applyToMesh(mesh,dynamic);
				first ??= mesh;
			});
			return first;
		}
		return {grid,oval,line,stone,finish};
	}

	function crown({grid, line, oval, stone}, main) {
		// Stacked fluted mouldings of the spire
		const profile=[
			[.76,1.27,bronze],[.81,1.29,gold],[.89,1.24,red],[1.1,1.16,red],[1.14,1.17,light],
			[1.2,1.11,gold],[1.23,1.05,bronze],[1.31,1.02,blue],[1.57,.85,blue],
			[1.61,.91,light],[1.69,.84,gold],[1.73,.7,bronze],[1.92,.59,gold],
			[1.98,.67,light],[2.04,.55,gold],[2.09,.42,red],[2.14,.49,light],[2.2,.36,gold],
			[2.26,.31,bronze],[2.3,.37,gold],[2.38,.25,light],[2.46,.19,red],
			[2.52,.25,light],[2.59,.15,gold],[2.69,.12,gold],[2.81,.066,light],[3,.003,gold]
		];
		const h = y=>main ? y : .82+(y-.82)*.88;
		grid(gold,profile.length-1,96,(t,a,i)=>{
			const [y,r,c]=profile[i];
			const f=r*(1+.036*cos(24*a));
			return [v(f*sin(a),h(y),.92*f*cos(a)),.865+.135*cos(a*24),c];
		});
		for(let i=0; i<24; i++){
			const a=tau*i/24;
			const p=(r,y)=>v(r*sin(a),h(y),.92*r*cos(a));
			oval(light,p(1.24,.976),.066,.09,.067,0,8);
			line(gold,[p(1.094,1.19),p(1.07,1.38),p(.915,1.63),p(.826,1.86)],[.087,.118,.078,.001],8,3);
			if(!(i%2)) oval(light,p(.657,1.94),.058,.065,.055,0,8);
		}
		// A low ceremonial brow band with a central pendant
		for(const s of sides) {
			const p=(x,y,z)=>v(s*x,y,z);
			for(const [c,dy,size] of [[bronze,.04,.154],[red,.045,.119],[gold,-.054,.055],[light,.14,.042]]) {
				line(c,[p(0,.57+dy,1.166),p(.41,.67+dy,1.11),p(.91,.79+dy,.835),p(1.19,.85+dy,.35),p(1.22,.83+dy,-.16)],size,12,5);
			}
			for(let k=0;k<6;k++) {
				const a=.264+k*.19;
				oval(light,p(1.37*sin(a),.605+.24*a,1.394*cos(a)),.042,.049,.043,0,9);
				line(gold,[p(1.326*sin(a),.68+.25*a,1.296*cos(a)),p(1.34*sin(a+.07),1.024+.168*a,1.235*cos(a+.07)),p(1.27*sin(a+.135),1.31+.1*a,1.13*cos(a+.135))],[.087,.095,.001],9,4);
			}
			for(let k=0;k<2;k++) {
				const arc=[p(.21,.511+.116*k,1.375),p(.51,.575+.12*k,1.311),p(.872,.633+.126*k,1.126),p(1.11,.713+.126*k,.86),p(1.217,.845+.126*k,.528)];
				line(k?blue:light,arc,k ? .065 : .027,9,5);
			}
			for(let j=0;j<8;j++){
				const a=.285+.103*j;
				oval(light,p(1.378*sin(a),.659+.255*a,1.462*cos(a)),.026,.04,.035,0,8);
			}
			for(let k=0;k<3;k++) {
				const x=1.085-k*.172, y=.485+k*.147, z=.53+k*.19;
				const arc=[p(x,y,z),p(x+.22,y+.26,z-.027),p(x+.37,y+.54,z-.15),p(x+.46,y+.8,z-.22),p(x+.46,y+1.07,z-.32)];
				line(gold,arc,[.115,.175,.096,.052,.001],16,5,.11);
				line(light,arc.map((q,i)=>q.add(v(0,0,[.11,.158,.095,.052,0][i]))),[.025,.034,.019,.006,.001],7,3);
			}
			line(light,[p(.025,.113,1.269),p(.294,.513,1.34),p(.306,.837,1.208),p(.116,1.18,1.089),p(0,1.55,.953)],[.028,.044,.053,.036,.003],10,5);
			stone(ruby,p(.519,.749,1.334),.086,.155,.119,-s*.31);
		}
		oval(blue,v(0,.689,1.16),.31,.536,.134,0,28);
		oval(gold,v(0,.703,1.243),.237,.4,.126,0,24);
		stone(aqua,v(0,.698,1.322),.187,.34,.164,0,false,12);
		stone(ruby,v(0,.202,1.302),.074,.122,.081);
		stone(aqua,v(0,h(2.72),0),.092,.156,.09);
	}
	function ear(head, side, main) {
		const node=joint(head,"Ear",v(side*.98,.1,.04));
		const {grid,line,stone,oval,finish}=batch(node);
		const p=(x,y,z)=>v(side*x,y,z);
		const rim=[
			p(-.21,.33,.03),p(.02,.92,.06),p(.62,1.35,.1),p(1.19,1.49,.04),
			p(1.69,1.42,-.08),p(2.01,1.14,-.26),p(2.03,.71,-.32),p(1.95,.48,-.23),
			p(1.88,.04,-.15),p(1.65,-.39,-.27),p(1.55,-.67,-.29),p(1.27,-.86,-.14),
			p(.98,-1.19,.15),p(.65,-1.27,.34),p(.36,-1.14,.31),p(.27,-.82,.24),p(-.035,-.46,.08)
		];
		const outline=BABYLON.Curve3.CreateCatmullRomSpline(rim,6,true).getPoints().slice(0,-1);
		const centre=p(.245,.23,-.019);
		for(const face of sides) {
			grid(white,23,outline.length,(t,a,i,k)=>{
				const q=V.Lerp(centre,outline[k],t);
				q.z += face*.123*Math.sqrt(1-t*t)+t*(.064*sin(7*a+t*4)+.024*sin(15*a-4*t));
				const wrinkle=cos(22*a+sin(t*8+a)+2*t)*sin(PI*t);
				q.z+=.022*wrinkle;
				const pink=face>0 ? .59*sin(PI*t)+.16 : .05;
				return [q,.72+.27*t+.077*wrinkle,blend(white,blush,pink)];
			},face*side<0);
		}
		const edge=outline.map((q,i)=>{
			const a=tau*i/outline.length;
			return q.add(v(0,0,.064*sin(7*a+4)+.024*sin(15*a-4)));
		});
		line(white,edge.slice(0,50),[.045,.131,.131,.08,.022],11,1);
		line(gold,edge.slice(5,81),[.038,.04,.036,.016],8,1);
		const hook=edge[74];
		oval(gold,hook,.145,.14,.056,0,14);
		stone(aqua,hook.add(v(0,0,.055)),.1,.1,.076);
		const chain=joint(node,"Pearl drop",hook);
		const drop=batch(chain);
		for(let j=1;j<5;j++) drop.oval(j%2 ? light : pearl,v(0,-j*.066,0),.041,.044,.04,0,9);
		drop.oval(gold,v(0,-.406,0),.115,.167,.078);
		drop.stone(ruby,v(0,-.409,.059),.084,.135,.087);
		drop.finish();
		finish();
		node.scaling.set(main ? .65 : 1.045,main ? .94 : 1,1);
		movement.push((t,surge)=>{
			const phase=t*1.96+side*.21+(main?0:1.15);
			node.rotation.y=side*((main ? .37 : -.03)+.23*sin(phase)+.11*cos(3.1*t)-.38*surge);
			node.rotation.z=side*(-.05+.065*cos(phase)+.12*surge);
			chain.rotation.z=side*(.18*cos(phase-.46)+.17*sin(t*4.87));
			chain.rotation.x=.32*sin(phase-.46);
		});
	}

	function face({grid,line,oval,stone}, main) {
		// A broad forehead narrowing into the paired tusk sockets
		const profile=[
			[-1.35,.012,.026,.21],[-1.26,.42,.445,.19],[-1.04,.74,.697,.155],[-.73,.986,.86,.108],
			[-.46,1.117,.984,.049],[-.18,1.198,1.006,.024],[.036,1.207,1.012,.014],[.37,1.242,1.097,.01],
			[.672,1.224,1.155,-.064],[.98,1.153,1.074,-.132],[1.22,.917,.916,-.113],[1.36,.565,.67,-.08],[1.51,.021,.024,-.09]
		];
		grid(white,84,112,(t,a)=>{
			const f=t*(profile.length-1), j=Math.min(floor(f),profile.length-2);
			const [y,width,depth,dz]=blend(profile[j],profile[j+1],f-j);
			let x=width*sin(a), z=depth*cos(a)+dz;
			const front=Math.max(0,cos(a));
			const hollow=exp(-25*((abs(x)-.795)**2+(y+.006)**2));
			const cheek=exp(-7*((abs(x)-.8)**2+(y+.39)**2));
			const bridge=exp(-4*x*x-1.8*(y+.3)**2);
			const wrinkle=sin(79*y+12*cos(a*3)+2*sin(13*a))*.009;
			z+=front*(.21*bridge-.105*hollow+.155*cheek+wrinkle);
			return [v(x,y,z),.842+.09*y-.45*hollow+.06*front+3*wrinkle,blend(white,blush,.29*cheek*front)];
		});
		oval(ash,v(0,-.995,.605),.593,.336,.412,0,34);
		oval(black,v(0,-1,.868),.46,.239,.219,0,26);
		oval(blush,v(0,-1.148,.948),.326,.112,.158,0,24);
		for(const s of sides){
			const p=(x,y,z)=>v(s*x,y,z);
			oval(white,p(.561,-.618,.846),.37,.523,.439,s*.237,34);
			oval(ash,p(.786,.015,.813),.304,.208,.113,s*.202,32);
			oval(black,p(.762,.013,.909),.259,.171,.115,s*.201,26);
			stone(aqua,p(.752,.012,.965),.212,.16,.125,s*.175,true,23);
			oval(pearl,p(.69,.088,1.077),.023,.023,.016,0,9);
			line(black,[p(.485,.019,1.031),p(.675,.16,1.017),p(.88,.209,.957),p(1.029,.137,.832),p(1.171,.212,.552)],[.006,.043,.059,.057,.003],10,5);
			line(white,[p(.434,.041,1.013),p(.619,.214,1),p(.871,.305,.894),p(1.093,.242,.663),p(1.18,.096,.427)],[.047,.117,.139,.107,.011],16,6);
			line(gold,[p(.392,.092,1.112),p(.62,.285,1.075),p(.856,.38,.973),p(1.064,.405,.774),p(1.337,.701,.633)],[.013,.058,.074,.048,.001],10,6);
			for(let j=0;j<3;j++) {
				const h=-.091-j*.072;
				line(j===0 ? blush : white,[p(.493,h,1.017),p(.764,h-.068,.96),p(.997,h+.035,.816),p(1.096,h+.176,.529)],[.005,.037-j*.005,.039-j*.005,.001],10,5);
			}
			// Ivory with a chased metal cuff around the root
			const arc=[p(.524,-.542,.865),p(.65,-.953,1.304),p(.948,-1.217,1.85),p(1.324,-1.215,2.292),p(1.669,-.942,2.573),p(1.872,-.52,2.696),p(1.908,-.139,2.77)];
			if(!main) for(const q of arc) {
				q.x*=.82;
				q.z=.8+(q.z-.8)*.84;
				q.y+=.26*(q.z-1.25);
			}
			line(ivory,arc,[.273,.244,.208,.164,.111,.066,.002],32,9);
			const path=BABYLON.Curve3.CreateCatmullRomSpline(arc,32).getPoints();
			const sections=[[13,.221,gold],[14,.318,gold],[17,.318,light],[18,.29,gold],[19,.29,blue],[23,.284,blue],
				[24,.303,light],[25,.303,gold],[26,.251,blue],[32,.25,blue],[33,.27,light],[36,.266,gold],[37,.213,bronze],
				[43,.19,bronze],[44,.237,gold],[45,.236,light],[46,.182,bronze]];
			grid(gold,sections.length-1,36,(u,a,i)=>{
				const [k,r,c]=sections[i];
				const axis=path[k+1].subtract(path[k-1]).normalize();
				const tangent=V.Cross(axis,V.Up()).normalize(), up=V.Cross(tangent,axis);
				return [path[k].add(up.scale(r*cos(a))).add(tangent.scale(r*sin(a))),.92+.08*cos(12*a),c];
			});

		}
	}

	// Transport a circular cross section along the moving trunk. The last
	// section gives the orientation of the nose and its two nostrils.
	function trunk(head, side) {
		const rows=150, n=32;
		const tube=batch(head);
		const section=new Float32Array(2*(rows+1)*n);
		const strength=u=>.197+.26*(1-u)**2+.045*exp(-((1-u)**2)*765);
		tube.grid(white,rows,n,(u,a,i,j)=>{
			const fold=sin(47*PI*u+.36*cos(2*a)+.38*sin(35*u));
			const tint=blend(white,blush,.11+.67*u**6);
			const size=strength(u)+fold*.011;
			section[2*(i*n+j)]=size*cos(a);
			section[2*(i*n+j)+1]=size*sin(a);
			return [v(.6*sin(a),-u*3,.4*cos(a)),.85+.091*fold-.078*cos(2*a),tint];
		});
		const mesh=tube.finish(true);
		const positions=mesh.getVerticesData(VertexBuffer.PositionKind);
		const normals=mesh.getVerticesData(VertexBuffer.NormalKind);

		const nose=joint(head,"Trunk tip");
		const tip=batch(nose);
		tip.oval(blush,v(),.237,.203,.084,0,24);
		for(const s of sides){
			tip.oval(ash,v(.098*s,0,.07),.089,.132,.039,-s*.19,18);
			tip.oval(black,v(.098*s,0,.09),.07,.105,.034,-s*.19,18);
		}
		tip.finish();
		movement.push((t,surge)=>{
			const wave=sin(t*1.55+side), lift=.51+.38*sin(1.71*t+side*1.3)+.52*surge;
			const reach=.41*sin(1.33*t-.88);
			const path=[v(0,.41,.753),v(0,-.177,1.068),v(.052*wave,-.79,1.342)];
			if(side) path.push(
				v(.046*side,-1.46,1.436),v(side*.207,-2.051+.2*lift,1.753),
				v(side*.723,-2.28+.55*lift,1.94),v(side*(1.424+.15*wave),-2.174+.642*lift,2.03),
				v(side*(1.89-.08*lift),-1.844+.71*lift,2.142+.21*wave)
			);
			else path.push(
				v(.166*wave,-1.486,1.487),v(reach*.9,-2.168+.06*lift,1.696),
				v(reach-.119,-2.689+.33*lift,2.053),v(reach-.416,-2.835+.58*lift,2.465),
				v(reach-.663,-2.671+.695*lift,2.708)
			);
			const points=BABYLON.Curve3.CreateCatmullRomSpline(path,22).getPoints();
			let across=V.Right(), up, axis, center;
			for(let i=0;i<=rows;i++) {
				const u=i/rows;
				const f=u*(points.length-1), k=Math.min(floor(f),points.length-2);
				center=V.Lerp(points[k],points[k+1],f-k);
				axis=points[Math.min(k+2,points.length-1)].subtract(points[Math.max(k-1,0)]).normalize();
				up=V.Cross(axis,across).normalize();
				across=V.Cross(up,axis);
				for(let j=0;j<n;j++) {
					const x=section[2*(i*n+j)], y=section[2*(i*n+j)+1];
					const index=(i*n+j)*3;
					positions[index]=center.x+x*across.x+y*up.x;
					positions[index+1]=center.y+x*across.y+y*up.y;
					positions[index+2]=center.z+x*across.z+y*up.z;
				}
			}
			nose.position.copyFrom(center);
			nose.rotationQuaternion=BABYLON.Quaternion.RotationQuaternionFromAxis(across,up,axis);
			// Centred differences on this regular grid give the smooth
			// normals without walking over every triangle each frame.
			for(let i=0; i<=rows; i++) for(let j=0; j<n; j++){
				const k=(i*n+j)*3;
				const next=k+(j===n-1 ? 1-n : 1)*3, prev=k-(j===0 ? 1-n : 1)*3;
				const down=i<rows ? k+3*n : k, above=i ? k-3*n : k;
				const a=positions[next]-positions[prev], b=positions[next+1]-positions[prev+1], c=positions[next+2]-positions[prev+2];
				const d=positions[down]-positions[above], e=positions[down+1]-positions[above+1], f=positions[down+2]-positions[above+2];
				const x=b*f-c*e, y=c*d-a*f, z=a*e-b*d;
				const scale=1/Math.sqrt(x*x+y*y+z*z+1e-22);
				normals[k]=scale*x;
				normals[k+1]=scale*y;
				normals[k+2]=scale*z;
			}
			mesh.updateVerticesData(VertexBuffer.PositionKind,positions,true);
			mesh.updateVerticesData(VertexBuffer.NormalKind,normals);
		});
	}
	const chest=batch(body);
	chest.oval(ash,v(0,.92,-.995),1.997,1.93,1.934,0,52);
	chest.oval(blue,v(0,1.11,-1.124),2.069,1.98,1.94,0,50);
	for(const s of sides){
		const p=(x,y,z)=>v(s*x,y,z);
		chest.oval(white,p(1.56,1.632,-.717),1.222,1.566,1.11,-s*.481,44);
		const leg=joint(body,"Foreleg",p(1.116,1.54,-.15));
		const foot=batch(leg);
		foot.line(white,[v(),p(.075,-.45,.45),p(.14,-1.12,.73),p(.19,-1.81,.832),p(.18,-2.135,.92)],[.768,.687,.574,.637,.562],44,11);
		foot.oval(white,p(.18,-2.075,.91),.581,.194,.573,0,30);
		for(let i=-2;i<=2;i++){
			const a=i*.506;
			foot.oval(ivory,p(.18+.51*sin(a),-2.058,.926+.537*cos(a)),.146,.187,.127,0,18);
		}
		for(const [y,r,c] of [[-1.107,.612,bronze],[-1.187,.647,gold],[-1.284,.652,red],[-1.411,.674,gold]]){
			foot.line(c,[p(.14,y+.055,.764),p(.152,y,.775),p(.161,y-.055,.789)],[r-.019,r,r-.019],36,2,.015);
		}
		for(let j=-3;j<=3;j++){
			const a=j*.45;
			foot.stone(j%2?ruby:aqua,v(s*.155+.663*sin(a),-1.273,.775+.663*cos(a)),.078,.103,.066);
		}
		foot.finish();
		movement.push((t,surge)=>{
			const step=pow(Math.max(0,sin(1.16*t+s*PI/2)),3);
			leg.rotation.x=-.079-.265*step-.18*surge;
			leg.position.y=1.537+.174*step;
		});
		for(let j=0;j<3;j++){
			const y=.368*j;
			const strand=[p(0,.237+y,.943),p(.674,.451+y,.86),p(1.204,.979+y,.708),p(1.542,1.48+y,.513)];
			chest.line(gold,strand,.044,12,5);
			for(const q of BABYLON.Curve3.CreateCatmullRomSpline(strand,5).getPoints().slice(1)){
				chest.oval(j===1?pearl:light,q,.066,.067,.066,0,9);
			}
		}
	}
	chest.oval(gold,v(0,.537,.954),.491,.583,.104,0,24);
	chest.oval(red,v(0,.543,1.018),.401,.489,.082,0,24);
	chest.stone(aqua,v(0,.549,1.076),.275,.385,.145);
	chest.finish();
	for(const side of [0,-1,1]){
		const main=!side;
		const head=joint(body,"Crowned head",main ? v(0,3.222,.169) : v(2.392*side,2.433,-.445));
		if(!main) head.scaling.setAll(.85);
		const sculpt=batch(head);
		face(sculpt,main);
		crown(sculpt,main);
		sculpt.finish();
		for(const s of main ? sides : [side]) ear(head,s,main);
		trunk(head,side);
		movement.push((t,surge)=>{
			const a=1.508*t+side*1.071, b=.879*t+side*1.813;
			head.position.y=(main ? 3.222 : 2.433)+.057*sin(a)+.086*surge;
			head.rotation.x=.031+.043*cos(a)-.084*surge;
			head.rotation.y=side*(.442+.113*surge)+.085*sin(b);
			head.rotation.z=-side*.071+.044*cos(b)+.022*cos(a);
		});
		if(globalThis.scheduler?.yield) await globalThis.scheduler.yield();
		else await new Promise(resolve=>setTimeout(resolve,0));
		if(scene.isDisposed) return null;
	}
	function animate(t,surge=0) {
		body.rotation.y=.042*sin(t*.632);
		body.position.y=.043*cos(t*1.905);
		for(const move of movement) move(t,surge);
		materials[2].setFloat("pulse",.975+.121*sin(t*3.71)+surge*.514);
	}
	animate(0,0);
	const triangles=root.getChildMeshes().reduce((n,m)=>n+m.getTotalIndices()/3,0);
	return {root,triangles,animate};
}
