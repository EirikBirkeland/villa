// tools/shadowfit.js — does the sun's shadow box cover the whole garden, or only part of it?
//
//   node tools/shadowfit.js <view x,y,z,yaw,pitch> <out prefix> [--ortho N] [--minz N] [--maxz N] [--hour H]
//
// Takes the same view twice in one browser: once as the Villa ships it, and once with the sun's shadow
// box set by hand (`light.autoUpdateExtends = false` and a fixed ortho box). Both are measured on the
// same pixels, so the answer is a number and not an impression: if the second picture is darker where a
// roof is overhead, the box the library fits for itself is too small or wrongly placed.
//
//   node tools/shadowfit.js "10.6,2.2,5.4,0,1.45" pictures/tmp-fit --ortho 40
//
// The view is meant to stand somewhere a shadow is owed and not paid — under the sala roof, under a palm.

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
	console.log('usage: node tools/shadowfit.js "<x,y,z,yaw,pitch>" <out prefix> [--ortho N] [--minz N] [--maxz N] [--hour H]');
	process.exit(1);
}
const ortho = Number(flag("ortho", 40));
const minz = Number(flag("minz", 0));
const maxz = Number(flag("maxz", 160));
const hour = flag("hour", "12");

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--hide-scrollbars"],
});
const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
await page.goto(`http://localhost:8090/villa/index.html?view=${view}&hour=${hour}&daylen=0`, { waitUntil: "load", timeout: 120000 });
await page.waitForTimeout(12000);

const shot = async (name, patch) => {
	await page.evaluate(patch);
	await page.waitForTimeout(1500);
	const file = `${prefix}-${name}.png`;
	await page.screenshot({ path: file });
	return file;
};

await shot("asbuilt", `() => {}`);
const info = await page.evaluate(
	([o, z0, z1]) => {
		const { scene } = window.__villa;
		const light = scene.getLightByName("sun");
		light.autoUpdateExtends = false;
		light.orthoLeft = -o;
		light.orthoRight = o;
		light.orthoTop = o;
		light.orthoBottom = -o;
		light.shadowMinZ = z0;
		light.shadowMaxZ = z1;
		const sg = light.getShadowGenerator();
		sg.getShadowMap().refreshRate = 1;
		return { ortho: [light.orthoLeft, light.orthoRight, light.orthoTop, light.orthoBottom], casters: (sg.getShadowMap().renderList || []).length };
	},
	[ortho, minz, maxz]
);
await shot("widen", `() => {}`);
await browser.close();

const mean = (file) => {
	const png = PNG.sync.read(fs.readFileSync(file));
	let sum = 0;
	for (let i = 0; i < png.data.length; i += 4) {
		sum += 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
	}
	return sum / (png.data.length / 4);
};
const a = mean(`${prefix}-asbuilt.png`);
const b = mean(`${prefix}-widen.png`);
console.log(`shadowfit — view ${view} at hour ${hour}`);
console.log(`  as the Villa ships: mean L ${a.toFixed(1)}  (${prefix}-asbuilt.png)`);
console.log(`  with a fixed ${ortho * 2} x ${ortho * 2} box, minZ ${minz} maxZ ${maxz}: mean L ${b.toFixed(1)}  (${prefix}-widen.png)`);
console.log(`  the hand-set box is ${(a - b).toFixed(1)} luminance points ${b < a ? "darker" : "brighter"}`);
console.log(`  ${JSON.stringify(info)}`);
