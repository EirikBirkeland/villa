// Keep the ordinary walk free of the extra models and recordings. Only the
// families being compared need their modules, and just one sculpture is built.
export const families = {
	naga: { label: "Naga", ids: ["naga-b"] },
	roc: { label: "Roc", ids: ["roc-a", "roc-b"] },
	elephant: { label: "Elephant", ids: ["elephant-b"] },
	manta: { label: "Manta", ids: ["manta-a"] },
	tiger: { label: "Tiger", ids: ["tiger-a"] },
	lotus: { label: "Lotus", ids: ["lotus-a"] },
	kraken: { label: "Kraken", ids: ["kraken-a", "kraken-b"] },
	mantis: { label: "Mantis", ids: ["mantis-a", "mantis-b"] },
};
export const variants = Object.values(families).flatMap(family => family.ids);
export const duration = 49.1;
export const original = "warden";
export const wardenInfo = { name: "The Spring Warden", track: "The Root Well", bpm: 168, color: "#bdff4a" };

// These recordings are still selectable with the remaining guardian in each family.
const extraScores = {
	"naga-a": { track: "Overture of the Flood", bpm: 164 },
	"elephant-a": { track: "March of the Thunder Kings", bpm: 164 },
	"manta-b": { track: "The Hungry Tide", bpm: 180 },
	"tiger-b": { track: "Break the Iron Crown", bpm: 163 },
	"lotus-b": { track: "One Night to Bloom", bpm: 164 },
};
export const tracks = [...variants, ...Object.keys(extraScores)];

export async function scoreInfo(id) {
	return extraScores[id] ?? (await guardianModule(id)).info;
}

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
		const { ids } = families[family];
		const choices = ids.length === 1 ? ids : ids.filter(id => id !== family + "-" + previous[family]);
		const id = choices[Math.floor(Math.random() * choices.length)];
		const pair = picks.get(family) || [id, id];
		previous[family] = pair[0].slice(-1);
		try { sessionStorage.setItem(key, JSON.stringify({ last, previous, remaining })); } catch { /* Private tab. */ }
		return pair;
	};
}
