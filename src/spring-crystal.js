// A polished crown over a dark mineral core. The front facet refracts the
// viewing ray into a rounded approximation of the back of the stone.
const { Vector3, Mesh, VertexData, ShaderMaterial } = BABYLON;
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec2 uv, uv2, uv3;
uniform mat4 world, worldViewProjection;
uniform vec3 eyePosition;
varying vec3 surface, sight, stone, ray;
varying vec2 cut;
void main(){
 gl_Position=worldViewProjection*vec4(position,1.);
 surface=mat3(world)*normal;
 sight=eyePosition-(world*vec4(position,1.)).xyz;
 stone=vec3(uv,uv2.x);
 cut=vec2(uv2.y,uv3.x);
 vec3 localView=normalize(sight)*mat3(world);
 vec3 incident=refract(-localView,normalize(normal),.617);
 float c=cos(uv3.y),s=sin(uv3.y);
 ray=vec3(c*incident.x+s*incident.y,c*incident.y-s*incident.x,incident.z);
}
`;
const fragmentSource = `
precision highp float;
uniform samplerCube sky;
uniform float pulse;
uniform vec3 tint;
varying vec3 surface, sight, stone, ray;
varying vec2 cut;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
void main(){
 vec3 V=normalize(sight),N=normalize(surface);
 vec3 R=reflect(-V,N);
 float edge=pow(1.-clamp(dot(V,N),0.,1.),3.);
 vec3 direction=normalize(ray);
 float b=dot(stone,direction);
 float depth=max(0.,-b+sqrt(max(0.,b*b+1.-dot(stone,stone))));
 vec3 back=stone+depth*direction;
 // Reflected wedges and bands of inclusions lie behind the polished face.
 float angle=atan(back.y,back.x+1e-6);
 float farFacet=hash(vec2(floor(angle*4.46),floor(back.z*3.)));
 float flash=pow(max(0.,cos(angle*14.+back.z*6.)),5.);
 float vein=sin(17.*back.x+6.*back.z+3.*sin(back.y*6.));
 float silk=pow(abs(vein),26.);
 float value=.08+.46*cut.y+.42*farFacet+.27*flash+.09*silk;
 vec3 deep=vec3(.002,.027,.033);
 vec3 green=vec3(.012,.36,.23);
 vec3 colour=mix(deep,green,value*value);
 float rim=length(stone.xy);
 float light=pulse*(.23+.77*flash)*(.32+farFacet);
 colour+=vec3(.36,.67,.062)*light*(1.-smoothstep(.13,.76,rim));
 if(abs(cut.x)>.5){
  // A continuous iris a short distance under the facets. Keep the pupil
  // upright even though the sockets follow the slope of the brows.
  vec2 p=stone.xy+ray.xy*vec2(.105,.185)*max(stone.z,0.);
  p.x-=cut.x*.135*p.y;
  float r=length(p);
  float phi=atan(p.y,p.x+1e-6);
  float strands=sin(93.*phi+sin(r*12.))+sin(137.*phi-4.*r)+sin(57.*phi);
  float fibre=.5+strands*.16;
  float pupil=abs(p.x)*5.85+p.y*p.y*1.52;
  float inner=exp(-3.8*abs(pupil-1.));
  colour+=vec3(.115,.37,.085)*fibre*(1.-smoothstep(.27,.89,r));
  colour+=pulse*vec3(.82,1.25,.108)*(inner*(.45+fibre)+.25*flash);
  colour*=.38+.62*(1.-smoothstep(.65,1.,rim));
  colour=mix(vec3(.001,.005,.009),colour,smoothstep(.93,1.03,pupil));
 }
 if(tint.x>0.){
  float intensity=dot(colour,vec3(.29,.64,.07));
  vec3 fire=mix(tint,vec3(1.,.96,.64),clamp(1.6*intensity,0.,1.));
  colour=fire*intensity*2.65+tint*(.2*flash+.36*edge);
  if(abs(cut.x)>.5)colour=mix(vec3(.002,.004,.008),colour,smoothstep(.012,.082,intensity));
 }
 vec3 skyLight=textureCube(sky,R).rgb;
 float strip=pow(max(0.,dot(R,normalize(vec3(-.48,.71,.54)))),48.);
 float glint=pow(max(0.,dot(R,normalize(vec3(.71,.56,-.31)))),105.);
 vec3 lustre=vec3(.72,.98,1.)*(.045+.76*edge);
 colour+=lustre*min(skyLight,vec3(2.4))+.2*lustre;
 colour+=vec3(.87,1.,.98)*(2.9*strip+3.7*glint);
 gl_FragColor=vec4(colour,1.);
}
`;

export function crystalMaterial(scene, tint = Vector3.Zero()) {
	const mat = new ShaderMaterial(
		"Spring tourmaline",
		scene,
		{ vertexSource, fragmentSource },
		{
			attributes: ["position", "normal", "uv", "uv2", "uv3"],
			uniforms: ["world", "worldViewProjection", "pulse", "eyePosition", "tint"],
			samplers: ["sky"],
		}
	);
	mat.setVector3("tint", tint);
	mat.setTexture("sky", scene.environmentTexture);
	mat.onBindObservable.add(() => mat.getEffect().setVector3("eyePosition", scene.activeCamera.globalPosition));
	return mat;
}

// All crystals moving with one joint share one draw. Facet corners stay
// separate so their normals and the internal reflections break at each edge.
export class Stones {
	data = new VertexData();
	count = 0;
	constructor() {
		for (const key of ["positions", "normals", "uvs", "uvs2", "uvs3", "indices"]) this.data[key] = [];
	}
	cut(centre, [rx, ry, rz], tilt = 0, eye = 0, sides = 16, pointed = false) {
		const c = Math.cos(tilt),
			s = Math.sin(tilt);
		const seed = ++this.count * 17.3;
		const rings = pointed
			? [
					[0, -1],
					[0.91, -0.55],
					[1, 0.36],
					[0.73, 0.76],
					[0, 1],
			  ]
			: [
					[0, -1],
					[0.75, -0.56],
					[1, 0],
					[0.965, 0.28],
					[0.78, 0.63],
					[0.48, 0.88],
					[0.22, 0.973],
					[0, 1],
			  ];
		const data = this.data;
		let last;
		function facet(a, b, d) {
			const normal = Vector3.Cross(b.p.subtract(a.p), d.p.subtract(a.p));
			if (normal.lengthSquared() < 1e-18) return;
			normal.normalize();
			if (Vector3.Dot(normal, a.p.subtract(centre)) < 0) normal.scaleInPlace(-1);
			const start = data.positions.length / 3;
			const tone = 0.5 + 0.5 * Math.sin(374 * normal.x + 117 * normal.z + seed);
			for (const corner of [a, b, d]) {
				data.positions.push(...corner.p.asArray());
				data.normals.push(...normal.asArray());
				data.uvs.push(corner.x, corner.y);
				data.uvs2.push(corner.z, eye);
				data.uvs3.push(tone, tilt);
			}
			data.indices.push(start, start + 1, start + 2);
		}
		rings.forEach(([radius, z], row) => {
			const ring = Array.from({ length: sides }, (_, k) => {
				const angle = (2 * Math.PI * (k + 0.5 * (row % 2))) / sides;
				const x = radius * Math.cos(angle),
					y = radius * Math.sin(angle);
				const p = centre.add(new Vector3(c * x * rx - s * y * ry, s * x * rx + c * y * ry, z * rz));
				return { x, y, z, p };
			});
			if (last)
				for (let k = 0; k < sides; k++) {
					const next = (k + 1) % sides;
					if (row % 2) {
						facet(last[k], ring[k], last[next]);
						facet(ring[k], ring[next], last[next]);
					} else {
						facet(last[k], ring[k], ring[next]);
						facet(last[k], ring[next], last[next]);
					}
				}
			last = ring;
		});
	}
	mount(scene, parent, material) {
		if (!this.count) return;
		const mesh = new Mesh(parent.name + " crystals", scene);
		this.data.applyToMesh(mesh);
		mesh.material = material;
		mesh.parent = parent;
		mesh.isPickable = false;
	}
}
