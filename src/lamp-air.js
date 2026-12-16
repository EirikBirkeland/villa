// Warm light scattered by the air close to the glass. Read the bulbs before
// the garden is merged so the wire sag and the lamp heights have one source.
const { Mesh, ShaderMaterial, VertexData, Constants } = BABYLON;

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2; // glass radius and depth from the centre to its face
attribute vec2 uv3; // intensity and distance at which the halo reaches full intensity
uniform mat4 view, projection;
uniform sampler2D depthMap;
uniform float wet, night, density;
varying vec2 offset;
varying float strength;

// A post, leaf or wall hiding the bulb should hide all its glow, even where
// the edge of the halo extends past the post. Sample across the glass so the
// light goes out gradually when just a sliver of the bulb is still in view.
float visible(vec2 point, float front) {
    float depth = texture2D(depthMap, point).r;
    if (depth <= 0.0) return 1.0;
    return smoothstep(front - 0.025, front - 0.003, depth);
}

void main() {
    vec3 centre = (view * vec4(position, 1.0)).xyz;
    float radius = uv2.x;
    float distanceToLamp = length(centre);
    float front = centre.z - uv2.y;
    if (front < 0.16) {
        gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
        offset = uv;
        strength = 0.0;
        return;
    }

    vec2 scale = vec2(projection[0][0], projection[1][1]);
    vec2 mid = 0.5 + 0.5 * scale * centre.xy / centre.z;
    vec2 stepUV = 0.5 * scale * radius * 0.54 / centre.z;
    float lit = 0.0;
    for (int y = -1; y <= 1; ++y) {
        for (int x = -1; x <= 1; ++x) {
            lit += visible(mid + stepUV * vec2(float(x), float(y)), front);
        }
    }
    float haze = density * distanceToLamp;
    strength = (lit / 9.0) * night * exp(-haze * haze);
    // Broad diffusers need a faint veil from across the pool. Up close
    // the luminous glass provides the glow within the metal screen.
    strength *= uv3.x * smoothstep(0.25, uv3.y, distanceToLamp);

    // Each corner is in bulb radii. The hardware depth test clips the halo
    // itself against nearer surfaces. Keep the centre on the glass.
    offset = uv * (8.0 + 2.0 * wet);
    vec3 corner = centre;
    corner.xy += offset * radius;
    gl_Position = projection * vec4(corner * (front / centre.z), 1.0);
}`;

const fragmentSource = `
precision highp float;
uniform float wet;
varying vec2 offset;
varying float strength;

void main() {
    float r2 = dot(offset, offset);
    float glass = 1.45 * exp(-0.95 * r2);
    float air = 0.17 * exp(-0.25 * r2);
    float veil = 0.022 * exp(-0.081 * r2 / (1.0 + 0.55 * wet));
    vec3 glow = glass * vec3(1.0, 0.72, 0.36)
        + (air + veil) * (1.0 + 0.55 * wet) * vec3(1.0, 0.45, 0.12);
    gl_FragColor = vec4(glow * strength, 1.0);
}`;

export function buildLampAir(scene) {
	const data = new VertexData();
	data.positions = [];
	data.uvs = [];
	data.uvs2 = [];
	data.uvs3 = [];
	data.indices = [];
	for (const mesh of scene.meshes) {
		const silk = mesh.material?.name === "Lantern silk";
		if (!silk && mesh.material?.name !== "lampGlow") continue;
		mesh.computeWorldMatrix(true);
		const { centerWorld, extendSizeWorld } = mesh.getBoundingInfo().boundingBox;
		const first = data.positions.length / 3;
		for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
			data.positions.push(centerWorld.x, centerWorld.y, centerWorld.z);
			data.uvs.push(x, y);
			data.uvs2.push(extendSizeWorld.x, silk ? 0.186 : extendSizeWorld.z);
			data.uvs3.push(silk ? 0.36 : 1, silk ? 3.5 : 1.3);
		}
		data.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
	}

	const material = new ShaderMaterial("lampAir", scene, { vertexSource, fragmentSource }, {
		attributes: ["position", "uv", "uv2", "uv3"],
		uniforms: ["view", "projection", "wet", "night", "density"],
		samplers: ["depthMap"],
		needAlphaBlending: true,
	});
	material.backFaceCulling = false;
	material.disableDepthWrite = true;
	material.alphaMode = Constants.ALPHA_ADD;
	const air = new Mesh("lampAir", scene);
	data.applyToMesh(air);
	air.isPickable = false;
	air.material = material;
	air.setEnabled(false);

	return {
		update(night, wet, time) {
			// Borrow the ambient occlusion pass's camera-space depth in metres.
			// Keep the effect off underground, in daylight and before that pass starts.
			const camera = scene.activeCamera;
			const renderer = scene._depthRenderer?.[camera.uniqueId];
			const lit = night > 0.001 && camera.position.y > 0 && !!renderer;
			if (air.isEnabled() !== lit) air.setEnabled(lit);
			if (!lit) return;
			material.setTexture("depthMap", renderer.getDepthMap());
			material.setFloat("wet", wet);
			material.setFloat("night", night);
			material.setFloat("density", scene.fogMode ? scene.fogDensity : 0);
		},
	};
}
