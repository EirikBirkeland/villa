// Stories told at Baan Kaew. Only the current visitor is named on screen.
const stories = {
	warden: [
		"The first well was dug beneath a slumbering claw.",
		"To this day, the gardener lowers the bucket in silence.",
	],
	"naga-a": [
		"Three brothers once fought over the river.",
		"The river gave them a single body to share.",
	],
	"naga-b": [
		"She coils around the moon’s reflection each night.",
		"On moonless nights she comes looking for it here.",
	],
	"roc-a": [
		"The sun left one red feather on the roof of the villa.",
		"By morning it had hatched and burnt through the tiles.",
	],
	"roc-b": [
		"His wings carry the first rain over the mountains.",
		"Count the seconds between his cry and the thunder.",
	],
	"elephant-a": [
		"Three trunks drink from three different seas.",
		"When the heads bow together, the rice fields flood.",
	],
	"elephant-b": [
		"A king built this elephant to count the hours of his reign.",
		"His palace is dust, and the gears still turn.",
	],
	"manta-a": [
		"Seven stars once fell into the spring.",
		"She lifts them on her wings so sailors can find their way.",
	],
	"manta-b": [
		"The last pearl diver followed a little blue light.",
		"His boat is still tied to the pier.",
	],
	"tiger-a": [
		"She came down from the hills in a year without rain.",
		"Her paw prints held ice until noon.",
	],
	"tiger-b": [
		"They drowned the forest fire in this pool.",
		"By dusk the embers had grown teeth.",
	],
	"lotus-a": [
		"The gardener planted a single red seed.",
		"Now the flower waits by the path he used to take.",
	],
	"lotus-b": [
		"At dawn she dances for the flowers that closed overnight.",
		"Each hand remembers a different spring.",
	],
	"kraken-a": [
		"An anchor lies buried under the pool tiles.",
		"Something far out at sea still pulls on the chain.",
	],
	"kraken-b": [
		"He stole his colours from the temple windows.",
		"At sunrise the monks found only clear glass.",
	],
	"mantis-a": [
		"One orchid in the garden turns away from the sun.",
		"It follows the sound of wings instead.",
	],
	"mantis-b": [
		"His army went home a thousand summers ago.",
		"He still sharpens both blades before the morning bell.",
	],
};

export const titleTime = { start: 2.35, fadeIn: .65, end: 10.6, fadeOut: .85 };

export function guardianIntroduction() {
	const caption = document.createElement("div");
	caption.id = "guardian-intro";
	caption.hidden = true;
	caption.setAttribute("role", "status");
	caption.innerHTML = `<h2></h2>
		<svg viewBox="0 0 300 20" aria-hidden="true" fill="none" stroke="currentColor">
			<path d="M0 10h119l6-2 6 2-6 2-6-2m62 0h119m-119 0-6-2-6 2 6 2 6-2"/>
			<path d="M150 18Q140 8 150 1Q160 8 150 18ZM150 18Q139 18 135 6Q146 8 150 18Q154 8 165 6Q161 18 150 18Z"/>
		</svg><p></p><p></p>`;
	document.body.append(caption);
	const [first, second] = caption.querySelectorAll("p");
	let current;
	return {
		update(id, name, t) {
			const { start, fadeIn, end, fadeOut } = titleTime;
			if (t <= start || t >= end) {
				if (!caption.hidden) caption.hidden = true;
				return;
			}
			if (id !== current) {
				caption.querySelector("h2").textContent = name;
				[first.textContent, second.textContent] = stories[id];
				current = id;
			}
			caption.hidden = false;
			caption.style.opacity = Math.min(1, (t - start) / fadeIn, (end - t) / fadeOut);
		},
		hide() { caption.hidden = true; },
	};
}
