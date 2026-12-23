import { crabs, guardianRotation, duration, families, original, scoreInfo, tracks, variants } from "./guardian-library.js";

const picture = id => new URL("../assets/guardians/" + id + ".webp", import.meta.url).href;
const key = "villa.pool.picks.1";
const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const star = icon("M12 2 15 8.5 22 9.3 16.8 14.3 18.2 21.5 12 18 5.8 21.5 7.2 14.3 2 9.3 9 8.5Z");
const lotus = icon("M12 20C4 15 12 3 12 3s8 12 0 17ZM12 20C5 20 2 15 2 8q5 1 7 5M12 20c7 0 10-5 10-12q-5 1-7 5M2 18q3 3 10 3t10-3");
const play = icon("M6 4 19 12 6 20Z");
const stop = icon("M5 5h14v14H5Z");
const time = t => "0:" + String(Math.floor(t)).padStart(2, "0");

function readPicks() {
	const choices = new Map();
	try {
		for (const [id, track] of JSON.parse(localStorage.getItem(key) || "[]")) {
			const family = id.split("-")[0];
			const paired = family === "crab" ? track === original : tracks.includes(track) && track.startsWith(family + "-");
			if (variants.includes(id) && paired) {
				choices.set(family, [id, track]);
			}
		}
	} catch { /* A private browser may have disabled storage. */ }
	return choices;
}

