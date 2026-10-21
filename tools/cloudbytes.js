// cloudbytes — the numbers inside the cloud map, read off the live page.
//
// The cloud dome is painted from one map of bytes (src/clouds.js): 360 degrees of compass across, 180 of
// elevation down, the shading in the colour and the coverage in the alpha. A screenshot of the sky cannot
// answer "is the gut of a fat cloud too dark" — the mip chain, the hour's tint, the blend over the sky and
// the tone curve all get in the way — so this reads the bytes the card is handed, before any of that.
//
// It asks for `cloudBytes` and NOT for a canvas on purpose: a 2D canvas premultiplies, so asking for a canvas
// reads back black wherever the sky is empty. That round trip is the bug this file was written to chase.
//
//   node tools/cloudbytes.js                 the shipped sky (seed 7, full cover)
//   node tools/cloudbytes.js "seed=11 cover=0.4"

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();
const opts = {};
for (const a of process.argv.slice(2)) for (const kv of a.split(/\s+/)) {
	const [k, v] = kv.split("=");
	if (k && v !== undefined) opts[k] = Number(v);
}

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--hide-scrollbars"],
});
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on("console", (m) => console.log(m.text()));
page.on("pageerror", (e) => console.log("PAGEERROR", String(e).split("\n")[0]));
await page.goto("http://localhost:8090/villa/index.html?still=1", { waitUntil: "load", timeout: 120000 });
await page.waitForFunction(() => !!window.__villa, { timeout: 180000 }).catch(() => {});
await page.evaluate(async (o) => {
	const m = await import("/villa/src/clouds.js");
	const map = m.cloudBytes({ seed: o.seed ?? 7, cover: o.cover ?? 1 });
	const d = map.data;
	const hist = {};
	let n = 0, min = 255, max = 0, opaque = 0, empty = 0;
	for (let i = 0; i < d.length; i += 4) {
		const a = d[i + 3];
		const r = d[i];
		if (a === 0 && r < 8) empty++;
		if (a <= 128) continue;
		if (a >= 254) opaque++;
		if (r < min) min = r;
		if (r > max) max = r;
		const b = Math.floor(r / 16) * 16;
		hist[b] = (hist[b] || 0) + 1;
		n++;
	}
	console.log(
		`cloudbytes: ${map.width}x${map.height}, texels carrying cloud ${n}, fully opaque ${opaque}, ` +
		`darkest byte ${min}, brightest ${max}, empty-and-black ${empty}`
	);
	console.log(`cloudbytes: brightness histogram (16 bytes to a bin): ${JSON.stringify(hist)}`);
}, opts);
await new Promise((r) => setTimeout(r, 4000));
await browser.close();
