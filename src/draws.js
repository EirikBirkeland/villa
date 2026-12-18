// Villa uses Babylon 9.30. Keep live camera, shader parameters, mesh uniforms, animation
// and frustum checks. Reuse the shader choice only while Babylon reports clean defines.
export function tuneDraws(scene, camera, shadows) {
	const engine = scene.getEngine();
	if (engine.isWebGPU || engine.version < 2) return;
	const { PBRMaterial, StandardMaterial } = BABYLON;
	function clipped(x) {
		return x.clipPlane || x.clipPlane2 || x.clipPlane3 || x.clipPlane4 || x.clipPlane5 || x.clipPlane6;
	}
	function sameLights(a, b, limit) {
		const aa = a.lightSources,
			bb = b.lightSources;
		const n = Math.min(aa.length, limit);
		if (n !== Math.min(bb.length, limit) || a.receiveShadows !== b.receiveShadows) return false;
		for (let i = 0; i < n; ++i) if (aa[i] !== bb[i]) return false;
		return true;
	}
	let lastMesh,
		lastId = -1,
		lastMaterial;
	for (const mat of scene.materials) {
		if (mat.constructor !== PBRMaterial && mat.constructor !== StandardMaterial) continue;
		const fullReady = mat.isReadyForSubMesh;
		mat.isReadyForSubMesh = function (mesh, sub, instances = false) {
			const draw = sub._drawWrapper,
				d = draw.defines;
			// Frame-dependent defines in PrepareDefinesForFrameBoundValues.
			if (
				draw._wasPreviouslyReady &&
				draw.effect &&
				d?.isDirty === false &&
				!this.checkReadyOnEveryCall &&
				draw._wasPreviouslyUsingInstances === !!instances &&
				d.THIN_INSTANCES === mesh.hasThinInstances &&
				d.DEPTHPREPASS === !engine.getColorWrite() &&
				d.CAMERA_PERSPECTIVE &&
				scene.activeCamera === camera &&
				camera.mode === 0 &&
				!clipped(scene) &&
				!clipped(this) &&
				!d.CLIPPLANE &&
				!d.CLIPPLANE2 &&
				!d.CLIPPLANE3 &&
				!d.CLIPPLANE4 &&
				!d.CLIPPLANE5 &&
				!d.CLIPPLANE6 &&
				!scene._isInIntermediateRendering()
			) {
				d._renderId = scene.getRenderId();
				return true;
			}
			return fullReady.call(this, mesh, sub, instances);
		};
		if (mat.constructor !== PBRMaterial || !mat._useUBO) continue;
		// Babylon sorts opaque meshes by material. Adjacent meshes with the same lights,
		// effect and visibility can reuse the scene, material and light bindings.
		const fullBind = mat.bindForSubMesh;
		mat.bindForSubMesh = function (world, mesh, sub) {
			const draw = sub._drawWrapper,
				d = draw.defines;
			if (
				lastId === scene.getRenderId() &&
				lastMaterial === this &&
				!draw._forceRebindOnNextCall &&
				!scene.isCachedMaterialInvalid(this, draw.effect, mesh.visibility) &&
				!d.PREPASS &&
				!d.OBJECTSPACE_NORMALMAP &&
				!d.INSTANCES &&
				!d.NUM_BONE_INFLUENCERS &&
				!d.NUM_MORPH_INFLUENCERS &&
				!d.BAKED_VERTEX_ANIMATION_TEXTURE &&
				!this._vertexPullingMetadata &&
				sameLights(lastMesh, mesh, this.maxSimultaneousLights)
			) {
				mesh.getMeshUniformBuffer().bindToEffect(draw.effect, "Mesh");
				mesh.transferToEffect(world);
				this._afterBind(mesh, draw.effect, sub);
				return;
			}
			fullBind.call(this, world, mesh, sub);
			lastMaterial = this;
			lastMesh = mesh;
			lastId = scene.getRenderId();
		};
	}
	{
		function cacheAux(renderer, shadow) {
			if (!renderer) return;
			const full = renderer.isReady;
			const map = shadow ? renderer.getShadowMap() : renderer.getDepthMap();
			const filter = renderer.filter,
				bias = !!renderer.normalBias;
			const checked = new WeakMap();
			renderer.isReady = function (sub, instances, transparent) {
				const mesh = sub.getMesh(),
					mat = mesh.material;
				const draw = sub._getDrawWrapper();
				if (
					engine.currentRenderPassId === map.renderPassId &&
					!instances &&
					!transparent &&
					mat &&
					!mesh.skeleton &&
					!mesh.morphTargetManager &&
					!mesh.bakedVertexAnimationManager &&
					!mesh._internalAbstractMeshDataInfo._materialForRenderPass &&
					!mat.shadowDepthWrapper &&
					!mat.disableDepthWrite &&
					!mat.pointsCloud &&
					!mat.needAlphaTestingForMesh(mesh) &&
					!mat.needAlphaBlendingForMesh(mesh) &&
					!clipped(scene) &&
					!clipped(mat) &&
					(!shadow || (renderer.filter === filter && !!renderer.normalBias === bias))
				) {
					const prev = checked.get(sub);
					if (
						prev &&
						prev.effect === draw?.effect &&
						prev.mat === mat &&
						prev.geo === mesh.geometry &&
						prev.nonuniform === mesh.nonUniformScaling &&
						draw.effect.isReady()
					) {
						if (shadow) this._opacityTexture = null;
						return true;
					}
					if (full.call(this, sub, instances, transparent)) {
						checked.set(sub, {
							effect: sub._getDrawWrapper().effect,
							mat,
							geo: mesh.geometry,
							nonuniform: mesh.nonUniformScaling,
						});
						return true;
					}
					return false;
				}
				checked.delete(sub);
				return full.call(this, sub, instances, transparent);
			};
		}
		cacheAux(shadows, true);
		cacheAux(scene._depthRenderer?.[camera.uniqueId], false);
	}
}
