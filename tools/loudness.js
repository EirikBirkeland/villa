#!/usr/bin/env node
// IS THE MIX ACTUALLY BALANCED? — and is anything clipping?
//
//   node tools/loudness.js
//
// Every recording in the Villa is brought up by `recordingGain`, which takes the smaller of two numbers: what
// would put its loudest moment at nine tenths of full scale, and what would put its STEADY loudness at a
// twelfth. Whichever is smaller wins. Then `LEVEL` scales the result against the master.
//
// WHY THIS TOOL EXISTS
//
// For several sessions a scratch probe reported that `stream-trickle.mp3` finished "11.6 dB under its own
// setting" and that was filed as a fault. It was not a fault, and the number did not mean what it looked like.
//
// The 11.6 dB is measured against the STEADY target. But the steady target can never bind on any of the four
// files: each one has a crest factor — the gap between its loudest moment and its steady level — of between 17
// and 29 decibels, and a recording with a loud splash in it cannot be lifted to a steady level without its
// splashes going past full scale. So the ceiling always wins, and `recordingGain` is in practice pure peak
// normalisation. The steady target is a number that is never reached.
//
// What a listener actually perceives is the balance BETWEEN sounds, not any sound's distance from an absolute
// target. So this tool reports that: what each sound delivers against the master, and how far the bed sits from
// the balance `LEVEL` asked for. On the numbers today, the trickle sits 4.2 dB further under the frogs than
// `LEVEL` intended. That is inside the error of a mix that was, in its own words, "worked out by ear". It is
// reported, not fixed — and the tool says so rather than crying wolf about it.
//
// WHAT THIS TOOL FAILS ON, AND WHY IT FAILS ON SO LITTLE
//
// Only one thing: **a sound that clips.** A recording whose peak, after its gain and its `LEVEL`, goes past the
// ceiling is a click and not a sound, and this has happened before — a comment in `src/sound.js` records a bed
// left standing at 1.1 against a master of 0.9, "a clipped wash over the garden", because a recording's gain was
// applied twice. A check with that history behind it has teeth.
//
// It does NOT fail on the balance table below, and the reason is worth writing down. The table shows each sound
// sitting further under the loudest than `LEVEL` asked for — but that drift is entirely accounted for by the
// crest factors: the raven has a 17.6 dB crest and the trickle a 29.1 dB one, and the 11.5 dB between those two
// is the 11.4 dB of "drift". Nothing has drifted. The sounds were always going to land there, because a splash
// cannot be lifted without clipping. A check that faults on the mix the master has already heard and accepted is
// a check that will be ignored the first time it is wrong, so it stays out.
//
// The balance is REPORTED because it answers a question that has been open for several sessions, and it is
// judged by an ear, which this tool does not have.
//
// Exits 0 when nothing clips, 1 when something does.

import { launchBrowser, settle } from "./browser.js";

const CEILING = 0.9;   // the same ceiling `recordingGain` refuses to go past

const { browser } = await launchBrowser({ verbose: false });
const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
page.on("pageerror", (e) => console.log(`loudness: the page said "${String(e.message).slice(0, 200)}"`));

await page.goto("http://localhost:8090/villa/index.html", { waitUntil: "domcontentloaded", timeout: 180000 });
await settle(page, { frames: 4, ceilingMs: 20000 });

const report = await page.evaluate(async (CEILING) => {
	const { recordingGain, LEVEL, RECORDINGS } = await import("/villa/src/sound.js");
	const db = (v) => (20 * Math.log10(Math.max(v, 1e-9))).toFixed(1);
	const ctx = new AudioContext();
	const out = [];
	// The same sampling `recordingGain` does — every seventh frame — because measuring the file more carefully
	// than the code does would report a file the Villa is not playing.
	for (const [name, spec] of Object.entries(RECORDINGS)) {
		// Fetched exactly the way `buildSound` fetches it: relative to the page, no leading slash. A leading slash
		// here asked for `/sounds/frogs-night.mp3` while the Villa is served from `/villa/`, and the failure that
		// produced was "unable to decode audio data" — a 404 page handed to a decoder, reported as though the
		// recording were corrupt.
		const res = await fetch(spec.file);
		if (!res.ok) throw new Error(`${name}: ${spec.file} came back ${res.status}`);
		const a = await ctx.decodeAudioData(await res.arrayBuffer());
		let peak = 0, sum = 0, n = 0;
		for (let ch = 0; ch < a.numberOfChannels; ch++) {
			const d = a.getChannelData(ch);
			for (let i = 0; i < d.length; i += 7) {
				const v = Math.abs(d[i]);
				if (v > peak) peak = v;
				sum += v * v;
				n++;
			}
		}
		const rms = Math.sqrt(sum / Math.max(1, n));
		const byPeak = CEILING / Math.max(peak, 1e-4);
		const byRms = 0.12 / Math.max(rms, 1e-4);
		const gain = recordingGain(a);
		const level = LEVEL[name] ?? null;
		out.push({
			name, file: spec.file, seconds: +a.duration.toFixed(1), channels: a.numberOfChannels,
			peakDb: db(peak), rmsDb: db(rms), crestDb: db(peak / rms),
			gain: +gain.toFixed(3),
			boundBy: byPeak <= byRms ? "peak" : "steady",
			steadyAfter: rms * gain,
			afterPeak: peak * gain,
			afterPeakDb: db(peak * gain),
			// the steady target, reached or not
			shortOfSteady: +(20 * Math.log10(Math.max(rms * gain, 1e-9) / 0.12)).toFixed(1),
			level,
			delivered: level === null ? null : rms * gain * level,
			// what the balance WOULD be if every file reached the steady target, which is what LEVEL was set against
			designed: level === null ? null : 0.12 * level,
		});
	}
	return out;
}, CEILING);

