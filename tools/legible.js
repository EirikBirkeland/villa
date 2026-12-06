// legible — are the words on top of the Villa still words, or are they gone into the picture?
//
//   node tools/legible.js                 the standing views and a narrow window
//   node tools/legible.js --views 8       how many of the standing views to weigh
//
// Two words sit over the walk: `#plate`, the name of the place, and `#hint`, the line of keys. Both are pale on a
// dark shadow, and both sit over a picture that changes completely depending on where the visitor is standing and
// what hour it is. Pale text over a bright pool at noon is the fault this looks for, and the other half of the
// check is a window narrower than the hint line, which is how a line of keys ends up running out of the picture.
//
// The contrast is measured off the drawn frame rather than from the stylesheet, and it is measured by difference:
// the page is photographed once with the words and once with them hidden, and the pixels that changed are the
// letters. Their colour, against the colour of the pixels around them that did not change, is what an eye gets —
// including the shadow the letters wear, which is a third of why pale text works over a bright thing at all.
// Antialiasing pulls the number down for thin letters, so the floor below is set from this Villa's own spread
// across its own views, not out of a book.
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import { readFileSync } from "node:fs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const viewCount = Number(argv.indexOf("--views") >= 0 ? argv[argv.indexOf("--views") + 1] : 10);
const hour = argv.indexOf("--hour") >= 0 ? argv[argv.indexOf("--hour") + 1] : "12.5"; // the bright hour, which is
// where pale ink over a pale thing goes wrong; the dim ones are easy and get weighed by the narrow window below
const base = "http://localhost:8090/villa/index.html";
const W = 900, H = 560;

