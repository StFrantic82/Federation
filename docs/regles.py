"""Génère docs/Federation_regles_propositions.pdf : règle de travail complétée par des propositions."""
import os
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table,
                                TableStyle, Image, PageBreak, KeepTogether, ListFlowable, ListItem)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

ICI = os.path.dirname(os.path.abspath(__file__))
F = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('DV', F + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('DVB', F + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('DVI', F + 'DejaVuSans-Oblique.ttf'))
pdfmetrics.registerFontFamily('DV', normal='DV', bold='DVB', italic='DVI', boldItalic='DVB')

ENCRE = colors.HexColor('#1F2430')
GRIS = colors.HexColor('#6B7080')
VIOLET = colors.HexColor('#5B3E8C')
PROP_FOND, PROP_BORD = colors.HexColor('#E8F0FB'), colors.HexColor('#2F64B5')
OK_FOND, OK_BORD = colors.HexColor('#E5F4E8'), colors.HexColor('#2E8B4A')
LIGNE = colors.HexColor('#DADCE3')

st = {
    'titre': ParagraphStyle('titre', fontName='DVB', fontSize=24, leading=29, textColor=VIOLET, spaceAfter=4),
    'sous': ParagraphStyle('sous', fontName='DV', fontSize=11.5, leading=15, textColor=GRIS, spaceAfter=14),
    'h1': ParagraphStyle('h1', fontName='DVB', fontSize=15, leading=19, textColor=VIOLET, spaceBefore=14, spaceAfter=6, keepWithNext=1),
    'h2': ParagraphStyle('h2', fontName='DVB', fontSize=11.5, leading=15, textColor=ENCRE, spaceBefore=9, spaceAfter=3, keepWithNext=1),
    'p': ParagraphStyle('p', fontName='DV', fontSize=10.5, leading=14.5, textColor=ENCRE, spaceAfter=5),
    'li': ParagraphStyle('li', fontName='DV', fontSize=10.5, leading=14, textColor=ENCRE),
    'box': ParagraphStyle('box', fontName='DV', fontSize=10, leading=13.5, textColor=ENCRE),
    'tag': ParagraphStyle('tag', fontName='DVB', fontSize=8.5, leading=11),
    'cell': ParagraphStyle('cell', fontName='DV', fontSize=8.8, leading=11.5, textColor=ENCRE),
    'cellb': ParagraphStyle('cellb', fontName='DVB', fontSize=8.8, leading=11.5, textColor=ENCRE),
    'leg': ParagraphStyle('leg', fontName='DVI', fontSize=8.5, leading=11, textColor=GRIS, alignment=TA_CENTER),
}

zones = []        # (num, origine, section, sujet, proposition courte)
H = []            # version HTML pour l'onglet Règles de l'app


def hx(t):
    # balisage ReportLab -> HTML
    import re
    t = re.sub(r'<font color="([^"]+)">', r'<span style="color:\1">', t)
    return t.replace('</font>', '</span>')
section = ['']


def H1(t):
    section[0] = t
    H.append(f'<h2 id="s{t.split(".")[0]}">{hx(t)}</h2>')
    return Paragraph(t, st['h1'])


def H2(t):
    H.append(f'<h3>{hx(t)}</h3>')
    return Paragraph(t, st['h2'])


def P(t):
    H.append(f'<p>{hx(t)}</p>')
    return Paragraph(t, st['p'])


def L(*items):
    H.append('<ul>' + ''.join(f'<li>{hx(i)}</li>' for i in items) + '</ul>')
    return ListFlowable([ListItem(Paragraph(i, st['li']), leftIndent=12, value='•') for i in items],
                        bulletType='bullet', start='•', leftIndent=12, bulletFontName='DV', spaceAfter=5)


def _boite(etiquette, couleur, fond, bord, paragraphes):
    contenu = [Paragraph(f'<font color="{couleur}">{etiquette}</font>', st['tag'])] + [Paragraph(x, st['box']) for x in paragraphes]
    t = Table([[contenu]], colWidths=[17 * cm])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), fond), ('LINEBEFORE', (0, 0), (0, -1), 3, bord),
        ('LEFTPADDING', (0, 0), (-1, -1), 9), ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
    ]))
    return KeepTogether([Spacer(1, 3), t, Spacer(1, 6)])


