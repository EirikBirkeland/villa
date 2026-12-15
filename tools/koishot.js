// tools/koishot.js — a picture of one of the pond koi, from wherever it happens to be lying.
//
// The fish wander the basin of their own accord, so a standing camera catches one by luck and catches the
// bank more often than the fish. This one asks the running scene where a chosen fish is and which way it
// points, stands off it at a stated distance and round one side, and draws. It prints the fish's own
// measurements and how much of the frame it fills, because "plausible at three metres" is a claim about
// pixel size as much as about shape, and a fish that paints forty pixels cannot be judged at all.
//
//   node tools/koishot.js pictures/koi-3m.png                          -> fish 1, three metres, from the bank side
//   node tools/koishot.js pictures/koi-side.png --fish 2 --off 1.2 --round 1.5 --up 0.25
//   node tools/koishot.js pictures/koi-bank.png --bank                 -> the standing bank view, fish where they are
//
// `--off` is the distance in metres, `--round` the bearing off the fish's own line in radians (0 straight
// down its nose, 1.5 off the flank, 3.14 from behind) and `--up` how far above it the eye stands, so a low
// eye is a child at the rim and a high one is a visitor of six foot. `--fish` counts from 1.

import { chromium } from "playwright-core";
import fs from "node:fs";
import { PNG } from "pngjs";

const a = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf("--" + n); return i < 0 ? d : a[i + 1]; };
const out = a[0] && !a[0].startsWith("--") ? a[0] : "pictures/tmp-koi.png";
const which = Number(opt("fish", 1));
const off = Number(opt("off", 3));
const round = Number(opt("round", 1.35));
const up = Number(opt("up", 0.9));
const width = Number(opt("width", 1280));
const height = Number(opt("height", 720));
const wait = Number(opt("wait", 16000));
const fov = opt("fov", "0.85");
// The fish is frozen where it starts (`still=1`), which is no good for judging a fin that only shows when it
// is swung over. `--phase` is the animal's own swim angle in radians, set after the build and applied directly.
// With the fish still, the tail goes wherever that phase puts it and stays there to be photographed.
const phase = opt("phase", "");
// `--live` lets the fish swim. `still=1` freezes every creature in the garden, which is the right thing for a
// picture of a SHAPE and the wrong thing for a picture of a SWIM: a tail fin that only shows when it is
// swung over, a body that bends from end to end and fins that row are not fairly judged standing still. In
// live mode the animal is left running and the eye is re-aimed at it every frame, so it holds its place in
// the frame while it goes about its business. `--shots N` then takes N frames about a third of a second
// apart, which at the pace software WebGL manages is roughly one beat of the tail.
const live = a.includes("--live");
const shots = Number(opt("shots", live ? 6 : 1));
const more = opt("more", "");
const bank = a.includes("--bank");
const base = opt("url", "http://localhost:8090/villa/index.html");

const url = `${base}${base.includes("?") ? "&" : "?"}${live ? "" : "still=1&"}float=1${bank ? "&view=-14.4,1.62,20.9,-2.11,0.02" : ""}&fov=${fov}${more ? "&" + more : ""}`;

const browser = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--hide-scrollbars"],
});
const page = await browser.newPage({ viewport: { width, height } });
page.on("pageerror", (e) => console.log("PAGEERROR", String(e).split("\n")[0]));
await page.goto(url, { waitUntil: "load", timeout: 120000 });
await page.waitForTimeout(wait);

