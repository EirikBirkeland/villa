// inframe — is the thing you changed even in the picture?
//
// Two runs of wasted work stand behind this file. The festoon wires were pronounced dead twice by an
// instrument that could not see the deck (session one hundred and fifth), and eight garden lamp posts have
// been measured as a null change at six different strengths while standing in the corner of a frame nobody
// looked at. A lamp that is off the edge of the picture changes no pixel, and no mean over a frame can tell
// that apart from a lamp that does nothing.
//
// So before any lamp is weighed, ask where it falls:
//
//   node tools/inframe.js [view] [hour] [part of a mesh name]
//
// `view` is a name out of tools/cameras.txt or a raw x,y,z,yaw,pitch. Every mesh whose name holds the part
// given is projected into the frame and reported with its pixel, its distance, and whether the picker at that
// pixel names the mesh itself or something in front of it — a bulb behind a pillar is as good as off the edge.
// The camera used is the one the picture will be taken with, read out of the live page, so nothing here is
// computed by hand from yaw and pitch.

import { chromium } from "playwright-core";
import { requireHeadroom } from "./headroom.js";

requireHeadroom();

const VIEW = process.argv[2] || "home";
const HOUR = process.argv[3] || "21.5";
const MATCH = process.argv[4] || "lampBulb";

const CAMS = new Map();
{
	const fs = await import("node:fs");
	for (const line of fs.readFileSync(new URL("./cameras.txt", import.meta.url), "utf8").split("\n")) {
		if (!line.trim() || line.trim().startsWith("#")) continue;
		const [name, cam, fov, extra] = line.trim().split(/\s+/);
		CAMS.set(name, { cam, fov, extra });
	}
}

let view = VIEW, fov = "-", extra = "";
if (CAMS.has(VIEW)) {
	const c = CAMS.get(VIEW);
	view = c.cam;
	fov = c.fov;
	extra = c.extra || "";
}

const url = `http://localhost:8090/villa/index.html?view=${view}&hour=${HOUR}&daylen=0&still=1${fov !== "-" ? `&fov=${fov}` : ""}${extra ? `&${extra}` : ""}`;

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(url, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 120000 });
await page.waitForTimeout(7000);

const rows = await page.evaluate((match) => {
	const V = window.__villa, S = V.scene, cam = V.camera, eng = S.getEngine();
	const cv = eng.getRenderingCanvas();
	const w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
	// The projection lands in render-buffer pixels; picking takes CSS pixels. On a hi-dpi or
	// hardware-scaled canvas those are not the same number, and a pick a centimetre off the bulb names
	// the grass beside it.
	const rw = eng.getRenderWidth(), rh = eng.getRenderHeight();
	const vp = cam.viewport.toGlobal(rw, rh);
	const out = [];
	for (const m of S.meshes) {
		if (!m.name.includes(match)) continue;
		const p = m.getAbsolutePosition();
		const at = `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`;
		const s = BABYLON.Vector3.Project(p, BABYLON.Matrix.Identity(), cam.getTransformationMatrix(), vp);
		if (s.z <= 0 || s.z >= 1) { out.push({ name: m.name, at, where: "behind the camera" }); continue; }
		const x = Math.round((s.x * w) / rw), y = Math.round((s.y * h) / rh);
		const dist = BABYLON.Vector3.Distance(p, cam.globalPosition).toFixed(1);
		let where = "off the edge";
		if (x >= 0 && x < w && y >= 0 && y < h) {
			// Straight line from the eye to the bulb, and whatever the scene puts in front of it.
			const dir = p.subtract(cam.globalPosition);
			const len = dir.length();
			const ray = new BABYLON.Ray(cam.globalPosition.clone(), dir.normalize(), Math.max(0.1, len - 0.14));
			const hit = S.pickWithRay(ray);
			where = hit && hit.hit ? (hit.pickedMesh === m ? "seen" : `hidden by ${hit.pickedMesh.name}`) : "seen";
		}
		out.push({ name: m.name, at, px: `${x},${y}`, dist, where });
	}
	return { w, h, rows: out };
}, MATCH);

console.log(`view ${VIEW} (${view}) at hour ${HOUR}, frame ${rows.w}x${rows.h}, meshes holding "${MATCH}":\n`);
for (const r of rows.rows) {
	console.log(`  ${r.name.padEnd(22)} at ${r.at.padEnd(16)} ${r.px ? `pixel ${r.px.padEnd(9)} ${r.dist} m  ` : "".padEnd(24)}${r.where}`);
}
const seen = rows.rows.filter((r) => r.where === "seen").length;
console.log(`\nin the picture and not behind anything: ${seen} of ${rows.rows.length}`);
await browser.close();
