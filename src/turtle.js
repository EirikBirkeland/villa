// A Southeast Asian box turtle, facing +Z, with its toes on the origin plane.
import { texture, bumpFromCanvas } from "./textures.js";
import { randomGenerator } from "./noise.js";
import { joint, smooth } from "./turtle-form.js";
import { shell, shellCanvas } from "./turtle-shell.js";
import { makeHead } from "./turtle-head.js";
import { limbs } from "./turtle-legs.js";

const { PBRMaterial, Color3 } = BABYLON;
export const LONG = 0.18;

function scales() {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 512;
	const random = randomGenerator(855);
	const g = canvas.getContext("2d");
	g.fillStyle = "#aeb0a9";
	g.fillRect(0, 0, 512, 512);
	for (let row = -1; row < 30; row++) {
		for (let column = -1; column < 24; column++) {
			const x = (column + (row % 2) * 0.5) * 512 / 23 + (random() - 0.5) * 4;
			const y = row * 512 / 29 + (random() - 0.5) * 3.7;
			const grey = 204 + Math.floor(49 * random());
			g.fillStyle = "rgb(" + [grey, grey, grey] + ")";
			g.beginPath();
			g.ellipse(x, y, 9.56 + random() * 2.2, 7.7 + random() * 1.93, random() - 0.5, 0, Math.PI * 2);
			g.fill();
		}
	}
	return canvas;
}

export function materials(scene) {
	function finish(name, roughness, sheen, value = 1) {
		const material = new PBRMaterial("turtle" + name, scene);
		material.albedoColor = new Color3(value, value, value);
		material.metallic = 0;
		material.roughness = roughness;
		material.specularIntensity = sheen;
		material.environmentIntensity = 0.6;
		material.maxSimultaneousLights = 12;
		material.backFaceCulling = false;
		material.twoSidedLighting = true;
		return material;
	}
	const mats = {
		turtleShell: finish("Shell", 0.47, 0.094, 0.147),
		turtleShellDark: finish("ShellDark", 0.71, 0.036, 0.14),
		turtleCream: finish("Cream", 0.64, 0.1, 0.168),
		turtleSkin: finish("Skin", 0.59, 0.09, 0.13),
		turtleWhite: finish("White", 0.21, 0.39),
		turtleBrown: finish("Brown", 0.33, 0.118, 0.482),
		turtleBlack: finish("Black", 0.17, 0.36, 0.64),
	};
	mats.turtleWhite.emissiveColor = new Color3(0.41, 0.41, 0.39);
	mats.turtleShell.emissiveColor = new Color3(0.007, 0.005, 0.002);
	mats.turtleSkin.emissiveColor = new Color3(0.005, 0.004, 0.002);
	if (typeof document !== "undefined") {
		const covers = [
			[mats.turtleShell, shellCanvas(), 0.104],
			[mats.turtleSkin, scales(), 0.106],
		];
		for (const [coat, canvas, relief] of covers) {
			coat.albedoTexture = texture(scene, canvas, { name: coat.name });
			coat.bumpTexture = texture(scene, bumpFromCanvas(canvas, 3), { name: coat.name + " relief", gamma: false });
			coat.bumpTexture.level = relief;
		}
	}
	return mats;
}

export function build(scene, mats, { parent = null } = {}) {
	const root = joint(scene, parent, "");
	const body = joint(scene, root, "Body");
	shell(scene, body, mats);
	const nodes = { root, body, settleDepth: 0.00556, ...limbs(scene, body, mats), ...makeHead(scene, body, mats) };
	nodes.restOn = stone => settle(nodes, stone);
	pose(nodes, 0);
	return nodes;
}

// Fold the feet inward as the head withdraws. The eyes close first and
// reopen only as the neck comes clear of the front of the shell.
export function pose(nodes, time, tuck = 0, shut = 0) {
	const { head, throat, eyes, legs, tail } = nodes;
	const out = 1 - tuck;
	nodes.body.position.y = -nodes.settleDepth * smooth(tuck);
	const breath = Math.sin(time * 1.36);
	head.position.set(0, 0.025 + out * (0.0031 + 0.00149 * breath), 0.017 + out * (0.043 + 0.00251 * Math.sin(0.9 * time)));
	head.rotation.x = 0.238 * tuck + out * (0.066 * Math.sin(time * 0.83) + 0.018 * breath);
	head.rotation.y = 0.4 * out * Math.sin(time * 0.35);
	head.rotation.z = 0.043 * out * Math.sin(time * 0.55);
	throat.scaling.y = 1 + 0.063 * out * breath;
	tail.rotation.y = 0.071 * Math.sin(time * 0.57);
	tail.scaling.z = 1 - 0.65 * tuck;

	const blink = Math.max(shut, smooth((tuck - 0.08) * 4.9));
	for (const { visible, lids } of eyes) {
		visible.setEnabled(blink < 0.97);
		lids[0].rotation.x = 0.87 * (1 - blink);
		lids[1].rotation.x = -0.82 * (1 - blink);
	}
	for (const { shoulder, palm, side, end, adjustment = 0 } of legs) {
		const folded = smooth((tuck - 0.07) * (end === 1 ? 1.13 : 1.04));
		const phase = time * 0.86 + side * 2.2 + end;
		const flex = Math.max(0, Math.sin(phase)) ** 8 * out;
		shoulder.position.x = side * (0.031 - 0.025 * folded);
		shoulder.position.z = end * (0.0325 - 0.029 * folded);
		shoulder.position.y = 0.0208 + 0.0185 * folded + adjustment * (1 - folded);
		shoulder.rotation.y = -side * end * folded * 0.41;
		palm.rotation.x = end * (0.46 * folded - flex * 0.145);
		palm.rotation.y = side * end * (0.19 + 0.11 * flex - 0.56 * folded);
	}
}

// Set the basking pose once. Read the stone at each of the four feet,
// because its bounding box can stand a hand above the actual surface.
function settle(nodes, stone) {
	const { Vector3, Ray } = BABYLON;
	const { root, legs } = nodes;
	const scale = root.scaling.x;
	const down = new Ray(Vector3.Zero(), Vector3.Down(), 1);
	const feet = legs.map(({ side, end }) => [side * 0.053 * scale, end * 0.068 * scale]);
	const cos = Math.cos(root.rotation.y);
	const sin = Math.sin(root.rotation.y);
	const height = (x, z) => {
		down.origin.set(root.position.x + x * cos + z * sin, root.position.y + 0.25, root.position.z - x * sin + z * cos);
		const hit = down.intersectsMesh(stone);
		return hit.hit ? hit.pickedPoint.y : null;
	};
	const centre = height(0, 0);
	if (centre === null) return;
	const support = feet.map(([x, z]) => height(x, z));
	if (support.includes(null)) {
		root.position.y = centre - 0.003;
		return;
	}
	const [a, b, c, d] = support;
	const riseX = (c + d - a - b) / (4 * 0.053 * scale);
	const riseZ = (b + d - a - c) / (4 * 0.068 * scale);
	const mean = (a + b + c + d) / 4;
	root.rotation.z = Math.atan(riseX);
	root.rotation.x = -Math.atan(riseZ);
	root.position.y = Math.max(mean - 0.0012, centre - 0.006 * scale);
	nodes.settleDepth = Math.max(0, root.position.y + 0.00556 * scale - centre) / scale;
	feet.forEach(([x, z], index) => {
		const difference = support[index] - (root.position.y + x * riseX + z * riseZ) - 0.0014;
		legs[index].adjustment = Math.min(0.007, Math.max(-0.009, difference / scale));
	});
}
