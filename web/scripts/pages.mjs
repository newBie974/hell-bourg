// Fabrique les pages de texte du site (une par lieu, plus le village et le cirque), le plan du site et robots.txt.
// Les textes sont dans contenu/lieux.json ; tout se corrige la-bas, puis : npm run pages
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url)), WEB = join(ICI, '..'), PUB = join(WEB, 'public');
const SITE = (process.env.SITE || 'https://hell-bourg.dijoux.dev').replace(/\/$/, '');
const { maj, pages: TEXTES } = JSON.parse(readFileSync(join(WEB, 'contenu/lieux.json'), 'utf8'));

// adresse de chaque page, nom court, point d'arrivee dans le jeu (x, z, cap) et legende de l'image
const PLAN = [
  { id: 'hell-bourg', chemin: 'visiter-hell-bourg', nom: 'Visiter Hell-Bourg', genre: 'village', img: 'hell-bourg', alt: 'La place de la fontaine de Hell-Bourg vue du ciel, dans la reconstitution 3D.' },
  { id: 'salazie', chemin: 'cirque-de-salazie', nom: 'Le cirque de Salazie', genre: 'village', img: 'salazie', alt: 'Le cimetière de Hell-Bourg et les remparts du cirque de Salazie, dans la reconstitution 3D.' },
  { id: 'folio', chemin: 'lieux/maison-folio', nom: 'Maison Folio', at: [-118.1, 10.9, 1.96] },
  { id: 'morange', chemin: 'lieux/maison-morange', nom: 'Maison Morange', at: [-84.2, 10.8, 2.36] },
  { id: 'barau', chemin: 'lieux/villa-barau-guetali', nom: 'Villa Barau et son guétali', at: [125.5, -42.3, -1.96] },
  { id: 'thermes', chemin: 'lieux/anciens-thermes', nom: 'Anciens thermes', at: [-459.1, 228.5, 3.14] },
  { id: 'eglise', chemin: 'lieux/eglise', nom: 'Église', at: [-149.5, 15.3, -1.18] },
  { id: 'cimetiere', chemin: 'lieux/cimetiere-paysager', nom: 'Cimetière paysager', at: [-379, -287, 3.14] },
  { id: 'ame', chemin: 'lieux/ame-de-la-france', nom: 'L’Âme de la France', at: [181.7, -66.9, -1.96] },
  { id: 'fontaine', chemin: 'lieux/fontaine-de-la-place', nom: 'Fontaine de la place', at: [22.9, 18.1, 0.39] },
  { id: 'office', chemin: 'lieux/office-de-tourisme', nom: 'Office de tourisme', at: [33.7, 25.5, -0.39] },
  { id: 'marthe', chemin: 'lieux/villa-marthe', nom: 'Villa Marthe', at: [-146.4, 134, 0] },
  { id: 'alice', chemin: 'lieux/chez-alice', nom: 'Chez Alice', at: [-31.2, 89.9, 1.57] },
  { id: 'cimes', chemin: 'lieux/relais-des-cimes', nom: 'Le Relais des Cimes', at: [-103, 104, 0] },
  { id: 'heva', chemin: 'lieux/jardins-d-heva', nom: 'Les Jardins d’Héva', at: [106.2, 415.3, 3.14] },
];
// les recits (legendes et histoires) : contenu/histoires.json ; l'image, quand il y en a une, est une vue du jeu en rapport
const FH = join(WEB, 'contenu/histoires.json'), HIST = existsSync(FH) ? JSON.parse(readFileSync(FH, 'utf8')).pages : [];
const IMG_H = { 'heva-et-anchaing': ['fontaine', 'La statue d’Héva sur la fontaine de la place de Hell-Bourg, dans la reconstitution 3D.'], zitte: ['cimetiere', 'Le cimetière paysager de Hell-Bourg, dans la reconstitution 3D.'], lacaussade: ['salazie', 'Le cimetière de Hell-Bourg face au cirque de Salazie, dans la reconstitution 3D.'], 'cyclone-1948': ['thermes', 'Les vestiges des anciens thermes de Hell-Bourg, dans la reconstitution 3D.'], 'statue-dynamitee': ['ame', 'Le monument L’Âme de la France à Hell-Bourg, dans la reconstitution 3D.'], 'noms-du-cirque': ['hell-bourg', 'Le centre de Hell-Bourg vu du ciel, dans la reconstitution 3D.'] };
const ACCUEIL_H = { id: '_histoires', chemin: 'legendes-et-histoires', nom: 'Légendes et histoires', genre: 'village' };
const PLAN_H = HIST.map((t) => ({ id: t.id, chemin: 'histoires/' + t.id, nom: t.nom, genre: 'histoire', nature: t.nature, img: IMG_H[t.id]?.[0] || null, alt: IMG_H[t.id]?.[1] }));
TEXTES.push(...HIST);
// les randonnees : contenu/randonnees.json (ids prefixes pour ne pas croiser ceux des lieux)
const FR = join(WEB, 'contenu/randonnees.json'), RANDO = (existsSync(FR) ? JSON.parse(readFileSync(FR, 'utf8')).pages : []).map((t) => ({ ...t, id: 'rando-' + t.id, slug: t.id, nature: 'randonnée' }));
const ACCUEIL_R = { id: '_randos', chemin: 'randonnees', nom: 'Randonnées au départ de Hell-Bourg', genre: 'village' };
const PLAN_R = RANDO.map((t) => ({ id: t.id, chemin: 'randonnees/' + t.slug, nom: t.nom, genre: 'histoire', nature: t.nature, acc: ACCUEIL_R, img: null }));
PLAN_H.forEach((q) => { q.acc = ACCUEIL_H; });
TEXTES.push(...RANDO);
const ETIQ = { 'légende': 'Légende', 'randonnée': 'Randonnée' };
const AVIS_R = '<p><em>Cette page ne remplace ni une carte ni une fiche de randonnée. À La Réunion, les sentiers ferment souvent après les pluies ou un éboulis : vérifiez l’état du sentier le jour même auprès de l’ONF ou de l’office de tourisme, partez tôt et emportez de l’eau.</em></p>';
const ech = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const typo = (t) => ech(t).replace(/ ([:;!?»])/g, '&nbsp;$1').replace(/« /g, '«&nbsp;').replace(/'/g, '’');
const url = (p) => SITE + '/' + p.chemin;

const CSS = `:root{--chaux:#f6f3ea;--planche:#e9e4d6;--tole:#b3352b;--tole-ombre:#8f271f;--volet:#1f7a4d;--volet-ombre:#17603c;--encre:#26282a;--bleu:#1d4f8f}
*{box-sizing:border-box}html{background:var(--chaux)}
body{margin:0;color:var(--encre);background:var(--chaux);font:18px/1.65 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;-webkit-text-size-adjust:100%}
.toit{height:40px;background:repeating-linear-gradient(90deg,var(--tole) 0 7px,#c9463b 7px 10px,var(--tole) 10px 14px,var(--tole-ombre) 14px 18px)}
.frise{height:34px;margin-bottom:-34px;position:relative;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='34' height='34'%3E%3Cpath fill='%23fffdf6' fill-rule='evenodd' d='M0 0h34v7c-4 1-7 4-8 9-1 6-4 12-9 17C12 28 9 22 8 16 7 11 4 8 0 7zM17 11a3.4 3.4 0 100 6.800 3.400 3.400 0 000-6.800z'/%3E%3C/svg%3E") repeat-x;filter:drop-shadow(0 2px 1.500px rgba(0,0,0,.3))}
.nav{max-width:760px;margin:0 auto;padding:58px 24px 0;font:600 15px/1.3 "Avenir Next","Gill Sans","Trebuchet MS",sans-serif}
.nav a{color:var(--encre);text-decoration:underline;text-decoration-color:var(--tole);text-decoration-thickness:2px;text-underline-offset:4px}
.nav span{opacity:.55;margin:0 .45em}
main{max-width:760px;margin:0 auto;padding:22px 24px 40px}
h1{font:700 clamp(38px,8vw,60px)/1 "Bodoni 72","Bodoni 72 Oldstyle",Didot,"Bodoni MT",Georgia,serif;letter-spacing:-.012em;margin:0 0 .35em;text-wrap:balance}
.genre{display:inline-block;margin:0 0 14px;padding:5px 12px 4px;background:var(--bleu);color:#fff;border:2px solid #fff;outline:2px solid var(--bleu);border-radius:3px;font:600 14px/1.2 "Avenir Next","Gill Sans","Trebuchet MS",sans-serif}
.liste{list-style:none;margin:1.4em 0;padding:0}.liste li{padding:18px 0;border-top:1px solid var(--planche)}.liste a{font:700 25px/1.2 "Bodoni 72","Bodoni 72 Oldstyle",Didot,"Bodoni MT",Georgia,serif;color:var(--encre);text-decoration-color:var(--tole);text-decoration-thickness:2px;text-underline-offset:4px}.liste p{margin:.35em 0 0}.liste small{font:600 13px/1 "Avenir Next","Gill Sans","Trebuchet MS",sans-serif;color:var(--tole);margin-left:.6em}
.chapo{font-size:21px;line-height:1.5;margin:0 0 1.2em;text-wrap:pretty}
figure{margin:0 -24px 1.6em}figure img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:#2b3a30}
figcaption{font:13px/1.4 "Avenir Next","Gill Sans","Trebuchet MS",sans-serif;opacity:.7;padding:8px 24px 0}
h2{font:700 27px/1.15 "Bodoni 72","Bodoni 72 Oldstyle",Didot,"Bodoni MT",Georgia,serif;margin:1.6em 0 .45em}
p{margin:0 0 1em;text-wrap:pretty}
main>p,main section>p,.liste p{text-align:justify;hyphens:auto;-webkit-hyphens:auto}
.jeu p,.genre{text-align:left;hyphens:manual}
.reperes{margin:1.6em 0;padding:16px 20px;background:#fffdf6;border:2px solid var(--encre);border-radius:2px}
.reperes div{display:grid;grid-template-columns:minmax(110px,30%) 1fr;gap:4px 16px;padding:5px 0;border-top:1px solid var(--planche)}
.reperes div:first-child{border-top:0}.reperes dt{font:600 14px/1.5 "Avenir Next","Gill Sans","Trebuchet MS",sans-serif}.reperes dd{margin:0;font-size:16px;line-height:1.45}
dl{margin:0}
.jeu{margin:2em 0;padding:22px 22px 24px;background:var(--bleu);color:#fff;border:2px solid #fff;outline:2px solid var(--bleu);border-radius:3px}
.jeu h2{margin:0 0 .3em;color:#fff}.jeu p{margin:0 0 1em;font-size:17px}
.btn{display:inline-block;font:600 17px/1 "Avenir Next","Gill Sans","Trebuchet MS",sans-serif;color:#fff;text-decoration:none;padding:17px 22px 16px;margin:0 10px 10px 0;border:3px solid var(--volet-ombre);border-radius:2px;background:repeating-linear-gradient(180deg,var(--volet) 0 7px,var(--volet-ombre) 7px 9px);text-shadow:0 1px 2px rgba(0,0,0,.45);box-shadow:0 4px 0 var(--volet-ombre)}
.btn:active{transform:translateY(4px);box-shadow:none}
.btn.clair{color:var(--encre);background:#fffdf6;border:2px solid var(--encre);box-shadow:0 4px 0 var(--encre);text-shadow:none}
:is(a,.btn):focus-visible{outline:3px solid #f2c14e;outline-offset:3px}
.autres{list-style:none;margin:.6em 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.autres a{display:block;height:100%;padding:11px 14px;background:#fffdf6;border:2px solid var(--encre);border-radius:2px;color:var(--encre);text-decoration:none;font:600 15px/1.25 "Avenir Next","Gill Sans","Trebuchet MS",sans-serif}
.autres a:hover{border-color:var(--tole)}
.sources{font-size:14.5px;line-height:1.5;opacity:.85}.sources ul{margin:.3em 0 0;padding-left:1.2em}.sources a{color:inherit;overflow-wrap:anywhere}
footer{background:#2b2d2f;color:#e9e6dc;font:13px/1.6 "Avenir Next","Gill Sans","Trebuchet MS",sans-serif;padding:20px 24px 28px;margin-top:30px}
footer div{max-width:712px;margin:0 auto}footer a{color:inherit}
@media (min-width:820px){figure{margin-left:0;margin-right:0}figcaption{padding-left:0}}`;

function page(p, t) {
  const hist = p.genre === 'histoire', village = p.genre === 'village' || hist, lien = p.at ? `/?at=${p.at.join(',')}` : '/', image = p.img === null ? null : (p.img || p.id);
  const autres = PLAN.filter((q) => q.id !== p.id), recits = PLAN_H.filter((q) => q.id !== p.id), randos = PLAN_R.filter((q) => q.id !== p.id), rando = p.nature === 'randonnée';
  const fil = [{ nom: 'Hell-Bourg, la balade du chat', u: SITE + '/' }, ...(hist ? [{ nom: p.acc.nom, u: url(p.acc) }] : village ? [] : [{ nom: 'Visiter Hell-Bourg', u: url(PLAN[0]) }]), { nom: p.nom, u: url(p) }];
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: fil.map((f, i) => ({ '@type': 'ListItem', position: i + 1, name: f.nom, item: f.u })) },
    { '@context': 'https://schema.org', ...(hist ? { '@type': 'Article', headline: p.nom, inLanguage: 'fr', about: { '@type': 'Place', name: 'Hell-Bourg, Salazie, La Réunion' } } : { '@type': village ? 'TouristDestination' : 'TouristAttraction', name: p.id === 'hell-bourg' ? 'Hell-Bourg' : p.id === 'salazie' ? 'Cirque de Salazie' : p.nom }), description: t.description, url: url(p), ...(image ? { image: `${SITE}/lieux/img/${image}.jpg` } : {}),
      ...(p.id === 'hell-bourg' || hist ? {} : { containedInPlace: { '@type': 'Place', name: p.id === 'salazie' ? 'La Réunion' : 'Hell-Bourg, Salazie, La Réunion' } }) },
  ];
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${ech(t.titre_seo)}</title>
<meta name="description" content="${ech(t.description)}">
<link rel="canonical" href="${url(p)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Hell-Bourg, la balade du chat">
<meta property="og:title" content="${ech(t.titre_seo)}">
<meta property="og:description" content="${ech(t.description)}">
<meta property="og:url" content="${url(p)}">
<meta property="og:image" content="${image ? `${SITE}/lieux/img/${image}.jpg` : `${SITE}/apercu.jpg`}">
<meta property="og:locale" content="fr_FR">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="64x64" href="/icone-64.png">
<link rel="apple-touch-icon" href="/icone-180.png">
<meta name="theme-color" content="#b3352b">
<style>${CSS}</style>
${ld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
</head>
<body>
<div class="toit"></div><div class="frise"></div>
<nav class="nav" aria-label="Fil d’Ariane"><a href="/">Hell-Bourg, la balade du chat</a>${hist ? `<span>›</span><a href="/${p.acc.chemin}">${p.acc.nom}</a>` : village ? '' : `<span>›</span><a href="/${PLAN[0].chemin}">Visiter Hell-Bourg</a>`}</nav>
<main>
${hist ? `<p class="genre">${ETIQ[p.nature] || 'Histoire'}</p>` : ''}<h1>${typo(p.id === 'hell-bourg' ? 'Visiter Hell-Bourg' : p.id === 'salazie' ? 'Le cirque de Salazie' : p.nom)}</h1>
<p class="chapo">${typo(t.chapo)}</p>
${image ? `<figure><img src="/lieux/img/${image}.jpg" width="1200" height="675" alt="${ech(p.alt || `${p.nom}, à Hell-Bourg, dans la reconstitution 3D du village.`)}"><figcaption>Vue tirée de la reconstitution 3D du village. Ce n’est pas une photographie.</figcaption></figure>` : ''}
${t.sections.map((s) => `<h2>${typo(s.titre)}</h2>\n${s.paragraphes.map((x) => `<p>${typo(x)}</p>`).join('\n')}`).join('\n')}
${rando ? AVIS_R : ''}
${['marthe', 'alice', 'cimes', 'heva', 'office'].includes(p.id) ? '<p><em>Ouverture, carte et services changent : vérifiez-les auprès de l’établissement ou de l’office de tourisme avant de vous déplacer.</em></p>' : ''}
${t.reperes?.length ? `<dl class="reperes">${t.reperes.map((r) => `<div><dt>${typo(r.label)}</dt><dd>${typo(r.valeur)}</dd></div>`).join('')}</dl>` : ''}
<section class="jeu">
<h2>${village ? 'Parcourir le village en 3D' : 'Y aller dans la balade en 3D'}</h2>
<p>${village ? 'Le village a été reconstitué à partir du relief et du plan réels. On s’y promène à hauteur de chat, dans le navigateur, sans rien installer.' : `${typo(p.nom)} fait partie des treize lieux à retrouver dans la reconstitution du village. Le lien vous dépose juste à côté.`}</p>
<a class="btn" href="${lien}">${village ? 'Entrer dans le village' : 'M’y déposer'}</a><a class="btn clair" href="/?visite">Suivre la visite guidée</a>
</section>
${randos.length ? `<h2>${rando ? 'Autres randonnées' : 'Randonnées au départ de Hell-Bourg'}</h2>
<ul class="autres">${randos.map((q) => `<li><a href="/${q.chemin}">${typo(q.nom)}</a></li>`).join('')}</ul>` : ''}
${recits.length ? `<h2>${hist && !rando ? 'Autres légendes et histoires' : 'Légendes et histoires'}</h2>
<ul class="autres">${recits.map((q) => `<li><a href="/${q.chemin}">${typo(q.nom)}</a></li>`).join('')}</ul>` : ''}
<h2>${village ? 'Les lieux du village' : 'Autres lieux de Hell-Bourg'}</h2>
<ul class="autres">${autres.map((q) => `<li><a href="/${q.chemin}">${typo(q.nom)}</a></li>`).join('')}</ul>
${t.sources?.length ? `<section class="sources"><h2>Sources</h2><p>Texte rédigé pour ce site à partir des pages suivantes, consultées en ${ech(maj)}.</p><ul>${t.sources.map((s) => `<li><a href="${ech(s.url)}" rel="nofollow noopener">${typo(s.titre)}</a></li>`).join('')}</ul></section>` : ''}
</main>
<footer><div>Hell-Bourg, la balade du chat. Projet indépendant, sans lien avec la commune ni les établissements cités. Les images viennent de la reconstitution 3D : façades, jardins et mobilier y sont en partie générés et ne représentent pas fidèlement les lieux réels. <a href="https://github.com/newBie974/hell-bourg" rel="noopener">Projet open source, code sur GitHub</a>. <a href="/credits">Crédits et sources des données</a>.</div></footer>
</body>
</html>
`;
}

let n = 0;
for (const p of [...PLAN, ...PLAN_H, ...PLAN_R]) {
  const t = TEXTES.find((x) => x.id === p.id); if (!t) { console.warn('pas de texte pour', p.id); continue; }
  const f = join(PUB, p.chemin + '.html'); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, page(p, t)); n++;
}
if (PLAN_H.length) {      // la page qui rassemble les recits
  const t = { titre_seo: 'Légendes et histoires de Hell-Bourg et de Salazie', description: 'Le Voile de la Mariée, Héva et Anchaing, le bandit Zitte, la statue dynamitée : les légendes et les histoires de Hell-Bourg et du cirque de Salazie.',
    chapo: 'Le cirque de Salazie se raconte autant qu’il se visite. Voici ses légendes et quelques histoires vraies, chacune avec ses sources.', sections: [], sources: [] };
  let h = page(ACCUEIL_H, t).replace(/<figure>.*?<\/figure>\n?/s, '').replace('<section class="jeu">', `<ul class="liste">${PLAN_H.map((q) => `<li><a href="/${q.chemin}">${typo(q.nom)}</a><small>${q.nature === 'légende' ? 'Légende' : 'Histoire'}</small><p>${typo(TEXTES.find((x) => x.id === q.id).chapo)}</p></li>`).join('')}</ul>\n<section class="jeu">`);
  h = h.replace(/<h2>Légendes et histoires<\/h2>\n<ul class="autres">.*?<\/ul>\n/s, '');
  h = h.replace('<section class="jeu">', '<p><em>Chaque récit distingue la légende du fait attesté et donne ses sources en bas de page. <a href="/sources">Toutes les sources du site</a>.</em></p>\n<section class="jeu">');
  writeFileSync(join(PUB, ACCUEIL_H.chemin + '.html'), h); n++;
}
if (PLAN_R.length) {      // la page qui rassemble les randonnees
  const t = { titre_seo: 'Randonnées au départ de Hell-Bourg (Salazie)', description: 'Source Manouilh, Bélouve, Trou de Fer, Cap Anglais, Piton des Neiges : les randonnées au départ de Hell-Bourg, avec distances, durées et sources.',
    chapo: 'Hell-Bourg est le point de départ de plusieurs sentiers du cirque de Salazie, de la promenade de deux heures à la montée vers le Piton des Neiges. Les voici, de la plus courte à la plus engagée, chacune avec ses sources.', sections: [], sources: [] };
  const rep = (x, l) => (x.reperes || []).find((r) => r.label.toLowerCase().startsWith(l))?.valeur;
  let h = page(ACCUEIL_R, t).replace(/<figure>.*?<\/figure>\n?/s, '').replace('<section class="jeu">', `${AVIS_R}\n<ul class="liste">${PLAN_R.map((q) => { const x = TEXTES.find((y) => y.id === q.id); const m = (rep(x, 'niv') || '').replace(/\s*\([^)]*\)/g, '').replace(/\s*;\s*/g, ' ; ').trim(); return `<li><a href="/${q.chemin}">${typo(q.nom)}</a>${m ? `<small>${typo(m)}</small>` : ''}<p>${typo(x.chapo)}</p></li>`; }).join('')}</ul>\n<section class="jeu">`);
  h = h.replace(/<h2>Randonnées au départ de Hell-Bourg<\/h2>\n<ul class="autres">.*?<\/ul>\n/s, '');
  writeFileSync(join(PUB, ACCUEIL_R.chemin + '.html'), h); n++;
}
{                         // la page qui rassemble toutes les sources, page par page
  const SRC = { id: '_sources', chemin: 'sources', nom: 'Sources', genre: 'village' };
  const tous = [...PLAN, ...PLAN_H, ...PLAN_R], uniques = new Set(tous.flatMap((q) => (TEXTES.find((x) => x.id === q.id)?.sources || []).map((s) => s.url)));
  const t = { titre_seo: 'Sources des textes sur Hell-Bourg et Salazie', description: 'Toutes les sources consultées pour rédiger les pages de ce site sur Hell-Bourg et le cirque de Salazie, classées page par page.',
    chapo: `Les textes de ce site ont été rédigés à partir de ${uniques.size} pages publiques, consultées en ${maj}, puis relus fait par fait. Les voici, classées par page.`, sections: [], sources: [] };
  const corps = `<p>Chaque texte a été écrit pour ce site, sans reprendre les phrases des sources. Un fait qui n’était pas confirmé par deux sources a été retiré ; quand les sources se contredisent, la page le dit. Les légendes sont racontées comme des légendes. Une erreur ? Les textes se corrigent : signalez-la sur <a href="https://github.com/newBie974/hell-bourg/issues" rel="noopener">GitHub</a> ou écrivez à l’auteur depuis la page des <a href="/credits">crédits</a>.</p>
