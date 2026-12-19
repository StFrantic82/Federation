// Interface de Fédération : un humain (J1) contre des bots.
import { nouvellePartie, actionsLegales, appliquer, defCarte, bannieres, palierAssistant, COULEURS, COULEUR_DECK } from './moteur.js?v=1797673885';
import { creerBotExpert } from './bots.js?v=1797673885';

const $ = id => document.getElementById(id);
const COUL_JOUEUR = ['#e8b64a', '#e58fa0', '#9dc79b', '#a88be0'];
const AMB_JOUEUR = ['or', 'rose', 'vert', 'violet'];
const ban = c => `<img class="banI" src="img/ui/banniere-${c}.png" alt="bannière ${c}">`;
const PV = '<img class="pvI" src="img/ui/prestige.png" alt="PV">';
const NOM_COUL = { rose: 'Rose', orange: 'Orange', jaune: 'Jaune', vert: 'Vert', bleu: 'Bleu', gris: 'Gris' };
const NOM_DECK = { erudit: 'Érudit', mine: 'Mine', marche: 'Marché', structure: 'Structure', alteration: 'Altération', senat: 'Sénat' };
let moi = 0;                 // place que je contrôle
let humains = new Set([0]);  // places jouées par des humains (les autres : bots)
let noms = null;             // noms des joueurs en ligne
let enLigne = null;          // null (solo) ou { role: 'hote' | 'invite', ... }
let attenteHote = false;     // invité : coup envoyé, en attente de l'état

let donnees = null;
let etat = null;
let selection = null; // case du Sénat choisie par l'humain
let bot = null;
let enAttente = false;

// ---------- Textes ----------
function nomJ(j) { if (noms?.[j]) return j === moi ? `${noms[j]} (vous)` : noms[j]; return j === moi ? 'Vous' : `Bot ${j + 1}`; }
function pl(n, s, p) { return `${n} ${n > 1 ? p : s}`; }

function texteGain(g) {
  if (!g) return 'rien';
  const t = [];
  for (const [k, v] of Object.entries(g)) {
    if (!v) continue;
    if (k === 'rose' || k === 'vert' || k === 'bleu') t.push(`${v} ${k}`);
    else if (k === 'diamant') t.push(pl(v, 'Diamant', 'Diamants'));
    else if (k === 'pv') t.push(`${v} PV`);
    else if (k === 'pvFin') t.push(`${v} PV en fin de partie`);
    else if (k.startsWith('spirale_')) t.push(`1 jeton Altération niv. ${v} (${v} spirale${v > 1 ? 's' : ''})`);
    else if (k === 'energie') t.push(`${v} Énergie`);
    else if (k === 'alteration') t.push(pl(v, 'jeton Altération', 'jetons Altération'));
    else if (k === 'alterationNiveau') t.push(`1 jeton Altération niv. ${v}`);
    else if (k === 'ressourceAuChoix') t.push(pl(v, 'ressource au choix', 'ressources au choix'));
    else if (k === 'conversion') t.push(pl(v, 'conversion', 'conversions'));
    else if (k === 'joker') t.push(pl(v, 'joker', 'jokers'));
    else if (k === 'module') t.push(pl(v, 'Structure gratuite', 'Structures gratuites'));
  }
  return t.join(' + ') || 'rien';
}
function texteCout(c) {
  const t = Object.entries(c ?? {}).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`);
  return t.length ? t.join(' + ') : 'gratuit';
}
function texteTransaction(t) { return `${texteGain(t.donne)} → ${texteGain(t.recoit)}`; }

function texteMoitie(deck, def, cote) {
  const f = def[cote];
  if (deck === 'mine') return cote === 'haut' ? `+1 ${f.production} pour cette Mine et chaque Mine côté haut` : `gagne ${texteGain(f.gain)}`;
  if (deck === 'marche') return f.transaction ? `${texteTransaction(f.transaction)}, × cartes jaunes` : `gagne ${texteGain(f.gain)} × cartes jaunes`;
  if (deck === 'structure') return cote === 'haut' ? `Revenu : ${texteGain(f.revenu)} (coût 1 rose+1 vert+1 bleu, −1 par Revenu)` : `Fin : ${f.scoring.pv} PV par bannière ${f.scoring.par_banniere} (coût 1 + Scorings posés)`;
  if (deck === 'alteration') return f.effet ? `${cote === 'haut' ? 'coût 1 bleu, ' : ''}jeton Altération ${f.effet.alteration_niveau > 0 ? '+' : ''}${f.effet.alteration_niveau} niv.` : `${cote === 'haut' ? 'coût 1 bleu, ' : ''}pas de jeton`;
  return '';
}
function descCarte(deck, id) {
  const d = defCarte(etat, deck, id);
  if (deck === 'joker') return 'Joker : 1 bannière de la couleur choisie';
  if (deck === 'erudit') return `${id} · coût ${texteCout(d.cout)} · ${d.bannieres} bannière(s) · ${texteGain(d.effet)}`;
  if (deck === 'senat') return `${id} · ${d.bannieres} bannière(s) grise(s) · ${texteGain(d.effet)}`;
  return `${id} · Haut (${d.haut.bannieres} b.) : ${texteMoitie(deck, d, 'haut')} · Bas (${d.bas.bannieres} b.) : ${texteMoitie(deck, d, 'bas')}`;
}

// ---------- Visuels ----------
function visuel(deck, id) {
  if (deck === 'senat') {
    const d = defCarte(etat, 'senat', id);
    return `<div class="tuile"><b>Sénat</b><div>${ban('gris').repeat(d.bannieres) || '—'}</div><div>${texteGain(d.effet)}</div></div>`;
  }
  if (deck === 'joker') return `<img src="img/JOK.jpg" alt="Joker">`;
  return `<img src="img/${id}.jpg" alt="${id}" loading="lazy">`;
}

// ---------- Rendu ----------
function rendre() {
  if (!etat) return;
  rendreEtat();
  rendreSenat();
  rendreJoueurs();
  rendreAction();
}

function rendreEtat() {
  const e = etat.etape;
  const qui = etat.fini ? 'Partie terminée' : e ? `Au tour de <b>${nomJ(e.joueur)}</b>` : '';
  $('etat').innerHTML = `Manche <b>${etat.manche}/${etat.nbManches}</b> · 1er joueur : <b>${nomJ(etat.premier)}</b> · ${qui}`;
}

function legales() { return etat.fini || etat.etape.joueur !== moi || attenteHote ? [] : actionsLegales(etat); }

function rendreSenat() {
  const leg = legales();
  const ciblesOk = new Set(leg.filter(a => a.type === 'placer').map(a => a.cible));
  let h = '<div></div><div class="aile" style="grid-column:span 2">Aile gauche</div><div></div><div class="aile" style="grid-column:span 2">Aile droite</div>';
  for (let r = 1; r <= 3; r++) {
    h += `<div class="rg">Rangée ${r}</div>`;
    for (const aile of ['G', 'D']) {
      if (aile === 'D') h += '<div></div>';
      for (const s of etat.senat.filter(x => x.aile === aile && x.rang === r)) {
        const cl = ['case', s.carte ? '' : 'vide', ciblesOk.has(s.id) ? 'ok' : '', selection === s.id ? 'sel' : ''].join(' ');
        const a = s.ambassadeur;
        const amb = a ? `<span class="amb ${a.face}"><img src="img/ui/amb-${AMB_JOUEUR[a.joueur]}-${Math.min(4, Math.max(1, a.face === 'vote' ? a.votes : 1))}.png" alt="Ambassadeur ${nomJ(a.joueur)}">${a.face === 'vote' ? (a.votes > 4 ? `<b>${a.votes}</b>` : '') : '<i>Mission</i>'}</span>` : '';
        const titre = s.carte ? descCarte(s.deck, s.carte) : `${NOM_DECK[s.deck]} (vide)`;
        h += `<button class="${cl}" data-case="${s.id}" title="${titre}" ${ciblesOk.has(s.id) ? '' : 'tabindex="-1"'}>${s.carte ? visuel(s.deck, s.carte) : `<div class="tuile" style="background:none;color:var(--mute)">${NOM_DECK[s.deck]}</div>`}${amb}</button>`;
      }
    }
  }
  $('senat').innerHTML = h;
  const L = etat.donnees.provisoire.lois;
  $('lois').innerHTML = ['G', 'D'].map(a => {
    const l = L.find(x => x.id === etat.lois[a]);
    return `<div class="loi"><small>Loi de l'aile ${a === 'G' ? 'gauche' : 'droite'}</small>${l ? l.texte : '—'}</div>`;
  }).join('');
  const hs = etat.horsSenat;
  const lieux = [
    ['presidence', 'Présidence du Sénat', `1er joueur + 1 joker + 1 Diamant · ${etat.presidence} carte(s)`],
    ['intrigue', 'Intrigue', `Piocher 2 Intrigues, en garder 1 · ${etat.intrigues.length} restante(s)`],
  ];
  $('hors').innerHTML = lieux.map(([k, n, t]) => {
    const ok = ciblesOk.has(k);
    const occ = hs[k] !== null ? ` · occupé par ${nomJ(hs[k])}` : '';
    return `<button class="lieu ${ok ? 'ok' : ''}" data-case="${k}"><b>${n}</b><small>${t}${occ}</small></button>`;
  }).join('');
}

