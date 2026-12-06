// assets — every file the Villa asks the browser to fetch is here, and nothing here goes unfetched
//
//   node tools/assets.js                audit this folder
//   node tools/assets.js --releases DIR  audit a released copy the same way (e.g. releases/v0.187.5)
//
// Two quiet faults live here, and neither shows up in a picture:
//
//   A FILE THAT IS NOT THERE. `sounds/gecko-tokay.mp3` is named in a table in `src/sound.js`. If the file were
//   missing, or were a stub left by an interrupted copy, the geckos would still walk the walls and no picture would
//   change — the sound just would not come. Same for a `models/*.js` that an import names but the folder has not
//   got: the module fails to arrive and the thing it builds is simply absent. This is also how a released copy
//   breaks when a folder is added to the Villa and not to `release.sh`'s list.
//
//   A FILE THAT NOTHING ASKS FOR. Everything in `vendor/`, `sounds/` and `models/` is carried to every visitor
//   before they see anything. Eleven megabytes of vendor is honest when each library is loaded; a library nobody
//   imports is eleven megabytes of nothing.
//
// So this reads the shipped sources — `index.html`, `inspect.html`, every `src/*.js`, every `models/*.js` — collects
// every path they name under those folders, and matches the two lists against each other. Paths built at run time
// out of pieces (`sounds/${name}.mp3`) are printed as a family instead of a fault, because the audit cannot guess
// what a variable holds; it says what the family could be and leaves the list on the table to be read.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";

const argv = process.argv.slice(2);
const root = (argv.find((a, i) => !a.startsWith("--") && !(argv[i - 1] || "").startsWith("--")) || ".").replace(/\/$/, "");
const asReleases = argv.indexOf("--releases");
const shelf = asReleases >= 0 && argv[asReleases + 1] ? argv[asReleases + 1] : null;
const base = shelf || root;

const DIRS = ["vendor", "sounds", "models"];
const SOURCES = ["index.html", "inspect.html"];
const walk = (dir) => {
	const out = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walk(p));
		else out.push(p);
	}
	return out;
};

const sources = [...SOURCES.map((f) => join(base, f)).filter(existsSync)];
for (const dir of ["src", "models"]) {
	if (existsSync(join(base, dir))) sources.push(...walk(join(base, dir)).filter((f) => /\.(js|html)$/.test(f)));
}
const bytes = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

const problems = [];
const notes = [];
const referenced = new Set();
const dynamic = new Set();

const text = sources.map((f) => ({ file: f.replace(`${base}/`, ""), body: readFileSync(f, "utf8") }));
for (const { file, body } of text) {
	const here = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "";
	const lines = body.split("\n");
	for (let n = 0; n < lines.length; n++) {
		const line = lines[n];
		// Prose is not a fetch. A comment naming `sounds/frogs-night.mp3` says what the code does; it does not load it.
		if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
		for (const m of line.matchAll(/["'`](|\.\/|\.\.\/)([^"'`\n]*?(?:sounds|models|vendor)\/[^"'`\n]*)["'`]/g)) {
			const ref = (m[1] + m[2]).replace(/^\.\//, "");
			if (/\s/.test(ref)) continue; // a sentence, not a path
			if (ref.includes("${")) {
				dynamic.add(ref.replace(/\$\{[^}]*\}/g, "*"));
				continue;
			}
			// A path in a module is written relative to that module, and `src/*.js` reach the asset folders with `../`.
			const rel = ref.startsWith("../") ? join(here, ref).replace(/^\.\//, "") : ref;
			referenced.add(rel.split(/[ ?]/)[0]);
		}
	}
}

// THE FILE THAT IS NOT THERE
let checked = 0;
for (const ref of [...referenced].sort()) {
	if (/[*]/.test(ref) || ref.endsWith("/")) continue;
	const path = join(base, ref);
	if (!existsSync(path)) {
		problems.push(`${ref} is named in the sources but is not in ${base}`);
		continue;
	}
	const size = statSync(path).size;
	if (size === 0) problems.push(`${ref} is there but empty — whatever it was meant to do, it will do nothing`);
	checked++;
}

// THE FILE NOTHING ASKS FOR
let shipped = 0, shippedBytes = 0;
const orphans = [];
for (const dir of DIRS) {
	if (!existsSync(join(base, dir))) continue;
	for (const file of walk(join(base, dir))) {
		const rel = file.replace(`${base}/`, "");
		if (/CREDITS\.md$/.test(rel)) continue; // the licence notes travel with what they license
		shipped++;
		shippedBytes += statSync(file).size;
		if (referenced.has(rel)) continue;
		if (statSync(file).size === 0) continue;
		orphans.push(`${rel} (${bytes(statSync(file).size)})`);
	}
}

console.log(`${base}: ${sources.length} source files read, ${checked} named files found, ${shipped} files shipped totalling ${bytes(shippedBytes)}`);
if (dynamic.size) notes.push(`paths built at run time, not checked one by one: ${[...dynamic].join(", ")}`);
if (orphans.length) notes.push(`shipped but never named by anything: ${orphans.join(", ")}`);
if (notes.length) console.log("noted, not faults:\n  " + notes.join("\n  "));
if (problems.length) {
	console.log("\n" + problems.join("\n"));
	process.exit(1);
}
console.log(`every file ${base} names is present and not empty.`);
process.exit(0);
