from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table,
                                TableStyle, Image, PageBreak, KeepTogether, ListFlowable, ListItem)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

F = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('DV', F + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('DVB', F + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('DVI', F + 'DejaVuSans-Oblique.ttf'))
pdfmetrics.registerFontFamily('DV', normal='DV', bold='DVB', italic='DVI', boldItalic='DVB')

ENCRE = colors.HexColor('#1F2430')
GRIS = colors.HexColor('#6B7080')
VIOLET = colors.HexColor('#5B3E8C')
FLOU_FOND, FLOU_BORD = colors.HexColor('#FDE7E6'), colors.HexColor('#C7423B')
HYP_FOND, HYP_BORD = colors.HexColor('#FFF5D6'), colors.HexColor('#C99700')
OK_FOND, OK_BORD = colors.HexColor('#E5F4E8'), colors.HexColor('#2E8B4A')

st = {
    'titre': ParagraphStyle('titre', fontName='DVB', fontSize=24, leading=29, textColor=VIOLET, spaceAfter=4),
    'sous': ParagraphStyle('sous', fontName='DV', fontSize=11.5, leading=15, textColor=GRIS, spaceAfter=14),
    'h1': ParagraphStyle('h1', fontName='DVB', fontSize=15, leading=19, textColor=VIOLET, spaceBefore=14, spaceAfter=6),
    'h2': ParagraphStyle('h2', fontName='DVB', fontSize=11.5, leading=15, textColor=ENCRE, spaceBefore=9, spaceAfter=3),
    'p': ParagraphStyle('p', fontName='DV', fontSize=10.5, leading=14.5, textColor=ENCRE, spaceAfter=5),
    'li': ParagraphStyle('li', fontName='DV', fontSize=10.5, leading=14, textColor=ENCRE),
    'box': ParagraphStyle('box', fontName='DV', fontSize=10, leading=13.5, textColor=ENCRE),
    'tag': ParagraphStyle('tag', fontName='DVB', fontSize=8.5, leading=11),
    'cell': ParagraphStyle('cell', fontName='DV', fontSize=8.8, leading=11.5, textColor=ENCRE),
    'cellb': ParagraphStyle('cellb', fontName='DVB', fontSize=8.8, leading=11.5, textColor=ENCRE),
    'leg': ParagraphStyle('leg', fontName='DVI', fontSize=8.5, leading=11, textColor=GRIS, alignment=TA_CENTER),
}

zones = []        # (num, type, section, sujet, question)
section = ['']


def H1(t):
    section[0] = t
    return Paragraph(t, st['h1'])


def H2(t): return Paragraph(t, st['h2'])
def P(t): return Paragraph(t, st['p'])


def L(*items):
    return ListFlowable([ListItem(Paragraph(i, st['li']), leftIndent=12, value='•') for i in items],
                        bulletType='bullet', start='•', leftIndent=12, bulletFontName='DV', spaceAfter=5)


def _boite(etiquette, couleur, fond, bord, texte, question=None):
    contenu = [Paragraph(f'<font color="{couleur}">{etiquette}</font>', st['tag']), Paragraph(texte, st['box'])]
    if question:
        contenu.append(Paragraph(f'<b>À trancher :</b> {question}', st['box']))
    t = Table([[contenu]], colWidths=[17 * cm])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), fond),
        ('LINEBEFORE', (0, 0), (0, -1), 3, bord),
        ('LEFTPADDING', (0, 0), (-1, -1), 9), ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 7),
    ]))
    return KeepTogether([Spacer(1, 3), t, Spacer(1, 6)])


def FLOU(sujet, texte, question):
    n = len(zones) + 1
    zones.append((n, 'Flou', section[0], sujet, question))
    return _boite(f'ZONE DE FLOU Z{n} · {sujet}', '#C7423B', FLOU_FOND, FLOU_BORD, texte, question)


def HYP(sujet, texte, question):
    n = len(zones) + 1
    zones.append((n, 'Hypothèse', section[0], sujet, question))
    return _boite(f'HYPOTHÈSE Z{n} · {sujet}', '#9A7300', HYP_FOND, HYP_BORD, texte, question)


def OK(texte):
    return _boite('CONFIRMÉ', '#2E8B4A', OK_FOND, OK_BORD, texte)


