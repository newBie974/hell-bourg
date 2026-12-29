import * as THREE from 'three';
import { hex } from './mesher.js';
import { GLASS_COLS, GLASS_ROWS } from './buildings-mat.js';

// Details de facade des maisons : ouvertures (embrasure, vitrage, volets, portes) et accessoires (compteur, clim, parabole...)
export const TRIM = hex('#e6e2d8');
const IRON = hex('#26272a'), JOINT = hex('#15110e');

// Une ouverture : embrasure creusee dans le mur, chambranle, appui, vitrage en retrait (interieur varie), volets, porte
const GCELLS_CREOLE = [0, 1, 1, 2, 3, 6, 7, 0, 4], GCELLS_MODERN = [0, 5, 5, 2, 4, 0, 3, 1, 7];
export function opening(o, at, hint, t, K) {
  const { s, w, y0, y1, door, closed } = o, { creole, masonry, shutCol, mTrim, mGlass, mRail, mWood, mLouver, R } = K;
  const arch = !!o.arch && !door, rA = w / 2, yt = arch ? y1 - rA : y1;      // baie cintree : yt = naissance de l'arc
  const h = yt - y0, yc = (y0 + yt) / 2, fr = 0.06, t3 = [t[0], 0, t[1]], nt3 = [-t[0], 0, -t[1]], back = [-hint[0], 0, -hint[2]];
  const d = door ? (masonry ? 0.12 : 0.06) : masonry ? 0.13 : 0.07;        // profondeur de l'embrasure
  const q = (ds, y, off) => at(s + ds, y, off);
  const dark = shutCol.clone().multiplyScalar(0.62);
  const fc = K.frameCol, rc = masonry ? K.wallCol.clone().multiplyScalar(0.8) : TRIM.clone().multiplyScalar(0.86);
  const bx = (m, ca, cb, ya, yb, off, th, col, sc = 1) => { const c = at(s + (ca + cb) / 2, (ya + yb) / 2, off + th / 2); m.box(c[0], c[1], c[2], t, Math.abs(cb - ca) / 2, (yb - ya) / 2, th / 2, col, sc); };
  // chambranle
  for (const sx of [-1, 1]) { const p = at(s + sx * (w / 2 + fr / 2), yc, 0.03); mTrim.box(p[0], p[1], p[2], t, fr / 2, h / 2 + (arch ? 0 : fr), 0.035, creole ? TRIM : fc); }
  if (!arch) { const pt = at(s, y1 + fr / 2, 0.03); mTrim.box(pt[0], pt[1], pt[2], t, w / 2 + fr, fr / 2, 0.04, creole ? TRIM : fc); }
  if (!door) {
    const pb = at(s, y0 - 0.03, 0.05); mTrim.box(pb[0], pb[1], pb[2], t, w / 2 + fr + 0.05, 0.03, 0.06, creole ? TRIM : hex('#cfcbc2'));
    if (creole) { const pa = at(s, y0 - 0.11, 0.03); mTrim.box(pa[0], pa[1], pa[2], t, w / 2 + fr, 0.05, 0.02, TRIM); }   // tablier chantourne
  }
  // Un vantail de bois peint : planches a rainures, barres et echarpe (ou persienne), pentures de fer.
  // (c0, off0) = cote des gonds, (c1, off1) = bord libre ; le vantail peut etre entrebaille (off1 > off0)
  const leaf = (c0, off0, c1, off1, ya, yb, opt = {}) => {
    const wl = Math.hypot(c1 - c0, off1 - off0), hh = yb - ya, flat = Math.abs(off1 - off0) < 0.01;
    const P = (f, y, lift = 0) => q(c0 + (c1 - c0) * f, y, off0 + (off1 - off0) * f + lift);
    const u0 = R() * 3, us = 1.15, col = opt.col || shutCol;
    mWood.aux = [0, 0, 0];
    const uv = (y, f) => [y / us, u0 + wl * f / us];      // planches verticales
    // bas du vantail use (pluie qui rejaillit, coups de pied, griffes) : la peinture s'y ecaille et se salit
    const wr = opt.wear || 0, ym = wr ? Math.min(yb, ya + 0.5) : ya;
    if (wr) { mWood.quadUV(P(0, ya), P(1, ya), P(1, ym), P(0, ym), uv(ya, 0), uv(ya, 1), uv(ym, 1), uv(ym, 0), col, hint); mWood.last4([0, wr, c0], [0, wr, c1], [0, wr * 0.12, c1], [0, wr * 0.12, c0]); }
    mWood.quadUV(P(0, ym), P(1, ym), P(1, yb), P(0, yb), uv(ym, 0), uv(ym, 1), uv(yb, 1), uv(yb, 0), col, hint);
    if (wr) mWood.last4([0, wr * 0.12, c0], [0, wr * 0.12, c1], [0, 0, c1], [0, 0, c0]);
    if (!flat) mWood.quadUV(P(0, ya, -0.022), P(1, ya, -0.022), P(1, yb, -0.022), P(0, yb, -0.022), uv(ya, 0), uv(ya, 1), uv(yb, 1), uv(yb, 0), col.clone().multiplyScalar(0.8), back);
    else { mTrim.quad(P(1, ya, -0.02), P(1, ya), P(1, yb), P(1, yb, -0.02), dark, c1 > c0 ? t3 : nt3); mTrim.quad(P(0, yb, -0.02), P(1, yb, -0.02), P(1, yb), P(0, yb), dark, [0, 1, 0]); }      // chants
    const louver = opt.louver && hh > 1.0, yl = ya + hh * 0.4, yh = yb - 0.1;
    if (louver) {
      mTrim.quad(P(0, yl - 0.07, 0.003), P(1, yl - 0.07, 0.003), P(1, yb, 0.003), P(0, yb, 0.003), col, hint);      // cadre de la persienne
      mLouver.quadUV(P(0.13, yl, 0.006), P(0.87, yl, 0.006), P(0.87, yh, 0.006), P(0.13, yh, 0.006), [0, 0], [1, 0], [1, (yh - yl) / 0.36], [0, (yh - yl) / 0.36], col, hint);
    }
    if (!K.HI) return;
    const iron = IRON.clone().lerp(col, 0.25);
    const bars = louver ? [0.12] : [0.14, 0.86];
    if (opt.bars) {
      const bc = col.clone().multiplyScalar(0.9);
      for (const f of bars) mTrim.beam(P(0.03, ya + hh * f, 0.012), P(0.97, ya + hh * f, 0.012), 0.01, 0.036, bc, false);
      if (!louver && hh > 0.9) mTrim.beam(P(0.08, ya + hh * 0.17, 0.011), P(0.92, ya + hh * 0.83, 0.011), 0.008, 0.03, bc, false);      // echarpe
    }
    // pentures et gonds
    for (const f of opt.bars ? (louver ? [0.12, 0.9] : bars) : [0.15, 0.85]) {
      const y = ya + hh * f;
      mTrim.quad(P(0, y - 0.011, 0.024), P(Math.min(0.5, 0.17 / wl), y - 0.011, 0.024), P(Math.min(0.5, 0.17 / wl), y + 0.011, 0.024), P(0, y + 0.011, 0.024), iron, hint);
    }
  };
  const reveal = (ya, yb, dd, top = true) => {
    mTrim.quad(q(-w / 2, ya, 0), q(-w / 2, ya, -dd), q(-w / 2, yb, -dd), q(-w / 2, yb, 0), rc, t3);
    mTrim.quad(q(w / 2, ya, 0), q(w / 2, ya, -dd), q(w / 2, yb, -dd), q(w / 2, yb, 0), rc, nt3);
    if (top) mTrim.quad(q(-w / 2, yb, 0), q(w / 2, yb, 0), q(w / 2, yb, -dd), q(-w / 2, yb, -dd), rc.clone().multiplyScalar(0.8), [0, -1, 0]);
    mTrim.quad(q(-w / 2, ya, 0), q(w / 2, ya, 0), q(w / 2, ya, -dd), q(-w / 2, ya, -dd), rc, [0, 1, 0]);
  };
  const cellUV = (cell, fx, fy) => { const r = Math.floor(cell / GLASS_COLS); return [(cell % GLASS_COLS + 0.02 + 0.96 * fx) / GLASS_COLS, 1 - (r + 0.99 - 0.98 * fy) / GLASS_ROWS]; };
  const glass = (c0, c1, ya, yb, off, cell, tint) => {
    const flip = R() < 0.5, f0 = flip ? 1 : 0, f1 = 1 - f0;
    mGlass.quadUV(q(c0, ya, off), q(c1, ya, off), q(c1, yb, off), q(c0, yb, off), cellUV(cell, f0, 0), cellUV(cell, f1, 0), cellUV(cell, f1, 1), cellUV(cell, f0, 1), tint, hint);
  };
  const cells = creole ? GCELLS_CREOLE : GCELLS_MODERN;
  // menuiserie en relief : montants et traverses de bois peint (uses en bas), panneaux et vitrages en retrait
  // (face en bois texture, fil dans le sens de la piece ; chants en aplat plus sombre)
  const wood = (ca, cb, ya, yb, off, th, col, wear = 0) => {
    const a2 = mWood.aux2, c0 = Math.min(ca, cb), c1 = Math.max(ca, cb), vert = yb - ya > c1 - c0, us = 1.15, f = off + th, side = col.clone().multiplyScalar(0.78);
    const uv = (c, y) => vert ? [y / us, (s + c) / us] : [(s + c) / us + 0.37, y / us];
    const face = (y0f, y1f, w0, w1) => { mWood.quadUV(q(c0, y0f, f), q(c1, y0f, f), q(c1, y1f, f), q(c0, y1f, f), uv(c0, y0f), uv(c1, y0f), uv(c1, y1f), uv(c0, y1f), col, hint); mWood.last4([0, w0, c0], [0, w0, c1], [0, w1, c1], [0, w1, c0]); };
    mWood.aux = [0, 0, 0]; if (wear > 0.2) mWood.aux2 = [Math.max(a2[0], 0.66), a2[1]];
    const ym = wear && yb - ya > 0.6 ? ya + 0.5 : yb;
    face(ya, ym, wear, ym < yb ? wear * 0.1 : wear * 0.6); if (ym < yb) face(ym, yb, wear * 0.1, 0);
    mWood.aux2 = a2;
    if (!K.HI) return;      // mode allege : la face suffit
    mTrim.quad(q(c0, ya, off), q(c0, ya, f), q(c0, yb, f), q(c0, yb, off), side, nt3); mTrim.quad(q(c1, ya, off), q(c1, ya, f), q(c1, yb, f), q(c1, yb, off), side, t3);
    mTrim.quad(q(c0, yb, off), q(c1, yb, off), q(c1, yb, f), q(c0, yb, f), side, [0, 1, 0]); mTrim.quad(q(c0, ya, off), q(c1, ya, off), q(c1, ya, f), q(c0, ya, f), side, [0, -1, 0]);
  };
  if (door) {
    const yd = h > 2.2 ? y0 + 2.06 : y1;                 // au-dessus : imposte vitree
    reveal(y0, y1, d);
    const th = at(s, y0 - 0.012, (0.07 - d) / 2); mTrim.box(th[0], th[1], th[2], t, w / 2 + fr, 0.022, (0.07 + d) / 2, hex('#8f8b84'));     // seuil
    if (K.HI) { const tw = at(s, y0 + 0.0115, 0.02); mTrim.box(tw[0], tw[1], tw[2], t, w * 0.3, 0.001, 0.05, hex('#a9a59c')); }             // seuil poli par les passages
    if (yd < y1) {
      glass(-w / 2, w / 2, yd, y1, -d, cells[(R() * 3) | 0], null);
      const tb = at(s, yd, -d + 0.02); mTrim.box(tb[0], tb[1], tb[2], t, w / 2, 0.03, 0.02, creole ? TRIM : fc);
      for (const f of [-1 / 6, 1 / 6]) { const m = at(s + w * f, (yd + y1) / 2, -d + 0.012); mTrim.box(m[0], m[1], m[2], t, 0.012, (y1 - yd) / 2, 0.01, creole ? TRIM : fc); }
    }
    const style = R(), lf = -d + 0.004, T = 0.036;
    let face = lf;
    if (K.plank) {                           // porte de planches d'un appentis
      leaf(-w / 2, lf, w / 2, lf, y0, yd, { bars: true, col: K.plank, wear: 1.1 });
    } else if (creole && style < 0.45) {     // porte a deux vantaux de planches
      leaf(-w / 2, lf, -0.008, lf, y0, yd, { bars: true, wear: 1.1 }); leaf(w / 2, lf, 0.008, lf, y0, yd, { bars: true, wear: 1.1 });
      mTrim.quad(q(-0.008, y0, -d), q(0.008, y0, -d), q(0.008, yd, -d), q(-0.008, yd, -d), JOINT, hint);
    } else if (creole) {                     // porte-fenetre a deux vantaux : soubassement a panneau, vitrage a petits bois
      const ys = y0 + (yd - y0) * 0.36, sw = 0.082, inner = shutCol.clone().multiplyScalar(0.8);
      mTrim.quad(q(-w / 2, y0, lf), q(w / 2, y0, lf), q(w / 2, yd, lf), q(-w / 2, yd, lf), JOINT, hint);      // fond (joint des vantaux, feuillures)
      for (const sx of [-1, 1]) {
        const cm = sx * 0.006, ce = sx * w / 2, i0 = cm + sx * sw, i1 = ce - sx * sw, lo = Math.min(i0, i1), hi = Math.max(i0, i1);
        wood(cm, i0, y0, yd, lf, T, shutCol, 0.25); wood(i1, ce, y0, yd, lf, T, shutCol, 0.25);              // montants
        wood(lo, hi, yd - 0.095, yd, lf, T, shutCol); wood(lo, hi, ys - 0.055, ys + 0.055, lf, T, shutCol);  // traverses haute et d'appui
        wood(lo, hi, y0, y0 + 0.2, lf, T, shutCol, 1.15);                                                    // traverse basse, la plus usee
        bx(mTrim, lo, hi, y0 + 0.2, ys - 0.055, lf, 0.01, inner);                                            // panneau en retrait
        bx(mTrim, lo + 0.035, hi - 0.035, y0 + 0.235, ys - 0.09, lf + 0.01, 0.012, shutCol.clone().multiplyScalar(0.94));      // table saillante
        glass(lo, hi, ys + 0.055, yd - 0.095, lf + 0.012, cells[(R() * cells.length) | 0], null);
        for (const f of [1 / 3, 2 / 3]) { const y = ys + 0.055 + (yd - 0.15 - ys) * f; bx(mTrim, lo, hi, y - 0.011, y + 0.011, lf + 0.012, 0.018, shutCol); }      // petits bois
      }
      face = lf + T;
    } else {                                 // porte pleine a panneaux, ou demi-vitree
      const sw = 0.11, lo = -w / 2 + sw, hi = w / 2 - sw, mid = y0 + (yd - y0) * 0.5, inner = shutCol.clone().multiplyScalar(0.78);
      mTrim.quad(q(-w / 2, y0, lf), q(w / 2, y0, lf), q(w / 2, yd, lf), q(-w / 2, yd, lf), inner, hint);
      wood(-w / 2, lo, y0, yd, lf, T, shutCol, 0.25); wood(hi, w / 2, y0, yd, lf, T, shutCol, 0.25);
      wood(lo, hi, yd - 0.12, yd, lf, T, shutCol); wood(lo, hi, mid - 0.06, mid + 0.06, lf, T, shutCol); wood(lo, hi, y0, y0 + 0.21, lf, T, shutCol, 1.15);
      const pan = (ya, yb) => bx(mTrim, lo + 0.04, hi - 0.04, ya + 0.04, yb - 0.04, lf + 0.002, 0.016, shutCol.clone().multiplyScalar(0.93));
      pan(y0 + 0.21, mid - 0.06);
      if (style < 0.5) glass(lo, hi, mid + 0.06, yd - 0.12, lf + 0.012, cells[(R() * cells.length) | 0], null); else pan(mid + 0.06, yd - 0.12);
      if (style > 0.75) bx(mTrim, -w / 2 + 0.02, w / 2 - 0.02, y0 + 0.02, y0 + 0.16, lf + T, 0.004, hex('#77746c'));      // plinthe de porte en metal
      face = lf + T;
    }
    const kx = w * (creole || K.plank ? 0.07 : 0.4);
    const k = q(kx, y0 + 1.02, face + 0.026); mTrim.box(k[0], k[1], k[2], t, 0.016, 0.05, 0.016, hex('#8a7a4a'));      // poignee
    if (K.HI) { const kr = q(kx, y0 + 1.02, face + 0.008); mTrim.box(kr[0], kr[1], kr[2], t, 0.028, 0.085, 0.004, hex('#3a3936')); }      // plaque de proprete
    return;
  }
  const louver = creole && K.louver;
  if (closed && !arch) {
    leaf(-w / 2, 0.022, -0.006, 0.022, y0, y1, { bars: !louver, louver, wear: 0.3 }); leaf(w / 2, 0.022, 0.006, 0.022, y0, y1, { bars: !louver, louver, wear: 0.3 });
    mTrim.quad(q(-0.006, y0, 0.012), q(0.006, y0, 0.012), q(0.006, y1, 0.012), q(-0.006, y1, 0.012), JOINT, hint);
    if (K.HI) {      // espagnolette
      mTrim.quad(q(0.022, y0 + 0.05, 0.038), q(0.038, y0 + 0.05, 0.038), q(0.038, y1 - 0.05, 0.038), q(0.022, y1 - 0.05, 0.038), IRON, hint);
      mTrim.quad(q(0.016, y0 + h * 0.45 - 0.06, 0.042), q(0.044, y0 + h * 0.45 - 0.06, 0.042), q(0.044, y0 + h * 0.45 + 0.06, 0.042), q(0.016, y0 + h * 0.45 + 0.06, 0.042), IRON, hint);
    }
    return;
  }
  if (K.cap && !creole) { const c = at(s, y1 + 0.16, 0.19); mTrim.box(c[0], c[1], c[2], t, w / 2 + 0.22, 0.04, 0.19, K.cap); }      // casquette de beton
  reveal(y0, yt, d, !arch);
  const cell = cells[(R() * cells.length) | 0], tv = 0.6 + R() * 0.25;
  glass(-w / 2, w / 2, y0, yt, -d, cell, new THREE.Color(tv, tv, tv));
  // ouvrant : cadre de la croisee et petits bois, dans le plan du vitrage
  const sash = creole ? TRIM : fc, so = -d + 0.016;
  // (cadre et petits bois en simples faces, 16 mm devant la vitre : leur chant ne se voit pas au fond de l'embrasure)
  const bar = (ca, cb, ya, yb, lift) => mTrim.quad(q(ca, ya, so + lift), q(cb, ya, so + lift), q(cb, yb, so + lift), q(ca, yb, so + lift), sash, hint);
  if (K.HI || arch) {
    for (const sx of [-1, 1]) bar(sx * w / 2, sx * (w / 2 - 0.04), y0, yt, 0.016);
    bar(-w / 2, w / 2, y0, y0 + 0.044, 0.016); bar(-w / 2, w / 2, yt - 0.044, yt, 0.016);
  }
  const pm = at(s, yc, so); mTrim.box(pm[0], pm[1], pm[2], t, cell === 5 ? 0.014 : 0.024, h / 2, 0.016, sash);
  if (cell !== 5) for (const f of creole ? (h > 1.7 ? [0.26, 0.5, 0.75] : [0.36, 0.68]) : [0.5]) bar(-w / 2, w / 2, y0 + h * f - 0.013, y0 + h * f + 0.013, 0.012);
  if (arch) {
    // plein cintre : ecoincons de mur, intrados, imposte en eventail, archivolte et clef en saillie
    const N = 12, A = (a, r, off) => q(Math.cos(a) * r, yt + Math.sin(a) * r, off), rad = (a, sg = 1) => [t[0] * Math.cos(a) * sg, Math.sin(a) * sg, t[1] * Math.cos(a) * sg];
    const mW = K.mWall, keep = mW.aux; mW.aux = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      const a0 = Math.PI * i / N, a1 = Math.PI * (i + 1) / N, am = (a0 + a1) / 2, sx = am < Math.PI / 2 ? 1 : -1;
      mW.tri(q(sx * rA, y1, 0), A(a0, rA, 0), A(a1, rA, 0), K.wallCol, hint, K.wallScale || 2);
      mTrim.quad(A(a0, rA, 0), A(a1, rA, 0), A(a1, rA, -d), A(a0, rA, -d), rc.clone().multiplyScalar(0.85), rad(am, -1));
      mTrim.quad(A(a0, rA, 0.035), A(a1, rA, 0.035), A(a1, rA + 0.11, 0.035), A(a0, rA + 0.11, 0.035), TRIM, hint);
      mTrim.quad(A(a0, rA + 0.11, 0), A(a1, rA + 0.11, 0), A(a1, rA + 0.11, 0.035), A(a0, rA + 0.11, 0.035), TRIM, rad(am));
      mTrim.quad(A(a0, rA, 0), A(a1, rA, 0), A(a1, rA, 0.035), A(a0, rA, 0.035), TRIM, rad(am, -1));
      mTrim.quad(A(a0, rA - 0.04, so + 0.016), A(a1, rA - 0.04, so + 0.016), A(a1, rA, so + 0.016), A(a0, rA, so + 0.016), sash, hint);
      const x0 = -rA + w * i / N, x1 = -rA + w * (i + 1) / N, ya = Math.sqrt(Math.max(0, rA * rA - x0 * x0)), yb = Math.sqrt(Math.max(0, rA * rA - x1 * x1));
      mGlass.quadUV(q(x0, yt, -d), q(x1, yt, -d), q(x1, yt + yb, -d), q(x0, yt + ya, -d), cellUV(0, i / N, 0.3), cellUV(0, (i + 1) / N, 0.3), cellUV(0, (i + 1) / N, 0.3 + 0.5 * yb / rA), cellUV(0, i / N, 0.3 + 0.5 * ya / rA), new THREE.Color(tv, tv, tv), hint);
    }
    mW.aux = keep;
    for (const a of [Math.PI / 4, Math.PI / 2, Math.PI * 3 / 4]) {      // rayons de l'eventail
      const c = Math.cos(a), sn = Math.sin(a), e = 0.012;
      mTrim.quad(q(-sn * e, yt + c * e, so + 0.012), q(sn * e, yt - c * e, so + 0.012), q(c * rA + sn * e, yt + sn * rA - c * e, so + 0.012), q(c * rA - sn * e, yt + sn * rA + c * e, so + 0.012), sash, hint);
    }
    for (const sx of [-1, 1]) bx(mTrim, sx * (rA + 0.005), sx * (rA + 0.125), yt - 0.07, yt, 0.0, 0.045, TRIM);      // impostes
    bx(mTrim, -0.065, 0.065, y1 - 0.02, y1 + 0.17, 0.0, 0.055, TRIM);                                                // clef
  }
  if (K.grille) mRail.quadUV(q(-w / 2, y0, 0.02), q(w / 2, y0, 0.02), q(w / 2, y1, 0.02), q(-w / 2, y1, 0.02), [0, 0], [w / 0.44, 0], [w / 0.44, 1], [0, 1], hex('#2b2c2e'), hint);
  if (o.shut) {   // volets ouverts : rabattus contre le mur, ou entrebailles
    const lw = Math.min(w / 2, 0.62);
    for (const sx of [-1, 1]) {
      const c0 = sx * (w / 2 + fr + 0.012), ang = K.HI && R() < 0.3 ? 0.2 + R() * 0.45 : 0;
      if (ang) leaf(c0, 0.05, c0 + sx * lw * Math.cos(ang), 0.05 + lw * Math.sin(ang), y0, yt, { louver, wear: 0.3 });
      else {
        leaf(c0, 0.034, c0 + sx * lw, 0.034, y0, yt, { bars: true, louver, wear: 0.3 });
        if (K.HI) { const ca = c0 + sx * lw * 0.78; mTrim.quad(q(ca - 0.014, y0 - 0.085, 0.045), q(ca + 0.014, y0 - 0.085, 0.045), q(ca + 0.014, y0 + 0.03, 0.045), q(ca - 0.014, y0 + 0.03, 0.045), IRON, hint); }      // arret de volet
      }
    }
  }
}

