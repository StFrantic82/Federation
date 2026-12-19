// Fédération - Le Jeu de cartes : moteur de règles.
// Moteur pur (pas de DOM, pas de fichiers) : utilisable dans Node, le navigateur et un serveur.
//
//   const etat = nouvellePartie(donnees, { joueurs: 3, graine: 42 });
//   actionsLegales(etat)        -> liste des choix possibles pour etat.etape.joueur
//   appliquer(etat, action)     -> modifie etat et avance jusqu'au prochain choix
//   etat.fini / etat.scores     -> fin de partie
//
// Toutes les décisions passent par etat.etape = { type, joueur, ... }.

export const COULEUR_DECK = {
  erudit: 'rose', mine: 'orange', marche: 'jaune',
  structure: 'vert', alteration: 'bleu', senat: 'gris',
};
export const COULEURS = ['rose', 'orange', 'jaune', 'vert', 'bleu', 'gris'];
export const RESSOURCES = ['rose', 'vert', 'bleu'];
const DECKS_COLORES = ['erudit', 'mine', 'marche', 'structure', 'alteration'];

// ---------- Hasard reproductible ----------
function aleatoire(etat) {
  let t = (etat.rng += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function melanger(etat, liste) {
  for (let i = liste.length - 1; i > 0; i--) {
    const j = Math.floor(aleatoire(etat) * (i + 1));
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  return liste;
}

export function cloner(etat) {
  const { donnees, journal, ...reste } = etat;
  const copie = structuredClone(reste);
  copie.donnees = donnees; // données partagées, jamais modifiées
  copie.journal = []; // les simulations des bots n'ont pas besoin du journal
  return copie;
}

// ---------- Mise en place ----------
export function nouvellePartie(donnees, options = {}) {
  const P = donnees.provisoire.parametres;
  const nb = options.joueurs ?? 4;
  if (nb < 2 || nb > 4) throw new Error('2 à 4 joueurs');
  const etat = {
    donnees,
    rng: (options.graine ?? Date.now()) >>> 0,
    nbJoueurs: nb,
    nbManches: options.manches ?? P.manches,
    manche: 1,
    premier: 0,
    premierProchain: null,
    president: null,
    decks: {},
    pioches: {},
    jokers: donnees.cartes.decks.joker[0].copies,
    presidence: options.manches ?? P.manches,
    alterationPool: { ...donnees.provisoire.jetonsAlteration },
    lois: { pioche: [], G: null, D: null, adoptees: [] },
    intrigues: [],
    assistantsReveles: [],
    senat: [],
    horsSenat: { presidence: null, intrigue: null },
    joueurs: [],
    file: [],
    etape: null,
    carteEnCours: null,
    tour: { joueur: 0, bonusFait: false },
    journal: [],
    defausse: [],
    depart: null,
    fini: false,
    scores: null,
  };

  // Decks : une instance par exemplaire
  const defs = {};
  for (const deck of DECKS_COLORES) {
    defs[deck] = donnees.cartes.decks[deck];
  }
  defs.senat = donnees.provisoire.senat;
  for (const [deck, cartes] of Object.entries(defs)) {
    const pioche = [];
    for (const c of cartes) for (let i = 0; i < (c.copies ?? 1); i++) pioche.push(c.id);
    etat.pioches[deck] = melanger(etat, pioche);
  }
  etat.lois.pioche = melanger(etat, donnees.provisoire.lois.map(l => l.id));
  etat.intrigues = melanger(etat, donnees.provisoire.intrigues.map(i => i.id));
  const assistants = melanger(etat, donnees.provisoire.assistants.cartes.map(a => a.id));
  etat.assistantsReveles = assistants.slice(0, nb + 1);

  for (let j = 0; j < nb; j++) {
    etat.joueurs.push({
      ressources: { rose: 0, vert: 0, bleu: 0, ...(P.ressourcesDepart ?? {}) },
      diamant: (P.diamantsDepartParPlace ?? [])[j] ?? 0,
      energie: 0,
      pv: 0,
      pvDetail: {},
      pvFin: 0,
      alterations: [],
      spirales: { orange: 0, jaune: 0, blanche: 0 },
      colonnes: Object.fromEntries(COULEURS.map(c => [c, []])),
      ambassadeurs: P.ambassadeurs.map(v => ({ valeur: v, pose: false })),
      missions: [],
      seuilsAtteints: [],
      intrigues: [],
      assistant: null,
      revenus: [],
      scorings: [],
    });
  }

  // Cartes de départ (Z5) : une rangée de (2 x joueurs + 1) cartes ; en ordre inverse du tour,
  // chacun en choisit une, deux fois. Posées côté haut, sans coût ni effet immédiat.
  const rangee = [];
  for (let k = 0; k < P.cartesDepart * nb + 1; k++) {
    const deck = DECKS_COLORES[Math.floor(aleatoire(etat) * DECKS_COLORES.length)];
    const id = etat.pioches[deck].pop();
    if (id) rangee.push({ deck, id });
  }
  const ordre = [];
  for (let k = 0; k < P.cartesDepart; k++) {
    for (let i = 0; i < nb; i++) ordre.push(k % 2 === 0 ? nb - 1 - i : i); // serpentin : inverse, puis dans l'ordre
  }
  etat.depart = { rangee, ordre };

  // Sénat : 3 rangées x 4 colonnes
  for (const aile of ['G', 'D']) {
    donnees.provisoire.senatPlan[aile].forEach((rangee, r) => {
      rangee.forEach((deck, c) => {
        etat.senat.push({ id: `${aile}${r + 1}${c + 1}`, aile, rang: r + 1, deck, carte: null, ambassadeur: null });
      });
    });
  }
  remplirSenat(etat);
  revelerLois(etat);
  log(etat, `Partie à ${nb} joueurs, ${etat.nbManches} manches.`);
  if (etat.depart.ordre.length && etat.depart.rangee.length) etat.etape = { type: 'depart', joueur: etat.depart.ordre[0] };
  else finDepart(etat);
  return etat;
}

function finDepart(etat) {
  for (const c of etat.depart?.rangee ?? []) etat.defausse.push(c.id);
  etat.depart = null;
  for (let j = 0; j < etat.nbJoueurs; j++) verifier(etat, j);
  debutTour(etat, 0);
}

function log(etat, texte) {
  etat.journal.push(`[M${etat.manche}] ${texte}`);
}

export function defCarte(etat, deck, id) {
  if (deck === 'senat') return etat.donnees.provisoire.senat.find(c => c.id === id);
  if (deck === 'joker') return { id: 'JOK', bannieres: 1 };
  return etat.donnees.cartes.decks[deck].find(c => c.id === id);
}

function remplirSenat(etat) {
  for (const s of etat.senat) {
    if (!s.carte && etat.pioches[s.deck].length) s.carte = etat.pioches[s.deck].pop();
  }
}

function revelerLois(etat) {
  etat.lois.G = etat.lois.pioche.pop() ?? null;
  etat.lois.D = etat.lois.pioche.pop() ?? null;
}

// ---------- Tableau du joueur ----------
export function bannieres(joueur, couleur) {
  return joueur.colonnes[couleur].reduce((s, c) => s + c.bannieres, 0);
}

function poserCarte(etat, j, deck, id, cote, opts = {}) {
  const joueur = etat.joueurs[j];
  const def = defCarte(etat, deck, id);
  const couleur = opts.couleur ?? COULEUR_DECK[deck];
  let nbBannieres = 0;
  if (deck === 'joker') nbBannieres = 1;
  else if (cote && def[cote]) nbBannieres = def[cote].bannieres;
  else nbBannieres = def.bannieres ?? 0;
  joueur.colonnes[couleur].push({ deck, id, cote, bannieres: nbBannieres });
  if (deck === 'structure' && cote === 'haut') joueur.revenus.push(def.haut.revenu);
  if (deck === 'structure' && cote === 'bas') joueur.scorings.push(def.bas.scoring);
}

function nbCartes(joueur, couleur) {
  return joueur.colonnes[couleur].length;
}

// ---------- Tour de jeu ----------
function debutTour(etat, j) {
  etat.tour = { joueur: j, bonusFait: false };
  etat.etape = { type: 'placement', joueur: j };
}

function prochainJoueur(etat, depuis) {
  for (let k = 1; k <= etat.nbJoueurs; k++) {
    const j = (depuis + k) % etat.nbJoueurs;
    if (etat.joueurs[j].ambassadeurs.some(a => !a.pose)) return j;
  }
  return null;
}

export function actionsLegales(etat) {
  if (etat.fini || !etat.etape) return [];
  const e = etat.etape;
  const joueur = etat.joueurs[e.joueur];
  switch (e.type) {
    case 'depart':
      return etat.depart.rangee.map((c, index) => ({ type: 'depart', index }));
    case 'intrigue':
      return e.choix.map(id => ({ type: 'intrigue', id }));
    case 'placement': {
      const actions = [];
      const valeurs = [...new Set(joueur.ambassadeurs.filter(a => !a.pose).map(a => a.valeur))];
      const niveaux = [...new Set(joueur.alterations)];
      for (const s of etat.senat) {
        if (!s.carte || s.ambassadeur) continue;
        for (const v of valeurs) {
          actions.push({ type: 'placer', cible: s.id, valeur: v, face: 'mission' });
          actions.push({ type: 'placer', cible: s.id, valeur: v, face: 'vote' });
          for (const n of niveaux) if (n > v) actions.push({ type: 'placer', cible: s.id, valeur: v, face: 'vote', alteration: n });
        }
      }
      for (const lieu of ['presidence', 'intrigue']) {
        if (etat.horsSenat[lieu] !== null) continue;
        if (lieu === 'presidence' && etat.presidence <= 0) continue;
        if (lieu === 'intrigue' && !etat.intrigues.length) continue;
        for (const v of valeurs) actions.push({ type: 'placer', cible: lieu, valeur: v });
      }
      if (!actions.length) actions.push({ type: 'passer' });
      return actions;
    }
    case 'cote':
      return cotesPossibles(etat, e.joueur, etat.carteEnCours).map(cote => ({ type: 'cote', cote }));
    case 'repetition': {
      const max = maxTransactions(joueur, e.donne, e.max);
      return Array.from({ length: max + 1 }, (_, n) => ({ type: 'repeter', n }));
    }
    case 'ressource':
      return RESSOURCES.map(couleur => ({ type: 'ressource', couleur }));
    case 'conversion': {
      const a = [{ type: 'conversion', de: null }];
      for (const de of RESSOURCES) if (joueur.ressources[de] > 0)
        for (const vers of RESSOURCES) if (vers !== de) a.push({ type: 'conversion', de, vers });
      return a;
    }
    case 'joker':
      return COULEURS.map(couleur => ({ type: 'joker', couleur }));
    case 'assistant':
      return etat.assistantsReveles.map(id => ({ type: 'assistant', id }));
    case 'mission': {
      const a = [{ type: 'mission', index: null }];
      joueur.missions.forEach((m, i) => { if (!m.retournee && peutMission(etat, joueur, m.tier)) a.push({ type: 'mission', index: i }); });
      return a;
    }
    case 'bonus':
      return bonusPossibles(etat, e.joueur);
    default:
      return [];
  }
}

function cotesPossibles(etat, j, carte) {
  const joueur = etat.joueurs[j];
  const def = defCarte(etat, carte.deck, carte.id);
  const res = [];
  const P = etat.donnees.provisoire.parametres;
  const total = RESSOURCES.reduce((s, c) => s + joueur.ressources[c], 0);
  switch (carte.deck) {
    case 'erudit':
      if (peutPayer(joueur, def.cout)) res.push('haut');
      break;
    case 'senat':
      res.push('haut');
      break;
    case 'mine':
    case 'marche':
      res.push('haut', 'bas');
      break;
    case 'alteration':
      if (peutPayer(joueur, def.haut.cout)) res.push('haut');
      res.push('bas');
      break;
    case 'structure': {
      const aPayer = Math.max(0, 3 - joueur.revenus.length);
      const couleursDispo = RESSOURCES.filter(c => joueur.ressources[c] > 0).length;
      if (couleursDispo >= aPayer) res.push('haut');
      if (total >= P.coutScoringBase + joueur.scorings.length) res.push('bas');
      break;
    }
  }
  res.push('defausse');
  return res;
}

function peutPayer(joueur, cout) {
  return Object.entries(cout ?? {}).every(([r, n]) => joueur.ressources[r] >= n);
}
function payer(joueur, cout) {
  for (const [r, n] of Object.entries(cout ?? {})) joueur.ressources[r] -= n;
}
// Paye n ressources quelconques, en prenant d'abord dans la plus abondante
function payerQuelconque(joueur, n, couleursDistinctes = false) {
  const ordre = [...RESSOURCES].sort((a, b) => joueur.ressources[b] - joueur.ressources[a]);
  if (couleursDistinctes) {
    for (const c of ordre.slice(0, n)) joueur.ressources[c]--;
    return;
  }
  for (let k = 0; k < n; k++) {
    const c = [...RESSOURCES].sort((a, b) => joueur.ressources[b] - joueur.ressources[a])[0];
    joueur.ressources[c]--;
  }
}

function maxTransactions(joueur, donne, max) {
  let m = max;
  for (const [r, n] of Object.entries(donne)) {
    const stock = r === 'diamant' ? joueur.diamant : joueur.ressources[r];
    m = Math.min(m, Math.floor(stock / n));
  }
  return Math.max(0, m);
}

function bonusPossibles(etat, j) {
  const joueur = etat.joueurs[j];
  const P = etat.donnees.provisoire.parametres;
  const a = [{ type: 'bonus', choix: null }];
  if (etat.tour.bonusFait) return a;
  if (joueur.diamant >= P.coutConversionDiamants && RESSOURCES.some(r => joueur.ressources[r] > 0))
    a.push({ type: 'bonus', choix: 'conversion' });
  for (const tier of ['A', 'B', 'C']) {
    if (joueur.diamant >= P.coutMissionDiamants[tier] && peutMission(etat, joueur, tier)
        && joueur.missions.some(m => m.tier === tier && !m.retournee))
      a.push({ type: 'bonus', choix: 'mission', tier });
  }
  if (P.coutLobbyingDiamants && joueur.diamant >= P.coutLobbyingDiamants) {
    for (const s of etat.senat) {
      if (s.ambassadeur && s.ambassadeur.joueur === j && s.ambassadeur.face === 'vote') a.push({ type: 'bonus', choix: 'lobbying', cible: s.id });
    }
  }
  if (joueur.diamant >= P.coutJokerDiamants && etat.jokers > 0) a.push({ type: 'bonus', choix: 'joker' });
  return a;
}

function peutMission(etat, joueur, tier) {
  const cout = etat.donnees.provisoire.parametres.coutMissionEnergie?.[tier] ?? 0;
  return joueur.energie >= cout;
}

// ---------- Application des actions ----------
export function appliquer(etat, action) {
  const legales = actionsLegales(etat);
  if (!legales.some(a => memeAction(a, action))) {
    throw new Error(`Action illégale : ${JSON.stringify(action)} (étape ${etat.etape?.type})`);
  }
  const e = etat.etape;
  const j = e.joueur;
  const joueur = etat.joueurs[j];
  etat.etape = null;

  switch (action.type) {
    case 'depart': {
      const [c] = etat.depart.rangee.splice(action.index, 1);
      poserCarte(etat, j, c.deck, c.id, defCarte(etat, c.deck, c.id).haut ? 'haut' : null);
      log(etat, `J${j + 1} choisit ${c.id} comme carte de départ.`);
      etat.depart.ordre.shift();
      if (etat.depart.ordre.length && etat.depart.rangee.length) etat.etape = { type: 'depart', joueur: etat.depart.ordre[0] };
      else finDepart(etat);
      return etat;
    }
    case 'intrigue': {
      joueur.intrigues.push(action.id);
      for (const id of e.choix) if (id !== action.id) etat.intrigues.unshift(id);
      log(etat, `J${j + 1} garde une Intrigue.`);
      break;
    }
    case 'passer':
      joueur.ambassadeurs.find(a => !a.pose).pose = true;
      etat.file.push({ t: 'finTour' });
      break;

    case 'placer': {
      const amb = joueur.ambassadeurs.find(a => !a.pose && a.valeur === action.valeur);
      amb.pose = true;
      if (action.cible === 'presidence' || action.cible === 'intrigue') {
        etat.horsSenat[action.cible] = j;
        if (action.cible === 'presidence') {
          etat.presidence--;
          etat.premierProchain = j;
          etat.president = j;
          log(etat, `J${j + 1} prend la Présidence du Sénat.`);
          etat.file.push({ t: 'gain', j, gain: etat.donnees.provisoire.parametres.presidenceGain ?? { joker: 1 } });
        } else {
          const n = etat.donnees.provisoire.intriguesPiochees ?? 1;
          const choix = etat.intrigues.splice(-n, n);
          log(etat, `J${j + 1} pioche ${choix.length} Intrigue(s).`);
          if (choix.length === 1) joueur.intrigues.push(choix[0]);
          else etat.file.push({ t: 'choixIntrigue', j, choix });
        }
        etat.file.push({ t: 'bonus', j }, { t: 'finTour' });
      } else {
        const s = etat.senat.find(x => x.id === action.cible);
        let vote = action.valeur;
        if (action.alteration) {
          joueur.alterations.splice(joueur.alterations.indexOf(action.alteration), 1);
          vote = action.alteration;
        }
        s.ambassadeur = { joueur: j, face: action.face, votes: action.face === 'vote' ? vote : 0 };
        etat.carteEnCours = { deck: s.deck, id: s.carte, face: action.face };
        s.carte = null;
        log(etat, `J${j + 1} pose un Ambassadeur (${action.valeur}) côté ${action.face} en ${s.id} et prend ${etat.carteEnCours.id}.`);
        etat.file.push({ t: 'choixCote', j });
      }
      break;
    }

    case 'cote':
      resoudreCarte(etat, j, action.cote);
      break;

    case 'repeter':
      for (let k = 0; k < action.n; k++) {
        for (const [r, n] of Object.entries(e.donne)) {
          if (r === 'diamant') joueur.diamant -= n; else joueur.ressources[r] -= n;
        }
        etat.file.unshift({ t: 'gain', j, gain: e.recoit, source: 'marche' });
      }
      break;

    case 'ressource':
      joueur.ressources[action.couleur]++;
      break;

    case 'conversion':
      if (action.de) { joueur.ressources[action.de]--; joueur.ressources[action.vers]++; }
      break;

    case 'joker':
      etat.jokers--;
      poserCarte(etat, j, 'joker', 'JOK', null, { couleur: action.couleur });
      log(etat, `J${j + 1} glisse un joker dans sa colonne ${action.couleur}.`);
      etat.file.unshift({ t: 'verif', j });
      break;

    case 'assistant':
      joueur.assistant = action.id;
      etat.assistantsReveles = etat.assistantsReveles.filter(x => x !== action.id);
      log(etat, `J${j + 1} recrute l'Assistant IA ${action.id}.`);
      break;

    case 'mission':
      if (action.index !== null) retournerMission(etat, j, action.index);
      break;

    case 'bonus': {
      const P = etat.donnees.provisoire.parametres;
      if (action.choix) etat.tour.bonusFait = true;
      if (action.choix === 'conversion') {
        joueur.diamant -= P.coutConversionDiamants;
        etat.file.unshift({ t: 'choixConversion', j });
      } else if (action.choix === 'mission') {
        joueur.diamant -= P.coutMissionDiamants[action.tier];
        const i = joueur.missions.findIndex(m => m.tier === action.tier && !m.retournee);
        retournerMission(etat, j, i);
      } else if (action.choix === 'lobbying') {
        joueur.diamant -= P.coutLobbyingDiamants;
        etat.senat.find(x => x.id === action.cible).ambassadeur.votes++;
        log(etat, `J${j + 1} fait du lobbying (+1 voix en ${action.cible}).`);
      } else if (action.choix === 'joker') {
        joueur.diamant -= P.coutJokerDiamants;
        etat.file.unshift({ t: 'gain', j, gain: { joker: 1 } });
      }
      break;
    }
  }
  avancer(etat);
  return etat;
}

function memeAction(a, b) {
  const cles = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of cles) if ((a[k] ?? null) !== (b[k] ?? null)) return false;
  return true;
}

function retournerMission(etat, j, index) {
  const m = etat.joueurs[j].missions[index];
  m.retournee = true;
  etat.joueurs[j].energie -= etat.donnees.provisoire.parametres.coutMissionEnergie?.[m.tier] ?? 0;
  const def = etat.donnees.provisoire.missions[m.tier];
  log(etat, `J${j + 1} effectue une Mission ${m.tier}.`);
  etat.file.unshift({ t: 'gain', j, gain: def.effet, source: 'missions' });
}

function resoudreCarte(etat, j, cote) {
  const joueur = etat.joueurs[j];
  const carte = etat.carteEnCours;
  etat.carteEnCours = null;
  const P = etat.donnees.provisoire.parametres;
  const suite = [];
  if (cote === 'defausse') {
    etat.defausse.push(carte.id);
    log(etat, `J${j + 1} défausse ${carte.id}.`);
  } else {
    const def = defCarte(etat, carte.deck, carte.id);
    // Paiement
    if (carte.deck === 'erudit') payer(joueur, def.cout);
    if (carte.deck === 'alteration' && cote === 'haut') payer(joueur, def.haut.cout);
    if (carte.deck === 'structure' && cote === 'haut') payerQuelconque(joueur, Math.max(0, 3 - joueur.revenus.length), true);
    if (carte.deck === 'structure' && cote === 'bas') payerQuelconque(joueur, P.coutScoringBase + joueur.scorings.length);

    poserCarte(etat, j, carte.deck, carte.id, carte.deck === 'erudit' || carte.deck === 'senat' ? null : cote);
    log(etat, `J${j + 1} pose ${carte.id} côté ${cote}.`);
    const couleur = COULEUR_DECK[carte.deck];
    const N = nbCartes(joueur, couleur);

    switch (carte.deck) {
      case 'mine':
        if (cote === 'haut') {
          const prod = {};
          for (const c of joueur.colonnes.orange) {
            if (c.deck === 'mine' && c.cote === 'haut') {
              const r = defCarte(etat, 'mine', c.id).haut.production;
              prod[r] = (prod[r] ?? 0) + 1;
            }
          }
          suite.push({ t: 'gain', j, gain: prod });
        } else suite.push({ t: 'gain', j, gain: def.bas.gain });
        break;
      case 'marche': {
        const face = def[cote];
        if (face.transaction) suite.push({ t: 'transaction', j, donne: face.transaction.donne, recoit: face.transaction.recoit, max: N });
        else suite.push({ t: 'gain', j, gain: multiplier(face.gain, N), source: 'marche' });
        break;
      }
      case 'structure':
        if (cote === 'haut' && def.haut.revenu) suite.push({ t: 'gain', j, gain: def.haut.revenu });
        break;
      case 'erudit':
        if (def.effet) suite.push({ t: 'gain', j, gain: def.effet });
        break;
      case 'alteration': {
        const effet = def[cote].effet;
        if (effet) {
          const niveau = Math.max(1, Math.min(5, Math.min(5, N) + effet.alteration_niveau));
          suite.push({ t: 'gain', j, gain: { alterationNiveau: niveau } });
        }
        break;
      }
      case 'senat':
        if (def.effet) suite.push({ t: 'gain', j, gain: def.effet });
        break;
    }
    suite.push({ t: 'verif', j });
  }
  if (carte.face === 'mission') suite.push({ t: 'mission', j });
  suite.push({ t: 'bonus', j }, { t: 'finTour' });
  etat.file.unshift(...suite);
}

function multiplier(gain, n) {
  return Object.fromEntries(Object.entries(gain).map(([k, v]) => [k, v * n]));
}

function piocherAlteration(etat, niveau) {
  const pool = etat.alterationPool;
  const ordre = [niveau];
  for (let d = 1; d < 5; d++) ordre.push(niveau - d, niveau + d);
  for (const n of ordre) {
    if (n >= 1 && n <= 5 && pool[n] > 0) { pool[n]--; return n; }
  }
  return null;
}

// Résout un gain (peut créer des sous-étapes à choix)
function appliquerGain(etat, j, gain, source = 'autres') {
  const joueur = etat.joueurs[j];
  const sous = [];
  for (const [k, v] of Object.entries(gain ?? {})) {
    if (!v) continue;
    if (RESSOURCES.includes(k)) joueur.ressources[k] += v;
    else if (k === 'diamant') joueur.diamant += v;
    else if (k === 'pv') ajouterPV(joueur, v, source);
    else if (k === 'pvFin') joueur.pvFin += v;
    else if (k.startsWith('spirale_')) { // Puissance Altération : v spirales = 1 jeton de niveau v
      joueur.spirales[k.slice(8)] += v;
      const n = piocherAlteration(etat, Math.min(5, v)); if (n) joueur.alterations.push(n);
    }
    else if (k === 'energie') joueur.energie += v;
    else if (k === 'alteration') {
      const base = Math.max(1, Math.min(5, nbCartes(joueur, 'bleu')));
      for (let i = 0; i < v; i++) { const n = piocherAlteration(etat, base); if (n) joueur.alterations.push(n); }
    }
    else if (k === 'alterationNiveau') { const n = piocherAlteration(etat, v); if (n) joueur.alterations.push(n); }
    else if (k === 'ressourceAuChoix') for (let i = 0; i < v; i++) sous.push({ t: 'choixRessource', j });
    else if (k === 'conversion') for (let i = 0; i < v; i++) sous.push({ t: 'choixConversion', j });
    else if (k === 'joker') for (let i = 0; i < v; i++) sous.push({ t: 'choixJoker', j });
    else if (k === 'module') for (let i = 0; i < v; i++) sous.push({ t: 'module', j });
  }
  etat.file.unshift(...sous);
}

function ajouterPV(joueur, v, source) {
  joueur.pv += v;
  joueur.pvDetail[source] = (joueur.pvDetail[source] ?? 0) + v;
}

// Missions gagnées par le tableau : rangée k = colonnes ayant au moins k cartes
function verifier(etat, j) {
  const joueur = etat.joueurs[j];
  const seuils = etat.donnees.provisoire.parametres.seuilsMissions;
  for (let k = 1; k <= 3; k++) {
    const nbCouleurs = COULEURS.filter(c => nbCartes(joueur, c) >= k).length;
    for (const s of seuils) {
      const cle = `${k}-${s}`;
      if (nbCouleurs >= s && !joueur.seuilsAtteints.includes(cle)) {
        joueur.seuilsAtteints.push(cle);
        joueur.missions.push({ tier: 'ABC'[k - 1], retournee: false });
        log(etat, `J${j + 1} débloque une Mission ${'ABC'[k - 1]}.`);
      }
    }
  }
  const seuilAssistant = etat.donnees.provisoire.assistants.seuils[0];
  if (!joueur.assistant && etat.assistantsReveles.length && bannieres(joueur, 'gris') >= seuilAssistant) {
    etat.file.unshift({ t: 'choixAssistant', j });
  }
}

export function palierAssistant(etat, joueur) {
  const g = bannieres(joueur, 'gris');
  const seuils = etat.donnees.provisoire.assistants.seuils;
  let p = -1;
  seuils.forEach((s, i) => { if (g >= s) p = i; });
  return p;
}

// ---------- Boucle : traite la file jusqu'au prochain choix ----------
function avancer(etat) {
  while (!etat.etape && !etat.fini) {
    const tache = etat.file.shift();
    if (!tache) throw new Error('File vide sans étape');
    const j = tache.j;
    switch (tache.t) {
      case 'gain': appliquerGain(etat, j, tache.gain, tache.source); break;
      case 'choixCote': etat.etape = { type: 'cote', joueur: j }; break;
      case 'choixIntrigue': etat.etape = { type: 'intrigue', joueur: j, choix: tache.choix }; break;
      case 'choixRessource': etat.etape = { type: 'ressource', joueur: j }; break;
      case 'choixConversion': etat.etape = { type: 'conversion', joueur: j }; break;
      case 'choixJoker':
        if (etat.jokers > 0) etat.etape = { type: 'joker', joueur: j };
        break;
      case 'choixAssistant':
        if (!etat.joueurs[j].assistant && etat.assistantsReveles.length) etat.etape = { type: 'assistant', joueur: j };
        break;
      case 'transaction':
        if (maxTransactions(etat.joueurs[j], tache.donne, tache.max) > 0)
          etat.etape = { type: 'repetition', joueur: j, donne: tache.donne, recoit: tache.recoit, max: tache.max };
        break;
      case 'module': {
        const id = etat.pioches.structure.pop();
        if (id) {
          poserCarte(etat, j, 'structure', id, 'haut');
          log(etat, `J${j + 1} reçoit le module ${id}.`);
          const rev = defCarte(etat, 'structure', id).haut.revenu;
          etat.file.unshift({ t: 'gain', j, gain: rev }, { t: 'verif', j });
        }
        break;
      }
      case 'verif': verifier(etat, j); break;
      case 'mission':
        if (etat.joueurs[j].missions.some(m => !m.retournee && peutMission(etat, etat.joueurs[j], m.tier))) etat.etape = { type: 'mission', joueur: j };
        break;
      case 'bonus':
        if (bonusPossibles(etat, j).length > 1) etat.etape = { type: 'bonus', joueur: j };
        break;
      case 'finTour': {
        const suivant = prochainJoueur(etat, etat.tour.joueur);
        if (suivant === null) finManche(etat);
        else debutTour(etat, suivant);
        break;
      }
      case 'rangees': resoudreRangees(etat); break;
      case 'lois': resoudreLois(etat); break;
      case 'nouvelleManche': nouvelleManche(etat); break;
    }
  }
}

// ---------- Fin de manche ----------
function finManche(etat) {
  log(etat, 'Fin de manche : revenus, rangées, lois.');
  const taches = [];
  for (let k = 0; k < etat.nbJoueurs; k++) {
    const j = (etat.premier + k) % etat.nbJoueurs;
    const joueur = etat.joueurs[j];
    for (const rev of joueur.revenus) if (rev) taches.push({ t: 'gain', j, gain: rev });
    if (joueur.assistant) {
      const a = etat.donnees.provisoire.assistants.cartes.find(x => x.id === joueur.assistant);
      const p = palierAssistant(etat, joueur);
      if (a.type === 'revenuManche' && p >= 0) taches.push({ t: 'gain', j, gain: a.paliers[p] });
    }
  }
  taches.push({ t: 'rangees' }, { t: 'lois' }, { t: 'nouvelleManche' });
  etat.file.push(...taches);
}

function votesPar(etat, filtre) {
  const v = new Array(etat.nbJoueurs).fill(0);
  for (const s of etat.senat) if (s.ambassadeur && filtre(s)) v[s.ambassadeur.joueur] += s.ambassadeur.votes;
  return v;
}

function resoudreRangees(etat) {
  const R = etat.donnees.provisoire.parametres.rangeeDiamants;
  for (let r = 1; r <= 3; r++) {
    const v = votesPar(etat, s => s.rang === r);
    const max = Math.max(...v);
    if (max <= 0) continue;
    const gagnants = v.map((x, i) => (x === max ? i : -1)).filter(i => i >= 0);
    for (const g of gagnants) etat.joueurs[g].diamant += gagnants.length === 1 ? R.majorite : R.egalite;
    log(etat, `Rangée ${r} : majorité J${gagnants.map(g => g + 1).join(', J')}.`);
  }
}

function resoudreLois(etat) {
  const L = etat.donnees.provisoire.parametres.loiDiamants;
  const vG = votesPar(etat, s => s.aile === 'G');
  const vD = votesPar(etat, s => s.aile === 'D');
  // Assistant Diplomate : voix en plus dans l'aile où le joueur a le plus de voix
  etat.joueurs.forEach((joueur, i) => {
    if (!joueur.assistant) return;
    const a = etat.donnees.provisoire.assistants.cartes.find(x => x.id === joueur.assistant);
    const p = palierAssistant(etat, joueur);
    if (a.type !== 'votesLoi' || p < 0 || vG[i] + vD[i] === 0) return;
    if (vG[i] >= vD[i]) vG[i] += a.paliers[p].voix; else vD[i] += a.paliers[p].voix;
  });
  const tG = vG.reduce((a, b) => a + b, 0);
  const tD = vD.reduce((a, b) => a + b, 0);
  if (tG + tD === 0) return;
  let aile = tG > tD ? 'G' : tD > tG ? 'D' : null;
  if (!aile) {
    const pres = etat.president ?? etat.premier;
    aile = vD[pres] > vG[pres] ? 'D' : 'G';
  }
  const loiId = etat.lois[aile];
  if (!loiId) return;
  const loi = etat.donnees.provisoire.lois.find(l => l.id === loiId);
  etat.lois.adoptees.push(loiId);
  log(etat, `Loi adoptée (aile ${aile}) : ${loi.texte}.`);
  for (const joueur of etat.joueurs) ajouterPV(joueur, pvLoi(loi, joueur), 'lois');
  const votes = aile === 'G' ? vG : vD;
  const classes = [...new Set(votes.filter(x => x > 0))].sort((a, b) => b - a);
  if (!classes.length) return;
  const premiers = votes.map((x, i) => (x === classes[0] ? i : -1)).filter(i => i >= 0);
  if (premiers.length > 1) for (const p of premiers) etat.joueurs[p].diamant += L.egalitePremiers;
  else {
    etat.joueurs[premiers[0]].diamant += L.premier;
    if (etat.nbJoueurs >= 3 && classes.length > 1) {
      votes.forEach((x, i) => { if (x === classes[1]) etat.joueurs[i].diamant += L.second; });
    }
  }
}

export function pvLoi(loi, joueur) {
  if (loi.pvParBanniere) return bannieres(joueur, loi.pvParBanniere);
  if (loi.pvPar2Bannieres) return Math.floor(bannieres(joueur, loi.pvPar2Bannieres) / 2);
  if (loi.pvParDiamant) return joueur.diamant * loi.pvParDiamant;
  if (loi.pvPar2Diamants) return Math.floor(joueur.diamant / 2) * loi.pvPar2Diamants;
  if (loi.pvParMission) return joueur.missions.filter(m => m.retournee).length * loi.pvParMission;
  if (loi.pvParAlteration) return joueur.alterations.length * loi.pvParAlteration;
  if (loi.pvParCouleurMin2) return COULEURS.filter(c => joueur.colonnes[c].length >= 2).length * loi.pvParCouleurMin2;
  return 0;
}

function nouvelleManche(etat) {
  const P = etat.donnees.provisoire.parametres;
  for (const joueur of etat.joueurs) for (const a of joueur.ambassadeurs) a.pose = false;
  for (const s of etat.senat) {
    s.ambassadeur = null;
    if (P.defausserCartesRestantesSenat && s.carte) { etat.defausse.push(s.carte); s.carte = null; }
  }
  etat.horsSenat = { presidence: null, intrigue: null };
  remplirSenat(etat);
  revelerLois(etat);
  etat.premier = etat.premierProchain ?? (etat.premier + 1) % etat.nbJoueurs;
  etat.premierProchain = null;
  etat.president = null;
  etat.manche++;
  if (etat.manche > etat.nbManches) {
    etat.manche = etat.nbManches;
    finPartie(etat);
  } else {
    log(etat, `Début de la manche ${etat.manche}, premier joueur J${etat.premier + 1}.`);
    debutTour(etat, etat.premier);
  }
}

// ---------- Fin de partie ----------
export function calculerScores(etat) {
  const P = etat.donnees.provisoire.parametres;
  const D = etat.donnees.provisoire;
  const detail = etat.joueurs.map(j => ({ ...j.pvDetail }));
  const add = (i, src, v) => { if (v) detail[i][src] = (detail[i][src] ?? 0) + v; };
  const gpGagnes = new Array(etat.nbJoueurs).fill(0);

  // Grands Projets : majorité de bannières par colonne
  for (const c of COULEURS) {
    const b = etat.joueurs.map(j => bannieres(j, c));
    const neutre = etat.nbJoueurs === 2 ? P.neutre2Joueurs : 0;
    const max = Math.max(...b);
    if (max <= 0 || max < neutre) continue;
    const gagnants = b.map((x, i) => (x === max ? i : -1)).filter(i => i >= 0);
    const neutreEgal = neutre === max ? 1 : 0;
    const part = Math.floor(P.grandsProjetsPV[c] / (gagnants.length + neutreEgal));
    for (const g of gagnants) { add(g, 'grandsProjets', part); gpGagnes[g]++; }
  }
  etat.joueurs.forEach((j, i) => {
    for (const s of j.scorings) add(i, 'structures', s.pv * bannieres(j, s.par_banniere));
    add(i, 'missions', j.pvFin);
    for (const id of j.intrigues) {
      const it = D.intrigues.find(x => x.id === id);
      add(i, 'intrigues', pvIntrigue(it, j, gpGagnes[i]));
    }
    if (j.assistant) {
      const a = D.assistants.cartes.find(x => x.id === j.assistant);
      const p = palierAssistant(etat, j);
      if (a.type === 'finPartie' && p >= 0) add(i, 'assistant', a.paliers[p].pv);
    }
    add(i, 'diamants', j.diamant * P.pvParDiamantRestant);
    add(i, 'alterations', j.alterations.length * P.pvParAlterationRestante);
  });
  return detail.map((d, i) => ({ joueur: i, total: Object.values(d).reduce((a, b) => a + b, 0), detail: d }));
}

export function pvIntrigue(it, j, gpGagnes = 0) {
  if (it.pvParCarteCouleur) return 2 * j.colonnes[it.pvParCarteCouleur].length;
  if (it.pvParMission) return it.pvParMission * j.missions.filter(m => m.retournee).length;
  if (it.pvParScoring) return it.pvParScoring * j.scorings.length;
  if (it.pvParDiamant) return it.pvParDiamant * j.diamant;
  if (it.pvParGrandProjet) return it.pvParGrandProjet * gpGagnes;
  if (it.pvParCouleurMin) return it.pvParCouleurMin * COULEURS.filter(c => j.colonnes[c].length >= it.min).length;
  return 0;
}

function finPartie(etat) {
  etat.fini = true;
  etat.etape = null;
  etat.scores = calculerScores(etat);
  const max = Math.max(...etat.scores.map(s => s.total));
  let gagnants = etat.scores.filter(s => s.total === max).map(s => s.joueur);
  // Départage (Z37)
  const critere = {
    diamant: i => etat.joueurs[i].diamant,
    cartes: i => COULEURS.reduce((n, c) => n + etat.joueurs[i].colonnes[c].length, 0),
  };
  for (const cle of etat.donnees.provisoire.parametres.departage ?? []) {
    if (gagnants.length < 2) break;
    const m = Math.max(...gagnants.map(critere[cle]));
    gagnants = gagnants.filter(i => critere[cle](i) === m);
  }
  etat.gagnants = gagnants;
  log(etat, `Fin de partie. Scores : ${etat.scores.map(s => `J${s.joueur + 1} ${s.total}`).join(', ')}.`);
}
