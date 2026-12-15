// Swim in small time steps so a slow frame can still catch the moment the jaws close.
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const ease = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-rate * dt));
const angle = (radians) => Math.atan2(Math.sin(radians), Math.cos(radians));
const distance = (s, point) => Math.hypot(point.x - s.x, point.z - s.z);

// Inner corner of the widest submerged step in pool.js and enough space
// for the full tail sweep on either side of it.
const stepX = -1.7;
const stepZ = 5.325;
const room = 1.13;

function course(s) {
	const p = s.pool;
	const tank = p.swimMargin !== undefined || p.x1 - p.x0 < 6;
	// Coordinates relative to the centre. The narrow west turn stays north
	// of all three pool steps, including the lowest one at z = 5.325.
	const path = tank ? [
		[-0.8, -0.64], [-1.26, -0.14], [-1.1, 0.39], [-0.54, 0.64],
		[0.8, 0.64], [1.26, 0.14], [1.1, -0.39], [0.54, -0.64],
	] : [
		[-2.8, -1.24], [-3.62, -0.96], [-3.36, -0.55], [-1.65, -0.53],
		[-0.44, -0.64], [0.59, 0.58], [1.87, 1.16], [3.17, 0.97],
		[3.78, -0.05], [3.07, -1.03], [1.66, -1.26], [-0.47, -1.19],
	];
	return {
		tank,
		path: path.map(([x, z]) => ({ x: x + p.cx, z: z + p.cz })),
		direction: s.rand() < 0.5 ? -1 : 1,
		next: -1,
		kick: 0,
		rise: 0,
	};
}

// Pick up a circuit in front of the animal after a visit. Steer through
// the next point a little early so the body follows an arc around the bend.
function patrol(s) {
	const route = s.route;
	if (route.next < 0) {
		let best = Infinity;
		route.path.forEach((point, i) => {
			const d = distance(s, point);
			const bearing = Math.atan2(point.x - s.x, point.z - s.z);
			const score = d - Math.cos(bearing - s.yaw) * 1.26;
			if (d > 0.38 && score < best) {
				route.next = i;
				best = score;
			}
		});
	} else {
		if (distance(s, s.target) > (route.tank ? 0.36 : 0.48)) return;
		route.next = (route.next + route.path.length + route.direction) % route.path.length;
	}
	const waypoint = route.path[route.next];
	// Shift each pass slightly. Give the wider swimming pool more variation.
	const variation = route.tank ? 0.13 : waypoint.x < 0 ? 0.19 : 0.53;
	s.target = {
		x: waypoint.x + variation * (s.rand() - 0.5),
		z: waypoint.z + variation * (s.rand() - 0.5),
	};
}

// Leave enough water alongside a visitor to turn back into the basin.
// A visitor by the stairs or a corner can watch the shark swim past.
function visitor(p) {
	const feet = p.visitor && p.visitor();
	if (!feet || feet.y < p.waterY || feet.y > p.waterY + 0.52) return null;
	const x = clamp(feet.x, p.x0, p.x1);
	const z = clamp(feet.z, p.z0, p.z1);
	const gap = Math.hypot(feet.x - x, feet.z - z);
	if (!Number.isFinite(gap) || gap > 0.76) return null;
	const side = x === p.x0 || x === p.x1;
	if (side) {
		if (z < p.z0 + room || z > p.z1 - room) return null;
	} else if ((z !== p.z0 && z !== p.z1) || x < p.x0 + room || x > p.x1 - room) return null;
	if (x < stepX + room && z > stepZ - room) return null;
	return { x, z, feet, gap };
}

function leave(s, afterSnap) {
	s.state = afterSnap ? "sulk" : "cruise";
	s.left = afterSnap ? 2.6 + s.rand() * 1.6 : 1.6 + s.rand() * 2;
	s.going = afterSnap ? 0.81 : 0.57;
	s.wantDepth = afterSnap ? 0.76 : 0.38;
	s.wantOpen = 0;
	s.cooldown = afterSnap ? 8 + s.rand() * 7 : 4 + s.rand() * 3;
	s.route.next = -1;
	s.target = { x: s.pool.cx, z: s.pool.cz };
}

