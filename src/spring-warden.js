import { Stones, crystalMaterial } from "./spring-crystal.js";
import { greyNoiseCanvas, bumpFromCanvas, texture } from "./textures.js";
// A fictional guardian of the spring. Coordinates are metres, forward is +Z.
// Each moving section carries a single sculpted shell and its own luminous seams.
import { Plant } from "./plant-geometry.js";
import { randomGenerator } from "./noise.js";

const { Vector3, TransformNode, Color3, PBRMaterial, StandardMaterial } = BABYLON;
const { sin, cos, PI } = Math;
const turn = PI * 2;
const v = (x, y, z) => new Vector3(x, y, z);
const shell = [0.042, 0.092, 0.083],
	jade = [0.036, 0.175, 0.143],
	dark = [0.012, 0.016, 0.024];
const gold = [0.79, 0.395, 0.088],
	bronze = [0.31, 0.137, 0.042],
	horn = [0.58, 0.42, 0.212];
const acid = [0.57, 0.97, 0.22],
	moss = [0.058, 0.132, 0.029];

function joint(scene, name, parent, position) {
	const node = new TransformNode(name, scene);
	node.parent = parent;
	node.position.copyFrom(position);
	return node;
}

// The two candidate shells use the same joints and batches. Their shaders
// need the material index, distance along the plate and its cross section.
const finishes = [shell, jade, gold, bronze, horn, dark, moss, acid];
function sculpt(scene, parent, materials, rand, jobs, detail) {
	const stones = new Stones();
	const solid = new Plant(),
		light = new Plant();
	// Vary the mineral bloom over the plates. Fine cut lines follow the
	// direction of growth and stop at each joint.
	function surface(rows, sides, color, point) {
		const batch = color === acid && !detail ? light : solid;
		const finish = finishes.indexOf(color);
		// Spend the extra edges on the original scorpion's broad plates and
		// fluted armour. Keep the narrow cords and seams comparatively light.
		const density = detail ?? (sides < 18 ? 1.18 : sides < 25 ? 1.36 : 1.68);
		sides = Math.ceil(sides * density);
		const phase = rand() * turn;
		for (let row = 0; row <= rows; row++) {
			const t = row / rows;
			for (let col = 0; col < sides; col++) {
				const a = (turn * col) / sides;
				const [p, tone] = point(t, a);
				const patch = sin(9 * p.x + phase) * cos(12 * p.z + phase) + sin(18 * p.y + 5 * p.z) + 0.35 * sin(35 * p.x - 29 * p.y);
				const tarnish = patch > 1.39 && (color === shell || color === bronze || color === jade);
				const strength =
					color === acid
						? 0.32 + 0.52 * (0.5 + 0.5 * sin(37 * t + phase + 2 * patch))
						: tone * (0.81 + 0.21 * rand() + 0.074 * patch);
				if (detail) {
					batch.point(p, [strength, sin(a), cos(a)], 1, finish, t);
					continue;
				}
				const u = p.x * 0.79 + p.z * 0.56,
					w = p.y * 0.84 - p.z * 0.48;
				batch.point(p, tarnish ? moss : color, strength, u, w);
			}
			if (row) batch.join(sides, true);
		}
	}
	function oval(color, centre, radii, tilt = 0, sides = 36, flutes = 0) {
		surface(Math.ceil(sides * (detail ? 0.79 : 0.91)), sides, color, (t, a) => {
			const y = -cos(PI * t) * radii[1];
			// Shallow scallops follow the curvature of the shell, fading at the poles.
			const lip = !detail && flutes ? sin(PI * t) * (0.5 + 0.5 * cos(58 * t + 1.8 * cos(9 * a))) ** 3 : 0;
			const f = sin(PI * t) * (1 + flutes * (sin(11 * a + 3 * t) + 0.45 * sin(25 * a - 6 * t) + 0.36 * lip));
			const x = radii[0] * sin(a) * f;
			return [
				centre.add(v(x * cos(tilt) - y * sin(tilt), y * cos(tilt) + x * sin(tilt), radii[2] * cos(a) * f)),
				0.54 + 0.56 * t + 0.11 * lip,
			];
		});
	}
	// A tapered curved horn, tendon or segment. Transport the transverse
	// frame along the centreline so hooked ends never turn inside out.
	function sweep(color, control, radii, sides = 16, rows = 16, flutes = 0, plates = 0) {
		const steps = detail ? 1.22 : rows < 18 ? 1.24 : 1.4;
		const path = BABYLON.Curve3.CreateCatmullRomSpline(control, Math.ceil(steps * rows / (control.length - 1))).getPoints();
		let axis, across, along, centre, r;
		const rims = [];
		function profile(a, t) {
			const ridge = !detail && flutes ? sin(PI * t) * (0.5 + 0.5 * cos(44 * t + 1.5 * sin(5 * a + 3 * t))) ** 3 : 0;
			const radius = r * (1 + flutes * (cos(9 * a + 2 * t) + 0.35 * sin(21 * a) + 0.48 * ridge));
			const offset = across.scale(cos(a) * radius).add(along.scale(sin(a) * radius));
			return [centre.add(offset), 0.8 + 0.22 * cos(a) + flutes * cos(12 * a) + 0.13 * ridge];
		}
		surface(path.length - 1, sides, color, (t, a) => {
			if (a === 0) {
				const k = Math.round(t * (path.length - 1));
				centre = path[k];
				axis = path[Math.min(path.length - 1, k + 1)].subtract(path[Math.max(0, k - 1)]).normalize();
				if (!across) across = Math.abs(axis.y) < 0.93 ? Vector3.Up() : Vector3.Right();
				along = Vector3.Cross(axis, across).normalize();
				across = Vector3.Cross(along, axis);
				const progress = t * (radii.length - 1);
				const i = Math.min(radii.length - 2, Math.floor(progress));
				r = radii[i] + (radii[i + 1] - radii[i]) * (progress - i);
				// Short overlapping rims follow the same changing cross section as
				// the armour, including the inside of the hooked claws.
				if (!detail && plates && rims.length < plates && t >= (rims.length + 1) / (plates + 1)) {
					const edge = [];
					for (let j = -3; j <= 3; j++) {
						const angle = j * 0.52;
						const [at] = profile(angle, t);
						edge.push(at.add(axis.scale(r * (0.21 * cos(angle) - 0.09))));
					}
					rims.push({ edge, width: Math.min(0.023, r * 0.094) });
				}
			}
			return profile(a, t);
		});
		for (const { edge, width } of rims) {
			sweep(color === shell ? jade : color, edge, [0.001, width, width * 0.75, width, 0.001], 13, 14);
		}
	}
	function crest(base, scale, lean, back) {
		const p = (x, y, z) => base.add(v(x * scale, y * scale, z * scale));
		const line = [
			p(0, 0, 0),
			p(lean * 0.43, 0.33, back * 0.22),
			p(lean * 0.98, 0.58, back * 0.56),
			p(lean, 0.82, back * 0.82),
			p(lean * 0.84, 1, back),
		];
		sweep(
			bronze,
			line,
			[0.21, 0.145, 0.082, 0.041, 0.001].map((n) => n * scale),
			26,
			25,
			0.115
		);
		sweep(
			gold,
			line.map((at, i) => at.add(v(0, 0, scale * [0.18, 0.13, 0.068, 0.026, 0][i]))),
			[0.045 * scale, 0.035 * scale, 0.001],
			9,
			20
		);
	}
	function finish() {
		stones.mount(scene, parent, materials.crystal);
		for (const [batch, mat] of [
			[solid, materials.shell],
			[light, materials.glow],
		]) {
			if (!batch.indices.length) continue;
			const mesh = batch.mesh(scene, mat, parent.name + mat.name);
			mesh.parent = parent;
			mesh.isPickable = false;
			mesh.receiveShadows = false;
		}
	}
	// Keep the original draw order and random sequence across yields.
	const defer =
		(draw) =>
		(...args) =>
			jobs.push(() => draw(...args));
	return { shell, jade, bronze, gold, horn, acid, dark, gem: stones.cut.bind(stones), oval: defer(oval), sweep: defer(sweep), crest: defer(crest), finish: defer(finish) };
}

