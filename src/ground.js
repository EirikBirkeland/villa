// Where the visitor's feet go.
//
// Every floor in the Villa is a flat rectangle, so the visitor is set down on top of one instead
// of being handed to a collision engine. The engine takes its steps per frame, not per second, and
// this Villa is often drawn at a dozen frames a second: with a metre of travel in one step a person
// walks through the paving and drops out of the world. Here the ground simply holds them.
//
// The floors and walls are read off the scene's own meshes — whatever was built as solid ground is
// found here — so these heights cannot drift away from the geometry.

const RADIUS = 0.32; // how thick the visitor is, in metres

/**
 * Reads the scene once and returns { heightAt, free }.
 * `water` is a list of rectangles [x0, x1, z0, z1] to keep off — the pool.
 */
export function makeGround(scene, water = [], stream = null) {
	const floors = [];
	const walls = [];
	const { slidingDoors = [] } = scene;

	for (const mesh of scene.meshes) {
		if (!mesh.checkCollisions || !mesh.isEnabled()) continue;
		mesh.computeWorldMatrix(true);
		const box = mesh.getBoundingInfo().boundingBox;
		const min = box.minimumWorld;
		const max = box.maximumWorld;
		if (!isFinite(min.x) || !isFinite(max.y)) continue;
		const height = max.y - min.y;
		if (height <= 0.75 && max.y > -0.01) {
			// flat and level with the ground or just above it: something to stand on
			floors.push({ x0: min.x, x1: max.x, z0: min.z, z1: max.z, top: max.y });
		} else if (height > 0.3) {
			// tall enough to walk into
			// Kept as the mesh's own box with a flag, so `free` can be asked for a width other than the visitor's.
			walls.push({ x0: min.x, x1: max.x, z0: min.z, z1: max.z, pad: true });
		}
	}

	for (const rect of water) {
		walls.push({ x0: rect[0], x1: rect[1], z0: rect[2], z1: rect[3] });
	}

	// A wall made of a mesh is thickened by half the width of whoever is asking; the water's rectangles are not.
	const inside = (rect, x, z, radius) => {
		const pad = rect.pad ? radius : 0;
		return x > rect.x0 - pad && x < rect.x1 + pad && z > rect.z0 - pad && z < rect.z1 + pad;
	};

	return {
		floors: floors.length,
		walls: walls.length,

		/** How high the ground is under a point: the highest floor there, or the lawn. */
		heightAt(x, z) {
			const bank = stream && stream.footingAt(x, z);
			let top = bank ? bank.height : 0;
			for (const floor of floors) {
				if (x > floor.x0 && x < floor.x1 && z > floor.z0 && z < floor.z1 && floor.top > top) top = floor.top;
			}
			return top;
		},

		/**
		 * Whether a person may stand at a point: no wall, no water. `radius` is half the width of whoever asks: the
		 * visitor's by default, and a cat asks for its own, which is how it can go through the sala's narrow door.
		 */
		free(x, z, radius = RADIUS) {
			for (const door of slidingDoors) {
				if (door.blocks(x, z, radius)) return false;
			}
			for (const wall of walls) {
				if (inside(wall, x, z, radius)) return false;
			}
			return true;
		},

		/**
		 * The nearest point a person may stand at, searched outwards from a point they are not allowed to be at.
		 *
		 * Why this is needed. The walk asks `free` of the place a step would END, one step at a time. Inside a
		 * keep-off rectangle every one of those places is inside the same rectangle, so no step is ever allowed and a
		 * visitor standing in one can never take a step toward its edge — they are held, however long W is pressed.
		 * Measured: a visitor who flies out over the western tree belt and taps space to come down is left at
		 * (-19.4, 11.6), where `free` is false and the nearest point the garden will take them is 1.5 m away, and
		 * they walk 0.00 m north, south, east and west. Flying is what puts them there: on the wing the keep-off
		 * rectangles are let go of on purpose, so the belt is somewhere a visitor can reach and then be stuck in.
		 *
		 * The search widens in steps and stops at the first ring that holds a standable point, so the usual answer is
		 * found on the first or second ring rather than by scanning the whole garden. It answers null only when there
		 * is nothing within 80 m, which is well past the hedge.
		 */
		nearestFree(x, z, radius = RADIUS) {
			if (this.free(x, z, radius)) return { x, z, distance: 0 };
			for (let reach = 0.5; reach <= 80; reach *= 2) {
				// The step grows with the ring, so a far ring is not paid for with a hundred thousand questions.
				const step = Math.max(0.5, reach / 6);
				let best = null;
				for (let dx = -reach; dx <= reach; dx += step) {
					for (let dz = -reach; dz <= reach; dz += step) {
						// Only the band between this reach and the last one, so nearer rings are not walked over twice.
						const adx = Math.abs(dx), adz = Math.abs(dz);
						if (Math.max(adx, adz) < reach - step) continue;
						const px = x + dx, pz = z + dz;
						if (!this.free(px, pz, radius)) continue;
						const distance = Math.hypot(dx, dz);
						if (!best || distance < best.distance) best = { x: px, z: pz, distance };
					}
				}
				if (best) return best;
			}
			return null;
		},
	};
}