def PROP(origine, sujet, proposition, pourquoi=None, court=None):
    """origine : 'Flou' ou 'Hypothèse'. court : texte du tableau récapitulatif."""
    n = len(zones) + 1
    zones.append((n, origine, section[0], sujet, court or proposition))
    paras = [f'<b>Proposition :</b> {proposition}']
    if pourquoi:
        paras.append(f'<font color="#5A6478"><i>Pourquoi : {pourquoi}</i></font>')
    H.append(f'<div class="boite prop" id="z{n}"><div class="tag">PROPOSITION Z{n} · {sujet} · <span class="et">était : {origine.lower()}</span></div>'
             + ''.join(f'<p>{hx(x)}</p>' for x in paras) + '</div>')
    return _boite(f'PROPOSITION Z{n} · {sujet} · <font color="#8A93A6">était : {origine.lower()}</font>',
                  '#2F64B5', PROP_FOND, PROP_BORD, paras)


def OK(texte):
    H.append(f'<div class="boite ok"><div class="tag">CONFIRMÉ PAR L\'AUTEUR</div><p>{hx(texte)}</p></div>')
    return _boite('CONFIRMÉ PAR L\'AUTEUR', '#2E8B4A', OK_FOND, OK_BORD, [texte])


def tableau(entetes, lignes, largeurs):
    H.append('<div class="scroll"><table><tr>' + ''.join(f'<th>{e}</th>' for e in entetes) + '</tr>'
             + ''.join('<tr>' + ''.join(f'<td>{hx(str(c))}</td>' for c in l) + '</tr>' for l in lignes) + '</table></div>')
    data = [[Paragraph(f'<b>{e}</b>', st['cellb']) for e in entetes]]
    data += [[Paragraph(str(c), st['cell']) for c in l] for l in lignes]
    t = Table(data, colWidths=[w * cm for w in largeurs], repeatRows=1)
    t.setStyle(TableStyle([('LINEBELOW', (0, 0), (-1, 0), 0.8, ENCRE), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                           ('LINEBELOW', (0, 1), (-1, -1), 0.3, LIGNE),
                           ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3)]))
    return KeepTogether([Spacer(1, 3), t, Spacer(1, 8)])


def cartes(liste, largeur=3.6 * cm):
    H.append('<div class="cartes">' + ''.join(f'<figure><img src="img/regles/{f}.png" alt="{leg}" loading="lazy"><figcaption>{leg}</figcaption></figure>' for f, leg in liste) + '</div>')
    cells = [Image(os.path.join(ICI, 'img', f'{f}.png'), width=largeur, height=largeur * 1.545) for f, _ in liste]
    legs = [Paragraph(leg, st['leg']) for _, leg in liste]
    t = Table([cells, legs], colWidths=[largeur + 0.5 * cm] * len(liste))
    t.setStyle(TableStyle([('ALIGN', (0, 0), (-1, -1), 'CENTER'), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                           ('TOPPADDING', (0, 0), (-1, -1), 2), ('BOTTOMPADDING', (0, 0), (-1, -1), 2)]))
    return KeepTogether([Spacer(1, 4), t, Spacer(1, 8)])


# ================================================================== CORPS
corps = []
a = corps.append

a(H1('1. But du jeu'))
a(P('Chaque joueur dirige une délégation qui cherche à entrer dans la Fédération. En plaçant ses Ambassadeurs au Sénat, '
    'il récupère des cartes qui forment son tableau, en colonnes de couleur. Le joueur qui a le plus de points de victoire (PV) '
    'en fin de partie gagne.'))
a(PROP('Hypothèse', 'Durée', '<b>4 manches</b>, une par carte Présidence du Sénat. En simulation, une partie à 3 joueurs fait environ 74 PV.',
       court='4 manches (une par carte Présidence).'))

a(H1('2. Matériel'))
a(L('1 plateau central (le Sénat) et 4 plateaux personnels',
    '5 decks de 12 cartes colorées (Érudit, Mine, Marché, Structure, Altération) et 1 deck de 12 cartes Sénat',
    '20 cartes joker, 4 cartes Présidence du Sénat, 6 cartes Assistant IA, 6 cartes Intrigue, 10 tuiles Lois',
    '3 pions Ambassadeur par joueur (1, 1 et 2 voix), 1 marqueur Présidente du Sénat',
    '24 jetons Altération (8 de niveau 1, puis 4 de chaque niveau de 2 à 5)',
    'Jetons Mission A, B et C, jetons Diamant, jetons Ressource (rose, vert, bleu), jetons Énergie'))
a(PROP('Flou', 'Quantités', 'Les Diamants, les ressources et l\'Énergie sont <b>illimités</b>. Si un stock manque, on note la quantité. '
       'On utilise <b>6 Assistants IA</b> (voir section 6).', 'les simulations ne montrent pas de besoin de limiter ces stocks.',
       court='Diamants, ressources, Énergie illimités ; 6 Assistants IA.'))
