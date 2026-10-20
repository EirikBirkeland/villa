// tools/diffpic.js — paint WHERE two pictures of one view disagree, on the picture itself.
//
//   node tools/diffpic.js <before.png> <after.png> <out.png> [over]
//
// `tools/diffgrid.js` says how many pixels changed in each cell of a grid, which is good for a yes or no
// and poor for a shape. This keeps the first picture as a grey ground and paints every pixel that changed
// by more than `over` (40 summed channels unless given) solid red, so the answer to "where on the lawn did
// that shadow land?" is a picture of the lawn with the shadow marked in red.
//
// Nothing is scaled or resampled: the two files must be the same size.

import fs from "node:fs";
import { PNG } from "pngjs";

const [aFile, bFile, out, overArg] = process.argv.slice(2);
if (!aFile || !bFile || !out) {
	console.log("usage: node tools/diffpic.js <before.png> <after.png> <out.png> [over]");
	process.exit(1);
}
const over = Number(overArg || 40);

const a = PNG.sync.read(fs.readFileSync(aFile));
const b = PNG.sync.read(fs.readFileSync(bFile));
if (a.width !== b.width || a.height !== b.height) {
	console.log(`the two pictures are different sizes: ${a.width}x${a.height} against ${b.width}x${b.height}`);
	process.exit(1);
}

const outPng = new PNG({ width: a.width, height: a.height });
let marked = 0;
for (let i = 0; i < a.data.length; i += 4) {
	const grey =
		0.2126 * a.data[i] + 0.7152 * a.data[i + 1] + 0.0722 * a.data[i + 2];
	const dim = grey * 0.45;
	const step =
		Math.abs(a.data[i] - b.data[i]) +
		Math.abs(a.data[i + 1] - b.data[i + 1]) +
		Math.abs(a.data[i + 2] - b.data[i + 2]);
	if (step > over) {
		outPng.data[i] = 255;
		outPng.data[i + 1] = 20;
		outPng.data[i + 2] = 30;
		marked++;
	} else {
		outPng.data[i] = dim;
		outPng.data[i + 1] = dim;
		outPng.data[i + 2] = dim;
	}
	outPng.data[i + 3] = 255;
}
fs.writeFileSync(out, PNG.sync.write(outPng));
const share = (100 * marked) / (a.width * a.height);
console.log(
	`${out} — ${a.width}x${a.height}, ${marked} pixels (${share.toFixed(2)}%) changed by more than ${over}, painted red on a grey copy of ${aFile}`
);
