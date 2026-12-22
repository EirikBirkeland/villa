// The dancer wakes inside the flower. Each moving piece has its own pivot,
// with all of its stone, gold wire and cut gems drawn together.
export const info = { name: "Dancer of the Dawn Lotus", track: "One Night to Bloom", bpm: 164, color: "#64f0c4" };

const { PI, sin, cos, abs, pow, sqrt } = Math;
const tau = PI * 2;
const sides = [-1, 1];
const jade = [0.042, 0.47, 0.345, 0];
const mint = [0.13, 0.67, 0.48, 0];
const teal = [0.008, 0.097, 0.117, 0];
const ink = [0.004, 0.011, 0.028, 0];
const rose = [0.47, 0.036, 0.094, 0];
const gilt = [1, 0.5, 0.092, 1];
const copper = [0.46, 0.154, 0.038, 1];
const light = [1.15, 0.61, 0.15, 2];
const fire = [1.1, 0.12, 0.035, 3];
const sea = [0.033, 0.93, 0.78, 3];
const iris = [1, 0.7, 0.04, 4];

// Clouded jade, chased gold and the sunburst inclusions behind the front
// facets. The pupil is on a second optical plane under the crystal.
function stone(scene) {
	const vertexSource = `
		precision highp float;
		attribute vec3 position, normal;
		attribute vec4 color;
		attribute vec2 uv, uv2;
		uniform mat4 worldViewProjection, world;
		varying vec3 n, p, pos, gem;
		varying vec4 c;
		varying float kind;
		void main() {
			gl_Position = worldViewProjection*vec4(position,1.);
			n = mat3(world)*normal;
			pos = (world*vec4(position,1.)).xyz;
			p = position;
			c = color;
			kind = uv2.y;
			gem = vec3(uv,uv2.x);
		}`;
	const fragmentSource = `
		precision highp float;
		uniform vec3 cameraPosition;
		uniform float pulse;
		varying vec3 n, p, pos, gem;
		varying vec4 c;
		varying float kind;
		void main() {
			vec3 V = normalize(cameraPosition-pos), N = normalize(n);
			N *= sign(dot(N,V));
			vec3 R = reflect(-V,N);
			float rim = pow(1.-max(0.,dot(N,V)),3.);
			float key = max(0.,dot(N,normalize(vec3(.42,.78,.58))));
			float fill = max(0.,dot(N,normalize(vec3(-.81,.32,.4))));
			float glint = pow(max(0.,dot(R,normalize(vec3(.54,.75,.38)))),78.);
			float edge = pow(max(0.,dot(R,normalize(vec3(-.67,.28,-.56)))),38.);
			vec3 a = c.rgb;
			vec3 outc;
			if (kind < 1.5) {
				float swirls = sin(dot(p,vec3(8.,13.,3.)) + 3.*sin(dot(p,vec3(4.,-6.,9.))));
				float vein = sin(dot(p,vec3(17.,-29.,11.)) + 2.8*swirls + .3*sin(67.*p.y));
				float grain = .025*sin(dot(p,vec3(140.,95.,68.))+vein*8.);
				a *= 1.+grain+.064*swirls+.044*vein;
				if (kind < .5) {
					outc = a*(.365+.53*key+.24*fill+.078*N.y+.086*pow(abs(vein),9.));
					outc += vec3(.53,.9,.91)*(.25*rim+.28*glint+.24*edge+.044*pow(max(0.,R.y),6.));
					outc += a*c.a*pulse;
				} else {
					float band = smoothstep(-.04,.04,R.y)*(.46+.23*R.y)+.33*pow(max(0.,-R.y),8.);
					outc = a*(.19+.47*key+.17*fill+.32*rim+band);
					outc += vec3(1.,.82,.47)*(glint*2.3+edge*1.8+.46*pow(max(0.,R.y),14.));
				}
			} else if (kind < 2.5) {
				outc = a*(.65+.5*pulse+.46*key);
			} else {
				vec3 ray = refract(-V,N,.61);
				vec2 q = gem.xy+ray.xy*.3*gem.z;
				float angle = atan(q.y,q.x+.000001), r = length(q);
				float shimmer = .5+.5*sin(dot(N,vec3(13.,21.,17.)));
				float shard = pow(abs(cos(9.*angle+ray.z*3.)),6.);
				outc = a*(.088+.41*shimmer+.56*shard+.37*(1.-r))*pulse;
				if (kind>3.5) {
					q = gem.xy+.1*ray.xy;
					float d = length(q*vec2(1.52,1.));
					float spokes = .53+.24*sin(angle*104.+7.*r)+.2*cos(angle*57.-14.*r);
					float pupil = abs(q.x)*4.6+q.y*q.y*1.78;
					outc = mix(outc,vec3(1.,.5,.026)*pulse*(.36+.73*spokes+shard),1.-smoothstep(.66,1.15,d));
					outc += vec3(1.1,.98,.36)*pulse*exp(-4.*abs(1.-pupil));
					outc *= smoothstep(.91,1.,pupil)*(1.-.78*smoothstep(.63,1.,r));
				}
				outc += vec3(1.,.96,.83)*(2.8*glint+1.2*edge+.51*rim+.08*pow(max(0.,R.y),9.));
			}
			gl_FragColor = vec4(outc,1.);
		}`;
	const mat = new BABYLON.ShaderMaterial("Dawn lotus", scene, { vertexSource, fragmentSource }, {
		attributes: ["position", "normal", "color", "uv", "uv2"],
		uniforms: ["worldViewProjection", "world", "cameraPosition", "pulse"],
	});
	mat.backFaceCulling = false;
	return mat;
}

