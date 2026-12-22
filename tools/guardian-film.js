// Run from the Villa folder with npm start running. Example:
//   CHROME=/path/to/chromium node tools/guardian-film.js naga-a tiger-b
// VILLA_URL selects another server. VILLA_FILM_DIR selects a fresh output
// folder. Pass --proof to inspect the shots in .work before encoding.
// Requires GPU WebGL, FFmpeg with h264_nvenc and a local Chromium browser.
// We drive the actual scene at fixed time steps, capturing its WebGL buffer.
// The only overlay is the game's introduction, rendered with its own CSS.
import { chromium } from "playwright-core";
import utils from "playwright-core/lib/utilsBundle";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { GPU_FLAGS } from "./browser.js";
import { titleTime } from "../src/guardian-introduction.js";
import { duration, variants, original } from "../src/guardian-library.js";

const fps = 60,
	width = 1920,
	height = 1080;
const frames = Math.round(duration * fps);
const out = process.env.VILLA_FILM_DIR || "pictures/guardian-films";
const work = out + "/.work";
const proof = process.argv.includes("--proof");
const ids = process.argv.slice(2).filter((arg) => arg !== "--proof");
if (!ids.length || !ids.every((id) => id === original || variants.includes(id))) {
	throw Error("Supply one or more guardian IDs");
}
const music = (id) => "sounds/" + (id === original ? "root-well" : "guardians/" + id) + ".mp3";
const number = (i) => String(i + 1).padStart(2, "0");
const output = (i) => out + "/Guardian-" + number(i) + ".mp4";
const combined = out + "/Pool-guardians.mp4";
if (!proof) {
	const targets = ids.map((_, i) => output(i));
	if (ids.length > 1) targets.push(combined);
	const existing = targets.find((file) => existsSync(file));
	if (existing) throw Error("Already exists: " + existing + ". Set VILLA_FILM_DIR to a fresh folder.");
}
mkdirSync(work, { recursive: true });

