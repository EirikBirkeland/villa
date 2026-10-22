// hourlapse — one stand, one browser, many hours: photograph the same view as the day goes by.
//
//   node tools/hourlapse.js "<x,y,z,yaw,pitch>" <hour> [hour ...]
//
// Why not `tools/photos.sh` with HOUR= for each: that builds the Villa from scratch per picture, half a
// minute each, and a dusk argued over four hours costs four minutes of waiting and four chances for the
// page to come up differently. The day's own setter — the one the clock uses — is on the live page
// (`window.__villa.day`), and it redraws the two mirrors and the prefilter exactly as running the clock
// would. So one page can be walked through 17:30, 18:30 and 19:30 in the time one picture takes.
//
// It prints the mean of the whole frame, of the strip along the top and of the ground, and how much of
// each is pure black, because a dusk that goes wrong goes wrong by the sky falling to black while the
// lawn stays lit. Pictures land in pictures/tmp/ unless OUT= says otherwise.
//
// The camera's own pitch is the other way about from intuition: minus looks up. See tools/hoursweep.js.

import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "node:fs";
import path from "node:path";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const VIEW = process.argv[2] || "2.4,1.74,10.5,3.2,0.06";
const HOURS = process.argv.slice(3).map(Number).filter((h) => !Number.isNaN(h));
if (!HOURS.length) {
	console.log('usage: node tools/hourlapse.js "<x,y,z,yaw,pitch>" <hour> [hour ...]');
	process.exit(1);
}
const W = Number(process.env.W || 640), H = Number(process.env.H || 400);
const OUT = process.env.OUT || "pictures/tmp";
// Which Villa to photograph: the working copy by default, a release by path. A dusk is only a change if it
// is a change against what shipped, so the same hour is worth reading in both.
const BASE = process.env.BASE || "index.html";
// A word of JavaScript run against the sky material after every hour is set, so one look can be asked of two
// settings without editing the Villa: PATCH="sky.mieDirectionalG=0.6" node tools/hourlapse.js ...
//
// The field is frozen (`still=1`): it drifts a third of a degree a second, which is a cloud's width over the
// run of an evening, and two runs of the same hour would else be two different skies.
const PATCH = process.env.PATCH || "";
// Put the dome's own sun at this elevation instead of the hour's, so the afterglow's height can be asked of
// one browser instead of one edit per try. The lamps below stay with the real hour.
const SKYEL = process.env.SKYEL === undefined ? null : Number(process.env.SKYEL);
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(`http://localhost:8090/villa/${BASE}?view=${VIEW}&daylen=0&still=1`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 180000 });
await page.waitForTimeout(7000);

fs.mkdirSync(OUT, { recursive: true });
for (const hour of HOURS) {
	// The day's own setter, which is what the running clock calls: it dresses the lamps, the sky, the
	// clouds and the two mirrors, so the picture is the hour and not a stale reflection of the last one.
	await page.evaluate(([h, patch, skyEl]) => {
		window.__villa.day.set(h);
		const sky = window.__villa.scene.getMaterialByName("sky");
		if (skyEl !== null && !Number.isNaN(skyEl)) {
			const az = (window.__villa.day.state.az * Math.PI) / 180;
			const e = (skyEl * Math.PI) / 180;
			sky.sunPosition.set(Math.sin(az) * Math.cos(e) * sky.distance, Math.sin(e) * sky.distance, -Math.cos(az) * Math.cos(e) * sky.distance);
		}
		if (patch) eval(patch);
	}, [hour, PATCH, SKYEL]);
	await page.waitForTimeout(4200);
	const tag = String(hour).replace(".", "_");
	const file = path.join(OUT, `hl-${tag}.png`);
	await page.screenshot({ path: file });
	const png = PNG.sync.read(fs.readFileSync(file));
	let all = 0, top = 0, ground = 0, topN = 0, groundN = 0, allN = 0, black = 0, topBlack = 0;
	for (let y = 0; y < png.height; y++) {
		for (let x = 0; x < png.width; x++) {
			const i = (y * png.width + x) * 4;
			const L = lum(png.data[i], png.data[i + 1], png.data[i + 2]);
			all += L; allN++;
			if (L < 5) black++;
			if (y < png.height * 0.2) { top += L; topN++; if (L < 5) topBlack++; }
			if (y > png.height * 0.72) { ground += L; groundN++; }
		}
	}
	console.log(
		`hour ${String(hour).padEnd(5)} frame L${(all / allN).toFixed(1)} black ${((100 * black) / allN).toFixed(1)}%` +
		` | sky strip L${(top / topN).toFixed(1)} black ${((100 * topBlack) / topN).toFixed(1)}%` +
		` | ground L${(ground / groundN).toFixed(1)} | sky/ground ${((top / topN) / (ground / groundN)).toFixed(2)}`);
}
await browser.close();