function rendreJoueurs() {
  const D = etat.donnees.provisoire;
  $('joueurs').innerHTML = etat.joueurs.map((j, i) => {
    const amb = j.ambassadeurs.filter(a => !a.pose).map(a => a.valeur).join(', ') || 'aucun';
    const ass = j.assistant ? D.assistants.cartes.find(a => a.id === j.assistant) : null;
    const pal = ass ? palierAssistant(etat, j) + 1 : 0;
    const intr = i === moi ? j.intrigues.map(id => D.intrigues.find(x => x.id === id)).map(x => `${x.nom} (${x.texte})`).join(' ; ') : pl(j.intrigues.length, 'cachée', 'cachées');
    const cols = COULEURS.map(c => {
      const cartes = j.colonnes[c].map(k => `<div class="mini ${k.cote === 'bas' ? 'bas' : ''}" title="${descCarte(k.deck, k.id)}">${visuel(k.deck, k.id)}</div>`).join('');
      return `<div class="col" style="--cc:var(--${c})"><h4><span class="colT">${c === 'gris' ? '' : `<img class="eruI" src="img/ui/erudit-${c}.png" alt="">`}${NOM_COUL[c]}</span><span>${bannieres(j, c)} ${ban(c)}</span></h4><div class="pile">${cartes}</div></div>`;
    }).join('');
    return `<article class="jr ${etat.etape?.joueur === i ? 'actif' : ''}" style="--c:${COUL_JOUEUR[i]}">
      <div class="jtete"><img class="jAmb" src="img/ui/amb-${AMB_JOUEUR[i]}-1.png" alt=""><h3>${nomJ(i)}</h3>
        <span class="res"><span class="pt" style="background:var(--rose)"></span><b>${j.ressources.rose}</b></span>
        <span class="res"><span class="pt" style="background:var(--vert)"></span><b>${j.ressources.vert}</b></span>
        <span class="res"><span class="pt" style="background:var(--bleu)"></span><b>${j.ressources.bleu}</b></span>
        <span>Diamants <b>${j.diamant}</b></span><span class="res">${PV}<b>${j.pv}</b></span>
        <span>Ambassadeurs restants <b>${amb}</b></span></div>
      <div class="cols">${cols}</div>
      <div class="jbas">
        <span>Missions : ${j.missions.length ? j.missions.map(m => `<span class="mis ${m.retournee ? 'ret' : ''}">${m.tier}</span>`).join('') : 'aucune'}</span>
        <span>Altérations : ${j.alterations.length ? j.alterations.map(n => 'niv. ' + n).join(', ') : 'aucune'}</span>
        <span>Assistant : ${ass ? `${ass.nom}, palier ${pal || '—'} (${ass.texte})` : 'aucun'}</span>
        <span>Intrigues : ${intr || 'aucune'}</span>
      </div></article>`;
  }).join('');
}