a(PROP('Flou', 'Plateaux', '<b>Plateau central</b> : le Sénat (3 rangées × 4 colonnes), les cases Présidence et Intrigue, '
       'deux emplacements de Loi (un par aile) et les 6 Grands Projets avec leurs PV. <b>Plateau personnel</b> : les 6 colonnes '
       'de couleur, et 3 rangées de 3 emplacements de Mission (A, B, C) avec leurs seuils de 3, 4 et 5 couleurs.',
       court='Central : Sénat, Présidence, Intrigue, 2 Lois, 6 Grands Projets. Perso : 6 colonnes + 3×3 emplacements de Mission.'))

a(H1('3. Les cartes'))
a(H2('Une carte, deux moitiés'))
a(P('Les cartes Mine, Marché, Structure et Altération ont deux moitiés : le haut sur fond blanc, le bas sur fond gris et tête-bêche. '
    'À la pose, on choisit la moitié qui s\'applique. Les cartes Érudit et Sénat n\'ont qu\'un effet.'))
a(OK('On choisit le haut ou le bas à la pose, et seules les bannières de la moitié visible comptent.'))
a(H2('Les bannières : l\'influence par couleur'))
a(P('Chaque deck a sa couleur : <b>Érudit rose</b>, <b>Mine orange</b>, <b>Marché jaune</b>, <b>Structure vert</b>, '
    '<b>Altération bleu</b>, <b>Sénat gris</b>. La carte va dans la colonne de sa couleur, sous le plateau personnel.'))
a(cartes([('mine', 'Mine'), ('marche', 'Marché'), ('structure', 'Structure'), ('alteration', 'Altération')]))
a(OK('Le joker se glisse dans la colonne de son choix et vaut 1 bannière de cette couleur.'))
a(H2('Les symboles'))
a(PROP('Flou', 'Spirales = Énergie', 'Les spirales sont de l\'<b>Énergie</b>, le carburant des vaisseaux : 1 spirale = 1 Énergie, '
       'quelle que soit sa couleur (3 orange, 2 jaunes ou 1 blanche). L\'Énergie sert à payer les Missions (section 8).',
       'le dos des jetons Mission montre un vaisseau, et dans le jeu de base il faut un vaisseau pour faire une Mission. '
       'Avec cette lecture, les Érudits à spirales sont pris aussi souvent que les autres en simulation.',
       court='1 spirale = 1 Énergie, qui paie les Missions.'))
a(PROP('Hypothèse', 'Cube gris', 'Le cube gris est un <b>jeton Altération</b> du niveau de base : le nombre de cartes de ta colonne bleue '
       '(au moins 1, au plus 5).', 'même silhouette que sur les cartes Altération ; un niveau 1 fixe ne servirait presque jamais.',
       court='Jeton Altération de niveau = nb de cartes bleues (1 à 5).'))
a(PROP('Hypothèse', 'Module vert', 'Le module vert est la <b>carte Structure du dessus de la pioche</b>, posée gratuitement côté Revenu. '
       'Elle compte comme un Revenu (réduction des suivants) et son revenu se touche tout de suite.',
       court='Structure du dessus de la pioche, côté Revenu, gratuite.'))
a(PROP('Hypothèse', 'Flèches arc-en-ciel', 'Les flèches autour d\'un cristal arc-en-ciel permettent de <b>transformer 1 ressource en une autre</b>.',
       court='Transformer 1 ressource en une autre.'))

a(H1('4. Mise en place'))
a(L('Mélanger chaque deck. Placer une carte face visible sur chaque case du Sénat (voir le plan ci-dessous).',
    'Révéler 2 Lois, une par aile. Révéler autant d\'Assistants IA que de joueurs + 1.',
    'Chaque joueur reçoit 1 rose, 1 vert et 1 bleu, plus des Diamants selon sa place.',
    'Choisir les cartes de départ.'))
a(PROP('Hypothèse', 'Plan du Sénat', 'Aile gauche et aile droite de 6 cases, une par deck, sur 3 rangées (les « étages »).',
       court='Ailes G et D de 6 cases (une par deck), 3 rangées.'))
a(tableau(['Rangée', 'Aile gauche', '', 'Aile droite', ''],
          [['1', 'Érudit', 'Mine', 'Sénat', 'Altération'],
           ['2', 'Marché', 'Structure', 'Structure', 'Marché'],
           ['3', 'Altération', 'Sénat', 'Mine', 'Érudit']], [2, 3.75, 3.75, 3.75, 3.75]))
a(PROP('Flou', 'Ressources de départ', 'Chacun commence avec <b>1 rose, 1 vert, 1 bleu</b>. Diamants selon la place dans le tour : '
       '<b>0 / 1 / 1 / 2</b> pour le 1er / 2e / 3e / 4e joueur.', 'compenser l\'avantage de jouer en premier, comme le bonus de départ du jeu de base.',
       court='1 rose, 1 vert, 1 bleu ; Diamants 0/1/1/2 selon la place.'))
