// skybands — how much of the SKY IN A PICTURE is cloud, band by band of height above the line.
//
// WHY THIS EXISTS AND NOT ANOTHER CLOUD TOOL. `tools/cloudfield.js` weighs the field that gets painted
// (coverage by area of sky) and `tools/cloudmap.js` photographs the dome itself; neither of them can see the
// picture a visitor gets. The standing complaints have always been about the picture — "the noon crown is one
// sheet", "the 40-45 degree band is half cloud", "the heaps are flat white" — and a sheet is not an AREA, it is
// a line drawn left to right that never finds blue. A field can be fifteen per cent of the sky and still paint
// a deck, which is exactly what the squads note in `src/clouds.js` says happened. And a mass of cloud can have
// a perfect mean light and still be a flat: what makes it a mass is the difference BETWEEN its lit crown and its
// shaded belly, which no mean can show. So the spread of light inside the cloud is printed as its own column.
//
// WHAT IT ASKS, AND HOW IT KNOWS. Two questions per patch of frame, and each has an honest answer:
//
//   IS THERE SKY HERE?     `scene.pick`. The cloud dome and the sky box are both NOT pickable
//                          (`src/clouds.js`, and the reason written out in `tools/skyprobe.js`), so a patch
//                          that picks nothing has nothing solid in the way: it is sky, ridge, roof or leaf,
//                          and the picked mesh's name says which of the last three were kept out.
//   IS THERE CLOUD IN IT?  the same picture twice, once with the dome on and once with it switched off
//                          (`mesh.setEnabled(false)` on the live page). Where the two differ the dome put
//                          something there; where they are byte for byte the same there is open air. No colour
//                          thresholds, no guessing whether a pale horizon is haze or cloud — the difference IS
//                          the cloud, at the pixel where it landed.
//
// So the report is per band of ELEVATION (not per row of pixels: a band is a slice of sky and a row is a slice
// of a picture, and only one of those means the same thing in two cameras). Per band: how much of the sky is
// cloud, how many of its columns carry cloud — the sheet test — the light of the cloud against the light of the
// blue beside it, how far apart the light INSIDE the cloud is (a heap has a crown and a belly; a flat has one
// number), and how blue that blue is.
//
//	node tools/skybands.js                        the start view at the standing hour
//	node tools/skybands.js eastlawn --hour 12.4   any camera in tools/cameras.txt, any hour
//	node tools/skybands.js "-4,1.6,10,0,-1.05"    any stand at all: x,y,z,yaw,pitch
//	node tools/skybands.js home --bands 9         how many bands to cut the sky into
//	node tools/skybands.js home --step 24         coarser pick grid, and a faster run
//	node tools/skybands.js skyup --bearings 0,60,120,180,240,300
//	                              the same stand turned round the compass, one page load for all of them.
//	                              This is the run that catches a deck: eight squads with clear sectors between
//	                              them means one bearing can be a sheet while the bearing forty degrees round
//	                              is bare, and a single-bearing tool cannot see the difference.
//	node tools/skybands.js home --keep            leave the two pictures of the first look on disk
//	node tools/skybands.js home --more clouds=0.5  any other address-bar word
//
// The bands follow the frame by default (a level frame tops out twenty-four degrees up and a frame pitched at
// the zenith starts at thirty-three), so compare a change on ONE stand, or pin the ladder with
// `--min-elev` / `--max-elev` when two stands are to be read against each other.
//
// Two things it assumes, plainly: that `camera.fov` is the VERTICAL eye angle (it is: the library hands it
// straight to a perspective matrix that scales y by it), and that a negative `pitch` in `tools/cameras.txt`
// looks UP (it does — `rearup` in that file is pitched minus twenty degrees). `--suncheck` is the check on
// both: it finds the brightest sky pixel and compares its height above the line with the elevation the hour's
// table was last read off (`mat.painted.el`, `src/clouds.js`). A bright cloud beside the lamp moves that, so
// read it as a sanity check and not as an instrument.
//
// The Villa's own name in the corner is cut out of the count: it is painted over the sky in both pictures, so
// it is never called cloud, but it would weigh down the mean light of the band it sits in.

import fs from "node:fs";
import { chromium } from "playwright-core";
import { PNG } from "pngjs";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const DEG = Math.PI / 180;