function carapace(body, design) {
	const { oval, sweep, crest } = body;
	oval(dark, v(0, 1.38, -0.2), [1.16, 0.75, 2.16], 0, 64);
	for (let plate = 0; plate < 7; plate++) {
		const z = 0.27 - plate * 0.363;
		const w = 1.3 - 0.018 * plate * plate;
		const y = 1.52 - plate * 0.023;
		oval(shell, v(0, y, z), [w, 0.8, 0.39], 0, 60, 0.027);
		for (const side of [-1, 1]) {
			const arc = [
				v(0, y + 0.81, z),
				v(side * w * 0.6, y + 0.66, z - 0.05),
				v(side * w * 0.94, y + 0.32, z - 0.09),
				v(side * w, y - 0.1, z),
			];
			sweep(bronze, arc, [0.048, 0.068, 0.037, 0.019], 12, 25);
			sweep(
				acid,
				arc.map((p) => p.add(v(0, -0.018, 0.095))),
				[0.016, 0.032, 0.014, 0.004],
				10,
				22
			);
			for (let bump = 0; bump < 11; bump++) {
				const a = bump * 0.137;
				const at = v(side * w * sin(a), y + 0.8 * cos(a), z + 0.112);
				// Mineral growth follows the ridges of each abdominal plate.
				if (bump === 2 || bump === 4 || bump === 7) {
					const scale = 1 - 0.056 * plate;
					body.gem(
						at.add(v(side * 0.09 * sin(a), 0.13 * cos(a), -0.09)),
						[0.094 * scale, (0.25 + 0.06 * sin(plate * 7 + bump)) * scale, 0.115],
						-side * a,
						0,
						6,
						true
					);
				}
				const axis = v(side * sin(a), cos(a), 0);
				sweep(
					bump % 4 === 1 ? bronze : jade,
					[at.subtract(axis.scale(0.05)), at.add(axis.scale(0.093)), at.add(axis.scale(0.103)).add(v(0, 0, -0.21))],
					[0.107, 0.086, 0.003],
					20,
					17,
					0.07
				);
			}
			crest(v(side * w * 0.85, y + 0.32, z), 0.47, side * 0.82, -0.85);
		}
		crest(v(0, y + 0.71, z), 0.35 + 0.023 * plate, 0, -0.91);
	}
	// Broad head shield, a pair of main eyes and three lateral eyes per side.
	oval(jade, v(0, 1.63, 1.01), [1.31, 0.887, 1.14], 0, 96, 0.024);
	oval(dark, v(0, 1.31, 1.75), [0.99, 0.52, 0.58], 0, 54);
	for (const side of [-1, 1]) {
		const p = (x, y, z) => v(side * x, y, z);
		oval(bronze, p(0.57, 1.96, 1.88), [0.53, 0.29, 0.265], side * 0.34, 54, 0.029);
		oval(dark, p(0.56, 1.94, 2.015), [0.46, 0.238, 0.211], side * 0.34, 46);
		body.gem(p(0.52, 1.95, 2.135), [0.373, 0.174, 0.171], side * 0.34, side, 28);

		for (let eye = 0; eye < 3; eye++) {
			const at = p(0.91 + 0.124 * eye, 1.66 + 0.09 * eye, 1.84 - 0.18 * eye);
			oval(dark, at, [0.135, 0.134, 0.135], 0, 24);
			body.gem(at.add(p(0.05, 0.02, 0.096)), [0.079, 0.08, 0.077]);
		}
		for (let scale = 0; scale < 9; scale++) {
			const t = scale / 8;
			const base = p(0.36 + t * 0.79, 1.6 + 0.32 * t, 2.09 - 0.46 * t * t);
			sweep(bronze, [base, base.add(p(0.21, 0.02, 0.08)), base.add(p(0.48, 0.18, -0.38))], [0.084, 0.104, 0.001], 20, 21, 0.08);
		}
		for (let i = 0; i < 7; i++) {
			const width = 0.14 + 0.064 * i;
			const start = p(width, 1.09, 2.12);
			sweep(
				i % 3 === 0 ? gold : dark,
				[start, p(width + 0.09, 0.83, 2.18), p(width + 0.01, 0.59, 2.06), p(width + 0.13, 0.39 + 0.03 * i, 1.97)],
				[0.044, 0.039, 0.018, 0.001],
				12,
				20
			);
		}
		const brow = [p(0.05, 2.04, 2.09), p(0.43, 2.21, 2.03), p(1.03, 2.37, 1.72), p(1.4, 2.76, 1.25), p(1.46, 3.1, 0.96)];
		sweep(bronze, brow, [0.12, 0.186, 0.174, 0.082, 0.002], 36, 42, 0.088, 10);
		sweep(
			gold,
			brow.map((q, i) => q.add(v(0, 0, 0.15 * (1 - i / 4)))),
			[0.031, 0.065, 0.024, 0.001],
			14,
			28
		);
		for (let i = 0; i < 5; i++)
			crest(p(0.43 + i * 0.185, 2.24 - i * 0.069, 1.52 - i * 0.21), 1.08 - 0.075 * i, side * (0.23 + 0.16 * i), -0.79);
		for (let i = 0; i < 4; i++) {
			const x = 0.28 + i * 0.168;
			sweep(
				i === 3 ? horn : bronze,
				[p(x, 1.56, 2.04), p(x + 0.06, 1.26, 2.32), p(x, 0.97 + i * 0.055, 2.45), p(x - 0.14, 0.71 + i * 0.094, 2.24)],
				[0.082, 0.079, 0.061, 0.002],
				24,
				24,
				0.046
			);
		}
		sweep(
			horn,
			[p(0.72, 1.08, 1.89), p(0.98, 1.21, 2.19), p(1.11, 1.49, 2.27), p(1.03, 1.78, 2.28)],
			[0.15, 0.116, 0.065, 0.002],
			30,
			28,
			0.031
		);
		for (let i = 0; i < 13; i++) {
			const a = (PI * i) / 13;
			oval(
				gold,
				p(0.57 + 0.46 * cos(a), 2.14 + 0.14 * sin(a) + 0.14 * cos(a), 2.105 - 0.21 * cos(a)),
				[0.032, 0.031, 0.029],
				0,
				12
			);
		}
	}
	crest(v(0, 2.28, 1.44), 1.58, 0, -0.52);
	for (const side of [-1, 1]) {
		body.gem(v(side * 0.218, 1.467, 2.277), [0.037, 0.067, 0.043], side * 0.53, 0, 8, true);
		for (let row = 0; row < 5; row++) {
			const x = 0.12 + row * 0.082;
			const at = v(side * x, 1.51, 2.218 - row * 0.018);
			sweep(horn, [at, at.add(v(0, -0.18, 0.122)), at.add(v(-side * 0.068, -0.33, 0.14))], [0.061, 0.045, 0.002], 20, 16);
		}
	}
	oval(gold, v(0, 2.31, 2.02), [0.216, 0.37, 0.13], 0, 38, 0.056);
	body.gem(v(0, 2.32, 2.164), [0.132, 0.226, 0.107], 0, 0, 12);
	design?.face(body);
	body.finish();
}