a(PROP('Flou', 'Cartes de départ', 'On révèle <b>2 × joueurs + 1</b> cartes des 5 decks colorés. Chacun en choisit une en ordre inverse du tour, '
       'puis une deuxième dans l\'ordre du tour (serpentin). Elles se posent côté haut, sans coût ni effet immédiat '
       '(une Structure côté Revenu rapporte ensuite son revenu en fin de manche). Les cartes restantes sont défaussées.',
       'le jeu de base fait choisir un bonus de départ en ordre inverse ; le serpentin évite qu\'un joueur choisisse deux fois en premier.',
       court='Rangée de 2×joueurs+1 cartes, choix en serpentin, posées côté haut sans effet.'))

a(H1('5. Tour de jeu'))
a(P('Les joueurs jouent à tour de rôle, en sens horaire, jusqu\'à ce que tous leurs Ambassadeurs soient posés (3 tours chacun).'))
a(H2('1) Poser un Ambassadeur et prendre la carte'))
a(P('Je pose un Ambassadeur sur une case libre du Sénat, face <b>Mission</b> ou face <b>Vote</b>, et je prends sa carte. '
    'Je choisis sa moitié, je paie son coût, je résous son effet et je la place dans sa colonne. '
    'Je peux aussi aller sur une case hors Sénat (section 7). Je peux défausser la carte si je ne peux ou ne veux pas la jouer.'))
a(OK('3 Ambassadeurs par joueur, de 1, 1 et 2 voix sur la face Vote.'))
a(PROP('Hypothèse', 'Face Vote', 'La face Vote n\'a pas d\'effet immédiat. Ses voix comptent en fin de manche pour la majorité de la rangée '
       'et pour le vote de la Loi de son aile (section 9).', 'c\'est le fonctionnement du jeu de base.',
       court='Pas d\'effet immédiat ; voix pour les rangées et les Lois.'))
a(PROP('Hypothèse', 'Face Mission', 'Après avoir joué ma carte, je peux effectuer <b>une</b> Mission, en payant son Énergie.',
       court='Permet 1 Mission ce tour (en payant l\'Énergie).'))
a(H2('2) Payer'))
a(PROP('Hypothèse', 'Choix des couleurs', 'Quand un coût laisse le choix, le joueur choisit librement ses couleurs. '
       '(L\'app paie pour l\'instant dans les ressources les plus abondantes.)', court='Choix libre.'))
a(H2('3) Action bonus avec des Diamants'))
a(P('Une fois par tour, je peux dépenser des Diamants pour <b>une</b> action bonus :'))
a(tableau(['Coût', 'Action'],
          [['1 Diamant', 'Transformer une de mes ressources'],
           ['1 / 2 / 3 Diamants', 'Effectuer une Mission A / B / C en plus (en payant aussi son Énergie)'],
           ['2 Diamants', '<b>Lobbying</b> : +1 voix sur un de mes Ambassadeurs face Vote déjà posé'],
           ['4 Diamants', 'Gagner 1 carte joker']], [4, 13]))
a(PROP('Flou', 'Action à 3 Diamants', 'La ligne vide devient le <b>Lobbying</b> : +1 voix sur un de ses Ambassadeurs face Vote, pour la manche. '
       'Proposé à 2 Diamants, car à 3 les bots ne le choisissaient jamais.', 'le jeu de base permet d\'augmenter ses voix avec le dé Assistant.',
       court='Lobbying : +1 voix sur un Ambassadeur face Vote, pour 2 Diamants.'))
a(PROP('Hypothèse', 'Coût d\'une Mission', '1, 2 ou 3 Diamants pour une Mission A, B ou C supplémentaire, en plus de son coût en Énergie.',
       court='1/2/3 Diamants selon A/B/C, plus l\'Énergie.'))

a(H1('6. Les decks'))
a(H2('Mine (orange)'))
a(P('<b>Haut</b> : 1 bannière ; je gagne la ressource indiquée plus celle de chacune de mes Mines déjà posées côté haut. '
    '<b>Bas</b> : 0 à 3 bannières et un gain immédiat de ressources.'))
a(OK('La production du haut est cumulative.'))
a(H2('Marché (jaune)'))
a(P('<b>Haut</b> : 1 bannière et une transaction « 1 Diamant → 1 ressource ». <b>Bas</b> : 0 à 3 bannières et une transaction '
    '« Diamants → PV », ou un gain. La transaction peut se faire autant de fois que j\'ai de cartes jaunes ; un gain est multiplié pareil.'))
