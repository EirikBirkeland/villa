# The models in this folder

## `gecko-dook.glb` — a small lizard, 846 triangles, no textures

- Made by **dook**, from Poly Pizza: <https://poly.pizza/m/3FxwLOrGiNL>
- Licence: **Creative Commons Attribution 3.0** (<https://creativecommons.org/licenses/by/3.0/>)
- Kept here as a copy, not fetched: nothing in the Villa is loaded from another website.
- One mesh, three flat colours (a pinkish body `#F44336`, near-black eyes `#1A1A1A`, cyan `#00BCD4`), 846
  triangles, no images and no bones. Its own units are about twenty times a metre, so it is scaled on the way in.

Credit as the licence asks, wherever the Villa's credits are read:
"Small lizard model by dook, https://poly.pizza/m/3FxwLOrGiNL, licensed CC BY 3.0."

## `frog-propworkbench.js` — the pond frogs

- A marsh frog sculpted in code, 14 cm snout to vent, in our own `../PropWorkbench` (`props/frog/sculpted.js`).
  Copied here with the part names changed from `fr…` to `frog…`, the tiny parts made coarser, and two small
  helpers added (`LONG`, `lids`). No outside model is used; the downloaded frog it was compared with there
  (Poly Pizza, jeremy, CC BY 3.0) is not in the Villa.
- Used by `src/creatures.js` for the five frogs on the pond's stones and for the frog in the Museum.

## `turtle-propworkbench.js` — the pond turtles

- A little pond turtle sculpted in code, 18 cm, in our own `../PropWorkbench` (`props/cuteturtle/sculpted.js`), which
  was drawn from the owner's own PropLathe turtle (`/work/PropLathe/props/cat`, step 37). Copied here with the names
  changed from `ct…` to `turtle…`, the small parts built coarser, the squash built into each sphere instead of set as
  scaling (so the parts can be joined), and the Workbench's idle and cheer replaced by `pose` (head in and out, blink).
- The Poly Haven shell the Workbench compared it with is not used. Used by `src/creatures.js` for the two turtles on the
  pond's stones.

## `cat-propworkbench.js` — the sala cat

- A procedural ginger tabby, 34 cm sitting up. Its face, torso, limbs and tail are built here from curved cross sections.
- The original PropWorkbench cat remains in the Villa through v0.192.0. Both are original models with no outside assets.
