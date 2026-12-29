// Eglise Saint-Henri de Hell-Bourg, modelee a la main d'apres photos (reference visuelle seulement) :
// grande halle moderne sous un toit de tole a deux pans tres plats, murs de moellons de basalte, claustras blancs,
// rives et poteaux de beton peint kaki, croix au faitage du pignon d'entree (cote parking), grand vitrail en dalle de
// verre au pignon du choeur, calvaire blanc dans l'enclos. Emprise et hauteurs : OpenStreetMap + LiDAR IGN.
import * as THREE from 'three';
import { hex, rng } from './kit.js';

const ID = 67032139;

function claustraTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = rng(4217);
  g.fillStyle = '#e6e4db'; g.fillRect(0, 0, S, S);
  // treillis de beton irregulier : mailles sombres decoupees en eclats par des barrettes obliques
  const n = 8, cs = S / n; g.fillStyle = '#131416';
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * cs, y = j * cs, m = 5, a = [x + m, y + m], b = [x + cs - m, y + m], d = [x + cs - m, y + cs - m], e = [x + m, y + cs - m];
    const t1 = 0.25 + R() * 0.5, t2 = 0.25 + R() * 0.5, horiz = R() < 0.5, w = 4;
    const poly = (pts) => { g.beginPath(); pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
    if (horiz) { const l = [a[0], a[1] + (e[1] - a[1]) * t1], r = [b[0], b[1] + (d[1] - b[1]) * t2]; poly([a, b, [r[0], r[1] - w], [l[0], l[1] - w]]); poly([[l[0], l[1] + w], [r[0], r[1] + w], d, e]); }
    else { const u = [a[0] + (b[0] - a[0]) * t1, a[1]], v = [e[0] + (d[0] - e[0]) * t2, e[1]]; poly([a, [u[0] - w, u[1]], [v[0] - w, v[1]], e]); poly([[u[0] + w, u[1]], b, d, [v[0] + w, v[1]]]); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

function vitrailTexture() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), R = rng(1887);
  g.fillStyle = '#101014'; g.fillRect(0, 0, W, H);
  const cool = ['#1f4fd0', '#2a6ae8', '#3b8ff0', '#48b6e6', '#5b3fd0', '#7a3fc8', '#2bb0a8', '#1a3aa0', '#8fd0f0'], warm = ['#e0402c', '#f08a24', '#f2c53a', '#d82a6a'];
  // eclats de dalle de verre pris dans le beton : grille deformee, un eclat par maille
  const nx = 34, nz = 17, cw = W / nx, ch = H / nz;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = i * cw, y = j * ch, dC = Math.hypot((x + cw / 2 - W / 2) / W * 2, (y + ch / 2 - H * 0.45) / H);
    const pal = R() < Math.max(0.06, 0.55 - dC * 1.1) ? warm : cool;
    g.fillStyle = pal[(R() * pal.length) | 0]; g.globalAlpha = 0.75 + R() * 0.25;
    g.beginPath(); const m = 4;
    g.moveTo(x + m + R() * cw * 0.3, y + m + R() * ch * 0.3); g.lineTo(x + cw - m - R() * cw * 0.3, y + m + R() * ch * 0.25);
    g.lineTo(x + cw - m - R() * cw * 0.2, y + ch - m - R() * ch * 0.3); g.lineTo(x + m + R() * cw * 0.25, y + ch - m - R() * ch * 0.2); g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
  // la croix, en reserve sombre cernee de verre clair
  g.fillStyle = '#f4e9b0'; g.fillRect(W / 2 - 34, H * 0.08, 68, H * 0.86); g.fillRect(W / 2 - 150, H * 0.26, 300, 60);
  g.fillStyle = '#17120e'; g.fillRect(W / 2 - 20, H * 0.1, 40, H * 0.82); g.fillRect(W / 2 - 136, H * 0.28, 272, 34);
  // meneaux de beton
  g.fillStyle = '#26262a'; for (let i = 1; i < 6; i++) g.fillRect(i * W / 6 - 5, 0, 10, H); g.fillRect(0, H / 2 - 5, W, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildChurch(kit, out) {
  const { world } = kit, b = world.buildings.find((q) => q.id === ID); if (!b) return null;
  // repere : u le long du faitage (vers le parking, a l'est), v en travers
  let U = [b.axis[0], b.axis[1]]; if (U[0] < 0) U = [-U[0], -U[1]];
  const V = [-U[1], U[0]], us = b.p.map((p) => p[0] * U[0] + p[1] * U[1]), vs = b.p.map((p) => p[0] * V[0] + p[1] * V[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  const hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, cx = uc * U[0] + vc * V[0], cz = uc * U[1] + vc * V[1];
  const F = Math.max(b.gmax ?? b.g, kit.H(cx, cz)) + 0.12, E = 4.2, RG = Math.max(6.6, Math.min(7.6, b.ridge)), yTop = (v) => RG - (RG - E) * Math.abs(v) / hv;
  const W3 = (u, y, v) => [cx + u * U[0] + v * V[0], F + y, cz + u * U[1] + v * V[1]];

  const bufs = {};
  const B = (m) => bufs[m] || (bufs[m] = { p: [], n: [], c: [], u: [], i: [] });
  // quadrilatere en coordonnees locales (u, y, v) ; hint = direction exterieure approximative (u, y, v)
  const quad = (m, col, P, hint, uv = null, s = 1.6) => {
    const w = P.map((p) => W3(...p)), a = w[0], e1 = [w[1][0] - a[0], w[1][1] - a[1], w[1][2] - a[2]], e2 = [w[3][0] - a[0], w[3][1] - a[1], w[3][2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (Math.hypot(...n) < 1e-9) { const e3 = [w[2][0] - a[0], w[2][1] - a[1], w[2][2] - a[2]]; n = [e1[1] * e3[2] - e1[2] * e3[1], e1[2] * e3[0] - e1[0] * e3[2], e1[0] * e3[1] - e1[1] * e3[0]]; }
    const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
    const hw = [hint[0] * U[0] + hint[2] * V[0], hint[1], hint[0] * U[1] + hint[2] * V[1]], flip = n[0] * hw[0] + n[1] * hw[1] + n[2] * hw[2] < 0; if (flip) n = n.map((q) => -q);
    const bf = B(m), k = bf.p.length / 3, horiz = Math.abs(hint[1]) > 0.7, alongU = Math.abs(hint[2]) > Math.abs(hint[0]);
    P.forEach((p, i) => { bf.p.push(...w[i]); bf.n.push(...n); bf.c.push(col.r, col.g, col.b); bf.u.push(...(uv ? uv[i] : horiz ? [p[0] / s, p[2] / s] : [(alongU ? p[0] : p[2]) / s, p[1] / s])); });
    if (flip) bf.i.push(k, k + 2, k + 1, k, k + 3, k + 2); else bf.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const box = (m, col, ua, ub, ya, yb, va, vb, s = 1.6) => {
    quad(m, col, [[ua, ya, va], [ub, ya, va], [ub, yb, va], [ua, yb, va]], [0, 0, -1], null, s); quad(m, col, [[ua, ya, vb], [ub, ya, vb], [ub, yb, vb], [ua, yb, vb]], [0, 0, 1], null, s);
    quad(m, col, [[ua, ya, va], [ua, ya, vb], [ua, yb, vb], [ua, yb, va]], [-1, 0, 0], null, s); quad(m, col, [[ub, ya, va], [ub, ya, vb], [ub, yb, vb], [ub, yb, va]], [1, 0, 0], null, s);
    quad(m, col, [[ua, yb, va], [ub, yb, va], [ub, yb, vb], [ua, yb, vb]], [0, 1, 0], null, s); quad(m, col, [[ua, ya, va], [ub, ya, va], [ub, ya, vb], [ua, ya, vb]], [0, -1, 0], null, s);
  };
  const STONE = hex('#8f8d86'), KAKI = hex('#74785a'), KAKI2 = hex('#666a50'), KAKI3 = hex('#9a9d84'), ROOF = hex('#84413c'), WHITE = hex('#ecebe4'), CONC = hex('#aaa79d'), DOOR = hex('#2a211b'), OR = hex('#b0934a'), ROUGE = hex('#54302b');
  // D'apres les photos : porche d'angle a gauche du pignon vu du parking (cote +v), galerie couverte a poteaux
  // evases le long du long pan oppose (cote -v), cadre blanc a quatre claustras au centre, frise ajouree sous le toit.
  const PD = 3.4, PV = hv - 8.5, GD = 3.2, GV = -hv + GD, yW = (v) => yTop(v) - 0.95;

  // ---- murs de moellons ----
  quad('whiteStone', STONE, [[-hu, -0.6, hv], [hu - PD, -0.6, hv], [hu - PD, E, hv], [-hu, E, hv]], [0, 0, 1]);                       // long pan sud-est
  quad('whiteStone', STONE, [[-hu, -0.6, -hv], [-hu, -0.6, 0], [-hu, RG, 0], [-hu, E, -hv]], [-1, 0, 0]); quad('whiteStone', STONE, [[-hu, -0.6, 0], [-hu, -0.6, hv], [-hu, E, hv], [-hu, RG, 0]], [-1, 0, 0]);   // pignon du choeur
  // pignon d'entree : pierre jusqu'a la frise
  quad('whiteStone', STONE, [[hu, -0.6, GV], [hu, -0.6, 0], [hu, yW(0), 0], [hu, yW(GV), GV]], [1, 0, 0]); quad('whiteStone', STONE, [[hu, -0.6, 0], [hu, -0.6, PV], [hu, yW(PV), PV], [hu, yW(0), 0]], [1, 0, 0]);
  // frise de claustras entre le mur et le toit
  const fr = (va, vb) => quad('claustra', WHITE, [[hu + 0.02, yW(va), va], [hu + 0.02, yW(vb), vb], [hu + 0.02, yTop(vb) - 0.08, vb], [hu + 0.02, yTop(va) - 0.08, va]], [1, 0, 0], [[va / 1.3, 0], [vb / 1.3, 0], [vb / 1.3, 0.67], [va / 1.3, 0.67]]);
  fr(GV, -2.6); fr(2.6, PV);
  quad('paint', KAKI2, [[hu, yW(GV) - 0.12, GV], [hu, yW(0) - 0.12, 0], [hu, yW(0), 0], [hu, yW(GV), GV]].map(([u, y, v]) => [u + 0.05, y, v]), [1, 0, 0]);
  quad('paint', KAKI2, [[hu, yW(0) - 0.12, 0], [hu, yW(PV) - 0.12, PV], [hu, yW(PV), PV], [hu, yW(0), 0]].map(([u, y, v]) => [u + 0.05, y, v]), [1, 0, 0]);
  // cadre blanc central a quatre hautes claustras, joncs dores
  { const yF = yTop(2.5) - 0.35; box('paint', WHITE, hu, hu + 0.4, 0.35, yF, -2.5, 2.5);
    for (const v of [-1.72, -0.575, 0.575, 1.72]) quad('claustra', WHITE, [[hu + 0.42, 0.65, v - 0.4], [hu + 0.42, 0.65, v + 0.4], [hu + 0.42, yF - 0.3, v + 0.4], [hu + 0.42, yF - 0.3, v - 0.4]], [1, 0, 0], [[0, 0], [0.5, 0], [0.5, (yF - 0.95) / 1.6], [0, (yF - 0.95) / 1.6]]);
    for (const v of [-1.15, 0, 1.15]) box('paint', OR, hu + 0.4, hu + 0.47, 2.0, yF - 1.0, v - 0.035, v + 0.035); }
  // ---- porche d'angle (cote +v) ----
  quad('paint', KAKI, [[hu - PD, -0.6, PV], [hu - PD, -0.6, hv], [hu - PD, 3.4, hv], [hu - PD, 3.4, PV]], [1, 0, 0]);
  quad('whiteStone', STONE, [[hu - PD, -0.6, PV], [hu, -0.6, PV], [hu, 3.4, PV], [hu - PD, 3.4, PV]], [0, 0, 1]);
  quad('paint', KAKI, [[hu, 3.4, PV], [hu, 3.4, hv], [hu, E, hv], [hu, yTop(PV), PV]], [1, 0, 0]);
  quad('paint', WHITE, [[hu - PD, 3.4, PV], [hu, 3.4, PV], [hu, 3.4, hv], [hu - PD, 3.4, hv]], [0, -1, 0]);
  quad('paint', KAKI, [[hu - PD, 3.4, hv], [hu, 3.4, hv], [hu, E, hv], [hu - PD, E, hv]], [0, 0, 1]);
  box('paint', CONC, hu - PD, hu + 1.8, -0.6, 0.02, PV - 0.3, hv + 0.5);
  box('paint', KAKI3, hu - 0.3, hu + 2.0, 3.4, 3.62, PV + 0.4, hv + 0.9);                                  // auvent bas, plus clair
  { const vd = (PV + hv) / 2 - 0.6; box('paint', DOOR, hu - PD, hu - PD + 0.06, 0.02, 2.9, vd - 1.5, vd + 1.5); }
  const pier = (ua0, ub0, ua1, ub1, yb, va, vb, col = KAKI) => {      // poteau evase : large au pied, etroit en tete
    quad('paint', col, [[ua0, 0, va], [ub0, 0, va], [ub1, yb, va], [ua1, yb, va]], [0, 0, -1]); quad('paint', col, [[ua0, 0, vb], [ub0, 0, vb], [ub1, yb, vb], [ua1, yb, vb]], [0, 0, 1]);
    quad('paint', KAKI2, [[ub0, 0, va], [ub0, 0, vb], [ub1, yb, vb], [ub1, yb, va]], [1, 0.2, 0]); quad('paint', KAKI2, [[ua0, 0, va], [ua0, 0, vb], [ua1, yb, vb], [ua1, yb, va]], [-1, 0.2, 0]);
  };
  pier(hu - 0.5, hu + 1.5, hu + 0.3, hu + 1.3, 3.4, hv - 0.5, hv + 0.15);
  // ---- galerie couverte du long pan nord-ouest (cote -v) ----
  quad('paint', KAKI, [[-hu, -0.6, GV], [hu, -0.6, GV], [hu, yTop(GV), GV], [-hu, yTop(GV), GV]], [0, 0, -1]);
  box('paint', CONC, -hu, hu, -0.6, 0.02, -hv - 0.6, GV);
  quad('paint', KAKI, [[hu, 3.5, -hv], [hu, 3.5, GV], [hu, yTop(GV), GV], [hu, E, -hv]], [1, 0, 0]);
  for (let k = 0; k < 5; k++) { const u = -hu + 2.2 + k * (2 * hu - 4.4) / 4; pier(u - 0.95, u + 0.95, u - 0.35, u + 0.35, E, -hv - 0.05, -hv + 0.5); }
  for (const u of [-hu + 5.5, 0, hu - 5.5]) { box('paint', hex('#6b5238'), u - 1.0, u + 1.0, 0.4, 0.45, GV - 0.5, GV - 0.12); for (const e of [-0.85, 0.85]) box('paint', KAKI2, u + e - 0.04, u + e + 0.04, 0.02, 0.4, GV - 0.48, GV - 0.14); }
  // sol de pouzzolane rouge en bandes le long de la galerie
  for (const [va, vb] of [[-hv - 2.4, -hv - 0.6], [-hv - 5.4, -hv - 3.6]]) box('paint', ROUGE, -hu, hu, -0.6, 0.012, va, vb);

  // ---- toit : deux pans de tole brun-rouge, rives epaisses de beton kaki ----
  const OV = 1.3, OF = 2.2, OB = 0.8, yE = E - (RG - E) * OV / hv, ua = -hu - OB, ub = hu + OF, TH = 0.65;
  for (const sv of [-1, 1]) {
    quad('roof', ROOF, [[ua, yE + TH, (hv + OV) * sv], [ub, yE + TH, (hv + OV) * sv], [ub, RG + TH, 0], [ua, RG + TH, 0]], [0, 1, sv * 0.2], [[0, 0], [(ub - ua) / 1.1, 0], [(ub - ua) / 1.1, 8], [0, 8]]);
    quad('paint', WHITE, [[ua, yE, (hv + OV) * sv], [ub, yE, (hv + OV) * sv], [ub, RG, 0], [ua, RG, 0]], [0, -1, 0]);
    quad('paint', KAKI, [[ua, yE, (hv + OV) * sv], [ub, yE, (hv + OV) * sv], [ub, yE + TH, (hv + OV) * sv], [ua, yE + TH, (hv + OV) * sv]], [0, 0, sv]);
    for (const [u, h] of [[ub, 1], [ua, -1]]) quad('paint', KAKI, [[u, yE, (hv + OV) * sv], [u, RG, 0], [u, RG + TH, 0], [u, yE + TH, (hv + OV) * sv]], [h, 0, 0]);
  }
  box('paint', KAKI2, ua, ub, RG + TH - 0.02, RG + TH + 0.07, -0.22, 0.22);
  // croix blanche sur son socle au faitage du pignon d'entree, deux statuettes
  box('paint', WHITE, ub - 0.75, ub - 0.1, RG + TH, RG + TH + 0.28, -0.4, 0.4);
  box('paint', WHITE, ub - 0.5, ub - 0.36, RG + TH + 0.28, RG + TH + 1.75, -0.07, 0.07); box('paint', WHITE, ub - 0.5, ub - 0.36, RG + TH + 1.2, RG + TH + 1.33, -0.42, 0.42);
  for (const v of [-0.62, 0.62]) { box('paint', WHITE, ub - 0.52, ub - 0.32, RG + TH, RG + TH + 0.55, v - 0.1, v + 0.1); box('paint', WHITE, ub - 0.48, ub - 0.36, RG + TH + 0.55, RG + TH + 0.7, v - 0.06, v + 0.06); }

  // ---- claustras du long pan sud-est ----
  for (let k = 0; k < 5; k++) {
    const u = -hu + 2.6 + k * (2 * hu - PD - 5.2) / 4;
    quad('claustra', WHITE, [[u - 1.25, 1.9, hv + 0.05], [u + 1.25, 1.9, hv + 0.05], [u + 1.25, 3.7, hv + 0.05], [u - 1.25, 3.7, hv + 0.05]], [0, 0, 1], [[0, 0], [1.6, 0], [1.6, 1.15], [0, 1.15]]);
    box('paint', KAKI, u - 1.75, u - 1.45, -0.6, E, hv - 0.02, hv + 0.16);
  }
  // ---- grand vitrail du choeur (pignon ouest) ----
  { const hw = Math.min(8.5, hv - 3), ya = 0.9, yb = yTop(hw) - 0.55, ym = RG - 0.55, u = -hu - 0.05;
    quad('vitrail', WHITE, [[u, ya, hw], [u, ya, 0], [u, ym, 0], [u, yb, hw]], [-1, 0, 0], [[0, 0], [0.5, 0], [0.5, 1], [0, (yb - ya) / (ym - ya)]]);
    quad('vitrail', WHITE, [[u, ya, 0], [u, ya, -hw], [u, yb, -hw], [u, ym, 0]], [-1, 0, 0], [[0.5, 0], [1, 0], [1, (yb - ya) / (ym - ya)], [0.5, 1]]);
    box('paint', KAKI, -hu - 0.12, -hu, 0.7, 0.9, -hw - 0.2, hw + 0.2);
    for (const sg of [-1, 1]) box('paint', KAKI, -hu - 0.12, -hu, 0.7, yb + 0.1, hw * sg, (hw + 0.2) * sg); }

  // ---- calvaire blanc dans l'enclos ----
  let calv = null;
  for (const [u, v] of [[hu + 5, -hv - 8], [hu + 3, -hv - 9], [-hu - 4, hv + 4], [hu + 4.5, hv + 3.5], [-hu - 5, -hv - 4]]) {
    const w = W3(u, 0, v); if (kit.asphalt(w[0], w[2], 1.2) || kit.inBuilding(w[0], w[2], 1.5) || kit.occupied(w[0], w[2], 1.5) || Math.abs(kit.H(w[0], w[2]) - F) > 1.2) continue;
    calv = [u, v, kit.H(w[0], w[2]) - F]; break;
  }
  if (calv) {
    const [u, v, y] = calv;
    box('paint', WHITE, u - 1.1, u + 1.1, y - 0.4, y + 0.45, v - 1.1, v + 1.1); box('paint', WHITE, u - 0.75, u + 0.75, y + 0.45, y + 0.95, v - 0.75, v + 0.75); box('paint', WHITE, u - 0.38, u + 0.38, y + 0.95, y + 1.9, v - 0.38, v + 0.38);
    box('paint', WHITE, u - 0.09, u + 0.09, y + 1.9, y + 4.6, v - 0.09, v + 0.09); box('paint', WHITE, u - 0.09, u + 0.09, y + 3.75, y + 3.93, v - 0.8, v + 0.8);
    // le Christ, silhouette de fonte sombre
    const BR = hex('#4a4038'); box('paint', BR, u + 0.09, u + 0.17, y + 3.0, y + 3.8, v - 0.09, v + 0.09); box('paint', BR, u + 0.09, u + 0.15, y + 3.72, y + 3.82, v - 0.6, v + 0.6); box('paint', BR, u + 0.09, u + 0.19, y + 3.82, y + 4.02, v - 0.08, v + 0.08);
    const w = W3(u, 0, v); kit.solidBox(w[0], w[2], U[0], U[1], 1.1, 1.1, F + y - 0.6, F + y + 0.45); kit.occupy(w[0], w[2], 2);
  }

  // ---- maillages ----
  const mats = {
    whiteStone: kit.mats.whiteStone, roof: kit.mats.roof, paint: kit.mats.paint, hedge: kit.mats.hedge,
    claustra: new THREE.MeshStandardMaterial({ map: claustraTexture(), roughness: 0.85, vertexColors: true }),
    vitrail: (() => { const t = vitrailTexture(); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.25, metalness: 0.1 }); })(),
  };
  const group = new THREE.Group(); group.name = 'eglise-saint-henri';
  for (const [k, bf] of Object.entries(bufs)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bf.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(bf.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(bf.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(bf.u, 2)); g.setIndex(bf.i);
    const mesh = new THREE.Mesh(g, mats[k]); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'eglise:' + k; group.add(mesh);
  }
  kit.ctx.scene.add(group);
  // collisions : la nef est pleine, le porche reste ouvert
  { const a = W3(0, 0, (GV + PV) / 2); kit.solidBox(a[0], a[2], U[0], U[1], hu, (PV - GV) / 2, F - 1.5, F + E, false);
    const c = W3(-PD / 2, 0, (PV + hv) / 2); kit.solidBox(c[0], c[2], U[0], U[1], hu - PD / 2, (hv - PV) / 2, F - 1.5, F + E, false);
    const p = W3(hu + 0.5, 0, hv - 0.2); kit.solidBox(p[0], p[2], U[0], U[1], 1.0, 0.35, F - 1, F + 3.4, false);
    for (let k = 0; k < 5; k++) { const q = W3(-hu + 2.2 + k * (2 * hu - 4.4) / 4, 0, -hv + 0.22); kit.solidBox(q[0], q[2], U[0], U[1], 0.7, 0.3, F - 1, F + E, false); } }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const w = W3(i * hu, 0, j * hv); kit.occupy(w[0], w[2], 6); }
  if (out) out.eglise = 1;
  return group;
}
