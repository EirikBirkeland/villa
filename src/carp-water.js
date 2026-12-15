import { LIGHT_SLOTS } from "./materials.js";
import { poly, sphere } from "./mesh.js";

// Light through the top few handbreadths of the pond. Project two sets of
// small waves in world space so the light drifts across a passing fish.
// The tips of its lips can break the surface while its tail is in deep water.
class PondLight extends BABYLON.MaterialPluginBase {
	constructor(material, water) {
		super(material, "PondLight", 210, {}, true, true);
		this.water = water;
	}

	getUniforms() {
		return {
			ubo: [{ name: "pondSurface", size: 2, type: "vec2" }],
			fragment: "#ifndef WEBGL2\nuniform vec2 pondSurface;\n#endif\n",
		};
	}

	bindForSubMesh(buffer) {
		buffer.updateFloat2("pondSurface", this.water.y, this.water.time);
	}

	getCustomCode(stage) {
		if (stage !== "fragment") return null;
		return {
			CUSTOM_FRAGMENT_BEFORE_FOG: `{
				float depthBelow = max(0.0, pondSurface.x - vPositionW.y);
				float pondDepth = depthBelow * (1.0 + 0.65 * (1.0 - abs(viewDirectionW.y)));
				vec3 throughWater = exp(-pondDepth * vec3(6.3, 3.95, 4.75));
				vec2 uv = vPositionW.xz + depthBelow * vec2(0.34, 0.12);
				float t = pondSurface.y;
				float a = sin(dot(uv, vec2(25.0, 44.0)) - t * 1.53);
				float b = sin(dot(uv, vec2(53.0, -23.0)) + a * 1.44 + t * 1.17);
				float c = sin(dot(uv, vec2(20.0, 36.0)) + b * 0.89 + t * 0.94);
				float lightBand = smoothstep(0.71, 1.0, abs(0.47 * b + 0.53 * c));
				float caustic = (lightBand * 0.41 + 0.08 * a - 0.15) * max(0.0, normalW.y);
				finalColor.rgb *= throughWater * (1.0 + caustic * smoothstep(0.0, 0.045, depthBelow));
			}`,
		};
	}
}

export function pondLight(waterY, fish) {
	const water = { y: waterY, time: 0 };
	const sunGlow = [];
	for (const f of fish) {
		for (const mesh of f.root.getChildMeshes()) {
			new PondLight(mesh.material, water);
			sunGlow.push({ mat: mesh.material, amount: 0.895 });
		}
	}
	return { water, sunGlow };
}

// Faint, diffuse shapes on the silt. The translucent surface has to
// draw after the shadows, even when the observer is on the far bank.
export function bottomShadows(scene, floorY, fish) {
	const mat = new BABYLON.StandardMaterial("siltShadow", scene);
	mat.disableLighting = true;
	mat.maxSimultaneousLights = LIGHT_SLOTS;
	mat.specularColor.setAll(0);
	mat.backFaceCulling = false;
	const shadows = fish.map(f => {
		const positions = [], indices = [], colours = [];
		const rows = 16, columns = 10;
		for (let j = 0; j <= rows; j++) {
			const v = j / rows;
			const opacity = Math.sin(v * Math.PI) * (0.37 + 0.58 * v);
			const width = f.long * (0.11 + 0.22 * Math.sin(Math.PI * v ** 1.43));
			for (let i = 0; i <= columns; i++) {
				const u = 2 * i / columns - 1;
				positions.push(width * u, 0, (v - 0.45) * f.long * 1.34);
				colours.push(0, 0, 0, opacity * (1 - u * u) ** 2.65);
				if (!i || !j) continue;
				const k = positions.length / 3 - 1;
				indices.push(k, k - 1, k - columns - 1, k - 1, k - columns - 2, k - columns - 1);
			}
		}
		const patch = poly(scene, "carpShadow", { mat, positions, indices, updatable: false });
		patch.setVerticesData(BABYLON.VertexBuffer.ColorKind, colours);
		patch.isPickable = false;
		patch.hasVertexAlpha = true;
		patch.alphaIndex = -2;
		return patch;
	});
	return () => {
		shadows.forEach((mesh, i) => {
			const f = fish[i];
			mesh.position.set(f.x + 0.034, floorY + 0.004, f.z - 0.027);
			mesh.rotation.y = f.yaw;
			mesh.visibility = 0.56 + 1.21 * f.depth;
		});
	};
}

// A surface sip flicks up just a handful of beads. Reuse the same
// small set for every catch. The pressure rings outlast the droplets.
export function droplets(scene, waterY) {
	const wet = new BABYLON.PBRMaterial("waterBead", scene);
	wet.albedoColor.set(0.075, 0.157, 0.135);
	wet.specularIntensity = 0.47;
	wet.metallic = 0;
	wet.roughness = 0.24;
	wet.transparencyMode = BABYLON.PBRMaterial.PBRMATERIAL_ALPHABLEND;
	wet.alpha = 0.67;
	const drops = Array.from({ length: 9 }, (_, i) => {
		const angle = i * 2.4;
		const speed = 0.19 + 0.12 * Math.sin(i * 3.67);
		const mesh = sphere(scene, "waterBead", { mat: wet, diameter: 0.002 + 0.00059 * i, segments: 5 });
		mesh.isPickable = mesh.isVisible = false;
		mesh.alphaIndex = 1;
		return { mesh, dx: Math.sin(angle) * speed, dz: Math.cos(angle) * speed, vy: 0.69 + 0.41 * Math.cos(i * 1.73) };
	});
	let start = null;
	let elapsed = 0;
	return {
		scatter(x, z) {
			start = { x, z };
			elapsed = 0;
		},
		step(dt) {
			if (!start) return;
			elapsed += dt;
			for (const { mesh, dx, dz, vy } of drops) {
				const height = (vy - 4.905 * elapsed) * elapsed;
				mesh.isVisible = height > 0;
				mesh.position.set(start.x + dx * (0.12 + elapsed), waterY + height, start.z + dz * (0.12 + elapsed));
				mesh.scaling.y = 1 + 0.63 * Math.abs(vy - 9.81 * elapsed);
			}
			if (elapsed > 0.24) start = null;
		},
	};
}
