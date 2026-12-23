// World-space effects live on after the player turns or holsters the AUG.
import { Plant } from "./plant-geometry.js";
import { randomGenerator } from "./noise.js";
const { Vector3, MeshBuilder, ParticleSystem, StandardMaterial, DynamicTexture, Color3, Color4 } = BABYLON;
const v = (x, y, z) => new Vector3(x, y, z);

function brass(scene, mat) {
	const shape = new Plant();
	const sides = 16;
	const gold = [0.79, 0.47, 0.105], inside = [0.055, 0.023, 0.012];
	for (const [i, [y, r, c = gold]] of [
		[-21, 0], [-21, 5], [-20, 5], [-19, 4], [-18, 5], [12, 4.8],
		[16, 3.2], [21, 3.1], [21, 2.6], [17, 2.5, inside], [16, 0, inside],
	].entries()) {
		for (let j = 0; j < sides; j++) {
			const a = j * 2 * Math.PI / sides;
			shape.point(v(Math.cos(a) * r, y, Math.sin(a) * r).scaleInPlace(0.001), c, 1, 0.91);
		}
		if (i) shape.join(sides, true);
	}
	const mesh = shape.mesh(scene, mat, "Spent brass");
	mesh.receiveShadows = false;
	return mesh;
}

function markMaterial(scene, rand) {
	const mat = new StandardMaterial("Chipped surface", scene);
	const texture = new DynamicTexture("Impact mark", 128, scene, true);
	const ctx = texture.getContext();
	for (const [radius, color] of [[56, "#38291750"], [47, "#e0c69c96"], [34, "#443124d6"], [23, "#150f0bef"]]) {
		ctx.beginPath();
		for (let i = 0; i < 47; i++) {
			const a = i * 2 * Math.PI / 47, r = radius * (0.64 + 0.47 * rand());
			ctx.lineTo(64 + r * Math.cos(a), 64 + r * Math.sin(a));
		}
		ctx.fillStyle = color;
		ctx.fill();
	}
	texture.hasAlpha = true;
	texture.update();
	mat.disableLighting = true;
	mat.emissiveColor = new Color3(0.45, 0.42, 0.38);
	mat.diffuseTexture = texture;
	mat.useAlphaFromDiffuseTexture = true;
	mat.backFaceCulling = false;
	mat.disableDepthWrite = true;
	mat.zOffset = -2;
	return mat;
}

// A turbulent flash with a hotter centre. The light on the weapon uses
// the same pulse, so it also catches the edges of the receiver at night.
function muzzleLight(scene, gun) {
	const glow = MeshBuilder.CreatePlane("Muzzle light", { size: 0.32 }, scene);
	glow.parent = gun;
	glow.position.set(0, 0.028, 0.448);
	glow.isPickable = false;
	glow.setEnabled(false);
	const vertexSource = `
	precision highp float;
	attribute vec3 position;
	attribute vec2 uv;
	uniform mat4 worldViewProjection;
	varying vec2 p;
	void main() {
		p = uv*2.-1.;
		gl_Position = worldViewProjection*vec4(position,1.);
	}`;
	const fragmentSource = `
	precision highp float;
	varying vec2 p;
	uniform float seed, power;
	float hash(vec2 a){
		return fract(sin(dot(a,vec2(41.7,79.1))+seed)*11367.);
	}
	float noise(vec2 x) {
		vec2 i=floor(x), f=fract(x);
		f=f*f*(3.-2.*f);
		return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
			mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
	}
	void main() {
		float r=length(p);
		float field=.52*noise(p*9.)+.32*noise(p*23.)+.16*noise(p*48.);
		float angle=atan(p.y,p.x);
		float jet=pow(.5+.5*sin(3.*angle+seed),7.);
		float edge=.11+.14*jet+.34*(field-.24);
		float hot=1.-smoothstep(.04,edge+.055,r);
		vec3 color=vec3(1.,.38,.064)*(.6*exp(-4.9*r)+1.8*hot);
		color+=vec3(1.6,1.62,1.44)*exp(-64.*r*r);
		gl_FragColor=vec4(color,power*(1.-smoothstep(.65,.98,r)));
	}`;
	const mat = new BABYLON.ShaderMaterial("AUG flare", scene, { vertexSource, fragmentSource }, {
		attributes: ["position", "uv"], uniforms: ["worldViewProjection", "seed", "power"], needAlphaBlending: true,
	});
	mat.alphaMode = BABYLON.Engine.ALPHA_ADD;
	mat.disableDepthWrite = true;
	mat.backFaceCulling = false;
	glow.material = mat;
	return (power, seed) => {
		glow.setEnabled(power > 0.075);
		mat.setFloat("power", power).setFloat("seed", seed);
	};
}


