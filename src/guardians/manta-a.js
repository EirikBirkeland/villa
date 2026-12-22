// The underside of the ray carries a moving map of the night sky.
export const info = { name: "Manta of the Seven Sisters", track: "Flight of the Pleiades", bpm: 164, color: "#5beaff" };

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec2 uv, uv2;
attribute vec4 color;
uniform mat4 world, worldViewProjection;
uniform vec3 eyePosition;
uniform float clock, surge;
varying vec3 N, V, point;
varying vec4 pigment;
varying vec2 st;

void main() {
    point = position;
    st = uv;
    pigment = color;
    vec3 p = position;
    vec3 n = normal;
    float t = clock;
    // A travelling bend from the shoulders to the tips. The trailing
    // edge lags behind the leading edge, and the ribbons lag behind both.
    if (uv2.x < 1.5) {
        float w = max(0., abs(position.x)-1.34)/3.65;
        float lag = uv2.y;
        float phase = t*2.146 - 3.6*w + .47*position.z - 2.1*lag + 2.45;
        float swing = 1.16*sin(phase) + .19*sin(phase*2.+.7) + .4*surge;
        float lift = w*w*swing + .27*w*sin(phase+1.7);
        p.y += lift/(1.+.72*max(0.,lift));
        p.x -= sign(p.x)*w*w*(.33+.2*swing);
        p.z += .4*w*w*cos(phase);
        n.x -= sign(p.x)*w*((.55*swing-1.04*w*cos(phase))*n.y + .37*n.z*sin(phase));
        if (uv2.x > .5) {
            p.x += lag*(.38*sin(t*2.35-5.9*lag+p.z)+.14*sin(t*3.8-11.*lag+p.x));
            p.z += lag*.47*cos(t*2.22-6.7*lag+p.x);
            p.y += lag*.17*sin(t*2.46-7.*lag+p.x);
        }
    } else if (uv2.x < 2.5) {
        p.x += uv2.y*(.85*sin(1.77*t-5.*uv2.y)+.48*cos(.97*t));
        p.z += uv2.y*.68*cos(1.77*t-4.*uv2.y);
        p.y += uv2.y*.3*sin(2.23*t-7.*uv2.y);
    } else if (uv2.x < 3.5) {
        p.y += uv2.y*(.16*sin(2.7*t+sign(p.x))-.17*surge);
        p.x += sign(p.x)*uv2.y*.12*cos(2.7*t);
    }
    N = mat3(world)*n;
    V = eyePosition - (world*vec4(p,1.)).xyz;
    gl_Position = worldViewProjection*vec4(p,1.);
}
`;

const fragmentSource = `
precision highp float;
uniform float clock, surge;
varying vec3 N, V, point;
varying vec4 pigment;
varying vec2 st;

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*vec3(.103,.109,.097));
    q += dot(q,q.yzx+33.31);
    return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
    vec2 i=floor(p), d=fract(p);
    d=d*d*(3.-2.*d);
    return mix(mix(hash(i),hash(i+vec2(1,0)),d.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),d.x),d.y);
}
float stars(vec2 p) {
    vec2 id=floor(p);
    float h=hash(id);
    vec2 q=fract(p)-.25-.5*vec2(hash(id+2.),hash(id-4.));
    float radius=dot(q,q);
    return smoothstep(.66,.96,h)*exp(-radius*245.)*(.65+.35*sin(53.*h+clock*3.2));
}
void main() {
    vec3 v=normalize(V), n=normalize(N);
    if (dot(v,n)<0.) n=-n;
    float edge=pow(1.-max(0.,dot(n,v)),3.);
    vec3 r=reflect(-v,n);
    float key=max(0.,dot(n,normalize(vec3(-.56,.9,.51))));
    float flash=pow(max(0.,dot(r,normalize(vec3(-.48,.75,.58)))),41.);
    float glint=pow(max(0.,dot(r,normalize(vec3(.81,.32,.47)))),155.);
    float pulse=1.+.14*sin(clock*3.4)+surge*.57;
    vec3 c=pigment.rgb;
    float kind=pigment.w;
    vec2 xy=point.xy+point.z*vec2(.31,.74);
    float grain=noise(352.*xy);
    if(kind<.5) {
        // Marbled deep blue with a much finer grain along the fin rays.
        vec2 p=xy*vec2(1.23,1.85);
        float nebula=noise(p+1.7*noise(p*.6))*.72+.2*noise(p*5.)+.08*noise(p*20.);
        c *= .4+nebula*1.15+.17*grain;
        c += vec3(.034,.04,.18)*pow(nebula,2.);
        c *= .55+.65*key;
        c += vec3(.07,.28,.42)*edge+vec3(.2,.58,.8)*flash*.45;
        c += vec3(.5,.86,1.2)*pulse*(stars(12.*xy)+.45*stars(26.*xy));
    } else if(kind<1.5) {
        // Hammered gold, with a reflected horizon in the bright edge.
        float band=smoothstep(.12,.28,r.y)+smoothstep(-.53,-.45,r.y)*.55;
        c *= (.24+.48*key+.38*band+.23*edge)*(.85+.26*grain);
        c += vec3(1.2,.76,.34)*(2.2*flash+3.*glint+.27*edge);
    } else if(kind<2.5) {
        c *= pulse*(.91+.16*sin(clock*4.+point.x*4.+point.z*7.));
    } else if(kind<4.5) {
        // Faceted corundum. The polished face bends the reflected cuts
        // of the pavilion behind the iris.
        vec2 q=st+.07*n.xy-.042*v.xy;
        float d=length(q);
        float phi=atan(q.y,q.x+.00001);
        vec2 b=q-.34*refract(-v,n,.61).xy;
        float a=atan(b.y,b.x+.0001);
        float cut=hash(floor(vec2(3.82*a,4.*length(b))));
        float fire=pow(abs(sin(12.*a+5.8*length(b))),9.);
        c *= (.11+.71*cut+.51*fire+.93*flash+.28*edge)*pulse;
        if(kind>3.5) {
            float strands=.36+.24*sin(107.*phi+7.*d)+.17*sin(65.*phi-12.*d)+.21*sin(204.*phi);
            vec2 pupil=st-.037*v.xy;
            pupil.x-=sign(point.x)*.22*pupil.y;
            float iris=abs(pupil.x)*4.25+pupil.y*pupil.y*1.94;
            c += pulse*(vec3(.02,.33,.26)*strands+vec3(.76,.26,.017)*exp(-abs(iris-1.)*2.2)*(1.+strands));
            c *= 1.-.89*smoothstep(.63,1.,d);
            c = mix(vec3(.002,.004,.02),c,smoothstep(.94,1.04,iris));
            c += vec3(.74,.94,1.)*(2.6*exp(-210.*dot(q-vec2(.18,.31),q-vec2(.18,.31)))+.9*exp(-650.*dot(q+vec2(.22,.37),q+vec2(.22,.37))));
        }
        c += vec3(.67,.92,1.)*(2.9*glint+1.95*flash+.38*edge);
    } else {
        c *= .54+.63*key+.08*grain;
        c += vec3(.12,.18,.31)*edge+.27*flash;
    }
    gl_FragColor=vec4(c,1.);
}
`;

export async function buildGuardian(scene) {
    const { Vector3, TransformNode, ShaderMaterial, Mesh, VertexData } = BABYLON;
    const { cos, sin, PI, pow, exp } = Math;
    const tau = PI*2;
    const root = new TransformNode(info.name,scene);
    root.setEnabled(false);
    const ray = new TransformNode("Star mantle",scene);
    ray.parent = root;
    const mat = new ShaderMaterial("Sapphire, moonstone and gold",scene,{vertexSource,fragmentSource},{
        attributes: ["position","normal","uv","uv2","color"],
        uniforms: ["world","worldViewProjection","clock","surge","eyePosition"]
    });
    mat.backFaceCulling = false;
    const v = (x,y,z) => new Vector3(x,y,z);
    const gold = [1.16,.56,.113,1], bronze = [.57,.17,.026,1], pearl = [1.2,.82,.35,1];
    const blue = [.023,.086,.31,0], violet = [.165,.055,.35,0], teal = [.016,.46,.57,0];
    const ice = [.23,.68,.89,5], ink = [.006,.008,.04,5], night = [.02,.018,.076,5];
    const moon = [.08,1.22,1.8,2], star = [2.2,1.57,.69,2], opal = [.026,.94,1.35,3];
    const pink = [1.04,.055,.26,3], eye = [.018,.48,.899,4];
    const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]];
    let data, motion, triangles = 0;
    function begin(bend=0) {
        data = new VertexData();
        data.positions=[]; data.indices=[]; data.colors=[]; data.uvs=[]; data.uvs2=[]; data.normals=[];
        motion=bend;
    }
    function vertex(p,c,u=0,w=0,lag=0) {
        data.positions.push(p.x,p.y,p.z);
        data.colors.push(...c);
        data.uvs.push(u,w);
        data.uvs2.push(motion,lag);
    }
    function finish(name,parent=ray) {
        VertexData.ComputeNormals(data.positions,data.indices,data.normals);
        const mesh = new Mesh(name,scene);
        data.applyToMesh(mesh);
        mesh.parent = parent;
        mesh.material = mat;
        // The positions in the vertex buffer describe the resting pose.
        // Keep the fully extended fins and the swinging tail in view.
        if(motion<4) {
            const box=mesh.getBoundingInfo().boundingBox;
            const extra=[v(.75,1.7,.46),v(1.38,1.9,1),v(1.34,.31,.7),v(.13,.34,0)][motion];
            mesh.setBoundingInfo(new BABYLON.BoundingInfo(box.minimum.subtract(extra),box.maximum.add(extra)));
        }
        mesh.isPickable = false;
        mesh.hasVertexAlpha = false;
        triangles += data.indices.length/3;
    }
    // Stitch rings or open rows of a patch. Each point supplies its own
    // colour, local coordinates and animation delay.
    function grid(rows,sides,draw,closed=true) {
        const width = closed ? sides : sides+1;
        let base = data.positions.length/3;
        for(let i=0;i<=rows;i++,base+=width) {
            for(let j=0;j<width;j++) {
                draw(i/rows,j/sides);
                if(i && j<sides) {
                    const a=base+j, b=base+(j+1)%width;
                    data.indices.push(a-width,b-width,a,b-width,b,a);
                }
            }
        }
    }
    function tube(col,steps,line,radius,sides=10,lag=0,flat=1) {
        let last,axis,x,y,p,r;
        grid(steps,sides,(t,a)=>{
            if(!a) {
                p=line(t);
                axis=line(Math.min(1,t+.001)).subtract(line(Math.max(0,t-.001))).normalize();
                last=last || (Math.abs(axis.z)<.91?v(0,0,1):v(0,1,0));
                y=Vector3.Cross(axis,last).normalize();
                x=last=Vector3.Cross(y,axis);
                r=typeof radius==="number" ? radius : radius(t);
            }
            const q=p.add(x.scale(r*flat*cos(a*tau))).add(y.scale(r*sin(a*tau)));
            vertex(q,typeof col==="function"?col(t,a):col,t,a,lag*t);
        });
    }
    function curve(col,points,radii,sides=12,flat=1) {
        const n=points.length-1;
        const line=t=>{
            const i=Math.min(n-1,Math.floor(t*n));
            return Vector3.CatmullRom(points[Math.max(0,i-1)],points[i],points[i+1],points[Math.min(n,i+2)],t*n-i);
        };
        tube(col,n*10,line,t=>{
            const i=Math.min(n-1,Math.floor(t*n));
            return radii[i]+(radii[i+1]-radii[i])*(t*n-i);
        },sides,0,flat);
    }
    function oval(p,rx,ry,rz,tilt=0) {
        return (x,y,z)=>p.add(v(rx*x*cos(tilt)-ry*y*sin(tilt),ry*y*cos(tilt)+rx*x*sin(tilt),rz*z));
    }
    function bead(c,p,rx,ry=rx,rz=rx,tilt=0,sides=12) {
        const frame=oval(p,rx,ry,rz,tilt);
        grid(Math.ceil(sides*.6),sides,(t,a)=>{
            const x=sin(t*PI)*cos(a*tau), y=sin(t*PI)*sin(a*tau);
            vertex(frame(x,y,cos(t*PI)),c,x,y);
        });
    }
    function gem(c,p,rx,ry,rz,tilt=0,sides=16) {
        const frame=oval(p,rx,ry,rz,tilt);
        let prev;
        function facet(...corners) {
            const i=data.positions.length/3;
            for(const [x,y,z] of corners) vertex(frame(x,y,z),c,x,y);
            data.indices.push(i,i+1,i+2);
        }
        for(const [k,z] of [-1,-.49,0,.34,.61,.82,.95,1].entries()) {
            const row=Array.from({length:sides},(_,i)=>{
                const a=tau*(i+.5*(k%2))/sides, r=Math.sqrt(1-z*z);
                return [cos(a)*r,sin(a)*r,z];
            });
            if(prev) for(let i=0;i<sides;i++) {
                const j=(i+1)%sides;
                if(k>1) facet(prev[i],prev[j],row[i]);
                if(k<7) facet(prev[j],row[j],row[i]);
            }
            prev=row;
        }
    }
    function rim(c,p,rx,ry,r,tilt=0) {
        const f=oval(p,rx,ry,0,tilt);
        tube(c,60,t=>f(cos(t*tau),sin(t*tau),0),r);
    }
    // A single continuous disc, swept from the mouth back to the tail.
    // The broad shoulders rise to narrow hooked tips.
    function disc(s,u,h,side=-1,lift=0) {
        const span=u;
        u*=1-exp(-24*u);
        const w=pow(u,2.58), shoulder=exp(-u*u*10.8);
        const front=2.02-.75*u-.46*u*u-.21*u*u*u;
        const back=-2.73+3.33*pow(u,1.51);
        const z=front+(back-front)*h;
        const leading=.055+1.995*w+1.48*pow(sin(PI*u),2)*(1-exp(-8*u*u));
        const trailing=-1.88+3.93*pow(u,1.93)-.27*sin(PI*u);
        const thickness=(.21+.68*shoulder)*pow(1-u,.56)*Math.sqrt(4*h*(1-h))*(1.28-.77*h);
        const y=leading+(trailing-leading)*h+.35*sin(PI*h)*(1-u)+.13*sin(3*PI*h)*sin(PI*u);
        const x=4.96*span+.22*sin(h*PI)*sin(u*PI);
        return v(s*x,y+side*(thickness+lift*.46),z-side*lift);
    }
    const pause = () => globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise(resolve=>setTimeout(resolve,0));
    for(const s of [-1,1]) {
        begin();
        grid(140,172,(u,a)=>{
            const h=.5-.5*cos(a*tau), side=a>.5?1:-1;
            const line=sin(160*u+14*h+3*sin(10*u-h));
            let c=mix(blue,violet,.4+.36*cos(h*8+5*u));
            c=mix(c,teal,.76*exp(-48*(h-.19-.055*sin(13*u))**2)+.28*exp(-30*(h-.83)**2));
            c=mix(c,ice,.89*exp(-23*u*u)*smooth(h));
            c=mix(c,teal,.88*exp(-55*(1-u)**2)+.17*line*line*h);
            vertex(disc(s,u,h,side),c);
        });
        function smooth(h){ return .5-.5*cos(h*PI); }
        for(const h of [0,1]) {
            tube(gold,152,t=>disc(s,t,h),t=>(h?.034:.054)*(.65+.47*sin(PI*t)),14);
            tube(moon,148,t=>disc(s,t,h?.972:.017,-1,.01),t=>.015*(1-.6*t));
        }
        const at=(u,h)=>disc(s,u,h,-1,.019);
        for(let i=0;i<16;i++) {
            const a=.07+.055*i;
            const path=t=>at(a+.068*sin(PI*t)*(1-a),.94-.37*t*(.9+.13*cos(i*2.5)));
            tube(i%3===0?gold:teal,24,path,t=>(.015+.01*(i%3===0))*(1-t)+.002,7);
        }
        // Seven bright stars in each wing, linked at the actual surface
        // of the fin so the constellation folds with the swimming motion.
        const points=[[.315,.37],[.41,.56],[.48,.34],[.571,.49],[.658,.262],[.72,.62],[.844,.29]];
        for(const [i,j] of [[0,1],[0,2],[1,2],[2,3],[3,4],[3,5],[4,6],[5,6]]) {
            const [u,a]=points[i],[w,b]=points[j];
            tube(moon,16,t=>at(u+(w-u)*t,a+(b-a)*t),.009,6);
        }
        points.forEach(([u,h],i)=>{
            const p=at(u,h), r=i===2||i===4?.106:.069;
            bead(gold,p,r,r,r*.65);
            bead(star,p.add(v(0,-.019,.018)),r*.68,r*.7,r*.69);
            for(const d of [-1,1]) {
                tube(star,12,t=>at(u+d*r*t*.39,h),t=>r*.32*(1-t)**3+.001,6);
                tube(star,12,t=>at(u,h+d*r*t*(.49+1.05*u)),t=>r*.3*(1-t)**3+.001,6);
            }
        });
        // Laced scallops and seed pearls along both edges.
        for(let i=0;i<12;i++) {
            const a=.24+i*.061;
            const path=t=>at(a+.061*t,.06+.078*sin(PI*t));
            tube(gold,18,path,.012,8);
            bead(pearl,path(.5),.029);
        }
        finish("Pleiades fin");
        await pause();
    }
    // The folded dorsal fin and two sweeping bands of pale spots are
    // visible from the sala or when the visitor flies above the pool.
    begin();
    const spine=t=>disc(1,0,.15+.84*t,1,.028);
    tube(teal,100,spine,t=>.097+.073*sin(PI*t),16);
    tube(gold,100,t=>spine(t).add(v(0,.09,-.126)),t=>.024+.014*sin(PI*t));
    const dorsal=(t,h)=>{
        const q=disc(1,0,.5+.47*t,1,.012);
        const height=h*sin(PI*t)*(.35+.67*t);
        return q.add(v(0,.69*height,-.88*height));
    };
    grid(64,22,(t,h)=>vertex(dorsal(t,h),mix(blue,teal,.5+.34*sin(55*t+1.92*h))),false);
    tube(gold,76,t=>dorsal(t,1),t=>.052-.031*t);
    tube(moon,76,t=>dorsal(t,.82),.014);
    for(const s of [-1,1]) {
        for(let i=0;i<3;i++) {
            const band=t=>disc(s,.034+.853*t,.053+.058*i+(.27+.053*i)*sin(PI*t)*sin(PI*t),1,.016);
            tube(i===1?ice:gold,94,band,t=>.004+.016*sin(PI*t),8);
            for(let j=1;j<20;j++) {
                const t=j*.05;
                const r=(.047+.021*cos(1.28*j+i))*sin(PI*t);
                bead(i===1?moon:ice,band(t),r,r*1.25,r,0,8);
            }
        }
        for(let i=0;i<6;i++) {
            const band=t=>disc(s,.031+.099*i+.278*t,.89-.41*t,1,.021);
            tube(teal,36,band,t=>.007+.043*sin(PI*t),9);
            tube(moon,36,band,t=>.003+.012*sin(PI*t),7);
        }
    }
    finish("Dorsal fin and spotted mantle");
    await pause();

    // The thick lips fold into a pair of rolled cephalic fins.
    begin(4);
    bead(blue,v(0,.03,1.42),1.29,.61,.64,0,62);
    bead(ice,v(0,-.31,1.63),1.06,.42,.446,0,58);
    const lip=(t,h)=>{
        const a=2*t-1;
        return v(a*.92,-.265-.041*a*a+h*.238*(1-a*a)+.028*cos(PI*a),2.162-.36*a*a-.011*h*h+.112*h*h*(1-a*a));
    };
    grid(80,22,(t,h)=>vertex(lip(t,h*2-1),mix(ink,[.5,.026,.12,5],.47*exp(-40*(h-.23)**2))),false);
    // Fine struts follow the inside of the mouth, behind the raised rim.
    for(let i=0;i<39;i++){
        const t=.13+i*.74/38;
        const inside=h=>lip(t,h).add(v(0,0,.009));
        tube(i%3===0?pearl:ice,8,u=>inside(.937-u*(.24+.106*cos(19*t))),u=>.013*(1-u*u)+.001,8);
        tube(blue,9,u=>inside(-.93+u*.15),u=>.012*(1-u*u)+.001,7);
    }
    tube(blue,72,t=>lip(t,1),t=>.02+.048*sin(PI*t),20);
    tube(ice,72,t=>lip(t,-1),t=>.023+.042*sin(PI*t),20);
    tube(pearl,72,t=>lip(t,-1).add(v(0,.002,.065)),.018);
    for(const s of [-1,1]) {
        const p=(x,y,z)=>v(s*x,y,z);
        for(let i=0;i<5;i++) {
            const gill=t=>disc(s,.055+.166*t,.24+.076*i+.045*sin(PI*t)-.08*t,-1,.013);
            tube(night,36,gill,t=>.041*sin(PI*t)+.002);
            tube(ice,36,t=>gill(t).add(v(0,-.045,-.021)),t=>.022*sin(PI*t)+.002);
        }
        const e=p(.803,.145,1.868), tilt=.336*s;
        bead(blue,e.add(v(0,0,-.16)),.551,.41,.42,tilt,52);
        bead(ink,e,.477,.339,.22,tilt,46);
        rim(gold,e.add(v(0,0,.094)),.44,.30,.038,tilt);
        rim(pearl,e.add(v(0,0,.116)),.418,.272,.014,tilt);
        gem(eye,e.add(v(0,0,.132)),.411,.27,.207,tilt,26);
        const brow=[p(.19,.145,2.14),p(.44,.382,2.073),p(.84,.523,1.951),p(1.25,.64,1.71),p(1.61,.97,1.52)];
        curve(gold,brow,[.015,.096,.11,.069,.002],20,1.1);
        curve(blue,brow.map(q=>q.add(v(0,.062,-.073))),[.03,.11,.13,.088,.001],22);
        curve(pearl,brow.map(q=>q.add(v(0,.041,.085))),[.001,.017,.025,.013,.001],10);
        for(let i=0;i<5;i++) {
            const h=i/4;
            gem(i%2?pink:opal,p(.54+.535*h,.433+.156*h,2.143-.19*h),.034,.041,.029,0,10);
        }
        curve(gold,[p(1.04,-.086,2.024),p(1.31,.079,1.785),p(1.62,.334,1.57),p(1.81,.646,1.35)],
            [.013,.049,.046,.001]);
        // A pair of lunar horns with a floating stone between them.
        curve(gold,[p(0,.05,2.175),p(.188,.34,2.115),p(.31,.635,1.99),p(.65,.98,1.768),p(.708,1.35,1.56),p(.536,1.66,1.478)],
            [.033,.081,.124,.112,.062,.001],19,.75);
        curve(pearl,[p(.018,.17,2.23),p(.115,.35,2.193),p(.228,.614,2.071),p(.55,.979,1.854),p(.67,1.31,1.603),p(.534,1.66,1.48)],
            [.01,.024,.021,.023,.017,.001],10);
        curve(gold,[p(.328,.54,1.996),p(.754,.777,1.71),p(1.04,1.163,1.39)],
            [.064,.068,.001],14,.46);
        curve(blue,[p(.22,.37,1.91),p(.459,.737,1.61),p(.742,1.079,1.26),p(.806,1.534,.97)],
            [.16,.167,.12,.001],20,.71);
        for(let i=0;i<7;i++) {
            const a=i/6;
            bead(pearl,p(.03+.42*a,.33+.407*a,2.124-.158*a),.041-.015*a);
        }
    }
    gem(pink,v(0,.377,2.162),.128,.232,.104);
    rim(gold,v(0,.38,2.137),.133,.236,.024);
    finish("Face and moon crown");
    await pause();

    const satellite=new TransformNode("Moon",scene);
    satellite.parent=ray;
    satellite.position.set(0,1.205,1.81);
    begin(4);
    gem(opal,v(0,0,0),.255,.345,.248,0,21);
    rim(gold,v(0,0,0),.278,.365,.027);
    rim(pearl,v(0,0,0),.385,.466,.011);
    for(let i=0;i<12;i++) {
        const a=tau*i/12;
        bead(i%3===0?moon:gold,v(.385*cos(a),.466*sin(a),0),i%3===0?.047:.024);
    }
    for(const s of [-1,1]) tube(gold,20,t=>v(0,s*(.36+.34*t),0),t=>.056*(1-t)+.001);
    finish("Moon in gold",satellite);
    for(const s of [-1,1]) {
        begin(3);
        const horn=t=>v(s*(.807+.771*t+.095*sin(t*PI)), -.289-.712*sin(t*PI)+.457*t*t,1.715+1.003*sin(t*2.27));
        const flute=(t,a)=>{
            const p=horn(t), d=horn(t+.001).subtract(horn(t-.001)).normalize();
            const w=Vector3.Cross(d,v(s*.4,.16,1)).normalize().scale(s);
            const up=Vector3.Cross(d,w).scale(s);
            const radius=(.304+.076*sin(t*PI*1.55))*(1-pow(t,4.25));
            const b=(a-.5)*5.17+1.84*t;
            return p.add(w.scale(cos(b)*radius)).add(up.scale(sin(b)*radius*1.21));
        };
        grid(84,48,(t,a)=>{
            const c=mix(blue,ice,exp(-9*(a-.49)**2));
            vertex(flute(t,a),mix(c,teal,.6*exp(-13*(t-.76)**2)),t,a,t);
        },false);
        for(const a of [0,1,.2,.8]) tube(a===0||a===1?gold:moon,72,t=>flute(t,a),t=>(a===0||a===1?.044:.016)*(1-pow(t,4)),10,1);
        for(const h of [.37,.42,.46,.82,.862]) {
            grid(6,40,(u,a)=>{
                const t=h+(u-.5)*.025;
                const p=flute(t,a);
                vertex(p.add(p.subtract(horn(t)).scale(.042)),h===.42?pearl:gold,u,a,t);
            },false);
        }
        finish("Rolled fin");
        await pause();
    }

    // Narrow tail with a leaf-shaped sting. The coil travels with the
    // body, but the long tip has its own delayed movement.
    begin(2);
    const tail=t=>v(1.18*sin(1.89*PI*t)*sin(PI*t*.76),-1.82-2.35*t,-2.66+2.26*t*t);
    const size=t=>.256*(1-t)**2+.066;
    tube((t,a)=>mix(blue,teal,.46+.37*sin(a*7*tau+9*t)),162,tail,size,26,1);
    for(const a of [-1,1]) {
        tube(gold,140,t=>tail(t).add(v(a*.66*size(t),0,.76*size(t))),t=>.016+.014*(1-t),8,1);
        grid(42,10,(u,h)=>{
            const t=.79+.21*u;
            vertex(tail(t).add(v(.01,a*.32*h*pow(sin(PI*u),1.8),h*.066)),mix(blue,moon,h*h),u,h,t);
        },false);
    }
    finish("Whip tail");
    for(const s of [-1,1]) {
        begin(1);
        for(let i=0;i<3;i++) {
            const u=[.388,.588,.779][i];
            const anchor=disc(s,u,.965,-1,.016);
            const length=[1.58,2.81,3.26][i];
            const ribbon=(t,a)=>{
                const m=t*6.9+1.38*i;
                const size=(.087+.051*sin(PI*t))*(1-pow(t,5))*(a-.5)*2;
                return anchor.add(v(s*(.38*t+.63*t*sin(m)+size*cos(m*.47)),
                    -length*t+.31*sin(t*PI*2)*t+size*.31,
                    .35*sin(3*t)+1.33*t+size*sin(m*.47)));
            };
            grid(84,16,(t,a)=>vertex(ribbon(t,a),mix(i===1?violet:blue,teal,.51+.36*cos(a*6+t*3)),t,a,t),false);
            for(const a of [0,1,.39]) tube(a===.39?moon:gold,78,t=>ribbon(t,a),t=>(a===.39?.009:.017)*(1-.81*t),8,1);
            const p=anchor.add(v(0,-.015,.052));
            bead(gold,p,.114,.172,.069,0,20);
            gem(i===1?pink:opal,p.add(v(0,0,.034)),.089,.152,.068);
        }
        finish("Silk streamers");
        await pause();
    }

    begin();
    // Double chains cradle the last jewel below the gills.
    for(const s of [-1,1]) {
        for(const k of [0,1]) {
            const chain=t=>v(s*1.84*t,-1.766+.86*t*t+.237*k,1.246-.156*t-.054*k);
            tube(gold,62,chain,.017);
            for(let i=1;i<=18;i++) bead(i%4===0?moon:pearl,chain(i/18),i%4===0?.047:.029);
        }
        const p=v(1.84*s,-.91,1.09);
        curve(gold,[p,p.add(v(s*.066,.45,.008)),disc(s,.39,.16,-1,0)],[.026,.042,.017]);
        gem(opal,p,.104,.18,.093);
        gem(pink,p.add(v(0,.236,0)),.071,.091,.063);
    }
    finish("Chains");
    const pendant=new TransformNode("Heart",scene);
    pendant.parent=ray;
    pendant.position.set(0,-1.57,1.22);
    begin(4);
    bead(gold,v(0,-.086,0),.122,.21,.106,0,24);
    gem(pink,v(0,-.105,.094),.08,.12,.061);
    gem(opal,v(0,-.538,0),.202,.368,.162);
    rim(pearl,v(0,-.538,0),.219,.395,.029);
    for(const s of [-1,1]) {
        curve(gold,[v(0,-.24,0),v(s*.295,-.521,0),v(s*.215,-.81,0),v(0,-1.069,0)],[.024,.027,.035,.005]);
    }
    bead(moon,v(0,-1.066,0),.044);
    finish("Pendant",pendant);
    function animate(t,surge) {
        const stroke = 2.146*t;
        ray.position.y=3.09+.208*sin(stroke+.25)+.18*surge;
        ray.rotation.x=.044*sin(stroke+.72)-.048*surge;
        ray.rotation.z=.057*sin(.7*t)+.028*cos(stroke);
        satellite.position.y=1.223+.074*sin(3.11*t)+.135*surge;
        satellite.rotation.y=.43*sin(2.5*t);
        pendant.rotation.x=.193*sin(stroke-.8);
        pendant.rotation.z=.207*sin(1.47*t);
        mat.setFloat("clock",t);
        mat.setFloat("surge",surge);
        mat.setVector3("eyePosition",scene.activeCamera.globalPosition);
    }
    animate(0,0);
    return {root,triangles,animate};
}
