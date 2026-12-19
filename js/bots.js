// Bots pour Fédération.
//  - aleatoire : choisit une action légale au hasard
//  - glouton   : à chaque décision, simule chaque option jusqu'à la fin de son tour
//                et garde celle qui maximise une estimation de son score final
import {
  actionsLegales, appliquer, cloner, bannieres, pvLoi, palierAssistant, pvIntrigue,
  COULEURS, RESSOURCES,
} from './moteur.js?v=1797673885';

export function botAleatoire(etat, hasard = Math.random) {
  const a = actionsLegales(etat);
  return a[Math.floor(hasard() * a.length)];
}

// Estimation de la valeur finale pour le joueur j (plus c'est haut, mieux c'est)
export function evaluer(etat, j, poids = POIDS) {
  if (etat.fini) {
    const s = etat.scores;
    const moi = s[j].total;
    const autres = Math.max(...s.filter(x => x.joueur !== j).map(x => x.total));
    return moi - autres * poids.adversaire;
  }
  const P = etat.donnees.provisoire.parametres;
  const D = etat.donnees.provisoire;
  const joueur = etat.joueurs[j];
  const restantes = etat.nbManches - etat.manche; // manches pleines encore à venir
  let v = joueur.pv + joueur.pvFin;

  v += joueur.diamant * poids.diamant;
  v += RESSOURCES.reduce((s, r) => s + joueur.ressources[r], 0) * poids.ressource;
  v += joueur.alterations.reduce((s, n) => s + 1 + n * poids.niveauAlteration, 0);
  v += joueur.energie * poids.energie;
  for (const m of joueur.missions) if (!m.retournee) v += poids.mission[m.tier];

  // Revenus futurs
  const revenus = joueur.revenus.filter(Boolean).length;
  v += revenus * (restantes + 1) * poids.revenuParManche;

  // Grands Projets (part probable)
  for (const c of COULEURS) {
    const b = etat.joueurs.map(x => bannieres(x, c));
    const moi = b[j];
    if (moi === 0) continue;
    const autres = Math.max(...b.filter((_, i) => i !== j), etat.nbJoueurs === 2 ? P.neutre2Joueurs : 0);
    const pv = P.grandsProjetsPV[c];
    if (moi > autres) v += pv * poids.grandsProjets;
    else if (moi === autres) v += (pv / 2) * poids.grandsProjets;
    else v += pv * poids.grandsProjets * Math.max(0, 0.3 - 0.1 * (autres - moi));
  }
  // Structures Scoring
  for (const s of joueur.scorings) v += s.pv * bannieres(joueur, s.par_banniere);
  // Intrigues
  for (const id of joueur.intrigues) {
    const it = D.intrigues.find(x => x.id === id);
    v += pvIntrigue(it, joueur, 1) + restantes;
  }
  // Assistant
  if (joueur.assistant) {
    const a = D.assistants.cartes.find(x => x.id === joueur.assistant);
    const p = palierAssistant(etat, joueur);
    if (p >= 0) v += a.type === 'finPartie' ? a.paliers[p].pv : 2 * (p + 1) * (restantes + 1) * poids.revenuParManche;
  }
  // Fin de manche en cours : rangées et loi
  const votesRang = [1, 2, 3].map(r => votes(etat, s => s.rang === r));
  for (const vr of votesRang) {
    const max = Math.max(...vr);
    if (max > 0 && vr[j] === max) v += (vr.filter(x => x === max).length === 1 ? 2 : 1) * poids.diamant * 0.8;
  }
  for (const aile of ['G', 'D']) {
    const loiId = etat.lois[aile];
    if (!loiId) continue;
    const vt = votes(etat, s => s.aile === aile);
    if (vt[j] > 0) {
      const loi = D.lois.find(l => l.id === loiId);
      v += 0.4 * (pvLoi(loi, joueur) + 2 * poids.diamant) * (vt[j] / Math.max(1, vt.reduce((a, b) => a + b, 0)));
    }
  }
  // Tableau large = missions futures
  for (let k = 1; k <= 3; k++) v += COULEURS.filter(c => joueur.colonnes[c].length >= k).length * poids.largeur;
  return v;
}

