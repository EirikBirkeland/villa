// Paint the two million shell texels while the main thread builds the joints.
import { noiseField, bumpFromField } from "./noise.js";

const size = 1024;
const field = noiseField(size, 57, 4, 728);
const lacquer = new ImageData(size, size);
for (let pixel = 0; pixel < field.length; pixel++) {
	const start = 4 * pixel;
	const grey = 255 * (0.31 + 0.73 * field[pixel]);
	lacquer.data[start] = lacquer.data[start + 1] = lacquer.data[start + 2] = grey;
	lacquer.data[start + 3] = 255;
	field[pixel] = lacquer.data[start] / 255;
}
const bump = bumpFromField(field, size, 11, new OffscreenCanvas(size, size));
const grain = bump.getContext("2d").getImageData(0, 0, size, size);
postMessage([lacquer, grain], [lacquer.data.buffer, grain.data.buffer]);
