// bench — does the workbench page still stand up and show the thing it names?
//
//   node tools/bench.js                      inspect.html in this folder
//   node tools/bench.js <url>                a copy of it somewhere else
//
// `inspect.html` is shipped beside `index.html` and is released with it. It is where one object is looked at on a
// plinth — the caption names it, its size in centimetres and its triangle count, and the keys turn it, wire it and
// grid it. Nothing checked it: `standup.js` stands the Villa up headless and `switches.js` walks the Villa's address
// switches, and neither of them ever opens this page. A bench that has quietly stopped drawing is a bench that shows
// a blank grey field with a caption on it, which looks exactly like an object too big for the frame.
//
// So: open it in a browser, ask that nothing threw and nothing was asked for and not given, ask that a scene exists
// with something in it and a frame being drawn, ask that the caption names an object, and then weigh the picture the
// way a release preview is weighed — a flat frame is not a picture of an object however tidy its caption reads.
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const url = process.argv[2] || "http://localhost:8090/villa/inspect.html";
const W = 800, H = 500;
const MIN_BINS = 40; // a plain blank frame; the bench's own frames measure 81 to 252 bins, so this only catches
// a page that drew nothing at all. What catches an object that failed to build is the middle, below.
const MIN_MIDDLE = 24; // variety in the middle of the picture: measured, a bench with its object built holds 96
// colour bins in the central fifth of the frame, and one with every mesh switched off holds 1. The whole frame
// cannot do this job, because the backdrop alone measures 81 bins with the object gone.
const MIN_VISIBLE = 1; // at least one mesh in the scene must actually be enabled and in the world

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const problems = [];
const errors = [], misses = [];
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 120)}`); });
page.on("response", (r) => { if (r.status() >= 400) misses.push(`${r.status()} ${r.url()}`); });

const response = await page.goto(url, { waitUntil: "load", timeout: 180000 });
await new Promise((resolve) => setTimeout(resolve, 12000));

const out = await page.evaluate(() => {
	const scene = (window.BABYLON && window.BABYLON.Engine && window.BABYLON.Engine.LastCreatedScene) || null;
	const caption = document.getElementById("bench");
	return {
		babylon: !!window.BABYLON,
		meshes: scene ? scene.meshes.length : null,
		triangles: scene ? scene.getTotalVertices() : null,
	visible: scene ? scene.meshes.filter((m) => m.isEnabled(true)).length : null,
		frame: scene && scene.getEngine ? [scene.getEngine().getRenderWidth(), scene.getEngine().getRenderHeight()] : null,
		caption: caption ? caption.innerText.replace(/\s+/g, " ").trim() : null,
		oops: (() => {
			const o = document.getElementById("oops");
			if (!o) return null;
			return getComputedStyle(o).display === "none" ? null : o.innerText.slice(0, 90);
		})(),
	};
});

const shot = await page.screenshot({ type: "png" });
await browser.close();

const png = PNG.sync.read(shot);
const bins = new Set();
const middle = new Set();
let sum = 0;
const total = png.width * png.height;
for (let y = 0; y < png.height; y++) {
	for (let x = 0; x < png.width; x++) {
		const i = (png.width * y + x) * 4;
		const r = png.data[i], g = png.data[i + 1], bl = png.data[i + 2];
		const key = `${r >> 4},${g >> 4},${bl >> 4}`;
		bins.add(key);
		sum += 0.2126 * r + 0.7152 * g + 0.0722 * bl;
		if (x > png.width * 0.3 && x < png.width * 0.7 && y > png.height * 0.3 && y < png.height * 0.7) {
			middle.add(key);
		}
	}
}
const luma = sum / total;

console.log(`${url}: status ${response ? response.status() : 0}`);
console.log(`scene ${out.meshes} meshes, ${out.visible} of them in the world, render frame ${out.frame}`);
console.log(`picture: ${bins.size} colour bins at luminance ${luma.toFixed(1)}, ${middle.size} of them in the middle`);
console.log(`caption: ${out.caption ? out.caption.slice(0, 150) : "none"}`);

if (!response || response.status() !== 200) problems.push(`the page answered ${response ? response.status() : 0}`);
if (!out.babylon) problems.push("Babylon never arrived");
if (!out.meshes) problems.push("no scene, or a scene with nothing in it");
if (out.visible !== null && out.visible < MIN_VISIBLE) problems.push("nothing is enabled in the scene — the bench built no object");
if (middle.size < MIN_MIDDLE) problems.push(`the middle of the frame holds ${middle.size} colour bins: the backdrop is there but no object is`);
if (bins.size < MIN_BINS) problems.push(`${bins.size} colour bins in the frame — nothing is being drawn, whatever the caption says`);
if (luma < 5 || luma > 250) problems.push(`the frame averages luminance ${luma.toFixed(1)}, which is a blank field`);
if (!out.caption || out.caption.length < 12) problems.push("the bench names nothing");
if (out.oops) problems.push(`the failure banner is showing: ${out.oops}`);
if (errors.length) problems.push(`the page threw: ${errors.join(" | ")}`);
if (misses.length) problems.push(`asked for and not given: ${misses.join(", ")}`);

if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("the bench stands up, draws the object it names, and asks for nothing it does not have.");
process.exit(0);
