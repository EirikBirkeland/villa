// House geckos on the villa walls. Local X follows the wall, Z goes
// up it and Y points out. Only the feet leave that plane in a scuttle.
import { randomGenerator } from "./noise.js";
import { buildGeckoBody } from "./gecko-model.js";
export { buildGeckoBody };

const { TransformNode, Vector3 } = BABYLON;
const GECKO_CM = 16.6;
const SHY_M = 1.25;

function makeGecko(scene, mats, spot, tag) {
	const long = (spot.cm ?? GECKO_CM) / 100;
	const rand = randomGenerator((spot.seed || 7) * 31 + tag);
	const face = new Vector3(spot.face[0], spot.face[1], spot.face[2]);
	const up = new Vector3(0, 1, 0);
	// A right-handed set: with these three as the local axes, the animal's back stands off the wall and its
	// head runs up it. Worked out once here and never looked at again.
	const right = Vector3.Cross(face, up);

	const mount = new TransformNode(`gecko${tag}`, scene);
	mount.position.set(spot.x, spot.y, spot.z);
	mount.rotation = Vector3.RotationFromAxis(right, face, up);

	const { body, head, pose } = buildGeckoBody(scene, mats, { long, tag, parent: mount });

	const g = {
		tag,
		root: mount,
		body,
		head,
		pose,
		range: spot.range ?? long*2.4,
		gait: 0,
		walk: 0,
		rand,
		face,
		right,
		up,
		base: { x: spot.x, y: spot.y, z: spot.z },
		// Where it has got to along the wall, in metres: `u` along the wall and `v` up it.
		u: 0,
		v: 0,
		heading: rand() * Math.PI * 2,
		state: "sit",
		left: 0.4 + rand() * 2,
		going: 0,
		called: 0,
		nod: 0,
		// A quick glance around during the long waits between runs.
		glanceIn: 2 + rand()*6,
		glance: 0,
		// The breathing: a slow sine, one phase per animal so a wall of four does not breathe in company.
		breath: rand() * 6.28,
		hides: 0,
		long,
		soundAt: { x: spot.x, y: spot.y, z: spot.z },
	};
	body.rotation.y = Math.PI*0.5 - g.heading;
	mount.setEnabled(false);
	return g;
}

/** One animal's next few seconds: sit, scuttle a short way, sit. */
function creep(g, time, delta, night, visitor) {
	const near = visitor ? Math.hypot(visitor.x - g.soundAt.x, visitor.y - g.soundAt.y, visitor.z - g.soundAt.z) : Infinity;
	g.left -= delta;
	g.nod = Math.max(0, g.nod - delta * 2.2);

	if (g.state === "sit") {
		if (g.left <= 0) {
			if (near < SHY_M && g.hides < 2) {
				// A boot close under the wall: make for high ground. Two attempts only, so a person standing
				// under a gecko cannot drive it off the wall and out of the scene for the evening.
				g.hides++;
				g.heading = Math.PI * 0.5 + (g.rand() - 0.5) * 0.8; // up the wall
				g.going = 0.34;
			} else if (g.rand() < 0.34) {
				g.heading += (g.rand() - 0.5) * 2.4;
				g.going = 0.13 + g.rand() * 0.1;
			} else {
				g.left = 0.8 + g.rand() * 6;
				return;
			}
			g.state = "scuttle";
			g.left = 0.3 + g.rand() * 0.5;
		}
		// The call. Only at night — a gecko that pipes in the daylight is a clock that has not been wound — and
		// never two at once from the same animal.
		if (night && g.called <= 0 && g.nod <= 0) {
			g.called = 8 + g.rand() * 18;
			if (g.soundPlay) g.soundPlay(g);
			g.nod = 0.4;
		}
	} else {
		// The scuttle: quick, and with a stutter in the middle, because lizards do not glide, they go.
		const step = g.going * delta;
		g.u += Math.cos(g.heading) * step;
		g.v += Math.sin(g.heading) * step;
		// The wall has a limit, and so does the lamp's reach: kept inside a hand's width of where it was put.
		const lim = g.range;
		if (Math.abs(g.u) > lim || g.v > lim || g.v < -lim) {
			g.heading += Math.PI;
			g.u = Math.max(-lim, Math.min(lim, g.u));
			g.v = Math.max(-lim, Math.min(lim, g.v));
		}
		g.body.position.set(g.u,0,g.v);
		g.gait += step / (g.long * 0.22) * Math.PI * 2;
		if (g.left <= 0) {
			g.state = "sit";
			g.left = 0.5 + g.rand() * 4;
			if (g.rand() < 0.3) g.left += 2 + g.rand() * 4;
		}
	}
	const turn = Math.PI*0.5 - g.heading - g.body.rotation.y;
	g.body.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-delta*21));
	g.breath += delta*1.93;
	g.walk += ((g.state === "scuttle" ? 1 : 0) - g.walk)*(1-Math.exp(-delta*22));
	g.glanceIn -= delta;
	if (g.glanceIn <= 0) {
		g.glance = 1;
		g.glanceIn = 2.5 + g.rand()*7;
	}
	g.glance = Math.max(0,g.glance-delta*0.92);
	g.called = Math.max(0, g.called - delta);
	// The sound's place follows the animal, not the spot it started from.
	g.soundAt.x = g.base.x + g.right.x * g.u + g.up.x * g.v;
	g.soundAt.y = g.base.y + g.right.y * g.u + g.up.y * g.v + g.long * 0.2;
	g.soundAt.z = g.base.z + g.right.z * g.u + g.up.z * g.v;
}

export function buildGeckos(scene, mats, { spots = [], sound = null } = {}) {
	const geckos = spots.map((spot, i) => {
		const g = makeGecko(scene, mats, spot, i + 1);
		g.soundPlay = sound ? (who) => sound.play("gecko", who.soundAt, 1) : null;
		return g;
	});
	let night = false;
	let visitor = null;

	return {
		geckos,
		get count() {
			return geckos.length;
		},
		get abroad() {
			return night;
		},
		night(isNight2) {
			night = isNight2;
			for (const g of geckos) {
				g.root.setEnabled(night);
				// Out of hiding when the light goes: they come back to the same patch of wall they were on.
				if (!night) g.hides = 0;
			}
		},
		/** The visitor's place, so the animals can be shy about it. */
		visit(at) {
			visitor = at;
		},
		animate(time, delta, inView) {
			if (!night) return;
			for (const g of geckos) {
				creep(g, time, delta, night, visitor);
				// The call follows the body, even when the wall is behind the visitor.
				if (inView && !inView(g.root.position, Math.SQRT2 * g.range + g.long)) continue;
				g.pose(time, g.walk, g.gait, g.breath, g.nod, Math.sin(g.glance * Math.PI) * Math.cos(g.tag));
			}
		},
	};
}