export function augEffects(scene, camera, gun, mats, finish, ground) {
	const rand = randomGenerator(610);
	const shell = brass(scene, finish);
	const light = muzzleLight(scene, gun);
	const cases = Array.from({ length: 14 }, (_, i) => {
		const mesh = i ? shell.clone("Spent brass " + i) : shell;
		mesh.setEnabled(false);
		return { mesh, velocity: new Vector3(), spin: new Vector3(), age: 2 };
	});
	const decal = markMaterial(scene, rand);
	const marks = Array.from({ length: 18 }, (_, i) => {
		const mesh = MeshBuilder.CreatePlane("Impact " + i, { size: 1 }, scene);
		mesh.material = decal;
		mesh.isPickable = false;
		mesh.setEnabled(false);
		return { mesh, left: 0 };
	});
	let head = 0, nextMark = 0;

	// Short streaks from a metal hit, chips from masonry and drops above water.
	function emitter(name, color, count, seconds, gravity) {
		const ps = new ParticleSystem(name, count, scene);
		ps.emitter = new Vector3();
		ps.particleTexture = mats.spurtDust.opacityTexture;
		ps.minLifeTime = seconds * 0.46;
		ps.maxLifeTime = seconds;
		ps.gravity.y = gravity;
		ps.color1 = new Color4(...color);
		ps.color2 = new Color4(color[0] * 0.65, color[1] * 0.75, color[2] * 0.82, color[3]);
		ps.colorDead = new Color4(color[0] * 0.6, color[1] * 0.6, color[2] * 0.6, 0);
		ps.minSize = 0.017;
		ps.maxSize = 0.055;
		ps.updateSpeed = 1 / 60;
		ps.emitRate = 0;
		ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
		return ps;
	}
	const smoke = emitter("Muzzle vapour", [0.61, 0.68, 0.73, 0.11], 60, 0.51, 0.28);
	smoke.minSize = 0.05;
	smoke.maxSize = 0.115;
	smoke.addSizeGradient(0, 0.032);
	smoke.addSizeGradient(1, 0.24);
	smoke.minAngularSpeed = -2;
	smoke.maxAngularSpeed = 2;
	const spray = emitter("Bullet spray", [0.81, 0.96, 1, 1], 200, 0.49, -11);
	const chips = emitter("Impact fragments", [0.90, 0.76, 0.58, 1], 86, 0.28, -12);
	const sparks = emitter("Metal sparks", [2.6, 1.2, 0.38, 1], 96, 0.17, -8);
	for (const ps of [sparks, spray]) {
		ps.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;
		ps.minScaleY = 1.5;
		ps.maxScaleY = 3.2;
		ps.blendMode = ParticleSystem.BLENDMODE_ADD;
	}
	function puff(ps, pos, direction, spread, count) {
		ps.emitter.copyFrom(pos);
		ps.minEmitBox.setAll(-0.008);
		ps.maxEmitBox.setAll(0.008);
		ps.direction1.set(direction.x - spread, direction.y - spread, direction.z - spread);
		ps.direction2.set(direction.x + spread, direction.y + spread, direction.z + spread);
		ps.manualEmitCount = count;
		if (!ps.isStarted()) ps.start();
	}
	return {
		light,
		eject() {
			const c = cases[head++ % cases.length];
			const world = gun.computeWorldMatrix(true);
			c.mesh.position.copyFrom(Vector3.TransformCoordinates(v(0.032, 0.03, -0.075), world));
			c.mesh.rotation.set(rand(), rand(), rand());
			c.mesh.setEnabled(true);
			c.velocity.copyFrom(Vector3.TransformNormal(v(1.5 + rand(), 0.96 + rand(), 0.16 + rand() * 0.43), world));
			c.spin.set(19 + rand() * 13, 6, -29 + rand() * 12);
			c.age = 0;
			const muzzle = Vector3.TransformCoordinates(v(0, 0.028, 0.45), world);
			const gas = Vector3.TransformNormal(v(0, 0.12, 0.39), world);
			puff(smoke, muzzle, gas, 0.21, 5);
		},
		water(p) {
			puff(spray, p, v(0, 2.33, 0), 1.23, 27);
		},
		strike(hit) {
			const mesh = hit.pickedMesh;
			const p = hit.pickedPoint, n = hit.getNormal(true, false);
			if (!n) return;
			if (Vector3.Dot(n, camera.position.subtract(p)) < 0) n.negateInPlace();
			const metal = /metal|steel|brass|bronze|rail|handle/i.test(mesh.material?.name || mesh.name);
			puff(metal ? sparks : chips, p, n.scale(metal ? 3.8 : 1.46), metal ? 3.4 : 1.22, metal ? 14 : 9);
			// Keep marks off moving targets, translucent surfaces and leaves.
			if (mesh.parent || !/stone|tile|rock|wall|wood|pav|plaster|deck|teak|beam|pillar|metal|mortar|floor|roof|brass/i.test(mesh.material?.name)) return;
			const mark = marks[nextMark++ % marks.length];
			mark.left = 12;
			mark.mesh.position.copyFrom(p).addInPlace(n.scale(0.004));
			mark.mesh.lookAt(p.add(n));
			mark.mesh.rotation.z = rand() * 6.28;
			mark.mesh.scaling.setAll(0.075 + rand() * 0.035);
			mark.mesh.visibility = 1;
			mark.mesh.setEnabled(true);
		},
		step(dt) {
			for (const m of marks) {
				if (m.left <= 0) continue;
				m.left -= dt;
				m.mesh.visibility = Math.max(0, Math.min(1, m.left));
				if (m.left <= 0) m.mesh.setEnabled(false);
			}
			for (const c of cases) {
				if (c.age >= 1.06) continue;
				c.age += dt;
				const p = c.mesh.position;
				if (c.age >= 1.06) {
					c.mesh.setEnabled(false);
					continue;
				}
				c.velocity.y -= 9.81 * dt;
				p.addInPlace(c.velocity.scale(dt));
				c.mesh.rotation.addInPlace(c.spin.scale(dt));
				const h = (ground?.heightAt(p.x, p.z) ?? 0) + 0.012;
				if (p.y < h && c.velocity.y < 0 && h < camera.position.y) {
					p.y = h;
					c.velocity.y *= -0.33;
					c.velocity.x *= 0.56;
					c.velocity.z *= 0.56;
					c.spin.scaleInPlace(0.55);
				}
			}
		},
	};
}
