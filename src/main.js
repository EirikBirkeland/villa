import { setFrameRate } from "./frame-rate.js";
import { tuneLighting } from "./lighting.js";
import { cullGarden } from "./cull.js";
import { makeRenderBatches } from "./batch.js";
import { tuneDraws } from "./draws.js";
import { loadSalaLight } from "./sala.js";
import { springSeal } from "./spring-seal.js";
import { guardianPlayer } from "./guardian-player.js";
// The Villa, assembled: engine, scene, sky, house, pool, garden, and the visitor's own two feet.
// Everything the browser loads is in this folder. Nothing is fetched from anywhere else.

import { materialStages, DRY_SHINE, DRY_LIFT, MOON_WASH, paintDry } from "./materials.js";
import { sunDirection, buildSky, buildLights, buildFog, buildGround, buildBoundary, buildDistance } from "./world.js";
import { buildClouds, GLOW_LOBE, BELT_LOBE, BELT_CROWN, SHADE_MIX } from "./clouds.js";
import { buildVilla } from "./villa.js";
import { buildPool } from "./pool.js";
import { buildPond } from "./pond.js";
import { buildStream } from "./stream.js";
import { buildGarden, SHRUB_CLIP } from "./garden.js";
import { buildProps } from "./props.js";
import { makeGround } from "./ground.js";
import { blocker } from "./mesh.js";
import { buildDuck } from "./duck.js";
import { buildFireflies } from "./fireflies.js";
import { buildDayCycle, skyAt, START_HOUR } from "./daylight.js";
import { buildSound, LEVEL } from "./sound.js";
import { buildCrickets } from "./crickets.js";
import { buildGeckos } from "./gecko.js";
import { buildDusk } from "./dusk.js";
import { buildRaven } from "./raven.js";
import { buildRavenFable } from "./raven-fable.js";
import { buildCreatures } from "./creatures.js";
import { inletBoundary } from "./carp-swim.js";
import { buildKoi } from "./koi.js";
import { buildShark } from "./shark.js";
import { buildWeapon } from "./weapon.js";
import { buildRocket } from "./rocket.js";
import { buildFlashlight } from "./flashlight.js";
import { buildMuseum, ARRIVAL } from "./museum.js";
import { installWaterAlpha } from "./water.js";
import { patchToneCurve } from "./tone.js";
import { lightInAir } from "./air.js";
import { tuneLeaves } from "./leaf-light.js";
import { buildLampAir } from "./lamp-air.js";
import { installOcclusion } from "./occlusion.js";
import { mergeStatic, refreshShadowCasters } from "./merge.js";
import { buildRain } from "./rain.js";
import { buildPlanting, POTS } from "./planting.js";
import { buildFruit } from "./fruit.js";
import { buildVisitor } from "./visitor.js";

const {
	Engine, Scene, FreeCamera, Vector3, Color3, Color4, DefaultRenderingPipeline,
	ImageProcessingConfiguration, RenderTargetTexture, HDRFiltering, Axis, Space, ColorCurves,
} = BABYLON;

// Where the sun is standing, in degrees clockwise from north (-z) and above the horizon.
// 160 puts it south-south-east, behind the visitor: the villa's front is raked from the right
// and the villa's shadow falls north, behind the house, instead of across the pool.
// 24 degrees: low enough for long shadows and a lit horizon, high enough that the sky keeps its
// colour on the side away from the sun. At 17 the anti-solar half of the dome went grey.
const SUN_AZIMUTH = 160;
const SUN_ELEVATION = 24;

// Where the visitor stands when they arrive, and where R puts them back. Chosen by counting
// what fills the frame: from here the pool holds a tenth of the picture, the villa's front
// stands above it, and there is still sky at the top. The height is only a starting guess: the
// ground under the point sets the visitor's feet as soon as the Villa is built.
const START_POSITION = new BABYLON.Vector3(2.4, 1.74, 10.5);
const START_LOOK = new BABYLON.Vector3(0.06, 3.2, 0);

const canvas = document.getElementById("view");
const oops = document.getElementById("oops");

function reportFailure(error) {
	if (!oops) return;
	oops.hidden = false;
	oops.textContent = `The Villa did not stand up: ${error && error.message ? error.message : error}`;
}

let engine;
let scene;
let camera;
let pool;
let duck = null;
let poolCube = null;

// Babylon renders all six faces in one call. During a walk, let its normal
// render pass handle the camera and framebuffer but draw one face per frame.
// Face 5 regenerates the mipmaps after the other five faces are ready.
class PoolReflection extends RenderTargetTexture {
	nextFace = 6;
	waitFrame = false;

	refreshFace() {
		if (this.nextFace === 6) return;
		// The sky refresh resets the shadow map. Use the intervening frames.
		if (this.waitFrame) {
			this.waitFrame = false;
			return;
		}
		this.render();
		this.nextFace++;
		this.waitFrame = true;
	}

	_renderToTarget(face, ...args) {
		if (this.nextFace === 6 || face === this.nextFace) super._renderToTarget(face, ...args);
	}
}

let creatures;
let shark = null;
let museum = null;
let rain = null;
// Two numbers a bite leaves behind: `knock` is the jolt up the camera and `sting` the red at the edges of
// the sight. Both are decayed in the render loop and both are the whole of what a bite does to the visitor,
// who cannot be hurt: there is no health in this Villa and no intention of any. `stingShown` remembers that
// the red has been painted at least once, so the frame after it drains is written back to its everyday colour.
let knock = 0;
let sting = 0;
let stingShown = false;
// True for the tools only: `?float=1` pins the camera where the address bar put it.
let pinned = false;
let time = 0;

window.villaReady = boot().catch(reportFailure);

