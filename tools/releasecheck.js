// releasecheck — is every release in the shelf actually walkable, listed and described?
//
//   node tools/releasecheck.js                 check releases/ as it is
//   node tools/releasecheck.js --releases DIR   point at another shelf (used to prove this bites)
//   node tools/releasecheck.js --pictures 5     weigh the newest five previews as pictures as well
//
// `releases/index.html` is the owner's menu: it lists every release and lets them choose which one to walk in.
// Everything it needs is bookkeeping that `release.sh` writes on the way out, and none of it is checked anywhere.
// A version that is listed but has no folder is a link to nothing, a folder that is not listed is work nobody can
// reach, a release copied without a file it loads is a blank page behind a plausible title, and a version with no
// notes file is a page that says nothing about itself even though `CHANGELOG.md` knows what happened.
//
// So this asks, for all of it:
//
//   THE LEDGER     every entry has a folder, an index.html, a summary and a place in the order, no version appears
//                  twice, and no folder sits on the shelf unlisted. The ledger is newest first, which is what the
//                  menu prints.
//   THE DESCRIPTION  a version with a heading in CHANGELOG.md has its notes file beside the menu, because that is
//                  what the menu fetches for `?v=<version>`.
//   THE COPY       every local file the release's own index.html asks for is in that folder — a file the Villa
//                  started loading after release.sh's list was last read is exactly how a released copy goes blank.
//   THE NEWEST COPY  every file release.sh says it copies is compared byte for byte against the newest folder
//                  on the shelf, because a fix can be committed and never shipped.
//   THE PICTURE    the newest previews are weighed with the same floors release.sh uses, so a shelf that has been
//                  tampered with or half-copied shows up as a flat or black frame.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";

