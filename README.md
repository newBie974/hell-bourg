# Hell-Bourg — la balade du chat

Visite en 3D du village de Hell-Bourg (cirque de Salazie, La Réunion) dans la peau d'un chat, dans le navigateur.

## Lancer

```bash
cd web
npm install
npm run dev        # http://localhost:5174
```

Paramètres d'URL utiles : `?auto` (entre directement), `?at=x,z,cap` (position de départ en mètres locaux), `?sky=gamrig|kloofendal_misty_morning`, `?nopost` (sans post-traitement), `?dpr=1` (résolution).

## Commandes

ZQSD / flèches : se déplacer · Maj : courir · Alt : marcher lentement · Espace : sauter (on peut grimper sur les murets, les varangues et les toits) · C : s'asseoir · F : miauler · souris : caméra · molette : zoom · N : mini-carte · Tab : lieux · M : son · P : mode photo · H : aide.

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

## Déployer

Le site est servi par Cloudflare (site statique, `web/wrangler.jsonc`) :

```bash
cd web
npx wrangler login   # une seule fois
npm run deploy
```

En ligne : https://hell-bourg.aymericelie-dijoux.workers.dev

## Licence

Le code est sous licence [MIT](LICENSE). Les textes (souvenirs, hommage, pages sur le village, les lieux et les légendes) ne sont pas couverts : tous droits réservés. Les données et ressources de tiers gardent leurs propres licences, listées dans les crédits.
