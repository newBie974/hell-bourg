# Hell-Bourg — référence visuelle pour la génération procédurale

Guide d'apparence « vue de la rue » pour compléter la géométrie OSM + LiDAR/ortho IGN.
Centre du village ≈ `-21.0652, 55.5195`, altitude ≈ 930 m (cirque de Salazie).

## 0. Sources et fiabilité — à lire d'abord

**Il n'existe pas de Street View Google officiel dans Hell-Bourg** (vérifié avec le calque
Street View : aucune ligne bleue dans le village, la voiture Google s'arrête avant). Ce qui existe :

- une vingtaine de **photo-sphères 360° d'utilisateurs** (2016 → déc. 2026), concentrées sur
  ~250 m : place de la fontaine / La Cazanou, portail de la Maison Folio + église,
  Relais des Cimes, anciens thermes, une sphère en forêt chemin de Bélouve ;
- les **galeries photo des fiches Google Maps** (Maison Folio, Maison Morange, mairie annexe,
  Paroisse Saint-Henri, cimetière, fiche « Hell-Bourg »).

Aucune image Google n'a été enregistrée dans le projet. Tout ce guide est du texte.

Légende utilisée partout :

| Marque | Signification |
|---|---|
| **[O]** | Observé directement dans une photo-sphère 360° Google Maps |
| **[P]** | Observé sur une photo de fiche Google Maps (cadrage fixe, pas de mesure possible) |
| **[I]** | Inféré / connaissance générale de l'architecture créole et du cirque — **non vérifié visuellement ici** |

Zones **sans aucune imagerie au sol** : toute la moitié nord-est de la rue du Général de Gaulle
(au-delà de ≈ `-21.0650, 55.5200`, y compris le point `-21.0638, 55.5210`), les impasses
résidentielles, et la route entre le bourg et les thermes. Ce qui en est dit ci-dessous est
extrapolé des zones vues + de l'arrière-plan des photos → marqué [I].

Toutes les couleurs hex sont des **estimations à l'œil** sur photos (éclairage variable) : ±10 % .
Toutes les dimensions sont des estimations par rapport aux voitures/personnes visibles.

---

## 1. Maisons

### 1.1 Trois familles de bâtiments (à tirer au sort selon la zone)