def cartes(liste, largeur=3.6 * cm):
    cells, legs = [], []
    for f, leg in liste:
        im = Image(f'img/{f}.png', width=largeur, height=largeur * 1.545)
        cells.append(im)
        legs.append(Paragraph(leg, st['leg']))
    t = Table([cells, legs], colWidths=[largeur + 0.5 * cm] * len(liste))
    t.setStyle(TableStyle([('ALIGN', (0, 0), (-1, -1), 'CENTER'), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                           ('TOPPADDING', (0, 0), (-1, -1), 2), ('BOTTOMPADDING', (0, 0), (-1, -1), 2)]))
    return KeepTogether([Spacer(1, 4), t, Spacer(1, 8)])


# ------------------------------------------------------------------ CORPS
corps = []
a = corps.append

a(H1('1. But du jeu'))
a(P('Chaque joueur dirige une délégation qui cherche à entrer dans la Fédération. En plaçant ses Ambassadeurs '
    'au Sénat, il récupère des cartes qui forment son tableau personnel, en colonnes de couleur. '
    'Le joueur qui a le plus de points de victoire (PV) en fin de partie gagne.'))
a(HYP('Durée de la partie', 'La partie dure <b>4 ou 5 manches</b>. L\'app joue 4 manches par défaut, ce qui correspond '
      'aux 4 cartes Présidence du Sénat.', '4 ou 5 manches ? Les simulations pourront aider à choisir.'))

a(H1('2. Matériel'))
a(L('1 plateau central (le Sénat) et 4 plateaux personnels',
    '5 decks de 12 cartes colorées : Érudit, Mine, Marché, Structure, Altération',
    '1 deck Sénat (cartes blanches)',
    '20 cartes joker (4 par planche d\'impression)',
    '4 cartes Présidence du Sénat, X cartes Assistant IA, 6 cartes Intrigue, 10 tuiles Lois',
    '3 pions Ambassadeur par joueur (valeurs 1, 1 et 2) et 1 marqueur Présidente du Sénat',
    '24 jetons Altération (8 de niveau 1, puis 4 de chaque niveau de 2 à 5)',
    'Jetons Mission A, B et C, jetons Diamant, jetons Ressource (rose, vert, bleu)'))
a(FLOU('Quantités', 'La règle indique « xx jetons Diamant » et « xxx jetons Ressource ». Le nombre de cartes Assistant IA '
       '(« X ») n\'est pas fixé non plus. Dans l\'app, les Diamants et les ressources sont illimités.',
       'Ces stocks sont-ils limités ? Si oui, en quelle quantité ?'))
a(FLOU('Plateaux', 'Le plateau central et les plateaux personnels ne sont pas encore dessinés : la règle note '
       '« Création plateau central et plateau individuel » dans le reste à faire. On ne sait donc pas ce qui y est imprimé '
       '(conditions des Missions, pistes, emplacements).', 'Que montrent exactement les deux plateaux ?'))

a(H1('3. Les cartes'))
a(H2('Une carte, deux moitiés'))
a(P('Les cartes Mine, Marché, Structure et Altération ont deux moitiés. La moitié haute est sur fond blanc. '
    'La moitié basse est sur fond gris et imprimée tête-bêche. Quand on pose la carte, on choisit la moitié qui s\'applique. '
    'Chaque moitié a ses propres bannières, et un coût éventuel. Les cartes Érudit n\'ont qu\'un seul effet.'))
a(OK('On choisit le haut ou le bas à la pose, et seules les bannières de la moitié visible comptent.'))
a(H2('Les bannières : l\'influence par couleur'))
a(P('Chaque deck a sa couleur de bannière : <b>Érudit rose</b>, <b>Mine orange</b>, <b>Marché jaune</b>, '
    '<b>Structure vert</b>, <b>Altération bleu</b>, <b>Sénat gris</b>. La carte se pose dans la colonne de sa couleur, '
    'sous le plateau personnel. Les bannières servent aux majorités de fin de partie (Grands Projets) et aux cartes '
    'Structure de Scoring.'))
a(cartes([('mine', 'Mine'), ('marche', 'Marché'), ('structure', 'Structure'), ('alteration', 'Altération')]))
a(H2('Le joker'))
a(P('Le joker se glisse dans la colonne de son choix et compte comme 1 bannière de cette couleur. On l\'obtient '
    'avec la Présidence du Sénat, avec 4 Diamants, ou avec certaines Structures.'))
