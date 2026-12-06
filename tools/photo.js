// photo — one picture of one address, taken once the Villa has really drawn something.
//
//   node tools/photo.js <url> <out.png> [width] [height] [frames]
//
// Why this exists next to `screenshot`: that tool hands the job to Chromium's own `--screenshot` with a
// `--virtual-time-budget`, and with a WebGL scene the snapshot sometimes lands on a canvas that has not been
// composited yet. What comes back is a flat, near-black frame with the words still drawn over it — and it says
// nothing about the Villa. The crease pass makes every frame cost about as much again, so it met these blank
// pictures far more often than anything else did, and they were blamed on it for a while.
//
// ASK THE CANVAS, DON'T COUNT FRAMES. The old version waited for a number of animation frames and then looked
// at what it got, which is a fair test on a quiet machine and a nonsense one on a pinched one: the Villa runs at
// one to seven frames a second in here, so "forty frames" means anything from six seconds to half a minute, and
// while the machine is short of memory the first COMPOSITED frame can be later than any of that. This version
// takes a picture, measures it for colour, and asks again — a frame that never drew is ONE FLAT COLOUR with the
// words on it, so four or five distinct tints means nothing was drawn and a hundred and twenty means it was.
// The first picture with colour in it is the one that is kept.
//
// TWO LADDERS, because a picture can fail to arrive for more than one reason: a big frame of the whole villa
// costs a good deal more than a small one on the software rasteriser, and ANGLE's Vulkan has its own bad hours.
// So the tool walks the picture down — whole, three quarters, half — and the backend down — Vulkan, then
// software — and TELLS you which of each it ended up taking. A preview a quarter smaller than asked is a
// preview; a flat one is a lie, and one has already been shipped behind a green "Released".
//
// ONE WARNING, written the hard way. A frame that stays flat at EVERY rung is far more likely to be the ADDRESS
// BAR than the machine. The worst hour of this file's life concluded that the sandbox had stopped compositing
// altogether, on the strength of six flat rungs plus a control run on a shipped release that came back flat too
// — and the control was worthless, because it asked the same address, and the address was ?view=lampwalk: a
// camera NAME, which only this tool and its two siblings know how to resolve, and which the Villa turned into
// five NaNs. A camera at NaN draws nothing, everywhere, without a word of complaint, and the sandbox was blamed
// for two sessions over it. The name lookup below is what was missing. So if a flat frame survives the lookup,
// read the URL before you read the machine, and photograph the same hour with tools/skybands.js to find out
// which of the two is lying.
//
// AND THE SECOND LESSON, learned an hour after the first and of the same kind. Learning the name lookup was not
// enough, because the lookup was BROKEN and printed the opposite of what it did: it put the resolved numbers
// into a variable the navigation never read, and even that variable was wrong — `url.replace("?view=name", "view=
// numbers")` eats the `?`, which leaves a URL with no query at all. So `?view=skycrown&hour=12.4` loaded the
// Villa at the opening hour on the opening stand, painted a beautiful villa where a noon crown was asked for, and
// logged a line swearing the name had been looked up. `spread` could not catch it: the opening stand is a
// something, not a flat slate. THAT is the hole in this file — it asked "did anything draw?" when the question is
// "did the thing I asked for draw?" — and the answer is the stand check at `askedView` below: the live camera is
// read off the page and compared with the numbers asked for (yaw and pitch to three degrees, x and z to half a
// metre, height left out because `walk.settle()` legitimately puts a 1.6 m camera at 1.74 m), and a mismatch is
// fatal. An unknown name is refused before a browser is even started.
//
//	<frames> is a LEGACY argument and is capped at four: it used to be how many animation frames to sit through,
//	which is the unit that lied (see `glances` below). Every caller may keep passing it and it now means nothing
//	stricter than "let the compositor have its first few frames".

import fs from "node:fs";
import { PNG } from "pngjs";
import { requireHeadroom } from "./headroom.js";
import { launchBrowser } from "./browser.js";

