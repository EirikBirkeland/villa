// The teeth ride their gums. The fins, ribs and spots travel in the same wave.
export const info = { name: "Manta of the Abyss", track: "The Hungry Tide", bpm: 180, color: "#59e7ff" };

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
attribute vec2 uv, uv2;
uniform mat4 world, worldViewProjection;
uniform vec3 cameraPosition;
uniform vec4 motion;
varying vec3 skin, sight, facing;
varying vec2 iris;
varying vec4 pigment;
varying float part;

vec3 swim(vec3 p){
 float t=motion.x, strike=motion.y;
 if(uv.x==1.){
  // One wave travels out to the tips and back along the trailing edge.
  float d=max(0.,abs(p.x)-1.);
  float a=motion.z-.70*d+.28*p.z+.16*sign(p.x);
  float bend=d*(.321*sin(a)+.082*strike);
  p.x-=sign(p.x)*d*(.012+.03*sin(a)*sin(a));
  p.y+=bend;
  p.z+=d*(.195*cos(a)+.046*sin(2.*a));
 }else if(uv.x==0.||uv.x==6.){
  float hinge=uv.x==6.?uv.y:smoothstep(.02,1.89,p.z)*(1.-smoothstep(1.75,2.70,p.y));
  p.y-=motion.w*hinge;
  p.z-=motion.w*.35*hinge;
 }else if(uv.x==3.||uv.x==7.){
  float f=uv.y;
  if(uv.x==7.) p.y-=motion.w*smoothstep(.02,1.89,p.z)*(1.-smoothstep(1.75,2.70,p.y));
  p.x+=f*(.148*sin(2.68*t-4.*f+1.28*p.x)+.06*sin(4.3*t+p.x));
  p.z+=f*(.21*cos(2.57*t-3.*f+1.5*p.x)-.32*strike);
  p.y+=f*f*.083*sin(2.38*t+p.x*2.);
 }else if(uv.x==5.){
  p.x+=uv.y*.15*sin(2.76*t+.74);
  p.z-=uv.y*(.11*cos(3.13*t)+.22*strike);
 }
 return p;
}
void main(){
 vec3 p=swim(position);
 vec3 n=normal;
 if(uv.x<1.5){
  vec3 a=normalize(cross(n,abs(n.y)<.8?vec3(0,1,0):vec3(1,0,0)));
  vec3 b=cross(n,a);
  n=normalize(cross(swim(position+.005*a)-p,swim(position+.005*b)-p));
 }
 facing=mat3(world)*n;
 sight=cameraPosition-(world*vec4(p,1.)).xyz;
 gl_Position=worldViewProjection*vec4(p,1.);
 pigment=color;
 iris=uv2;
 part=uv.x;
 skin=position;
}`;

const fragmentSource = `
precision highp float;
varying vec3 skin, sight, facing;
varying vec2 iris;
varying vec4 pigment;
varying float part;
uniform vec4 motion;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 cell=floor(p), f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
            mix(hash(cell+vec2(0,1)),hash(cell+1.),f.x),f.y);
}
void main(){
 vec3 V=normalize(sight), N=normalize(facing);
 if(dot(N,V)<0.) N=-N;
 float beat=motion.x;
 float surge=motion.y;
 float pulse=.91+.24*sin(beat*3.8-skin.y+abs(skin.x)*1.5)+.7*surge;
 float light=pigment.a;
 vec2 st=skin.xy+skin.z*vec2(.37,-.55);
 float marble=noise(st*9.+.65*noise(st*24.));
 float pores=noise(st*133.);
 float rim=1.-abs(dot(N,V));
 float ao=smoothstep(.003,.13,max(pigment.g,pigment.b)+pigment.r);
 vec3 R=reflect(-V,N);
 float direct=max(0.,dot(N,normalize(vec3(-.56,.8,.45))));
 float gloss=pow(max(0.,dot(R,normalize(vec3(.65,.79,.46)))),65.);
 float strip=pow(max(0.,dot(R,normalize(vec3(-.81,.58,.29)))),17.);
 float ripple=pow(max(0.,dot(R,normalize(vec3(-.2,-1.,.36)))),8.);
 vec3 c=pigment.rgb*(.5+.53*direct+light*pulse)*(.69+.41*marble+.25*pores);
 c+=ao*(.56+pores)*(.32*gloss+.052*strip+.045*ripple)*vec3(.59,.86,1.);
 c+=ao*rim*rim*(.045+.10*marble)*mix(vec3(.067,.69,1.),vec3(.63,.19,1.),marble);
 if(part>1.5&&part<2.5){
  // Cut sunstone. The pupil sits just behind the polished outer facets.
  vec2 q=iris+.072*V.xy;
  float r=length(q), a=atan(q.y,q.x+.00001);
  float facet=hash(vec2(floor(14.*a+R.y*2.),floor(r*5.+R.x)));
  float vein=sin(4.*r+sin(a*67.))+sin(113.*a+7.*r)+sin(39.*a-4.*r);
  float slit=abs(q.x)*4.32+q.y*q.y*1.49;
  float fire=exp(-3.5*abs(slit-1.));
  vec3 inner=mix(vec3(.84,.081,.008),vec3(1.8,.76,.087),.48+vein*.16);
  c=pulse*((.38+facet*.95)*inner*(1.-smoothstep(.36,1.,r))+fire*vec3(1.34,1.29,.45));
  c+=vec3(.76,.22,.057)*exp(-34.*abs(r-.88))+.11*facet*vec3(.4,.04,.7);
  c=mix(vec3(.002,.004,.009),c,smoothstep(.93,1.02,slit));
  c+=vec3(.85,.94,1.)*(gloss*4.9+pow(strip,3.)*1.2+.12*rim*rim);
 }
 gl_FragColor=vec4(c,1.);
}`;

const { PI, sin, cos, abs, pow, sqrt, min, max } = Math;
const turn = 2 * PI;
const mix = (a,b,t) => a + t*(b-a);
const blend = (a,b,t) => a.map((value,i)=>mix(value,b[i],t));
const tint = (a,t) => [a[0]*t,a[1]*t,a[2]*t,a[3]];
const smooth = (lo,hi,x) => {
 const f = min(1,max(0,(x-lo)/(hi-lo)));
 return f*f*(3-2*f);
};

// Linear colours. The fourth component is the strength of the glow.
const pitch = [.004,.006,.015,0], ink = [.01,.017,.049,0], midnight = [.025,.062,.158,0];
const blue = [.025,.19,.32,0], lilac = [.18,.096,.32,0], pearl = [.42,.68,.72,.09];
const violet = [.16,.15,.86,.96], lagoon = [.017,.355,.46,.42], ice = [.11,.92,1.25,1.19];
const gold = [.96,.29,.028,.65], throat = [.026,.002,.008,0], gum = [.26,.012,.045,.045];
const rose = [.74,.038,.088,.55], bone = [.94,.85,.66,.16];

export async function buildGuardian(scene){
 const { Vector3, Mesh, TransformNode, VertexData, ShaderMaterial } = BABYLON;
 const v=(x,y,z)=>new Vector3(x,y,z);
 const root=new TransformNode(info.name,scene);
 root.setEnabled(false);
 const body=new TransformNode("Devil ray",scene);
 body.parent=root;
 const material=new ShaderMaterial("Deep sea light",scene,{vertexSource,fragmentSource},{
   attributes:["position","normal","color","uv","uv2"],
   uniforms:["world","worldViewProjection","cameraPosition","motion"]
 });
 material.backFaceCulling=false;
 let seed=719;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 let triangles=0;
 let data;
 function begin(){
  data=new VertexData();
  for(const key of ["positions","indices","normals","colors","uvs","uvs2"]) data[key]=[];
 }
 async function finish(name){
  const mesh=new Mesh(name,scene);
  VertexData.ComputeNormals(data.positions,data.indices,data.normals);
  data.applyToMesh(mesh);
  triangles+=data.indices.length/3;
  mesh.parent=body;
  mesh.material=material;
  mesh.isPickable=false;
  mesh.hasVertexAlpha=false;
  data=null;
  if(globalThis.scheduler?.yield) await scheduler.yield();
  else await new Promise(resolve=>setTimeout(resolve,0));
 }
 function grid(rows,sides,point){
  for(let row=0;row<=rows;row++){
   const start=data.positions.length/3;
   for(let col=0;col<sides;col++){
    const [p,c,mode=0,force=0,x=0,y=0]=point(row/rows,turn*col/sides,row,col);
    data.positions.push(p.x,p.y,p.z);
    data.colors.push(...c);
    data.uvs.push(mode,force);
    data.uvs2.push(x,y);
    if(row){
     const i=start+col, j=start+(col+1)%sides;
     data.indices.push(i-sides,i,j,j,j-sides,i-sides);
    }
   }
  }
 }
 function oval(at,scale,color,angle=0,n=20,mode=0,force=0){
  grid(Math.ceil(.56*n),n,(f,a)=>{
   const r=sin(.001+f*(PI-.002)), y=-cos(f*PI), x=r*cos(a);
   return [at.add(v(x*scale[0]*cos(angle)-y*scale[1]*sin(angle),
    x*scale[0]*sin(angle)+y*scale[1]*cos(angle),r*sin(a)*scale[2])),color,mode,force,x,y];
  });
 }
 // Catmull-Rom through the control points, with a parallel transported frame.
 function curve(table,f){
  const n=table.length-1, k=min(n-1,Math.floor(f*n)), t=f*n-k;
  const a=table[max(0,k-1)],b=table[k],c=table[k+1],d=table[min(n,k+2)];
  return b.map((x,i)=>x+.5*t*(c[i]-a[i]+t*(2*a[i]-5*x+4*c[i]-d[i]+t*(3*(x-c[i])+d[i]-a[i]))));
 }
 function sweep(path,radii,color,mode=0,sides=12,rows=20,ridges=0,force=0){
  const controls=path.map(p=>[p.x,p.y,p.z]);
  const points=Array.from({length:rows+1},(_,i)=>v(...curve(controls,i/rows)));
  let e,b,r;
  grid(rows,sides,(f,a,i,j)=>{
   if(!j){
    const axis=points[min(rows,i+1)].subtract(points[max(0,i-1)]).normalize();
    if(!e) e=abs(axis.z)<.90?v(0,0,1):v(0,1,0);
    b=Vector3.Cross(axis,e).normalize();
    e=Vector3.Cross(b,axis);
    const x=f*(radii.length-1), k=min(Math.floor(x),radii.length-2);
    r=mix(radii[k],radii[k+1],x-k);
   }
   const flute=cos(7*a+4*f);
   const d=r*(1+flute*ridges);
   const p=points[i].add(e.scale(cos(a)*d)).add(b.scale(sin(a)*d));
   const c=typeof color==="function"?color(f,a):color;
   return [p,tint(c,1+1.48*ridges*flute),mode,typeof force==="function"?force(f):force];
  });
 }

 // One continuous surface, from the upper lip around the skull to the tail.
 const sections=[
  [1.14,2.42,.695,2.04,.50], [1.22,2.42,.79,2.12,.53],
  [1.31,2.43,.87,2.06,.53], [1.47,2.5,1.03,1.81,.57],
  [1.62,2.49,1.26,1.31,.47], [1.67,2.31,1.45,.80,.34],
  [1.57,1.97,1.52,.26,.22], [1.37,1.54,1.52,-.23,.17],
  [1.16,1.10,1.49,-.66,.08], [.89,.34,1.39,-1.04,.01],
  [.53,-.44,1.02,-1.38,.01], [.32,-1.07,.68,-1.59,0], [.03,-2.2,.04,-1.85,0]
 ];
 function skull(f,a){
  const [w,y,h,z,bow]=curve(sections,f);
  const x=cos(a), u=sin(a),k=x*x;
  return v(x*w,y+h*u+.079*(1-k)*(1-f)-.13*k*(1-f),z-k*bow-.057*u);
 }
 begin();
 grid(126,144,(f,a)=>{
  const p=skull(f,a);
  const gill=pow(max(0,-sin(a)),3);
  const striation=sin(36*a+3*cos(f*7))*.048+sin(11*a+f*4)*.097;
  let c=blend(ink,blue,.37+striation+.14*sin(f*turn*6));
  c=blend(c,pearl,.51*gill*smooth(.11,.46,f));
  if(f<.15) c=blend(c,blend(gum,lilac,smooth(0,.1,f)),1-smooth(.07,.15,f));
  return [p,c];
 });
 // An arched, ribbed gullet that recedes behind three circles of teeth.
 function palate(f,a){
  const p=skull(0,a);
  const r=(1-f)*(.994+.037*cos(10*PI*f)+.019*sin(26*a+13*f));
  return v(p.x*r,2.39+(p.y-2.39)*r-.20*f,p.z-f*(1.58-.32*cos(a)**2));
 }
 grid(78,144,(f,a)=>{
  const flare=.55+.38*sin(a*26+13*f)+.06*cos(61*a);
  const r=pow((1+cos(10*PI*f))*.5,6);
  const c=blend(throat,gum,(.22+flare*.42)*(1-f));
  return [palate(f,a),blend(c,rose,(.21+.64*r)*flare*(1-f*f))];
 });
 for(let i=0;i<26;i++){
  const a=turn*i/26;
  const path=[.13,.23,.35,.47,.62,.78,.91].map(f=>palate(f,a-.54*f));
  sweep(path,[.008,.026,.014,.023,.012,.002],(f)=>blend(rose,throat,f),0,9,23);
 }
 for(const [f,c,r] of [[.065,ink,.087],[.102,blue,.023],[.17,lilac,.066],[.2,lagoon,.011]]){
  const path=Array.from({length:51},(_,i)=>skull(f,turn*i/50));
  sweep(path,[r,r],c,0,14,150,.034);
 }
 // Exposed branchial arches along the underside.
 for(let i=0;i<5;i++)for(const side of [-1,1]){
  const f=.30+i*.056;
  const path=Array.from({length:11},(_,j)=>skull(f+.039*sin(j*PI/10),1.5*PI+side*(.12+.101*j)));
  sweep(path,[.006,.064,.091,.08,.01],pitch,0,13,28);
  sweep(path.map(p=>p.add(v(0,-.08,.039))),[.004,.024,.031,.007],i%2?lagoon:ice,0,8,25);
  sweep(path.map(p=>p.add(v(0,-.12,.002))),[.002,.070,.083,.014],blue,0,14,23,.08);
 }
 await finish("Mantle and gills");

 begin();
 for(let row=0;row<3;row++){
  const count=[52,61,52][row];
  for(let j=0;j<count;j++){
   const a=(j+.25*row+.09*rand())*turn/count, x=cos(a), y=sin(a);
   const p=palate([.012,.114,.295][row],a);
   const long=(j%5===2 || j%9===5);
   const len=(.24+.22*rand()+.165*long)*(.58+.55*abs(y))*[1,.75,.51][row];
   const r=(.031+rand()*.019)*(1+.28*long)*[1,.77,.54][row];
   const dx=-x*(.21+.57*abs(x)**4)+.18*(rand()-.5), dy=-Math.sign(y)*(.95-.76*abs(x)**12);
   const fang=[0,.25,.5,.75,1].map(t=>p.add(v(len*t*dx,len*t*dy,len*(.43*sin(PI*t)-.33*t))));
   const force=smooth(.02,1.89,p.z)*(1-smooth(1.75,2.7,p.y));
   sweep(fang,[r,r*.91,r*.69,r*.32,.0007],(f,a)=>{
    const c=blend([.15,.027,.025,0],bone,smooth(.04,.54,f));
    return tint(c,[1,.59,.36][row]*(.93+.11*sin(a*3)));
   },6,12,13,.046,force);
  }
 }
 await finish("Needle teeth");

 for(const side of [-1,1]){
  const p=(x,y,z)=>v(side*x,y,z);
  begin();
  // s runs around the fin, zero at the leading edge. The arched section
  // flattens towards the ragged trailing edge. Ribs divide the coloured fans.
  function wing(t,s,front=1){
   const remain=1-t, spread=sin(t*PI);
   const leading=3.61-.48*spread+1.16*t**3.35;
   const scallop=pow((1+cos(turn*(t*7+.34)))*.5,3);
   const length=4.05*remain**1.52+.68*spread+.42*scallop*spread;
   const curve=sin(s*PI), thickness=sqrt(max(0,curve))*(1-s*.74);
   const wave=sin(PI*2*(t*7+s*.16));
   const fold=sin(s*PI*3+t*17)*.16+sin(2*s*PI)*.09;
   const x=.61+4.38*t-.72*s*remain+.29*curve*spread;
   const y=leading-length*s+.145*curve*spread+.12*front*thickness*remain;
   const z=1.28-1.5*(1-smooth(0,.29,t))-.92*t-.92*t*t-s*(2.63*remain+.63*spread)+spread*(fold+.058*wave*curve)
           +front*thickness*remain**.7*(1.25-.19*wave);
   return p(x,y,z);
  }
  grid(176,80,(t,a)=>{
   const s=.5-.5*cos(a);
   const point=wing(t,s,Math.sign(sin(a)));
   const fluting=.5+.5*cos(turn*(t*7+s*.16-.22));
   const ray=pow(fluting,5);
   const lattice=.5+.5*sin(185*t+6*s+sin(47*s-21*t));
   const shore=sin(s*PI);
   let c=blend(midnight,blue,.12+.46*fluting+.16*lattice+.17*shore);
   c=blend(c,lilac,.47*shore*(1-ray)+.21*sin(t*18));
   c=blend(c,ink,.82*ray*shore+.25*(1-shore));
   c=blend(c,lagoon,.58*smooth(.62,1,s)+.31*pow(lattice,5));
   return [point,tint(c,.83+.18*rand()),1];
  });
  const path=(n,fx)=>Array.from({length:n},(_,i)=>fx(i/(n-1)));
  const edge=path(41,t=>wing(t,0));
  sweep(edge,[.34,.275,.19,.12,.097,.063,.046,.002],
    (f,a)=>blend(midnight,lilac,.15+.25*cos(a)+.18*sin(19*f)),1,30,124,.1);
  for(const [depth,c] of [[.08,ice],[.17,lagoon],[.965,violet],[.999,ice]]){
   const trim=path(154,t=>wing(t,depth).add(p(0,0,.005)));
   sweep(trim,[.022,.027,.031,.014,.001],c,1,7,170);
  }
  for(let i=0;i<7;i++){
   const q=(i+.41)/7;
   const rib=path(31,s=>wing(q-.12*s/7,s));
   sweep(rib,[.075,.081,.061,.026,.021,.001].map(r=>r*(1.1-q*.63)),(f,a)=>blend(ink,blue,.18+.26*cos(a*4)+.46*f),1,12,68,.062);
   const tip=wing(q-.12/7,1);
   const delta=tip.subtract(wing(q-.12/7,.9));
   sweep([tip.subtract(delta.scale(1.3)),tip,tip.add(delta.scale(.8)).add(p(.12,0,0))],
    [.019,.046,.024,.001],(f)=>blend(ink,lagoon,f),1,12,12);
   if(i===0)continue;
   // A tapering pair of branches of light runs down each fold.
   for(const dir of [-1,1]){
    const branch=path(32,s=>wing(q+.029*dir*(.88-.58*s)+.005*sin(8*s)-.017*s,.195+s*.71));
    sweep(branch,[.002,.021,.011,.019,.002].map(r=>r*(1-q*.32)),(f)=>blend(lagoon,ice,f),1,7,42);
    for(let k=0;k<10;k++){
     const at=wing(q+.046*dir-.016*k/10,.27+.062*k).add(p(0,0,.004));
     const r=(.019+.011*cos(k*3))*(1.14-.46*q);
     oval(at,[r,r*1.38,r],k%3===1?ice:lagoon,side*.24,7,1);
    }
   }
   // Bony thorns break the silhouette of the leading edge.
   const start=wing(q,0);
   sweep([start,start.add(p(.15,.135,-.02)),start.add(p(.32,.26,-.11)),start.add(p(.46,.52,-.14))],
    [.145,.108,.063,.022,.001],f=>blend(midnight,pearl,f*f),1,18,21,.1);
  }
  // The outer ocelli have a dark spot, a turquoise rim and a tiny counterspot.
  for(let i=1;i<=5;i++){
   const center=(i+.89)/7;
   const extent=.15*(1-center)**.50;
   const point=(a,r)=>wing(center+r*.029*cos(a),.39+r*.115*sin(a));
   const c=point(0,0);
   oval(c,[extent,.24*(1-center)**.45,.134*(1-center)**.37],pitch,0,24,1);
   const rim=path(31,t=>point(turn*t,1).add(p(0,0,.031)));
   sweep(rim,[.018,.024,.017,.031,.018],f=>blend(violet,ice,.5+.5*sin(f*turn)),1,8,40);
   oval(c.add(p(.023,-.035,extent*.95)),[.045,.079,.039],ice,0,11,1);
  }
  // A fine scatter of cold stars.
  for(let i=0;i<186;i++){
   const t=.12+.827*rand(), s=.03+.89*rand(), r=.007+.017*rand()**3;
   const q=wing(t,s).add(p(0,0,.002));
   oval(q,[r,r*.93,r],i%4?lagoon:ice,0,5,1);
  }
  await finish("Pectoral fin");
 }

 begin();
 for(const side of [-1,1]){
  const p=(x,y,z)=>v(x*side,y,z);
  const tilt=.35*side;
  const at=p(.89,3.27,1.77);
  // Keeled, upswept horns grow from the rolls at either end of the mouth.
  const horn=[p(1.31,2.16,1.39),p(1.43,2.30,1.52),p(1.70,2.74,1.65),
    p(1.73,3.36,1.68),p(2.03,3.86,1.46),p(2.24,4.35,1.22),p(2.15,4.94,1.05)];
  const rad=[.16,.209,.244,.22,.17,.085,.002];
  sweep(horn,rad,(f,a)=>blend(blend(ink,blue,.37+.27*sin(8*a+8*f)),pearl,pow(f,4)),4,43,68,.085);
  for(const [offset,c,width] of [[-.57,lagoon,.022],[.12,ice,.017],[.63,lilac,.046]]){
   const ribbon=horn.map((q,i)=>q.add(p(offset*rad[i],0,sqrt(1-offset**2)*rad[i])));
   sweep(ribbon,[.003,width,.95*width,.43*width,.001],c,4,11,41);
  }
  for(let i=0;i<6;i++){
   const f=i/5;
   const start=p(1.54+.26*f,2.56+f*.87,1.59);
   sweep([start,start.add(p(.29,.09,-.04)),start.add(p(.52+.18*f,.33,-.34))],
    [.152,.10,.003],t=>blend(midnight,lilac,t),4,17,16,.073);
  }
  oval(at.add(p(.022,.015,-.108)),[.63,.382,.36],blue,tilt,41,4);
  oval(at,[.55,.34,.32],pitch,tilt,40,4);
  oval(at.add(p(-.027,-.031,.156)),[.428,.237,.266],gold,tilt,36,2);
  const brow=[p(.034,3.07,1.941),p(.386,3.303,2.03),p(.98,3.58,1.842),
    p(1.32,3.84,1.625),p(1.6,4.22,1.35),p(1.64,4.51,1.18)];
  sweep(brow,[.055,.15,.19,.134,.064,.002],(t,a)=>blend(midnight,lilac,.42+.28*cos(4*a-9*t)),4,29,44,.08);
  sweep(brow.map((q,i)=>q.add(p(0,.007,[.05,.14,.18,.12,.062,0][i]))),
    [.003,.047,.025,.008,.001],f=>blend(ice,lagoon,f),4,9,33);
  for(let i=0;i<5;i++){
   const f=i/4, pt=p(.68+.153*i,2.89+.34*f,1.988-.23*f);
   sweep([pt,pt.add(p(.206,.04,.052)),pt.add(p(.394,.216,-.123))],[.055,.053,.003],blue,4,16,15,.1);
   oval(pt,[.021,.021,.022],ice,0,10,4);
  }
  // A second row of recessed, smaller eyes.
  for(let i=0;i<3;i++){
   const f=i/2, r=.087-.021*f;
   const spot=p(1.325+.091*i,3.24+.119*i,1.92-.118*f);
   oval(spot,[r*1.33,r*1.34,r],ink,0,17,4);
   oval(spot.add(p(0,0,.061)),[r,r,r],gold,tilt,14,2);
  }
  for(let i=0;i<5;i++){
   const start=p(.26+.192*i,3.4+.024*i,1.22-.133*i);
   const reach=.81+.29*sin(.68*i);
   sweep([start,start.add(p(.15,.44,-.21)),start.add(p(.38,reach,-.6)),start.add(p(.42,reach+.43,-1.16))],
    [.23,.178,.12,.055,.002],(f)=>blend(midnight,blue,f),4,19,28,.091);
  }
  // Spines along the back follow the narrowing body down into the pool.
  for(let i=0;i<6;i++){
   const base=skull(.34+i*.084,PI/2+side*.43);
   sweep([base,base.add(p(.37,.26,-.39)),base.add(p(.55,.21,-.92))],
    [.22,.142,.002],(f)=>blend(midnight,lilac,f),4,18,16,.092);
  }
  for(let i=0;i<7;i++){
   const a=PI/2+.20*side;
   const base=skull(.165+.02*i,a);
   oval(base,[.083,.077,.12],blue,tilt,17,4);
   oval(base.add(p(0,.06,.069)),[.041,.037,.044],ice,tilt,13,4);
  }
 }
 await finish("Sunstone eyes and horns");

 begin();
 // The hung lights are enclosed by curved, thorn-tipped cages.
 function light(stem,size,mode){
  const tip=stem.at(-1);
  const r=size;
  sweep(stem,[.54*r,.225*r,.152*r,.138*r,.225*r],
   (t,a)=>blend(ink,lagoon,.32+.24*cos(a*5)+.38*t),mode,16,47,.09,f=>f);
  const centre=tip.add(v(0,-1.12*r,0));
  oval(centre,[r,1.39*r,r],[.013,.484,.84,.85],0,24,mode,1);
  oval(centre.add(v(0,-.25*r,.49*r)),[.65*r,r,.63*r],[.37,.95,1.32,1.37],0,18,mode,1);
  for(let i=0;i<6;i++){
   const a=turn*i/6;
   const u=(x,y)=>tip.add(v(r*x*cos(a),r*y,r*x*sin(a)));
   sweep([u(.04,.82),u(.65,0),u(1.03,-1),u(.83,-1.85),u(.21,-2.96)],
    [.34*r,.25*r,.12*r,.055*r,.001],t=>blend(blue,ink,t),mode,9,17,.075,1);
  }
  sweep([tip,tip.add(v(0,-2.76*r,0)),tip.add(v(0,-3.5*r,0))],[.084*r,.146*r,.003],ice,mode,9,11,0,1);
 }
 light([v(0,3.51,1.26),v(0,4.21,1.07),v(-.05,4.87,1.19),
   v(-.09,5.19,1.92),v(0,4.98,2.52),v(.08,4.47,2.7)],.197,5);
 for(const side of [-1,1]){
  const p=(x,y,z)=>v(x*side,y,z);
  for(let i=0;i<3;i++){
   const k=i*.54;
   light([p(1.32+k*.21,2.23,1.35),p(1.34+k*.51,1.77+k*.43,1.76-k*.34),
    p(1.57+k*.72,1.4+k*.15,1.94-k*.39),p(1.51+k*1.01,.86+k*.4,1.87-k*.46),
    p(1.41+k*1.17,.51+k*.58,1.69-k*.57)],.093+.039*(i===1),3);
  }
  for(let i=0;i<6;i++){
   const k=(i+.25)/6;
   const start=skull(.116,1.5*PI+side*k*.84);
   sweep([start,start.add(p(.18,-.33,.08)),start.add(p(.17+.112*k,-.715+.12*sin(3*i),-.084)),start.add(p(.016,-1.06-.25*sin(6*k),-.39))],
    [.057,.041,.024,.017,.002],t=>blend(ink,lagoon,t),7,12,23,.084,f=>f);
  }
 }
 await finish("Fishing lights");
 const motion=new BABYLON.Vector4();
 function animate(t,surge){
  const beat=t*info.bpm/60;
  const stroke=turn*beat/8+.43*sin(t*.82);
  const gape=pow(max(0,cos(beat*PI/8)),8);
  const bite=pow(max(0,cos(beat*PI/8-.68)),11);
  body.position.y=.103*sin(stroke+.29)+.14*surge;
  body.position.z=.11*cos(stroke-.71)+.18*bite;
  body.rotation.z=.053*sin(1.06*t);
  body.rotation.x=.046*cos(stroke)+.059*bite;
  material.setVector4("motion",motion.set(t,surge,stroke,.125*sin(stroke*1.37)+.29*gape-.23*bite));
 }
 animate(0,0);
 return {root,triangles,animate};
}