a(OK('Le joker vaut 1 bannière de la couleur choisie.'))

a(H1('4. Mise en place'))
a(L('Mélanger chaque deck. Placer une carte face visible sur chaque case du Sénat.',
    'Révéler 2 Lois, une par aile du Sénat.',
    'Révéler les cartes Assistant IA (nombre de joueurs + 1 dans l\'app).',
    'Chaque joueur prend son plateau et ses 3 Ambassadeurs, et glisse 2 cartes de départ sous son plateau.'))
a(HYP('Disposition du Sénat', 'Le Sénat est une grille de 3 rangées sur 4 colonnes. Les 2 colonnes de gauche forment '
      'l\'aile gauche, les 2 de droite l\'aile droite. Chaque aile a une case par deck (6 decks), ce qui fait 12 cases. '
      'Les cases Présidence et Intrigue sont hors du Sénat.',
      'Quel deck va sur quelle case ? Les 3 rangées et les 2 ailes ont-elles un rôle (comme les étages et les ailes du jeu de base) ?'))
a(FLOU('Cartes de départ', 'La règle parle de « 2 cartes de départ » qui « boostent le tableau », sans dire lesquelles. '
       'Dans l\'app, ce sont 2 cartes tirées au hasard et posées côté haut, sans effet.',
       'Sont-ce des cartes spéciales, ou des cartes des decks ? Choisies ou tirées ? Côté haut ou bas ? Leur effet s\'applique-t-il ?'))
a(FLOU('Ressources de départ', 'Rien n\'indique ce que chaque joueur possède au départ. Dans l\'app, tout le monde commence à 0, '
       'ce qui rend les premières cartes Érudit (payées en rose) difficiles à prendre.',
       'Combien de ressources et de Diamants au départ ? Y a-t-il une compensation pour les derniers joueurs ?'))

a(H1('5. Tour de jeu'))
a(P('Chaque manche, les joueurs jouent à tour de rôle, en sens horaire, jusqu\'à ce que tous leurs Ambassadeurs soient posés.'))
a(H2('1) Poser un Ambassadeur et prendre la carte'))
a(P('Je choisis une case libre du Sénat, je prends sa carte et j\'y pose un de mes Ambassadeurs, '
    'face <b>Mission</b> ou face <b>Vote</b>. Je résous la carte (en choisissant sa moitié) et je la place dans '
    'la colonne de sa couleur.'))
a(OK('3 Ambassadeurs par joueur, de valeur 1, 1 et 2 voix sur la face Vote, comme dans le jeu de base Federation.'))
a(HYP('Face Vote', 'D\'après le jeu de base, la face Vote n\'a pas d\'effet immédiat. Elle compte en fin de manche pour '
      'la majorité de chaque rangée et pour le vote des Lois (voir section 9).',
      'Est-ce bien le fonctionnement voulu ?'))
a(HYP('Face Mission', 'Si l\'Ambassadeur est posé face Mission, je peux retourner un de mes jetons Mission après avoir '
      'résolu ma carte (une Mission par tour au plus).', 'Faut-il une autre condition, comme un vaisseau ou un niveau ?'))
a(H2('2) Payer'))
a(P('Certaines moitiés ont un coût, indiqué par les cristaux en haut à gauche (Érudit, Altération) ou sur le côté (Structure).'))
a(HYP('Choix des couleurs', 'Quand un coût laisse le choix des couleurs (Structures), l\'app paie automatiquement dans '
      'les ressources les plus abondantes.', 'Le joueur choisit-il librement ? (Ça ne change rien aux règles, seulement à l\'interface.)'))
a(H2('3) Action bonus avec des Diamants'))
a(P('Une fois par tour, je peux dépenser des Diamants pour <b>une</b> action bonus :'))
a(L('1 Diamant : transformer une de mes ressources',
    '1, 2 ou 3 Diamants : effectuer une de mes Missions, puis la retourner',
    '3 Diamants : <i>(à définir)</i>',
    '4 Diamants : gagner 1 carte joker'))
a(FLOU('Action à 3 Diamants', 'La règle laisse cette ligne vide.', 'Que permet l\'action à 3 Diamants ?'))
a(HYP('Coût d\'une Mission', '« 1/2/3 Diamants » est lu comme 1 Diamant pour une Mission A, 2 pour une B et 3 pour une C.',
      'Est-ce la bonne lecture, ou le coût dépend-il d\'autre chose ?'))

