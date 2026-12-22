// Two bursts of spray, timed to the score. Every droplet follows a ballistic
// arc measured from the waterline. Seeking and replaying produce the same wave.
export function springSpray(scene, pool) {
	const { Mesh, VertexData, ShaderMaterial } = BABYLON;
	const mesh = new Mesh("Spray above the pool", scene);
	mesh.setEnabled(false);
	mesh.isPickable = false;
	mesh.alwaysSelectAsActiveMesh = true;
	const data = new VertexData();
	const positions = [], colours = [], indices = [], corners = [];
	let state = 1145;
	function random() {
		state = (1664525 * state + 1013904223) >>> 0;
		return state / 4294967296;
	}
	for (let n = 0; n < 3000; n++) {
		// A broken crown of taller jets, then a low rim of foam.
		const foam = n % 3 === 0;
		const a = Math.PI * 2 * random();
		const r = (foam ? .69 : .57) + .21 * random();
		const x = Math.cos(a), z = Math.sin(a);
		const delay = foam ? 1.3 + 2.08 * random() : .48 + 1.77 * random() ** .85;
		const vy = (foam ? 1.25 : 3.1) + random() * (foam ? 2.3 : 4.6) * (.75 + .25 * Math.cos(13 * a));
		const speed = (.1 + random() * .38) * (foam ? 1.35 : .72);
		const size = .008 + random() ** 2 * (foam ? .049 : .026);
		const start = positions.length / 3;
		for (const [u, v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
			positions.push(x * r * 4.12, pool.bounds.waterY, 4.6 + z * r * 2.28);
			colours.push(delay, vy, speed, size);
			corners.push(u, v);
		}
		indices.push(start, start+1, start+2, start, start+2, start+3);
	}
	Object.assign(data, { positions, colors: colours, indices, uvs: corners });
	data.applyToMesh(mesh);
	const vertexSource = `
		precision highp float;
		attribute vec3 position;
		attribute vec4 color;
		attribute vec2 uv;
		uniform mat4 view, projection;
		uniform float seconds;
		varying float opacity;
		varying vec2 corner;
		void main(){
			float t = seconds - color.x;
			float height = t * (color.y - 4.905*t);
			vec3 p = position;
			p.y += height;
			p.xz += (p.xz - vec2(0.0, 4.6)) * color.z*t;
			vec4 eye = view*vec4(p,1.);
			eye.xy += uv * color.w * vec2(1.,1.+.24*abs(color.y-9.81*t));
			corner = uv;
			opacity = smoothstep(0., .08, height)*(.91-.22*max(0.,t));
			gl_Position = height > 0. ? projection*eye : vec4(2.,2.,2.,1.);
		}`;
	const fragmentSource = `
		precision highp float;
		varying float opacity;
		varying vec2 corner;
		uniform vec3 tint;
		void main() {
			float r = dot(corner,corner);
			vec3 water = mix(vec3(.38,.8,1.), tint, .24);
			float glint = 1. - smoothstep(.07, .23, length(corner - vec2(.14,.27)));
			gl_FragColor = vec4(water*(.5 + r*.46) + glint, opacity*(1.-smoothstep(.45,1.,r)));
		}`;
	const material = new ShaderMaterial("Sunlit water", scene, {vertexSource, fragmentSource}, {
		attributes: ["position", "color", "uv"], uniforms: ["view", "projection", "seconds", "tint"],
		needAlphaBlending: true,
	});
	material.backFaceCulling = false;
	mesh.material = material;
	return {
		tint(color) { material.setColor3("tint", color); },
		step(t) {
			const seconds = t >= 42.7 ? t - 42.7 : t - 2.25;
			mesh.setEnabled(seconds > .48 && seconds < 4.2);
			material.setFloat("seconds", seconds);
		},
	};
}
