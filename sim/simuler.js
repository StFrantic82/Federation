// Simulateur d'équilibrage : node sim/simuler.js [parties] [joueurs] [bot]
//   bot = glouton (défaut) | aleatoire | mixte (J1 glouton, autres aléatoires)
import { chargerDonnees } from '../src/donnees-node.js';
import { nouvellePartie, actionsLegales, appliquer } from '../src/moteur.js';
import { botAleatoire, creerBotGlouton } from '../src/bots.js';

const nbParties = Number(process.argv[2] ?? 200);
const nbJoueurs = Number(process.argv[3] ?? 3);
const mode = process.argv[4] ?? 'glouton';
const donnees = chargerDonnees();

function rng(graine) {
  let s = graine >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function jouerPartie(graine, nb, bots) {
  const etat = nouvellePartie(donnees, { joueurs: nb, graine });
  const choix = [];
  let n = 0;
  while (!etat.fini) {
    if (++n > 5000) throw new Error('Partie bloquée');
    const j = etat.etape.joueur;
    const avant = etat.etape.type;
    const carte = etat.carteEnCours;
    const a = bots[j](etat);
    if (avant === 'cote') choix.push({ j, deck: carte.deck, id: carte.id, cote: a.cote });
    if (avant === 'placement') choix.push({ j, placement: a.cible, face: a.face, alteration: !!a.alteration });
    if (avant === 'bonus' && a.choix) choix.push({ j, bonus: a.choix + (a.tier ?? '') });
    if (avant === 'mission' && a.index !== null) choix.push({ j, bonus: 'missionFace' });
    appliquer(etat, a);
  }
  return { etat, choix };
}

const t0 = Date.now();
const stats = {
  victoires: new Array(nbJoueurs).fill(0),
  totalScore: 0, scores: [], sources: {}, ecarts: [],
  cotes: {}, cartesGagnants: {}, cartesTous: {},
  faces: { mission: 0, vote: 0 }, hors: { presidence: 0, intrigue: 0 }, alterationsPosees: 0,
  missions: 0, jokers: 0, assistants: 0, bonus: {}, energie: 0,
};

for (let p = 0; p < nbParties; p++) {
  const h = rng(1000 + p);
  const glouton = creerBotGlouton({ hasard: h });
  const bots = Array.from({ length: nbJoueurs }, (_, i) =>
    mode === 'aleatoire' || (mode === 'mixte' && i > 0) ? e => botAleatoire(e, h) : glouton);
  const { etat, choix } = jouerPartie(1000 + p, nbJoueurs, bots);
  const totaux = etat.scores.map(s => s.total).sort((a, b) => b - a);
  stats.ecarts.push(totaux[0] - totaux[1]);
  for (const g of etat.gagnants) stats.victoires[g] += 1 / etat.gagnants.length;
  for (const s of etat.scores) {
    stats.scores.push(s.total);
    for (const [k, v] of Object.entries(s.detail)) stats.sources[k] = (stats.sources[k] ?? 0) + v;
  }
  for (const c of choix) {
    if (c.cote) {
      const cle = `${c.id} ${c.cote}`;
      stats.cotes[cle] = (stats.cotes[cle] ?? 0) + 1;
      stats.cartesTous[c.id] = (stats.cartesTous[c.id] ?? 0) + 1;
      if (etat.gagnants.includes(c.j) && c.cote !== 'defausse') stats.cartesGagnants[c.id] = (stats.cartesGagnants[c.id] ?? 0) + 1;
    }
    if (c.face) stats.faces[c.face]++;
    if (c.placement === 'presidence' || c.placement === 'intrigue') stats.hors[c.placement]++;
    if (c.alteration) stats.alterationsPosees++;
    if (c.bonus) stats.bonus[c.bonus] = (stats.bonus[c.bonus] ?? 0) + 1;
  }
  for (const j of etat.joueurs) {
    stats.missions += j.missions.filter(m => m.retournee).length;
    stats.jokers += Object.values(j.colonnes).flat().filter(c => c.deck === "joker").length;
    if (j.assistant) stats.assistants++;
    stats.energie += j.energie;
  }
}

const nbScores = stats.scores.length;
const moy = stats.scores.reduce((a, b) => a + b, 0) / nbScores;
const pct = (x, t) => `${((100 * x) / t).toFixed(1)} %`;
console.log(`\n=== ${nbParties} parties à ${nbJoueurs} joueurs, bots ${mode} (${((Date.now() - t0) / 1000).toFixed(1)} s) ===\n`);
console.log(`Score moyen : ${moy.toFixed(1)} PV  (min ${Math.min(...stats.scores)}, max ${Math.max(...stats.scores)})`);
console.log(`Écart moyen 1er-2e : ${(stats.ecarts.reduce((a, b) => a + b, 0) / nbParties).toFixed(1)} PV`);
console.log(`Victoires par place : ${stats.victoires.map((v, i) => `J${i + 1} ${pct(v, nbParties)}`).join(' · ')}`);
console.log('\nOrigine des PV (moyenne par joueur) :');
for (const [k, v] of Object.entries(stats.sources).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(14)} ${(v / nbScores).toFixed(1)}`);
console.log(`\nAmbassadeurs : mission ${pct(stats.faces.mission, stats.faces.mission + stats.faces.vote)}, vote ${pct(stats.faces.vote, stats.faces.mission + stats.faces.vote)}`);
console.log(`Hors Sénat par partie : Présidence ${(stats.hors.presidence / nbParties).toFixed(1)}, Intrigue ${(stats.hors.intrigue / nbParties).toFixed(1)}`);
console.log(`Par joueur et par partie : missions retournées ${(stats.missions / nbScores).toFixed(1)}, assistants ${pct(stats.assistants, nbScores)}`);

console.log(`Jetons Altération posés sur un Ambassadeur : ${(stats.alterationsPosees / nbScores).toFixed(1)} par joueur · Énergie restante : ${(stats.energie / nbScores).toFixed(1)}`);
console.log(`Actions Mission/bonus par joueur : ${Object.entries(stats.bonus).map(([k, v]) => `${k} ${(v / nbScores).toFixed(2)}`).join(' · ')}`);
console.log('\nCôtés choisis par carte (haut / bas / défausse) :');
const ids = Object.keys(stats.cartesTous).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
for (const id of ids) {
  const h = stats.cotes[`${id} haut`] ?? 0, b = stats.cotes[`${id} bas`] ?? 0, d = stats.cotes[`${id} defausse`] ?? 0;
  const t = h + b + d;
  const tauxGagnant = (stats.cartesGagnants[id] ?? 0) / Math.max(1, h + b);
  console.log(`  ${id.padEnd(7)} prise ${String(t).padStart(5)} fois · haut ${pct(h, t).padStart(7)} · bas ${pct(b, t).padStart(7)} · défausse ${pct(d, t).padStart(7)} · prise par le gagnant ${pct(tauxGagnant, 1)}`);
}