const argv = process.argv.slice(2);
const viewArg = argv.length && !argv[0].startsWith("--") ? argv.shift() : "home";
const flags = {};
for (let i = 0; i < argv.length; i++) {
	if (!argv[i].startsWith("--")) continue;
	flags[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "1";
}

const step = Math.max(6, Number(flags.step || 16));
const bandsWanted = Math.max(3, Number(flags.bands || 9));
const maxElevGiven = flags["max-elev"] !== undefined ? Number(flags["max-elev"]) : null;
const minElevGiven = flags["min-elev"] !== undefined ? Number(flags["min-elev"]) : null;
const width = Number(flags.width || 1280);
const height = Number(flags.height || 720);
const frames = Number(flags.frames || 30);
const asJson = !!flags.json;
const keep = !!flags.keep;
const suncheck = !!flags.suncheck;
const bearings = (flags.bearings || "").split(",").filter(Boolean).map(Number);

const cameras = fs
	.readFileSync(new URL("cameras.txt", import.meta.url), "utf8")
	.split("\n")
	.map((l) => l.trim())
	.filter((l) => l && !l.startsWith("#"))
	.map((l) => l.split(/\s+/));
const found = cameras.find((p) => p[0] === viewArg);
const spec = found ? found[1] : viewArg;
if (!found && spec.split(",").length !== 5) {
	console.log(`skybands: "${viewArg}" is not a name in tools/cameras.txt and not x,y,z,yaw,pitch`);
	process.exit(1);
}
const pitch = spec.split(",").map(Number)[4];
// The eye angle, and therefore how tall a band of sky a row of the picture is.
const fov = found && found[2] && found[2] !== "-" ? Number(found[2]) : 0.85;
// A negative pitch looks up, so the sight's own height above the line is minus it.
const sightElev = -pitch;
const topOfFrame = (sightElev + 0.5 * fov) / DEG;
const bottomOfFrame = (sightElev - 0.5 * fov) / DEG;
const maxElev = maxElevGiven !== null ? maxElevGiven : Math.min(88, Math.max(6, topOfFrame));
const minElev = minElevGiven !== null ? minElevGiven : Math.max(0, bottomOfFrame);
const bands = maxElev - minElev > 12 ? bandsWanted : 4;

let base = `http://localhost:8090/villa/index.html?view=${spec}&hour=${flags.hour || "17.5"}&daylen=0&still=1`;
if (found && found[3] && found[3] !== "-") base += `&${found[3]}`;
if (flags.more) base += `&${flags.more}`;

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

await page.goto(base, { waitUntil: "load", timeout: 120000 });
await page
	.waitForFunction(() => !!window.__villa || !(document.getElementById("oops") || { hidden: true }).hidden, {
		timeout: 180000,
	})
	.catch(() => {});

const waitFrames = (count) =>
	page
		.evaluate((n) => new Promise((done) => {
			let left = n;
			const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
			requestAnimationFrame(tick);
		}), count)
		.catch(() => {});

await waitFrames(frames);

/** Turn the sight to a bearing of the compass, on the live page. */
const turnTo = async (deg) => {
	await page.evaluate((d) => {
		window.__villa.camera.rotation.y = d * Math.PI / 180;
	}, deg);
	await waitFrames(4);
};

/** One frame of the drawn Villa, with the cloud dome on or off. */
const shoot = async (cloudOn) => {
	await page.evaluate((on) => {
		const c = window.__villa.clouds;
		if (c) c.mesh.setEnabled(on);
	}, cloudOn);
	await waitFrames(cloudOn ? 6 : 3);
	const png = PNG.sync.read(await page.screenshot());
	return png;
};

/** Which patch of the frame has nothing solid in the way, on a grid of `step` pixels. */
const pickGrid = async () => {
	const gridW = Math.floor(width / step);
	const gridH = Math.floor(height / step);
	const sky = new Uint8Array(gridW * gridH);
	const blockers = new Map();
	const pts = [];
	for (let gy = 0; gy < gridH; gy++) for (let gx = 0; gx < gridW; gx++) pts.push([gx * step + step / 2, gy * step + step / 2]);
	const names = await page.evaluate((points) => {
		const { scene } = window.__villa;
		return points.map(([x, y]) => {
			const hit = scene.pick(x, y, undefined, false);
			return hit && hit.hit && hit.pickedMesh ? hit.pickedMesh.name || "unnamed" : "";
		});
	}, pts);
	for (let i = 0; i < pts.length; i++) {
		const gx = Math.floor(pts[i][0] / step);
		const gy = Math.floor(pts[i][1] / step);
		if (!names[i]) sky[gy * gridW + gx] = 1;
		else blockers.set(names[i], (blockers.get(names[i]) || 0) + 1);
	}
	return { sky, blockers, gridW, gridH };
};

// The bands, and which band each row of the frame falls in.
const bandList = [];
{
	const span = (maxElev - minElev) / bands;
	for (let i = 0; i < bands; i++) bandList.push({ lo: minElev + i * span, hi: minElev + (i + 1) * span });
}
const elevOfRow = (y) => (sightElev + (0.5 - (y + 0.5) / height) * fov) / DEG;
const rowBand = new Int16Array(height);
for (let y = 0; y < height; y++) {
	const e = elevOfRow(y);
	rowBand[y] = e < bandList[0].lo || e > bandList[bands - 1].hi ? -1 : Math.min(bands - 1, Math.floor((e - bandList[0].lo) / (bandList[0].hi - bandList[0].lo)));
}

/** One look: two pictures, one pick grid, and the numbers per band. */
async function look() {
	const withCloud = await shoot(true);
	const bare = await shoot(false);
	await page.evaluate(() => {
		const c = window.__villa.clouds;
		if (c) c.mesh.setEnabled(true);
	});
	await waitFrames(2);
	const grid = await pickGrid();
	const per = bandList.map((b) => ({ ...b, sky: 0, cloud: 0, blocked: 0, Lcloud: 0, Lsky: 0, blue: 0, dL: 0, sq: 0, cols: new Map() }));
	for (let y = 0; y < height; y++) {
		const b = per[rowBand[y]];
		if (!b) continue;
		const gy = Math.min(grid.gridH - 1, Math.floor(y / step));
		for (let x = 0; x < width; x++) {
			if (x < 440 && y < 64) continue; // the Villa's own name, painted over the sky
			const gx = Math.min(grid.gridW - 1, Math.floor(x / step));
			if (!grid.sky[gy * grid.gridW + gx]) {
				b.blocked++;
				continue;
			}
			const p = (y * width + x) * 4;
			const A = withCloud.data;
			const B = bare.data;
			const La = (A[p] + A[p + 1] + A[p + 2]) / 3;
			const Lb = (B[p] + B[p + 1] + B[p + 2]) / 3;
			b.sky++;
			const col = b.cols.get(x) || [0, 0];
			col[0]++;
			// Eight of two hundred and fifty-five is the least difference an eye in a picture is asked for.
			if (Math.abs(La - Lb) > 8) {
				b.cloud++;
				b.Lcloud += La;
				b.sq += La * La;
				b.dL += La - Lb;
				col[1]++;
			} else {
				b.Lsky += Lb;
				b.blue += B[p + 2] - B[p];
			}
			b.cols.set(x, col);
		}
	}
	const rows = per.map((b) => {
		if (!b.sky && !b.blocked) return null;
		let sheetCols = 0;
		let skyCols = 0;
		for (const [, [s, c]] of b.cols) {
			if (s < 4) continue;
			skyCols++;
			if (c / s > 0.25) sheetCols++;
		}
		const mean = b.cloud ? b.Lcloud / b.cloud : 0;
		return {
			lo: b.lo,
			hi: b.hi,
			sky: b.sky,
			blocked: b.sky + b.blocked ? b.blocked / (b.sky + b.blocked) : 0,
			cover: b.sky ? b.cloud / b.sky : 0,
			deck: skyCols ? sheetCols / skyCols : 0,
			Lcloud: mean,
			spread: b.cloud > 2 ? Math.sqrt(Math.max(0, b.sq / b.cloud - mean * mean)) : 0,
			Lsky: b.sky - b.cloud ? b.Lsky / (b.sky - b.cloud) : 0,
			dL: b.cloud ? b.dL / b.cloud : 0,
			blue: b.sky - b.cloud ? b.blue / (b.sky - b.cloud) : 0,
			blockers: [...grid.blockers.entries()].sort((a, c) => c[1] - a[1]).slice(0, 4),
		};
	});
	return { rows, withCloud, bare };
}

const pad = (v, n) => String(v).padStart(n);
const line = (r) =>
	`${pad(r.lo.toFixed(0), 3)}-${pad(r.hi.toFixed(0), 2)} deg ${pad((r.cover * 100).toFixed(0) + "%", 7)} ${pad((r.deck * 100).toFixed(0) + "%", 9)} ` +
	`${pad(r.Lcloud.toFixed(0), 7)} ${pad(r.spread.toFixed(0), 6)} ${pad(r.Lsky.toFixed(0), 6)} ${pad(r.dL.toFixed(0), 6)} ${pad(r.blue.toFixed(0), 8)}` +
	(r.deck > 0.9 && r.cover > 0.55 ? "  ONE SHEET" : r.deck > 0.8 && r.cover > 0.3 ? "  deck" : r.spread < 12 && r.cover > 0.3 ? "  FLAT" : "");

const looks = [];
const allBearings = bearings.length ? bearings : [null];
for (const bearing of allBearings) {
	if (bearing !== null) await turnTo(bearing);
	const l = await look();
	looks.push({ bearing, rows: l.rows });
	if (keep && bearing === allBearings[0]) {
		fs.writeFileSync("pictures/tmp/skybands-with.png", PNG.sync.write(l.withCloud));
		fs.writeFileSync("pictures/tmp/skybands-bare.png", PNG.sync.write(l.bare));
	}
}

if (asJson) {
	console.log(JSON.stringify({ view: viewArg, spec, hour: flags.hour || "17.5", fov, sightElev, looks }, null, 1));
} else {
	console.log(`skybands — ${viewArg} at hour ${flags.hour || "17.5"}, ${width}x${height}, eye ${fov.toFixed(2)} rad, sight ${(sightElev / DEG).toFixed(1)} degrees up, bands of ${((maxElev - minElev) / bands).toFixed(1)} degrees`);
	console.log("band      cloud %  columns  L cloud  spread  L blue  delta   blue (b-r)");
	if (looks.length === 1) {
		for (const r of looks[0].rows) if (r) console.log(line(r));
		const top = looks[0].rows.find((r) => r && r.blockers.length);
		console.log(`blocked by: ${top ? top.blockers.map(([n, k]) => `${n} ${k}`).join(", ") : "nothing — all sky"}`);
	} else {
		// Both ends of the compass are worth seeing: the MEAN over the bearings is what a visitor walking the
		// garden trips into, and the WORST is what they see when they happen to look into a squad. A sky whose
		// worst bearing is a deck and whose mean is scattered is a sky with heaps and gaps in it — which is the
		// whole design — and one whose MEAN is a deck is the lid the squads were written to stop.
		for (let i = 0; i < bandList.length; i++) {
			let worst = null;
			let from = null;
			let n = 0;
			let sumCover = 0;
			let sumDeck = 0;
			let sumSpread = 0;
			for (const l of looks) {
				const r = l.rows[i];
				if (!r || r.sky < 200) continue;
				n++;
				sumCover += r.cover;
				sumDeck += r.deck;
				sumSpread += r.spread;
				if (!worst || r.deck * r.cover > worst.deck * worst.cover) {
					worst = r;
					from = l.bearing;
				}
			}
			if (!worst || !n) continue;
			const mean = { ...worst, cover: sumCover / n, deck: sumDeck / n, spread: sumSpread / n };
			console.log(`${line(worst)} worst at ${pad(from.toFixed(0), 3)} deg  |  ${pad((mean.cover * 100).toFixed(0) + "%", 4)} mean cover, ${pad((mean.deck * 100).toFixed(0) + "%", 4)} mean columns, ${mean.spread.toFixed(0)} mean spread`);
		}
		console.log(`compass: ${allBearings.map((b) => b + " deg").join(", ")}; per band the worst of them is printed, then the mean of them all`);
	}
	if (suncheck) {
		const s = await page.evaluate(() => {
			const m = window.__villa.clouds && window.__villa.clouds.material;
			return m && m.painted ? { el: m.painted.el, az: m.painted.az } : null;
		});
		const png = PNG.sync.read(await page.screenshot());
		let best = { L: -1 };
		for (let y = 0; y < height; y += 2) {
			for (let x = 0; x < width; x += 2) {
				if (x < 440 && y < 64) continue;
				const p = (y * width + x) * 4;
				const L = (png.data[p] + png.data[p + 1] + png.data[p + 2]) / 3;
				if (L > best.L) best = { L, x, y };
			}
		}
		const table = s ? s.el : Number.NaN;
		const read = elevOfRow(best.y);
		console.log(
			`suncheck: the brightest pixel of the frame is at y ${best.y} (x ${best.x}, L ${Math.round(best.L)}), read as ${read.toFixed(1)} degrees up; ` +
			`the hour's table puts the lamp ${Number(table).toFixed(1)} degrees up — a gap of ${(read - table).toFixed(1)} degrees` +
			(Math.abs(table) < 1.5 ? " (void: the lamp is on the line, so whatever is bright overhead is a cloud)" : Math.abs(read - table) < 8 ? " (rows are the elevations they claim)" : " (a cloud beside the lamp moves this; a gap this big wants looking at)")
		);
	}
}

if (errors.length) console.log("page errors: " + errors.join(" | "));
await browser.close();