requireHeadroom();

const [url, out, wArg, hArg, framesArg] = process.argv.slice(2);
if (!url || !out) {
	console.log("usage: node tools/photo.js <url> <out.png> [width] [height] [frames]");
	process.exit(1);
}
const width = Number(wArg || 1280);
const height = Number(hArg || 720);
const frames = Number(framesArg || 24);

// A CAMERA NAME IS NOT A CAMERA. `tools/cameras.txt` is where the standing views are kept under names —
// `lampwalk`, `skyline`, `musekoi` — and `tools/photos.sh` and `tools/skybands.js` both look the name up there
// before they say anything to the Villa. This tool did not, and `?view=lampwalk` reached the page as five NaNs,
// which does not draw a wrong villa: it draws NO villa, a flat slate with the words over it. That mistake cost a
// session of blaming the sandbox for refusing to composite (`NOTES.md`, the hundred and thirteenth), so the name
// is looked up here too, out loud, and a name that is not in the file is said to be the address bar's fault and
// not the machine's.
const named = url.match(/[?&]view=([^&]*)/);
let shot = url;
let askedView = null;
let unknownName = null;
if (named) {
	const asked = decodeURIComponent(named[1]);
	const numbers = asked.split(",").map(Number);
	if (numbers.length === 5 && numbers.every(Number.isFinite)) {
		askedView = numbers;
	} else {
		const line = fs.readFileSync(new URL("./cameras.txt", import.meta.url), "utf8")
			.split("\n")
			.map((l) => l.split(/\s+/))
			.find((p) => p[0] === asked);
		if (line) {
			askedView = line[1].split(",").map(Number);
			// The matched text carries the `?` or `&` in front of `view=`, and the FIRST version of this put the
			// numbers in without it: `index.html?view=skycrown` became `index.htmlview=-4,1.6,...`, a URL with no
			// query at all, which loads the Villa on its opening stand at the opening hour and paints a villa where
			// a sky was asked for. It is kept in this shape on purpose, with the punctuation copied from what was
			// matched, so the same trap cannot be rebuilt by a tired hand.
			shot = url.replace(named[0], `${named[0][0]}view=${line[1]}`);
			// ...AND THE FLAGS AT THE END OF THE LINE HAVE TO COME TOO. A camera in `tools/cameras.txt` may carry
			// `down=1`, which means it stands in the Museum under the lawn and only the browser can put it there.
			// This dropped them: `?view=museraven` was replaced by its five numbers and nothing else, so a camera
			// that stands in the hall came out as a picture of the RAIN ON THE LAWN — a picture of the wrong place,
			// which is worse than no picture because it gets believed. Anything on the line shaped like `key=value`
			// is now carried across.
			// ...and only the ones not already asked for. `tools/photos.sh` reads the same file and appends the same
			// column itself, so a run through it would otherwise put `down=1` on the address bar twice. Harmless, but
			// a URL that says the same thing twice is a URL that makes you read it twice.
			const flags = line.slice(2).filter((f) => /^[A-Za-z]+=/.test(f) && !new RegExp(`[?&]${f.split("=")[0]}=`).test(shot));
			if (flags.length) {
				const joined = flags.join("&");
				shot = /\?/.test(shot) ? `${shot}&${joined}` : `${shot}?${joined}`;
			}
			console.log(`photo: view "${asked}" is ${line[1]} in tools/cameras.txt${flags.length ? `, with ${flags.join(" ")}` : ""}`);
		} else {
			// REFUSED, and no picture is taken. The Villa will not understand a name it does not know, so the shot
			// would be of the opening stand filed under this name — which is the lie this file spent a session
			// telling by accident. A caller that wants the opening stand asks for it by number, like everything else.
			unknownName = asked;
		}
	}
}

