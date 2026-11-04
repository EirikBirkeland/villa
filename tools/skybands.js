// skybands — how much of the SKY IN A PICTURE is cloud, band by band of height above the line.
//
// WHY THIS EXISTS AND NOT ANOTHER CLOUD TOOL. `tools/cloudfield.js` weighs the field that gets painted
// (coverage by area of sky) and `tools/cloudmap.js` photographs the dome itself; neither of them can see the
// picture a visitor gets. The standing complaints have always been about the picture — "the noon crown is one
// sheet", "the 40-45 degree band is half cloud", "the heaps are flat white" — and a sheet is not an AREA, it is
// a line drawn left to right that never finds blue. A field can be fifteen per cent of the sky and still paint
// a deck, which is exactly what the squads note in `src/clouds.js` says happened. And a mass of cloud can have
// a perfect mean light and still be a flat: what makes it a mass is the difference BETWEEN its lit crown and its
// shaded belly, which no mean can show. So the crown's light over the belly's is printed as its own column.
//
// WHAT IT ASKS, AND HOW IT KNOWS. Two questions per patch of frame, and each has an honest answer:
//
//   IS THERE SKY HERE?     `scene.pick`. The cloud dome and the sky box are both NOT pickable
//                          (`src/clouds.js`, and the reason written out in `tools/skyprobe.js`), so a patch
//                          that picks nothing has nothing solid in the way: it is sky, ridge, roof or leaf,
//                          and the picked mesh's name says which of the last three were kept out.
//   IS THERE CLOUD IN IT?  the same picture with the dome on and with it switched off
//                          (`mesh.setEnabled(false)` on the live page). Where the two differ the dome put
//                          something there; where they are byte for byte the same there is open air. No colour
//                          thresholds, no guessing whether a pale horizon is haze or cloud — the difference IS
//                          the cloud, at the pixel where it landed.
//
// A THIRD PICTURE puts the hour's sky out (`sky.luminance` to nought on the live page, which holds because the
// day is stood still), which is what makes a cloud's OWN light readable — see the note where the three are
// taken. Without it
// the tool can measure how much cloud there is and how much light arrives, and cannot say whether a heap has a
// lit crown and a shaded belly or one flat value; and `MASS` — the crown's light over the belly's — is the one
// number that says whether a cloud in the picture is a mass or a paste. It is the successor to twenty sessions
// of "the clouds are cotton wool" as a measurable thing: a heap is asked to show forty of two hundred and
// fifty-five between its top and its underside, and a paste shows ten.
// So the report is per band of ELEVATION (not per row of pixels: a band is a slice of sky and a row is a slice
// of a picture, and only one of those means the same thing in two cameras). Per band: how much of the sky is
// cloud, how many of its columns carry cloud — the sheet test — the light of the cloud against the light of the
// blue beside it, how far apart the light INSIDE the cloud is (a heap has a crown and a belly; a flat has one
// number), how blue that blue is, and how warm the cloud's OWN light is — red minus blue of the heap with the
// sky divided out of it, which is the only way to tell a lit heap from a bruise.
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
//	node tools/skybands.js home --keep            leave the three pictures of the first look on disk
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

// What the hour's table set the sky's luminance to, remembered once, so the black-sky picture can be put back
// exactly as it was found instead of to a number typed into this file.
const skyLum = await page.evaluate(() => {
	const m = window.__villa.scene.getMaterialByName("sky");
	window.__skyLum = m ? m.luminance : 0.22;
	return window.__skyLum;
});

/** Turn the sight to a bearing of the compass, on the live page. */
const turnTo = async (deg) => {
	await page.evaluate((d) => {
		window.__villa.camera.rotation.y = d * Math.PI / 180;
	}, deg);
	await waitFrames(4);
};

