/* Ambient occlusion: darkening in the creases, out of the depth of the frame.

PARKED, AND WHY. The Villa does not install this pass unless the visitor asks for it (`?ao=1`), because
the vendored library cannot yet feed it. Everything below was measured in the browser, not guessed.

- The SSAO2 in `vendor/babylon/babylon.js` is a name with no shader behind it: the class is there, its
  shader internals (`sampleRadius`, `minZExponent` and the rest) are not, and bolting it on blackens the
  sky and darkens the frame for no reason. This file is the hand-written substitute.
- The hand-written pass builds now and runs every frame. But `scene.enableDepthRenderer(...)` hands back
  a component that never becomes ready in this build: `enabled` is true and `_shadersLoaded` is false,
  `isReady()` says false, and asking it to load its own shader source answers `Cannot read properties of
  undefined (reading 'getMesh')`. So the depth map it gives out is never drawn: with `?aodisplay=2` the
  depth of the frame is one flat sheet — no house, no palms, no pool — and `?aodisplay=1` therefore finds
  no crease anywhere. Nothing else in the Villa needs that map, so nothing else notices.
- What is left for the next hand is the depth map, not this shader: draw the depth into a render target
  of the Villa's own (a depth-only pass over the scene's meshes, or a second camera whose far plane is
  60 m rather than the 1 200 m the sky dome wants) and bind that instead. Everything after that — the
  fan of sight lines, the face of each surface, the fade with distance — is written and ready to be
  looked at with `?aodisplay=1`.

Four things about a custom post-process in this build cost a lot of finding, so they are written here.

1. How the constructor is spelled. This build reads
	   new PostProcess(name, fragment shader key, settings, index, on-apply, ...)
   and when the third word is not an array it is taken as the whole set of settings — `uniforms`,
   `samplers`, `camera`, `engine`, `samplingMode`, `reusable`. Spelled the older way, with the camera
   third, the library reads the camera as the list of uniforms and answers `getScene is not a function`;
   with the settings in the fifth place it finds no camera and no engine, and answers
   `createDrawContext` of undefined instead of a shader error.
2. The dialect of the shader text is the library's own old one — `varying vec2 vUV;` and a colour
   sampler called `textureSampler`, the same words its black-and-white pass is written in. A shader that
   says `in vec2 vUV` and names its colour sampler `colorTexture` never becomes ready, and the
   constructor fails with `createDrawContext` of undefined rather than with the driver's shader error.
   The vertex shader is the library's: hand it nothing of your own, or ANGLE answers that `out` is
   reserved, because the preamble already declares the pair.
3. Uniforms set from `onApply` never arrive — the pass read zeros for every one of them while the same
   shader painted correctly the moment the same numbers were written into its text. So the numbers are
   compiled in, and the pass is rebuilt when the frame changes size. The depth texture is still bound
   through `setTexture` in `onApply`, which is the one binding that does come through.
4. The pass has to be marked `reusable` before the library will let it come off the camera, and it has to
   come off to be put at the head of the chain, where it reads the frame as the lights left it rather
   than after the bloom has smeared it.

The address bar drives it, because the numbers want turning while a picture is looked at:
	?ao=1      put the pass in at all (off until asked, see PARKED above); the number is how dark
	?aor       how far a surface reaches to find what shadows it, in metres
	?aos       how many directions are tried at each pixel, times four
	?aot       how far past a surface a sample has to land to count as real geometry, in metres
	?aofar     how soon distance stops being occluded, in metres
	?aoflip    whether the depth runs up or down the frame (1 or -1)
	?aodisplay 1 for the occlusion alone as a grey picture, 2 for the depth of the frame,
	           3 for the face of every surface, 4 for the raw depth stretched
The picture of a frame with `?aodisplay=1` is the honest way to see what it catches.
*/

// The library is a global here: `index.html` loads it with a script tag and every module of the Villa
// reads `BABYLON` off the window, so this one does the same rather than importing anything.

const NAME = "villaOcclusion";
const DEPTH_SAMPLER = "villaDepthMap";

