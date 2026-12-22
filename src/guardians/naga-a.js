// The king of the jade river. All sizes are metres in the guardian's local frame.
export const info = { name: "The Three Crowns", track: "Overture of the Flood", bpm: 164, color: "#2fffc1" };

const { PI, sin, cos, pow, abs, exp } = Math;
const TAU = 2 * PI;
const jade = [0.016, 0.33, 0.18], sea = [0.022, 0.49, 0.42], pine = [0.007, 0.124, 0.102],
    ink = [0.004, 0.022, 0.031], gilt = [0.94, 0.48, 0.09], brass = [0.56, 0.2, 0.027],
    pale = [1.0, 0.71, 0.26], ivory = [1.0, 0.88, 0.59], red = [0.49, 0.014, 0.018],
    wine = [0.111, 0.005, 0.013], enamel = [0.04, 0.94, 0.73];

// Amber cut into facets, with a slit and a second reflective surface under the first.
function amber(scene) {
    const vertexSource = `
        precision highp float;
        attribute vec3 position;
        attribute vec2 uv;
        uniform mat4 world, worldViewProjection;
        varying vec2 point;
        varying vec3 pos;
        void main(){
            point = uv;
            pos = (world * vec4(position,1.)).xyz;
            gl_Position = worldViewProjection * vec4(position,1.);
        }`;
    const fragmentSource = `
        precision highp float;
        varying vec2 point;
        varying vec3 pos;
        uniform vec3 eyePosition;
        uniform float radiance;
        void main(){
            vec3 n = normalize(cross(dFdx(pos), dFdy(pos)));
            vec3 view = normalize(eyePosition-pos);
            vec3 mirror = reflect(-view,n);
            float edge = pow(1.-abs(dot(n,view)),2.);
            vec2 p = point + .067 * mirror.xy;
            float radius = length(p);
            float a = atan(p.y,p.x+.0001);
            float slit = 4.5 * abs(p.x) + 1.32*p.y*p.y;
            float ray = .5+.18*sin(64.*a + 4.*sin(4.*radius))+.16*cos(41.*a-9.*radius)+.13*cos(a*91.);
            float facet = .5+.5*sin(18.*mirror.y+37.*mirror.x);
            float gleam = pow(max(0.,cos(a*16. + 2.*mirror.y)),8.);
            vec3 hue = mix(vec3(1.,.133,.008),vec3(1.1,.84,.05),ray);
            vec3 c = hue*(.65+.51*facet+.38*gleam)*(1.1-smoothstep(.54,1.02,radius));
            c += vec3(2.1,1.43,.26)*exp(-3.7*abs(slit-1.))*(1.+ray);
            c = mix(vec3(.008,.004,.015),c*radiance,smoothstep(.92,1.03,slit));
            float lamp = pow(max(0.,dot(mirror,normalize(vec3(-.65,.71,.30)))),33.);
            float sky = pow(max(0.,dot(mirror,normalize(vec3(.51,.78,-.3)))),90.);
            c += vec3(.85,.92,1.) * (3.4*lamp + sky + edge*.36);
            gl_FragColor=vec4(c,1.);
        }`;
    const mat = new BABYLON.ShaderMaterial("Fire in amber", scene, { vertexSource, fragmentSource }, {
        attributes: ["position", "uv"], uniforms: ["world", "worldViewProjection", "eyePosition", "radiance"]
    });
    mat.onBindObservable.add(() => mat.setVector3("eyePosition", scene.activeCamera.globalPosition));
    return mat;
}

