// The Museum of Living Things: a hall under the garden with every animal the Villa keeps, in a case.
//
// WHY IT IS HERE. The Villa has nine kinds of animal in it now — a shark in the pool, four koi in the pond,
// five frogs on its stones, three cockroaches on the paving, three butterflies over the water, two
// fireflies in the dark, four geckos on the walls, a raven on the ridge and a duck that is a toy — and
// every one of them was placed to be *found*: out at a distance, against a colour it stands off, in a
// corner a visitor walks to. That is the right rule for a garden and a poor one for looking: you cannot
// study what you have to hunt for, and no two of them are ever in the same picture. So they are gathered,
// one to a case, at a metre's distance, under a lamp, with a plate that says what it is. The garden keeps
// every one of them: these are built again here and nothing upstairs is moved or switched off.
//
// WHY UNDER THE GARDEN. The master asked for a hidden room, and a hidden room in a garden has one honest
// place — under it. The hall is a sealed box of concrete under the east lawn, twelve feet down, with no
// stair and no window: the only way into it is the key (`B`), and the only way out is the same key again.
// Nothing above gives it away. The lawn goes on over the roof of it and a visitor walking there hears
// nothing, which is the whole of the point of a hidden room.
//
// HOW IT IS LIT, and why it needed thinking about rather than a lamp dropped in the middle. The room is
// forty feet long and has no sun: it is twelve metres under the lawn, so the Villa's sun, its sky fill
// and its ground bounce are all taken off every mesh in here (`nothing above shines down`) and the room is
// carried by its own six lights — one warm wash from the ceiling, which carries the floor's bounce in its
// ground colour, and five lamps along the span of it. Six is the most these shaders will hold, so there is
// no seventh to be had: the fifteen panels in the ceiling are lit paper and nothing else, and the five that
// give light are spaced over what a visitor actually stops to look at.
//
// WHAT THE RULES OF THE HOUSE STILL ASK FOR. Nothing in here is a shadow caster (there is no sun to cast
// one), nothing is in the pool's mirror, no surface is a flat colour (the stone, the plaster, the bronze
// and the teak are all painted patterns, laid out in `materials.js` with the rest of the Villa's
// surfaces), and the animals are not modelled twice: every beast in a case is built by the same function
// that builds its wild cousin, from `koi.js`, `shark.js`, `duck.js`, `creatures.js`, `gecko.js`,
// `raven.js` and `fireflies.js`, and is moved every frame by the same hands.
//
// WHAT IS IN IT, in the order a visitor meets them walking north: the entrance plaque; a cockroach in a
// case and the toy duck in its basin; the three butterfly cards and the geckos on their panel; the great
// tank with the shark in it; the frog's terrarium and the raven's cage; the fireflies' case; and at the
// far end, in a row of three, the koi in their tanks.

import { box, plane, cylinder, sphere, crumple, revolve } from "./mesh.js";
import { texture, plateCanvas } from "./textures.js";
import { randomGenerator } from "./noise.js";
import { makeButterfly, makeCockroach, makeFrog, makeTurtle, scurry, croak, bask, joinParts } from "./creatures.js";
import { makeCat, catAbout } from "./cat.js";
import { buildKoi } from "./koi.js";
import { buildShark } from "./shark.js";
import { buildDuck } from "./duck.js";
import { buildGeckos } from "./gecko.js";
import { buildBird } from "./raven.js";
import { buildRavenStone } from "./raven-stone.js";
import { buildRavenFeathers } from "./raven-feathers.js";
import { buildFireflies } from "./fireflies.js";
import { mergeStatic } from "./merge.js";

const { Vector3, Color3, TransformNode, HemisphericLight, PointLight, Mesh } = BABYLON;

/**
 * The hall's own plan, in the Villa's metres. `x1 - x0` is the width and `z1 - z0` the length: the long
 * way runs north-south under the east lawn, and you arrive at the south (`z1`) end looking north.
 * `floorY` is where the tiles are and `high` is the clear height under the ceiling slab.
 */
export const HALL = { x0: 11.5, x1: 22.5, z0: -17.5, z1: 4.5, floorY: -6.3, high: 4.3 };

/** Where the key puts you, and which way you are facing: dead on the plaque, up the length of the hall. */
export const ARRIVAL = { x: 17, z: 3.1, yaw: Math.PI, pitch: 0.02 };

const EYE = 1.6; // soles to eye — the same measure the walk uses upstairs

/** A place inside the hall, and `at` metres away from its walls. */
function within(x, z, at = 0) {
	return x > HALL.x0 + at && x < HALL.x1 - at && z > HALL.z0 + at && z < HALL.z1 - at;
}

const rand = randomGenerator(4211);

/**
 * Builds the Museum and hands back what `main.js` needs: the key's `enter`/`leave`, a ground for the
 * visitor's own feet while they are down here, and `animate`.
 *
 * `camera` and `walk` are handed in because teleporting is the one thing this file does to the visitor: it
 * sets the sight down in the hall and puts them back where they were, and it asks the walk to let go of
 * the garden's floor while they are gone.
 */
