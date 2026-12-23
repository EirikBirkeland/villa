import { Plant } from "./plant-geometry.js";
import { randomGenerator } from "./noise.js";

const { Vector3, ShaderMaterial } = BABYLON;

// Each droplet carries its launch direction and speed. The same geometry
// becomes a low, irregular splat when it reaches the paving.
const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 worldViewProjection;
uniform float time, height;
varying vec3 tint,N;
void main(){
	float a=uv.x;
	float speed=abs(uv.y);
	bool shard=uv.y<0.;
	float rise=.45+3.65*fract(a*12.83);
	float land=(rise+sqrt(rise*rise+19.62*height))/9.81;
	float t=min(time,land);
	vec2 dir=vec2(cos(a),sin(a));
	vec3 center=vec3(dir.x*speed*t,height+rise*t-4.905*t*t,dir.y*speed*t);
	float spin=t*(6.+16.*fract(a*31.8));
	mat2 rot=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
	vec3 d=position;
	d.xy=rot*d.xy;
	d.yz=rot*d.yz;
	N=normal;
	N.xy=rot*N.xy;
	N.yz=rot*N.yz;
	if(shard){
		float dt=clamp(time-land,0.,.29);
		center.y+=.019+dt*(1.42-4.905*dt);
		center.xz+=dir*.48*dt;
	}else{
		float wet=smoothstep(land-.025,land+.065,time);
		float stretch=max(0.,1.-time*3.5);
		d+=vec3(speed*dir.x,rise,speed*dir.y)*.68*stretch*d.y;
		d.xz*=1.+1.75*wet;
		d.y*=1.-.969*wet;
		N=mix(N,vec3(0.,1.,0.),wet);
		center.y+=.004+wet*.002*fract(a*7.);
	}
	float fade=1.-smoothstep(2.4+fract(a*7.),4.1,time);
	tint=color.rgb;
	gl_Position=worldViewProjection*vec4(center+d*fade,1.);
}`;

const fragmentSource = `
precision highp float;
varying vec3 tint,N;
void main(){
	vec3 n=normalize(N);
	float diff=.42+.7*abs(dot(n,normalize(vec3(.25,.87,-.51))));
	float gloss=pow(abs(dot(n,normalize(vec3(.35,.81,.7)))),22.);
	gl_FragColor=vec4(tint*diff+vec3(.64,.46,.46)*gloss,1.);
}`;

export function scorpionBurst(scene) {
	const rand = randomGenerator(732);
	const batch = new Plant();
	for (let i = 0; i < 242; i++) {
		const shard = i < 24,
			chunk = i < 57;
		const a = i * 2.4 + rand() * 0.8;
		const speed = shard ? -(0.42 + rand() * 1.7) : 0.04 + 2.8 * rand() ** 2;
		const size = chunk ? 0.026 + 0.043 * rand() : 0.005 + 0.019 * rand();
		const c = shard
			? i % 3
				? [0.018, 0.198, 0.167]
				: [0.41, 0.172, 0.036]
			: [0.32 + 0.62 * rand(), 0.004 + 0.019 * rand(), 0.014 + 0.02 * rand()];
		const sides = shard ? 5 : 9;
		for (let row = 0; row <= 6; row++) {
			const lat = (row * Math.PI) / 6;
			for (let col = 0; col < sides; col++) {
				const phi = (col * Math.PI * 2) / sides;
				const r = size * Math.sin(lat) * (1 + rand() * (chunk ? 0.47 : 0.08));
				const point = new Vector3(Math.cos(phi) * r, Math.cos(lat) * size * (shard ? 0.31 : 1), Math.sin(phi) * r * (shard ? 1.67 : 0.77));
				batch.point(point, c, 0.61 + 0.34 * rand(), a, speed);
			}
			if (row) batch.join(sides, true);
		}
	}
	const pieces = batch.mesh(scene, null, "Scorpion burst");
	pieces.receiveShadows = false;
	pieces.isPickable = false;
	pieces.alwaysSelectAsActiveMesh = true;
	pieces.setEnabled(false);
	const effects = [];
	function explode(index, position, ground, time) {
		if (!effects[index]) {
			const mesh = index ? pieces.clone("Scorpion burst " + index) : pieces;
			mesh.material = new ShaderMaterial(
				"Blood and shell",
				scene,
				{ vertexSource, fragmentSource },
				{
					attributes: ["position", "normal", "color", "uv"],
					uniforms: ["worldViewProjection", "time", "height"],
				}
			);
			mesh.material.backFaceCulling = false;
			effects[index] = { mesh };
		}
		const effect = effects[index],
			mesh = effect.mesh;
		effect.start = time;
		mesh.position.set(position.x, ground + 0.003, position.z);
		mesh.rotation.y = index * 1.37;
		mesh.material.setFloat("height", Math.max(0.09, position.y + 0.19 - ground)).setFloat("time", 0);
		mesh.setEnabled(true);
	}
	function step(t) {
		for (const effect of effects) {
			if (!effect?.mesh.isEnabled()) continue;
			const age = t - effect.start;
			if (age > 4.1) effect.mesh.setEnabled(false);
			else effect.mesh.material.setFloat("time", age);
		}
	}
	function clear() {
		for (const effect of effects) effect?.mesh.setEnabled(false);
	}
	return { explode, step, clear };
}
