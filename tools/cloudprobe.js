// cloudprobe — read what the cloud dome was last told, and say where it is looking.
//
//   node tools/cloudprobe.js <hour> [hour ...]
//
// A dusk that will not change is usually a number that never arrived, and a hand-written shader keeps what it
// is given in a uniform buffer that JavaScript cannot read back. So `paint` in `src/clouds.js` writes the
// numbers it computed onto the material as well, and this is what asks for them. It prints the bearing the
// camera is pointed at too, so a picture can be labelled "looking at the glow" or "away from it".
//
// The camera is the standing one unless VIEW= says otherwise: VIEW="x,y,z,yaw,pitch".

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const HOURS = process.argv.slice(2).map(Number).filter((h) => !Number.isNaN(h));
if (!HOURS.length) {
	console.log('usage: node tools/cloudprobe.js <hour> [hour ...]   [VIEW="x,y,z,yaw,pitch"] [BASE=...]');
	process.exit(1);
}
const VIEW = process.env.VIEW || "6,1.6,13,0.27,-0.45";
const BASE = process.env.BASE || "index.html";

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
await page.goto(`http://localhost:8090/villa/${BASE}?view=${VIEW}&daylen=0`, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 180000 });
await page.waitForTimeout(7000);

for (const hour of HOURS) {
	const report = await page.evaluate((h) => {
		const scene = window.__villa.scene;
		window.__villa.day.set(h);
		const mat = scene.getMaterialByName("cloudsMat");
		const v = (mat && mat.painted) || {};
		const num = (x, d) => (typeof x === "number" ? x.toFixed(d) : "none");
		const cam = scene.activeCamera;
		// The library's yaw 0 looks down -z, which this Villa calls north, and grows towards east.
		const bearing = cam ? ((cam.rotation.y * 180) / Math.PI + 360) % 360 : 0;
		return {
			hour: num(v.hour, 2),
			el: num(v.el, 1),
			az: num(v.az, 0),
			lum: num(v.lum, 3),
			night: num(v.night, 2),
			bearing: num(bearing, 0),
			numbers: `w ${num(v.w, 2)}  gather ${num(v.gather, 3)}  to the lobe ${num(v.given, 3)}  tint ${num(v.bright, 3)}  under ${num(v.under, 3)}  belt ${num(v.beltLoud, 3)}  wash ${num(v.washLoud, 3)}`,
		};
	}, hour);
	console.log(
		`hour ${String(hour).padEnd(5)} sky-hour ${report.hour}  sun el ${report.el} az ${report.az}  night ${report.night}  | camera bears ${report.bearing}` +
		`\n  ${report.numbers}`);
}
await browser.close();