function votes(etat, filtre) {
  const v = new Array(etat.nbJoueurs).fill(0);
  for (const s of etat.senat) if (s.ambassadeur && filtre(s)) v[s.ambassadeur.joueur] += s.ambassadeur.votes;
  return v;
}

export const POIDS = {
  adversaire: 0.0,
  diamant: 1.1,
  ressource: 0.7,
  niveauAlteration: 0.3,
  mission: { A: 0.8, B: 1.2, C: 2.0 },
  energie: 1.0,
  revenuParManche: 1.0,
  grandsProjets: 0.8,
  largeur: 0.25,
};

// Joue la suite du tour de j avec la politique gloutonne à 1 coup (sans récursion profonde)
function finirTour(etat, j, poids, profondeur = 0) {
  let garde = 0;
  while (!etat.fini && etat.etape && etat.etape.joueur === j && etat.etape.type !== 'placement' && garde++ < 30) {
    const actions = actionsLegales(etat);
    let meilleure = actions[0], meilleurScore = -Infinity;
    if (actions.length > 1) {
      for (const a of actions) {
        const c = cloner(etat);
        appliquer(c, a);
        const sc = evaluer(c, j, poids);
        if (sc > meilleurScore) { meilleurScore = sc; meilleure = a; }
      }
    }
    appliquer(etat, meilleure);
  }
  return etat;
}

export function creerBotGlouton({ poids = POIDS, bruit = 0.3, hasard = Math.random } = {}) {
  return function botGlouton(etat) {
    const j = etat.etape.joueur;
    const actions = actionsLegales(etat);
    if (actions.length === 1) return actions[0];
    let meilleure = actions[0], meilleurScore = -Infinity;
    for (const a of actions) {
      const c = cloner(etat);
      appliquer(c, a);
      finirTour(c, j, poids);
      const sc = evaluer(c, j, poids) + bruit * hasard();
      if (sc > meilleurScore) { meilleurScore = sc; meilleure = a; }
    }
    return meilleure;
  };
}

// Bot expert : pour la pose d'un Ambassadeur, garde les K meilleures options du bot glouton,
// puis joue la suite de la manche (tous les joueurs en glouton rapide) pour départager.
function gloutonRapide(etat) {
  const j = etat.etape.joueur;
  const actions = actionsLegales(etat);
  if (actions.length === 1) return actions[0];
  let m = actions[0], ms = -Infinity;
  for (const a of actions) {
    const c = cloner(etat);
    appliquer(c, a);
    const s = evaluer(c, j);
    if (s > ms) { ms = s; m = a; }
  }
  return m;
}

export function creerBotExpert({ k = 6, poids = POIDS, finPartie = true } = {}) {
  const glouton = creerBotGlouton({ poids, bruit: 0 });
  return function botExpert(etat) {
    const e = etat.etape;
    if (e.type !== 'placement') return glouton(etat);
    const j = e.joueur;
    const actions = actionsLegales(etat);
    if (actions.length === 1) return actions[0];
    // 1) tri glouton
    const notes = actions.map(a => {
      const c = cloner(etat);
      appliquer(c, a);
      finirTour(c, j, poids);
      return { a, c, s: evaluer(c, j, poids) };
    }).sort((x, y) => y.s - x.s).slice(0, k);
    // 2) simulation jusqu'à la fin de la manche
    const manche = etat.manche;
    let meilleure = notes[0].a, ms = -Infinity;
    for (const n of notes) {
      const c = n.c;
      let garde = 0;
      while (!c.fini && (finPartie || c.manche === manche) && garde++ < 2000) appliquer(c, gloutonRapide(c));
      const s = evaluer(c, j, poids);
      if (s > ms) { ms = s; meilleure = n.a; }
    }
    return meilleure;
  };
}