function behaviour(s, guest, dt, snoutWorld, strike) {
	const route = s.route;
	const p = s.pool;
	s.left -= dt;
	s.cooldown = Math.max(0, s.cooldown - dt);
	s.dread = Math.max(0, s.dread - dt);
	const gap = guest ? distance(s, guest) : Infinity;
	if (s.state === "hit") {
		s.wantOpen = 0;
		s.wantDepth = Math.max(0.4, s.depth + 0.3);
		s.going = 0.22;
		if (s.left > 0) return;
		leave(s, false);
		if (s.hits >= s.patience) {
			s.state = "sulk";
			s.left = 14 + s.rand() * 8;
			s.cooldown = 26 + s.rand() * 14;
			s.dread = 22 + s.rand() * 10;
			s.going = 0.385;
			s.wantDepth = 0.95 + s.rand() * 0.3;
			const feet = guest ? guest.feet : s;
			s.target = { x: p.cx + (feet.x < p.cx ? 3 : -3), z: p.cz - 0.78 };
		} else {
			s.left = 1.4 + s.rand() * 2;
			s.cooldown = 3 + s.rand() * 3;
			s.dread = 5 + s.rand() * 5;
			s.wantDepth = 0.4 + s.rand() * 0.4;
		}
	} else if (s.state === "sulk") {
		if (s.left <= 0) {
			s.state = "cruise";
			s.left = 0;
			route.next = -1;
		} else if (distance(s, s.target) < 0.55) patrol(s);
	} else if (s.state === "cruise") {
		patrol(s);
		if (s.left <= 0) {
			s.left = 2.4 + s.rand() * 4;
			s.going = (route.tank ? 0.34 : 0.46) + s.rand() * 0.23;
			s.wantDepth = s.rand() < 0.48 ? 0.048 + s.rand() * 0.1 : 0.32 + s.rand() * 0.53;
		}
		if (gap > 4.2 || gap < 1.01 || s.cooldown || s.dread) return;
		s.state = "coil";
		s.left = 2.2 + gap / 0.58;
		s.target = { x: guest.x, z: guest.z };
		s.wantDepth = 0.28 + s.rand() * 0.14;
		s.going = 0.68;
	} else if (s.state === "coil" || s.state === "lunge") {
		if (!guest || gap > 4.8 || s.left <= 0) return leave(s, false);
		s.target = { x: guest.x, z: guest.z };
		const alignment = Math.abs(angle(Math.atan2(guest.x - s.x, guest.z - s.z) - s.yaw));
		if (s.state === "coil") {
			s.wantOpen = 0.055;
			if (gap < 1.92) s.wantDepth = 0.14;
			if (gap > 1.36) return;
			if (guest.gap > 0.26) {
				// Watch a passerby, then let the next lap take us away.
				leave(s, false);
				s.cooldown = 11 + s.rand() * 7;
				return;
			}
			if (alignment > 0.49 || s.depth > 0.4 || s.rand() < 0.35) return leave(s, false);
			s.state = "lunge";
			s.left = 1.1;
			s.going = 1.45;
			s.wantDepth = -0.183;
			s.wantOpen = 0.94;
		} else if (alignment > 0.82 || guest.gap > 0.4) {
			leave(s, false);
		} else if (gap < 0.61) {
			s.state = "snap";
			s.left = 0.16;
			s.going = 0.08;
			s.wantOpen = 0;
		}
	} else if (s.state === "snap" && s.left <= 0) {
		const tip = snoutWorld();
		if (guest && guest.gap <= 0.26 && tip.y > p.waterY + 0.05) {
			const feet = guest.feet;
			if (Math.hypot(tip.x - feet.x, tip.y - feet.y, tip.z - feet.z) < 0.41) {
				strike(tip, 1);
				s.bites++;
			}
		}
		route.kick = 1.04;
		route.away = s.yaw;
		leave(s, true);
	}
}

// Project the swaying tail and nose onto each wall normal. Once a turn
// starts the tail needs more space than the tip that led the approach.
function clearance(n, nose) {
	const tangent = Math.sqrt(Math.max(0, 1 - n * n));
	return Math.max(nose, -0.96 * n + 0.45 * tangent + 0.033);
}