const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const cross = ([x,y,z], [u,v,w]) => [y*w-z*v, z*u-x*w, x*v-y*u];
const unit = p => {
	const len = Math.hypot(...p) || 1;
	return p.map(k => k/len);
};
const arc = (a, r, z) => [sin(a)*r, cos(a)*r, z];
const turn = ([x,y,z], a) => [x*cos(a)+y*sin(a), y*cos(a)-x*sin(a), z];
const ring = (a,r,y) => [sin(a)*r,y,cos(a)*r];

function curve(path, t) {
	const x = t*(path.length-1);
	const i = Math.min(path.length-2, Math.floor(x));
	const u = x-i;
	const a = path[Math.max(0,i-1)], b = path[i], c = path[i+1], d = path[Math.min(i+2,path.length-1)];
	return b.map((v,j) => v+u*.5*(c[j]-a[j]+u*(2*a[j]-5*v+4*c[j]-d[j]+u*(3*v-a[j]-3*c[j]+d[j]))));
}

// Sweep rows of vertices along the chosen profile. The fourth colour channel
// controls the light that passes through the thin tips of a petal.
function sculpt(parent, mat) {
	const data = new BABYLON.VertexData();
	const p = data.positions = [], ix = data.indices = [];
	data.colors = []; data.uvs = []; data.uvs2 = [];
	function vertex(pt, col, local=[0,0,0]) {
		p.push(...pt);
		data.colors.push(col[0],col[1],col[2],col[4] || 0);
		data.uvs.push(local[0],local[1]);
		data.uvs2.push(local[2],col[3]);
	}
	function surface(rows, n, fn) {
		for(let j=0;j<=rows;j++) {
			const start = p.length/3;
			for(let i=0;i<n;i++) {
				fn(j/rows,i*tau/n);
				if(!j) continue;
				const a = start+i, b = start+(i+1)%n;
				ix.push(a-n,a,b-n,b-n,a,b);
			}
		}
	}
	function oval(col, at, w, h=w, d=w, tilt=0, n=12) {
		surface(Math.ceil(n*.6), n, (t,a) => {
			const k=sin(t*PI);
			vertex(add(at, turn([w*k*sin(a), -h*cos(t*PI), d*k*cos(a)], tilt)), col);
		});
	}
	function line(col, path, r, n=9, steps=3) {
		let across, normal, center, width;
		const rows=(path.length-1)*steps;
		surface(rows,n,(t,a)=>{
			if(a===0) {
				center=curve(path,t);
				const tangent=unit(sub(curve(path,Math.min(1,t+.01)),curve(path,Math.max(0,t-.01))));
				if(!across) across = abs(tangent[2])<.9 ? [0,0,1] : [0,1,0];
				normal=unit(cross(tangent,across));
				across=cross(normal,tangent);
				width=typeof r==="number" ? r : r(t);
			}
			vertex(center.map((v,i)=>v+width*(cos(a)*across[i]+sin(a)*normal[i])),col);
		});
	}
	function band(col, path, r, rows=64, n=8) {
		let center, b, u;
		surface(rows,n,(t,a)=>{
			if(a===0) {
				center=path(t*tau);
				const dir=unit(sub(path(t*tau+.005),path(t*tau-.005)));
				u=unit(cross(dir,abs(dir[1])<.01 && abs(dir[0])<.01 ? [0,1,0] : [0,0,1]));
				b=cross(u,dir);
			}
			vertex(center.map((v,i)=>v+r*(cos(a)*b[i]+sin(a)*u[i])),col);
		});
	}
	function gem(col, at, w, h=w, d=w, tilt=0, n=10) {
		// Split the normals at the edge of every facet.
		let last;
		for(let j=0;j<=6;j++) {
			const z=[-1,-.42,.02,.45,.72,.91,1][j];
			const row=[];
			for(let i=0;i<n;i++) {
				const x=tau*(i+.5*(j%2))/n;
				row.push([sqrt(1-z*z)*cos(x),sqrt(1-z*z)*sin(x),z]);
			}
			if(last) for(let i=0;i<n;i++) {
				const k=(i+1)%n;
				const corners=j%2 ? [last[i],row[i],last[k],row[i],row[k],last[k]] : [last[i],row[k],last[k],last[i],row[i],row[k]];
				for(const q of corners) {
					ix.push(p.length/3);
					vertex(add(at,turn([q[0]*w,q[1]*h,q[2]*d],tilt)),col,q);
				}
			}
			last=row;
		}
	}
	function finish() {
		data.normals=[];
		BABYLON.VertexData.ComputeNormals(p,ix,data.normals);
		const mesh=new BABYLON.Mesh(parent.name+" carving",parent.getScene());
		data.applyToMesh(mesh);
		mesh.material=mat;
		mesh.parent=parent;
		mesh.isPickable=false;
		return mesh;
	}
	return { surface, vertex, oval, line, band, gem, finish };
}

