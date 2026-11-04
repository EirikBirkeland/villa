// ladder — reads the haze ladder out of a drawn picture, one rung at a time.
//
// The far horizon has been argued about for eleven sessions, and every argument was held over a window a
// hand wide that a human picked by eye off a picture (`tools/ridgeprobe.js` takes x0,y0,x1,y1 from the
// command line). Two things went wrong with that: a palm frond in the window moves the mean by twenty
// points, and nobody could say which rung of the ladder the window was even on — the near wood, the far
// wood, the range behind it and the sky all sit within sixty pixels of each other in a standing frame.
//
// So this asks the engine instead. It photographs a standing view, lays a grid of blocks over the top of
// the frame, and for every block asks two questions: WHAT IS THERE (`scene.pick`, which is the only honest
// answer to "is that the sky or is that a palm", for the reason written out in `tools/skyprobe.js` — a ray
// aimed at the sky dome always hits it, and the dome is not pickable, so anything not picked IS sky) and
// WHAT COLOUR DID IT COME OUT (the mean of that block's pixels in the picture just taken). Blocks that are
// not solid — leaf with sky showing through it — are counted and set aside, because a rung's colour has to
// come from the rung and not from the gaps in the wood in front of it.
//
// What comes out is the ladder: per rung the share of the sky it holds, its colour, its light, the light
// spread across it (the difference between a wood with crowns on it and a wash with blotches), its mean
// distance, and whether the promise in the head of `src/world.js` — each rung paler than the one in front
// of it — is the picture that was actually drawn. The compass report at the foot catches the other standing
// fault: one stretch of one ridge going to near-white because it faces the bright part of the sky.
//
//	node tools/ladder.js                       -> the start view at the standing hour
//	node tools/ladder.js westlawn              -> a named camera from tools/cameras.txt
//	node tools/ladder.js eastlawn --hour 12.5  -> any hour
//	node tools/ladder.js home --step 24        -> a coarser grid, and a faster run
//	node tools/ladder.js westlawn --out pictures/tmp/ladder.png --json
//
//	--step n      the grid in pixels (default 16; a rung 30 pixels tall wants 16 or finer)
//	--from a --to b   the band of the frame to read, in percent of its height (default 0 to 55)
//	--cols a,b,c  which columns to print a top-down section of, in percent (default 12,38,63,88)
//	--out f.png   keep the picture as well
//	--js "line"    run this against the live page before the picture is taken — the way to ask what a rung
//	               is worth without its pattern (`--js "mats.farTree.albedoTexture.level=0"`) or without
//	               its self-glow. The names `mats`, `scene`, `camera` and `sun` are on the page already.
//	--json        the same numbers as one json object, for other tools to read
//	--hour h      the hour of the day (default 17.5, the standing hour of tools/photos.sh)
//	--frames n    animation frames to wait for (default 30)
//	--more words  anything else of the shape --key value is passed to the address bar, so a knob can be tried

import fs from "node:fs";
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const argv = process.argv.slice(2);
const viewArg = argv.length && !argv[0].startsWith("--") ? argv.shift() : "home";
const flags = {};
for (let i = 0; i < argv.length; i++) {
	if (!argv[i].startsWith("--")) continue;
	flags[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "1";
}
const step = Math.max(4, Number(flags.step || 16));
const fromPct = Number(flags.from ?? 0);
const toPct = Number(flags.to ?? 55);
const sectionPcts = (flags.cols || "12,38,63,88").split(",").map(Number);
const width = Number(flags.width || 1280);
const height = Number(flags.height || 720);
const frames = Number(flags.frames || 30);
const wait = Number(flags.wait || 16000);
const asJson = !!flags.json;
const out = flags.out || "";
const js = flags.js || "";

const cameras = fs
	.readFileSync(new URL("cameras.txt", import.meta.url), "utf8")
	.split("\n")
	.map((line) => line.trim())
	.filter((line) => line && !line.startsWith("#"))
	.map((line) => line.split(/\s+/));
const found = cameras.find((parts) => parts[0] === viewArg);
const spec = found ? found[1] : viewArg;
if (!found && spec.split(",").length !== 5) {
	console.log(`ladder: "${viewArg}" is not a name in tools/cameras.txt and not x,y,z,yaw,pitch`);
	process.exit(1);
}
// The third and fourth columns of cameras.txt are extra address-bar words, the same ones tools/photos.sh
// passes through — without them a camera that stands under the lawn never has the room built around it.
let url = `http://localhost:8090/villa/index.html?view=${spec}&hour=${flags.hour || "17.5"}&daylen=0`;
if (found && found[2] && found[2] !== "-") url += `&fov=${found[2]}`;
if (found && found[3] && found[3] !== "-") url += `&${found[3]}`;
for (const [key, value] of Object.entries(flags)) {
	if (["step", "from", "to", "cols", "width", "height", "frames", "wait", "out", "json", "hour"].includes(key)) continue;
	url += `&${key}=${value}`;
}

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: [
		"--no-sandbox",
		"--disable-dev-shm-usage",
		"--use-angle=vulkan",
		"--enable-features=Vulkan",
		"--ignore-gpu-blocklist",
		"--hide-scrollbars",
		`--window-size=${width},${height}`,
	],
});
const page = await browser.newPage();
await (await page.context().newCDPSession(page)).send("Network.setCacheDisabled", { cacheDisabled: true });
await page.setViewportSize({ width, height });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(url, { waitUntil: "load", timeout: 120000 });
if (js) {
	await page.evaluate((line) => {
		const { scene, camera, mats, sun } = window.__villa;
		void scene;
		void camera;
		void mats;
		void sun;
		eval(line);
	}, js);
	// The change has to be drawn before the grid is read.
	await new Promise((resolve) => setTimeout(resolve, 2500));
}
await new Promise((resolve) => setTimeout(resolve, wait));
await page
	.evaluate((count) => new Promise((done) => {
		let left = count;
		const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
		requestAnimationFrame(tick);
	}), frames)
	.catch(() => {});