async function boot() {
	const { advance, close } = window.villaLoading;
	await advance(11, "Lighting the sky");
	// Small switches, for looking at the Villa while it is being built. A visitor never sees them.
	//   ?noshadow=1  ?nofog=1  ?float=1   turn a thing off (the reflected sky is not a `no` switch: `?env=0`)
	//   ?lock=0                    drag to look instead of the sight taking the mouse (a lock is the default)
	//   ?fly=1                   start off the ground (the same key the visitor taps: space)
	//   ?view=x,y,z,yaw,pitch   stand the visitor somewhere particular
	//   ?roach=14             the cockroach in centimetres: 4.5 is the animal, 14 what it is shown at
	//   ?fov=0.45              a narrower or wider eye, in radians
	//   ?still=1               the butterflies and the cockroach hold still, so a moving thing can be
	//                          photographed: their clock is stopped, not the Villa's
	//   ?sky=0.12  ?sun=3  ?hemi=1  ?env=1.1  ?exposure=1.15   dial the light from the address bar; each one
	//   ?grain=1.1  ?grainmove=1  ?envpx=64   the film grain's strength and whether it moves, and how many pixels
	//     across the reflected sky is. Measured numbers for all three are in NOTES.md, session eighty-four.
	//                          of these that is written wins over the day's table (see `locks` below), or a
	//                          tool that weighs a lamp by switching it off would be weighing the table
	//   ?room=20                 the lamps inside the house, seen through the front glass
	//   ?hall=1.15               the lamps of the Museum, all together (see src/museum.js); 1 is what ships
	//   ?lantern=60              the lamp hanging in the sala (see src/villa.js); 0 puts it out
	//   ?back=2                  the two lanterns on the back wall, as a fraction of their flame; 0 puts them out
	//                            (they are the only light on that wall, and the dial its black is weighed with)
	//   ?slots=6                 how many lights one surface may be told about at once; 12 is what ships, 8 is the
	//                            budget before five lamps were found burning and lighting nothing, and 6 the one before
	//                            that (see `LIGHT_SLOTS` in src/materials.js — the night's lamps are the only ones that
	//                            ever fill it, and it is a shader switch, so the whole scene is rebuilt when the address
	//                            bar asks for another number; `tools/lampwear.js` is the guard)
	//   ?tonemap=aces  ?shoulder=-40   the tone curve, and a pull on the bright end
	//   ?tonemap=villa|khronos|lin ?knee= ?white= ?desat=   the Villa's own curve and its three numbers
	//   ?contrast=1  ?vignette=0   the last two nudges, which are in the way when a light is read off
	//   ?clip=1                   lay the shears out: the shrubs keep their domes (see src/garden.js)
	//   ?nofresnel=1                take the angle out of the water's alpha (see src/water.js)
	//   ?wet=1                      how wet the strip at the water's edge is; 0 takes the strips out (src/pool.js)
	//   ?wfp=4                      the one number of that angle
	//   ?wem=1.5                    how strong the water's own colour is, and ?nofilmangle=1 to stop
	//                               the angle taking it off where the surface mirrors
	//   ?wsky=0                     how loud the sky is in the water's mirror (see src/water.js)
	//   ?wrib=1.1                   how hard the water's chop bites (its ripple bump level)
	//   ?strib=                       the same dial for the watercourse, whose chop is coarser (src/materials.js,
	//                               "THE RIBS")
	//   ?foldcell=12                  how many metres across each fold of the still garden is (src/merge.js): a
	//                               folded mesh is culled whole, so a bigger cell is fewer draws and a blunter cull
	//   ?net=0.45                   how loud the net of light on the pool's four walls is; 0 takes it off
	//   ?hour=21                    where the day starts, on a 24 clock (see src/daylight.js)
	//   ?sunAzimuth=160 ?sunElevation=24  the sun's bearing and height in degrees, over what the hour table says;
	//                               160 and 24 are what the Villa is built with before the hour is asked (src/world.js)
	//   ?turb=2 ?rayl=4             the sky's own two numbers, which src/world.js puts on: how milky the air is,
	//                               and how much of the blue is scattering rather than the dome's lamp
	//   ?dryshine=0.22              the mirror a dry surface keeps, and ?drylift=1.8 the paint paid back for it
	//   ?moonwash=0.4               how far the garden's colours go towards the moonlight when the night is up
	//                               (see the head of src/materials.js; both fade out as the night comes up)
	//   ?ridgehaze=0                how much of the hour's haze the far ridge is lit by; 0 leaves the ridge lit
	//                               by the sky alone, which is how it stood before the air was counted (src/daylight.js)
	//   ?ridgeenv=1                 how much of the sky's cube the two far bands are given (src/materials.js puts
	//                               2.6 on each, because the sky is their only light); 0 leaves them the
	//                               hemisphere and their own lent haze, which is how a rung is weighed dry
	//   ?ridgeslope=0.5             how far the faces of those two bands are tipped about, as a fraction of what
	//                               they are built with (0.9 and 0.7 radians, `slopes` in src/world.js)
	//                               — a flank turned flat at the sky drinks the whole dome, and the sun in it
	//   ?fps=60|90|120|max          choose a frame limit. Leave this out for automatic selection.
	//   ?batch=0                    draw the original pieces for comparison
	//   ?museum=0                   leave the Museum out of the build (see src/museum.js); `B` is the key that
	//   ?down=1                       goes down into it and back, and this starts the visitor standing there
	//   ?daylen=360                 seconds of real time for a whole day; 0 pins the sun and the lamps, and
	//                               is what `?still=1` does — which is how a picture can be drawn twice and
	//                               mean the same thing
	//   ?duck=0                     take the toy duck out of the pool (see src/duck.js)
	//   ?duckx=-1.9 ?duckz=4.6        where that duck floats, for aiming a camera at it
	//   ?shark=0                    take the shark out of the pool, and its blood with it (see src/shark.js)
	//   ?gecko=0                    take the night geckos out of the build. They are called only where there is an
	//                               ear, so `?sound=0` takes them too; this dial is for weighing a wall with no
	//                               gecko on it
	//   ?gun=0                      leave the gun out of the build (see src/weapon.js)
	//   ?rocket=0                   leave the launcher out, and keep the house standing (see src/rocket.js)
	//   ?flash=0                    leave the flashlight out of the build, key and beam both (see src/flashlight.js)
	//   ?bloomThreshold=1.6 ?bloomWeight=0.14   where a light starts to bloom past its own brightness, and how far
	//                               it blooms: the halo on a lamp. 0 on the weight takes the halo off, which is how
	//                               the wash over the sunlit coping was weighed (they are set in src/main.js)
	//   ?stream=0                   take the watercourse out of the garden (see src/stream.js)
	//   ?shadowpx=4096              the sun's shadow map, in pixels across
	//   ?dpr=1                      render at this pixel density instead of the screen's own (0.25 to 4)
	//   ?monk=0                     leave the dawn visitor off his path (see src/visitor.js)
	//   ?pots=1  ?fruit=0           enable the old planting row or hide the bananas
	//   ?rain=1                     it rains now, and 0 never rains; left out, two showers a day
	//                               (see src/rain.js)
	//   ?shadowq=high|pcss|poisson  how that map is read: crisp or soft (see src/world.js)
	//   ?shadowblur=2               blur passes laid over the shadow map, 0 for none
	//   ?ao=0                       take the crease shadows off; they are on at 0.75 (see
	//                               src/occlusion.js, which says what every number was measured on)
	//   ?aor=0.25 ?aos=12 ?aofar=20   how wide a crease reaches, how many test points a pixel pays, and
	//                               how far off the effect is let go; ?aogap=0.35 how far past a surface a
	//                               test point may land and still be called a hit
	//   ?aodisplay=1                the crease shadows on their own, as a grey picture; =2 the depth of
	//                               the frame, =3 the face of every surface, =4 one metre of depth per
	//                               band, =5 the pass's own picture of where it is standing
	const switches = new URLSearchParams(window.location.search);
	// A dial nobody can read as a number is not a dial. This used to hand back `Number("noon")`, which is NaN, and NaN
	// does not throw: it travels into a light's intensity and the Villa draws a black frame and says nothing. A misspelt
	// `?hour=`, a tool that built a URL from a value it never had, an empty `?wet=` — all of them were silent. An
	// address-bar number that is not a number leaves the Villa's own number in place, which is what every other reader
	// here already does (`LIGHT_SLOTS` in src/materials.js, `posts` in src/garden.js, the tone knobs above).
	const dial = (name, value) => {
		if (!switches.has(name)) return value;
		const asked = Number(switches.get(name));
		return switches.get(name) !== "" && Number.isFinite(asked) ? asked : value;
	};

	engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false, antialias: true }, true);
	// THE SCREEN'S OWN DENSITY, not the CSS size. This line used to read `1 / Math.min(1, devicePixelRatio)`, which is 1 on every
	// screen denser than standard — so on a 2x display the Villa drew 800 pixels across an 800-pixel window and the browser
	// stretched it, at half the detail the screen was asking for. Measured at a device ratio of 2: a render width of 800 for a
	// client width of 800. The edict asks for the screen's full pixel ratio on an RTX 5090, so the ratio is used as it is, and
	// `?dpr=1` puts it back for anything that has to run on less.
	const pixelRatio = dial("dpr", window.devicePixelRatio || 1);
	engine.setHardwareScalingLevel(1 / Math.max(0.25, pixelRatio));
	scene = new Scene(engine);
	// The villa handles looking around on the canvas. No mesh has hover actions.
	scene.skipPointerMovePicking = true;
	scene.autoClear = true;

	camera = new FreeCamera("walk", START_POSITION.clone(), scene);
	camera.minZ = 0.06;
	camera.maxZ = 1200;
	camera.fov = 0.85;
	camera.rotation = START_LOOK.clone();
	camera.inertia = 0.74;
	camera.speed = 9;
	// A narrow eye for looking at one part of the Villa at a time, matched to the drawing tool.
	camera.fov = dial("fov", camera.fov);

	const sun = sunDirection(dial("sunAzimuth", SUN_AZIMUTH), dial("sunElevation", SUN_ELEVATION));

	const isNewAir = dial("air", 1) > 0;
	buildFog(scene);
	if (switches.has("nofog")) scene.fogMode = Scene.FOGMODE_NONE;
	const { sky, dome } = buildSky(scene, sun);
	sky.luminance = dial("sky", sky.luminance);
	sky.turbidity = dial("turb", sky.turbidity);
	sky.rayleigh = dial("rayl", sky.rayleigh);
	// The clouds, hung inside the sky. `?clouds=0` takes the dome out altogether — that is the control this
	// feature was weighed against — and a fraction of one thins the field out (`src/clouds.js`). The stars are
	// painted on the same dome (`src/stars.js`): `?stars=0` leaves them off, `?stargain=`, `?starseed=` (which
	// scattering of them) and `?stardust=` move
	// the field and the band of dust in it, and `?nightfloor=` moves how far a moonlit cloud stands above the
	// sky it hides. `?cloudglow=` is the afterglow — nought leaves the clouds lit by one flat lamp, which is
	// how it was — and `?cloudlobe=` narrows or widens the quarter of sky it falls in (`src/clouds.js`).
	// `?belt=` moves the Belt of Venus, the rose band over the horizon opposite the gone sun, and `?beltlobe=`
	// how wide a quarter of the sky that band claims; `?beltcrown=` is the violet crown above it. `?moon=` is the
	// air the moon lights (`src/clouds.js` dresses it at the moon's bearing in the hour table): nought takes the
	// lit air away and leaves the stars and the moon's own body, which the sky draws itself. `?haze=0` takes the
	// cloud field's haze out of the sky, and with it the dimming and the bloom the moon's body wears on a cloudy
	// night (`src/daylight.js`). The cloud's loudness is the lamp's now and not the sky's (`CLOUD_FLOOR` in
	// `src/clouds.js`), so there is no noon lift left to dial; `?cloudshade=` is the walk
	// (`SHADE_MIX` in `src/clouds.js`): how much of a cloud's shading comes from which side the sun is on rather
	// than from how much cloud is above it — nought puts back the well-shaded sky where every heap was a white
	// band over a grey slab with no left or right about it. `?cloudscatter=` is the forward scatter — the sun's
	// own light thrown on past the drops toward the eye — and nought takes it out, which is the A/B that shows
	// whether a heap's shaded side is being painted warm by a lamp it never saw (`src/clouds.js`). `?wash=` is
	// the aerial perspective of clouds: how much of a low heap's light and colour belongs to the air you are
	// looking through rather than to the cloud (`WASH_K` in `src/clouds.js`), nought being the sky with no depth
	// in it at all — every heap equally near, and the ones along the line reading as bruises. It stands down by
	// night by the same lever, and it has to be a lever on the SHARE and not only on the air's light: mixing toward
	// a black air switches the clouds off, it is not the same thing as having no air in front of them. See
	// `washMix` in `src/clouds.js`. `?nightshape=` is the other half of the night's picture — the moon's own shape
	// put back over the night's floor, which is a lid and so erases belly and crown alike (MASS nought in every
	// band before this existed). Nought is the flat sheet as it shipped.
	const clouds = buildClouds(scene, {
		classic: !isNewAir,
		cover: dial("clouds", 1),
		seed: dial("cloudseed", 7),
		light: dial("cloudlit", 1),
		lump: dial("lump", 1),
		stars: dial("stars", 1),
		starGain: dial("stargain", 1),
		starSeed: dial("starseed", 31),
		dust: dial("stardust", 1),
		nightFloor: dial("nightfloor", 1),
		glow: dial("cloudglow", 1),
		lobe: dial("cloudlobe", GLOW_LOBE),
		belt: dial("belt", 1),
		beltLobe: dial("beltlobe", BELT_LOBE),
		beltCrown: dial("beltcrown", BELT_CROWN),
		moon: dial("moon", 1),
		shade: dial("cloudshade", SHADE_MIX),
		scatter: dial("cloudscatter", 1),
		wash: dial("wash", 1),
		nightShape: dial("nightshape", 1),
	});
	// Dressed in the hour before anything is allowed to look at it. The reflected sky a few lines below is
	// baked once, here, and the day cycle does not redraw it when it is stood at the hour it was already
	// baked under — so a cloud dome that was still wearing its boot colour would be painted into every
	// glossy surface in the Villa for the whole visit.
	const startHour = dial("hour", START_HOUR);
	if (clouds) clouds.paint(skyAt(startHour));
	const { light, hemi, bounce, shadows } = buildLights(scene, sun, {
		// The sun's shadow map: how big, how read, and whether a blur is laid over it. All three ride on the
		// address bar (`?shadowpx=2048`, `?shadowq=high`, `?shadowblur=2`) so the question can be put to the
		// master's eye and answered with a picture, and so the shipped Villa stays where the picture put it.
		//
		// 4096 now, not 2048: once the lamp's depth range reached the whole garden (see `src/world.js`) the map
		// was spread over 50 x 27 m, which is 2.4 cm to a texel at 2048 — enough to lose the thin casters, the
		// banana stems and the string-light wire and the grass tufts. At 4096 it is 1.2 cm and they come back;
		// measured on the standing `home` camera, 0.65% of the pixels moved, all of them shadow edges, and the
		// lawn and the pool steps are where the difference shows. `?shadowpx=2048`
		// is still there for a weaker machine, and `?shadowblur=1` was looked at and left off: it spends the new
		// detail on a softer edge, and the edge was not what was missing.
		mapSize: dial("shadowpx", 4096),
		filter: switches.get("shadowq") || "medium",
		blur: dial("shadowblur", 0),
	});
	light.intensity = dial("sun", light.intensity);
	hemi.intensity = dial("hemi", hemi.intensity);
	// The ground's bounce has no dial of its own here, though `src/daylight.js` has always promised `?bounce=`
	// at the head of its block of lamps: the address-bar value was read nowhere, and the day wrote the lamp back
	// every frame besides. Measured: `?bounce=14` at noon moved the front wall not one point.
	const bounceDial = dial("bounce", 0);
	if (bounceDial > 0) scene.getLightByName("bounce").intensity = bounceDial;
	if (switches.has("noshadow")) scene.shadowsEnabled = false;
	// The shadow lamp's depth range lives in `src/world.js` with the lamp, and `?shminz=` / `?shmaxz=` put it
	// on the address bar so a different range can be looked at rather than argued with. Bias rides with it —
	// it is a fraction of this range — so `?shbias=` goes with them.
	if (switches.has("shminz")) light.shadowMinZ = dial("shminz", light.shadowMinZ);
	if (switches.has("shmaxz")) light.shadowMaxZ = dial("shmaxz", light.shadowMaxZ);
	if (switches.has("shbias")) shadows.bias = dial("shbias", shadows.bias);

	// ---- the shadow map, redrawn when the sun has moved and not before ------
	//
	// 4096 by 4096 texels and 446 casters, laid down every frame, is the single dearest pass in the Villa. It
	// was measured: with the sun's shadows switched off (`?noshadow=1`) the `still` frame ran 22.6 to 33.5
	// frames a second, so the map was most of a third of the frame. Almost all of what it draws never moves —
	// the house, the palms, the hedge, the coping, the pond's stones — and the two things that do are the
	// sun and the toy duck, which is why the map is refreshed every second frame and not every frame: at
	// sixty frames a second the sun travels a five-hundredth of a degree between two of them, and the duck a
	// centimetre. What a skipped frame costs is one frame of lag in a shadow edge, and nothing else.
	//
	// With `?still=1` (or `?daylen=0`) it is refreshed ONCE and never again, because nothing in the picture
	// moves: that is what the tools photograph, and it makes every standing `still` picture cheaper to take
	// as well as more nearly repeatable. `?shadowevery=` is the dial, nought meaning once; the day's own
	// mirror refresh (`refreshSky`, called when the hour is set by hand or the day crosses a sky hour) resets
	// the counter so a moved sun is never left wearing the old map for even one frame.
	const still = switches.has("still");
	const shadowMap = shadows.getShadowMap();
	shadowMap.refreshRate = Math.max(0, Math.round(dial("shadowevery", still ? 0 : 2)));

	const sound = dial("sound", 1) > 0 ? buildSound(camera) : null;
	const decoder = sound ? new OfflineAudioContext(2, 1, 48000) : null;
	const recordings = sound && sound.loadRecordings(decoder);
	const salaLight = await loadSalaLight();
	const stages = materialStages(scene);
	let result = stages.next();
	while (!result.done) {
		await advance(...result.value);
		result = stages.next();
	}
	const mats = result.value;
	await advance(42, "Gathering daylight");
	if (isNewAir) {
		tuneLeaves(mats);
		// A sharp image of the setting sun on the glass can read as a
		// glowing spot on the far wall. Broaden that reflection a little.
		mats.glass.roughness = 0.145;
		mats.glass.environmentIntensity = 0.21;
	}

	// The water's alpha follows the angle you look at it from, which is the one thing the library's
	// transparent PBR cannot do and the one thing that says "water" and not "glass over a tank".
	// `src/water.js` has the whole argument; `?nofresnel=1` leaves it out, which is how it was weighed.
	if (!switches.has("nofresnel")) {
		const water = installWaterAlpha(BABYLON, mats.water, {
			power: dial("wfp", 4),
			filmAngle: !switches.has("nofilmangle"),
			// What the surface sees when it mirrors, and how loud that is. `src/materials.js` owns the colour
			// with every other surface byte; `?wsky=0` is the control and a bigger number is a louder sky.
			// The sky is paid at the same Fresnel factor that took the film off, and no steeper: `src/water.js`
			// weighed a steeper payment and it bought two points of luminance, so it was thrown away.
			mirror: dial("wsky", 1),
			mirrorColor: mats.water.mirrorColor || [0.3, 0.46, 0.5],
		});
		if (!water.ok) console.error(`the water's shader did not go in: ${water.why}`);
		// The pond wears the same law with its own numbers, and must be patched separately: the colour a
		// surface mirrors is baked into the shader text and not passed as a uniform, so one patched shader
		// is one sheet of water. See `src/water.js`.
		const pondSkin = installWaterAlpha(BABYLON, mats.pondWater, {
			name: "villaPondWater",
			power: dial("wfp", 4),
			filmAngle: !switches.has("nofilmangle"),
			mirror: dial("wsky", 1),
			mirrorColor: mats.pondWater.mirrorColor || [0.23, 0.31, 0.24],
		});
		if (!pondSkin.ok) console.error(`the pond's shader did not go in: ${pondSkin.why}`);
		// And the stream's, a third patched shader for a third sheet of water, mirroring the hedge on one bank
		// and the open sky on the other. Same reason the pond needed its own: the mirrored colour is baked into
		// the text (`src/water.js`).
		const streamSkin = installWaterAlpha(BABYLON, mats.streamWater, {
			name: "villaStreamWater",
			power: dial("wfp", 4),
			filmAngle: !switches.has("nofilmangle"),
			mirror: dial("wsky", 1),
			mirrorColor: mats.streamWater.mirrorColor || [0.35, 0.42, 0.38],
		});
		if (!streamSkin.ok) console.error(`the stream's shader did not go in: ${streamSkin.why}`);
	}
	// The strength of the film the water paints over whatever lies under it. The library's own knob.
	mats.water.emissiveIntensity = dial("wem", mats.water.emissiveIntensity);
	// How hard the water's own chop bites — the bump level of its ripple map. See `src/materials.js`.
	mats.water.bumpTexture.level = dial("wrib", mats.water.bumpTexture.level);
	// The same dial for the watercourse, whose chop is its own and coarser. This is the knob that was turned when
	// the channel read as a brushed band rather than water — see `src/materials.js`, "THE RIBS".
	if (mats.streamWater.bumpTexture) mats.streamWater.bumpTexture.level = dial("strib", mats.streamWater.bumpTexture.level);

	// The sky, reflected: every glossy surface in the Villa reads the same sky out of this cube.
	// One cube render at the start, then it is a still picture: the sky does not move.
	// How many pixels across the reflected sky is. It stays 256; `?envpx=64` exists because a rough shaded face
	// samples one of this cube's low levels, and the fewer pixels it starts with, the softer the sky it reads back.
	// That is the whole question about the comb of marks on the store's panel — see NOTES.md, session eighty-four.
	const ENV_PX = dial("envpx", 256);
	// HALF FLOAT, and that is not a nicety. The sixth word of this constructor is the TEXTURE TYPE, not the
	// format, and this file used to hand it `engine.TEXTUREFORMAT_FLOAT` — a name that does not exist on this
	// build, so `undefined`, so the library's default of UNSIGNED BYTE. An eight-bit cube clips the sky at raw
	// 1.0 twice over: once in the cube (every glossy surface and the pool mirror the clipped sky), and once in
	// the eye, because the atmosphere shader's own ceiling (`maxColorValue`) is read off whatever render target
	// it happens to be drawn into first — which is this cube — and an eight-bit target answers 1. Measured at
	// noon looking straight up, the zenith came out (0.45, 0.91, 0.91): green and blue pinned together at the
	// ceiling, which is why a tropical noon sky looked like milk and why no highlight anywhere in the Villa has
	// ever reached the bloom's 1.6 threshold. Half float answers 65504 and the sky is allowed to be bright.
	const envCube = new RenderTargetTexture("skyCube", { width: ENV_PX, height: ENV_PX }, scene, true, true, Engine.TEXTURETYPE_HALF_FLOAT, true);
	// What the water and every glossy face mirror is the sky the visitor is under, clouds and all: one sky,
	// seen one way by the eye and another by the mirror. `?clouds=0` leaves the dome out of the list, so the
	// control picture mirrors the bare atmosphere shader it is really standing under.
	envCube.renderList = clouds ? [dome, clouds.mesh] : [dome];
	// The cube gets its own camera, standing in the middle of the garden, and it is rendered once.
	//
	// It used to render with the walking camera, which meant the sky that every reflective and every
	// shaded surface reads was a picture of the sky taken from wherever the visitor happened to be
	// when the cube was filled — and the sky dome hangs on the camera (`infiniteDistance`), so moving
	// 10 m sideways shifts the sun's glow in the cube by a degree and a half, which is nothing to the
	// eye and a great deal to the mie term. Measured on the north face of the house, the same wall at
	// the same metre read (141,129,108) when the url put the camera there before the first frame and
	// (117,109,92) when the same camera was moved there a second later: twenty points of ambient for
	// every shaded surface in the Villa, decided by chance. From a camera fixed at the origin the sky
	// in the cube is one sky, and it is the sky the visitor is standing under.
	const skyCamera = new FreeCamera("skyCamera", START_POSITION.clone(), scene);
	skyCamera.minZ = 1;
	skyCamera.maxZ = 900;
	envCube.activeCamera = skyCamera;
	envCube.render();
	// Once is enough: the sky does not move, and six dome draws every frame is a dear price in
	// software WebGL for a picture that never changes again.
	envCube.refreshRate = 0;
	scene.environmentTexture = envCube;
	// The cube now has a real sun in it, so it must not be poured over the scene undiluted: at 1.1
	// it greyed out every lit surface and took the colour out of the picture. 0.4 is where the shade
	// has a floor and the pool is still a pool: measured in Chromium, the shaded plaster at the back of
	// the house reads (129,120,101) at 0.4 and (140,130,109) at 0.5, but the water — which is the one
	// surface that is a mirror — goes from (110,149,154), a sunlit tropical pool, to (139,164,168), a
	// bucket of milk. Note for whoever comes next: `mats.water.environmentIntensity` does nothing at
	// all while `disableLighting` is on, and setting it to 0 left the water within a point of what it
	// was, so the pool can only be balanced against the rest of the scene here, not on its own.
	scene.environmentIntensity = dial("env", 0.4);
	// Soften the cube by roughness, which is what PBR reflections want. Finished in the first frames.
	// Babylon defaults to 4096 samples for offline filtering. Keep that for stills.
	const quality = still ? BABYLON.Constants.TEXTURE_FILTERING_QUALITY_OFFLINE : 512;
	const hdrFilter = new HDRFiltering(engine, { quality, lodGenerationScale: 0.8, lodGenerationOffset: -0.5 });
	const daylight = hdrFilter.prefilter(envCube).catch(() => {});

	// Hold material updates until the meshes and their light lists are in
	// place. Releasing the block marks the materials dirty in a single pass.
	scene.blockMaterialDirtyMechanism = true;
	const groundParts = buildGround(scene, mats);
	const boundaryParts = buildBoundary(scene, mats);
	// The two far bands are lit by the sky's cube and by nothing else, and both of those levers are here so
	// that `tools/ladder.js` can weigh them: `?ridgeenv=` scales the cube's share of the two materials and
	// `?ridgeslope=` scales how far their faces are tipped into it. Both at 1 is what ships.
	const distanceParts = buildDistance(scene, mats, { rounded: isNewAir, env: dial("ridgeenv", 1), slope: dial("ridgeslope", 1) });
	await advance(47, "Raising the villa");
	const villaParts = buildVilla(scene, mats, shadows);
	window.addEventListener("keydown", event => {
		if (event.code !== "KeyE" || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
		for (const door of scene.slidingDoors) door.toggle(camera.position);
	});
	// A dial for the lamps inside the house, so a room can be weighed in a picture and not guessed at.
	// All the fittings retain their relative brightness.
	if (switches.has("room")) {
		const ceiling = Number(switches.get("room"));
		// A number the address bar did not give is no number: see `dial` above for why this refuses it.
		for (const lamp of Number.isFinite(ceiling) ? scene.roomLamps || [] : []) {
			// One number for the whole room: every lamp keeps the strength `src/interior.js` gave it
			// relative to the pair over the room, so the dial cannot make the alcove shout.
			lamp.intensity = ceiling * ((lamp.baseIntensity || 20) / 20);
		}
	}
	// The sala's lantern on the same terms — one number to weigh it against the dark, asked before the day
	// cycle is built so that what it captures as the flame is what the address bar asked for.
	if (switches.has("lantern")) {
		const flame = Number(switches.get("lantern"));
		for (const lamp of Number.isFinite(flame) ? scene.nightLamps || [] : []) {
			if (/salaLantern/.test(lamp.name)) lamp.intensity = flame;
		}
	}
	pool = buildPool(scene, mats, shadows);
	// The pond in the west lawn, built before the garden and before the walk is read: its rim stones are
	// something to stand on, and the water is a place to keep off (`src/pond.js` has the whole account).
	await advance(52, "Filling the waters");
	const pond = buildPond(scene, mats, shadows);
	// The stream: water running in from the north-east hedge and ending in the pond, built straight after the
	// pond because its mouth is handed the pond's own splash rings and the two must agree about where the
	// water lands (`src/stream.js`).
	const stream = dial("stream", 1) > 0 ? buildStream(scene, mats, shadows, { pond }) : null;
	// Trace the rocks before the static scenery is merged.
	pond.plan.inlet = inletBoundary(pond.plan, stream);

	// ---- the waterline ---------------------------------------------------------------
	// Off, and the two wet materials are painted back to the numbers of the dry ones they copy: same bytes, same
	// roughness, same mirror of the dome. That is the honest control now the damp foot is a band of the capstone
	// and not a plate laid on it — `?wet=0` used to take the wet strips out of the scene, which was honest while
	// they were plates and became nonsense the moment one of them was coping: it left the cap 13 cm narrower and
	// a gap to the water. `?wet=0.6` and friends dial the darkening, which is how the bytes in `materials.js`
	// were ladderred. Asked after the basin is built, because that is where the waterline lives.
	const wetline = dial("wet", 1);
	if (wetline <= 0) {
		for (const [wet, dry] of [["poolWet", "poolTile"], ["copingWet", "coping"]]) {
			mats[wet].albedoColor = mats[dry].albedoColor.clone();
			mats[wet].emissiveColor = mats[dry].emissiveColor.clone();
			mats[wet].roughness = mats[dry].roughness;
			mats[wet].metallic = mats[dry].metallic;
			mats[wet].environmentalIntensity = mats[dry].environmentalIntensity;
			if (mats[wet].bumpTexture && mats[dry].bumpTexture) mats[wet].bumpTexture.level = mats[dry].bumpTexture.level;
		}
	} else if (wetline !== 1) {
		for (const n of ["poolWet", "copingWet"]) mats[n].albedoColor.scaleToRef(wetline, mats[n].albedoColor);
	}
	// How loud the net of moving light is on the four walls of the pit. `?net=0` takes it off, which is how
	// it was weighed; `?net=0.8` and above is a wire cage.
	for (const mesh of pool.causticWalls || []) mesh.visibility = dial("net", mesh.visibility);
	// The room behind the front glass already carries the sun and its own four lamps, and the shaders hold
	// six lights and drop a seventh without saying which. The pool's two fill lights are therefore kept out
	// of it — which is what they were always for anyway: they are for the water and the pit, not a room
	// behind a wall. Measured before this was done, every mesh in the room stood in seven light sources.
	for (const lamp of pool.lights || []) {
		lamp.excludedMeshes = [...(lamp.excludedMeshes || []), ...(scene.roomMeshes || [])];
	}
	// The one yellow toy duck in the water (`src/duck.js`). Built here rather than with the furniture in
	// `props.js` because it needs the pool's own plan — where the surface lies and how far the walls are —
	// and because it is the only prop in the Villa that moves by itself. `?duck=0` takes it out, which is how
	// it was weighed against a pool with nothing in it.
	if (dial("duck", 1) > 0) {
		duck = buildDuck(scene, mats, pool.bounds, { x: dial("duckx", -1.9), z: dial("duckz", 4.6), shadows });
		duck.animate(0);
	}
	await advance(56, "Planting the garden");
	const gardenParts = buildGarden(scene, mats, shadows, { clip: dial("clip", SHRUB_CLIP) });
	const lampAir = isNewAir ? buildLampAir(scene) : null;
	await advance(63, "Furnishing the rooms");
	const propParts = buildProps(scene, mats, shadows, { salaLight, clip: dial("clip", SHRUB_CLIP) });

	// The sala's lantern lights the pavilion and nothing else. A point light throws in every direction and
	// casts no shadow, so left to itself it shines straight through the tiled roof and paints the leaves of
	// the banana standing under the eave — measured at strength 60 the banana's leaves came up L 65 to L 75
	// on the far side of the building from a lamp they were standing behind. So the lamp is given the sala's
	// own meshes and no other: floor, base, four posts, roof and its underside, the ceiling, the two beams and
	// five joists, the steps, the table and cushions, and the lantern's own parts. Asked here and not in
	// src/villa.js because the cushions and the pots are built by buildProps, after the house is finished.
	const salaLantern = (scene.nightLamps || []).find((l) => l.name === "salaLanternLight");
	if (salaLantern) {
		salaLantern.includedOnlyMeshes = scene.meshes.filter((m) => /^sala/.test(m.name) && m.isEnabled());
	}

	// Where the visitor's feet go, read off the meshes that were just built. The pool hands over the
	// places to keep off: the pit, less the strip the front steps come down through. The pond hands over
	// its water, which is a place to keep off too, and stops a person wading.
	// The planting pots are furniture, not flowers: a person walks round a pot, not through it, which is what every other
	// pot in this garden does (see `potBlock` in src/garden.js). They have to be fenced HERE and not where they are built,
	// because the walking ground above is read off the scene once, and anything solid made after this line is invisible to
	// it — a blocker built with the pots themselves would have changed nothing at all.
	const wantPots = dial("pots", 0) > 0;
	if (wantPots) document.getElementById("plantHelp").hidden = false;
	if (wantPots) {
		for (const [i, at] of POTS.entries()) {
			blocker(scene, `plantPotBlock${i}`, { x: 0.38, y: 0.9, z: 0.38, px: at.x, pz: at.z, py: 0.14 });
		}
	}
	const waterBlocks = pool.walkBlocks.concat(pond.walkBlocks, stream ? stream.blockers : []);
	const ground = makeGround(scene, waterBlocks, stream);

	// ---- the fold -------------------------------------------------------------
	//
	// Everything standing still is folded into as few meshes as its material and its place allow. The villa
	// and the pool are left out on purpose: the rocket launcher takes the house apart a mesh at a time, and
	// the basin's own rings grow. The Museum is folded by its own file when it is raised. `src/merge.js` says
	// what is folded and why; `?fold=0` leaves the whole garden as it was built, which is how the fold was
	// weighed against the mesh-per-leaf build. The fold happens AFTER `makeGround` because the walk is read
	// off the meshes' boxes, and it must not see the folded ones: a folded lawn strip is one box the size of
	// the garden, and the walk would read a wall where the grass is.
	if (dial("fold", 1) > 0) {
		// The shadow generator keeps its own list, and a fold disposes the meshes on it. What casts is a fact
		// about the escape from the sun and not about the mesh's `castShadow` flag, which this Villa has never
		// used, so the list is stamped onto the meshes first and rebuilt from those flags afterwards.
		const casting = shadows.getShadowMap().renderList || [];
		for (const mesh of casting) mesh.castShadow = true;
		const scenery = [
			...groundParts.lawn, ...groundParts.deck, ...groundParts.beds, ...(groundParts.path ? [groundParts.path] : []),
			...boundaryParts,
			...distanceParts,
			...(stream ? stream.meshes : []),
			...gardenParts,
			...propParts,
		];
		const fold = mergeStatic(scene, scenery, { name: "folded", cell: Math.max(2, dial("foldcell", 12)) });
		refreshShadowCasters(scene, shadows);
		// Kept for the console and for `tools/ask.js`: the count is the whole point of the work.
		window.__villaFold = fold;
	}

	// What the water mirrors: a second cube, taken from the pool's own surface, of everything standing
	// round about it — the house, the palms, the hedge, the far wood — and not of the sky alone.
	//
	// The sky cube above holds the dome and nothing else, which is why every attempt at a real reflecting
	// pool has come out as a pale wash: with nothing but sky to mirror, a pool mirrors two per cent of it
	// straight down and the whole basin goes milky (`tools/waterprobe.json`, and the twenty-first
	// session's refusal). Seen from where a person stands, the far half of a real pool is the house and the
	// trees upside down in it; that only happens if they are in the mirror to be seen.
	//
	// So this cube is handed to the water ALONE — `scene.environmentTexture` is untouched, so no other
	// surface in the Villa changes by one byte — and it holds every mesh but the pool's own: the pit, the
	// steps, the coping, the water and its two caustics sheets are left out, or the water mirrors its own
	// bottom. It is filled from the pool's own surface, at the height of the water, once and never again:
	// nothing in it moves but the visitor, and a pool that mirrors the back of the visitor's own head is
	// not a feature.
	//
	// FILLED AFTER THE FIRST FRAME, and that is not idleness. Rendering a second cube at boot — while the
	// sky cube's prefilter is still running, since `prefilter` answers later and not at once — costs the
	// whole Villa its ambient light: with this call at boot, every view in the standing set went down,
	// `backstore` from L99 to L84 and `westwall` from L90 to L72, in pictures with no pool in them at all.
	// Wait for a frame and the Villa is itself again, with a mirror in the water from the second frame in.
	//
	// `?noreflect=1` leaves it out, which is how it was weighed against nothing: the start view's water
	// reads L110 with this cube against L118 with the sky cube in its place — a mirror of a shaded house
	// and a lawn is a darker mirror than a mirror of open sky, which is the truth of it and why it stayed.
	if (!switches.has("noreflect")) {
		// Everything but the pool's own lining: its water, its tiles, its damp band and its coping, the
		// caustics sheets, the wires of the string lights, and the splash strip on the coping. A mirror of
		// the basin's own walls is a mirror of the thing the mirror is drawn ON, and it darkens the far half
		// of the water for nothing.
		const skip = /^(pool|coping|water|caustics|wire|wet|splash)/;
		poolCube = new PoolReflection("poolCube", { width: 256, height: 256 }, scene, true, true, Engine.TEXTURETYPE_HALF_FLOAT, true);
		poolCube.renderList = scene.meshes.filter((m) => m.isEnabled() && m.isVisible && !skip.test(m.name));
		const poolCamera = new FreeCamera("poolCamera", new Vector3(0, -0.1, 4.6), scene);
		poolCamera.minZ = 0.35;
		poolCamera.maxZ = 900;
		poolCube.activeCamera = poolCamera;
		// The explicit reflection list bypasses Babylon's normal frustum culling.
		poolCube.getCustomRenderList = (face, meshes) => {
			const planes = BABYLON.Frustum.GetPlanes(scene.getTransformMatrix());
			return meshes.filter(mesh => mesh.alwaysSelectAsActiveMesh || mesh.hasInstances ||
				mesh.hasThinInstances || mesh.isInFrustum(planes));
		};
		poolCube.refreshRate = 0;
		scene.onAfterRenderObservable.addOnce(() => {
			poolCube.render();
			mats.water.reflectionTexture = poolCube;
			mats.water.markDirty();
		});
	}

	// A MIRROR FOR THE POND WAS BUILT, MEASURED, AND TAKEN OUT AGAIN, and the numbers are left here so nobody
	// builds it a second time. It was the pool's own trick — a cube taken once, after the first frame, from a
	// camera at the water's height, with the pond's own parts left out of it — and it cost a second render
	// target and did this: at the standing camera on the south bank, with the water's own baked sky turned
	// off on both sides of the comparison, the water read L26..32 WITH the cube and L36..42 without it.
	// That is the whole of its service: it took the water down by a ten of luminance and showed nothing in
	// it, because a basin this shallow has no far bank for the sky to lean on, and its lower hemisphere is
	// the empty air under a floor that was left out of the cube on purpose. A pond five metres across is
	// seen THROUGH, not mirrored: what makes it read as water is the dark silt under it, the chop on it and
	// the sky it takes at a graze, which `src/water.js` already pays. The pool keeps its cube because the
	// pool is nine metres across, a metre and a half deep, and has the whole front of the villa standing
	// over it.

	// Colour, tone, and a touch of bloom and grain: the difference between a render and a picture.
	// There is no separate glow layer: the bloom below does the lamps' work, and the pictures are
	// steadier for one compositing pass fewer.
	await advance(68, "Filtering the light");
	const pipeline = new DefaultRenderingPipeline("post", true, scene, [camera]);
	pipeline.fxaaEnabled = true;
	// Four samples of multisampling on top of FXAA, which is what the master asked for and which is not a
	// doubling of the same work: MSAA smooths the geometry edges while they are still triangles, and FXAA
	// smooths what the post chain draws afterwards — the bloom's edge, the tone-mapped skyline, and anything
	// the hardware refuses multisampling for. `?msaa=1` puts it back to a single sample, which is how the
	// staircase count in `tools/sharpness.js` was measured either way. The Villa is built for a card with room
	// to spare and not for a software renderer, so the cost is paid where there is money.
	pipeline.samples = Math.max(1, dial("msaa", 4));
	pipeline.bloomEnabled = true;
	// The bloom used to start at 1.0, which in this scene is no threshold at all: a sunlit face here is
	// between 1.5 and 4 in raw light (back a sunlit plaster fascia through `tools/backlight.js` and it
	// says 2.4), so every lit surface in the Villa spilled, and a 96-pixel kernel smeared that spill over
	// the whole frame. Measured against the same view with the bloom off, the front of the house was
	// carrying 17 to 31 points of light it had not earned, cell by cell, and the whole frame 7 points
	// (`tools/compare.js` on the two pictures in `pictures/tmp/sweep2/`). That is why sunlit teak and
	// sunlit coping both read as pale sand and no amount of darkening the wood would move them: the wash
	// was laid over the top of them. So: the spill starts above sunlit stone, it is weaker, and the
	// kernel is a quarter of what it was, so a bright thing keeps a halo rather than fogging the frame.
	// The pool paid for this and was paid back in `src/materials.js`.
	pipeline.bloomThreshold = dial("bloomThreshold", 1.6);
	pipeline.bloomWeight = dial("bloomWeight", 0.14);
	pipeline.bloomKernel = 40;
	pipeline.bloomScale = 0.5;
	pipeline.imageProcessing.toneMappingEnabled = true;
	// Which tone curve the light is squeezed through. The Villa ships its own, in src/tone.js, which
	// puts it into the library's shader source before the pipeline is built; `?tonemap=` picks another
	// one for the tools to weigh against it — `aces`, `standard`, `khronos` (the library's own numbers
	// written the Villa's way) and `lin` (no curve at all, which is how a raw light value is read off a
	// screen with tools/rawlight.js).
	//
	// ACES, which the Villa ran on until the sixteenth session, was why the sunlit half was chalk: its
	// fit runs every channel apart and ends at white, so the brighter a surface was the paler it went.
	// Khronos PBR Neutral was the cure and bent the whole colour rather than one channel at a time, so
	// a lit surface kept its hue; but it starts bending at 0.76 of raw light and flattens everything
	// above that towards white, and by the twenty-sixth session the sunlit half of this Villa — a factor
	// of 1.75 in light, from a teak post to a plaster wall — was living in the last six bytes of the
	// picture. src/tone.js keeps the library's shape and moves the number that says where the bend
	// starts: from 0.76 of raw light down to 0.5, so everything the sun touches is folded instead of
	// only the very top of it, and the ceiling stays where the library puts it, so a sun glint on the
	// water can still be white. The exposure goes 0.72 -> 0.76 with it, since a multiplier below the
	// bend hands the shade its light back and the sunlit half, which is what was too bright, does not
	// buy any. Every number, and what each was measured on, is written down at the foot of src/tone.js.
	const toneChoice = switches.get("tonemap") || "villa";
	// Only a number the visitor actually typed turns a knob; an absent one leaves the shipped value.
	const toneDial = {};
	for (const knob of ["knee", "white", "desat"]) {
		if (switches.has(knob) && Number.isFinite(Number(switches.get(knob)))) toneDial[knob] = Number(switches.get(knob));
	}
	const tone =
		toneChoice === "aces" || toneChoice === "standard"
			? { ok: true, curve: toneChoice, text: `the library's ${toneChoice} curve` }
			: patchToneCurve(BABYLON, toneChoice, toneDial);
	if (!tone.ok) console.error(`the tone curve did not go in: ${tone.why}`);
	pipeline.imageProcessing.toneMappingType =
		toneChoice === "aces"
			? ImageProcessingConfiguration.TONEMAPPING_ACES
			: toneChoice === "standard"
				? ImageProcessingConfiguration.TONEMAPPING_STANDARD
				: ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
	pipeline.imageProcessing.exposure = dial("exposure", 0.76);
	pipeline.imageProcessing.contrast = dial("contrast", 1.1);
	// OUTPUT DITHERING — a few bytes of ordered noise over the finished picture, because a night sky is too
	// faint for eight bits without it.
	//
	// THE FAULT. Measured down three columns of the night sky, clouds switched out so nothing but the
	// atmosphere is in the way (x 220/300/420, rows 64 to 420, `pictures/4181-band-nocloud.png`): TWO steps in
	// 356 rows, the worst of them 4.5 points of luminance, and a FLAT RUN OF 189 ROWS — the nine columns
	// `tools/terraces.js` reads by default give 249 rows, and it is the nine-column number that is quoted from
	// here on, the three columns being only how the fault was first caught. Three plateaus where a sky should
	// be — rings about the moon and a shelf across the top of the frame, and they are plain in the picture. The
	// same columns at noon give 158 steps of about one point and a longest flat run of 7: a smooth ramp,
	// because the day's light is big enough to fill eight bits. And it is not the atmosphere's mathematics
	// either: the same hour driven at `?sky=1.0` — bright, wrong, and exactly the test — came back with 157
	// steps and a longest run of 8.
	//
	// WHY NOT THE OBVIOUS SWITCH. `scene.imageProcessingConfiguration.ditheringEnabled` is the engine's own
	// knob, and this folder tried it first. The define it sets makes the ATMOSPHERE MATERIAL compile a branch
	// that calls a helper its raw-light path never includes — `rawHdrOutput` skips `imageProcessingCompatibility`,
	// which is where `dither()` is declared — so the material came back `isReady() === false` and the sky
	// stopped drawing: 16% pure black where 4.5 points of terracing used to be.
	//
	// WHY HERE INSTEAD. The pipeline's own `imageProcessing` is a SEPARATE configuration, and the same switch
	// on it puts the noise at the END of the image-processing pass — which is where output dithering belongs:
	// after the curve, in byte space, symmetric about nought. That matters three times over, and each of the
	// three was measured, because this folder built the sky-shader version first and threw it away only when
	// the numbers told it to:
	//
	//   * Sanding the sky's RAW output lifts the darkest sky by four points — rgb 2,15,29 became 0,21,32 at an
	//     amplitude of only 0.004 — because the toe of a tone curve is convex, so the up half of a symmetric
	//     noise is amplified more than the down half is damped. A night sky that will not keep the colour you
	//     measured is worse than a terraced one.
	//   * It clipped as well: red went 2 -> 0 while blue went 29 -> 32, the negative half of the noise thrown
	//     away at the bottom of the range and nowhere else.
	//   * And after the curve one byte is one byte wherever it lands — no toe to bend it, no clamp to cut it —
	//     so a single amplitude serves the whole picture instead of one amplitude per surface.
	//
	// The engine's own default amplitude is 1/255 — half a step — and it does NOTHING here: measured across the
	// night air the plateau was 249 rows wide with half a byte of dither and 249 rows wide without any. The
	// ladder that chose the shipped number is reproducible —
	//	node tools/terraces.js moonsky --hour 21.5 --more "clouds=0" --ladder 0,0.0039,0.0078,0.0117,0.0156
	//
	// — nine columns of the night sky, clouds switched out, rows 40 to 340, and it reads:
	//
	//     amplitude    steps found   longest flat run   grain (points of luminance)
	//     0            10            249 rows           0.07
	//     1 byte       10            249 rows           0.39
	//     2 bytes      259           76 rows            0.63
	//     3 bytes      769           22 rows            0.94
	//     4 bytes      1115          12 rows            1.20   <- ships
	//
	// Note the first two lines: one byte of noise makes the wobble four times bigger and breaks NOT ONE
	// plateau, because the plateaus here are four points tall — a noise smaller than the step it has to straddle
	// only fizzes inside the step. Four bytes is the smallest amplitude that turns the terraces into a ramp,
	// and past it the picture stops gaining and starts costing: at eight bytes the night air, looked at close,
	// is no longer air but a texture.
	//
	// The proof crops are banked, all three of them the SAME 150x110 patch of the night air at four times size,
	// shot from `pictures/tmp-bands-*.png` by the ladder above — so the argument can be had by looking at them
	// instead of by trusting this paragraph:
	//
	//   pictures/4182-sand-none.png     0 bytes. A dead field: the sky here does not change at all for two
	//                                   hundred rows, which is what a plateau looks like when you are close
	//                                   enough to see its pixels.
	//   pictures/4183-sand-2bytes.png   2 bytes. Grain, and the ghost of the contour still showing through it.
	//   pictures/4184-sand-4bytes.png   4 bytes, as it ships. An even, fine field with nothing left in it.
	//
	// Wider ones from the top-left corner, where the HUD sits, for the SHAPE of the thing rather than its
	// texture: `pictures/4185-sand-none-wide.png` (staircases, plain as blocks — this is the picture that ended
	// the argument), `pictures/4186-sand-4bytes-wide.png` (gone) and `pictures/4187-sand-8bytes.png` (gone, and
	// you can see for yourself why eight bytes is too much).
	//
	// Four bytes was then checked where it could do most harm: in daylight, on the money view, where every one
	// of the sixty colour tiles of `tools/pixels.js` came back IDENTICAL to the undithered frame, and the grain
	// on a flat shaded plaster wall moved 5.83 -> 5.84 and on the sunlit lawn 5.16 -> 5.18. The villa's own
	// texture swamps the noise by two orders of magnitude; only a faint night sky is smooth enough to feel it.
	// The night's own level is untouched for the same reason — dithering is a redistribution and not a source:
	// `pictures/4160-nightsky.png` is rgb 21,38,55 and L 36, which is `pictures/4150-nightsky.png` to the point,
	// the picture banked before this existed.
	//
	// `?pdither=` is the amplitude in BYTES; nought is the terraced sky as it shipped, which is how the before
	// and the after in the changelog were weighed against one another. `tools/terraces.js` is the instrument: a
	// terrace is invisible to `tools/pixels.js`, which saw L 36, 82.9% in colour and 767 tints in a sky drawn in
	// three plateaus.
	pipeline.imageProcessing.ditheringEnabled = switches.has("pdither") ? Number(switches.get("pdither")) > 0 : true;
	pipeline.imageProcessing.ditheringIntensity = dial("pdither", 4 / 255);
	pipeline.imageProcessing.vignetteWeight = dial("vignette", 1.2);
	pipeline.imageProcessing.vignetteEnabled = true;
	// The vignette was turned up far too high, and it was not a matter of taste. Measured in Chromium
	// on the north face of the house: with the weight at 2.6 the whole frame lost 12 points of
	// luminance and the sky in a corner lost 40 (82,101,99 against 123,151,147 with no vignette at
	// all), because at that weight the falloff starts at the middle of the picture and not at the
	// corners — so the shaded third of the Villa was being darkened a second time, on top of its own
	// shade, and the colour went with it (29% of the frame in colour against 61% without it).
	// 1.2 with a wider stretch keeps the corners a little quiet and leaves the Villa alone.
	pipeline.imageProcessing.vignetteStretch = 0.35;
	pipeline.imageProcessing.vignetteColor = new Color4(0.13, 0.1, 0.08, 0.0);
	pipeline.imageProcessing.vignetteBlendMode = 0;
	// A lift off the bright end only, kept as a switch and refused as a cure.
	//
	// The library's colour curves are three display-domain gains keyed on how bright a pixel already
	// is — shadows below a luma of 0.5, highlights above 0.833, a straight line between — and left
	// alone they do nothing at all, which is why they are switched off unless `?shoulder=` is given.
	// A pull of the highlights was tried at -18, -34, -50 and -60 against the ACES curve, and it is a
	// dimmer, not a shoulder: at -60 the sunlit band of the start view came out (208,204,194) with 14
	// of channel spread against the 46 it has as things stand, because the pixels that are merely
	// bright get pulled down into the band with the ones that were over the top, and a multiplier can
	// put back no separation that the tone curve already crushed. Under PBR Neutral it is worse still,
	// since that curve has the shoulder in it already: at -40 it took the sunlit band's spread from
	// 74 to 56. The switch stays so nobody spends a session rediscovering this.
	pipeline.imageProcessing.colorCurvesEnabled = dial("shoulder", 0) !== 0;
	if (pipeline.imageProcessing.colorCurvesEnabled) {
		const shoulder = new ColorCurves();
		// In the library these three exposures are display-domain gains keyed on how bright the pixel
		// already is: shadows below a luma of 0.5, highlights above 0.833, a straight line between.
		// Left alone they are all 1, and the curves do nothing at all.
		shoulder.highlightsExposure = dial("shoulder", 0);
		pipeline.imageProcessing.colorCurves = shoulder;
	}
	// A touch of film grain, and now with a measured number under it. On the store's dark panel, two frames 0.7
	// seconds apart moved a mean of 1.92 (of 765) with the grain at 3.5 and 0.66 with it silenced, and the worst
	// pixel moved ten levels against three. Most of what the master has been calling the flickering panel is this
	// line: an animated grain shimmering on a dark flat face where there is nothing else for the eye to hold.
	// It stays — grain is the difference between a render and a photograph — but at a third of the strength,
	// measured with it still and not moving, and `?grain=` now reaches it: `?grain=0` is a clean plate and
	// `?grain=3.5` is the Villa as it was. The animation is off by default and `?grainmove=1` puts it back.
	// Measured on the panel with everything else frozen: animated at this strength it moves a mean of 0.40 of
	// 765 between frames and its worst pixel moves 3; not animated, the panel is identical between frames to the
	// byte — 0.00 mean, worst 0. The complaint was a flickering panel, and a still grain cannot flicker.
	pipeline.grainEnabled = dial("grain", 1.1) > 0;
	pipeline.grain.intensity = dial("grain", 1.1);
	pipeline.grain.animated = dial("grainmove", 0) > 0;

	// The creases. The sun, the sky lamp and the sky cube each light a surface as though nothing else in
	// the garden were standing next to it, so a corner and an open field come out the same brightness;
	// this puts the shadow back where the light cannot reach. It is written in `src/occlusion.js`, inside
	// the Villa's own colour chain and ahead of the tone curve — after the bloom, so the bloom still reads the
	// frame as the lights left it — because the SSAO2 in the vendored library is a name with no shader behind
	// it (see that file).
	// It is ON: the master's card has the money for a second pass over the garden, and the creases are
	// the difference between a set of painted boards and a building you could walk into. `?ao=0` takes
	// it off again, and the head of `src/occlusion.js` says what each number was measured on.
	const occlusion = installOcclusion(scene, camera, {
		enabled: dial("ao", 0.75) > 0,
		strength: dial("ao", 0.75),
		radius: dial("aor", 0.33),
		samples: Math.max(3, Math.round(dial("aos", 16))),
		thickness: dial("aot", 0.05),
		bite: dial("aogap", 0.35),
		fadeNear: dial("aonear", 4),
		fadeFar: dial("aofar", 22),
		// `?aodisplay=1` paints the occlusion alone, as a grey picture; `=2` paints the depth of the frame,
		// `=3` the face of every surface, `=4` one metre of depth per band, `=5` the picture the pass has of
		// where it is standing. These are how the pass was checked: a crease shadow you cannot see is
		// impossible to tune, and each of them shows one of the numbers the shader runs on.
		display: Math.min(6, Math.round(dial("aodisplay", 0))),
		// Which way the depth of the frame is lying: -1 or 1. Get it wrong and the shadows come from the
		// other half of the picture, which shows as a smear rather than a crease.
		flipY: dial("aoflip", 1),
		// Which way the depth map's rows run against the frame the pass is painting: -1 turns the map
		// over. Measured with `tools/depthmap.js`, which draws the map on its own.
		mapFlip: dial("aomap", 1),
		// 1 puts the crease pass at the head of the colour chain, before the bloom and the tone curve.
		// Where in the colour chain: 0 ahead of the tone curve (the shipped place), 1 the very head,
		// 2 the very tail. src/occlusion.js says why 0 is the one.
		head: Math.round(dial("aohead", 0)),
		// 0 hands the pass an 8-bit sheet to draw on instead of a float one; see src/occlusion.js.
		hdr: dial("aohdr", 1) > 0,
		// 1 marches the rays over a sheet half the width and half the height of the frame — a quarter of the
		// pixels for an effect that is a soft fan of samples and is read back bilinearly. `?aohalf=0` is the
		// full sheet, which is how the pair was weighed.
		half: dial("aohalf", 1) > 0,
	});
	if (!occlusion.ok) console.error(`the crease shadows did not go in: ${occlusion.why}`);

	// The look is given the address bar's switches rather than reaching for them: the walking is set up in a
	// function of its own and cannot see them, and a click that throws an error inside that function is a click that
	// does half its work and stops.
	//
	// The floor the visitor stands on is not one floor but two: the garden's while they are out in it, and
	// the Museum's tiles while they are standing in the Museum (`src/museum.js`, built further down). The
	// Museum is six metres under the lawn, so the garden's own answer would take a visitor in the museum and
	// set them down on the grass over its roof — the walk is asked once, here, and does not have to know
	// which of the two worlds it is being asked about.
	const footing = {
		heightAt: (x, z) => (museum && museum.inside() ? museum.ground.heightAt(x, z) : ground.heightAt(x, z)),
		free: (x, z) => (museum && museum.inside() ? museum.ground.free(x, z) : ground.free(x, z)),
		streamAt: (x, z) => stream && !(museum && museum.inside()) && stream.footingAt(x, z),
		// And the way out of a place the floor refuses, asked of whichever world the visitor is standing in. A visitor
		// in the Museum can be left inside one of its own keep-off rectangles by a flight that came down in there, the
		// same as out in the garden, so the search has to answer for the tiles as well as for the lawn.
		nearestFree: (x, z) => (museum && museum.inside() ? museum.ground.nearestFree(x, z) : ground.nearestFree(x, z)),
	};
	await advance(71, "Waking the garden");
	const guardian = springSeal(scene, camera, mats, sound, pool, switches, pipeline);
	// The hour is handed to the walking code as a question rather than a number, because the plate's one line says what
	// time of day it is and the day cycle is not built yet at this point in the boot. Asked later, it is answered later.
	const walk = setupWalking(footing, {
		wantLock: dial("lock", 1) > 0,
		hourOf: () => day.hour,
		splash(x, y, z, loud) {
			stream.splash(x, y, z);
			if (sound) sound.play("wade", { x, y, z }, loud);
		},
	});
	const crickets = sound && switches.get("insects") === "1" ? buildCrickets(camera, sound) : null;
	let nightHeld = false;
	// Only the stream runs continuously. The optional crickets make short calls of their own.
	let bedsHeard = false;
	const startBeds = () => {
		if (bedsHeard || !sound.context) return;
		bedsHeard = true;
		if (stream) {
			// A TRICKLE, and a short-armed one. The first attempt at voicing sixty-two metres of water was a
			// synthesised wash heard from twelve metres away in every part of the garden, and it was, in the
			// master's words, the worst sound imaginable — rightly: a noise you cannot locate and cannot walk away
			// from is a fault, not an atmosphere. So the water is recorded droplets, and it is only there when you
			// are standing at the bank, and it is gone when you take three steps back.
				sound.startMurmur({
					name: "trickle",
					file: "trickle",
					loud: LEVEL.trickle,
					near: (p) => stream.distanceTo(p.x, p.z),
					bank: 0.7,
					span: 4.5,
				});
		}
		// No held chorus at the water. One was built — a second, looped recording of tropical frogs
		// bedded under the four animals on the stones — and the master sent it back inside the hour: "really weird
		// sounds around the lake", "high-pitched", and then the word that settles it about the croak they chose
		// themselves: "that sound is holy". The frogs in this garden are the ones in `sounds/frogs-night.mp3`,
		// called animal by animal from the stones, exactly as they were in v0.98.3, and nothing else talks at the
		// water. The trickling stream keeps its own small bed, and `M` takes both.
		// The old cricket loop sounded like running water. Keep the new calls separate and optional.
	};
	if (sound) {
		const arm = (how) => {
			if (!sound.ready) sound.arm(how);
			startBeds();
		};
		const keyHeld = new Set();
		window.addEventListener("pointerdown", () => arm("click"), { passive: true });
		window.addEventListener("keydown", (event) => {
			if (event.code === "KeyM") {
				// One tap, one change of mind, the same rule the flying key follows: a held M would flick the
				// garden in and out of silence forty times a second.
				if (!keyHeld.has("KeyM")) {
					arm("key");
					sound.toggle();
				}
				keyHeld.add("KeyM");
				return;
			}
			arm("key");
		});
		window.addEventListener("keyup", (event) => keyHeld.delete("KeyM"));
		window.addEventListener("blur", () => keyHeld.clear());
	}
	// The butterflies and the cockroach, last of all, so they are not in the pool's mirror: a five
	// centimetre dot baked into a 256-pixel cube of the garden is nothing to see and a thing that ought
	// not to be frozen there in any case. `?bugs=0` leaves them out, which is how they were weighed.
	// Which of the pond's stones a visitor on the bank can actually see, asked now that the garden is
	// standing: see `markPerches` in src/pond.js. The frogs are given this before they are built, so a
	// frog's home stone is a stone somebody sees.
	const perchesSeen = pond.markPerches ? pond.markPerches(scene) : 0;
	if (dial("bugs", 1) > 0) creatures = buildCreatures(scene, mats, ground, {
		roachCm: dial("roach", 14),
		frogCm: dial("frog", 13),
		catCm: dial("cat", 34),
		// How wet it is, for the frogs: they sit out a shower and call in it.
		weather: () => (rain ? rain.wetness : 0),
		visitor: () => camera.position,
		turtleCm: dial("turtle", 20),
		sound,
		// The frogs are given the ear and word of when it is dark, because a croak is a sound and this Villa
		// had never made one before: the throat has been inflating on those stones for forty releases.
		isNight: () => nightHeld,
		perches: pond.perches,
		// The frogs are told where the middle of the water is, how high its surface lies, how to mark a
		// plunge on it, and where the visitor stands — which is the whole of what a frog needs to know about
		// a pond and about a person at the edge of one.
		pond: {
			middle: { x: pond.plan.cx, z: pond.plan.cz },
			waterY: pond.plan.waterY,
			splash: pond.splash,
			visitor: () => camera.position,
		},
	});
	// The sala lantern lights only what it is told to (see above), so the cat is told: it naps in the sala.
	// Away from the sala it is lit like anything else that is not near a lamp, by the sky and the moon.
	if (creatures && salaLantern && creatures.cats.length) {
		const catParts = creatures.cats.flatMap((cat) => cat.root.getChildMeshes(false));
		salaLantern.includedOnlyMeshes = salaLantern.includedOnlyMeshes.concat(catParts);
	}
	// The koi, in the pond. They are built here rather than inside `buildCreatures` because they need the
	// pond's whole plan — its walls, its surface, its floor — and everything else that is alive only needs to
	// know where the ground is. The same `?bugs=0` leaves them out too: they are creatures and not fittings.
	let koi = null;
	if (dial("bugs", 1) > 0) {
		koi = buildKoi(scene, mats, {
			plan: pond.plan,
			middle: { x: pond.plan.cx, z: pond.plan.cz },
			waterY: pond.plan.waterY,
			splash: pond.splash,
			sip: (x, z) => sound && sound.play("wade", { x, y: pond.plan.waterY, z }, 0.22),
			preview: dial("skate", 0) > 0,
			visitor: () => camera.position,
		});
	}
	// Feeding the koi: stand at the pond and tap `K`, and a handful of crumbs lands on the water at the nearest
	// point of it, four metres and a half being as far as a person can reasonably throw. The fish come to it.
	// One tap, one throw: a held key would empty the tin in a second.
	if (koi) {
		const feedHeld = new Set();
		window.addEventListener("keydown", (event) => {
			if (event.code !== "KeyK" || event.repeat || feedHeld.has("KeyK")) return;
			feedHeld.add("KeyK");
			const plan = pond.plan;
			const x = Math.min(plan.x1 - 0.6, Math.max(plan.x0 + 0.6, camera.position.x));
			const z = Math.min(plan.z1 - 0.6, Math.max(plan.z0 + 0.6, camera.position.z));
			if (Math.hypot(camera.position.x - x, camera.position.z - z) < 4.5) koi.feed({ x, z });
		});
		window.addEventListener("keyup", (event) => feedHeld.delete(event.code));
	}
	// The shark in the pool (`src/shark.js`), and the blood it leaves (`src/blood.js`). Built with the other
	// living things and after the pool's mirror, so neither the animal nor a red cloud is baked into the
	// cube the water reflects: a moving thing in a mirror that is rendered once is a thing painted on glass.
	//
	// It is given the pool's own plan, the way to mark a disturbance on its surface, and where the visitor
	// stands, and it is told what a bite is worth: `onBite` is the ONLY thing that may touch the visitor, and
	// what it does is knock the camera and put a red ring at the edges of the sight for a moment. The visitor
	// is not hurt, cannot be hurt, and nothing else about them changes.
	if (dial("shark", 1) > 0) {
		shark = buildShark(scene, mats, {
			...pool.bounds,
			splash: pool.splash,
			visitor: () => pinned || walk.flying() || (museum && museum.inside()) ? null : walk.feet(),
		}, {
			onBite: ({ power }) => {
				// A hard bite is a knock and a red sight; a snap that came up short of the boot is a shake of
				// the head and a pink flush, which is what the visitor can actually see coming at them.
				knock = Math.max(knock, 0.55 + power * 0.45);
				sting = Math.max(sting, 0.35 + power * 0.5);
			},
		});
		if (shadows) {
			const { body, belly, fins } = shark.shark;
			for (const mesh of [body, belly, fins]) {
				mesh.castShadow = true;
				shadows.addShadowCaster(mesh);
			}
		}
	}
	// A stopped clock for the creatures, so a camera can be aimed at a place they are actually in.
	// (`still` itself is asked once, up by the shadow map, and every clock below reads that one.)
	// The two fireflies (`src/fireflies.js`). Built with the other living things and switched off until dark
	// by the day below: a firefly in daylight is not a firefly.
	let fireflies = null;
	if (dial("bugs", 1) > 0) fireflies = buildFireflies(scene, mats, ground);
	// The day (`src/daylight.js`). One number — the hour — moves the sun, the sky's fill, the bounce, the
	// haze, the sky in the mirrors and every lamp in the garden, and it says who of the small living things
	// is awake. A whole day takes `?daylen` seconds — six minutes, so the light is visibly different
	// whenever a visitor looks up from one corner to another — and `?still=1` or `?daylen=0` pins it.
	// The geckos on the villa walls (`src/gecko.js`): four of them, and every one of them on a face with a
	// light behind it or on it. Two are on the outside of the front glass, where a gecko sits against the light
	// of the room and is seen as a shape and two beads — which is how a gecko is actually found at ten at night,
	// and the answer to the master's "discoverable, not obvious". One is on the west wall between the shuttered
	// windows for whoever walks the west path, and one on the east wall over the store room's end.
	let geckos = null;
	if (dial("gecko", 1) > 0 && sound) {
		geckos = buildGeckos(scene, mats, {
			sound,
			spots: [
				{ x: -2.95, y: 2.42, z: -3.9194, face: [0, 0, 1], seed: 11 },
				{ x: 4.25, y: 1.6, z: -3.9194, face: [0, 0, 1], seed: 23 },
				{ x: -6.8806, y: 1.95, z: -6.3, face: [-1, 0, 0], seed: 37 },
				{ x: 7.0256, y: 2.12, z: -6.7, face: [1, 0, 0], seed: 53 },
			],
		});
	}
	// The flying fox sometimes crosses at dusk. ?bat=1 repeats the flight for a closer look.
	const bat = switches.get("bat");
	const dusk = bat === "0" ? null : buildDusk(scene, mats, { preview: bat === "1", still });
	// The bird on the ridge (`src/raven.js`): it comes, it sits, it calls from up there and you hear it before you
	// find it, and every few days of the Villa's own day it drops a gold coin into the yard and the coin is still
	// there when the page is opened again — which is why the day count and where the coins fell are written into
	// `localStorage`, and why `?raven=0` is here for anyone who wants the garden without the bird.
	let raven = null;
	const birdBuilder = switches.get("raven") === "fable" ? buildRavenFable : undefined;
	if (dial("raven", 1) > 0) raven = buildRaven(scene, mats, { ground, sound, birdBuilder });
	// The gun (`src/weapon.js`). It is not on the plate and it is not offered: the Villa is a garden, and the
	// first thing a visitor meets ought to be the garden. It is asked for by typing `g u n`, and the same three
	// letters put it away. `?gun=0` leaves it out of the build for anyone photographing the place without it.
	const weaponStart = scene.meshes.length;
	let gun = null;
	let launcher = null;
	if (dial("gun", 1) > 0) {
		// The rocket launcher (`src/rocket.js`) is built with the gun and lives inside it: `5` while the gun is
		// in your hands swaps the gun for the tube. One switch covers both, because a visitor who has no gun has
		// no use for a launcher either.
		launcher = dial("rocket", 1) > 0 ? buildRocket(scene, mats, { camera, sound, ground, villa: villaParts }) : null;
		gun = buildWeapon(scene, mats, { camera, pool, shark, sound, launcher });
		// `R` already brings the visitor back to where they started. It also puts the house back: the Villa is the
		// work, and a visitor who can take the house apart and not put it back has lost the thing they came to
		// walk in. The listener is a second one and not a line inside the walk's own, because the walk does not
		// know that a launcher exists.
		if (launcher) {
			window.addEventListener("keydown", (event) => {
				if (event.code === "KeyR") launcher.restore();
			});
		}
	}
	// The visitor can carry these and their effects into the gallery.
	const carried = new Set(scene.meshes.slice(weaponStart));
	// The flashlight (`src/flashlight.js`): `F`, and the night becomes a place you can walk in. It is built
	// whether or not there is a gun, because the garden at midnight is the reason to be out in it.
	let flashlight = null;
	if (dial("flash", 1) > 0) {
		flashlight = buildFlashlight(scene);
		const flashHeld = new Set();
		window.addEventListener("keydown", (event) => {
			if (event.code !== "KeyF") return;
			// One tap, one change of mind: a held `F` would stutter the beam forty times a second, which is a
			// seizure and not a signal.
			if (!flashHeld.has("KeyF")) flashlight.toggle();
			flashHeld.add("KeyF");
		});
		window.addEventListener("keyup", (event) => flashHeld.delete("KeyF"));
		window.addEventListener("blur", () => flashHeld.clear());
	}
	if (dial("museum", 1) > 0) {
		await advance(74, "Opening the gallery");
		museum = buildMuseum(scene, mats, { camera, walk, sound, birdBuilder });
		if (switches.has("down")) museum.toggle();
		const keyHeld2 = new Set();
		window.addEventListener("keydown", (event) => {
			if (event.code === "KeyB") {
				// One tap, one journey: a held B would send a visitor up and down forty times a second.
				if (!keyHeld2.has("KeyB")) museum.toggle();
				keyHeld2.add("KeyB");
				return;
			}
			// `R` means back to the start, and the start is upstairs: the walk has already put the camera back
			// by the time this listener runs, so all that is left is to stop lending the visitor its own floor.
			if (event.code === "KeyR" && museum && museum.inside()) museum.leave({ restore: false });
		});
		window.addEventListener("keyup", (event) => keyHeld2.delete("KeyB"));
		window.addEventListener("blur", () => keyHeld2.clear());
	}

	// A garden bollard may not spend one of a surface's eight light chairs on a surface it cannot reach.
	//
	// The library fills every surface's eight chairs (`LIGHT_SLOTS` in src/materials.js) with the eight NEAREST
	// lamps — nearest, not brightest — and a lamp's `range` is not part of that question. So the eight garden lamp
	// posts, switched on, took chairs off things they could not light at all and the Villa went backwards: the
	// money view at half past nine fell from a mean of 40.5 to 38.7 and its black pixels rose from 5.6% to 6.5%.
	// `tools/ask.js` names the theft chair by chair — the terrace's front pier stands 5.7 m from the nearest post,
	// which reaches 5, and lost the moon to a bulb that throws nothing that far, and the sala's main beam, 1.9 m
	// from a post, lost the moon and the sky's fill to a lamp standing under its own shade. `tools/postset.sh`
	// and `tools/postslots.json` are the weighings. Eight more lamps are not worth eight lost moons.
	//
	// The gate is the library's own: `Light.canAffectMesh` reads `includedOnlyMeshes`, and a lamp with a non-empty
	// list is not so much as a candidate for the meshes left out of it. The sala's lantern has used it from the
	// first to keep its light under the pavilion; this is the same instrument aimed at reach and at ownership.
	//
	// Three rules, each one a fact about a bollard and not a knob to turn:
	//
	//   * a mesh is a candidate when its WORLD BOX comes within the lamp's range — the box and not its centre,
	//     because grass directly under a lamp is the whole reason a garden has one, and the lawn is one wide mesh
	//     whose centre is nowhere near any lamp;
	//   * the house is not a candidate. Its walls, glass and terrace band have their own lamps — the festoon, the
	//     room's ceiling pair, the two cases at the back door — and the terrace is one mesh the width of the
	//     building, so a post out on the paving would spend a chair of that single band on the five square metres
	//     at its west end and take the moon off the rest of it;
	//   * neither is the pavilion, for the same reason and with a lantern of its own.
	{
		const house = new Set(villaParts);
		// The world matrices first, and not as a formality. A mesh's WORLD bounding box is what the test below
		// measures, and a mesh built and never yet drawn still has the matrix it was made with — so on the first
		// run of this pass the lamps' own bulbs and shades (and anything else the renderer had not been round to)
		// were sitting at the origin, twelve metres from their own post, and were left out of every list.
		scene.meshes.forEach((m) => m.computeWorldMatrix(true));
		for (const lamp of scene.lights) {
			if (lamp.name.indexOf("lampPostLight") !== 0) continue;
			const at = lamp.getAbsolutePosition();
			const reach = lamp.range;
			lamp.includedOnlyMeshes = scene.meshes.filter((m) => {
				// A mesh with no material is drawn by nothing (`lampBlock` and friends are invisible walk
				// blockers) and a mesh with no bounding box has no surface for a lamp to touch. `isMesh` is not a
				// property this build answers, so neither question is put that way.
				if (!m.material || house.has(m) || /^sala/.test(m.name)) return false;
				const info = m.getBoundingInfo ? m.getBoundingInfo() : null;
				const box = info ? info.boundingBox : null;
				// This build calls the half-size `extendSize` and not `extendes`, so the question is put with the two
				// corners instead: the nearest point of the box, found by clamping the lamp between its corners.
				if (!box || !box.minimumWorld || !box.maximumWorld) return false;
				const mn = box.minimumWorld, mx = box.maximumWorld;
				const dx = Math.max(mn.x - at.x, 0, at.x - mx.x);
				const dy = Math.max(mn.y - at.y, 0, at.y - mx.y);
				const dz = Math.max(mn.z - at.z, 0, at.z - mx.z);
				return Math.hypot(dx, dy, dz) <= reach;
			});
		}
	}

	// A garden bollard may light the animals that walk past it, whatever its list was made from at boot. Those lists above are
	// built from where things STAND then, and the cat goes wherever the visitor goes: at ten at night two of the eight posts
	// could light it (the ones near its cushion) and the rest could not, so a cat crossing the west lawn was moonlit while the
	// paving under it was lamp-lit. This adds only ELIGIBILITY — each surface still takes its own eight nearest lamps.
	if (creatures) {
		const animals = [];
		for (const a of [...creatures.frogs, ...creatures.turtles, ...creatures.cats]) animals.push(...a.root.getChildMeshes(false));
		for (const lamp of scene.lights) {
			if (lamp.name.indexOf("lampPostLight") !== 0 || !lamp.includedOnlyMeshes) continue;
			// Babylon checks every scene mesh each time this list is extended.
			const missing = animals.filter(mesh => !lamp.includedOnlyMeshes.includes(mesh));
			if (missing.length) lamp.includedOnlyMeshes.push(...missing);
		}
	}

	scene.blockMaterialDirtyMechanism = false;

	// The day has to be counted and not merely told, because "every few days" is the whole of the raven's bill and
	// the day clock only knows the hour. It ticks when the hour goes past midnight, and so a page left open
	// overnight gets its coin overnight, which is what a bird would have done.
	let lastHour = startHour;
	await advance(76, "Setting the sun");
	const day = buildDayCycle(scene, {
		newAir: isNewAir,
		sky, light, hemi, bounce, mats,
		// The dry surfaces' mirror and the paint paid back for it, handed to the day so they can fade out at
		// night. `src/materials.js` says what the two numbers are for; `?dryshine=` and `?drylift=` weigh others.
		dryShine: dial("dryshine", DRY_SHINE),
		dryLift: dial("drylift", DRY_LIFT),
		// How far the garden's colours go towards the moon's when the night is up (`MOON_WASH` in
		// src/materials.js). `?moonwash=0` puts the garden's own colours back, which is how it was weighed.
		moonWash: dial("moonwash", MOON_WASH),
		water: mats.water,
		// Materials whose emissive colour stands for daylight — on the water, in the damp earth of the
		// watercourse's banks, and coming through the garden's leaves. None of them has a lamp of its own, so the
		// day cycle takes the borrowed light back when the sun goes; see `sunGlow` in `src/daylight.js`.
		sunGlow: [
			{ mat: mats.pondWater, amount: 0.92 },
			{ mat: mats.streamWater, amount: 0.92 },
			{ mat: mats.streamEarth, amount: 0.92 },
			// The veil is the one surface in the garden that draws all its light from itself (`disableLighting`),
			// so its emissive is not a nudge but the whole of it: taken down to a fifth, it is a dim silver thread
			// under the moon instead of a lit sheet at midnight.
			{ mat: mats.streamFall, amount: 0.8 },
			// The pool's tiles and its wet edge carry an emissive of their own, which in the afternoon stands for
			// the light coming back up off white tiles through a hand's depth of water. Nobody wrote that down at
			// night, and the basin came to half past nine burning on its own: with the water hidden and every lamp
			// in the pool put out, the tiles measured rgb(45,106,134) — L 95, against a sky at 26, on a night with
			// nothing in it but a moon worth two units. Take nine tenths of it back and the fittings in the far
			// wall, which ARE lamps, are left to do the work: a glow that starts at the lamps and dies away from
			// them, which is what a pool at night looks like.
			{ mat: mats.poolTile, amount: 0.9 },
			{ mat: mats.poolWet, amount: 0.9 },
			...[
				"marigold", "lawnStone", "lilyPad", "lilyFlower", "pondSilt", "streamWet", "ripple",
				"koiEye",
				"frogSkin", "frogBelly", "frogLeg", "frogIris", "turtleShell", "turtleSkin",
			]
				.map(name => ({ mat: mats[name], amount: 0 })),
			...(koi ? koi.sunGlow : []),
			...["bush", "bushEdge", "bushLeaf", "palmLeaf", "bananaLeaf", "jungle", "jungleFar", "tuft", "hedge", "hedgeCrest", "lilyHeart"]
				// A leaf's glow is the sun coming through it and bouncing off the leaf behind, so when the sun is
				// gone there is nothing left to give back. It was left at 38% and the garden came out of the night
				// wearing a green self-light: measured at half past nine the shrub in the foreground of the west-lawn
				// stand carried rgb(37,68,25) with no lamp within four metres of it. A frond under a moon still shows
				// its shape, but it shows it by the moon's light and not by its own.
				.map((name) => ({ mat: mats[name], amount: 0.9 })),
		].filter((entry) => entry.mat),
		roomLamps: scene.roomLamps,
		// Every lamp in the garden that is out by day and burning by night: the two cases at the back door
		// (`src/villa.js`). Anything else that wants to burn at night — a lantern on a post, a bulb on a wire —
		// joins this list and the day cycle does the rest.
		nightLamps: scene.nightLamps,
		// The two lanterns on the back wall, as a fraction of their flame. They are the only light on that wall, so
		// this is the dial its black is weighed with (`src/daylight.js`).
		backGain: dial("back", 1),
		poolLights: pool.lights,
		start: startHour,
		daySeconds: still ? 0 : dial("daylen", 360),
		// How wet the garden is, so the day can keep the wet look when it repaints the dry surfaces on the hour.
		wetness: () => (rain ? rain.wetness : 0),
		noFog: switches.has("nofog"),
		// An address-bar dial that names a light beats the table. `?sun=0` has to mean the sun is off at
		// whatever hour the day is standing at — the tools that weigh a light by switching it clean off (the
		// note on `?room=` in src/interior.js, and half the numbers in `NOTES.md`) would otherwise be reading
		// the table and reporting the dial. This was found the hard way: the first noon was measured with
		// `?sun=0` and the glass did not move a single point, because the day was writing the sun back.
		locks: {
			sun: switches.has("sun"),
			hemi: switches.has("hemi"),
			bounce: switches.has("bounce"),
			sky: switches.has("sky"),
			rayl: switches.has("rayl"),
			turb: switches.has("turb"),
			env: switches.has("env"),
		},
		// The two cubemaps, redrawn when the light has moved enough to matter, and how the sky cube is
		// softened for rough surfaces afterwards (`prefilter` is what makes a glossy surface blur its own
		// reflection instead of mirroring it in focus).
		paintClouds: clouds ? (s) => clouds.paint(s) : null,
		// How much cloud the field wears, handed to the day cycle so it can dress the sky's own haze
		// (`src/daylight.js`), which is the only lever that touches the moon's body.
		cloudCover: dial("clouds", 1),
		// How loud that haze is. `?haze=0` is the look that shipped before it, and a fraction of one thins it.
		haze: dial("haze", 1),
		// The far ridge's share of the hour's haze, as a multiplier on `RIDGE_HAZE` (`src/daylight.js`).
		ridgeHaze: dial("ridgehaze", 1),
		refreshSky: () => {
			envCube.render();
			// The sun has moved by the hour's own step, so the shadow map is stale: `refreshRate` may be nought
			// (a still picture) or two, and either way a reset makes the next frame the one it is redrawn on.
			shadowMap.resetRefreshCounter();
		},
		refreshView: (gradual = false) => {
			if (!poolCube) return;
			poolCube.waitFrame = false;
			poolCube.nextFace = gradual ? 0 : 6;
			if (!gradual) poolCube.render();
		},
		prefilter: () => hdrFilter.prefilter(envCube).catch(() => {}),
		// Who is awake. Butterflies by day, cockroaches and fireflies by night (`src/creatures.js`,
		// `src/fireflies.js`), and the frogs are left alone, being amphibious and particular about nothing
		// except being left alone.
		onNight: (isNight) => {
			nightHeld = isNight;
			if (creatures) creatures.night(isNight);
			if (fireflies) fireflies.night(isNight);
			if (geckos) geckos.night(isNight);
		},
	});
	day.set(day.hour);
	const air = isNewAir && !switches.has("nofog") ? lightInAir(scene, camera, shadows, day, {
		flashlight,
		strength: dial("mist", 1),
		samples: Math.max(8, Math.min(64, Math.round(dial("airsamples", 32)))),
	}) : null;
	// The afternoon shower. It follows the visitor, dims the garden while it falls, and leaves a number behind
	// for how wet the ground is: `?rain=1` rains now, `?rain=0` never, and nothing means an afternoon downfall.
	rain = buildRain(scene, {
		camera,
		hourNow: () => day.hour,
		force: dial("rain", -1),
		ground,
		// The two basins, so the rain breaks the water as well as the stone. Each hands over its own rectangle and its own
		// ring; the rain knows nothing else about them.
		waters: [
			{ box: pond.plan, splash: pond.splash },
			{ box: pool.bounds, splash: pool.splash },
		],
	});

	// The visitor's own gardening: four pots on the west deck, planted and watered with two keys. They grow in
	// villa hours, so the day length is handed over: a shorter day grows a plant faster, and a pinned one grows
	// nothing at all, because a plant keeps no clock but the Villa's.
	// `?pots=0` and `?fruit=0` leave them out entirely, which is the convention every other addition here follows (?duck, ?shark,
	// ?stream, ?monk): a thing that cannot be taken away cannot be weighed.
	const wantFruit = dial("fruit", 1) > 0;
	const planting = wantPots ? buildPlanting(scene, mats, { ground, daySeconds: still ? 0 : dial("daylen", 360), shadows }) : null;

	// Bananas on the garden's own plants: they ripen in villa hours, drop, and are picked up with `G`.
	const fruit = wantFruit ? buildFruit(scene, mats, { ground, daySeconds: still ? 0 : dial("daylen", 360), shadows }) : null;

	// The dawn visitor: a monk on his alms round up the south path, out before breakfast and gone by it.
	const visitor = dial("monk", 1) > 0 ? buildVisitor(scene, mats, { ground }) : null;
	// The monk casts from every part of himself. The pots and the bananas hand their parts to the shadow map themselves as they are
	// made (`cast` in src/planting.js and src/fruit.js): the loop that used to stand here passed a MESH to `getChildMeshes`, which
	// answers with its children and not with the mesh, so the pot, its rim, its soil and the baskets cast nothing at all while the
	// plant and the fruit in them did. Measured after the fix: sixteen of sixteen parts and five of five baskets in the list.
	if (shadows && visitor) for (const mesh of visitor.root.getChildMeshes(false)) {
		mesh.receiveShadows = true;
		mesh.castShadow = true; // the flag as well as the list: a rebuild from the flags would otherwise drop him
		shadows.addShadowCaster(mesh);
	}
	{
		const held = new Set();
		window.addEventListener("keydown", (event) => {
			if (event.code !== "KeyG" || event.repeat || held.has("KeyG")) return;
			held.add("KeyG");
			// One key for picking things up: a banana lying on the grass if there is one to hand, and otherwise the flower
			// off a pot that has come into bloom.
			const tookFruit = fruit ? fruit.pick(camera.position.x, camera.position.z) : null;
			if (!tookFruit && planting) {
				const pot = planting.nearest(camera.position.x, camera.position.z);
				if (pot) planting.harvest(pot);
			}
		});
		window.addEventListener("keyup", (event) => held.delete(event.code));
		window.addEventListener("blur", () => held.clear());
	}
	{
		const held = new Set();
		window.addEventListener("keydown", (event) => {
			if (event.repeat || held.has(event.code)) return;
			if (event.code !== "KeyP" && event.code !== "KeyH") return;
			held.add(event.code);
			if (!planting) return;
			const pot = planting.nearest(camera.position.x, camera.position.z);
			if (!pot) return;
			if (event.code === "KeyP") {
				planting.plant(pot);
			} else if (planting.water(pot)) {
				// Water on soil, out of the recording the stream already plays: a real trickle and not a made-up one, at the
				// pot's own place so it is heard where it happens. `trickle` is set quiet as a bed, hence the loudness here.
				if (sound) sound.play("trickle", { x: pot.at.x, y: pot.y + 0.35, z: pot.at.z }, 2.2);
			}
		});
		window.addEventListener("keyup", (event) => held.delete(event.code));
		window.addEventListener("blur", () => held.clear());
	}
	// `?float=1` is for the tools: the camera is pinned exactly where the address bar put it and no key
	// moves it. That is not the visitor's fly mode (`?fly=1`, or space): there the ground stops holding
	// them up, but W A S D still carry them, along the line they are looking.
	if (switches.has("float")) pinned = true;
	if (switches.has("fly")) walk.fly(true);
	if (switches.has("view")) {
		// Five numbers or nothing at all. This used to hand whatever came in straight to `Number` and set the
		// camera with it, and a name — `?view=lampwalk`, the name a standing camera goes by in
		// `tools/cameras.txt` — came out as five NaNs. A camera at NaN does not draw a wrong picture: it draws NO
		// picture, a flat slate with the words over it and nothing on the page to say why. That cost this folder a
		// whole session of blaming the machine for the sandbox refusing to composite, when the sandbox was fine and
		// the address bar was not, so the rule now is: numbers we can use move the visitor, and anything else leaves
		// them on the stand the Villa always opens on, with a line in the log saying what was thrown away.
		const asked = switches.get("view");
		const want = asked.split(",").map(Number);
		if (want.length === 5 && want.every(Number.isFinite)) {
			const [x, y, z, yaw, pitch] = want;
			camera.position.set(x, y, z);
			camera.rotation.set(pitch || 0, yaw || 0, 0);
			// Standing the visitor on the ground, unless the picture wants them exactly where asked.
			if (!pinned) walk.settle();
		} else {
			console.warn(`?view= wants five numbers x,y,z,yaw,pitch; "${asked}" is not five numbers, so the villa is standing where it always opens. Names like "lampwalk" live in tools/cameras.txt and have to be turned into numbers before they get here.`);
		}
	}

	window.addEventListener("resize", () => engine.resize());
	window.addEventListener("error", (event) => reportFailure(event.error || event.message));

	// How wet the ground was when the dry-surface shading was last told about it.
	let wetPainted = 0;
	// Whether the last frame left the day's lamps shaded by a cloud. Outside the loop, because inside it the
	// flag would be born again every frame and the branch that puts the light back would never be reached.
	let litShaded = false;
	// Draw behind the opaque arrival screen. The first draw also bakes the pool cube.
	function draw() {
		engine.beginFrame();
		scene.render();
		engine.endFrame();
	}
	async function warmView() {
		draw();
		await scene.whenReadyAsync();
		draw();
	}

	await advance(80, "Preparing reflections");
	await Promise.all([daylight, recordings]);
	await advance(83, "Preparing the first view");
	await warmView();
	if (museum && !museum.inside()) {
		await advance(86, "Lighting the gallery");
		const position = camera.position.clone();
		const rotation = camera.rotation.clone();
		try {
			camera.position.set(ARRIVAL.x, museum.hall.floorY + 1.6, ARRIVAL.z);
			camera.rotation.set(ARRIVAL.pitch, ARRIVAL.yaw, 0);
			await warmView();
		} finally {
			camera.position.copyFrom(position);
			camera.rotation.copyFrom(rotation);
		}
	}
	await advance(90, "Bringing the water to life");
	await guardian.prepare(decoder, () => raven ? raven.prepare(warmView) : warmView());
	await advance(96, "Settling the light");
	// The gallery is enclosed. Only the walking camera can use these shorter
	// lists. Keep ray picking, reflection cameras and later additions intact.
	if (museum) {
		const gallery = new Set(museum.meshes);
		const outdoors = new Set(scene.meshes.filter(mesh => !gallery.has(mesh) && !carried.has(mesh)));
		const allCandidates = scene.getActiveMeshCandidates.bind(scene);
		function excluding(hidden) {
			const data = scene.meshes.filter(mesh => !hidden.has(mesh));
			return { data, length: data.length };
		}
		let garden, hall;
		const invalidate = () => { garden = hall = null; };
		scene.onNewMeshAddedObservable.add(invalidate);
		scene.onMeshRemovedObservable.add(mesh => {
			gallery.delete(mesh);
			outdoors.delete(mesh);
			invalidate();
		});
		scene.getActiveMeshCandidates = () => {
			if (scene.activeCamera !== camera) return allCandidates();
			if (museum.contains(camera.position)) return hall ??= excluding(outdoors);
			if (museum.inside() || camera.position.y < -1.5) return allCandidates();
			return garden ??= excluding(gallery);
		};

		// The sun cannot reach the hall. Restore the chosen rate on exit,
		// which also forces a fresh shadow map on the first frame outside.
		let indoors = false;
		let rate;
		scene.onBeforeRenderObservable.add(() => {
			const inside = scene.activeCamera === camera && museum.contains(camera.position);
			if (indoors === inside) return;
			indoors = inside;
			if (inside) rate = shadowMap.refreshRate;
			shadowMap.refreshRate = inside ? 0 : rate;
		});
	}
	// Keep the original geometry for picking and damage. The draw and light
	// caches use the WebGL 2 binding rules of the vendored Babylon version.
	if (dial("batch", dial("fold", 1)) > 0 && Engine.Version === "9.30.0" && engine.webGLVersion === 2) {
		occlusion.batches = makeRenderBatches({ scene, villaParts, shadows, pool, pond, poolCube, launcher, camera });
		tuneDraws(scene, camera, shadows);
		tuneLighting(scene, camera, shadows);
		cullGarden(scene, camera, creatures, koi, geckos);
	}
	engine.resize();
	// Moving water uses a different shader from still water. Prepare the
	// view toward the pond with its texture offsets in motion.
	if (!still && !pinned && !museum?.inside()) {
		const yaw = camera.rotation.y;
		try {
			if (creatures) creatures.animate(0, 0);
			pond.animate(1, 0);
			if (stream) stream.animate(1, 0);
			camera.rotation.y = yaw + Math.PI / 2;
			await warmView();
		} finally {
			camera.rotation.y = yaw;
			pond.animate(0, 0);
			if (stream) stream.animate(0, 0);
		}
	}
	await warmView();
	await advance(100, "Welcome");
	scene.onAfterRenderObservable.addOnce(close);
	// The outdoor koi and geckos are absent from the shadow and reflection
	// lists. Keep their movement and calls running, but only bend visible bodies.
	const transform = new BABYLON.Matrix();
	const planes = BABYLON.Frustum.GetPlanes(BABYLON.Matrix.Identity());
	let needPlanes;
	function inView(center, radius) {
		if (museum?.contains(camera.position)) return false;
		if (needPlanes) {
			// Use this step's camera, including a sudden turn or a trip upstairs.
			camera.getViewMatrix().multiplyToRef(camera.getProjectionMatrix(), transform);
			BABYLON.Frustum.GetPlanesToRef(transform, planes);
			needPlanes = false;
		}
		// Leave room for the camera roll applied later in the frame.
		const margin = radius + 0.04 * Vector3.Distance(camera.position, center);
		for (const plane of planes) {
			if (plane.dotCoordinate(center) < -margin) return false;
		}
		return true;
	}
	setFrameRate(engine, switches.get("fps"));
	let firstFrame = true;
	let arrivalPosition = camera.position.clone();
	const arrivalRotation = camera.rotation.clone();
	engine.runRenderLoop(() => {
		const delta = firstFrame ? 0 : engine.getDeltaTime() / 1000;
		firstFrame = false;
		time += delta;
		walk.updateLook(delta);
		if (!pinned) walk.step(delta);
		if (arrivalPosition && (!camera.position.equalsWithEpsilon(arrivalPosition, .01)
			|| !camera.rotation.equalsWithEpsilon(arrivalRotation, .001))) {
			document.body.classList.add("walking");
			arrivalPosition = null;
		}
		guardian.step(delta);
		needPlanes = true;
		for (const door of scene.slidingDoors) {
			if (door.step(delta, camera.position) && shadowMap.refreshRate === 0) shadowMap.resetRefreshCounter();
		}
		if (!still) {
			for (const cloth of scene.curtains) cloth.stir(time, scene.slidingDoors[0].opening);
		}
		// Under `?still=1` the water is frozen too, as everything else is. Measured with the scene otherwise dead
		// still: the pond view moved 29.59% of its pixels between frames and the pool view 4.24%, because the
		// water animates on its own clock and used to be handed the live one whatever the switch said. That is
		// why every frame mean ever taken across the water was noisier than it looked, and why a still postcard
		// from the pond was not quite a postcard.
		pool.animate(still ? 0 : time, still ? 0 : delta);
		// The cloud field slides round the sky, and stands still with everything else under `?still=1`, so a
		// standing picture is the same picture twice.
		if (clouds) clouds.step(still ? 0 : delta);
		// The pond wants the delta as well as the clock: its ripple rings are spent over a span of seconds,
		// and a ring that is never given a delta is a ring that sits on the water for the rest of the day.
		pond.animate(still ? 0 : time, still ? 0 : delta);
		if (stream) stream.animate(still ? 0 : time, still ? 0 : delta);
		if (creatures) creatures.animate(still ? 0 : time, still ? 0 : delta);
		// The ear goes where the eye goes, and the geckos are told where the boots are so they can be shy of
		// them. Both are cheap and both are wrong without the frame they live in.
		if (sound) {
			sound.listen();
			sound.dayMusic(nightHeld, guardian.state !== "rest");
		}
		if (crickets && !still) crickets(day.hour, delta);
		if (geckos) {
			geckos.visit(camera.position);
			geckos.animate(still ? 0 : time, still ? 0 : delta, inView);
		}
		// The raven is told the hour, whether it is dark, whether the hour has just gone past midnight, and how
		// long the Villa has been awake: the first two decide where the bird is, the third pays out a coin and the
		// fourth is the only clock that does not skip when the tab is left in a corner.
		if (raven) {
			const wrapped = day.hour < lastHour - 0.5;
			lastHour = day.hour;
			raven.animate({ delta: still ? 0 : delta, night: !!nightHeld, wrapped, elapsed: time });
		}
		if (dusk) dusk(day.hour, delta, rain ? rain.wetness : 0);
		if (duck) duck.animate(still ? 0 : time);
		if (fireflies) fireflies.animate(still ? 0 : time, still ? 0 : delta);
		// The day goes on whether the small things are frozen or not — unless `?still=1`, which stops it too,
		// because a picture that is drawn twice has to mean the same thing both times.
		if (poolCube) poolCube.refreshFace();
		if (!still) day.advance(delta);
		// The plate's word for the time of day rides the same clock, so it is written here and not only when somebody
		// taps space. When the hour has not crossed into a new word this replaces nothing: see `setNote`.
		walk.sayTheTime();
		if (koi) koi.animate(still ? 0 : time, still ? 0 : delta, inView);
		if (shark) shark.animate(still ? 0 : time, still ? 0 : delta);
		// The gun is the visitor's own action and not one of the animals, so its clock is never stopped: a tool
		// that photographs a spurt on the water does it in a still picture, and a mark that only appears when
		// the day happens to be running would be a mark nobody could aim at.
		if (gun) gun.animate(delta);
		if (launcher) launcher.animate(time, delta);
		if (flashlight) flashlight.step(delta * 1000);
		// The Museum is wound whether or not anybody is standing in it: its animals are alive down there and
		// a visitor arriving by key should find the shark mid-cruise and not frozen at the door.
		if (museum) museum.animate(still ? 0 : time, still ? 0 : delta);
		// A cloud twenty-six metres over the garden shades the garden, and the day knows nothing about it: the
		// sun, the sky's fill and the bounce are all written from the hour alone. So the shade is multiplied in
		// here — after the day has written its numbers and after the cloud has measured itself, and before the
		// frame is drawn — and it is multiplied rather than set, so that `?sun=3` and `?hemi=1` still mean what
		// they say. The sun loses more than the fill does because a cloud stops the sharp light and lets the grey
		// light through: the shadows go soft and the garden stays legible, which is what a cloud does and is not
		// the same thing as a dimmer.
		if (rain) rain.animate(still ? 0 : time, still ? 0 : delta);
		// A wet garden is a glossy one. The dry-surface shading already owns every dry material's shine and paint
		// (`paintDry` in src/materials.js), so the wetness is handed to that same rule and never written anywhere
		// else: it recomputes from the material's own base every time, so asking again cannot drift. Only when it
		// has actually moved, which is a handful of times in a shower.
		const wetNow = rain ? rain.wetness : 0;
		if (air) air.update(still ? 0 : time, wetNow);
		if (lampAir) lampAir.update(day.state.night, wetNow, still ? 0 : time);
		if (Math.abs(wetNow - wetPainted) > 0.05) {
			wetPainted = wetNow;
			paintDry(mats, day.state.night, { shine: DRY_SHINE, lift: DRY_LIFT, wash: MOON_WASH, wet: wetNow });
		}
		if (planting) planting.animate(still ? 0 : delta);
		if (fruit) fruit.animate(still ? 0 : delta);
		if (visitor) {
			// He is enabled only inside his own hour, and a shadow list rebuilt while he is disabled (as `refreshShadowCasters` does)
			// leaves him out of it — so he is put back into the list on every appearance, not once at boot.
			const wasOut = visitor.state.out;
			visitor.animate(day.hour, still ? 0 : delta);
			if (!wasOut && visitor.state.out && shadows) {
				for (const mesh of visitor.root.getChildMeshes(false)) {
					mesh.castShadow = true;
					shadows.addShadowCaster(mesh);
				}
			}
		}
		const under = Math.max(launcher ? launcher.shade : 0, rain ? rain.shade : 0);
		if (under > 0) {
			const wrote = day.state.lamps;
			light.intensity = wrote.sun * (1 - 0.62 * under);
			hemi.intensity = wrote.hemi * (1 - 0.34 * under);
			bounce.intensity = wrote.bounce * (1 - 0.5 * under);
			litShaded = true;
		} else if (litShaded) {
			// And put the day's own numbers back. Without this branch the garden would stay dim after the cloud
			// went, because under `?still=1` the day writes nothing at all and the lamps keep whatever they were
			// last handed.
			const wrote = day.state.lamps;
			light.intensity = wrote.sun;
			hemi.intensity = wrote.hemi;
			bounce.intensity = wrote.bounce;
			litShaded = false;
		}
		// What a bite leaves on the visitor: a roll of the sight that is gone in half a second, and a red
		// ring at the edges of the sight that takes a second and a half to drain out of the picture.
		//
		// The roll is written onto the FRAME and wiped off again in the same frame, and it is never left on the
		// camera at all. It used to be: `knock` set `camera.rotation.z` and a later branch put it back to zero when
		// the counter ran out, and that is a worse arrangement than it sounds. The walk reads its heading out of
		// the camera every frame, so a camera rolled by the animal is a camera that walks the visitor somewhere they
		// did not steer; and a reset that only happens on the frame the counter hits zero is a tilt that can be
		// left behind by anything that eats that frame — a backgrounded tab, a slow frame, an exception, a second
		// bite arriving before the first has finished. So the roll goes on immediately before `scene.render()` and
		// comes off immediately after, whatever the render does, and the only thing the animal is ever allowed to
		// hold is one picture.
		if (knock > 0) knock = Math.max(0, knock - delta * 2.4);
		const jolt = knock > 0 ? Math.sin(time * 44) * 0.03 * knock : 0;
		if (sting > 0 || stingShown) {
			sting = Math.max(0, sting - delta * 0.8);
			stingShown = sting > 0;
			// The vignette multiplies: whatever colour is in it is what the edges of the sight are multiplied BY.
			// So a red flush is made by leaving the red channel alone and taking the other two away, and NOT by
			// painting red into it — the first attempt put red IN the multiplier, which darkened all three and
			// came out as a brown corner five points down. Drained, this is the everyday vignette again, byte for
			// byte, and not something close to it.
			const red = pipeline.imageProcessing.vignetteColor;
			red.r = 0.13 + sting * 0.87;
			red.g = 0.1 * (1 - sting * 0.9);
			red.b = 0.08 * (1 - sting * 0.9);
			pipeline.imageProcessing.vignetteWeight = 1.2 + sting * 1.8;
		}
		const rollWas = camera.rotation.z;
		camera.rotation.z = rollWas + jolt;
		try {
			scene.render();
		} finally {
			camera.rotation.z = rollWas;
		}
	});
	document.body.classList.add("ready");
	// `clouds` is here for `tools/skybands.js`, which reads the hour back off the dome's own material
	// (`mat.painted`, written by `paint` in `src/clouds.js`) to check what elevation the sun stands at.
	// `footing` as well as `ground`, and the two are not the same thing. `ground` is the garden's own ground; the
	// walk is given the `footing`, which asks the garden or the Museum according to where the visitor is standing.
	// A tool that asks `ground` about a place in the Museum is asking the wrong ground and gets an answer about
	// the lawn six metres above — which is how a check of this file came to be written against the wrong floor.
	//
	window.__villa = { guardian, engine, scene, camera, mats, planting, fruit, visitor, sun, sunLight: light, hemi, bounce, ground, footing, walk, pipeline, tone, occlusion, air, rain, creatures, koi, shark, pond, pool, stream, duck, fireflies, day, sound, geckos, raven, gun, launcher, flashlight, museum, clouds };
	guardianPlayer({ guardian, engine, scene, camera, walk, museum, switches, sound });
	// The two numbers a bite leaves, for the tools. Read them to see what the animal left behind; write them to
	// pose a flinch, because a jolt that lasts a third of a second is not something a picture can wait for.
	window.__villa.bite = {
		get knock() { return knock; },
		set knock(value) { knock = value; },
		get sting() { return sting; },
		set sting(value) { sting = value; },
	};
}