async function shellMaps() {
	let worker;
	try {
		worker = new Worker(new URL("./spring-grain.js", import.meta.url), { type: "module" });
		const maps = await new Promise((resolve, reject) => {
			worker.onmessage = (event) => resolve(event.data);
			worker.onerror = reject;
		});
		return maps.map((map) => {
			const canvas = document.createElement("canvas");
			canvas.width = canvas.height = map.width;
			canvas.getContext("2d").putImageData(map, 0, 0);
			return canvas;
		});
	} catch (error) {
		console.warn("Painting shell on main thread", error);
		const patina = greyNoiseCanvas(1024, 57, 728, 0.31, 1.04);
		return [patina, bumpFromCanvas(patina, 11)];
	} finally {
		if (worker) worker.terminate();
	}
}

function originalMaterials(scene) {
	const materials = {
		crystal: crystalMaterial(scene),
		shell: new PBRMaterial("Chitin", scene),
		glow: new StandardMaterial("Fissures", scene),
	};
	materials.shell.metallic = 0.34;
	materials.shell.roughness = 0.5;
	materials.shell.environmentIntensity = 0.39;
	materials.shell.specularIntensity = 0.27;
	materials.shell.directIntensity = 0.41;
	materials.shell.albedoColor.set(0.52, 0.49, 0.46);
	materials.shell.emissiveColor.set(0.012, 0.021, 0.013);
	materials.shell.backFaceCulling = false;
	materials.shell.twoSidedLighting = true;
	materials.glow.disableLighting = true;
	materials.glow.emissiveColor = new Color3(0.6, 1, 0.09);
	materials.glow.backFaceCulling = false;
	return materials;
}

