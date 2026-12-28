#!/bin/sh
# Runs from the nginx image's /docker-entrypoint.d/ before nginx starts.
#
# Writes the public doctor / centre profile pages (scripts/entity-pages.ts, bundled to
# /opt/entity-pages.mjs) once now, so the first request already finds them, then again
# every ENTITY_PAGES_EVERY seconds in the background for as long as the container lives.
#
# Nothing here can keep the site down: the first run is cut off after 20 s, a failed run
# leaves the pages on disk as they are (the image carries a snapshot from build time),
# and nginx serves the plain shell for any profile without a page.
ROOT=/usr/share/nginx/html
EVERY="${ENTITY_PAGES_EVERY:-600}"

generate() {
	timeout "$1" node /opt/entity-pages.mjs --shell-root "$ROOT" --out "$ROOT/_gen" $2
}

generate 20 || echo "entity-pages: first run did not finish; serving the pages already on disk"

(
	while :; do
		sleep "$EVERY"
		# --announce: a page that is new or changed since the last run is told to Bing and Yandex
		# (IndexNow). Never on the first run: a fresh container has nothing new to say.
		generate 120 --announce || true
	done
) &

exit 0