// What a straight line of sight through the frame costs, per pixel, for a frame of this size.
function fragmentSource(numbers) {
	const n = (v) => {
		const text = Number(v).toFixed(9).replace(/0+$/, "").replace(/\.$/, ".0");
		return text.includes(".") ? text : text + ".0";
	};
	const int = (v) => String(Math.round(Number(v)));
	const texelX = n(1 / numbers.width);
	const texelY = n(1 / numbers.height);
	const nearFar = n((2 * numbers.near * numbers.far) / (numbers.far + numbers.near));
	const nearPlusFar = n(numbers.far + numbers.near);
	const farMinusNear = n(numbers.far - numbers.near);

	const lines = [
	// The dialect is the library's own: `varying vec2 vUV` and `textureSampler`, the same words every
	// post-process shader in the vendored file is written in (its black-and-white pass reads
	// `varying vec2 vUV; uniform sampler2D textureSampler;`). A shader that says `in vec2 vUV` and
	// names its colour sampler `colorTexture` is not what this build compiles: the effect never becomes
	// ready and the constructor answers `createDrawContext` of undefined instead of a shader error.
	"varying vec2 vUV;",
	"uniform sampler2D textureSampler;",
	"uniform sampler2D " + DEPTH_SAMPLER + ";",
	"",
	"const float projX = " + n(numbers.projX) + ";",
	"const float projY = " + n(numbers.projY) + ";",
	"const float nearFar = " + nearFar + ";",
	"const float nearPlusFar = " + nearPlusFar + ";",
	"const float farMinusNear = " + farMinusNear + ";",
	"const vec2 texel = vec2(" + texelX + ", " + texelY + ");",
	"const float radius = " + n(numbers.radius) + ";",
	"const float strength = " + n(numbers.strength) + ";",
	"const float thickness = " + n(numbers.thickness) + ";",
	"const float fadeNear = " + n(numbers.fadeNear) + ";",
	"const float fadeFar = " + n(numbers.fadeFar) + ";",
	"const float flipY = " + n(numbers.flipY) + ";",
	"const int samples = " + int(numbers.samples) + ";",
	"const int display = " + int(numbers.display) + ";"
	];

	// Small helpers and the loop, written by hand at four steps at a time.
	lines.push("", "// How far away a pixel of the frame is, in metres.");
	lines.push("float depthInMetres(vec2 uv) {");
	lines.push("\tfloat d = texture2D(" + DEPTH_SAMPLER + ", uv).x;");
	lines.push("\treturn nearFar / (nearPlusFar - (2.0 * d - 1.0) * farMinusNear);");
	lines.push("}");
	lines.push("// Reading the raw depth, for the picture that shows it.");
	lines.push("float rawDepth(vec2 uv) {");
	lines.push("\treturn texture2D(" + DEPTH_SAMPLER + ", uv).x;");
	lines.push("}");
	lines.push("// The point of the frame a pixel stands for, in the camera's own measure.");
	lines.push("vec3 surfaceAt(vec2 uv) {");
	lines.push("\tfloat z = depthInMetres(uv);");
	lines.push("\treturn vec3((uv.x * 2.0 - 1.0) * projX * z, (uv.y * 2.0 - 1.0) * projY * z * flipY, z);");
	lines.push("}");
	lines.push("// Which way the surface faces, out of how the distance changes over a few pixels.");
	lines.push("// Not over one pixel: measured with ?aodisplay=3, on a flat wall two neighbouring texels");
	lines.push("// say exactly the same thing about distance, so the difference is nothing and the face is");
	lines.push("// undefined. Three pixels each way is enough to move.");
	lines.push("vec3 faceOf(vec3 p, vec2 uv) {");
	lines.push("\tvec3 across = surfaceAt(uv + vec2(texel.x * 3.0, 0.0)) - surfaceAt(uv - vec2(texel.x * 3.0, 0.0));");
	lines.push("\tvec3 up = surfaceAt(uv + vec2(0.0, texel.y * 3.0)) - surfaceAt(uv - vec2(0.0, texel.y * 3.0));");
	lines.push("\tvec3 crossed = cross(up, across);");
	lines.push("\tfloat size = abs(crossed.x) + abs(crossed.y) + abs(crossed.z);");
	lines.push("\tif (size < 1e-9) return vec3(0.0, 0.0, -1.0);");
	lines.push("\tvec3 f = normalize(crossed);");
	lines.push("\treturn f.z > 0.0 ? -f : f;");
	lines.push("}");
	lines.push("// Where a point of the camera's space lands in the frame.");
	lines.push("vec3 screenOf(vec3 p) {");
	lines.push("\tfloat z = max(p.z, 1e-4);");
	lines.push("\treturn vec3(0.5 + p.x / (2.0 * projX * z), 0.5 - p.y / (2.0 * projY * z * flipY), z);");
	lines.push("}");
	// The four fans, unrolled. One is always straight up the face of the surface, so the fan reads the
	// crease rather than the flat of it; the other three lean off it, and none lies so flat as to be all
	// surface and no geometry.
	lines.push("// How many of the directions about a surface are blocked.");
	lines.push("float shadowAt(vec3 p, vec3 face, vec2 uv, float reach, float here) {");
	lines.push("\tfloat lean = 0.0;");
	lines.push("\tfloat blocked = 0.0;");
	for (let step = 0; step < 12; step += 4) {
		const stride = "radius * (0.2 + 0.8 * float(i) / 5.0)";
		lines.push(
			`for (int i = ${step}; i < ${step + 4}; i++) {
		lean = float(i) * 0.3333333;
		vec3 dir = normalize(face + vec3(cos(lean) * 0.85, sin(lean) * 0.85, 0.25 + float(i % 3) * 0.12));
		vec3 q = p + dir * ${stride} + face * thickness;
		vec3 s = screenOf(q);
		if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) continue;
		float there = depthInMetres(s.xy);
		if (there >= 0.9999 || there <= 0.0) continue;
		float gap = s.z - there;
		if (gap < thickness) continue;
		if (gap > radius * 2.2 + 0.05) continue;
		blocked += 1.0;
	}`
		);
	}
	lines.push("\treturn blocked / float(samples);");
	lines.push("}");

	lines.push("void main(void) {");
	lines.push("\tvec4 colour = texture2D(textureSampler, vUV);");
	lines.push("\tfloat here = depthInMetres(vUV);");
	lines.push("\tif (here >= 0.9999) {");
	lines.push("\t\tgl_FragColor = colour;");
	lines.push("\t\treturn;");
	lines.push("\t}");
	lines.push("\tif (display == 2) {");
	lines.push("\t\tfloat shown = clamp(1.0 - here / 60.0, 0.0, 1.0);");
	lines.push("\t\tgl_FragColor = vec4(vec3(shown), 1.0);");
	lines.push("\t\treturn;");
	lines.push("\t}");
	lines.push("\tif (display == 3) {");
	lines.push("\t\tvec3 face = faceOf(surfaceAt(vUV), vUV) * 0.5 + 0.5;");
	lines.push("\t\tgl_FragColor = vec4(face, 1.0);");
	lines.push("\t\treturn;");
	lines.push("\t}");
	lines.push("\tif (display == 4) {");
	lines.push("\t\tgl_FragColor = vec4(vec3(fract((1.0 - rawDepth(vUV)) * 500.0)), 1.0);");
	lines.push("\t\treturn;");
	lines.push("\t}");
	lines.push("\tfloat fade = clamp((fadeFar - here) / max(fadeFar - fadeNear, 0.001), 0.0, 1.0);");
	lines.push("\tfloat shade = 0.0;");
	lines.push("\tif (fade > 0.0) {");
	lines.push("\t\tvec3 p = surfaceAt(vUV);");
	lines.push("\t\tshade = shadowAt(p, faceOf(p, vUV), vUV, radius * fade, here);");
	lines.push("\t}");
	lines.push("\tif (display == 1) {");
	lines.push("\t\tgl_FragColor = vec4(vec3(1.0 - shade), 1.0);");
	lines.push("\t\treturn;");
	lines.push("\t}");
	lines.push("\tgl_FragColor = vec4(colour.rgb * (1.0 - strength * shade * fade), colour.a);");
	lines.push("}");
	return lines.join("\n");
}

