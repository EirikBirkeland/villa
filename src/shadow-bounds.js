// A directional shadow follows the sun. Its projection still fits every
// original caster box, even when several objects share a single draw.
// Keep the fixed corners together and read moving boxes as they change.
export function fitShadows(light, fixed) {
	const engine = light.getScene().getEngine();
	let previous, count, corners, moving;
	light.customProjectionMatrixBuilder = (view, list, result) => {
		if (previous !== list || count !== list.length) {
			previous = list;
			count = list.length;
			moving = [];
			const points = [];
			for (const mesh of list) {
				if (!fixed.has(mesh)) {
					moving.push(mesh);
					continue;
				}
				for (const p of mesh.getBoundingInfo().boundingBox.vectorsWorld) points.push(p.x, p.y, p.z);
			}
			corners = Float64Array.from(points);
		}
		const m = view.m;
		let left = Infinity,
			right = -Infinity,
			top = -Infinity,
			bottom = Infinity;
		function include(x, y, z) {
			const u = x * m[0] + y * m[4] + z * m[8] + m[12];
			const v = x * m[1] + y * m[5] + z * m[9] + m[13];
			if (u < left) left = u;
			if (u > right) right = u;
			if (v < bottom) bottom = v;
			if (v > top) top = v;
		}
		for (let i = 0; i < corners.length; i += 3) include(corners[i], corners[i + 1], corners[i + 2]);
		for (const mesh of moving) {
			for (const p of mesh.getBoundingInfo().boundingBox.vectorsWorld) include(p.x, p.y, p.z);
		}
		const dx = (right - left) * light.shadowOrthoScale;
		const dy = (top - bottom) * light.shadowOrthoScale;
		const near = light.shadowMinZ,
			far = light.shadowMaxZ;
		BABYLON.Matrix.OrthoOffCenterLHToRef(
			left - dx,
			right + dx,
			bottom - dy,
			top + dy,
			engine.useReverseDepthBuffer ? far : near,
			engine.useReverseDepthBuffer ? near : far,
			result,
			engine.isNDCHalfZRange,
		);
	};
}
