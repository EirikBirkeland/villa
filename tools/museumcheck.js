// museumcheck — walk the Museum under the garden and answer whether it holds a visitor.
//
//   node tools/museumcheck.js [out.png]
//
// The Museum is a room the visitor reaches with `B`, and a room that has never been walked in is a room
// nobody has checked. This stands the visitor in the hall and asks, in order:
//
//   THE FLOOR     hold `W` for two seconds: a visitor must stay at their own eye height over the tiles
//                 and must stay inside the hall's walls (the roof is six metres of earth below the lawn,
//                 so a floor that lets go drops a visitor into the room's cellar, and a wall that lets go
//                 drops them into the garden's own ground twelve metres above).
//   THE CASES     walk west into the row of cases: the keep-off rectangles must stop a visitor short of
//                 the glass rather than let them stand inside the exhibit.
//   THE KEY       `B` must put a visitor back where they came from, up in the garden, and `B` again must
//                 bring them down. Then `R`, which means back to the start, must leave them upstairs.
//   THE LIGHTS    no mesh in here may be lit by more lamps than its material can wear — `LIGHT_SLOTS`, read
//                  from the scene rather than restated here.
//   THE WRITING   every letter on every bronze must sit inside the plate's own margin, with room at the
//                 edges — this is the edict's third complaint, and the koi case used to cut its own title
//                 to "CERY AND GO".
//   THE PILASTERS four pilasters down each long wall, each standing out of the wall the same way. This is
//                 the edict's fourth complaint: the west rank stood even with the wall, and two faces in
//                 one plane is a quarrel a moving camera settles differently every frame.
//
// Everything is read out of the live page, and a picture is taken at the end so the numbers and the
// picture can be compared.

import fs from "node:fs";
import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const flags = [
	"--no-sandbox",
	"--disable-dev-shm-usage",
	"--use-angle=vulkan",
	"--enable-features=Vulkan",
	"--disable-gpu-sandbox",
];

const url = "http://localhost:8090/villa/index.html?down=1&quiet=1";
// This tool takes one thing and it is a file name, so a flag handed to it would otherwise become the name of the
// picture it writes — and then fail deep inside playwright with `path: unsupported mime type "null"`, which says
// nothing about what was actually wrong. Measured: `node tools/museumcheck.js --quiet` did exactly that.
const given = process.argv[2];
if (given && given.startsWith("--")) {
	console.log(`this tool takes no flags. Its one argument is the picture to write, and it defaults to pictures/museumcheck.png.`);
	console.log(`   node tools/museumcheck.js [picture.png]`);
	process.exit(2);
}
const out = given || "pictures/museumcheck.png";

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: flags });
const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
const faults = [];
const say = (line) => console.log(line);

page.on("pageerror", (e) => faults.push(`page error: ${e.message}`));
await page.goto(url, { waitUntil: "load", timeout: 120000 });
await page.waitForFunction(() => window.__villa && window.__villa.museum, null, { timeout: 120000 });

const state = () => page.evaluate(() => {
	const v = window.__villa;
	const p = v.camera.position;
	return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), inside: v.museum.inside() };
});

const hold = async (key, ms) => {
	await page.keyboard.down(key);
	await new Promise((r) => setTimeout(r, ms));
	await page.keyboard.up(key);
	await new Promise((r) => setTimeout(r, 120));
};

const first = await state();
const HALL = await page.evaluate(() => window.__villa.museum.hall);
// One of the cases, so the collision test walks at a thing that is really there.
const CASE = await page.evaluate(() => window.__villa.museum.blocks[0]);
say(`arrived at (${first.x}, ${first.y}, ${first.z}), inside: ${first.inside}`);
if (!first.inside) faults.push("the visitor did not arrive inside the hall");
if (Math.abs(first.y - (HALL.floorY + 1.6)) > 0.25) faults.push(`the arrival floor is ${first.y}, want about ${(HALL.floorY + 1.6).toFixed(2)}`);

// 1. Walk north along the hall, then stop.
await hold("w", 1600);
const walked = await state();
say(`after two seconds of W: (${walked.x}, ${walked.y}, ${walked.z}), inside: ${walked.inside}`);
if (!walked.inside) faults.push("walking left the hall");
if (walked.y < HALL.floorY + 1.2) faults.push(`the visitor sank to ${walked.y}, the floor is at ${HALL.floorY}`);
if (walked.z < HALL.z0 - 0.2 || walked.z > HALL.z1 + 0.2) faults.push(`the visitor walked out of the hall to z=${walked.z}`);

