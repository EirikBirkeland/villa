// meshspread — what the browser paints ONE surface as, and nothing else.
//
// Every other picture tool measures a rectangle of the frame, and for a thin band — the far rank of the
// belt is forty pixels tall in the standing west view, and the hedge in front of it is fifty — a rectangle
// of the frame is mostly something else: a banana leaf, a palm, the sala's roof. `tools/ridgeprobe.js` can
// only answer where the band is the whole width of a window, and it is not.
//
// This picks the frame on a grid, throws away every point that is not the material asked for, and prints the
// numbers for what is left: the mean colour, the luminance, how far the bytes run from pixel to neighbour,
// and how far the block means run across it — which is the difference between a surface with heads and
// flanks in it and one flat plate with grain on it. The count and the share of the frame come out too, so a
// change that hides the band behind something else cannot pass as a change of pattern.
//
//   node tools/meshspread.js west jungleFar
//   node tools/meshspread.js home lawn 1500,180,1750,600      -- inside a rectangle only
//   node tools/meshspread.js west jungleFar --step 6 --out pictures/x.png
//
// The view is a name in tools/cameras.txt or a raw x,y,z,yaw,pitch. The grid step is in window pixels; a
// pick costs a scene ray, so eight is the default and four is already about ninety thousand rays.

import fs from "node:fs";
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const flags = [
	"--no-sandbox",
	"--disable-dev-shm-usage",
	"--use-angle=vulkan",
	"--enable-features=Vulkan",
	"--ignore-gpu-blocklist",
	"--hide-scrollbars",
];

const argv = process.argv.slice(2);
const readFlag = (name, dflt) => {
	const i = argv.indexOf(`--${name}`);
	return i < 0 ? dflt : argv.splice(i, 2)[1];
};
const viewArg = argv[0];
const matArg = argv[1];
const boxArg = argv[2] || "";
const out = readFlag("out", "");
const width = Number(readFlag("width", "1280"));
const height = Number(readFlag("height", "720"));
const step = Number(readFlag("step", "8"));
const wait = Number(readFlag("wait", "14000"));
// Which build to look at. A copy under `releases/` is a whole Villa of its own, so a released version can be
// measured against the working tree with `--base http://localhost:8090/villa/releases/v0.134.0/`.
const base = readFlag("base", "http://localhost:8090/villa/");
// JavaScript to run in the live page before the picture is taken, with `scene`, `BABYLON` and
// `window.__villa` in scope — the same service `tools/livematch.js` offers, so a surface can be asked how
// much of its pixel is its own pattern and how much is light and haze it cannot control.
const patch = readFlag("patch", "");

if (!viewArg || !matArg) {
	console.log("usage: node tools/meshspread.js <view name or x,y,z,yaw,pitch> <material> [x0,y0,x1,y1] [--step n] [--out file.png]");
	process.exit(1);
}

const cameras = fs
	.readFileSync(new URL("cameras.txt", import.meta.url), "utf8")
	.split("\n")
	.map((line) => line.trim())
	.filter((line) => line && !line.startsWith("#"))
	.map((line) => line.split(/\s+/));
const found = cameras.find((parts) => parts[0] === viewArg);
const spec = found ? found[1] : viewArg;
const extra = found && found[3] && found[3] !== "-" ? `&${found[3]}` : "";
const url = `${base}index.html?view=${spec}${found && found[2] !== "-" ? `&fov=${found[2]}` : ""}${extra}&float=1`;

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: [...flags, `--window-size=${width},${height}`] });
const page = await browser.newPage();
await (await page.context().newCDPSession(page)).send("Network.setCacheDisabled", { cacheDisabled: true });
await page.setViewportSize({ width, height });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(url, { waitUntil: "load", timeout: 120000 });
await new Promise((resolve) => setTimeout(resolve, wait));
if (patch) {
	const said = await page.evaluate(
		(body) => {
			try {
				// eslint-disable-next-line no-new-func
				const fn = new Function("scene", "BABYLON", "villa", body);
				const out = fn(window.__villa.scene, window.BABYLON, window.__villa);
				return out === undefined ? null : (JSON.stringify(out) ?? "ok");
			} catch (error) {
				return `the patch failed: ${String(error.message || error)}`;
			}
		},
		patch,
	);
	if (said) console.log(`  the patch said: ${said}`);
	// The frame has to be drawn again before the picture can show what the patch did. Software WebGL runs this
	// page at a few frames a second and the drawing buffer is not preserved, so a screenshot taken straight
	// after a patch photographs the frame that was already up — which is how one patch looks like it did
	// nothing when it moved every pixel of the surface asked about.
	await new Promise((resolve) => setTimeout(resolve, 5000));
}

