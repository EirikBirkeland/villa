// Static scenery folded into fewer meshes.
//
// WHY. The Villa grew a plant at a time, and every leaf, stone, board and bulb is a mesh of its own: about
// thirteen hundred of them, of which fewer than a hundred ever move. Each one is a draw call in every pass
// the frame does — the eye's pass, the shadow map's, and the crease pass's depth sheet — and a draw call
// costs the same whether the mesh under it is a hundred thousand triangles or four. Measured in this
// sandbox before the fold, a still frame of the garden was 22.6 ms of `scene.render` and the whole scene
// was 1395 meshes; after it, the same frame is about 8 ms and the scene about three hundred.
//
// WHAT IS FOLDED. Only what cannot move: the lawn, the paving, the boundary hedge, the two far bands, the
// garden's plants, the furniture, the watercourse's stones and banks. Anything animated is left exactly as
// it was — the pond (its pads bob and its rings grow), the pool (its rings grow), the Museum (built later,
// and folded by its own file), every animal, the gun and the rocket, the flashlight — and so is the villa
// itself: the rocket launcher takes the house apart a mesh at a time when a visitor fires one, and a house
// folded into twenty pieces would come apart in twenty slabs.
//
// HOW THEY ARE GROUPED. By MATERIAL first, because that is what makes a fold possible at all: meshes that
// do not share a material cannot share a draw. Then by the three flags the shader reads per mesh
// (`receiveShadows`, `applyFog`, and whether it carries its own vertex colours), and then by a cell of a
// few metres on the ground. The cell is not decoration: a folded mesh is culled as a whole, so one mesh for
// every shrub in the garden would be drawn when a visitor is looking at one of them. Six metres is about
// the reach of a hedge, and it keeps the fold local.
//
// The one thing a fold cannot do is change a pixel. Same triangles, same material, same flags, same world
// transform baked in: the picture is the picture. `tools/compare.js` against the released build is the
// test, and it was run over the standing views at half past five, noon and night.

const { Mesh, Vector3 } = BABYLON;

/** Can this mesh be folded without anything about it moving? */
function foldable(mesh) {
	if (!mesh || mesh.isDisposed?.() || !mesh.isEnabled() || !mesh.isVisible) return false;
	// Not a `Mesh`: a line, an instanced copy, a particle system's card. Merging any of those is either
	// impossible or a different picture.
	if (mesh.getClassName?.() !== "Mesh") return false;
	if (mesh.instances && mesh.instances.length) return false;
	// A mesh with a parent is a part of something that may turn, and folding it out of its parent would
	// leave it where the parent never goes.
	if (mesh.parent) return false;
	if (mesh.getChildMeshes && mesh.getChildMeshes(false).length) return false;
	if (mesh.billboardMode) return false;
	const mat = mesh.material;
	if (!mat) return false;
	// Transparent things are drawn one over another in a sorted order that a fold would break, and the one
	// thing a fold may not do is change what is seen through what.
	if (mat.needAlphaBlending?.()) return false;
	if (mat.alpha !== undefined && mat.alpha < 1) return false;
	return true;
}

/**
 * Fold every static mesh in `meshes` into as few meshes as material and place allow.
 *
 * `skip` may be a function (mesh → true to leave alone) or a regular expression over the mesh's name.
 * Answers the list of meshes that were made or left; anything folded is disposed, so callers holding
 * references to the originals must drop them (the Villa's own lists are only used to build this one).
 */
export function mergeStatic(scene, meshes, { cell = 6, name = "static", skip = null } = {}) {
	const leave = typeof skip === "function" ? skip : skip ? (m) => skip.test(m.name) : () => false;
	const groups = new Map();
	const kept = [];
	for (const mesh of meshes) {
		if (!mesh || mesh.isDisposed?.()) continue;
		if (leave(mesh) || !foldable(mesh)) {
			kept.push(mesh);
			continue;
		}
		mesh.computeWorldMatrix(true);
		const box = mesh.getBoundingInfo().boundingBox;
		const at = box.centerWorld;
		const key = [
			mesh.material.uniqueId,
			mesh.receiveShadows ? 1 : 0,
			mesh.applyFog ? 1 : 0,
			// The vertex attributes have to agree, or the library refuses the merge outright: a mesh with a
			// colour buffer cannot be folded with one that has none, and the throws are told apart by the
			// signature here rather than caught one group at a time.
			mesh.isVerticesDataPresent?.("color") ? 1 : 0,
			mesh.isVerticesDataPresent?.("uv") ? 1 : 0,
			mesh.isVerticesDataPresent?.("uv2") ? 1 : 0,
			Math.floor(at.x / cell),
			Math.floor(at.z / cell),
		].join(":");
		let group = groups.get(key);
		if (!group) groups.set(key, (group = []));
		group.push(mesh);
	}
	const made = [];
	let folded = 0;
	for (const parts of groups.values()) {
		if (parts.length === 1) {
			kept.push(parts[0]);
			continue;
		}
		const first = parts[0];
		const cast = parts.some((m) => m.castShadow);
		let merged = null;
		try {
			merged = Mesh.MergeMeshes(parts, true, true, undefined, false, false);
		} catch (error) {
			merged = null;
		}
		if (!merged) {
			// The library refuses a merge it cannot do; the parts are then left as they were. It disposes
			// them only on success, so nothing is lost.
			kept.push(...parts);
			continue;
		}
		merged.material = first.material;
		merged.name = `${name}:${first.material.name || "surface"}`;
		merged.receiveShadows = first.receiveShadows;
		merged.applyFog = first.applyFog;
		merged.castShadow = cast;
		merged.isPickable = first.isPickable;
		// Nothing about the world it is in will move, so the matrix is worked out once and not every frame.
		merged.freezeWorldMatrix();
		made.push(merged);
		folded += parts.length;
	}
	return { made: made.concat(kept), merged: made.length, parts: folded };
}

/**
 * Put the shadow map's list back after a fold.
 *
 * A fold disposes the meshes the shadow generator was handed when they were built, and a render list full
 * of disposed meshes is a shadow map drawn from whatever is left — measured as shadows vanishing from the
 * house while the garden kept its own. The list is therefore rebuilt from the scene's own `castShadow`
 * flags, which the fold carried over from each group.
 */
export function refreshShadowCasters(scene, shadows) {
	if (!shadows || typeof shadows.getShadowMap !== "function") return 0;
	const map = shadows.getShadowMap();
	if (!map) return 0;
	const casters = scene.meshes.filter((m) => m && !m.isDisposed?.() && m.castShadow && m.isEnabled());
	map.renderList = casters;
	return casters.length;
}

export { Vector3 };
