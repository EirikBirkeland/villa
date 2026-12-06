// menucheck — the owner's version menu, looked at from the browser rather than from the files
//
//   node tools/menucheck.js                       the menu of this folder
//   node tools/menucheck.js <url>                 some other copy of it
//   node tools/menucheck.js --newest 0.99.0       the version that should be marked Newest
//
// `releases/index.html` is how the owner sees everything this Villa has released: it lists every version, prints
// one of them in full at `?v=<version>` from the notes file beside it, and points "development" back at the working
// copy. `releasecheck.js` already weighs the shelf behind it — folders, ledger, notes, whole copies — but none of
// this page had ever been opened in a browser. A ledger that reads fine and renders nothing would still be a shelf
// nobody can walk into.
//
// So: does the overview list the releases it has, is the newest marked as newest and printed first, does the
// development link point one folder up, does a version's page carry its description, does an old one whose notes
// were only just written carry one too, and does the released copy named by a row actually answer?
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const positional = argv.filter((a, i) => !a.startsWith("--") && (i === 0 || !argv[i - 1].startsWith("--")));
const flagValue = (name, fallback) => {
	const i = argv.indexOf(name);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const base = positional[0] || "http://localhost:8090/villa/releases/index.html";
// The shelf is the folder the menu sits in: releases/. A release is `v<version>/` inside it, and the working copy
// the "development" link points at is one folder above.
const shelfRoot = base.replace(/index\.html$/, "");
const expectedDevelopment = shelfRoot.replace(/releases\/$/, "");

const raw = JSON.parse(readFileSync("releases/releases.json", "utf8"));
const list = Array.isArray(raw) ? raw : Object.values(raw);
const newest = flagValue("--newest", list[0].version);
// An old release whose notes file exists: this is the case that silently shows nothing, because notes were only
// written by release.sh from 0.99.3 onwards and two older versions had to be filled in by hand.
const late = flagValue("--late", list.filter((r) => r.version !== newest).find((r) => {
	try {
		return readFileSync(`releases/notes/v${r.version}.md`, "utf8").length > 40;
	} catch (error) {
		return false;
	}
})?.version);

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"] });
const problems = [];

const read = async (url) => {
	const page = await browser.newPage();
	const misses = [];
	try {
		return await readPage(page, url, misses);
	} finally {
		await page.close();
	}
};

const readPage = async (page, url, misses) => {
	page.on("response", (r) => {
		// The portal's own tabs script is served above this folder and is not this Villa's to provide.
		if (r.status() >= 400 && !/\/tabs\.js$/.test(r.url())) misses.push(`${r.status()} ${r.url()}`);
	});
	let response = null;
	let status = 0;
	try {
		response = await page.goto(url, { waitUntil: "load", timeout: 120000 });
		status = response ? response.status() : 0;
	} catch (error) {
		return { status: 0, misses, rows: 0, badgeRow: null, development: null, releaseText: null, url, threw: String(error.message).slice(0, 90) };
	}
	const out = await page.evaluate(() => ({
		rows: document.querySelectorAll(".version").length,
		badgeRow: (() => {
			const badge = document.querySelector(".badge");
			if (!badge) return null;
			const row = badge.closest(".version");
			return { text: badge.textContent, row: row ? row.textContent.replace(/\s+/g, " ").slice(0, 120) : null };
		})(),
		development: document.getElementById("development") ? document.getElementById("development").href : null,
		releaseText: (() => {
			const el = document.getElementById("release") || document.getElementById("releases");
			return el ? el.innerText.replace(/\s+/g, " ") : null;
		})(),
	}));
	return { status, misses, ...out, url };
};

const overview = await read(base);
console.log(`${base}`);
console.log(`  ${overview.status}, ${overview.rows} rows, badge "${overview.badgeRow ? overview.badgeRow.text : "none"}" on: ${overview.badgeRow ? overview.badgeRow.row : "-"}`);
console.log(`  development link: ${overview.development}`);
if (overview.status !== 200) problems.push(`the menu answered ${overview.status}`);
if (overview.rows < list.length) problems.push(`${overview.rows} rows printed for ${list.length} releases in the ledger`);
if (!overview.badgeRow || overview.badgeRow.text !== "Newest") problems.push("nothing is marked Newest");
else if (!overview.badgeRow.row.includes(`v${newest}`)) problems.push(`Newest is not v${newest}: "${overview.badgeRow.row}"`);
if (overview.development && overview.development.replace(/\/$/, "") !== expectedDevelopment.replace(/\/$/, "")) {
	problems.push(`the development link is ${overview.development}, expected ${expectedDevelopment} — the working copy beside the shelf`);
}

const one = await read(`${base}?v=${newest}`);
console.log(`  ?v=${newest}: ${one.status}, "${(one.releaseText || "").slice(0, 110)}"`);
if (!one.releaseText || one.releaseText.length < 120) problems.push(`the page for v${newest} says hardly anything — is its notes file missing?`);

if (late) {
	const older = await read(`${base}?v=${late}`);
	console.log(`  ?v=${late} (an older release with notes): "${(older.releaseText || "").slice(0, 110)}"`);
	if (!older.releaseText || older.releaseText.length < 120) problems.push(`the page for v${late} says hardly anything — is its notes file missing?`);
}

const walkIn = await read(`${shelfRoot}v${newest}/index.html`);
console.log(`  walking into v${newest}: ${walkIn.status}`);
if (walkIn.status !== 200) problems.push(`v${newest}/index.html answered ${walkIn.status}`);

for (const page of [overview, one, walkIn]) if (page.misses.length) problems.push(`${page.url}: ${page.misses.join(", ")}`);

await browser.close();
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log(`the menu lists ${list.length} releases, marks v${newest} Newest, describes what it lists, and the version it names can be walked in.`);
process.exit(0);