// 2. Turn the sight west and walk at the cases until the room says no.
const blocks = await page.evaluate(() => window.__villa.museum.blocks);
await page.evaluate(() => { window.__villa.camera.rotation.y = -Math.PI / 2; });
await hold("w", 3000);
const pushed = await state();
say(`west into the cases: (${pushed.x}, ${pushed.y}, ${pushed.z})`);
if (pushed.x < HALL.x0 + 0.3) faults.push(`the visitor walked into the west wall at x=${pushed.x}`);
for (const [x0, x1, z0, z1] of blocks) {
	if (pushed.x > x0 && pushed.x < x1 && pushed.z > z0 && pushed.z < z1) {
		faults.push(`the visitor is standing inside a case at (${pushed.x}, ${pushed.z}), block (${x0}, ${x1}, ${z0}, ${z1})`);
	}
}

// 3. The key, both ways.
await page.keyboard.press("b");
await new Promise((r) => setTimeout(r, 200));
const up = await state();
say(`after B: (${up.x}, ${up.y}, ${up.z}), inside: ${up.inside}`);
if (up.inside) faults.push("B did not lead the visitor back up");
if (up.y < 1) faults.push(`B left the visitor at y=${up.y}, which is not the garden`);
await page.keyboard.press("b");
await new Promise((r) => setTimeout(r, 900));
const down = await state();
if (!down.inside) faults.push("the second B did not bring the visitor down again");
say(`after B again: (${down.x}, ${down.y}, ${down.z}), inside: ${down.inside}`);
await page.keyboard.press("r");
await new Promise((r) => setTimeout(r, 200));
const reset = await state();
if (reset.inside) faults.push("R left the visitor in the Museum, and the start is upstairs");
say(`after R: (${reset.x}, ${reset.y}, ${reset.z}), inside: ${reset.inside}`);

// 4. Every plate must look out into the hall and not at the thing it names. A card is drawn on one face, so a
// card turned the wrong way is a blank sheet of bronze, and the eye misses it in a crowded picture. This
// stands at each card and looks straight out of its face: if a wall, a case or a tank is within half a metre
// of the face, the card is facing the wrong way.
const plates = await page.evaluate(() => {
	const v = window.__villa;
	const bad = [];
	for (const m of v.scene.meshes) {
		if (!/museumPlate.*Card$/.test(m.name)) continue;
		const n = BABYLON.Vector3.TransformNormal(new BABYLON.Vector3(0, 0, -1), m.getWorldMatrix()).normalize();
		const from = m.getAbsolutePosition().add(n.scale(0.05));
		const hit = v.scene.pickWithRay(new BABYLON.Ray(from, n.scale(1.4)), (other) => other !== m && other.isEnabled());
		const near = hit && hit.hit ? hit.distance : 99;
		if (near < 0.5) bad.push(`${m.name} looks at ${hit.pickedMesh.name} half a metre in front of it`);
		// The exact version of the same question: `plate()` leaves the reader's standing place on the card, so
		// the card's own face and the way to its reader are two directions, and if they are not the same
		// direction the card is showing bronze to the person it was written for.
		if (m.reader) {
			const want = new BABYLON.Vector3(m.reader.x, 0, m.reader.z).normalize();
			const dot = n.x * want.x + n.z * want.z;
			if (dot < 0.7) bad.push(`${m.name} is turned ${(Math.acos(Math.max(-1, Math.min(1, dot))) * 57.3).toFixed(0)}° away from where its reader stands`);
		}
	}
	return bad;
});
if (plates.length) faults.push(...plates);
say(`plates: ${plates.length ? "turned the wrong way" : "all of them look out at the visitor"}`);