a(PROP('Hypothèse', 'Multiplicateur', 'La carte qu\'on vient de poser compte.', court='La carte posée compte.'))
a(PROP('Flou', '« 1 Diamant → 1 Diamant »', 'Ces deux cartes deviennent « 1 Diamant → <b>1 ressource au choix</b> ».',
       'échanger un Diamant contre un Diamant ne fait rien ; les autres cartes du haut donnent une ressource.',
       court='1 Diamant → 1 ressource au choix.'))
a(PROP('Hypothèse', 'Chiffres des étoiles', 'Lus carte retournée : 3, 9, 3, 2, 9, 6, 6, 6, 2, 13, 4 PV.', court='Lecture carte retournée conservée.'))
a(H2('Structure (vert)'))
a(P('<b>Haut, Revenu</b> : coût 1 rose + 1 vert + 1 bleu (−1 par Revenu déjà posé), revenu touché à la pose puis à chaque fin de manche. '
    '<b>Bas, Scoring</b> : X PV par bannière d\'une couleur en fin de partie.'))
a(OK('Le revenu se touche à la pose et à chaque fin de manche.'))
a(PROP('Hypothèse', 'Coût du Scoring', '1 ressource de n\'importe quelle couleur, +1 par Scoring déjà posé.', court='1 ressource quelconque, +1 par Scoring déjà posé.'))
a(PROP('Flou', 'Fenêtre vide', 'On garde la carte telle qu\'imprimée : pas de revenu, mais elle compte comme un Revenu pour réduire le coût des suivantes.',
       'ne pas inventer un symbole absent de la carte.', court='Pas de revenu ; compte pour la réduction.'))
a(H2('Érudit (rose)'))
a(P('Un seul effet : un coût en cristaux roses (0 à 2), 0 à 3 bannières et un effet ⚡.'))
a(PROP('Flou', 'Immédiat ou permanent', 'L\'effet des Érudits est <b>immédiat</b>, comme l\'indique l\'éclair imprimé.', court='Immédiat (⚡).'))
a(H2('Altération (bleu)'))
a(P('<b>Haut</b> : coût 1 bleu, 0 à 3 bannières, un jeton Altération plus fort (↑2, ↑3, ↑4) ou rien. <b>Bas</b> : gratuit, 1 bannière, un jeton plus faible (↓1).'))
a(PROP('Hypothèse', 'Niveau du jeton', 'Niveau = nombre de cartes bleues (5 au maximum) + le décalage de la flèche, entre 1 et 5. '
       'Si ce niveau est épuisé, on prend le plus proche.', court='Nb de cartes bleues ± flèche, entre 1 et 5.'))
a(PROP('Flou', 'Effet des jetons Altération', 'Un jeton se pose avec un Ambassadeur face Vote : <b>l\'Ambassadeur prend la valeur du niveau</b> '
       'pour cette manche, et le jeton est défaussé. Un jeton non utilisé vaut 1 PV en fin de partie.', 'c\'est le rôle des jetons Altération dans le jeu de base.',
       court='Remplace la valeur de vote d\'un Ambassadeur ; 1 PV s\'il reste.'))
a(H2('Sénat (gris)'))
a(PROP('Flou', 'Deck Sénat', '12 cartes à un seul effet, gratuites, dont les bannières grises comptent pour les Assistants IA.', court='12 cartes, voir le tableau.'))
a(tableau(['Cartes', 'Bannières grises', 'Effet immédiat'],
          [['SEN-1, SEN-2', '0', '2 Diamants'], ['SEN-3', '0', '1 Diamant + 1 Énergie'],
           ['SEN-4', '1', '1 Diamant'], ['SEN-5', '1', '1 Énergie'], ['SEN-6', '1', '1 jeton Altération de niveau 2'],
           ['SEN-7', '1', '1 ressource au choix'], ['SEN-8', '2', '1 ressource au choix'], ['SEN-9', '2', '1 Énergie'],
           ['SEN-10', '2', '2 PV'], ['SEN-11, SEN-12', '3', 'rien']], [4, 3.5, 9.5]))
a(H2('Assistants IA'))
a(PROP('Flou', 'Assistants IA', 'Dès <b>3 bannières grises</b>, je recrute un Assistant parmi ceux révélés. Sa puissance dépend de mes bannières grises : '
       'palier 1 dès 3, palier 2 dès 5, palier 3 dès 7.', 'reprend les 3 paliers de la carte Assistant du jeu de base (dé 1-2, 3-4, 5-6).',
       court='Recrutement dès 3 bannières grises ; paliers à 3, 5 et 7 ; 6 cartes.'))
