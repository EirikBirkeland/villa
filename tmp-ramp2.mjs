globalThis.BABYLON = {};
const { cloudBytes } = await import("./src/clouds.js");
const { data, width, height } = cloudBytes({ seed: 7, cover: 1 });
const A = (x, y) => data[(y * width + x) * 4 + 3];
const widths = [];
for (let y = 120; y < 500; y += 3) {
  let x = 0;
  while (x < width) {
    if (A(x, y) > 0 && (x === 0 || A(x - 1, y) === 0)) {
      let w = 0;
      while (x + w < width && A(x + w, y) < 250 && w < 150) w++;
      if (w < 150) widths.push(w);
      x += w + 1;
    } else x++;
  }
}
widths.sort((p, q) => p - q);
const at = (q) => widths[Math.floor(q * (widths.length - 1))];
console.log("edges", widths.length, "texels empty->opaque: median", at(0.5), "75th", at(0.75), "90th", at(0.9));
console.log("degrees: median", (at(0.5) * 360 / width).toFixed(2), "90th", (at(0.9) * 360 / width).toFixed(2));