// A pointed, ridged gold leaf with an inset stone and a raised seam.
function leaf(m, at, tilt, w, h, face, outline=gilt) {
	const point=(t,x,z)=>add(at,turn([x*w,t*h,z*w],tilt));
	const width=t=>pow(Math.max(0,sin(PI*t)),.8)*(1.35-.77*t);
	m.surface(12,12,(t,a)=>{
		const k=width(t);
		m.vertex(point(t,k*sin(a),k*cos(a)*.47-.3*t*t),abs(sin(a))>.8 ? outline : face);
	});
	m.line(outline,Array.from({length:9},(_,i)=>point(i/8,0,width(i/8)*.46-.3*i*i/64)),t=>w*(.02+.078*sin(PI*t)),6,1);
}

function mask(m) {
	// Profile from chin to temple. Nose, cheekbones and mouth come out of
	// the same surface so their contours carry around to the side view.
	const profile=[
		[-.7,.015,.015,.32],[-.665,.147,.153,.29],[-.53,.325,.318,.17],[-.36,.457,.455,.065],
		[-.13,.544,.52,.03],[.09,.557,.525,.017],[.28,.557,.53,0],[.5,.479,.466,0],
		[.64,.304,.346,0],[.69,.01,.01,0]
	];
	const hill=(x,d)=>Math.exp(-(x*x)/(d*d));
	m.surface(100,144,(t,a)=>{
		const [y,r,d,mid]=curve(profile,t);
		const x=sin(a)*r, u=abs(x);
		let z=mid+d*cos(a);
		if(cos(a)>0) {
			z+=(.084*hill(y+.03,.25)+.092*hill(y+.207,.077))*hill(x,.078);
			z+=.074*hill(y+.23,.052)*hill(u-.084,.049);
			z+=.054*hill(y+.395,.104)*hill(x,.196);
			z+=.037*hill(y+.171,.108)*hill(u-.31,.143);
			z-=.048*hill(y-.005,.08)*hill(u-.26,.17);
		}
		const tone=.82+.17*cos(a)-.25*hill(y+.56,.24)+.15*hill(y+.12,.15);
		m.vertex([x,y,z],[.14*tone,.64*tone,.47*tone,0]);
	});
	for (const s of sides) {
		const q=(x,y,z)=>[s*x,y,z];
		m.oval(ink,q(.064,-.251,.609),.026,.009,.008,s*-.19);
		m.line(rose,[q(-.012,-.382,.58),q(.055,-.367,.578),q(.128,-.381,.545),q(.188,-.365,.502)],t=>.026*(1-t*t),12,5);
		m.line(ink,[q(-.011,-.392,.602),q(.096,-.392,.572),q(.18,-.37,.51)],t=>.008-.006*t,8,4);

		// Each eye lies on a sloping socket under a wing of lacquer.
		m.oval(ink,q(.256,-.022,.473),.193,.108,.082,-s*.19,32);
		m.gem(iris,q(.251,-.019,.523),.15,.092,.091,-s*.11,24);
		m.oval([1.2,1.15,.92,2],q(.218,.029,.606),.014,.014,.01);
		m.line(ink,[q(.073,-.047,.551),q(.145,.037,.57),q(.26,.083,.526),q(.418,.092,.443),q(.526,.181,.269)],t=>.003+.038*sin(PI*t),14,6);
		m.line(gilt,[q(.081,-.04,.555),q(.164,-.117,.546),q(.298,-.127,.49),q(.427,-.054,.418),q(.51,.07,.295)],t=>.003+.016*sin(PI*t),10,5);
		m.line(copper,[q(.074,.121,.546),q(.19,.167,.518),q(.372,.211,.393),q(.548,.35,.202)],t=>.004+.041*pow(sin(PI*t),.65),14,7);
		m.line(gilt,[q(.08,.119,.55),q(.208,.162,.552),q(.397,.229,.397),q(.548,.35,.202)],t=>.003+.02*sin(PI*t),10,5);
		for(let j=0;j<3;j++) m.oval(gilt,q(.326+j*.038,-.18+.025*j,.484-.032*j),.012);
		m.line(gilt,[q(.192,-.147,.544),q(.213,-.194,.547),q(.328,-.256,.475),q(.363,-.326,.41)],t=>.012*(1-t*t));
		m.oval(teal,q(.514,-.002,.018),.143,.32,.15,s*.38,18);
		m.line(gilt,[q(.5,-.235,.136),q(.617,-.057,.146),q(.703,.221,.078),q(.782,.403,-.03)],t=>.005+.045*(1-t*t),12,6);
		leaf(m,q(.517,-.139,.138),s*.53,.106,.861,mint);
	}
	m.line(rose,[[-.18,-.37,.51],[-.079,-.412,.561],[0,-.422,.574],[.079,-.412,.561],[.18,-.37,.51]],t=>.026*sin(PI*t),14,6);
	m.oval(gilt,[0,.241,.542],.081,.148,.056,0,24);
	m.gem(fire,[0,.237,.592],.059,.116,.059,0,16);
	m.oval(gilt,[0,.082,.557],.022);
}

