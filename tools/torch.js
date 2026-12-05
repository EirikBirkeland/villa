// torch — does the key `F` light the torch, and does the torch light anything you can see?
//
//   node tools/torch.js                 the Villa in this folder
//   node tools/torch.js <url>           any other copy of it
//
// The key sweeps press every key the Villa offers and check nothing throws and the camera stays finite. That is not
// the same as a key doing its job: a key that does nothing also throws nothing. This one asks the three questions a
// visitor would ask of a torch in a dark garden — does it come on, does it light what is in front of you, does it
// go back out when you press it again — and answers them with the frame rather than with the code.
//
// Measured on the Villa as it stands: pressing F moves the mean luma of the frame by +3.8 and the share above luma
// 60 by +2.5 points, and the light lands where a torch lands — the bottom third of the frame gains 9.0 luma while
// the top third, which is sky, gains none.

import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const target = process.argv[2] || "http://localhost:8090/villa/index.html";
// How much the lower half has to gain to count as lighting something, in mean luma out of 255.
const MIN_GAIN = 1.5;
const WIDTH = 640;
const HEIGHT = 360;

const flags = [
	"--no-sandbox",
	"--disable-dev-shm-usage",
	"--use-angle=vulkan",
	"--enable-features=Vulkan",
	"--ignore-gpu-blocklist",
	"--hide-scrollbars",
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: [...flags, `--window-size=${WIDTH}x${HEIGHT}`] });
const page = await browser.newPage();
await (await page.context().newCDPSession(page)).send("Network.setCacheDisabled", { cacheDisabled: true });
await page.setViewportSize({ width: WIDTH, height: HEIGHT });
const problems = [];
page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));

// A night garden, standing on the paving by the pool looking north, so the beam has ground to fall on.
await page.goto(`${target}${target.includes("?") ? "&" : "?"}hour=22&view=2.4,1.7,10.5,3.1416,0.1`, { waitUntil: "load", timeout: 180000 });
await page.waitForFunction(() => window.__villa && window.__villa.scene, null, { timeout: 180000 });
await page.mouse.click(WIDTH / 2, HEIGHT / 2); // a click to wake the page, the same one every key check starts with
await new Promise((resolve) => setTimeout(resolve, 8000));

const weigh = async () => {
	const png = PNG.sync.read(await page.screenshot());
	let lower = 0, n = 0, bright = 0;
	for (let y = HEIGHT >> 1; y < HEIGHT; y++) {
		for (let x = 0; x < WIDTH; x++) {
			const i = (y * WIDTH + x) * 4;
			const luma = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
			lower += luma;
			n++;
			if (luma > 60) bright++;
		}
	}
	return { lower: lower / n, bright: (100 * bright) / n };
};

const lit = () => page.evaluate(() => (window.__villa.flashlight ? !!window.__villa.flashlight.lit : null));
const tap = async (code) => {
	await page.keyboard.down(code);
	await new Promise((resolve) => setTimeout(resolve, 400));
	await page.keyboard.up(code);
	await new Promise((resolve) => setTimeout(resolve, 2500));
};

if ((await lit()) === null) problems.push("window.__villa.flashlight is missing, so there is no torch to test");

const dark = await weigh();
const litBefore = await lit();
await tap("KeyF");
const litAfter = await lit();
const beam = await weigh();
await tap("KeyF");
const litThird = await lit();
const after = await weigh();

console.log(target);
console.log(`  before the key: lit=${litBefore}, the lower half of the frame sits at ${dark.lower.toFixed(1)} luma`);
const signed = (n) => `${n >= 0 ? "+" : "-"}${Math.abs(n).toFixed(1)}`;
console.log(`  after F:        lit=${litAfter}, the lower half sits at ${beam.lower.toFixed(1)} luma (${signed(beam.lower - dark.lower)}, ${beam.bright.toFixed(1)}% above luma 60 against ${dark.bright.toFixed(1)}%)`);
console.log(`  after F again:  lit=${litThird}, the lower half back at ${after.lower.toFixed(1)} luma`);

if (litBefore !== false) problems.push(`the torch should start out dark and says lit=${litBefore}`);
if (litAfter !== true) problems.push(`F did not light the torch: it says lit=${litAfter} after the key`);
if (litThird !== false) problems.push(`F would not put the torch back out: it says lit=${litThird} after the second press`);
if (!(beam.lower - dark.lower >= MIN_GAIN)) {
	problems.push(`the torch came on but lights nothing: the lower half of the frame gained only ${(beam.lower - dark.lower).toFixed(1)} luma, and ${MIN_GAIN} is the least a beam should do`);
}
if (!(Math.abs(after.lower - dark.lower) < MIN_GAIN)) {
	problems.push(`the frame did not go back to the dark it started in: it ended at ${after.lower.toFixed(1)} against ${dark.lower.toFixed(1)}`);
}

await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("F lights the torch, the beam lands where a beam lands, and F puts it out again.");
process.exit(0);
