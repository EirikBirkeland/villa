// The spotlight illuminates surfaces. The mist in air.js scatters a little
// of the beam up to the first surface the visitor can see.
const { Color3, SpotLight, Vector3 } = BABYLON;

export function buildFlashlight(scene) {
	const light = new SpotLight("flashlight", Vector3.Zero(), Vector3.Forward(), 0.9, 2, scene);
	light.innerAngle = 0.34;
	light.diffuse = new Color3(1, 0.93, 0.79);
	light.specular = new Color3(0.7, 0.66, 0.6);
	light.range = 26;
	light.intensity = 0;
	light.renderPriority = 1;
	light.setEnabled(false);

	const forward = Vector3.Forward();
	const offset = new Vector3(0.16, -0.22, 0.18);
	const api = {
		lit: false,
		lamp: 780,
		dust: 0.0035,
		light,
		toggle() {
			api.lit = !api.lit;
			light.setEnabled(api.lit);
			if (api.lit) {
				// Babylon appends a newly enabled lamp. The lawn and pond
				// already have more lamps than fit in their shaders.
				for (const mesh of scene.meshes) {
					if (!mesh.material) continue;
					if (mesh.lightSources.indexOf(light) >= mesh.material.maxSimultaneousLights) mesh._resyncLightSources();
				}
			} else {
				light.intensity = 0;
			}
			return api.lit;
		},
		on() { if (!api.lit) api.toggle(); },
		off() { if (api.lit) api.toggle(); },
		step(dt = 16) {
			if (!api.lit) return;
			const camera = scene.activeCamera;
			camera.getDirectionToRef(forward, light.direction);
			camera.getDirectionToRef(offset, light.position);
			light.position.addInPlace(camera.position);
			light.intensity += (api.lamp - light.intensity) * (1 - Math.exp(-dt / 65));
		},
	};
	return api;
}
