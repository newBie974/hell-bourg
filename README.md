<div align="center">

<a href="https://hell-bourg.aymericelie-dijoux.workers.dev"><img src="web/public/apercu.jpg" alt="Hell-Bourg, la balade du chat : un village créole de La Réunion à parcourir à hauteur de chat" width="100%"></a>

# Hell-Bourg, la balade du chat

**Un village créole de La Réunion, reconstruit en 3D à partir de données ouvertes.<br>On s'y promène dans le navigateur, à hauteur de chat.**

[![Jouer](https://img.shields.io/badge/▶_Jouer-dans_le_navigateur-1f7a4d?style=for-the-badge)](https://hell-bourg.aymericelie-dijoux.workers.dev)
[![Visite guidée](https://img.shields.io/badge/Visite_guidée-sans_jouer-1d4e8f?style=for-the-badge)](https://hell-bourg.aymericelie-dijoux.workers.dev/?visite)

![Licence MIT](https://img.shields.io/badge/licence-MIT-b8322a)
![three.js](https://img.shields.io/badge/three.js-0.188-222)
![Sans installation](https://img.shields.io/badge/installation-aucune-222)
![Mobile](https://img.shields.io/badge/mobile-oui-222)

</div>

<a href="https://hell-bourg.aymericelie-dijoux.workers.dev"><img src="docs/readme/chat.jpg" alt="Le chat dans la rue du Général de Gaulle, face aux remparts du cirque de Salazie" width="100%"></a>

## En deux mots

Hell-Bourg est un village du cirque de Salazie, à 930 m d'altitude, classé parmi les Plus Beaux Villages de France. Ce projet le reconstruit : le relief au mètre près, les rues, l'emprise et la hauteur de chaque bâtiment viennent des données de l'IGN et d'OpenStreetMap. Le reste (façades, jardins, mobilier) est généré dans le style des cases créoles.

Aucun téléchargement, aucun compte : on ouvre le lien et on marche.

## Ce qu'on peut y faire

| | |
|---|---|
| **Se promener** | Marcher, courir, sauter sur les murets, grimper sur les toits, miauler. Au clavier ou au toucher. |
| **Retrouver treize lieux** | Maison Folio, guétali de la villa Barau, fontaine d'Héva, anciens thermes, cimetière paysager… |
| **Suivre la visite guidée** | La caméra parcourt seule le village, pour ceux qui ne veulent pas jouer. |
| **Survoler** | Le village et les remparts du cirque vus du ciel. |
| **Lire** | Vingt-cinq pages sourcées sur le village, ses lieux, ses légendes et son histoire. |

<table>
<tr>
<td width="33%"><a href="https://hell-bourg.aymericelie-dijoux.workers.dev/lieux/maison-folio"><img src="web/public/lieux/img/folio.jpg" alt="Le jardin de la Maison Folio"></a><br><sub><b>Maison Folio</b>, case créole et jardin</sub></td>
<td width="33%"><a href="https://hell-bourg.aymericelie-dijoux.workers.dev/lieux/cimetiere-paysager"><img src="web/public/lieux/img/cimetiere.jpg" alt="Le cimetière paysager"></a><br><sub><b>Cimetière paysager</b>, face au piton d'Anchaing</sub></td>
<td width="33%"><a href="https://hell-bourg.aymericelie-dijoux.workers.dev/lieux/ame-de-la-france"><img src="web/public/lieux/img/ame.jpg" alt="Le monument L'Âme de la France"></a><br><sub><b>L'Âme de la France</b>, la statue dynamitée</sub></td>
</tr>
<tr>
<td><a href="https://hell-bourg.aymericelie-dijoux.workers.dev/lieux/fontaine-de-la-place"><img src="web/public/lieux/img/fontaine.jpg" alt="La place de la fontaine"></a><br><sub><b>La place</b> et la fontaine d'Héva</sub></td>
<td><a href="https://hell-bourg.aymericelie-dijoux.workers.dev/lieux/villa-barau-guetali"><img src="web/public/lieux/img/barau.jpg" alt="Le guétali de la villa Barau"></a><br><sub><b>Le guétali</b>, pour voir sans être vu</sub></td>
<td><a href="https://hell-bourg.aymericelie-dijoux.workers.dev/lieux/eglise"><img src="web/public/lieux/img/eglise.jpg" alt="L'église de Hell-Bourg"></a><br><sub><b>L'église</b>, trois fois rebâtie</sub></td>
</tr>
</table>

<sub>Toutes les images viennent du jeu. Ce ne sont pas des photographies.</sub>

## Légendes et histoires

Le site raconte aussi le cirque : [la légende du Voile de la Mariée](https://hell-bourg.aymericelie-dijoux.workers.dev/histoires/voile-de-la-mariee), [Héva et Anchaing](https://hell-bourg.aymericelie-dijoux.workers.dev/histoires/heva-et-anchaing), [la statue qui fit scandale](https://hell-bourg.aymericelie-dijoux.workers.dev/histoires/statue-dynamitee), [le poète Auguste Lacaussade](https://hell-bourg.aymericelie-dijoux.workers.dev/histoires/lacaussade)… Chaque page distingue la légende du fait attesté et [cite ses sources](https://hell-bourg.aymericelie-dijoux.workers.dev/sources).

## Lancer en local

```bash
git clone https://github.com/newBie974/hell-bourg.git
cd hell-bourg/web
npm install
npm run dev        # http://localhost:5174
```

<details>
<summary>Commandes du jeu</summary>

ZQSD ou flèches : se déplacer · Maj : courir · Alt : marcher lentement · Espace : sauter · C : s'asseoir · F : miauler · souris : caméra · molette : zoom · N : mini-carte · Tab : lieux · M : son · P : photo · H : aide

</details>

<details>
<summary>Paramètres d'URL utiles</summary>

`?auto` entre directement · `?visite` lance la visite guidée · `?at=x,z,cap` choisit le point de départ (mètres locaux) · `?low` / `?high` force la qualité · `?nopost` coupe le post-traitement · `?dpr=1` fixe la résolution

</details>

<details>
<summary>Tests, pages de texte, déploiement</summary>

```bash
node tests/parcours.mjs        # 49 parcours, ordinateur et téléphone
npm run pages                  # régénère les pages de texte depuis web/contenu/*.json
npm run deploy                 # construit et publie sur Cloudflare (npx wrangler login une fois)
```

</details>

## D'où vient le monde

`pipeline/build_world.py` reconstruit tout `web/public/world/` à partir de données ouvertes (téléchargements mis en cache dans `pipeline/cache/`) :

| Élément | Source |
|---|---|
| Relief au mètre, hauteur des bâtiments et des arbres | IGN LiDAR HD (MNT, MNH) — Licence Ouverte 2.0 |
| Remparts du cirque (20 km) | IGN RGE ALTI |
| Couleur du sol, des toits, du couvert végétal | IGN BD ORTHO (20 cm) |
| Emprises des bâtiments, rues, sentiers, murs, cours d'eau, lieux nommés | OpenStreetMap (ODbL) |

Formes, hauteurs et couleurs de toit viennent des données. Les façades (bardage, volets, varangues, lambrequins), les jardins et le mobilier sont générés d'après des observations du village (`docs/reference-visuelle.md`) : ils sont plausibles, pas des copies des maisons réelles.

```bash
python3 pipeline/build_world.py     # numpy, scipy, Pillow ; curl pour les téléchargements
```

Crédits détaillés : `web/public/credits.html` et `web/public/assets/CREDITS.md`.

## Sous le capot

- **three.js** et **Vite**, sans moteur de jeu ni dépendance lourde.
- **Un monde fabriqué par script** : `pipeline/build_world.py` télécharge les données et régénère tout le village.
- **Deux niveaux de qualité** : textures allégées et rendu simplifié sur téléphone.
- **Site statique** servi par Cloudflare, pages de texte générées à la construction.

## Contribuer

Une erreur sur un lieu, une date, une légende ? [Ouvrez un ticket](https://github.com/newBie974/hell-bourg/issues) ou proposez une correction : les textes sont dans `web/contenu/`. Les idées et les corrections de code sont bienvenues aussi.

Si le projet vous plaît, une ⭐ aide d'autres curieux à le trouver.

## Licence

Le code est sous licence [MIT](LICENSE). Les textes (souvenirs, hommage, pages sur le village, les lieux et les légendes) ne sont pas couverts : tous droits réservés. Les données et ressources de tiers gardent leurs propres licences, listées dans les [crédits](https://hell-bourg.aymericelie-dijoux.workers.dev/credits).

Projet indépendant, sans lien avec la commune de Salazie ni les établissements cités.

<div align="center">
<sub>Conçu et réalisé par <a href="https://aymeric.dijoux.dev">Aymeric Dijoux</a>. Hell-Bourg est mon village de cœur.</sub>
</div>
