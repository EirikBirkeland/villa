import { randomGenerator } from "./noise.js";

const { MeshBuilder, ShaderMaterial, Vector3, Color4, ParticleSystem, Engine } = BABYLON;
const surface = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 coord;
void main(){
	coord=2.*uv-1.;
	gl_Position=worldViewProjection*vec4(position,1.);
}`;

// A ribbon facing the eye keeps the core narrow even at a grazing angle.
const rayVertex = `
precision highp float;
attribute vec3 position;
uniform vec3 source, target, eye;
uniform mat4 viewProjection;
varying vec2 coord;
void main(){
	vec3 axis=target-source;
	vec3 across=normalize(cross(axis,eye-source));
	vec3 p=source+(position.y+.5)*axis+position.x*across;
	coord=vec2(position.x,(position.y+.5)*length(axis));
	gl_Position=viewProjection*vec4(p,1.);
}`;
const rayFragment = `
precision highp float;
uniform float time, power;
varying vec2 coord;
void main(){
	float x=coord.x/(.22+.78*power), y=coord.y;
	float u=y*8.-time*19.;
	float d=abs(x);
	float core=1.-smoothstep(.013,.035,d);
	float thread=exp(-5000.*pow(abs(x-.084*sin(u)),2.))+
		exp(-5400.*pow(abs(x+.084*sin(u+.23)),2.));
	vec3 light=vec3(.51,1.,.07);
	vec3 plasma=vec3(3.,3.5,1.7)*core+light*(2.1*exp(-d*27.)+.39*thread);
	plasma+=vec3(.08,.72,.12)*exp(-d*8.)*(.75+.24*sin(u*1.35));
	gl_FragColor=vec4(plasma*power,1.);
}`;
const markFragment = `
precision highp float;
varying vec2 coord;
uniform float time, power;
void main(){
	float r=length(coord);
	vec3 c=vec3(.23,1.,.05)*exp(-r*4.)*3.85;
	c+=vec3(3.,3.,1.)*exp(-r*13.);
	gl_FragColor=vec4(c*power*(1.-smoothstep(.72,1.,r)),1.);
}`;
const flareFragment = `
precision highp float;
varying vec2 coord;
uniform float time, power;
void main(){
	float r=length(coord);
	float a=atan(coord.y,coord.x+.0001);
	float spokes=pow(abs(cos(3.*a+time*1.4)),17.);
	float flare=exp(-abs(coord.y)*75.-r*2.5);
	vec3 c=vec3(.32,1.,.036)*(.7+spokes)*exp(-r*4.2);
	c+=vec3(1.2,1.5,.45)*(flare+3.*exp(-r*14.));
	c+=vec3(.64,1.,.16)*(1.-smoothstep(.006,.018,abs(r-.215)))*(.6+.4*cos(11.*a-6.*time));
	gl_FragColor=vec4(c*power*(1.-smoothstep(.73,1.,r)),1.);
}`;
const waterVertex = `
precision highp float;
attribute vec3 position,normal;
uniform mat4 world,worldViewProjection;
uniform float time;
varying vec3 point,local;
void main(){
	local=normal;
	float wave=sin(local.x*6.+time*3.)*cos(local.y*7.-time*4.)*sin(local.z*5.+time);
	vec3 p=position*(1.+.052*wave);
	point=(world*vec4(p,1.)).xyz;
	gl_Position=worldViewProjection*vec4(p,1.);
}`;
const waterFragment = `
precision highp float;
uniform samplerCube sky;
uniform vec3 eye;
uniform float time;
varying vec3 point,local;
void main(){
	vec3 n=normalize(local),v=normalize(eye-point);
	vec3 flow=sin(n.yzx*7.+time*2.+cos(n.zxy*5.-time));
	vec3 normal=normalize(n+.105*flow);
	vec3 reflected=reflect(-v,normal);
	float rim=pow(1.-clamp(dot(n,v),0.,1.),2.);
	float caustic=sin(10.*n.y+3.*flow.x+time*2.4)+cos(9.*n.z+2.*flow.y-time*3.)+sin(8.*n.x+time+flow.z);
	float foam=exp(-abs(caustic)*5.);
	float swirl=sin(n.y*15.+4.*sin(n.x*2.9+n.z+time*1.5)+time*4.);
	float glint=pow(max(0.,dot(reflected,normalize(vec3(-.44,.78,.6)))),26.);
	vec3 c=mix(vec3(.003,.012,.15),vec3(.014,.48,.8),.41-.4*n.y+.24*swirl);
	float curl=n.y+.26*sin(n.z*4.+time*3.)+.31*n.x+.04*flow.x;
	float lace=exp(-56.*abs(curl))+.38*exp(-41.*abs(curl-.08));
	c+=vec3(.53,1.53,1.69)*lace;
	c+=vec3(.055,.88,1.45)*(.83*foam+1.85*rim+.55*pow(max(0.,swirl),12.));
	c+=vec3(.45,.84,1.)*min(vec3(2.),textureCube(sky,reflected).rgb)*(.11+rim);
	c+=vec3(3.2)*glint+vec3(.81,1.,1.)*pow(rim,3.);
	gl_FragColor=vec4(c,.89+.11*rim);
}`;

// Use one set of effect meshes and emitters for the entire encounter.
export function springMagic(scene, sound) {
	const plane = (name) => MeshBuilder.CreatePlane(name, { size: 1 }, scene);
	const beam = plane("Stinger beam"),
		flare = plane("Stinger flare");
	const mark = MeshBuilder.CreateGround("Laser footprint", { width: 1.85, height: 1.85 }, scene);
	flare.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
	beam.alwaysSelectAsActiveMesh = true;
	function shader(mesh, vertexSource, fragmentSource, uniforms, water = false) {
		const mat = new ShaderMaterial(
			mesh.name,
			scene,
			{ vertexSource, fragmentSource },
			{
				attributes: water ? ["position", "normal"] : ["position", "uv"],
				uniforms: ["world", "worldViewProjection", "viewProjection", "time", ...uniforms],
				samplers: water ? ["sky"] : [],
				needAlphaBlending: true,
			}
		);
		if (water) mat.setTexture("sky", scene.environmentTexture);
		else {
			mat.backFaceCulling = false;
			mat.alphaMode = Engine.ALPHA_ADD;
		}
		mesh.material = mat;
		mesh.isPickable = false;
		mesh.setEnabled(false);
		return mat;
	}
	const beamMat = shader(beam, rayVertex, rayFragment, ["source", "target", "eye", "power"]);
	shader(mark, surface, markFragment, ["power"]);
	shader(flare, surface, flareFragment, ["power"]);
	const bead = new BABYLON.DynamicTexture("Water bead", 64, scene, false);
	const pen = bead.getContext();
	const radial = pen.createRadialGradient(29, 27, 0, 32, 32, 32);
	for (const [r, c] of [
		[0, "#ffffff"],
		[0.23, "#ffffffd0"],
		[0.47, "#ffffff32"],
		[0.7, "#ffffffaa"],
		[0.78, "#ffffff30"],
		[1, "#ffffff00"],
	])
		radial.addColorStop(r, c);
	pen.fillStyle = radial;
	pen.fillRect(0, 0, 64, 64);
	bead.hasAlpha = true;
	bead.update();
	function particles(green) {
		const drops = new ParticleSystem(green ? "Burning spray" : "Trailing water", 220, scene);
		drops.emitter = new Vector3();
		drops.particleTexture = bead;
		drops.createSphereEmitter(green ? 0.11 : 0.3);
		drops.minSize = green ? 0.028 : 0.044;
		drops.maxSize = green ? 0.078 : 0.13;
		drops.minLifeTime = 0.19;
		drops.maxLifeTime = 0.55;
		drops.minEmitPower = green ? 1.3 : 0.16;
		drops.maxEmitPower = green ? 3.6 : 1.05;
		drops.gravity.y = -4.6;
		drops.color1 = green ? new Color4(0.65, 1, 0.06, 1) : new Color4(0.08, 0.72, 1.4, 1);
		drops.color2 = green ? new Color4(1, 1, 0.46, 0.8) : new Color4(0.58, 1, 1, 0.85);
		drops.colorDead = new Color4(0.02, 0.31, 0.56, 0);
		drops.blendMode = ParticleSystem.BLENDMODE_ADD;
		drops.emitRate = 0;
		drops.updateSpeed = 1 / 60;
		return drops;
	}
	const sparks = particles(true);
	const balls = [0, 1].map((i) => {
		const ball = MeshBuilder.CreateSphere("Breath bubble " + i, { diameter: 2, segments: 30 }, scene);
		const mat = shader(ball, waterVertex, waterFragment, ["eye"], true);
		return { ball, mat, drops: particles(false) };
	});
	// Fade the current voice even if the player interrupts a cast with R.
	let voice;
	function tone(power) {
		if (voice) {
			voice.gain.gain.setTargetAtTime(0.064 * power, voice.gain.context.currentTime, 0.024);
			return;
		}
		const ctx = sound?.context;
		if (!ctx) return;
		const now = ctx.currentTime;
		const source = ctx.createOscillator(),
			gain = ctx.createGain();
		source.type = "sawtooth";
		source.frequency.setValueAtTime(760, now);
		source.frequency.exponentialRampToValueAtTime(102, now + 0.18);
		source.frequency.linearRampToValueAtTime(72, now + 3.6);
		gain.gain.setValueAtTime(0, now);
		gain.gain.linearRampToValueAtTime(0.064 * power, now + 0.025);
		source.connect(gain);
		sound.connectToMaster(gain);
		source.start();
		source.onended = () => gain.disconnect();
		voice = {
			gain,
			fade() {
				const time = ctx.currentTime;
				const level = gain.gain.value;
				gain.gain.cancelScheduledValues(time);
				gain.gain.setValueAtTime(level, time);
				gain.gain.linearRampToValueAtTime(0, time + 0.08);
				source.stop(time + 0.08);
			},
		};
	}
	function beamOff() {
		voice?.fade();
		voice = null;
		for (const mesh of [beam, flare, mark]) mesh.setEnabled(false);
		sparks.emitRate = 0;
	}
	function clear() {
		beamOff();
		for (const { ball } of balls) ball.setEnabled(false);
		for (const ps of [sparks, ...balls.map((o) => o.drops)]) {
			ps.emitRate = 0;
			ps.manualEmitCount = -1;
			ps.stop();
			ps.reset();
		}
	}
	return {
		clear,
		beamOff,
		crack() {
			const ctx = sound?.context;
			if (!ctx) return;
			const snap = ctx.createBufferSource();
			const rate = ctx.sampleRate;
			const buffer = ctx.createBuffer(1, Math.ceil(rate * 0.42), rate);
			const samples = buffer.getChannelData(0),
				rand = randomGenerator(842);
			let low = 0;
			for (let i = 0; i < samples.length; i++) {
				const t = i / rate,
					noise = rand() * 2 - 1;
				low += 0.19 * (noise - low);
				const shock = Math.sin(2 * Math.PI * t * (116 - 143 * t));
				samples[i] =
					0.34 * noise * Math.exp(-81 * t) +
					0.43 * shock * Math.exp(-22 * t) +
					0.61 * low * Math.exp(-16 * t) +
					0.22 * noise * Math.exp(-151 * Math.abs(t - 0.045));
			}
			snap.buffer = buffer;
			sound.connectToMaster(snap);
			snap.start();
		},
		beam(source, target, t, power) {
			tone(power);
			for (const mesh of [beam, flare, mark]) {
				mesh.setEnabled(true);
				mesh.material.setFloat("time", t).setFloat("power", power);
			}
			beamMat.setVector3("source", source).setVector3("target", target).setVector3("eye", scene.activeCamera.position);
			flare.position.copyFrom(source);
			flare.scaling.setAll(0.52 + 1.53 * power);
			mark.position.copyFrom(target);
			sparks.emitter.copyFrom(target);
			sparks.emitRate = 185 * power * power;
			if (!sparks.isStarted()) sparks.start();
		},
		orb(i, at, t, radius, flying) {
			const { ball, mat, drops } = balls[i];
			ball.setEnabled(true);
			ball.position.copyFrom(at);
			ball.scaling.setAll(Math.max(0.001, radius));
			mat.setVector3("eye", scene.activeCamera.position).setFloat("time", t + i * 2.3);
			drops.emitter.copyFrom(at);
			drops.minEmitPower = 0.16;
			drops.maxEmitPower = 1.05;
			drops.emitRate = flying ? 198 : radius * 245;
			if (!drops.isStarted()) drops.start();
		},
		burst(i, at) {
			const { ball, drops } = balls[i];
			ball.setEnabled(false);
			drops.emitter.copyFrom(at);
			drops.emitRate = 0;
			drops.minEmitPower = 1.1;
			drops.maxEmitPower = 4.3;
			drops.manualEmitCount = 90;
		},
	};
}
