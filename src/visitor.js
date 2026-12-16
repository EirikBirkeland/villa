import { almsRound } from "./alms.js";

/** The window he walks in, in villa hours, and the stretch of path he walks. */
const DAWN_FROM = 5.5;
const DAWN_TO = 6.9;
const PATH_FROM = 17.6; // by the house, where he comes round the corner
const PATH_TO = 26.6; // and on off the paving and into the boundary hedge, which closes over him

export function buildVisitor(scene, mats, { ground }) {
	const root = new BABYLON.TransformNode("dawnMonk", scene);
	const walk = almsRound(scene, root);
	root.setEnabled(false);

	let shown = 0; // 0 to 1, so he can settle in and out of being there rather than popping
	return {
		root,
		/** Where he is this frame, for a tool to look at: his hour's place on the path, and whether he is out. */
		state: { out: false, hour: 0, z: PATH_FROM, walk: 0 },
		animate(hour, delta) {
			const window = DAWN_TO - DAWN_FROM;
			const here = hour >= DAWN_FROM && hour <= DAWN_TO;
			const t = here ? (hour - DAWN_FROM) / window : 0;
			// A still frame has no delta, so there he simply stands where the hour puts him; without this the monk was
			// invisible in every `?still=1` picture, which is every picture taken of him.
			if (delta > 0) shown += Math.max(-delta * 2, Math.min(delta * 2, (here ? 1 : 0) - shown));
			else shown = here ? 1 : 0;
			const live = shown > 0.02;
			root.setEnabled(live);
			this.state.out = live;
			this.state.hour = hour;
			if (!live || !here) return;
			// He walks the whole way across the window and is into the hedge as it ends, so the path is empty again by the time
			// the sun is up. Both ends of that are measured: the paving stops at z 21.5 and the boundary hedge stands at z 26,
			// so the first version of this path, which ended at 21.2, had him fade away on open lawn four metres short of the
			// cover he was supposed to disappear into.
			const z = PATH_FROM + (PATH_TO - PATH_FROM) * t;
			// Transfer weight over the step from the paving to the lawn.
			let y = 0.12;
			if (ground) {
				y = 0;
				for (let offset = -5; offset <= 5; offset++) y += ground.heightAt(0, z + offset * 0.04) / 11;
			}
			root.position.set(0, y, z);
			this.state.z = +z.toFixed(2);
			this.state.walk = +walk(z - PATH_FROM, ground, y, z).toFixed(2);
		},
	};
}