a(tableau(['Assistant', 'Effet (palier 1 / 2 / 3)'],
          [['Logisticienne', 'Fin de manche : 1 / 2 / 3 ressources au choix'], ['Banquier', 'Fin de manche : 1 / 2 / 2 Diamants'],
           ['Archiviste', 'Fin de partie : 3 / 6 / 10 PV'], ['Altérateur', 'Fin de manche : 1 jeton Altération de niveau 1 / 2 / 3'],
           ['Pilote', 'Fin de manche : 1 / 2 / 3 Énergie'], ['Diplomate', 'Vote des Lois : +1 / +2 / +3 voix dans l\'aile où vous avez le plus de voix']],
          [4, 13]))

a(H1('7. Actions hors Sénat'))
a(PROP('Hypothèse', 'Accès', 'Un seul Ambassadeur par case et par manche. Sa face ne compte pas (ni voix, ni Mission).', court='1 Ambassadeur par case et par manche ; face ignorée.'))
a(P('<b>Présidence du Sénat</b> (4 cartes, une par manche) : je deviens 1er joueur à la manche suivante, je tranche les égalités de Lois '
    'cette manche, et je gagne <b>1 carte joker + 1 Diamant</b>.'))
a(PROP('Hypothèse', 'Récompense de la Présidence', 'Ajouter 1 Diamant au joker.', 'avec le joker seul, la case était souvent ignorée à 2 et 3 joueurs.',
       court='1 joker + 1 Diamant.'))
a(PROP('Hypothèse', 'Premier joueur sans Présidence', 'Le rôle de 1er joueur passe au voisin de gauche.', court='Passe au voisin de gauche.'))
a(P('<b>Intrigue</b> (6 cartes) : je pioche 2 Intrigues, j\'en garde une secrète et je remets l\'autre sous la pioche.'))
a(PROP('Flou', 'Intrigues', 'Objectifs secrets de fin de partie.', court='6 objectifs secrets ; on en pioche 2, on en garde 1.'))
a(tableau(['Intrigue', 'Fin de partie'],
          [['Mécène', '2 PV par Structure de Scoring'], ['Explorateur', '2 PV par Mission retournée'],
           ['Trésorier', '1 PV de plus par Diamant restant'], ['Bâtisseur', '3 PV par Grand Projet remporté (même à égalité)'],
           ['Collectionneur', '2 PV par couleur avec au moins 3 cartes'], ['Polyvalent', '1 PV par couleur avec au moins 1 carte']], [4, 13]))

a(H1('8. Missions'))
a(P('Le plateau personnel commence vide. Chaque fois que mon tableau atteint un seuil, je place un jeton Mission. '
    'Une Mission s\'effectue avec la face Mission d\'un Ambassadeur (une par tour) ou avec l\'action bonus Diamants, '
    'en payant son <b>Énergie</b>, puis on retourne son jeton.'))
a(PROP('Hypothèse', 'Lecture des rangées', 'Rangée k = nombre de couleurs ayant au moins k cartes. Atteindre 3, 4, puis 5 couleurs donne chaque fois un jeton : '
       'A en rangée 1, B en rangée 2, C en rangée 3, soit 9 jetons au plus.', court='Rangée k = couleurs avec au moins k cartes ; seuils 3/4/5 ; 9 jetons max.'))
a(PROP('Flou', 'Effet des Missions', 'Voir le tableau. L\'Énergie coûte 1, 2 ou 3.', 'avec des récompenses plus faibles, les bots ne faisaient presque jamais de Mission.',
       court='A : 3 ressources + 2 PV · B : 3 Diamants + 3 PV · C : 10 PV en fin de partie ; Énergie 1/2/3.'))
a(tableau(['Mission', 'Coût en Énergie', 'Récompense'],
          [['A', '1', '3 ressources au choix + 2 PV'], ['B', '2', '3 Diamants + 3 PV'], ['C', '3', '10 PV en fin de partie']], [3, 3.5, 10.5]))

a(H1('9. Fin de manche'))
a(L('<b>Revenus</b> : Structures côté Revenu et Assistants IA.',
    '<b>Rangées</b> : dans chaque rangée du Sénat, le joueur qui a le plus de voix gagne 2 Diamants (1 chacun en cas d\'égalité).',
    '<b>Lois</b> : on additionne les voix de chaque aile ; la Loi de l\'aile qui a le plus de voix est adoptée (la Présidence tranche les égalités). '
    'Elle rapporte des PV à <b>tous</b> les joueurs. Puis 2 Diamants au plus gros votant de cette aile, 1 au deuxième (à 3-4 joueurs), 1 à chacun en cas d\'égalité.',
    '<b>Remplacement</b> : les Ambassadeurs reviennent, les cartes non prises sont défaussées, le Sénat est rempli, 2 nouvelles Lois sont révélées.'))
