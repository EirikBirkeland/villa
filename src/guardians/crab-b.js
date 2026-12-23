import { buildRegent } from "./crab-a.js";
import { wardenInfo } from "../guardian-library.js";

export const info = { ...wardenInfo, name: "The Eclipse Regent", color: "#95ff22" };

export function buildGuardian(scene) {
	return buildRegent(scene, info, true);
}
