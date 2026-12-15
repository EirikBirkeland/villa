import { buildFlyingFox } from "./flying-fox.js";

// The flight lasts sixteen seconds. The dip is over the open pool and both
// approaches clear the palms and the sala roof. Face along the tangent.
const crossing = 8;
function fly(fox, seconds, direction) {
	const x = (seconds - crossing) * 7 * direction;
	const slope = Math.exp(-x * x / 196);
	// Start and finish among the trees beyond the garden wall.
	const beyond = Math.max(0, Math.abs(x) - 36);
	const y = 3.65 + 12 * (1 - slope) - 0.026 * beyond * beyond;
	const z = 6 + 4.2 * Math.sin(x / 13);
	const rise = 24 * x * slope / 196 - 0.052 * beyond * Math.sign(x);
	const turn = 4.2 * Math.cos(x / 13) / 13;
	const bank = 0.13 * Math.sin(x / 13);
	fox.root.position.set(x, y, z);
	fox.root.rotation.set(
		-Math.atan2(direction * rise, Math.hypot(1, turn)),
		Math.atan2(direction, direction * turn),
		-direction * bank,
	);
	fox.pose(seconds + 1.1);
}

export function buildDusk(scene, mats, { preview, still }) {
	let fox = null;
	let decided = false;
	let seconds = null;
	let direction = 1;

	return function update(hour, delta, wetness) {
		const dusk = hour >= 18 && hour < 19.25;
		if (!dusk) decided = false;
		if (seconds === null) {
			if (preview) {
				seconds = still ? crossing : 3;
			} else {
				// One chance per evening, even when the clock is held at sunset.
				if (still || !dusk || decided) return;
				decided = true;
				if (wetness > 0.6 || Math.random() >= 0.3) return;
				direction = Math.random() < 0.5 ? 1 : -1;
				seconds = -Math.random() * 5;
			}
		}
		if (!still) seconds += Math.min(delta, 0.1);
		if (seconds < 0) return;
		if (seconds >= 2 * crossing) {
			fox.root.setEnabled(false);
			seconds = null;
			return;
		}
		if (!fox) fox = buildFlyingFox(scene, mats);
		if (!fox.root.isEnabled()) fox.root.setEnabled(true);
		fly(fox, seconds, direction);
	};
}
