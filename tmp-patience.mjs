import { chromium } from "playwright-core";
import { PNG } from "pngjs";
const url = process.argv[2];
const spread = (b) => { const p = PNG.sync.read(b); const s = new Set();
  for (let i = 0; i < p.data.length; i += 4*97) { s.add((p.data[i]>>3)*1024+(p.data[i+1]>>3)*32+(p.data[i+2]>>3)); if (s.size>400) break; } return s.size; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox","--disable-dev-shm-usage","--use-angle=vulkan","--enable-features=Vulkan","--hide-scrollbars"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(url, { waitUntil: "load", timeout: 120000 });
let t = 0;
for (const w of [5,5,10,10,15,15,20,20,30,30]) { await sleep(w*1000); t += w; console.log(`${t}s: ${spread(await p.screenshot())} colours`); }
// and the frame count the page itself reports
console.log(await p.evaluate(() => { const v = window.__villa; return `painted ${v && v.clouds && v.clouds.material.painted ? "yes" : "no"}, meshes ${v && v.scene ? v.scene.meshes.length : "?"}`; }));
await b.close();
