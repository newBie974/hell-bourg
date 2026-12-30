// Visite guidee : la camera va toute seule d'un souvenir a l'autre et affiche sa phrase. Rien a diriger.
// Pour ceux qui veulent voir sans jouer. Ne touche pas a la progression du joueur (rien n'est « ramasse »).
import * as THREE from 'three';
import { FIN_VISITE, LIEUX_VISITE, generique } from './souvenirs-textes.js';

const ORDRE = ['chapeau', 'cafe', 'feu', 'grains', 'mercredi', 'chaises', 'jouets', 'chats', 'terre', 'chapelet'];
const RECUL = { terre: 1.05, chaises: 2.3, mercredi: 1.9, feu: 1.6, chapeau: 1.5, chapelet: 1.4 };      // metres ; 1,25 par defaut (les objets sont petits)
const CLAIR = 1.55;      // les gros plans sont souvent a l'ombre des arbres : on ouvre l'exposition
const DUREE = 8.5, lisse = (k) => k * k * (3 - 2 * k);

export async function init(ctx) {
  const { world } = ctx, S = window.__souvenirs;
  if (!S?.items?.length) return {};
  const fixe = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const p = new THREE.Vector3(), cible = new THREE.Vector3();
  const proxy = { pos: p, sitting: false, speed: 0, onGround: false, cy: 0, get yaw() { return this.cy + Math.PI; }, get camYaw() { return this.cy; } };

  // distance d'un point au bati le plus proche (negatif : a l'interieur) ; sert a poser la camera du cote degage
  const polys = world.buildings.map((b) => b.p).filter((q) => q && q.length >= 3);
  function degagement(x, z) {
    let d = 1e9, dedans = false;
    for (const q of polys) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of q) { x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); z0 = Math.min(z0, s[1]); z1 = Math.max(z1, s[1]); }
      if (x < x0 - 12 || x > x1 + 12 || z < z0 - 12 || z > z1 + 12) continue;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
        const a = q[j], b = q[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
        if ((b[1] > z) !== (a[1] > z) && x < (a[0] - b[0]) * (z - b[1]) / (a[1] - b[1]) + b[0]) dedans = !dedans;
      }
    }
    return dedans ? -d : d;
  }
  const cap = (x, z, r, prefere) => {      // angle (autour de la verticale) ou placer la camera, a r metres du sujet
    let best = prefere ?? 0, score = -1e9;
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, c = Math.min(degagement(x + Math.sin(a) * r, z + Math.cos(a) * r), degagement(x + Math.sin(a) * r * 0.5, z + Math.cos(a) * r * 0.5), 6);
      const s = c - (prefere != null ? Math.abs(Math.atan2(Math.sin(a - prefere), Math.cos(a - prefere))) * 1.2 : 0); if (s > score) { score = s; best = a; } }
    return best;
  };
  const sol = (x, z) => world.heightAt(x, z);
  // angle d'ou le sujet se voit sans feuillage ni meuble devant : on lance des rayons du sujet vers la camera
  const rayon = new THREE.Raycaster(), o3 = new THREE.Vector3(), d3 = new THREE.Vector3(), touches = [];
  function libre(x, y, z, a, r, haut, propre) {      // distance libre le long de la visee (r si rien ne gene)
    const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; o3.set(x, y, z); d3.set(px - x, haut, pz - z); const L = d3.length(); d3.divideScalar(L);
    rayon.set(o3, d3); rayon.near = 0.12; rayon.far = L + 0.4; let m = L + 0.4;
    ctx.scene.traverseVisible((ob) => { if ((!ob.isMesh && !ob.isInstancedMesh) || ob === propre || ob.name === 'sky' || ob.material?.depthWrite === false) return; touches.length = 0; try { ob.raycast(rayon, touches); } catch { return; } for (const h of touches) if (h.distance < m) m = h.distance; });
    return m;
  }
  function angleDegage(x, y, z, r, haut, vise, prefere, balai, propre) {
    let best = prefere ?? 0, score = -1e9;
    for (let k = 0; k < 20; k++) { const a = (prefere ?? 0) + k / 20 * Math.PI * 2;
      if (Math.min(degagement(x + Math.sin(a) * r, z + Math.cos(a) * r), degagement(x + Math.sin(a) * r * 0.5, z + Math.cos(a) * r * 0.5)) < 0.35) continue;
      const L = Math.hypot(r, haut - vise) + 0.4, m = Math.min(libre(x, y + vise, z, a, r, haut - vise, propre), libre(x, y + vise, z, a - balai / 2, r, haut - vise, propre), libre(x, y + vise, z, a + balai / 2, r, haut - vise, propre)) / L;
      const ecart = prefere != null ? Math.abs(Math.atan2(Math.sin(a - prefere), Math.cos(a - prefere))) : 0, sc = Math.min(m, 1) * 10 - ecart * 0.6;
      if (sc > score) { score = sc; best = a; } }
    return best;
  }

  // ---- les plans : { lieu, titre, texte, duree, pose(k) -> [px, py, pz, tx, ty, tz] } ----
  const plans = [];
  const tourner = (x, y, z, r, haut, vise, a0, balai, lieu, titre, texte, duree = DUREE, clair = 1) => plans.push({ lieu, titre, texte, duree, clair, pose: (k) => {
    if (typeof a0 === 'function') a0 = a0();      // angle choisi au dernier moment, quand le decor autour du sujet est charge
    const a = a0 + (fixe ? 0 : (k - 0.5) * balai), d = r * (1 - 0.12 * (fixe ? 0.5 : k)), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    return [px, Math.max(y + haut, sol(px, pz) + 0.3), pz, x, y + vise, z];
  } });
  const sujet = (id, lieu) => { const i = S.items.find((q) => q.id === id); if (!i) return; const r = RECUL[id] || 1.25, n = S.pos?._case?.n, dansCour = n && !['chapeau', 'chapelet'].includes(id), haut = 0.42 + r * 0.24, balai = 0.6;
    tourner(i.x, i.y, i.z, r, haut, 0.14, () => angleDegage(i.x, i.y, i.z, r, haut, 0.14, dansCour ? Math.atan2(n[0], n[1]) : null, balai, i.mesh), balai, lieu, i.titre, i.texte, DUREE, CLAIR); };
  const centre = (ids) => { const L = S.items.filter((i) => ids.includes(i.id)); return L.length ? [L.reduce((s, i) => s + i.x, 0) / L.length, L.reduce((s, i) => s + i.y, 0) / L.length, L.reduce((s, i) => s + i.z, 0) / L.length] : null; };

  const fontaine = ctx.cat?.pos ? [ctx.cat.pos.x, sol(ctx.cat.pos.x, ctx.cat.pos.z), ctx.cat.pos.z] : [20, sol(20, 18), 18];
  tourner(fontaine[0], fontaine[1], fontaine[2], 34, 24, 3, 3.6, 0.45, LIEUX_VISITE.place, LIEUX_VISITE.titre, LIEUX_VISITE.intro, 6.5);
  sujet('chapeau', LIEUX_VISITE.place);
  const cour = centre(['cafe', 'feu', 'grains', 'mercredi', 'chaises', 'jouets', 'chats', 'terre']);
  if (cour) { const n = S.pos?._case?.n; tourner(cour[0], cour[1], cour[2], 13, 8, 0.6, cap(cour[0], cour[2], 13, n ? Math.atan2(n[0], n[1]) : null), 0.5, LIEUX_VISITE.case, '', '', 5, 1.25); }
  for (const id of ['cafe', 'feu', 'grains', 'mercredi', 'chaises', 'jouets', 'chats', 'terre']) sujet(id, LIEUX_VISITE.case);
  const chap = S.items.find((i) => i.id === 'chapelet');
  if (chap) { tourner(chap.x, chap.y, chap.z, 26, 10, 4, cap(chap.x, chap.z, 26), 0.4, LIEUX_VISITE.eglise, '', '', 5); sujet('chapelet', LIEUX_VISITE.eglise); }
  if (S.banc) { const b = S.banc, a = b.rot, c = Math.cos(a), sn = Math.sin(a), fx = sn, fz = c;
    const vx = b.x + c * 1.25 + sn * 0.05, vz = b.z - sn * 1.25 + c * 0.05, vy = b.y;      // le vase, a cote du banc
    // le bouquet d'abord, de pres ; puis la camera recule, monte, et decouvre le cirque
    tourner(vx, vy, vz, 1.25, 0.86, 0.6, () => angleDegage(vx, vy, vz, 1.25, 0.86, 0.6, a + 0.5, 0.7, null), 0.7, LIEUX_VISITE.cimetiere, '', LIEUX_VISITE.banc, 10, 1.15);
    plans.push({ lieu: LIEUX_VISITE.cimetiere, titre: '', texte: '', duree: 10, fin: true, pose: (k) => { const e = lisse(k), m = lisse(Math.min(1, Math.max(0, (k - 0.3) / 0.7)));
      return [vx - fx * (1.5 + e * 6.5) + c * 0.5 * (1 - e), vy + 0.85 + e * 7.5, vz - fz * (1.5 + e * 6.5) - sn * 0.5 * (1 - e), vx + fx * 30 * m, vy + 0.62 + m * 22, vz + fz * 30 * m]; } }); }

  // ---- interface ----
  const ui = document.createElement('div'); ui.id = 'visite'; ui.hidden = true;
  ui.innerHTML = '<div class="haut"><span class="lieu"></span><span class="pas"></span><button type="button" class="suivant">Suivant</button><button type="button" class="quitter">Quitter la visite</button></div>'
    + '<div class="texte" role="status"><b></b><p></p></div>'
    + '<div class="fin">' + generique(FIN_VISITE) + '<span class="gb"><button type="button" class="revoir">Revoir la visite</button><button type="button" class="jouer">Entrer dans le village</button><a href="/credits.html">Crédits</a></span></div>';
  document.body.appendChild(ui);
  const q = (s) => ui.querySelector(s), elTexte = q('.texte');
  const nbSouv = plans.filter((s) => s.titre && s !== plans[0]).length;

  let actif = false, n = 0, t = 0, trans = null, fini = false;
  const expo0 = ctx.renderer.toneMappingExposure; let expo = 1;
  const pose = new Float32Array(6), de = new Float32Array(6), vers = new Float32Array(6);
  function afficher() {
    const s = plans[n]; q('.lieu').textContent = s.lieu || '';
    const rang = plans.slice(0, n + 1).filter((x) => x.titre && x !== plans[0]).length;
    q('.pas').textContent = s.titre && s !== plans[0] ? rang + ' sur ' + nbSouv : '';
    q('.texte b').textContent = s.titre || ''; q('.texte p').textContent = s.texte || '';
    elTexte.classList.toggle('on', !!(s.titre || s.texte));
  }
  function aller(k) {
    if (k >= plans.length) { terminer(); return; }
    de.set(pose); vers.set(plans[k].pose(0));
    const d = Math.hypot(vers[0] - de[0], vers[2] - de[2]);
    trans = { t: 0, T: Math.min(Math.max(d / 38, 1.4), 6.5), d }; n = k; t = 0; elTexte.classList.remove('on');
  }
  function terminer() { fini = true; ui.classList.add('fini'); elTexte.classList.remove('on'); }
  function demarrer() {
    if (!plans.length) return;
    actif = true; fini = false; n = 0; t = 0; trans = null; ui.hidden = false; ui.classList.remove('fini', 'direct');
    document.documentElement.classList.add('visite'); document.exitPointerLock?.();
    S.fleurir?.(S.items.length);                         // le bouquet complet, le temps de la visite
    pose.set(plans[0].pose(0)); ctx.vol = proxy; afficher();
  }
  function arreter() {
    actif = false; ui.hidden = true; document.documentElement.classList.remove('visite');
    S.fleurir?.(null); ctx.vol = null; ctx.freeCam = null; ctx.renderer.toneMappingExposure = expo0; expo = 1;
  }
  const suivant = () => { if (!actif || fini) return; if (trans) { trans.t = trans.T; return; } aller(n + 1); };
  q('.suivant').addEventListener('click', (e) => { e.stopPropagation(); suivant(); });
  q('.quitter').addEventListener('click', (e) => { e.stopPropagation(); arreter(); });
  q('.jouer').addEventListener('click', (e) => { e.stopPropagation(); arreter(); });
  q('.revoir').addEventListener('click', (e) => { e.stopPropagation(); demarrer(); });
  ui.addEventListener('click', (e) => { if (e.target.closest('button, a')) return; if (fini) ui.classList.add('direct'); else suivant(); });
  addEventListener('keydown', (e) => { if (!actif) return; if (['Space', 'ArrowRight', 'Enter'].includes(e.code)) { e.preventDefault(); suivant(); } else if (e.code === 'Escape') arreter(); });

  function update(dt) {
    if (!actif) return;
    const input = ctx.input; if (input) { input.look.x = input.look.y = input.wheel = 0; input.jumpPressed = input.sitPressed = input.meowPressed = false; }
    if (trans) {
      trans.t += dt; const k = Math.min(1, trans.t / trans.T), e = lisse(k);
      for (let i = 0; i < 6; i++) pose[i] = de[i] + (vers[i] - de[i]) * e;
      if (trans.d > 18) { pose[1] += Math.min(trans.d * 0.3, 70) * Math.sin(Math.PI * e); pose[1] = Math.max(pose[1], sol(pose[0], pose[2]) + 2.5); }      // on passe par-dessus les toits
      if (k >= 1) { trans = null; afficher(); }
    } else if (!fini || plans[n].fin) {
      t += dt; const s = plans[n]; pose.set(s.pose(Math.min(1, t / s.duree)));
      if (t >= s.duree && !fini) aller(n + 1);
    }
    const veut = trans && trans.d > 18 ? 1 : (plans[n].clair || 1); expo += (veut - expo) * Math.min(1, dt * 1.6); ctx.renderer.toneMappingExposure = expo0 * expo;
    p.set(pose[0], pose[1], pose[2]); cible.set(pose[3], pose[4], pose[5]);
    proxy.cy = Math.atan2(-(pose[3] - pose[0]), -(pose[5] - pose[2]));
    ctx.freeCam = { p, t: cible };
  }
  return { update, demarrer, arreter, get actif() { return actif; }, plans: plans.length };
}