function crown(m) {
	m.oval(ink,[0,.11,-.193],.653,.784,.526,0,52);
	m.band(copper,a=>ring(a,.56,.401+.034*(1-cos(a*2))),.076,64,12);
	for(let j=0;j<24;j++) {
		const a=tau*j/24;
		const pts=Array.from({length:8},(_,i)=>{
			const t=i/7;
			return ring(a+.65*t,.584*sqrt(1-t*t),.322+.589*t);
		});
		m.line(ink,pts,t=>pow(sin(PI*t),.72)*(.104-.068*t),12,3);
		if(j%2===0) leaf(m,ring(a,.579,.381),sin(a)*.74,.139,.629,teal);
	}
	for(let j=0;j<3;j++) m.band(j===1?copper:gilt,a=>ring(a,.598+.024*j,.356+.064*j+.043*(1-cos(a*2))),.036,80);
	for(let j=-8;j<=8;j++) {
		const a=j*PI/9;
		const base=ring(a,.622,.414+.043*(1-cos(a*2)));
		m.oval(gilt,base,.076);
		m.gem(j%2===0?fire:sea,add(base,ring(a,.047,0)),.045,.068,.046);
	}
	for(let j=-3;j<=3;j++) {
		const x=j*.167, y=.466+.058*abs(j);
		const h=1.19-.18*abs(j);
		const at=[x,y,.556-.044*j*j];
		leaf(m,at,j*.245,.195-.02*abs(j),h,gilt,copper);
		leaf(m,add(at,[0,.029,.049]),j*.245,.143-.016*abs(j),h*.84,teal);
		const seat=add(at,turn([0,h*.365,.113],j*.245));
		m.oval(gilt,seat,.084,.168,.051,j*.245,16);
		m.gem(j===0?fire:sea,add(seat,[0,0,.044]),.061,.14,.055,j*.245,14);
	}
	for(const s of sides) {
		m.line(gilt,[[s*.45,.239,.209],[s*.777,.401,.145],[s*.977,.728,.123],[s*1.097,.848,.066]],t=>.072*(1-t*t),12,7);
		m.line(gilt,[[s*.646,.18,.087],[s*.835,.323,.154],[s*.917,.51,.14],[s*1.037,.58,.081],[s*1.067,.498,.078],[s*.973,.459,.098]],t=>.032*(1-.58*t),10,5);
	}
}

