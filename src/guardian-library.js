// Keep the ordinary walk free of the extra models and recordings. Only the
// families being compared need their modules, and just one sculpture is built.
export const families = {
	naga: "Naga", roc: "Roc", elephant: "Elephant", manta: "Manta",
	tiger: "Tiger", lotus: "Lotus", kraken: "Kraken", mantis: "Mantis",
};
export const duration = 49.1;
export const original = "warden";
export const wardenInfo = { name: "The Spring Warden", track: "The Root Well", bpm: 168, color: "#bdff4a" };
export const variants = Object.keys(families).flatMap(key => [key + "-a", key + "-b"]);

export function guardianModule(id) {
	if (id === original) return Promise.resolve({ info: wardenInfo });
	if (!variants.includes(id)) throw Error("Unknown guardian");
	return import("./guardians/" + id + ".js");
}

// Some eyes and metal surfaces sample the same sky cube as the house.
// Never ask a material to recursively dispose its textures.
export function retire(model) {
	const scene = model.root.getScene();
	const meshes = model.root.getChildMeshes();
	const materials = new Set(meshes.map(mesh => mesh.material));
	const skeletons = new Set(meshes.map(mesh => mesh.skeleton).filter(Boolean));
	const textures = new Set();
	model.root.dispose();
	for (const skeleton of skeletons) skeleton.dispose();
	for (const material of materials) {
		if (!material || material === scene.defaultMaterial) continue;
		for (const texture of material.getActiveTextures()) textures.add(texture);
		material.dispose();
	}
	for (const texture of textures) {
		if (texture !== scene.environmentTexture && texture !== scene.environmentBRDFTexture) texture.dispose();
	}
}

export async function decodeScore(decoder, id) {
	if (!decoder) return null;
	const path = id === original ? "root-well" : "guardians/" + id;
	const response = await fetch(new URL("../sounds/" + path + ".mp3", import.meta.url));
	if (!response.ok) throw Error("Cannot load " + path + " (" + response.status + ")");
	return decoder.decodeAudioData(await response.arrayBuffer());
}

// Pick each family once before reshuffling. A tab remembers its progress
// across reloads. Without storage, the same rules apply for the current walk.
export function guardianRotation(picks) {
	const key = "villa.pool.rotation.1";
	const names = Object.keys(families);
	let saved;
	try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { /* Storage disabled. */ }
	let remaining = Array.isArray(saved?.remaining) ? names.filter(f => saved.remaining.includes(f)) : [];
	let last = saved?.last;
	const previous = {};
	for (const f of names) {
		const version = saved?.previous?.[f];
		if (version === "a" || version === "b") previous[f] = version;
	}
	return () => {
		if (!remaining.length) remaining = names.slice();
		const available = remaining.filter(f => f !== last || remaining.length === 1);
		const family = available[Math.floor(Math.random() * available.length)];
		remaining = remaining.filter(f => f !== family);
		last = family;
		const alternate = previous[family] === "a" ? "b" : "a";
		const first = Math.random() < .5 ? "a" : "b";
		const id = family + "-" + (previous[family] ? alternate : first);
		const pair = picks.get(family) || [id, id];
		previous[family] = pair[0].slice(-1);
		try { sessionStorage.setItem(key, JSON.stringify({ last, previous, remaining })); } catch { /* Private tab. */ }
		return pair;
	};
}