const argv = process.argv.slice(2);
const flagValue = (name, fallback) => {
	const i = argv.indexOf(name);
	return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const shelf = flagValue("--releases", "releases");
const pictureCount = Number(flagValue("--pictures", "3"));

const problems = [];
const notes = [];
const jsonPath = join(shelf, "releases.json");
if (!existsSync(jsonPath)) {
	console.log(`no ${jsonPath} — there is no shelf there`);
	process.exit(1);
}
const raw = JSON.parse(readFileSync(jsonPath, "utf8"));
const list = Array.isArray(raw) ? raw : Object.values(raw);
const folders = readdirSync(shelf).filter((d) => /^v\d/.test(d) && statSync(join(shelf, d)).isDirectory());

console.log(`${shelf}: ${list.length} entries in releases.json, ${folders.length} folders on the shelf`);

// THE LEDGER
const seen = new Set();
for (const r of list) {
	if (seen.has(r.version)) problems.push(`${r.version} is listed twice in releases.json`);
	seen.add(r.version);
	const dir = join(shelf, `v${r.version}`);
	if (!existsSync(dir)) problems.push(`${r.version} is listed but has no folder`);
	else if (!existsSync(join(dir, "index.html"))) problems.push(`${r.version} has a folder with no index.html to walk in`);
	if (!r.summary || !String(r.summary).trim()) problems.push(`${r.version} has no summary line for the menu`);
	if (!r.date) problems.push(`${r.version} has no date`);
}
const unlisted = folders.filter((d) => !seen.has(d.slice(1)));
for (const d of unlisted) problems.push(`${d} is on the shelf but not in releases.json — nobody can reach it from the menu`);

// The menu prints the ledger in its order, and the newest first is the deal.
const asNumber = (v) => v.split(".").map((n) => Number(n) || 0);
const after = (a, b) => {
	const x = asNumber(a), y = asNumber(b);
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
	return 0;
};
for (let i = 1; i < list.length; i++) {
	if (after(list[i - 1].version, list[i].version) < 0) {
		problems.push(`${list[i].version} is listed after ${list[i - 1].version} but is the newer of the two — the menu would print them the wrong way round`);
		break;
	}
}

// THE DESCRIPTION
const changelog = existsSync("CHANGELOG.md") ? readFileSync("CHANGELOG.md", "utf8").split("\n") : [];
const isHeading = (line) => line.startsWith("## ");
for (const r of list) {
	const hasHeading = changelog.some((line) => isHeading(line) && line.slice(3).split(/\s/)[0] === r.version);
	const note = join(shelf, "notes", `v${r.version}.md`);
	if (hasHeading && !existsSync(note)) problems.push(`${r.version} has a CHANGELOG entry but no ${note} — the menu's page for it would say nothing`);
	if (!hasHeading && existsSync(note)) notes.push(`${r.version} has a notes file with no CHANGELOG entry`);
}

// THE COPY. Local references only: what a release asks for from its own folder and below.
const LOCAL = /(?:src|href)="([^"?#]+)"/g;
let copiesChecked = 0;
for (const r of list) {
	const dir = join(shelf, `v${r.version}`);
	if (!existsSync(join(dir, "index.html"))) continue;
	const html = readFileSync(join(dir, "index.html"), "utf8");
	const wanted = new Set();
	for (const m of html.matchAll(LOCAL)) {
		const ref = m[1];
		if (/^(https?:|data:|mailto:|\/\/)/.test(ref)) continue;
		wanted.add(ref.replace(/^\.?\//, ""));
	}
	// The walk's own entry point pulls in the rest of the src folder; check that every one of those files is there.
	if (existsSync(join(dir, "src", "main.js"))) {
		const main = readFileSync(join(dir, "src", "main.js"), "utf8");
		for (const m of main.matchAll(/from\s+["'](\.\/[^"']+|src\/[^"']+)["']/g)) wanted.add(join("src", m[1].replace(/^\.\//, "")).replace(/^src\/src\//, "src/"));
	}
	for (const ref of wanted) {
		if (!existsSync(join(dir, ref))) problems.push(`v${r.version}: its own page asks for ${ref}, which is not in the folder`);
	}
	copiesChecked++;
}

// THE PICTURE
if (pictureCount > 0) {
	for (const r of list.slice(0, pictureCount)) {
		const file = join(shelf, `v${r.version}`, "preview.png");
		if (!existsSync(file)) {
			notes.push(`v${r.version} has no preview.png (release.sh takes one; the oldest releases predate it)`);
			continue;
		}
		const png = PNG.sync.read(readFileSync(file));
		const bins = new Set();
		let sum = 0;
		const total = png.width * png.height;
		for (let i = 0; i < png.data.length; i += 4) {
			bins.add(`${png.data[i] >> 4},${png.data[i + 1] >> 4},${png.data[i + 2] >> 4}`);
			sum += 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
		}
		const luma = sum / total;
		if (bins.size < 250 || luma < 40 || luma > 220) problems.push(`v${r.version}: preview.png is ${bins.size} colour bins at luminance ${luma.toFixed(1)} — that is not the Villa`);
	}
}

// THE NEWEST COPY IS THIS FOLDER. A fix can be made, committed, and never shipped: the teak dedupe of December 2026
// sat in `src/materials.js` through two releases because `release.sh` had copied the folder before it, and the menu
// went on offering the older Villa as the newest thing there is. Nothing but a file-by-file comparison says so, so
// this does it: every file `release.sh` says it copies is compared, byte for byte, against the newest folder on the
// shelf. The list is read out of `release.sh` rather than restated, so the two cannot drift apart.
const script = existsSync("release.sh") ? readFileSync("release.sh", "utf8") : "";
const itemList = script.match(/^walkable_items="([^"]+)"/m);
if (!itemList) {
	problems.push("release.sh's list of walkable files could not be read, so the newest release could not be compared with this folder — fix this check before believing it");
} else if (!list.length) {
	// nothing listed, nothing to compare; the ledger phase has already said so
} else {
	const newest = list[0];
	const here = [];
	const absent = [];
	const walk = (dir, base) => {
		for (const entry of readdirSync(join(".", dir), { withFileTypes: true })) {
			const rel = `${base}/${entry.name}`;
			if (entry.isDirectory()) walk(join(dir, entry.name), rel);
			else here.push(rel);
		}
	};
	for (const item of itemList[1].split(/\s+/)) {
		if (!existsSync(join(".", item))) {
			absent.push(item);
			continue;
		}
		if (statSync(join(".", item)).isDirectory()) walk(item, item);
		else here.push(item);
	}
	const same = [];
	const changed = [];
	const leftOut = [];
	const commented = [];
	// A difference that is only a comment is not a difference in what the visitor walks in, and a check that shouts
	// about one is a check that gets ignored the day a real one shows up. So a file that differs is compared again
	// with its own comment lines taken out: if nothing but comments moved, it is a note; anything else is a fault.
	const code = (text) =>
		text
			.split("\n")
			.filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l))
			.join("\n")
			.replace(/\s+/g, " ")
			.trim();
	for (const f of here) {
		const inRelease = join(shelf, `v${newest.version}`, f);
		if (!existsSync(inRelease)) leftOut.push(f);
		else if (!readFileSync(join(".", f)).equals(readFileSync(inRelease))) {
			if (/\.(js|html|css)$/.test(f) && code(readFileSync(join(".", f), "utf8")) === code(readFileSync(inRelease, "utf8"))) commented.push(f);
			else changed.push(f);
		} else same.push(f);
	}
	if (changed.length) problems.push(`the newest release on the shelf, v${newest.version}, is not this Villa: ${changed.length} file(s) differ — ${changed.slice(0, 8).join(", ")}${changed.length > 8 ? "..." : ""}`);
	if (leftOut.length) problems.push(`v${newest.version} is missing ${leftOut.length} file(s) this folder has: ${leftOut.slice(0, 8).join(", ")}`);
	if (commented.length) notes.push(`v${newest.version} differs from this folder in comments only: ${commented.join(", ")}`);
	if (absent.length) notes.push(`release.sh names [${absent.join(", ")}] which this folder does not have — harmless until it does`);
	console.log(`newest release v${newest.version} against this folder: ${same.length} files byte-identical, ${changed.length} different, ${leftOut.length} not copied, ${commented.length} moved in comments only`);
}

console.log(`${copiesChecked} released copies asked for their own files, and ${pictureCount} previews weighed as pictures`);
if (notes.length) console.log("noted, not faults:\n  " + notes.join("\n  "));
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log("the shelf is complete: every release listed can be walked in, described, and is whole.");
process.exit(0);
