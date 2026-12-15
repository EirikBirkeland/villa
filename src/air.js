// The near 22 metres of air. Farther across the valley the surfaces already
// carry distance fog. Here each sample sees the actual shadow of the roof,
// tree trunks and individual leaves on the way to the sun.
import { noiseField } from "./noise.js";

const { Constants, Effect, PostProcess, RawTexture, Texture } = BABYLON;

function billows(scene) {
	const size = 256;
	const broad = noiseField(size, 5, 5, 811);
	const fine = noiseField(size, 14, 4, 2307);
	const pixels = new Uint8Array(4 * broad.length);
	for (let index = 0; index < broad.length; index++) {
		pixels[index * 4] = broad[index] * 255;
		pixels[index * 4 + 1] = fine[index] * 255;
	}
	const field = RawTexture.CreateRGBATexture(pixels, size, size, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
	field.wrapU = field.wrapV = Texture.WRAP_ADDRESSMODE;
	field.name = "low mist";
	return field;
}

function airShader(samples) {
	return `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler, gardenDepth, billows;
uniform highp sampler2DShadow sunlight;
uniform mat4 fromCamera, toSun;
uniform vec2 slope, drift;
uniform vec3 lightDirection, skylight, sunlightColor;
uniform float density, lowMist, moonlight;
uniform vec4 torch;

vec2 droplets(vec3 p) {
	// The villa interior stays clear. The dampest air is over the koi pond,
	// the watercourse and the low ground around the forest edge.
	vec2 room = abs(p.xz - vec2(0., -8.0)) - vec2(6.9, 4.);
	float outside = smoothstep(-0.25, 1.3, max(max(room.x, room.y), p.y - 4.0));
	float margins = smoothstep(11., 27., length(p.xz - vec2(0., 3.)));
	float pond = 1.0 - smoothstep(2., 8., length(p.xz - vec2(-20.3, 14.6)));
	float upper = 1.0 - smoothstep(2., 19., p.y);
	float pooled = 0.0;
	float air = (0.34 + 0.66 * upper) * (0.44 + 0.56 * margins);
	if (p.y < 3.6) {
		vec2 uv = p.xz * 0.029 + p.y * vec2(0.018, -0.055);
		vec2 eddy = texture2D(billows, uv + drift).rg;
		float curl = texture2D(billows, uv * 1.81 + drift.yx - 0.13 * eddy).g;
		float bank = 0.72 * eddy.x + 0.17 * eddy.y + 0.11 * curl;
		float height = max(0.04, 0.79 + 4.2 * (bank - 0.5) + 0.22 * pond);
		float fog = 1.0 - smoothstep(height * 0.15, height + 0.45, p.y);
		// Narrow, broken wisps over water catch light from the open sky
		// even on the shaded bank. Vary their height along the wind.
		float ribbon = p.y - 0.16 - 0.6 * (curl - 0.38) - 0.47 * (eddy.y - 0.5);
		float wisp = (1.0 - smoothstep(0., 0.48, abs(ribbon))) * (0.4 + curl);
		pooled = lowMist * (fog * (margins + 1.36 * pond) * smoothstep(0.26, 0.68, bank)
			+ 2.75 * pond * wisp * smoothstep(0.31, 0.68, eddy.x));
	}
	return outside * vec2(air, pooled);
}

void main() {
	vec4 color = texture2D(textureSampler, vUV);
	vec3 eye = fromCamera[3].xyz;
	if (density <= 0.0 || eye.y < 0.0 || eye.y > 42.0) {
		gl_FragColor = color;
		return;
	}
	vec3 ray = mat3(fromCamera) * vec3((vUV * 2.0 - 1.0) * slope, 1.0);
	float z = texture2D(gardenDepth, vUV).x;
	float reach = z > 0.0 ? min(22., z * length(ray)) : 22.;
	ray = normalize(ray);
	// Stagger the samples between adjacent pixels. The pattern is constant
	// from frame to frame so standing still produces no crawling grain.
	float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	float stride = reach / float(${samples});
	vec3 start = (toSun * vec4(eye, 1.)).xyz * 0.5 + 0.5;
	vec3 along = (mat3(toSun) * ray) * 0.5;
	float total = 0., lit = 0., low = 0., beam = 0.;
	for (int i = 0; i < ${samples}; i++) {
		float d = (float(i) + jitter) * stride;
		vec3 p = eye + ray * d;
		vec2 water = droplets(p);
		float air = water.x * smoothstep(0.7, 7., d);
		float mist = water.y * smoothstep(0.3, 3.6, d);
		air += mist;
		low += mist;
		vec3 projected = start + along * d;
		float shade = textureLod(sunlight, projected, 0.0);
		vec3 edge = abs(projected - 0.5);
		float outside = smoothstep(0.45, 0.5, max(max(edge.x, edge.y), edge.z));
		lit += air * mix(shade, 0.5, outside);
		total += air;
		if (torch.w > 0.0) {
			vec3 fromLamp = p - torch.xyz;
			float angle = dot(normalize(fromLamp), fromCamera[2].xyz);
			beam += air * smoothstep(0.90, 0.986, angle) / (1.0 + 0.24 * dot(fromLamp, fromLamp));
		}
	}
	float facing = max(0., dot(lightDirection, ray));
	float phase = 0.15 + 1.36 * pow(facing, 5.0) + 2.2 * pow(facing, 42.0);
	float opacity = 1.0 - exp(-total * stride * density);
	vec3 scatter = skylight + (sunlightColor * lit * phase + vec3(0.093, 0.11, 0.134) * low) / max(total, 0.001);
	opacity *= 1.0 - smoothstep(16., 42., eye.y);
	vec3 reflected = vec3(1., 0.93, 0.79) * beam * stride * torch.w;
	gl_FragColor = vec4(mix(color.rgb, scatter * moonlight, opacity) + reflected, color.a);
}
`;
}

export function lightInAir(scene, camera, shadows, day, { strength, samples, flashlight }) {
	const engine = scene.getEngine();
	if (strength <= 0 || !scene.shadowsEnabled || engine.webGLVersion < 2 ||
		!shadows.usePercentageCloserFiltering || !engine.getCaps().textureHalfFloatRender) return null;

	Effect.ShadersStore.gardenAirFragmentShader = airShader(samples);
	const map = billows(scene);
	const pass = new PostProcess("gardenAir", "gardenAir", {
		engine, size: 1, textureType: Constants.TEXTURETYPE_HALF_FLOAT,
		samplingMode: Texture.NEAREST_SAMPLINGMODE,
		uniforms: ["fromCamera", "toSun", "slope", "drift", "lightDirection", "skylight", "sunlightColor", "density", "lowMist", "moonlight", "torch"],
		samplers: ["gardenDepth", "billows", "sunlight"],
	});
	// Scatter in linear light, before the display curve. Use the same depth
	// renderer as ambient occlusion, whose visible area also ends at 22 m.
	const tone = camera._postProcesses.findIndex(entry => entry && entry.name === "imageProcessing");
	camera.attachPostProcess(pass, tone);
	const air = {
		strength, time: 0, wet: 0,
		update(time, wet) {
			air.time = time;
			air.wet = wet;
		},
	};
	pass.onApplyObservable.add(effect => {
		const depth = scene.enableDepthRenderer(camera, false, true, false, true).getDepthMap();
		effect.setTexture("gardenDepth", depth);
		effect.setDepthStencilTexture("sunlight", shadows.getShadowMapForRendering());
		effect.setTexture("billows", map);
		effect.setMatrix("toSun", shadows.getTransformMatrix());
		effect.setMatrix("fromCamera", camera.getWorldMatrix());
		const projection = camera.getProjectionMatrix().m;
		effect.setFloat2("slope", 1 / projection[0], 1 / projection[5]);
		effect.setFloat2("drift", -0.0024 * air.time, 0.00096 * air.time);

		const { night, sun, hour, moonlight } = day.state;
		effect.setFloat("moonlight", moonlight);
		if (flashlight && flashlight.lit) {
			const { light, dust } = flashlight;
			const { x, y, z } = light.position;
			effect.setFloat4("torch", x, y, z, dust * light.intensity / flashlight.lamp);
		} else {
			effect.setFloat4("torch", 0, 0, 0, 0);
		}
		const dawn = Math.exp(-(((hour - 6.2) / 1.42) ** 2));
		const evening = Math.exp(-(((hour - 18.8) / 1.34) ** 2));
		const warmth = dawn + evening;
		const daylight = 1 - night;
		const light = shadows.getLight().diffuse;
		// Below the ridge, only the broad glow of the sunset remains.
		const elevation = Math.max(0, Math.min(1, sun.y / 0.215));
		const visible = elevation * elevation * (3 - 2 * elevation);
		const beam = (0.96 * daylight + 0.67 * warmth + 0.16) * (0.06 + 0.94 * visible) * (1 - 0.91 * air.wet);
		effect.setFloat3("lightDirection", sun.x, sun.y, sun.z);
		effect.setFloat3("sunlightColor", light.r * beam, light.g * beam, light.b * beam);
		effect.setFloat3("skylight", 0.06 + 0.13 * daylight, 0.116 + 0.18 * daylight, 0.205 + 0.295 * daylight);
		effect.setFloat("density", air.strength * (0.0056 + 0.004 * warmth + 0.003 * night + 0.006 * air.wet));
		effect.setFloat("lowMist", 0.06 + 3.05 * dawn + 0.63 * evening + 1.22 * night + 1.2 * air.wet);
	});
	return air;
}
