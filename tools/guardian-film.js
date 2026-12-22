// Run from the Villa folder with npm start running. Example:
//   CHROME=/path/to/chromium node tools/guardian-film.js naga-a tiger-b
// Pass --x for individual 1080p30 files named after the guardians.
// VILLA_URL selects another server. VILLA_FILM_DIR selects a fresh output
// folder. Pass --proof to inspect the shots in .work before encoding.
// Requires GPU WebGL, local Chromium and FFmpeg with h264_nvenc or libx264 for --x.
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
import { duration, variants, original, guardianModule } from "../src/guardian-library.js";

const separate = process.argv.includes("--x");
const fps = separate ? 30 : 60,
	width = 1920,
	height = 1080;
const frames = Math.round(duration * fps);
const folder = "pictures/guardian-films";
const out = process.env.VILLA_FILM_DIR || (separate ? folder + "/for-x" : folder);
const work = separate && !process.env.VILLA_FILM_DIR ? folder + "/.work/for-x" : out + "/.work";
const proof = process.argv.includes("--proof");
const ids = process.argv.slice(2).filter((arg) => !["--proof", "--x"].includes(arg));
if (!ids.length || !ids.every((id) => id === original || variants.includes(id))) {
	throw Error("Supply one or more guardian IDs");
}
const music = (id) => "sounds/" + (id === original ? "root-well" : "guardians/" + id) + ".mp3";
const number = (i) => String(i + 1).padStart(2, "0");
const names = separate
	? await Promise.all(ids.map(async (id) => (await guardianModule(id)).info.name.replaceAll(" ", "-")))
	: [];
const key = (i) => (separate ? names[i] : number(i));
const output = (i) => out + "/" + (separate ? names[i] : "Guardian-" + number(i)) + ".mp4";
const combined = out + "/Pool-guardians.mp4";
if (!proof) {
	const targets = ids.map((_, i) => output(i));
	if (!separate && ids.length > 1) targets.push(combined);
	const existing = targets.find((file) => existsSync(file));
	if (existing) throw Error("Already exists: " + existing + ". Set VILLA_FILM_DIR to a fresh folder.");
}
mkdirSync(out, { recursive: true });
mkdirSync(work, { recursive: true });

