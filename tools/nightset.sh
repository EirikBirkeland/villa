#!/bin/sh
# Photographs the same night stands in two builds, so a change to the night's lamps can be weighed
# against the build that shipped and not against memory.
#
#   ./tools/nightset.sh                          -> the working tree against releases/v0.141.0
#   ./tools/nightset.sh v0.140.0 21.5            -> against another release, at another hour
#
# Pictures land in pictures/tmp/nightset/, numbered by the stand's name and the build, and the run
# prints what each frame is made of: the strip of sky along the top (rows 0-100), the ground strip
# along the bottom (rows 430-620, above the help text), and how much of the whole frame is pure
# black. That is the standing complaint in
# numbers — "the lawn is brighter than the sky" is a sentence about two strips, not about a mean.
set -e
cd "$(dirname "$0")/.."

OLD=${1:-v0.141.0}
HOUR=${2:-21.5}
OUT=pictures/tmp/nightset
mkdir -p "$OUT"

VIEWS="home rear sala pool westlawn grass"

for view in $VIEWS; do
	for build in new "$OLD"; do
		[ "$build" = new ] && url="http://localhost:8090/villa/index.html?view=" || url="http://localhost:8090/villa/releases/$OLD/index.html?view="
		cam=$(grep -E "^$view[[:space:]]" tools/cameras.txt | awk '{print $2}')
		fov=$(grep -E "^$view[[:space:]]" tools/cameras.txt | awk '{print $3}')
		node tools/photo.js "$url$cam&hour=$HOUR&daylen=0&still=1$([ "$fov" != "-" ] && echo "&fov=$fov")" \
			"$OUT/$view-$build.png" 1280 720 30 > /dev/null
		printf '%s\n' "--- $view on $build"
		node tools/stats.js "$OUT/$view-$build.png" 0 0 1280 100 "$OUT/$view-$build.png" 0 430 1280 190 | sed 's|pictures/tmp/nightset/||; s|@[0-9,]*||'
		node tools/pixels.js "$OUT/$view-$build.png" | grep -iE "pure|black|white|colour|color" | head -4
	done
done