<p>Les données du village en 3D (plan, relief, textures, sons) ont leurs propres sources et licences, détaillées dans les <a href="/credits">crédits</a>.</p>
${tous.map((q) => { const x = TEXTES.find((y) => y.id === q.id); return x?.sources?.length ? `<section class="sources"><h2><a href="/${q.chemin}">${typo(q.nom)}</a></h2><ul>${x.sources.map((s) => `<li><a href="${ech(s.url)}" rel="nofollow noopener">${typo(s.titre)}</a></li>`).join('')}</ul></section>` : ''; }).join('\n')}`;
  const h = page(SRC, t).replace(/<figure>.*?<\/figure>\n?/s, '').replace('<section class="jeu">', corps + '\n<section class="jeu">');
  writeFileSync(join(PUB, 'sources.html'), h); n++;
}
const jour = new Date().toISOString().slice(0, 10);
writeFileSync(join(PUB, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[{ chemin: '' }, ...PLAN, ...(PLAN_H.length ? [ACCUEIL_H, ...PLAN_H] : []), ...(PLAN_R.length ? [ACCUEIL_R, ...PLAN_R] : []), { chemin: 'sources' }, { chemin: 'credits' }].map((p) => `  <url><loc>${SITE}/${p.chemin}</loc><lastmod>${jour}</lastmod></url>`).join('\n')}\n</urlset>\n`);
// robots.txt : tout est ouvert, y compris aux robots des moteurs IA (nommes pour lever toute ambiguite)
const IA = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'CCBot', 'MistralAI-User'];
writeFileSync(join(PUB, 'robots.txt'), `User-agent: *\nAllow: /\n\n${IA.map((r) => `User-agent: ${r}\nAllow: /\n`).join('\n')}\nSitemap: ${SITE}/sitemap.xml\n`);
// llms.txt : resume du site pour les moteurs IA (format llmstxt.org)
const T = (id) => TEXTES.find((x) => x.id === id);
const ligne = (p) => `- [${p.nom}](${url(p)}): ${T(p.id)?.description || ''}`;
writeFileSync(join(PUB, 'llms.txt'), `# Hell-Bourg, la balade du chat

> Visite virtuelle en 3D du village de Hell-Bourg (commune de Salazie, cirque de Salazie, île de La Réunion), jouable dans le navigateur, avec des pages de texte sourcées sur le village, le cirque et treize lieux.

Le village est reconstitué à partir du relief (IGN) et du plan (OpenStreetMap) réels. On s'y promène à hauteur de chat, on peut le survoler, ou suivre une visite guidée. Site en français, gratuit, sans inscription. Projet indépendant, sans lien avec la commune ni les établissements cités. Les images du site viennent de la reconstitution 3D, ce ne sont pas des photographies ; les façades, jardins et mobilier y sont en partie générés.

## La visite en 3D

- [Entrer dans le village](${SITE}/): la balade libre, au clavier ou au toucher
- [Visite guidée](${SITE}/?visite): la caméra parcourt seule le village, sans jouer

## Le village et le cirque

${PLAN.filter((p) => p.genre === 'village').map(ligne).join('\n')}

## Les lieux de Hell-Bourg

${PLAN.filter((p) => p.genre !== 'village').map(ligne).join('\n')}

${PLAN_H.length ? `## Légendes et histoires\n\n${PLAN_H.map(ligne).join('\n')}\n\n` : ''}${PLAN_R.length ? `## Randonnées au départ de Hell-Bourg\n\n${PLAN_R.map(ligne).join('\n')}\n\n` : ''}## Optional

- [Sources des textes, page par page](${SITE}/sources)
- [Code source, licence MIT (GitHub)](https://github.com/newBie974/hell-bourg)
- [Crédits et sources des données](${SITE}/credits): licences, auteurs des modèles et textures, ce qui est réel et ce qui est généré
- [Plan du site](${SITE}/sitemap.xml)
`);
// liste des pages pour l'accueil (index.html l'inclut tel quel)
writeFileSync(join(WEB, 'contenu/liens.html'), PLAN.map((p) => `<a href="/${p.chemin}">${typo(p.nom)}</a>`).join('\n'));
console.log(n + ' pages, sitemap.xml, robots.txt, llms.txt');
