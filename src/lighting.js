// Babylon 9.30 on WebGL2. A light's uniform buffer only changes once per
// render id and specular setting. Its binding point can change every draw.
export function tuneLighting(scene, camera, shadows) {
	const engine = scene.getEngine();
	if (!engine.supportsUniformBuffers || engine.isWebGPU) return;
	const { PBRMaterial, ShadowGenerator, MaterialFlags } = BABYLON;
	const names = Array.from({ length: 16 }, (_, i) => "Light" + i);
	const sun = shadows.getLight();
	for (const light of scene.lights) {
		const buffer = light._uniformBuffer;
		if (!buffer?.useUbo || light.getTypeID() > 3) continue;
		const bind = light._bindLight;
		let sunId = -1,
			lastSlot = -1,
			map,
			matrix;
		light._bindLight = function (i, current, effect, spec, receive = true) {
			const id = current.getRenderId();
			if (
				i >= names.length ||
				current !== scene ||
				this.projectionTexture ||
				this.iesProfileTexture ||
				this._uniformBuffer !== buffer ||
				!buffer.isSync ||
				this._renderId !== id ||
				this._lastUseSpecular !== spec ||
				!buffer.getBuffer()
			) {
				bind.call(this, i, current, effect, spec, receive);
				return;
			}
			if (receive && current.shadowsEnabled && this.shadowEnabled && this._shadowGenerators) {
				if (
					this !== sun ||
					shadows.filter !== ShadowGenerator.FILTER_PCF ||
					scene.floatingOriginMode ||
					scene.activeCamera !== camera ||
					this.getShadowGenerator(camera)
				) {
					bind.call(this, i, current, effect, spec, receive);
					return;
				}
				if (sunId !== id || lastSlot !== i) {
					bind.call(this, i, current, effect, spec, receive);
					sunId = id;
					lastSlot = i;
					map = shadows.getShadowMapForRendering();
					matrix = shadows.getTransformMatrix();
					return;
				}
				// Different effects can use different slots. Always restore the sampler.
				effect.setMatrix("lightMatrix" + i, matrix);
				effect.setDepthStencilTexture("shadowTexture" + i, map);
			}
			effect.bindUniformBuffer(buffer.getBuffer(), names[i]);
		};
	}

	// Keep all the texture and light binding work in Babylon. For simple PBR
	// surfaces only, its frozen-material UBO path can skip replaying the fixed
	// texture transforms and 9 spherical harmonics on every switch. The colours
	// and lighting values edited by daylight, rain and paintDry remain live.
	for (const mat of scene.materials) {
		if (
			mat.constructor !== PBRMaterial ||
			!mat._useUBO ||
			mat.isFrozen ||
			mat.customShaderNameResolve ||
			mat._reflectionTexture ||
			mat._opacityTexture ||
			mat._ambientTexture ||
			mat._lightmapTexture ||
			mat._metallicTexture ||
			mat._reflectivityTexture ||
			mat._baseWeightTexture ||
			mat._baseDiffuseRoughnessTexture ||
			mat._metallicReflectanceTexture ||
			mat._reflectanceTexture ||
			mat._microSurfaceTexture ||
			mat.needAlphaBlending() ||
			mat.subSurface.isRefractionEnabled ||
			mat._onBindObservable?.hasObservers() ||
			/water|caustic|stream|pond|sala|koi|carp/i.test(mat.name)
		)
			continue;
		const full = mat.bindForSubMesh;
		const ubo = mat._uniformBuffer;
		const albedo = mat._albedoTexture,
			emissive = mat._emissiveTexture,
			bump = mat._bumpTexture;
		const unchanged = (texture) => {
			if (!texture) return () => true;
			const level = texture.level,
				index = texture.coordinatesIndex,
				flag = texture.getTextureMatrix().updateFlag;
			return () =>
				texture.level === level &&
				texture.coordinatesIndex === index &&
				texture.getTextureMatrix().updateFlag === flag;
		};
		const a = unchanged(albedo),
			b = unchanged(bump),
			e = unchanged(emissive);
		const env = scene.environmentTexture;
		const coeff = env?.sphericalPolynomial,
			envLevel = env?.level,
			ibl = scene.iblIntensity;
		const metallic = mat._metallic,
			roughness = mat._roughness;
		let updating = false,
			primed = false;
		mat.onBindObservable.add(() => {
			if (!updating) return;
			// PBRMaterial calls the observable immediately before ubo.update().
			ubo.updateColor3("vEmissiveColor", mat._emissiveColor);
			ubo.updateColor4("vAlbedoColor", mat._albedoColor, mat.alpha);
			ubo.updateFloat4(
				"vLightingIntensity",
				mat._directIntensity,
				mat._emissiveIntensity,
				mat._environmentIntensity * scene.environmentIntensity,
				mat._specularIntensity,
			);
		});
		mat.bindForSubMesh = function (world, mesh, sub) {
			const draw = sub._drawWrapper,
				d = draw.defines;
			const force = draw._forceRebindOnNextCall;
			if (!force && !scene.isCachedMaterialInvalid(this, draw.effect, mesh.visibility)) {
				return full.call(this, world, mesh, sub);
			}
			// First bind and all dirty or special draws stay on the normal path.
			const changed =
				force ||
				d.isDirty ||
				this.isFrozen ||
				!ubo.isSync ||
				scene.activeCamera !== camera ||
				scene._isInIntermediateRendering() ||
				scene._mirroredCameraPosition ||
				this._uniformBuffer !== ubo ||
				this._metallic !== metallic ||
				this._roughness !== roughness ||
				env !== scene.environmentTexture ||
				envLevel !== env?.level ||
				ibl !== scene.iblIntensity ||
				coeff !== env?.sphericalPolynomial ||
				!MaterialFlags.EmissiveTextureEnabled ||
				this._albedoTexture !== albedo ||
				this._emissiveTexture !== emissive ||
				this._bumpTexture !== bump ||
				!a() ||
				!b() ||
				!e() ||
				d.PREPASS ||
				d.NUM_BONE_INFLUENCERS ||
				d.NUM_MORPH_INFLUENCERS ||
				d.INSTANCES ||
				d.BAKED_VERTEX_ANIMATION_TEXTURE ||
				this._reflectionTexture;
			if (changed || !primed) {
				full.call(this, world, mesh, sub);
				// A full bind with different settings writes those settings to the
				// buffer. Restoring the originals requires one more full bind.
				primed = !changed;
				return;
			}
			// mustRebind is true here, so Babylon still refreshes lights, view and fog.
			this.checkReadyOnlyOnce = updating = true;
			try {
				full.call(this, world, mesh, sub);
			} finally {
				this.checkReadyOnlyOnce = updating = false;
			}
		};
	}
}
