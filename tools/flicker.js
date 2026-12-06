// Where does this view flicker?
//
//   node tools/flicker.js "<x,y,z,yaw,pitch>" [hour] [frames] [more address bar] [base url]
//   node tools/flicker.js --all [hour] [frames] [base url]
//
// The base url defaults to the Villa in this folder; naming one is how a guard is pointed at an older release and
// shown to catch the fault it was written for.
//
// The fourth word is more words for the address bar, the same as the fourth column in `tools/cameras.txt`:
// the room under the lawn is not built until `down=1` is asked for, so without this word the tool cannot
// look at a quarrel below the garden.
//
// WHY THIS EXISTS. The master's word was that a panel on the side of the house "flickers", and a still picture
// cannot answer that: two surfaces at the same depth look perfectly calm in one frame and quarrel in the next.
// So the same view is photographed several times without moving, and the pixels that will not settle are counted.
// A pixel that changes because the leaves are breathing is one thing; a pixel that is dark in one frame and light
// in the next, back and forth, is a quarrel over depth, and that is what a flicker is.
//
// Everything that moves of its own accord is stopped with `?still=1`, which stops the day too: an advancing sun
// changes every pixel and would be read as a flicker. Until session eighty-four this line was a lie about the
// water: `pool`, `pond` and `stream` were handed the live clock whatever the switch said, so a view over the pond
// moved 29.59% of its pixels between two frames of a "still" scene and every number this tool printed over water
// was noise. They now take `still ? 0 : time`, and with the switch on, four stands — front and pool, rear at dusk,
// by the pond, inside at night — all read nothing moved at all. So if this tool finds a pixel that will not settle
// with `?still=1`, it is a real fault in the scene and not the water being water.
//
// The answer is given as places, not numbers alone: the picture is divided into cells, the cells that will not
// settle are listed with the mesh that is nearest to the camera there, so a fault can be walked to.
//
// `--all` walks the whole standing set — every line in `tools/cameras.txt` — and answers with a yes or a no at the
// end, because that is what a guard needs. It does not reload the Villa for every camera: it stands the visitor at
// each line in turn in one running page, which takes a couple of minutes instead of a quarter of an hour. The room
// under the garden is a second pass, opened once with `down=1`. Every stand is pinned with `float=1`, so the camera
// stays exactly where the file puts it, and every stand is checked again after the frames: a camera the Villa moves on
// its own, with nobody pressing a key, is the same kind of fault as a pixel that will not settle, and it is said out
// loud. A sweep whose cameras are not where the file says they are would be photographing a different Villa and
// reporting it as this one.
import fs from "node:fs";
import { PNG } from "pngjs";
import { chromium } from "playwright-core";

const ALL = process.argv[2] === "--all";
const VIEW = ALL ? null : process.argv[2] || "-13.5,1.6,-2.0,1.5708,-0.05";
const HOUR = ALL ? process.argv[3] || "17.5" : process.argv[3] || "17.5";
const FRAMES = Number((ALL ? process.argv[4] : process.argv[4]) || 6);
const EXTRA = !ALL && process.argv[5] ? `&${process.argv[5]}` : "";
const BASE = (ALL ? process.argv[5] : process.argv[6]) || "http://localhost:8090/villa";
const W = 640;
const H = 360;
const CELL = 40;
// Nothing in a still Villa moves, so a single unsettled cell is worth a look. These are floors for saying the word
// "flicker" out loud, not a measure of what a person can see: the whole set was measured at 0.00% and the noise
// between two frames of the same stand is nothing at all.
const FLOOR_PCT = 0.02;
const FLOOR_PX = 40;

const b = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"],
});

/** Photograph one page FRAMES times without touching anything, and read the frames back. */
const frame = async (p, tag) => {
	const shots = [];
	for (let i = 0; i < FRAMES; i++) {
		const file = `/tmp/flick-${tag}-${i}.png`;
		await p.screenshot({ path: file });
		shots.push(PNG.sync.read(fs.readFileSync(file)));
		await p.waitForTimeout(160);
	}
	return shots;
};

/** Which pixels will not settle, and where they are. */
const weigh = (shots) => {
	const first = shots[0];
	const cells = new Map();
	for (let y = 0; y < first.height; y++) {
		for (let x = 0; x < first.width; x++) {
			let low = 999;
			let high = -1;
			for (const png of shots) {
				const j = (y * png.width + x) * 4;
				const luma = (png.data[j] + png.data[j + 1] + png.data[j + 2]) / 3;
				if (luma < low) low = luma;
				if (luma > high) high = luma;
			}
			if (high - low < 18) continue;
			const i = (y * first.width + x) * 4;
			const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
			const c = cells.get(key) || { n: 0, x: 0, y: 0, worst: 0, r: 0, g: 0, b: 0 };
			c.n++;
			c.x += x;
			c.y += y;
			c.worst = Math.max(c.worst, high - low);
			c.r += first.data[i];
			c.g += first.data[i + 1];
			c.b += first.data[i + 2];
			cells.set(key, c);
		}
	}
	const all = [...cells.values()].reduce((s, c) => s + c.n, 0);
	return { cells, all, total: first.width * first.height };
};