function body(m) {
	const silhouette=[
		[-.35,1.04,.879],[.57,1.136,.891],[1.11,.993,.807],[1.61,.673,.526],
		[1.977,.487,.362],[2.263,.527,.414],[2.635,.714,.536],[2.935,.866,.554],
		[3.171,.911,.491],[3.31,.764,.421],[3.42,.439,.316],[3.557,.309,.274],[3.937,.291,.262]
	];
	const robe=(t,a,r=0)=>{
		const [y,w,d]=curve(silhouette,t);
		const fold=.083*Math.max(0,1-y/2)*cos(18*a+y*3.6);
		return [sin(a)*(w+fold+r),y,cos(a)*(d+fold+r)];
	};
	m.surface(96,144,(t,a)=>{
		const pt=robe(t,a);
		const ornament=.6+.35*pow(cos(9*a+1.8*pt[1]),2);
		m.vertex(pt,t>.825?jade:[.021,.213*ornament,.231*ornament,0]);
	});
	for(let j=0;j<18;j++) {
		const points=Array.from({length:12},(_,k)=>{
			const t=.356*k/11;
			const y=curve(silhouette,t)[0];
			return robe(t,(tau*j-y*3.6)/18,.023);
		});
		m.line(j%2===0?gilt:copper,points,.017,7,2);
	}
	for(const [t,r,col] of [[.328,.044,gilt],[.348,.076,copper],[.365,.043,gilt],[.8,.063,gilt],[.836,.053,copper],[.866,.033,gilt],[.922,.023,gilt]]) {
		m.band(col,a=>robe(t,a,.031),r,96,12);
	}
	for(let j=0;j<18;j++) {
		const a=j*tau/18;
		m.oval(gilt,robe(.349,a,.099),.072,.108,.071);
		m.gem(j%2?sea:fire,robe(.349,a,.151),.045,.081,.044);
	}
	for(const s of sides) {
		const q=(x,y,z)=>[s*x,y,z];
		for (let j=0;j<4;j++) {
			const pts=[q(.025,2.49-.164*j,.551-.035*j),q(.385,2.646-.133*j,.488-.023*j),
				q(.669,2.942-.12*j,.399-.022*j),q(.83,3.29-.104*j,.214)];
			m.line(j%2?gilt:copper,pts,.053-.007*j,12,7);
			if(j===2) for(let k=0;k<11;k++) m.oval(gilt,add(curve(pts,k/10),[0,0,.037]),.027);
		}
		m.line(gilt,[q(.378,3.489,.21),q(.768,3.365,.31),q(.998,3.45,.226),q(1.198,3.646,.162)],t=>.077*(1-t*t),14,6);
		leaf(m,q(.515,3.106,.367),s*1.057,.177,.719,teal);
	}
	for(let j=0;j<12;j++) {
		const a=tau*j/12;
		leaf(m,[0,2.843,.591],a,.087,j%3===0?.487:.393,j%3===0?gilt:jade);
	}
	m.oval(gilt,[0,2.843,.654],.219,.277,.13,0,26);
	m.gem(fire,[0,2.843,.75],.174,.222,.124,0,24);
	m.oval(gilt,[0,2.389,.591],.048);
	m.gem(sea,[0,2.246,.59],.066,.116,.075);
}