const buffer = await page.screenshot();
if (out) fs.writeFileSync(out, buffer);

const sampled = await page.evaluate(
	({ step, fromPct, toPct, sectionPcts }) => {
		const { scene, engine } = window.__villa;
		// The pick wants device pixels; the screenshot is in the window's. Scale like tools/cover.js does.
		const sx = engine.getRenderWidth() / window.innerWidth;
		const sy = engine.getRenderHeight() / window.innerHeight;
		const solid = (mesh) => mesh.isEnabled() && mesh.isVisible && mesh.isPickable !== false;
		const y0 = Math.floor(((window.innerHeight * fromPct) / 100) / step) * step;
		const y1 = Math.ceil(((window.innerHeight * toPct) / 100) / step) * step;
		// Where inside a block to ask. A leaf curtain answers "wood" at its centre and shows sky a quarter
		// of the way out; five asks and a majority tell a solid face from a see-through one.
		const probes = [[0, 0], [-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25]];
		const blocks = [];
		let asks = 0;
		for (let by = y0; by < y1; by += step) {
			for (let bx = 0; bx < window.innerWidth; bx += step) {
				const tally = new Map();
				for (const [fx, fy] of probes) {
					const px = bx + step / 2 + fx * step;
					const py = by + step / 2 + fy * step;
					const hit = scene.pick(px * sx, py * sy, solid);
					const name = hit && hit.hit && hit.pickedMesh ? hit.pickedMesh.name : "sky";
					const key = name;
					const row = tally.get(key) || { n: 0, d: 0, mat: "" };
					row.n++;
					if (hit && hit.hit) {
						row.d += hit.distance;
						row.mat = hit.pickedMesh.material ? hit.pickedMesh.material.name : "";
					}
					tally.set(key, row);
				}
				let best = "sky";
				let bestRow = { n: 0, d: 0, mat: "" };
				for (const [name, row] of tally) {
					asks += row.n;
					if (row.n > bestRow.n) {
						best = name;
						bestRow = row;
					}
				}
				blocks.push({
					x: bx,
					y: by,
					mesh: best,
					material: bestRow.mat,
					solid: bestRow.n >= 4,
					distance: bestRow.n ? bestRow.d / bestRow.n : null,
				});
			}
		}
		const columns = sectionPcts.map((pct) => Math.round((window.innerWidth * pct) / 100));
		return {
			window: [window.innerWidth, window.innerHeight],
			render: [engine.getRenderWidth(), engine.getRenderHeight()],
			asks,
			blocks,
			columns,
		};
	},
	{ step, fromPct, toPct, sectionPcts },
);
await browser.close();

