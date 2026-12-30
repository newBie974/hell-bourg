// HUD : nom du lieu, boussole, lieux a decouvrir, mini-carte, aide, mode photo, pause.
// Tout le DOM supplementaire est cree ici (index.html n'est pas modifie).

const CLE = 'hellbourg.lieux.v2';
const R_DECOUVERTE = 18;          // m
const CARTE_PX = 200, CARTE_M = 250;   // diametre a l'ecran / metres couverts
const AIDE = 'ZQSD&nbsp;: marcher · Maj&nbsp;: courir · Espace&nbsp;: sauter · C&nbsp;: s\'asseoir · F&nbsp;: miauler · Molette&nbsp;: zoom<br>'
  + 'Tab&nbsp;: lieux · N&nbsp;: carte · M&nbsp;: son · P&nbsp;: photo · H&nbsp;: aide';

const $ = (id) => document.getElementById(id);
const el = (tag, id, html) => { const e = document.createElement(tag); if (id) e.id = id; if (html) e.innerHTML = html; return e; };
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// distance d'un point a un segment (au carre)
function d2seg(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = ax + dx * t - x, pz = az + dz * t - z;
  return px * px + pz * pz;
}
function dansPoly(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  }
  return c;
}

// ---------------------------------------------------------------- lieux a decouvrir
// Liste fixee (positions locales issues des donnees du monde), dans cet ordre.
const LIEUX = [
  { id: 'folio', nom: 'Maison Folio', x: -111.65, z: 8.18, desc: 'La demeure la plus connue du village, son jardin parfumé et ses varangues.' },
  { id: 'cimetiere', nom: 'Cimetière paysager', x: -379, z: -309, aire: 'cemetery', desc: 'Très fleuri, face au Piton d\'Anchaing.' },
  { id: 'thermes', nom: 'Anciens Thermes de Salazie', x: -459.13, z: 206.46, desc: 'Vestiges de l\'établissement thermal qui lança la villégiature au XIXᵉ siècle.' },
  { id: 'morange', nom: 'Maison Morange', x: -70.38, z: -3.0, desc: 'Villa des années 1940, ancien musée des musiques de l\'océan Indien.' },
  { id: 'barau', nom: 'Maison Barau et son guétali', x: 119, z: -45, desc: 'Son guétali, kiosque d\'où l\'on regardait la rue sans être vu, est protégé.' },
  { id: 'ame', nom: 'L\'Âme de la France', x: 175.26, z: -69.59, desc: 'Monument aux morts en bronze, fondu en 1930, classé en 2004.' },
  { id: 'marthe', nom: 'Villa Marthe', x: -146.37, z: 140.97, desc: 'Restaurant du village.' },
  { id: 'office', nom: 'Office de Tourisme', x: 30.98, z: 31.93, desc: 'Point d\'information, à deux pas de la fontaine.' },
  { id: 'alice', nom: 'Chez Alice', x: -24.23, z: 89.86, desc: 'Restaurant du village.' },
  { id: 'cimes', nom: 'Le Relais des Cimes', x: -103.02, z: 110.96, desc: 'Hôtel-restaurant du bourg.' },
  { id: 'heva', nom: 'Les Jardins d\'Héva', x: 106.24, z: 393.3, desc: 'Hôtel au sud du village.' },
  { id: 'eglise', nom: 'Église Saint-Henri', x: -165.19, z: 21.76, desc: 'L\'église paroissiale d\'Hell-Bourg.' },
  { id: 'fontaine', nom: 'Fontaine de la place', x: 25.53, z: 24.61, desc: 'La fontaine Héva, au cœur du bourg.' },
];

function construireLieux(world) {
  return LIEUX.map((l) => {
    const o = { ...l, poly: null, vu: false };
    if (l.aire) {
      const a = (world.areas || []).find((a) => a.kind === l.aire && a.p?.length > 2);
      if (a) {
        let x = 0, z = 0; for (const q of a.p) { x += q[0]; z += q[1]; }
        o.x = x / a.p.length; o.z = z / a.p.length; o.poly = a.p;
      }
    }
    return o;
  });
}