export async function buildGuardian(scene) {
    const { TransformNode, Mesh, VertexData, Vector3, Color3, PBRMaterial } = BABYLON;
    const v = (x, y, z) => new Vector3(x, y, z);
    const sides = [-1, 1], motions = [];
    const pivot = (name, parent, p = v(0, 0, 0)) => {
        const node = new TransformNode(name, scene);
        node.parent = parent;
        node.position.copyFrom(p);
        return node;
    };
    const root = pivot(info.name, null);
    // Construction yields between heads. Keep the unfinished mesh hidden
    // until the pool has chosen the guardian and positioned its root.
    root.setEnabled(false);
    const trunk = pivot("Jade river", root);
    function finish(name, metal, rough, light) {
        const mat = new PBRMaterial(name, scene);
        mat.metallic = metal;
        mat.roughness = rough;
        mat.emissiveColor = new Color3(...light);
        return mat;
    }
    const skin = finish("Scales", .19, .295, [.001, .006, .005]);
    const gold = finish("Burnished gold", .48, .26, [.031, .012, .001]);
    const stone = finish("Jade inlay", .14, .18, [.004, .079, .059]);
    const eyes = amber(scene);
    // Two seamless maps share a rippled mineral grain. The much smaller
    // high-frequency pits catch the light when the visitor approaches.
    const resolution = 128;
    const luma = new Uint8Array(resolution*resolution*4), bumps = new Uint8Array(luma.length);
    let seed = 23503;
    const field = Float32Array.from({length: resolution*resolution}, (_, i) => {
        seed = (Math.imul(1664525, seed)+1013904223)>>>0;
        const x = i%resolution*TAU/resolution, y = Math.floor(i/resolution)*TAU/resolution;
        const flow = sin(4*x-5*y)+.6*cos(8*y+3*x)+.33*sin(13*x+7*y);
        return .22*(seed/4294967296-.5)+.2*sin(11*x+6*y+3*flow)+.16*cos(20*y+flow*4)+.13*flow;
    });
    for (let i = 0; i<field.length; i++) {
        const x = i%resolution, y = Math.floor(i/resolution);
        const h = field[i], dx = field[y*resolution+(x+1)%resolution]-h, dy = field[(i+resolution)%field.length]-h;
        const value = Math.min(255, 214+h*49);
        luma.set([value, value, value, 255], 4*i);
        bumps.set([128+dx*68, 128+dy*68, 251, 255], 4*i);
    }
    function map(bytes, gamma) {
        const tex = BABYLON.RawTexture.CreateRGBATexture(bytes, resolution, resolution, scene, true, false,
            BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
        tex.gammaSpace = gamma;
        tex.anisotropicFilteringLevel = 16;
        return tex;
    }
    skin.albedoTexture = gold.albedoTexture = map(luma, true);
    skin.bumpTexture = gold.bumpTexture = map(bumps, false);
    skin.bumpTexture.level = .395;
    const metal = new Set([gilt, brass, pale]);
    const axes = [v(1, 0, 0), v(0, 1, 0), v(0, 0, 1)];
    // Each rigid part needs one draw for each of skin, gold, inlay and eyes.
    let batches = new Map();
    function attach(parent) {
        for (const [mat, data] of batches) {
            const mesh = new Mesh(parent.name+" "+mat.name, scene);
            VertexData.ComputeNormals(data.positions, data.indices, data.normals);
            data.applyToMesh(mesh);
            mesh.parent = parent;
            mesh.material = mat;
            mesh.isPickable = false;
        }
        batches = new Map();
    }
    function batch(color) {
        const mat = metal.has(color) ? gold : color === enamel ? stone : color === eyes ? eyes : skin;
        if (!batches.has(mat)) {
            const data = new VertexData();
            data.positions = []; data.indices = []; data.normals = []; data.colors = []; data.uvs = [];
            batches.set(mat, data);
        }
        return batches.get(mat);
    }
    function surface(color, rows, slices, vertex, loop = true) {
        const data = batch(color);
        const count = loop ? slices : slices+1;
        let n = data.positions.length/3;
        for (let i = 0; i<=rows; i++) {
            for (let k = 0; k<count; k++, n++) {
                const [p, tone = 1, c = color, u = 0, w = 0] = vertex(i/rows, k/slices, i, k);
                data.positions.push(p.x, p.y, p.z);
                if (color === eyes) {
                    data.uvs.push(u, w);
                } else {
                    const shade = tone*(.94+.045*cos(32*p.x-28*p.y+6*p.z)+.018*sin(83*p.x+149*p.z));
                    data.colors.push(c[0]*shade, c[1]*shade, c[2]*shade, 1);
                    data.uvs.push(p.x*1.31+p.z*.77, p.y*1.35-p.z*.74);
                }
                if (i>0 && k<slices) {
                    const j = k+1===count ? n-count+1 : n+1;
                    data.indices.push(n-count, n, j-count, j-count, n, j);
                }
            }
        }
    }
    function oval(color, p, x, y, z, tilt = 0, n = 16) {
        const c = cos(tilt), s = sin(tilt);
        surface(color, Math.ceil(n*.55), n, (t, f) => {
            const dx = x*sin(TAU*f)*sin(t*PI), dy = -y*cos(t*PI);
            return [p.add(v(c*dx-s*dy, s*dx+c*dy, z*cos(TAU*f)*sin(t*PI))), .58+.55*t];
        });
    }
    // Follow a smooth centreline carrying a pair of transverse axes. The last
    // two coordinates of each knot are the semi-axes, linearly interpolated.
    function spline(knots, detail, normal, lock = false) {
        const control = knots.map(q => v(...q));
        const p = BABYLON.Curve3.CreateCatmullRomSpline(control, detail).getPoints();
        let a = normal;
        return p.map((at, i) => {
            const tangent = p[Math.min(i+1, p.length-1)].subtract(p[Math.max(i-1, 0)]).normalize();
            if (!a || abs(Vector3.Dot(a, tangent))>.98)
                a = abs(tangent.z)>.89 ? axes[0] : axes[2];
            let b = Vector3.Cross(tangent, a).normalize();
            a = Vector3.Cross(b, tangent).normalize();
            if (lock) {
                a = normal;
                b = normal===axes[2] ? axes[0] : axes[1];
            }
            const j = Math.min(knots.length-2, Math.floor(i/detail)), t = i/detail-j;
            const size = q => (1-t)*(knots[j][q]??knots[j][3])+t*(knots[j+1][q]??knots[j+1][3]);
            const r = size(3), s = size(4);
            return {at, a, b, r, s, tangent};
        });
    }
    function stem(color, knots, n = 9, detail = 3, normal = null) {
        const path = spline(knots, detail, normal);
        surface(color, path.length-1, n, (t, f, i) => {
            const {at, a, b, r, s} = path[i];
            return [at.add(a.scale(r*cos(TAU*f))).add(b.scale(s*sin(TAU*f))), .65+.48*sin(PI*t*.82)+.11*cos(TAU*f*3)];
        });
    }
    // Long, raised leaves of the headdresses, edged in gold and inlaid.
    function flame(side, knots, color = gilt, inlay = brass) {
        const path = spline(knots.map(([x, y, z, w]) => [x*side, y, z, w*.61, w]), 4, axes[2]);
        function layer(paint, width, depth, offset) {
            surface(paint, path.length-1, 14, (t, f, i) => {
                const {at, a, b, r, s} = path[i];
                const z = cos(TAU*f), x = sin(TAU*f);
                const h = offset+depth*z*(1-.29*abs(x));
                return [at.add(a.scale(r*h)).add(b.scale(s*width*x)), .62+.28*sin(PI*t)+.39*abs(z)];
            });
        }
        layer(color, 1, 1, 0);
        layer(inlay, .67, .46, .64);
        layer(pale, .14, .26, 1.03);
    }
    function jewel(p, size, tilt = 0) {
        oval(brass, p, size*.83, size*1.2, size*.58, tilt);
        oval(pale, p.add(v(0, 0, size*.1)), size*.73, size*1.1, size*.58, tilt);
        const c = cos(tilt), s = sin(tilt);
        const rings = [[.02, -.32], [1, .28], [.81, .59], [.45, .79], [0, .88]];
        surface(enamel, 4, 12, (t, f, i) => {
            const [r, z] = rings[i], a = TAU*f+.24*(i%2);
            const dx = size*.59*r*cos(a), dy = size*.95*r*sin(a);
            const tone = .37+.39*cos(5*a+i*2.7)+.71*t;
            return [p.add(v(c*dx-s*dy, s*dx+c*dy, z*size+.079*size)), tone, i===1 ? pine : i===3 ? sea : enamel];
        });
    }
    // Build the neck and the low coils as a single continuous surface each.
    // Place the scales by distance along the spine so they follow its bends.
    function serpent(knots, rows, belly, axis) {
        const curve = spline(knots, 12, axis);
        let length = 0;
        curve.forEach((p, i) => {
            if (i) length+=p.at.subtract(curve[i-1].at).length();
            p.distance = length;
        });
        const sample = t => {
            const d = Math.max(0, Math.min(t, 1))*length;
            let j = 1;
            while (j<curve.length-1 && curve[j].distance<d) j++;
            const a = curve[j-1], b = curve[j], f = (d-a.distance)/(b.distance-a.distance);
            const p = Vector3.Lerp(a.at, b.at, f), x = Vector3.Lerp(a.a, b.a, f).scale(a.r*(1-f)+b.r*f),
                y = Vector3.Lerp(a.b, b.b, f).scale(a.s*(1-f)+b.s*f);
            return (angle, r = 1) => p.add(x.scale(r*cos(angle))).add(y.scale(r*sin(angle)));
        };
        const columns = belly ? 15 : 16;
        const arch = belly ? .77 : 0, step = (TAU-2*arch)/columns;
        surface(ink, curve.length-1, 32, (t, f) => [sample(t)(f*TAU, .983)]);
        for (let row = 0; row<rows; row++) {
            for (let k = 0; k<columns; k++) {
                const edge = belly && (k===0||k===columns-1);
                const scale = edge ? gilt : (k+row)%9===2 ? sea : (k+2*row)%4===1 ? pine : jade;
                const theta = arch+(k+.5)*step;
                const y = row+.5+(k%2)*.46;
                const level = .79+.23*cos(theta)+.14*cos(row*72+k*95);
                surface(scale, 4, 6, (t, f) => {
                    const x = f*2-1;
                    const angle = theta+step*x*(.54-.20*pow(1-t, 3));
                    const h = y+t-.6+abs(x)*.42;
                    const ridge = sin(f*PI);
                    const r = .978+(.055+.084*ridge)*sin(PI*pow(t, .60))+.022*ridge;
                    const tint = t===0 && !edge && (row+k)%4===0 ? gilt : scale;
                    return [sample(h/rows)(angle, r), level*(.35+ridge*.73+.34*cos(t*PI)), tint];
                }, false);
            }
            if (belly) {
                surface(pale, 5, 16, (t, f) => {
                    const x = 2*f-1;
                    const d = row+t-.24+.36*x*x;
                    return [sample(d/rows)(x*arch, 1+.082*sin(t*PI)), (.48+.42*cos(x*1.6))*(.69+.39*sin(t*PI)),
                        t===0 ? brass : t>.78 ? gilt : pale];
                }, false);
            }
        }
        if (belly) for (const side of sides) {
            const rim = [];
            for (let j = 0; j<=rows; j++) rim.push([...sample(j/rows)(side*arch, 1.06).asArray(), .024]);
            stem(pale, rim, 7, 2);
        }
        return sample;
    }
    // Horizontal sections give the snout a flat palate and a high bridge.
    function skull(color, knots) {
        const path = spline(knots, 4, axes[0], true);
        surface(color, path.length-1, 36, (t, f, i) => {
            const {at, r, s} = path[i];
            const y = sin(TAU*f), x = cos(TAU*f), z = at.z;
            const lift = y<0 ? -pow(-y, .53) : y;
            return [v(x*r, at.y+lift*s, z), .69+.42*y+.10*sin(t*33)*cos(6*TAU*f)];
        });
    }
    function eye(head, side, index) {
        const socket = pivot("Amber eye", head, v(side*.417, .148, .489));
        socket.rotation.y = side*.425;
        socket.rotation.z = side*.305;
        oval(ink, v(0, 0, 0), .274, .195, .123, 0, 24);
        const profile = [[0, -.45], [.97, 0], [1, .24], [.84, .62], [.54, .89], [.23, .98], [0, 1]];
        surface(eyes, 6, 24, (t, f, i) => {
            const [r, z] = profile[i], a = TAU*f+(i%2)*PI/24;
            const x = cos(a)*r, y = sin(a)*r;
            return [v(.215*x, .148*y, .131*z+.044), 1, null, x-side*.195*y, y];
        });
        for (let k = 0; k<3; k++) {
            const x = .067-.055*k, y = .065+.014*k, z = .15+.004*k;
            const size = [.029, .012, .008][k];
            oval(ivory, v(x, y, z), size, size, size, 0, 10);
        }
        attach(socket);
        motions.push(t => {
            const time = ((t+index*2.72)%8.37)-4.35;
            socket.scaling.y = 1-.89*exp(-time*time/.005);
        });
    }
    function regalia(center) {
        // Fluted spire, then overlapping arcs that open like lotus petals.
        const tiers = [[.41, .42], [.56, .47], [.66, .355], [.78, .30], [.82, .345], [.89, .28], [1.04, .19], [1.08, .225],
            [1.135, .166], [1.28, .116], [1.32, .146], [1.37, .10], [1.50, .081], [1.57, .047], [1.74, .003]];
        surface(gilt, tiers.length-1, 40, (t, f, i) => {
            const [y, r] = tiers[i], a = f*TAU;
            const d = r*(1+.066*cos(a*10));
            return [v(sin(a)*d, y, -.10-.31*t*t+cos(a)*d), .84+.20*cos(a*10), [2, 5, 8, 11].includes(i) ? brass : gilt];
        });
        for (const [y, r] of tiers.slice(1, 12).filter((_, i) => i%3===0)) {
            for (let k = 0; k<14; k++) {
                const a = k*TAU/14;
                oval(pale, v(sin(a)*r, y, -.10-.31*((y-.41)/1.33)**2+cos(a)*r), .036, .035, .036, 0, 8);
            }
        }
        flame(1, [[0, .25, .52, .057], [0, .50, .41, .225], [0, .71, .31, .19], [0, .91, .23, .085], [0, 1.19, .12, .001]], gilt, red);
        jewel(v(0, .556, .538), .171);
        for (const s of sides) {
            flame(s, [[.15, .37, .33, .14], [.35, .56, .27, .181], [.43, .82, .12, .113], [.40, .95, .07, .071], [.51, 1.27, -.04, .002]], gilt, pine);
            flame(s, [[.38, .22, .19, .15], [.61, .53, .11, .172], [.73, .70, .04, .102], [.72, .88, -.01, .071], [.82, 1.08, -.18, .001]], gilt, red);
            if (center) {
                flame(s, [[.38, .28, -.23, .12], [.73, .49, -.41, .17], [.86, .86, -.54, .12], [.84, 1.13, -.55, .064], [1, 1.43, -.6, .001]]);
            }
            // Arched brows and filigree at the temples.
            stem(gilt, [[.078*s, .18, .602, .033], [.26*s, .344, .572, .074], [.51*s, .415, .447, .091],
                [.71*s, .41, .252, .078], [.85*s, .56, .13, .036], [.86*s, .675, .082, .001]], 12, 4);
            stem(pale, [[.11*s, .214, .633, .012], [.29*s, .316, .635, .020], [.52*s, .365, .50, .022],
                [.72*s, .392, .286, .012], [.82*s, .46, .185, .001]], 7);
            flame(s, [[.5, .12, .16, .12], [.76, .234, .014, .165], [.90, .358, -.13, .098], [1.02, .65, -.30, .001]], gilt, jade);
            flame(s, [[.53, -.067, .14, .097], [.72, -.024, -.015, .15], [.975, .077, -.248, .074], [1.104, .291, -.46, .001]]);
            flame(s, [[.509, -.241, .041, .061], [.71, -.212, -.122, .135], [.964, -.111, -.43, .001]], gilt, pine);
            jewel(v(.697*s, .115, .248), .105, -s*.24);
        }
    }
    function mouth(head, index) {
        const chin = pivot("Lower jaw", head, v(0, -.236, .005));
        skull(jade, [[0, 0, -.31, .01, .01], [0, -.01, -.16, .38, .19], [0, -.034, .16, .474, .152],
            [0, -.076, .55, .378, .117], [0, -.062, .941, .339, .106], [0, -.029, 1.072, .24, .093], [0, -.024, 1.14, .002, .002]]);
        skull(wine, [[0, .064, -.06, .323, .023], [0, .073, .255, .396, .056], [0, .057, .713, .303, .043],
            [0, .045, .996, .259, .039], [0, .058, 1.083, .012, .004]]);
        for (const s of sides) {
            stem(gilt, [[s*.38, .006, .02, .034], [s*.442, .019, .28, .045], [s*.37, .017, .648, .042],
                [s*.291, .016, 1, .041], [s*.15, .018, 1.096, .033], [-s*.008, .019, 1.118, .039]]);
            for (let j = 0; j<8; j++) {
                const z = .33+j*.091, x = s*(.366-.02*j);
                stem(ivory, [[x, .012, z, .046], [x, .073, z, .029], [x*.9, .124+.019*cos(j*4), z-.04, .001]], 8, 2);
            }
            stem(ivory, [[.282*s, -.025, .815, .061], [.358*s, .052, .867, .056], [.424*s, .172, .828, .032], [.447*s, .222, .749, .001]], 10);
            stem(brass, [[s*.368, -.087, .28, .062], [s*.438, -.172, .12, .053], [s*.47, -.298, .035, .028], [s*.437, -.412, .048, .001]]);
        }
        attach(chin);
        const tongue = pivot("Forked tongue", chin, v(0, .114, .446));
        stem(red, [[0, -.066, -.42, .105, .23], [0, 0, 0, .062, .161], [0, .028, .34, .041, .116], [0, -.008, .72, .025, .058]], 14, 4, axes[1]);
        for (const s of sides) {
            stem(red, [[s*.021, 0, .68, .035], [s*.069, -.025, .819, .026], [s*.13, -.085, .942, .018], [s*.226, -.049, 1.14, .001]]);
        }
        attach(tongue);
        motions.push((t, surge) => {
            const snap = pow(.5+.5*cos(t*2.2+index*2), 8);
            chin.rotation.x = .24+.073*sin(3.9*t+index)+.36*snap+.234*surge;
            tongue.rotation.x = .063*sin(16*t+index);
            tongue.scaling.z = .57+.57*pow(.5+.5*cos(3.11*t-index), 4);
        });
    }
    function mask(head, index) {
        skull(jade, [[0, .052, -.662, .005, .005], [0, .067, -.531, .409, .319], [0, .067, -.25, .626, .479],
            [0, .072, .109, .662, .434], [0, .032, .365, .557, .311], [0, .014, .55, .353, .244], [0, -.019, .76, .3, .183],
            [0, -.01, .95, .346, .199], [0, .004, 1.108, .309, .208], [0, .003, 1.199, .171, .132], [0, -.019, 1.243, .002, .002]]);
        skull(wine, [[0, -.197, .024, .33, .052], [0, -.19, .43, .401, .062], [0, -.171, .864, .304, .067],
            [0, -.15, 1.048, .31, .065], [0, -.122, 1.165, .015, .011]]);
        oval(wine, v(0, -.232, .107), .356, .184, .324);
        for (const s of sides) {
            // Paired fangs and smaller recurved teeth.
            for (let i = 0; i<8; i++) {
                const z = .29+.081*i, x = s*(.425-.024*i);
                stem(ivory, [[x, -.173, z, .057], [x, -.25, z, .041], [x*.96, -.346+.039*cos(i*2), z-.048, .001]], 9, 2);
            }
            for (let i = 0; i<3; i++) {
                const x = s*(.04+.078*i);
                stem(ivory, [[x, -.147, 1.134, .042], [x, -.225, 1.128, .033], [x, -.289, 1.094, .001]], 9, 2);
            }
            stem(ivory, [[s*.249, -.109, 1.076, .086], [s*.27, -.269, 1.124, .074], [s*.264, -.402, 1.106, .054],
                [s*.226, -.511, 1.047, .025], [s*.211, -.551, .966, .001]], 14);
            stem(gilt, [[s*.523, -.149, .17, .069], [s*.451, -.133, .475, .067], [s*.285, -.145, .755, .045],
                [s*.306, -.13, 1.033, .053], [s*.215, -.109, 1.139, .047], [-s*.009, -.106, 1.194, .043]], 12);
            // Nose and cheek scrolls.
            oval(sea, v(.215*s, .061, 1.071), .148, .129, .146, .21*s);
            oval(brass, v(.211*s, .088, 1.168), .104, .093, .071, .38*s);
            oval(ink, v(.214*s, .091, 1.193), .069, .061, .062, .32*s);
            stem(pale, [[s*.013, .018, 1.245, .001], [s*.158, .016, 1.235, .027], [s*.29, .048, 1.198, .025],
                [s*.33, .128, 1.122, .019], [s*.28, .214, 1.028, .001]]);
            stem(sea, [[s*.185, .038, .566, .021], [s*.321, -.025, .557, .047], [s*.548, -.017, .406, .064],
                [s*.672, .027, .239, .045], [s*.73, .168, .142, .008]]);
            stem(gilt, [[s*.25, -.071, 1.109, .024], [s*.42, -.113, 1.146, .048], [s*.68, -.046, 1.048, .041],
                [s*.82, .064, .916, .03], [s*.928, .088, .751, .017], [s*1.026, .037, .666, .001]], 10, 5);
            stem(pale, [[s*.47, -.151, .39, .033], [s*.612, -.096, .348, .049], [s*.71, -.224, .293, .043],
                [s*.784, -.426, .191, .033], [s*.909, -.474, .046, .019], [s*.965, -.32, -.098, .001]], 10, 5);
        }
        stem(gilt, [[0, .32, .421, .064], [0, .227, .644, .091], [0, .135, .826, .066],
            [0, .17, 1.021, .079], [0, .27, 1.135, .054], [0, .379, 1.081, .003]], 12, 4);
        regalia(index===0);
        attach(head);
        for (const s of sides) eye(head, s, index);
        mouth(head, index);
    }
    // The collar rests across the breast scales. Small hanging drops counter
    // the bend of the upper body as it turns.
    function collar(neck, spine, large) {
        const y = large ? .545 : .558;
        const center = spine(y)(0, 1.141);
        for (const side of sides) {
            for (const dy of [-.033, 0, .024]) {
                const trim = [];
                for (let j = 0; j<=18; j++) {
                    const t = j/18;
                    const p = spine(y+dy+.11*sin(t*PI*.65))(side*t*PI, dy===0 ? 1.122 : 1.134);
                    trim.push([...p.asArray(), dy>0 ? .045 : dy===0 ? .022 : .033]);
                }
                stem(dy>0 ? gilt : brass, trim, 10, 2);
            }
            for (let j = 1; j<15; j++) {
                const t = j/15;
                const p = spine(y+.11*sin(t*PI*.65))(side*t*PI, 1.15);
                oval(j%2===1 ? enamel : pale, p, .052, .062, .056, 0, 10);
            }
        }
        attach(neck);
        const drop = pivot("Lotus pendant", neck, center);
        const size = large ? 1 : .67;
        drop.scaling.setAll(size);
        jewel(v(0, -.063, 0), .233);
        for (let i = 0; i<20; i++) {
            const a = TAU*i/20;
            oval(pale, v(.147*sin(a), -.063+.24*cos(a), .094), .024, .024, .024, 0, 8);
        }
        for (const s of sides) {
            flame(s, [[.015, -.27, .046, .052], [.197, -.125, .027, .089], [.28, .044, .031, .042], [.377, .159, .031, .001]]);
            stem(pale, [[s*.018, -.274, .05, .027], [s*.068, -.334, .05, .021], [0, -.506, .057, .001]]);
        }
        attach(drop);
        motions.push(t => {
            drop.rotation.z = -neck.rotation.z+.164*sin(3.21*t+center.x);
            drop.rotation.x = -.13+.12*cos(3.97*t+center.x);
        });
    }
    function neck(index) {
        const center = index===0;
        const joint = pivot(center ? "Middle neck" : index>0 ? "Left neck" : "Right neck", trunk);
        const height = center ? 3.92 : index>0 ? 2.63 : 2.96;
        const x = index*2.52, z = center ? .57 : index>0 ? .37 : .11;
        const spine = serpent(center ? [
            [0, -.93, -.20, .96, 1.37], [-.15, .025, .16, 1.04, 1.29], [-.15, 1.16, .14, .818, 1.027],
            [.13, 2.38, -.412, .637, .79], [.11, 3.21, -.30, .55, .645], [0, height-.244, .135, .531, .602], [0, height, z, .422, .519]
        ] : [
            [index*.154, -.716, -.88, .95], [index*.988, .098, -.689, .733], [index*2.03, .673, -.438, .543],
            [index*2.659, 1.362, -.50, .461], [index*2.74, height-.61, z-.71, .413], [index*2.623, height-.2, z-.412, .394], [x, height, z, .379]
        ], center ? 22 : 19, true, axes[2]);
        // Gilded crests along the two flanks of the cobra hood.
        for (const s of sides) {
            for (let j = 0; j<6; j++) {
                const t = .27+j*.085;
                const p = spine(t)(s*1.58, .95);
                const size = (.43+.33*sin(j*.59))*(center ? 1 : .73);
                const knot = (dx, dy, dz, r) => [p.x*s+dx*size, p.y+dy*size, p.z+dz*size, r*size];
                flame(s, [knot(0, 0, 0, .12), knot(.287, .17, -.119, .202), knot(.46, .39, -.16, .117),
                    knot(.514, .61, -.2, .063), knot(.648, .753, -.267, .001)], j%3===2 ? gilt : sea, pine);
            }
        }
        // A second line of swept spines rides along the back of the neck.
        for (let j = 0; j<9; j++) {
            const p = spine(.22+j*.073)(PI, .933);
            const h = (center ? .61 : .436)*(.64+.35*sin(j*.453));
            stem(gilt, [[p.x, p.y, p.z, .13], [p.x, p.y+.14*h, p.z-.39*h, .113],
                [p.x, p.y+.56*h, p.z-.72*h, .074], [p.x, p.y+.97*h, p.z-.91*h, .001]], 10, 3);
        }
        collar(joint, spine, center);
        const head = pivot("Crowned head", joint, v(x, height, z));
        head.scaling.setAll(center ? 1.23 : .953);
        mask(head, index);
        motions.push((t, surge) => {
            const phase = t*1.231+2.19*index;
            const strike = pow(.5+.5*cos(.89*t+2.34*index), 13);
            const hiss = exp(-(((t-23.4-index*.43)/1.58)**2));
            joint.rotation.z = .063*sin(phase)+.036*sin(1.88*t+index)-index*.057*hiss;
            joint.rotation.y = .049*cos(phase)+.067*sin(.85*t);
            joint.rotation.x = .053*cos(phase*.816)+.107*strike+.037*surge;
            head.rotation.y = (center ? .124 : .243)*sin(.872*t+3.65*index)+.064*cos(1.834*t+index)-.158*index+.419*index*hiss;
            head.rotation.z = -.047*sin(phase)+.079*cos(1.64*t+index)-index*.09;
            head.rotation.x = (center ? .14 : .052)+.091*sin(1.483*t+index)+.204*strike-.146*surge-.15*hiss;
        });
    }
    // Two folds of the same looping tail emerge on either side of the trunk.
    for (const side of sides) {
        const coil = pivot("Coil", trunk);
        const spine = serpent([[side*.38, -1.17, .8, .74], [side*1.56, .09, 1.13, .684], [side*2.56, .494, 1.048, .56],
            [side*3.48, .461, .531, .44], [side*3.923, .135, -.27, .378], [side*4.161, -.33, -.9, .319],
            [side*4.18, -.59, -1.4, .26]], 25, false, axes[1]);
        for (let i = 0; i<11; i++) {
            const t = .18+i*.052;
            const p = spine(t)(0, .951), s = .47+.185*sin(i*.54);
            flame(side, [[side*p.x, p.y, p.z, s*.23], [side*p.x+.24*s, p.y+.226*s, p.z-.12, s*.166],
                [side*p.x+.33*s, p.y+.51*s, p.z-.169, s*.091], [side*p.x+.56*s, p.y+.687*s, p.z-.226, .001]],
                i%3===0 ? gilt : sea, pine);
        }
        attach(coil);
        motions.push(t => {
            coil.rotation.z = .047*sin(t*1.77+side);
            coil.rotation.y = .096*sin(t*1.26+side);
        });
    }
    for (const index of [0, -1, 1]) {
        if (globalThis.scheduler?.yield) await scheduler.yield();
        if (scene.isDisposed) return null;
        neck(index);
    }
    const triangles = root.getChildMeshes().reduce((n, mesh) => n+mesh.getTotalIndices()/3, 0);
    function animate(t, surge = 0) {
        trunk.position.y = .063*sin(t*2.04)+.106*surge;
        trunk.rotation.y = .062*sin(.791*t);
        for (const move of motions) move(t, surge);
        const light = .94+.092*cos(3.34*t)+.49*surge;
        eyes.setFloat("radiance", light);
        stone.emissiveColor.set(.004*light, .096*light, .067*light);
    }
    animate(0);
    return {root, triangles, animate};
}
