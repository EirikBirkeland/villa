// skysweep — try the sky's own numbers on a live page and photograph what each one paints.
//
//   node tools/skysweep.js <hour> "lum,rayl,turb,mie" ["..."]
//
// One browser, one page, many settings: the sky is four numbers on one material (`luminance`,
// `rayleigh`, `turbidity`, `mieCoefficient`) and the day is pinned (`daylen=0`), so a setting can be
// written and the frame redrawn in a second instead of building the Villa again per try.
//
// A sky is not one colour and a mean over the frame says nothing about it, so each setting is
// photographed up and down the sky — a fan of azimuths (`FAN`) at one elevation (`STAND`) — and for
// every frame it prints the colour near the top of the frame and the colour just above the hills.
//
// Why the two: a dusk that works is gold where the sun went down and blue over your head, and a dusk
// that fails is the same muddy brown all the way round. The two numbers tell you which you have: their
// difference is how much sky there is in the sky, and their hue is what the hour is actually wearing.
//
//   STAND="0,40,60,0.12" FAN="0,1.57,3.14,4.71" node tools/skysweep.js 18.9 "0.24,4.6,2.6,0.002"
//
// The stand is 300 m up with a wide eye, on `float=1` so the ground cannot pick the camera back up: at the
// ground a roof, a palm and the far ridge sit in front of the very band being measured, and the sky is
// then not in most of the frame. Nothing else about the Villa is special here — the same day, the same
// tone curve, the same sky material a visitor sees.

import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "node:fs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const HOUR = Number(process.argv[2] ?? 18.9);
const SETTINGS = process.argv.slice(3);
const STAND = (process.env.STAND || "0,300,0,-0.12").split(",").map(Number);
const FOV = Number(process.env.FOV || 1.15);
const EXP = process.env.EXP ? `&exposure=${process.env.EXP}` : "";
const FAN = (process.env.FAN || "0,1.57,3.14,4.71").split(",").map(Number);
// The address bar's yaw is 0 south and turns west as it grows, so the compass point comes off
// azimuth = 180 - yaw, counted clockwise from north.
const point = (yaw) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
	[Math.round((((180 - (yaw * 180) / Math.PI) % 360) + 360) % 360 / 45) % 8];
const W = 480, H = 300;

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(
	`http://localhost:8090/villa/${process.env.BASE || "index.html"}?view=${STAND.join(",")}&hour=${HOUR}&daylen=0&clouds=0&float=1&fov=${FOV}${EXP}`,
	{ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 180000 });
await page.waitForTimeout(6000);

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const hueName = ([r, g, b]) => {
	if (b > r + 18) return "blue";
	if (r > b + 18) return "warm";
	if (g > r + 10 && g > b + 10) return "green";
	return "grey";
};

for (const set of SETTINGS) {
	// "keep" means: wear what the day's table already wears. Every trial is measured against that, and it is
	// worth having in the tool rather than remembered: the table's own numbers are what ships.
	const [lumV, rayl, turb, mie, el, mieG] = set === "keep" ? [] : set.split(",").map(Number);
	if (set !== "keep") {
		await page.evaluate(([a, b, c, d, e, g]) => {
			const V = window.__villa;
			const sky = V.scene.getMaterialByName("sky");
			sky.luminance = a;
			sky.rayleigh = b;
			sky.turbidity = c;
			sky.mieCoefficient = d;
			if (g !== undefined && !Number.isNaN(g)) sky.mieDirectionalG = g;
			// The sun the sky is drawn with, when a trial wants one different from the hour's own. The day's
			// lamp stays where the hour put it; only the dome's sun moves.
			if (e !== undefined && !Number.isNaN(e)) {
				const az = (V.day.state.az * Math.PI) / 180;
				const elev = (e * Math.PI) / 180;
				sky.sunPosition.set(Math.sin(az) * Math.cos(elev) * sky.distance, Math.sin(elev) * sky.distance, -Math.cos(az) * Math.cos(elev) * sky.distance);
			}
		}, [lumV, rayl, turb, mie, el, mieG]);
	}
	const line = [set === "keep" ? "the day's own numbers                                                            " :
		`lum ${String(lumV).padEnd(6)} rayl ${String(rayl).padEnd(5)} turb ${String(turb).padEnd(4)} mie ${String(mie).padEnd(6)}${el === undefined || Number.isNaN(el) ? "" : ` el ${el}`} `];
	for (const yaw of FAN) {
		const name = point(yaw);
		await page.evaluate((y) => { window.__villa.camera.rotation.y = y; }, yaw);
		await page.waitForTimeout(1800);
		const shot = `/tmp/skysweep-${set.replace(/[^0-9.a-z]/gi, "")}-${name}.png`;
		await page.screenshot({ path: shot });
		const png = PNG.sync.read(fs.readFileSync(shot));
		const band = (from, to) => {
			let r = 0, g = 0, b = 0, n = 0;
			for (let y = Math.floor(H * from); y < Math.floor(H * to); y++) {
				for (let x = 0; x < W; x++) {
					const i = (y * W + x) * 4;
					r += png.data[i]; g += png.data[i + 1]; b += png.data[i + 2]; n++;
				}
			}
			return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
		};
		const high = band(0.02, 0.12);
		const mid = band(0.32, 0.42);
		const low = band(0.62, 0.72);
		line.push(
			`${name}: high rgb(${high.join(",")}) L${lum(...high).toFixed(0)} ${hueName(high)}` +
			` | mid rgb(${mid.join(",")}) L${lum(...mid).toFixed(0)} ${hueName(mid)}` +
			` | low rgb(${low.join(",")}) L${lum(...low).toFixed(0)} ${hueName(low)}`);
	}
	console.log(line.join("\n    "));
}
await browser.close();