const buffer = await page.screenshot();
fs.writeFileSync(out || "pictures/tmp/meshspread.png", buffer);

const hits = await page.evaluate(
	({ mat, step }) => {
		const { scene, engine } = window.__villa;
		const sx = engine.getRenderWidth() / window.innerWidth;
		const sy = engine.getRenderHeight() / window.innerHeight;
		const keep = [];
		for (let y = step / 2; y < window.innerHeight; y += step) {
			for (let x = step / 2; x < window.innerWidth; x += step) {
				const hit = scene.pick(x * sx, y * sy, (mesh) => mesh.isEnabled() && mesh.isVisible);
				if (!hit || !hit.hit || !hit.pickedMesh) continue;
				const m = hit.pickedMesh.material;
				if (!m || m.name !== mat) continue;
				keep.push([Math.floor(x), Math.floor(y)]);
			}
		}
		return keep;
	},
	{ mat: matArg, step },
);

const png = PNG.sync.read(buffer);
const scale = png.width / width;
const box = boxArg.split(",").map(Number);
const useBox = box.length === 4 && box.every(Number.isFinite);
const lit = (o) => 0.2126 * png.data[o] + 0.7152 * png.data[o + 1] + 0.0722 * png.data[o + 2];

const sum = [0, 0, 0];
const lights = [];
const cells = new Map();
let n = 0;
let low = Infinity;
let high = -Infinity;
for (const [x, y] of hits) {
	const px = Math.round(x * scale);
	const py = Math.round(y * scale);
	if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue;
	if (useBox && (px < box[0] || px > box[2] || py < box[1] || py > box[3])) continue;
	const o = (png.width * py + px) << 2;
	const l = lit(o);
	if (l < low) low = l;
	if (l > high) high = l;
	sum[0] += png.data[o];
	sum[1] += png.data[o + 1];
	sum[2] += png.data[o + 2];
	lights.push(l);
	n++;
	// Block means across the surface, at twenty-four picture pixels — about the size of one crown of the far
	// rank as it stands, which is the scale a head has to survive at.
	const key = `${Math.floor(px / 24)},${Math.floor(py / 24)}`;
	const cell = cells.get(key) || [0, 0, 0, 0];
	cell[0] += png.data[o];
	cell[1] += png.data[o + 1];
	cell[2] += png.data[o + 2];
	cell[3]++;
	cells.set(key, cell);
}
if (!n) {
	console.log(`${matArg}: nothing in ${url} — no pixel of that material was hit on a ${step} px grid`);
	await browser.close();
	process.exit(0);
}
const mean = sum.map((v) => v / n);
const light = lights.reduce((a, b) => a + b, 0) / n;
const sd = (values) => {
	const m = values.reduce((a, b) => a + b, 0) / values.length;
	return Math.sqrt(values.reduce((a, b) => a + (b - m) * (b - m), 0) / values.length);
};
// Per-channel standard deviation, the same way `tools/canvasstats.js` prints it: how far one pixel of the
// surface runs from the next.
const chan = [0, 1, 2].map((c) => {
	let s = 0;
	let s2 = 0;
	for (const [x, y] of hits) {
		const px = Math.round(x * scale);
		const py = Math.round(y * scale);
		if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue;
		if (useBox && (px < box[0] || px > box[2] || py < box[1] || py > box[3])) continue;
		const v = png.data[((png.width * py + px) << 2) + c];
		s += v;
		s2 += v * v;
	}
	const m = s / n;
	return Math.sqrt(Math.max(0, s2 / n - m * m));
});
const cellLights = [...cells.values()]
	.filter((c) => c[3] >= 4)
	.map((c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / c[3]);
const frame = (width * height) / (step * step);

console.log(
	`${matArg} in ${viewArg}: ${n} of ${Math.round(frame)} grid points (${Math.round((n / frame) * 1000) / 10}% of the frame) ` +
		`mean rgb(${mean.map((v) => Math.round(v))}) L${Math.round(light * 10) / 10} ` +
		`std ${chan.map((v) => Math.round(v)).join(",")} across ${cellLights.length > 1 ? Math.round(sd(cellLights) * 10) / 10 : 0} ` +
		`range ${Math.round(low)}-${Math.round(high)}`,
);
if (errors.length) console.log(`  the page said: ${errors.slice(0, 4).join(" | ")}`);
await browser.close();
