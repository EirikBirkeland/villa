// doubleclick — what a visitor sees when they open index.html without a server
//
//   node tools/doubleclick.js
//
// The rule is that a visitor opens `index.html` in a browser and is standing in the Villa. That works when the folder
// is served, and cannot work when it is double-clicked: a browser will not let a `file://` page load its own modules,
// and it fails quietly — a blank page and nothing said. `index.html` carries a short inline listener for exactly that,
// which fills the `#oops` banner with what has happened and what to do about it.
//
// This checks both halves, because a banner that cries wolf is as bad as no banner:
//
//   opened as a file    the banner must be up, must say the page has to be served, and nothing must have drawn
//   opened from http    the banner must be hidden, the Villa must be there, and a frame must have been drawn
//
// Proved to bite by taking the listener out of `index.html`, which leaves the `file://` half silent: the tool answers
// "the page drew nothing and said nothing". Restored after.
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const FILE = "file:///work/villa/index.html";
const SERVED = "http://localhost:8090/villa/index.html";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const problems = [];

// Half one: double-clicked.
{
	const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 120)));
	await page.goto(FILE, { waitUntil: "load", timeout: 60000 });
	await new Promise((r) => setTimeout(r, 5000));
	const seen = await page.evaluate(() => {
		const box = document.getElementById("oops");
		return { hidden: !box || box.hidden, text: box ? box.textContent : "", villa: typeof window.__villa !== "undefined" };
	});
	await page.close();
	if (seen.villa) problems.push("opened as a file: the Villa started, which no browser is allowed to do from a file:// page — check what this tool is pointing at");
	if (seen.hidden || !seen.text.trim()) problems.push(`opened as a file: the page drew nothing and said nothing${errors.length ? ` (it threw: ${errors.join(" | ")})` : ""} — the banner in index.html is not filling`);
	else if (!/serv/i.test(seen.text) || !/file/i.test(seen.text)) problems.push(`opened as a file: the banner says "${seen.text.slice(0, 160)}", which does not tell a visitor the folder has to be served`);
	else console.log(`opened as a file: banner up — "${seen.text}"`);
}

// Half two: served. The banner must stay out of the way.
{
	const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
	const errors = [];
	page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 120)));
	await page.goto(SERVED, { waitUntil: "load", timeout: 180000 });
	await new Promise((r) => setTimeout(r, 9000));
	const seen = await page.evaluate(() => {
		const box = document.getElementById("oops");
		const v = window.__villa;
		return { hidden: !box || box.hidden, text: box ? box.textContent : "", villa: !!v, meshes: v && v.scene ? v.scene.meshes.length : 0 };
	});
	await page.close();
	if (!seen.hidden || seen.text.trim()) problems.push(`served over http: the banner is up and should not be — "${seen.text.slice(0, 160)}"`);
	else if (!seen.villa || !seen.meshes) problems.push("served over http: the Villa did not stand up, so this half cannot say anything about the banner");
	else console.log(`served over http: banner hidden, the Villa is there with ${seen.meshes} meshes`);
	if (errors.length) problems.push(`served over http: the page threw: ${errors.join(" | ")}`);
}

await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("double-clicked, the Villa says what is wrong; served, it gets on with being a Villa.");
process.exit(0);