// Accessoires poses sur un pan de mur : compteur et sa gaine, boite aux lettres, numero, applique, climatiseur, parabole, robinet
// f = { at, t, hint, L, F, wallTop, ops, door, creole, R, mTrim, gAt }
export function facade(f) {
  const { at, t, L, F, wallTop, ops, door, creole, R, mTrim, hint } = f;
  const free = (s, hw, y0, y1) => s - hw > 0.3 && s + hw < L - 0.3 && f.gAt(s) < y0 - 0.15 && !ops.some((o) => Math.abs(o.s - s) < o.w * (o.door ? 0.5 : 1.05) + hw + 0.16 && o.y0 < y1 + 0.12 && o.y1 > y0 - 0.12);
  const bx = (s, y, off, hs, hy, hf, col) => { const p = at(s, y, off + hf); mTrim.box(p[0], p[1], p[2], t, hs, hy, hf, col); };
  const pipe = (s0, y0, s1, y1, r, col, off = 0.02) => mTrim.beam(at(s0, y0, off), at(s1, y1, off), r, r, col, false);
  if (door) {
    const side = R() < 0.5 ? 1 : -1;
    // coffret du compteur et sa gaine qui monte sous le toit
    let s = door.s + side * (door.w / 2 + 0.52);
    if (R() < 0.75 && free(s, 0.17, F + 0.95, F + 1.5)) {
      bx(s, F + 1.22, 0, 0.15, 0.21, 0.055, hex('#cfc9b8')); bx(s, F + 1.29, 0.11, 0.07, 0.05, 0.003, hex('#40464a')); bx(s, F + 1.455, 0, 0.165, 0.014, 0.065, hex('#b9b3a3'));
      pipe(s + 0.08, F + 1.44, s + 0.08, wallTop - 0.12, 0.011, hex('#8b8d8e'));
    }
    // boite aux lettres
    s = door.s - side * (door.w / 2 + 0.48);
    if (R() < 0.6 && free(s, 0.19, F + 0.95, F + 1.35)) {
      const c = [hex('#2f5d3a'), hex('#8f9294'), hex('#d9b43a'), hex('#7b2f2a'), hex('#e3e0d6')][(R() * 5) | 0];
      bx(s, F + 1.15, 0, 0.17, 0.12, 0.07, c); bx(s, F + 1.21, 0.14, 0.12, 0.011, 0.002, hex('#141516')); bx(s, F + 1.275, 0, 0.185, 0.012, 0.085, c.clone().multiplyScalar(0.8));
    }
    // numero de la maison
    s = door.s + side * (door.w / 2 + 0.2);
    if (free(s, 0.08, door.y0 + 1.7, door.y0 + 1.85)) bx(s, door.y0 + 1.78, 0, 0.075, 0.05, 0.004, hex('#27468f'));
    // applique au-dessus de la porte
    if (R() < 0.65 && door.y1 + 0.42 < wallTop) {
      bx(door.s, door.y1 + 0.3, 0, 0.035, 0.035, 0.05, IRON); bx(door.s, door.y1 + 0.21, 0.035, 0.05, 0.06, 0.05, hex('#e9e3cf')); bx(door.s, door.y1 + 0.275, 0.025, 0.065, 0.01, 0.062, IRON);
    }
  }
  if (L < 3) return;
  // climatiseur : groupe exterieur sur ses equerres, liaison frigorifique qui remonte et entre dans le mur
  if (R() < (creole ? 0.07 : door ? 0.12 : 0.3)) {
    const s = L * (0.2 + 0.6 * R()), high = wallTop - F > 2.7 && R() < 0.45, y = high ? F + 2.05 : F + 0.5;
    if (free(s, 0.5, y - 0.35, y + 0.75)) {
      const wh = hex('#dcdcd6');
      bx(s, y, 0.05, 0.39, 0.27, 0.14, wh); bx(s - 0.1, y, 0.331, 0.2, 0.2, 0.003, hex('#3d4043')); bx(s - 0.1, y, 0.336, 0.06, 0.06, 0.002, hex('#8a8c8c'));
      for (const e of [-0.28, 0.28]) { bx(s + e, y - 0.29, 0, 0.015, 0.015, 0.19, IRON); mTrim.beam(at(s + e, y - 0.55, 0.01), at(s + e, y - 0.3, 0.3), 0.012, 0.012, IRON, false); }
      pipe(s + 0.33, y + 0.2, s + 0.33, y + 0.72, 0.018, hex('#e6e4dc'), 0.025); bx(s + 0.33, y + 0.74, 0, 0.03, 0.03, 0.03, hex('#e6e4dc'));
    }
  }
  // parabole en haut du mur
  if (R() < (creole ? 0.12 : 0.26)) {
    const s = R() < 0.5 ? 0.55 : L - 0.55, y = wallTop - 0.55;
    if (free(s, 0.3, y - 0.4, y + 0.3)) {
      const col = hex(R() < 0.7 ? '#c8c8c4' : '#6d7072'), c = at(s, y + 0.28, 0.5), a0 = at(s, y, 0.0);
      mTrim.beam(a0, at(s, y + 0.02, 0.32), 0.016, 0.016, IRON, false); mTrim.beam(at(s, y + 0.02, 0.32), c, 0.016, 0.016, IRON, false);
      // disque incline vers le ciel du nord-est (satellites geostationnaires vus de La Reunion)
      const dir = new THREE.Vector3(hint[0] * 0.7 + 0.35, 0.75, hint[2] * 0.7 - 0.35).normalize();
      const e1 = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), e2 = new THREE.Vector3().crossVectors(dir, e1), r = 0.3, N = 8;
      const cc = [c[0] + dir.x * 0.05, c[1] + dir.y * 0.05, c[2] + dir.z * 0.05], dn = [dir.x, dir.y, dir.z], dm = [-dir.x, -dir.y, -dir.z];
      const rim = (k) => { const a = k / N * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r * 1.08; return [c[0] + e1.x * ca + e2.x * sa + dir.x * 0.1, c[1] + e1.y * ca + e2.y * sa + dir.y * 0.1, c[2] + e1.z * ca + e2.z * sa + dir.z * 0.1]; };
      for (let k = 0; k < N; k++) { mTrim.tri(cc, rim(k), rim(k + 1), col, dn); mTrim.tri(cc, rim(k), rim(k + 1), col.clone().multiplyScalar(0.7), dm); }
      mTrim.beam(rim(N * 0.75), [c[0] + dir.x * 0.36, c[1] + dir.y * 0.36 - 0.1, c[2] + dir.z * 0.36], 0.008, 0.008, IRON, false);      // bras de la tete
    }
  }
  // robinet de jardin et tuyau qui descend du mur
  if (!door && R() < 0.2) {
    const s = L * (0.15 + 0.7 * R()), g = f.gAt(s);
    if (F - g < 0.9 && free(s, 0.1, g + 0.3, F + 0.75)) { pipe(s, g + 0.05, s, F + 0.55, 0.011, hex('#7d7f80')); bx(s, F + 0.57, 0.01, 0.02, 0.025, 0.035, hex('#a58a3c')); }
  }
}