/** How the visitor moves: the keys walk, the mouse looks, the ground holds them up — until they fly. */
function setupWalking(ground, { wantLock, hourOf, splash }) {
	const EYE = 1.6; // soles to eye, metres
	const CROUCH_EYE = 0.92;
	const CREEP = 1.65;
	const WALK = 5.5;
	const RUN = 9.5;
	// Flying: a move faster than a run, since on the wing you cross the whole garden and the roof
	// tops as well, and a shift-push on top of that for anyone who wants to reach the jungle belt.
	const FLY = 8;
	const FLY_RUN = 18;
	const FALL = 11; // terminal descent speed, also used when leaving flight
	const GRAVITY = 9.81;
	const SKIN = 0.3; // how close to the ground a flyer may get, so a dive ends at the grass
	const CEILING = 220; // above this the Villa is a stamp and the sky is a smear

	// Whether the ground is holding the visitor up. Space takes that away and gives it back.
	let flying = false;
	let gravity = true;
	let crouched = false;
	let eyeHeight = EYE;

	// The keys are ours, not Babylon's: its keyboard input listens on the canvas, which no browser
	// focuses on its own, and the movement it makes wants a collision engine to consume it.
	const down = new Set();

	// One word on the plate, so a tap of space is answered by something the eye is already on.
	const note = document.querySelector("#plate .note");
	const WALKED_NOTE = "a Thai pool villa";
	const FLOWN_NOTE = "on the wing over the garden";
	// The plate used to end with "half past five", which was true on the day the Villa was written to start at half past
	// five and stopped being true a minute later: a whole day here takes six minutes of real time by design (see the day
	// cycle above), so the sky a visitor looks up at is not the sky the markup was written under. The hour is now said in
	// a word, from the same clock every lamp in the garden reads, and it changes when the day changes rather than every
	// second — a clock racing across the plate would be a stopwatch and not a time of day.
	const timeWords = (hour) =>
		hour >= 19.5 || hour < 4.5 ? "at night" : hour < 6.5 ? "at dawn" : hour < 11 ? "in the morning" : hour < 13 ? "around midday" : hour < 17 ? "in the afternoon" : "at dusk";
	const setNote = () => {
		if (!note) return;
		const text = museum && museum.inside() ? "the natural history gallery" : flying ? FLOWN_NOTE : `${WALKED_NOTE}, ${timeWords(hourOf())}`;
		// Written only when it differs: this is called every frame now, and replacing a text node the same size as the
		// last one costs layout for nothing.
		if (note.textContent !== text) note.textContent = text;
	};

	const MOUSE_SENSITIVITY = 0.0018; // radians per pixel
	const SMOOTHING_SECONDS = 0.032;
	let pendingYaw = 0;
	let pendingPitch = 0;
	let dragging = false;
	let lastX = 0;
	let lastY = 0;
	let lastMove = 0;
	// Ignore jumps when returning to the page or regaining the pointer lock.
	const STALE = 240;
	const clampPitch = (angle) => Math.max(-1.25, Math.min(1.25, angle));

	const look = (dx, dy, pointerType) => {
		if (pointerType === "touch" || pointerType === "pen") {
			camera.rotation.y += dx * 0.0026;
			camera.rotation.x = clampPitch(camera.rotation.x + dy * 0.0026);
			return;
		}
		pendingYaw += dx * MOUSE_SENSITIVITY;
		// Clamp the target so reversing at the pitch limit works immediately.
		pendingPitch = clampPitch(camera.rotation.x + pendingPitch + dy * MOUSE_SENSITIVITY) - camera.rotation.x;
	};

	// Ease through the accumulated motion at the same rate at any frame rate.
	const updateLook = (delta) => {
		if (!pendingYaw && !pendingPitch) return;
		const fraction = Math.abs(pendingYaw) + Math.abs(pendingPitch) < 0.00001
			? 1 : 1 - Math.exp(-delta / SMOOTHING_SECONDS);
		camera.rotation.y += pendingYaw * fraction;
		camera.rotation.x = clampPitch(camera.rotation.x + pendingPitch * fraction);
		pendingYaw *= 1 - fraction;
		pendingPitch *= 1 - fraction;
	};

	const rebase = (event) => {
		lastX = event.clientX;
		lastY = event.clientY;
		lastMove = event.timeStamp || performance.now();
	};

	canvas.addEventListener("pointerdown", (event) => {
		dragging = true;
		rebase(event);
		// THE SIGHT TAKES THE MOUSE, AS AN FPS DOES, and that is the default. The first click on the picture asks
		// the browser for a pointer lock: after it the sight follows the hand with no button held, which is what a
		// person walking a garden with a shark in the pool expects. `?lock=0` puts the old drag-only control back
		// for anyone who would rather keep their cursor.
		//
		// What makes a lock safe to take by default is not the lock, it is the two guards below. A lock can be
		// taken back at any moment without asking — Escape, a backgrounded tab, a browser that simply tires of it —
		// and the movement that arrives in the same instant as such a change is a jump of two hundred pixels, half
		// a turn of the world aimed at the floor, at the exact moment the visitor was trying to walk somewhere. So
		// a movement that comes too soon after another, or across a lock changing hands, is thrown away; and the
		// drag path underneath still works, so a lost lock costs nothing but the habit of holding the button.
		if (wantLock) {
			// `setPointerCapture` throws `InvalidStateError` when the pointer is not in a state to be captured — a
			// synthetic pointer, a pointer already gone, a second request while the browser is still deciding about
			// the first. Measured: the Villa logged `page error: Failed to execute 'setPointerCapture'` and carried
			// on, which is the right OUTCOME and the wrong way to get there. So it is asked for and refused in the
			// same breath, and the lock below is what actually matters.
			try {
				if (canvas.setPointerCapture && canvas.hasPointerCapture && !canvas.hasPointerCapture(event.pointerId)) {
					canvas.setPointerCapture(event.pointerId);
				}
			} catch (error) {
				/* the pointer is not capturable: dragging still works, and the lock does not need it */
			}
			const request = canvas.requestPointerLock || canvas.webkitRequestPointerLock;
			if (request) {
				try {
					const result = request.call(canvas);
					if (result && result.catch) result.catch(() => {});
				} catch (error) {
					/* no pointer lock is fine: dragging still works */
				}
			}
		}
	});

	canvas.addEventListener("pointermove", (event) => {
		const now = event.timeStamp || performance.now();
		const gap = now - lastMove;
		if (document.pointerLockElement === canvas) {
			// Under a lock there are no coordinates to re-base from, only a delta — so a long gap is thrown away
			// instead, which is the same protection stated in the only units this path is given.
			if (gap < STALE) look(event.movementX || 0, event.movementY || 0);
			lastMove = now;
			return;
		}
		if (!dragging) return;
		if (gap < STALE) look(event.clientX - lastX, event.clientY - lastY, event.pointerType);
		rebase(event);
	});

	// Letting go is listened for on the window and not on the canvas, because a person who drags past the edge of
	// the picture and releases there does tell the window about it and does not tell the canvas.
	const stopDrag = () => {
		dragging = false;
	};
	window.addEventListener("pointerup", stopDrag);
	// And when a lock is lost or gained — however it is lost, and the browser never asks — the drag is over
	// whatever the mouse was doing a moment ago, and `lastMove` is zeroed so the first movement across that
	// change is thrown away instead of being read as a swipe across the whole garden.
	const changeHands = () => {
		dragging = false;
		lastMove = 0;
		pendingYaw = 0;
		pendingPitch = 0;
	};
	window.addEventListener("pointercancel", changeHands);
	document.addEventListener("pointerlockchange", changeHands);
	document.addEventListener("pointerlockerror", changeHands);

	const forward = new Vector3(0, 0, 1);
	const right = new Vector3(1, 0, 0);
	let feet = 0;
	let fallSpeed = 0;
	let untilSplash = 0;

	// Count actual travel over the bed. Sampling each collision step also
	// catches a narrow crossing in a single slow frame.
	function wade(oldX, oldZ, speed) {
		const { x, z } = camera.position;
		if (x === oldX && z === oldZ) return;
		const water = ground.streamAt(x, z);
		if (!water || !water.wet || feet > water.lip + 0.03) {
			untilSplash = 0;
			return;
		}
		const stride = crouched ? 0.54 : speed === RUN ? 1.72 : 1.08;
		untilSplash -= Math.hypot(x - oldX, z - oldZ) / stride;
		if (untilSplash <= 0) {
			splash(x, water.waterY, z, crouched ? 0.65 : speed === RUN ? 1.15 : 1);
			untilSplash += 1;
		}
	}

	// The nearest point a person may stand at, for a visitor who has come down inside a keep-off rectangle and cannot
	// walk out of it by asking for one step at a time. See `nearestFree` in src/ground.js for how it came to be needed.
	let wayOut = null;

	// Whether there is nowhere to put a foot within reach of this point. Eight directions, a little over half a metre:
	// a visitor leaning on a wall has the direction leading away from it open, and a visitor inside a keep-off
	// rectangle has all eight refused. Asked only when a step has just been blocked, which is rare.
	const REACH = 0.42;
	function enclosed(ground, x, z) {
		if (ground.free(x, z)) return false;
		for (let i = 0; i < 8; i++) {
			const angle = (i * Math.PI) / 4;
			if (ground.free(x + Math.cos(angle) * REACH, z + Math.sin(angle) * REACH)) return false;
		}
		return true;
	}

	/** Put the visitor down on the ground under them, at once. */
	const settle = () => {
		untilSplash = 0;
		fallSpeed = 0;
		feet = ground.heightAt(camera.position.x, camera.position.z);
		camera.position.y = feet + eyeHeight;
	};
	settle();

	/** Off the ground, or back on it: what the space bar does, and what `?fly=1` did at the start. */
	const changeFlight = (on = !flying) => {
		flying = !!on;
		gravity = !flying;
		untilSplash = 0;
		// Let go of the ground's height wherever in the air the visitor is: on the way back down,
		// `feet` starts there and gravity walks it to the floor.
		crouched = false;
		eyeHeight = EYE;
		feet = camera.position.y - eyeHeight;
		fallSpeed = flying ? 0 : FALL;
		setNote();
		return flying;
	};

	window.addEventListener("keydown", (event) => {
		if (event.code === "Space") {
			// One tap, one change of mind. A key held down repeats, and a repeating space would
			// flick between walking and flying forty times a second.
			if (!down.has("Space")) changeFlight();
			// space would also scroll a page, and there is no page here
			event.preventDefault();
			down.add("Space");
			return;
		}
		if (event.code === "KeyC" && !flying && !event.repeat && !down.has("KeyC")
			&& !event.ctrlKey && !event.metaKey && !event.altKey) {
			crouched = !crouched;
		}
		down.add(event.code);
		if (event.code === "KeyR") {
			changeHands();
			camera.position.copyFrom(START_POSITION);
			camera.rotation.copyFrom(START_LOOK);
			flying = false;
			gravity = true;
			crouched = false;
			eyeHeight = EYE;
			setNote();
			settle();
		}
	});
	window.addEventListener("keyup", (event) => down.delete(event.code));
	window.addEventListener("blur", () => {
		changeHands();
		down.clear();
	});

	const pressed = (codes) => codes.some((code) => down.has(code));

	return {
		settle,
		updateLook,
		// What the plate's quiet line should say right now — the time of day, or the flying note. The render loop
		// asks for it every frame, and `setNote` writes nothing unless the words actually changed.
		sayTheTime: setNote,
		fly: changeFlight,
		flying: () => flying,
		crouched: () => crouched,
		feet: () => ({ x: camera.position.x, y: feet, z: camera.position.z }),
		step(delta) {
			const ahead = pressed(["KeyW", "ArrowUp"]) ? 1 : 0;
			const back = pressed(["KeyS", "ArrowDown"]) ? 1 : 0;
			const rightward = pressed(["KeyD", "ArrowRight"]) ? 1 : 0;
			const leftward = pressed(["KeyA", "ArrowLeft"]) ? 1 : 0;
			const push = new Vector3(rightward - leftward, 0, ahead - back);
			if (push.lengthSquared() > 0) {
				// Walking, the heading comes out of the yaw and from nowhere else: a flat forward and a flat right,
				// both exactly one metre long, whatever the sight is doing. It used to be read off the camera with
				// `getDirectionToRef` and then have its height rubbed off, which was two faults standing in a trench.
				// Rubbing `forward.y` off a vector that was pointing at the roof leaves a stub, and a stub is a step
				// taken at a tenth of the speed — look down at the water, where the shark is, and the walk goes heavy
				// under you. And a direction read off the camera is a direction the camera can bend: anything that
				// rolls the sight, a bite or any future sway, steers the visitor as well.
				if (!flying) {
					forward.set(Math.sin(camera.rotation.y), 0, Math.cos(camera.rotation.y));
					right.set(Math.cos(camera.rotation.y), 0, -Math.sin(camera.rotation.y));
				} else {
					// Flying, the sight line is what you are steered by, up included: look where you want to go and
					// press forward. No new keys for the visitor to remember.
					camera.getDirectionToRef(BABYLON.Axis.Z, forward);
					camera.getDirectionToRef(BABYLON.Axis.X, right);
					right.y = 0;
				}
				const running = down.has("ShiftLeft") || down.has("ShiftRight");
				const walkingSpeed = crouched ? CREEP : running ? RUN : WALK;
				const speed = flying ? (running ? FLY_RUN : FLY) : walkingSpeed;
				const step = (delta * speed) / Math.max(1, push.length());
				const dx = (forward.x * push.z + right.x * push.x) * step;
				const dz = (forward.z * push.z + right.z * push.x) * step;
				if (flying) {
					// Over the garden, the water and the roof. The blockers are walls read as columns
					// that run from the ground up, so a column that stops you at 30 m is not a wall, it
					// is a cage: on the wing the walk's keep-off rectangles are simply let go of.
					camera.position.x += dx;
					camera.position.z += dz;
					camera.position.y += forward.y * push.z * step;
					// Nowhere near the grass, and no orbiting the planet from the edge of space.
					const floor = ground.heightAt(camera.position.x, camera.position.z) + SKIN;
					camera.position.y = Math.min(CEILING, Math.max(floor, camera.position.y));
				} else {
					// Being walked out of a keep-off rectangle the visitor cannot walk out of themselves. This is its own
					// kind of step, and it ignores what the visitor is pressing: they are already somewhere they may not be,
					// and the only thing to do is take them to ground the garden will hold. Doing it only on the frames
					// where a step happened to be blocked was tried and is wrong — the walk direction is free on most
					// frames, so the rescue ran on a few of them and crawled: measured, a visitor at (-26,-22) moved 0.28 m
					// in three and a half seconds of holding W, and eleven enclosed places tested gave none of them out.
					if (wayOut) {
						const ox = wayOut.x - camera.position.x;
						const oz = wayOut.z - camera.position.z;
						const far = Math.hypot(ox, oz);
						// Arrived, and still somewhere the garden refuses: ask again from here rather than standing on
						// a point that turned out to be no way out at all.
						if (far <= step || ground.free(camera.position.x, camera.position.z)) {
							wayOut = ground.free(camera.position.x, camera.position.z) ? null : ground.nearestFree(camera.position.x, camera.position.z);
							if (wayOut && wayOut.distance < 0.001) wayOut = null;
						}
						if (wayOut) {
							const hx = wayOut.x - camera.position.x;
							const hz = wayOut.z - camera.position.z;
							const how = Math.hypot(hx, hz);
							if (how > 0.0001) {
								camera.position.x += (hx / how) * step;
								camera.position.z += (hz / how) * step;
							}
						}
						if (ground.free(camera.position.x, camera.position.z)) wayOut = null;
					} else {
						// The frame's distance, taken in strides and each stride asked of the ground before it is taken.
						// One test of one long step asks only about the place it ENDS, and a frame that took a long time IS a
						// long step: measured, a visitor at (2.4, 11) holding W through a two second hold of the page ended at
						// (2.4, -1.54) — inside the villa's own walls, 12.54 m gone through the building in a single frame.
						// A browser holds itself still for ordinary reasons (the tab goes behind another window, the lid
						// closes, the collector runs, an alert opens), and the visitor in that measurement was walking north
						// the whole time with nothing odd about it. A three second hold covered 17.23 m.
						const STRIDE = 0.3;
						// Strides counted and capped, because a stall of five minutes is not owed a walk across the county.
						// Twenty four of them is 7.2 m in a frame, which is more than a person covers in half a second of
						// running, so no machine that draws more than one frame every two seconds is slowed by this.
						const strides = Math.min(24, Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / STRIDE)));
						let walked = false;
						for (let stride = 0; stride < strides; stride++) {
							// one axis at a time, so a wall slides you along it instead of stopping you
							const { x, z } = camera.position;
							const nx = x + dx / strides;
							const nz = z + dz / strides;
							if (ground.free(nx, camera.position.z)) { camera.position.x = nx; walked = true; }
							if (ground.free(camera.position.x, nz)) { camera.position.z = nz; walked = true; }
							wade(x, z, speed);
						}
						// And when neither is free, ask whether the visitor is ENCLOSED — every point within an arm's
						// reach refused — which is where a flight that came down over a tree belt or the water leaves them.
						// Every step's destination is then inside the same keep-off rectangle, so no step is ever allowed
						// and W can be held forever without moving anything: measured at (-19.4, 11.6), 0.00 m in all four
						// directions with the nearest standable point 1.5 m away.
						//
						// Enclosed, and not merely standing somewhere `free` refuses. `free` pads a wall by half the width
						// of whoever asks — 0.32 m for a visitor — so a person walking up to a wall is standing in refused
						// ground the whole time they are against it, and rescuing on that alone would push them away from
						// any wall they leaned on: measured, holding W into the villa's front for four seconds drifted 0.04 m,
						// which is the wall holding. Someone against a wall always has one direction that is open: the one
						// leading away. Someone inside a belt has none.
						if (!walked && enclosed(ground, camera.position.x, camera.position.z)) {
							wayOut = ground.nearestFree(camera.position.x, camera.position.z);
							if (wayOut && wayOut.distance < 0.001) wayOut = null;
						}
					}
				}
				// Out of it, or never was in: the way out is only worth remembering while it is being used.
				if (wayOut && ground.free(camera.position.x, camera.position.z)) wayOut = null;
			}
			// the ground either holds you up or it does not: ease the height so a step up is not a jump
			if (gravity) {
				const target = ground.heightAt(camera.position.x, camera.position.z);
				if (feet > target) {
					// Walk straight off a ledge at the current horizontal speed. Start the
					// drop from rest and integrate gravity up to the descent speed limit.
					const accelerating = Math.min(delta, (FALL - fallSpeed) / GRAVITY);
					const drop = fallSpeed * accelerating + 0.5 * GRAVITY * accelerating ** 2
						+ FALL * (delta - accelerating);
					feet = Math.max(target, feet - drop);
					fallSpeed = feet === target ? 0 : Math.min(FALL, fallSpeed + GRAVITY * delta);
				} else {
					fallSpeed = 0;
					feet += (target - feet) * (1 - Math.exp(-14 * delta));
				}
				// Bend at the knees independently of falling or climbing a step.
				const stance = crouched ? CROUCH_EYE : EYE;
				eyeHeight += (stance - eyeHeight) * (1 - Math.exp(-12 * delta));
				camera.position.y = feet + eyeHeight;
			}
		},
	};
}
