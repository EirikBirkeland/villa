// Run a word of JavaScript against the running Villa, print what the page says, and keep the picture.
//   node tools/live.js <script.js> <out.png> [url]

import { chromium } from "playwright-core";
import fs from "node:fs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();
const file = process.argv[2];
const out = process.argv[3] || "pictures/tmp-probe.png";
const url = process.argv[4] || "http://localhost:8090/villa/index.html?still=1";
const source = fs.readFileSync(file, "utf8");

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: [
		"--no-sandbox",
		"--disable-dev-shm-usage",
		"--use-angle=vulkan",
		"--enable-features=Vulkan",
		"--hide-scrollbars",
	],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on("console", (m) => console.log("page:", m.text()));
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto(url, { waitUntil: "load", timeout: 120000 });
// The Villa says it is up by putting a plate on the screen; the oops box means it did not stand.
await page.waitForFunction(() => !!window.__villa || !(document.getElementById("oops") || { hidden: true }).hidden, { timeout: 180000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 6000));
try {
	await page.evaluate(source);
} catch (error) {
	console.log("EVAL FAILED:", error.message.split("\n").slice(0, 4).join(" / "));
}
await new Promise((r) => setTimeout(r, 4000));
await page.screenshot({ path: out });
await browser.close();
