// previewcheck — does this picture actually show the Villa?
//
//   node tools/previewcheck.js releases/v0.187.4/preview.png
//
// `release.sh` takes a picture of the released copy and puts it in the owner's menu as the tile for that version.
// Until now all it asked was that the file was not empty. A black frame from a page that never composited, a flat
// grey frame from a WebGL context that failed, or the "the Villa could not start" banner would all have gone through
// and sat in the menu looking like a choice.
//
// The numbers below come from measuring all 236 release previews this Villa has. Every healthy one is 1280 wide, runs
// between 707 and 1,129 colour bins, and sits between luminance 100 and 146. Exactly one did not: v0.187.0, the
// release that went out broken, came back 640 wide with 62 bins at luminance 25 — the page never drew the Villa and
// the camera fell back to a smaller frame. The floors below sit well under every healthy frame and comfortably above
// that one, so they catch a page that did not draw and leave a composition to be judged by looking.
import { PNG } from "pngjs";
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file || file.startsWith("--")) {
	console.log("usage: node tools/previewcheck.js <picture.png>");
	process.exit(2);
}

const MIN_BINS = 250; // healthy previews: 707 and up
const MAX_WHITE = 0.6; // per cent of pixels that are pure white
const MAX_BLACK = 0.6;
const MIN_LUMA = 40; // healthy previews: 100 and up
const MAX_LUMA = 220; // healthy previews: 146 and under
const MIN_WIDTH = 1000; // release.sh asks for 1280; a narrower frame means the capture fell back

const png = PNG.sync.read(readFileSync(file));
const bins = new Set();
let white = 0, black = 0, sum = 0;
const total = png.width * png.height;
for (let i = 0; i < png.data.length; i += 4) {
	const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
	bins.add(`${r >> 4},${g >> 4},${b >> 4}`);
	if (r >= 250 && g >= 250 && b >= 250) white++;
	if (r <= 4 && g <= 4 && b <= 4) black++;
	sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const luma = sum / total;
const faults = [];
if (png.width < MIN_WIDTH) faults.push(`the picture is ${png.width} px wide, and release.sh asks for 1280 — a narrow frame means the capture fell back`);
if (bins.size < MIN_BINS) faults.push(`${bins.size} colour bins — a frame this flat is not a picture of the Villa`);
if (white / total > MAX_WHITE) faults.push(`${Math.round((100 * white) / total)}% of the frame is pure white`);
if (black / total > MAX_BLACK) faults.push(`${Math.round((100 * black) / total)}% of the frame is pure black`);
if (luma < MIN_LUMA) faults.push(`the frame averages luminance ${luma.toFixed(1)} — too dark to be the Villa`);
if (luma > MAX_LUMA) faults.push(`the frame averages luminance ${luma.toFixed(1)} — too bright to be the Villa`);

console.log(`${file} ${png.width}x${png.height}: ${bins.size} colour bins, luminance ${luma.toFixed(1)}, white ${(100 * white / total).toFixed(1)}%, black ${(100 * black / total).toFixed(1)}%${faults.length ? `  FAULT: ${faults.join("; ")}` : ""}`);
process.exit(faults.length ? 1 : 0);
