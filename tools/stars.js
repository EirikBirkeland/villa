// stars — are the stars up at night, and gone by day?
//
//   node tools/stars.js                    the usual run: night, noon, and the dawn between them
//   node tools/stars.js --quiet            only the verdict
//
// `src/stars.js` paints a field of light and the sky dome wears it, and `src/stars.js`'s own weights are already
// weighed by `tools/starmap.js` — how many stars there are, how bright, where the dust band lies. What nothing had
// ever asked is the other half: whether that field is *shown* when it should be and *hidden* when it should not. A
// sky that keeps its stars through a Thai noon is a fault anybody would notice straight away, and a sky that loses
// them at midnight is the same size of fault the other way, and both would sail through every check in this folder,
// because the map is still painted and the dome is still there.
//
// So this uses the Villa's own switch. `?stars=0` leaves the dawn visitor's sky with no stars in it, so the same
// frame can be had twice, once with the field and once without, and the difference between the two IS the star layer:
// how much of the sky it lights and by how much. Measured on the Villa as it stands, in the upper half of a 640x400
// frame pointed up the garden at the sky:
//
//   hour 22    283 pixels lit, lifted 33 on average, the brightest by 80
//   hour 5.5    65 pixels, lifted 24 — the field is going out as the dawn comes up
//   hour 13      0 pixels. Nothing. The stars are not there in daylight, which is what a sky is supposed to do.
//
// The floors below sit well under the night numbers and just above nothing for the day. A frame difference is a
// coarse instrument, and it is honest to say what it cannot tell: a star field painted in exactly the wrong place, or
// one whose brightness had been set to a shade, would both pass this. `tools/starmap.js` is the tool that knows what
// the field looks like.
import fs from "node:fs";
import { PNG } from "pngjs";
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const quiet = argv.includes("--quiet");
const WAIT = Number(flag("--wait") || 12000);

function flag(name) {
	const i = argv.indexOf(name);
	return i >= 0 ? argv[i + 1] : null;
}

// Looking up the garden and no further: pitch is positive downwards in this Villa, so -1.25 points at the sky.
const VIEW = "2.4,1.62,10.5,1.2,-1.25";
const CASES = [
	{ hour: "22", name: "midnight", want: "on", atLeast: 120, meanAtLeast: 20 },
	{ hour: "5.5", name: "the dawn", want: "on", atLeast: 20, meanAtLeast: 12 },
	{ hour: "13", name: "midday", want: "off", atMost: 5 },
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });

async function shot(hour, stars) {
	const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 120)));
	await page.goto(`http://localhost:8090/villa/index.html?still=1&hour=${hour}&view=${VIEW}&stars=${stars}`, { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, WAIT));
	const file = `/tmp/stars-${hour}-${stars}.png`;
	await page.screenshot({ path: file });
	await page.close();
	return { png: PNG.sync.read(fs.readFileSync(file)), errors };
}

const problems = [];
for (const c of CASES) {
	const withStars = await shot(c.hour, 1);
	const without = await shot(c.hour, 0);
	const a = withStars.png;
	const b2 = without.png;
	const W = a.width;
	const band = Math.floor(a.height / 2);
	const lum = (png, x, y) => {
		const i = (y * W + x) * 4;
		return (png.data[i] + png.data[i + 1] + png.data[i + 2]) / 3;
	};
	let lit = 0;
	let lift = 0;
	let brightest = 0;
	for (let y = 0; y < band; y++) {
		for (let x = 0; x < W; x++) {
			const d = lum(a, x, y) - lum(b2, x, y);
			if (d > 18) {
				lit++;
				lift += d;
				brightest = Math.max(brightest, d);
			}
		}
	}
	const mean = lit ? lift / lit : 0;
	if (!quiet) console.log(`${c.name.padEnd(9)} (hour ${c.hour}): the star layer lights ${lit} pixels of the upper half, mean lift ${mean.toFixed(1)}, brightest ${brightest.toFixed(0)}`);
	const errors = [...withStars.errors, ...without.errors];
	if (errors.length) problems.push(`${c.name}: the page threw: ${errors.join(" | ")}`);
	if (c.want === "on") {
		if (lit < c.atLeast) problems.push(`${c.name}: the stars are hardly there at all — the field lit ${lit} pixels of sky where the Villa lights ${c.atLeast} or more at this hour. Either they are switched off, or the night is not reaching the sky.`);
		else if (mean < c.meanAtLeast) problems.push(`${c.name}: the stars are there but faint — they lift the sky by only ${mean.toFixed(1)} where the Villa lifts ${c.meanAtLeast} or more`);
	} else if (lit > c.atMost) {
		problems.push(`${c.name}: the stars are showing through the daylight — the field still lights ${lit} pixels of a sky that has the sun in it`);
	}
}

await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("the stars come out at night, are on their way out at the dawn, and are nowhere in the daylight.");
process.exit(0);
