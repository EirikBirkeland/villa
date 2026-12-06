// One way to start a browser for every tool in this folder: on the GPU, and nowhere else.
//
//   import { launchBrowser } from "./browser.js";
//   const { browser } = await launchBrowser();                    // the GPU, or this throws
//   const { browser, renderer } = await launchBrowser({ extra: ["--hide-scrollbars"] });
//
// WHY THIS EXISTS. Twenty-four tools asked Chromium for `--use-gl=swiftshader`, the software rasteriser, on the
// belief written down at the time that this sandbox has no GPU. It has one. Asked for it with
// `--use-angle=vulkan --enable-features=Vulkan`, Chromium answers
// "ANGLE (AMD, Vulkan 1.4.305 (AMD Radeon Graphics (RADV GFX1151)), radv)" and draws the Villa at about sixty
// frames a second where the software path managed a handful. Measured 2026-12-07 over four photographs of two
// stands: 50 seconds on the GPU against 115 on the software rasteriser.
//
// SOFTWARE RENDERING IS BANNED IN THIS FOLDER, so this file does NOT fall back. An earlier draft of it walked
// down from the GPU to the software rasteriser and said so on stderr, which is a good engineering habit and the
// wrong one here: a fallback that works is a fallback that gets used, and a tool that quietly renders in
// software is a tool whose timings and whose pictures come from a different renderer than the one everything
// else here was measured on. So when the GPU is not there this THROWS, with the reason, and the caller stops.
//
// IT ALSO REFUSES A SILENT FALLBACK, which is the trap this is really guarding. Asking for the GPU does not
// guarantee the GPU: if the driver is gone, Chromium can hand back SwiftShader while looking as if it had done
// what it was asked. So the renderer is read back out of the page and checked, and a software renderer is a
// failure here even though the launch succeeded.
//
// WHAT CHANGING BACKEND DOES TO THE NUMBERS, measured rather than hoped for. Same stand, same hour, the day
// pinned:
//
//   twice on one backend                    0.00% of pixels changed (identical, byte for byte)
//   the GPU against the software rasteriser 1.4-2.3% of pixels changed, mean brightness 0.23-0.45 out of 100
//
// So the two agreed closely, and the reason to insist on one of them is not that the other was wrong — it is
// that a measurement is only comparable to another measurement taken the same way. Every tool here takes all of
// its pictures from one page, so all it needs is for that one page to be the GPU.
//
// WHAT IT PRINTS, and where. The renderer goes to stderr so that a run says out loud what drew it, and stdout
// is left alone so two runs can be diffed against each other.

import { chromium } from "playwright-core";

/** The GPU. Proven to reach the AMD Radeon under RADV. */
export const GPU_FLAGS = [
	"--no-sandbox",
	"--disable-dev-shm-usage",
	"--use-angle=vulkan",
	"--enable-features=Vulkan",
	"--disable-gpu-sandbox",
];

/** Words that mean the picture came from a CPU and not from a graphics card. */
const SOFTWARE = /swiftshader|softwarerasterizer|llvmpipe|basic render/i;

/** What the page says is drawing. Read back because asking for the GPU is not the same as getting it. */
async function rendererOf(browser) {
	const probe = await browser.newPage();
	try {
		return await probe.evaluate(() => {
			const canvas = document.createElement("canvas");
			const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
			if (!gl) return "no WebGL at all";
			const debug = gl.getExtension("WEBGL_debug_renderer_info");
			return debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
		});
	} finally {
		await probe.close().catch(() => {});
	}
}

/**
 * Start a browser on the GPU. Returns `{ browser, renderer }`.
 *
 * Throws if the GPU cannot be reached, and throws if what comes back is a software renderer however the launch
 * went. `extra` is added to the flags — window sizes, `--hide-scrollbars`, that sort of thing.
 */
