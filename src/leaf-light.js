// A single projection stretches foliage into streaks where the side of a
// thicket turns parallel to it. Project onto whichever plane faces the patch.
const hedgeUV = `
#if defined(LEAF_HEDGE) && defined(VERTEXCOLOR)
	vec3 face = abs(cross(dFdx(vPositionW), dFdy(vPositionW)));
	vec3 p = vPositionW / 1.32;
	vec2 leafUV = face.x > face.z ? p.zy : p.xy;
	if (face.y > max(face.x, face.z)) leafUV = p.xz;
	#undef vAlbedoUV
	#undef vEmissiveUV
	#define vAlbedoUV leafUV
	#define vEmissiveUV leafUV
#endif
`;

// The garden uses U along the midrib of both palm and banana blades. Their
// vertex colours carry the age and position of each leaf, even in a merged bed.
class LeafLight extends BABYLON.MaterialPluginBase {
	constructor(material, blade) {
		super(material, "LeafLight", 210, { LEAF_BLADE: false, LEAF_HEDGE: false }, true, true);
		this.blade = blade;
		this.hedge = material.name === "bushEdge";
	}

	// Distinguish these variants even when Babylon shares the compiled shaders.
	prepareDefines(defines) {
		defines.LEAF_BLADE = this.blade;
		defines.LEAF_HEDGE = this.hedge;
	}

	getCustomCode(stage) {
		if (stage !== "fragment") return null;
		return {
			CUSTOM_FRAGMENT_MAIN_BEGIN: hedgeUV,
			CUSTOM_FRAGMENT_DEFINITIONS: `
				vec3 leafColour(vec3 pigment, float fresh) {
					vec3 jade = pigment * vec3(0.68, 0.71, 1.04) + pigment.g * vec3(0.04, 0.0, 0.15);
					vec3 gold = pigment * vec3(1.14, 1.09, 0.9) + pigment.g * vec3(0.135, 0.0, 0.025);
					return mix(jade, gold, fresh);
				}
			`,
			CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
				float fresh = 0.1;
				#ifdef VERTEXCOLOR
					fresh += 0.33 * smoothstep(0.65, 1.35, vColor.r);
				#endif
				#if defined(LEAF_BLADE) && defined(ALBEDO)
					fresh += 0.49 * smoothstep(0.36, 1.0, vAlbedoUV.x);
				#endif
				surfaceAlbedo = leafColour(surfaceAlbedo, fresh);
			`,
			CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
				finalEmissive = leafColour(finalEmissive, fresh);
				#ifdef VERTEXCOLOR
					finalEmissive *= clamp(vColor.g + 0.12, 0.62, 1.12);
				#endif
			`,
		};
	}
}

export function tuneLeaves(mats) {
	for (const material of [mats.palmLeaf, mats.bananaLeaf]) {
		new LeafLight(material, true);
		// Replace some of the constant fill with light through the back of
		// each blade. Babylon applies the lamp colour and its cast shadows.
		material.emissiveColor.scaleInPlace(0.6);
		const layer = material.subSurface;
		layer.isTranslucencyEnabled = true;
		layer.legacyTranslucency = true; // the transmitted light keeps the blade texture
		layer.translucencyIntensity = 0.265;
		layer.translucencyColor = new BABYLON.Color3(1.0, 0.86, 0.44);
	}
	for (const material of [mats.bush, mats.bushEdge, mats.bushLeaf, mats.hedge, mats.hedgeCrest, mats.jungle, mats.tuft]) {
		new LeafLight(material, false);
	}
}