a(H1('6. Les decks'))
a(H2('Mine (orange)'))
a(P('<b>Haut</b> : 1 bannière, et je gagne la ressource indiquée plus celle de chacune de mes Mines déjà posées côté haut. '
    '<b>Bas</b> : de 0 à 3 bannières et un gain immédiat (⚡) de ressources.'))
a(OK('La production du haut est cumulative : la carte, plus toutes les Mines déjà posées côté haut.'))
a(H2('Marché (jaune)'))
a(P('<b>Haut</b> : 1 bannière et une transaction « 1 Diamant → 1 ressource ». '
    '<b>Bas</b> : de 0 à 3 bannières et une transaction « Diamants → PV », ou un gain. '
    'On fait la transaction autant de fois que l\'on a de cartes dans sa colonne jaune. Un gain est multiplié de la même façon.'))
a(cartes([('marche', 'bas : 3 Diamants → 9 PV, 2 bannières'), ('marche_diamant', 'haut : 1 Diamant → 1 Diamant ?')], 3.3 * cm))
a(HYP('Multiplicateur', 'La carte que l\'on vient de poser compte dans le nombre de cartes de la colonne.',
      'La carte posée compte-t-elle ?'))
a(FLOU('« 1 Diamant → 1 Diamant »', 'Deux cartes Marché (dont celle ci-dessus) ont en haut une transaction qui échange un Diamant '
       'contre un Diamant, ce qui ne fait rien. Il s\'agit peut-être d\'un symbole différent, ou d\'un placeholder.',
       'Que doivent faire ces deux cartes en haut ?'))
a(HYP('Chiffres des étoiles', 'Les étoiles sont imprimées tête-bêche. Elles ont été lues carte retournée : « 6 » = 9, « 9 » = 6, « Ɛ » = 3.',
      'Les valeurs de cartes.json sont-elles justes (3, 9, 3, 2, 9, 6, 6, 6, 2, 13, 4) ?'))
a(H2('Structure (vert)'))
a(P('<b>Haut, Revenu</b> : 1 bannière, un coût d\'1 rose + 1 vert + 1 bleu, et un revenu touché à la pose puis à chaque fin de manche. '
    '<b>Bas, Scoring</b> (⌛) : X PV par bannière d\'une couleur en fin de partie, pour un coût « X+ ». '
    'Chaque Revenu déjà posé réduit le coût de 1. Chaque Scoring déjà posé l\'augmente de 1.'))
a(OK('Le revenu se touche à la pose et à chaque fin de manche.'))
a(HYP('Coût du Scoring', '« X+ » est lu comme : 1 ressource quelconque, plus 1 par carte Scoring déjà posée.',
      'Quel est le coût de base du Scoring, et peut-on payer en n\'importe quelle couleur ?'))
a(FLOU('Fenêtre vide', 'Deux Structures (une par série) n\'ont rien dans la fenêtre du Revenu.',
       'Est-ce voulu (une Structure moins chère en échange de rien) ou un effet à ajouter ?'))
a(H2('Érudit (rose)'))
a(P('Un seul effet. Le coût est en cristaux roses, en haut à gauche (0 à 2), avec de 0 à 3 bannières et un effet ⚡.'))
a(cartes([('erudit_spirales', '3 spirales orange'), ('erudit_module', '1 module vert')], 3.3 * cm))
a(FLOU('Effet permanent ou immédiat', 'La règle dit que les Érudits ont « un effet permanent », alors que toutes les cartes '
       'imprimées portent l\'éclair ⚡ (effet immédiat). L\'app applique un effet immédiat.',
       'Les Érudits sont-ils immédiats ou permanents ?'))
a(FLOU('Spirales', 'Des Érudits donnent 3 spirales orange, 2 jaunes ou 1 blanche. Certaines Structures en donnent en revenu. '
       'Rien dans la règle ne dit ce qu\'elles sont. Dans l\'app elles sont comptées sans effet, et les bots ne prennent jamais '
       'ces cartes.', 'Que sont les spirales et à quoi servent-elles ?'))
