// stretch — is any large face in the Villa wearing too few pixels to be looked at?
//
//   node tools/stretch.js [least triangle area in square metres] [how far down to print] [more address bar]
//
// Say `down` in the third place and the tool rides the lift into the room under the lawn first, because the hall is
// not built until somebody asks for it and a mesh that is not there yet cannot be weighed.
//
// Anisotropic filtering makes a texture readable at a steep angle; it does nothing for a texture that simply has too
// few pixels in it. A four-metre wall wearing a 128-pixel pattern has 32 pixels to the metre however good the machine
// is, and up close that is a smear rather than plaster. The edict asks for fidelity across the board on a card that
// could render this at a resolution the eye cannot exhaust, so a cheap blur is worth finding where it hides.
//
// THE MEASUREMENT IS PER TRIANGLE, AND IT HAD TO BE. The first version asked each mesh's bounding box, and it was
// useless in this Villa for one reason: the garden folds itself into merged meshes (`src/merge.js`), so the box around
// "all the far palm fronds" is the size of the garden and reported 2 pixels to the metre on a frond half a metre
// across. So each triangle is asked directly: its own area in the world, its own area in the texture's coordinates,
// and from those two `size * sqrt(uvArea / area)` pixels to the metre. The worst triangle in a mesh is the one that
// gets reported, because that is the piece a visitor can walk up to and see.
//
// Triangles under half a hand across are skipped: a screw head wearing few pixels is nobody's complaint, and counting
// them would bury the wall that is one.
//
// THIS IS A HUNT AID, NOT A VERDICT, and the reason is worth knowing before trusting a low line. Pixels to the metre
// only mean anything next to the distance a visitor can get. The thinnest things in the Villa are scenery read from
// far off, and each was checked against the screen resolution at the distance it is actually seen from: the pale ridge
// wears 4 px per metre and stands some hundreds of metres out, the far wood wears 30 px per metre on a ring
// sixty-eight metres away where a standing frame resolves about 34 px per metre anyway and it was painted at crowns
// six to twelve metres wide on purpose (`src/world.js`), and the near jungle belt wears 54 px per metre but stood 4 m
// off a card it carries as much edge in the middle of the frame as a bush does (mean brightness step 29.2 against the
// bush's 28.7, a hedge 48.4). Everything a visitor can walk up to — lawn, beams, roof, the museum's walls and dados —
// weighs 140 px per metre or more. What is thin and what is a fault are two questions; this file answers the first.
import { chromium } from "playwright-core";

const MIN_TRI = Number(process.argv[2] || 0.05);
const SHOW = Number(process.argv[3] || 14);

const b = await chromium.launch({
	executablePath: "/usr/bin/chromium",
	args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-gpu-sandbox"],
});
const p = await b.newPage({ viewport: { width: 700, height: 440 } });
p.on("pageerror", (e) => console.log("PAGEERROR:", e.message));
await p.goto(`http://localhost:8090/villa/index.html?hour=13${process.argv[4] ? `&${process.argv[4]}` : ""}`, { waitUntil: "load", timeout: 180000 });
await p.waitForFunction(() => !!window.__villa, null, { timeout: 90000 });
// The room under the lawn is not built until somebody asks for the lift, and `tools/stretch.js ... down` asks.
await p.waitForTimeout(9000);
if (/down/.test(process.argv[4] || "")) {
	await p.keyboard.press("KeyB");
	await p.waitForTimeout(18000);
}

