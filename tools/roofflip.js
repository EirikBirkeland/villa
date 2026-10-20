// A quick probe of the sala's roof: does the roof's underside draw when culling is taken off?
// Run with: node tools/live.js tools/roofflip.js pictures/tmp-roofflip.png "http://localhost:8090/villa/index.html?view=3.5,1.6,11,2.25,-0.02&hour=17.5&still=1"

const scene = window.__villa.scene;
const roof = scene.getMeshByName("salaRoof");
const m = roof.material;
m.backFaceCulling = false;
m.sideOrientation = 2; // BABYLON.Constants.DOUBLESIDE
console.log(
	"roof material",
	m.name,
	"sideOrientation",
	m.sideOrientation,
	"backFaceCulling",
	m.backFaceCulling
);
