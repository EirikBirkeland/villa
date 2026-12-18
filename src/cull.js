// Avoid world matrix and eight-corner bounds work on whole animals beyond
// the camera frustum. Their movement and sounds continue. Keep shadow,
// reflection, picking and instance bookkeeping on their normal paths.
export function cullGarden(scene, camera, creatures, koi, geckos) {
	const original = scene.getActiveMeshCandidates.bind(scene);
	const animals = [];
	const owner = new Map();
	for (const group of [
		creatures?.frogs,
		creatures?.turtles,
		creatures?.cats,
		creatures?.cockroaches,
		creatures?.butterflies,
		koi?.koi,
		geckos?.geckos,
	]) {
		for (const actor of group ?? []) {
			const { root } = actor;
			// Leave space for a fully extended pose and oversized previews.
			const radius = Math.max(1, 3 * Math.abs(actor.long ?? actor.scale ?? 0)) + Math.SQRT2 * (actor.range ?? 0);
			const animal = { root, radius, visible: true };
			animals.push(animal);
			for (const mesh of root.getChildMeshes()) owner.set(mesh, animal);
		}
	}

	const data = [],
		result = { data, length: 0 };
	scene.getActiveMeshCandidates = () => {
		const all = original();
		const planes = scene.frustumPlanes;
		if (scene.activeCamera !== camera || scene.skipFrustumClipping || !planes) return all;
		for (const animal of animals) {
			animal.visible = animal.root.isEnabled();
			if (!animal.visible || animal.root.parent) continue;
			for (let i = 0; i < 6; ++i) {
				if (planes[i].dotCoordinate(animal.root.position) <= -animal.radius) {
					animal.visible = false;
					break;
				}
			}
		}
		let count = 0;
		for (let i = 0; i < all.length; ++i) {
			const mesh = all.data[i];
			if (!mesh.isEnabled()) continue;
			if (
				(!mesh.isVisible || owner.get(mesh)?.visible === false) &&
				!mesh.hasInstances &&
				!mesh.isAnInstance &&
				!mesh.hasThinInstances &&
				!mesh.alwaysSelectAsActiveMesh &&
				!mesh.actionManager
			)
				continue;
			data[count++] = mesh;
		}
		data.length = result.length = count;
		return result;
	};
}
