// Run against a local villa server. No game loop or sound needed.
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME });
try {
	const page = await browser.newPage();
	await page.route("**/src/sala.js", (route) => route.fulfill({ path: "src/sala.js", contentType: "application/javascript" }));
	await page.goto(new URL("src/preview.txt", process.argv[2]).href);
	await page.addScriptTag({ url: "../vendor/babylon/babylon.js" });
	const counts = await page.evaluate(async () => {
		const { salaFurniture } = await import("./sala.js");
		const scene = new BABYLON.Scene(new BABYLON.NullEngine());
		const parts = salaFurniture(scene, { x: 0, z: 0, floorY: 0 });
		const points = [],
			triangles = [];
		for (const mesh of parts) {
			const offset = points.length / 9;
			const p = mesh.getVerticesData("position"),
				n = mesh.getVerticesData("normal");
			const colour = mesh.material.albedoColor;
			for (let i = 0; i < p.length; i += 3)
				points.push(
					p[i] + mesh.position.x,
					p[i + 1] + mesh.position.y,
					p[i + 2] + mesh.position.z,
					n[i],
					n[i + 1],
					n[i + 2],
					colour.r,
					colour.g,
					colour.b,
				);
			for (const index of mesh.getIndices()) triangles.push(index + offset);
		}
		const data = new Uint32Array(2 + points.length + triangles.length);
		data.set([points.length / 9, triangles.length / 3]);
		new Float32Array(data.buffer, 8).set(points);
		data.set(triangles, 2 + points.length);
		window.bytes = new Uint8Array(data.buffer);
		return [data[0], data[1], data.byteLength];
	});
	console.log(counts);
	const chunks = [];
	for (let start = 0; start < counts[2]; start += 49152) {
		const encoded = await page.evaluate(
			(start) => btoa(String.fromCharCode(...window.bytes.subarray(start, start + 49152))),
			start,
		);
		chunks.push(Buffer.from(encoded, "base64"));
	}
	writeFileSync(process.argv[3], Buffer.concat(chunks));
} finally {
	await browser.close();
}
