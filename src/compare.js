// The two versions share an origin. Read the camera before unloading the frame so the
// old release needs no changes and only one WebGL scene is running at a time.
// For these views, V changes just the atmosphere. Keep the movement,
// furniture and animals identical on both sides of the comparison.
const atmosphere = {
	shafts: ["Morning light", "hour=6.85&rain=0&view=-23,1.6,19,1.3654,-0.1133&fov=0.87"],
	mist: ["Dawn mist", "hour=5.9&rain=0&view=-24,1.6,20,2.3962,0.0178&fov=0.88"],
	sunset: ["Sunset", "hour=18.65&rain=0&view=2.5,1.74,10.5,-2.9442,-0.0372&fov=0.95"],
	afterglow: ["Blue hour", "hour=19.47&rain=0&view=-20,1.6,21,2.5284,-0.0756&fov=0.84"],
	lamps: ["Pool lights", "hour=22.3&rain=0&view=2.4,1.74,10.5,-2.9776,-0.0177&fov=0.98"],
};
const rooms = {
	interior: ["Villa interior", "hour=15&rain=0&view=1.24,2.2,-5.14,-2.2572,0.1275&fov=0.979"],
	lamplit: ["Lamplit lounge", "hour=22&rain=0&view=0,2.2,-4.68,-2.6755,0.0896&fov=1.04"],
	bedroom: ["Sleeping nook", "hour=16&rain=0&view=-4.44,2.2,-6.75,-3.0040,0.1417&fov=0.93"],
	desk: ["Window desk", "hour=15&rain=0&view=-4.08,2.2,-5.27,-2.0042,0.2771&fov=0.96"],
	dining: ["Dining table", "hour=16.6&rain=0&view=2.45,2.2,-10.1,0.4779,0.1086&fov=0.96"],
	kitchen: ["Kitchen", "hour=15&rain=0&view=1.74,2.2,-6.31,2.6548,0.0735&fov=1.05"],
	pantry: ["Tea pantry", "hour=16&rain=0&view=5.6,2.2,-10.38,3.1416,0.1085&fov=0.94"],
};
const collection = {
	museum: ["Museum", "hour=16&rain=0&down=1&fov=1.04"],
	gecko: ["House gecko", "obj=gecko&cm=16.6&az=0.61&el=0.44&dist=0.194&hour=15&key=0.21&spin=0"],
	frog: ["Pond frog", "obj=frog&cm=13&az=0.86&el=0.24&dist=0.223&hour=15&key=0.37&spin=0"],
	turtle: ["Box turtle", "obj=turtle&cm=20&az=0.77&el=0.26&dist=0.28&hour=15&key=0.78&spin=0"],
};
const lanterns = {
	lantern: ["Lotus lantern", "hour=19.46&rain=0&fly=1&view=8.899,1.412,13.68,-2.70877,0.06296&fov=0.919"],
	lanternWalk: ["Garden lanterns", "hour=19.75&rain=0&view=9.5,1.74,14.12,-2.51515,0.39398&fov=1.037"],
};
const views = {
	walk: ["Free walk", "hour=17.5"],
	...lanterns,
	...collection,
	carp: ["Carp pond", "hour=15&rain=0&fly=1&view=-20.18,1.02,16.81,-3.084,0.51&fov=0.81"],
	strider: ["Water strider", "hour=15&rain=0&skate=1&fly=1&view=-20.28,0.67,15.75,-3.0262,0.808&fov=0.685"],
	...rooms,
	...atmosphere,
	midnight: ["Midnight", "hour=0&rain=0&view=-24,1.6,20,2.3962,-0.011&fov=0.9"],
	shark: ["Pool shark", "hour=15&rain=0&float=1&view=1.98,-0.47,4.81,-1.779,0.04&fov=0.69"],
	stream: ["Stream crossing", "hour=16&rain=0&view=-18.45,1.6,3.35,-1.5708,0.495"],
	pond: ["Pond at night", "hour=21.5&view=-24,1.62,20,2.36,0.19"],
	garden: ["Garden", "hour=16&view=-25,1.62,20,2.54,0.12"],
	air: ["Above the trees", "hour=18.3&fly=1&view=-32,13,37,2.43,0.29"],
	dusk: ["Flying fox", "hour=18.35&bat=1&view=6,1.74,9.5,-2.1,-0.33"],
	beds: ["Sunbeds", "hour=16&rain=0&fly=1&view=2.05,1.41,10.48,2.06,0.29&fov=0.69"],
	kumquat: ["Kumquat tree", "hour=17.42&rain=0&fly=1&view=3.1,1.74,2.06,3.14159,0.237&fov=0.832"],
	chilli: ["Chilli plant", "hour=16.1&rain=0&fly=1&view=-2.64,1.475,2.19,-2.773,0.241&fov=0.746"],
	marigolds: ["Marigolds", "hour=16.3&rain=0&fly=1&view=8.352,1.222,8.94,2.054,0.38&fov=0.79"],
	cheese: ["Cheese board", "hour=12&rain=0&fly=1&view=6.36,1.24,9.97,2.6225,0.512&fov=0.63"],
	bench: ["Garden bench", "hour=16.6&rain=0&fly=1&view=-1.55,1.49,13.85,-0.645,0.204&fov=0.56"],
	basket: ["Banana basket", "hour=15&rain=0&fly=1&view=6.3487,0.59,20.7517,-3.0127,0.7327&fov=0.78"],
	entrance: ["Veranda", "hour=16.5&rain=0&view=0,2.14,-0.12,3.14159,0.045&fov=0.91"],
	terrace: ["Terrace", "hour=17.5&view=2.4,1.74,10.5,3.2,0.06"],
	rain: ["Rain", "hour=16&rain=1&view=-14.4,1.62,20.9,-2.11,0.02"],
	raven: ["Raven", "obj=ravenastra&cm=52&hour=15&az=0.48&el=0.19&dist=0.69&spin=0"],
	ridge: ["Roof perch", "hour=15&fly=1&view=1.13,7.18,-7.49,-2.007,0.196"],
	cat: ["Cat", "obj=cat&cm=34&hour=15&az=1.1&el=0.22&dist=0.71&spin=0"],
	roach: ["Cockroach", "obj=roach&cm=14&hour=17.5&az=0.77&el=0.72&dist=0.39&spin=0"],
};
// Hold the last drawn frame while the next version loads. Copy immediately after
// the WebGL pass, before the browser clears its drawing buffer.
const still = document.querySelector("canvas");
const live = document.querySelector("#live");
const nav = document.querySelector("nav");
const frame = document.querySelector("iframe");
const selector = document.querySelector("select");
const before = document.querySelector("#before");
const after = document.querySelector("#after");
const address = new URL(location.href);
const released = /\/releases\/v[\d.]+\//.test(address.pathname);
const shelf = new URL(released ? "../" : "releases/", address);
const baseline = new URL("v0.192.0/", shelf);
const previousViews = {
	...Object.fromEntries(Object.keys(lanterns).map(key => [key, new URL("v0.204.0/", shelf)])),
	...Object.fromEntries(Object.keys(collection).map(key => [key, new URL("v0.203.0/", shelf)])),
	...Object.fromEntries(Object.keys(rooms).map(key => [key, new URL("v0.201.0/", shelf)])),
	carp: new URL("v0.202.1/", shelf),
	strider: new URL("v0.202.1/", shelf),
	shark: new URL("v0.200.0/", shelf),
	midnight: new URL("v0.199.0/", shelf),
	stream: new URL("v0.199.0/", shelf),
	marigolds: new URL("v0.197.0/", shelf),
	kumquat: new URL("v0.198.0/", shelf),
	chilli: new URL("v0.198.0/", shelf),
};

