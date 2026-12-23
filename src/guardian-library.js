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
export const duration = 49.1;
export const original = "warden";
export const crabs = [original, "crab-a", "crab-b"];
const otherGuardians = Object.values(families).flatMap(family => family.ids);
export const variants = [...otherGuardians, ...crabs.slice(1)];
export const wardenInfo = { name: "The Spring Guardian", track: "The Root Well", bpm: 168, color: "#bdff4a" };

// These recordings are still selectable with the remaining guardian in each family.
const extraScores = {
	"naga-a": { track: "Overture of the Flood", bpm: 164 },
	"elephant-a": { track: "March of the Thunder Kings", bpm: 164 },
	"manta-b": { track: "The Hungry Tide", bpm: 180 },
	"tiger-b": { track: "Break the Iron Crown", bpm: 163 },
	"lotus-b": { track: "One Night to Bloom", bpm: 164 },
};
export const tracks = [...otherGuardians, ...Object.keys(extraScores)];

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

// The seal has a shorter list than the panel. Keep the two mantises as
// separate encounters so both appear once in every round.
const opening = [original, "kraken-b", "mantis-a", "manta-a"];
const round = [...opening, "elephant-b", "tiger-a", "mantis-b"];

export function guardianRotation(picks) {
	const key = "villa.pool.rotation.3";
	let saved;
	try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { /* Storage disabled. */ }
	let remaining = Array.isArray(saved) ? round.filter(id => saved.includes(id)) : [];

	return () => {
		if (!remaining.length) remaining = round.slice();
		const index = opening.includes(remaining[0]) ? 0 : Math.floor(Math.random() * remaining.length);
		const [id] = remaining.splice(index, 1);
		try { sessionStorage.setItem(key, JSON.stringify(remaining)); } catch { /* Private tab. */ }

		// A saved soundtrack belongs only to the guardian it was paired with.
		if (id === original) return picks.get("crab") ?? [original, original];
		const pick = picks.get(id.split("-")[0]);
		return pick?.[0] === id ? pick : [id, id];
	};
}
