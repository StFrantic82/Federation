#!/bin/sh
# Assemble l'app complète dans dist/ (ce qui est mis en ligne).
# Ajoute ?v=<horodatage> aux scripts et données pour que les navigateurs prennent la nouvelle version.
set -e
cd "$(dirname "$0")/.."
python3 docs/regles.py
rm -rf dist && mkdir -p dist/js dist/data
cp -r app/index.html app/regles.html app/img dist/
cp app/js/*.js src/moteur.js src/bots.js dist/js/
cp data/*.json dist/data/
V=$(date +%s)
sed -i "s#src=\"js/app.js\"#src=\"js/app.js?v=$V\"#" dist/index.html
sed -i -E "s#(from '\./[a-z-]+\.js)'#\1?v=$V'#g; s#'\./sim-worker\.js'#'./sim-worker.js?v=$V'#; s#'(\.\./)?data/(cartes|provisoire)\.json'#'\1data/\2.json?v=$V'#g; s#'regles\.html'#'regles.html?v=$V'#" dist/js/*.js
echo "App prête dans dist/ (version $V)"