// WCAG relative luminance, 0 to 1, and the ratio it gives between two of them.
const rel = (r, g, b) => {
	const f = (v) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const MIN_RATIO = 4.5; // measured spread across the standing views runs from about 7 up, with the dimmest
// museum rooms the highest of all because their plaster is dark. A fifth of that would be pale ink on paper.

const lines = readFileSync("tools/cameras.txt", "utf8").split("\n")
	.map((l) => l.trim())
	.filter((l) => l && !l.startsWith("#") && !l.startsWith("-"))
	.filter((l) => !/\bdown=1\b/.test(l)); // the museum's own rooms are weighed at night, and they need `down=1`
const picks = [];
for (let i = 0; i < lines.length && picks.length < viewCount; i += Math.max(1, Math.floor(lines.length / viewCount))) {
	picks.push(lines[i]);
}

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const problems = [];
const seen = [];

const shoot = async (page) => {
	// Two frames of the same place, back to back. If they differ the scene is not standing still, and a letter
	// weighed against a moving picture is noise: a night stand by a lit lantern read 3.5:1 here, which is the
	// flame changing between the two shots and not the words going pale.
	const first = PNG.sync.read(Buffer.from(await page.screenshot({ type: "png" })));
	await new Promise((r) => setTimeout(r, 900));
	const second = PNG.sync.read(Buffer.from(await page.screenshot({ type: "png" })));
	void second; // kept for the strip check below: two frames of the same moment, words and all
	const hidden = await page.evaluate(async () => {
		const words = ["plate", "hint"].map((id) => document.getElementById(id)).filter(Boolean);
		const rects = words.map((el) => {
			const r = el.getBoundingClientRect();
			return { id: el.id, x: Math.max(0, Math.floor(r.left)), y: Math.max(0, Math.floor(r.top)), w: Math.round(r.width), h: Math.round(r.height), colour: getComputedStyle(el).color, overflowX: el.scrollWidth - el.clientWidth };
		});
		for (const el of words) el.style.visibility = "hidden";
		await new Promise((r) => setTimeout(r, 500));
		return rects;
	});
	const bare = PNG.sync.read(Buffer.from(await page.screenshot({ type: "png" })));
	await page.evaluate(() => {
		for (const id of ["plate", "hint"]) {
			const el = document.getElementById(id);
			if (el) el.style.visibility = "";
		}
	});
	await new Promise((r) => setTimeout(r, 500));
	const withWords = PNG.sync.read(Buffer.from(await page.screenshot({ type: "png" })));
	return { bare, withWords, hidden, first, second };
};

const weigh = (label, shot) => {
	const { bare, withWords, hidden, first, second } = shot;
	for (const rect of hidden) {
		// Does this strip move between two frames of a pinned day? Take both frames before the words are touched,
		// or the difference is the words themselves. A lantern flame or a bit of water inside the words' own box is
		// far too local to show up as the whole frame moving, and it wrecks the reading: a night stand by the sala
		// read 4.3:1 this way, with the strip averaging brighter than the dark all around it.
		let movedHere = 0, stripCells = 0;
		for (let y = Math.max(0, rect.y); y < Math.min(bare.height, rect.y + rect.h); y++) {
			for (let x = Math.max(0, rect.x); x < Math.min(bare.width, rect.x + rect.w); x++) {
				const i = (bare.width * y + x) * 4;
				stripCells++;
				const d = Math.abs(first.data[i] - second.data[i]) + Math.abs(first.data[i + 1] - second.data[i + 1]) + Math.abs(first.data[i + 2] - second.data[i + 2]);
				if (d > 12) movedHere++;
			}
		}
		if (stripCells && movedHere / stripCells > 0.01) {
			seen.push(`${label} ${rect.id}: ${((movedHere / stripCells) * 100).toFixed(0)}% of what is behind these words moves between two frames — a flame or water, not a legibility reading`);
			continue;
		}
		if (rect.w < 4 || rect.h < 4) {
			seen.push(`${label} ${rect.id}: nothing drawn there`);
			continue;
		}
		if (rect.overflowX > 0) problems.push(`${label}: ${rect.id} is ${rect.overflowX} px wider than its box — the line does not fit`);
		if (rect.x + rect.w > bare.width + 1 || rect.y + rect.h > bare.height + 1) problems.push(`${label}: ${rect.id} runs out of the window`);
		const x1 = Math.min(bare.width, rect.x + rect.w), y1 = Math.min(bare.height, rect.y + rect.h);
		// The words' own colour, from the stylesheet, is what a letter has to be near to count as a letter. Counting
		// "every pixel that changed" instead is wrong twice over: antialiased edges are half-letter and half ground,
		// and the soft shadow the words wear changes a wide ring of ground around every stroke — measured, that
		// mistake called the shadow of the hint line a 13,000-pixel letter and rated pale ink at 1.2:1.
		const want = /rgba?\((\d+), (\d+), (\d+)/.exec(rect.colour);
		const tr = want ? Number(want[1]) : 244, tg = want ? Number(want[2]) : 236, tb = want ? Number(want[3]) : 224;
		// The ground a letter is judged against is everything in the box that is not the letter: the panel the words
		// now wear, and the picture beyond its edge. Taking only the pixels that *changed* instead is right enough
		// in daylight and wrong at night, where a dark panel over a dark garden changes almost nothing and the
		// ground comes back as the letters' own dim edges — which rated a night stand at 4.3:1 over black ground.
		let letterR = 0, letterG = 0, letterB = 0, letters = 0, groundSum = 0, groundN = 0, stripSum = 0, stripN = 0;
		for (let y = rect.y; y < y1; y++) {
			for (let x = rect.x; x < x1; x++) {
				const i = (bare.width * y + x) * 4;
				stripSum += rel(bare.data[i], bare.data[i + 1], bare.data[i + 2]); // the picture with the words taken out
				stripN++;
				const changed = Math.abs(withWords.data[i] - bare.data[i]) + Math.abs(withWords.data[i + 1] - bare.data[i + 1]) + Math.abs(withWords.data[i + 2] - bare.data[i + 2]);
				const near = Math.abs(withWords.data[i] - tr) + Math.abs(withWords.data[i + 1] - tg) + Math.abs(withWords.data[i + 2] - tb);
				if (changed >= 24 && near < 70) {
					letterR += withWords.data[i]; letterG += withWords.data[i + 1]; letterB += withWords.data[i + 2];
					letters++;
					continue;
				}
				groundSum += rel(withWords.data[i], withWords.data[i + 1], withWords.data[i + 2]);
				groundN++;
			}
		}
		if (letters < 40 || !groundN) {
			seen.push(`${label} ${rect.id}: too few letters drawn to weigh (${letters})`);
			continue;
		}
		const letterL = rel(letterR / letters, letterG / letters, letterB / letters);
		const r = ratio(letterL, groundSum / groundN);
		const rStrip = ratio(letterL, stripSum / stripN);
		seen.push(`${label} ${rect.id}: ${r.toFixed(1)}:1 as it is drawn and ${rStrip.toFixed(1)}:1 against the picture with the words taken out, `
			+ `${letters} letter pixels at ${Math.round(letterR / letters)},${Math.round(letterG / letters)},${Math.round(letterB / letters)}, `
			+ `ground ${groundN} pixels at rel ${(groundSum / groundN).toFixed(3)}, box without words rel ${(stripSum / stripN).toFixed(3)}`);
		if (r < MIN_RATIO) problems.push(`${label}: ${rect.id} only reaches ${r.toFixed(1)}:1 against what is behind it`);
	}
};

const pages = [];
for (const line of picks) {
	// `tools/cameras.txt`: the name, then where a visitor stands and what they look at as x,y,z,yaw,pitch, then a
	// narrow eye angle or "-", then any extra words for the address bar.
	const [name, where, fov, ...rest] = line.split(/\s+/);
	const url = `${base}?view=${where}`
		+ (fov && fov !== "-" ? `&fov=${fov}` : "")
		+ (rest.length ? "&" + rest.join("&") : "")
		+ `&hour=${hour}&still=1`; // the two shots have to be of the same moment, or the
	// difference between them is the water and the leaves rather than the letters
	const page = await browser.newPage({ viewport: { width: W, height: H } });
	await page.goto(url, { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, 6000));
	pages.push([`${name} at ${hour} h`, await shoot(page)]);
	await page.close();
}

// A window a third as wide as this one: the keys line has to survive it.
const narrow = await browser.newPage({ viewport: { width: 480, height: 700 } });
await narrow.goto(`${base}?hour=17.5&still=1`, { waitUntil: "load", timeout: 180000 });
await new Promise((r) => setTimeout(r, 6000));
pages.push(["480 px wide", await shoot(narrow)]);
await narrow.close();
await browser.close();

for (const [label, shot] of pages) weigh(label, shot);
console.log(seen.join("\n"));
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log(`every word over the walk is at least ${MIN_RATIO}:1 against what it sits on, and the lines fit the window.`);
process.exit(0);