export function installOcclusion(scene, camera, settings = {}) {
	const s = {
		enabled: true,
		strength: 0.8,
		radius: 0.55,
		samples: 6,
		thickness: 0.05,
		fadeNear: 16,
		fadeFar: 45,
		flipY: -1,
		display: 0,
		...settings,
	};
	if (!s.enabled) return { ok: true, enabled: false, chain: () => [], dispose() {} };

	const engine = scene.getEngine();
	// The depth map is borrowed on the first frame the pass runs, not here at boot. Two things were
	// measured on the way to this line: a renderer built before the camera has ever drawn a frame
	// hands back a map that never fills, and the library's own default for the map is a half float,
	// which at the depth everything between 4 m and 40 m sits at (about 0.99, once the far plane is the
	// 1 200 m the sky dome needs) moves a whole step per seven centimetres of ground. Either fault on
	// its own left every flat face in the garden painting the fallback colour under ?aodisplay=3. The
	// third word is the library's `useFloatTextures`, which its own capability check reads before it
	// picks a texture type.
	let depthMap = null;
	const takeDepthMap = () => scene.enableDepthRenderer(camera, false, true).getDepthMap();

	// The projector's two numbers: how much a metre across, and a metre up, is worth at one metre out.
	// The walking camera has no oblique frustum, so these two are the whole of it (see `screenOf`).
	const projection = camera.getProjectionMatrix().m;

	// The pass is built once per size of the frame, because that is when its numbers change: the pixel
	// it measures with, and the projector's aspect, are both in the text.
	let pass = null;
	function build() {
		const width = engine.getRenderWidth();
		const height = engine.getRenderHeight();
		BABYLON.Effect.ShadersStore.villaOcclusionFragmentShader = fragmentSource({
			width,
			height,
			near: camera.minZ,
			far: camera.maxZ,
			projX: projection[0],
			projY: projection[5],
			radius: s.radius,
			strength: s.strength,
			thickness: s.thickness,
			fadeNear: s.fadeNear,
			fadeFar: s.fadeFar,
			flipY: s.flipY,
			samples: s.samples,
			display: s.display,
		});
		try {
			// How this build wants a post-process spelled, read out of its own constructor: when the third
			// word is not an array it is taken as the whole set of settings — uniforms, samplers, camera,
			// engine, sampling mode, reusable — and the picture then follows. Spelled the older way (camera
			// third) the library reads the camera as the list of uniforms and answers `getScene is not a
			// function`; with the settings in the fifth place it answers `createDrawContext` of undefined,
			// because by then it has no camera and no engine to ask one from.
			const fresh = new BABYLON.PostProcess(NAME, "villaOcclusion", {
				uniforms: [],
				samplers: [DEPTH_SAMPLER],
				camera,
				engine,
				// The point must be drawn where it is, unfiltered.
				samplingMode: BABYLON.Texture.NEAREST_SAMPLINGMODE,
				// Without this the library refuses to take the pass back off the camera, and it has to
				// come off to be put at the head of the chain: occlusion belongs before the blurs.
				reusable: true,
				// The depth map is taken on the first frame the pass runs — see `takeDepthMap`.
				onApply: (effect) => {
					if (!depthMap) depthMap = takeDepthMap();
					effect.setTexture(DEPTH_SAMPLER, depthMap);
				},
			});
			// Set the pass at the head of the chain, so the sky and the tone mapping neither of them
			// smears the creases it is reading, and it reads the frame as the lights left it.
			camera.detachPostProcess(fresh);
			camera.attachPostProcess(fresh, 0);
			return fresh;
		} catch (error) {
			console.warn("[ao] the pass would not build:", error?.message || error);
			return null;
		}
	}
	pass = build();
	if (!pass) return { ok: false, why: "the pass would not build", enabled: true, chain: () => [], dispose() {} };

	const size = { width: engine.getRenderWidth(), height: engine.getRenderHeight() };
	const onSize = engine.onResizeObservable.add(() => {
		if (engine.getRenderWidth() === size.width && engine.getRenderHeight() === size.height) return;
		size.width = engine.getRenderWidth();
		size.height = engine.getRenderHeight();
		const rebuilt = build();
		if (rebuilt) pass = rebuilt;
	});

	return {
		ok: true,
		enabled: true,
		chain: () => (camera.postProcesses || []).map((entry) => entry.name),
		dispose() {
			engine.onResizeObservable.remove(onSize);
			try {
				camera.detachPostProcess(pass);
			} catch (error) {
				/* already gone */
			}
			pass?.dispose();
		},
	};
}
