// noonandmidnight — the day gets bright and dark and back, and the clock actually runs
//
//   node tools/noonandmidnight.js
//
// `tools/a-day.js` walks one visitor's afternoon and asks whether the events fire: the plant grown, the banana picked, the
// rain falling, the monk arriving. `tools/drift.js` weighs the sky's turn. `tools/stars.js` weighs the star field. None of
// them asks the first question a person asks of a day cycle, which is whether the picture changes at all: a day cycle could
// advance its hour, fire all its events, and leave the Villa lit exactly as flatly at midnight as at noon, and every check
// in this folder would pass. The old Villa's great fault was being white and flat, so this is not a silly thing to fear.
//
// So: one stand — the visitor's own arrival stand, `home` from tools/cameras.txt — photographed at four hours, and the
// frame weighed the way every release preview is weighed: average brightness, how much is pure black or pure white, how
// many colours are in it. Measured on the Villa as it stands, at that stand:
//
//   midnight 0.25   luminance 38,  4.6% black, ~2,304 colours
//   dawn     6      luminance 40,  6.7% black, ~2,197 colours
//   noon     12.5   luminance 108, 0.0% black, ~4,302 colours
//   dusk     19     luminance 59,  0.1% black, ~3,018 colours
//
// Midnight is dark and not crushed, noon is bright and not blown, and the two boundaries sit between. Alongside the
// picture, three numbers from the page: `day.night` (1 at midnight, 0 at noon, about 0.5 at the boundaries — it is a
// factor, not a switch), the sun's elevation, and the sun's own intensity, which is nine times weaker at night than at noon.
//
// Note what the sun is doing at night, because it looks like a fault and is not: at 0.25 the light called `sun` still has
// intensity 8 and stands 46 degrees up. It is the moon — the same light re-coloured to 0.40,0.50,0.76 (measured) and
// carried to the far side of the sky, which is what every real-time renderer does and what `?moonwash=` dials.
//
// Second half, which nothing guarded either: **the clock runs**. `?daylen=360` is the shipped day — six minutes of real
// time for a villa day — and `src/daylight.js`'s `advance(delta)` is what moves it. `tools/switches.js` proves `?hour=`
// sets where the day starts and `?daylen=0` stands the Villa up; neither proves the hour goes anywhere. Here the hour is
// read twice six seconds apart, once as shipped, once with `?daylen=0` (which must not move it), once with `?daylen=90`
// (which must run about four times as fast). A stopped clock is the fault that hides behind every one of the other checks,
// because almost all of them pin the hour themselves.
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import fs from "node:fs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const FLAGS = ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"];
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: FLAGS });

// The visitor's own stand, read out of the standing set rather than invented here.
const HOME = (() => {
	const line = fs
		.readFileSync("tools/cameras.txt", "utf8")
		.split("\n")
		.find((l) => /^\s*home\s/.test(l));
	if (!line) throw new Error("no `home` stand in tools/cameras.txt");
	return line.trim().split(/\s+/)[1];
})();

const SHOTS = [
	{ hour: 0.25, label: "midnight", says: "at night" },
	{ hour: 6, label: "dawn", says: "at dawn" },
	{ hour: 12.5, label: "noon", says: "around midday" },
	{ hour: 19, label: "dusk", says: "at dusk" },
];

const faults = [];
const say = (line) => console.log(line);
const fail = (line) => {
	say(` FAULT  ${line}`);
	faults.push(line);
};

function measure(file) {
	const png = PNG.sync.read(fs.readFileSync(file));
	const { width, height, data } = png;
	let sum = 0;
	let white = 0;
	let black = 0;
	const seen = new Set();
	for (let i = 0; i < data.length; i += 4) {
		const r = data[i];
		const g = data[i + 1];
		const b = data[i + 2];
		const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
		sum += luma;
		if (r > 250 && g > 250 && b > 250) white++;
		if (r < 5 && g < 5 && b < 5) black++;
		seen.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
	}
	const pixels = data.length / 4;
	return {
		luma: sum / pixels,
		white: (100 * white) / pixels,
		black: (100 * black) / pixels,
		colours: seen.size,
		width,
	};
}

const shoot = async (query, where) => {
	const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
	page.on("pageerror", (e) => faults.push(`the page threw: ${String(e.message).slice(0, 120)}`));
	await page.goto(`http://localhost:8090/villa/index.html?${query}`, { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, 9000));
	const numbers = await page.evaluate(() => {
		const v = window.__villa;
		const s = v.day.state.sun;
		return { note: (document.querySelector("#plate .note") || {}).textContent || "", night: v.day.night, elevation: (Math.asin(Math.max(-1, Math.min(1, s.y))) * 180) / Math.PI, sun: v.sunLight.intensity, hemi: v.hemi.intensity };
	});
	await page.screenshot({ path: where, timeout: 240000 });
	await page.close();
	return { numbers, file: where };
};

fs.mkdirSync("pictures/tmp", { recursive: true });
const seen = {};
say(`the arrival stand, ${HOME}, at four hours of the day:`);
for (const s of SHOTS) {
	const shot = await shoot(`hour=${s.hour}&still=1&view=${HOME}`, `pictures/tmp/daylight-${s.label}.png`);
	const m = measure(shot.file);
	seen[s.label] = { ...m, ...shot.numbers };
	// The plate says the time of day in a word, from the same clock the lamps read. It used to be written into the
	// markup as "half past five", which the Villa stops being a minute after it loads.
	if (!seen[s.label].note.endsWith(s.says)) fail(`at ${s.label} the plate reads "${seen[s.label].note}", which does not end in "${s.says}"`);
	say(
		`  ${s.label.padEnd(9)} luminance ${m.luma.toFixed(0).padStart(3)}, ${m.black.toFixed(1)}% black, ${m.white.toFixed(1)}% white, ${String(m.colours).padStart(4)} colours, night factor ${shot.numbers.night.toFixed(2)}, sun ${shot.numbers.sun.toFixed(1)} at ${shot.numbers.elevation.toFixed(0)} degrees`
	);
}