a(HYP('Module vert', 'Le « module vert » est lu comme une carte Structure prise en haut du deck, posée gratuitement côté Revenu.',
      'Est-ce bien ça ? La carte est-elle choisie, et le module compte-t-il pour la réduction des Revenus ?'))
a(H2('Altération (bleu)'))
a(P('<b>Haut</b> : coût 1 bleu, de 0 à 3 bannières, et un jeton Altération plus fort (↑2, ↑3 ou ↑4), ou rien. '
    '<b>Bas</b> : gratuit, 1 bannière, un jeton Altération plus faible (↓1). '
    'Le niveau de base du jeton dépend du nombre de cartes dans la colonne bleue (1 à 5+).'))
a(HYP('Niveau du jeton', 'Niveau = nombre de cartes bleues (5 au maximum), plus ou moins le décalage de la carte, '
      'entre 1 et 5. Si ce niveau est épuisé, on prend le plus proche.',
      'Est-ce le bon calcul ? Le chiffre de la flèche est-il un décalage ou un niveau fixe ?'))
a(FLOU('Effet des jetons Altération', 'La règle ne dit pas à quoi servent les jetons Altération, à part 1 PV par jeton restant. '
       'Dans le jeu de base, ils modifient la valeur d\'un Ambassadeur. Dans l\'app, on peut poser un jeton avec un Ambassadeur '
       'face Vote, qui prend alors la valeur du niveau.', 'Que fait un jeton Altération ?'))
a(HYP('Cube gris', 'Le cube gris à silhouette (Marché, Structures) est lu comme un jeton Altération de niveau 1, '
      'car c\'est la même silhouette que sur les cartes Altération.', 'Est-ce bien un jeton Altération ? De quel niveau ?'))
a(H2('Sénat (gris)'))
a(P('Les cartes Sénat ont de 0 à 3 bannières grises (« influence blanche »). Quand un joueur atteint un certain nombre '
    'de bannières grises, il prend une carte Assistant IA parmi celles révélées. L\'Assistant a 3 paliers de puissance '
    'selon son nombre de bannières grises.'))
a(FLOU('Deck Sénat et Assistants IA', 'Le deck Sénat n\'existe pas encore. Les seuils, les paliers et les effets '
       'des Assistants IA ne sont pas définis. L\'app utilise des cartes provisoires : seuils à 3, 5 et 7 bannières grises, '
       'et des effets de revenu ou de PV.', 'Contenu du deck Sénat, seuils, et effets des Assistants IA ?'))
a(HYP('Flèches arc-en-ciel', 'Le symbole « flèches autour d\'un cristal arc-en-ciel » (Structures) est lu comme : transformer 1 ressource en une autre.',
      'Est-ce bien une conversion ?'))

a(H1('7. Actions hors Sénat'))
a(L('<b>1er joueur</b> (4 cartes) : je deviens 1er joueur pour la manche suivante et je gagne une carte joker.',
    '<b>Intrigue</b> (6 cartes) : je pioche une carte Intrigue, qui donne un scoring de fin de partie.'))
a(HYP('Accès', 'On y accède en posant un Ambassadeur, qui n\'a alors ni effet Vote ni effet Mission. Une seule fois par manche et par case.',
      'Combien d\'Ambassadeurs par case ? La face de l\'Ambassadeur compte-t-elle ?'))
a(FLOU('Contenu des Intrigues', 'Les 6 cartes Intrigue ne sont pas définies (la règle note « objectifs secrets ? »). '
       'L\'app utilise des objectifs provisoires (2 PV par carte d\'une couleur, 3 PV par Mission).',
       'Que disent les Intrigues ? Pioche-t-on 1 carte, ou plusieurs pour en garder une ?'))
a(HYP('Premier joueur sans Présidence', 'Si personne ne prend la Présidence, le rôle de 1er joueur passe au joueur suivant.',
      'Qui commence alors ?'))

a(H1('8. Missions'))
a(P('Le plateau commence vide. On le remplit de jetons Mission A, B et C selon des conditions de couleurs, '
    'puis on effectue une Mission en retournant son jeton (au dos, une icône Vaisseau).'))
