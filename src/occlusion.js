/* Ambient occlusion: darkening in the creases, out of the depth of the frame.

ON by default at `?ao=0.75`; `?ao=0` takes it out. It costs a second pass over every mesh in the garden,
and the master's card is the only one that has that to spare. Everything here was measured in the browser
and not guessed — which matters, because the pass was first written in an earlier session, judged on
numbers alone, and nearly every one of those numbers was wrong. The pictures are in `pictures/`; the
`?aodisplay=` words below are how they were taken.

- The SSAO2 in `vendor/babylon/babylon.js` is a name with no shader behind it: the class is there, its
  shader internals (`sampleRadius`, `minZExponent` and the rest) are not, and bolting it on blackens the
  sky and darkens the frame for no reason. This file is the hand-written substitute.
- An earlier hand wrote that the library's own depth renderer never loads its shader. It does. Two traps
  in the probe made it look dead: `depthRenderer.isReady()` wants a subMesh, and called without one the
  library answers `Cannot read properties of undefined (reading 'getMesh')`; and `_shadersLoaded` is set
  at the end of an `await`, so it reads false on the frame you ask on and true a tick later. Give it a
  few frames and the map is drawn. `tools/depthmap.js` reads the map back off the card, prints the
  distances block by block, and photographs it — that is how it was settled that the map holds the metre
  itself, positive in front of the eye, with zero where nothing was drawn (the sky), one float channel
  per pixel. `depthInMetres` is a plain read of it and not a decode: no near or far anywhere in it.
- The depth renderer is asked for in one call and the spelling matters more than its name suggests:
  `scene.enableDepthRenderer(camera, false, true, false, true)`. Asked without the last word the map
  comes back packed into four bytes of a much shallower range, which at the 0.06 to 1 200 m frustum this
  camera needs — a frustum the sky dome forces on it — is a step of decimetres.
- Seven things about a custom post-process in this build cost a lot of finding. They are all in this file
  because a later hand will otherwise pay for them again.
  1. How the constructor is spelled. This build reads
     `new PostProcess(name, fragment shader key, settings, index, on-apply, ...)` and when the third word
     is not an array it is taken as the whole set of settings — `uniforms`, `samplers`, `camera`,
     `engine`, `samplingMode`, `reusable`. Spelled the older way, with the camera third, the library reads
     the camera as the list of uniforms and answers `getScene is not a function`; with the settings in the
     fifth place it finds no camera and no engine, and answers `createDrawContext` of undefined instead
     of a shader error.
  2. The dialect of the shader text is the library's own old one — `varying vec2 vUV;` and a colour
     sampler called `textureSampler`, the same words its black-and-white pass is written in. A shader
     that says `in vec2 vUV` and names its colour sampler `colorTexture` never becomes ready, and the
     constructor fails with `createDrawContext` of undefined rather than with the driver's shader error.
     The vertex shader is the library's: hand it nothing of your own, or ANGLE answers that `out` is
     reserved, because the preamble already declares the pair.
  3. Uniforms set from the apply step were found never to arrive - the pass read zeros for every one of them
     while the same shader painted correctly the moment the same numbers were written into its text. So the
     numbers are compiled in, and the pass is rebuilt when the frame changes size. The depth texture is still
     bound every frame, which is the one binding that does come through. Take the uniform finding with a
     hand's width of salt: it was measured before trap 4 was known, and so while the apply step was not
     running at all - which is one good reason why every uniform would read zero. Re-run it once the observable
     is wired: if uniforms do come through, the baked numbers and the rebuild-on-resize can both go, and the
     dials can be turned without a reload.
  4. `onApply:` in the settings object is read by nothing. The settings are picked over field by field
     and that field is not among them; the only `onApply` setter in the library belongs to the effect
     wrapper underneath. A pass built that way runs every frame, reports itself ready, and samples
     whatever texture happens to be on the unit — blotches that look almost like shadows, and a live
     check that says everything is fine. Bind through `onApplyObservable.add(...)`, and prove the binding
     with `window.__villa.occlusion.frames`, which counts the frames the map was asked for.
  5. The sheet a post-process draws into is 8-bit unless `textureType` says otherwise, and at the head of
     the colour chain that is a fault and not a saving: the frame there is what the lights left, values
     over 1.0 in the sun and fine steps in the shade, and squeezing it through 8 bits before the bloom
     and the tone curve have seen it shifts the colour of the whole picture and crushes the dark end.
     On the back of the house at half past five that was rgb 39,40,16 becoming rgb 30,24,19 — no crease
     at all, just the tone curve starved. So: float, like the rest of the chain. `?aohdr=0` for the bit.
  6. Moving the pass about the chain has to be done with `splice`, not with `detachPostProcess`. The
     detach leaves a hole — a null slot in `camera._postProcesses` — and the chain stops there: the scene
     never reaches the screen and the frame comes back flat and near-black with the HUD drawn over it.
     `place()` below splices the pass out and back in, and a rebuilt pass is taken out of the list before it is
     disposed, for the same reason. Most of the flat frames this chase met turned out to be the screenshot tool
     itself and not the Villa at all - see NOTES 92nd session, point 7, and `tools/photo.js`, which is what takes
     the record pictures now.
  7. Where it is spliced to matters, and the middle is the place. `?aohead` picks: **0 (shipped) puts it
     just ahead of the tone curve**, 1 at the very head, 2 at the very tail. The very head was where it was
     written to sit — the creases multiply the frame as the lights left it, before the bloom smears them —
     and it works, with one catch worth knowing: the first pass in the chain lends its own render target to
     the scene, so at the head this file's `textureType` decides what the garden is drawn into. At the very
     tail the pass reads the finished picture and the pipeline loses the target it meant to present, which
     comes back flat. Ahead of the tone curve the creases are the same, the scene keeps the sheet the
     pipeline built for it, and nothing is borrowed. Measured at half past five on the back of the house,
     1280 x 720: head rgb 36,38,14, before the tone curve rgb 36,38,14, tail flat.
- What the shader does was wrong twice over, and neither fault showed in any number, only in pictures.
  The first fan of test points was laid out in the frame's axes and not in the surface's own, so half of
  them ran along the floor or wall the pixel stood on, came out behind it, and were counted as blocking
  it: a flat sunlit paving came back at shade 1.6, which is a black frame and not a shadow. See `sideTo`
  and `fan`. The second was that a test point which had gone through something was called a hit from far
  too far behind it, so a leaf two metres off a wall painted a soft leaf-shaped blotch on the wall — a
  shadow, and the sun already draws shadows; a crease is a crease. Hence `bite`, and a reach of half a
  metre brought down to a third.
- Measured with all of that in place, noon on the front of the house, 640 x 360: the frame's mean
  brightness does not move (104 either way) while the colonnade's interior and the ceiling under the eaves
  go plainly darker, which is the whole of the point — creases you can see in a picture whose overall
  brightness you cannot miss. That is `pictures/tmp/noao.png` against `pictures/tmp/h2.png`.

The address bar drives it, because the numbers want turning while a picture is looked at:
	?ao=0.75   put the pass in at all (it is in by default); the number is how dark the creases go
	?aor=0.33  how far a surface reaches to find what shadows it, in metres
	?aos=16    how many directions are tried at each pixel
	?aot       how far in front of a surface a sample may be and still be missed, in metres
	?aogap=0.35 how far past a surface a sample may land and still be a hit, times the reach
	aonear=4 ?aofar=22   the distance band the effect is let work in, in metres: nearer than
	           `aonear` it is at full weight, beyond `aofar` it is gone, because a crease that
	           is smaller than a pixel is only dirt
	?aohead    where in the colour chain: 0 (shipped) just ahead of the tone curve, 1 the very head,
	           2 the very tail, which comes back flat — see point 7 above
	?aohdr=0   hand the pass an 8-bit sheet to draw on instead of a float one (see above)
	?aoflip    which way the frame's own up runs in the maths (1 or -1)
	?aomap     which way the depth map's rows run against the frame (1 or -1)
	?aodisplay 1 for the occlusion alone as a grey picture, 2 for the depth of the frame,
	           3 for the face of every surface, 4 for a one-metre ruler of the distance,
	           5 for the pass's own vUV (red across, green up)
Those four pictures are the honest way to see what the pass catches, and `tools/depthmap.js` reads the
map itself.
*/

