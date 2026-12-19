#!/bin/sh
# Construit l'app et la pousse sur la branche gh-pages (GitHub Pages).
set -e
cd "$(dirname "$0")/.."
./app/construire.sh
cd dist && touch .nojekyll && rm -rf .git && git init -q -b gh-pages && git add -A && git commit -q -m "Mise à jour de l'app"
git push -f "$(git -C .. remote get-url origin)" gh-pages
echo "En ligne : https://stfrantic82.github.io/Federation/"