// Libellé d'une action pour un bouton
function libelle(a) {
  const P = etat.donnees.provisoire.parametres;
  const D = etat.donnees.provisoire;
  const j = etat.joueurs[etat.etape.joueur];
  switch (a.type) {
    case 'placer':
      if (a.cible === 'presidence' || a.cible === 'intrigue') return `Ambassadeur ${a.valeur} → ${a.cible === 'presidence' ? 'Présidence' : 'Intrigue'}`;
      return a.face === 'mission' ? `Ambassadeur ${a.valeur} · face Mission`
        : a.alteration ? `Ambassadeur ${a.valeur} · face Vote + jeton Altération niv. ${a.alteration} (${a.alteration} voix)` : `Ambassadeur ${a.valeur} · face Vote (${a.valeur} voix)`;
    case 'passer': return 'Passer (aucune case libre)';
    case 'cote': {
      if (a.cote === 'defausse') return 'Défausser la carte';
      const c = etat.carteEnCours;
      const d = defCarte(etat, c.deck, c.id);
      if (c.deck === 'erudit') return `Jouer (coût ${texteCout(d.cout)}) : ${texteGain(d.effet)}, ${d.bannieres} bannière(s)`;
      if (c.deck === 'senat') return `Jouer : ${texteGain(d.effet)}, ${d.bannieres} bannière(s) grise(s)`;
      return `Côté ${a.cote} (${d[a.cote].bannieres} bannière(s)) : ${texteMoitie(c.deck, d, a.cote)}`;
    }
    case 'repeter': return a.n === 0 ? 'Ne pas faire la transaction' : `Faire la transaction ${a.n} fois (${texteTransaction({ donne: mult(etat.etape.donne, a.n), recoit: mult(etat.etape.recoit, a.n) })})`;
    case 'ressource': return `Prendre 1 ${a.couleur}`;
    case 'conversion': return a.de ? `Transformer 1 ${a.de} en 1 ${a.vers}` : 'Ne rien transformer';
    case 'joker': return `Colonne ${NOM_COUL[a.couleur]} (vous avez ${bannieres(j, a.couleur)} bannière(s))`;
    case 'assistant': { const x = D.assistants.cartes.find(y => y.id === a.id); return `${x.nom} : ${x.texte}`; }
    case 'intrigue': { const x = D.intrigues.find(y => y.id === a.id); return `${x.nom} : ${x.texte}`; }
    case 'mission': {
      if (a.index === null) return 'Pas de Mission';
      const m = j.missions[a.index];
      return `Mission ${m.tier} : ${D.missions[m.tier].texte}`;
    }
    case 'bonus':
      if (!a.choix) return 'Pas d\'action bonus, finir le tour';
      if (a.choix === 'conversion') return `Transformer une ressource (${P.coutConversionDiamants} Diamant)`;
      if (a.choix === 'mission') return `Mission ${a.tier} en plus (${P.coutMissionDiamants[a.tier]} Diamant${P.coutMissionDiamants[a.tier] > 1 ? 's' : ''}) : ${D.missions[a.tier].texte}`;
      if (a.choix === 'lobbying') return `Lobbying : +1 voix en ${a.cible} (${P.coutLobbyingDiamants} Diamants)`;
      if (a.choix === 'joker') return `Gagner un joker (${P.coutJokerDiamants} Diamants)`;
      return a.choix;
    case 'depart': { const c = etat.depart.rangee[a.index]; return `Prendre ${c.id} (${NOM_DECK[c.deck]})`; }
  }
  return JSON.stringify(a);
}
function mult(g, n) { return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v * n])); }

const TITRES = {
  placement: ['Posez un Ambassadeur', 'Cliquez une carte du Sénat entourée d\'or, ou une case hors Sénat, puis choisissez l\'Ambassadeur et sa face. Face Mission : vous pourrez faire une Mission ce tour. Face Vote : vos voix comptent en fin de manche pour la rangée et la Loi de l\'aile.'],
  cote: ['Choisissez la moitié', 'Seules les bannières de la moitié choisie comptent.'],
  repetition: ['Transaction du Marché', 'Vous pouvez la faire autant de fois que vous avez de cartes jaunes.'],
  ressource: ['Choisissez une ressource', ''],
  conversion: ['Conversion', 'Transformez une ressource en une autre.'],
  joker: ['Placez votre joker', 'Il compte comme 1 bannière de la couleur choisie.'],
  assistant: ['Recrutez un Assistant IA', 'Sa puissance dépend de vos bannières grises (paliers à 3, 5 et 7).'],
  intrigue: ['Gardez une Intrigue', 'Objectif secret de fin de partie.'],
  mission: ['Effectuer une Mission ?', 'Votre Ambassadeur est face Mission : vous pouvez retourner une Mission.'],
  bonus: ['Action bonus', 'Une fois par tour, dépensez des Diamants pour une action en plus.'],
  depart: ['Cartes de départ', 'Choisissez une carte de la rangée. Elle se pose côté haut, sans coût ni effet.'],
};