// The library is a global here: `index.html` loads it with a script tag and every module of the Villa
// reads `BABYLON` off the window, so this one does the same rather than importing anything.

const NAME = "villaOcclusion";
const APPLY_NAME = "villaOcclusionApply";
const DEPTH_SAMPLER = "villaDepthMap";
const FRAME_SAMPLER = "villaFrame";

// What a straight line of sight through the frame costs, per pixel, for a frame of this size.
function fragmentSource(numbers) {
	const n = (v) => {
		const text = Number(v).toFixed(9).replace(/0+$/, "").replace(/\.$/, ".0");
		return text.includes(".") ? text : text + ".0";
	};
	const int = (v) => String(Math.round(Number(v)));
	const texelX = n(1 / numbers.width);
	const texelY = n(1 / numbers.height);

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
	"const vec2 texel = vec2(" + texelX + ", " + texelY + ");",
	"const float radius = " + n(numbers.radius) + ";",
	"const float strength = " + n(numbers.strength) + ";",
	"const float thickness = " + n(numbers.thickness) + ";",
	"const float bite = " + n(numbers.bite) + ";",
	"const float fadeNear = " + n(numbers.fadeNear) + ";",
	"const float fadeFar = " + n(numbers.fadeFar) + ";",
	"const float flipY = " + n(numbers.flipY) + ";",
	"const float mapFlip = " + n(numbers.mapFlip) + ";",
	"const int samples = " + int(numbers.samples) + ";",
	"const int display = " + int(numbers.display) + ";",
	"const bool multiply = " + (numbers.multiply ? "true" : "false") + ";"
	];

	// Small helpers and the loop, written by hand at four steps at a time.
	lines.push(
		"",
		"// The map and the frame do not have to run the same way up: a render target is drawn with the",
		"// projection turned over, so this turns the row around when it has to be. mapFlip is 1 when",
		"// the map's first row is the bottom of the frame, like the frame's own, and -1 when not.",
	);
	lines.push("vec2 mapRow(vec2 uv) {");
	lines.push("\treturn vec2(uv.x, uv.y * (0.5 + 0.5 * mapFlip) + (0.5 - 0.5 * mapFlip));");
	lines.push("}");
	lines.push("", "// How far away a pixel of the frame is, in metres.");
	lines.push("// The map is camera-space Z: the library writes the metre itself, positive in front");
	lines.push("// of the eye, and zero where it drew nothing, which is the sky. A plain read and not a");
	lines.push("// decode, with no near and far anywhere in it - see the head of this file.");
	lines.push("float depthInMetres(vec2 uv) {");
	lines.push("\treturn texture2D(" + DEPTH_SAMPLER + ", mapRow(uv)).x;");
	lines.push("}");
	lines.push("// Reading the raw depth, for the picture that shows it.");
	lines.push("float rawDepth(vec2 uv) {");
	lines.push("\treturn depthInMetres(uv);");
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
	lines.push("\treturn vec3(0.5 + p.x / (2.0 * projX * z), 0.5 + p.y / (2.0 * projY * z * flipY), z);");
	lines.push("}");
	// The fan of sight lines about a surface.
	//
	// The directions are laid out in the face's own plane and not in the frame's. They were: the old
	// fan spread cos and sin over the frame's x and y, so for a floor, whose face points near enough
	// up, half the directions went THROUGH the floor, came out behind it, and were counted as
	// occlusion. That is why a flat sunlit paving came out of the pass at shade 1.6, which is a black
	// frame and not a shadow. Here every direction has a positive dot with the face it stands on.
	lines.push("// Two axes at right angles to a face, for laying the fan out in its plane.");
	lines.push("void sideTo(vec3 face, out vec3 side, out vec3 bend) {");
	lines.push("\tvec3 up = abs(face.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);");
	lines.push("\tside = normalize(cross(up, face));");
	lines.push("\tbend = cross(face, side);");
	lines.push("}");
	// One number per pixel, to turn the fan. Twelve samples land on a twelve-spoke star, and if every
	// pixel's star points the same way, the star is drawn across the whole frame in bands of one
	// twelfth. Measured on the front view: the lattice was the first thing in the picture.
	lines.push("// A turn, in radians, that differs from pixel to pixel.");
	lines.push("float turnAt(vec2 uv) {");
	lines.push("\tvec2 cell = floor(uv * vec2(" + n(numbers.width) + ", " + n(numbers.height) + "));");
	lines.push("\treturn fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;");
	lines.push("}");
	lines.push("// How many of the directions about a surface are blocked.");
	lines.push("float shadowAt(vec3 p, vec3 face, vec2 uv, float reach) {");
	lines.push("\tvec3 side; vec3 bend;");
	lines.push("\tsideTo(face, side, bend);");
	lines.push("\tfloat turn = turnAt(uv);");
	lines.push("\tfloat blocked = 0.0;");
	lines.push("\tfor (int i = 0; i < samples; i++) {");
	// The golden angle from one spoke to the next, so the spokes do not fall into rows, and a radius
	// that grows by the square root, so the samples cover the disc of the reach and not just its rim.
	lines.push("\t\tfloat part = (float(i) + 0.5) / float(samples);");
	lines.push("\t\tfloat angle = turn + float(i) * 2.3999632;");
	lines.push("\t\tfloat swing = sqrt(part);");
	lines.push("\t\tvec3 dir = normalize(face * 0.75 + (side * cos(angle) + bend * sin(angle)) * swing);");
	lines.push("\t\tvec3 q = p + dir * (reach * (0.3 + 0.7 * part)) + face * thickness;");
	lines.push("\t\tvec3 s = screenOf(q);");
	lines.push("\t\tif (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) continue;");
	lines.push("\t\tfloat there = depthInMetres(s.xy);");
	lines.push("\t\tif (there <= 0.0) continue;");
	lines.push("\t\tfloat gap = s.z - there;");
	lines.push("\t\tif (gap < thickness) continue;");
	lines.push("\t\t// A sample that has gone through something only counts as a hit if it came out the");
	lines.push("\t\t// far side by a little: bite is how far past a surface that may be, as a part of the");
	lines.push("\t\t// reach. Twice the reach, which is what this was, let a leaf two metres off a wall");
	lines.push("\t\t// paint a soft leaf-shaped blotch on it - a shadow, and not a crease.");
	lines.push("\t\tif (gap > reach * bite + 0.02) continue;");
	lines.push("\t\tblocked += 1.0;");
	lines.push("\t}");
	lines.push("\treturn blocked / float(samples);");
	lines.push("}");

	lines.push("void main(void) {");
	lines.push("\tvec4 colour = texture2D(textureSampler, vUV);");
	lines.push("\tfloat here = depthInMetres(vUV);");
	lines.push("\tif (here <= 0.0) {");
	lines.push("\t\tgl_FragColor = multiply ? colour : vec4(0.0, 0.0, 0.0, 1.0);");
	lines.push("\t\treturn;");
	lines.push("\t}");
	lines.push("\tif (display == 5) {");
	// Where the pass thinks it is looking: red runs left to right, green bottom to top. This is how the
	// two flips below were settled - a picture of vUV cannot be argued with.
	lines.push("\t\tgl_FragColor = vec4(vUV, 0.0, 1.0);");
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
	// A ruler of one-metre bands laid over the frame: each band is a metre of distance, so this picture
	// is the proof that the map holds metres and not a fraction stretched to the sky dome.
	lines.push("\t\tgl_FragColor = vec4(vec3(fract(rawDepth(vUV))), 1.0);");
	lines.push("\t\treturn;");
	lines.push("\t}");
	lines.push("\tfloat fade = clamp((fadeFar - here) / max(fadeFar - fadeNear, 0.001), 0.0, 1.0);");
	lines.push("\tfloat shade = 0.0;");
	lines.push("\tif (fade > 0.0) {");
	lines.push("\t\tvec3 p = surfaceAt(vUV);");
	lines.push("\t\tshade = shadowAt(p, faceOf(p, vUV), vUV, radius * fade);");
	lines.push("\t}");
	lines.push("\tfloat wear = strength * shade * fade;");
	lines.push("\tif (display == 1) {");
	// The crease alone, as a grey picture: `1 - shade`, which is what the tools photograph with
	// `?aodisplay=1`. It is written at the sheet's own size and is not multiplied into a frame here —
	lines.push("\t\tgl_FragColor = vec4(vec3(1.0 - shade), 1.0);");
	lines.push("\t\treturn;");
	lines.push("\t}");
	// WHAT THIS PASS WRITES, in the two halves of its life. `multiply` is on when the crease is computed
	// over the whole frame in one go (the tools' pictures, and `?aohalf=0`): the frame is multiplied here
	// and the pass is the whole chain. It is off in the shipped pair, where this pass draws the crease
	// ALONE into a sheet half the width and half the height of the frame, and `villaOcclusionApply` lays
	// that sheet over the frame at full size. The colour it reads is unused in that half, and the red
	// channel is the darkness to take off a pixel there: the apply pass multiplies by `1 - red`.
	lines.push("\tif (multiply) {");
	lines.push("\t\tgl_FragColor = vec4(colour.rgb * (1.0 - wear), colour.a);");
	lines.push("\t} else {");
	lines.push("\t\tgl_FragColor = vec4(wear, wear, wear, 1.0);");
	lines.push("\t}");
	lines.push("}");
	return lines.join("\n");
}