const rows = await p.evaluate(
	(minTri) => {
		const scene = window.__villa.scene;
		const out = [];
		let tris = 0;
		for (const m of scene.meshes) {
			if (m.isAnInstance) continue;
			// Everything folded under the lawn is weighed whether or not it is showing: a visitor who presses `B`
			// stands in front of it, and from up here the whole room is switched off.
			const underLawn = m.getBoundingInfo().boundingBox.centerWorld.y < -1;
			if (!underLawn && (!m.isEnabled() || !m.isVisible)) continue;
			const mat = m.material;
			if (!mat) continue;
				// The colour slot, in the order this Babylon answers it. `albedoTexture` first: in this build a PBR material
		// keeps its pattern there, and `diffuseTexture` answers nothing at all — a check that asked only the old name
		// weighed 33 combinations out of hundreds and called the rest untextured.
		const tex = mat.albedoTexture || mat.diffuseTexture || mat.ambientTexture || mat.emissiveTexture;
			if (!tex || !tex.getSize) continue;
			const size = tex.getSize().width;
			if (!size) continue;
			const pos = m.getVerticesData("position");
			const uv = m.getVerticesData("uv");
			const idx = m.getIndices();
			if (!pos || !uv || !idx || !idx.length) continue;
			const mm = m.computeWorldMatrix(true) ? m.getWorldMatrix().m : m.getWorldMatrix().m;
			const W = [0, 0, 0];
			const put = (i, slot) => {
				const x = pos[i];
				const y = pos[i + 1];
				const z = pos[i + 2];
				W[slot] = mm[0] * x + mm[4] * y + mm[8] * z + mm[12];
				W[slot + 1] = mm[1] * x + mm[5] * y + mm[9] * z + mm[13];
				W[slot + 2] = mm[2] * x + mm[6] * y + mm[10] * z + mm[14];
			};
			let worst = 0; // m^2 of world per unit of uv^2: the most stretched triangle in this mesh
			let worstArea = 0;
			for (let t = 0; t < idx.length; t += 3) {
				const a = idx[t] * 3;
				const c = idx[t + 1] * 3;
				const d = idx[t + 2] * 3;
				put(a, 0);
				put(c, 3);
				put(d, 6);
				const e1 = [W[3] - W[0], W[4] - W[1], W[5] - W[2]];
				const e2 = [W[6] - W[0], W[7] - W[1], W[8] - W[2]];
				const cx = e1[1] * e2[2] - e1[2] * e2[1];
				const cy = e1[2] * e2[0] - e1[0] * e2[2];
				const cz = e1[0] * e2[1] - e1[1] * e2[0];
				const area = 0.5 * Math.hypot(cx, cy, cz);
				if (!(area >= minTri)) continue;
				tris++;
				const ua = uv[idx[t] * 2];
				const va = uv[idx[t] * 2 + 1];
				const ub = uv[idx[t + 1] * 2];
				const vb = uv[idx[t + 1] * 2 + 1];
				const uc = uv[idx[t + 2] * 2];
				const vc = uv[idx[t + 2] * 2 + 1];
				const uvArea = 0.5 * Math.abs((ub - ua) * (vc - va) - (uc - ua) * (vb - va));
				if (!(uvArea > 1e-9)) continue;
				const ratio = area / uvArea;
				if (ratio > worst) {
					worst = ratio;
					worstArea = area;
				}
			}
			if (!worst) continue;
			// The tiling the texture itself asks for belongs in the arithmetic: a 512 pattern laid at `scale: 5` puts
		// five repeats across the same ground, and leaving that out read the villa's roof at a third of the pixels
		// it really wears.
		const us = tex.uScale || 1;
		const vs = tex.vScale || 1;
		out.push({ mesh: m.name, mat: mat.name, tex: tex.name, size, scale: us, density: (size * Math.sqrt(us * vs)) / Math.sqrt(worst), worstArea });
		}
		out.sort((a, c) => a.density - c.density);
		return { rows: out.slice(0, 400), tris, kinds: out.length };
	},
	MIN_TRI
);

console.log(`${rows.tris.toLocaleString()} triangles of half a hand or more were weighed, over ${rows.kinds} mesh-and-texture combinations`);
for (const r of rows.rows.slice(0, SHOW)) {
	console.log(
		`  ${r.density.toFixed(0).padStart(5)} px per m   ${r.mesh.slice(0, 26).padEnd(27)} ${r.mat.slice(0, 13).padEnd(14)} ${String(r.size).padStart(4)}px, worst triangle ${r.worstArea.toFixed(2)} m^2  (${r.tex})`
	);
}
const worst = rows.rows.length ? rows.rows[0] : null;
if (worst) console.log(`worst of them all: ${worst.density.toFixed(0)} px per metre on ${worst.mesh}`);
await b.close();
