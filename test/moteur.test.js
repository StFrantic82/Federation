import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargerDonnees } from '../src/donnees-node.js';
import { nouvellePartie, actionsLegales, appliquer, cloner, bannieres, COULEURS, RESSOURCES } from '../src/moteur.js';
import { botAleatoire, creerBotGlouton } from '../src/bots.js';

const donnees = chargerDonnees();

// Termine la phase des cartes de départ en prenant toujours la première carte
function sansDepart(etat) {
  while (etat.etape.type === 'depart') appliquer(etat, { type: 'depart', index: 0 });
  return etat;
}

function rng(graine) {
  let s = graine >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function verifierInvariants(etat) {
  for (const j of etat.joueurs) {
    for (const r of RESSOURCES) assert.ok(j.ressources[r] >= 0, `ressource ${r} négative`);
    assert.ok(j.diamant >= 0, 'diamants négatifs');
    assert.ok(j.ambassadeurs.length === 3);
  }
  assert.ok(etat.jokers >= 0);
  for (const n of Object.values(etat.alterationPool)) assert.ok(n >= 0);
}

function compterCartes(etat) {
  const n = { erudit: 0, mine: 0, marche: 0, structure: 0, alteration: 0, senat: 0 };
  for (const d of Object.keys(n)) n[d] += etat.pioches[d].length;
  for (const s of etat.senat) if (s.carte && n[s.deck] !== undefined) n[s.deck]++;
  for (const j of etat.joueurs) for (const c of COULEURS) for (const carte of j.colonnes[c]) if (n[carte.deck] !== undefined) n[carte.deck]++;
  return n;
}

test('les données comptent 12 cartes par deck et 20 jokers', () => {
  for (const deck of ['erudit', 'mine', 'marche', 'structure', 'alteration']) {
    assert.equal(donnees.cartes.decks[deck].reduce((s, c) => s + c.copies, 0), 12, deck);
  }
  assert.equal(donnees.cartes.decks.joker[0].copies, 20);
});

for (const nb of [2, 3, 4]) {
  test(`200 parties aléatoires à ${nb} joueurs se terminent sans erreur`, () => {
    for (let g = 0; g < 200; g++) {
      const h = rng(g);
      const etat = nouvellePartie(donnees, { joueurs: nb, graine: g });
      let n = 0;
      while (!etat.fini) {
        assert.ok(++n < 3000, 'partie bloquée');
        const a = botAleatoire(etat, h);
        appliquer(etat, a);
        verifierInvariants(etat);
      }
      assert.equal(etat.scores.length, nb);
      // Conservation : pioche + Sénat + tableaux + défausse = 12 par deck (Sénat compris)
      const n2 = compterCartes(etat);
      const total = Object.values(n2).reduce((a, b) => a + b, 0);
      assert.equal(total + etat.defausse.length, 72, `cartes perdues : ${total}+${etat.defausse.length}`);
    }
  });
}

test('même graine, même partie', () => {
  const jouer = () => {
    const h = rng(7);
    const etat = nouvellePartie(donnees, { joueurs: 3, graine: 7 });
    while (!etat.fini) appliquer(etat, botAleatoire(etat, h));
    return etat.scores.map(s => s.total).join(',');
  };
  assert.equal(jouer(), jouer());
});

test('une action illégale est refusée', () => {
  const etat = nouvellePartie(donnees, { joueurs: 3, graine: 1 });
  assert.throws(() => appliquer(etat, { type: 'cote', cote: 'haut' }));
  assert.equal(etat.etape.type, 'depart');
});

test('cloner ne modifie pas la partie originale', () => {
  const etat = sansDepart(nouvellePartie(donnees, { joueurs: 3, graine: 3 }));
  const c = cloner(etat);
  appliquer(c, actionsLegales(c)[0]);
  assert.equal(etat.etape.type, 'placement');
  assert.ok(etat.senat.every(s => !s.ambassadeur));
});

test('Mine côté haut : production cumulée des Mines côté haut', () => {
  const etat = sansDepart(nouvellePartie(donnees, { joueurs: 2, graine: 5 }));
  const j = etat.joueurs[0];
  j.colonnes.orange = [{ deck: 'mine', id: 'MIN-2', cote: 'haut', bannieres: 1 }]; // produit bleu
  const s = etat.senat.find(x => x.deck === 'mine');
  s.carte = 'MIN-6'; // haut : vert
  const avant = { ...j.ressources };
  appliquer(etat, { type: 'placer', cible: s.id, valeur: 1, face: 'vote' });
  appliquer(etat, { type: 'cote', cote: 'haut' });
  assert.equal(j.ressources.bleu, avant.bleu + 1);
  assert.equal(j.ressources.vert, avant.vert + 1);
  assert.equal(bannieres(j, 'orange'), 2);
});

test('Marché : transaction répétée autant de fois que de cartes jaunes', () => {
  const etat = sansDepart(nouvellePartie(donnees, { joueurs: 2, graine: 6 }));
  const j = etat.joueurs[0];
  j.colonnes.jaune = [{ deck: 'marche', id: 'MAR-4', cote: 'haut', bannieres: 1 }];
  j.diamant = 5;
  const pvAvant = j.pv;
  const s = etat.senat.find(x => x.deck === 'marche');
  s.carte = 'MAR-7'; // bas : 1 diamant -> 6 PV, 0 bannière
  appliquer(etat, { type: 'placer', cible: s.id, valeur: 1, face: 'vote' });
  appliquer(etat, { type: 'cote', cote: 'bas' });
  assert.equal(etat.etape.type, 'repetition');
  assert.equal(actionsLegales(etat).length, 3); // 0, 1 ou 2 fois
  appliquer(etat, { type: 'repeter', n: 2 });
  assert.equal(j.diamant, 3);
  assert.equal(j.pv, pvAvant + 12);
});

test('Missions : 3 couleurs avec au moins 1 carte débloquent une Mission A', () => {
  const etat = sansDepart(nouvellePartie(donnees, { joueurs: 2, graine: 8 }));
  const j = etat.joueurs[0];
  for (const c of COULEURS) j.colonnes[c] = [];
  j.colonnes.rose = [{ deck: 'erudit', id: 'ERU-5', cote: null, bannieres: 0 }];
  j.colonnes.jaune = [{ deck: 'marche', id: 'MAR-4', cote: 'haut', bannieres: 1 }];
  j.missions = []; j.seuilsAtteints = [];
  const s = etat.senat.find(x => x.deck === 'mine');
  appliquer(etat, { type: 'placer', cible: s.id, valeur: 1, face: 'mission' });
  appliquer(etat, { type: 'cote', cote: 'bas' });
  while (etat.etape.type === 'ressource' || etat.etape.type === 'repetition') appliquer(etat, actionsLegales(etat)[0]);
  assert.equal(j.missions.length, 1);
  assert.equal(j.missions[0].tier, 'A');
});

test('le bot glouton bat le bot aléatoire', () => {
  let victoires = 0;
  for (let g = 0; g < 10; g++) {
    const h = rng(100 + g);
    const glouton = creerBotGlouton({ hasard: h });
    const etat = nouvellePartie(donnees, { joueurs: 2, graine: 100 + g });
    while (!etat.fini) appliquer(etat, etat.etape.joueur === 0 ? glouton(etat) : botAleatoire(etat, h));
    if (etat.gagnants.includes(0)) victoires++;
  }
  assert.ok(victoires >= 8, `glouton n'a gagné que ${victoires}/10`);
});

test('une Mission coûte de l\'Énergie (spirales)', () => {
  const etat = sansDepart(nouvellePartie(donnees, { joueurs: 2, graine: 9 }));
  const j = etat.joueurs[0];
  j.missions = [{ tier: 'B', retournee: false }];
  j.energie = 1;
  const s = etat.senat.find(x => x.deck === 'mine');
  appliquer(etat, { type: 'placer', cible: s.id, valeur: 1, face: 'mission' });
  appliquer(etat, { type: 'cote', cote: 'defausse' });
  assert.notEqual(etat.etape?.type, 'mission'); // pas assez d'Énergie pour une B
  const etat2 = sansDepart(nouvellePartie(donnees, { joueurs: 2, graine: 9 }));
  const j2 = etat2.joueurs[0];
  j2.missions = [{ tier: 'B', retournee: false }];
  j2.energie = 2;
  const d0 = j2.diamant;
  appliquer(etat2, { type: 'placer', cible: s.id, valeur: 1, face: 'mission' });
  appliquer(etat2, { type: 'cote', cote: 'defausse' });
  assert.equal(etat2.etape.type, 'mission');
  appliquer(etat2, { type: 'mission', index: 0 });
  assert.equal(j2.energie, 0);
  assert.equal(j2.diamant, d0 + 3);
});

test('Intrigue : on pioche 2 cartes et on en garde 1', () => {
  const etat = sansDepart(nouvellePartie(donnees, { joueurs: 2, graine: 10 }));
  const avant = etat.intrigues.length;
  appliquer(etat, { type: 'placer', cible: 'intrigue', valeur: 1 });
  assert.equal(etat.etape.type, 'intrigue');
  const id = actionsLegales(etat)[1].id;
  appliquer(etat, { type: 'intrigue', id });
  assert.deepEqual(etat.joueurs[0].intrigues, [id]);
  assert.equal(etat.intrigues.length, avant - 1);
});

test('Lobbying : +1 voix contre des Diamants', () => {
  const etat = sansDepart(nouvellePartie(donnees, { joueurs: 2, graine: 11 }));
  etat.joueurs[0].diamant = 5;
  const s = etat.senat.find(x => x.deck === 'senat');
  appliquer(etat, { type: 'placer', cible: s.id, valeur: 2, face: 'vote' });
  appliquer(etat, { type: 'cote', cote: 'defausse' });
  assert.equal(etat.etape.type, 'bonus');
  appliquer(etat, { type: 'bonus', choix: 'lobbying', cible: s.id });
  assert.equal(s.ambassadeur.votes, 3);
  assert.equal(etat.joueurs[0].diamant, 3);
});
