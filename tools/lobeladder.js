// lobeladder — where does the afterglow actually stop? Photograph the same hour at bearings further and
// further round from the gone sun, once per lobe width.
//
//   node tools/lobeladder.js <hour> <lobe> [lobe ...]
//
// The master's complaint is a width, so the answer has to be in degrees: one page, one hour, and the camera
// turned to a list of bearings with the cloud dome's own lobe number rewritten between looks. Only the cloud
// material changes between rows, so every difference in the numbers is cloud and none of it is the sky.
//
// FAN= is a list of bearings to stand at, degrees from north; the Villa's own compass is used, so the sunset's
// bearing is what `tools/cloudprobe.js` prints.

import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "node:fs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const HOUR = Number(process.argv[2]);
const LOBES = process.argv.slice(3).map(Number).filter((v) => !Number.isNaN(v));
if (Number.isNaN(HOUR) || !LOBES.length) {
	console.log('usage: node tools/lobeladder.js <hour> <lobe> [lobe ...]   [FAN="170,140,110,80,50"] [OUT=dir]');
	process.exit(1);
}
const FAN = (process.env.FAN || "170,140,110,80,50").split(",").map(Number);
const OUT = process.env.OUT || "pictures/tmp/lobe";
const W = Number(process.env.W || 480), H = Number(process.env.H || 300);
const PLACE = process.env.PLACE || "2.4,1.74,10.5";
const PITCH = Number(process.env.PITCH || -0.4);
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(`http://localhost:8090/villa/index.html?daylen=0&still=1`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 180000 });
await page.waitForTimeout(7000);
fs.mkdirSync(OUT, { recursive: true });

const [x, y, z] = PLACE.split(",").map(Number);
const sunAz = await page.evaluate((h) => {
	window.__villa.day.set(h);
	return window.__villa.day.state.az;
}, HOUR);
console.log(`hour ${HOUR}: the sun stands at bearing ${sunAz.toFixed(0)}. Mean of the top half of the frame:`);

for (const lobe of LOBES) {
	const row = [];
	for (const bearing of FAN) {
		await page.evaluate(([b, l, p, px, py, pz]) => {
			const cam = window.__villa.scene.activeCamera;
			cam.position.set(px, py, pz);
			// The library's yaw 0 looks south, so a bearing of b degrees is a yaw of 180 - b.
			cam.rotation.set(p, ((180 - b) * Math.PI) / 180, 0);
			window.__villa.scene.getMaterialByName("cloudsMat").setFloat("sunLobe", l);
		}, [bearing, lobe, PITCH, x, y, z]);
		await page.waitForTimeout(3500);
		const file = `${OUT}/l${lobe}-b${bearing}.png`;
		await page.screenshot({ path: file });
		const png = PNG.sync.read(fs.readFileSync(file));
		let s = 0, n = 0;
		for (let j = 0; j < png.height * 0.5; j++) {
			for (let i = 0; i < png.width; i++) {
				const k = (j * png.width + i) * 4;
				s += lum(png.data[k], png.data[k + 1], png.data[k + 2]);
				n++;
			}
		}
		row.push(`${bearing}°(+${Math.round(Math.abs(((bearing - sunAz + 540) % 360) - 180))}°): ${(s / n).toFixed(1)}`);
	}
	console.log(`  lobe ${String(lobe).padEnd(4)} ` + row.join("  "));
}
await browser.close();
