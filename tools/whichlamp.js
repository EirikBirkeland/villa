// whichlamp — which lamp is lighting the ground, one at a time, in one browser.
//
//   node tools/whichlamp.js ["x,y,z,yaw,pitch"] [hour]
//
// The night has been complained about four times now as "the lawn is brighter than the sky", and every time
// it was argued about by turning a whole row of the day's table down at once. That cannot say WHICH lamp is
// responsible, and a fix aimed at the wrong one spends light that was doing something else. So: put the hour,
// then put one lamp out, and read the frame, the strip of sky along the top and the strip of ground along the
// bottom. The drop against "as it is" is that lamp's share.
//
// The lamps are taken out by writing nought to the live light AFTER the day has dressed them, which the
// stopped clock (`still=1`, `daylen=0`) allows: with the clock running, the next frame would write the day's
// numbers back and the case would measure nothing.
//
// A case may instead be given on the command line after the hour, as `name=javascript`, e.g.
//
//   node tools/whichlamp.js "2.4,1.74,10.5,3.2,0.06" 21.5 "warm bulbs=for (const l of scene.lights) if (l.diffuse && l.diffuse.r > l.diffuse.b) l.intensity = 0;"
//
// In the JavaScript these names are in scope: `scene`, `day`, `light` (the sun or moon), `hemi` (the sky's
// fill), `bounce`, and `sky`.

import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "node:fs";
import path from "node:path";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const VIEW = process.argv[2] || "2.4,1.74,10.5,3.2,0.06";
const HOUR = Number(process.argv[3] || 21.5);
const EXTRA = process.argv.slice(4).filter((a) => a.includes("="));

const CASES = [
	{ name: "as it is", js: "" },
	{ name: "moon out", js: "light.intensity = 0;" },
	{ name: "fill out", js: "hemi.intensity = 0;" },
	{ name: "bounce out", js: "bounce.intensity = 0;" },
	{ name: "mirrors out", js: "scene.environmentIntensity = 0;" },
	{ name: "lamps out", js: "for (const l of scene.lights) if (l !== light && l !== hemi && l !== bounce) l.intensity = 0;" },
	...EXTRA.map((arg) => ({ name: arg.slice(0, arg.indexOf("=")), js: arg.slice(arg.indexOf("=") + 1) })),
];

const W = Number(process.env.W || 640), H = Number(process.env.H || 400);
// Which build to audit. The standing complaint is about the night this build ships, but it can only be
// weighed against the build that shipped, so the address is a lever and not a constant.
const BASE = process.env.BASE || "http://localhost:8090/villa/index.html";
const OUT = process.env.OUT || "pictures/tmp/whichlamp";
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--hide-scrollbars"],
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on("pageerror", (e) => console.log("PAGEERROR", String(e).split("\n")[0]));
await page.goto(`${BASE}?view=${VIEW}&daylen=0&still=1`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 180000 });
await page.waitForTimeout(7000);

fs.mkdirSync(OUT, { recursive: true });
let base = null;
for (const testCase of CASES) {
	const what = await page.evaluate(([h, js]) => {
		const v = window.__villa;
		v.day.set(h);
		const scene = v.scene;
		const day = v.day;
		const light = v.sunLight;
		const hemi = v.hemi;
		const bounce = v.bounce;
		const sky = scene.getMaterialByName("sky");
		try {
			if (js) eval(js);
		} catch (error) {
			return `case "${js}" failed: ${error.message}`;
		}
		return `${(light.intensity).toFixed(2)}/${(hemi.intensity).toFixed(2)}/${(bounce.intensity).toFixed(2)} at env ${(scene.environmentIntensity).toFixed(3)}`;
	}, [HOUR, testCase.js]);
	if (what.startsWith("case")) console.log(what);
	await page.waitForTimeout(4200);
	const file = path.join(OUT, `lamp-${testCase.name.replace(/\W+/g, "")}.png`);
	await page.screenshot({ path: file });
	const png = PNG.sync.read(fs.readFileSync(file));
	let all = 0, top = 0, ground = 0, topN = 0, groundN = 0, allN = 0, black = 0, groundBlack = 0;
	for (let y = 0; y < png.height; y++) {
		for (let x = 0; x < png.width; x++) {
			const i = (y * png.width + x) * 4;
			const L = lum(png.data[i], png.data[i + 1], png.data[i + 2]);
			all += L; allN++;
			if (L < 5) black++;
			if (y < png.height * 0.2) { top += L; topN++; }
			if (y > png.height * 0.72) { ground += L; groundN++; if (L < 5) groundBlack++; }
		}
	}
	const frame = all / allN, sky = top / topN, sward = ground / groundN;
	if (!base) base = { frame, sky, sward };
	console.log(
		`${testCase.name.padEnd(13)} frame L${frame.toFixed(1)} (${(frame - base.frame >= 0 ? "+" : "") + (frame - base.frame).toFixed(1)})` +
		` sky L${sky.toFixed(1)} | ground L${sward.toFixed(1)} (${(sward - base.sward >= 0 ? "+" : "") + (sward - base.sward).toFixed(1)})` +
		` black in ground ${((100 * groundBlack) / groundN).toFixed(1)}% | sky/ground ${(sky / sward).toFixed(2)} | ${what}`);
}
await browser.close();