function rendreAction() {
  $('annuler').hidden = !!enLigne;
  $('annuler').disabled = !historique.length;
  const journal = etat.journal.slice(-14).reverse().map(l => `<div>${l}</div>`).join('');
  $('journal').innerHTML = journal;
  if (etat.fini) { rendreFin(); return; }
  const e = etat.etape;
  if (e.joueur !== moi || attenteHote) {
    $('titreAction').textContent = attenteHote ? 'Coup envoyé…' : humains.has(e.joueur) ? `Au tour de ${nomJ(e.joueur)}…` : `${nomJ(e.joueur)} réfléchit…`;
    $('aide').textContent = '';
    $('carteAct').innerHTML = '';
    $('choix').innerHTML = '';
    return;
  }
  const [t, aide] = TITRES[e.type] ?? [e.type, ''];
  $('titreAction').textContent = t;
  $('aide').textContent = aide;
  let leg = actionsLegales(etat);
  let carte = '';
  if (e.type === 'cote') {
    const c = etat.carteEnCours;
    carte = `<div class="carteAct">${visuel(c.deck, c.id)}<div>${descCarte(c.deck, c.id)}<br><br>Le bas de la carte se lit en la retournant.</div></div>`;
  }
  if (e.type === 'depart') {
    carte = `<div class="carteAct" style="flex-wrap:wrap">${etat.depart.rangee.map(c => `<div style="width:90px" title="${descCarte(c.deck, c.id)}">${visuel(c.deck, c.id)}</div>`).join('')}</div>`;
  }
  if (e.type === 'placement') {
    const sur = leg.filter(a => a.type === 'passer' || a.cible === selection || a.cible === 'presidence' || a.cible === 'intrigue');
    if (selection) {
      const s = etat.senat.find(x => x.id === selection);
      if (s?.carte) carte = `<div class="carteAct">${visuel(s.deck, s.carte)}<div>${descCarte(s.deck, s.carte)}</div></div>`;
    }
    leg = selection ? sur : leg.filter(a => a.type === 'passer' || a.cible === 'presidence' || a.cible === 'intrigue');
  }
  $('carteAct').innerHTML = carte;
  $('choix').innerHTML = leg.map((a, i) => `<button class="btn ${i === 0 && e.type !== 'bonus' && e.type !== 'mission' ? '' : ''}" data-a='${JSON.stringify(a)}'>${libelle(a)}</button>`).join('');
}

function rendreFin() {
  const sc = [...etat.scores].sort((a, b) => b.total - a.total);
  const sources = [...new Set(sc.flatMap(s => Object.keys(s.detail)))];
  const noms = { grandsProjets: 'Grands Projets', marche: 'Marché', lois: 'Lois', intrigues: 'Intrigues', diamants: 'Diamants', structures: 'Structures', missions: 'Missions', alterations: 'Altérations', assistant: 'Assistant', autres: 'Autres' };
  $('titreAction').textContent = etat.gagnants.includes(moi) ? 'Victoire !' : `${etat.gagnants.map(nomJ).join(' et ')} gagne`;
  $('aide').textContent = 'Détail des points :';
  $('carteAct').innerHTML = `<table class="sc"><tr><th></th>${sc.map(s => `<th style="color:${COUL_JOUEUR[s.joueur]}">${nomJ(s.joueur)}</th>`).join('')}</tr>
    ${sources.map(k => `<tr><td>${noms[k] ?? k}</td>${sc.map(s => `<td>${s.detail[k] ?? 0}</td>`).join('')}</tr>`).join('')}
    <tr><th>Total</th>${sc.map(s => `<th>${s.total}</th>`).join('')}</tr></table>`;
  $('choix').innerHTML = '<button class="btn prim" data-nouvelle="1">Retour à l\'accueil</button>';
  if (enLigne) $('choix').insertAdjacentHTML('beforeend', '<p class="mute">Partie en ligne terminée.</p>');
}

// ---------- Déroulement ----------
let generation = 0;           // annule les coups de bot en attente après un « Annuler »
let historique = [];          // états avant chacun de vos coups
let statsEnregistree = false;

function boucle() {
  rendre();
  sauver();
  if (enLigne?.role === 'hote') diffuser();
  if (etat?.fini && !statsEnregistree) { statsEnregistree = true; enregistrerPartie(); }
  if (!etat || etat.fini || enAttente || enLigne?.role === 'invite') return;
  if (!humains.has(etat.etape.joueur)) {
    enAttente = true;
    const g = generation;
    setTimeout(() => {
      enAttente = false;
      if (g !== generation) return;
      if (!etat || etat.fini || humains.has(etat.etape.joueur)) return boucle();
      appliquer(etat, bot(etat));
      boucle();
    }, 450);
  }
}

function photo() { const { donnees: _d, ...r } = etat; return JSON.stringify(r); }

function jouer(a) {
  if (!etat || etat.fini || etat.etape.joueur !== moi || attenteHote) return;
  if (enLigne?.role === 'invite') {
    attenteHote = true;
    selection = null;
    enLigne.conn.send({ t: 'action', a });
    rendre();
    return;
  }
  if (!enLigne) historique.push(photo());
  if (historique.length > 60) historique.shift();
  try { appliquer(etat, a); } catch (e) { console.warn(e.message); historique.pop(); return rendre(); }
  selection = null;
  boucle();
}

function annuler() {
  if (!historique.length || enLigne) return;
  generation++;
  enAttente = false;
  etat = { ...JSON.parse(historique.pop()), donnees };
  statsEnregistree = etat.fini;
  selection = null;
  boucle();
}
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && vue() === 'jeu') { e.preventDefault(); annuler(); } });

document.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.nouvelle || b.id === 'nouvelle') { location.hash = '#accueil'; return; }
  if (b.id === 'annuler') return annuler();
  if (b.dataset.nb) return demarrer(Number(b.dataset.nb));
  if (b.dataset.reprendre) { location.hash = '#jeu'; return; }
  if (b.dataset.simuler) return lancerSimulation();
  if (b.dataset.effacer) { try { localStorage.removeItem('federation-parties'); } catch {} return rendreStats(); }
  if (b.dataset.a) return jouer(JSON.parse(b.dataset.a));
  if (b.dataset.enligne) return actionEnLigne(b.dataset.enligne);
  if (b.dataset.case && etat && !etat.fini && etat.etape.type === 'placement' && etat.etape.joueur === moi && !attenteHote) {
    const id = b.dataset.case;
    if (!actionsLegales(etat).some(a => a.cible === id)) return;
    selection = id === 'presidence' || id === 'intrigue' ? null : id;
    rendre();
    if (selection) $('choix').querySelector('button')?.focus();
  }
});

