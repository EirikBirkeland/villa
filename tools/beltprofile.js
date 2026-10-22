// beltprofile — how high up the sky does the Belt of Venus actually reach? Answer in degrees and pixels.
//
//   node tools/beltprofile.js [hour] [--base index.html]
//
// The question is a shape and not a number: a band that touches the line and dies at twenty degrees is a
// sunset, and a wash that climbs to the zenith is the whole sky wearing a colour. So this stands one camera
// in the air on the ANTI-solar bearing — the compass point opposite wherever the sun went — and reads the sky
// at a ladder of elevations, and it does it twice: in the working copy and in a release, at the same hour,
// with the field frozen so the cloud is the same picture in both. The difference between the two columns at
// each elevation is the belt's own contribution there, cloud and all, which is the only honest way to weigh
// a term that is drawn on the same dome as the cloud.
//
// Why the camera goes up 300 m (`float=1`, so nothing picks it back up): at a standing eye the far ridge, the
// palms and the roofs stand in front of the lowest ten degrees of sky, which is exactly where the question
// is being asked. Nothing else is unusual — the same day, the same tone curve, the same dome.
//
// Each reading is the middle of the frame, a hand's width across, so it is that elevation and not its
// neighbours: the eye angle is left wide (1.15 radians) but the patch is small.

import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "node:fs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const HOUR = Number(process.argv[2] ?? 19.1);
const flag = (name, dflt) => {
	const i = process.argv.indexOf(name);
	return i < 0 ? dflt : process.argv.splice(i, 2)[1];
};
const BASES = flag("--base", "index.html,releases/v0.139.0/index.html").split(",");
const ELS = (process.env.ELS || "-1,2,5,9,14,20,27,35,45,60,75").split(",").map(Number);
// FAN asks the other half of the shape: one elevation (`HIGH`, degrees up) and a ladder of COMPASS bearings in
// degrees from north, so the question "is it a band along the line or a wash across the quarter?" is answered
// by the same two builds subtracted from one another.
const FAN = process.env.FAN ? process.env.FAN.split(",").map(Number) : null;
const HIGH = Number(process.env.HIGH || 9);
const OUT = process.env.OUT || "pictures/tmp/beltprofile";
const W = 480, H = 300;
const PATCH = 30;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
fs.mkdirSync(OUT, { recursive: true });
const runs = {};
let antiAz = null;
let steps = null;

for (const base of BASES) {
	const page = await browser.newPage({ viewport: { width: W, height: H } });
	await page.goto(
		`http://localhost:8090/villa/${base}?view=0,300,0,0,0&hour=${HOUR}&daylen=0&still=1&float=1&fov=1.15${process.env.EXTRA || ""}`,
		{ waitUntil: "domcontentloaded" });
	await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 180000 });
	await page.waitForTimeout(7000);
	antiAz = await page.evaluate((h) => {
		window.__villa.day.set(h);
		return window.__villa.day.state.az;
	}, HOUR);
	// The anti-solar bearing: opposite wherever the hour's sun stands. In the library's yaw, 0 is south and the
	// numbers grow towards west, so a bearing of b degrees is a yaw of (180 - b) — and a bearing of az+180 is
	// therefore a yaw of minus az.
	const yawOf = (bearing) => (((180 - bearing) * Math.PI) / 180);
	steps = FAN
		? FAN.map((b) => [b, HIGH])
		: ELS.map((el) => [antiAz + 180, el]);
	runs[base] = {};
	for (const [bearing, el] of steps) {
		await page.evaluate(([y, p]) => {
			const cam = window.__villa.scene.activeCamera;
			cam.rotation.set(-p * Math.PI / 180, y, 0);
		}, [yawOf(bearing), el]);
		await page.waitForTimeout(2600);
		const file = `${OUT}/${base.replace(/[^\w]/g, "_")}-${Math.round(bearing)}-${el}.png`;
		await page.screenshot({ path: file });
		const png = PNG.sync.read(fs.readFileSync(file));
		let r = 0, g = 0, b = 0, n = 0;
		const x0 = Math.round((png.width - PATCH) / 2), y0 = Math.round((png.height - PATCH) / 2);
		for (let y = y0; y < y0 + PATCH; y++) {
			for (let x = x0; x < x0 + PATCH; x++) {
				const i = (y * png.width + x) * 4;
				r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; n++;
			}
		}
		runs[base][`${Math.round(bearing)}-${el}`] = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
	}
	await page.close();
}
await browser.close();

const [now, before] = BASES;
if (FAN) {
	const anti = Math.round((steps && steps[0] && steps[0][0]) || 0);
	console.log(`hour ${HOUR}, ${HIGH} degrees up, sweeping the compass. Mean of a ${PATCH}px patch dead centre:`);
	for (const [bearing] of steps) {
		const a = runs[now][`${Math.round(bearing)}-${HIGH}`], b2 = runs[before][`${Math.round(bearing)}-${HIGH}`];
		if (!a || !b2) continue;
		const away = Math.round(Math.abs((((bearing - anti + 540) % 360) - 180)));
		console.log(
			`  bearing ${String(Math.round(bearing)).padStart(3)} (${String(away).padStart(3)} deg round from the anti-solar point)  ` +
			`now ${a.join(",").padEnd(11)} L${lum(...a).toFixed(1).padStart(5)}   released ${b2.join(",").padEnd(11)} L${lum(...b2).toFixed(1).padStart(5)}   +${(lum(...a) - lum(...b2)).toFixed(1)}`);
	}
} else {
	console.log(`hour ${HOUR}, on the anti-solar bearing. Mean of a ${PATCH}px patch dead centre of the frame:`);
	console.log("  deg up    now rgb (L)         released rgb (L)      the belt's own share");
	for (const el of ELS) {
		const a = runs[now][`${Math.round(antiAz + 180)}-${el}`], b2 = runs[before][`${Math.round(antiAz + 180)}-${el}`];
		if (!a || !b2) continue;
		const la = lum(...a), lb = lum(...b2);
		console.log(
			`  ${String(el).padStart(5)}    ${a.join(",").padEnd(12)}(${la.toFixed(1).padStart(5)})  ` +
			`${b2.join(",").padEnd(12)}(${lb.toFixed(1).padStart(5)})   +${(la - lb).toFixed(1)}`);
	}
}