async function prepare({ id, fps, duration }) {
	const { engine, scene, camera, guardian } = window.__villa;
	const render = engine.activeRenderLoops[0];
	engine.stopRenderLoop();
	const B = window.BABYLON;
	const { info } = await (await import("./src/guardian-library.js")).guardianModule(id);
	const dt = 1 / fps;
	engine.getDeltaTime = () => dt * 1000;
	scene.useConstantAnimationDeltaTime = true;
	const beat = 60 / info.bpm;
	const bar = 4 * beat;
	const tiger = id === "tiger-b";
	const hand = tiger ? -1 : 1;
	const lerp = (a, b, x) => a + (b - a) * x;
	const ease = (x) => x * x * (3 - 2 * x);
	const travel = (x) => 0.62 * x + 0.38 * ease(x);
	const ramp = (x, a, b) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))));
	const V = (x, y, z) => new B.Vector3(x, y, z);
	const pose = (eye, target, fov) => {
		camera.position.copyFrom(eye);
		camera.rotation.set(
			-Math.atan2(target.y - eye.y, Math.hypot(target.x - eye.x, target.z - eye.z)),
			Math.atan2(target.x - eye.x, target.z - eye.z),
			0,
		);
		camera.fov = fov;
	};
	const orbit = (angle, radius, y, aim, fov, z = 4.55) =>
		pose(V(Math.sin(angle) * radius * hand, y, z + Math.cos(angle) * radius), V(0, aim, z), fov);
	if (!(await guardian.play(id, id, 6, true))) throw Error(guardian.problem);
	const head =
		id === "naga-a" ? scene.getTransformNodeByName("Crowned head") : tiger ? scene.getTransformNodeByName("Skull") : null;
	function compose(t) {
		const b = t / bar;
		if (b < 8) {
			// The roof and its reflection give the opening frame its symmetry.
			const x = travel(b / 8);
			orbit(
				lerp(0.33, -0.24, x),
				lerp(11.83, 10.46, x),
				lerp(2.85, 1.46, x),
				1.05 + 1.09 * ramp(t, 2.1, 5.8) + 0.79 * ramp(t, 9, 11.8),
				0.87,
			);
		} else if (b < 12) {
			const x = travel((b - 8) / 4);
			orbit(lerp(-0.79, -0.26, x), lerp(7.95, 6.9, x), lerp(3.46, 4.54, x), lerp(3.16, 3.97, x), 0.695, 5.14);
		} else if (b < 16) {
			const x = travel((b - 12) / 4);
			orbit(lerp(0.55, 0.09, x), lerp(8.3, 9.4, x), lerp(1.59, 0.79, x), lerp(2.61, 3.26, x), 0.8);
		} else if (b < 20) {
			const x = travel((b - 16) / 4);
			orbit(lerp(-0.81, -0.16, x), lerp(7.2, 9.42, x), lerp(8.5, 5.92, x), lerp(2.2, 2.95, x), 0.87);
		} else if (b < 24 && head) {
			// Track the facets in local coordinates as the neck turns.
			const x = travel((b - 20) / 4);
			const matrix = head.computeWorldMatrix(true);
			const world = (a, y, z) => B.Vector3.TransformCoordinates(V(a, y, z), matrix);
			if (tiger)
				pose(world(-2.12 + 1.86 * x, 0.54 - 0.39 * x, 2.93 + 2.48 * x), world(-0.61 + 0.57 * x, 0.18 - 0.18 * x, 1.15), 0.61);
			else pose(world(1.89 - 1.63 * x, 0.49 - 0.39 * x, 1.75 + 1.62 * x), world(0.39 - 0.37 * x, 0.15 - 0.13 * x, 0.53), 0.62);
		} else {
			const first = head ? 24 : 20;
			const x = travel((b - first) / (duration / bar - first));
			const retreat = ramp(t, 42.2, 47);
			orbit(lerp(0.42, -0.18, x), lerp(9.22, 11.84, x), 1.72 + 1.83 * x, lerp(3.05, 2.88, x) - 1.81 * retreat, 0.855);
		}
	}
	const update = guardian.step.bind(guardian);
	guardian.step = (delta) => {
		update(delta);
		compose(guardian.time);
	};
	const draw = () => {
		engine.beginFrame();
		render();
		engine.endFrame();
	};
	// Warm the new shaders before advancing the clock.
	draw();
	await scene.whenReadyAsync();
	draw();
	await guardian.play(id, id, 6);
	draw();
	const canvas = engine.getRenderingCanvas();
	const gl = engine._gl;
	window.film = {
		async sample(t) {
			await guardian.play(id, id, t, true);
			draw();
			await scene.whenReadyAsync();
			draw();
			return canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
		},
		async stream({ url, frames }) {
			const socket = new WebSocket(url);
			await new Promise((resolve, reject) => {
				socket.onopen = resolve;
				socket.onerror = () => reject(Error("Encoder connection failed"));
			});
			let pending = 0,
				fail = false,
				signal;
			socket.onmessage = () => {
				pending--;
				signal?.();
			};
			socket.onclose = () => {
				fail = true;
				signal?.();
			};
			async function drain(limit) {
				while (pending > limit && !fail)
					await new Promise((resolve) => {
						signal = resolve;
					});
				if (fail) throw Error("Lost encoder");
			}
			const w = gl.drawingBufferWidth,
				h = gl.drawingBufferHeight;
			const pixels = new Uint8Array(w * h * 4);
			guardian.stop();
			await guardian.play(id, id, -dt);
			for (let i = 0; i < frames; i++) {
				if (pending >= 4) await drain(3);
				if (i === frames - 1 && Math.abs(guardian.time - (frames - 2) * dt) > 0.002) throw Error("Clock drift");
				draw();
				gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
				if (gl.isContextLost()) throw Error("Lost WebGL context");
				socket.send(pixels);
				pending++;
			}
			await drain(0);
			socket.close();
		},
	};
	return [engine.getGlInfo().renderer, gl.drawingBufferWidth, gl.drawingBufferHeight];
}

async function take(browser, id, i) {
	const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	page.on("console", (m) => {
		if (m.type() === "error") errors.push(m.text().slice(0, 200));
	});
	page.on("response", (r) => {
		if (r.status() >= 400) errors.push(r.url());
	});
	const url = new URL(process.env.VILLA_URL || "http://127.0.0.1:8090/");
	url.search = "?fps=max&float=1&sound=0&daylen=0&rain=0&hour=" + (id === "tiger-b" ? 17.65 : 7.15);
	await page.goto(url.href, { waitUntil: "domcontentloaded" });
	await page.waitForFunction(() => window.__villa && !document.getElementById("arrival"), null, { timeout: 90000 });
	const [gpu, w, h] = await page.evaluate(prepare, { id, fps, duration });
	if (/swiftshader|llvmpipe|software/i.test(gpu) || w !== width || h !== height) throw Error("Need GPU at full size");
	console.log(number(i), "Ready", gpu);
	const layer = await page.addStyleTag({
		content:
			"html,body{background:transparent!important}body>:not(#guardian-intro){visibility:hidden!important;transition:none!important;opacity:0!important}",
	});
	const title = work + "/" + number(i) + "-title.png";
	await page.screenshot({ path: title, omitBackground: true });
	await layer.evaluate((el) => el.remove());
	if (proof) {
		for (const t of [0, 4.48, 6.5, 11.6, 12, 16.95, 18, 23, 24, 28.99, 29.6, 31.95, 34.8, 35.6, 41.3, 44.4, 48.9]) {
			const jpg = await page.evaluate((t) => film.sample(t), t);
			writeFileSync(work + "/" + number(i) + "-" + t + ".jpg", Buffer.from(jpg, "base64"));
		}
	} else {
		await record(page, id, i, title);
	}
	await page.close();
	if (errors.length) throw Error(errors.slice(0, 4).join("\n"));
}