// ---------- Vues : #accueil, #jeu, #regles, #stats ----------
function vue() {
  const h = location.hash;
  if (h === '#regles' || /^#(z\d+|s\d+|recap)$/.test(h)) return 'regles';
  if (h === '#stats') return 'stats';
  if (h === '#salon' || h === '#enligne') return 'salon';
  if (h === '#jeu' && etat) return 'jeu';
  if (h === '#accueil' || !etat) return 'accueil';
  return 'jeu';
}
let reglesChargees = false;
async function montrerVue() {
  const v = vue();
  document.body.dataset.vue = v;
  for (const a of document.querySelectorAll('.onglet')) a.classList.toggle('on', a.dataset.vue === v);
  if (v === 'accueil') rendreAccueil();
  if (v === 'stats') rendreStats();
  if (v === 'salon') rendreSalon();
  if (v === 'jeu') rendre();
  if (v === 'regles' && !reglesChargees) {
    reglesChargees = true;
    try {
      const html = await fetch('regles.html?v=1797673885').then(r => r.text());
      const c = $('contenuRegles');
      c.innerHTML = html;
      const titres = [...c.querySelectorAll('h2[id]')];
      c.insertAdjacentHTML('afterbegin', `<ul class="sommaire">${titres.map(h => `<li><a href="#${h.id}">${h.textContent}</a></li>`).join('')}</ul>`);
      if (location.hash !== '#regles') document.getElementById(location.hash.slice(1))?.scrollIntoView();
    } catch { $('contenuRegles').textContent = 'Impossible de charger les règles.'; }
  }
  if (v !== 'regles' || location.hash === '#regles') window.scrollTo(0, 0);
}
addEventListener('hashchange', montrerVue);

function rendreAccueil() {
  const enCours = etat && !etat.fini;
  $('acc-choix').innerHTML = (enCours ? `<button class="btn prim" data-reprendre="1">Reprendre la partie en cours (manche ${etat.manche}/${etat.nbManches})</button>` : '')
    + [2, 3, 4].map(n => `<button class="btn ${!enCours && n === 3 ? 'prim' : ''}" data-nb="${n}">Jouer à ${n}<br><small>contre ${pl(n - 1, 'bot', 'bots')}</small></button>`).join('')
    + `<div class="acc-liens"><a class="btn prim2" href="#enligne">Jouer en ligne</a><a class="btn" href="#regles">Règles</a><a class="btn" href="#stats">Statistiques</a></div>`;
}

function demarrer(nb) {
  quitterEnLigne();
  moi = 0; humains = new Set([0]); noms = null;
  etat = nouvellePartie(donnees, { joueurs: nb, graine: Date.now() });
  bot = creerBotExpert();
  selection = null;
  historique = [];
  statsEnregistree = false;
  generation++;
  enAttente = false;
  if (location.hash === '#jeu') montrerVue(); else location.hash = '#jeu';
  boucle();
}

// ---------- Statistiques : vos parties ----------
function lireParties() { try { return JSON.parse(localStorage.getItem('federation-parties')) ?? []; } catch { return []; } }
function enregistrerPartie() {
  const m = etat.scores.find(s => s.joueur === moi);
  const rang = 1 + etat.scores.filter(s => s.total > m.total).length;
  const p = lireParties();
  p.push({ date: new Date().toLocaleDateString('fr-FR'), nb: etat.nbJoueurs, score: m.total, rang, gagne: etat.gagnants.includes(moi), detail: m.detail, enLigne: !!enLigne,
    meilleurBot: Math.max(...etat.scores.filter(s => s.joueur !== moi).map(s => s.total)) });
  try { localStorage.setItem('federation-parties', JSON.stringify(p.slice(-200))); } catch {}
}

const NOMS_SRC = { grandsProjets: 'Grands Projets', marche: 'Marché', lois: 'Lois', intrigues: 'Intrigues', diamants: 'Diamants restants', structures: 'Structures', missions: 'Missions', alterations: 'Altérations', assistant: 'Assistant', autres: 'Autres' };
const pc = (x, t) => t ? `${Math.round(100 * x / t)} %` : '—';
const moy = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
function barres(lignes, max) {
  return `<div class="barres">${lignes.map(([l, v, txt]) => `<div class="bl"><span>${l}</span><div class="bb"><i style="width:${max ? Math.max(1, 100 * v / max) : 0}%"></i></div><b>${txt ?? v}</b></div>`).join('')}</div>`;
}

function rendreStats() {
  const p = lireParties();
  let h = '<h2>Vos parties contre les bots</h2>';
  if (!p.length) h += '<p class="mute">Aucune partie terminée pour l\'instant. Vos statistiques apparaîtront ici (elles restent dans ce navigateur).</p>';
  else {
    const v = p.filter(x => x.gagne).length;
    const src = {};
    for (const x of p) for (const [k, n] of Object.entries(x.detail)) src[k] = (src[k] ?? 0) + n;
    const parNb = [2, 3, 4].map(n => { const q = p.filter(x => x.nb === n); return [n, q]; }).filter(([, q]) => q.length);
    h += `<div class="chiffres">
      <div><b>${p.length}</b><span>parties</span></div>
      <div><b>${pc(v, p.length)}</b><span>de victoires</span></div>
      <div><b>${moy(p.map(x => x.score)).toFixed(0)}</b><span>PV en moyenne</span></div>
      <div><b>${Math.max(...p.map(x => x.score))}</b><span>meilleur score</span></div></div>
      <h3>Par nombre de joueurs</h3>
      <table class="st"><tr><th>Joueurs</th><th>Parties</th><th>Victoires</th><th>Score moyen</th><th>Meilleur bot (moyenne)</th></tr>
      ${parNb.map(([n, q]) => `<tr><td>${n}</td><td>${q.length}</td><td>${pc(q.filter(x => x.gagne).length, q.length)}</td><td>${moy(q.map(x => x.score)).toFixed(1)}</td><td>${moy(q.map(x => x.meilleurBot)).toFixed(1)}</td></tr>`).join('')}</table>
      <h3>D'où viennent vos PV (moyenne par partie)</h3>
      ${barres(Object.entries(src).sort((a, b) => b[1] - a[1]).map(([k, n]) => [NOMS_SRC[k] ?? k, n / p.length, (n / p.length).toFixed(1)]), Math.max(...Object.values(src)) / p.length)}
      <h3>Dernières parties</h3>
      <table class="st"><tr><th>Date</th><th>Joueurs</th><th>Score</th><th>Place</th></tr>
      ${p.slice(-10).reverse().map(x => `<tr><td>${x.date}</td><td>${x.nb}</td><td>${x.score}</td><td>${x.gagne ? 'Victoire' : x.rang + 'e'}</td></tr>`).join('')}</table>
      <button class="btn" data-effacer="1">Effacer mes statistiques</button>`;
  }
  h += `<h2>Simuler des parties entre bots</h2>
    <p class="mute">Des bots jouent entre eux pour mesurer l'équilibre du jeu avec les valeurs actuelles des cartes et des propositions. Les simulations utilisent une version rapide des bots (environ 1 seconde par partie).</p>
    <div class="simForm">
      <label>Joueurs <select id="simNb"><option>2</option><option selected>3</option><option>4</option></select></label>
      <label>Parties <select id="simParties"><option>20</option><option selected>50</option><option>100</option><option>300</option></select></label>
      <button class="btn prim" data-simuler="1" id="simGo">Lancer la simulation</button>
    </div>
    <div id="simProgres"></div><div id="simResultats">${derniereSim ? resultatsSim(derniereSim) : ''}</div>`;
  $('contenuStats').innerHTML = h;
}

// ---------- Statistiques : simulation ----------
let worker = null, derniereSim = null;
function lancerSimulation() {
  const nb = Number($('simNb').value), parties = Number($('simParties').value);
  worker?.terminate();
  worker = new Worker(new URL('./sim-worker.js?v=1797673885', import.meta.url), { type: 'module' });
  $('simGo').disabled = true;
  $('simProgres').innerHTML = `<div class="prog"><i style="width:0%"></i></div><p class="mute" id="simTxt">Démarrage…</p>`;
  worker.onmessage = ({ data }) => {
    const st = data.st;
    if (data.type === 'progres') {
      const i = document.querySelector('#simProgres .prog i'); if (i) i.style.width = `${100 * data.fait / parties}%`;
      const t = $('simTxt'); if (t) t.textContent = `${data.fait} / ${parties} parties`;
      if (data.fait % 5 === 0 || data.fait === parties) $('simResultats').innerHTML = resultatsSim(st);
    } else {
      derniereSim = st;
      $('simResultats').innerHTML = resultatsSim(st);
      $('simGo').disabled = false;
      worker.terminate(); worker = null;
    }
  };
  worker.onerror = e => { $('simProgres').innerHTML = `<p class="mute">Erreur de simulation : ${e.message ?? 'inconnue'}</p>`; $('simGo').disabled = false; };
  worker.postMessage({ nb, parties, graine: Date.now() % 100000 });
}

function resultatsSim(st) {
  const n = st.scores.length, P = st.parties;
  if (!P) return '';
  const src = Object.entries(st.sources).sort((a, b) => b[1] - a[1]);
  const faces = st.faces.mission + st.faces.vote;
  const cartes = Object.entries(st.cotes).sort((a, b) => a[0].localeCompare(b[0], 'fr', { numeric: true }));
  const L = donnees.provisoire.lois;
  return `<h3>${P} parties à ${st.nb} joueurs</h3>
    <div class="chiffres">
      <div><b>${moy(st.scores).toFixed(0)}</b><span>PV en moyenne (${Math.min(...st.scores)} à ${Math.max(...st.scores)})</span></div>
      <div><b>${moy(st.ecarts).toFixed(1)}</b><span>PV d'écart entre 1er et 2e</span></div>
      <div><b>${(st.missions / n).toFixed(1)}</b><span>Missions retournées par joueur</span></div>
      <div><b>${pc(st.faces.vote, faces)}</b><span>d'Ambassadeurs face Vote</span></div></div>
    <h3>Victoires selon la place autour de la table</h3>
    ${barres(st.victoires.map((v, i) => [`${i + 1}${i ? 'e' : 'er'} joueur`, v, pc(v, P)]), Math.max(...st.victoires))}
    <h3>Origine des PV (moyenne par joueur)</h3>
    ${barres(src.map(([k, v]) => [NOMS_SRC[k] ?? k, v / n, (v / n).toFixed(1)]), src.length ? src[0][1] / n : 0)}
    <h3>Comportements</h3>
    <table class="st">
      <tr><td>Présidence prise par partie</td><td>${(st.hors.presidence / P).toFixed(1)}</td></tr>
      <tr><td>Intrigues prises par partie</td><td>${(st.hors.intrigue / P).toFixed(1)}</td></tr>
      <tr><td>Joueurs qui recrutent un Assistant IA</td><td>${pc(st.assistants, n)}</td></tr>
      <tr><td>Jetons Altération posés sur un Ambassadeur (par joueur)</td><td>${(st.alterationsPosees / n).toFixed(1)}</td></tr>
      <tr><td>Cartes dans le tableau en fin de partie (par joueur)</td><td>${(st.cartesJoueur / n).toFixed(1)}</td></tr>
      ${Object.entries(st.bonus).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${{ missionFace: 'Missions par la face Mission', missionA: 'Missions A achetées (Diamants)', missionB: 'Missions B achetées (Diamants)', missionC: 'Missions C achetées (Diamants)', joker: 'Jokers achetés (4 Diamants)', conversion: 'Conversions achetées', lobbying: 'Lobbying' }[k] ?? k} (par joueur)</td><td>${(v / n).toFixed(2)}</td></tr>`).join('')}
    </table>
    <h3>Lois adoptées</h3>
    ${barres(Object.entries(st.lois).sort((a, b) => b[1] - a[1]).map(([id, v]) => [L.find(l => l.id === id)?.texte ?? id, v, `${v}`]), Math.max(1, ...Object.values(st.lois)))}
    <h3>Les cartes</h3>
    <p class="mute">Combien de fois chaque carte est prise, quelle moitié est choisie, et quelle part des cartes jouées l'a été par le gagnant de la partie.</p>
    <div class="scroll"><table class="st cartesSt"><tr><th>Carte</th><th>Prise</th><th>Haut</th><th>Bas</th><th>Défausse</th><th>Par le gagnant</th></tr>
    ${cartes.map(([id, c]) => { const t = c.haut + c.bas + c.defausse; const g = st.cartesGagnants[id] ?? 0; return `<tr><td>${id}</td><td>${t}</td><td>${pc(c.haut, t)}</td><td>${pc(c.bas, t)}</td><td>${pc(c.defausse, t)}</td><td>${pc(g, c.haut + c.bas)}</td></tr>`; }).join('')}
    </table></div>`;
}

// ---------- En ligne (WebRTC via PeerJS, l'hôte fait tourner la partie) ----------
const PREFIXE = 'federation-cdj-';
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function monNom() { try { return localStorage.getItem('federation-nom') || ''; } catch { return ''; } }
function codeUrl() { return (new URLSearchParams(location.search).get('salle') || '').toUpperCase().slice(0, 6); }
function lireNom() {
  const n = ($('monNom')?.value || '').trim().slice(0, 16) || 'Joueur';
  try { localStorage.setItem('federation-nom', n); } catch {}
  return n;
}
function msgLigne(t) { const m = $('msgLigne') || $('msgSalon'); if (m) m.textContent = t; }

let peerjs = null;
function chargerPeerJS() {
  if (window.Peer) return Promise.resolve();
  return peerjs ??= new Promise((ok, ko) => {
    const sc = document.createElement('script');
    sc.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
    sc.onload = ok; sc.onerror = () => { peerjs = null; ko(new Error('PeerJS indisponible')); };
    document.head.append(sc);
  });
}

async function actionEnLigne(quoi) {
  if (quoi === 'creer') return creerSalle();
  if (quoi === 'rejoindre') return rejoindre(($('codeSalle')?.value || '').trim().toUpperCase());
  if (quoi === 'lancer') return lancerEnLigne();
  if (quoi === 'copier') { try { await navigator.clipboard.writeText(lienSalle()); msgLigne('Lien copié.'); } catch { msgLigne('Copiez le lien à la main.'); } return; }
  if (quoi === 'quitter') { quitterEnLigne(); location.hash = '#accueil'; }
}
function lienSalle() { return `${location.origin}${location.pathname}?salle=${enLigne.code}`; }

function quitterEnLigne() {
  if (!enLigne) return;
  try { enLigne.conns?.forEach(c => c.close()); enLigne.conn?.close(); enLigne.peer?.destroy(); } catch {}
  enLigne = null; attenteHote = false;
}

async function creerSalle() {
  const nom = lireNom();
  msgLigne('Création de la partie…');
  try { await chargerPeerJS(); } catch { return msgLigne('Impossible de lancer le jeu en ligne ici. Ouvrez la version publique : https://stfrantic82.github.io/Federation/#enligne'); }
  quitterEnLigne();
  const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  const peer = new window.Peer(PREFIXE + code);
  enLigne = { role: 'hote', code, peer, conns: [], places: 4, joueurs: [{ nom, place: 0 }], lancee: false };
  peer.on('open', () => { location.hash = '#salon'; rendreSalon(); });
  peer.on('error', e => msgLigne(`Erreur réseau : ${e.type || e.message}`));
  peer.on('connection', conn => {
    conn.on('data', d => recuHote(conn, d));
    conn.on('close', () => departInvite(conn));
  });
}

function recuHote(conn, d) {
  if (!enLigne || enLigne.role !== 'hote') return;
  if (d.t === 'bonjour') {
    if (enLigne.lancee) return conn.send({ t: 'refus', raison: 'La partie a déjà commencé.' });
    if (enLigne.joueurs.length >= enLigne.places) return conn.send({ t: 'refus', raison: 'La partie est complète.' });
    const libres = [...Array(enLigne.places).keys()].filter(p => !enLigne.joueurs.some(j => j.place === p));
    conn.place = libres[0];
    enLigne.conns.push(conn);
    enLigne.joueurs.push({ nom: String(d.nom || 'Joueur').slice(0, 16), place: conn.place });
    envoyerSalon();
  } else if (d.t === 'action' && etat && !etat.fini && etat.etape.joueur === conn.place) {
    try { appliquer(etat, d.a); } catch { /* action refusée : on renvoie l'état */ }
    boucle();
  }
}

function departInvite(conn) {
  if (!enLigne) return;
  enLigne.conns = enLigne.conns.filter(c => c !== conn);
  const j = enLigne.joueurs.find(x => x.place === conn.place);
  enLigne.joueurs = enLigne.joueurs.filter(x => x.place !== conn.place);
  if (enLigne.lancee && etat) {
    humains.delete(conn.place);
    if (noms) noms[conn.place] = `${j?.nom ?? 'Joueur'} (bot)`;
    etat.journal.push(`[M${etat.manche}] ${j?.nom ?? 'Un joueur'} s'est déconnecté : un bot prend sa place.`);
    boucle();
  } else envoyerSalon();
}