function arm(m, length, forearm) {
	const profile=forearm ? [[-.162,.01],[0,.17],[.204,.207],[.393,.194],[.65,.141],[.967,.128],[1.151,.122],[1.232,.01]] :
		[[-.254,.01],[-.113,.21],[.126,.26],[.381,.214],[.663,.199],[.977,.157],[1.15,.158],[1.285,.01]];
	m.surface(38,28,(t,a)=>{
		const [x,r]=curve(profile,t);
		m.vertex([x*length/1.15,r*cos(a),r*sin(a)],jade);
	});
	const cuff=(x,r,width,col)=>m.band(col,a=>[x*length/1.15, r*cos(a), r*sin(a)],width,32,9);
	if(forearm) {
		cuff(.092,.199,.033,copper);
		cuff(.147,.209,.025,gilt);
		cuff(.897,.139,.03,gilt);
		cuff(.942,.147,.035,copper);
		cuff(.992,.155,.043,gilt);
		cuff(1.062,.153,.023,gilt);
		for(const s of sides) m.line(gilt,[[1,s*.13,.069],[.833,s*.131,.079],[.691,s*.071,.145],[.419,0,.194]],t=>.026*(1-.93*t),9,4);
		m.gem(fire,[.933,0,.18],.104,.085,.054,PI/2);
	} else {
		for(const [x,r,w,col] of [[.32,.216,.043,gilt],[.395,.208,.067,copper],[.47,.21,.036,gilt]]) cuff(x,r,w,col);
		leaf(m,[.247,0,.203],PI/2,.119,.658,gilt);
		m.gem(sea,[.42,0,.273],.097,.083,.051);
		m.oval(gilt,[1.115,0,.149],.112,.097,.047);
		m.gem(fire,[1.115,0,.184],.075,.069,.041);
	}
}

function hand(m, gesture) {
	const palm=[[-.126,.009,.009],[0,.127,.092],[.146,.167,.098],[.295,.192,.092],[.403,.17,.065],[.45,.02,.009]];
	m.surface(30,30,(t,a)=>{
		const [y,w,d]=curve(palm,t);
		m.vertex([w*sin(a),y,d*cos(a)+.035*t],jade);
	});
	m.oval(gilt,[0,.222,.131],.081,.092,.021,0,18);
	m.gem(gesture===1?fire:sea,[0,.222,.144],.064,.073,.037);
	for(let j=0;j<4;j++) {
		const x=(j-1.48)*.091;
		const y=.386-.026*abs(j-1);
		const h=[.385,.438,.397,.318][j];
		const spread=(j-1)*.036;
		const posed=gesture===0 && j===0;
		const points=posed ? [[x,y,.049],[-.151,.492,.11],[-.199,.547,.159],[-.255,.542,.173],[-.289,.512,.177]] :
			[[x,y,.039],[x+spread*.34,y+h*.36,.062],[x+spread*.75,y+h*.677,.044],[x+spread,y+h*.88,-.013],[x+1.3*spread,y+h,-.075]];
		m.line(jade,points,t=>(.05-.019*t)*(1-t**14),12,5);
		const tip=posed ? add(points[4],[-.019,-.019,-.006]) : add(points[4],[spread*.27,.061,-.065]);
		m.line(gilt,[curve(points,.705),curve(points,.839),points[4],tip],t=>.042*(1-t*t),12,4);
		m.line(gilt,[curve(points,.252),curve(points,.335)],.049,12,1);
	}
	const thumb=[[-.103,.135,.045],[-.224,.232,.097],[-.29,.35,.139],
		gesture===0?[-.303,.466,.177]:[-.389,.402,.186],gesture===0?[-.281,.512,.177]:[-.44,.462,.15]];
	m.line(jade,thumb,t=>(.071-.043*t)*(1-t**14),14,5);
	m.line(gilt,[thumb[3],curve(thumb,.906),add(thumb[4],[-.018,.03,-.016])],t=>.043*(1-t**4),12,4);
}

function wheel(m) {
	// Two fine rings carry alternating open flame shapes and stone inlays.
	for(const [radius,r,col] of [[1.662,.02,light],[1.793,.071,copper],[1.843,.031,gilt],[1.987,.024,gilt]])
		m.band(col,a=>arc(a,radius,0),r,144,10);
	for(let j=0;j<24;j++){
		const a=tau*j/24;
		const high=j%2===0;
		for(const s of sides) {
			m.line(gilt,[
				arc(a+s*.114,1.887,0),arc(a+s*.085,2.093,.031),arc(a+s*.041,high?2.314:2.197,.047),
				arc(a,high?2.648:2.316,.033)
			],t=>.004+.035*(1-t*t),8,5);
		}
		if(high) {
			leaf(m,arc(a,1.866,.013),a,.112,.562,copper,gilt);
			m.gem(sea,arc(a,2.074,.066),.072,.155,.044,a);
			m.oval(light,arc(a,2.636,.023),.038);
		}
		m.oval(gilt,arc(a,1.793,.051),.101,.101,.047);
		m.gem(high?fire:sea,arc(a,1.793,.096),.065,.067,.048);
	}
}