const browser = await chromium.launch({
	executablePath: process.env.CHROME,
	args: [...GPU_FLAGS, "--hide-scrollbars", "--ignore-gpu-blocklist", "--disable-frame-rate-limit", "--disable-gpu-vsync"],
});
try {
	for (let i = 0; i < ids.length; i++) await take(browser, ids[i], i);
} finally {
	await browser.close();
}
if (!proof && ids.length > 1) joinFilms();

// Send a few raw frames ahead of FFmpeg at most. If encoding takes longer
// than real time, the next simulation step waits and no frames are dropped.
async function record(page, id, i, title) {
	const path = "/" + randomUUID();
	const server = new utils.wsServer({
		host: "127.0.0.1",
		port: 0,
		path,
		perMessageDeflate: false,
		maxPayload: width * height * 4,
	});
	await once(server, "listening");
	const { start, fadeIn, fadeOut, end } = titleTime;
	const filter = [
		"[0:v]vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[view]",
		`[1:v]format=yuva420p,loop=loop=-1:size=1:start=0,setpts=N/(${fps}*TB),trim=duration=${end + 0.1},` +
			`fade=t=in:st=${start}:d=${fadeIn}:alpha=1,fade=t=out:st=${end - fadeOut}:d=${fadeOut}:alpha=1[caption]`,
		"[view][caption]overlay=eof_action=pass:repeatlast=0,fade=t=in:d=0.3,fade=t=out:st=48.48:d=0.6[v]",
	].join(";");
	const target = output(i);
	const partial = work + "/" + number(i) + ".part.mp4";
	// prettier-ignore
	const args = [
		"-hide_banner", "-v", "error", "-y", "-filter_complex_threads", "6",
		"-f", "rawvideo", "-pix_fmt", "rgba", "-s", width + "x" + height, "-r", String(fps), "-i", "pipe:0",
		"-framerate", String(fps), "-i", title, "-i", music(id),
		"-filter_complex", filter, "-map", "[v]", "-map", "2:a:0",
		"-c:v", "h264_nvenc", "-preset", "p6", "-tune", "hq", "-rc", "vbr", "-cq", "16",
		"-b:v", "0", "-maxrate", "65M", "-bufsize", "100M",
		"-spatial-aq", "1", "-aq-strength", "6", "-rc-lookahead", "24", "-bf", "3", "-g", "120",
		"-profile:v", "high", "-level:v", "4.2", "-pix_fmt", "yuv420p",
		"-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
		"-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", partial,
	];
	const encoder = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "inherit"] });
	const done = once(encoder, "close");
	encoder.stdin.on("error", (e) => console.error(e.message));
	const startAt = Date.now();
	let count = 0;
	server.once("connection", (socket) => {
		encoder.once("exit", () => socket.terminate());
		socket.on("message", (data) => {
			if (data.length !== width * height * 4) {
				socket.terminate();
				return;
			}
			count++;
			if (count % 300 === 0)
				console.log(number(i), count + "/" + frames, Math.round((count * 1000) / (Date.now() - startAt)) + " fps");
			encoder.stdin.write(data, (e) => (e ? socket.terminate() : socket.send("ok")));
		});
	});
	try {
		const url = "ws://127.0.0.1:" + server.address().port + path;
		await page.evaluate((p) => film.stream(p), { url, frames });
		encoder.stdin.end();
		const [code] = await done;
		if (code !== 0 || count !== frames) throw Error("Incomplete take " + number(i));
		renameSync(partial, target);
		console.log("Saved", target);
	} finally {
		if (encoder.exitCode === null) encoder.kill();
		server.close();
	}
}

// Join the original recordings and copy the pictures. The concat demuxer
// sees the first AAC packet before time zero, so FFmpeg can move video
// forward by 1024 samples. Anchor the first image at zero, preserving
// the difference between presentation and decode times for B-frames.
function joinFilms() {
	const list = work + "/sequence.txt";
	const partial = work + "/combined.part.mp4";
	writeFileSync(list, ids.map((_, i) => "file '../Guardian-" + number(i) + ".mp4'\nduration " + duration + "\n").join(""));
	const inputs = ids.flatMap((id) => ["-i", music(id)]);
	const filter = ids.map((_, i) =>
		`[${i + 1}:a]aresample=48000,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${i}];`
	).join("") + ids.map((_, i) => `[a${i}]`).join("") + `concat=n=${ids.length}:v=0:a=1[music]`;
	// prettier-ignore
	execFileSync("ffmpeg", [
		"-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, ...inputs,
		"-filter_complex", filter, "-map", "0:v:0", "-map", "[music]", "-c:v", "copy",
		"-bsf:v", "setts=pts=PTS-STARTPTS:dts=DTS-STARTPTS",
		"-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", partial,
	], { stdio: "inherit" });
	renameSync(partial, combined);
	console.log("Saved", combined);
}