export function guardianPlayer({ guardian, engine, scene, camera, walk, museum, switches, sound }) {
	const picks = readPicks();
	const drawGuardian = guardianRotation(picks);
	let storageWarning = "";
	const panel = document.createElement("aside");
	panel.id = "guardians";
	panel.hidden = true;
	panel.setAttribute("aria-label", "Pool guardians");
	const open = document.createElement("button");
	open.id = "summon";
	open.hidden = true;
	open.innerHTML = lotus + "Guardians <kbd>Q</kbd>";
	document.body.append(panel, open);
	let initialized = false;
	let family, art, music, cards, songs, seek, elapsed, primary, save, message, tour;
	let display = 0, playlist = [], scrubbing = false;
	const find = selector => panel.querySelector(selector);
	const chosen = (button, active) => button.setAttribute("aria-pressed", String(active));

	function setup() {
		initialized = true;
		panel.innerHTML = `
			<header>${lotus}<h2>Pool guardians</h2>
				<button data-close title="Hide panel (Q)" aria-label="Hide guardians">${icon("M6 6 18 18M6 18 18 6")}</button>
			</header>
			<nav aria-label="Guardian families">${Object.entries(families).map(([id, {label, ids}]) =>
				`<button data-family="${id}"><img alt="" src="${picture(ids[0])}"><span>${label}</span>${star}</button>`
			).join("")}</nav>
			<div class="gp-label">Guardian</div>
			<div class="gp-cards"></div>
			<div class="gp-label">Battle music</div>
			<div class="gp-songs"></div>
			<div class="gp-controls">
				<div class="gp-time"><output>0:00</output><input type="range" min="0" max="49" step="0.1" aria-label="Playback position" value="0"><span>${time(duration)}</span></div>
				<div class="gp-actions">
					<button data-play></button>
					<button data-replay title="Replay entrance" aria-label="Replay entrance">${icon("M4 4v6h6M4 10a8.4 8.4 0 1 1 .8 6")}</button>
					<button data-focus title="Return to the pool view" aria-label="Return to the pool view">${icon("M3 9V4H8M16 4h5v5M3 15v5h5M16 20h5v-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0")}</button>
				</div>
				<p role="status"></p>
				<div class="gp-saves">
					<button data-save></button>
					<button data-tour></button>
				</div>
			</div>
			<footer><button data-original>Compare scorpions</button><span><kbd>Q</kbd> Panel</span></footer>`;
		cards = find(".gp-cards");
		songs = find(".gp-songs");
		seek = find("input");
		elapsed = find("output");
		primary = find("[data-play]");
		save = find("[data-save]");
		tour = find("[data-tour]");
		message = find("p");
		find("[data-close]").onclick = () => toggle(false);
		find("[data-focus]").onclick = frame;
		find("[data-replay]").onclick = () => audition(art, music, 0);
		find("[data-original]").onclick = () => choose(original, original, 0);
		for (const button of panel.querySelectorAll("[data-family]")) {
			const id = button.dataset.family;
			button.onclick = () => {
				const first = families[id].ids[0];
				const [model, song] = picks.get(id) || [first, first];
				choose(model, song, 0);
			};
		}
		primary.onclick = () => {
			playlist = [];
			if (guardian.state === "awake" || guardian.loading) guardian.stop();
			else audition(art, music, 0);
		};
		save.onclick = () => {
			if (isSaved()) picks.delete(family);
			else picks.set(family, [art, music]);
			try {
				localStorage.setItem(key, JSON.stringify([...picks.values()]));
			} catch { storageWarning = "Picks are kept for this visit only."; }
			mark();
		};
		tour.onclick = () => {
			playlist = [...picks.values()];
			next();
		};
		seek.oninput = () => {
			scrubbing = true;
			elapsed.textContent = time(seek.valueAsNumber);
		};
		seek.onchange = () => {
			scrubbing = false;
			audition(art, music, seek.valueAsNumber);
		};
		seek.onpointercancel = seek.onblur = () => { scrubbing = false; };
		panel.addEventListener("keydown", e => {
			if (e.code === "Space" || (e.target === seek && e.code.startsWith("Arrow"))) e.stopPropagation();
		});
		// Keep the walking keys available immediately after a pointer click.
		panel.addEventListener("click", e => {
			if (e.detail > 0) e.target.closest("button")?.blur();
		});
	}

	function frame() {
		if (museum?.inside()) museum.leave({ restore: false });
		walk.fly(false);
		const aspect = engine.getRenderWidth() / engine.getRenderHeight();
		const distance = Math.max(10.39, 5.55 / (Math.tan(camera.fov * 0.5) * aspect));
		camera.position.set(0, 1.74, 4.47 + Math.min(15, distance));
		walk.settle();
		camera.rotation.set(-Math.atan2(1.38, distance), Math.PI, 0);
	}

	function isSaved() {
		const pair = picks.get(family);
		return pair && pair[0] === art && pair[1] === music;
	}
	function mark() {
		for (const b of panel.querySelectorAll("[data-family]")) {
			chosen(b, b.dataset.family === family);
			b.classList.toggle("kept", picks.has(b.dataset.family));
		}
		for (const b of cards.children) chosen(b, b.dataset.id === art);
		for (const b of songs.children) chosen(b, b.dataset.id === music);
		const saved = !!isSaved();
		chosen(save, saved);
		save.disabled = art === original;
		save.innerHTML = star + (saved ? "Saved" : "Save pair");
		save.title = saved ? "Remove this pick" : "Remember this guardian and track on this device";
		tour.textContent = picks.size ? "Play picks (" + picks.size + ")" : "Play picks";
		tour.disabled = !picks.size;
		chosen(find("[data-original]"), crabs.includes(art));
	}

	async function show(id, track) {
		const revision = ++display;
		family = id.split("-")[0];
		const crab = crabs.includes(id);
		art = id;
		music = crab ? original : track;
		const ids = crab ? crabs : families[family].ids;
		const recordings = crab ? [original] : tracks.filter(key => key.startsWith(family + "-"));
		const [models, scores] = await Promise.all([
			Promise.all(ids.map(scoreInfo)), Promise.all(recordings.map(scoreInfo)),
		]);
		if (revision !== display) return;
		cards.replaceChildren();
		songs.replaceChildren();
		models.forEach((info, i) => {
			const card = document.createElement("button");
			card.dataset.id = ids[i];
			const label = crab ? ["★", "A", "B"][i] : i ? "B" : "A";
			const badge = ids.length > 1 ? `<b>${label}</b>` : "";
			card.innerHTML = `<img src="${picture(ids[i])}" alt="">${badge}<span>${info.name}</span>`;
			card.onclick = () => audition(ids[i], music, null);
			cards.append(card);
		});
		scores.forEach((info, i) => {
			const recording = recordings[i];
			const label = crab ? "★" : i ? "B" : "A";
			const song = document.createElement("button");
			song.dataset.id = recording;
			song.innerHTML = `<b>${label}</b><span>${info.track}</span><small>${info.bpm} BPM</small>`;
			song.onclick = () => audition(art, recording, null);
			songs.append(song);
		});
		mark();
	}

	function audition(id, track, offset) {
		playlist = [];
		family = id.split("-")[0];
		art = id;
		music = track;
		mark();
		if (camera.position.y < -1 || (guardian.state === "rest" && offset === 0)) frame();
		guardian.play(id, track, offset);
	}

	function choose(id, track, offset, preview = false, touring = false) {
		if (!touring) playlist = [];
		frame();
		show(id, track).catch(() => { message.textContent = "Could not load the choices."; });
		guardian.play(id, track, offset, preview);
	}

	function next() {
		if (playlist.length) choose(...playlist.shift(), 0, false, true);
	}
	guardian.onFinish = next;
	// A cancelled or failed load must not skip an encounter.
	let pendingPair;
	guardian.onDefeat = (id, track) => {
		// Retry this slot on the next approach, then continue to the Magus.
		pendingPair = [id, track];
		playlist = [];
		if (!panel.hidden) toggle(false);
	};
	guardian.onPlate = async () => {
		playlist = [];
		pendingPair ??= drawGuardian();
		const [id, track] = pendingPair;
		if (initialized) show(id, track).catch(() => { storageWarning = "Could not load the choices."; });
		if (await guardian.summon(id, track)) pendingPair = null;
	};

	let previous;
	function update() {
		if (panel.hidden) return;
		const busy = guardian.loading;
		const playing = guardian.state === "awake";
		const label = busy ? "Cancel" : playing ? "Stop" : "Play entrance";
		if (label !== previous) {
			previous = label;
			primary.innerHTML = (busy || playing ? stop : play) + label;
		}
		const warning = guardian.problem || storageWarning || (sound?.muted ? "Sound muted · M to unmute" : "");
		if (message.textContent !== warning) message.textContent = warning;
		if (!scrubbing) {
			const t = playing ? guardian.time : 0;
			if (Math.abs(seek.valueAsNumber - t) > .05) seek.value = String(t);
			if (elapsed.textContent !== time(t)) elapsed.textContent = time(t);
		}
	}

	function toggle(visible, id) {
		if (!initialized) setup();
		panel.hidden = !visible;
		open.hidden = visible;
		document.body.classList.toggle("choosing", visible);
		engine.resize();
		if (visible) {
			if (document.pointerLockElement) document.exitPointerLock();
			if (!art || id || (guardian.state === "awake" && guardian.selected !== art)) {
				const first = id || (guardian.state === "awake" || guardian.selected !== original ? guardian.selected : null);
				const [model, track] = first ? [first, first === guardian.selected ? guardian.music : first]
					: picks.get("crab") || [original, original];
				if (guardian.state !== "awake") choose(model, track, 9, true);
				else show(model, track);
			}
			update();
		}
	}
	open.onclick = () => toggle(true);
	function keydown(e) {
		if (guardian.state === "defeated") return;
		if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
		if (e.code === "KeyQ") toggle(panel.hidden);
		if (e.code === "KeyR" || e.code === "KeyJ") playlist = [];
		if (e.code === "Escape" && !panel.hidden && !document.pointerLockElement) toggle(false);
	}
	window.addEventListener("keydown", keydown);
	scene.onBeforeRenderObservable.add(update);
	scene.onDisposeObservable.add(() => {
		window.removeEventListener("keydown", keydown);
		panel.remove();
		open.remove();
	});
	const id = switches.get("guardian");
	if (variants.includes(id) && switches.get("warden") === "preview") {
		if (!switches.has("view")) frame();
		guardian.play(id, id, 9, true);
	} else if (variants.includes(id) || switches.get("guardians") === "1") {
		toggle(true, variants.includes(id) ? id : undefined);
	}
}
