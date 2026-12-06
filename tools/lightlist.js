// Every light in the scene, with where it stands and whether it is burning.
//
//   node tools/lightlist.js [url of the Villa]
//
// A lamp that is not in the list was never built; one that is in the list and says OFF is being put out by
// the day cycle or by a switch on the address bar. Nothing here decides what is good — it only says what is.
import { launchBrowser, settle } from "./browser.js";
const { browser: browser } = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
await page.goto(process.argv[2], { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__villa && window.__villa.scene.isReady(), null, { timeout: 120000 });
await settle(page);
const rows = await page.evaluate(() => window.__villa.scene.lights.map(l => {
  const p = l.getAbsolutePosition();
  return `${l.name.padEnd(24)} ${l.getClassName().padEnd(14)} at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} i${l.intensity.toFixed(2)} range ${l.range} ${l.isEnabled() ? "on" : "off"}`;
}));
console.log(rows.join("\n"));
await browser.close();