/** Say what stands at a pixel, so a fault can be walked to. */
const whatIsThere = (p, x, y) =>
	p.evaluate(
		([px, py]) => {
			const hit = window.__villa.scene.pick(px, py, (m) => m.isEnabled() && m.isVisible);
			if (!hit || !hit.hit) return "nothing";
			const many = window.__villa.scene.multiPick(px, py, (m) => m.isEnabled() && m.isVisible) || [];
			return many.length > 1
				? many.map((k) => `${k.hit ? k.pickedMesh.name : "?"}@${k.distance.toFixed(2)}`).join(" + ")
				: `${hit.pickedMesh.name}@${hit.distance.toFixed(2)} (${hit.pickedMesh.material ? hit.pickedMesh.material.name : "-"})`;
		},
		[x, y]
	);

const blame = async (p, cells) => {
	const ranked = [...cells.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 8);
	for (const [key, c] of ranked) {
		const cx = Math.round(c.x / c.n);
		const cy = Math.round(c.y / c.n);
		const at = await whatIsThere(p, cx, cy);
		const [gx, gy] = key.split(",").map(Number);
		console.log(
			`  ${String(c.n).padStart(4)} px, worst swing ${Math.round(c.worst)}, mean colour (${Math.round(c.r / c.n)},${Math.round(c.g / c.n)},${Math.round(c.b / c.n)}) at x ${gx * CELL}..${gx * CELL + CELL}, y ${gy * CELL}..${gy * CELL + CELL}\n        what is there: ${at}`
		);
	}
};

if (!ALL) {
	const p = await b.newPage({ viewport: { width: W, height: H } });
	p.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
	await p.goto(`${BASE}/index.html?still=1&hour=${HOUR}&view=${VIEW}${EXTRA}`, { waitUntil: "load", timeout: 120000 });
	await p.waitForTimeout(14000);
	const shots = await frame(p, "one");
	const { cells, all, total } = weigh(shots);
	console.log(`${FRAMES} frames of ${VIEW} at hour ${HOUR}: ${all} pixels of ${total} (${((100 * all) / total).toFixed(2)}%) changed by more than 18 of 255 between frames`);
	await blame(p, cells);
	await b.close();
	process.exit(0);
}

// Every line of the standing set, read the same way `tools/stands.js` reads them.
const cameras = [];
for (const line of fs.readFileSync(new URL("./cameras.txt", import.meta.url), "utf8").split("\n")) {
	const t = line.trim();
	if (!t || t.startsWith("#")) continue;
	const parts = t.split(/[\s,]+/);
	if (parts.length < 5) continue;
	cameras.push({
		name: parts[0],
		x: Number(parts[1]),
		y: Number(parts[2]),
		z: Number(parts[3]),
		yaw: Number(parts[4]),
		pitch: parts[5] === undefined || parts[5] === "-" ? 0 : Number(parts[5]),
		down: /\bdown=1\b/.test(line),
	});
}
if (!cameras.length) {
	console.log("no cameras could be read out of tools/cameras.txt");
	process.exit(1);
}

const faults = [];
for (const pass of [false, true]) {
	const where = pass ? "under the garden" : "in the garden";
	const url = `${BASE}/index.html?still=1&float=1&hour=${HOUR}${pass ? "&down=1" : ""}`;
	const p = await b.newPage({ viewport: { width: W, height: H } });
	p.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
	await p.goto(url, { waitUntil: "load", timeout: 180000 });
	// The lift down takes its time, and a camera stood before the room has arrived photographs the inside of a wall.
	await p.waitForTimeout(pass ? 16000 : 12000);
	const list = cameras.filter((c) => !!c.down === pass);
	console.log(`${list.length} stands ${where}, ${FRAMES} frames each, at hour ${HOUR}`);
	for (const c of list) {
		await p.evaluate(
			({ x, y, z, yaw, pitch }) => {
				const v = window.__villa;
				v.camera.position.set(x, y, z);
				v.camera.rotation.set(pitch || 0, yaw || 0, 0);
			},
			{ x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch }
		);
		await p.waitForTimeout(500);
		const shots = await frame(p, c.name);
		const { cells, all, total } = weigh(shots);
		const pct = (100 * all) / total;
		const after = await p.evaluate(() => {
			const q = window.__villa.camera.position;
			return { x: q.x, y: q.y, z: q.z };
		});
		const moved = Math.hypot(after.x - c.x, after.y - c.y, after.z - c.z);
		const note = moved > 0.05 ? `  (the Villa moved this camera to ${after.x.toFixed(2)}, ${after.y.toFixed(2)}, ${after.z.toFixed(2)})` : "";
		console.log(`  ${c.name.padEnd(14)} ${String(all).padStart(5)} px (${pct.toFixed(2)}%)${note}`);
		if (all >= FLOOR_PX && pct >= FLOOR_PCT) {
			faults.push(c.name);
			console.log(`  FAULT ${c.name} will not settle: ${all} px of ${total} (${pct.toFixed(2)}%) swing more than 18 between frames`);
			await blame(p, cells);
		}
		if (moved > 0.05) faults.push(`${c.name} (moved)`);
	}
	await p.close();
}
console.log(faults.length ? `FAULTS: ${faults.join(", ")}` : `nothing flickers: ${cameras.length} stands, every one of them settled between frames`);
await b.close();
process.exit(faults.length ? 1 : 0);