function envoyerSalon() {
  const info = { t: 'salon', joueurs: enLigne.joueurs, places: enLigne.places };
  for (const c of enLigne.conns) c.send({ ...info, place: c.place });
  if (vue() === 'salon') rendreSalon();
}

function lancerEnLigne() {
  if (!enLigne || enLigne.role !== 'hote' || enLigne.lancee) return;
  enLigne.places = Number($('nbPlaces')?.value || enLigne.places);
  // Les joueurs connectés gardent leur place si elle existe ; sinon partie à leur nombre minimum
  const nb = Math.max(enLigne.places, ...enLigne.joueurs.map(j => j.place + 1), 2);
  enLigne.lancee = true;
  moi = 0;
  humains = new Set(enLigne.joueurs.map(j => j.place));
  noms = Array.from({ length: nb }, (_, i) => enLigne.joueurs.find(j => j.place === i)?.nom ?? `Bot ${i + 1}`);
  etat = nouvellePartie(donnees, { joueurs: nb, graine: Date.now() });
  bot = creerBotExpert();
  historique = []; statsEnregistree = false; generation++; enAttente = false; selection = null;
  location.hash = '#jeu';
  boucle();
}

function diffuser() {
  if (!etat) return;
  const { donnees: _d, ...reste } = etat;
  const msg = { t: 'etat', etat: reste, noms, humains: [...humains] };
  for (const c of enLigne.conns) if (c.open) c.send({ ...msg, place: c.place });
}

