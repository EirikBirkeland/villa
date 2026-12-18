// A slow frame while a shader compiles should not choose the limit for a walk.
// Measure browser callbacks as well as completed draws so a cap can rise again.
const rates = [60, 90, 120, Infinity];

export function automaticRate() {
	let tier = 3,
		slow = 0,
		fast = 0;
	return function sample(callbacksPerSecond, framesPerSecond, meanWork) {
		const limit = rates[tier];
		const capacity = Math.min(callbacksPerSecond, 1000 / meanWork);
		const falling = limit === Infinity ? framesPerSecond < 125 : framesPerSecond < limit * 0.94;
		const next = tier === 2 ? 135 : rates[tier + 1];
		slow = falling ? slow + 1 : 0;
		fast = !falling && capacity >= next * 0.99 ? fast + 1 : 0;
		if (slow >= 2 && tier > 0) {
			tier = Math.min(tier - 1, framesPerSecond >= 115 ? 2 : framesPerSecond >= 86 ? 1 : 0);
			slow = fast = 0;
		} else if (fast >= 3 && tier < 3) {
			tier++;
			slow = fast = 0;
		}
		return rates[tier];
	};
}

// Babylon applies maxFPS before beginFrame, so getDeltaTime measures the
// whole interval between draws and the simulation keeps real time.
export function setFrameRate(engine, choice) {
	if (choice === "max") return;
	if (["60", "90", "120"].includes(choice)) {
		engine.maxFPS = Number(choice);
		return;
	}
	const sample = automaticRate();
	let start, previous, previousWork;
	let callbacks = 0,
		frames = 0,
		work = 0,
		drawIntervals = 0;
	engine.customAnimationFrameRequester = {
		cancelAnimationFrame: (id) => window.cancelAnimationFrame(id),
		requestAnimationFrame(callback) {
			return window.requestAnimationFrame((time) => {
				const before = performance.now();
				const id = engine.frameId;
				callback(time);
				// Count the interval after each draw. Skips can get callbacks at the
				// display rate even when drawing costs more than a refresh interval.
				const duration = id !== engine.frameId ? performance.now() - before : undefined;
				if (start === undefined || time - start > 2000) {
					start = time;
					callbacks = frames = work = drawIntervals = 0;
				} else {
					callbacks++;
					if (previousWork !== undefined) {
						frames++;
						work += previousWork;
						drawIntervals += time - previous;
					}
				}
				previous = time;
				previousWork = duration;
				const elapsed = time - start;
				if (elapsed < 1000 || !frames) return;
				const limit = sample(
					(callbacks * 1000) / elapsed,
					(frames * 1000) / elapsed,
					Math.max(work, drawIntervals) / frames,
				);
				engine.maxFPS = limit === Infinity ? undefined : limit;
				start = time;
				callbacks = frames = work = drawIntervals = 0;
			});
		},
	};
}