const dbv = (v) => (v === null ? "—" : (20 * Math.log10(Math.max(v, 1e-9))).toFixed(1));
const faults = [];

console.log("name      file                        sec   crest   gain   bound by   steady after gain   short of the 0.12 target");
for (const r of report) {
	console.log(
		`${r.name.padEnd(9)} ${r.file.padEnd(27)} ${String(r.seconds).padStart(4)}  ${String(r.crestDb).padStart(4)} dB  ${String(r.gain).padStart(6)}   ${r.boundBy.padEnd(6)}   ${dbv(r.steadyAfter).padStart(6)} dB          ${dbv(r.steadyAfter / 0.12)} dB`,
	);
	// Written in the same numbers as the ceiling, which is a fraction of full scale and NOT decibels. The first
	// version of this line said "peaks at 5.1 dB ... past the 0.9 ceiling", which is a decibel measured against a
	// linear limit — a sentence that reads as wrong even when the fault it reports is real.
	if (r.afterPeak > CEILING + 1e-6) faults.push(`${r.name} peaks at ${r.afterPeak.toFixed(3)} of full scale after its gain, past the ${CEILING} ceiling (${r.afterPeakDb} dB) — that is a click, not a sound`);
}

console.log("\nwhat reaches the master, loudest first:");
const delivered = report.filter((r) => r.delivered !== null).sort((a, b) => b.delivered - a.delivered);
for (const r of delivered) {
	console.log(`  ${r.name.padEnd(9)} ${dbv(r.delivered).padStart(6)} dB   (LEVEL says ${(r.level * 100).toFixed(0)}% of the master)`);
}

// The balance. Reported, not judged — see the note at the top of this file about crest factors.
const loudest = delivered[0];
if (loudest) {
	console.log(`\nthe balance, against ${loudest.name} at ${dbv(loudest.delivered)} dB (REPORTED, NOT JUDGED):`);
	for (const r of delivered.filter((x) => x !== loudest)) {
		const actual = 20 * Math.log10(r.delivered / loudest.delivered);
		const wanted = 20 * Math.log10(r.designed / loudest.designed);
		const drift = actual - wanted;
		console.log(`  ${r.name.padEnd(9)} ${actual.toFixed(1).padStart(6)} dB down, ${wanted.toFixed(1).padStart(6)} dB down as LEVEL asked — ${drift >= 0 ? "+" : ""}${drift.toFixed(1)} dB of it is crest factor, not drift`);
	}
}

// The one thing that is unambiguously wrong: a sound pushed past the ceiling once its LEVEL is applied. This is
// the gain chain the Villa actually runs — `recordingGain`, then `LEVEL`, then the bed's own fade — so the peak
// is measured at the end of it rather than in the middle.
console.log("\nthe last step, after LEVEL is applied:");
for (const r of report) {
	if (r.level === null) continue;
	const after = r.afterPeak * r.level;
	const clip = after > CEILING + 1e-6;
	console.log(`  ${r.name.padEnd(9)} peak ${r.afterPeak.toFixed(3)} after its gain, x ${(r.level * 100).toFixed(0)}% = ${after.toFixed(3)} against a ceiling of ${CEILING}  ${clip ? "CLIPS" : ""}`);
	if (clip) faults.push(`${r.name} peaks at ${after.toFixed(3)} once LEVEL is applied, past the ${CEILING} ceiling — that is a click, not a sound`);
}

if (faults.length) {
	console.log(`\nFAULTS:\n  ${faults.join("\n  ")}`);
	process.exitCode = 1;
} else {
	console.log("\nnothing clips. The balance table above is information, not a verdict: whether it is right is the master's ear.");
}

await browser.close();