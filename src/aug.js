// First-person Steyr AUG. One indexed mesh for the stock, cast receiver,
// integrated optic and barrel. The flash and recoil belong to weapon.js.
import { Plant } from "./plant-geometry.js";
const { ShaderMaterial, Vector3 } = BABYLON;
const v = (x, y, z) => new Vector3(x, y, z);
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec3 P,N,tint;
varying float gloss;
void main(){
	P=position;
	N=normal;
	tint=color.rgb;
	gloss=uv.x;
	gl_Position=worldViewProjection*vec4(P,1.);
}`;
const fragmentSource = `
precision highp float;
uniform float night,flash;
varying vec3 P,N,tint;
varying float gloss;
float hash(vec3 p){
	p=fract(p*.1031);
	p+=dot(p,p.yzx+33.33);
	return fract((p.x+p.y)*p.z);
}
void main(){
	vec3 v=normalize(vec3(-.19,.18,-.365)-P),n=normalize(N);
	if(dot(n,v)<0.) n=-n;
	vec3 key=normalize(vec3(-.46,.88,-.34));
	vec3 rim=normalize(vec3(.68,.52,.31));
	float r=pow(1.-clamp(dot(v,n),0.,1.),3.);
	float grain=hash(floor(P*1930.))-.5;
	float a=.35+.83*max(0.,dot(n,key))+.35*max(0.,dot(n,rim));
	float spec=pow(max(0.,dot(n,normalize(key+v))),mix(18.,82.,gloss));
	float sky=pow(max(0.,reflect(-v,n).y),5.);
	vec3 c=tint*a*(.98+.21*grain);
	c+=vec3(.75,.88,.96)*(.06+.42*gloss)*(spec+.33*r+.27*sky);
	c*=mix(vec3(1.),vec3(.46,.60,.73),night);
	if(gloss>1.){
		vec2 q=vec2(P.x,P.y-.104)/.024;
		float ring=length(q);
		c=mix(vec3(.006,.022,.044),vec3(.04,.35,.39),pow(max(0.,1.-length(q-vec2(.39,.35))),2.));
		c+=vec3(.37,.115,.018)*pow(max(0.,1.-length(q+vec2(.45,.57))),3.);
		c+=vec3(.47,.84,1.)*smoothstep(.87,.92,ring)*.3;
		c+=vec3(.49,.91,1.)*.62*exp(-130.*abs(q.y-.32*q.x-.57))*step(.16,q.y);
	}
	// Brief warm reflection from the muzzle across the barrel, receiver and optic.
	vec3 lamp=vec3(0.,.035,.455)-P;
	float light=max(.0,dot(n,normalize(lamp)));
	float glint=pow(max(0.,dot(n,normalize(normalize(lamp)+v))),15.);
	c+=flash*vec3(1.,.47,.13)*(.045+.64*light+.76*glint+.18*r)/(.70+12.*dot(lamp,lamp));
	gl_FragColor=vec4(c,1.);
}`;

export function buildAUG(scene, gun) {
	const shape = new Plant();
	const olive = [0.204, 0.229, 0.119],
		grip = [0.103, 0.12, 0.07],
		edge = [0.32, 0.326, 0.195],
		steel = [0.065, 0.076, 0.084],
		black = [0.018, 0.022, 0.024],
		alloy = [0.17, 0.18, 0.185],
		lens = [0.025, 0.18, 0.23];
	function point(p, c, light = 1) {
		const gloss = c === lens ? 2 : c === steel || c === alloy ? 0.79 : c === black ? 0.23 : 0.07;
		shape.point(p, c, light, gloss, 0);
	}
	// Sweep rounded sections along the body, in camera space.
	function mould(c, rows, offset = 0) {
		const n = 24;
		for (const [i, [z, low, high, width]] of rows.entries()) {
			const signed = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.43);
			for (let k = 0; k < n; k++) {
				const a = (2 * Math.PI * k) / n;
				point(
					v(offset + width * signed(Math.cos(a)), (low + high) / 2 + (high - low) * 0.5 * signed(Math.sin(a)), z),
					c,
					0.78 + 0.23 * Math.sin(a)
				);
			}
			if (i) shape.join(n, true);
		}
	}
	function turn(c, a, b, r, top = r, n = 32) {
		const dir = b.subtract(a).normalize();
		const cross = Vector3.Cross(Math.abs(dir.y) > 0.9 ? Vector3.Right() : Vector3.Up(), dir).normalize();
		const up = Vector3.Cross(dir, cross);
		for (const [i, [t, radius]] of [
			[0, 0],
			[0, r * 0.88],
			[0.08, r],
			[0.92, top],
			[1, top * 0.88],
			[1, 0],
		].entries()) {
			const centre = Vector3.Lerp(a, b, t);
			for (let k = 0; k < n; k++) {
				const angle = (2 * Math.PI * k) / n;
				point(centre.add(cross.scale(Math.cos(angle) * radius)).add(up.scale(Math.sin(angle) * radius)), c);
			}
			if (i) shape.join(n, true);
		}
	}
	const barrel = (color, y, z, end, r, tip = r) => turn(color, v(0, y, z), v(0, y, end), r, tip, 48);
	const stud = (z, y, x, r) => {
		turn(black, v(-x, y, z), v(-x - 0.003, y, z), r);
		turn(alloy, v(-x - 0.003, y, z), v(-x - 0.004, y, z), r * 0.72);
		turn(black, v(-x - 0.004, y, z), v(-x - 0.0042, y, z), r * 0.33, r * 0.33, 6);
	};
	// Olive bullpup silhouette with a recessed thumbhole and curved guard.
	mould(olive, [
		[-0.32, -0.105, 0.038, 0.029],
		[-0.26, -0.089, 0.043, 0.037],
		[-0.139, -0.066, 0.04, 0.036],
		[-0.063, -0.037, 0.036, 0.033],
		[0.092, -0.022, 0.035, 0.03],
		[0.139, -0.008, 0.031, 0.022],
		[0.143, 0.004, 0.02, 0.001],
	]);
	mould(grip, [
		[-0.215, -0.086, -0.05, 0.018],
		[-0.167, -0.196, -0.049, 0.021],
		[-0.11, -0.19, -0.041, 0.022],
		[-0.101, -0.05, -0.039, 0.008],
	]);
	mould(olive, [
		[-0.106, -0.149, -0.12, 0.015],
		[-0.079, -0.152, -0.058, 0.023],
		[-0.029, -0.115, -0.018, 0.022],
		[0.011, -0.027, -0.014, 0.016],
	]);
	mould(olive, [
		[-0.079, -0.142, -0.13, 0.02],
		[0.026, -0.13, -0.11, 0.014],
		[0.084, -0.1, -0.079, 0.014],
		[0.117, -0.06, -0.001, 0.021],
		[0.122, -0.014, 0, 0.01],
	]);
	mould(black, [
		[0.009, -0.029, -0.015, 0.004],
		[0.024, -0.071, -0.019, 0.007],
		[0.039, -0.069, -0.059, 0.003],
	]);
	mould(steel, [
		[-0.119, 0.017, 0.026, 0.01],
		[-0.102, 0.024, 0.053, 0.026],
		[0.131, 0.02, 0.056, 0.03],
		[0.172, 0.019, 0.045, 0.025],
		[0.18, 0.02, 0.042, 0.002],
	]);
	mould(
		grip,
		[
			[-0.221, 0.01, 0.02, 0.002],
			[-0.18, 0.008, 0.024, 0.003],
			[-0.058, 0.011, 0.024, 0.003],
			[-0.048, 0.013, 0.021, 0.001],
		],
		-0.033
	);
	mould(
		black,
		[
			[-0.085, 0.024, 0.03, 0.001],
			[-0.078, 0.025, 0.04, 0.004],
			[0.129, 0.024, 0.042, 0.003],
			[0.138, 0.035, 0.037, 0.001],
		],
		-0.028
	);
	for (const z of [-0.105, -0.035, 0.053, 0.111]) stud(z, 0.008, 0.032, 0.006);
	turn(steel, v(-0.022, 0.037, 0.093), v(-0.054, 0.051, 0.072), 0.007);
	turn(black, v(-0.055, 0.051, 0.049), v(-0.055, 0.051, 0.091), 0.012, 0.009);
	// Integral carry handle, scope tube, knurled ocular ring and inset glass.
	mould(steel, [
		[-0.067, 0.032, 0.041, 0.014],
		[-0.045, 0.036, 0.087, 0.02],
		[-0.02, 0.046, 0.092, 0.018],
		[0.01, 0.087, 0.094, 0.012],
	]);
	mould(steel, [
		[0.056, 0.088, 0.093, 0.01],
		[0.089, 0.044, 0.09, 0.017],
		[0.122, 0.041, 0.085, 0.018],
		[0.146, 0.033, 0.043, 0.014],
	]);
	barrel(steel, 0.104, -0.088, 0.152, 0.024);
	barrel(black, 0.104, -0.126, -0.066, 0.032, 0.027);
	barrel(steel, 0.104, 0.123, 0.175, 0.027, 0.031);
	for (const z of [-0.121, -0.108, -0.083, -0.063, 0.114, 0.157, 0.169]) barrel(black, 0.104, z, z + 0.006, z < 0 ? 0.034 : 0.032);
	barrel(alloy, 0.104, -0.127, -0.121, 0.03);
	barrel(black, 0.104, -0.129, -0.127, 0.0285);
	barrel(lens, 0.104, -0.1295, -0.129, 0.024);
	for (let k = 0; k < 52; k++) {
		const a = (2 * Math.PI * k) / 52,
			x = 0.0319 * Math.cos(a),
			y = 0.104 + 0.0319 * Math.sin(a);
		turn(steel, v(x, y, -0.115), v(x, y, -0.091), 0.00135, 0.00132, 7);
	}
	turn(black, v(0, 0.12, 0.008), v(0, 0.142, 0.008), 0.015);
	turn(steel, v(0, 0.133, 0.008), v(0, 0.141, 0.008), 0.017);
	turn(black, v(-0.019, 0.103, 0.008), v(-0.04, 0.103, 0.008), 0.014);
	turn(steel, v(-0.033, 0.103, 0.008), v(-0.041, 0.103, 0.008), 0.016);
	stud(0.008, 0.103, 0.04, 0.009);
	for (let i = 0; i < 5; i++) {
		const z = 0.006 + 0.012 * i;
		mould(
			black,
			[
				[z, 0.017, 0.026, 0.002],
				[z + 0.003, 0.006, 0.024, 0.002],
				[z + 0.006, 0.014, 0.026, 0.002],
			],
			-0.029
		);
	}
	// Forward grip, dark muzzle and bands.
	barrel(black, 0.028, 0.135, 0.222, 0.028, 0.021);
	barrel(steel, 0.028, 0.188, 0.415, 0.014, 0.012);
	barrel(black, 0.028, 0.374, 0.424, 0.019, 0.017);
	for (const z of [0.176, 0.191, 0.205, 0.224, 0.34, 0.369, 0.398, 0.417]) barrel(steel, 0.028, z, z + 0.006, z < 0.23 ? 0.025 : 0.0185);
	turn(olive, v(0, 0.024, 0.203), v(0, -0.11, 0.18), 0.022, 0.019);
	for (let i = 0; i < 8; i++) turn(grip, v(0, -0.026 - 0.01 * i, 0.195 - i * 0.0018), v(0, -0.029 - 0.01 * i, 0.194 - i * 0.0018), 0.022);
	stud(0.198, 0.01, 0.021, 0.009);
	const mat = new ShaderMaterial(
		"AUG finish",
		scene,
		{ vertexSource, fragmentSource },
		{ attributes: ["position", "normal", "color", "uv"], uniforms: ["worldViewProjection", "night", "flash"] }
	);
	mat.backFaceCulling = false;
	mat.setFloat("night", 0);
	mat.setFloat("flash", 0);
	const mesh = shape.mesh(scene, mat, "Steyr AUG");
	mesh.parent = gun;
	mesh.isPickable = false;
	mesh.receiveShadows = false;
	return mat;
}
