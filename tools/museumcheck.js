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
//   THE LIGHTS    no mesh in here may be lit by more than six lamps — the ceiling a material will carry.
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
const out = process.argv[2] || "pictures/museumcheck.png";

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

// 5. The light budget of every mesh in here. Babylon is asked the same question the renderer asks — is this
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
	for (const m of v.scene.meshes) {
		if (!/^museum/.test(m.name)) continue;
		total++;
		const n = v.scene.lights.filter((l) => l.enabled !== false && speaks(l, m)).length;
		if (n > worst) { worst = n; worstName = m.name; }
		if (n > 6) offenders++;
	}
	return { worst, worstName, offenders, total };
});
say(`lights: worst mesh ${lights.worstName} takes ${lights.worst}, meshes over the six-light ceiling: ${lights.offenders}, museum meshes: ${lights.total}`);
if (lights.offenders) faults.push(`${lights.offenders} museum meshes are lit by more than six lamps`);

// 5. The torch, counted on the same mesh the same way. A visitor in a hall lit by six lamps will reach for the
// torch, and a seventh lamp on a mesh that may take only six is answered by Babylon switching one of them off:
// a museum that is exactly full before the torch is a museum that goes DARKER when it is lit. So the torch is
// switched on here and the hall is photographed both ways, and what a person gets is measured rather than hoped.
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
if (torch[0] > 6) {
	faults.push(`the torch makes ${torch[0]} lamps on the museum floor, which takes six: the hall goes darker when a visitor lights it`);
}

await page.screenshot({ path: out });
await browser.close();

say(faults.length ? `FAULTS:\n  ${faults.join("\n  ")}` : "the Museum holds: floor, cases, key and lamps all answer");
if (faults.length) process.exitCode = 1;