for (const [key, [label]] of Object.entries(views)) selector.add(new Option(label, key));
const initial = address.searchParams.get("scene");
selector.value = Object.hasOwn(views, initial) ? initial : "pond";
let old = address.searchParams.get("version") === "before";
let params;
let pending = false;
let muted = false;

function rememberCamera() {
	const { __villa: villa, __bench: bench } = frame.contentWindow;
	if (!villa) return;
	const { camera, walk, museum, day } = villa;
	if (villa.sound) muted = villa.sound.muted;
	if (bench) {
		params.set("az", camera.alpha);
		params.set("el", Math.PI / 2 - camera.beta);
		params.set("dist", camera.radius);
		return;
	}
	params.set("view", [...camera.position.asArray(), camera.rotation.y, camera.rotation.x].join(","));
	params.set("hour", day.hour);
	if (walk.flying()) params.set("fly", "1");
	else params.delete("fly");
	if (museum && museum.inside()) params.set("down", "1");
	else params.delete("down");
}

function show(showOld, reset = false) {
	if (pending) return;
	pending = true;
	nav.setAttribute("aria-busy", "true");
	selector.disabled = true;
	if (reset) params = new URLSearchParams(views[selector.value][1]);
	else rememberCamera();
	old = showOld;
	const bench = params.has("obj");
	const airView = Object.hasOwn(atmosphere, selector.value);
	const previous = previousViews[selector.value] ?? baseline;
	const target = new URL(bench ? "inspect.html" : "index.html", old && !airView ? previous : address);
	target.search = params.toString();
	if (old && airView) target.searchParams.set("air", "0");
	if (!bench) {
		if (selector.value !== "walk") target.searchParams.set("daylen", "0");
		if (!old && address.searchParams.get("insects") === "1") target.searchParams.set("insects", "1");
	}
	if (old && selector.value === "raven") target.searchParams.set("obj", "ravenfable");
	if (old && selector.value === "roach") target.searchParams.set("obj", "roachvilla");
	before.setAttribute("aria-pressed", old);
	after.setAttribute("aria-pressed", !old);
	address.searchParams.set("scene", selector.value);
	address.searchParams.set("version", old ? "before" : "after");
	history.replaceState(null, "", address);
	const current = frame.contentWindow;
	const load = () => current.location.replace(target.href);
	if (!current.__villa) return load();
	const view = current.document.getElementById("view");
	current.__villa.scene.onAfterRenderObservable.addOnce(() => {
		still.width = view.width;
		still.height = view.height;
		still.getContext("2d").drawImage(view, 0, 0);
		still.hidden = false;
		load();
	});
}