a(OK('Les cartes du Sénat sont remplacées en fin de manche.'))
a(PROP('Hypothèse', 'Majorité de rangée', 'Comptée en voix des Ambassadeurs face Vote, sur les deux ailes.', court='En voix, sur les deux ailes.'))
a(PROP('Hypothèse', 'Vote des Lois', 'Une Loi par aile ; la Loi de l\'aile qui a le plus de voix passe ; « 1er » et « 2e » sont les plus gros votants de cette aile.',
       court='La Loi de l\'aile la plus votée passe ; Diamants aux 2 plus gros votants.'))
a(PROP('Flou', 'Contenu des Lois', 'La Loi adoptée rapporte des PV à tous les joueurs, comme dans le jeu de base. Valeurs réduites par rapport à la première version, '
       'qui était la plus grosse source de PV.', court='PV pour tous, voir le tableau.'))
a(tableau(['Lois', 'PV pour chaque joueur'],
          [['LOI-1 à LOI-5', '1 PV par 2 bannières roses / orange / jaunes / vertes / bleues'], ['LOI-6', '1 PV par bannière grise'],
           ['LOI-7', '1 PV par 2 Diamants'], ['LOI-8', '2 PV par Mission retournée'], ['LOI-9', '1 PV par jeton Altération'],
           ['LOI-10', '2 PV par couleur avec au moins 2 cartes']], [4, 13]))
a(PROP('Hypothèse', 'Cartes non prises', 'Défaussées en fin de manche, pour renouveler l\'offre.', 'sinon les mauvaises cartes restent bloquées au Sénat.',
       court='Défaussées.'))

a(H1('10. Fin de partie'))
a(L('<b>Grands Projets</b> : dans chaque colonne, le joueur qui a le plus de bannières gagne les PV de la couleur.',
    '<b>Structures de Scoring</b>, <b>Missions C</b>, <b>Assistant</b> (Archiviste), <b>Intrigues</b>.',
    '<b>Restes</b> : 1 PV par Diamant et 1 PV par jeton Altération.'))
a(PROP('Flou', 'Valeurs des Grands Projets', '<b>rose 8, orange 6, jaune 6, vert 8, bleu 8, gris 10</b>. À 2 joueurs, le neutre a <b>3</b> bannières dans chaque colonne.',
       'les bannières grises sont les plus rares, les jaunes et orange les plus faciles.', court='Rose 8, orange 6, jaune 6, vert 8, bleu 8, gris 10 ; neutre 3.'))
a(PROP('Hypothèse', 'Égalités aux Grands Projets', 'PV partagés, arrondis à l\'inférieur.', court='Partage arrondi à l\'inférieur.'))
a(PROP('Hypothèse', 'Influence = bannières', 'L\'influence d\'une colonne est son nombre de bannières visibles.', court='Bannières visibles.'))
a(PROP('Flou', 'Égalité finale', 'Départage au plus de Diamants restants, puis au plus de cartes ; sinon victoire partagée.', court='Diamants restants, puis nombre de cartes.'))

a(H1('11. Ce que disent les simulations'))
a(P('Ces chiffres viennent de 100 à 120 parties par nombre de joueurs, jouées par des bots « gloutons » qui testent chaque option. '
    'Ils servent à repérer des déséquilibres, pas à prédire le ressenti des joueurs.'))
a(tableau(['', '2 joueurs', '3 joueurs', '4 joueurs'],
          [['Score moyen', '96 PV', '74 PV', '64 PV'],
           ['Victoires par place', '51 / 49 %', '33 / 30 / 37 %', '29 / 21 / 17 / 33 %'],
           ['Missions retournées par joueur', '2,6', '2,3', '2,1'],
           ['Ambassadeurs face Vote', '85 %', '85 %', '84 %']], [5.5, 3.8, 3.8, 3.9]))
a(P('À 3 joueurs, les PV viennent surtout des Grands Projets (15), des Diamants restants (11), du Marché (10), des Lois (10), des Intrigues (10), '
    'des Structures (8) et des Missions (6). Aucune source ne domine.'))
a(L('<b>Face Vote très choisie (85 %)</b> : les Diamants des rangées et des Lois rapportent plus qu\'une Mission. À surveiller en partie réelle.',
    '<b>Érudits ERU-2 à ERU-5</b> (1 ressource pour 1 rose, ou 1 Diamant) : rarement pris, ils semblent trop faibles.',
    '<b>Places à 4 joueurs</b> : le 3e joueur gagne moins souvent (17 %), mais sur 100 parties l\'écart reste proche du bruit statistique.',
    '<b>Lobbying</b> : presque jamais utilisé, même à 2 Diamants.'))