// ---------------------------------------------------------------- module
export async function init(ctx) {
  const { world } = ctx;
  const hud = $('hud');
  if (!hud) return {};
  const placeEl = $('place'), needle = $('needle'), foundEl = $('found'), toastEl = $('toast'), helpEl = $('help');

  // --- DOM supplementaire ---
  if (needle) needle.innerHTML = '<b>N</b>';
  if (helpEl) helpEl.innerHTML = AIDE;
  const panneau = el('div', 'lieux'); hud.appendChild(panneau);
  const carteBox = el('div', 'carte'); const cv = el('canvas'); carteBox.appendChild(cv); hud.appendChild(carteBox);
  const pauseEl = el('div', 'pause', 'Cliquer pour reprendre'); hud.appendChild(pauseEl);
  const noteEl = el('div', 'note'); hud.appendChild(noteEl);

  // --- lieux ---
  const lieux = construireLieux(world);
  let vus = [];
  try { if (ctx.params?.has('reset')) localStorage.removeItem(CLE); vus = JSON.parse(localStorage.getItem(CLE) || '[]'); } catch { vus = []; }
  if (!Array.isArray(vus)) vus = [];
  for (const l of lieux) l.vu = vus.includes(l.id);
  const nbVus = () => lieux.reduce((n, l) => n + (l.vu ? 1 : 0), 0);
  const majCompteur = () => { if (foundEl) foundEl.innerHTML = `<b>${nbVus()}</b> / ${lieux.length} lieux`; };
  majCompteur();
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(lieux.filter((l) => l.vu).map((l) => l.id))); } catch { /* stockage indisponible */ } };

  // --- toasts (file d'attente) ---
  const file = []; let toastFin = 0, toastActif = false;
  const toast = (petit, grand, desc) => file.push([petit, grand, desc]);
  function majToast(t) {
    if (!toastEl) return;
    if (toastActif && t > toastFin) { toastEl.classList.remove('on'); toastActif = false; toastFin = t + 0.9; }
    if (!toastActif && file.length && t > toastFin) {
      const [petit, grand, desc] = file.shift();
      toastEl.innerHTML = `<small>${esc(petit)}</small>${esc(grand)}` + (desc ? `<span>${esc(desc)}</span>` : '');
      toastEl.classList.add('on'); toastActif = true; toastFin = t + (desc ? 5 : 4);
    }
  }
  let noteFin = 0;
  const note = (txt) => { noteEl.textContent = txt; noteEl.classList.add('on'); noteFin = performance.now() + 1600; };
  addEventListener('hb:son', (e) => note(e.detail?.muet ? 'Son coupé' : 'Son rétabli'));

  // --- voies et points nommes (pour #place) ---
  const voies = (world.ways || []).filter((w) => w.name && w.p?.length > 1).map((w) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const q of w.p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    return { nom: w.name, p: w.p, x0, x1, z0, z1 };
  });
  const EXCLUS = new Set(['highway:bus_stop', 'place:village', 'tourism:yes', 'highway:milestone']);
  const points = (world.pois || []).filter((p) => p.name && !EXCLUS.has(p.kind));
  function lieuCourant(x, z, actuel) {
    let best = null, bd = 14 * 14, dAct = 1e9;
    for (const w of voies) {
      if (x < w.x0 - 20 || x > w.x1 + 20 || z < w.z0 - 20 || z > w.z1 + 20) continue;
      let d = 1e9;
      for (let i = 1; i < w.p.length; i++) d = Math.min(d, d2seg(x, z, w.p[i - 1][0], w.p[i - 1][1], w.p[i][0], w.p[i][1]));
      if (w.nom === actuel) dAct = Math.min(dAct, d);
      if (d < bd) { bd = d; best = w.nom; }
    }
    // hysteresis : on garde la voie actuelle tant qu'elle est proche et qu'une autre n'est pas nettement plus pres
    if (actuel && dAct < 18 * 18 && Math.sqrt(dAct) < Math.sqrt(bd) + 5) return actuel;
    if (best) return best;
    let bp = null, dp = 1e9; bd = 25 * 25;
    for (const p of points) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (p.name === actuel) dp = Math.min(dp, d);
      if (d < bd) { bd = d; bp = p.name; }
    }
    if (actuel && dp < 30 * 30 && Math.sqrt(dp) < Math.sqrt(bd) + 5) return actuel;
    return bp || '';
  }
  let placeNom = '', placeCand = '', placeCandT = 0, placeSwap = 0, placeAttente = null;

  // --- panneau des lieux ---
  let panneauOuvert = false; const lignes = new Map();
  function construirePanneau() {
    lignes.clear();
    panneau.innerHTML = '<h2>Lieux à découvrir</h2>';
    const ul = el('ul');
    for (const l of lieux) {
      const li = el('li', null, `<i>${l.vu ? '✓' : '↑'}</i><div><span>${esc(l.nom)}</span>${l.desc ? `<small>${esc(l.desc)}</small>` : ''}</div><em></em>`);
      if (l.vu) li.className = 'vu'; else lignes.set(l.id, { l, fl: li.firstChild, d: li.lastChild });
      ul.appendChild(li);
    }
    panneau.appendChild(ul);
    panneau.appendChild(el('p', 'src', '<a href="/sources" target="_blank" rel="noopener">Histoire des lieux et sources</a>'));
  }
  function majPanneau(cat) {
    for (const r of lignes.values()) {
      const dx = r.l.x - cat.pos.x, dz = r.l.z - cat.pos.z, d = Math.hypot(dx, dz);
      // cap de la cible (horaire depuis le nord) moins cap de la camera (= -camYaw)
      r.fl.style.transform = `rotate(${(Math.atan2(dx, -dz) + cat.camYaw).toFixed(2)}rad)`;
      r.d.textContent = d < 950 ? Math.round(d / 5) * 5 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km';
    }
  }
  function basculerPanneau() {
    panneauOuvert = !panneauOuvert;
    if (panneauOuvert) { construirePanneau(); if (ctx.cat) majPanneau(ctx.cat); }
    panneau.classList.toggle('on', panneauOuvert); grande.classList.toggle('on', panneauOuvert);
    if (panneauOuvert && ctx.cat) dessinerGrande(ctx.cat);
  }

  // --- mini-carte ---
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = cv.height = CARTE_PX * dpr;
  let g = cv.getContext('2d');
  const ortho = new Image(); let orthoOk = false;
  ortho.onload = () => { orthoOk = true; };
  ortho.onerror = () => console.warn('[hud] ortho_overview.jpg introuvable : mini-carte sans fond');
  ortho.src = (world.base || '/world/') + 'ortho_overview.jpg';
  const MW = world.meta?.width || 1400, MH = world.meta?.height || 1200;
  const LARG = { secondary: 2.4, tertiary: 2.2, residential: 1.8, unclassified: 1.8, service: 1.3 };
  let carteVisible = true;
  function tracer(p, cx, cz, R) {
    let ouvert = false;
    g.beginPath();
    for (let i = 0; i < p.length; i++) {
      const dedans = Math.abs(p[i][0] - cx) < R && Math.abs(p[i][1] - cz) < R;
      if (!dedans) { ouvert = false; continue; }
      if (!ouvert) { if (i > 0) { g.moveTo(p[i - 1][0], p[i - 1][1]); g.lineTo(p[i][0], p[i][1]); } else g.moveTo(p[i][0], p[i][1]); ouvert = true; }
      else g.lineTo(p[i][0], p[i][1]);
    }
    g.stroke();
  }
  function fondCarte(cx, cz, R) {
    if (orthoOk) { g.imageSmoothingQuality = 'high'; g.drawImage(ortho, -MW / 2, -MH / 2, MW, MH); g.fillStyle = 'rgba(12,18,15,.2)'; g.fillRect(-MW / 2, -MH / 2, MW, MH); }
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = 'rgba(130,200,230,.8)'; g.lineWidth = 2.4;
    for (const w of world.water || []) tracer(w.p, cx, cz, R);
    for (const w of world.ways || []) {
      const l = LARG[w.kind];
      g.strokeStyle = l ? 'rgba(244,239,230,.66)' : 'rgba(244,239,230,.42)'; g.lineWidth = (l || 1) * 1.5;
      g.setLineDash(l ? [] : [3, 3]);
      tracer(w.p, cx, cz, R);
    }
    g.setLineDash([]);
  }
  function fleche(G, e) {
    G.scale(e, e);
    G.beginPath(); G.moveTo(0, -8); G.lineTo(5.5, 6); G.lineTo(0, 3); G.lineTo(-5.5, 6); G.closePath();
    G.fillStyle = '#f4efe6'; G.strokeStyle = 'rgba(20,24,22,.9)'; G.lineWidth = 1.4; G.fill(); G.stroke();
  }
  // Mini-carte facon GTA : elle tourne avec la camera (avant camera = haut), chat fixe au centre.
  function dessinerCarte(cat) {
    const S = CARTE_PX * dpr, k = S / CARTE_M, cx = cat.pos.x, cz = cat.pos.z, a = cat.camYaw;
    const ca = Math.cos(a), sa = Math.sin(a);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#1b2a22'; g.fillRect(0, 0, S, S);
    // metres du monde -> pixels : translation sur le chat, echelle, rotation de camYaw autour du centre
    g.setTransform(k * ca, k * sa, -k * sa, k * ca, S / 2 - k * (cx * ca - cz * sa), S / 2 - k * (cx * sa + cz * ca));
    fondCarte(cx, cz, CARTE_M * 0.72 + 60);
    g.setTransform(1, 0, 0, 1, 0, 0);
    // assombrissement du bord pour la lisibilite
    const gr = g.createRadialGradient(S / 2, S / 2, S * 0.34, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(10,14,12,0)'); gr.addColorStop(1, 'rgba(10,14,12,.6)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // lieux : points ; hors champ -> petite fleche sur le bord
    const bord = S / 2 - 9 * dpr;
    for (const l of lieux) {
      const wx = (l.x - cx) * k, wz = (l.z - cz) * k;
      let px = wx * ca - wz * sa, pz = wx * sa + wz * ca; const d = Math.hypot(px, pz);
      if (d > bord) {
        if (l.vu) continue;
        px *= bord / d; pz *= bord / d;
        g.save(); g.translate(S / 2 + px, S / 2 + pz); g.rotate(Math.atan2(px, -pz)); g.scale(dpr, dpr);
        g.beginPath(); g.moveTo(0, -5); g.lineTo(4, 3.5); g.lineTo(-4, 3.5); g.closePath();
        g.fillStyle = '#e7b04a'; g.strokeStyle = 'rgba(20,24,22,.85)'; g.lineWidth = 1; g.fill(); g.stroke(); g.restore();
        continue;
      }
      g.beginPath(); g.arc(S / 2 + px, S / 2 + pz, (l.vu ? 2.4 : 3.8) * dpr, 0, 6.2832);
      if (l.vu) { g.fillStyle = 'rgba(244,239,230,.55)'; g.fill(); }
      else { g.fillStyle = '#e7b04a'; g.fill(); g.lineWidth = 1.2 * dpr; g.strokeStyle = 'rgba(20,24,22,.85)'; g.stroke(); }
    }
    // N sur le bord, dans la direction du nord vrai
    const rn = S / 2 - 12 * dpr;
    g.font = `600 ${11 * dpr}px ui-sans-serif,system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(12,16,14,.8)'; g.fillStyle = '#f4efe6';
    g.strokeText('N', S / 2 + sa * rn, S / 2 - ca * rn); g.fillText('N', S / 2 + sa * rn, S / 2 - ca * rn);
    // chat au centre : cap du chat relatif a la camera (avant chat = (sin yaw, cos yaw))
    g.translate(S / 2, S / 2); g.rotate(Math.PI - cat.yaw + a); fleche(g, dpr);
  }

  // Grande carte (avec le panneau des lieux) : nord en haut, tout le village, fond mis en cache.
  const GK = 0.4;                                    // px ecran par metre -> 560 x 480
  const gc = el('canvas'); gc.width = MW * GK * dpr; gc.height = MH * GK * dpr;
  gc.style.width = MW * GK + 'px'; gc.style.height = MH * GK + 'px';
  const grande = el('div', 'grandecarte'); grande.appendChild(gc); hud.appendChild(grande);
  const g2 = gc.getContext('2d'); let fond = null;
  function dessinerGrande(cat) {
    const k = GK * dpr, W = gc.width, H = gc.height;
    if (!fond || (orthoOk && !fond.ok)) {
      fond = document.createElement('canvas'); fond.width = W; fond.height = H; fond.ok = orthoOk;
      const G = g; g = fond.getContext('2d');
      g.fillStyle = '#1b2a22'; g.fillRect(0, 0, W, H);
      g.setTransform(k, 0, 0, k, W / 2, H / 2); fondCarte(0, 0, 1e6); g = G;
    }
    g2.setTransform(1, 0, 0, 1, 0, 0); g2.drawImage(fond, 0, 0);
    g2.font = `italic ${12 * dpr}px "Iowan Old Style",Palatino,Georgia,serif`; g2.textBaseline = 'middle';
    const boites = [], hl = 14 * dpr;
    const libre = (x0, x1, y) => x0 > 2 && x1 < W - 2 && !boites.some((b) => x0 < b[1] && x1 > b[0] && Math.abs(y - b[2]) < hl);
    for (const l of lieux) {
      const px = W / 2 + l.x * k, pz = H / 2 + l.z * k;
      g2.beginPath(); g2.arc(px, pz, (l.vu ? 2.6 : 4) * dpr, 0, 6.2832);
      g2.fillStyle = l.vu ? 'rgba(244,239,230,.6)' : '#e7b04a'; g2.fill(); g2.lineWidth = 1.2 * dpr; g2.strokeStyle = 'rgba(20,24,22,.85)'; g2.stroke();
      // etiquette : a droite, sinon a gauche, sinon decalee verticalement (evite les chevauchements)
      const lw = g2.measureText(l.nom).width, m = 7 * dpr;
      let pose = null;
      for (const dy of [0, -hl, hl, -2 * hl, 2 * hl, 3 * hl]) {
        for (const droite of [true, false]) {
          const x0 = droite ? px + m : px - m - lw;
          if (libre(x0, x0 + lw, pz + dy)) { pose = [x0, pz + dy]; break; }
        }
        if (pose) break;
      }
      if (!pose) pose = [px + m, pz];
      boites.push([pose[0] - 4, pose[0] + lw + 4, pose[1]]);
      g2.textAlign = 'left'; g2.lineWidth = 3 * dpr; g2.strokeStyle = 'rgba(12,16,14,.78)'; g2.fillStyle = l.vu ? 'rgba(244,239,230,.7)' : '#f4efe6';
      g2.strokeText(l.nom, pose[0], pose[1]); g2.fillText(l.nom, pose[0], pose[1]);
    }
    g2.translate(W / 2 + cat.pos.x * k, H / 2 + cat.pos.z * k); g2.rotate(Math.PI - cat.yaw); fleche(g2, dpr * 1.1);
  }

  // --- touches ---
  let photo = false, aideManuelle = false, aideFin = 0, demarre = false, cable = false;
  function touche(code) {
    if (code === 'Tab' || code === 'KeyL') basculerPanneau();
    else if (code === 'KeyN') { carteVisible = !carteVisible; carteBox.classList.toggle('off', !carteVisible); placeEl?.classList.toggle('seul', !carteVisible); }
    else if (code === 'KeyH') { aideManuelle = true; helpEl?.classList.toggle('off'); }
    else if (code === 'KeyP') { photo = !photo; hud.classList.toggle('photo', photo); }
  }
  addEventListener('keydown', (e) => { if (e.code === 'Tab') e.preventDefault(); });

  // --- boucle ---
  let tPlace = 0, tCarte = 0, tLieux = 0, tPan = 0, dernierYaw = 1e9;
  function update(dt, t, c) {
    const cat = c.vol || c.cat, input = c.input;      // en survol, la carte et la boussole suivent la camera
    if (!cat) return;
    if (!cable && input) {
      cable = true;
      const avantK = input.onKey; input.onKey = (code) => { avantK && avantK(code); touche(code); };
      const avantL = input.onLock; input.onLock = (v) => { avantL && avantL(v); pauseEl.classList.toggle('on', !v && !input.touch); };
    }
    if (!demarre) {
      if (hud.hidden) return;
      demarre = true; aideFin = t + 12;
    }
    if (!aideManuelle && t > aideFin && helpEl && !helpEl.classList.contains('off')) helpEl.classList.add('off');
    if (noteFin && performance.now() > noteFin) { noteEl.classList.remove('on'); noteFin = 0; }
    majToast(t);

    // boussole : le N se place vers le nord vrai (-z) par rapport a la camera
    if (needle && Math.abs(cat.camYaw - dernierYaw) > 0.002) { dernierYaw = cat.camYaw; needle.style.transform = `rotate(${cat.camYaw.toFixed(3)}rad)`; }

    const x = cat.pos.x, z = cat.pos.z;
    // decouvertes (4 Hz) — meme en mode photo
    if (t > tLieux && !c.vol) {
      tLieux = t + 0.25;
      for (const l of lieux) {
        if (l.vu) continue;
        let pres = (l.x - x) ** 2 + (l.z - z) ** 2 < R_DECOUVERTE * R_DECOUVERTE;
        if (!pres && l.poly) {
          pres = dansPoly(x, z, l.poly);
          for (let i = 0, j = l.poly.length - 1; !pres && i < l.poly.length; j = i++) pres = d2seg(x, z, l.poly[j][0], l.poly[j][1], l.poly[i][0], l.poly[i][1]) < 36;
        }
        if (!pres) continue;
        l.vu = true; sauver(); majCompteur();
        toast('Lieu découvert', l.nom, l.desc);
        if (nbVus() === lieux.length) toast('Tous les lieux découverts', 'Hell-Bourg n\'a plus de secret');
        if (panneauOuvert) { construirePanneau(); majPanneau(cat); }
      }
    }
    if (photo) return;

    // nom du lieu (4 Hz, avec temporisation pour ne pas clignoter)
    if (t > tPlace && placeEl) {
      tPlace = t + 0.25;
      const n = lieuCourant(x, z, placeNom);
      if (n !== placeCand) { placeCand = n; placeCandT = t; }
      if (placeCand !== placeNom && placeAttente === null && t - placeCandT > (placeCand ? 0.5 : 1.5)) {
        placeAttente = placeCand; placeSwap = t + (placeNom ? 0.6 : 0); placeEl.style.opacity = 0;
      }
    }
    if (placeAttente !== null && t > placeSwap) {
      placeNom = placeAttente; placeAttente = null; placeEl.textContent = placeNom; placeEl.style.opacity = placeNom ? 1 : 0;
    }
    if (panneauOuvert && t > tPan) { tPan = t + 0.15; majPanneau(cat); dessinerGrande(cat); }
    if (carteVisible && t > tCarte) { tCarte = t + 1 / 12; dessinerCarte(cat); }
  }

  return {
    update, lieux,
    reinitialiser() { for (const l of lieux) l.vu = false; sauver(); majCompteur(); if (panneauOuvert) construirePanneau(); },
  };
}
