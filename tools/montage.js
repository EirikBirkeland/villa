// Put several pictures side by side on one sheet, so a whole set of exhibits can be looked at in one go.
//
//   node tools/montage.js out.png cell_width picture1.png [picture2.png ...]
//
// Each picture is copied into its own cell of `cell_width` square, top-left aligned, on a dark sheet. Nothing is
// scaled: use `tools/shrink.js` or `tools/crop.js` first if a picture needs to fit.
//
// WHY. Looking at ten exhibits means ten pictures, and ten pictures means ten looks. On one sheet the eye moves
// between them the way it moves across a room, and a case that is too dark or a card that is too small shows up
// as plainly as it does when you walk past it.
import fs from "node:fs";
import { PNG } from "pngjs";

const [outFile, cellArg, ...files] = process.argv.slice(2);
if (!outFile || !cellArg || files.length === 0) {
	console.log("usage: node tools/montage.js out.png cell_width picture1.png [picture2.png ...]");
	process.exit(1);
}

const cell = Number(cellArg);
const cols = Math.ceil(Math.sqrt(files.length));
const rows = Math.ceil(files.length / cols);
const out = new PNG({ width: cell * cols, height: cell * rows });
out.data.fill(24); // a dark sheet: a pale one flatters every dark exhibit on it

let placed = 0;
for (const file of files) {
	const src = PNG.sync.read(fs.readFileSync(file));
	const w = Math.min(src.width, cell);
	const h = Math.min(src.height, cell);
	const col = placed % cols;
	const row = Math.floor(placed / cols);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const si = (src.width * y + x) << 2;
			const di = (out.width * (row * cell + y) + (col * cell + x)) << 2;
			out.data[di] = src.data[si];
			out.data[di + 1] = src.data[si + 1];
			out.data[di + 2] = src.data[si + 2];
			out.data[di + 3] = 255;
		}
	}
	placed++;
}

fs.writeFileSync(outFile, PNG.sync.write(out));
console.log(`${outFile}: ${placed} pictures, ${cols} across and ${rows} down, ${out.width}x${out.height} — in order: ${files.join(", ")}`);