function switchView(event) {
	if (event.code !== "KeyV" || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
	event.preventDefault();
	show(!old);
}

frame.addEventListener("load", () => {
	const inside = frame.contentWindow;
	if (inside.location.href === "about:blank") return;
	// A moved cabinet may occupy the saved spot in the other layout.
	if (params.has("down") && params.has("view") && !params.has("fly") && inside.__villa) {
		const { camera, museum, walk } = inside.__villa;
		const { x, z } = camera.position;
		if (!museum.ground.free(x, z)) {
			const clear = museum.ground.nearestFree(x, z);
			camera.position.x = clear.x;
			camera.position.z = clear.z;
			walk.settle();
		}
	}
	// The walk settles the camera onto the paving on load, even in flight.
	if (params.has("fly") && inside.__villa) {
		const [, height] = params.get("view").split(",").map(Number);
		inside.__villa.camera.position.y = height;
		inside.__villa.walk.fly(true);
	}
	if (selector.value === "shark" && inside.__villa) {
		// Hold both generations broadside in the same water. Let the native
		// tail beat continue without the patrol swimming out of the frame.
		const { shark: holder, camera } = inside.__villa;
		const { root, pool } = holder.shark;
		const aspect = inside.__villa.engine.getAspectRatio(camera);
		camera.fov = Math.max(0.69, 2 * Math.atan(0.48 / aspect));
		pool.visitor = () => null;
		const animate = holder.animate;
		holder.animate = (time, delta) => {
			animate(time, delta);
			root.position.set(0, -0.55, 4.6);
			root.rotation.set(0, 0, 0);
		};
	}
	if (selector.value === "ridge" && inside.__villa) {
		const { raven } = inside.__villa;
		raven.arrive(1);
		raven.animate({ delta: 3, night: false, wrapped: false, elapsed: 3 });
	}
	if (muted && inside.__villa && inside.__villa.sound) inside.__villa.sound.toggle();
	inside.addEventListener("keydown", switchView);
	inside.focus();
	function ready() {
		still.hidden = true;
		still.width = 0;
		selector.disabled = false;
		pending = false;
		nav.setAttribute("aria-busy", "false");
	}
	if (!inside.__villa) return ready();
	if (selector.value !== "walk") {
		const hint = inside.document.getElementById("hint");
		if (hint) hint.style.display = "none";
	}
	inside.__villa.scene.onAfterRenderObservable.addOnce(ready);
});
window.addEventListener("keydown", switchView);
selector.onchange = () => show(old, true);
before.onclick = () => show(true);
after.onclick = () => show(false);
show(old, true);

// Only the working copy follows changes. A release stays pinned forever.
// Check one small file that the builder updates after a complete, tested change.
if (!released) {
	live.hidden = false;
	let watching = address.searchParams.get("live") !== "0";
	let revision;
	live.setAttribute("aria-pressed", watching);
	live.onclick = () => {
		watching = !watching;
		live.setAttribute("aria-pressed", watching);
		address.searchParams.set("live", watching ? "1" : "0");
		history.replaceState(null, "", address);
		frame.contentWindow.focus();
	};
	async function check() {
		try {
			if (!watching || old || pending || document.hidden) return;
			const response = await fetch("src/preview.txt", { cache: "no-store" });
			if (!response.ok || !watching || old || pending) return;
			const next = (await response.text()).trim();
			if (revision && next !== revision) show(false);
			revision = next;
		} catch {
			// Keep the current walk open if the server goes away.
		} finally {
			setTimeout(check, 3500);
		}
	}
	check();
}