export function buildMuseum(scene, mats, { camera, walk = null, sound = null } = {}) {
	// Everything made from here on belongs to the Museum. The shell is built first, the animals last, and
	// the whole of it is collected at the end of this function by name — which is how the room gets its own
	// six lights and nobody upstairs gets a seventh.
	const before = new Set(scene.meshes);

	const blocks = []; // rectangles a visitor may not walk through: tanks, cases, the cage
	// Every piece of furniture that stops a visitor also gets a contact shadow on the tiles beneath it. Nothing
	// in this room casts a shadow: the lamps are point lights and the floor is one flat sheet, so a case or a
	// bench stands on the ground like a card propped up on a table. Three quads — one at the footprint, one
	// wider, one wider again — give the edge a falloff for the price of three boxes: they all use one material
	// at alpha 0.22, they lie one over the next, and the darkening stacks from a fifth at the rim to about half
	// hard against the furniture. A single hard rectangle reads as a black mat, not a shadow.
	const block = (x0, x1, z0, z1) => {
		blocks.push([x0, x1, z0, z1]);
		const tag = `${Math.round(x0 * 10)}${Math.round(z0 * 10)}`;
		for (const [pad, y] of [[0.21, 0.003], [0.1, 0.006], [0.0, 0.009]]) {
			const s = box(scene, `museumShadow${tag}${pad}`, {
				x: x1 - x0 + pad * 2, y: 0.004, z: z1 - z0 + pad * 2,
				px: (x0 + x1) / 2, py: F + y, pz: (z0 + z1) / 2, mat: mats.museShadow,
			});
			s.isPickable = false;
		}
	};

	const F = HALL.floorY; // the tiles
	const TOP = F + HALL.high; // the underside of the ceiling slab

	// ---- the shell -------------------------------------------------------------
	//
	// Four walls, a floor and a ceiling, each a slab rather than a sheet so there is no way to see through
	// it from any angle, and each pushed out beyond the plan above so the numbers at the top of this file
	// are the room's INSIDE.

	const cx = (HALL.x0 + HALL.x1) / 2;
	const cz = (HALL.z0 + HALL.z1) / 2;
	const spanX = HALL.x1 - HALL.x0;
	const spanZ = HALL.z1 - HALL.z0;

	box(scene, "museumFloor", {
		x: spanX + 0.8, y: 0.4, z: spanZ + 0.8, px: cx, py: F - 0.2, pz: cz, mat: mats.museFloor, tile: 1.1,
	});
	box(scene, "museumCeiling", {
		x: spanX + 0.8, y: 0.4, z: spanZ + 0.8, px: cx, py: TOP + 0.2, pz: cz, mat: mats.museCeiling,
	});
	for (const [name, side] of [["West", "x0"], ["East", "x1"], ["South", "z0"], ["North", "z1"]]) {
		const long = side === "x0" || side === "x1";
		const at = HALL[side];
		const off = side === "x0" || side === "z0" ? -0.25 : 0.25;
		box(scene, `museumWall${name}`, {
			x: long ? 0.5 : spanX + 0.8,
			y: HALL.high + 0.7,
			z: long ? spanZ + 0.8 : 0.5,
			px: long ? at + off : cx,
			py: F + HALL.high / 2 - 0.15,
			pz: long ? cz : at + off,
			mat: mats.museWall,
			tile: 1.5,
		});
		// The dado: a metre of dark paint up the inside of every wall, with a brass rail over it. Pale
		// walls from floor to ceiling are a hospital corridor; the dark band is what a glass case needs
		// behind it, and the rail is the line the eye reads the room's height off.
		box(scene, `museumDado${name}`, {
			x: long ? 0.07 : spanX + 0.02,
			y: 1.0,
			z: long ? spanZ + 0.02 : 0.07,
			px: long ? at - off * 0.94 : cx,
			py: F + 0.5,
			pz: long ? cz : at - off * 0.94,
			mat: mats.museDado,
			tile: 1.2,
		});
		box(scene, `museumRail${name}`, {
			x: long ? 0.09 : spanX + 0.04,
			y: 0.05,
			z: long ? spanZ + 0.04 : 0.09,
			px: long ? at - off * 0.9 : cx,
			py: F + 1.03,
			pz: long ? cz : at - off * 0.9,
			mat: mats.brass,
		});
	}

	// Four pilasters down each long wall, so the span is broken into bays and the room has a rhythm to
	// walk by. A pillared hall of poured concrete is what every municipal museum in the world looks like,
	// and it is what makes the wall behind a case stop being one long plane.
	//
	// A pilaster stands INSIDE the room, its back face flush with the wall's inner face, and the whole of
	// it is on the room's side of that face. That is what `inward` says: the step from the wall's face
	// towards the middle of the hall. The old test was `at > 0`, and both walls of this hall sit at a
	// positive x — the room is under the EAST lawn, twelve metres east of the pool — so both ranks were
	// sent the same way: the east rank stood out into the room, where a pillar belongs, and the west rank
	// was buried in the wall with its front face landing exactly in the wall's own face at x 11.5. Two faces
	// in one plane: the west pillars were even with the wall, as the master said. (The flicker he reported did
	// not show at a stand — `tools/flicker.js` moved 0 of 230400 pixels over the west wall, with this rank
	// buried and with it standing, so do not say this file cured a flicker it never caught. But two faces in
	// one plane is a quarrel a moving camera can settle differently every frame, and the plane is gone.)
	// Which side of a wall the room is on comes from which wall it is, never from the sign of its coordinate.
	for (const [side, at] of [["W", HALL.x0], ["E", HALL.x1]]) {
		const inward = side === "W" ? 1 : -1; // one step from the wall's face into the hall
		for (const z of [1.4, -3.6, -8.6, -13.6]) {
			box(scene, `museumPilaster${side}${z}`, {
				x: 0.34, y: HALL.high, z: 0.62,
				px: at + inward * 0.17, py: F + HALL.high / 2, pz: z,
				mat: mats.musePlinth, tile: 0.9,
			});
		}
	}

	// The doorway on the south wall: a brass surround, a lamp over it, and a CLOSED TEAK DOOR in it. There is no
	// stair behind it and there never will be — the room is hidden, and the only way in is the key — but a room you
	// arrived in has to have a way you arrived, or the visitor spends the visit looking for one.
	//
	// It used to be a black rectangle, and that is what it looked like: the recess panel was `recessShadow`,
	// albedo (18,16,15), and it measured **rgb (13,9,3)** across its whole face — a hole cut in the wall, the kind
	// of thing a visitor reads as the picture having failed rather than as a doorway being dark. A door says what
	// the void only hinted: this is a way, it is shut, and the key is the only thing that works it.
	{
		const zwall = HALL.z1;
		// The stone the door sits in: pale, so the opening has a face instead of an absence.
		box(scene, "museumDoorRecess", {
			x: 1.15, y: 2.35, z: 0.16, px: cx, py: F + 1.15, pz: zwall - 0.09, mat: mats.musePlinth, tile: 0.8,
		});
		// The leaves. Two of them, meeting in the middle, because a doorway this wide that opens on a key is a
		// pair of stable doors, and a pair reads as shut in a way one leaf does not.
		for (const side of [-1, 1]) {
			box(scene, `museumDoorLeaf${side}`, {
				x: 0.53, y: 2.06, z: 0.07, px: cx + side * 0.285, py: F + 1.03, pz: zwall - 0.34, mat: mats.teak, tile: 0.5,
			});
			// Two battens on each leaf, so the door has joinery in it and not just a wood colour.
			for (const dy of [0.62, -0.62]) {
				box(scene, `museumDoorBatten${side}${dy > 0 ? "Up" : "Low"}`, {
					x: 0.5, y: 0.09, z: 0.02, px: cx + side * 0.285, py: F + 1.03 + dy, pz: zwall - 0.385,
					mat: mats.brass,
				});
			}
		}
		// The handle: an upright brass bar on each leaf, at the height a hand goes to. It stands off the door face
		// and stays vertical: a peg driven into a door reads as a hook, not as something you pull.
		for (const side of [-1, 1]) {
			cylinder(scene, `museumDoorHandle${side}`, {
				diameter: 0.035, height: 0.34, tessellation: 8,
				px: cx + side * 0.19, py: F + 1.05, pz: zwall - 0.41, mat: mats.brass,
			});
		}
		for (const side of [-1, 1]) {
			box(scene, `museumDoorJamb${side}`, {
				x: 0.09, y: 2.5, z: 0.2, px: cx + side * 0.66, py: F + 1.2, pz: zwall - 0.36, mat: mats.brass,
			});
		}
		box(scene, "museumDoorHead", {
			x: 1.45, y: 0.09, z: 0.2, px: cx, py: F + 2.44, pz: zwall - 0.36, mat: mats.brass,
		});
		box(scene, "museumDoorLamp", {
			x: 0.9, y: 0.05, z: 0.16, px: cx, py: F + 2.62, pz: zwall - 0.44, mat: mats.museLamp,
		});
	}

	// ---- the lamps -------------------------------------------------------------
	//
	// The room is sealed under the lawn, so nothing that burns above it shines down here: every lamp the
	// garden has is turned off for these meshes further down, and the hall is carried by its own six:
	//
	//   WASH    one hemisphere, warm, from the ceiling, with the tiles' bounce told in its ground colour.
	//   FIVE    point lamps on the spans, at the places a visitor stops: the entry, the west cases, over
	//           the great tank, the east wall, and the row of koi at the end.
	//
	const wash = new HemisphericLight("museumWash", new Vector3(0, -1, 0), scene);
	// Raised from 6.6 when the floor and the ceiling got their own surfaces back (session ninety-two): with the
	// tiles' mirror cut the hall came down to mean L 70 on the standing camera against the 94 it once made, and
	// the near tiles — a metre in front of the visitor's boots — sat at L57, mud under a lit room. The dial was
	// weighed with `?hall=`: at 1.12 the hall reads 74, the west cases 84, and no pixel in either frame is blown.
	wash.intensity = 7.4;
	wash.diffuse = new Color3(1.0, 0.94, 0.84);
	// The floor's own answer, told here rather than with a second hemisphere: a hemisphere lights downward
	// with `diffuse` and upward — what it thinks is under it — with `groundColor`, so the bounce off the
	// tiles and the general gloom of a sealed room are one lamp and not two. That matters: these shaders
	// hold six lights and no more, and this room is carried by this one plus the five below.
	wash.groundColor = new Color3(0.62, 0.58, 0.5);
	wash.specular = new Color3(0.3, 0.28, 0.25);

	// The five are the wash's juniors and went up with it, each by about a ninth, for the same reason.
	const LAMPS = [
		{ x: cx, z: 2.4, at: 3.6, strength: 56, name: "entry" },
		{ x: 13.0, z: -1.6, at: 3.6, strength: 52, name: "west" },
		{ x: cx, z: -6.9, at: 3.7, strength: 67, name: "tank" },
		{ x: 20.6, z: -9.4, at: 3.6, strength: 52, name: "east" },
		{ x: cx, z: -15.8, at: 3.6, strength: 59, name: "koi" },
	];
	const lamps = LAMPS.map((spot) => {
		const lamp = new PointLight(`museumLamp${spot.name}`, new Vector3(spot.x, F + spot.at, spot.z), scene);
		lamp.intensity = spot.strength;
		lamp.range = 17;
		lamp.diffuse = new Color3(1.0, 0.93, 0.8);
		lamp.specular = new Color3(0.9, 0.85, 0.72);
		return lamp;
	});
	const own = new Set([wash, ...lamps]); // the six that belong to this room, for the lamp ledger below

	// A dial for the hall, so the room can be weighed in a picture and not guessed at — the same service
	// `?room=` does for the lamps in the house (`src/interior.js`). One number scales the six together and each
	// keeps its own ratio, so the dial cannot make the entry lamp shout over the koi. 1 is what ships.
	const hallDial = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
	if (hallDial.has("hall")) {
		const asked = Number(hallDial.get("hall"));
		if (Number.isFinite(asked)) {
			wash.intensity *= asked;
			for (const lamp of lamps) lamp.intensity *= asked;
		}
	}

	// The panels in the ceiling that the five lamps are supposed to be. They are `museLamp` — lit paper,
	// just under the bloom's threshold — and they are laid either side of the centre line so the light
	// reads as coming from along the hall and not from a single ring.
	for (const x of [13.6, cx, 20.4]) {
		for (const z of [1.8, -2.6, -7.0, -11.4, -15.6]) {
			plane(scene, `museumPanel${x}${z}`, {
				width: 1.1, height: 0.5, px: x, py: TOP - 0.03, pz: z, rx: Math.PI / 2,
				mat: mats.museLamp, bothSides: true,
			});
		}
	}

	// ---- a plate ---------------------------------------------------------------
	//
	// A bronze card with the name of the thing on it. One material each, because the words are different every
	// time; `plateCanvas` in `textures.js` paints the card.
	//
	// `from` is the place a visitor stands when they read the card, and the card is turned to face that
	// place. Nothing more is said about angles: a plane's face is `-z`, these cards are drawn on one face
	// only, and a card turned the wrong way shows a visitor its plain bronze back. Twice now the facing has
	// been set from a yaw and a sign, and twice the pictures found one of them looking at the wall — so the
	// reader's standing place is named instead, and there is nothing left to get backwards.
	//
	// `posts` are the brass legs, and they go the whole way to the floor and stand on a foot: a card on two
	// nine-centimetre legs with nothing under them is a card hanging in the air, which is what the first
	// standing of this room was full of. A card hung on a wall is given `posts: false` and laid near flat.
	function plate({ x, y, z, from, title, note = "", wide = 0.56, high = 0.175, posts = true, tilt = -0.5 }) {
		const ry = Math.atan2(x - from.x, z - from.z); // a plane's face is -z: this aims it at the reader
		const name = `museumPlate${title.replace(/[^a-z]/gi, "")}`;
		const skin = mats.musePlate.clone(`${name}Skin`);
		skin.albedoTexture = texture(scene, plateCanvas({ title, note }), { name, scale: 1 });
		skin.patternMetres = 0;
		const card = plane(scene, `${name}Card`, {
			width: wide, height: high, px: x, py: y, pz: z, ry, rx: tilt,
			mat: skin,
		});
		// The reader's standing place, left ON the card, so a tool can ask whether the face and the reader
		// agree instead of judging it from a picture: `tools/museumcheck.js` multiplies this against the
		// card's own face and fails the build when a card is looking at the back of its own exhibit.
		card.reader = { x: from.x - x, z: from.z - z };
		if (posts) {
			const low = y - Math.cos(tilt) * high * 0.5; // where the card's bottom edge hangs
			const tall = low - F - 0.01;
			for (const side of [-1, 1]) {
				// The legs stand under the card's own two ends, set out along its width, and lean back with
				// its tilt — which is why they are placed by the sine and cosine of `ry` and not east and west.
				const off = side * wide * 0.36;
				const lx = x + Math.cos(ry) * off;
				const lz = z - Math.sin(ry) * off - Math.sin(tilt) * high * 0.3;
				cylinder(scene, `${name}Leg${side}`, {
					diameter: 0.016, height: tall, tessellation: 6, px: lx, py: F + tall / 2, pz: lz, mat: mats.brass,
				});
				cylinder(scene, `${name}Foot${side}`, {
					diameter: 0.06, height: 0.014, tessellation: 10, px: lx, py: F + 0.007, pz: lz, mat: mats.brass,
				});
			}
		}
		return card;
	}

	// ---- a case ---------------------------------------------------------------
	//
	// A plinth of pale stone, a box of glass on it, and brass at the four corners. One mesh each for the
	// glass and one for the plinth; the corner bars are the only fuss, and they are what says *glass case*
	// from the far end of the hall.
	function caseOf({ x, z, wide, deep, base = 1.0, top = 1.85, footed = true, deckMat = null }) {
		const n = `museumCase${Math.round(x * 10)}${Math.round(z * 10)}`;
		const list = [];
		if (footed) {
			list.push(box(scene, `${n}Plinth`, {
				x: deep, y: base, z: wide, px: x, py: F + base / 2, pz: z, mat: mats.musePlinth, tile: 0.8,
			}));
		}
		// The slab the specimen stands on. It was dark slate everywhere, on the reasoning that a brown insect or a
		// green frog needs an edge — which is true, but the slate measured L 55 in a hall whose floor is at 118, so
		// the case read as a black box with something faintly in it. Where the specimen is DARK the deck is now the
		// pale linen the geckos and butterflies already stand on: the edge comes from the difference either way, and
		// a case has to be a lit thing before it can hold a specimen.
		list.push(box(scene, `${n}Deck`, {
			x: deep + 0.06, y: 0.05, z: wide + 0.06, px: x, py: F + base + 0.025, pz: z,
			mat: deckMat || mats.museSlate, tile: 0.6,
		}));
		list.push(box(scene, `${n}Glass`, {
			x: deep, y: top - base, z: wide, px: x, py: F + (base + top) / 2, pz: z, mat: mats.museGlass,
		}));
		for (const sx of [-1, 1]) {
			for (const sz of [-1, 1]) {
				list.push(cylinder(scene, `${n}Post${sx}${sz}`, {
					diameter: 0.026, height: top - base, tessellation: 6,
					px: x + sx * deep / 2, py: F + (base + top) / 2, pz: z + sz * wide / 2, mat: mats.brass,
				}));
			}
		}
		list.push(box(scene, `${n}Cap`, {
			x: deep + 0.08, y: 0.06, z: wide + 0.08, px: x, py: F + top + 0.03, pz: z, mat: mats.musePlinth, tile: 0.6,
		}));
		block(x - deep / 2, x + deep / 2, z - wide / 2, z + wide / 2);
		return { deckY: F + base + 0.05, list };
	}

	// ---- a tank ---------------------------------------------------------------
	//
	// The same furniture as a case with water in it: a masonry base, a slate bottom, glass all round and a
	// brass rim you can put a hand on. The water is a box and not a sheet, which is what gives the surface
	// its own thickness where the glass meets it.
	function tankOf({ x0, x1, z0, z1, base, waterTop, rim = 0.16, waterBottom = 0.08 }) {
		const n = `museumTank${Math.round(x0 * 10)}${Math.round(z0 * 10)}`;
		const wide = x1 - x0;
		const deep = z1 - z0;
		const mx = (x0 + x1) / 2;
		const mz = (z0 + z1) / 2;
		const list = [];
		list.push(box(scene, `${n}Base`, {
			x: wide + 0.14, y: base, z: deep + 0.14, px: mx, py: F + base / 2, pz: mz, mat: mats.musePlinth, tile: 0.8,
		}));
		list.push(box(scene, `${n}Floor`, {
			x: wide, y: 0.06, z: deep, px: mx, py: F + base + 0.03, pz: mz, mat: mats.museSlate, tile: 0.6,
		}));
		list.push(box(scene, `${n}Glass`, {
			x: wide, y: waterTop + rim - base, z: deep, px: mx, py: F + (base + waterTop + rim) / 2, pz: mz,
			mat: mats.museGlass,
		}));
		list.push(box(scene, `${n}Water`, {
			x: wide - 0.04, y: waterTop - base - waterBottom, z: deep - 0.04,
			px: mx, py: F + (base + waterBottom + waterTop) / 2, pz: mz, mat: mats.museWater, tile: 0.5,
		}));
		for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
			list.push(box(scene, `${n}Rim${dx}${dz}`, {
				x: dx === 0 ? wide + 0.16 : 0.08, y: 0.07, z: dz === 0 ? deep + 0.16 : 0.08,
				px: mx + dx * (wide / 2), py: F + waterTop + rim + 0.035, pz: mz + dz * (deep / 2), mat: mats.brass,
			}));
		}
		block(x0 - 0.07, x1 + 0.07, z0 - 0.07, z1 + 0.07);
		return {
			// The basin plan the fish are given: the water's own rectangle, its surface and its floor, and
			// a keep-off of fifteen centimetres instead of the pond's forty-two — see `swimMargin` in
			// `src/koi.js` for why a glass box cannot afford the pond's.
			plan: { x0, x1, z0, z1, cx: mx, cz: mz, waterY: F + waterTop, floorY: F + base + waterBottom, swimMargin: 0.16 },
			list,
		};
	}

	// A bench to sit on between the cases, at the height a person sits down on. It is built along x and then
	// turned: a seat of three slats laid side by side across the bench's depth, resting on two slab supports at
	// either end.
	//
	// It was not, before. The slats were written `for (let i = -1; i <= 1; i++)` and `i` was never used, so the
	// three slats were one slat drawn three times in the same place; and the seat was 0.34 m wide in x while the
	// supports stood at x ±0.71, so the seat spanned nothing and the bench was two blocks with a plank floating
	// between them. Photographed, that is exactly what it looked like.
	function benchOf({ x, z, yaw = 0, long = 1.7 }) {
		const n = `museumBench${Math.round(x * 10)}${Math.round(z * 10)}`;
		const c = Math.cos(yaw);
		const s = Math.sin(yaw);
		// A local offset (along the bench, across it) to world.
		const at = (ax, az) => ({ px: x + ax * c - az * s, pz: z + ax * s + az * c });
		for (const side of [-1, 1]) {
			const p = at(side * (long / 2 - 0.07), 0);
			box(scene, `${n}End${side}`, {
				x: 0.1, y: 0.44, z: 0.42, px: p.px, py: F + 0.22, pz: p.pz, ry: yaw, mat: mats.musePlinth, tile: 0.7,
			});
		}
		for (let i = -1; i <= 1; i++) {
			const p = at(0, i * 0.12);
			box(scene, `${n}Slat${i}`, {
				x: long, y: 0.05, z: 0.11, px: p.px, py: F + 0.465, pz: p.pz, ry: yaw, mat: mats.teak, tile: 0.9,
			});
		}
		// The bench stops a visitor, and so gets its contact shadow like everything else that does.
		const hx = Math.abs(long / 2 * c) + Math.abs(0.21 * s);
		const hz = Math.abs(long / 2 * s) + Math.abs(0.21 * c);
		block(x - hx, x + hx, z - hz, z + hz);
	}

	// ==========================================================================
	// THE EXHIBITS
	// ==========================================================================

	const beasts = []; // things that are moved every frame

	// ---- 1. the plaque --------------------------------------------------------
	// The hall's own name, on the west wall by the doorway where a visitor arrives facing it.
	plate({
		x: HALL.x0 + 0.1, y: F + 1.55, z: 3.6, from: { x: 13.4, z: 3.6 }, tilt: -0.16, wide: 1.2, high: 0.38, posts: false,
		title: "The Museum", note: "every animal in this garden, kept in a hall under it",
	});

	// ---- 2. the cockroach ----------------------------------------------------
	// The garden's monster of a roach at the size the Villa shows it, walking the floor of its own case.
	{
		const at = { x: 12.55, z: 2.3 };
		const boxWide = 1.5; // along z
		const boxDeep = 1.0; // along x
		const c = caseOf({ x: at.x, z: at.z, wide: boxWide, deep: boxDeep, base: 0.95, top: 1.8, deckMat: mats.museLinen });
		const floorY = c.deckY;
		const roach = makeCockroach(scene, mats, {
			x: at.x, z: at.z, seed: 91, tag: 9, long: 0.14,
			region: { x0: at.x - boxDeep / 2 + 0.14, x1: at.x + boxDeep / 2 - 0.14, z0: at.z - boxWide / 2 + 0.14, z1: at.z + boxWide / 2 - 0.14 },
			ground: { heightAt: () => floorY, free: () => true },
		});
		plate({ x: at.x + 1.2, y: F + 1.35, z: at.z, from: { x: at.x + 3, z: at.z }, title: "Cockroach", note: "three of them live on the paving by the pool" });
		beasts.push((time, delta) => scurry(roach, time, delta));
	}

	// ---- 3. the toy duck -----------------------------------------------------
	// It is a bath toy and it is in here because it is the one duck anyone ever sees in this pool.
	{
		const at = { x: 20.6, z: 2.3 };
		const waterY = F + 1.0; // the waterline, a hand's width below the lip of the bowl
		cylinder(scene, "museumBasinPost", {
			diameter: 0.62, height: 0.78, tessellation: 14, px: at.x, py: F + 0.39, pz: at.z, mat: mats.musePlinth, tile: 0.8,
		});
		// A bath on a pedestal: a drum of glass for the bowl, a slightly narrower drum of water standing in
		// it — the water has to be narrower or there is no line of glass to see it through — and a ring of
		// brass about the lip. The brass is a ring and not a lid on purpose: the first basin was capped with a
		// solid band of it, which hid the water from a visitor standing up and left the duck's head poking out
		// of a brass plate, which is not a specimen but a joke about one (`pictures/tmp-duck-crop.png`).
		cylinder(scene, "museumBasin", {
			diameter: 1.0, height: 0.3, tessellation: 28, px: at.x, py: F + 0.93, pz: at.z, mat: mats.museGlass,
		});
		cylinder(scene, "museumBasinWater", {
			diameter: 0.9, height: 0.2, tessellation: 28, px: at.x, py: waterY - 0.1, pz: at.z, mat: mats.museWater, tile: 0.4,
		});
		// A slate bottom for the bowl. Without one the water stood in a drum of glass with nothing under it but the
		// plinth two feet below, and looking down through the water you looked straight through to the dark: the
		// disc of it measured L19 with 1.7% of the frame pure black (`pictures/758-museduck.png`). A bowl of water
		// has a bottom, and this one is the same slate the tanks stand on, so the water now has something to be
		// the colour it is.
		cylinder(scene, "museumBasinFloor", {
			diameter: 0.98, height: 0.06, tessellation: 28, px: at.x, py: F + 0.81, pz: at.z, mat: mats.museSlate, tile: 0.5,
		});
		revolve(scene, "museumBasinBrass", {
			profile: [[0.5, 0], [0.55, 0.015], [0.55, 0.075], [0.5, 0.06], [0.5, 0]],
			sides: 28, px: at.x, py: F + 1.03, pz: at.z, mat: mats.brass, tile: 0.5,
		});
		const duck = buildDuck(scene, mats, {
			x0: at.x - 0.36, x1: at.x + 0.36, z0: at.z - 0.36, z1: at.z + 0.36, waterY,
		}, { x: at.x, z: at.z, seed: 23 });
		block(at.x - 0.55, at.x + 0.55, at.z - 0.55, at.z + 0.55);
		// The card stands to the SIDE of the basin. Half a metre of glass is all that separates a basin this size
		// from the aisle, so a card put between the two — where every other exhibit's card goes — hid the duck from
		// anyone reading it (`pictures/tmp-montage.png`).
		plate({ x: at.x - 0.62, y: F + 1.35, z: at.z - 1.0, from: { x: at.x - 2.4, z: at.z - 1.6 }, title: "The Duck", note: "it floats in the pool and comes to the boot" });
		beasts.push((time) => duck.animate(time));
	}

	// ---- 4. the butterflies --------------------------------------------------
	// Pinned, spread, in a box hung on the wall with a teak back: the only specimens in here that are not
	// moving, because that is how butterflies are kept.
	{
		const at = { x: HALL.x0 + 0.14, z: -1.4 };
		box(scene, "museumButterflyBack", {
			x: 0.06, y: 0.9, z: 1.9, px: at.x, py: F + 1.6, pz: at.z, mat: mats.museLinen, tile: 0.8,
		});
		box(scene, "museumButterflyGlass", {
			x: 0.34, y: 0.86, z: 1.86, px: at.x + 0.2, py: F + 1.6, pz: at.z, mat: mats.museGlass,
		});
		for (const sz of [-1, 1]) {
			box(scene, `museumButterflyShelf${sz}`, {
				x: 0.36, y: 0.05, z: 1.9, px: at.x + 0.2, py: F + (sz > 0 ? 2.06 : 1.14), pz: at.z, mat: mats.musePanel, tile: 0.6,
			});
		}
		const kinds = [
			{ colour: "butterflyWingOrange", z: at.z - 0.58, size: 1.15, seed: 3 },
			{ colour: "butterflyWing", z: at.z, size: 1.0, seed: 5 },
			{ colour: "butterflyWingBlue", z: at.z + 0.58, size: 1.2, seed: 7 },
		];
		for (const b of kinds) {
			const fly = makeButterfly(scene, mats, {
				x: at.x + 0.19, y: F + 1.62, z: b.z, eastWest: 0, northSouth: 0,
				colour: b.colour, flap: 4, size: b.size, seed: b.seed, yaw: 0,
			});
			// Pinned: the wings are taken down flat and the animal is turned on its side so it hangs on
			// the card with the face of the wings towards the glass and the visitor.
			fly.root.rotation.z = -Math.PI / 2;
			fly.root.rotation.y = 0.35;
			for (const w of fly.wings) w.mesh.rotation.z = w.side * 0.07;
		}
		plate({ x: at.x + 1.06, y: F + 1.35, z: at.z, from: { x: at.x + 3, z: at.z }, title: "Butterflies", note: "three butterflies, out over the water by day" });
	}

	// ---- 5. the geckos -------------------------------------------------------
	// Two of them on a teak panel, on the wall, doing what they do upstairs: breathing, blinking, and
	// going a short way up the wall and stopping. They are given no word of the visitor, so they are not
	// frightened of anybody down here.
	{
		const at = { z: -6.2 }; // where along the east wall the board hangs
		const wall = HALL.x1; // the east face of the hall, a hair under the wall's own plane
		// A board of pale card, framed in teak, with a brass strip burning over it. A gecko in a museum is a
		// specimen on a card, and the card is what makes the animal's edge visible from the far end of a hall; the
		// teak this hall is panelled with is the same warm brown as the animal and swallows it.
		//
		// It first went dark — a pinned-specimen board, on the reasoning that a pale animal needs a dark ground —
		// and that was worse: high on a wall the lining measured (7,12,13) and the geckos on it measured (7,13,13),
		// an exhibit invisible for the same reason as before, with the sign reversed. The room has six lamps and no
		// spare, so the ground has to be the bright one and the animal the dark one.
		//
		// The board was also 1.5 x 1.2 — wall-sized, with two 17-centimetre animals lost on it. It is now cut to
		// about the size of the pair.
		box(scene, "museumGeckoFrame", {
			x: 0.06, y: 0.94, z: 0.94, px: wall - 0.04, py: F + 1.46, pz: at.z, mat: mats.musePanel, tile: 0.6,
		});
		box(scene, "museumGeckoPanel", {
			x: 0.04, y: 0.82, z: 0.86, px: wall - 0.08, py: F + 1.46, pz: at.z, mat: mats.museLinen, tile: 0.9,
		});
		box(scene, "museumGeckoLight", {
			x: 0.1, y: 0.05, z: 0.9, px: wall - 0.2, py: F + 1.99, pz: at.z, mat: mats.museLamp,
		});
		// The pair stand OFF the card, not in it. Their mounts are at `wall - 0.13`, which is 3 cm clear of the
		// card's face for one of them and 5 cm BEHIND it for the other — the merged body's own bulk reaches both
		// ways from the mount — so the lower gecko was buried in the panel and never drawn at all. `wall - 0.2`
		// clears the card for both.
		const geckos = buildGeckos(scene, mats, {
			spots: [
				{ x: wall - 0.2, y: F + 1.52, z: at.z - 0.2, face: [-1, 0, 0], seed: 71, cm: 17 },
				{ x: wall - 0.2, y: F + 1.36, z: at.z + 0.2, face: [-1, 0, 0], seed: 83, cm: 15 },
			],
		});
		geckos.night(true); // down here it is always the hour they are abroad
		// The card says GECKO and not the species. The master's review was flat: "it's NOT a tokay". The animal
		// is tokay-SIZED on purpose — a six-centimetre gecko would be a smudge from the middle of this hall — and
		// the call it makes in the garden is a tokay's call, which the master is content to keep; but a visitor is
		// not buying a specimen label, and the name on a card should be the name of the thing they can see.
		plate({ x: wall - 0.72, y: F + 1.35, z: at.z - 0.95, from: { x: wall - 2.6, z: at.z - 1.1 }, title: "Gecko", note: "four of them watch the villa's walls at night" });
		beasts.push((time, delta) => geckos.animate(time, delta));
	}

	// ---- 6. the great tank ---------------------------------------------------
	// The shark, in a tank big enough to swim a circle in and low enough to look down over the rim at.
	{
		// THE TANK IS WAIST-HIGH, NOT CHEST-HIGH, and that is a sight-line and not a style. It stood with its
		// water at 1.16 m off the floor against a visitor's eye at 1.6: forty-four centimetres of drop, which at
		// the two metres the aisle allows is a graze, and water at a graze is a MIRROR. The centrepiece of this
		// hall was then a black sheet with a white burn on it and a shark nobody could find. At 0.92 the eye is
		// nearly three-quarters of a metre over the surface and looks DOWN through it, which is how a public
		// aquarium is built and the reason you can see the fish in one. The depth is kept by dropping the base as
		// well: the shark still has more than half a metre of water to lie in.
		const t = tankOf({ x0: 14.6, x1: 19.4, z0: -8.6, z1: -5.2, base: 0.24, waterTop: 0.92, rim: 0.16, waterBottom: 0.06 });
		// The shark is given no word of where the visitor stands, which is the one difference between this
		// animal and the one in the pool. Upstairs it coils, comes in and snaps at your boots, and a bite is a
		// knock and a red ring at the edges of the sight; here it would do the same thing to a plate of glass
		// forty times an hour, and a bite also bleeds, and a museum tank with a red smear in it is a accident
		// and not an exhibit. So it cruises: fin up about half the time, deep the rest, which is what a shark
		// in a tank is worth looking at anyway.
		const shark = buildShark(scene, mats, { ...t.plan, visitor: () => null }, { seed: 29 });
		plate({
			x: 17, y: F + 1.35, z: -3.9, from: { x: 17, z: -1 }, wide: 0.9, high: 0.28,
			title: "The Shark", note: "it lives in the swimming pool and bites at boots",
		});
		block(16.2, 17.8, -4.9, -4.3);
		// Two water plants, so the tank has a green thing in it and the shark has somewhere to go behind.
		for (const [px, pz] of [[15.1, -8.0], [18.9, -5.7], [15.4, -5.6]]) {
			const root = new TransformNode(`museumWeed${px}${pz}`, scene);
			root.position.set(px, t.plan.floorY, pz);
			for (let i = 0; i < 5; i++) {
				cylinder(scene, `museumWeedStalk${px}${pz}${i}`, {
					diameter: 0.02, diameterTop: 0.05, height: 0.7 + rand() * 0.3, tessellation: 5,
					px: (rand() - 0.5) * 0.16, py: 0.35, pz: (rand() - 0.5) * 0.16,
					rx: (rand() - 0.5) * 0.3, rz: (rand() - 0.5) * 0.3, mat: mats.bushEdge, parent: root, tile: 0.3,
				});
			}
		}
		// A stone at the bottom, sunk in the silt.
		const rock = sphere(scene, "museumTankRock", {
			diameterX: 0.5, diameterY: 0.26, diameterZ: 0.4, segments: 7,
			px: 18.4, py: t.plan.floorY + 0.02, pz: -8.1, mat: mats.pondStone, tile: 0.5,
		});
		crumple(rock, { at: 0.09, seed: 5, lobes: 3 });
		rock;
		beasts.push((time, delta) => shark.animate(time, delta));
	}

	// ---- 7. the frog's terrarium ---------------------------------------------
	// One frog on one stone in one case, with a dish of water, croaking away to itself. Upstairs they are
	// five of them on the pond's rim stones and you are lucky to find two.
	{
		const at = { x: 12.5, z: -4.9 };
		const c = caseOf({ x: at.x, z: at.z, wide: 1.5, deep: 1.05, base: 0.95, top: 1.8, deckMat: mats.museLinen });
		const stone = sphere(scene, "museumFrogStone", {
			diameterX: 0.44, diameterY: 0.3, diameterZ: 0.38, segments: 7,
			px: at.x, py: c.deckY + 0.02, pz: at.z, mat: mats.pondStone, tile: 0.4,
		});
		crumple(stone, { at: 0.1, seed: 9, lobes: 3 });
		stone;
		const crown = c.deckY + 0.19;
		cylinder(scene, "museumFrogDish", {
			diameter: 0.34, height: 0.05, tessellation: 14,
			px: at.x - 0.3, py: c.deckY + 0.03, pz: at.z + 0.34, mat: mats.museWater,
		});
		const perch = { x: at.x, top: crown, z: at.z, out: Math.PI / 2 };
		const frog = makeFrog(scene, mats, {
			tag: 9, perch, perches: [perch], long: 0.13, seed: 31,
			pond: null, bold: true, sound, isNight: () => true,
		});
		plate({ x: at.x + 1.2, y: F + 1.35, z: at.z, from: { x: at.x + 3, z: at.z }, title: "Pond Frog", note: "five sit on the pond's stones after dark" });
		beasts.push((time, delta) => croak(frog, time, delta));
	}

	// ---- 7b. the turtle's case, opposite the frog ---------------------------------
	// The two that came up out of the pond this season: the same stone and dish as the frog's, and a turtle on
	// it with its head out, which is how it spends a warm morning upstairs. Facing the aisle and not the wall.
	{
		const at = { x: 20.5, z: -4.9 };
		const c = caseOf({ x: at.x, z: at.z, wide: 1.5, deep: 1.05, base: 0.95, top: 1.8, deckMat: mats.museLinen });
		const stone = sphere(scene, "museumTurtleStone", {
			diameterX: 0.46, diameterY: 0.3, diameterZ: 0.4, segments: 7,
			px: at.x, py: c.deckY + 0.02, pz: at.z, mat: mats.pondStone, tile: 0.4,
		});
		crumple(stone, { at: 0.1, seed: 17, lobes: 3 });
		cylinder(scene, "museumTurtleDish", {
			diameter: 0.32, height: 0.05, tessellation: 14,
			px: at.x + 0.28, py: c.deckY + 0.03, pz: at.z + 0.34, mat: mats.museWater,
		});
		const perch = { x: at.x, z: at.z, top: c.deckY + 0.19, out: -Math.PI / 2 };
		const turtle = makeTurtle(scene, mats, { tag: 10, perch, long: 0.2, seed: 71 });
		// Its own name in the scene: the garden has a turtle of the same build, and two nodes called `turtle10` in one
		// scene is the kind of collision that makes a tool report the wrong animal.
		turtle.root.name = "museumTurtle";
		plate({ x: at.x - 1.2, y: F + 1.35, z: at.z, from: { x: at.x - 3, z: at.z }, title: "Pond Turtle", note: "two of them sit on the pond's stones" });
		beasts.push((time, delta) => bask(turtle, time, delta));
	}

	// ---- 7c. the cat, asleep on its cushion ----------------------------------------
	// The one animal in this hall that is not here at all: it naps in the sala, and this is a cat of the same
	// size and coat lying down on the same cushion it lies on upstairs. It does not wake, because there is
	// nobody standing at the glass to wake it.
	{
		const at = { x: 12.5, z: -8.2 };
		const c = caseOf({ x: at.x, z: at.z, wide: 1.5, deep: 1.1, base: 0.95, top: 1.8, deckMat: mats.museLinen });
		box(scene, "museumCatCushion", { x: 0.62, y: 0.1, z: 0.7, px: at.x, py: c.deckY + 0.05, pz: at.z, mat: mats.cushion, tile: 0.5 });
		const cat = makeCat(scene, mats, {
			tall: 0.34,
			ground: { heightAt: () => c.deckY + 0.1, free: () => true },
			join: joinParts,
			visitor: null,
			home: { x: at.x, z: at.z, face: Math.PI / 2, seat: 0 },
		});
		cat.root.name = "museumCat";
		plate({ x: at.x + 1.2, y: F + 1.35, z: at.z, from: { x: at.x + 3, z: at.z }, title: "The Cat", note: "it naps in the sala and follows you about" });
		beasts.push((time, delta) => catAbout(cat, time, delta));
	}

	// ---- 8. the raven's cage --------------------------------------------------
	// A bar of bronze, a perch, and a bird that has never flown in its life and never will. It sits, it
	// turns its head, and it cocks its tail: the same bird that calls from the villa's ridge, built by the
	// same hands and set down on a perch instead of a roof tile.
	{
		const at = { x: 20.5, z: -11.2 };
		const wide = 1.7; // along x
		const deep = 1.4; // along z
		const floorAt = F + 0.55;
		const roofAt = floorAt + 2.15;
		box(scene, "museumCagePlinth", {
			x: wide + 0.3, y: 0.55, z: deep + 0.3, px: at.x, py: F + 0.275, pz: at.z, mat: mats.musePlinth, tile: 0.8,
		});
		const bars = [];
		const bar = (name, px, pz, long) => {
			// Eleven millimetres, eight sides, at fourteen. They were sixteen and FIVE-sided at ten-and-a-half: a
			// bar with five sides is a pentagon, and a pentagon catching the lamp is a facet, not a bar — and at
			// 105 mm apart the grille took more of the visitor's sight than the bird did (`pictures/093-museraven.png`).
			// A songbird cage's bars are thin and round; the cage reads as a cage from the spacing, not the girth.
			const m = cylinder(scene, name, {
				diameter: 0.011, height: long, tessellation: 8, px, py: (floorAt + roofAt) / 2, pz, mat: mats.darkMetal,
			});
			bars.push(m);
		};
		for (let x = at.x - wide / 2; x <= at.x + wide / 2 + 1e-6; x += 0.14) {
			bar(`museumCageBarX${x.toFixed(2)}`, x, at.z - deep / 2, roofAt - floorAt);
			bar(`museumCageBarX2${x.toFixed(2)}`, x, at.z + deep / 2, roofAt - floorAt);
		}
		for (let z = at.z - deep / 2; z <= at.z + deep / 2 + 1e-6; z += 0.14) {
			bar(`museumCageBarZ${z.toFixed(2)}`, at.x - wide / 2, z, roofAt - floorAt);
			bar(`museumCageBarZ2${z.toFixed(2)}`, at.x + wide / 2, z, roofAt - floorAt);
		}
		// The rails: four horizontals at the top and four at the foot, which is what keeps a cage a cage.
		for (const y of [floorAt + 0.06, roofAt - 0.03, roofAt - 0.1]) {
			for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
				bars.push(box(scene, `museumCageRail${y.toFixed(2)}${dx}${dz}`, {
					x: dx === 0 ? wide + 0.04 : 0.04, y: 0.04, z: dz === 0 ? deep + 0.04 : 0.04,
					px: at.x + dx * (wide / 2), py: y, pz: at.z + dz * (deep / 2), mat: mats.darkMetal,
				}));
			}
		}
		const cage = Mesh.MergeMeshes(bars, true, true, undefined, false, false);
		if (cage) cage.name = "museumCageBars";
		// The perch, and a dish of water on the floor of the cage.
		// The perch runs NORTH-SOUTH, across the visitor's sightline, and not east-west along it. Laid along the
		// sightline it is seen end-on, and a 38 mm dowel seen end-on with perspective is a wooden cone pointing at
		// the visitor from under the bird's feet, which is what the first picture showed
		// (`pictures/tmp-raven-final-c.png`). Grip is only read when the dowel is seen from the side.
		cylinder(scene, "museumCagePerch", {
			diameter: 0.042, height: deep - 0.16, tessellation: 10,
			px: at.x, py: floorAt + 0.98, pz: at.z, rx: Math.PI / 2, mat: mats.teak, tile: 0.4,
		});
		cylinder(scene, "museumCageDish", {
			diameter: 0.22, height: 0.05, tessellation: 12,
			px: at.x + wide * 0.28, py: floorAt + 0.06, pz: at.z - deep * 0.2, mat: mats.museWater,
		});
		const bird = buildBird(scene, mats);
		bird.root.setEnabled(true);
		bird.root.position.set(at.x, floorAt + 1.0, at.z);
		// Three-quarters on, not broadside to the visitor's nose. Squared up to the sightline the bill points
		// straight out of the face and reads as a dark diamond glued to it, the body flattens to an egg, and the
		// tail is hidden behind it (`pictures/tmp-raven-perch-c.png`). Turned aside half a radian the visitor sees
		// the bill in profile, the length of the body and the tail beyond it — and the head still swivels to look
		// at them, which is the whole pleasure of a caged bird.
		bird.root.rotation.y = -Math.PI / 2 + 0.55;
		block(at.x - wide / 2 - 0.15, at.x + wide / 2 + 0.15, at.z - deep / 2 - 0.15, at.z + deep / 2 + 0.15);
		// The card stands to the SIDE of the cage. In front of it — which is where a card wants to go, on the near
		// side, at the height of a reader's eye — it covered the bird, because a card this side of a cage this big
		// is between the visitor and everything in it.
		plate({ x: at.x - deep / 2 - 0.35, y: F + 1.35, z: at.z - deep / 2 - 0.45, from: { x: at.x - 3, z: at.z - deep / 2 - 1.2 }, title: "Raven", note: "it sits on the villa's ridge and drops coins" });
		beasts.push((time) => {
			// A caged bird is not idle: it looks round, and it cocks its tail. Nothing else — it has no
			// room to fly and the Villa does not pretend otherwise.
			bird.head.rotation.y = Math.sin(time * 0.41) * 0.55;
			bird.head.rotation.x = 0.05 + Math.sin(time * 0.87 + 1.2) * 0.08;
			bird.tail.rotation.x = Math.sin(time * 0.63) * 0.14;
			bird.body.rotation.z = Math.sin(time * 0.37) * 0.03;
		});
	}

	// ---- 8b. three ravens on a table -----------------------------------------
	// Three candidates for the bird the cage already holds, set out side by side for the master to choose between.
	// They are here as they are built and they move nothing: a specimen is a specimen, and the museum's own rule
	// holds a still thing under a centimetre. The first is the bird from `raven.js`, the second is cut from a block
	// of black stone (`raven-stone.js`), the third wears its feathers in rows (`raven-feathers.js`). The cage by
	// the door is untouched — this is a table beside it, not a replacement for it.
	{
		const at = { x: 19.6, z: 1.9 };
		const FLOOR = F;
		const wide = 2.9;
		const deep = 0.9;
		const top = FLOOR + 0.92;
		box(scene, "museumRavenTableSlab", { x: wide, y: 0.07, z: deep, px: at.x, py: top - 0.035, pz: at.z, mat: mats.musePlinth, tile: 0.8 });
		box(scene, "museumRavenTableBody", { x: wide - 0.22, y: 0.85, z: deep - 0.18, px: at.x, py: FLOOR + 0.425, pz: at.z, mat: mats.musePanel, tile: 1.2 });
		box(scene, "museumRavenTableFoot", { x: wide - 0.1, y: 0.06, z: deep - 0.06, px: at.x, py: FLOOR + 0.03, pz: at.z, mat: mats.musePlinth, tile: 0.8 });
		const LONG = 0.52;
		const spacing = wide / 3;
		const candidates = [
			{
				tag: "caged",
				title: "Raven, the villa's own",
				note: "three lumps and two folded plates: the bird that calls from the ridge",
				build: () => {
					const bird = buildBird(scene, mats);
					bird.root.setEnabled(true);
					bird.root.scaling.scaleInPlace(LONG / 0.52);
					bird.root.position.y = top;
					return bird;
				},
			},
			{
				tag: "stone",
				title: "Raven, cut from one block",
				note: "faceted stone on its own plinth, flat planes only",
				build: () => {
					const stone = buildRavenStone(scene, mats, { long: LONG * 0.86, tag: 0 });
					stone.root.position.y = top;
					return stone;
				},
			},
			{
				tag: "feathers",
				title: "Raven, feather by feather",
				note: "coverts over secondaries over primaries, laid on in rows",
				build: () => {
					const bird = buildRavenFeathers(scene, mats, { long: LONG, tag: 0, rows: 7 });
					bird.root.position.y = top;
					return bird;
				},
			},
		];
		for (let i = 0; i < candidates.length; i++) {
			const c = candidates[i];
			const x = at.x + (i - 1) * spacing;
			const made = c.build();
			// Every part of a candidate is named for the candidate, so a guard can weigh one without weighing the
			// others, and the master's choice can be taken out of the Villa without leaving the others named wrong.
			// The old part's own name is kept behind a tag rather than overwritten: overwriting it produced meshes
			// called `Ravencutfromoneblock`, which is a name and not a name.
			made.root.name = `museumRaven${c.tag}`;
			for (const m of made.root.getChildMeshes(false)) m.name = `museumRaven${c.tag}Part:${m.name}`;
			made.root.rotation.y = Math.PI / 2 - 0.5;
			made.root.position.x = x;
			made.root.position.z = at.z;
			// A card standing at the front of the table, one per candidate, so the visitor can tell them apart.
			// A card wider than the hall's own 0.56 m: the three names are longer than a hall card is built for, and
			// `plateCanvas` shrinks a title but never wraps one, so a narrow card turns the name into fine print or
			// lets it run off the bronze — `tools/museumcheck.js` weighs every card and names the fault.
			plate({ x: x - 0.16, y: top - 0.02, z: at.z - deep / 2 - 0.02, from: { x: x - 0.9, z: at.z - 2.2 }, title: c.title, note: c.note, wide: 0.94, high: 0.24 });
		}
		block(at.x - wide / 2 - 0.12, at.x + wide / 2 + 0.12, at.z - deep / 2 - 0.12, at.z + deep / 2 + 0.12);
	}

	// ---- 9. the fireflies ----------------------------------------------------
	// A footed glass case lined with dark cloth, with two of them going about inside it. They are the one
	// exhibit that is better in the gloom, and the one that proves the case glass is glass.
	{
		const at = { x: 12.5, z: -13.4 };
		const c = caseOf({ x: at.x, z: at.z, wide: 1.1, deep: 0.9, base: 0.85, top: 1.95 });
		// The box lined with dark cloth at the back and across the top. Without it the case is a glass box in
		// front of a pale wall, and a firefly's flash — a few millimetres of light — lifts a pixel there from
		// 105 to 142, which reads as a smudge. Lined, the same flash has something dark to stand out of.
		//
		// It used to be a case standing on the floor with its glass from skirting to ceiling — a two-metre black
		// rectangle in a bright hall, and 99 per cent of its face measured under L 45, which is a hole and not a
		// case. On a plinth, with the cloth only behind the glass, it reads as furniture with a dark interior.
		box(scene, "museumFireflyLiningBack", {
			x: 0.05, y: 1.06, z: 1.04, px: at.x - 0.42, py: (c.deckY + F + 1.9) / 2, pz: at.z, mat: mats.museNight,
		});
		box(scene, "museumFireflyLiningTop", {
			x: 0.86, y: 0.04, z: 1.04, px: at.x, py: F + 1.91, pz: at.z, mat: mats.museNight,
		});
		// The moss on the deck: the pair are told the ground is there, and they drop onto it
		// and go dark between flights like they do over the lawn.
		box(scene, "museumFireflyMoss", {
			x: 0.84, y: 0.06, z: 1.02, px: at.x, py: c.deckY + 0.03, pz: at.z, mat: mats.soil, tile: 0.35,
		});
		const flies = buildFireflies(scene, mats, { heightAt: () => c.deckY + 0.06, free: () => true }, {
			// `hover` is measured off the moss, and the pair bob about 0.4 m above and below the number, with a
			// quarter-metre of random lift on top, and they land on the moss between flights. The numbers are set so
			// that neither the bob nor the lift can push one through the brass cap: the glass ends at F + 1.95 and
			// the highest either of them reaches is about F + 1.9. Where they dip below the moss on the way down the
			// moss hides them, which is what a landing looks like from outside a case.
			spots: [
				{ x: at.x - 0.12, z: at.z - 0.18, roam: 0.2, hover: 0.22, seed: 11, bold: 1.0, period: 1.9 },
				{ x: at.x + 0.12, z: at.z + 0.2, roam: 0.18, hover: 0.3, seed: 23, bold: 0.9, period: 2.4 },
			],
		});
		flies.night(true);
		// The card stands to the SIDE of the case, not in front of it. In front, it covered the middle of a dark
		// box and the exhibit read as a slab with a sign nailed to it; the glow is the exhibit, and nothing goes
		// between the visitor and the glow.
		plate({ x: at.x + 1.0, y: F + 1.35, z: at.z + 1.05, from: { x: at.x + 2.4, z: at.z + 1.5 }, title: "Fireflies", note: "two of them, abroad in the garden after dark" });
		beasts.push((time, delta) => flies.animate(time, delta));
	}

	// ---- 10. the koi, in their tanks ----------------------------------------
	// Three glass tanks in a row at the end of the hall. The pond keeps its four fish; these are built by
	// the same `buildKoi` and swim the same way, in a basin a tenth the width and close enough to see the
	// scales on.
	{
		const tanks = [
			{ at: 14.1, specs: [{ long: 0.52, mat: "koiKohaku", speed: 0.13, bold: 1.0, seed: 11 }], title: "Kohaku", note: "the biggest of the pond's four" },
			{ at: 17.0, specs: [
				{ long: 0.44, mat: "koiLacery", speed: 0.15, bold: 0.8, seed: 23 },
				{ long: 0.4, mat: "koiGold", speed: 0.17, bold: 0.7, seed: 37 },
			], title: "Lacery and Gold", note: "they come to the bank when you stand at it" },
			{ at: 19.9, specs: [{ long: 0.34, mat: "koiPearl", speed: 0.2, bold: 0.2, seed: 51 }], title: "Pearl", note: "the small one, and the shy one" },
		];
		for (const t of tanks) {
			// Waist-high, for the same sight-line as the great tank: at 1.1 the koi were a black band under a
			// brass rim from the entry, and the fish showed only when a visitor put their face over the glass.
			const basin = tankOf({
				x0: t.at - 1.0, x1: t.at + 1.0, z0: -16.6, z1: -15.5,
				base: 0.34, waterTop: 0.86, rim: 0.14, waterBottom: 0.06,
			});
			const school = buildKoi(scene, mats, {
				plan: basin.plan,
				middle: { x: t.at, z: -16.05 },
				waterY: basin.plan.waterY,
				splash: null,
				visitor: () => camera.position,
			}, { specs: t.specs });
			plate({
				x: t.at, y: F + 1.35, z: -14.55, from: { x: t.at, z: -12.4 }, wide: 0.6, high: 0.19,
				title: t.title, note: t.note,
			});
			beasts.push((time, delta) => school.animate(time, delta));
		}
	}

	// ---- two benches ---------------------------------------------------------
	// Off the centre line, not on it. They used to stand at x 17, which is the arrival line: a visitor walking
	// straight in from the stair walked into a bench. They sit beside the aisle now, facing the tank, and the
	// aisle is clear the whole length of the hall.
	benchOf({ x: 15.4, z: -2.2 });
	benchOf({ x: 18.6, z: -12.2 });

	// ==========================================================================
	// WHAT WAS BUILT: a name, a light list, and no fog
	// ==========================================================================
	let made = scene.meshes.filter((m) => !before.has(m));
	for (const m of made) {
		// The glass and the water are already named for what they are; the animals are not, so the prefix
		// goes on everything and a console that says `koi1Flank` is not left wondering whether it is
		// looking at the pond or at the museum.
		if (!/^museum/.test(m.name)) m.name = `museum${m.name.charAt(0).toUpperCase()}${m.name.slice(1)}`;
		m.applyFog = false; // the garden's haze is outdoors; this room's air is still
		m.castShadow = false; // nothing above shines down, so nothing here may throw a shadow up there
	}
	// The scrolls, rails, plinths, posts and plates are folded the same way the garden is (`src/merge.js`):
	// four hundred and sixty meshes in a room a visitor stands in for a minute is a thousand draw calls in
	// the minute, and every one of the solids shares a material with a dozen others. Everything that MOVES
	// is a child of a turning root — the animals in their cases — and the fold leaves a parented mesh alone,
	// as it leaves the glass and the water (transparent) alone.
	const ask = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
	if (!(Number(ask.get("fold") ?? 1) <= 0)) {
		const fold = mergeStatic(scene, made, { name: "museumFolded", cell: 8 });
		made = fold.made;
	}

	// Nothing that burns above ground shines down here. Every lamp in the Villa that has not already been
	// promised to one room — the villa's room lamps and the store's say whose they are with
	// `includedOnlyMeshes` — is told to leave the museum alone, and the museum's own six are told to go
	// no further than the meshes of this room. That is what keeps the room inside the six lights these
	// shaders hold: see `maxSimultaneousLights` in `src/materials.js`, and the note up in the lamps.
	for (const lamp of scene.lights) {
		// Including a mesh is only half of what a light has to be told. Babylon asks a light whether it may
		// touch a mesh in this order: "am I shut out of it?" first, and only then "was I asked for it?" — so a
		// lamp that is put on this room's own exclusion list cannot be called back by its own list of meshes.
		// The museum's six are in the scene by now, so they have to be stepped over here or the hall would be
		// lit by nothing at all, which is exactly what the first pictures of it showed.
		if (own.has(lamp)) continue;
		if (lamp.includedOnlyMeshes && lamp.includedOnlyMeshes.length) continue;
		lamp.excludedMeshes = [...(lamp.excludedMeshes || []), ...made];
	}
	for (const lamp of [wash, ...lamps]) lamp.includedOnlyMeshes = made;

	// ---- the key -------------------------------------------------------------
	// Where the visitor was before they came down, so the same key that brought them can put them back.
	let inside = false;
	let was = null;
	// The hall is a sealed concrete box six metres under the east lawn with no window and no stair. Left
	// visible while the visitor is upstairs, its 460 meshes still fall inside the camera's frustum whenever
	// the sight looks east, and the renderer draws them into the frame and the depth map through the solid
	// lawn. Hiding `isVisible` (and not `setEnabled`, which `tools/museumcheck.js` asks of ray-picked cards
	// after returning upstairs) takes the whole hall out of the outdoor frame for nothing.
	const shown = made.filter((m) => m.isVisible);
	let visibleNow = true;
	const syncVisible = (want) => {
		if (want === visibleNow) return;
		visibleNow = want;
		for (const m of shown) m.isVisible = want;
	};
	syncVisible(false);
	scene.onBeforeRenderObservable.add(() => {
		syncVisible(inside || (camera ? camera.position.y < -1.5 : false));
	});

	const comeDown = () => {
		was = { p: camera.position.clone(), r: camera.rotation.clone(), flying: walk ? walk.flying() : false };
		if (walk && walk.flying()) walk.fly(false);
		camera.position.set(ARRIVAL.x, F + EYE, ARRIVAL.z);
		camera.rotation.set(ARRIVAL.pitch, ARRIVAL.yaw, 0);
		if (walk) walk.settle();
		inside = true;
		syncVisible(true);
	};
	const goUp = ({ restore = true } = {}) => {
		if (restore && was) {
			camera.position.copyFrom(was.p);
			camera.rotation.copyFrom(was.r);
			if (walk && was.flying) walk.fly(true);
		}
		inside = false;
		if (walk) walk.settle();
		syncVisible(camera ? camera.position.y < -1.5 : false);
	};

	return {
		meshes: made,
		lamps: [wash, ...lamps],
		blocks,
		hall: HALL,
		inside: () => inside,
		toggle: () => (inside ? goUp() : comeDown()),
		leave: goUp,
		/** A ground for the visitor's feet down here: the tiles everywhere, and no tanks. */
		ground: {
			heightAt: () => F,
			free: (x, z) => {
				if (!within(x, z, 0.25)) return false;
				for (const [x0, x1, z0, z1] of blocks) {
					if (x > x0 - 0.2 && x < x1 + 0.2 && z > z0 - 0.2 && z < z1 + 0.2) return false;
				}
				return true;
			},
			// The way out of a rectangle this room refuses, and the reason is the same as `nearestFree` in
			// src/ground.js: the walk asks for one step at a time, so a visitor standing inside a tank or a case finds
			// every step's destination inside it too and can never walk toward its edge. The room keeps a visitor in
			// (see `animate` below), so the search stops at the hall's own walls rather than reaching for the garden.
			// It asks `this.free` rather than copying the rules, so the two can never disagree about what is standable.
			nearestFree: function (x, z) {
				if (this.free(x, z)) return { x, z, distance: 0 };
				for (let reach = 0.5; reach <= 40; reach *= 2) {
					const step = Math.max(0.5, reach / 6);
					let best = null;
					for (let dx = -reach; dx <= reach; dx += step) {
						for (let dz = -reach; dz <= reach; dz += step) {
							if (Math.max(Math.abs(dx), Math.abs(dz)) < reach - step) continue;
							const px = x + dx, pz = z + dz;
							if (!this.free(px, pz)) continue;
							const distance = Math.hypot(dx, dz);
							if (!best || distance < best.distance) best = { x: px, z: pz, distance };
						}
					}
					if (best) return best;
				}
				return null;
			},
		},
		animate(time, delta) {
			// Confined while they are down here. On the wing the walk lets go of every keep-off rectangle in
			// the garden, which is right upstairs and ruinous here: without this a visitor who took the air in
			// the hall would go up through the ceiling and come down inside the earth above the roof, or out
			// through a wall and into the same. The room keeps them, walls and ceiling both.
			if (inside) {
				const pad = 0.35;
				camera.position.x = Math.min(HALL.x1 - pad, Math.max(HALL.x0 + pad, camera.position.x));
				camera.position.z = Math.min(HALL.z1 - pad, Math.max(HALL.z0 + pad, camera.position.z));
				camera.position.y = Math.min(TOP - 0.35, Math.max(F + 0.4, camera.position.y));
			}
			if (inside || (camera && camera.position.y < -1.5)) {
				for (const move of beasts) move(time, delta);
			}
		},
	};
}