async function rejoindre(code) {
  if (!/^[A-Z0-9]{6}$/.test(code)) return msgLigne('Entrez le code à 6 caractères donné par l\'hôte.');
  const nom = lireNom();
  msgLigne('Connexion…');
  try { await chargerPeerJS(); } catch { return msgLigne('Impossible de lancer le jeu en ligne ici. Ouvrez la version publique : https://stfrantic82.github.io/Federation/#enligne'); }
  quitterEnLigne();
  const peer = new window.Peer();
  enLigne = { role: 'invite', code, peer, conn: null, joueurs: [], places: 0 };
  peer.on('error', e => msgLigne(e.type === 'peer-unavailable' ? 'Partie introuvable : vérifiez le code, ou l\'hôte a fermé la page.' : `Erreur réseau : ${e.type || e.message}`));
  peer.on('open', () => {
    const conn = peer.connect(PREFIXE + code, { reliable: true });
    enLigne.conn = conn;
    conn.on('open', () => conn.send({ t: 'bonjour', nom }));
    conn.on('data', recuInvite);
    conn.on('close', () => {
      if (!enLigne) return;
      msgLigne('Connexion perdue avec l\'hôte.');
      if (etat && !etat.fini) etat.journal.push(`[M${etat.manche}] Connexion perdue avec l'hôte.`);
      enLigne = null; attenteHote = false; rendre();
    });
  });
}

