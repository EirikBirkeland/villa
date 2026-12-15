// Optional evening calls from the borders and the banana plants. A phrase
// consists of a few short runs of wing strokes with silence in between.
import { randomGenerator } from "./noise.js";

function phrase(context, pitch, random) {
	const rate = context.sampleRate;
	const count = random() < 0.65 ? 2 : 3;
	const spacing = 0.28 + random() * 0.09;
	const length = (count - 1) * spacing + 0.2;
	const buffer = context.createBuffer(1, Math.ceil(rate * length), rate);
	const samples = buffer.getChannelData(0);
	const tempo = 0.029 + random() * 0.006;

	for (let chirp = 0; chirp < count; chirp++) {
		const pulses = 3 + Math.floor(3 * random());
		const frequency = pitch * (0.98 + random() * 0.04);
		const strength = (chirp === 0 ? 0.75 : 1) * (0.024 + random() * 0.012);
		for (let pulse = 0; pulse < pulses; pulse++) {
			const start = Math.floor((chirp * spacing + pulse * tempo) * rate);
			const width = Math.floor(tempo * (0.62 + random() * 0.2) * rate);
			const volume = strength * (0.62 + 0.38 * Math.sin(Math.PI * (pulse + 0.5) / pulses));
			let phase = 0;
			for (let $_ = 0; $_ < width; $_++) {
				const t = $_ / width;
				const speed = 1.03 - 0.055 * t + 0.06 * (random() - 0.5);
				phase += 2 * Math.PI * frequency * speed / rate;
				const envelope = Math.sin(Math.PI * t) ** 2 * (1.4 - t);
				samples[start + $_] = volume * envelope * (Math.sin(phase) + 0.085 * Math.sin(2 * phase));
			}
		}
	}
	return buffer;
}

const range = 10;
function sing(sound, plant, random) {
	const context = sound.context;
	const source = context.createBufferSource();
	source.buffer = phrase(context, plant.pitch, random);
	const pan = context.createPanner();
	pan.distanceModel = "linear";
	pan.refDistance = 1.5;
	pan.maxDistance = range;
	pan.positionX.value = plant.x;
	pan.positionY.value = 0.48;
	pan.positionZ.value = plant.z;
	source.connect(pan);
	sound.connectToMaster(pan);
	source.onended = () => {
		source.disconnect();
		pan.disconnect();
	};
	source.start();
}

export function buildCrickets(camera, sound) {
	// A separate clock and random sequence leave the residents' calls alone.
	const random = randomGenerator(173);
	const plants = [
		{ x: 6.9, z: 8.5, pitch: 2740, wait: 1.3 },
		{ x: -7, z: 6.6, pitch: 3140, wait: 3.6 },
		{ x: 7.2, z: 17.8, pitch: 2560, wait: 5.2 },
		{ x: -7.4, z: 17.6, pitch: 2930, wait: 2.1 },
	];
	return function update(hour, delta) {
		if (!sound.ready || sound.muted || (hour >= 5.5 && hour < 18)) return;
		const { x, y, z } = camera.position;
		for (const plant of plants) {
			plant.wait -= Math.min(delta, 0.1);
			if (plant.wait > 0) continue;
			plant.wait = 6 + 12 * random();
			if (Math.hypot(x - plant.x, y - 0.48, z - plant.z) < range) sing(sound, plant, random);
		}
	};
}