// REFUSED BEFORE A BROWSER IS STARTED, because a name nobody knows cannot be put in the address bar: the shot
// would be of the opening stand filed under a name it never stood at, and a picture of the wrong stand gets
// believed in a way that no picture never does.
if (unknownName) {
	console.log(`photo: "${unknownName}" is neither a camera in tools/cameras.txt nor x,y,z,yaw,pitch — no picture taken.`);
	process.exit(3);
}

// ONE BACKEND, AND IT IS THE GPU. This used to walk down from the GPU to the software rasteriser when a picture
// came back flat, on the reasoning that a smaller or slower picture beats none. Software rendering is banned in
// this folder now, so the ladder is gone: `tools/browser.js` starts the GPU or throws, and a flat picture here
// is reported as a flat picture rather than retried on a different renderer.
// The ladder that IS still here is the size one below, which is a different question and a fair one: a picture a
// third smaller is still a picture of the same Villa.
const steps = [1, 0.75, 0.5];
// How many times one combination looks at the canvas, and how long it sits between looks. This is the real
// patience, and it is in milliseconds — see `glances` above for why it is not in frames.

// Every picture in this folder comes through here, so the flags every other tool needs live in `browser.js`
// and are asked for once rather than copied again into this file.
const launch = () =>
	launchBrowser({
		extra: ["--hide-scrollbars", "--mute-audio", "--force-device-scale-factor=1"],
	});

// How much colour a picture has. Sampled thin and capped early: a drawn frame runs into thousands of tints and
// a blank one into two or three dozen, and nothing in between is interesting.
const spread = (file) => {
	const png = PNG.sync.read(fs.readFileSync(file));
	const seen = new Set();
	for (let i = 0; i < png.data.length; i += 4 * 97) {
		seen.add((png.data[i] >> 3) * 1024 + (png.data[i + 1] >> 3) * 32 + (png.data[i + 2] >> 3));
		if (seen.size > 400) break;
	}
	return seen.size;
};

const sit = (count) => new Promise((done) => {
	let left = count;
	const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
	requestAnimationFrame(tick);
});

// Waiting on WALL CLOCK and not on animation frames. This is the whole reason this file was rewritten twice.
// The first version asked the page for N animation frames and took the picture, which is a fine question only
// while the page can answer it: this Villa draws two or three frames a second in software, and Playwright gives
// an `evaluate` thirty seconds before it gives up. At three frames a second forty of them is thirteen seconds
// and all is well; at one frame a second it is forty, the evaluate REJECTS, the reject is caught and thrown away,
// and the screenshot goes off immediately after the load — a flat slate with the words on it. Which is exactly
// the fault this tool was written to catch, and for a whole session it was catching itself: every "the machine
// will not paint" this afternoon was this timeout, and the SAME address photographed by `tools/skybands.js`,
// which waits on its own clock, came out at 401 colours the same minute.
//
// So the ask is now in SECONDS, which is the unit the renderer is actually slow in. The first glance is early
// and the glances are close together, because a warm machine paints in three seconds; the patience is all at the
// end, for a cold one.
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const glances = [1500, 2000, 2000, 3000, 3000, 4000, 5000, 5000, 8000, 8000, 10000];

// One rung per size. There is no longer a backend to walk down, because the GPU is the only renderer here.
const attempts = [];
for (const step of steps) attempts.push({ step });

