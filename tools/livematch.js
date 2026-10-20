// tools/livematch.js — put the Villa in a browser, change one thing in the live scene, take the picture twice.
//
//   node tools/livematch.js "<x,y,z,yaw,pitch>" <out prefix> [--hour H] [--patch "js body"]
//
// The first picture is the Villa as it ships. The second is the same camera after the patch has run in
// the page, where `scene`, `BABYLON` and `window.__villa` are in scope. Both are measured on the same
// pixels and the mean luminance of each is printed, so "did that change do anything?" is a number.
//
//   node tools/livematch.js "10.6,2.2,5.4,0,1.45" pictures/tmp-x --patch "
//     const m = scene.getMeshByName('salaRoof'); m.material.backFaceCulling = false;
//   "
//
// This is for asking one question of a live scene that no drawing tool can answer — is that roof casting,
// is that floor receiving, does the shadow lamp's box reach this corner of the garden.

import { chromium } from "playwright-core";
import fs from "node:fs";
import { PNG } from "pngjs";

const argv = process.argv.slice(2);
const view = argv[0];
const prefix = argv[1];
const flag = (name, value) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 ? argv[i + 1] : value;
};
if (!view || !prefix) {
	console.log('usage: node tools/livematch.js "<x,y,z,yaw,pitch>" <out prefix> [--hour H] [--patch "js"] [--label NAME]');
	process.exit(1);
}
const hour = flag("hour", "12");
const patch = flag("patch", "");
const label = flag("label", "patched");

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--hide-scrollbars"],
});
const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
page.on("pageerror", (e) => console.log("PAGEERROR", String(e).split("\n")[0]));
await page.goto(`http://localhost:8090/villa/index.html?view=${view}&hour=${hour}&daylen=0`, {
	waitUntil: "load",
	timeout: 120000,
});
await page.waitForTimeout(12000);

const shot = async (name) => {
	await page.waitForTimeout(1200);
	const file = `${prefix}-${name}.png`;
	await page.screenshot({ path: file });
	return file;
};

await shot("before");
let said = null;
if (patch) {
	said = await page.evaluate(
		(body) => {
			try {
				const { scene } = window.__villa;
				// eslint-disable-next-line no-new-func
				const fn = new Function("scene", "BABYLON", "villa", body);
				const out = fn(scene, window.BABYLON, window.__villa);
				return out === undefined ? null : JSON.stringify(out) ?? "ok";
			} catch (error) {
				return `the patch failed: ${String(error.message || error)}`;
			}
		},
		patch
	);
	await shot(label);
}
await browser.close();

const mean = (file) => {
	const png = PNG.sync.read(fs.readFileSync(file));
	let sum = 0;
	for (let i = 0; i < png.data.length; i += 4) {
		sum += 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
	}
	return sum / (png.data.length / 4);
};
const a = mean(`${prefix}-before.png`);
console.log(`livematch — view ${view} at hour ${hour}`);
console.log(`  as shipped: mean L ${a.toFixed(1)}  (${prefix}-before.png)`);
if (patch) {
	const b = mean(`${prefix}-${label}.png`);
	console.log(`  after the patch (${label}): mean L ${b.toFixed(1)}  (${prefix}-${label}.png)`);
	console.log(`  the patch moved the frame ${(b - a).toFixed(1)} luminance points`);
	if (said) console.log(`  the patch said: ${said}`);
}