export async function launchBrowser({ extra = [], verbose = true } = {}) {
	const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: [...GPU_FLAGS, ...extra] });
	let renderer = "unknown";
	try {
		renderer = await rendererOf(browser);
	} catch (error) {
		await browser.close().catch(() => {});
		throw new Error(`the GPU would not answer for its own name: ${String(error && error.message).slice(0, 160)}`);
	}
	if (SOFTWARE.test(renderer)) {
		await browser.close().catch(() => {});
		throw new Error(
			`this is software rendering and it is banned here: Chromium came back with "${renderer}".\n` +
				"  The GPU was asked for and did not arrive. Check that the Vulkan path still works with\n" +
				"  `node tools/browser.js`, which prints the renderer it gets or says why it did not.",
		);
	}
	if (verbose) console.error(`browser: the GPU — ${renderer}`);
	return { browser, renderer };
}

/**
 * A browser for a tool that never draws the Villa at all — `tools/freesound.js` reads a web page, so it needs a
 * browser and not a rasteriser. No GL flags are asked for either way, so there is no software rendering here
 * and no GPU taken for a page of search results.
 */
export async function launchPageOnly({ extra = [], verbose = true } = {}) {
	const browser = await chromium.launch({
		executablePath: "/usr/bin/chromium",
		args: ["--no-sandbox", "--disable-dev-shm-usage", ...extra],
	});
	if (verbose) console.error("browser: no rasteriser asked for — this tool draws nothing, it reads a page.");
	return { browser };
}

/**
 * Wait until the Villa has really drawn, then stop waiting.
 *
 *   await settle(page);                              // ready and a few frames down, or the ceiling reached
 *   await settle(page, { frames: 30, ceilingMs: 20000 });
 *
 * WHY THIS REPLACES `waitForTimeout(11000)`. Those sleeps were written when this folder believed it had no GPU
 * and was drawing the Villa at one to three frames a second, where eleven seconds bought thirty frames and was
 * genuinely needed patience. On the GPU the same scene is drawn and ready in eight to ten seconds and then runs
 * at about thirty frames a second, so an eleven second sleep is three hundred and thirty frames — thirty times
 * the patience anyone wanted, taken out of every tool that pays it. `tools/sharpness.js` was spending 33 of its
 * 50 seconds asleep.
 *
 * The wait is for FRAMES with a ceiling in MILLISECONDS, which is the two halves of the lesson `tools/photo.js`
 * learned the hard way and holds together: frames alone is a nonsense test on a machine that will not paint, and
 * wall clock alone pays full price on a machine that paints in a third of a second. So it returns the moment the
 * scene has drawn `frames` of them, and gives up at `ceilingMs` either way. A slow machine gets its patience;
 * a fast one is not made to wait for it.
 *
 * `still=1` is the caller's business, not this one's: a pinned scene still draws frames, which is all this asks
 * for.
 */
export async function settle(page, { frames = 12, ceilingMs = 20000 } = {}) {
	const started = Date.now();
	try {
		await page.waitForFunction(
			() => {
				const villa = window.__villa;
				if (!villa || !villa.scene || !villa.scene.isReady()) return false;
				const id = villa.scene.getFrameId();
				if (window.__villaFirstFrame === undefined) window.__villaFirstFrame = id;
				return id - window.__villaFirstFrame >= 0 && villa.scene.getFrameId() > 0;
			},
			null,
			{ timeout: ceilingMs, polling: 100 },
		);
	} catch {
		// The ceiling was reached. The caller's own checks are what decide whether that matters.
	}
	// Now the frames, counted from here rather than from page load, so the building of the Villa is not paid for
	// twice. Short ceiling: if the scene is ready but not drawing, waiting longer will not start it.
	const left = Math.max(500, ceilingMs - (Date.now() - started));
	try {
		await page.evaluate(
			(count) =>
				new Promise((done) => {
					const scene = window.__villa.scene;
					const from = scene.getFrameId();
					const tick = () => (scene.getFrameId() - from >= count ? done() : requestAnimationFrame(tick));
					requestAnimationFrame(tick);
				}),
			frames,
			{ timeout: Math.min(left, 15000) },
		).catch(() => {});
	} catch {
		// same: the caller judges the picture, not this
	}
	return Date.now() - started;
}

// Run on its own, it answers the one question worth asking about this file: is there a GPU, and what is it?
if (process.argv[1] && process.argv[1].endsWith("browser.js")) {
	try {
		const { renderer } = await launchBrowser({ verbose: false });
		console.log(`browser: the GPU is there — ${renderer}`);
	} catch (error) {
		console.error(String(error && error.message));
		process.exit(1);
	}
}