#!/bin/sh
# Assemble l'app complète dans dist/ (ce qui est mis en ligne dans l'artefact claude.ai).
set -e
cd "$(dirname "$0")/.."
python3 docs/regles.py
rm -rf dist && mkdir -p dist/js dist/data
cp -r app/index.html app/regles.html app/img dist/
cp app/js/app.js src/moteur.js src/bots.js dist/js/
cp data/*.json dist/data/
echo "App prête dans dist/"
