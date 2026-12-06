// nonsense — every documented switch, fed a value that cannot be used
//
//   node tools/nonsense.js
//
// The address bar is for whoever is building the Villa, which means a mistyped switch is an ordinary accident rather
// than something to shrug at: `?hour=noon`, a `?sun=` from a script that had no number to pass, `?wet=yes`. A NaN does
// not throw. It travels into a light's intensity, or a colour, or a vertex, and the Villa draws a black frame and
// says nothing whatever — which is the worst kind of fault to be handed, because the picture looks like a broken
// graphics card and not like a typo.
//
// So: every name in the list `src/main.js` documents (read through ./switchlist.js, so a switch added today is in this
// net tomorrow), all at once, set first to a word and then to nothing at all, in a real browser. After each, every
// light, every material colour, every mesh position, rotation and scale, the camera and the frame size are asked
// whether they are numbers.
//
// The Villa as it ships goes through the same net first. Partly because it ought to be clean. Mostly because a check
// that finds nothing anywhere is indistinguishable from a check that looks at nothing, and the counts it prints are
// how that is told apart.
//
// Proved to bite by putting the old one-line `dial` back in `src/main.js` — the one that handed back `Number("noon")`
// — which brought "with every switch set to a word, the Villa has numbers that are not numbers: light sunLight.intensity,
// light hemi.intensity, light sunLight.range ...", exit 1. Both fixes are committed; run `node tools/switches.js
// --papers` after adding a switch, and this after changing how any switch is read.
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";
import { documentedSwitches } from "./switchlist.js";

requireHeadroom();

const names = [...documentedSwitches().keys()];
const VARIANTS = [
	{ label: "the Villa as it ships", query: "" },
	{ label: "every switch set to a word", query: names.map((n) => `${n}=nonsense`).join("&") },
	{ label: "every switch left empty", query: names.map((n) => `${n}=`).join("&") },
];

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const problems = [];

for (const v of VARIANTS) {
	const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 120)));
	const url = `http://localhost:8090/villa/index.html${v.query ? "?" + v.query : ""}`;
	await page.goto(url, { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, 9000));
	const found = await page.evaluate(() => {
		const villa = window.__villa;
		const fin = Number.isFinite;
		const bad = [];
		let lights = 0;
		let mats = 0;
		let meshes = 0;
		for (const l of villa.scene.lights) {
			lights++;
			for (const key of ["intensity", "range", "specularIntensity", "diffuse"]) {
				const x = l[key];
				if (typeof x === "number" && !fin(x)) bad.push(`light ${l.name}.${key}`);
			}
			if (l.diffuse && !(fin(l.diffuse.r) && fin(l.diffuse.g) && fin(l.diffuse.b))) bad.push(`light ${l.name}.diffuse`);
		}
		for (const m of villa.scene.materials) {
			mats++;
			for (const key of ["albedoColor", "emissiveColor", "specularColor", "ambientColor"]) {
				const c = m[key];
				if (c && !(fin(c.r) && fin(c.g) && fin(c.b))) bad.push(`material ${m.name}.${key}`);
			}
		}
		for (const m of villa.scene.meshes) {
			meshes++;
			for (const key of ["position", "rotation", "scaling"]) {
				const p = m[key];
				if (p && !(fin(p.x) && fin(p.y) && fin(p.z))) bad.push(`mesh ${m.name}.${key}`);
			}
		}
		for (const key of ["x", "y", "z"]) {
			if (!fin(villa.camera.position[key])) bad.push(`camera.position.${key}`);
			if (!fin(villa.camera.rotation[key])) bad.push(`camera.rotation.${key}`);
		}
		if (!fin(villa.camera.fov)) bad.push("camera.fov");
		const wide = villa.engine.getRenderWidth();
		const high = villa.engine.getRenderHeight();
		if (!(wide > 0 && high > 0)) bad.push(`the frame is ${wide} x ${high}`);
		return { bad, lights, mats, meshes, wide, high };
	});
	await page.close();
	const counted = `${found.lights} lights, ${found.mats} materials, ${found.meshes} meshes, a ${found.wide}x${found.high} frame`;
	if (errors.length) {
		problems.push(`${v.label}: the page threw: ${errors.join(" | ")}`);
		console.log(`  ${v.label.padEnd(28)} THREW after ${counted}`);
		continue;
	}
	if (found.bad.length) {
		problems.push(`with ${v.label}, the Villa has numbers that are not numbers: ${found.bad.slice(0, 6).join(", ")}${found.bad.length > 6 ? ` and ${found.bad.length - 6} more` : ""}`);
		console.log(`  ${v.label.padEnd(28)} ${found.bad.length} bad numbers among ${counted}`);
	} else {
		console.log(`  ${v.label.padEnd(28)} every number is a number: ${counted}`);
	}
}

await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log(`a misspelt switch leaves the Villa's own numbers in place: ${names.length} of them tried, with a word in and with nothing in.`);
