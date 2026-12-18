import { fitShadows } from "./shadow-bounds.js";
// Render meshes are separate from the original pick, collision, lamp and damage lists.
// Each sliding door keeps its own transform. Transparent surfaces retain their draw order.
export function makeRenderBatches({ scene, villaParts, shadows, pool, pond, poolCube, launcher, camera }) {
	const { Mesh } = BABYLON;
	const shadow = shadows.getShadowMap();
	const house = new Set(villaParts);
	const casters = new Set(shadow.renderList);
	// The reflection list was built before the animals, weather and weapon
	// effects. Exclude moving water, the duck and objects with moving parents.
	const candidates = new Set([
		...villaParts,
		...pool.meshes,
		...pond.perches.map((p) => p.mesh),
		...(poolCube?.renderList || []),
	]);
	const sliding = (node) => /^(frontDoorLeft|frontDoorRight|backDoorSlide)$/.test(node?.name);
	const fixed = new Set();
	const solid = new Map(),
		colour = new Map();
	const copies = [];
	const group = (map, key, m) => {
		if (!map.has(key)) map.set(key, []);
		map.get(key).push(m);
	};
	for (const m of candidates) {
		const mat = m?.material;
		if (
			!mat ||
			m.isDisposed() ||
			!m.isVisible ||
			!m.isEnabled() ||
			m.visibility !== 1 ||
			m.getClassName() !== "Mesh" ||
			m.stir ||
			m.billboardMode ||
			m.hasInstances ||
			m.hasThinInstances ||
			m.skeleton ||
			m.morphTargetManager ||
			m.infiniteDistance ||
			m.alwaysSelectAsActiveMesh ||
			m.sourceMesh ||
			m.subMeshes.length !== 1 ||
			!m.getTotalIndices() ||
			!m.isVerticesDataPresent("normal") ||
			m.getTotalIndices() > 3 * 42000 ||
			mat.needAlphaBlendingForMesh(m) ||
			mat.disableDepthWrite ||
			mat.shadowDepthWrapper ||
			mat.fillMode !== 0 ||
			(m.parent && !sliding(m.parent) && !/^(deckChair|cheeseBoard|ravenStone)/.test(m.parent.name)) ||
			/^(duck|pondLily|pondRipple|streamWater|streamFoam|streamFall|sky|cloud|caustic)/.test(m.name)
		)
			continue;
		const world = m.computeWorldMatrix(true);
		if (world.determinant() <= 0 || m.nonUniformScaling) continue;
		if (!sliding(m.parent)) {
			fixed.add(m);
			m.freezeWorldMatrix();
		}
		const at = m.getBoundingInfo().boundingBox.centerWorld;
		const common = [
			sliding(m.parent) ? m.parent.uniqueId : 0,
			house.has(m),
			m.renderingGroupId,
			m.layerMask,
			m.sideOrientation,
			mat.backFaceCulling,
			mat.cullBackFaces,
			mat.sideOrientation,
			mat.zOffset,
			mat.zOffsetUnits,
		].join(":");
		const region = house.has(m) ? "house" : [Math.floor((at.x + 6) / 12), Math.floor((at.z + 6) / 12)].join("_");
		const alpha = mat.needAlphaTestingForMesh(m);
		const unique = [
			common,
			mat.uniqueId,
			m.applyFog,
			m.receiveShadows,
			m.useVertexColors,
			m.hasVertexAlpha,
			m.getVerticesDataKinds().sort().join(","),
			m.lightSources.map((l) => l.uniqueId).join(","),
		].join(":");
		group(colour, unique, m);
		if (!alpha) group(solid, [common, casters.has(m), region].join(":"), m);
		else group(solid, [unique, casters.has(m)].join(":"), m);
	}
	// The depth renderer and the shadow map need the same transformed positions and
	// normals. Keep UVs and the original material on alpha-tested leaf clusters.
	function depthCopy(parts) {
		const vertices = parts.reduce((n, m) => n + m.getTotalVertices(), 0);
		const indices = parts.reduce((n, m) => n + m.getTotalIndices(), 0);
		const p = new Float32Array(3 * vertices),
			n = new Float32Array(p.length);
		const ix = vertices >= 65536 ? new Uint32Array(indices) : new Uint16Array(indices);
		let start = 0,
			write = 0;
		for (const mesh of parts) {
			const pos = mesh.getVerticesData("position"),
				normal = mesh.getVerticesData("normal"),
				idx = mesh.getIndices();
			const w = mesh.getWorldMatrix().m;
			const s = 3 * start;
			for (let i = 0; i < pos.length; i += 3) {
				const x = pos[i],
					y = pos[i + 1],
					z = pos[i + 2],
					nx = normal[i],
					ny = normal[i + 1],
					nz = normal[i + 2];
				for (let j = 0; j < 3; j++) {
					p[s + i + j] = w[j] * x + w[4 + j] * y + w[8 + j] * z + w[12 + j];
					n[s + i + j] = w[j] * nx + w[4 + j] * ny + w[8 + j] * nz;
				}
			}
			for (let i = 0; i < idx.length; i++) ix[write++] = idx[i] + start;
			start += mesh.getTotalVertices();
		}
		const m = new Mesh("depth", scene);
		m.setVerticesData("position", p);
		m.setVerticesData("normal", n);
		m.setIndices(ix);
		return m;
	}
	fitShadows(shadows.getLight(), fixed);
	const lightPairs = [];
	function build(groups, depth) {
		const replacements = new Map();
		for (const parts of groups.values()) {
			if (parts.length < 2) continue;
			const first = parts[0],
				mat = first.material;
			const m = depth && !mat.needAlphaTestingForMesh(first) ? depthCopy(parts) : Mesh.MergeMeshes(parts, false, true);
			if (!m) continue;
			m.name = (depth ? "depth" : "surface") + ":" + mat.name;
			m.material = mat;
			m.layerMask = first.layerMask;
			m.sideOrientation = first.sideOrientation;
			m.applyFog = first.applyFog;
			m.receiveShadows = first.receiveShadows;
			m.useVertexColors = first.useVertexColors;
			m.hasVertexAlpha = first.hasVertexAlpha;
			m.renderingGroupId = first.renderingGroupId;
			m.isPickable = false;
			m.checkCollisions = false;
			if (sliding(first.parent)) {
				m.setParent(first.parent);
				m.computeWorldMatrix(true);
			} else m.freezeWorldMatrix();
			scene.removeMesh(m);
			// Only render passes receive these copies. Physics, picks and building
			// tools continue to use the untouched original meshes.
			if (!depth) {
				m._lightSources = first._lightSources;
				lightPairs.push([m, first]);
			}
			copies.push(m);
			for (const src of parts) replacements.set(src, m);
		}
		return replacements;
	}
	const paint = build(colour, false),
		distance = build(solid, true);
	function replace(list, replacements) {
		const result = [],
			seen = new Set();
		for (const src of list) {
			const m = replacements.get(src);
			if (!m) result.push(src);
			else if (!seen.has(m)) {
				seen.add(m);
				result.push(m);
			}
		}
		return result;
	}
	// The rocket disables individual pieces. Restore the original draw
	// lists for the damaged house until the visitor puts it back with R.
	const broken = () => !!launcher?.blown;
	function select(replacements) {
		let prev, cached, count;
		return (list) => {
			if (broken()) return list;
			if (list !== prev || list.length !== count) {
				prev = list;
				count = list.length;
				cached = replace(list, replacements);
			}
			return cached;
		};
	}
	const shadowList = select(distance);
	shadow.getCustomRenderList = (_, list) => shadowList(list);
	const flashlight = scene.getLightByName("flashlight");
	flashlight?.onEnabledStateChangedObservable.add(() => {
		for (const [m, first] of lightPairs) {
			m._lightSources = first._lightSources;
			m._markSubMeshesAsLightDirty(true);
		}
	});
	scene.onDisposeObservable.addOnce(() => {
		for (const m of copies) m.dispose();
	});
	const visible = select(paint);
	// A visible material group may span several depth groups, and the
	// same depth group may serve several materials. Draw each one once.
	const members = new Map();
	for (const [m, proxy] of paint) {
		if (!members.has(proxy)) members.set(proxy, new Set());
		members.get(proxy).add(distance.get(m) || m);
	}
	const set = new Set(),
		data = [];
	function forDepth(list, count) {
		set.clear();
		for (let i = 0; i < count; i++) {
			const m = list[i];
			const group = members.get(m);
			if (group) for (const part of group) set.add(part);
			else set.add(distance.get(m) || m);
		}
		data.length = 0;
		for (const mesh of set) {
			if (sliding(mesh.parent)) mesh.computeWorldMatrix();
			data.push(mesh);
		}
		return data;
	}
	const original = scene.getActiveMeshCandidates.bind(scene);
	let last, cached;
	scene.getActiveMeshCandidates = () => {
		const input = original();
		if (scene.activeCamera !== camera || camera.position.y < -1.5 || broken()) return input;
		const data = visible(input.data);
		if (last !== data) {
			last = data;
			cached = { data, length: data.length };
		}
		return cached;
	};
	return { forDepth, broken };
}
