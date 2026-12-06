// The list of address-bar switches, read out of `src/main.js` rather than restated anywhere.
//
// Two tools need it: `tools/switches.js` walks every one of them, and `tools/nonsense.js` feeds every one of them a
// value that cannot be used. Reading it from the block in `src/main.js` is the only way the list cannot drift from
// what the file says, and the only way a switch added to the Villa turns up in both checks the day it is added.
import fs from "node:fs";

export function documentedSwitches(source = fs.readFileSync("src/main.js", "utf8")) {
	const lines = source.split("\n");
	const start = lines.findIndex((l) => l.includes("Small switches, for looking at the Villa"));
	const end = lines.findIndex((l, i) => i > start && l.includes("new URLSearchParams(window.location.search)"));
	if (start < 0 || end < 0) throw new Error("the switch list in src/main.js could not be found");
	const block = lines.slice(start, end).join("\n");

	// Every `?name=value` in the block, in the order they are written.
	const found = new Map();
	for (const m of block.matchAll(/\?([a-zA-Z][a-zA-Z0-9]*)=([^\s,;)]*)/g)) {
		if (!found.has(m[1])) found.set(m[1], m[2]);
	}
	// Three of them are written with the value left blank because any number will do, and two need a value
	// the comment cannot give in one word. Filled here, and nowhere else.
	const fill = {
		view: "-8.25,1.6,16.5,3.1416,0.35",
		shadowq: "high",
		knee: "0.6",
		white: "1.4",
		desat: "0.3",
	};
	for (const [name, value] of Object.entries(fill)) if (!found.has(name) || !found.get(name) || /^[|x]/.test(found.get(name))) found.set(name, value);
	return found;
}