/** The full-resolution pass that lays the half-size crease sheet over the frame. */
function applySource() {
	return [
		"varying vec2 vUV;",
		// `textureSampler` is this pass's own input: the crease sheet, at half the frame's size, which is why
		// the read below is bilinear and the darkening arrives smooth. The frame itself comes in on the other
		// sampler, bound from the pass before the crease — see the note in `build`.
		"uniform sampler2D textureSampler;",
		"uniform sampler2D " + FRAME_SAMPLER + ";",
		"void main(void) {",
		"\tfloat wear = texture2D(textureSampler, vUV).r;",
		"\tvec4 colour = texture2D(" + FRAME_SAMPLER + ", vUV);",
		"\tgl_FragColor = vec4(colour.rgb * (1.0 - wear), colour.a);",
		"}",
	].join("\n");
}

export function installOcclusion(scene, camera, settings = {}) {
	const s = {
		enabled: true,
		strength: 0.75,
		radius: 0.33,
		samples: 16,
		thickness: 0.05,
		bite: 0.35,
		fadeNear: 4,
		fadeFar: 22,
		flipY: 1,
		mapFlip: 1,
		hdr: true,
		head: true,
		display: 0,
		// Half resolution, and it is a share of the FRAME and not of the pass's own sheet: `size: 0.5` asks
		// the library for a target half the width and half the height, which is a quarter of the pixels the
		// shader used to march sixteen rays through. A crease is a soft thing by construction — a fan of
		// samples over a third of a metre, faded in over eighteen metres — and it is drawn back over the
		// frame with a bilinear read, so the eye is given a crease, not the grid it was computed on.
		// `?aohalf=0` puts the full sheet back for the comparison.
		half: true,
		...settings,
	};
	if (!s.enabled) return { ok: true, enabled: false, chain: () => [], dispose() {} };

	const engine = scene.getEngine();
	// The depth map is borrowed on the first frame the pass runs, not here at boot, because a renderer
	// taken before the camera has ever drawn a frame hands back a map that never fills. The third word
	// is the library's `storeDepthStencil` and the fifth its `storeCameraSpaceZ`: with the fifth said,
	// the map holds the metre itself, positive in front of the eye, zero where nothing was drawn.
	//
	// It is asked for again every frame, not once. The map at rest is not the map at boot — the frame
	// finds its size over the first frames and the render target underneath is laid out again — and a
	// texture kept from the first of those is a texture that has been thrown away. Sampling one of those
	// is what produced a flat, near-black frame in whichever cameras booted slowly enough to catch it:
	// five of the thirty-five standing cameras, and never quite the same five twice. Ask the live page:
	// `window.__villa.occlusion.swaps` counts how many times the map was found to have changed.
	const sheet = { map: null, texture: null, ready: false, frames: 0, swaps: 0, cut: 0 };
	const depthRenderer = () => scene.enableDepthRenderer(camera, false, true, false, true);

	// WHAT THE DEPTH PASS IS ASKED TO DRAW, and it is not the whole garden any more.
	//
	// A crease is only painted within `fadeFar` metres of the eye — 22 of them, the range the pass was
	// measured at — so a palm a hundred metres off, the belt beyond it, the far ridge, the sky dome and the
	// whole museum under the lawn were being re-drawn into a full-resolution depth map every frame for
	// nothing. The list is therefore cut to what stands within the band (a box that touches it counts, which
	// is what keeps the 130-metre lawn strips, whose middle is nowhere near the camera, in it).
	//
	// It is asked again when the camera has moved a metre and a half since the last answer, and it costs one
	// bounding-box distance per mesh: a fraction of the pass it saves. What the cut cannot do is change a
	// pixel: everything the shader shades is inside the band, and beyond it the effect is zero by its own
	// fade, so a mesh left out there would have been a texture read into a multiply by nought.
	const NEAR_BY = 4; // metres of slack past `fadeFar`, so a fade edge is never cut off a box
	const cutAt = { x: 0, z: 0, y: 0, done: false };
	function cutTheList(map) {
		const at = camera.position;
		const far = s.fadeFar + NEAR_BY;
		if (cutAt.done && Math.hypot(at.x - cutAt.x, at.y - cutAt.y, at.z - cutAt.z) < 1.5) return;
		cutAt.x = at.x;
		cutAt.y = at.y;
		cutAt.z = at.z;
		cutAt.done = true;
		const near = [];
		for (const mesh of scene.meshes) {
			if (!mesh.isEnabled() || !mesh.isVisible || !mesh.material || mesh.isLines) continue;
			const info = mesh.getBoundingInfo ? mesh.getBoundingInfo() : null;
			const box = info ? info.boundingBox : null;
			if (!box || !box.minimumWorld || !box.maximumWorld) continue;
			const mn = box.minimumWorld;
			const mx = box.maximumWorld;
			const dx = Math.max(mn.x - at.x, 0, at.x - mx.x);
			const dy = Math.max(mn.y - at.y, 0, at.y - mx.y);
			const dz = Math.max(mn.z - at.z, 0, at.z - mx.z);
			if (Math.hypot(dx, dy, dz) <= far) near.push(mesh);
		}
		map.renderList = near;
		// A custom depth list bypasses Babylon’s normal camera culling. Recheck
		// its bounds every frame, including turns in place and moving animals.
		// Leave instanced groups intact because their source may be off camera.
		const visible = [];
		map.getCustomRenderList = (_, meshes, count) => {
			visible.length = 0;
			const planes = scene.frustumPlanes;
			for (let i = 0; i < count; i++) {
				const mesh = meshes[i];
				if (!mesh.isEnabled() || !mesh.isVisible) continue;
				if (mesh.alwaysSelectAsActiveMesh || mesh.hasInstances || mesh.hasThinInstances || mesh.isInFrustum(planes)) {
					visible.push(mesh);
				}
			}
			return visible;
		};
		sheet.cut = near.length;
	}

	function takeDepthMap() {
		sheet.frames++;
		const map = depthRenderer().getDepthMap();
		if (!map || map === sheet.map) return sheet.ready;
		sheet.map = map;
		sheet.swaps++;
		sheet.ready = false;
		sheet.texture = null;
		cutTheList(map);
		if (!map.isReady?.()) return false;
		// In this build `getDepthMap()` hands back the render target itself, which is what the library
		// does with it everywhere else - and the readiness of the whole pass turns on it.
		sheet.texture = map;
		sheet.ready = true;
		return true;
	}
	const caps = engine.getCaps();
	const { Constants } = BABYLON;
	const hdrType = caps.textureHalfFloatRender && caps.textureHalfFloatLinearFiltering
		? Constants.TEXTURETYPE_HALF_FLOAT
		: Constants.TEXTURETYPE_UNSIGNED_BYTE;

	// The projector's two numbers: how much a metre across, and a metre up, is worth at one metre out.
	// The walking camera has no oblique frustum, so these two are the whole of it (see `screenOf`).
	// Read again for every build and not once at install, because the frame is still settling its size over
	// the first frames and a projector read too early is a projector that is quietly wrong. Wrong in a way
	// no number about the pass can show: `surfaceAt` and `screenOf` use the same two numbers, so they agree
	// with each other either way. But the surfaces it rebuilds are tilted, the fan tilts with them, and
	// every test point lands on the surface it started from - a whole frame of crease, flat and near-black
	// with the HUD still drawn over it. Five cameras in the standing set went flat this way, and never quite
	// the same five twice, because it turned on how long the load took.
	function projector() {
		const m = camera.getProjectionMatrix().m;
		return { x: m[0], y: m[5] };
	}

	// Take a pass out of the camera's list without leaving a hole in it.
	//
	// The library's own `detachPostProcess` writes `null` into the slot instead of closing it up, and a
	// hole in `camera._postProcesses` stops the chain: everything after it is skipped, the scene stops
	// reaching the screen, and the frame comes back one flat colour with the HUD drawn over it. Every
	// flat frame in this folder came from a hole — first from moving the pass to the head with
	// `detachPostProcess`, then from `dispose()` on a pass being replaced after a frame-size change.
	// Nothing else in the picture changes, which is why each of them took a session.
	function takeOut(entry) {
		if (!entry || !camera._postProcesses) return;
		const where = camera._postProcesses.indexOf(entry);
		if (where >= 0) camera._postProcesses.splice(where, 1);
	}

	// Close any hole the library left behind, whatever put it there.
	function closeTheGaps() {
		if (!camera._postProcesses) return;
		for (let i = camera._postProcesses.length - 1; i >= 0; i--) {
			if (!camera._postProcesses[i]) camera._postProcesses.splice(i, 1);
		}
	}

	// Where in the colour chain the passes sit — one pass, or the two that make the half-size crease. See
	// `place` above for what the index means and why the tail is refused.
	function placeAll() {
		if (!camera._postProcesses) return;
		for (const entry of passes) takeOut(entry);
		closeTheGaps();
		let at = camera._postProcesses.length;
		if (s.head === 1) {
			at = 0;
		} else if (s.head !== 2) {
			// Shade the surfaces before adding light in the air, including
			// when a resize builds a fresh set of occlusion passes.
			const next = camera._postProcesses.findIndex(entry => /gardenAir|image ?processing|tone/i.test(entry.name));
			if (next >= 0) at = next;
		}
		for (let i = 0; i < passes.length; i++) camera.attachPostProcess(passes[i], at + i);
	}

	// The passes are built once per size of the frame, because that is when their numbers change: the pixel
	// they measure with, and the projector's aspect, are both in the shader text.
	let passes = [];
	// The crease is computed at half the frame's width and height when it is asked for, and then laid over
	// the frame by a second, full-size pass. See `applySource` and the note in `build` for why it is two
	// passes and not one: a single half-size pass hands the rest of the colour chain a half-size frame, and
	// the whole picture comes back soft — measured, a crop of the sala's beams at three times size lost the
	// grain of the teak as well as the edge of the crease, which is a resolution change and not an
	// optimisation. The pair keeps the frame at its own size and only the crease is coarse.
	function build() {
		const pair = s.half && s.display === 0;
		const scale = pair ? 0.5 : 1;
		const width = Math.max(1, Math.round(engine.getRenderWidth() * scale));
		const height = Math.max(1, Math.round(engine.getRenderHeight() * scale));
		const projection = projector();
		BABYLON.Effect.ShadersStore.villaOcclusionFragmentShader = fragmentSource({
			width,
			height,
			near: camera.minZ,
			far: camera.maxZ,
			projX: projection.x,
			projY: projection.y,
			radius: s.radius,
			strength: s.strength,
			thickness: s.thickness,
			bite: s.bite,
			fadeNear: s.fadeNear,
			fadeFar: s.fadeFar,
			flipY: s.flipY,
			mapFlip: s.mapFlip,
			head: s.head,
			samples: s.samples,
			display: s.display,
			multiply: !pair,
		});
		BABYLON.Effect.ShadersStore.villaOcclusionApplyFragmentShader = applySource();
		try {
			// How this build wants a post-process spelled, read out of its own constructor: when the third
			// word is not an array it is taken as the whole set of settings — uniforms, samplers, camera,
			// engine, sampling mode, reusable — and the picture then follows. Spelled the older way (camera
			// third) the library reads the camera as the list of uniforms and answers `getScene is not a
			// function`; with the settings in the fifth place it answers `createDrawContext` of undefined,
			// because by then it has no camera and no engine to ask one from.
			//
			// THE SHEET. Left unset the library makes it 8-bit, and at the head of the colour chain that is a
			// fault and not a saving: what the pass is handed is the frame as the lights left it — values over
			// 1.0 in the sun, fine steps in the shade — and squeezing that through 8 bits before the bloom and
			// the tone curve have seen it shifts the whole picture's colour and crushes the dark end. Measured
			// on the back of the house at half past five: on an 8-bit sheet the frame went from rgb 39,40,16 to
			// rgb 30,24,19, which is no crease shadow but the tone curve starved of the values it needs. So:
			// float, like the rest of the chain. `?aohdr=0` puts the 8-bit sheet back for the comparison.
			const sheetType = s.hdr ? hdrType : Constants.TEXTURETYPE_UNSIGNED_BYTE;
			const crease = new BABYLON.PostProcess(NAME, "villaOcclusion", {
				uniforms: [],
				samplers: [DEPTH_SAMPLER],
				camera,
				engine,
				// Half of the frame when the pair is on; the whole of it otherwise.
				size: scale,
				// At half resolution the sheet is read back up to the frame by the apply pass, and a nearest
				// read of a half-size crease is a staircase wherever the crease has an edge: bilinear is what
				// makes a smaller sheet a smaller sheet and not a coarser picture. At full resolution the two
				// are the same read and nearest is the honest one.
				samplingMode: pair ? BABYLON.Texture.BILINEAR_SAMPLINGMODE : BABYLON.Texture.NEAREST_SAMPLINGMODE,
				textureType: sheetType,
				// Without this the library refuses to take the pass back off the camera, and it has to
				// come off to be put at the head of the chain: occlusion belongs before the blurs.
				reusable: true,
			});
			// The depth map is bound through the observable, not through an `onApply` key in the settings
			// above. That key is read by nothing in this build — the settings are picked over field by
			// field (size, camera, samplingMode, engine, reusable, defines, textureType, textureFormat,
			// vertexUrl, indexParameters, shaderLanguage) and `onApply` is not among them, and the only
			// `onApply` setter in the library belongs to the effect wrapper underneath. A pass built that
			// way runs every frame, reports itself ready, and samples whatever texture happens to be
			// sitting on the unit — which is worse than not running: it throws whatever the bloom left
			// there at the crease shader, and the picture comes back with blotches that look almost like
			// shadows. Ask the live page: `window.__villa.occlusion.frames` counts the frames the map was
			// asked for, and it stayed at nought until this was moved.
			crease.onApplyObservable.add((effect) => {
				takeDepthMap();
				if (sheet.texture) effect.setTexture(DEPTH_SAMPLER, sheet.texture);
			});
			if (!pair) return [crease];
			// THE FRAME'S OWN COPY, AND WHY IT IS A PASS. A pass's `_textures` holds its INPUT, and that input is
			// the size of the pass's own `size` — so the crease pass, at half, has a half-size input, and handing
			// that to the apply pass gave back a frame that was soft everywhere: measured on a crop of the sala's
			// beams at four times size, the teak's grain was gone as well as the edge of the crease. So the frame
			// is copied once at its own size, ahead of the crease, and the apply pass reads that copy. It is one
			// full-screen blit, which is the cheapest pass in the chain, and it is how the library's own SSAO2
			// does the same job (`SSAOOriginalSceneColor`).
			const hold = new BABYLON.PassPostProcess("villaAoFrame", 1, camera, BABYLON.Texture.NEAREST_SAMPLINGMODE, engine, false, sheetType);
			const lay = new BABYLON.PostProcess(APPLY_NAME, "villaOcclusionApply", {
				uniforms: [],
				samplers: [FRAME_SAMPLER],
				camera,
				engine,
				// The frame's own size: this pass is what keeps the picture sharp while the crease is coarse.
				size: 1,
				samplingMode: BABYLON.Texture.NEAREST_SAMPLINGMODE,
				textureType: sheetType,
				reusable: true,
			});
			// THE FRAME, AND WHERE IT IS FOUND. A PostProcess has no public output texture to bind by hand, so
			// the frame is read the way the library's own SSAO2 combine pass reads the scene's colour: the
			// `setTextureFromPostProcess` below hands over the texture the holding pass is READING, which is the
			// frame as the bloom left it, at the frame's own size. (The crease pass's own input does not do: its
			// `_textures` holds its input at the crease's size, and reading it made the whole picture soft —
			// measured, not guessed. And reading a pass's output that way is impossible: its output is written
			// into the NEXT pass's input.)
			lay.onApplyObservable.add((effect) => effect.setTextureFromPostProcess(FRAME_SAMPLER, hold));
			return [hold, crease, lay];
		} catch (error) {
			console.warn("[ao] the pass would not build:", error?.message || error);
			return [];
		}
	}
	// The passes go in at boot, in the frame they are installed — not later, when the depth map happens to
	// be ready. That was tried, and it was worse: a post-process attached in the middle of a running
	// frame leaves the library's own bookkeeping about which pass is first holding the old answer, and
	// the scene stops reaching the chain at all — a flat, near-black picture with the HUD still drawn
	// over it, in whichever cameras booted slow enough to hit it. Installing at boot is safe, and the
	// empty map for the first frame or two is met in the shader, which hands the frame back untouched
	// when it reads nothing (`here <= 0.0`).
	passes = build();
	if (!passes.length) {
		return {
			ok: false,
			enabled: true,
			why: "the pass would not build",
			chain: () => (camera._postProcesses || []).filter(Boolean).map((entry) => `${entry.name}:${entry.isReady() ? "ready" : "NOT READY"}`),
			dispose() {},
		};
	}
	placeAll();

	const result = {
		ok: true,
		enabled: true,
		// For the console and for `tools/ask.js`. A crease pass that never went in looks exactly like a
		// Villa with no creases, which is the worst kind of fault to have to notice by eye.
		get ready() {
			return passes.length > 0 && passes.every((entry) => entry?.isReady?.());
		},
		// Whether the depth map has been drawn yet: for the first frames of a boot it has not, and the
		// pass is a no-op until it has.
		get mapReady() {
			return sheet.ready;
		},
		get frames() {
			return sheet.frames;
		},
		// How many meshes the depth pass was handed by the last cut, for `tools/ask.js`: a list that was
		// never cut (and so is the whole garden) and a list cut too hard look the same in a picture.
		get cut() {
			return sheet.cut;
		},
		get swaps() {
			return sheet.swaps;
		},
		// The projector the shader was built with, for tools/ask.js to hold against the camera's own.
		// A crease pass whose projector has gone stale draws creases half a metre adrift and says
		// nothing about itself.
		get projector() {
			return projector();
		},
		why: null,
		// This build keeps the list on `_postProcesses` and leaves holes where a slot is empty;
		// `camera.postProcesses` is not a name it answers to.
		chain: () => (camera._postProcesses || []).map((entry) => (entry ? `${entry.name}:${entry.isReady() ? "ready" : "NOT READY"}` : "HOLE")),
		dispose() {
			engine.onResizeObservable.remove(onSize);
			for (const entry of passes) takeOut(entry);
			for (const entry of passes) entry?.dispose();
			closeTheGaps();
			passes = [];
		},
	};

	// The numbers live in the shader text, so a new size of frame means a new pair. This is rare here —
	// the visitor's window does not often change while they walk — but the pixel the pass measures with
	// is baked in, and a stale one draws creases half a metre from where they belong.
	const size = { width: engine.getRenderWidth(), height: engine.getRenderHeight() };
	const onSize = engine.onResizeObservable.add(() => {
		if (engine.getRenderWidth() === size.width && engine.getRenderHeight() === size.height) return;
		size.width = engine.getRenderWidth();
		size.height = engine.getRenderHeight();
		const fresh = build();
		if (fresh.length) {
			const old = passes;
			passes = fresh;
			// Out of the list first: `dispose()` detaches by writing null into the slot, and a hole in the
			// list is a broken chain. See `takeOut`.
			for (const entry of old) takeOut(entry);
			for (const entry of old) entry?.dispose();
			closeTheGaps();
			placeAll();
		}
	});

	return result;
}