let go = 0;
for (const a of attempts) {
	const w = Math.round(width * a.step);
	const h = Math.round(height * a.step);
	go += 1;
	const { browser } = await launch();
	const page = await browser.newPage({ viewport: { width: w, height: h } });
	page.on("pageerror", (e) => console.log("pageerror:", e.message));
	await page.goto(shot, { waitUntil: "load", timeout: 120000 });
	await page
		.waitForFunction(() => !!window.__villa || !(document.getElementById("oops") || { hidden: true }).hidden, {
			timeout: 180000,
		})
		.catch(() => {});
	// ONE SHORT FRAME WAIT TO GET THE COMPOSITOR MOVING, with its timeout said out loud so a slow machine is
	// normal here rather than a silent exception two lines below. The caller's <frames> is CAPPED at four on
	// purpose: asking for forty on a machine that paints one frame a second is a thirty second stall on a promise
	// that is about to be abandoned anyway.
	await page.evaluate(sit, Math.min(4, frames || 2)).catch(() => {});
	// THE STAND IS CHECKED BEFORE THE PICTURE IS TAKEN, and this is the paragraph that stops a tool lying.
	// `photo.js` spent its whole life announcing that it had resolved a camera name and then navigating the URL
	// it started with, so `?view=skycrown` reached the page as a name, the Villa refused it (as it now does, out
	// loud), and the visitor was photographed standing where the Villa always opens — a villa, in a picture filed
	// as a sky, at the opening hour, with a line in the log swearing the name had been looked up. Nothing was flat,
	// so nothing was caught: the `spread` test asks whether ANYTHING was drawn, and the opening stand is a
	// beautiful something. A picture of the wrong stand is worse than no picture, because it gets believed.
	//
	// So: read the live camera and compare it with the numbers asked for. Yaw and pitch are what decide WHAT is
	// in the frame, so they are held tight (0.05 rad, under three degrees); x and z are held to half a metre; and
	// HEIGHT is left out on purpose, because `walk.settle()` stands the visitor on the floor and a camera asked
	// for 1.6 of a metre legitimately comes back at 1.74.
	if (askedView) {
		const live = await page.evaluate(() => {
			const c = window.__villa && window.__villa.scene.activeCamera;
			return c ? { x: c.position.x, z: c.position.z, yaw: c.rotation.y, pitch: c.rotation.x } : null;
		}).catch(() => null);
		const [ax, , az, ayaw, apitch] = askedView;
		const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
		const off = live
			? {
					place: Math.max(Math.abs(live.x - ax), Math.abs(live.z - az)),
					yaw: Math.abs(wrap(live.yaw - ayaw)),
					pitch: Math.abs(live.pitch - apitch),
				}
			: null;
		if (!off) {
			console.log("photo: the page has no camera to read, so the stand cannot be checked — the picture is unverified.");
		} else if (off.place > 0.5 || off.yaw > 0.05 || off.pitch > 0.05) {
			console.log(`photo: ASKED for ${askedView.join(",")} but the villa is standing at `
				+ `${live.x.toFixed(2)},${live.z.toFixed(2)} yaw ${live.yaw.toFixed(2)} pitch ${live.pitch.toFixed(2)}`
				+ ` — that is not the stand that was asked for, so this picture is thrown away.`);
			await browser.close();
			process.exit(3);
		} else {
			console.log(`photo: the villa is on the stand asked for — yaw ${live.yaw.toFixed(2)}, pitch ${live.pitch.toFixed(2)}, `
				+ `${live.x.toFixed(1)},${live.z.toFixed(1)} (${(live.pitch * 180 / Math.PI).toFixed(0)} degrees of elevation).`);
		}
	}
	let wide = 0;
	for (const wait of glances) {
		await sleep(wait);
		await page.screenshot({ path: out });
		wide = spread(out);
		if (wide >= 120) break;
	}
	await browser.close();
	if (wide >= 120) {
		const where = a.step < 1 ? `, asked for ${width}x${height} and the machine would not paint it` : "";
		const how = a.backend === "vulkan" ? "" : ` on ${a.backend}`;
		const again = go > 1 ? ` (took ${go} goes)` : "";
		console.log(`${out} — ${w}x${h}${where}${how}, ${wide} colours in the sample${again}`);
		process.exit(0);
	}
	console.log(`${out} stayed flat at ${w}x${h} on ${a.backend} through ${glances.length} asks (${wide} distinct colours`
		+ " sampled) — moving down the ladder");
}
console.log(`${out} is still flat after ${attempts.length} combinations of size and backend:`
	+ " the Villa is not drawing.");
process.exit(2);
