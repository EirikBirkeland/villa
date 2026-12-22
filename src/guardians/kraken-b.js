export const info = { name: "The Prism Magus", track: "Rhapsody in Ink", bpm: 163, color: "#46eee3" };

const { sin, cos, PI } = Math, turn = 2 * PI;
// The coordinates along an arm travel with its suckers and its luminous borders.
// Waves start at the shoulder and grow as they travel towards the tip.
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec2 uv, uv2, uv3;
uniform mat4 world, worldViewProjection;
uniform float time, surge;
uniform vec3 eye;
varying vec3 view, surface, local;
varying vec2 coord, paint;
void main() {
    vec3 p=position, n=normal;
    coord=uv;
    paint=uv3;
    local=position;
    float side=sign(uv2.x), arm=abs(uv2.x), f=uv2.y;
    if(arm>0.5 && arm<5.5){
        // Keep the coils at the very ends intact as the arm sways.
        float bend=f-.55*pow(f,4.)+.28*pow(f,5.);
        float a=1.94*time+arm*2.51-7.8*bend+.82*side;
        float d=smoothstep(0.,1.,f);
        float b=time*1.28+side*1.5+arm*5.-bend*4.;
        float swing=.271+.119*surge;
        p+=d*vec3(side*swing*sin(a),.34*cos(a*1.22)+.24*sin(b),.37*cos(b));
        p.y+=surge*d*(arm<1.5?.33:.16);
        p.xz+=side*d*vec2(.042,.081)*sin(b+1.05*a);
        n.xy+=.10*d*sin(a)*n.yx;
    }
    if(arm>5.5){
        float a=f*28.-time*3.8+side*.67;
        float span=smoothstep(0.,.12,f)*(1.-smoothstep(.83,1.,f));
        p.z+=span*uv.x*(.29*sin(a)+.12*cos(2.*a)+.18*surge);
        p.x+=span*side*.13*uv.x*sin(a-.83);
        n.y-=uv.x*(.65*cos(a)-.56*sin(2.*a));
    }
    surface=mat3(world)*n;
    view=eye-(world*vec4(p,1.)).xyz;
    gl_Position=worldViewProjection*vec4(p,1.);
}`;

const fragmentSource = `
precision highp float;
varying vec3 view, surface, local;
varying vec2 coord, paint;
uniform float time, surge, pulse;
float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
}
float spot(vec2 p, float radius) {
    float r=length(fract(p)-.5);
    return 1.-smoothstep(radius-.045,radius+.045,r);
}
float spec(vec3 R, vec3 d, float gloss) {
    return pow(max(0.,dot(R,normalize(d))),gloss);
}
void main(){
    vec3 V=normalize(view),N=normalize(surface);
    if(dot(V,N)<0.)N=-N;
    vec3 R=reflect(-V,N);
    float rim=pow(1.-max(0.,dot(V,N)),3.);
    float fleck=hash(floor(local.xy*163.+local.z*68.));
    float lit=.205+.51*max(0.,dot(N,normalize(vec3(.38,.85,.64))))+.16*N.y;
    float white=spec(R,vec3(.48,1.,.75),62.)+.42*spec(R,vec3(-1.,.3,-.33),23.);
    vec3 silk=mix(vec3(.04,.24,.42),vec3(.37,.94,1.),N.y*.5+.5);
    float kind=paint.x, u=coord.x,v=coord.y;
    vec3 c=vec3(0.);
    vec3 blue=vec3(.016,.037,.145), violet=vec3(.22,.036,.37);
    vec3 mint=vec3(.05,.99,.85), pink=vec3(1.,.062,.34), amber=vec3(1.,.51,.086);
    float bright=.85+.26*pulse+.63*surge;
    if(kind<1.5){
        // Chromatophores form broken bands across the mantle, then ripple down the arms.
        bool body=kind<.5;
        float a=body?u*2.:u;
        float stripe=body?33.*v-6.*cos(u*2.):v*45.+cos(u)*3.;
        stripe+=1.6*cos(6.*a+v*13.)+.61*sin(12.*a+v*37.);
        float wave=.5+.5*sin(stripe-time*2.5);
        float fold=pow(.5+.5*cos(stripe),5.);
        float light=pow(wave,4.);
        float hue=.5+.5*cos(v*6.+cos(4.*a+5.*v)+time*1.2);
        vec3 accent=mix(mint,pink,hue*hue);
        float flute=.5+.5*cos(a*8.+1.32*cos(15.*v));
        vec2 cells=vec2(a*4.456,v*34.+.49*sin(a*8.));
        float freckle=spot(cells,.14+.082*cos(stripe));
        float grain=spot(3.*cells,.29);
        vec3 base=mix(blue,violet,.42*hue+.35*flute);
        base+=accent*(.15*flute+.24*fold+.10*grain);
        c=base*lit*(.84+.28*fleck);
        c+=accent*(.26*light*flute+.34*freckle+.08*fold)*bright;
        if(!body){
            float band=cos(u);
            c=mix(c,mix(vec3(.36,.046,.21),vec3(1.,.42,.25),wave)*lit,smoothstep(.52,.73,band));
            c+=bright*mint*.64*exp(-1600.*pow(abs(band-.47),2.));
            c+=amber*.75*spot(vec2(3.1831*u,26.*v),.21)*smoothstep(.18,.53,band);
        }
        c+=rim*silk*.36+white*.32;
    } else if(kind<2.5){
        // Fins have a satin edge and branching rays.
        float a=v*100.+1.84*sin(8.*u-v*11.)+2.6*cos(27.*v);
        float ray=.5+.5*cos(a);
        float t=.5+.5*cos(5.*u+3.*sin(v*12.)-time*1.55);
        vec3 dye=mix(pink,mint,t);
        c=mix(blue,violet,ray)*(.13+lit)+dye*(.036+.25*pow(ray,5.)+.12*pow(.5+.5*cos(a*4.),6.));
        c+=.73*bright*dye*smoothstep(.81,1.,u)+.44*amber*smoothstep(.966,.985,u);
        c+=bright*spot(vec2(9.*u,30.*v),.23)*.47*mint*smoothstep(.45,.81,u)+white*.38;
    } else if(kind<3.5){
        // The inner rows of cups darken at the throat.
        c=mix(vec3(.071,.01,.079),vec3(.94,.365,.315),v)*lit;
        c+=vec3(1.,.66,.39)*pow(v,4.)*(.24+.28*bright)+white*.28;
    } else if(kind<4.5){
        // Hammered gold.
        c=vec3(.64,.32,.066)*(.16+lit+rim*.6)*(.86+.24*fleck);
        c+=vec3(1.,.72,.26)*(.38*pow(.5+.5*sin(9.*R.y+1.2*R.x),5.)+1.5*white);
    } else if(kind<5.5){
        c=blue*lit*.57+rim*silk*.18+white*.24+vec3(.002,.006,.022);
        c+=pow(.5+.5*cos(13.*u+sin(21.*v)),6.)*silk*.057;
    } else if(kind<6.5){
        c=mix(mint,amber,paint.y)*bright*(.32+lit+.35*rim);
    } else {
        // Separate the cut surface from the iris. A refracted ray meets the
        // pupil below the crystal, so it shifts as the visitor moves.
        vec3 stone=vec3(coord,paint.y);
        vec3 ray=refract(-V,N,.625);
        vec3 back=stone+ray*max(0.,stone.z+.58);
        float a=atan(back.y,back.x+.00001);
        float flash=pow(.5+.5*sin(12.*a+5.*back.z),6.);
        float facet=hash(floor(N.xy*97.));
        float fire=flash*.5+facet*.34;
        if(kind<7.5){
            vec2 p=coord+vec2(.085,.13)*ray.xy*stone.z;
            p.y+=.048*sin(1.72*time)+.035;
            p.x+=.079*cos(1.15*time);
            float radius=length(p);
            float theta=atan(p.y,p.x+.00001);
            float fibres=.5+.16*(sin(91.*theta+sin(radius*26.))+sin(137.*theta+radius*11.)+sin(41.*theta-radius*13.));
            // The W opens and narrows as the mantle flashes.
            float wave=.15*cos(p.x*7.)+.20*p.x*p.x;
            float pupil=pow(abs(p.x)/.824,6.)+pow(abs(p.y-wave)/(.20+.069*surge+.045*sin(time*2.)),2.);
            float ring=exp(-.87*abs(pupil-1.));
            vec3 iris=mix(vec3(1.,.29,.014),vec3(1.,.91,.17),fibres);
            iris*=.22+fibres*.54+fire+.29*ring;
            iris=mix(iris,mint*(.21+fire+fibres*.61),smoothstep(.48,.82,radius));
            iris*=1.-.88*smoothstep(.79,.998,radius);
            c=mix(vec3(.003,.005,.021),iris*bright,smoothstep(.88,1.1,pupil));
            c+=.096*fire+ring*amber*.18;
        }else{
            vec3 crystal=kind<8.5?vec3(.89,.025,.27):vec3(.018,.65,1.);
            float glow=pow(max(0.,1.-length(coord)),2.);
            c=crystal*(.11+fire*1.7+glow*1.95)*bright;
            c+=mix(mint,pink,.5+.5*cos(11.*a+time*3.))*flash*.41;
            c+=glow*bright;
        }
        c+=silk*rim*.46+vec3(.71,.95,1.)*(white*1.82+spec(R,vec3(-.51,1.,.34),185.)*2.);
    }
    gl_FragColor=vec4(max(c,vec3(.001)),1.);
}`;

// A luminous tracing behind each floating stone. The two dials turn
// in opposite directions, and the radial lines lengthen on the downbeat.
function starlight(scene) {
    const vertexSource = `
    precision highp float;
    attribute vec3 position;
    uniform mat4 worldViewProjection;
    varying vec2 p;
    void main(){
        p=position.xy;
        gl_Position=worldViewProjection*vec4(position,1.);
    }`;
    const fragmentSource = `
    precision highp float;
    uniform float time, surge;
    varying vec2 p;
    void main(){
        float r=length(p);
        float a=atan(p.y,p.x+.00001);
        vec3 dye=vec3(.09,.71,1.);
        float path=.74+.062*sin(8.*a+time);
        float lobe=exp(-92.*abs(r-path));
        float rays=pow(.5+.5*cos(24.*a-1.6*time),16.);
        float ring=exp(-115.*abs(r-.559));
        float dust=exp(-24.*abs(r-.84))*pow(.5+.5*sin(48.*a+time),7.);
        float glint=pow(.5+.5*cos(3.*a-time*4.),11.);
        float power=.56*exp(-5.2*r*r)+.22*exp(-9.*abs(r-.58));
        power+=.55*ring+.51*lobe+.72*dust;
        power+=rays*exp(-abs(r-.69)*(21.-7.*surge))*.5;
        power*=.78+.64*surge+.62*glint;
        gl_FragColor=vec4(dye*power,1.);
    }`;
    const halo=new BABYLON.ShaderMaterial("Veil of light", scene, {vertexSource,fragmentSource}, {
        attributes:["position"],uniforms:["worldViewProjection","time","surge"],needAlphaBlending:true
    });
    halo.alphaMode=BABYLON.Engine.ALPHA_ADD;
    halo.backFaceCulling=false;
    return halo;
}

export async function buildGuardian(scene) {
    const { TransformNode, Vector3: V, VertexData, Mesh, ShaderMaterial } = BABYLON;
    const v = (x,y,z) => new V(x,y,z);
    const joint = (name, parent, position = V.Zero()) => {
        const node = new TransformNode(name, scene);
        node.parent = parent;
        node.position.copyFrom(position);
        return node;
    };
    const root = joint(info.name, null);
    root.setEnabled(false);
    const head = joint("Cuttlefish", root);
    const mat = new ShaderMaterial("Opal and silk", scene, { vertexSource, fragmentSource }, {
        attributes: ["position","normal","uv","uv2","uv3"],
        uniforms: ["world","worldViewProjection","eye","time","surge","pulse"]
    });
    mat.backFaceCulling = false;
    const [body, arm, fin, cup, gold, ink, light, eye, ruby, sapphire] = [0,1,2,3,4,5,6,7,8,9];

    // Build each set of moving parts into one vertex buffer.
    let data;
    function start(){
        data = new VertexData();
        data.positions=[]; data.uvs=[]; data.uvs2=[]; data.uvs3=[]; data.indices=[];
    }
    function finish(parent,name){
        const mesh = new Mesh(name,scene);
        data.normals=[];
        VertexData.ComputeNormals(data.positions,data.indices,data.normals);
        data.applyToMesh(mesh);
        mesh.isPickable=false;
        mesh.material=mat;
        mesh.parent=parent;
    }
    function point(p,kind,u,w,id=0,f=0,extra=0){
        data.positions.push(p.x,p.y,p.z);
        data.uvs.push(u,w);
        data.uvs2.push(id,f);
        data.uvs3.push(kind,extra);
    }
    function grid(rows,sides,put) {
        const first=data.positions.length/3;
        for(let i=0;i<=rows;i++){
            for(let j=0;j<=sides;j++){
                put(i/rows,j/sides,i,j);
                if (i && j) {
                    const k=first+i*(sides+1)+j;
                    data.indices.push(k-1,k,k-1-sides,k-1-sides,k-2-sides,k-1);
                }
            }
        }
    }
    function oval(kind,centre,rx,ry,rz,tilt=0,extra=0,size=16){
        grid(size,2*size,(f,u)=>{
            const r=sin(f*PI), x=rx*r*sin(u*turn), y=-ry*cos(f*PI), z=rz*r*cos(u*turn);
            point(centre.add(v(x*cos(tilt)-y*sin(tilt),y*cos(tilt)+x*sin(tilt),z)),kind,u*turn,f,0,0,extra);
        });
    }
    function crystal(kind,centre,rx,ry,rz,tilt=0,sides=12){
        const rings=kind===eye?[0,.38,.65,.827,.94,1,.86,0]:[0,.44,.82,1,.74,0];
        const layers=rings.map((radius,i)=>Array.from({length:sides},(_,j)=>{
            const a=(j+(i%2)*.5)*turn/sides;
            const x=radius*cos(a), y=radius*sin(a);
            const z=(i>rings.length-3?-1:1)*Math.sqrt(1-radius**2);
            return [centre.add(v(rx*x*cos(tilt)-ry*y*sin(tilt), ry*y*cos(tilt)+rx*x*sin(tilt),rz*z)),kind,x,y,0,0,z];
        }));
        function face(a,b,c){
            const i=data.positions.length/3;
            for(const p of [a,b,c]) point(...p);
            data.indices.push(i,i+1,i+2);
        }
        for(let i=1;i<layers.length;i++){
            const a=layers[i-1],b=layers[i];
            for(let j=0;j<sides;j++){
                const k=(j+1)%sides;
                if (i>1) face(a[j],a[k],b[i%2?j:k]);
                if (i<layers.length-1) face(b[k],b[j],a[i%2?k:j]);
            }
        }
    }
    // The transverse axis on each arm follows its tangent, keeping the
    // double row of cups facing outwards through the curl.
    function sweep(kind,control,radii,sides=14,step=5,id=0){
        const path=BABYLON.Curve3.CreateCatmullRomSpline(control,step).getPoints();
        const last=path.length-1;
        let along,up,front,radius,centre;
        const sections=[];
        grid(last,sides,(f,u,i,j)=>{
            if(!j){
                centre=path[i];
                along=path[Math.min(i+1,last)].subtract(path[Math.max(i-1,0)]).normalize();
                up=V.Cross(along,front || v(0,0,1)).normalize();
                front=V.Cross(up,along).normalize();
                const k=Math.min(Math.floor(f*(radii.length-1)),radii.length-2);
                radius=radii[k]+(radii[k+1]-radii[k])*(f*(radii.length-1)-k);
                const twist=id ? .54*sin(f*10.+id)+.18*id : 0;
                sections.push({centre,along,up,front,radius,twist,f});
            }
            const a=u*turn, theta=a+sections[i].twist;
            const r=radius*(1+.023*sin(7*a+f*8));
            point(centre.add(front.scale(cos(theta)*r)).add(up.scale(sin(theta)*r)),kind,a,f,id,f);
        });
        return sections;
    }
    function sucker(section,side,id){
        const {centre,along,up,front,radius,twist,f}=section;
        const theta=twist+side*.39;
        const axis=front.scale(cos(theta)).add(up.scale(sin(theta)));
        const transverse=V.Cross(axis,along);
        const rim=[[.86,.38,.21],[1.06,.29,.58],[1.16,.35,.91],[1.235,.31,1],[1.246,.24,.96],[1.16,.17,.34],[1.09,0,0]];
        grid(rim.length-1,12,(_,u,i)=>{
            const [z,r,intensity]=rim[i];
            const p=centre.add(axis.scale(radius*z)).add(along.scale(radius*r*sin(turn*u))).add(transverse.scale(radius*r*cos(turn*u)));
            point(p,cup,u,intensity,id,f);
        });
    }
    const yieldIfBusy = async () => {
        if(globalThis.scheduler?.yield) await scheduler.yield();
        else await new Promise(resolve=>setTimeout(resolve,0));
    };
    start();
    // Radius, height and depth down the central axis.
    const profile=[[0,.58,.12],[.98,1.1,.29],[1.26,1.85,.27],[1.46,2.59,.16],
        [1.3,3.15,.04],[1.44,3.77,-.12],[1.3,4.41,-.36],[.89,4.98,-.68],
        [.49,5.32,-.98],[.18,5.51,-1.42],[0,5.64,-1.88]];
    const mantle=BABYLON.Curve3.CreateCatmullRomSpline(profile.map(p=>v(...p)),12).getPoints();
    grid(mantle.length-1,136,(f,u,i)=>{
        const a=turn*u, p=mantle[i];
        const r=p.x*(1+.045*cos(12*a+sin(11*f))+.016*cos(24*a+.7*f));
        point(v(r*sin(a),p.y,p.z+r*.87*cos(a)),body,a,f);
    });
    for(const side of [-1,1]){
        const s=(x,y,z)=>v(side*x,y,z);
        grid(92,32,(f,u)=>{
            const p=mantle[27+Math.round(92*f)];
            const width=Math.pow(sin(PI*f),.72)*(1+.105*sin(34*f)+.055*cos(72*f));
            const x=p.x*.89+width*u*(1+.29*sin(f*PI));
            const y=p.y+width*((.76*f-.29)*u+.073*u*u*cos(f*38.));
            const z=p.z+width*u*(.27*sin(17*f)+.16*cos(37*f)+.25*u-.29);
            point(s(x,y,z),fin,u,f,6*side,f);
        });
    }
    finish(head,"Rippling mantle");
    await yieldIfBusy();
    if(scene.isDisposed) return null;

    // The two high loops conduct the spell. A second pair braces in the
    // pool and the soft foremost pair reach towards the viewer.
    const arms=[
        [[.27,2.08,-.24,.55],[1.37,1.65,-.44,.65],[2.58,1.66,-.51,.57],[3.74,2.05,-.19,.48],
          [4.4,2.91,.09,.37],[4.47,3.96,.18,.32],[3.93,4.72,.14,.22],[3.16,4.82,.26,.145],
          [2.78,4.43,.39,.106],[2.98,4.10,.49,.056],[3.27,4.18,.61,.004]],
        [[.24,1.85,-.5,.76],[1.09,1.32,-1.06,.68],[1.76,.78,-1.57,.53],[2.45,.08,-1.49,.48],
          [3.22,-.67,-1.22,.33],[3.63,-1.32,-.34,.035]],
        [[.37,1.84,.04,.59],[1.42,1.63,.22,.66],[2.23,1.01,.38,.5],[3.06,.61,.72,.375],
          [3.92,.86,.81,.28],[4.48,1.48,.63,.19],[4.37,1.91,.61,.134],[4.05,1.97,.61,.091],
          [3.88,1.71,.71,.052],[4.03,1.52,.85,.009]],
        [[.28,1.78,.33,.67],[.96,1.36,.73,.59],[1.34,.83,.97,.4],[1.68,.16,1.36,.34],
          [1.89,-.54,1.7,.22],[1.76,-1.2,2.01,.11]],
        [[.10,2.06,.82,.35],[.47,1.69,1.17,.365],[.68,1.27,1.55,.258],[.76,.79,1.97,.216],
          [1.23,.48,2.19,.177],[1.97,.55,2.32,.14],[2.53,.95,2.24,.126],[2.49,1.47,2.02,.116],
          [2.18,1.69,1.89,.113],[1.92,1.52,1.81,.078],[1.96,1.26,1.84,.048],[2.14,1.22,1.93,.003]]
    ];
    for (const side of [-1,1]) {
        for(const [i,control] of arms.entries()){
            start();
            const path=control.map(([x,y,z],j)=>v(side*x,y+.115*side*sin(.77*j+i),z+.095*side*cos(j*.51)));
            const id=side*(i+1);
            const sections=sweep(arm,path,control.map(p=>p[3]),48,13,id);
            for(const row of [-1,1]){
                let next=0;
                for(const part of sections){
                    if(part.f<.16 || part.radius<.055 || part.centre.y<-.3) continue;
                    if(next && V.Distance(next,part.centre)<part.radius*.78) continue;
                    next=part.centre;
                    sucker(part,row,id);
                }
            }
            finish(head,"Arm "+id);
            await yieldIfBusy();
            if(scene.isDisposed) return null;
        }
    }
    start();
    for(const side of [-1,1]){
        const s=(x,y,z)=>v(side*x,y,z);
        const tilt=.322*side, centre=s(.785,2.61,1.24);
        const line=(kind,path,radii,sides=16)=>sweep(kind,path.map(p=>s(...p)),radii,sides,7);
        // Sunken sockets, raised rims, a hanging lower lid and swept brows.
        oval(body,s(.81,2.6,.88),.891,.708,.55,tilt,0,32);
        oval(ink,centre,.789,.528,.28,tilt,0,30);
        oval(gold,s(.785,2.61,1.32),.696,.456,.218,tilt,0,26);
        oval(ink,s(.785,2.61,1.39),.675,.442,.23,tilt,0,24);
        crystal(eye,s(.785,2.61,1.49),.63,.40,.311,tilt,28);
        line(body,[[.14,2.58,1.26],[.49,2.13,1.33],[1.01,2.09,1.18],[1.49,2.3,.83],[1.92,2.69,.39]],[.086,.116,.177,.141,.003],24);
        line(gold,[[.29,2.29,1.37],[.61,2.14,1.44],[1.16,2.21,1.24],[1.53,2.43,.93],[1.77,2.64,.58]],[.005,.038,.051,.028,.003]);
        line(ink,[[.043,2.65,1.4],[.48,2.99,1.44],[1.14,3.27,1.17],[1.53,3.41,.76],[1.89,3.98,.19]],[.083,.172,.213,.17,.005],24);
        line(gold,[[.022,2.68,1.55],[.47,3.01,1.62],[1.12,3.28,1.39],[1.59,3.5,.91],[1.89,3.98,.19]],[.042,.073,.061,.045,.004]);
        line(gold,[[.14,2.91,1.44],[.56,3.29,1.3],[1.09,3.48,1.08],[1.35,3.74,.83],[1.32,4.09,.56]],[.04,.055,.081,.055,.003]);
        for(let j=0;j<7;j++){
            const t=j/6, r=.047+.038*sin(PI*t);
            crystal(j%3?sapphire:ruby,s(.36+.98*t,3.08+.47*t,1.52-.34*t*t-.15*t),r,1.11*r,r*.91,tilt,10);
        }
        // The gold veins taper like the flame motifs along the villa roof.
        line(ink,[[0,2.81,1.4],[.32,3.41,1.32],[.24,3.89,1.28],[.045,4.24,1.13],[.19,4.74,.67],[.47,5.03,.16]],[.085,.14,.112,.077,.058,.002],20);
        line(gold,[[0,2.8,1.56],[.34,3.49,1.47],[.24,3.91,1.4],[.043,4.25,1.21],[.16,4.76,.71],[.47,5.03,.16]],[.041,.062,.043,.071,.043,.001]);
        line(gold,[[.1,3.96,1.33],[.62,4.28,1.01],[.96,4.86,.21],[1.1,5.41,-.27],[1.37,5.74,-.56]],[.018,.075,.116,.055,.003],22);
        line(ink,[[.62,4.22,.89],[.78,4.75,.31],[.95,5.17,-.21],[1.12,5.46,-.53],[1.31,5.73,-.71]],[.08,.136,.143,.087,.001]);
        line(gold,[[.59,4.23,.97],[.68,4.76,.38],[.84,5.17,-.16],[1.,5.49,-.48],[1.32,5.73,-.71]],[.008,.028,.031,.025,.001]);
        line(ink,[[.33,3.5,1.21],[.53,3.8,1.22],[.85,4.07,1],[1.16,4.52,.37],[1.44,4.84,-.36]],[.04,.089,.131,.108,.004]);
        line(gold,[[.33,3.53,1.25],[.57,3.83,1.32],[.9,4.1,1.11],[1.16,4.55,.43],[1.44,4.84,-.36]],[.015,.039,.052,.031,.001]);
        for(let i=0;i<4;i++){
            const x=.75+i*.105;
            crystal(sapphire,s(x,4.51+i*.22,.765-.29*i),.078,.161,.1,-tilt,9);
        }
        line(gold,[[.05,4.29,1.14],[.44,4.58,.84],[.47,5.11,.06],[.21,5.66,-.57],[0,6.15,-.75]],[.013,.052,.064,.037,.004]);
        line(body,[[.14,2.19,1.17],[.34,1.86,1.53],[.36,1.47,1.72],[.19,1.11,1.74],[.17,.84,1.98],[.32,.68,2.06]],[.13,.18,.124,.082,.06,.005],24);
    }
    oval(ink,v(0,3.53,1.32),.327,.59,.194,0,0,28);
    oval(gold,v(0,3.53,1.38),.294,.55,.197,0,0,28);
    crystal(ruby,v(0,3.53,1.481),.259,.489,.228,0,17);
    crystal(sapphire,v(0,4.66,.79),.158,.302,.166,0,10);
    crystal(ruby,v(0,5.62,-.54),.172,.408,.211,0,10);
    // Curved upper mandible above the smaller feeding arms.
    sweep(ink,[v(0,2.48,1.16),v(0,2.11,1.38),v(0,1.8,1.62),v(0,1.54,1.66),v(0,1.39,1.57)],[.191,.321,.22,.102,.006],36,8);
    sweep(gold,[v(0,2.42,1.42),v(0,2.12,1.68),v(0,1.81,1.86),v(0,1.59,1.8),v(0,1.4,1.56)],[.005,.079,.056,.042,.003],20,6);
    finish(head,"Crown, beak and eyes");
    await yieldIfBusy();
    if(scene.isDisposed) return null;
    const spells=[];
    const halo=starlight(scene);
    for(const side of [-1,1]){
        const orb=joint("Floating stone",head);
        const wheel=joint("Outer ring",orb);
        const inner=joint("Inner ring",orb);
        const veil=BABYLON.MeshBuilder.CreatePlane("Starlight",{size:2.32},scene);
        veil.material=halo;
        veil.parent=wheel;
        veil.isPickable=false;
        veil.position.z=-.09;
        veil.rotation.y=side>0 ? PI : 0;
        start();
        crystal(side>0?ruby:sapphire,V.Zero(),.26,.45,.26,0,9);
        finish(orb,"Prism");
        for (const ring of [wheel,inner]){
            start();
            const outer=ring===wheel;
            const radius=outer ? .68 : .521;
            grid(112,8,(f,u)=>{
                const a=f*turn,r=radius+.014*sin(turn*u);
                point(v(r*cos(a),r*sin(a),.014*cos(turn*u)),outer?gold:light,a,0,0,0,outer?1:0);
            });
            for(let i=0;i<12;i++){
                const a=i*turn/12;
                const p=(r,z=0)=>v(cos(a)*r,sin(a)*r,z);
                if(outer) {
                    crystal(i%3===0?ruby:sapphire,p(radius),.041,i%3 ? .08 : .154,.055,a-PI/2,6);
                    for(let j=1;j<4;j++) {
                        const b=a+j*turn/48;
                        oval(light,v(.748*cos(b),.748*sin(b),0),.012,.019,.014,b-PI/2,1,4);
                    }
                } else {
                    sweep(gold,[p(radius),p(.43,.055),p(.39,.12)],[.029,.018,.002],7,3);
                }
            }
            finish(ring,"Celestial dial");
        }
        spells.push({orb,wheel,inner,side});
    }
    const triangles=root.getChildMeshes().reduce((sum,m)=>sum+m.getTotalIndices()/3,0);
    function animate(t,surge){
        const beat=t*info.bpm/60;
        const pulse=Math.exp(-4*(beat%1));
        halo.setFloat("time",t);
        halo.setFloat("surge",surge);
        mat.setFloat("time",t);
        mat.setFloat("surge",surge);
        mat.setFloat("pulse",pulse);
        mat.setVector3("eye",scene.activeCamera?.globalPosition || v(0,1.74,14.86));
        head.position.set(0,.093*sin(2.15*t)+.164*surge,.093*cos(1.64*t)+.108*surge);
        head.rotation.set(.038*sin(1.32*t)+.06*surge,.055*cos(t*.82),.035*sin(1.58*t));
        for (const {orb,wheel,inner,side} of spells) {
            const a=side*.82+2.2*t;
            orb.position.set(side*(3.4+.12*cos(a)),3.35+.179*sin(a)+.18*surge,.61+.17*sin(a*.79));
            orb.rotation.y=.32*sin(a)+.087*side;
            orb.scaling.setAll(.91+.17*surge+.059*pulse);
            wheel.rotation.z=side*(.75*t+.27*surge);
            wheel.rotation.x=.28*sin(a);
            inner.rotation.set(.93*sin(a*.57),t*1.74,-side*1.35*t);
        }
    }
    animate(0,0);
    return {root,triangles,animate};
}
