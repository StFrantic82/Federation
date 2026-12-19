// Statistiques de parties simulées (utilisé par le Web Worker du simulateur).
import { nouvellePartie, appliquer, COULEURS } from './moteur.js?v=1797673885';

export function jouerPartie(donnees, nb, graine, bots) {
  const etat = nouvellePartie(donnees, { joueurs: nb, graine });
  const choix = [];
  let n = 0;
  while (!etat.fini) {
    if (++n > 6000) throw new Error('Partie bloquée');
    const j = etat.etape.joueur, type = etat.etape.type, carte = etat.carteEnCours;
    const a = bots[j](etat);
    if (type === 'cote') choix.push({ j, id: carte.id, cote: a.cote });
    if (type === 'placement') choix.push({ j, placement: a.cible, face: a.face, alteration: !!a.alteration });
    if (type === 'bonus' && a.choix) choix.push({ j, bonus: a.choix + (a.tier ?? '') });
    if (type === 'mission' && a.index !== null) choix.push({ j, bonus: 'missionFace' });
    appliquer(etat, a);
  }
  return { etat, choix };
}

export function nouvellesStats(nb) {
  return { nb, parties: 0, victoires: new Array(nb).fill(0), scores: [], ecarts: [], sources: {},
    faces: { mission: 0, vote: 0 }, hors: { presidence: 0, intrigue: 0 }, alterationsPosees: 0,
    missions: 0, assistants: 0, bonus: {}, cotes: {}, cartesGagnants: {}, lois: {}, cartesJoueur: 0 };
}

export function ajouterPartie(st, { etat, choix }) {
  st.parties++;
  const tot = etat.scores.map(s => s.total).sort((a, b) => b - a);
  st.ecarts.push(tot[0] - tot[1]);
  for (const g of etat.gagnants) st.victoires[g] += 1 / etat.gagnants.length;
  for (const s of etat.scores) {
    st.scores.push(s.total);
    for (const [k, v] of Object.entries(s.detail)) st.sources[k] = (st.sources[k] ?? 0) + v;
  }
  for (const c of choix) {
    if (c.cote) {
      const e = (st.cotes[c.id] ??= { haut: 0, bas: 0, defausse: 0 });
      e[c.cote]++;
      if (etat.gagnants.includes(c.j) && c.cote !== 'defausse') st.cartesGagnants[c.id] = (st.cartesGagnants[c.id] ?? 0) + 1;
    }
    if (c.face) st.faces[c.face]++;
    if (c.placement === 'presidence' || c.placement === 'intrigue') st.hors[c.placement]++;
    if (c.alteration) st.alterationsPosees++;
    if (c.bonus) st.bonus[c.bonus] = (st.bonus[c.bonus] ?? 0) + 1;
  }
  for (const id of etat.lois.adoptees) st.lois[id] = (st.lois[id] ?? 0) + 1;
  for (const j of etat.joueurs) {
    st.missions += j.missions.filter(m => m.retournee).length;
    if (j.assistant) st.assistants++;
    st.cartesJoueur += COULEURS.reduce((n, c) => n + j.colonnes[c].length, 0);
  }
  return st;
}