function moon(m) {
	m.band(gilt,a=>arc(a,1.421,.01),.024,96,8);
	for(const s of sides) {
		m.band(light,a=>arc(a,1.563+s*.095*sin(a*12),0),.016,192,7);
	}
	for(let i=0;i<24;i++) {
		const a=tau*i/24;
		m.oval(gilt,arc(a,1.562,0),.054);
		if(i%2===0) m.gem(sea,arc(a,1.367,0),.047,.097,.051,a);
	}
}

function petal(m, layer) {
	// Model a closed cross-section. Veins, the thin edge and the curled tip
	// all follow the same cupped surface as the flower opens.
	const len=[3.61,2.81,2.194][layer], w=[.868,.766,.636][layer];
	const shape=(t,u,v)=>{
		const mid=sin(PI*t), k=pow(Math.max(0,mid),.7)*(1.25-.5*t);
		return [w*k*u+.058*mid,
			.15*mid+.32*t**5+.235*k*u*u+(.061+.01*layer)*k*v+.023*k*sin(16*u+2*t),
			len*t-.055*u*u*k];
	};
	m.surface(38,44,(t,a)=>{
		const u=sin(a), v=cos(a);
		const ridge=.795+.09*v+.092*sin(16*u+2*t)+.053*cos(22*u+3*t);
		const bright=t*t+.144*pow(abs(u),6);
		const col=layer===0 ? [.012+.18*bright,.21+.54*bright,.232+.374*bright,0,.17] :
			[.656+.489*t,.047+.468*bright,.259+.369*bright,0,.256+.11*t];
		m.vertex(shape(t,u,v),[col[0]*ridge,col[1]*ridge,col[2]*ridge,0,col[4]]);
	});
	for(const s of sides) {
		const outline=Array.from({length:21},(_,i)=>shape(i/20,s,0));
		m.line(gilt,outline,.016,6,1);
	}
	for(let j=-2;j<=2;j++) {
		const vein=Array.from({length:17},(_,i)=>{
			const t=.1+i*(.86-.046*abs(j))/16;
			const u=.32*j*(.56+.44*t);
			return shape(t,u,-sqrt(1-u*u));
		});
		m.line(j===0?gilt:layer===0?mint:copper,vein,t=>.005+(j===0?.014:.009)*(1-t*t),6,1);
	}
	const end=shape(.973,0,-1);
	m.gem(layer===0?sea:fire,end,.042,.06,.084);
}

function ear(m) {
	m.band(gilt,a=>add(arc(a,.091,.015),[0,-.09,0]),.018,32);
	m.oval(gilt,[0,-.23,0],.055);
	m.gem(sea,[0,-.348,0],.092,.119,.078,0,14);
	m.oval(gilt,[0,-.472,0],.04);
	for(let j=-1;j<=1;j++){
		const x=j*.045,y=-.751+.088*abs(j);
		m.line(gilt,[[0,-.47,0],[x,y,0]],.008,6);
		m.gem(fire,[x,y,0],.024,.052,.024);
	}
}