a(L('Rangée 1 : 3, 4 ou 5 couleurs → jeton A', 'Rangée 2 : 3, 4 ou 5 couleurs → jeton B', 'Rangée 3 : 3, 4 ou 5 couleurs → jeton C'))
a(HYP('Lecture des rangées', 'La rangée k est lue comme : le nombre de colonnes ayant au moins k cartes. Atteindre 3, puis 4, '
      'puis 5 couleurs donne chaque fois un jeton, soit au plus 3 jetons par rangée.',
      'Que désignent les rangées 1, 2 et 3 ? (L\'auteur ne s\'en souvient plus.) Combien de jetons au maximum ?'))
a(FLOU('Effet des Missions', 'Ce que rapporte une Mission A, B ou C n\'est pas écrit (la fin de partie cite seulement « Missions C »). '
       'L\'app utilise : A = 2 ressources au choix, B = 2 Diamants, C = 5 PV en fin de partie.',
       'Que rapporte chaque Mission ?'))

a(H1('9. Fin de manche'))
a(P('Quand tous les Ambassadeurs sont posés :'))
a(L('<b>Revenus</b> : chaque joueur touche le revenu de ses Structures (et de son Assistant IA).',
    '<b>Rangées</b> : le joueur majoritaire dans une rangée gagne 2 Diamants. Si plusieurs joueurs sont à égalité, ils gagnent 1 Diamant chacun.',
    '<b>Lois</b> : 2 Diamants pour le 1er, 1 Diamant pour le 2e (à 3-4 joueurs), et 1 Diamant à tous les premiers en cas d\'égalité.',
    '<b>Remplacement</b> : les Ambassadeurs reviennent, les cases vides du Sénat sont remplies et 2 nouvelles Lois sont révélées.'))
a(OK('Les cartes du Sénat sont remplacées en fin de manche (ou au début de la suivante).'))
a(HYP('Majorité de rangée', 'La majorité d\'une rangée se calcule avec les voix des Ambassadeurs face Vote posés dans cette rangée, '
      'sur les deux ailes.', 'Est-ce bien les voix (et pas le nombre d\'Ambassadeurs, ni les cartes) ?'))
a(HYP('Vote des Lois', 'Comme dans le jeu de base, chaque aile vote pour sa Loi. La Loi qui a le plus de voix est adoptée, '
      'et la Présidence tranche les égalités. « 1er » et « 2e » désignent les deux plus gros votants de la Loi adoptée.',
      'Comment vote-t-on une Loi ? Que désignent « 1er » et « 2e » ?'))
a(FLOU('Contenu des Lois', 'Les 10 tuiles Lois sont « comme le jeu de base », mais leur effet n\'est pas défini. '
       'L\'app utilise des Lois provisoires (1 PV par bannière d\'une couleur, etc.) qui rapportent à tous les joueurs. '
       'Dans les simulations, c\'est la plus grosse source de PV, donc ces valeurs doivent être revues.',
       'Que fait une Loi adoptée, et pour qui ?'))
a(HYP('Cartes non prises', 'Les cartes non prises restent au Sénat pour la manche suivante.',
      'Restent-elles, ou sont-elles défaussées ?'))

a(H1('10. Fin de partie'))
a(L('<b>Grands Projets</b> : dans chaque colonne (blanc compris), le joueur qui a le plus d\'influence gagne X PV, '
    'différents selon la couleur. À 2 joueurs, un neutre a X d\'influence dans chaque colonne.',
    '<b>Structures de Scoring</b> : X PV par bannière de la couleur indiquée.',
    '<b>Missions C</b>, <b>Assistant</b>, <b>Intrigues</b>.',
    '<b>Restes</b> : 1 PV par Diamant et 1 PV par jeton Altération.'))
a(FLOU('Valeurs des Grands Projets', 'Les PV par couleur et l\'influence du neutre à 2 joueurs sont des « X ». '
       'L\'app donne 6 PV par couleur et 4 d\'influence au neutre.', 'Combien de PV par couleur ? Influence du neutre ?'))
a(HYP('Égalités aux Grands Projets', 'En cas d\'égalité, les PV sont partagés et arrondis à l\'inférieur.',
      'Partage, tout le monde marque, ou personne ?'))
a(HYP('Influence = bannières', 'L\'« influence » d\'une colonne est lue comme le nombre de bannières visibles dans cette colonne.',
      'Est-ce bien les bannières, et pas le nombre de cartes ?'))
a(FLOU('Égalité finale', 'Rien n\'indique comment départager deux joueurs à égalité. Dans l\'app, la victoire est partagée.',
       'Y a-t-il un départage ?'))