// The claims. Every threshold is set well away from what was measured above, so a day cycle that merely drifts a little
// is not what this catches; it catches the one that is not lighting the garden at all.
const noon = seen.noon;
const night = seen.midnight;
if (!(noon.luma >= 80)) fail(`noon measures ${noon.luma.toFixed(0)} of brightness, where the sun is meant to be over the garden`);
if (!(night.luma >= 20 && night.luma <= 62)) fail(`midnight measures ${night.luma.toFixed(0)} of brightness, where it should be dark without being crushed`);
if (!(noon.luma >= 2 * night.luma)) fail(`noon (${noon.luma.toFixed(0)}) is not twice midnight (${night.luma.toFixed(0)}) — the day is not going bright and dark`);
for (const label of ["dawn", "dusk"]) {
	const s = seen[label];
	if (!(s.luma >= night.luma - 4 && s.luma <= noon.luma)) fail(`${label} measures ${s.luma.toFixed(0)} of brightness, which is outside the range between midnight (${night.luma.toFixed(0)}) and noon (${noon.luma.toFixed(0)})`);
}
for (const [label, s] of Object.entries(seen)) {
	if (s.white > 0.6) fail(`${label} has ${s.white.toFixed(1)}% of the frame pure white`);
	if (!(s.colours >= 600)) fail(`${label} has only ${s.colours} colours in it, which is a flat frame`);
}
if (!(night.black <= 12)) fail(`midnight is ${night.black.toFixed(1)}% pure black — a visitor cannot walk in that`);

if (!(night.night >= 0.8)) fail(`at midnight the day says it is ${(night.night * 100).toFixed(0)}% night`);
if (!(noon.night <= 0.1)) fail(`at noon the day says it is ${(noon.night * 100).toFixed(0)}% night`);
for (const label of ["dawn", "dusk"]) {
	const n = seen[label].night;
	if (!(n >= 0.25 && n <= 0.75)) fail(`at ${label} the night factor is ${n.toFixed(2)}, where the day should be halfway between`);
}
if (!(noon.elevation >= 55)) fail(`the sun stands ${noon.elevation.toFixed(0)} degrees up at noon, where it should be overhead`);
for (const label of ["dawn", "dusk"]) {
	const e = seen[label].elevation;
	if (!(e <= 12)) fail(`the sun stands ${e.toFixed(0)} degrees up at ${label}, where it should be on the line of the horizon`);
}
if (!(noon.sun >= 4 * night.sun)) fail(`the sun is ${noon.sun.toFixed(1)} at noon and ${night.sun.toFixed(1)} at midnight — that is not day and night`);

// Second half: the clock. Read twice, six seconds apart, three ways.
const clock = async (label, query) => {
	const page = await browser.newPage({ viewport: { width: 500, height: 340 } });
	page.on("pageerror", (e) => faults.push(`the page threw: ${String(e.message).slice(0, 120)}`));
	await page.goto(`http://localhost:8090/villa/index.html?${query}`, { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, 6000));
	const from = await page.evaluate(() => window.__villa.day.hour);
	await new Promise((r) => setTimeout(r, 6000));
	const to = await page.evaluate(() => window.__villa.day.hour);
	await page.close();
	const went = (to - from + 24) % 24;
	say(`  ${label.padEnd(26)} the hour went ${from.toFixed(2)} to ${to.toFixed(2)}, ${went.toFixed(2)} h in six seconds`);
	return went;
};

say("and does the day go by on its own:");
const shipped = await clock("as it ships (a 360 s day)", "hour=8");
if (!(shipped >= 0.2 && shipped <= 0.9)) fail(`six seconds moved the hour ${shipped.toFixed(2)} h, where a six-minute day asks for about 0.4`);
const pinned = await clock("with ?daylen=0", "hour=8&daylen=0");
if (!(pinned <= 0.02)) fail(`a pinned clock still moved ${pinned.toFixed(2)} h in six seconds`);
const quick = await clock("with ?daylen=90", "hour=8&daylen=90");
// Asked both ways on purpose. Against the shipped rate is the honest comparison, but if the shipped rate is itself
// broken to nothing then "four times nothing" is nothing and passes; so the hour a 90-second day must move in six
// seconds is also asked for outright (24 x 6 / 90 = 1.6 h).
if (!(quick >= 1.0 && quick <= 2.4)) fail(`a 90-second day moved the hour ${quick.toFixed(2)} h in six seconds, where it should move about 1.6`);
if (!(quick >= 3 * shipped && quick <= 5 * shipped)) fail(`a 90-second day ran ${quick.toFixed(2)} h against the shipped ${shipped.toFixed(2)} h — that is ${(quick / (shipped || 1e-9)).toFixed(1)} times as fast, not four times`);

await browser.close();
if (faults.length) {
	console.log("\n" + faults.join("\n"));
	process.exit(1);
}
console.log("the day goes bright and dark and back, and the clock runs at the rate the address bar asks for.");
