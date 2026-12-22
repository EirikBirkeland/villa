// Each whorl closes over the next. The jaws on the stalks can feed even
// when the large flower is shut.
export const info = { name: "Queen of the Blood Lotus", track: "Gigue of the Devourer", bpm: 156, color: "#ff3188" };

const { sin, cos, PI, abs, pow, max, min } = Math;
const turn = 2 * PI;
const clamp = t => max(0, min(1, t));
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
const jade = [.019, .165, .106], pine = [.007, .032, .046], lime = [.35, .58, .061];
const bronze = [.41, .113, .024], gold = [1, .54, .079], ivory = [1, .85, .56];
const blood = [.39, .005, .038], ink = [.007, .001, .011], rose = [.95, .027, .22];

// Branching veins, fine striations and dark freckles in the throat of
// each petal. A sliver of the pigment shows through even at night.
function petalPaint(scene, rand) {
	const size = 512, map = new Uint8Array(size * size * 4);
	for (let y = 0; y < size; y++) {
		const t = y / (size - 1);
		for (let x = 0; x < size; x++) {
			const u = 2 * x / (size - 1) - 1, d = abs(u);
			const stripe = d * (1.3 - .5 * t) + .02 * sin(t * 12 + 5 * d) * d;
			const wave = .5 + .5 * cos(stripe * 41);
			const branch = .5 + .5 * cos(79 * (t - .52 * d) + .84 * sin(53 * stripe));
			const freckle = sin(31 * u + 2 * sin(t * 54)) * sin(61 * t + cos(43 * u));
			const rib = .24 * wave ** 6 + .11 * branch ** 12 + .23 * max(0, 1 - d * 19);
			const tip = smooth(2.6 * t - 1.5), rim = smooth(10 * d - 9);
			let c = mix([92, 4, 46], [245, 20, 123], smooth(2.4 * t));
			c = mix(c, [255, 199, 186], .73 * tip + .26 * rim);
			c = mix(c, [255, 136, 43], smooth(1.1 - t * 4) * (1 - d));
			c = mix(c, [255, 206, 156], rib + .31 * rim);
			const dye = (.94 + .04 * sin(174 * stripe + sin(t * 20)) + .11 * rand()) *
				(1 - .63 * smooth(8 * freckle - 5.3) * smooth(2.9 - 5 * t));
			const i = (y * size + x) * 4;
			for (let j = 0; j < 3; j++) map[i + j] = min(255, c[j] * dye);
			map[i + 3] = 255;
		}
	}
	const paint = BABYLON.RawTexture.CreateRGBATexture(map, size, size, scene, true, false);
	paint.wrapU = paint.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
	paint.anisotropicFilteringLevel = 8;
	return paint;
}

