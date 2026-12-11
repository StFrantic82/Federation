// Chargement des données depuis le disque (Node uniquement).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');

export function chargerDonnees() {
  return {
    cartes: JSON.parse(readFileSync(join(racine, 'cartes.json'), 'utf8')),
    provisoire: JSON.parse(readFileSync(join(racine, 'provisoire.json'), 'utf8')),
  };
}
