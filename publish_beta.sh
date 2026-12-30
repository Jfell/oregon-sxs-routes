#!/bin/sh
# Publish a snapshot of the app to the beta site (separate repo Jfell/sxs-beta, GitHub Pages from gh-pages).
# Take the beta down: Settings → Pages → Unpublish site in Jfell/sxs-beta (or delete that repo). Your own site isn't touched.
set -e
SRC=$(cd "$(dirname "$0")" && pwd); OUT=/home/claude/beta-build
rm -rf "$OUT"; mkdir -p "$OUT"; cd "$SRC"
git ls-files | grep -v -e '^data/routes/' -e '^data/link_reviews.json' -e '^README.md' -e '^gen_routes.py' -e '^publish_beta.sh' -e '^tools/' | while read -r f; do mkdir -p "$OUT/$(dirname "$f")"; cp "$f" "$OUT/$f"; done
cd "$OUT"
# beta: not indexed by search engines, labelled Beta, its own name on the home screen
sed -i 's#<head>#<head>\n<meta name="robots" content="noindex,nofollow">#' index.html
sed -i 's#<span>Oregon statewide</span>#<span>Oregon · Beta</span>#' index.html
printf 'User-agent: *\nDisallow: /\n' > robots.txt
sed -i 's/"name": *"[^"]*"/"name": "SxS Routes Beta"/; s/"short_name": *"[^"]*"/"short_name": "SxS Beta"/' manifest.json
touch .nojekyll
git init -q -b gh-pages && git add -A && git commit -qm "Beta snapshot $(date +%Y-%m-%d) from $(cd "$SRC" && git rev-parse --short HEAD)"
git remote add origin https://github.com/Jfell/sxs-beta && git -c push.negotiate=true push -q -f origin gh-pages
echo "pushed → https://jfell.github.io/sxs-beta/"