// Only the original chitin needs a key and a cool bounce from the pool.
// Keep all other meshes, including the villa and the crystals, out of both.
function nightLights(root, shell) {
	const parts = root.getChildMeshes().filter(mesh => mesh.material === shell);
	function light(name, direction, diffuse, specular) {
		const lamp = new BABYLON.DirectionalLight(name, direction.normalize(), root.getScene());
		lamp.diffuse.set(...diffuse);
		lamp.specular.set(...specular);
		lamp.intensity = 0;
		lamp.renderPriority = 2;
		lamp.includedOnlyMeshes = parts;
		root.onDisposeObservable.add(() => lamp.dispose());
		return lamp;
	}
	const moon = light("Spring moon", v(0.43, -0.71, -0.8), [0.94, 0.91, 1], [0.48, 0.55, 0.71]);
	const pool = light("Spring reflection", v(-0.88, 0.37, -0.21), [0.25, 0.8, 0.95], [0.28, 0.68, 0.9]);
	shell.maxSimultaneousLights = 6;
	for (const part of parts) part._resyncLightSources();
	return night => {
		moon.intensity = 56 * night;
		pool.intensity = 38 * night;
	};
}

export async function buildWarden(scene, design) {
	const root = joint(scene, design?.name ?? "SpringWarden", null, v(0, 0, 0));
	const rand = randomGenerator(8615);
	root.setEnabled(false);
	const jobs = [];
	const maps = design ? null : shellMaps();
	const materials = design ? design.materials(scene) : originalMaterials(scene);
	const model = (node) => sculpt(scene, node, materials, rand, jobs, design?.detail);
	const trunk = joint(scene, "Shield", root, v(0, 0, 0));
	carapace(model(trunk), design);
	const motions = [];
	const mouth = v(0, 1.19, 2.46);
	for (const side of [-1, 1]) {
		const p = (x, y, z) => v(side * x, y, z);
		for (let leg = 0; leg < 4; leg++) {
			const hip = joint(scene, "Leg", root, p(0.91, 1.27, 0.74 - 0.74 * leg));
			const step = 1.23 - leg * 0.64;
			const reach = 2.5 + 0.71 * sin((PI * leg) / 3);
			const knee = p(reach * 0.71, 0.79 + leg * 0.055, step * 0.75);
			const ankle = p(reach, -0.71, step);
			const shoulder = model(hip);
			const bend = p(0.57, -0.26, step * 0.28);
			shoulder.sweep(dark, [v(0, 0, 0), bend, knee], [0.22, 0.246, 0.111], 30, 34, 0.061);
			shoulder.sweep(jade, [bend, Vector3.Lerp(bend, knee, 0.6), knee], [0.18, 0.32, 0.146], 36, 28, 0.076);
			shoulder.oval(bronze, knee, [0.26, 0.254, 0.246], 0, 36, 0.088);
			shoulder.crest(knee, 0.58, side * 0.58, -0.5);
			shoulder.gem(knee.add(p(0.03, 0, 0.226)), [0.125, 0.119, 0.089], side * 0.32);
			shoulder.finish();
			const shin = joint(scene, "Shin", hip, knee);
			const blade = model(shin);
			const end = ankle.subtract(knee);
			const mid = end.scale(0.46).add(p(0.127, 0, 0));
			blade.sweep(shell, [v(0, 0, 0), mid, end], [0.177, 0.235, 0.185, 0.082], 34, 32, 0.086, 7);
			blade.sweep(gold, [p(0, 0, 0.159), mid.add(p(0, 0, 0.204)), end.add(p(0, 0, 0.067))], [0.032, 0.055, 0.008], 12, 22);
			blade.sweep(
				bronze,
				[end, end.add(p(0.1, -0.42, 0.04)), end.add(p(-0.13, -1.19, 0.18))],
				[0.135, 0.103, 0.006],
				22,
				19,
				0.05
			);
			for (let thorn = 0; thorn < 5; thorn++) {
				const at = Vector3.Lerp(mid, end, thorn * 0.18);
				blade.sweep(horn, [at, at.add(p(0.22, 0.09, 0)), at.add(p(0.33, 0.18, 0.07))], [0.076, 0.043, 0.002], 12, 10);
			}
			// Overlapping transverse scales on the outer face of each shin.
			for (let row = 0; row < 10; row++) {
				const t = (row + 0.4) / 11;
				const at = Vector3.Lerp(v(0, 0, 0), end, t).add(p(0.13 * sin(PI * t), 0, 0));
				const radius = 0.19 + 0.056 * sin(PI * t) - 0.082 * t;
				for (let i = -2; i <= 2; i++) {
					const a = i * 0.59;
					const out = p(0.8 * cos(a), 0.41 * cos(a), sin(a));
					const base = at.add(out.scale(radius * 0.84));
					const ridge = at.add(out.scale(radius * 1.23));
					blade.sweep(
						i === 0 ? bronze : jade,
						[base, ridge, ridge.add(p(0.085, -0.143, 0))],
						[0.068, 0.059, 0.004],
						18,
						16,
						0.07
					);
				}
			}
			blade.finish();
			motions.push((t, surge) => {
				const phase = t * 2.4 + leg * PI + (side * PI) / 2;
				const lift = Math.max(0, sin(phase)) * surge;
				hip.rotation.y = side * (0.015 + 0.148 * surge) * cos(phase);
				hip.rotation.z = side * 0.16 * lift;
				shin.rotation.z = -side * 0.22 * lift;
			});
		}
		const arm = joint(scene, "Pedipalp", trunk, p(0.86, 1.27, 1.16));
		const claw = model(arm);
		const elbow = p(1.35, -0.45, 0.38);
		const palm = p(1.71, 0.23, 1.4);
		claw.sweep(bronze, [v(0, 0, 0), elbow, palm], [0.27, 0.329, 0.26, 0.386], 40, 38, 0.072);
		claw.oval(jade, palm, [0.86, 0.67, 0.87], side * 0.33, 68, 0.047);
		// Nested overlapping scutes sweep out from the knuckle.
		for (let row = 0; row < 7; row++) {
			const lat = (row - 3) * 0.275;
			for (let col = 0; col < 11; col++) {
				const a = col * 0.34 + row * 0.14;
				const point = palm.add(p(0.85 * sin(a) * cos(lat), 0.67 * cos(a) * cos(lat), 0.84 * sin(lat)));
				const dir = p(sin(a) * cos(lat), cos(a) * cos(lat), sin(lat));
				const lift = point.add(dir.scale(0.112));
				const end = lift.add(p(0.036, 0, -0.172));
				claw.sweep(
					col % 4 === 0 ? bronze : jade,
					[point.subtract(dir.scale(0.095)), lift, end],
					[0.129, 0.092, 0.001],
					20,
					15,
					0.08
				);
			}
		}
		for (let ridge = 0; ridge < 6; ridge++) {
			const a = (PI * ridge) / 6;
			const band = Array.from({ length: 13 }, (_, k) => {
				const q = PI * (k / 12 - 0.5);
				return palm.add(p(0.856 * cos(q) * cos(a), 0.69 * cos(q) * sin(a), 0.856 * sin(q)));
			});
			claw.sweep(ridge === 3 ? acid : bronze, band, [0.018, ridge === 3 ? 0.032 : 0.064, 0.018], 12, 30);
		}
		for (let i = 0; i < 5; i++)
			claw.crest(palm.add(p(0.57 - 0.09 * i, 0.32, 0.44 - i * 0.23)), 0.59 - i * 0.057, side * 0.79, -0.49);
		for (let row = 0; row < 3; row++) {
			for (let k = 0; k < 5; k++) {
				const angle = 0.25 + k * 0.44 + 0.13 * row;
				const lat = 0.36 + row * 0.22;
				const point = palm.add(p(0.91 * sin(angle) * cos(lat), 0.734 * cos(angle) * cos(lat), 0.904 * sin(lat)));
				claw.gem(point, [0.105, 0.149 + 0.045 * sin(k * 7), 0.126], -side * angle, 0, 7, true);
			}
		}
		design?.palm(claw, palm, side);
		const hinge = palm.add(p(-0.2, 0.08, 0.41));
		const digit = joint(scene, "Dactyl", arm, hinge);
		const movable = model(digit);
		for (const jaw of [-1, 1]) {
			const batch = jaw === 1 ? claw : movable;
			const start = jaw === 1 ? palm.add(p(0.25, 0, 0.31)) : v(0, 0, 0);
			const jawPoint = (x, y, z) => start.add(p(jaw * x - 0.61 * z, y + jaw * (design?.spread ?? 0.23) * x, z));
			const arc = [jawPoint(0, 0, 0), jawPoint(0.42, 0, 0.54), jawPoint(0.32, 0.04, 1.22), jawPoint(-0.19, 0, 1.74)];
			design?.finger(batch, jawPoint);
			batch.sweep(shell, arc, [0.32, 0.369, 0.252, 0.136, 0.009], 44, 42, 0.04, 13);
			batch.sweep(
				gold,
				arc.map((q, i) => q.add(v(0, [0.27, 0.296, 0.18, 0][i], 0))),
				[0.07, 0.067, 0.048, 0.003],
				15,
				32
			);
			for (let tooth = 0; tooth < 9; tooth++) {
				const t = tooth / 9;
				const z = 0.44 + t * 1.02;
				const x = 0.41 - 0.45 * t * t;
				batch.sweep(
					horn,
					[jawPoint(x, 0, z), jawPoint(x - 0.26, 0, z + 0.02), jawPoint(x - 0.39 + t * 0.12, 0, z - 0.046)],
					[0.095, 0.065, 0.002],
					15,
					10
				);
			}
		}
		// Faded votive threads wrap the lower arm, with three little
		// bronze bells hanging from the knot rather than from the claw.
		const axis = palm.subtract(elbow).normalize();
		const across = Vector3.Cross(axis, Vector3.Up()).normalize();
		const radial = Vector3.Cross(axis, across);
		const band = Vector3.Lerp(elbow, palm, 0.285).add(p(0.068, -0.052, -0.048));
		for (let thread = 0; thread < 7; thread++) {
			const line = [];
			for (let sample = 0; sample <= 32; sample++) {
				const a = (turn * sample) / 32;
				const radius = 0.349 + 0.013 * sin(a * 3 + thread);
				line.push(
					band
						.add(axis.scale((thread - 3) * 0.039 + 0.015 * sin(a * 2 + thread)))
						.add(across.scale(radius * cos(a)))
						.add(radial.scale(radius * sin(a)))
				);
			}
			claw.sweep(thread % 3 === 0 ? gold : [0.71, 0.028, 0.009], line, [0.026, 0.026], 10, 64, 0.041);
		}
		const knot = band.add(radial.scale(0.32));
		const charm = joint(scene, "Bell", arm, knot);
		const bells = model(charm);
		for (const offset of [-1, 0, 1]) {
			const x = offset * 0.16;
			const drop = offset === 0 ? 0.36 : 0.25;
			bells.sweep(
				[0.84, 0.036, 0.015],
				[v(0, 0, 0), v(x * 0.7, -drop * 0.53, 0.085), v(x, -drop, 0.11)],
				[0.021, 0.016, 0.012],
				10,
				13
			);
			bells.sweep(
				gold,
				[v(x, -drop, 0.11), v(x, -drop - 0.061, 0.11), v(x, -drop - 0.134, 0.11)],
				[0.026, 0.063, 0.068, 0.085],
				26,
				16,
				0.051
			);
			bells.oval(bronze, v(x, -drop - 0.151, 0.11), [0.034, 0.05, 0.034], 0, 16);
		}
		bells.finish();
		motions.push((t) => {
			charm.rotation.z = -arm.rotation.z + 0.29 * sin(4 * t + side);
			charm.rotation.x = -arm.rotation.x + 0.23 * sin(3.2 * t);
		});
		claw.finish();
		movable.finish();
		motions.push((t, surge, cast) => {
			arm.rotation.y = side * (0.195 + 0.1 * sin(t * 1.34 + side));
			arm.rotation.x = 0.088 + 0.074 * sin(t * 2 + side) - surge * 0.32;
			const display = Math.exp(-(((t - 24.8) / 1.85) ** 2));
			arm.rotation.x -= display * 0.48;
			arm.rotation.y += side * 0.39 * display;
			arm.rotation.z = side * (-0.215 + 0.12 * cos(t + side));
			digit.rotation.y = side * (0.25 * cos(t * 3.3 + side) - 0.28);
			design?.pose(arm, digit, t, surge, side);
			arm.scaling.z = 1;
			if (cast?.snap?.side === side) {
				// Aim the shoulder in body space, opening the movable finger
				// before it slams against the fixed jaw.
				const { target, reach, open, close } = cast.snap;
				const local = Vector3.TransformCoordinates(target, BABYLON.Matrix.Invert(trunk.computeWorldMatrix(true)));
				const d = local.subtractInPlace(arm.position);
				const yaw = Math.atan2(d.x, d.z) - side * 0.33;
				const pitch = 0.08 - Math.atan2(d.y, Math.hypot(d.x, d.z));
				arm.rotation.x += (pitch - arm.rotation.x) * reach - 0.24 * open;
				arm.rotation.y += (yaw - arm.rotation.y) * reach;
				arm.rotation.z *= 1 - reach;
				arm.scaling.z += reach * Math.min(0.35, Math.max(-0.28, d.length() / 3.06 - 1));
				digit.rotation.y += side * (0.48 * close - 0.81 * open);
			}
		});
	}
	// Five linked tail segments. Each pivot is at the end of its parent.
	let parent = trunk,
		socket = v(0, 1.45, -2.02);
	for (let i = 0; i < 5; i++) {
		const length = [1.14, 1.26, 1.37, 1.29, 1.17][i];
		const r = 0.46 - i * 0.036;
		const pivot = joint(scene, "Tail", parent, socket);
		const tail = model(pivot);
		tail.sweep(
			jade,
			[v(0, 0, 0), v(0, length * 0.5, 0), v(0, length, 0)],
			[0.62 * r, r, 1.07 * r, 0.92 * r, 0.57 * r],
			56,
			39,
			0.062,
			5
		);
		tail.oval(acid, v(0, 0, 0), [r * 0.69, 0.143, r * 0.69], 0, 38);
		for (const side of [-1, 1]) {
			tail.sweep(
				bronze,
				[v(side * r * 0.37, 0, r * 0.5), v(side * r * 0.66, length * 0.52, r * 0.85), v(side * r * 0.32, length, r * 0.55)],
				[0.046, 0.077, 0.023],
				16,
				22
			);
			tail.gem(v(side * r * 0.75, length * 0.52, r * 0.74), [r * 0.26, r * 0.57, r * 0.27], -side * 0.38, 0, 8, true);
			tail.crest(v(side * r * 0.72, length * 0.55, -0.05), 0.49, side * 0.85, -0.27);
		}
		for (let ring = 0; ring < 3; ring++) {
			for (let stud = 0; stud < 14; stud++) {
				const a = ((stud + ring * 0.5) * turn) / 14;
				const radial = v(sin(a), 0, cos(a));
				const start = v(0, length * (0.24 + 0.21 * ring), 0).add(radial.scale(r * 0.92));
				const at = start.add(radial.scale(r * 0.26));
				tail.sweep(
					stud % 3 === 0 ? bronze : shell,
					[start, at, at.add(v(0, 0.21, 0))],
					[r * 0.24, r * 0.21, 0.002],
					18,
					16,
					0.08
				);
			}
		}
		tail.finish();
		motions.push((t, surge, cast) => {
			pivot.rotation.x = [-0.89, 0.71, 0.68, 0.54, 0.49][i] + 0.065 * sin(t * 1.86 - i * 0.42) + surge * 0.088;
			pivot.rotation.z = 0.13 * cos(t * 1.17 - i * 0.46) + 0.16 * cos(t * 0.35 - 2.9);
			if (design) pivot.rotation.z += design.tailLean;
			if (cast?.tail) {
				// Bow the sting over one shoulder, clear of the crown.
				const x = [-0.49, 0.72, 0.51, 0.47, 0.24][i] + 0.025 * sin(t * 3 - i);
				const z = (i === 0 ? 0.38 : 0.018) * cast.side;
				pivot.rotation.x += (x - pivot.rotation.x) * cast.tail;
				pivot.rotation.z += (z - pivot.rotation.z) * cast.tail;
			}
		});
		parent = pivot;
		socket = v(0, length, 0);
	}
	const sting = joint(scene, "Telson", parent, socket);
	const tip = model(sting);
	const barb = v(0, 1.38, 1.24);
	tip.oval(bronze, v(0, 0.33, 0), [0.42, 0.64, 0.44], 0, 60, 0.06);
	tip.gem(v(0, 0.37, 0.305), [0.318, 0.485, 0.289], 0, 0, 18);
	tip.sweep(
		shell,
		[v(0, 0.71, 0), v(0, 1.13, 0.12), v(0, 1.43, 0.61), barb],
		[0.28, 0.174, 0.114, 0.004],
		40,
		36,
		0.04
	);
	design?.sting(tip);
	tip.finish();

	// Allow input and rendering between small batches on the first visit.
	let deadline = performance.now() + 5;
	for (const draw of jobs) {
		draw();
		if (performance.now() < deadline) continue;
		if (globalThis.scheduler?.yield) await scheduler.yield();
		else await new Promise((resolve) => setTimeout(resolve, 0));
		if (scene.isDisposed) return null;
		deadline = performance.now() + 5;
	}
	if (maps) {
		const [patina, grain] = await maps;
		if (scene.isDisposed) return null;
		materials.shell.albedoTexture = texture(scene, patina, { name: "Worn lacquer" });
		materials.shell.bumpTexture = texture(scene, grain, { name: "Shell grain", gamma: false });
		materials.shell.bumpTexture.level = 0.26;
		materials.glow.emissiveTexture = materials.shell.albedoTexture;
	}
	// These tiny halos face the visitor, following the eyes and the venom sac.
	const mist = new BABYLON.DynamicTexture("Radiance", 64, scene, true);
	const ctx = mist.getContext();
	const haze = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
	haze.addColorStop(0, design ? design.glow + "ac" : "#a5ff77a0");
	haze.addColorStop(0.27, design ? design.glow + "52" : "#82ff3652");
	haze.addColorStop(1, design ? design.glow + "00" : "#54ff0000");
	ctx.fillStyle = haze;
	ctx.fillRect(0, 0, 64, 64);
	mist.hasAlpha = true;
	mist.update();
	const halo = new StandardMaterial("Venom", scene);
	halo.disableLighting = true;
	halo.emissiveTexture = mist;
	halo.opacityTexture = mist;
	halo.alphaMode = BABYLON.Engine.ALPHA_ADD;
	halo.backFaceCulling = false;
	function glow(parent, location, width) {
		const plane = BABYLON.MeshBuilder.CreatePlane("WardenLight", { size: width }, scene);
		plane.material = halo;
		plane.parent = parent;
		plane.position.copyFrom(location);
		plane.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
		plane.isPickable = false;
	}
	for (const side of [-1, 1]) glow(trunk, v(side * 0.53, 1.94, 2.28), 1.15);
	glow(sting, v(0, 0.36, 0.41), 1.62);
	glow(trunk, v(0, 2.32, 2.21), 0.93);
	const illuminate = design ? null : nightLights(root, materials.shell);
	const triangles = root.getChildMeshes().reduce((sum, m) => sum + m.getTotalIndices() / 3, 0);
	return {
		root,
		triangles,
		weapons: {
			mouth: () => Vector3.TransformCoordinates(mouth, trunk.computeWorldMatrix(true)),
			sting: () => Vector3.TransformCoordinates(barb, sting.computeWorldMatrix(true)),
		},
		animate(t, surge, cast, night = 0) {
			illuminate?.(night);
			trunk.position.z = 0.46 * (cast?.snap?.reach ?? 0);
			sting.rotation.x = -0.36 * (cast?.tail ?? 0);
			trunk.position.y = 0.08 * sin(t * 2.14) + 0.18 * surge;
			trunk.rotation.x = -0.028 * sin(t * 2.14) - 0.073 * surge - 0.07 * (cast?.breath ?? 0);
			for (const move of motions) move(t, surge, cast);
			halo.alpha = 0.055 + 0.066 * surge + 0.022 * sin(t * 4);
			const pulse = 0.83 + 0.12 * sin(t * 2.7) + 0.28 * surge;
			materials.crystal.setFloat("pulse", pulse);
			if (design) materials.shell.setFloat("time", t).setFloat("pulse", pulse);
			else materials.glow.emissiveColor.set(0.49 * pulse, 0.86 * pulse, 0.19 * pulse);
		},
	};
}
