import { scorpionBurst } from "./scorpion-burst.js";
import { Plant } from "./plant-geometry.js";
import { Stones, crystalMaterial } from "./spring-crystal.js";
import { randomGenerator } from "./noise.js";

const { Vector3, ShaderMaterial } = BABYLON;
const { sin, cos, PI, hypot } = Math;
const turn = 2 * PI;
const v = (x, y, z) => new Vector3(x, y, z);

// Each scorpion shares the same geometry. UVs carry the moving part and
// distance from its joint. Keep the roots still as the limbs flex.
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world,worldViewProjection;
uniform float clock,cry,stride;
uniform vec3 eye;
varying vec3 tint,N,view,local;
void main(){
	vec3 p=position;
	float t=clock*22., id=abs(uv.x), side=sign(uv.x);
	if(id==1.){
		p.z+=.055*side*cos(t)*uv.y*stride;
		p.y+=.048*max(0.,side*sin(t))*uv.y*stride;
	}else if(id==2. || id==5.){
		p.y+=uv.y*(.032*side*sin(t*.42)+.045*cry);
		p.x+=side*uv.y*(.018*cos(t*.21)+.026*cry);
		if(id==5.) p.x+=side*max(0.,p.z-.34)*(.17*sin(t*.34)+.14*cry);
	}else if(id==3.){
		p.y-=uv.y*.035*cry;
	}else if(id==4.){
		p.x+=uv.y*uv.y*(.092*sin(t*.18)+.054*cry);
		p.y+=uv.y*(.056+.017*cos(t*.23)+.048*cry);
	}
	gl_Position=worldViewProjection*vec4(p,1.);
	N=mat3(world)*normal;
	view=eye-(world*vec4(p,1.)).xyz;
	tint=color.rgb;
	local=position;
}`;
const fragmentSource = `
precision highp float;
varying vec3 tint,N,view,local;
void main(){
	vec3 v=normalize(view), n=normalize(N);
	if(dot(n,v)<0.) n=-n;
	vec3 sun=normalize(vec3(-.52,.92,.39)), pool=normalize(vec3(.67,.42,-.66));
	vec3 p=local*171.;
	float veins=sin(p.x*1.4+2.*sin(p.z))*cos(p.z+p.y*.5)+.5*sin(4.*p.y+3.*cos(p.x));
	float speckle=fract(sin(dot(floor(p*4.),vec3(12.93,54.3,78.1)))*1387.);
	float grain=sin(3.*p.x+7.*p.y+2.*p.z+veins*4.);
	n=normalize(n+.085*vec3(grain,speckle-.5,veins));
	float luster=pow(max(0.,dot(n,normalize(sun+v))),48.);
	float rim=pow(1.-max(dot(n,v),0.),3.);
	vec3 key=vec3(1.,.84,.63)*max(0.,dot(n,sun));
	vec3 fill=vec3(.24,.82,.98)*max(0.,dot(n,pool));
	vec3 c=tint*(.32+1.12*key+.95*fill)*(.78+.23*veins+.31*speckle+.10*grain);
	c+=vec3(.92,.99,1.)*luster*(.21+.46*speckle);
	c+=vec3(.09,.41,.37)*rim*(.32+.68*max(0.,n.y));
	gl_FragColor=vec4(c*smoothstep(-.08,.155,local.y),1.);
}`;

function model(scene) {
	const shape = new Plant(),
		gems = new Stones();
	const jade = [0.017, 0.169, 0.143],
		shell = [0.019, 0.093, 0.098],
		bronze = [0.35, 0.145, 0.046],
		gold = [0.61, 0.306, 0.093],
		horn = [0.75, 0.57, 0.31],
		dark = [0.006, 0.016, 0.023],
		venom = [0.56, 1.12, 0.084];

	// Taper each piece along its centre line. Carry the cross section along
	// the curve so even the hook on the sting keeps its ridges.
	function sweep(color, points, widths, part = 0, weight = 0, sides = 16, steps = 5, height = 1) {
		// Sample even the narrow tarsi at least twice per ridge.
		sides = Math.max(14, Math.round((sides * 4) / 3));
		const path = BABYLON.Curve3.CreateCatmullRomSpline(points, steps).getPoints();
		let up = Vector3.Up();
		for (let i = 0; i < path.length; i++) {
			const t = i / (path.length - 1),
				pos = path[i];
			const axis = path[Math.min(path.length - 1, i + 1)].subtract(path[Math.max(0, i - 1)]).normalize();
			if (Math.abs(Vector3.Dot(axis, up)) > 0.99) up = Vector3.Right();
			const across = Vector3.Cross(up, axis).normalize();
			up = Vector3.Cross(axis, across);
			const s = t * (widths.length - 1),
				k = Math.min(Math.floor(s), widths.length - 2);
			const r = widths[k] + (widths[k + 1] - widths[k]) * (s - k);
			for (let a = 0; a < sides; a++) {
				const angle = (turn * a) / sides,
					rib = cos(7 * angle + 2 * t) + 0.38 * sin(12 * angle - t * 5),
					lip = sin(t * PI) * Math.pow(0.5 + 0.5 * cos(27 * t + 1.6 * sin(4 * angle)), 3);
				const point = pos
					.add(across.scale(r * cos(angle) * (1 + 0.065 * rib + 0.066 * lip)))
					.add(up.scale(height * r * sin(angle) * (1 + 0.074 * rib + 0.076 * lip)));
				const w = typeof weight === "number" ? weight : weight[0] + (weight[1] - weight[0]) * t;
				shape.point(point, color, 0.78 + 0.23 * sin(angle) + 0.19 * rib + 0.27 * lip, part, w);
			}
			if (i) shape.join(sides, true);
		}
	}

	// An elongated, seven-plated abdomen with a fine bronze trailing edge.
	sweep(shell, [v(0, 0.12, -0.324), v(0, 0.144, -0.132), v(0, 0.15, 0.065), v(0, 0.149, 0.226)], [0.043, 0.117, 0.139, 0.06], 0, 0, 36, 8, 0.58);
	for (let i = 0; i < 7; i++) {
		const z = 0.038 - i * 0.047,
			w = 0.14 + 0.013 * sin(i * 0.95) - 0.008 * i;
		const y = 0.153 - 0.004 * i;
		const plate = (d) => v(0, y, z + d);
		sweep(jade, [plate(-0.039), plate(-0.019), plate(0.005), plate(0.04)], [0.61 * w, w, 0.99 * w, 0.72 * w], 0, 0, 36, 5, 0.64);
		sweep(bronze, [plate(-0.026), plate(-0.02), plate(-0.016)], [0.885 * w, 1.018 * w, 0.96 * w], 0, 0, 30, 3, 0.65);
		for (const side of [-1, 1]) {
			const at = v(side * w * 0.81, y + w * 0.37, z);
			sweep(
				i % 2 ? bronze : jade,
				[at, at.add(v(side * 0.027, 0.009, -0.017)), at.add(v(side * 0.037, 0.021, -0.054))],
				[0.019, 0.014, 0.0006],
				0,
				0,
				12,
				4
			);
		}
	}

	// Five armoured tail segments folded over one shoulder. Separate collars,
	// alternating spurs, a swollen venom sac and one curved, tapering barb.
	const joints = [
		v(0, 0.13, -0.287),
		v(-0.016, 0.221, -0.432),
		v(-0.063, 0.408, -0.448),
		v(-0.117, 0.555, -0.325),
		v(-0.159, 0.612, -0.119),
		v(-0.171, 0.574, 0.053),
	];
	for (let i = 0; i < 5; i++) {
		const a = joints[i],
			b = joints[i + 1],
			at = (t) => Vector3.Lerp(a, b, t),
			r = 0.066 - i * 0.002;
		const span = [i / 5, (i + 1) / 5];
		sweep(shell, [at(-0.11), at(0.05), at(0.53), at(0.8), at(1.06)], [0.024, r * 0.91, r, r * 0.91, 0.025], 4, span, 28, 5);
		sweep(bronze, [at(0.03), at(0.15), at(0.24)], [r * 0.81, r * 1.03, r * 0.89], 4, (i + 0.15) / 5, 28, 4);
		sweep(jade, [at(0.21), at(0.41), at(0.76), at(0.91)], [r * 0.84, r * 1.06, r * 1.03, r * 0.66], 4, span, 28, 5);
		sweep(venom, [at(0.88), at(0.948), at(0.994)], [0.028, 0.041, 0.025], 4, (i + 0.94) / 5, 18, 3);
		for (const side of [-1, 1]) {
			const spur = at(0.42).add(v(side * r * 0.77, 0, 0));
			sweep(
				bronze,
				[spur, spur.add(v(side * 0.031, 0.008, -0.01)), spur.add(v(side * 0.044, 0.031, -0.042))],
				[0.019, 0.014, 0.0007],
				4,
				(i + 0.42) / 5,
				12,
				4
			);
		}
	}
	sweep(jade, [joints[5], v(-0.172, 0.56, 0.112), v(-0.171, 0.515, 0.163), v(-0.17, 0.467, 0.195)], [0.035, 0.083, 0.066, 0.023], 4, 1, 32, 7);
	sweep(gold, [v(-0.171, 0.518, 0.149), v(-0.17, 0.495, 0.183), v(-0.166, 0.467, 0.206)], [0.058, 0.047, 0.032], 4, 1, 24, 4);
	sweep(
		horn,
		[v(-0.167, 0.483, 0.19), v(-0.158, 0.44, 0.221), v(-0.138, 0.385, 0.231), v(-0.118, 0.339, 0.216)],
		[0.038, 0.03, 0.016, 0.0004],
		4,
		1,
		24,
		8
	);

	// Head shield, inset eyes and tusks. The crystals use the adult's shader.
	sweep(jade, [v(0, 0.149, 0.007), v(0, 0.17, 0.094), v(0, 0.174, 0.167), v(0, 0.144, 0.216)], [0.089, 0.157, 0.138, 0.022], 0, 0, 44, 9, 0.69);
	sweep(dark, [v(0, 0.14, 0.152), v(0, 0.125, 0.204), v(0, 0.124, 0.223)], [0.084, 0.079, 0.012], 3, 0.58, 28, 5, 0.62);
	sweep(bronze, [v(0, 0.235, 0.213), v(0, 0.27, 0.157), v(0, 0.322, 0.07), v(0, 0.363, 0.009)], [0.016, 0.036, 0.021, 0.0004], 0, 0, 18, 6);
	gems.cut(v(0, 0.275, 0.196), [0.021, 0.04, 0.031], 0, 0, 12, true);
	for (const side of [-1, 1]) {
		const p = (x, y, z) => v(x * side, y, z);
		const brow = [p(0.003, 0.204, 0.231), p(0.065, 0.232, 0.208), p(0.129, 0.254, 0.153), p(0.174, 0.325, 0.058)];
		sweep(bronze, brow, [0.014, 0.033, 0.031, 0.0004], 0, 0, 24, 6);
		sweep(
			gold,
			brow.map((q) => q.add(v(0, 0.012, 0.013))),
			[0.004, 0.018, 0.011, 0.0004],
			0,
			0,
			14,
			5
		);
		sweep(dark, [p(0.005, 0.17, 0.201), p(0.069, 0.194, 0.194), p(0.136, 0.208, 0.155)], [0.023, 0.058, 0.026], 0, 0, 24, 7);
		gems.cut(p(0.069, 0.201, 0.216), [0.053, 0.029, 0.041], side * 0.33, side, 24);
		for (let n = 0; n < 3; n++) {
			const root = p(0.089 + n * 0.026, 0.22, 0.11 - 0.04 * n);
			sweep(
				n === 1 ? bronze : jade,
				[root, root.add(p(0.032, 0.026, -0.029)), root.add(p(0.071, 0.085, -0.099))],
				[0.034, 0.019, 0.001],
				0,
				0,
				14,
				5
			);
			const x = 0.015 + n * 0.021;
			sweep(
				horn,
				[p(x, 0.159, 0.213), p(x, 0.14, 0.242), p(x - 0.009, 0.111 - n * 0.009, 0.246 - n * 0.007)],
				[0.013, 0.011, 0.0005],
				0,
				0,
				12,
				4
			);
		}
		sweep(
			bronze,
			[p(0.086, 0.164, 0.182), p(0.091, 0.119, 0.214), p(0.077, 0.092, 0.243), p(0.039, 0.097, 0.268)],
			[0.023, 0.021, 0.015, 0.0005],
			3,
			[0, 1],
			18,
			5
		);
		// Four jointed legs on each side. Alternate contact in diagonal pairs.
		for (let n = 0; n < 4; n++) {
			const gait = side * (n % 2 ? 1 : -1),
				z = 0.082 - 0.082 * n,
				reach = 0.34 + 0.059 * sin(n);
			const hip = p(0.092, 0.124, z),
				knee = p(reach * 0.67, 0.19, z * 1.49),
				ankle = p(reach, 0.054, z * 1.94);
			sweep(shell, [hip, Vector3.Lerp(hip, knee, 0.55), knee], [0.026, 0.037, 0.024], gait, [0, 0.42], 16, 5);
			sweep(bronze, [Vector3.Lerp(hip, knee, 0.8), knee, Vector3.Lerp(knee, ankle, 0.23)], [0.028, 0.037, 0.023], gait, 0.42, 14, 5);
			sweep(jade, [knee, Vector3.Lerp(knee, ankle, 0.36), ankle], [0.024, 0.033, 0.012], gait, [0.42, 0.92], 16, 6);
			sweep(horn, [ankle, p(reach + 0.015, 0.028, z * 2), p(reach + 0.036, 0.001, z * 2.19)], [0.016, 0.01, 0.0006], gait, [0.92, 1], 12, 4);
		}
		// Long pedipalps with a fixed hooked finger and a mobile inner finger.
		const claw = side * 2,
			mobile = side * 5;
		sweep(bronze, [p(0.085, 0.129, 0.11), p(0.175, 0.124, 0.148), p(0.234, 0.144, 0.197)], [0.032, 0.048, 0.035], claw, [0, 0.54], 20, 6);
		sweep(shell, [p(0.19, 0.122, 0.154), p(0.27, 0.145, 0.214), p(0.292, 0.174, 0.287)], [0.033, 0.04, 0.056], claw, [0.38, 1], 22, 7);
		sweep(
			jade,
			[p(0.273, 0.169, 0.234), p(0.302, 0.19, 0.292), p(0.301, 0.201, 0.349), p(0.335, 0.21, 0.388)],
			[0.047, 0.094, 0.088, 0.039],
			claw,
			1,
			32,
			7,
			0.84
		);
		sweep(
			jade,
			[p(0.335, 0.199, 0.303), p(0.361, 0.213, 0.391), p(0.33, 0.224, 0.473), p(0.265, 0.232, 0.524)],
			[0.047, 0.048, 0.027, 0.0006],
			claw,
			1,
			24,
			7
		);
		sweep(
			bronze,
			[p(0.341, 0.251, 0.331), p(0.366, 0.247, 0.391), p(0.34, 0.242, 0.473), p(0.266, 0.232, 0.525)],
			[0.02, 0.022, 0.012, 0.0004],
			claw,
			1,
			16,
			6
		);
		sweep(
			shell,
			[p(0.27, 0.189, 0.308), p(0.231, 0.184, 0.384), p(0.209, 0.199, 0.442), p(0.222, 0.214, 0.49)],
			[0.048, 0.035, 0.017, 0.0005],
			mobile,
			1,
			24,
			6
		);
		sweep(horn, [p(0.226, 0.198, 0.399), p(0.213, 0.214, 0.448), p(0.222, 0.216, 0.491)], [0.027, 0.014, 0.0004], mobile, 1, 14, 5);
		for (let i = 0; i < 4; i++) {
			const z = 0.247 + i * 0.03;
			sweep(
				i === 2 ? gold : bronze,
				[p(0.281, 0.249, z), p(0.327, 0.263, z + 0.026), p(0.386, 0.266, z + 0.008)],
				[0.019, 0.015, 0.0003],
				claw,
				1,
				12,
				4
			);
			const x = 0.32 - 0.007 * i;
			sweep(
				horn,
				[p(x, 0.214, 0.38 + 0.024 * i), p(x - 0.017, 0.22, 0.392 + 0.024 * i), p(x - 0.034, 0.22, 0.401 + 0.024 * i)],
				[0.012, 0.009, 0.0004],
				claw,
				1,
				10,
				3
			);
		}
	}
	const mesh = shape.mesh(scene, null, "Young scorpion");
	const crystals = crystalMaterial(scene);
	crystals.setFloat("pulse", 0.89);
	gems.mount(scene, mesh, crystals);
	groundShadow(scene, mesh);
	mesh.receiveShadows = false;
	mesh.setEnabled(false);
	return mesh;
}

// A soft contact shadow under the body and each pincer. It appears
// once the scorpion has landed and follows the same squash as the shell.
function groundShadow(scene, parent) {
	const shadow = BABYLON.MeshBuilder.CreateGround("Scorpion shadow", { width: 1.28, height: 1.48 }, scene);
	shadow.parent = parent;
	shadow.isPickable = false;
	const vertexSource = `precision highp float;
	attribute vec3 position;
	uniform mat4 worldViewProjection;
	varying vec2 p;
	void main(){
		p=position.xz;
		gl_Position=worldViewProjection*vec4(position,1.);
	}`;
	const fragmentSource = `precision highp float;
	varying vec2 p;
	void main(){
		vec2 body=p*vec2(4.8,3.1);
		vec2 claw=(vec2(abs(p.x)-.28,p.y-.31))*vec2(7.,5.5);
		float w=.72*exp(-dot(body,body))+.51*exp(-dot(claw,claw));
		gl_FragColor=vec4(.003,.007,.006,w);
	}`;
	shadow.material = new ShaderMaterial(
		"Scorpion shadow",
		scene,
		{ vertexSource, fragmentSource },
		{
			attributes: ["position"],
			uniforms: ["worldViewProjection"],
			needAlphaBlending: true,
		}
	);
}

// A small voiced cry bends upwards and breaks on the way down. Sweep two
// resonances through the harmonics so it sounds like a changing vowel.
function scream(ctx) {
	const buffer = ctx.createBuffer(1, Math.ceil(0.72 * ctx.sampleRate), ctx.sampleRate);
	const data = buffer.getChannelData(0),
		rand = randomGenerator(439);
	let angle = 0;
	for (let i = 0; i < data.length; i++) {
		const t = i / ctx.sampleRate,
			u = i / data.length;
		const hz = 402 + 395 * sin(PI * u) ** 0.6 - 88 * u + 31 * sin(75 * t) + 14 * sin(131 * t) + 26 * (rand() - 0.5);
		angle += (turn * hz) / ctx.sampleRate;
		const amp = Math.min(1, t * 30, (1 - u) * 5) * (0.75 + 0.25 * sin(92 * t));
		let voice = 0.4 * sin(angle) + 0.12 * (rand() - 0.5);
		for (let k = 2; k <= 9; k++) {
			const f = hz * k;
			voice += sin(k * angle) * (0.61 * Math.exp(-(((f - 1170 - 240 * u) / 390) ** 2)) + 0.34 * Math.exp(-(((f - 2460 + 340 * u) / 570) ** 2)));
		}
		data[i] = 0.57 * amp * Math.tanh(voice * 1.46);
	}
	return buffer;
}

export function hatchlings(scene, pool, visitor, sound) {
	const original = model(scene);
	const burst = scorpionBurst(scene);
	let clock = 0;
	const brood = Array.from({ length: 6 }, (_, index) => {
		const mesh = index ? original.clone("Young scorpion " + index) : original;
		mesh.isPickable = false;
		mesh.material = new ShaderMaterial(
			"Pool shell",
			scene,
			{ vertexSource, fragmentSource },
			{
				attributes: ["position", "normal", "color", "uv"],
				uniforms: ["world", "worldViewProjection", "clock", "cry", "eye", "stride"],
			}
		);
		mesh.material.backFaceCulling = false;
		mesh.material.onBindObservable.add(() => mesh.material.getEffect().setVector3("eye", scene.activeCamera.globalPosition));
		mesh.setEnabled(false);
		const shadow = mesh.getChildMeshes().find((m) => m.material.name === "Scorpion shadow");
		const young = { mesh, shadow, index, arrival: 10.8 + (Math.floor(index / 2) * 32 * 60) / 168 + (index % 2) * 1.14 };
		// Use the same nearest-hit ray as the scenery. Anything in front
		// of the shell blocks the shot. The shadow is never a target.
		const onBulletHit = () => {
			if (young.dead != null || !mesh.isEnabled()) return false;
			young.dead = clock;
			hush(young);
			mesh.setEnabled(false);
			const p = mesh.position;
			burst.explode(index, p, visitor.heightAt(p.x, p.z), clock);
			sound?.play("wade", p, 2.7);
			return true;
		};
		for (const part of [mesh, ...mesh.getChildMeshes()]) {
			if (part !== shadow) part.metadata = { onBulletHit };
		}
		return young;
	});
	let sample, previous;
	const rand = randomGenerator(872);
	function hush(young) {
		if (young.source) {
			const at = young.volume.context.currentTime;
			young.volume.gain.setTargetAtTime(0, at, 0.006);
			young.source.stop(at + 0.032);
		}
		young.source = null;
		young.pan = null;
	}
	function cry(young, t) {
		const ctx = sound?.context;
		young.yell = t;
		young.next = t + 3.25 + 2.1 * rand();
		if (!ctx) return;
		hush(young);
		const voices = sound.recording?.("scorpions");
		if (!voices) sample ??= scream(ctx);
		const source = ctx.createBufferSource(),
			pan = ctx.createPanner(),
			volume = ctx.createGain();
		source.buffer = voices || sample;
		const span = voices ? voices.duration / 4 : sample.duration;
		young.call = young.call === undefined ? young.index % 4 : (young.call + 1 + Math.floor(rand() * 3)) % 4;
		source.playbackRate.value = 0.89 + 0.045 * (young.index % 5) + 0.08 * rand();
		young.duration = span / source.playbackRate.value;
		volume.gain.value = 0.37;
		pan.refDistance = 4.8;
		pan.rolloffFactor = 0.37;
		const p = young.mesh.position;
		pan.setPosition(p.x, p.y + 0.15, p.z);
		source.connect(pan).connect(volume);
		sound.connectToMaster(volume);
		source.onended = () => {
			volume.disconnect();
			if (young.source === source) young.source = young.pan = null;
		};
		young.source = source;
		young.volume = volume;
		young.pan = pan;
		source.start(ctx.currentTime, voices ? young.call * span : 0, span);
	}
	function clear() {
		burst.clear();
		for (const young of brood) {
			hush(young);
			young.mesh.setEnabled(false);
			young.dead = null;
			young.born = false;
		}
		previous = null;
	}
	function step(t, dt, feet) {
		clock = t;
		burst.step(t);
		// A flying visitor can watch the chase without crushing anything.
		const target = feet ?? scene.activeCamera.position;
		const dx = previous && feet ? feet.x - previous.x : 0,
			dz = previous && feet ? feet.z - previous.z : 0;
		const stride = dx * dx + dz * dz;
		for (const young of brood) {
			const { mesh, index } = young,
				p = mesh.position;
			const age = t - young.arrival;
			if (age < 0 || (!young.born && age > 0.54)) continue;
			if (!young.born) {
				young.born = true;
				mesh.setEnabled(true);
				mesh.scaling.setAll(1);
				p.set((index % 2 ? 1 : -1) * (1.92 + 0.37 * (index % 3)), pool.bounds.waterY, pool.bounds.z1 - 0.36);
				pool.splash(p.x, p.z, { across: 0.17, span: 1.14, life: 0.84, show: 0.75 });
				cry(young, t);
			}
			young.shadow.setEnabled(age >= 0.54);
			if (young.dead != null) {
				if (!mesh.isEnabled()) continue;
				const fade = t - young.dead;
				const flat = Math.min(1, fade / 0.084);
				mesh.scaling.set(1 + 0.39 * flat, 1 - 0.954 * flat, 1 + 0.28 * flat);
				p.y -= dt * Math.max(0, fade - 0.3);
				if (fade > 0.57) mesh.setEnabled(false);
				continue;
			}
			const x = target.x - p.x,
				z = target.z - p.z,
				d = Math.hypot(x, z);
			// Sweep the foot along the whole step so even a sprint can crush it.
			if (feet && previous && age > 0.5 && (stride > 0.000001 || feet.y < previous.y) && visitor.grounded()) {
				const u = stride ? Math.max(0, Math.min(1, (-x * dx - z * dz + stride) / stride)) : 1;
				if (Math.hypot(previous.x + u * dx - p.x, previous.z + u * dz - p.z) < 0.49 && Math.abs(feet.y - p.y) < 0.36) {
					young.dead = t;
					hush(young);
					sound?.play("wade", p, 1.94);
					continue;
				}
			}
			mesh.rotation.y = Math.atan2(x, z);
			if (age < 0.54) {
				const u = age / 0.54;
				p.z = pool.bounds.z1 - 0.36 + 1.5 * u;
				p.y = pool.bounds.waterY + u * (0.14 - pool.bounds.waterY) + 3.2 * u * (1 - u);
			} else {
				let vx = x / (d || 1),
					vz = z / (d || 1);
				for (const other of brood) {
					if (other === young || !other.born || other.dead != null) continue;
					const q = other.mesh.position,
						sep = hypot(p.x - q.x, p.z - q.z);
					if (sep < 0.88 && sep > 0.001) {
						const repel = ((0.88 - sep) * 3) / sep;
						vx += (p.x - q.x) * repel;
						vz += (p.z - q.z) * repel;
					}
				}
				const speed = Math.min(Math.max(0, d - 0.68), dt * (1.84 + 0.16 * (index % 3))) / Math.max(1, hypot(vx, vz));
				if (visitor.free(p.x + vx * speed, p.z)) p.x += vx * speed;
				if (visitor.free(p.x, p.z + vz * speed)) p.z += vz * speed;
				p.y = visitor.heightAt(p.x, p.z) + 0.004 + 0.006 * Math.abs(sin(t * 11 + index));
			}
			if (t >= young.next) cry(young, t);
			if (young.pan) young.pan.setPosition(p.x, p.y + 0.15, p.z);
			const callAge = (t - young.yell) / (young.duration || 1.25);
			const mouth = Math.max(0, Math.min(1, (0.94 - callAge) * 3)) * (0.83 + 0.17 * sin(47 * callAge));
			mesh.material
				.setFloat("clock", t + index * 0.17)
				.setFloat("cry", mouth)
				.setFloat("stride", Math.min(1, Math.max(0.08, (d - 0.68) * 6)));
		}
		previous = feet;
	}
	return { step, clear };
}