function advance(s, dt) {
	const p = s.pool;
	const route = s.route;
	// When the path crosses the steps, aim for clear water at their corner.
	const detour = !route.tank && (
		(s.x < -0.73 && s.target.z > 4.4) || (s.z > 4.42 && s.target.x < -0.73)
	);
	const heading = detour ? Math.atan2(-0.28 - s.x, 3.81 - s.z) :
		Math.atan2(s.target.x - s.x, s.target.z - s.z);
	const error = angle(heading - s.yaw);
	const attacking = s.state === "lunge" || s.state === "snap";
	const limit = attacking ? 1.67 : route.tank ? 1.17 : 1.48;
	s.turn = ease(s.turn, clamp(error * 2.9, -limit, limit), 6.1, dt);
	s.yaw += dt * s.turn;
	const bend = Math.min(1, Math.abs(error) / 1.47);
	const speed = s.going * (1 - 0.6 * bend);
	s.speed = ease(s.speed, speed, attacking ? 8.5 : 2.5, dt);
	const dx = Math.sin(s.yaw);
	const dz = Math.cos(s.yaw);
	// The upward rush loses its momentum against the surface, then the
	// shark drops back into the pool as it wheels around.
	let vx = dx * s.speed + s.shoveX;
	let vz = dz * s.speed + s.shoveZ;
	if (route.kick > 0) {
		vx -= route.kick * Math.sin(route.away);
		vz -= route.kick * Math.cos(route.away);
		route.kick = Math.max(0, route.kick - dt * 1.4);
	}
	s.shoveX *= Math.exp(-5 * dt);
	s.shoveZ *= Math.exp(-5 * dt);
	// A raised snout has a shorter horizontal reach. Give the turn
	// room again as the shark levels off after a visit.
	const nose = 0.57 - 0.06 * clamp(-s.root.rotation.x / 0.6, 0, 1);
	s.x = clamp(s.x + vx * dt, p.x0 + clearance(-dx, nose), p.x1 - clearance(dx, nose));
	s.z = clamp(s.z + vz * dt, p.z0 + clearance(-dz, nose), p.z1 - clearance(dz, nose));
	// Keep the whole tail sweep clear of the steps. Follow a round arc
	// about the corner so there is no abrupt change of direction there.
	if (!route.tank) {
		const east = Math.max(0, s.x - stepX);
		const north = Math.max(0, stepZ - s.z);
		const radius = Math.hypot(east, north);
		if (radius < room && radius > 0) {
			s.x += east * (room / radius - 1);
			s.z -= north * (room / radius - 1);
		}
	}

	const depth = clamp(s.wantDepth, -0.185, p.waterY - p.floorY - 0.415);
	const vertical = clamp((depth - s.depth) * 1.46, -0.204, 0.204);
	route.rise = ease(route.rise, vertical, 3.6, dt);
	if (attacking) {
		s.depth = Math.max(s.depth - dt * 0.92, ease(s.depth, depth, 7.6, dt));
		route.rise = 0;
	} else s.depth += dt * route.rise;
	const rotation = s.root.rotation;
	const pitch = attacking ? -0.645 : clamp(route.rise * 1.18, -0.21, 0.21);
	rotation.x = ease(rotation.x, route.tank ? pitch * 0.48 : pitch, attacking ? 7.6 : 3.3, dt);
	rotation.y = s.yaw;
	rotation.z = ease(rotation.z, -s.turn * (route.tank ? 0.067 : 0.145), 4, dt);
	s.root.position.set(s.x, p.waterY - s.depth - 0.116, s.z);
	s.open = ease(s.open, s.wantOpen, s.wantOpen > s.open ? 9 : 23, dt);
	s.phase += dt * Math.PI * 2 * (0.36 + s.speed * 0.78 + Math.abs(s.turn) * 0.14);

	s.wakeLeft -= dt;
	if (p.splash && s.depth < 0.17 && s.wakeLeft <= 0 && s.speed > 0.22) {
		s.wakeLeft = attacking ? 0.43 : 0.68 + s.rand() * 0.43;
		const offset = attacking ? 0.38 : -0.11;
		p.splash(s.x + dx * offset, s.z + dz * offset, {
			across: 0.16, span: attacking ? 1.46 : 0.87, show: attacking ? 0.48 : 0.23, life: 1.62,
		});
	}
}

export function swim(s, time, delta, snoutWorld, strike) {
	if (!s.route) s.route = course(s);
	const guest = s.route.tank ? null : visitor(s.pool);
	const steps = Math.max(1, Math.ceil(delta * 45));
	const dt = delta / steps;
	for (let i = 0; i < steps; i++) {
		if (dt > 0) behaviour(s, guest, dt, snoutWorld, strike);
		advance(s, dt);
	}
}