# ------------------------------------------------------------------ INTRO + RÉCAP
intro = []
b = intro.append
b(Paragraph('Fédération', st['titre']))
b(Paragraph('Le Jeu de cartes · Règles de travail · version du 11 décembre 2026', st['sous']))
b(P('Ce document reprend la règle en cours d\'écriture (« Federation: the card game ») et les cartes imprimées. '
    'Il signale tous les endroits où la règle n\'est pas encore fixée. Trois repères :'))
leg = Table([
    [Paragraph('<font color="#C7423B"><b>ZONE DE FLOU</b></font>', st['cell']), Paragraph('Rien n\'est défini : il faut une décision.', st['cell'])],
    [Paragraph('<font color="#9A7300"><b>HYPOTHÈSE</b></font>', st['cell']), Paragraph('Une lecture a été choisie (et codée dans l\'app), mais elle reste à valider.', st['cell'])],
    [Paragraph('<font color="#2E8B4A"><b>CONFIRMÉ</b></font>', st['cell']), Paragraph('Validé par l\'auteur.', st['cell'])],
], colWidths=[3.4 * cm, 13.6 * cm])
leg.setStyle(TableStyle([
    ('BACKGROUND', (0, 0), (-1, 0), FLOU_FOND), ('BACKGROUND', (0, 1), (-1, 1), HYP_FOND), ('BACKGROUND', (0, 2), (-1, 2), OK_FOND),
    ('LINEBEFORE', (0, 0), (0, 0), 3, FLOU_BORD), ('LINEBEFORE', (0, 1), (0, 1), 3, HYP_BORD), ('LINEBEFORE', (0, 2), (0, 2), 3, OK_BORD),
    ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'), ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
]))
b(leg)
b(Spacer(1, 10))
nf = sum(1 for z in zones if z[1] == 'Flou')
nh = len(zones) - nf
b(Paragraph('Les zones de flou en un coup d\'œil', st['h1']))
b(P(f'<b>{len(zones)} points</b> restent ouverts : <b>{nf} zones de flou</b> et <b>{nh} hypothèses</b>. '
    'Ils sont numérotés Z1 à Z' + str(len(zones)) + ' et repris en détail plus loin.'))

lignes = [[Paragraph('<b>N°</b>', st['cellb']), Paragraph('<b>Type</b>', st['cellb']),
           Paragraph('<b>Section</b>', st['cellb']), Paragraph('<b>Question à trancher</b>', st['cellb'])]]
style = [('LINEBELOW', (0, 0), (-1, 0), 0.8, ENCRE), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
         ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
         ('LINEBELOW', (0, 1), (-1, -1), 0.3, colors.HexColor('#DADCE3'))]
for i, (n, typ, sec, sujet, q) in enumerate(zones, start=1):
    coul = '#C7423B' if typ == 'Flou' else '#9A7300'
    lignes.append([Paragraph(f'Z{n}', st['cellb']), Paragraph(f'<font color="{coul}"><b>{typ}</b></font>', st['cell']),
                   Paragraph(sec.split('. ', 1)[1], st['cell']), Paragraph(f'<b>{sujet}</b> — {q}', st['cell'])])
    if typ == 'Flou':
        style.append(('BACKGROUND', (0, i), (-1, i), FLOU_FOND))
recap = Table(lignes, colWidths=[1.2 * cm, 2.4 * cm, 2.9 * cm, 10.5 * cm], repeatRows=1)
recap.setStyle(TableStyle(style))
b(recap)
b(PageBreak())


def pied(c, doc):
    c.saveState()
    c.setFont('DV', 8)
    c.setFillColor(GRIS)
    c.drawString(2 * cm, 1.2 * cm, 'Fédération – Le Jeu de cartes · règles de travail')
    c.drawRightString(A4[0] - 2 * cm, 1.2 * cm, f'{doc.page}')
    c.restoreState()


doc = BaseDocTemplate('Federation_regles_zones_de_flou.pdf', pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
                      topMargin=1.8 * cm, bottomMargin=2 * cm, title='Fédération – Règles de travail et zones de flou',
                      author='Fédération')
doc.addPageTemplates([PageTemplate(frames=[Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id='f')], onPage=pied)])
doc.build(intro + corps)
print(len(zones), nf, nh)
