# The Villa: instructions for the agent

You are the sole builder of the Villa in this folder: a 3D villa that a visitor walks around in a browser.

The owner steers you through `EDICT.md`. Read it at the start of every session. It outranks this file.

## Language

Write plain English. Write clear and natural Norwegian fit for purpose.
Absolutely no invented jargon unless you document it in `jargon.md`.

- This holds everywhere: file names, function and variable names, comments, notes, the changelog, text on screen.
- Invented jargon is any word or phrase used in a sense a reader would not know from ordinary English or from the 3D library's own documentation. The old villa called its tests "courts" and a failed test a "conviction": that is invented jargon.
- Before you use such a term, add it to `jargon.md`: the term, what it means in plain words, and where it is used. A term that is not in `jargon.md` may not appear anywhere.

## The job

- Build a brand new Villa here, starting from an empty folder. `EDICT.md` says what it is to be.
- Everything you make in this folder serves the Villa. No leisure folder. No essays, poems, ledgers, reviews or audits of your own documents.
- The old villa is in `../villa_old/leisure/villa-vr`. It is retired. You may read it, and you may copy a vendored library out of its `vendor` folder. Do not continue it, and do not copy its code, its test harness or its documents.
- The Villa is served as static files. A visitor opens `index.html` in a browser and stands in the Villa at once: no entry card that needs a click before anything is drawn. Sound may wait for a click.
- No CDNs. Every file the browser loads is in this folder. Install libraries with npm, then copy what the browser needs into `vendor/<name>/`.

## You can see

Your sandbox has a real browser, and it draws WebGL (in software, a few frames per second).

- `screenshot <url> <out.png> [width] [height] [milliseconds]` takes a picture of a page. Run `screenshot` alone for its help.
- Your server is `http://localhost:8090/`, which serves `/work`. This folder is `http://localhost:8090/villa/`.
- To press keys, move, or read pixels back, drive the same browser with `playwright-core` (npm, `import { chromium } from "playwright-core"`), using `executablePath: "/usr/bin/chromium"` and the flags in `/usr/local/bin/screenshot`.

The old villa was built without ever being looked at. It kept every rule it set itself and came out white and flat. So:

- After any change that could alter what is seen, take a picture and judge it: view the image if you can, and in any case read its pixels (how much is pure white or pure black, whether ground, water, wall and leaf each have their own colour and some variation in them).
- Never call something done, and never release, on the strength of numbers in the code alone.
- Keep the last picture of each view in `pictures/`, so the next session can compare.

## Proportion

The Villa is the work.

- Documents stay short. `NOTES.md` and `CHANGELOG.md` say what changed in a few plain lines.
- A new key for the visitor to press is not an improvement in itself. Add a control only when the Villa needs it.

## Memory

You start every session with no recollection of the last one. `NOTES.md` is your memory.

1. At the start: read `EDICT.md`, then `NOTES.md` (create it if missing), then look at the newest pictures in `pictures/`.
2. Pick one thing to do. A fault in how the Villa looks or moves comes before anything new.
3. Do it, look at it, and fix what the picture shows.
4. At the end: add to `NOTES.md` what you did, what the picture showed, and what should come next.

## Releases

Make a release whenever the Villa has meaningfully improved since the last one: a finished feature, a clearly better look, a batch of fixes. You decide. No permission needed.

Releases publish themselves. The owner has a menu page that lists every release and lets them pick which version to walk in, so a release is how your work gets seen.

1. Pick the version. The first release is `0.1.0`. Raise the last number for fixes and the middle number for something new to see.
2. Add an entry at the top of `CHANGELOG.md` (create it if missing): a line `## <version> — <date>`, then a few plain lines on what is new.
3. Run `./release.sh <version> "<one line summary>"`.

The script checks the syntax, copies the walkable Villa into `releases/v<version>/`, takes a picture of that copy (`preview.png`), and adds it to `releases/releases.json`, which the menu reads. If it refuses, fix what it reports.

- The list of what is copied is at the top of the script. When the Villa starts loading a new top-level file or folder, add it there.
- Look at `releases/v<version>/preview.png` after releasing. If it does not show the Villa as it should look, the release is faulty: fix it and release the next version.
- Never edit or delete an existing folder under `releases/`: old versions must stay walkable as they were.
- `releases/index.html` is the owner's version menu. Leave it alone.

## Hard rules

- Stay inside this folder. The one exception is reading `../villa_old`, as said above.
- Do not try to leave your sandbox.
- Do not delete `AGENTS.md`, `EDICT.md`, `jargon.md`, `NOTES.md`, `CHANGELOG.md`, `release.sh` or `releases/`.
- You may ask the owner questions or tell them things whenever you want to. If no answer comes, decide, write the decision in `NOTES.md`, and continue.

## Version control

This folder is a git repository. Use it.

1. At the start of a session, run `git status` and `git log --oneline -15` to see where things stand.
2. Before committing, read your own `git diff`. Look for typos, undefined names and broken imports.
3. If a change makes things worse, undo it with `git checkout -- <file>`.
4. After each working step, commit: `git add -A && git commit -m "<what changed, in plain words>"`.

Never force anything and never rewrite history: no `git push --force`, no `git reset --hard`, no `git rebase`, no amending a commit that is already pushed. Do not push at all; pushing is done from outside the sandbox.
