// Does every lamp in the Villa actually light anything?
//
//   node tools/lampwear.js [hour] [more address bar] [how many lamps to weigh]
//
// A lamp cannot be trusted by counting it. Babylon decides, for each thing it draws, which few lights that surface may
// wear — the material's `maxSimultaneousLights`, twelve in this Villa since the lamps were found to be
// losing that contest (`src/materials.js`) — and the choice is a contest
// decided by where the visitor stands. A lamp can be in the file, enabled, written at full strength, and never light so
// much as one surface: it is then a light that does nothing except cost a little time every frame.
//
// Two short cuts look tempting and both are wrong in this box, so they are written down here.
//
//   `mesh.lightSources` is a list of CANDIDATES, not of what the surface wears. Measured at one stand of the terrace, a
//   test lamp buried sixty metres under the garden with a `0.4 m` reach was "worn" by a flowerpot a hundred and
//   thirty-five metres away, and every mesh named twelve to twenty lights against a material budget of eight. Sub-meshes
//   hold no light list at all in this build.
//
//   Standing at the place nearest the lamp does not work either, and this tool did that first and reported three dead
//   lamps, all three of them lying: the closest standing place to a pool light was one that photographs the sky, and a
//   bollard's patch of ground can be lit bright already by its neighbours. What a visitor means by "that lamp is out"
//   is: stand in front of it, and put the others out. So that is what this does.
//
// For every lamp switched on: put the camera a couple of metres from the lamp, on the garden side of it, looking
// straight at it; photograph it alone, with every other point and spot light in the Villa put out, switched on and then
// off; then photograph the same view again with the whole company of lamps as the Villa ships it. The alone reading says
// whether the lamp can light anything at all — a lamp that moves no pixels alone is wired to nothing, wherever it
// stands. The company reading says what it is worth among its neighbours, which is reported but not faulted: a lamp
// that only shows when its neighbours are out is doing something, and whether two lamps so close are worth their cost
// is the owner's call, not a fault to be fixed in the dark.
//
// A frame too dark to weigh is skipped and says so, because two black pictures differ by nothing at all — but a lamp
// stranded in empty air is caught all the same, because a lamp that is on and throws nothing throws no light on the
// picture facing it either, and that was proved by putting one twenty-five metres up over the roof. Asking the
// geometry instead was tried first and does not work: the sky is a box, it holds the whole Villa, and so every lamp in
// it is nominally inside a surface. The room under the lawn is its own pass, reached by riding the lift; its lamps are
// not built until somebody asks for them, and its stands face the middle of the room, not the middle of the garden.
import fs from "node:fs";
import { PNG } from "pngjs";
import { chromium } from "playwright-core";

const HOUR = process.argv[2] || "22";
const EXTRA = process.argv[3] ? `&${process.argv[3]}` : "";
const LIMIT = process.argv[4] ? Number(process.argv[4]) : 0;
const W = 480;
const H = 300;
const STAND_OFF = 2.2; // metres from the lamp to stand and look at it
const MIN_PIXELS = 30; // a lamp alone must move at least this many pixels to be a lamp
const MIN_LUMA = 0.05;
const TOO_DARK = 6; // mean brightness under this and the frame cannot be weighed

const b = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"],
});
const out = "pictures/tmp";
fs.mkdirSync(out, { recursive: true });

const shade = (file) => {
	const png = PNG.sync.read(fs.readFileSync(file));
	let sum = 0;
	let black = 0;
	const n = png.data.length / 4;
	for (let i = 0; i < png.data.length; i += 4) {
		const l = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
		sum += l;
		if (l < 6) black++;
	}
	return { mean: sum / n, black: black / n };
};

const compare = (a, b) => {
	const one = PNG.sync.read(fs.readFileSync(a));
	const two = PNG.sync.read(fs.readFileSync(b));
	let moved = 0;
	let sum = 0;
	let signed = 0;
	const n = Math.min(one.data.length, two.data.length);
	for (let i = 0; i < n; i += 4) {
		const d = Math.abs(one.data[i] - two.data[i]) + Math.abs(one.data[i + 1] - two.data[i + 1]) + Math.abs(one.data[i + 2] - two.data[i + 2]);
		const l =
			0.2126 * two.data[i] + 0.7152 * two.data[i + 1] + 0.0722 * two.data[i + 2] - (0.2126 * one.data[i] + 0.7152 * one.data[i + 1] + 0.0722 * one.data[i + 2]);
		sum += Math.abs(l);
		signed += l;
		if (d > 40) moved++;
	}
	const pixels = n / 4;
	return { moved, mean: sum / pixels, signed: signed / pixels };
};

