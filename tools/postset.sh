#!/bin/sh
# Photographs the night stands with the garden's eight lamp posts out and in, so the flame they burn at is
# weighed at every stand and not only at the one they were tuned at.
#
#   ./tools/postset.sh                 -> flame 6 against the posts put out, at the six night stands
#   ./tools/postset.sh 9 21.5 home sala
#
# `?posts=` is the dial in `src/garden.js`; `posts=0` does not merely darken the eight, it builds no lamps at
# all, which is exactly the shipped Villa. So this needs no second build to compare against.
#
# What is printed for each frame is what the night is complained about in numbers: the strip of sky along the
# top, the strip of ground along the bottom, and how much of the frame is pure black. A garden lamp that lifts
# the ground strip past the sky strip is a floodlight, and this says so.
set -e
cd "$(dirname "$0")/.."

FLAME=${1:-6}
HOUR=${2:-21.5}
if [ $# -gt 1 ]; then shift 2; fi
case "${1:-}" in "") VIEWS="home rear sala pool westlawn grass" ;; *) VIEWS="$*" ;; esac

OUT=pictures/tmp/postset
mkdir -p "$OUT"

node tools/headroom.js | grep -q "a browser will start" || {
	echo "no browser in this sandbox — see tools/headroom.js" >&2
	exit 1
}

for view in $VIEWS; do
	cam=$(grep -E "^$view[[:space:]]" tools/cameras.txt | awk '{print $2}')
	fov=$(grep -E "^$view[[:space:]]" tools/cameras.txt | awk '{print $3}')
	[ -n "$cam" ] || { echo "no standing camera called $view"; continue; }
	for case in out "$FLAME"; do
		q=$([ "$case" = out ] && echo "posts=0" || echo "posts=$case")
		node tools/photo.js "http://localhost:8090/villa/index.html?view=$cam&hour=$HOUR&daylen=0&still=1&$q$([ "$fov" != "-" ] && echo "&fov=$fov")" \
			"$OUT/$view-$case.png" 1280 720 30 > /dev/null
		printf '%s — posts %s\n' "$view" "$case"
		printf '  sky   ' && node tools/stats.js "$OUT/$view-$case.png" 0 0 1280 100 | sed 's|.*png @||; s|||'
		printf '  ground' && node tools/stats.js "$OUT/$view-$case.png" 0 430 1280 190 | sed 's|.*png @||; s|||'
		node tools/pixels.js "$OUT/$view-$case.png" | grep -iE "pure|black|white|colour|color" | head -4
	done
done