# ================================================================== INTRO + RÉCAP
intro = []
b = intro.append
b(Paragraph('Fédération', st['titre']))
b(Paragraph('Le Jeu de cartes · Règles de travail complétées · version du 19 décembre 2026', st['sous']))
b(P('La version du 11 décembre relevait 37 zones de flou et hypothèses. Chacune reçoit ici une <b>proposition</b>, '
    'inspirée du jeu de base Federation quand c\'était possible, puis testée par simulation dans l\'app. '
    'Toutes ces valeurs se modifient dans un seul fichier de l\'app (<i>data/provisoire.json</i>).'))
leg = Table([
    [Paragraph('<font color="#2F64B5"><b>PROPOSITION</b></font>', st['cell']), Paragraph('Choix proposé pour une ancienne zone de flou ou hypothèse : à valider ou à remplacer.', st['cell'])],
    [Paragraph('<font color="#2E8B4A"><b>CONFIRMÉ</b></font>', st['cell']), Paragraph('Validé par l\'auteur.', st['cell'])],
], colWidths=[3.4 * cm, 13.6 * cm])
leg.setStyle(TableStyle([
    ('BACKGROUND', (0, 0), (-1, 0), PROP_FOND), ('BACKGROUND', (0, 1), (-1, 1), OK_FOND),
    ('LINEBEFORE', (0, 0), (0, 0), 3, PROP_BORD), ('LINEBEFORE', (0, 1), (0, 1), 3, OK_BORD),
    ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'), ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
]))
b(leg)
b(Spacer(1, 10))
nf = sum(1 for z in zones if z[1] == 'Flou')
b(Paragraph('Les propositions en un coup d\'œil', st['h1']))
b(P(f'<b>{len(zones)} propositions</b> : {nf} comblent une zone de flou, {len(zones) - nf} précisent une hypothèse. Le détail suit dans la règle.'))
lignes = [[Paragraph(f'<b>{x}</b>', st['cellb']) for x in ('N°', 'Était', 'Section', 'Proposition')]]
style = [('LINEBELOW', (0, 0), (-1, 0), 0.8, ENCRE), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
         ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3), ('LINEBELOW', (0, 1), (-1, -1), 0.3, LIGNE)]
for n, origine, sec, sujet, court in zones:
    coul = '#C7423B' if origine == 'Flou' else '#9A7300'
    lignes.append([Paragraph(f'Z{n}', st['cellb']), Paragraph(f'<font color="{coul}">{origine}</font>', st['cell']),
                   Paragraph(sec.split('. ', 1)[1], st['cell']), Paragraph(f'<b>{sujet}</b> — {court}', st['cell'])])
recap = Table(lignes, colWidths=[1.2 * cm, 2.3 * cm, 2.9 * cm, 10.6 * cm], repeatRows=1)
recap.setStyle(TableStyle(style))
b(recap)
b(PageBreak())


def pied(c, doc):
    c.saveState()
    c.setFont('DV', 8)
    c.setFillColor(GRIS)
    c.drawString(2 * cm, 1.2 * cm, 'Fédération – Le Jeu de cartes · règles de travail complétées')
    c.drawRightString(A4[0] - 2 * cm, 1.2 * cm, f'{doc.page}')
    c.restoreState()


sortie = os.path.join(ICI, 'Federation_regles_propositions.pdf')
doc = BaseDocTemplate(sortie, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=1.8 * cm, bottomMargin=2 * cm,
                      title='Fédération – Règles de travail complétées', author='Fédération')
doc.addPageTemplates([PageTemplate(frames=[Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id='f')], onPage=pied)])
doc.build(intro + corps)
print(len(zones), nf)

# ---- version HTML (onglet Règles de l'app)
recapH = ''.join(f'<tr><td><a href="#z{n}">Z{n}</a></td><td class="{"flou" if o == "Flou" else "hyp"}">{o}</td><td>{sec.split(". ", 1)[1]}</td><td><b>{sujet}</b> — {hx(court)}</td></tr>'
                 for n, o, sec, sujet, court in zones)
entete = ('<p class="intro">La version du 11 décembre relevait 37 zones de flou et hypothèses. Chacune reçoit ici une <b>proposition</b>, '
          'inspirée du jeu de base Federation quand c\'était possible, puis testée par simulation. Ces valeurs sont celles que l\'app utilise.</p>'
          f'<h2 id="recap">Les {len(zones)} propositions en un coup d\'œil</h2>'
          '<div class="scroll"><table class="recap"><tr><th>N°</th><th>Était</th><th>Section</th><th>Proposition</th></tr>' + recapH + '</table></div>')
dest = os.path.join(ICI, '..', 'app', 'regles.html')
with open(dest, 'w') as f:
    f.write(entete + '\n'.join(H))
print('HTML :', dest)