/** One frame of the drawn Villa: the dome on or off, and the hour's own sky on or out. */
const shoot = async ({ cloud, blackSky }) => {
	await page.evaluate((o) => {
		const c = window.__villa.clouds;
		if (c) c.mesh.setEnabled(o.cloud);
		const m = window.__villa.scene.getMaterialByName("sky");
		if (m) {
			// The address bar already stands the day still (`daylen=0`), and while it stands still nothing
			// writes the sky's luminance back — `apply` in `src/daylight.js` only runs when the hour moves — so
			// this holds for the picture. Put `--more daylen=360` on the command line and it will not.
			m.luminance = o.blackSky ? 0 : (window.__skyLum === undefined ? 0.22 : window.__skyLum);
		}
	}, { cloud, blackSky });
	await waitFrames(cloud ? 6 : 3);
	return PNG.sync.read(await page.screenshot());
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

/** One look: THREE pictures, one pick grid, and the numbers per band. */
async function look() {
	const drawn = await shoot({ cloud: true });
	const black = await shoot({ cloud: true, blackSky: true });
	const bare = await shoot({ cloud: false });
	await page.evaluate(() => {
		const c = window.__villa.clouds;
		if (c) c.mesh.setEnabled(true);
		const m = window.__villa.scene.getMaterialByName("sky");
		if (m) m.luminance = window.__skyLum;
	});
	await waitFrames(2);
	const grid = await pickGrid();
	const n = width * height;
	const A = new Float32Array(n); // sky as the hour wears it, cloud over it
	const Bk = new Float32Array(n); // black behind, cloud over it: the dome's own light, times its coverage
	const S = new Float32Array(n); // the bare sky, no cloud
	const isSky = new Uint8Array(n);
	const pack = (png, into) => {
		for (let i = 0, p = 0; i < into.length; i++, p += 4) into[i] = (png.data[p] + png.data[p + 1] + png.data[p + 2]) / 3;
	};
	pack(drawn, A);
	pack(black, Bk);
	pack(bare, S);
	const SKYRGB = bare.data; // the bare sky's own channels, for the colour column
	const CLOUDRGB = black.data; // the dome's own channels, for the cloud's OWN colour below
	for (let y = 0; y < height; y++) {
		const gy = Math.min(grid.gridH - 1, Math.floor(y / step));
		for (let x = 0; x < width; x++) {
			if (x < 440 && y < 64) continue; // the Villa's own name, painted over the sky
			const gx = Math.min(grid.gridW - 1, Math.floor(x / step));
			isSky[y * width + x] = grid.sky[gy * grid.gridW + gx];
		}
	}

	// THREE PICTURES, not two, and the third one is the whole point.
	//
	// A pixel of a drawn frame is `a*C + (1-a)*S`: the cloud's own light C, its coverage a, and the sky S behind
	// it. Two pictures — with the dome on and off — give ONE equation and leave BOTH a and C unknown, so the
	// light of a cloud cannot be read out of them: undo the blend with a coverage guessed from the same equation
	// and you get the guess back, identity for identity, and a "spread" of nought. A previous run of this tool
	// did exactly that and printed belly = crown = 214 in every band, which is the sound of a ruler measuring
	// itself.
	//
	// So the third picture puts the sky out. The sky's own luminance is dialled to nought on the live page (with
	// the day cycle told to leave it alone — `day.locks.sky`), the cloud dome is untouched, and what is drawn is
	// `a*C` against black. Then:
	//
	//   a = 1 - (drawn - black) / bare      what the dome covers here
	//   C = black / a                        the cloud's OWN light, no sky mixed in
	//
	// AND MEAN IT. The first version of this divided by a coverage it computed as `1 - (drawn - bare)/bare`,
	// which is the difference from the sky and NOT the difference from black — the two are only the same number
	// where the cloud is opaque. Measured over the band ten degrees up at half past five, on pixels the tool
	// itself called cloud:
	//
	//   drawn 156  black 41  bare 147   shipped coverage 0.94   true coverage 0.22
	//   drawn 196  black 196 bare 163   shipped coverage 0.80   true coverage 1.00
	//
	// Thin edge cloud was therefore counted as solid, and its own light came out 43 where the heap's real light at
	// that pixel is 185 — a dark pixel that is nothing but a gap in the weave. `belly` is a TENTH percentile, so a
	// swarm of those pixels drags it down and MASS, the crown over the belly, becomes the spread of the weave and
	// not of the shading; and the same wrong number gated which pixels counted as SOLID, so the fringe was inside
	// the histogram as well. A tool that reads a heap's belly out of its own edges is the ruler measuring itself
	// that this file warns about twice. The fix is the one line where `a` is computed below: the coverage is what
	// the BLACK frame took away from the sky, and nothing else.
	//
	// Which is the only thing worth asking: does a heap have a bright crown and a dark belly, or one number? The
	// bloom sits on top of all three frames and inflates C a little around a bright edge; the percentiles below
	// are taken over pixels the dome really covers, where that is a fraction and not the story.
	const per = bandList.map((b) => ({ ...b, sky: 0, cloud: 0, blocked: 0, Lcloud: 0, Lsky: 0, blue: 0, dL: 0, cov: 0, px: [], skyPx: [], hist: new Int32Array(64), cols: new Map() }));
	for (let y = 0; y < height; y++) {
		const b = per[rowBand[y]];
		if (!b) continue;
		for (let x = 0; x < width; x++) {
			const i = y * width + x;
			if (!isSky[i]) {
				b.blocked++;
				continue;
			}
			const d = A[i] - S[i];
			b.sky++;
			const col = b.cols.get(x) || [0, 0];
			col[0]++;
			// Eight of two hundred and fifty-five is the least difference an eye in a picture is asked for.
			if (Math.abs(d) > 8) {
				b.cloud++;
				b.Lcloud += A[i];
				b.dL += d;
				col[1]++;
				if (S[i] > 24) {
					const a = Math.max(0, Math.min(1, 1 - (A[i] - Bk[i]) / S[i]));
					b.cov += a;
					if (a > 0.7) {
						const own = Bk[i] / a;
						b.hist[Math.max(0, Math.min(63, own >> 2))]++;
						// And the cloud's OWN warmth: red minus blue of `own`, not of the drawn pixel. The drawn
						// pixel is a mix with a blue sky and always reads cool; what a visitor calls pink is a warm
						// mass standing in front of a cool one, and only the unblended `own` can say which is there.
						// Kept per pixel rather than averaged, because the mean tells nothing: the LIT face is
						// entitled to be warm and the SHADED face is not (it sees the blue of the sky and nothing
						// else), and the fault is a warm belly, which a mean hides.
						//
						// And measured as a SHARE of the pixel's own light, not in bytes of two hundred and
						// fifty-five. A byte difference is not the same colour at two brightnesses: the tone curve's
						// shoulder squeezes the channel gap of a bright pixel and leaves a dark one alone, so two
						// pixels of the same hue at L 150 and L 205 print 30 and 8. That is the mistake this column
						// made first, and it is why `?cloudscatter=0` moved the bellies three points and not twenty.
						// Red minus blue over the pixel's light is the same number at either end of the frame, and
						// a bare blue sky runs about minus twenty of it.
						const p4 = i * 4;
						const or = CLOUDRGB[p4] / a;
						const og = CLOUDRGB[p4 + 1] / a;
						const ob = CLOUDRGB[p4 + 2] / a;
						b.px.push(own, ((or - ob) / Math.max(1, (or + og + ob) / 3)) * 100);
					}
				}
			} else {
				b.Lsky += S[i];
				b.blue += SKYRGB[i * 4 + 2] - SKYRGB[i * 4];
				if (b.skyPx.length < 4000) { b.skyPx.push(SKYRGB[i * 4], SKYRGB[i * 4 + 1], SKYRGB[i * 4 + 2], 0); }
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
		const solid = b.hist.reduce((s, v) => s + v, 0);
		const q = (f) => {
			if (!solid) return 0;
			let want = f * (solid - 1);
			for (let i = 0; i < 64; i++) {
				want -= b.hist[i];
				if (want <= 0) return i * 4 + 2;
			}
			return 255;
		};
		return {
			lo: b.lo,
			hi: b.hi,
			sky: b.sky,
			blocked: b.sky + b.blocked ? b.blocked / (b.sky + b.blocked) : 0,
			cover: b.sky ? b.cloud / b.sky : 0,
			deck: skyCols ? sheetCols / skyCols : 0,
			Lcloud: mean,
			cov: b.cloud ? b.cov / b.cloud : 0,
			solid,
			p10: q(0.1),
			p50: q(0.5),
			p90: q(0.9),
			mass: solid > 40 ? q(0.9) - q(0.1) : 0,
			// The warmth of the two faces: the mean over the darkest quarter of the band's solid pixels (its
			// bellies) and over the brightest quarter (its crowns). A heap lit by a warm lamp with a blue sky round
			// it should read cool below and warm above; the two the same is one colour on a mass.
			warmBelly: (() => {
				const cut = q(0.25);
				let s = 0, n = 0;
				for (let k = 0; k < b.px.length; k += 2) if (b.px[k] <= cut) { s += b.px[k + 1]; n++; }
				return n ? s / n : 0;
			})(),
			warmCrown: (() => {
				const cut = q(0.75);
				let s = 0, n = 0;
				for (let k = 0; k < b.px.length; k += 2) if (b.px[k] >= cut) { s += b.px[k + 1]; n++; }
				return n ? s / n : 0;
			})(),
			// The same share for the bare sky beside the band, so the two can be read against each other: a
			// shaded face sees that sky and owes to sit near it.
			skyWarm: (() => {
				let s = 0, n = 0;
				for (let k = 0; k < b.skyPx.length; k += 4) {
					const r = b.skyPx[k], g = b.skyPx[k + 1], bl = b.skyPx[k + 2];
					s += ((r - bl) / Math.max(1, (r + g + bl) / 3)) * 100;
					n++;
				}
				return n ? s / n : 0;
			})(),
			Lsky: b.sky - b.cloud ? b.Lsky / (b.sky - b.cloud) : 0,
			dL: b.cloud ? b.dL / b.cloud : 0,
			blue: b.sky - b.cloud ? b.blue / (b.sky - b.cloud) : 0,
			blockers: [...grid.blockers.entries()].sort((a, c) => c[1] - a[1]).slice(0, 4),
		};
	});
	return { rows, drawn, black, bare };
}

const pad = (v, n) => String(v).padStart(n);
const line = (r) =>
	`${pad(r.lo.toFixed(0), 3)}-${pad(r.hi.toFixed(0), 2)} deg ${pad((r.cover * 100).toFixed(0) + "%", 7)} ${pad((r.deck * 100).toFixed(0) + "%", 9)} ` +
	`${pad(r.Lcloud.toFixed(0), 7)} ${pad(r.Lsky.toFixed(0), 6)} ${pad(r.dL.toFixed(0), 6)} ${pad(r.blue.toFixed(0), 8)} | ` +
	`cover ${pad(r.cov.toFixed(2), 4)}  ${pad((r.solid / 1000).toFixed(1) + "k", 6)} px of its own light: belly ${pad(r.p10, 3)} crown ${pad(r.p90, 3)} MASS ${pad(r.mass, 3)} warm ${pad(r.warmBelly.toFixed(0), 4)}%/${pad(r.warmCrown.toFixed(0), 3)}% (sky ${pad(r.skyWarm.toFixed(0), 4)}%)` +
	(r.deck > 0.9 && r.cover > 0.55 ? "  ONE SHEET" : r.deck > 0.8 && r.cover > 0.3 ? "  deck" : r.mass && r.mass < 30 ? "  FLAT" : "");

const looks = [];
const allBearings = bearings.length ? bearings : [null];
for (const bearing of allBearings) {
	if (bearing !== null) await turnTo(bearing);
	const l = await look();
	looks.push({ bearing, rows: l.rows });
	if (keep && bearing === allBearings[0]) {
		fs.writeFileSync("pictures/tmp/skybands-drawn.png", PNG.sync.write(l.drawn));
		fs.writeFileSync("pictures/tmp/skybands-black.png", PNG.sync.write(l.black));
		fs.writeFileSync("pictures/tmp/skybands-bare.png", PNG.sync.write(l.bare));
	}
}

if (asJson) {
	console.log(JSON.stringify({ view: viewArg, spec, hour: flags.hour || "17.5", fov, sightElev, looks }, null, 1));
} else {
	console.log(`skybands — ${viewArg} at hour ${flags.hour || "17.5"}, ${width}x${height}, eye ${fov.toFixed(2)} rad, sight ${(sightElev / DEG).toFixed(1)} degrees up, sky luminance ${Number(skyLum).toFixed(3)}, bands of ${((maxElev - minElev) / bands).toFixed(1)} degrees`);
	console.log("band      cloud %  columns  L cloud  L blue  delta   blue (b-r) | the cloud's OWN light, blend undone");
	console.log("                                                                                          warm = the cloud's own red minus blue, as a share of its light: belly / crown, and the bare sky beside them");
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
			for (const l of looks) {
				const r = l.rows[i];
				if (!r || r.sky < 200) continue;
				n++;
				sumCover += r.cover;
				sumDeck += r.deck;
				if (!worst || r.deck * r.cover > worst.deck * worst.cover) {
					worst = r;
					from = l.bearing;
				}
			}
			if (!worst || !n) continue;
			const mean = { ...worst, cover: sumCover / n, deck: sumDeck / n };
			console.log(`${line(worst)}\n                                     worst at ${pad(from.toFixed(0), 3)} deg  |  ${pad((mean.cover * 100).toFixed(0) + "%", 4)} mean cover, ${pad((mean.deck * 100).toFixed(0) + "%", 4)} mean columns over ${n} bearings`);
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
