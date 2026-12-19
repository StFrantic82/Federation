// Web Worker : simule des parties entre bots sans bloquer la page.
import { creerBotGlouton } from './bots.js?v=1797673885';
import { jouerPartie, nouvellesStats, ajouterPartie } from './stats.js?v=1797673885';

let donnees = null;
self.onmessage = async ({ data }) => {
  if (!donnees) {
    const [cartes, provisoire] = await Promise.all(['../data/cartes.json?v=1797673885', '../data/provisoire.json?v=1797673885'].map(u => fetch(new URL(u, import.meta.url)).then(r => r.json())));
    donnees = { cartes, provisoire };
  }
  const { nb, parties, graine } = data;
  const st = nouvellesStats(nb);
  for (let p = 0; p < parties; p++) {
    const bot = creerBotGlouton({ bruit: 0.3 });
    ajouterPartie(st, jouerPartie(donnees, nb, graine + p, Array(nb).fill(bot)));
    self.postMessage({ type: 'progres', fait: p + 1, st });
  }
  self.postMessage({ type: 'fin', st });
};
