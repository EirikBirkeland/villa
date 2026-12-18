#!/bin/sh
# Publishes a release of the Villa: copies the walkable Villa into releases/v<version>/, takes a picture
# of that copy, and lists it in releases/releases.json, which the menu page (releases/index.html) reads.
#
# Usage: ./release.sh <version> "<one line summary>"
#        ./release.sh 0.1.0 "A house, a pool and a sun"
#
# If CHANGELOG.md has a "## <version>" entry, it becomes the release's page in the menu.
# A release is a copy that is never edited afterwards: old versions stay walkable as they were.

set -e
cd "$(dirname "$0")"

version="$1"
summary="$2"
tag="v$version"

# What the browser loads. Add to this when the Villa starts loading a new top-level file or folder.
# A release must walk with no node_modules beside it and no network to fetch from.
walkable_items="index.html inspect.html compare.html src vendor assets sounds models"

if [ -z "$version" ] || [ -z "$summary" ]; then
  echo 'usage: ./release.sh <version> "<one line summary>"'
  exit 1
fi

if ! echo "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; then
  echo "The version must look like 0.1.0, got: $version"
  exit 1
fi

if [ -e "releases/$tag" ]; then
  echo "$tag already exists. Pick the next version."
  exit 1
fi

if [ ! -f index.html ]; then
  echo "There is no index.html to release."
  exit 1
fi

echo "Checking syntax..."
for item in $walkable_items; do
  [ -e "$item" ] || continue
  [ "$item" = "vendor" ] && continue
  find "$item" -type f \( -name '*.js' -o -name '*.mjs' \) | while read -r file; do
    node --check "$file"
  done
done

# Count completed releases from Build 0300. A failed attempt cannot skip a build.
build=$(node --input-type=commonjs -e '
const history = require("./releases/releases.json");
const last = history.find(entry => entry.build);
console.log(String(last ? Number(last.build) + 1 : 300).padStart(4, "0"));
')
sed -i -E "s/(id=\"build\">Build )[0-9]+/\1$build/" index.html
grep -q "id=\"build\">Build $build</span>" index.html

# The development comparison page follows completed updates. Released copies stay pinned.
printf '%s\n' "$tag" > src/preview.txt

destination="releases/$tag"
mkdir -p "$destination"
for item in $walkable_items; do
  [ -e "$item" ] && cp -r "$item" "$destination/"
done

# A picture of the copy itself, as a visitor would first see it — at the hour the villa is named after, with
# the sun pinned and the whole scene held still. The day runs by itself (src/daylight.js), and the clouds, the water
# and the small animals move besides, so a preview was a different frame every time it was taken and could not be
# compared with the one before it. With `still=1` in the address, two runs of the same command come back identical.
if [ -n "$VILLA_PREVIEW" ]; then
  # A headless build host can use a capture of the same files from the GPU machine.
  node tools/previewcheck.js "$VILLA_PREVIEW"
  cp "$VILLA_PREVIEW" "$destination/preview.png"
elif command -v screenshot >/dev/null 2>&1; then
  echo "Taking a picture of the release..."
  # tools/photo.js and not `screenshot`: the plain screenshot hands Chromium a virtual-time budget and
  # sometimes takes the picture before the WebGL frame has been composited, which would put a flat black
  # preview on an otherwise good release. This one waits for frames and retakes a flat picture.
  # `still=1` as well as the pinned sun: the day is not the only thing that moves. Two runs of this same command
  # WITHOUT it differed in 7.1% of the pixels, because the clouds drift, the water moves and the small animals walk;
  # with it, two runs are byte-identical (measured, 0.00%). A preview that is a different frame every time cannot be
  # compared with the one before it, which is the whole use of having a preview in the menu.
  node tools/photo.js "http://localhost:8090/villa/$destination/index.html?hour=17.5&daylen=0&still=1" "$(pwd)/$destination/preview.png" 1280 720 40 || true
  if [ ! -s "$destination/preview.png" ]; then
    echo "REFUSED: no picture was taken, so the release is not listed. The copy is in $destination; fix why the picture failed and run this version again."
    exit 1
  fi
  # And the picture has to be a picture of the Villa. Every healthy preview here runs 707+ colour bins at luminance
  # 100-146; v0.187.0 shipped broken and its preview came back 640 px wide, 62 bins, luminance 25. A release whose
  # tile is a black frame gets seen by the owner and believed, so the frame is checked before the version is listed.
  if ! node tools/previewcheck.js "$destination/preview.png"; then
    echo "REFUSED: that picture does not show the Villa, so the release is not listed. The copy is in $destination; fix what the picture showed and run this version again."
    exit 1
  fi
fi

node --input-type=commonjs -e '
const fs = require("fs");
const [version, summary, build] = process.argv.slice(1);

const manifestPath = "releases/releases.json";
const releases = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : [];
const now = new Date();
releases.unshift({ version, build, date: now.toISOString().slice(0, 10), released: now.toISOString(), summary });
fs.writeFileSync(manifestPath, JSON.stringify(releases, null, 2) + "\n");

// The full description, when CHANGELOG.md has one: everything under "## <version>" up to the next heading.
if (!fs.existsSync("CHANGELOG.md")) process.exit(0);
const lines = fs.readFileSync("CHANGELOG.md", "utf8").split("\n");
const isHeading = line => line.startsWith("## ");
const start = lines.findIndex(line => isHeading(line) && line.slice(3).split(/\s/)[0] === version);
if (start < 0) process.exit(0);
const body = lines.slice(start + 1);
const nextHeading = body.findIndex(isHeading);
const entry = (nextHeading < 0 ? body : body.slice(0, nextHeading)).join("\n").trim();
if (!entry) process.exit(0);
fs.mkdirSync("releases/notes", { recursive: true });
fs.writeFileSync(`releases/notes/v${version}.md`, entry + "\n");
' "$version" "$summary" "$build"

echo "Released $tag. It is now in the menu. Look at $destination/preview.png."