| Famille | Part estimée | Où |
|---|---|---|
| **A. Case créole traditionnelle** en bois, 1 niveau, toit tôle | ≈ 35–40 % du bâti du centre | rue du Général de Gaulle, rue Amiral Lacaze, autour de la place [O][P] |
| **B. Bâtiment commercial à étage et galerie** (rez-de-chaussée boutique, balcon filant à l'étage) | ≈ 15 % du centre, quasi 0 ailleurs | les ~150 m centraux de la rue principale, autour de la fontaine [O] |
| **C. Maison moderne en béton enduit**, toit tôle 2 ou 4 pans, parfois R+1 | ≈ 45–50 % du centre, **≈ 70–80 % en périphérie** [I pour la périphérie] | impasses, lotissements (Lot Bellevue), bas du village |

Dans les arrière-plans des sphères (toits vus depuis le Relais des Cimes et la rue Amiral Lacaze),
la majorité des toits est de la tôle claire/grise sur des volumes simples → famille C dominante dès
qu'on quitte les deux rues patrimoniales [O pour les toits, I pour le ratio].

### 1.2 Famille A — anatomie de la case créole [O][P]

- **Plan** : rectangle 7–10 m de façade × 5–7 m de profondeur ; façade sur rue **strictement
  symétrique** : porte centrale + 1 fenêtre de chaque côté (petite case) ou porte + 2 fenêtres de
  chaque côté (grande case).
- **Hauteur** : sablière à ≈ 2,8–3,2 m au-dessus du plancher ; faîtage à ≈ 4,5–5,5 m.
- **Soubassement** : la case est posée sur un socle de **moellons de basalte gris-noir jointoyés**
  ou de béton, haut de 0,3 à 1,2 m selon la pente (souvent 3 à 6 marches). Marches en pierre de
  basalte taillée ou béton, moussues sur les bords.
- **Murs** — trois variantes vues :
  1. **planches horizontales à clin** (bardage, lames ≈ 15–18 cm apparentes) — la plus fréquente ;
  2. **bardeaux** (petites tuiles de bois rectangulaires ≈ 10 × 20 cm apparents, posés en écailles)
     — vu sur la case vert d'eau à volets bleus de la place et sur un pignon gris en face ;
  3. planches verticales couvre-jointes — plus rare [I].
- **Encadrements** : poteaux d'angle, encadrements de baies et planches de rive **blancs**
  (≈ 10–12 cm de large), presque systématiques → contraste fort avec la couleur du mur.
- **Varangue** (véranda de façade) : présente sur ≈ la moitié des cases ; profondeur 1,5–2,5 m,
  sur toute la largeur ou centrée ; 4 à 6 **poteaux bois carrés fins (≈ 10–12 cm)** blancs ;
  garde-corps bois blanc, souvent à **croix de Saint-André** (un X par travée) ou à barreaux
  verticaux droits ; plancher bois peint rouge-brun ou carrelage/tomettes.
  Les maisons de notables remplacent les poteaux par des **colonnes maçonnées blanches**
  (Maison Morange) ou par une **marquise métallique** (Maison Folio).
- **Lambrequins** : frise de bois ou de tôle découpée, **blanche dans > 80 % des cas**, haute de
  ≈ 20–30 cm, clouée **sous la rive basse du toit (égout) sur toute la longueur de la façade** et
  sous l'auvent de la varangue ; parfois aussi sous les auvents de fenêtre. Motif = répétition
  tous les ≈ 15–20 cm d'une **dent arrondie/ogivale pointe en bas**, ajourée d'un trou rond ou
  d'une goutte ; variantes : losange ajouré, fleur de lys stylisée, simples festons en demi-cercle.
  En modélisation : une bande de quads avec texture alpha répétée suffit.
- **Auvents de fenêtre** : petit auvent en tôle ou bois au-dessus de chaque fenêtre, saillie
  ≈ 40–60 cm, souvent bordé d'un mini-lambrequin ; sous la fenêtre, une **tablette-jardinière**
  à bord chantourné (vue sur la case-épicerie turquoise).
- **Fenêtres** : hautes et étroites (≈ 0,9–1,1 m × 1,6–1,9 m), deux vantaux à petits carreaux
  (2 × 3 ou 2 × 4), **volets bois pleins à deux battants** ouvrant vers l'extérieur.
  Volets soit à panneaux moulurés, soit à lames persiennées, soit en planches avec **écharpe en Z
  blanche** (très reconnaissable : volets rouges à Z blanc sur la case rose du P'tit Koin Kréol).
- **Porte** : double porte-fenêtre vitrée à petits carreaux, doublée de volets pleins ; largeur
  ≈ 1,2–1,4 m, hauteur ≈ 2,2–2,4 m.
- **Toit** : **tôle ondulée** dans tous les cas vus (aucune tuile). Deux formes :
  - **4 pans (croupe)** — la forme « noble » et la plus fréquente sur les cases du centre
    (≈ 60 %) ; pente ≈ 30–35° ;
  - **2 pans avec pignon sur le côté** (≈ 40 %), pignon parfois habillé de bardeaux ou d'un
    lambrequin rampant ; pente ≈ 30–40°.
  La varangue a son propre pan, plus plat (≈ 10–15°), raccordé sous l'égout principal.
  Débord de toit ≈ 30–50 cm. Gouttières et descentes PVC ou zinc **blanches**, très visibles.
- **Épi de faîtage / girouette** : pointe métallique sur les croupes des maisons soignées
  (Maison Folio) [P].

### 1.3 Famille B — commerces à galerie [O]

Bloc en L autour de la place de la fontaine (La Cazanou, Boutique du Bambou, office de tourisme,
bar) : R+1, façade ≈ 6 m de haut à l'égout, **murs rouge brique / framboise**, structure et
**balcon filant blancs** (garde-corps à barreaux verticaux droits, poteaux carrés blancs tous
≈ 2,5–3 m, contrefiches obliques), toit tôle rouge sombre 4 pans. Rez-de-chaussée ouvert en
boutiques : portants de vêtements, tourniquets de cartes postales, enseignes peintes
(vert/rouge, crème), bannières verticales. En face, de l'autre côté de la rue, un second bloc R+1
plus bas, façade vert sauge/rouge, enseignes jaunes, jardinières de fleurs rouges au balcon.

### 1.4 Famille C — maisons modernes [O en arrière-plan, I pour le détail]

Parpaing enduit et peint (blanc cassé, crème, jaune, pêche, gris clair), toit tôle 2 pans faible
pente (15–25°) ou 4 pans, parfois R+1 avec balcon béton et garde-corps blanc à croisillons
(aile hôtelière du Relais des Cimes), fenêtres alu/PVC blanches plus larges que hautes,
volets roulants ou volets battants, lambrequin PVC blanc parfois rajouté sous l'égout.
Dépendances en tôle nue (abris, garages).

### 1.5 Palette des murs (estimations hex, fréquence approximative)

| # | Couleur | Hex | Fréquence | Vu sur |
|---|---|---|---|---|
| 1 | Blanc cassé | `#F1EEE4` | ≈ 25 % | Maison Folio, mairie annexe, béton moderne |
| 2 | Jaune paille / jaune beurre | `#EBCB5E` | ≈ 15 % | Relais des Cimes, case jaune à volets rouges |
| 3 | Jaune vif d'or | `#F2B91E` | ≈ 5 % | aile hôtel Relais des Cimes, case voisine de l'épicerie |
| 4 | Rouge brique / framboise | `#B5403F` | ≈ 10 % | commerces de la place |
| 5 | Turquoise / vert canard clair | `#3FA596` | ≈ 8 % | case-épicerie de la place, case rue principale |
| 6 | Vert d'eau (bardeaux) | `#7DB8A0` | ≈ 6 % | case en bardeaux à volets bleus |
| 7 | Rose bonbon | `#E87FB0` | ≈ 4 % | case du P'tit Koin Kréol |
| 8 | Terracotta / orange brûlé | `#C96A3D` | ≈ 5 % | Maison Morange, bandeaux de l'église |
| 9 | Gris-bleu pâle | `#B9C4CC` | ≈ 8 % | mairie annexe côté rue, pignons en bardeaux |
| 10 | Crème / ivoire | `#EDE2B8` | ≈ 8 % | maisons modernes, volets Morange |
| 11 | Pêche / saumon | `#EFB79C` | ≈ 4 % | local technique rue Amiral Lacaze, modernes |
| 12 | Vert sauge | `#8FA67C` | ≈ 2 % | bloc commerces côté est |

Menuiseries / volets (couleur d'accent, distincte du mur) : blanc `#FFFFFF` (≈ 40 %),
vert bouteille `#1F7A4D` (Folio), bleu pétrole `#2F86B5` (épicerie), rouge vermillon `#D2402B`
(case rose, case jaune), bleu lavande `#5B86C9`, crème `#EDE2B8`, gris-bleu `#A9B8C4`.

### 1.6 Palette des toits (tôle ondulée)

| Couleur | Hex | Fréquence | Remarque |
|---|---|---|---|
| Rouge brique patiné, délavé | `#A8423A` → `#C2574A` | ≈ 40 % | la couleur « carte postale » du centre ; patine lie-de-vin `#7E3B3A` avec coulures sombres |
| Rouge-orangé vif (tôle récente) | `#D8553A` | ≈ 10 % | mairie annexe, église (orangé `#E07A4A`) |
| Gris galva / alu clair | `#B8BEC2` | ≈ 25 % | maisons modernes, dépendances |
| Gris ardoise / gris-bleu | `#6F7C88` | ≈ 12 % | Maison Folio (bardeaux gris), villas |
| Blanc / gris très clair | `#DDE2E3` | ≈ 8 % | toits récents, équipements publics |
| Vert sombre | `#3F6B55` | ≈ 5 % | [I] |

Usure à rendre : traînées de rouille et de lichen noir dans le sens de la pente, bord d'égout
plus sombre, mousse verte dans les creux côté ombre.

---

## 2. La rue

### 2.1 Rue du Général de Gaulle (D48) — tronçon central [O]

- **Chaussée** : enrobé noir, ≈ 6 m de large, 2 voies sans séparateur marqué dans le centre ;
  brillant car souvent mouillé. Profil en léger dévers, la rue monte vers le sud-ouest.
- **Trottoirs** : **béton gris clair** des deux côtés au centre, largeur très variable 1,5 m →
  4 m (s'élargissent en parvis devant les commerces), **bordure béton ≈ 12–15 cm peinte en jaune**
  (interdiction de stationner) sur de longs tronçons côté est. Joints de dilatation tous ≈ 2 m,
  taches d'humidité, mousse dans les joints.
- **Place de la fontaine** : sol en **dalles de basalte irrégulières (opus incertum) gris
  anthracite à joints clairs**, pas en enrobé.
- **Caniveaux** : fil d'eau béton le long de la bordure, grilles avaloirs en fonte ; sur les voies
  secondaires, **caniveau béton en V ou fossé ouvert** côté amont [O partiel, I].
- **Marquage** : passages piétons à bandes blanches (au moins deux, de part et d'autre de la
  place), places de stationnement en épi/créneau tracées en blanc (angles en « L » peints),
  flèches blanches au sol, pas de ligne médiane continue. Rue Amiral Lacaze : places en bataille
  tracées devant l'église.
- **Stationnement** : **forte densité** — file continue de voitures garées le long du côté ouest
  de la rue principale (≈ 1 voiture / 6 m), parking plein devant l'église. Parc typique : petites
  citadines et SUV compacts blancs/gris/rouges, quelques 4×4 anciens, utilitaires blancs.
- **Éclairage** :
  - sur la place : **lampadaires « à l'ancienne » vert sombre `#1E5A45`**, mât fonte ≈ 3,5–4 m,
    lanterne unique ou candélabre à 2–3 lanternes ;
  - ailleurs : crosse « tête de cobra » fixée à ≈ 7 m sur les poteaux électriques.
- **Poteaux et fils** : **réseau aérien partout**. Poteaux bois sombres (≈ 8–9 m) et poteaux béton
  gris, espacés ≈ 30–40 m, un seul côté de rue ; 2 à 4 câbles torsadés noirs de poteau à poteau +
  branchements obliques vers chaque maison ; antennes râteau sur les toits. Détail très présent
  dans presque toutes les vues → à modéliser.
- **Mobilier** : potelets fonte **verts** à tête boule (≈ 0,9 m) autour de la place ; bancs bois
  à piètement métal ; **jardinières maçonnées en basalte** (≈ 1 × 1 × 0,6 m) plantées de
  fleurs ; chaises et tables plastique **rouges** (bar) et **jaunes** (snack) en terrasse,
  parasols jaunes publicitaires ; totems/pupitres d'interprétation du « circuit des cases créoles »
  (panneaux sur deux poteaux bois, ≈ 1,6 m).
- **Signalisation** : panneaux routiers français standard (sens interdit à l'entrée des rues
  latérales, panneau de stationnement), plaques de rue, panneaux directionnels bordeaux à lettres
  claires pour les gîtes/restaurants, enseignes peintes sur bois.
- **Poubelles** : bacs roulants gris/verts individuels sortis devant les portails ; corbeilles de
  rue rares.
- **Arrêts de bus** : la carte Google indique des arrêts (« Cases Créoles » près de la place,
  « Hell-Bourg » plus au nord sur la D48, « Lot Bellevue », « Fond de la Source ») ; l'abri
  lui-même n'a pas été vu → simple poteau + banc par défaut [I].

### 2.2 Rues secondaires (Amiral Lacaze, Olivier Manès, chemin de l'École, rue Sanglier) [O pour Amiral Lacaze, I pour les autres]

Enrobé ≈ 4–5 m, **pas de trottoir** ou un simple accotement herbeux, stationnement longitudinal
sur un côté contre les clôtures, haies taillées en bordure immédiate de chaussée, murs de
soutènement en basalte côté amont.

### 2.3 Impasses résidentielles [I — aucune imagerie]

Par analogie : bande béton ou enrobé dégradé de 3–3,5 m, sans bordure, herbe au centre possible,
se terminant en cour ; clôtures légères, végétation débordante, voitures garées dans les cours.

### 2.4 Vers les anciens thermes [O sur le site, I pour le chemin]

Petite route puis **sentier piéton en descente dans la ravine** (terre battue, feuilles de bambou,
marches en pierre), sous couvert dense. Voir § 5.

---

## 3. Limites de parcelles

Par ordre de fréquence estimée dans le centre :

1. **Muret de basalte** [O] — moellons gris-noir `#4A4B50` à joints ciment clairs `#8E8E88` ou
   pierre sèche ; hauteur **0,5–1,2 m** en clôture, **1,5–3 m** en soutènement côté amont ;
   couronnement plat de 30–40 cm (**praticable par un chat**) ; mousse vert vif `#6E9A3A` et
   petites fougères dans les joints, surtout en pied et côté ombre. Parfois surmonté d'une grille.
2. **Haie taillée** [O] — dense, vert moyen `#4F8A3A`, **1,2–1,8 m** de haut, ≈ 0,8–1 m d'épaisseur,
   taillée au carré, posée sur une bordure béton basse (rue Amiral Lacaze, face à l'église).
3. **Grille en fer forgé / barreaudage** [O] — barreaux verticaux à pointes, **1,5–2 m**, peints
   **vert pâle `#9DB89A`** (Maison Folio), noir, ou brun-rouge ; portail à deux vantaux entre deux
   **piliers maçonnés entièrement recouverts de lierre/ficus rampant** (≈ 2,5 m).
   Portail plein en tôle **rouge-brun `#8A2E2E`** avec barreaux en partie haute près de la place.
4. **Mur béton enduit blanc** [O] — 1–1,5 m, surmonté d'un garde-corps métal blanc à barreaux
   (villa face à La Cazanou), traînées noires d'humidité.
5. **Barrière bois blanche à lattes verticales (piquets)** [P] — 0,9–1,1 m, autour de la villa
   désaffectée et de petits jardins.
6. **Claustra béton ajouré / parpaings ajourés** [O] — mur gris sombre à alvéoles carrées, vu dans
   la ruelle du P'tit Koin Kréol.
7. Grillage simple sur piquets, noyé dans la végétation [I, périphérie].

---

## 4. Jardins et végétation au niveau de la rue

Impression générale : **végétation luxuriante, débordante, humide**. Les jardins de devant sont
plantés serré plutôt qu'engazonnés ; le gazon n'apparaît que dans les grands espaces
(Relais des Cimes, thermes, abords d'équipements).

| Plante | Statut | Note de rendu |
|---|---|---|
| **Fougère arborescente (fanjan)** | [O] très fréquente — jardin Folio, cour du Relais des Cimes, rue Amiral Lacaze | stipe brun fibreux 2–5 m, couronne en parasol de 3–4 m de diamètre ; signature visuelle n° 1 |
| **Bambou géant** | [O] ravine des thermes, lisières | touffes de 10–15 m, chaumes jaunes-verts, tapis de feuilles sèches beiges au sol |
| **Palmiers** (palmiste, cocotier grêle, palmier multipliant) | [O] rue principale, mairie annexe, Relais des Cimes | stipes fins 6–10 m, isolés, dépassant les toits |
| **Araucaria / conifères (cryptomeria, « pin colonnaire »)** | [O] silhouettes derrière les maisons ; forêt de cryptomerias sur les pentes | cône sombre étagé 10–20 m |
| **Filaos** | [O] aux thermes (feuillage plumeux retombant) | |
| **Bananiers** | [O] arrière des cases, ruelle du P'tit Koin Kréol | grandes feuilles déchirées vert clair |
| **Cordylines / dracaenas rouge-pourpre** | [O] devant la Maison Folio | touffes lie-de-vin `#8E2F4A` |
| **Azalées / rhododendrons** | [O] massifs roses et blancs (Relais des Cimes, allée de la mairie) | |
| **Arbuste à fleurs mauves et blanches** (type brunfelsia « hier-aujourd'hui-demain ») | [O] portail Folio | fleurs violet `#7B5BB5` → blanc |
| **Anthuriums, broméliacées, impatiens, bégonias** | [O][P] en pots et massifs d'ombre | rouge vif, rose, orange |
| **Œillets d'Inde / tagètes, zinnias, cannas** | [P] monument aux morts, cimetière | orange `#F08A1C`, jaune, rouge |
| **Arbuste à feuillage jaune-chartreuse taillé en boule** (type duranta doré) | [O] îlots de la place | boule ≈ 1,2 m, `#C9D12E` — très visible |
| **Lierre / ficus rampant** | [O] piliers de portail, murs | |
| **Mousses, lichens, petites fougères** | [O] omniprésents sur basalte, marches, pieds de murs, tôles à l'ombre | |
| Hortensias | [I] attendus (altitude, humidité), non identifiés avec certitude | bleus/roses |
| Chouchou (christophine) en treille, fuchsias, arums, bougainvilliers | [I] typiques de Salazie ; non identifiés nettement sur les vues | le chouchou couvre des treilles et les talus |
| Camélias, daturas, hibiscus | [I] | |

Sol des allées de jardin : **scorie/pouzzolane rouge-brun `#7A3B30`** (jardin Folio, cour
d'entrée), pas de gravier clair. Dallages en basalte. Gazon court vert franc dans les parcs.
Bassins maçonnés à carpes koï (jardin Folio) [P].

Hors village : pentes couvertes d'une **forêt dense vert sombre** continue jusqu'aux remparts,
taches vert clair des bambous et des fougères, plantations régulières de cryptomerias.

---

## 5. Repères à ajuster à la main

Coordonnées : celles marquées (fiche) viennent de la fiche Google Maps ; (≈) sont estimées depuis
la position d'une photo-sphère — **recaler sur l'empreinte OSM la plus proche**.

1. **Maison Folio** — `-21.06529, 55.51828` (fiche ; 20 rue Amiral Lacaze) [P]
   Case bourgeoise XIXᵉ, 1 niveau, ≈ 12 × 9 m, **murs en planches horizontales blanches**,
   **volets et portes vert bouteille** persiennés, soubassement clair, **toit à 4 pans
   gris ardoise (bardeaux/tôle grise)** avec épi de faîtage. Signature : **marquise d'entrée en
   fonte verte de plan semi-circulaire** (6 colonnettes fines, crête ouvragée, couverture
   translucide jaunie) sur **perron de 3 marches en arc de cercle en basalte**. Frises ajourées
   blanches sous les appuis de fenêtre. Deux fauteuils en rotin sur le seuil. Jardin dense
   (fanjans, cordylines pourpres, anthuriums), allées en scorie rouge, **kiosque « guétali »
   et fontaine ronde à vasque** au centre d'une placette dallée dans le jardin, bassin à koï.
   Portail sur rue : grille vert pâle entre piliers couverts de lierre (portail ≈
   `-21.06539, 55.51822` [O]).
2. **Maison Morange — musée des musiques et instruments de l'océan Indien** —
   `-21.06514, 55.51884` (fiche) [P]
   Villa maçonnée, **murs terracotta/orange brûlé `#C96A3D`**, **varangue en avancée polygonale
   portée par de grosses colonnes toscanes blanches** (≈ 3,5 m de haut, Ø ≈ 40 cm),
   entablement et corniche blancs, plafond de varangue blanc lambrissé, **hautes portes-fenêtres à
   volets persiennés crème**, sol de varangue rouge, soubassement gris-bleu, **large emmarchement
   de 5–6 marches en basalte** sur toute la largeur, mains courantes métal saumon, pelouse devant.
3. **Église — Paroisse Saint-Henri** — rue Amiral Lacaze, ≈ `-21.0651, 55.5181` (≈, juste au
   nord du portail Folio, de l'autre côté de la rue) [O][P]
   **Église moderne**, pas une église créole ancienne : grande nef basse sous un **toit à deux pans
   très débordant orange saumon `#E07A4A`** dont les rives descendent presque jusqu'au sol
   (profil en « tente »), **murs en moellons de basalte gris**, contreforts/poteaux obliques
   peints rose-saumon, claustras béton blancs verticaux en façade, petite croix au faîte.
   Intérieur : mur de chœur entièrement en **dalle de verre multicolore** (bleu, rouge, violet).
   **Parking en enrobé devant** (places en bataille), petit local technique rose pâle à porte
   blanche et 4 marches à côté. Un petit oratoire/chapelle en basalte à toit rouge et volets
   rouges, surmonté d'une statue blanche, existe aussi dans le village [P, position inconnue].
4. **Place de la fontaine / La Cazanou** — ≈ `-21.0657, 55.5193` (sphères à
   `-21.06562, 55.51940`) [O]
   Placette ≈ 20 × 15 m en dalles de basalte, **fontaine ronde en basalte** (margelle Ø ≈ 3,5 m,
   haute de ≈ 0,7 m, **statue sombre d'une figure assise au centre**), entourée du bloc
   commercial rouge à galeries blanches (famille B), terrasse de chaises rouges, îlots plantés
   d'arbustes jaune-chartreuse, potelets verts, banc bois, lampadaires verts.
5. **Case-épicerie turquoise** — bord de la place, à l'angle d'une rue en sens interdit [P]
   Petite case ≈ 6 × 4 m, bardage horizontal **turquoise `#3FA596`**, encadrements blancs,
   **volets bleu pétrole**, deux fenêtres-étals avec tablette chantournée blanche chargée de
   fruits, **toit 2 pans en tôle rouge délavée**, lambrequin sous l'égout, socle béton de 2
   marches. Voisine : case jaune d'or à toit rouge et portail vert sombre.
6. **Case rose du P'tit Koin Kréol** — ≈ `-21.06504, 55.51918` [O]
   En retrait de la rue, au fond d'une **ruelle en escalier de pierre moussue (≈ 12 marches)**
   entre deux murs de basalte de 1,5–2,5 m : façade **rose vif**, **volets rouges à écharpe
   blanche en Z**, lambrequin blanc, abri bois jaune à toit tôle le long du mur. Excellent
   « niveau » pour un chat.
7. **Le Relais des Cimes** — `-21.06615, 55.51860` (sphères ≈ `-21.06620, 55.51849`) [O]
   Ensemble hôtel-restaurant : pavillon-restaurant en rez-de-chaussée vitré à **grand toit 4 pans
   en tôle rouge patinée** ; deux ailes R+1 en béton, **jaune d'or et jaune pâle**, coursives à
   garde-corps blancs à croisillons, poteaux blancs cannelés, escalier extérieur droit ; cour
   engazonnée avec **deux grands fanjans**, palmier, massif d'azalées roses. Côté rue : **long
   muret de soutènement en pierre sèche de ≈ 1 m**, haie, voitures garées.
8. **Mairie annexe / agence postale** — `-21.06476, 55.52129` [P uniquement — pas de sphère]
   Côté rue : long bâtiment maçonné sur **soubassement de basalte de ≈ 1 m**, murs gris-bleu pâle,
   **volets persiennés gris-bleu**, rives et tôle **rouge-orangé**, galerie à l'étage avec
   claustra blanc en losanges et lambrequin ; **petit édicule en bois vert pâle** accolé
   (guichet, logo rond rose), grille basse en fer, palmier.
   Côté jardin : pavillon blanc symétrique à **toit 4 pans rouge vif**, attique à panneaux ornés
   de losanges, varangue à balustres blancs ajourés, **allée axiale en tomettes orange bordée de
   basalte**, massifs d'azalées.
9. **Monument aux morts** — au bout d'un parvis en scorie rouge, devant un bâtiment public bas
   blanc et vert ; position à prendre dans OSM (`historic=memorial`) [P]
   **Statue ailée en bronze sombre sur un fût de pierre** (≈ 5 m au total), emmarchement de
   basalte, massifs d'œillets d'Inde orange, drapeau tricolore, bassin rond bleu clair au premier
   plan.
10. **Villa désaffectée Art déco** (ancienne villa/hôtel, associée à la fiche mairie) [P]
    Volume cubique blanc sale à **attique orné de losanges en relief**, toit 4 pans gris,
    murs tachés de noir, **fresque de roses peinte en noir et blanc** sur un angle, volets clos,
    portillon à piquets blancs, herbe haute. Bon lieu « abandonné » à explorer.
11. **Anciens thermes** — `-21.06706, 55.51507` (sphère), sentier depuis ≈ `-21.0669, 55.5177` [O]
    Ruines au fond de la ravine, dans une clairière engazonnée entourée de bambous géants et de
    filaos : **bassin ovale en pierre grise (≈ 6 × 3 m, margelle 0,5 m) avec borne centrale**,
    **cuves/baignoires maçonnées alignées, ruinées**, murs bas de basalte rongés, moussus, piliers
    de pierre isolés de ≈ 2,5 m, bancs-murets, panneaux d'information sur poteaux bois, massifs
    d'azalées. Lumière verte tamisée.
12. **Cimetière paysager** — `-21.06291, 55.51629` (fiche) [P]
    En terrasse à la sortie nord-ouest : tombes basses très fleuries, **croix de bois et de fer
    noires**, bordures de pierre, portail couvert en bois à deux vantaux, **vue frontale sur le
    Piton d'Anchaing**. Fleurs rouges/oranges/roses denses.

---

## 6. Arrière-plan : le cirque

- **Remparts** [O] : visibles depuis **toutes** les rues, sur ≈ 360°. Parois quasi verticales
  s'élevant de ≈ 1 000 m au-dessus du village (jusqu'à ≈ 2 000–2 300 m d'altitude côté
  Bélouve/Piton des Neiges [I pour les altitudes]), **entièrement végétalisées vert sombre
  `#2F5A3A`**, striées de ravines verticales ; quelques pans de roche nue gris-brun. Occupent
  20–35° d'élévation dans le champ de vision : il faut une skybox/heightfield lointain haut.
- **Piton d'Anchaing** [P] : pyramide isolée à sommet aplati au milieu du cirque (≈ 1 350 m [I]),
  vert sombre, visible vers le nord/nord-ouest depuis le cimetière et les points dégagés.
- **Crêtes dentelées** au fond du cirque (direction Piton des Neiges) : roche plus nue,
  gris-violet, souvent coiffées de nuages [P].
- **Cascades** [P] : plusieurs **filets blancs verticaux très fins** sur les remparts boisés
  (3–4 visibles simultanément sur une photo), surtout après la pluie. À rendre comme de minces
  rubans blancs animés, pas comme de grosses chutes.

---

## 7. Atmosphère

- **Lumière** [O] : deux états nets dans les images —
  1. **matin clair** : ciel bleu saturé `#3F7FD0`, cumulus blancs accrochés aux crêtes, soleil
     dur, ombres nettes, couleurs très saturées ;
  2. **temps bouché** : plafond gris-blanc uniforme `#C9CBD0` descendant **en dessous des
     crêtes**, lumière diffuse sans ombres, chaussée mouillée réfléchissante, lointain noyé dans
     la brume à ≈ 300–500 m.
- **Nuages** [O][P] : nappe qui coiffe et coupe le haut des remparts ; écharpes de brume
  accrochées à mi-pente. Cycle typique : dégagé tôt le matin, bouché dès la fin de matinée,
  averses l'après-midi [I pour l'horaire].
- **Fin de journée** [O] : lumière dorée rasante qui n'éclaire plus qu'une bande haute du
  rempart est (jaune-orangé `#D9A53A`) alors que le village est déjà dans l'ombre.
- **Humidité** [O] : mousse, traînées noires sur les murs clairs, tôles tachées, flaques.
- **Sons attendus** [I — aucun n'est observable sur image] : coqs (à toute heure), chiens,
  oiseaux (bulbuls, tisserins « bélier », zoizo blanc, martins), ruissellement des caniveaux et
  torrent dans la ravine des thermes, pluie sur la tôle, cloche de l'église, vent dans les
  bambous (craquements), voitures lentes, voix et musique créole des terrasses le midi.

---

## 8. Ce qui intéresse un chat

- **Chemins hauts** : couronnements de murets de basalte (0,5–1,2 m, 30–40 cm de large,
  continus sur des dizaines de mètres) ; murs de soutènement 1,5–3 m ; dessus de haies taillées
  (non praticable, mais sert de cachette en pied).
- **Toits accessibles** : égout des cases à ≈ 2,8–3,2 m, mais **auvents de varangue et de
  fenêtres à ≈ 2,2–2,5 m**, abris et dépendances en tôle à ≈ 2 m, souvent adossés à un mur ou à
  un talus → chaînes de sauts mur → abri → varangue → toit plausibles. Pentes 30–35° sur tôle
  ondulée (glissant quand il pleut : mécanique de jeu possible).
- **Balcons filants** des commerces à ≈ 3 m, reliés par les contrefiches et les enseignes.
- **Dessous de case** : les cases sur soubassement ont parfois un vide sanitaire ou des marches
  creuses → cachettes [I].
- **Varangues** : fauteuils en rotin, seuils au soleil, pots de fleurs à renverser.
- **Étals** : tablettes de fenêtre de l'épicerie, tourniquets de cartes postales, portants de
  vêtements, tables et chaises de terrasse (dessous = abri).
- **Ruelle en escalier** du P'tit Koin Kréol, sentier des thermes, bassin à koï de la Maison
  Folio (poissons), fontaine de la place (rebord à 0,7 m).
- **Animaux vus** [O] : un **petit chien roux en liberté** traversant la rue Amiral Lacaze devant
  l'église (chiens errants = obstacle crédible). **Aucun chat, coq ou poule visible** sur les
  images consultées ; leur présence (poules et coqs en liberté dans les cours, chats sur les
  murets) est une inférence raisonnable [I].
- **Humains** : touristes à pied en grappes sur la place et les trottoirs du centre, randonneurs
  avec sacs, peu de monde ailleurs.

---

## 9. Résumé « paramètres » pour le générateur

```
route_principale:   largeur 6 m, enrobé noir, trottoirs béton 1.5–4 m, bordure 13 cm jaune par tronçons
rues_secondaires:   4–5 m, sans trottoir ; impasses 3–3.5 m [inféré]
place:              dalles basalte opus incertum, fontaine ronde Ø 3.5 m
case_creole:        7–10 × 5–7 m, égout 3 m, faîtage 5 m, croupe 60 % / pignon 40 %, pente 30–35°
varangue:           50 % des cases, profondeur 1.5–2.5 m, poteaux 10–12 cm blancs, garde-corps en X
lambrequin:         bande 20–30 cm sous l'égout, blanc, motif répété tous 15–20 cm
soubassement:       basalte ou béton 0.3–1.2 m, 3–6 marches
encadrements:       blancs, 10–12 cm ; volets pleins 2 battants, couleur d'accent
toits:              tôle ondulée 100 % ; rouge patiné 40 %, rouge vif 10 %, galva 25 %, ardoise 12 %, blanc 8 %, vert 5 %
murs:               voir palette §1.5 (blanc cassé 25 %, jaunes 20 %, rouge brique 10 %, turquoise/vert d'eau 14 %…)
clotures:           muret basalte 0.5–1.2 m (dominant), haie 1.2–1.8 m, grille 1.5–2 m, mur blanc 1–1.5 m
poteaux:            bois/béton 8–9 m tous les 30–40 m, un côté, câbles aériens + branchements
lampadaires:        place : fonte verte 3.5–4 m à lanterne ; ailleurs crosse sur poteau à 7 m
vegetation:         fanjans (signature), bambous géants en ravine, palmiers isolés, conifères sombres, massifs fleuris denses, mousse partout
voitures:           1 / 6 m le long de la rue principale côté ouest, parking plein devant l'église
ratio_bati:         centre : 35–40 % cases, 15 % commerces à galerie, 45–50 % béton ; périphérie : 70–80 % béton [inféré]
```