function recuInvite(d) {
  if (!enLigne) return;
  if (d.t === 'refus') { msgLigne(d.raison); quitterEnLigne(); return; }
  if (d.t === 'salon') {
    enLigne.joueurs = d.joueurs; enLigne.places = d.places; moi = d.place;
    if (location.hash !== '#salon') location.hash = '#salon'; else rendreSalon();
  }
  if (d.t === 'etat') {
    etat = { ...d.etat, donnees };
    noms = d.noms; humains = new Set(d.humains); moi = d.place;
    attenteHote = false; selection = selection && etat.etape?.type === 'placement' ? selection : null;
    statsEnregistree = statsEnregistree && etat.fini;
    if (vue() !== 'jeu') location.hash = '#jeu';
    if (etat.fini && !statsEnregistree) { statsEnregistree = true; enregistrerPartie(); }
    rendre();
  }
}

function rendreSalon() {
  if (!enLigne) {
    $('contenuSalon').innerHTML = `<p>Jouez avec vos amis, chacun sur son appareil. Une personne crée la partie et donne le code aux autres ; les places libres sont prises par des bots.</p>
      <label class="champ">Votre nom <input id="monNom" maxlength="16" value="${esc(monNom())}" autocomplete="nickname"></label>
      <div class="acc-ligne-boutons" style="margin-top:12px"><button class="btn prim" data-enligne="creer">Créer une partie</button></div>
      <h3 style="margin-top:22px">Rejoindre une partie</h3>
      <div class="acc-ligne-boutons"><label class="champ" style="flex:1">Code reçu <input id="codeSalle" maxlength="6" placeholder="ex. K7Q2MX" value="${esc(codeUrl())}" autocapitalize="characters"></label>
      <button class="btn" data-enligne="rejoindre">Rejoindre</button></div>
      <p class="mute" id="msgLigne"></p>`;
    return;
  }
  const hote = enLigne.role === 'hote';
  const places = hote ? enLigne.places : enLigne.places;
  const lignes = Array.from({ length: places }, (_, i) => {
    const j = enLigne.joueurs.find(x => x.place === i);
    return `<li style="--c:${COUL_JOUEUR[i]}"><img src="img/ui/amb-${AMB_JOUEUR[i]}-1.png" alt=""><b>${j ? esc(j.nom) : 'Place libre'}</b><span>${j ? (i === 0 ? 'hôte' : 'connecté') : 'un bot jouera ici'}</span></li>`;
  }).join('');
  $('contenuSalon').innerHTML = `
    ${hote ? `<p>Donnez ce code aux autres joueurs, ou envoyez-leur le lien :</p>
      <div class="code">${enLigne.code}</div>
      <div class="lienSalle"><input readonly value="${esc(lienSalle())}" onclick="this.select()"><button class="btn" data-enligne="copier">Copier le lien</button></div>
      <label class="champ">Nombre de places <select id="nbPlaces">${[2, 3, 4].map(n => `<option ${n === enLigne.places ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`
      : `<p>Connecté à la partie <b>${esc(enLigne.code)}</b>. L'hôte lancera la partie quand tout le monde sera là.</p>`}
    <ul class="places">${lignes}</ul>
    <div class="acc-ligne-boutons">${hote ? '<button class="btn prim" data-enligne="lancer">Lancer la partie</button>' : ''}<button class="btn" data-enligne="quitter">Quitter</button></div>
    <p class="mute" id="msgSalon">La partie se joue directement entre vos navigateurs : l'hôte doit garder sa page ouverte jusqu'à la fin.</p>`;
  $('nbPlaces')?.addEventListener('change', e => { enLigne.places = Math.max(Number(e.target.value), ...enLigne.joueurs.map(j => j.place + 1)); e.target.value = enLigne.places; envoyerSalon(); });
}

// Garde la partie lors d'une mise à jour de la page
function sauver() {
  if (!etat || enLigne) return;
  try { sessionStorage.setItem('federation', JSON.stringify(snapshot())); } catch {}
}
function snapshot() {
  if (!etat) return {};
  const { donnees: _d, ...reste } = etat;
  return { etat: reste, historique: historique.slice(-10) };
}
function restaurer(d) {
  if (!d?.etat) return false;
  etat = { ...d.etat, donnees };
  historique = d.historique ?? [];
  statsEnregistree = etat.fini;
  bot = creerBotExpert();
  return true;
}

async function start(hot) {
  const [cartes, provisoire] = await Promise.all(['data/cartes.json?v=1797673885', 'data/provisoire.json?v=1797673885'].map(u => fetch(u).then(r => r.json())));
  donnees = { cartes, provisoire };
  let d = hot;
  if (!d?.etat) { try { d = JSON.parse(sessionStorage.getItem('federation')); } catch { d = null; } }
  restaurer(d);
  if (codeUrl()) location.hash = '#enligne';
  montrerVue();
  if (etat) boucle();
}
window.claude?.hot?.snapshot?.(() => snapshot());
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
