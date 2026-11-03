// backladder — how far do the back wall's lanterns reach, and what is the wall worth at each setting?
//
// The two lanterns by the back door are the only light on the north face, and the standing complaint about
// that face is a number: a quarter of the `rear` frame is pure black. Two levers answer it — how strong the
// flame is, and how far the light is allowed to travel (`range`; past that distance the library drops the
// lamp to nought, which is why a short range draws a hard-edged pool on the plaster and leaves the rest of
// the wall a board). Both were guesses when they were first set at 11 and 5 m, so this measures them.
//
// One page, one stand, a ladder of settings: the two lamps are found by name, their built strength is
// remembered, and each step writes `built * gain` and `range` and shoots the frame. For each picture this
// prints how much of the frame is pure black, the mean of the wall east of the right-hand lantern (the part
// that is black now), the mean of the wall between the lanterns, the lantern lens itself (a lens that reads
// 255,255,255 is a white dot and not a lamp), the sky strip along the top and the ground strip along the
// bottom — the two strips that must NOT move, because a night whose wall is lit by lifting the whole frame
// has bought nothing.
//
//   node tools/backladder.js                          -> the rear stand at half past nine, the default ladder
//   node tools/backladder.js "0,1.6,-19,0,0.06" 21.5 "1x5,1.5x8,2x12"
//
// A step is `gain x range`, and a third number may be added — `gain x range x falloff` — which is the library's
// own `falloffType` (0 legacy, 1 PBR, 2 identical, 3 classic): how the light thins with distance. It is here
// because the range turned out to do nothing on its own and the only way to find that out was to try the
// distance law behind it.
//
// `still=1` is in the URL on purpose: with the day cycle running it rewrites every lamp from the hour on the
// next frame and the ladder measures the cycle instead of the setting (see `tools/lampgain.js`).
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "fs";

const [viewArg, hourArg, stepsArg] = process.argv.slice(2);
const VIEW = viewArg || "0,1.6,-19,0,0.06";
const HOUR = hourArg || "21.5";
const STEPS = (stepsArg || "1x5,1x1,2x5,2x1").split(",");
const MATCH = "backLanternLight";

// Boxes as fractions of the frame. These belong to the `rear` stand: the wall runs from just under the roof
// line to the plinth, the right-hand lantern sits near the middle of the frame, and the strip along the top
// is the eaves and the sky above the lawn.
const BOXES = {
	"wall east": [0.55, 0.24, 0.85, 0.56],
	"wall between": [0.20, 0.24, 0.40, 0.55],
	"lens right": [0.415, 0.245, 0.435, 0.31],
	"sky strip": [0.0, 0.0, 1.0, 0.14],
	"ground strip": [0.0, 0.60, 1.0, 0.86],
};

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://localhost:8090/villa/index.html?view=${VIEW}&hour=${HOUR}&still=1`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 120000 });
await page.waitForTimeout(9000);

const built = await page.evaluate((m) => {
	const found = window.__villa.scene.lights.filter((l) => l.name.includes(m));
	return { names: found.map((l) => l.name), intensity: found.map((l) => l.intensity), range: found.map((l) => l.range) };
}, MATCH);
if (!built.names.length) { console.log(`no lamp whose name holds "${MATCH}"`); process.exit(1); }
console.log(`hour ${HOUR} from ${VIEW}`);
console.log(`lamps ${built.names.join(", ")} — built strength ${Math.max(...built.intensity)}, built range ${Math.max(...built.range)}\n`);

// The built strength is the flame the hour gave the lamp; the ladder scales that, so a gain of 2 means twice
// what ships, whatever hour is being measured. `range` is set with it because the library drops a point light
// to nought past its range, and the wall has to be inside that distance to be lit at all.
const base = Math.max(...built.intensity);

const apply = (gain, range, falloff) => page.evaluate(([names, base, gain, range, falloff]) => {
	let changed = false;
	for (const l of window.__villa.scene.lights) {
		if (!names.includes(l.name)) continue;
		if (falloff !== null && l.falloffType !== falloff) { l.falloffType = falloff; changed = true; }
		l.range = range;
		l.intensity = base * gain;
		l.setEnabled(base * gain > 0.02);
		// The falloff law sits in the shader's defines, so the meshes have to be told to rebuild.
		if (l._markAllSubMeshesAsLightsDirty) l._markAllSubMeshesAsLightsDirty();
		else if (l.markAsDirty) l.markAsDirty();
	}
	if (changed) window.__villa.scene.resetCachedMaterial(); // the defines changed: every material must be rebuilt
	return window.__villa.scene.lights.filter((l) => names.includes(l.name)).map((l) => `${l.range}m/${l.falloffType}`).join(" ");
}, [built.names, base, gain, range, falloff]);

const report = (file) => {
	const img = PNG.sync.read(fs.readFileSync(file));
	const W = img.width, H = img.height;
	const lum = (i) => (img.data[i] * 0.2126 + img.data[i + 1] * 0.7152 + img.data[i + 2] * 0.0722);
	let black = 0, white = 0, lit = 0;
	for (let i = 0; i < img.data.length; i += 4) {
		const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
		if (lum(i) < 8) black++; // the same yardstick as tools/pixels.js, so these numbers join the standing ones
		if (r > 250 && g > 250 && b > 250) white++;
		if (Math.max(r, g, b) - Math.min(r, g, b) > 12 && lum(i) > 24) lit++;
	}
	const box = ([l, t, rr, b]) => {
		let n = 0, sr = 0, sg = 0, sb = 0, sl = 0, max = 0, blow = 0;
		for (let y = Math.floor(t * H); y < Math.floor(b * H); y++) {
			for (let x = Math.floor(l * W); x < Math.floor(rr * W); x++) {
				const i = (y * W + x) * 4;
				sr += img.data[i]; sg += img.data[i + 1]; sb += img.data[i + 2];
				const v = lum(i);
				sl += v; max = Math.max(max, v);
				if (img.data[i] > 250 && img.data[i + 1] > 250 && img.data[i + 2] > 250) blow++;
				n++;
			}
		}
		return { mean: sl / n, rgb: [sr / n, sg / n, sb / n].map((v) => v.toFixed(0)).join(","), max, blown: (100 * blow) / n };
	};
	const parts = Object.entries(BOXES).map(([k, b]) => {
		const r = box(b);
		return `${k} L${r.mean.toFixed(1)} rgb(${r.rgb}) peak${r.max.toFixed(0)}${r.blown > 0.5 ? ` blown ${r.blown.toFixed(1)}%` : ""}`;
	});
	return `black ${(100 * black / (W * H)).toFixed(1)}%  white ${((100 * white) / (W * H)).toFixed(1)}%  in colour ${((100 * lit) / (W * H)).toFixed(1)}%\n  ${parts.join("\n  ")}`;
};

const out = "pictures/tmp/backladder";
fs.mkdirSync(out, { recursive: true });
for (const step of STEPS) {
	const [gain, range, falloff] = step.split("x").map(Number);
	const now = await apply(gain, range, Number.isFinite(falloff) ? falloff : null);
	// A shader rebuild is not a uniform write: after a falloff change the whole scene has to be recompiled, which
	// is slow in a software renderer, so that step is given its time before the picture is taken.
	await page.waitForTimeout(Number.isFinite(falloff) ? 14000 : 4500);
	const file = `${out}/g${gain}r${range}${Number.isFinite(falloff) ? "f" + falloff : ""}.png`;
	await page.screenshot({ path: file });
	console.log(`--- gain ${gain}  range ${range} m  falloff ${now}`);
	console.log(report(file));
}
await browser.close();
