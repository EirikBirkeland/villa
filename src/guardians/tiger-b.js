// The black tiger comes up with the broken ends of its fetters still hanging.
export const info = { name: "The Cinder King", track: "Break the Iron Crown", bpm: 163, color: "#ff642a" };

const { PI, sin, cos, abs, max, min, sqrt, exp } = Math;
const tau = 2 * PI;
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world,worldViewProjection;
uniform vec3 eyePosition;
uniform float clock;
varying vec3 stone,N,V;
varying vec4 tint;
varying vec2 detail;
void main() {
 vec3 p=position;
 if(color.a>4.5){
  float t=fract(uv.x+clock*(.57+.23*sin(uv.x)));
  p.x+=.135*sin(uv.x*9.+t*5.)+.33*t*sign(p.x);
  p.z+=.12*cos(uv.x+t*4.);
  p.y+=1.205*t;
 }else if(color.a>3.5){
  float u=uv.y, h=clock*5.+uv.x;
  p.x+=u*(.09*sin(h+6.*u)+.042*sin(2.*h-6.*u));
  p.y+=u*u*(.17*sin(1.7*h)+.08*cos(h));
  p.z+=u*.059*cos(h*1.1+u*5.);
 }
 stone=p;
 N=mat3(world)*normal;
 V=eyePosition-(world*vec4(p,1.)).xyz;
 detail=uv;
 tint=color;
 gl_Position=worldViewProjection*vec4(p,1.);
}
`;

const fragmentSource = `
precision highp float;
uniform float pulse,clock;
varying vec3 stone,N,V;
varying vec4 tint;
varying vec2 detail;
float hash(vec3 p){
 p=fract(p*.1031);
 p+=dot(p,p.zyx+31.32);
 return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec3 a=vec3(1.,0.,0.);
 return mix(mix(mix(hash(i),hash(i+a),f.x),mix(hash(i+a.yxz),hash(i+a.xxy),f.x),f.y),
 mix(mix(hash(i+a.yyx),hash(i+a.xyx),f.x),mix(hash(i+a.yxx),hash(i+1.),f.x),f.y),f.z);
}
void main(){
 vec3 v=normalize(V),n=normalize(N);
 if(dot(v,n)<0.) n=-n;
 vec3 r=reflect(-v,n);
 float edge=pow(1.-max(0.,dot(n,v)),3.);
 float light=dot(n,normalize(vec3(-.43,.85,.6)));
 float glint=pow(max(0.,dot(r,normalize(vec3(-.48,.66,.41)))),53.);
 float shelf=smoothstep(.38,.45,r.y)-smoothstep(.5,.83,r.y);
 float fleck=hash(floor(stone*740.));
 float grain=noise3(stone*16.)+.37*noise3(stone*78.);
 vec3 c=tint.rgb;
 if(tint.a>4.5){
  float t=fract(detail.x+clock*(.57+.23*sin(detail.x)));
  if(t>.956||t<.04) discard;
  c=vec3(2.1,.45,.043)*sin(t*3.1416);
 }else if(tint.a>2.5 && tint.a<3.5){
  // Sapphire facets over a continuous iris. Refract the view just under the cut.
  vec2 p=detail+refract(-v,n,.68).xy*.075;
  float a=atan(p.y,p.x+.00001);
  float rad=length(p);
  float fade=1.-smoothstep(.02,.14,fwidth(a));
  float fibres=.52+(.27*sin(a*91.+sin(16.*rad))+.16*sin(a*64.-17.*rad)+.11*sin(113.*a))*fade;
  float slit=abs(p.x)*(3.74+.66*(pulse-.87)+.39*cos(clock*1.52))+1.42*p.y*p.y;
  float flare=pow(max(0.,cos(a*16.+rad*3.)),4.);
  float green=(.21+fibres*1.16+.7*flare)*(.55+c.x)*pulse;
  c=mix(vec3(.04,1.07,.78),vec3(.01,.24,.97),rad*rad)*green*(1.-smoothstep(.59,1.,rad));
  c+=vec3(.76,1.56,1.14)*exp(-abs(slit-1.)*4.7)*(.65+fibres);
  c=mix(vec3(.001,.004,.013),c,smoothstep(.93,1.01,slit));
  c+=vec3(.41,.85,1.)*(.44*edge+.08*shelf+3.*glint);
  c+=vec3(1.6,2.5,3.)*(1.-smoothstep(.06,.085,length(detail-vec2(-.19,.36))));
  c+=vec3(.51,.73,.86)*(1.-smoothstep(.02,.038,length(detail-vec2(-.123,.227))));
  float lid=exp(-pow(abs(21.*sin(clock*.367-.31)),2.));
  c=mix(c,vec3(.009,.007,.012),smoothstep(1.1,1.17,abs(detail.y-.13*detail.x)+1.25*lid));
 }else if(tint.a>1.5){
  float flow=noise3(stone*5.-vec3(0.,clock*2.,0.));
  float streaks=noise3(stone*vec3(18.,5.,18.)+vec3(0.,-clock*4.,0.));
  float heat=clamp(.94-abs(detail.x)+.43*(flow-.5)+.36*(grain-.6),0.,1.);
  if(tint.a>3.5) heat=clamp(1.14-1.21*detail.y+.82*(flow-.5)+.53*(streaks-.5),0.,1.);
  c=(vec3(.39,.008,.002)+vec3(2.6,.24,.006)*heat+vec3(.35,1.71,.24)*pow(heat,3.))*pulse*c;
  c+=vec3(1.56,1.91,.43)*pow(streaks,4.)*heat;
 }else{
  float sheen=tint.a;
  float shine=(.18*edge+.1*shelf+.68*glint)*sheen;
  float vein=sin(12.*stone.x+25.*stone.z+11.*stone.y+grain*3.);
  c*=max(.19,.49+.66*light)*(.66+.37*grain+.15*fleck+.065*vein);
  c+=vec3(.26,.39,.63)*shine*(.39+.91*grain);
  c+=vec3(1.,.36,.11)*sheen*(.045*pow(max(0.,dot(r,vec3(.69,.32,.61))),7.)+.06*edge);
  c+=vec3(.053,.012,.002)*pow(max(0.,-n.y),3.)*sheen;
  // The shackles carry a stronger polished reflection than the rock.
  if(sheen>.89) c+=vec3(.65,.34,.043)*pow(max(0.,dot(r,normalize(vec3(.37,.61,.46)))),17.);
 }
 gl_FragColor=vec4(c,1.);
}
`;

// The fourth component is the amount of specular reflection for solid
// surfaces. Values 2–5 select lava, crystal, flame and airborne embers.
const basalt=[.029,.034,.049,.67], coal=[.008,.007,.012,.24], slate=[.079,.087,.118,.84];
const ash=[.32,.29,.24,.53], ivory=[.94,.78,.53,.41], gold=[.88,.42,.08,1.1];
const copper=[.38,.092,.021,.91], iron=[.105,.092,.086,1.13], gum=[.113,.011,.009,.18];
const lava=[1,.92,.73,2], fire=[1,.65,.48,4];

function spline(points,u) {
 const k=u*(points.length-1), i=min(points.length-2,Math.floor(k)), t=k-i;
 const a=points[max(0,i-1)],b=points[i],c=points[i+1],d=points[min(i+2,points.length-1)];
 return b.map((x,j)=>x+.5*t*((c[j]-a[j])+t*(2*a[j]-5*x+4*c[j]-d[j]+t*(3*(x-c[j])+d[j]-a[j]))));
}

export async function buildGuardian(scene) {
 const {Vector3:V,VertexData,Mesh,ShaderMaterial,TransformNode}=BABYLON;
 const material=new ShaderMaterial("Volcanic glass",scene,{vertexSource,fragmentSource},{
  attributes:["position","normal","color","uv"],
  uniforms:["world","worldViewProjection","eyePosition","pulse","clock"]
 });
 material.backFaceCulling=false;
 const joint=(name,parent,x=0,y=0,z=0)=>{
  const node=new TransformNode(name,scene);
  node.parent=parent;
  node.position.set(x,y,z);
  return node;
 };
 let seed=139;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const root=joint(info.name,null), body=joint("Chest",root), head=joint("Skull",body,0,3.83,.44);
 root.setEnabled(false);
 const jaw=joint("Mandible",head,0,-.84,.57), moves=[];
 // Let the browser render between stages of the carving.
 const pause=()=>globalThis.scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0));
 const batches=new Map();
 const batch=node=>{
  if(!batches.has(node)) {
   const data=new VertexData();
   for(const key of ["positions","indices","normals","uvs","colors"]) data[key]=[];
   batches.set(node,data);
  }
  return batches.get(node);
 };
 // All moving parts use coordinates local to their joint. Each has one draw.
 function point(data,p,c,tone,u,v) {
  data.positions.push(p.x,p.y,p.z);
  data.colors.push(c[0]*tone,c[1]*tone,c[2]*tone,c[3]);
  data.uvs.push(u,v);
 }
 function skin(parent,rows,sides,c,section) {
  const d=batch(parent);
  for(let i=0;i<=rows;i++) {
   const t=i/rows, row=section(t);
   const first=d.positions.length/3;
   for(let j=0;j<sides;j++) {
    const a=tau*j/sides;
    const [p,tone=1,u=0,v=t]=row(a,j);
    point(d,p,c,tone,u,v);
    if(!i) continue;
    const k=first+j, l=first+(j+1)%sides;
    d.indices.push(k-sides,k,l-sides,l-sides,k,l);
   }
  }
 }
 // Cross-sections specify x, height, depth, half-width and half-depth.
 function loft(node,c,rows,sides=48,flute=.012) {
  skin(node,(rows.length-1)*4,sides,c,t=>{
   const [x,y,z,w,h]=spline(rows,t);
   return a=>{
    const r=1+flute*(cos(13*a+3*t)+.35*sin(29*a-6*t));
    return [new V(x+w*sin(a)*r,y,z+h*cos(a)*r),.63+.47*t+.09*cos(13*a+3*t)];
   };
  });
 }
 function oval(node,c,x,y,z,w,h,d,tilt=0,sides=26) {
  skin(node,Math.ceil(sides*.56),sides,c,t=>{
   const r=sin(PI*t),b=-h*cos(PI*t);
   return a=>[new V(x+w*r*sin(a)*cos(tilt)-b*sin(tilt),y+w*r*sin(a)*sin(tilt)+b*cos(tilt),z+d*r*cos(a)),.62+.52*t];
  });
 }
 // Transport a fluted, elliptical section around a curved spine. The first axis
 // follows the plane of the face, so even the broadest stripes wrap the skull.
 function carve(node,c,path,depth=1,sides=12,res=4,flute=0) {
  const n=(path.length-1)*res, phase=random()*6;
  let front=V.Forward();
  skin(node,n,sides,c,t=>{
   const [x,y,z,r]=spline(path,t);
   const p=new V(x,y,z);
   const tangent=V.FromArray(spline(path,min(1,t+.001))).subtract(V.FromArray(spline(path,max(0,t-.001)))).normalize();
   if(abs(V.Dot(front,tangent))>.995) front=V.Up();
   const across=V.Cross(front,tangent).normalize();
   front=V.Cross(tangent,across).normalize();
   return a=>{
    const radius=max(.0001,r)*(1+flute*(cos(a*7+t*2)+.33*sin(a*13-t*3)));
    const at=p.add(across.scale(radius*sin(a))).add(front.scale(radius*depth*cos(a)));
    return [at,.91+.16*cos(7*a+t*2),c===fire?phase:sin(a)];
   };
  });
 }
 function stripe(node,path) {
  carve(node,coal,path.map(([x,y,z,r])=>[x,y,z,r*1.27]),.54,16);
  carve(node,lava,path.map(([x,y,z,r])=>[x,y,z+r*.36+.003,r*.89]),.61,16);
 }
 function eye(node,side) {
  const data=batch(node);
  // Stagger the pavilion rings. Every triangle has its own polished normal.
  const corner=(r,i)=>{
   const a=tau*i/28,x=r*cos(a),y=r*sin(a);
   return [new V(side*.714+.359*x,.225+side*.124*x+.194*y*(1-.32*abs(x)),1.214-.105*side*x+.158*sqrt(max(0,1-r*r))),x,y];
  };
  function cut(...tri) {
   const start=data.positions.length/3, shade=.18+.53*random();
   for(const [p,u,v] of tri) point(data,p,[1,1,1,3],shade,u,v);
   data.indices.push(start,start+1,start+2);
  }
  const rings=[0,.23,.46,.68,.86,.96,1];
  for(let j=1;j<rings.length;j++) for(let i=0;i<28;i++) {
   const k=i+j*.5;
   const a=corner(rings[j-1],k-.5),b=corner(rings[j-1],k+.5),c=corner(rings[j],k),d=corner(rings[j],k+1);
   if(j>1) cut(a,b,c);
   cut(b,d,c);
  }
 }
 // Skull, whisker pads and the bridge of the nose.
 const skull=[[0,-1.28,-.19,.04,.03],[0,-1.12,-.07,1.05,.68],[0,-.67,.04,1.46,1.02],[0,.02,.02,1.67,1.17],[0,.67,-.02,1.54,1.16],[0,1.16,-.1,1.15,.99],[0,1.43,-.19,.68,.68],[0,1.53,-.22,.02,.02]];
 loft(head,basalt,skull,100);
 loft(head,slate,[[0,-.6,1.53,.26,.17],[0,-.31,1.55,.49,.45],[0,.17,1.27,.34,.31],[0,.58,1.08,.26,.18],[0,.91,1,.025,.02]],58);
 // Dark palate with a red reflected glow below the teeth.
 oval(head,coal,0,-1.11,1.03,.875,.711,.5,0,46);
 oval(head,gum,0,-.889,1.555,.79,.19,.394,0,36);
 loft(head,coal,[[0,-.64,2,.012,.018],[0,-.53,2.027,.19,.135],[0,-.37,1.991,.447,.194],[0,-.246,1.968,.39,.166],[0,-.191,1.957,.033,.02]],64);
 for(const side of [-1,1]) {
  const s=side;
  const line=(c,path,...args)=>carve(head,c,path.map(([x,...rest])=>[x*s,...rest]),...args);
  const mark=path=>stripe(head,path.map(([x,...rest])=>[x*s,...rest]));
  oval(head,ash,.42*s,-.621,1.64,.55,.374,.414,s*.19,48);
  oval(head,coal,.24*s,-.391,2.135,.127,.055,.032,s*.38,30);
  line(copper,[[.11,-.433,2.155,.002],[.2,-.352,2.164,.016],[.302,-.313,2.142,.022],[.388,-.348,2.097,.004]],1,8);
  line(coal,[[.004,-.56,2.034,.023],[.03,-.828,1.952,.04],[.285,-.978,1.889,.064],[.616,-.957,1.821,.063],[.921,-.692,1.567,.018]]);
  // Narrow incised folds along the bridge of the nose.
  for(let i=0;i<3;i++){
   const x=.232-i*.026, y=-.1+i*.08, z=1.783-.078*i;
   line(basalt,[[.032,y+.041,z+.013,.001],[x*.64,y,z,.019],[x,y-.011,z-.026,.018],[x*1.48,y+.016,z-.12,.001]],1,9);
  }
  for(let row=0;row<3;row++) for(let i=0;i<5;i++){
   const x=.29+i*.125+.035*row,y=-.55-.108*row+.067*i/4+.019*sin(i);
   const dx=x-.42,dy=y+.621;
   const rx=(dx*cos(.19)+dy*sin(.19))/.55, ry=(dy*cos(.19)-dx*sin(.19))/.374;
   const z=1.64+.414*sqrt(max(.02,1-rx*rx-ry*ry));
   oval(head,coal,x*s,y,z,.032,.022,.025,s*.43,10);
   if(i===3||i===4){
    const bend=(row*2+i-5)*.092;
    line(i===4?ivory:gold,[[x,y,z,.011],[1.14,y+.023-bend*.54,z+.126,.008],[1.63,y-.044-bend*1.25,z-.035,.006],[1.876+random()*.35,y-.211-bend*1.77,z-.368,.0002]],1,7,6);
   }
  }
  await pause();
  if(scene.isDisposed) return null;
  // Sabres, incisors and cheek teeth.
  line(ivory,[[.546,-.855,1.665,.133],[.589,-1.071,1.775,.159],[.604,-1.419,1.826,.105],[.564,-1.736,1.786,.05],[.481,-1.913,1.702,.001]],.84,34,6,.027);
  for(let i=0;i<3;i++){
   const x=.066+.131*i,y=-1.064-.016*i;
   line(ivory,[[x,-.91,1.74,.061],[x,y,1.851,.073],[x,y-.094,1.845,.023]],.89,14);
   line(ivory,[[.765,-.841,1.524-i*.185,.095],[.766,-1.079,1.493-i*.185,.076],[.74,-1.235,1.427-i*.185,.001]]);
  }
  oval(head,coal,.719*s,.24,1.042,.555,.331,.215,.29*s,48);
  eye(head,s);
  line(coal,[[.326,.046,1.329,.011],[.469,.292,1.353,.03],[.839,.462,1.216,.065],[1.231,.42,1.004,.094],[1.427,.589,.68,.01]],1.2,20);
  line(slate,[[.176,.258,1.282,.08],[.443,.399,1.338,.129],[.792,.61,1.183,.2],[1.227,.765,.87,.196],[1.562,1.014,.346,.005]],1.06,26,6,.05);
  mark([[.26,.357,1.414,.001],[.44,.486,1.436,.055],[.826,.688,1.36,.082],[1.203,.806,1.049,.064],[1.497,.954,.492,.001]]);
  line(ash,[[.377,.113,1.3,.002],[.531,-.015,1.31,.057],[.915,.005,1.188,.098],[1.258,.252,.868,.127],[1.618,.293,.528,.006]],1.05,18,6,.04);
  line(coal,[[.363,.12,1.311,.028],[.491,-.068,1.38,.054],[.651,-.212,1.434,.066],[.829,-.325,1.472,.001]],1.05,14);
  // The three bars above the eyes meet along the centre line.
  mark([[0,.74,1.183,.086],[.276,.828,1.137,.071],[.577,.953,1.011,.035],[1.023,1.069,.726,.003]]);
  mark([[0,1.038,1.004,.076],[.316,1.125,.925,.092],[.61,1.213,.739,.062],[.927,1.255,.398,.001]]);
  mark([[0,1.313,.723,.05],[.198,1.351,.651,.068],[.455,1.406,.425,.038],[.717,1.389,.111,.001]]);
  // Tufts form a jagged cheek ruff, with lava running down each ridge.
  for(let i=0;i<6;i++){
   const y=.536-i*.253,x=1.982+.23*sin(i*.86),z=.792-i*.013;
   line(i<3?basalt:i===3?slate:ash,[[.906,y-.11,.64,.289],[1.264,y-.068,z,.318],[x*.828,y-.072-i*.031,.603,.224],[x,y+.063-.101*i,.194,.004]],1.09,23,5,.075);
   if(i<5)mark([[.959,y-.258,1.092,.001],[1.277,y-.129,z+.332,.095],[x*.808,y-.062-.024*i,.841,.111],[x*.936,y+.021-i*.075,.507,.064],[x,y+.064-.101*i,.213,.001]]);
   for(let k=0;k<3;k++) {
    const dy=.16*random();
    line(i<3?slate:ash,[[1.356,y-.12+dy,.712,.079],[x*.85,y-.116+dy-i*.03,.67,.085],[x+.041+random()*.1,y-.066+dy-.129*i,.221,.001]],1.23,10,3,.088);
   }
  }
  // Rounded feline ears with a raised rim, folded inner cartilage and a gold hoop.
  const ear=joint("Ear",head,s*1.12,.929,-.245);
  oval(ear,basalt,s*.223,.239,-.058,.467,.699,.244,-s*.684,48);
  oval(ear,ash,s*.302,.348,-.257,.19,.265,.067,-s*.628,34);
  oval(ear,copper,s*.238,.286,.041,.362,.514,.162,-s*.665,44);
  oval(ear,coal,s*.23,.207,.079,.283,.467,.152,-s*.557,38);
  carve(ear,ash,[[-s*.164,-.094,.14,.085],[s*.18,.327,.22,.064],[s*.449,.603,.169,.001]],1,18,6,.1);
  for(let i=0;i<2;i++){
   const hoop=[];
   for(let j=0;j<=24;j++) hoop.push([s*(.537-.068*i+.13*sin(j*PI/12)),.297-i*.17+.17*cos(j*PI/12),.155-.09*sin(j*PI/12),.028]);
   carve(ear,gold,hoop,1,10,1);
  }
  moves.push((t,surge)=>{ear.rotation.z=s*(.127*sin(1.8*t+s)+.16*sin(15*t)*exp(-12*sin(1.27*t+s)**2)-.36*surge);});
 }
 stripe(head,[[0,.442,1.316,.002],[0,.76,1.186,.093],[0,1.038,1.008,.084],[0,1.303,.743,.073],[0,1.515,.138,.002]]);
 loft(jaw,basalt,[[0,-1.355,.81,.03,.04],[0,-1.196,.815,.474,.391],[0,-.968,.693,.751,.702],[0,-.766,.58,.798,.681],[0,-.611,.36,.502,.464],[0,-.391,.017,.176,.19]],56);
 oval(jaw,ash,0,-1.035,.998,.541,.286,.422,0,52);
 oval(jaw,coal,0,-.766,.69,.792,.221,.718,0,48);
 oval(jaw,gum,0,-.728,.668,.704,.189,.685,0,44);
 oval(jaw,gum,0,-.737,1.244,.51,.094,.171,0,42);
 oval(jaw,[.48,.052,.048,.38],0,-.58,.797,.411,.163,.452,0,46);
 carve(jaw,gum,[[0,-.459,.606,.003],[0,-.421,.821,.019],[0,-.46,1.073,.001]]);
 for(const s of [-1,1]) {
  carve(jaw,gum,[[s*.197,-.739,1.235,.118],[s*.407,-.706,1.168,.146],[s*.604,-.706,.96,.124],[s*.659,-.685,.566,.138],[s*.551,-.664,.295,.066]],1,18);
  carve(jaw,ivory,[[.395*s,-.807,1.068,.108],[.383*s,-.631,1.177,.105],[.343*s,-.412,1.172,.06],[.281*s,-.254,1.134,.002]],.91,24,6,.031);
  for(let i=0;i<3;i++){
   const x=s*(.054+.106*i), y=-.565+.011*i;
   carve(jaw,ivory,[[x,-.751,1.317,.047],[x,-.674,1.35,.058],[x,y-.038,1.356,.051],[x,y,1.347,.026],[x,y+.012,1.341,.001]],.941,16);
   carve(jaw,ivory,[[.654*s,-.778,1.01-i*.22,.1],[.652*s,-.601,1-i*.22,.08],[.608*s,-.448,.915-i*.22,.001]]);
  }
  for(let i=0;i<5;i++){
   const x=s*(.054+.097*i);
   carve(jaw,i%3?ash:slate,[[x,-1.103,1.183,.102],[x*1.118,-1.246,1.151,.093],[x*1.25,-1.53+i*.044,1.128,.001]],1.6,12,4,.073);
  }
 }
 await pause();
 if(scene.isDisposed) return null;
 // Heavy chest, tapering below the water.
 const torso=[[0,-1.85,-1.1,.4,.4],[0,.08,-.961,1.802,1.345],[0,1.73,-.8,2.144,1.764],[0,2.565,-.789,2.11,1.646],[0,3.693,-.721,1.635,1.415],[0,4.323,-.751,1.065,1.143],[0,4.562,-.826,.044,.07]];
 loft(body,basalt,torso,100,.025);

 // The tiger's bars continue across the nape and shoulders. Trace them on
 // the same fluted cross-sections as the anatomy, from spine to flank.
 function dorsalBars(node,sections,rows,depth,radius,flute) {
  for(const s of [-1,1]) for(let i=0;i<rows;i++) {
   const path=[];
   for(let j=0;j<=14;j++){
    const u=j/14,a=PI+s*(.013+1.77*u+.11*sin(i*2.5)*u);
    const t=depth-i*(depth-.201)/(rows-1)-.044*sin(3.15*u)+.022*sin(u*6+.654*i)*u;
    const [x,y,z,w,h]=spline(sections,t);
    const f=1+flute*(cos(13*a+3*t)+.35*sin(29*a-6*t));
    const r=radius*(node===head&&j===0 ? .01 : 1)*(.716+.315*sin(PI*u))*(1-u**3)*(.795+.219*cos(8*u-.84*i));
    path.push([x+w*sin(a)*f,y,z+h*cos(a)*f,r]);
   }
   carve(node,slate,path.map(([x,y,z,r])=>[x,y,z,r*1.38]),.655,14,2,.055);
   carve(node,lava,path.map(([x,y,z,r])=>[x,y,z-r*.41,r*.831]),.89,14,2);
  }
 }
 await pause();
 if(scene.isDisposed) return null;
 dorsalBars(body,torso,9,.799,.133,.025);
 dorsalBars(head,skull,6,.853,.094,.012);
 for(let i=0;i<8;i++){
  const t=.171+.076*i, [,y,z,,h]=spline(torso,t);
  carve(body,basalt,[[0,y-.127,z-h+.111,.131],[0,y+.134,z-h-.111,.178],[0,y+.377,z-h-.231,.141],[0,y+.571,z-h-.26,.001]],1.18,13,5,.124);
 }

 function chain(node,x,y,z,s,count) {
  for(let i=0;i<count;i++){
   const a=i%2===0 ? .31 : 1.55;
   const link=[];
   for(let j=0;j<=32;j++){
    const u=tau*j/32, offset=.156*sin(u);
    link.push([x+s*offset*cos(a),y-.323*i+.238*cos(u),z+offset*sin(a),.049]);
   }
   carve(node,i%4===0?gold:iron,link,1,10,1);
  }
 }
 for(const s of [-1,1]){
  for(let i=0;i<4;i++){
   const y=1.025-i*.447;
   carve(body,i%2?slate:ash,[[s*1.761,y+1.267,.237,.266],[s*1.154,y+.753,.613,.296],[s*.572,y+.327,.886,.247],[0,y,.959,.004]],1.004,22,5,.087);
   stripe(body,[[s*1.56,y+1.115,.512,.004],[s*1.078,y+.699,.928,.059],[s*.658,y+.404,1.118,.087],[0,y,.979,.001]]);
  }
  // Swept fur from the nape fills the interval between the skull and shoulder.
  for(let i=0;i<8;i++){
   const y=4.427-.177*i,z=-.314-.084*i;
   const tip=1.735+.117*i;
   const fur=[[s*.592,y+.124,z,.352],[s*1.172,y,z-.134,.492],[s*(tip-.241),y-.156,z-.393,.399],[s*tip,y-.436,z-.735,.001]];
   carve(body,i%2?slate:basalt,fur,1.322,19,4,.091);
   carve(body,lava,fur.map(([x,y,z,r],j)=>[x,y,z-r*1.338,j?r*.179:.002]),1.18,12,4);
  }
  await pause();
  if(scene.isDisposed) return null;
  // Volcanic ridges flare out from behind the shoulder blades.
  for(let i=0;i<9;i++){
   const x=s*(1.157+.196*i),y=3.65-.073*i-.024*i*i,z=-1.34+.091*i,dx=s*(.623+.091*i),dy=1.416-.149*i;
   const base=[s*(1.24+.024*i),y-.52,z-.107,.492];
   const lock=[base,[x-.146*s,y-.411,z-.186,.532],[x+.47*dx,y+.211*dy,z-.311,.382],[x+.85*dx,y+.48*dy,z-.556,.245],[x+.92*dx,y+.632*dy,z-.716,.001]];
   carve(body,i%3?basalt:slate,lock,1.29,22,5,.088);
   carve(body,lava,lock.map(([a,b,c,r],j)=>[a,b,c-r*1.297,j ? .171*r : .002]),1.239,13,5);
   const spine=[[x,y-.32,z,.418],[x+.63*dx,y+dy*.4,z-.084,.362],[x+.99*dx,y+dy*.79,z-.198,.183],[x+dx,y+dy,z-.415,.001]];
   carve(body,i%3?basalt:slate,spine,1.28,19,5,.134);
   const flare=spine.map(([a,b,c,r],j)=>[a+j*.034*s,b+j*j*.069,c-.094,r*.982]);
   for(let k=0;k<3;k++){
    const [a,b,c,r]=flare[2];
    const h=.453+random()*.443;
    const u=a+s*(k-1)*.235;
    carve(body,fire,[[u,b-.311,c,r],[u+s*.234,b-.028,c-.122,.117],[u+s*.22,b+h*.454,c-.163,.089],[u+s*.228,b+h,c-.2,.001]],.754,12,5,.12);
   }
   for(let k=0;k<13;k++){
    const phase=random()*30, radius=.006+.02*random();
    const a=x+.931*dx+.711*(random()-.5), b=y+dy-.479+.344*random(), c=z+.597*random();
    skin(body,4,6,[1,1,1,5],t=>theta=>[new V(a+radius*sin(PI*t)*sin(theta),b-.059*cos(t*PI),c+radius*sin(PI*t)*cos(theta)),1,phase,t]);
   }
   carve(body,fire,flare,1.13,15,5,.125);
   stripe(body,spine.map(([a,b,c,r])=>[a,b,c+1.27*r,r*.241]));
  }
  await pause();
  if(scene.isDisposed) return null;
  const arm=joint("Shoulder",body,s*1.846,2.612,-.731);
  const wrist=joint("Paw",arm,.713*s,-1.618,1.35);
  const muscle=[[.703*s,-2.08,1.35,.061,.063],[.681*s,-1.668,1.355,.754,.718],[.643*s,-1.11,1.003,.847,.869],[.458*s,-.426,.507,.984,1.067],[.327*s,.219,.056,1.029,1.086],[.213*s,.992,-.136,.787,.836],[.023*s,1.369,-.233,.164,.504],[.008*s,1.372,-.257,.01,.01]];
  loft(arm,basalt,muscle,88,.017);
  for(let i=0;i<5;i++){
   const path=[];
   for(let j=0;j<=18;j++){
    const u=j/18,theta=2.499-3.33*u;
    const progress=.759-.125*i-.146*u+.018*sin(7*u+i*.66);
    const [x,y,z,w,h]=spline(muscle,progress);
    const r=sin(PI*u)**.79*(.112+.035*cos(6*u+1.21*i));
    path.push([x+s*(w-.013)*sin(theta),y,z+(h-.003)*cos(theta),r]);
   }
   // Keep the carved highlight visible around the outside of the shoulder.
   stripe(arm,path);
   carve(arm,lava,path.map(([x,y,z,r],j)=>[x+s*.678*r,y-.021,z,j<10?r*.48:.001]),1,11,2);
   carve(arm,slate,path.map(([a,b,c,d])=>[a,b+.119,c-.079,d*.791]),1.54,14,2,.089);
  }
  const cuff=joint("Shackle",arm,s*.659,-1.366,1.181);
  cuff.rotation.x=-.528;
  loft(cuff,iron,[[0,-.28,0,.64,.722],[0,-.231,0,.872,.902],[0,.217,0,.939,.956],[0,.26,0,.805,.744]],70,.004);
  for(let i=-1;i<=1;i++){
   const torus=[];
   for(let j=0;j<=57;j++) torus.push([(.914+i*.025)*sin(j*PI/28),i*.188,(.944+i*.023)*cos(j*PI/28),i ? .059 : .021]);
   carve(cuff,i?gold:lava,torus,1,12,1);
  }
  for(let i=0;i<16;i++){
   const a=i*PI/8;
   for(const sign of [-1,1]){
    const arc=[];
    for(let k=0;k<=8;k++){
     const angle=a+k*PI/64;
     const v=.143*sign*sin(k*PI/8);
     arc.push([(.932+.139*v)*sin(angle),v,(.956+.119*v)*cos(angle),.016]);
    }
    carve(cuff,gold,arc,1,8,2);
   }
   carve(cuff,copper,[[.892*sin(a),0,.898*cos(a),.099],[.964*sin(a),0,.973*cos(a),.114],[1.04*sin(a),0,1.042*cos(a),.004]],1,7,2);
  }
  await pause();
  if(scene.isDisposed) return null;
  const links=joint("Fetters",arm,1.623*s,-1.254,1.271);
  chain(links,0,0,0,s,9);
  oval(wrist,basalt,0,-.096,.264,.923,.666,.797,0,56);
  for(let j=0;j<4;j++){
   const x=(j-1.5)*.447, y=-.236-.084*abs(x), z=.938-.46*x*x;
   oval(wrist,slate,x,y,z,.307,.442,.508,-.18*x,38);
   carve(wrist,coal,[[x,y+.293,z+.353,.102],[x*1.048,y+.174,z+.476,.19],[x*1.06,y-.08,z+.436,.113]],1,18);
   carve(wrist,ivory,[[x,y+.226,z+.379,.13],[x*1.04,y+.146,z+.558,.163],[x*1.12,y-.102,z+.767,.091],[x*1.15,y-.426,z+.817,.001]],1.07,22,5,.034);
   stripe(wrist,[[x*.75,y+.79,z-.471,.001],[x*.924,y+.574,z-.108,.046],[x*1.013,y+.429,z+.24,.052],[x*1.04,y+.302,z+.399,.002]]);
  }
  moves.push((t,surge)=>{
   const stroke=.5+.5*sin(1.507*t+s*1.6),reach=exp(-18*sin(.481*t+s*.82)**2);
   arm.rotation.x=.008-.184*stroke-.299*reach-.08*surge;
   arm.rotation.z=s*(.042+.064*cos(1.143*t+s)+.263*reach);
   arm.rotation.y=s*(-.035-.115*reach+.043*sin(t));
   wrist.rotation.x=.007+.143*stroke+.238*sin(t*1.507+s*1.6)+.251*reach;
   wrist.rotation.z=-s*.164*sin(1.507*t+s);
   links.rotation.x=-arm.rotation.x+.239*sin(2.83*t+s);
   links.rotation.z=-arm.rotation.z+s*(.316+.119*cos(3.12*t));
  });
 }
 for(const data of batches.values()){
  if(data.indices.length>50000) {
   await pause();
   if(scene.isDisposed) return null;
  }
  VertexData.ComputeNormals(data.positions,data.indices,data.normals);
 }
 for(const [node,data] of batches){
  const mesh=new Mesh(node.name+" carving",scene);
  data.applyToMesh(mesh);
  mesh.material=material;
  mesh.isPickable=false;
  mesh.parent=node;
 }
 function animate(t,surge){
  material.setVector3("eyePosition",scene.activeCamera?.globalPosition??new V(0,1.74,10.4));
  material.setFloat("clock",t);
  material.setFloat("pulse",.861+.264*surge+.099*sin(3.6*t));
  const breath=sin(2.159*t);
  const roar=.96*exp(-((t-6.28)**2))+.83*exp(-((t-23.57)**2))+.94*exp(-((t-41.5)**2));
  body.position.y=.074*breath+.12*surge;
  body.position.z=.053*cos(1.43*t)+.124*surge;
  head.rotation.x=.076+.041*breath-.206*roar-.052*surge;
  head.rotation.y=.112*sin(.964*t)+.084*cos(.564*t);
  head.rotation.z=.044*cos(1.52*t)+.031*sin(4.35*t)*roar;
  head.position.z=.439+.154*roar;
  head.position.y=3.803+.077*breath+.187*roar;
  jaw.rotation.x=-.115+.085*sin(3.59*t)+.467*roar+.193*surge;
  for(const move of moves) move(t,surge);
 }
 animate(0,0);
 return {root,triangles:root.getChildMeshes().reduce((n,m)=>n+m.getTotalIndices()/3,0),animate};
}