const png = PNG.sync.read(buffer);
const L = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The mean colour of a block of the picture, and the spread of light inside it. */
const block = (bx, by) => {
	let r = 0;
	let g = 0;
	let b = 0;
	const lights = [];
	let n = 0;
	for (let y = by; y < Math.min(by + step, png.height); y++) {
		for (let x = bx; x < Math.min(bx + step, png.width); x++) {
			const o = (png.width * y + x) << 2;
			r += png.data[o];
			g += png.data[o + 1];
			b += png.data[o + 2];
			lights.push(L(png.data[o], png.data[o + 1], png.data[o + 2]));
			n++;
		}
	}
	return { rgb: [r / n, g / n, b / n], lights };
};

// Grouped by MATERIAL and not by mesh: the ladder is a ladder of surfaces, and the garden's hedge is forty
// meshes wearing one material, which read as one rung to the eye and as forty noise-makers to this tool.
const keyOf = (b) => b.material || b.mesh;
const rungs = new Map();
const seeThrough = [];
for (const blockRow of sampled.blocks) {
	const at = block(blockRow.x, blockRow.y);
	if (!blockRow.solid) {
		seeThrough.push({ ...blockRow, at });
		continue;
	}
	const key = keyOf(blockRow);
	const rung = rungs.get(key) || {
		mesh: blockRow.mesh,
		meshes: new Set(),
		material: blockRow.material,
		blocks: [],
		lights: [],
		distances: [],
		ys: [],
		xs: [],
	};
	rung.meshes.add(blockRow.mesh);
	rung.blocks.push(at.rgb);
	rung.lights.push(...at.lights);
	if (blockRow.distance !== null) rung.distances.push(blockRow.distance);
	rung.ys.push(blockRow.y);
	rung.xs.push(blockRow.x);
	rungs.set(key, rung);
}

const mean = (list) => list.reduce((a, c) => a + c, 0) / (list.length || 1);
const dev = (list, m) => Math.sqrt(mean(list.map((v) => (v - m) * (v - m))));
const fmt = (v, places = 0) => (Math.abs(v) >= 10 || places === 0 ? v.toFixed(0) : v.toFixed(1));

const rows = [];
for (const [key, rung] of rungs) {
	const rgb = [0, 1, 2].map((c) => mean(rung.blocks.map((b) => b[c])));
	const l = L(...rgb);
	const pixelSpread = dev(rung.lights, mean(rung.lights));
	const blockSpread = dev(rung.blocks.map((b) => L(...b)), mean(rung.blocks.map((b) => L(...b))));
	const high = Math.max(...rgb);
	const low = Math.min(...rgb);
	rows.push({
		rung: key,
		meshes: rung.meshes ? rung.meshes.size : 1,
		sample: rung.mesh,
		blocks: rung.blocks.length,
		share: (rung.blocks.length / Math.max(1, sampled.blocks.length - seeThrough.length)) * 100,
		rgb: rgb.map((v) => Math.round(v)),
		l,
		pixelSpread,
		blockSpread,
		colour: ((high - low) / Math.max(1, l)) * 100,
		lead: ["r", "g", "b"][rgb.indexOf(high)] === "r" ? "red" : ["r", "g", "b"][rgb.indexOf(high)] === "g" ? "green" : "blue",
		distance: rung.distances.length ? mean(rung.distances) : null,
		yRange: [Math.min(...rung.ys), Math.max(...rung.ys) + step],
	});
}
rows.sort((a, b) => b.l - a.l);

const pad = (text, n) => String(text).padEnd(n);
const leadPad = (text, n) => String(text).padStart(n);

if (asJson) {
	console.log(
		JSON.stringify(
			{
				view: found ? found[0] : spec,
				url,
				hour: flags.hour || "17.5",
				window: sampled.window,
				render: sampled.render,
				step,
				band: [fromPct, toPct],
				asks: sampled.asks,
				seeThrough: seeThrough.length,
				rungs: rows.map((r) => ({ ...r, rgb: r.rgb.join(","), l: +r.l.toFixed(1), pixelSpread: +r.pixelSpread.toFixed(1), blockSpread: +r.blockSpread.toFixed(1), colour: +r.colour.toFixed(1), distance: r.distance === null ? null : +r.distance.toFixed(1), yRange: r.yRange.join("-") })),
			},
			null,
			1,
		),
	);
	process.exit(0);
}