const faults = [];
const quiet = [];
const skipped = [];
const rows = [];
for (const pass of [false, true]) {
	const where = pass ? "under the garden" : "in the garden";
	const page = await b.newPage({ viewport: { width: W, height: H } });
	page.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
	await page.goto(`http://localhost:8090/villa/index.html?still=1&float=1&hour=${HOUR}${EXTRA}${pass ? "&down=1" : ""}`, { waitUntil: "load", timeout: 180000 });
	await page.waitForFunction(() => !!window.__villa, null, { timeout: 90000 });
	await page.waitForTimeout(pass ? 17000 : 12000);

	let lamps = await page.evaluate(
		() =>
			window.__villa.scene.lights
				.filter((l) => l.isEnabled())
				.map((l) => {
					const p = l.getAbsolutePosition();
					return { name: l.name, type: l.getClassName(), i: l.intensity, range: l.range ?? 0, x: p.x, y: p.y, z: p.z };
				}),
		null
	);
	// The room under the lawn owns its own lamps. Directional and hemispheric lights have no place to stand — their
	// "position" is a direction — so they are weighed from wherever the pass starts, and only once, in the garden.
	lamps = lamps.filter((l) => (/Directional|Hemispheric/.test(l.type) ? !pass : pass === l.y <= -1));
	if (LIMIT) lamps = lamps.slice(0, LIMIT);
	console.log(`${where}: ${lamps.length} lamps switched on, at hour ${HOUR}`);

	for (const lamp of lamps) {
		const broad = /Directional|Hemispheric/.test(lamp.type);
		await page.evaluate(
			({ lamp, pass, off }) => {
				const V = window.__villa;
				if (/Directional|Hemispheric/.test(lamp.type)) {
					V.camera.position.set(0, 1.62, 10.5);
					V.camera.rotation.set(0, 3.1416, 0);
					return;
				}
				// Face the lamp from the open side: the middle of the garden, or the middle of the room.
				const floor = pass ? V.scene.getMeshByName("museumFloor") : null;
				const mid = floor ? floor.getBoundingInfo().boundingBox.centerWorld : { x: 0, y: 0, z: 0 };
				const dx = lamp.x - mid.x;
				const dz = lamp.z - mid.z;
				const len = Math.hypot(dx, dz) || 1;
				V.camera.position.set(lamp.x - (dx / len) * off, Math.max(mid.y + 0.9, lamp.y - 0.1), lamp.z - (dz / len) * off);
				V.camera.rotation.set(0.06, Math.atan2(dx, dz), 0);
			},
			{ lamp, pass, off: STAND_OFF }
		);
		const aloneOn = `${out}/lamp-alone-on.png`;
		const aloneOff = `${out}/lamp-alone-off.png`;
		const companyOn = `${out}/lamp-company-on.png`;
		const companyOff = `${out}/lamp-company-off.png`;
		const shot = async (file) => {
			await page.waitForTimeout(1300);
			await page.screenshot({ path: file });
		};

		// The company reading first, while the Villa is as it ships.
		await shot(companyOn);
		await page.evaluate((name) => window.__villa.scene.getLightByName(name).setEnabled(false), lamp.name);
		await shot(companyOff);
		await page.evaluate((name) => window.__villa.scene.getLightByName(name).setEnabled(true), lamp.name);

		// Then every other point and spot light out, and this one alone.
		await page.evaluate(
			(name) => {
				for (const l of window.__villa.scene.lights) {
					if (/Directional|Hemispheric/.test(l.getClassName())) continue;
					l.setEnabled(l.name === name);
				}
			},
			lamp.name
		);
		await shot(aloneOn);
		await page.evaluate((name) => window.__villa.scene.getLightByName(name).setEnabled(false), lamp.name);
		await shot(aloneOff);
		await page.evaluate(() => {
			for (const l of window.__villa.scene.lights) l.setEnabled(true);
		});

		const look = shade(aloneOn);
		if (look.mean < TOO_DARK || look.black > 0.9) {
			skipped.push(`${lamp.name} — the frame facing it is ${look.mean.toFixed(1)} mean brightness, ${Math.round(look.black * 100)}% black: too dark to weigh`);
			continue;
		}
		const alone = compare(aloneOn, aloneOff);
		const company = compare(companyOn, companyOff);
		rows.push({ ...lamp, alone, company });
		if (alone.moved < MIN_PIXELS && Math.abs(alone.mean) < MIN_LUMA) {
			faults.push(`${lamp.name} (${lamp.type}, i${lamp.i.toFixed(1)}, range ${lamp.range.toFixed(1)} m) lights nothing: alone, facing it from ${STAND_OFF} m, switching it on moved ${alone.moved} pixels and the mean brightness ${alone.mean.toFixed(3)}`);
		} else if (!broad && company.moved < MIN_PIXELS && Math.abs(company.mean) < MIN_LUMA) {
			quiet.push(`${lamp.name} — alone it moves ${alone.moved} pixels, among the other lamps ${company.moved}: its light is already paid for by a neighbour`);
		}
	}
	await page.close();
}

rows.sort((a, c) => a.alone.moved - c.alone.moved);
console.log(`\nwhat each lamp is worth, least first — alone is with every other lamp out, company is as the Villa ships:`);
for (const r of rows)
	console.log(
		`  alone ${String(r.alone.moved).padStart(6)} px ${r.alone.signed >= 0 ? "+" : ""}${r.alone.signed.toFixed(2).padStart(6)}   company ${String(r.company.moved).padStart(6)} px ${r.company.signed >= 0 ? "+" : ""}${r.company.signed.toFixed(2).padStart(6)}   ${r.name}`
	);
if (quiet.length) {
	console.log(`\nlit, but not visible among its neighbours, ${quiet.length}:`);
	for (const q of quiet) console.log(`  ${q}`);
}
if (skipped.length) {
	console.log(`\ntoo dark to weigh, ${skipped.length}:`);
	for (const s of skipped) console.log(`  ${s}`);
}
if (faults.length) {
	console.log("\n" + faults.join("\n"));
	console.log(`${faults.length} lamp(s) were on and lit nothing.`);
	await b.close();
	process.exit(1);
}
console.log(`\nevery lamp that was lit lit something when it was photographed alone: ${rows.length} weighed.`);
await b.close();
process.exit(0);
