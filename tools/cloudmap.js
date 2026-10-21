// cloudmap — the painted sky, off the live page and into a picture.
//
// The cloud dome is a canvas (src/clouds.js): 360 degrees of compass across, 180 of elevation down, with
// the shading in its colour and the coverage in its alpha. None of that is visible in a screenshot — you see
// what it paints, not what it is — and when the sky comes out wrong the only way to find out why is to look
// at the map itself. This opens the Villa in the same browser that paints it, takes the canvas off the live
// material, shrinks it, and writes two pictures: the map as it stands, and the map laid on a mid-grey so an
// alpha channel can be seen as shape.
//
//   node tools/cloudmap.js pictures/tmp/cloudmap.png
//   node tools/cloudmap.js out.png "?clouds=0.5&cloudseed=11"      the same dials the Villa takes
//   node tools/cloudmap.js out.png --full                          no shrink: 2048x1024
//
// It also prints what the canvas is made of: how much of it is cloud, and what the colour and the alpha
// actually are where there is cloud — the numbers that say whether a black sky in the picture is a black
// canvas or a material that is throwing the colour away.

import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import { PNG } from "pngjs";

const out = process.argv[2];
const argDials = process.argv[3] && process.argv[3].startsWith("-") ? "" : process.argv[3] || "";
const full = process.argv.includes("--full");
if (!out) {
	console.log('usage: node tools/cloudmap.js <out.png> ["&clouds=0.5"] [--full]');
	process.exit(1);
}

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--hide-scrollbars"],
});
const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
page.on("pageerror", (e) => console.log("PAGEERROR", String(e).split("\n")[0]));
await page.goto(`http://localhost:8090/villa/index.html?daylen=0${argDials}`, { waitUntil: "load", timeout: 120000 });
await page.waitForTimeout(9000);

const got = await page.evaluate(async (small) => {
	const scene = window.__villa && window.__villa.scene;
	const m = scene && scene.getMeshByName("clouds");
	if (!m) return { error: "no cloud dome in the scene" };
	// The map is built from bytes and handed to the card as bytes, because a 2D canvas premultiplies and turns
	// every empty (white, zero-alpha) texel black — and the mip chain then paints the clouds with that black.
	// So this asks `src/clouds.js` for the bytes it painted and puts them on a canvas here, rather than
	// prising a canvas out of the material (there isn't one).
	const q = new URLSearchParams(location.search);
	const map = await (import("/villa/src/clouds.js")).then((c) =>
		c.cloudBytes({
			seed: Number(q.get("cloudseed") ?? 7),
			cover: q.get("clouds") === null ? 1 : Number(q.get("clouds")),
		})
	);
	const w = map.width;
	const h = map.height;
	const d = map.data;
	const srcCanvas = document.createElement("canvas");
	srcCanvas.width = w;
	srcCanvas.height = h;
	{
		const c2 = srcCanvas.getContext("2d", { willReadFrequently: true });
		const img = c2.createImageData(w, h);
		img.data.set(d);
		c2.putImageData(img, 0, 0);
	}
	// Statistics over the whole map: how much is cloud, and what the two channels say where there is.
	let cloud = 0;
	let alphaSum = 0;
	let rgbSum = 0;
	let rgbMax = 0;
	let rgbMin = 255;
	for (let i = 0; i < d.length; i += 4) {
		const a = d[i + 3];
		if (a > 3) {
			cloud++;
			alphaSum += a;
			const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
			rgbSum += l;
			if (l > rgbMax) rgbMax = l;
			if (l < rgbMin) rgbMin = l;
		}
	}
	// And the picture: shrunk with the browser's own resampler, because 2048x1024 of base64 is a lot to
	// carry across the wire and the question is shape, not texel.
	const outW = Math.max(1, Math.round(w / small));
	const outH = Math.max(1, Math.round(h / small));
	const canvas = document.createElement("canvas");
	canvas.width = outW;
	canvas.height = outH;
	const ctx = canvas.getContext("2d");
	ctx.clearRect(0, 0, outW, outH);
	ctx.drawImage(srcCanvas, 0, 0, outW, outH);
	return {
		w,
		h,
		outW,
		outH,
		png: canvas.toDataURL("image/png").split(",")[1],
		pct: ((100 * cloud) / (w * h)).toFixed(1),
		alpha: cloud ? (alphaSum / cloud / 255).toFixed(2) : "0",
		rgb: cloud ? (rgbSum / cloud).toFixed(0) : "0",
		rgbMin: cloud ? rgbMin : 0,
		rgbMax,
		dials: window.location.search,
	};
}, full ? 1 : 2);

await browser.close();
if (got.error) {
	console.log(`cloudmap — ${got.error}`);
	process.exit(1);
}

const png = PNG.sync.read(Buffer.from(got.png, "base64"));
writeFileSync(out, PNG.sync.write(png));
// The same map laid over grey, so the alpha can be seen as a shape and not as a number.
const sheet = new PNG({ width: png.width, height: png.height });
for (let i = 0; i < sheet.data.length; i += 4) {
	const a = png.data[i + 3] / 255;
	for (let c = 0; c < 3; c++) sheet.data[i + c] = Math.round(96 * (1 - a) + png.data[i + c] * a);
	sheet.data[i + 3] = 255;
}
const over = out.replace(/\.png$/, "-over.png");
writeFileSync(over, PNG.sync.write(sheet));

console.log(`cloudmap — ${got.w}x${got.h} from "${got.dials}"`);
console.log(`  cloud: ${got.pct}% of the sky, mean alpha ${got.alpha}, mean colour ${got.rgb} (from ${got.rgbMin} to ${got.rgbMax})`);
console.log(`  picture: ${out} (${png.width}x${png.height}) and ${over}`);