console.log(`ladder — ${found ? found[0] : "camera " + spec} at hour ${flags.hour || "17.5"}`);
console.log(`  ${url}`);
console.log(
	`  frame ${sampled.window.join("x")}, render ${sampled.render.join("x")}, grid ${step} px over rows ${fromPct}-${toPct}% — ${sampled.asks} asks of the engine`,
);
console.log(`  ${sampled.blocks.length} blocks read, ${seeThrough.length} set aside as leaf with sky through it`);
console.log("");
console.log(`  ${pad("rung (material)", 20)}${leadPad("meshes", 7)}${leadPad("share", 7)}  ${pad("mean rgb", 18)}${leadPad("L", 5)}${leadPad("spread", 7)}${leadPad("block", 7)}${leadPad("colour", 8)}${leadPad("m", 7)}   rows`);
for (const r of rows) {
	const name = r.rung.length > 19 ? r.rung.slice(0, 18) + "…" : r.rung;
	console.log(
		`  ${pad(name, 20)}${leadPad(r.meshes, 7)}${leadPad(r.share.toFixed(0) + "%", 7)}  ${pad(`rgb(${r.rgb.join(",")})`, 18)}${leadPad(fmt(r.l), 5)}${leadPad(fmt(r.pixelSpread, 1), 7)}${leadPad(fmt(r.blockSpread, 1), 7)}${leadPad(r.colour.toFixed(0) + "% " + r.lead, 8)}${leadPad(r.distance === null ? "—" : fmt(r.distance, 1), 7)}   ${r.yRange[0]}-${r.yRange[1]}`,
	);
}

// The promise in the head of src/world.js: each rung paler than the one behind it. Checked on the rungs
// that are far enough off to be in the ladder at all — the lawn and the house are not part of it.
const far = rows.filter((r) => (r.distance === null || r.distance > 40) && r.blocks >= 5).sort((a, b) => (b.distance ?? 1e6) - (a.distance ?? 1e6));
console.log("");
console.log("  the ladder, farthest first (a rung brighter than the one behind it is upside down):");
for (const r of far) console.log(`    ${pad(r.rung, 20)} L ${fmt(r.l, 1).padStart(5)}  ${r.distance === null ? "as far as the dome" : r.distance.toFixed(0) + " m"}`);
let wrong = 0;
for (let i = 1; i < far.length; i++) {
	if (far[i].l > far[i - 1].l + 2) {
		console.log(`    WRONG: ${far[i].rung} at ${far[i].distance ? far[i].distance.toFixed(0) + " m" : "the dome"} is L ${fmt(far[i].l, 1)}, brighter than ${far[i - 1].rung} behind it at L ${fmt(far[i - 1].l, 1)}`);
		wrong++;
	}
}
if (!wrong && far.length > 1) console.log("    stands: every rung is darker than the one behind it.");

// One stretch of one ridge going to near-white is invisible in a mean across the whole ring, so the light
// of each far rung is also read in five slices across the frame.
if (far.length) {
	console.log("");
	console.log("  light across the frame, slice by slice (the sunward stretch of a ridge blows out here first):");
	const slices = 5;
	const colWidth = sampled.window[0] / slices;
	console.log(`    ${pad("rung", 20)}${["west", "n-w", "mid", "n-e", "east"].map((s) => leadPad(s, 9)).join("")}`);
	for (const r of far) {
		const rung = rungs.get(r.rung);
		const per = Array.from({ length: slices }, () => []);
		rung.blocks.forEach((rgb, i) => per[Math.min(slices - 1, Math.floor(rung.xs[i] / colWidth))].push(L(...rgb)));
		const line = per.map((list) => leadPad(list.length ? fmt(mean(list), 1) : "—", 9));
		console.log(`    ${pad(r.rung, 20)}${line.join("")}`);
	}
}

// And what one column of the frame actually reads, top down.
console.log("");
console.log("  sections, top down (L of each stretch):");
for (const cx of sampled.columns) {
	const byColumn = sampled.blocks
		.filter((b) => b.x <= cx && cx < b.x + step)
		.sort((a, b) => a.y - b.y);
	const parts = [];
	for (const b of byColumn) {
		const at = block(b.x, b.y);
		const light = fmt(L(...at.rgb), 0);
		const name = b.solid ? b.mesh : "sky (through leaf)";
		const last = parts[parts.length - 1];
		if (last && last.name === name && last.y1 === b.y) {
			last.y1 = b.y + step;
			last.lights.push(L(...at.rgb));
		} else {
			parts.push({ name, y0: b.y, y1: b.y + step, lights: [L(...at.rgb)] });
		}
	}
	console.log(`    column ${cx}: ${parts.map((p) => `${p.name} ${p.y0}-${p.y1} L${fmt(mean(p.lights))}`).join(" → ")}`);
}
if (errors.length) console.log(`  the page said: ${errors.slice(0, 3).join(" | ")}`);
if (out) console.log(`  picture: ${out}`);
