// The lower clouds follow the wind. Higher, streakier cloud drifts more
// slowly, and the sun, moon, stars and twilight stay fixed on the compass.
export const skyLayers = `
uniform vec4 skyPhase;
uniform vec3 cloudStrength;
uniform float wind;
uniform float moonlight;

float cirrus(vec3 ray) {
	// Stretch a bank of ice crystals along the wind. Bend the ribbons on a
	// broader scale than the gaps between them.
	vec2 high = mat2(0.53, 0.848, -0.848, 0.53) * ray.xz / (0.38 + max(ray.y, 0.0));
	float bend = cloudLump(ray * 4.2);
	vec3 p = vec3(high.x * 5.35, high.y * 16.5 + high.x * 4.0 + 1.52 * bend, ray.z * 6.0);
	float fibres = cloudLump(p) * 0.51 + cloudLump(p * 2.6) * 0.29
		+ cloudLump(p * 6.5) * 0.13 + cloudLump(p * 13.0) * 0.07;
	return smoothstep(0.43, 0.78, fibres) * smoothstep(0.2, 0.75, bend);
}

void main(void) {
	float az = vUV.x * 2.0 * PI;
	float h = -cos(vUV.y * PI);
	float horizontal = sin(vUV.y * PI);
	float height = max(h, 0.0);
	float day = skyPhase.x;
	float twilight = skyPhase.y;
	float night = 1.0 - day - twilight;
	float morning = skyPhase.w;
	float sunward = clamp(0.5 + 0.5 * cos(az - sunAz), 0.0, 1.0);
	float distanceCos = h * moon.x + horizontal * moon.y * cos(az - sunAz);
	float halo = pow(max(0.0, distanceCos), 8.0);
	float rim = pow(sunward, sunLobe) * cloudStrength.z;
	float opposite = pow(1.0 - sunward, beltLobe);
	float altitude = pow(1.0 - height, 3.5);
	float haze = altitude * (0.54 + 0.46 * horizonMist);

	// A long path through warm air at the horizon. Higher up, scatter the
	// cooler blue of the sky. The sky behind this layer still draws both discs.
	vec3 daylight = mix(vec3(0.066, 0.225, 0.56), vec3(0.78, 1.01, 1.21), haze);
	daylight += dayColour * (dayScatter * halo * 0.82 + 0.18 * haze);
	vec3 peach = mix(vec3(1.02, 0.53, 0.61), vec3(2.23, 0.96, 0.38), rim);
	peach.g += 0.13 * morning;
	vec3 evening = mix(vec3(0.018, 0.066, 0.204), peach, haze * (1.0 - 0.07 * height));
	evening += 0.65 * beltLight * opposite * (altitude + beltCrown * 0.16 * horizontal);
	evening += vec3(0.76, 0.31, 0.087) * halo * cloudStrength.z;
	evening = evening * skyPhase.z + vec3(0.063, 0.123, 0.222) * (1.0 - skyPhase.z);
	vec3 midnight = mix(vec3(0.009, 0.019, 0.052), vec3(0.042, 0.084, 0.16), haze);
	vec3 atmosphere = day * daylight + twilight * evening + night * midnight * moonlight;
	float veil = day * 0.58 + twilight * 0.96 + night * 0.38;
	veil *= 1.0 - 0.86 * smoothstep(0.996, 1.0, distanceCos);

	float windAz = az - wind;
	vec3 ray = vec3(horizontal * cos(windAz), h, horizontal * sin(windAz));
	float broad = cloudLump(ray * 11.0) - 0.5;
	float drift = cloudLump(ray * 29.0) - 0.5;
	float curl = cloudLump(ray * 68.0) - 0.5;
	float detail = cloudLump(ray * 161.0) - 0.5;
	// Low banks are seen edge-on. Flatten their bases most near the ridge.
	float elevationUV = vUV.y - 0.5;
	vec2 lookup = vec2(windAz / (2.0 * PI), vUV.y + 0.22 * elevationUV * (1.0 - height));
	lookup += vec2(0.013 * broad + 0.006 * drift + 0.002 * detail,
		0.013 * drift + 0.007 * curl + 0.003 * detail);
	vec4 cloud = texture2D(cloudMap, lookup);
	float cover = clamp(cloud.a * (1.0 + 0.17 * drift + 0.22 * curl + 0.13 * detail), 0.0, 1.0);

	// Compare the cloud depth overhead to the depth along the light ray.
	// The short part of this path lights up the small curls on the sunward
	// edge. Longer steps recover the broad shadow under each bank.
	vec2 toLamp = vec2(moon.y * sin(sunAz - az), horizontal * moon.x - h * moon.y * cos(az - sunAz));
	vec2 stepUV = toLamp / max(length(toLamp), 0.001) / vec2(360.0 * max(horizontal, 0.25), 180.0);
	float shadow = 0.0;
	for (int k = 0; k < 6; k++) {
		float sampleAt = float(k) + 1.0;
		shadow += texture2D(cloudMap, lookup + stepUV * sampleAt * sampleAt * 0.24).a;
	}
	float direct = exp(-0.42 * shadow);
	float overhead = toLight(cloud.rgb).b;
	float lit = mix(overhead, direct, clamp(shadeMix * 0.72, 0.0, 1.0));
	float textureShade = (drift + 0.55 * curl + 0.23 * detail) * lumpMix;
	lit = clamp(lit + textureShade * (0.5 + cover), 0.0, 1.0);
	float silver = smoothstep(0.21, 0.86, direct) * (1.0 - 0.61 * cover);
	vec3 sunlit = mix(vec3(0.39, 0.53, 0.73), vec3(1.31, 1.36, 1.43), lit);
	sunlit += dayColour * (0.29 + 0.49 * halo) * silver;
	sunlit *= mix(vec3(1.0), dayColour, 0.32);
	vec3 sunset = mix(vec3(0.34, 0.29, 0.43), vec3(1.58, 0.77 + 0.16 * morning, 0.53), lit);
	sunset += vec3(1.0, 0.43, 0.17) * (0.6 + 1.35 * rim) * silver;
	sunset = sunset * skyPhase.z + vec3(0.11, 0.135, 0.235) * (1.0 - skyPhase.z);
	vec3 moonlit = floorLight * (0.62 + nightShape * (0.45 * direct + 0.44 * lit) + halo * 1.5);
	vec3 light = (sunlit * day + sunset * twilight) * cloudStrength.y + moonlit * night;
	light = mix(light, atmosphere, clamp(0.53 * haze * washMix, 0.0, 1.0));
	cover *= smoothstep(-0.02, 0.16, h);
	float highAz = az - 0.31 * wind;
	vec3 highRay = vec3(horizontal * cos(highAz), h, horizontal * sin(highAz));
	float highCloud = cirrus(highRay) * smoothstep(0.02, 0.34, h) * 0.19 * cloudStrength.x;
	vec3 highLight = (vec3(1.32, 1.50, 1.64) * day + vec3(1.53, 0.75 + 0.20 * morning, 0.54) * twilight * skyPhase.z)
		* cloudStrength.y + floorLight * night;
	float moonCos = h * moonPos.x + horizontal * moonPos.y * cos(az - moonPos.z);
	float moonAngle = acos(clamp(moonCos, -1.0, 1.0));
	vec3 stars = toLight(texture2D(starMap, vUV).rgb) * starLight;
	stars += vec3(0.5, 0.62, 1.0) * moonAmp * (0.083 * exp(-moonAngle * 22.0) + 0.021 * exp(-moonAngle * 5.0));
	vec4 sky = vec4(atmosphere * veil + stars, veil);
	sky = mix(sky, vec4(highLight, 1.0), highCloud);
	sky = mix(sky, vec4(light, 1.0), cover);

	if (shower > 0.0) {
		float bank = cloudLump(ray * 6.0) - 0.5;
		float grey = 0.82 + bank * 0.41 + broad * 0.27 + drift * 0.14 + curl * 0.075 - cover * 0.17;
		float dark = 1.0 - smoothstep(0.050, 0.21, horizonLight.g);
		vec3 storm = mix(horizonLight, vec3(horizonLight.g), 0.42 - 0.34 * dark) * grey;
		storm *= 1.0 + haze * dark * 1.55;
		sky = mix(sky, vec4(storm, 1.0), 0.88 * shower);
	}
	gl_FragColor = sky * smoothstep(-0.17, -0.015, h);
}
`;

// Night uses the moon as the directional light, so lamp elevation alone
// can't tell midnight from noon. Follow the same hours as the lighting table.
export function skyPhase(hour) {
	const rise = (a, b) => {
		const t = Math.min(1, Math.max(0, (hour - a) / (b - a)));
		return t * t * (3 - 2 * t);
	};
	const morning = rise(5.05, 5.76);
	const evening = 1 - rise(19.25, 20.35);
	const day = rise(5.78, 7.6) * (1 - rise(17.45, 19.0));
	const twilight = morning * evening - day;
	const brightness = (0.45 + 0.56 * rise(5.3, 6.72)) * (1 - 0.77 * rise(18.76, 19.99));
	return new BABYLON.Vector4(day, twilight, brightness, 1 - rise(9, 15));
}
