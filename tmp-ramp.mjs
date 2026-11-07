import fs from "node:fs";
import { PNG } from "pngjs";
const img = PNG.sync.read(fs.readFileSync("pictures/4241-cloudfield-map.png"));
const A = (x, y) => img.data[(y * img.width + x) * 4 + 3];
const widths = [];
for (let y = 120; y < 500; y += 3) {
  for (let x = 1; x < img.width; x++) {
    if (A(x - 1, y) === 0 && A(x, y) > 0) {
      let w = 0, xx = x;
      while (xx < img.width && A(xx, y) < 250 && w < 200) { xx++; w++; }
      if (w < 200) widths.push(w);
    }
  }
}
widths.sort((p, q) => p - q);
const at = (q) => widths[Math.floor(q * (widths.length - 1))];
console.log("edges", widths.length, "texels from empty to opaque: median", at(0.5), "75th", at(0.75), "90th", at(0.9));
console.log("degrees across: median", (at(0.5) * 360 / img.width).toFixed(2), "90th", (at(0.9) * 360 / img.width).toFixed(2));