export async function buildGuardian(scene) {
	const mat=stone(scene);
	const motions=[];
	function joint(parent,name,x=0,y=0,z=0) {
		const node=new BABYLON.TransformNode(name,scene);
		node.parent=parent;
		node.position.set(x,y,z);
		return node;
	}
	const root=joint(null,info.name);
	root.setEnabled(false);
	const dancer=joint(root,"Dancer");
	const face=joint(dancer,"Mask",0,4.263,.174);
	const wheelOuter=joint(dancer,"Wheel",0,3.51,-.987);
	const wheelInner=joint(dancer,"Moon",0,3.51,-.961);
	let deadline=performance.now()+5;
	async function draw(node, fn) {
		const m=sculpt(node,mat);
		fn(m);
		const mesh=m.finish();
		if(performance.now()>deadline) {
			if(globalThis.scheduler?.yield) await scheduler.yield();
			else await new Promise(resolve=>setTimeout(resolve,0));
			deadline=performance.now()+5;
		}
		return mesh;
	}
	await draw(dancer,body);
	await draw(face,m=>{mask(m);crown(m);});
	await draw(wheelOuter,wheel);
	await draw(wheelInner,moon);

	for(const s of sides) {
		const chain=joint(face,"Earring",s*.614,-.175,.101);
		await draw(chain,ear);
		motions.push((t,force)=>{
			chain.rotation.z=s*.084+.119*sin(t*2.36+s)+s*.121*force;
			chain.rotation.x=.122*cos(t*1.62+s);
		});
		const side=joint(dancer,"Shoulders");
		side.scaling.x=s;
		for(let i=0;i<3;i++) {
			const l=[1.208,1.34,1.244][i], r=[1.173,1.291,1.218][i];
			const shoulder=joint(side,"Arm",.73,3.207-.082*i,-.227+.244*i);
			const elbow=joint(shoulder,"Forearm",l);
			const wrist=joint(elbow,"Hand",r);
			await draw(shoulder,m=>arm(m,l,false));
			await draw(elbow,m=>arm(m,r,true));
			await draw(wrist,m=>hand(m,i));
			motions.push((t,force,open)=>{
				const a=t*1.21-i*1.04+s*.59;
				const lift=sin(a)*.104+.057*sin(t*.713+s);
				const upper=[.508,-.126,-.707][i]+lift+force*.163+(1-open)*(.65-.61*i);
				const fore=[1.364,.506,-.139][i]+.129*sin(a-.87)+.074*force+(1-open)*.46;
				shoulder.rotation.z=upper;
				shoulder.rotation.y=-.086-.113*sin(a*.619)-.102*force;
				elbow.rotation.z=fore-upper;
				elbow.rotation.y=-.11+.087*sin(a-.962);
				wrist.rotation.z=[.162,-.489,-1.403][i]+.209*sin(a-1.46)-.143*force-fore;
				wrist.rotation.y=.155+.266*sin(a*.86)-.306*i;
				wrist.rotation.x=.159*sin(a)+.091*force;
			});
		}
	}
	for(let layer=0;layer<3;layer++) {
		const count=[14,12,10][layer];
		let original;
		for(let j=0;j<count;j++) {
			const a=tau*(j+.5*(layer%2))/count;
			const axis=joint(root,"Calyx",0,-.069+layer*.279);
			axis.rotation.y=a;
			axis.scaling.z=1-.221*abs(cos(a));
			const blade=joint(axis,"Petal",0,0,.201);
			if(j===0) original=await draw(blade,m=>petal(m,layer));
			else original.clone("Petal",blade);
			motions.push((t,force,open)=>{
				const angle=[.139,.295,.499][layer]-.081*cos(a)+.049*sin(a*3+t*1.453);
				blade.rotation.x=-angle-(1-open)*(1.174-angle)+.092*force;
			});
		}
	}
	function ease(t) {
		const k=Math.min(1,Math.max(0,t));
		return k*k*(3-2*k);
	}
	function animate(t,surge=0) {
		const open=ease((t-2.72)/3.19)*ease((46.18-t)/3.22);
		dancer.position.y=.069*sin(t*2.13)+.109*surge-.16*(1-open);
		dancer.rotation.y=.11*sin(t*.697);
		dancer.rotation.z=.033*sin(t*1.236);
		face.rotation.x=.187+.075*sin(t*1.72)-.099*surge+.451*(1-open);
		face.rotation.y=.151*sin(t*1.122+1.128);
		face.rotation.z=.058*sin(t*1.28);
		wheelOuter.rotation.z=.099*t+.05*sin(t*.936);
		wheelInner.rotation.z=-.179*t;
		wheelInner.scaling.setAll(.861+.139*open+.025*sin(t*2.41));
		wheelOuter.scaling.setAll(.619+.381*open+.029*surge);
		mat.setFloat("pulse",.938+.119*sin(t*4.084)+surge*.45);
		for(const move of motions) move(t,surge,open);
	}
	animate(0);
	const triangles=root.getChildMeshes().reduce((sum,m)=>sum+m.getTotalIndices()/3,0);
	return {root,triangles,animate};
}