// The dark slit and iris lie just below the flat facets. Each face
// refracts the iris slightly as the visitor moves around the pool.
function alexandrite(scene) {
	const vertexSource = `
		precision highp float;
		attribute vec3 position, normal;
		uniform mat4 world, worldViewProjection;
		uniform vec3 cameraPosition;
		varying vec3 stone, view, face;
		void main() {
			stone = position;
			view = normalize(cameraPosition - (world * vec4(position, 1.)).xyz) * mat3(world);
			face = normal;
			gl_Position = worldViewProjection * vec4(position, 1.);
		}`;
	const fragmentSource = `
		precision highp float;
		uniform float dilation;
		varying vec3 stone, view, face;
		void main() {
			vec3 V = normalize(view);
			vec3 N = normalize(face);
			vec3 R = reflect(-V, N);
			vec2 xy = stone.xy + .17 * refract(-V, N, .64).xy;
			float radius = length(xy);
			float a = atan(xy.y, xy.x + .0001);
			float rays = .48 + .17 * (sin(157.*a - radius*16.) + sin(88.*a + 3.*sin(radius*5.)) + sin(a*53.));
			float star = pow(max(0., cos(a*13. + radius * 4.)), 3.);
			float facet = fract(5.*sin(N.x * 27. + N.y * 12. + N.z * 3.));
			float slit = abs(xy.x) * dilation + 1.5 * xy.y * xy.y;
			float gold = exp(-3.3*abs(slit-1.));
			float ring = 1. - smoothstep(.56, .98, radius);
			vec3 color = vec3(.004,.019,.034) + vec3(.008,.82,.64) * (.14 + rays + star * .43) * (.12 + ring);
			color += (1. - abs(.58 - radius)) * facet * vec3(.15,.28,.51);
			color += vec3(.89,1.2,.21) * (gold + .16 * star) * (.36 + rays) * ring;
			color *= .23 + .77 * (1. - smoothstep(.77, 1., radius));
			color = mix(vec3(.001,.004,.009), color, smoothstep(.97,1.08,slit));
			float sheen = pow(1. - clamp(dot(N,V), 0., 1.), 3.);
			float gleam = pow(max(0.,dot(R,normalize(vec3(-.55,.78,.35)))), 35.);
			gleam += .72 * pow(max(0.,dot(R,normalize(vec3(.63,.5,.61)))), 83.);
			color += vec3(.6,.9,1.) * (.61*sheen + 2.8*gleam + .026*facet);
			gl_FragColor = vec4(color, 1.);
		}`;
	const mat = new BABYLON.ShaderMaterial("Lotus alexandrite", scene, { vertexSource, fragmentSource }, {
		attributes: ["position", "normal"], uniforms: ["world", "worldViewProjection", "cameraPosition", "dilation"]
	});
	mat.onBindObservable.add(() => mat.setVector3("cameraPosition", scene.activeCamera.globalPosition));
	return mat;
}