const report = await page.evaluate(({ which, off, round, up, bank, phase, live }) => {
	const v = window.__villa;
	if (!v || !v.koi) return { error: "no koi in the scene (is the pond built?)" };
	const list = v.koi.koi;
	const k = list[Math.min(list.length, Math.max(1, which)) - 1];
	if (!k) return { error: `the basin has ${list.length} fish in it, not ${which}` };
	k.root.computeWorldMatrix(true);
	if (phase !== "") {
		k.phase = Number(phase);
		k.pose(k);
	}
	k.root.computeWorldMatrix(true);
	const V3 = BABYLON.Vector3;
	// Stand off the fish at the asked distance and bearing. Done as a function because in live mode it has to
	// be done again every frame: the animal swims, turns and rolls, and an eye pinned in one place loses it
	// inside a second.
	const place = () => {
		k.root.computeWorldMatrix(true);
		const mid = k.root.getAbsolutePosition();
		const fwd = V3.TransformNormal(new V3(0, 0, 1), k.root.getWorldMatrix());
		const mark = mid.add(new V3(0, k.deep * 0.25, 0));
		const yaw = Math.atan2(fwd.x, fwd.z) + round;
		const eye = mark.subtract(new V3(Math.sin(yaw) * off, 0, Math.cos(yaw) * off)).add(new V3(0, up, 0));
		// Never below the surface: an eye under water is a drowned photographer.
		eye.y = Math.max(eye.y, v.pond.plan.waterY + 0.05);
		v.camera.position.copyFrom(eye);
		const dir = mark.subtract(eye);
		v.camera.rotation.set(Math.atan2(-dir.y, Math.hypot(dir.x, dir.z)), Math.atan2(dir.x, dir.z), 0);
		// The projection below needs a camera whose matrices are up to date, and the render loop has not run
		// since the eye was moved. Without this the marks land off the picture and mean nothing.
		v.camera.update();
	};
	if (!bank) place();
	if (live && !bank) {
		const aim = () => {
			place();
			window.__koiFollow = requestAnimationFrame(aim);
		};
		window.__koiFollow = requestAnimationFrame(aim);
	}
	// Skin and fins deform in place. The box used by the renderer includes
	// room for a full tail stroke, so measure the vertices of this pose.
	const world = k.root.getWorldMatrix();
	const bounds = (mesh, side = 0) => {
		const vertices = mesh.getVerticesData("position");
		let lo = new V3(Infinity, Infinity, Infinity);
		let hi = lo.negate();
		for (let i = 0; i < vertices.length; i += 3) {
			if (side && vertices[i] * side < 0) continue;
			const v = V3.FromArray(vertices, i);
			lo.minimizeInPlace(v);
			hi.maximizeInPlace(v);
		}
		return new BABYLON.BoundingInfo(lo, hi, world).boundingBox;
	};
	const body = bounds(k.body);
	const lo = body.minimumWorld, hi = body.maximumWorld;
	const tail = bounds(k.parts.TailFin).minimum.z;
	let tris = 0;
	const parts = k.root.getChildMeshes().map(m => {
		tris += m.getTotalIndices() / 3;
		const b = bounds(m);
		return {
			name: m.name.slice(k.root.name.length),
			mat: m.material.name,
			where: b.centerWorld.asArray().map(n => n.toFixed(2)),
			at: ((b.center.z - tail) / k.long).toFixed(2),
			house: b.extendSize.asArray().map(n => n.toFixed(3)),
		};
	});
	const marks = [];
	function mark(name, side = 0) {
		const centre = bounds(k.parts[name], side).centerWorld;
		const p = V3.Project(centre, BABYLON.Matrix.Identity(),
			v.camera.getViewMatrix().multiply(v.camera.getProjectionMatrix()),
			v.camera.viewport.toGlobal(v.engine.getRenderWidth(), v.engine.getRenderHeight()));
		marks.push({ name: name + (side ? String(side) : ""), x: Math.round(p.x), y: Math.round(p.y) });
	}
	for (const name of ["Lips", "Dorsal", "TailFin"]) mark(name);
	for (const side of [-1, 1]) mark("pupil", side);
	return {
		long: k.long, wide: k.wide, deep: k.deep, parts, tris, marks,
		bodyLo: [lo.x, lo.y, lo.z].map((n) => n.toFixed(2)),
		bodyHi: [hi.x, hi.y, hi.z].map((n) => n.toFixed(2)),
		where: k.root.getAbsolutePosition().asArray().map((n) => n.toFixed(2)),
		yaw: k.yaw, depth: k.depth, state: k.state,
	};
}, { which, off, round, up, bank, phase, live });

await page.waitForTimeout(1500);
const frame = (i) => (i === 0 ? out : out.replace(/\.png$/, `-f${i + 1}.png`));
for (let i = 0; i < shots; i++) {
	if (i) await page.waitForTimeout(340);
	await page.screenshot({ path: frame(i) });
}
if (shots > 1) console.log(`  ${shots} frames of the swim: ${out}, then ${[...Array(shots - 1).keys()].map((i) => frame(i + 1).split("/").pop()).join(", ")}`);
await browser.close();
if (!fs.existsSync(out)) {
	console.log(`${out} was not written`);
	process.exit(1);
}
// How much of the frame the fish actually paints: every pixel that is not the colour of water, stones or
// grass within a box round where the fish was put. A rough count, and meant as an order of size only.
const png = PNG.sync.read(fs.readFileSync(out));
const at = (x, y) => { const i = (png.width * y + x) << 2; return [png.data[i], png.data[i + 1], png.data[i + 2]]; };
let warm = 0;
for (let y = 0; y < png.height; y++) {
	for (let x = 0; x < png.width; x++) {
		const [r, g, b] = at(x, y);
		if (r > g + 18 && g >= b - 10 && r > 90) warm++;
	}
}
console.log(`${out} <- ${url} [fish ${which}, ${bank ? "the standing bank view" : `${off} m off, ${round} rad round, ${up} m above`}]`);
if (report.error) { console.log("  " + report.error); process.exit(0); }
console.log(`  ${report.long} m long, ${Math.round(report.tris)} triangles, body from ${report.bodyLo.join(",")} to ${report.bodyHi.join(",")}`);
for (const p of report.parts || []) {
	console.log(`  ${p.name.padEnd(11)} ${p.mat.padEnd(9)} t=${String(p.at).padEnd(5)} at ${p.where.join(",")} half ${p.house.join(",")}`);
}
for (const m of report.marks || []) {
	console.log(`  ${m.name} on the picture at ${m.x},${m.y}`);
}
// The pixels at each mark, because a bright dot on a head may be an eye or may be the sky.
if (report.marks && report.marks.length) {
	const png = PNG.sync.read(fs.readFileSync(out));
	for (const m of report.marks) {
		const rows = [];
		for (let dy = -6; dy <= 6; dy += 4) {
			const row = [];
			for (let dx = -6; dx <= 6; dx += 4) {
				const i = (png.width * (m.y + dy) + (m.x + dx)) << 2;
				row.push(`${png.data[i]},${png.data[i + 1]},${png.data[i + 2]}`);
			}
			rows.push(row.join(" | "));
		}
		console.log(`  ${m.name} pixels:\n    ${rows.join("\n    ")}`);
	}
}
console.log(`  ${warm} warm pixels in the frame (${(100 * warm / (png.width * png.height)).toFixed(2)}% of it)`);