// 5. The writing on every plate must FIT inside the plate. The master's word was that on the koi case the title
// was cut off at both ends (only "CERY AND GO" showed) and the note under it ran right to the edges of the
// bronze (`pictures/096-museplaque.png`). `plateCanvas` in src/textures.js now measures a line, shrinks it and
// then wraps it — but nothing checked that it works, and the plates are the only writing in the Villa, so a
// line that runs off one of them is a sign nobody finishes reading. This reads the painted canvas of every card
// back out of the live page and measures where the letters actually end, which is the question a person asks.
const writing = await page.evaluate(() => {
	const v = window.__villa;
	const rows = [];
	const bad = [];
	for (const m of v.scene.meshes) {
		if (!/museumPlate.*Card$/.test(m.name)) continue;
		const tex = m.material && m.material.albedoTexture;
		const ctx = tex && typeof tex.getContext === "function" ? tex.getContext() : null;
		if (!ctx || !ctx.canvas) { bad.push(`${m.name} has no canvas to read the writing off`); continue; }
		const canvas = ctx.canvas;
		const w = canvas.width;
		const h = canvas.height;
		const data = ctx.getImageData(0, 0, w, h).data;
		const at = (x, y) => {
			const i = (y * w + x) * 4;
			return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
		};
		// The plate's own edge is left out of the measure: `plateCanvas` draws a hairline 3 px in from every
		// side and a second dark line just above the bottom one, and neither is writing. The band is named in
		// pixels rather than by a rule about brightness, so a letter that reaches the edge is still caught.
		const edge = (x, y) => x <= 7 || x >= w - 8 || y <= 7 || y >= h - 8 || (y >= h - 13 && y <= h - 9);
		// A letter is a pixel much lighter than the row it sits in. The bronze runs from L 66 at the top to
		// L 40 at the bottom and the writing is #efe3c6, L 226, so forty points of light is writing and not
		// the plate. Taking each row's own dim fifth as that row's bronze keeps the gradient from counting.
		let minX = w;
		let maxX = -1;
		let minY = h;
		let maxY = -1;
		let letters = 0;
		for (let y = 0; y < h; y++) {
			const row = [];
			for (let x = 0; x < w; x++) row.push(at(x, y));
			const sorted = row.slice().sort((a, b) => a - b);
			const bronze = sorted[Math.floor(sorted.length * 0.2)];
			for (let x = 0; x < w; x++) {
				if (edge(x, y) || row[x] <= bronze + 40) continue;
				letters++;
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
		const label = m.name.replace(/^museumPlate/, "").replace(/Card$/, "") || "a blank card";
		const margin = Math.round(w * 0.07); // the margin `plateCanvas` itself keeps
		const clear = { left: minX, right: w - 1 - maxX, top: minY, bottom: h - 1 - maxY };
		rows.push(`${label.padEnd(18)} ${w}x${h}  letters ${String(letters).padStart(5)}  clear left ${String(clear.left).padStart(3)} right ${String(clear.right).padStart(3)} top ${String(clear.top).padStart(3)} bottom ${String(clear.bottom).padStart(3)} (margin ${margin})`);
		const name = label;
		if (!letters) bad.push(`${name} has no writing on it at all`);
		else {
			if (clear.left < margin) bad.push(`${name} runs ${margin - clear.left} px into the left margin`);
			if (clear.right < margin) bad.push(`${name} runs ${margin - clear.right} px into the right margin`);
			if (clear.top < 8) bad.push(`${name} reaches the top edge of the bronze (${clear.top} px clear)`);
			if (clear.bottom < 8) bad.push(`${name} reaches the bottom arris of the bronze (${clear.bottom} px clear)`);
		}
	}
	return { rows, bad };
});
for (const line of writing.rows) say(`  ${line}`);
if (writing.bad.length) faults.push(...writing.bad);
say(`writing: ${writing.bad.length ? "runs off the bronze" : "every plate keeps its letters inside the margin"}`);

// The pilasters, weighed against the walls they stand in. The edict's fourth complaint was that the west rank of pillars
// stood even with the wall, and `src/museum.js` says how that happened: the old test was `at > 0`, and both walls of this
// hall sit at a positive x (the room is under the east lawn, twelve metres east of the pool), so both ranks were sent the
// same way and the west one was buried with its face exactly in the wall's own plane. Two faces in one plane is a quarrel
// a moving camera can settle differently every frame.
//
// They cannot be weighed one by one by name, because the hall folds its static geometry into merged meshes
// (`src/merge.js`) and the names go with the fold. So this asks the geometry directly, at the four bays the pilasters are
// laid at — which are read out of `src/museum.js` so this cannot drift from it — and at the distance a pilaster face
// stands: 30 to 40 cm off each long wall, between the dado and the ceiling. A rank buried in its wall leaves that strip
// empty at every bay, which is what the edict said.
const wallFace = await page.evaluate(() => {
	const scene = window.__villa.scene;
	const face = (name) => {
		const m = scene.meshes.find((x) => x.name === name);
		if (!m) return null;
		const b = m.getBoundingInfo().boundingBox;
		return name.endsWith("West") ? b.maximumWorld.x : b.minimumWorld.x;
	};
	const floor = scene.meshes.find((m) => m.name === "museumFloor");
	return {
		west: face("museumWallWest"),
		east: face("museumWallEast"),
		floorY: floor ? floor.getBoundingInfo().boundingBox.centerWorld.y : null,
	};
});
const rows = [];
const bad = [];
if (wallFace.west === null || wallFace.east === null || wallFace.floorY === null) {
	bad.push("the Museum's own walls or floor were not in the scene, so the pilasters could not be weighed");
}
// The four z's the pilasters are laid at, read out of `src/museum.js` rather than restated here: a check that names the
// bays can say which one is missing, and a list copied into this file would go stale the day the hall's rhythm moves.
const baySource = fs.readFileSync("src/museum.js", "utf8");
const wherePilasters = baySource.indexOf("museumPilaster");
const foundBay = wherePilasters < 0 ? null : baySource.slice(Math.max(0, wherePilasters - 500), wherePilasters).match(/for \(const z of \[([^\]]+)\]/);
if (!foundBay && !bad.length) bad.push("the pilaster bays could not be read out of src/museum.js — fix this check before believing it");
const BAYS = foundBay ? foundBay[1].split(",").map((n) => Number(n.trim())) : [];
if (!bad.length) {
	const tally = await page.evaluate(
		({ west, east, floorY, bays }) => {
			const scene = window.__villa.scene;
			const NEAR = 0.28; // the strip a pilaster face stands in: 30 to 40 cm off the wall
			const FAR = 0.4;
			const LOW = 1.3; // above the dado, which runs along the same wall
			const HIGH = 3.4; // below the ceiling and its pipes
			const out = [];
			for (const side of ["W", "E"]) {
				const face = side === "W" ? west : east;
				const lo = side === "W" ? face + NEAR : face - FAR;
				const hi = side === "W" ? face + FAR : face - NEAR;
				const per = [];
				for (const bay of bays) {
					let n = 0;
					let deepest = 0;
					for (const m of scene.meshes) {
						const verts = m.getVerticesData && m.getVerticesData("position");
						if (!verts || !verts.length) continue;
						const bb = m.getBoundingInfo().boundingBox;
						if (bb.maximumWorld.x < lo || bb.minimumWorld.x > hi) continue;
						// A box only carries vertices at its top and its bottom, so the height test belongs to the
						// mesh as a whole: a pilaster is a box, and its corners sit at the floor and at the
						// ceiling, not in the middle of its own face.
						const tall = bb.minimumWorld.y <= floorY + LOW && bb.maximumWorld.y >= floorY + HIGH;
						const mm = m.getWorldMatrix().m;
						for (let i = 0; i < verts.length; i += 3) {
							const x = verts[i];
							const y = verts[i + 1];
							const zz = verts[i + 2];
							const wx = mm[0] * x + mm[4] * y + mm[8] * zz + mm[12];
							const wy = mm[1] * x + mm[5] * y + mm[9] * zz + mm[13];
							const wz = mm[2] * x + mm[6] * y + mm[10] * zz + mm[14];
							if (wx < lo || wx > hi) continue;
							if (Math.abs(wz - bay) > 0.34) continue;
							if (!tall && (wy < floorY + LOW || wy > floorY + HIGH)) continue;
							n++;
							const o = side === "W" ? wx - face : face - wx;
							if (o > deepest) deepest = o;
						}
					}
					per.push({ bay, n, deepest });
				}
				out.push({ side, per });
			}
			return out;
		},
		{ west: wallFace.west, east: wallFace.east, floorY: wallFace.floorY, bays: BAYS }
	);
	for (const { side, per } of tally) {
		const label = side === "W" ? "west" : "east";
		rows.push(`${label} wall: ${per.map((p) => `z ${p.bay} ${String(p.n).padStart(3)} verts @${Math.round(p.deepest * 100)} cm`).join("   ")}`);
		for (const p of per) {
			if (p.n < 4) bad.push(`the ${label} pilaster at z ${p.bay} does not stand out of the wall (${p.n} vertices 30-40 cm off it) — flush with the wall is two faces in one plane, which is what makes a wall flicker`);
			else if (p.deepest < 0.28) bad.push(`the ${label} pilaster at z ${p.bay} reaches only ${Math.round(p.deepest * 100)} cm out of the wall, where the hall's pilasters are 34`);
		}
	}
}
for (const line of rows) say(`  ${line}`);
if (bad.length) faults.push(...bad);
say(`pilasters: ${bad.length ? "do not answer" : "every bay stands out of its wall, 34 cm into the hall"}`);

// 6. The light budget of every mesh in here. Babylon is asked the same question the renderer asks — is this
// lamp speaking to this mesh — with its own rule read out here, because the shipped build does not hand the
// answerer `canBeAffected` to the page: a lamp shut out of a mesh stays shut out even if it was also asked.
const lights = await page.evaluate(() => {
	const v = window.__villa;
	const speaks = (lamp, mesh) => {
		const out = lamp.excludedMeshes || [];
		const only = lamp.includedOnlyMeshes || [];
		if (out.indexOf(mesh) !== -1) return false;
		if (only.indexOf(mesh) !== -1) return true;
		if (out.length) return false;
		if (only.length) return false;
		return true;
	};
	let worst = 0;
	let worstName = "";
	let offenders = 0;
	let total = 0;
	// The ceiling is the Villa's own number, read off its own materials. It was six, it is twelve today, and a check
	// that remembered the old one would spend its next months faulting light that is doing good work.
	const worn = {};
	for (const m of v.scene.meshes) {
		if (!/^museum/.test(m.name) || !m.material) continue;
		const n = m.material.maxSimultaneousLights;
		worn[n] = (worn[n] || 0) + 1;
	}
	const budget = Number(Object.keys(worn).sort((a, c) => worn[c] - worn[a])[0]) || 12;
	for (const m of v.scene.meshes) {
		if (!/^museum/.test(m.name)) continue;
		total++;
		const n = v.scene.lights.filter((l) => l.enabled !== false && speaks(l, m)).length;
		if (n > worst) { worst = n; worstName = m.name; }
		if (n > budget) offenders++;
	}
	return { worst, worstName, offenders, total, budget };
});
say(`lights: worst mesh ${lights.worstName} takes ${lights.worst}, meshes over the ${lights.budget}-lamp ceiling its own material asks for: ${lights.offenders}, museum meshes: ${lights.total}`);
if (lights.offenders) faults.push(`${lights.offenders} museum meshes are lit by more than the ${lights.budget} lamps their material can wear`);

// 7. The torch, counted on the same mesh the same way. A visitor in a hall that is already full will reach for the
// torch anyway, and a lamp past what the mesh can wear is answered by Babylon switching one of them off: a museum
// that is exactly full before the torch is a museum that goes DARKER when it is lit. So the torch is switched on here
// and the hall is photographed both ways, and what a person gets is measured rather than hoped.
await page.keyboard.down("KeyF");
await page.waitForTimeout(1500);
const torch = await page.evaluate(() => {
	const v = window.__villa;
	const m = v.scene.getMeshByName("museumFloor");
	const speaks = (lamp, mesh) => {
		const out = lamp.excludedMeshes || [];
		const only = lamp.includedOnlyMeshes || [];
		if (out.indexOf(mesh) !== -1) return false;
		if (only.indexOf(mesh) !== -1) return true;
		if (out.length) return false;
		if (only.length) return false;
		return true;
	};
	const on = v.scene.lights.filter((l) => l.enabled !== false && speaks(l, m));
	return [on.length, on.map((l) => l.name).join(" ")];
});
await page.screenshot({ path: out.replace(/\.png$/, "-torch.png") });
await page.keyboard.up("KeyF");
say(`with the torch: the museum floor is served by ${torch[0]} lamps (${torch[1]})`);
if (torch[0] > lights.budget) {
	faults.push(`the torch makes ${torch[0]} lamps on the museum floor, which takes ${lights.budget}: the hall goes darker when a visitor lights it`);
}

// THE THREE RAVENS ON THE TABLE. This case exists for one fault and one fault only, and the fault is this: a mesh
// made with `box(scene, name, {...})` and no `parent` is not an error, it is simply left where it was made — at
// the world origin. On the bench the bird stands at the origin too, so a builder with orphaned parts looks
// perfectly built there, and the parts only show as missing once the bird is carried somewhere else. The stone
// raven lost its plinth that way and stood 25 cm above the table it was meant to stand on, with two of its
// twenty-five parts lying in the grass under the east lawn. Nothing in the source says so and no picture of the
// bench says so, so this weighs the birds where they are hung.
//
// It does NOT ask whether the ravens are good. Which one the master keeps is his call; this only says that each
// one is complete and standing on the table rather than hovering over it or coming apart.
const ravens = await page.evaluate(() => {
	const V = window.__villa;
	const rows = [];
	// The table's own top, asked of the PICKER and not of a mesh name. The first version of this looked for a mesh
	// called `museumRavenTableSlab` and reported "NOWHERE" when it was not there — which it never is, because
	// `mergeStatic` folds the static solids into `museumFolded` — and then SKIPPED the floating check, which is the
	// worst kind of pass: a check that measures nothing and says nothing is wrong. So this drops a ray from above a
	// point on the table that no bird is standing on, and takes the first surface it meets. If that finds nothing the
	// caller faults rather than looks away.
	const ray = new BABYLON.Ray(new BABYLON.Vector3(19.1, -4.6, 1.9), new BABYLON.Vector3(0, -1, 0), 4);
	const hit = V.scene.pickWithRay(ray, (m) => m.isPickable && m.isEnabled() && !/^museumRaven(caged|stone|feathers)/.test(m.name));
	const tableTop = hit && hit.hit ? +hit.pickedPoint.y.toFixed(3) : null;
	const candidates = [
		{ root: "museumRavencaged" },
		{ root: "museumRavenstone" },
		{ root: "museumRavenfeathers" },
	];
	for (const c of candidates) {
		const node = V.scene.getTransformNodeByName(c.root);
		if (!node) { rows.push({ root: c.root, missing: true }); continue; }
		const parts = node.getChildMeshes(false);
		let lowest = Infinity;
		for (const m of parts) lowest = Math.min(lowest, m.getBoundingInfo().boundingBox.minimumWorld.y);
		rows.push({ root: c.root, parts: parts.length, lowest: +lowest.toFixed(3), missing: false });
	}
	// Anything built by those two builders that belongs to no candidate at all. The GARDEN raven is left out on
	// purpose: it is made by the same `buildBird` and its parts are named the same, and counting it here would put
	// twenty-two false faults on every run.
	const loose = [];
	for (const m of V.scene.meshes) {
		if (!/^ravenStone|^ravenFeathered/.test(m.name)) continue;
		let p = m.parent;
		let owned = false;
		while (p) { if (/^museumRaven(stone|feathers)$/.test(p.name)) { owned = true; break; } p = p.parent; }
		if (!owned) loose.push(m.name);
	}
	return { tableTop: tableTop === null ? null : +tableTop.toFixed(3), rows, loose };
});
// How many parts each bird must have. This is the other half of the plinth fault: two of the stone raven's
// twenty-five parts were left behind, and a count is how that shows up even when the remaining parts are all in
// the right place. The floors are set a few below what each bird has, so a rebuild that adds feathers does not
// fault and a builder that loses pieces does.
const PART_FLOOR = { museumRavencaged: 20, museumRavenstone: 24, museumRavenfeathers: 110 };
say(`table top is at ${ravens.tableTop === null ? "NOWHERE — the picker found no table under the birds" : `y ${ravens.tableTop}`}`);
for (const r of ravens.rows) {
	if (r.missing) { faults.push(`${r.root} is not in the hall`); continue; }
	if (r.parts < PART_FLOOR[r.root]) {
		faults.push(`${r.root} has only ${r.parts} parts where it should have at least ${PART_FLOOR[r.root]} — pieces of it have been left behind`);
	}
	say(`  ${r.root.padEnd(20)} ${String(r.parts).padStart(3)} parts (floor ${PART_FLOOR[r.root]})   lowest y ${r.lowest}`);
}
if (ravens.tableTop === null) {
	// A gap said out loud, not a check that quietly does nothing.
	faults.push("the table under the three ravens could not be found, so whether they stand on it has NOT been checked — that is a gap, not a pass");
} else {
	for (const r of ravens.rows) {
		if (r.missing) continue;
		const gap = +(r.lowest - ravens.tableTop).toFixed(3);
		if (gap > 0.03) faults.push(`${r.root} is floating ${Math.round(gap * 100)} cm above the table it stands on`);
		else if (gap < -0.05) faults.push(`${r.root} is sunk ${Math.round(-gap * 100)} cm into the table`);
	}
}
if (ravens.loose.length) {
	faults.push(`${ravens.loose.length} part(s) of a raven belong to no bird and are lying where they were made: ${ravens.loose.slice(0, 6).join(", ")}`);
}

await page.screenshot({ path: out });
await browser.close();

say(faults.length ? `FAULTS:\n  ${faults.join("\n  ")}` : "the Museum holds: floor, cases, key, lamps and writing all answer");
if (faults.length) process.exitCode = 1;