export async function buildGuardian(scene) {
	const { Vector3: V, TransformNode, VertexData, Mesh, PBRMaterial } = BABYLON;
	const v = (x, y, z) => new V(x, y, z);
	const polar = (a, r, z) => v(r * sin(a), r * cos(a), z);
	let seed = 21607;
	const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
	const motions = [];
	let deadline = performance.now() + 7;
	async function pause() {
		if (performance.now() < deadline) return;
		if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
		else await new Promise(resolve => setTimeout(resolve, 0));
		deadline = performance.now() + 7;
	}
	function joint(name, parent, p = V.Zero()) {
		const node = new TransformNode(name, scene);
		node.parent = parent;
		node.position.copyFrom(p);
		return node;
	}
	const root = joint(info.name, null);
	root.setEnabled(false);
	function lacquer(name, roughness, metallic) {
		const mat = new PBRMaterial(name, scene);
		mat.roughness = roughness;
		mat.metallic = metallic;
		mat.environmentIntensity = .44;
		mat.directIntensity = .49;
		mat.specularIntensity = .39;
		mat.backFaceCulling = false;
		mat.twoSidedLighting = true;
		return mat;
	}
	const skin = lacquer("Lotus rind", .39, .16);
	skin.emissiveColor.set(.007, .005, .009);
	const silk = lacquer("Lotus silk", .49, .04);
	silk.albedoTexture = silk.emissiveTexture = petalPaint(scene, rand);
	silk.emissiveColor.set(.094, .06, .07);
	const crystal = alexandrite(scene);
	await pause();

	// All the geometry that moves together shares a single vertex buffer.
	function sculpt(parent, material = skin) {
		const positions = [], indices = [], colors = [], uvs = [];
		function surface(rows, cols, point, loop = true) {
			const width = loop ? cols : cols + 1;
			for (let row = 0; row <= rows; row++) for (let j = 0; j < width; j++) {
				const [p, c, value = 1] = point(row / rows, loop ? turn * j / cols : j / cols);
				const k = positions.length / 3;
				positions.push(p.x, p.y, p.z);
				colors.push(c[0] * value, c[1] * value, c[2] * value, 1);
				uvs.push(j / cols, row / rows);
				if (!row || j === cols) continue;
				const next = j + 1 === width ? k + 1 - width : k + 1;
				indices.push(k - width, k, next - width, next - width, k, next);
			}
		}
		function oval(center, x, y, z, color, sides = 12) {
			surface(Math.ceil(sides * .6), sides, (t, a) => {
				const r = sin(PI * t);
				return [center.add(v(x * sin(a) * r, -y * cos(PI * t), z * cos(a) * r)), color, .59 + .48 * t];
			});
		}
		// A parallel-transport frame follows a curved centre line without a
		// sudden roll when a thorn or a tendril crosses the vertical.
		function stem(path, radius, from, to, rows = 12, sides = 10, ribs = 0) {
			let across, forward, center, normal;
			surface(rows, sides, (t, a) => {
				if (!a) {
					center = path(t);
					forward = path(min(1, t + .002)).subtract(path(max(0, t - .002))).normalize();
					if (!across) across = abs(forward.x) < .95 ? V.Right() : V.Up();
					normal = V.Cross(across, forward).normalize();
					across = V.Cross(forward, normal);
				}
				const ridge = cos(8 * a + t * 4) + .33 * sin(19 * a + t * 6);
				const r = radius(t) * (1 + ribs * ridge);
				const p = center.add(across.scale(cos(a) * r)).add(normal.scale(sin(a) * r));
				return [p, mix(from, to, t), .83 + .16 * rand() + ribs * 3.5 * ridge];
			});
		}
		function thorn(base, elbow, end, r, from = bronze, to = ivory, n = 9) {
			stem(t => V.Lerp(V.Lerp(base, elbow, t), V.Lerp(elbow, end, t), t),
				t => r * pow(1 - t, .85), from, to, n, n, .052);
		}
		function mount() {
			const data = new VertexData(), mesh = new Mesh(parent.name + " surface", scene);
			data.positions = positions;
			data.colors = colors;
			data.uvs = uvs;
			data.indices = indices;
			data.normals = [];
			VertexData.ComputeNormals(positions, indices, data.normals);
			data.applyToMesh(mesh);
			mesh.parent = parent;
			mesh.material = material;
			mesh.isPickable = false;
			return mesh;
		}
		return { surface, oval, stem, thorn, mount };
	}
	function eye(parent, p, size) {
		const lens = joint("Gem eye", parent, p);
		lens.scaling.set(size, size, size);
		const data = new VertexData();
		data.positions = [];
		data.indices = [];
		data.normals = [];
		function facet(a, b, c) {
			let n = V.Cross(b.subtract(a), c.subtract(a));
			if (n.lengthSquared() < 1e-12) return;
			if (V.Dot(n, a) < 0) return facet(a, c, b);
			n.normalize();
			for (const q of [a, c, b]) {
				data.positions.push(q.x, q.y, q.z);
				data.normals.push(n.x, n.y, n.z);
				data.indices.push(data.indices.length);
			}
		}
		let last;
		for (let i = 0; i <= 10; i++) {
			const a = PI * i / 10;
			const ring = Array.from({length: 24}, (_, k) => polar(turn * (k + (i % 2) / 2) / 24, sin(a), cos(a)));
			if (last) for (let j = 0; j < ring.length; j++) {
				const k = (j + 1) % ring.length;
				if (i % 2) {
					facet(last[j], ring[j], last[k]);
					facet(last[k], ring[j], ring[k]);
				} else {
					facet(ring[j], last[j], ring[k]);
					facet(last[j], ring[k], last[k]);
				}
			}
			last = ring;
		}
		const gem = new Mesh("Iris", scene);
		data.applyToMesh(gem);
		gem.parent = lens;
		gem.material = crystal;
		gem.isPickable = false;
		return lens;
	}

	const head = joint("Corolla", root, v(0, 3.22, .36));
	const upper = joint("Fangs", head), lower = joint("Throat", head);
	const face = sculpt(head), jaws = sculpt(upper), teeth = sculpt(lower);
	face.oval(v(0, 0, -.16), 1.28, 1.28, .92, pine, 56);
	face.oval(v(0, 0, .34), 1.1, 1.1, .41, ink, 48);
	const iris = eye(head, v(0, 0, .69), .59);
	// Tightly fluted rings lead into the black throat.
	for (let ring = 0; ring < 4; ring++) {
		const radius = [.64, .85, 1.075, 1.187][ring];
		const depth = [.677, .62, .76, .62][ring];
		const tint = [bronze, blood, blood, rose][ring];
		(ring === 2 ? jaws : ring === 1 ? teeth : face).surface(14, 144, (t, a) => {
			const rib = sin(a * 36 + 3 * t);
			const r = [.061, .142, .148, .084][ring] * (1 + .085 * rib);
			return [polar(a, radius + r * cos(t * turn), depth + r * sin(t * turn)),
				tint, .67 + .24 * sin(turn * t) + .13 * rib];
		});
	}
	for (let i = 0; i < 36; i++) {
		const a = i * turn / 36, l = .23 + .18 * (i % 2) + .045 * cos(i * 1.7);
		const r = i % 2 ? .103 : .066;
		jaws.oval(polar(a, 1.06, .83), .094, .094, .14, mix(blood, rose, .28), 10);
		jaws.thorn(polar(a, 1.043, .88), polar(a + .048, 1.05, 1.25 + .19 * (i % 2)),
			polar(a + .041, 1.03 - l, 1.13 + .115 * (i % 2)), r, bronze, ivory, 13);
		teeth.thorn(polar(a + .085, .849, .701), polar(a + .081, .82, .948),
			polar(a + .039, .66 + .048 * sin(i * 4), .88), .051, blood, ivory, 9);
		// Golden pollen on recurved filaments.
		const tip = polar(a + .157, 1.52 + .21 * sin(i * 2.4), 1.04 + .18 * sin(i * 3.6));
		face.thorn(polar(a, 1.16, .52), polar(a, 1.23, 1.1), tip, .051, blood, gold, 9);
		face.oval(tip, .05, .05, .088, gold, 10);
		face.oval(polar(a, 1.202, .687), .035, .035, .059, gold, 8);
		if (!(i % 9)) await pause();
	}
	face.mount();
	jaws.mount();
	teeth.mount();
	for (let ring = 0; ring < 3; ring++) {
		const count = [13, 12, 10][ring];
		for (let i = 0; i < count; i++) {
			const a = turn * (i + ring * .47) / count;
			const h = [2.175, 1.942, 1.53][ring] * (.98 + .085 * rand()) * (1 - .214 * max(0, -cos(a)) ** 6);
			const w = [.619, .691, .626][ring] * (.9 + .15 * rand());
			const hub = joint("Sepal", head, polar(a, [.8, .896, .98][ring], [-.28, .086, .32][ring]));
			hub.rotation.z = -a;
			const leaf = joint("Petal", hub);
			const tissue = sculpt(leaf, silk);
			const phase = rand() * turn;
			tissue.surface(41, 39, (t, u) => {
				const d = 2 * u - 1, f = sin(PI * t);
				const width = w * pow(f, .64) * (1.16 - .31 * t);
				const flutes = .028 * cos(18 * d - t * 2) + .014 * cos(35 * d + 3 * t);
				const edge = d * d * (.253 + .061 * sin(26 * t + phase + d));
				const x = d * width + .181 * t * sin(t * PI * 1.32 + phase);
				const z = -.338 * f + .139 * sin(5 * t) + .269 * t ** 3 + (flutes + edge) * pow(f, .63) + x * t * .36;
				const pigment = [[.81, .15, .64], [1, .66, 1], [1, 1, .97]][ring];
				return [v(x, h * t, z), pigment, .42 + .66 * smooth(t * 2.5) + .11 * d * d];
			}, false);
			tissue.mount();
			motions.push((t, surge, open) => {
				const breath = .104 * sin(2.96 * t + phase) + .071 * sin(5 * a + t) - .08 * surge;
				const angle = [-.15, .235, .58][ring] + breath;
				const unfurl = smooth((open - .15 * ring) / .7);
				leaf.rotation.x = (1.91 + .05 * ring) * (1 - unfurl) + angle * unfurl;
				leaf.rotation.y = .129 * cos(phase + t * 2.3) * unfurl;
			});
			await pause();
		}
	}

	// Each side bud has two hollow, hinged trap leaves with teeth on both
	// margins. Their openings alternate between quick snaps and long yawns.
	function trap(parent, side, level) {
		const shell = sculpt(parent);
		shell.oval(v(0, 0, .02), .43, .45, .413, pine, 26);
		shell.oval(v(0, 0, .21), .485, .447, .263, mix(blood, ink, .79), 24);
		shell.surface(11, 42, (t, a) => {
			const r = .467 * t;
			const z = .496 + .101 * t + .026 * sin(a * 10 + 2 * t) * t;
			return [v(r * sin(a), r * cos(a) * .85, z), mix(ink, blood, t ** 4), .72 + .26 * sin(a * 10)];
		});
		for (let i = 0; i < 15; i++) {
			const a = turn * i / 15;
			shell.thorn(polar(a, .366, .49), polar(a, .338, .713), polar(a + .099, .219, .659), .041, blood, ivory, 7);
		}
		for (let k = 0; k < 11; k++) {
			const a = k * turn / 11;
			shell.thorn(polar(a, .25, .1), polar(a, .73, -.11),
				polar(a + .28, .762, -.491 - .137 * sin(5 * k)), .167, jade, lime, 12);
		}
		shell.mount();
		for (const sign of [-1, 1]) {
			const hinge = joint("Trap", parent, v(0, 0, .046));
			const cup = sculpt(hinge);
			function shellPoint(t, a, inside = false) {
				const radius = .524 * (.59 + .41 * sin(PI * t)) * (1 - .77 * t ** 5) * (inside ? .84 : 1);
				return v(radius * sin(a), sign * (radius * cos(a) * .963 + .047 + .066 * t), 1.23 * t);
			}
			for (const inside of [false, true]) cup.surface(28, 26, (t, u) => {
				const a = PI * (u - .5);
				const c = inside ? mix(ink, blood, t) : mix(blood, rose, t * .84);
				const mottle = .125 * cos(a * 23 + t * 5) + .09 * sin(39 * t + 5 * a);
				return [shellPoint(t, a, inside), c, .82 + mottle + .15 * rand()];
			}, false);
			for (const s of [-1, 1]) {
				const gum = t => shellPoint(t, s * PI / 2);
				cup.stem(gum, t => .069 - .017 * t, bronze, gold, 24, 9);
				for (let k = 0; k < 10; k++) {
					const t = .145 + .086 * k + .019 * sign;
					const p = gum(t), length = .19 + .156 * (k % 3 === 0) + .082 * t;
					cup.thorn(p, p.add(v(.042 * s, -sign * length * .54, .02)),
						p.add(v(-s * .053, -sign * length, -.081)), .057, bronze, ivory, 8);
					cup.oval(shellPoint(t, s * (1.05 + .15 * sin(k * 12))), .028, .028, .047, gold, 7);
				}
			}
			cup.oval(v(0, sign * .168, 1.2), .168, .114, .117, blood, 14);
			cup.thorn(v(0, sign * .189, 1.22), v(0, sign * .2, 1.43), v(0, -sign * .103, 1.39), .091, gold, ivory, 12);
			if (sign < 0) {
				const tongue = t => v(.085 * sin(t * 6.17), -.023 - .033 * sin(PI * t) + .28 * t ** 3, .388 + 1.001 * t);
				cup.stem(tongue, t => .145 - .105 * t, blood, rose, 21, 16, .029);
				for (const s of [-1, 1]) cup.thorn(tongue(.91), tongue(1).add(v(.076 * s, -.041, .131)),
					tongue(1).add(v(.161 * s, .084, .23)), .048, rose, gold, 9);
			} else {
				cup.oval(v(0, .449, .751), .221, .218, .207, pine, 18);
				eye(hinge, v(0, .491, .812), .177);
			}
			cup.mount();
			motions.push((t, surge) => {
				const time = t * (3.4 + level * .49) + side + level * 2;
				const bite = pow(max(0, sin(time)), 4);
				hinge.rotation.x = -sign * (.384 + .184 * sin(time * .61) - .176 * bite + .105 * surge);
			});
		}
	}
	// A branching tendril twists round the stem and ends in a tight spiral.
	function runner(batch, base, side, height, twist) {
		const path = t => {
			const r = 1 - t ** 2;
			return base.add(v(side * height * (.81 * t + r * .53 * sin(t * 7.9)),
				height * (.69 + .48 * t - .69 * r * cos(t * 7.9)), twist * t));
		};
		batch.stem(path, t => .081 * (1 - .97 * t), jade, lime, 52, 9, .088);
		for (let k = 0; k < 5; k++) {
			const p = path(.155 + k * .083);
			batch.thorn(p, p.add(v(.15 * side, .01, .048)), p.add(v(.153 * side, -.119, .067)), .051, bronze, gold, 7);
		}
	}
	for (const side of [-1, 1]) for (let level = 0; level < 2; level++) {
		const vine = joint("Hunting vine", root, v(side * .44, .025, -.45));
		const branch = sculpt(vine);
		const at = t => level ?
			v(side * (3.112 * t + .98 * sin(t * 4.1) * sin(PI * t)), -1 + t * (5.73 + .22 * side), -.68 * sin(t * PI) + 1.097 * t) :
			v(side * (2.89 * t + .41 * sin(3.7 * t) * sin(PI * t)), -.82 + 2.51 * t + .44 * sin(t * turn), 1.43 * t);
		const thickness = t => .45 - .216 * t + .04 * sin(t * 22);
		branch.stem(at, thickness, pine, jade, 49, 24, .088);
		for (let i = 0; i < 3; i++) {
			const rib = t => {
				const a = t * 12 + turn * i / 3;
				return at(t).add(v(cos(a) * thickness(t), .046 * sin(a), sin(a) * thickness(t)));
			};
			branch.stem(rib, t => .076 - .025 * t, jade, mix(jade, lime, .57), 49, 9, .062);
		}
		for (let k = 0; k < 21; k++) {
			const t = .2 + k * .037, q = k * 2.4;
			const p = at(t), axis = v(side * cos(q), .132, sin(q));
			branch.thorn(p.add(axis.scale(thickness(t) * .59)), p.add(axis.scale(.545)),
				p.add(axis.scale(.63)).add(v(side * .058, -.209, -.064)), .113, jade, gold, 10);
		}
		runner(branch, at(.63), side, level ? 1.12 : .81, -.47);
		runner(branch, at(level ? .44 : .74), side, .692, .49);
		branch.mount();
		await pause();
		const bud = joint("Viper bud", vine, at(1));
		trap(bud, side, level);
		motions.push((t, surge) => {
			const time = t * 1.71 + level * 1.95 + side;
			vine.rotation.z = .054 * sin(time) + .034 * cos(time * .69) - .019 * side * surge;
			vine.rotation.x = .068 * cos(time * .52) + surge * .069;
			bud.rotation.y = -side * (.42 + .144 * cos(time * .77));
			bud.rotation.x = (level ? .22 : -.199) + .193 * sin(time * 1.22);
			bud.rotation.z = side * .286 + .17 * cos(time);
		});
		await pause();
	}
	const body = joint("Root crown", root);
	const trunk = sculpt(body);
	trunk.oval(v(0, 1.25, -.838), 1.01, 2.137, 1.18, pine, 46);
	for (let i = 0; i < 12; i++) {
		const a = turn * i / 12;
		const path = t => {
			const r = 1 + 1.34 * (1 - t) ** 4 + .21 * sin(7 * t);
			return v(sin(a + t * 2) * r, -.56 + t * 4.16, -.61 - .437 * smooth(t * 2.3 - .33) + cos(a + t * 2) * r);
		};
		trunk.stem(path, t => (.348 - .093 * t) * smooth((1 - t) * 9), jade, pine, 36, 22, .085);
		for (let k = 0; k < 9; k++) {
			const t = .187 + .067 * k, p = path(t);
			if (t > .37 && p.z > -.42) continue;
			const q = v(sin(a + t * 2), 0, cos(a + t * 2));
			trunk.thorn(p.add(q.scale(.212)), p.add(q.scale(.631)), p.add(q.scale(.542)).add(v(0, .343, 0)), .119, jade, lime, 9);
			trunk.oval(p.add(q.scale(.314)).add(v(0, -.128, 0)), .06, .089, .067, bronze, 9);
		}
		const start = v(.414 * sin(a), .05, .281 * cos(a));
		const direction = v(sin(a), 0, cos(a));
		const reach = 2.43 + .427 * sin(5 * i);
		const tip = .59 + .43 * cos(i * 7);
		trunk.surface(26, 16, (t, u) => {
			const d = 2 * u - 1;
			const width = pow(sin(PI * t), .74);
			const side = .73 * d * width;
			const rib = .103 * abs(d) + .032 * cos(d * 14 + t * 6);
			const p = start.add(direction.scale(reach * t)).add(v(cos(a) * side,
				tip * t + .337 * width + width * rib, -sin(a) * side));
			return [p, mix(jade, lime, .7 * t ** 2 + .21 * abs(d)), .85 + .167 * cos(21 * d + 4 * t)];
		}, false);
		if (i % 2) await pause();
	}
	trunk.mount();
	// Overlapping green sepals cover the back of the bud and tie the
	// flower to the stalk when seen from the far bank.
	const back = sculpt(head);
	for (let i = 0; i < 17; i++) {
		const a = turn * i / 17;
		const reach = 1.77 + .212 * cos(i * 2.66);
		function at(t, d) {
			const w = .43 * pow(sin(PI * t), .77);
			const angle = a + .225 * t;
			const z = -.77 - .34 * sin(t * PI) - .32 * t - .145 * d*d * w + .12 * t*t;
			return polar(angle, .27 + reach * t, z).add(polar(angle + PI/2, d * w, 0));
		}
		back.surface(21, 16, (t, u) => {
			const d = 2*u - 1;
			return [at(t, d), mix(pine, jade, t + .16*abs(d)), .98 + .179*cos(18*d+t*2)];
		}, false);
		back.stem(t => at(t, 0), t => .06 * (1 - t), jade, lime, 18, 8, .035);
		for (const sign of [-1, 1]) for (let k = 1; k <= 3; k++) {
			const t = .13 + .173 * k;
			back.thorn(at(t, .75*sign), at(t, 1.15*sign), at(t + .12, 1.32*sign), .065, jade, lime, 7);
		}
		if (!(i % 4)) await pause();
	}
	back.mount();
	function animate(t, surge = 0) {
		const snap = pow(max(0, cos(t * turn * 2.6 / 24)), 10);
		const open = smooth((t - 3.65) / 2.2) * smooth((45.35 - t) / 2.5) * (1 - .293 * snap);
		const gnash = .048 * cos(5.4 * t + sin(2 * t)) - .07 * surge;
		upper.scaling.set(1 + gnash, 1 + gnash, 1 - .52 * gnash);
		lower.scaling.set(1 - .42 * gnash, 1 - .42 * gnash, 1 + .66 * gnash);
		upper.rotation.z = .32 * cos(1.82 * t) + .046 * sin(6.1 * t);
		lower.rotation.z = -.45 * cos(1.82 * t) - .062 * sin(6.1 * t);
		head.position.x = .143 * cos(t * 1.54);
		head.position.y = 3.188 + .071 * cos(t * 2.16) + .072 * surge;
		head.position.z = .36 + .277 * surge + .101 * sin(t * 2.3);
		head.rotation.set(.145 + .083 * cos(t * 1.36), -.097 * sin(t * 1.622), .097 * cos(t * .864));
		body.rotation.y = .083 * cos(t * 1.17);
		iris.rotation.set(.082 * sin(t * 2.17), .116 * cos(t * 2.09), 0);
		crystal.setFloat("dilation", 4.38 + 1.41 * cos(t * 2.3) - .75 * surge);
		for (const move of motions) move(t, surge, open);
	}
	animate(0);
	const triangles = root.getChildMeshes().reduce((sum, mesh) => sum + mesh.getTotalIndices() / 3, 0);
	return { root, triangles, animate };
}