async function prepare({ id, fps, duration }) {
	const { engine, scene, camera, guardian } = window.__villa;
	const render = engine.activeRenderLoops[0];
	engine.stopRenderLoop();
	// A low camera pass can cross the seal and draw another guardian.
	// The camera isn't a visitor. Only the director starts a performance.
	guardian.onPlate = () => {};
	const B = window.BABYLON;
	const { info } = await (await import("./src/guardian-library.js")).guardianModule(id);
	const dt = 1 / fps;
	engine.getDeltaTime = () => dt * 1000;
	scene.useConstantAnimationDeltaTime = true;
	const beat = 60 / info.bpm;
	const bar = 4 * beat;
	const tiger = id === "tiger-b";
	const hand = tiger || id === "mantis-a" || id === "elephant-b" ? -1 : 1;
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
	const magus = id === "kraken-b",
		brass = id === "elephant-b",
		manta = id === "manta-a",
		orchid = id === "mantis-a",
		huntress = id === "tiger-a";
	const root = scene.getTransformNodeByName(orchid ? "Orchid mantis" : info.name);
	const part = (name, side = 0) =>
		root.getDescendants().find((node) => node.name === name && (!side || Math.sign(node.position.x) === side));
	const heads = {
		"kraken-b": "Cuttlefish",
		"manta-a": "Star mantle",
		"elephant-b": "Head",
		"mantis-a": "Head",
		"tiger-a": "Skull",
	};
	const head = heads[id]
		? part(heads[id])
		: id === "naga-a"
			? scene.getTransformNodeByName("Crowned head")
			: tiger
				? scene.getTransformNodeByName("Skull")
				: null;
	const ear = brass && part("Ear", 1);
	const track = (node, eye, aim, fov) => {
		const matrix = node.computeWorldMatrix(true);
		pose(B.Vector3.TransformCoordinates(eye, matrix), B.Vector3.TransformCoordinates(aim, matrix), fov);
	};
	function compose(t) {
		const b = t / bar;
		if (b < 8) {
			// The roof and its reflection give the opening frame its symmetry.
			const x = travel(b / 8);
			orbit(
				lerp(0.33, -0.24, x),
				lerp(11.83, magus || manta || brass ? 11.25 : 10.46, x),
				lerp(2.85, 1.46, x),
				1.05 + 1.09 * ramp(t, 2.1, 5.8) + 0.79 * ramp(t, 9, 11.8) - (magus ? 0.38 : 0) * ramp(t, 4, 7),
				0.87,
			);
		} else if (b < 12) {
			const x = travel((b - 8) / 4);
			// Follow the moving parts in their own coordinates.
			if (magus)
				return track(
					head,
					V(4.94 - 2.27 * x, 3.89 - 0.84 * x, 3.5 + 1.34 * x),
					V(3.31 - 1.72 * x, 3.31 - 0.32 * x, 0.73 + 0.52 * x),
					0.7,
				);
			if (brass)
				return track(ear, V(3.31 - 1.3 * x, 0.92 - 0.56 * x, 2.41 + 1.27 * x), V(1.63 - 0.24 * x, 0.22 - 0.15 * x, 0.2), 0.67);
			if (manta) return track(head, V(3.7 - 1.54 * x, -2.59 + 0.51 * x, 3.0 + 1.28 * x), V(3.04 - 0.36 * x, 0.66, 0.13), 0.78);
			if (orchid)
				return track(
					root,
					V(-4.92 + 2.03 * x, 3.76 + 0.44 * x, 5.29 + 0.31 * x),
					V(-1.8 + 1.48 * x, 2.86 + 1.03 * x, 1.27),
					0.72,
				);
			if (huntress)
				return track(
					root,
					V(5.13 - 2.72 * x, 1.68 + 1.68 * x, 5.68 + 0.22 * x),
					V(2.31 - 1.88 * x, 2.2 + 1.24 * x, 1.53),
					0.71,
				);
			orbit(lerp(-0.79, -0.26, x), lerp(7.95, 6.9, x), lerp(3.46, 4.54, x), lerp(3.16, 3.97, x), 0.695, 5.14);
		} else if (b < 16) {
			const x = travel((b - 12) / 4);
			if (manta) return orbit(lerp(-0.47, 0.13, x), lerp(9.79, 7.37, x), lerp(1.67, 0.92, x), 3.03, 0.84);
			if (magus || brass)
				return orbit(lerp(-0.52, 0.1, x), lerp(9.85, 9.15, x), lerp(1.76, 0.96, x), magus ? 2.55 : 2.86, 0.83);
			orbit(lerp(0.55, 0.09, x), lerp(8.3, 9.4, x), lerp(1.59, 0.79, x), lerp(2.61, 3.26, x), 0.8);
		} else if (b < 20) {
			const x = travel((b - 16) / 4);
			orbit(lerp(-0.81, -0.16, x), lerp(7.2, 9.42, x), lerp(8.5, 5.92, x), lerp(2.2, 2.95, x), 0.87);
		} else if (b < 24 && head) {
			// Track the facets in local coordinates as the neck turns.
			const x = travel((b - 20) / 4);
			if (magus)
				return track(
					head,
					V(-1.67 + 1.84 * x, 2.93 + 0.56 * x, 3.28 + 2.12 * x),
					V(-0.77 + 0.78 * x, 2.61 + 0.39 * x, 1.49),
					0.64,
				);
			if (brass) return track(head, V(-0.52 + 1.66 * x, 1.8 - 1.79 * x, 3.35 + 2.38 * x), V(0, 1.23 - 0.95 * x, 1.42), 0.66);
			if (manta)
				return track(
					head,
					V(-1.8 + 2.06 * x, 0.68 + 0.57 * x, 3.68 + 2.14 * x),
					V(-0.75 + 0.75 * x, 0.22 + 0.22 * x, 1.91),
					0.63,
				);
			if (orchid)
				return track(
					head,
					V(1.83 - 2.16 * x, 0.35 + 0.35 * x, 2.35 + 1.79 * x),
					V(0.67 - 0.71 * x, 0.13 - 0.05 * x, 0.41),
					0.62,
				);
			if (huntress)
				return track(
					head,
					V(-1.51 + 1.92 * x, 0.35 - 0.5 * x, 2.66 + 2.49 * x),
					V(-0.61 + 0.61 * x, 0.13 - 0.47 * x, 1.08),
					0.64,
				);
			const matrix = head.computeWorldMatrix(true);
			const world = (a, y, z) => B.Vector3.TransformCoordinates(V(a, y, z), matrix);
			if (tiger)
				pose(world(-2.12 + 1.86 * x, 0.54 - 0.39 * x, 2.93 + 2.48 * x), world(-0.61 + 0.57 * x, 0.18 - 0.18 * x, 1.15), 0.61);
			else pose(world(1.89 - 1.63 * x, 0.49 - 0.39 * x, 1.75 + 1.62 * x), world(0.39 - 0.37 * x, 0.15 - 0.13 * x, 0.53), 0.62);
		} else {
			const first = head ? 24 : 20;
			const x = travel((b - first) / (duration / bar - first));
			const retreat = ramp(t, 42.2, 47);
			orbit(
				lerp(0.42, -0.18, x),
				lerp(magus || manta || brass ? 10.26 : 9.22, 11.84, x),
				1.72 + 1.83 * x,
				lerp(magus ? 2.48 : 3.05, 2.88, x) - 1.81 * retreat,
				0.855,
			);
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
		if (guardian.selected !== id || guardian.loading) throw Error("Unexpected guardian change");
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
	const hours = { "kraken-b": 18.82, "elephant-b": 17.36, "manta-a": 6.18, "mantis-a": 8.1, "tiger-a": 16.7, "tiger-b": 17.65 };
	url.search = "?fps=max&float=1&sound=0&daylen=0&rain=0&hour=" + (hours[id] ?? 7.15);
	await page.goto(url.href, { waitUntil: "domcontentloaded" });
	await page.waitForFunction(() => window.__villa && !document.getElementById("arrival"), null, { timeout: 90000 });
	const [gpu, w, h] = await page.evaluate(prepare, { id, fps, duration });
	if (/swiftshader|llvmpipe|software/i.test(gpu) || w !== width || h !== height) throw Error("Need GPU at full size");
	console.log(number(i), "Ready", gpu);
	const layer = await page.addStyleTag({
		content:
			"html,body{background:transparent!important}body>:not(#guardian-intro){visibility:hidden!important;transition:none!important;opacity:0!important}",
	});
	const title = work + "/" + key(i) + "-title.png";
	await page.screenshot({ path: title, omitBackground: true });
	await layer.evaluate((el) => el.remove());
	if (proof) {
		for (const t of [
			0, 4.48, 6.5, 10.5, 11.86, 13.4, 15, 17.1, 18, 22.7, 24, 28.35, 29.6, 31.95, 34.2, 35.6, 41.3, 44.4, 48.9,
		]) {
			const jpg = await page.evaluate((t) => film.sample(t), t);
			writeFileSync(work + "/" + key(i) + "-" + t + ".jpg", Buffer.from(jpg, "base64"));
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
if (!proof && !separate && ids.length > 1) joinFilms();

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
	const partial = work + "/" + key(i) + ".part.mp4";
	// Leave headroom below the web uploader's 25 Mbps limit, including audio.
	// prettier-ignore
	const video = separate ? [
		"-c:v", "libx264", "-preset", "medium", "-crf", "15", "-maxrate:v", "20M", "-bufsize:v", "3400k",
		"-bf", "2", "-refs", "3", "-threads", "14", "-x264-params", "nal-hrd=vbr",
	] : [
		"-c:v", "h264_nvenc", "-preset", "p6", "-tune", "hq", "-rc", "vbr", "-cq", "16",
		"-b:v", "0", "-maxrate", "65M", "-bufsize", "100M",
		"-spatial-aq", "1", "-aq-strength", "6", "-rc-lookahead", "24", "-bf", "3",
	];
	// prettier-ignore
	const args = [
		"-hide_banner", "-v", "error", "-y", "-filter_complex_threads", "6",
		"-f", "rawvideo", "-pix_fmt", "rgba", "-s", width + "x" + height, "-r", String(fps), "-i", "pipe:0",
		"-framerate", String(fps), "-i", title, "-i", music(id),
		"-filter_complex", filter, "-map", "[v]", "-map", "2:a:0",
		...video, "-g", String(2 * fps),
		"-profile:v", "high", "-level:v", separate ? "4.1" : "4.2", "-pix_fmt", "yuv420p",
		"-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
		"-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-map_metadata", "-1", "-movflags", "+faststart", partial,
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
	const filter =
		ids.map((_, i) => `[${i + 1}:a]aresample=48000,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${i}];`).join("") +
		ids.map((_, i) => `[a${i}]`).join("") +
		`concat=n=${ids.length}:v=0:a=1[music]`;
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
