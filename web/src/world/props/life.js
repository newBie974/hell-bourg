// "Vie" du village : voitures garees (procedurales, sans marque), bacs roulants, tables de terrasse,
// cordes a linge, jardinieres et bidons dans les cours. Tout est pose d'apres les rues et batiments OSM.
import * as THREE from 'three';
import { rng, hex, shade, cyl, lathe, TAU, CAR, inPoly } from './kit.js';
import { CARCELL, STAIN } from './detail.js';

// ------------------------------------------------------------------------------------------------
// Voitures : coque lissee par sections (avant = -s), vitrage, roues, optiques, plaques vierges.
// ------------------------------------------------------------------------------------------------
const GLASS = [0.045, 0.06, 0.075], DARK = [0.035, 0.035, 0.04], BODY = null, WHITE1 = [1, 1, 1];
const SPECS = {
  // citadine 5 portes
  city: {
    W: 1.7, clr: 0.19, wheels: [-1.25, 1.2], wr: 0.3, rim: 'alloy', tail: 'H',
    sec: [[-1.93, 0.66, 0.66, 0.84, 0], [-1.84, 0.73, 0.73, 0.94, 0.02], [-1.5, 0.8, 0.8, 0.99, 0.04], [-0.82, 0.9, 0.9, 1, 0.05], [-0.1, 0.92, 1.43, 1, 0.035], [1.05, 0.94, 1.45, 1, 0.035], [1.74, 0.95, 0.98, 0.97, 0.03], [1.9, 0.86, 0.86, 0.9, 0]],
    kind: ['body', 'body', 'body', 'ws', 'cab', 'ws', 'body'], pillars: [0.42], doors: [-0.72, 0.42, 1.2], mirror: -0.7,
  },
  // pick-up double cabine
  pickup: {
    W: 1.8, clr: 0.26, wheels: [-1.6, 1.55], wr: 0.36, rim: 'alloy2', tail: 'V',
    sec: [[-2.56, 0.88, 0.88, 0.88, 0], [-2.46, 0.96, 0.96, 0.96, 0.02], [-2.1, 1.0, 1.0, 1, 0.04], [-1.35, 1.06, 1.06, 1, 0.05], [-0.8, 1.08, 1.7, 1, 0.035], [0.55, 1.08, 1.72, 1, 0.035], [0.82, 1.08, 1.1, 1, 0.0], [2.5, 1.08, 1.1, 1, 0.0], [2.56, 1.04, 1.04, 0.98, 0]],
    kind: ['body', 'body', 'body', 'ws', 'cab', 'ws', 'bed', 'body'], pillars: [-0.1], doors: [-1.25, -0.1, 0.8], mirror: -1.22,
  },
  // fourgonnette utilitaire tolee
  van: {
    W: 1.78, clr: 0.2, wheels: [-1.35, 1.35], wr: 0.31, rim: 'steel', tail: 'V',
    sec: [[-2.12, 0.76, 0.76, 0.86, 0], [-2.03, 0.86, 0.86, 0.95, 0.02], [-1.75, 0.93, 0.93, 1, 0.04], [-1.25, 1.02, 1.02, 1, 0.05], [-0.55, 1.05, 1.76, 1, 0.03], [0.2, 1.05, 1.8, 1, 0.03], [2.02, 1.05, 1.8, 1, 0.03], [2.1, 1.05, 1.76, 0.98, 0.02]],
    kind: ['body', 'body', 'body', 'ws', 'cab', 'panel', 'panel'], pillars: [], doors: [-1.15, 0.2, 1.1], mirror: -1.12,
  },
  // monospace / petit SUV
  suv: {
    W: 1.78, clr: 0.22, wheels: [-1.35, 1.3], wr: 0.33, rim: 'alloy', tail: 'H',
    sec: [[-2.07, 0.76, 0.76, 0.86, 0], [-1.97, 0.86, 0.86, 0.95, 0.02], [-1.65, 0.93, 0.93, 1, 0.04], [-1.0, 1.02, 1.02, 1, 0.05], [-0.3, 1.03, 1.62, 1, 0.035], [1.45, 1.04, 1.64, 1, 0.035], [1.95, 1.04, 1.08, 0.98, 0.03], [2.06, 0.96, 0.96, 0.92, 0]],
    kind: ['body', 'body', 'body', 'ws', 'cab', 'ws', 'body'], pillars: [0.3, 1.25], doors: [-0.9, 0.3, 1.3], mirror: -0.88,
  },
};
// teintes courantes d'un parc automobile reunionnais : beaucoup de blanc et de gris
const CAR_COLORS = ['#e9e9e6', '#e9e9e6', '#e4e4e0', '#b9bcc0', '#8d9195', '#5a5e63', '#2b2d31', '#1d1f22', '#8f1d1f', '#24467a', '#3f6a8c', '#b7ad98', '#5d2a26'].map(hex);

function carProto(spec) {
  const W2 = spec.W / 2, quads = [];
  // bouts arrondis : trois sections supplementaires a chaque extremite (quart d'ellipse en plan et en profil)
  const capS = (s, dir) => [1, 2, 3].map((j) => { const a = j / 3 * Math.PI / 2, k = 1 - Math.cos(a); return [s[0] + dir * 0.085 * Math.sin(a), s[1], s[2], s[3] * (1 - 0.085 * k), s[4] * (1 - k), 0.1 * k]; });
  const S0 = spec.sec, S = [...capS(S0[0], -1).reverse(), ...S0, ...capS(S0[S0.length - 1], 1)];
  const kinds = ['body', 'body', 'body', ...spec.kind, spec.kind[spec.kind.length - 1] === 'panel' ? 'panel' : 'body', 'body', 'body'];
  const pts = ([x, belt, top, wf, crown, q = 0]) => {
    const w = W2 * wf, gh = top > belt + 0.08; if (!gh) top = belt + 0.024;
    const yc = (spec.clr + belt) / 2 + 0.04, sq = (y) => yc + (y - yc) * (1 - q);
    // bas de caisse, flanc, epaule arrondie, [vitrage], pavillon ou capot bombe
    return [[spec.clr, w * 0.9], [spec.clr + 0.07, w * 0.975], [spec.clr + 0.2, w], [belt * 0.62 + 0.1, w], [belt - 0.06, w * 0.992], [belt - 0.012, w * 0.968],
      [belt + 0.012, w * 0.93], [top, gh ? w * 0.79 : w * 0.86], [top + crown * 0.42, gh ? w * 0.7 : w * 0.72], [top + crown * 0.85, w * 0.4], [top + crown, 0]].map(([y, f]) => [x, sq(y), f]);
  };
  const add = (mat, col, a, b, c, d, hint, g = -1, uv = null) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (Math.hypot(...n) < 1e-9) { const e3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; n = [e1[1] * e3[2] - e1[2] * e3[1], e1[2] * e3[0] - e1[0] * e3[2], e1[0] * e3[1] - e1[1] * e3[0]]; }
    const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    const flip = n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0; if (flip) n = n.map((v) => -v);
    quads.push({ mat, col, g, p: flip ? [a, d, c, b] : [a, b, c, d], uv: uv && (flip ? [uv[0], uv[3], uv[2], uv[1]] : uv), n: [n, n, n, n], fn: n });
  };
  const box = (mat, col, cx, cy, cz, hx, hy, hz) => {
    const P = (i, j, k) => [cx + hx * i, cy + hy * j, cz + hz * k];
    add(mat, col, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), [0, 0, 1]); add(mat, col, P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), [0, 0, -1]);
    add(mat, col, P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1), [1, 0, 0]); add(mat, col, P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), [-1, 0, 0]);
    add(mat, col, P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), [0, 1, 0]); add(mat, col, P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [0, -1, 0]);
  };
  // decalque de l'atlas sur une face avant (dir = -1) ou arriere (dir = 1), ou sur un flanc (side = +-1)
  const decalEnd = (cell, x, dir, cy, cz, hy, hz, mirror = false) => {
    let u0 = cell.u0, u1 = cell.u1; if (mirror) [u0, u1] = [u1, u0];
    const s = -dir;                                                   // vu de l'exterieur, +z est a droite a l'avant, a gauche a l'arriere
    add('carDecal', WHITE1, [x, cy - hy, cz - hz * s], [x, cy - hy, cz + hz * s], [x, cy + hy, cz + hz * s], [x, cy + hy, cz - hz * s], [dir, 0, 0], -1, [[u0, cell.v0], [u1, cell.v0], [u1, cell.v1], [u0, cell.v1]]);
  };
  const rows = S.map(pts), nb = rows[0].length - 1, GB = 6, SIDE = 2, BELT = 6, ROOF = 7;       // GB : bande du vitrage lateral
  const NS = S.length;
  // coque
  for (let i = 0; i < NS - 1; i++) {
    const kd = kinds[i];
    for (let k = 0; k < nb; k++) for (const sg of [1, -1]) {
      const A = rows[i][k], B = rows[i + 1][k], C = rows[i + 1][k + 1], D = rows[i][k + 1], m = (p) => [p[0], p[1], p[2] * sg];
      const glass = (k === GB && (kd === 'ws' || kd === 'cab')) || (k > GB && kd === 'ws'), dark = k > GB && kd === 'bed';
      add(glass ? 'carGlass' : dark ? 'paint' : 'car', glass ? GLASS : dark ? DARK : BODY, m(A), m(B), m(C), m(D), [0, k > GB ? 1 : 0.15, sg], glass ? 1 : 0);
    }
  }
  // faces avant / arriere (lissees avec la coque), plancher
  for (const [row, hx] of [[rows[0], -1], [rows[NS - 1], 1]]) for (let k = 0; k < nb; k++) {
    const A = row[k], D = row[k + 1]; add('car', BODY, [A[0], A[1], A[2]], [A[0], A[1], -A[2]], [D[0], D[1], -D[2]], [D[0], D[1], D[2]], [hx, 0, 0], 3);
  }
  add('paint', DARK, [S[0][0], spec.clr + 0.02, W2 * 0.86], [S[NS - 1][0], spec.clr + 0.02, W2 * 0.86], [S[NS - 1][0], spec.clr + 0.02, -W2 * 0.86], [S[0][0], spec.clr + 0.02, -W2 * 0.86], [0, -1, 0]);
  add('paint', DARK, [S[0][0], spec.clr + 0.03, W2 * 0.86], [S[NS - 1][0], spec.clr + 0.03, W2 * 0.86], [S[NS - 1][0], spec.clr + 0.03, -W2 * 0.86], [S[0][0], spec.clr + 0.03, -W2 * 0.86], [0, 1, 0]);
  // lissage : memes position + groupe => normale moyenne
  { const acc = new Map(), key = (q, p) => q.g + '|' + Math.round(p[0] * 500) + ',' + Math.round(p[1] * 500) + ',' + Math.round(p[2] * 500);
    for (const q of quads) if (q.g >= 0 && q.g < 2) for (const p of q.p) { const k = key(q, p); let a = acc.get(k); if (!a) acc.set(k, a = [0, 0, 0]); a[0] += q.fn[0]; a[1] += q.fn[1]; a[2] += q.fn[2]; }
    for (const q of quads) if (q.g >= 0 && q.g < 2) q.n = q.p.map((p) => { const a = acc.get(key(q, p)), l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }); }
  // vitrage : degrade vertical (bas sombre, haut qui prend le ciel)
  for (const q of quads) if (q.mat === 'carGlass') q.cols = q.p.map((p) => { const t = Math.min(1, Math.max(0, (p[1] - 0.85) / 0.75)); return [0.03 + 0.1 * t, 0.04 + 0.13 * t, 0.05 + 0.16 * t]; });
  // interpolation d'un point de profil a l'abscisse s
  const at = (s, k) => { let i = 0; while (i < NS - 2 && S[i + 1][0] < s) i++; const t = Math.min(1, Math.max(0, (s - S[i][0]) / (S[i + 1][0] - S[i][0]))), a = rows[i][k], b = rows[i + 1][k]; return [s, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  const x0 = S[0][0], x1 = S[NS - 1][0];
  for (const sg of [1, -1]) {
    const m = (p, o = 0.004) => [p[0], p[1], (p[2] + o) * sg];
    // montants, joints de portes, poignees, baguette de bas de caisse, joint de vitrage
    for (const s of spec.pillars) add('paint', DARK, m(at(s - 0.045, BELT)), m(at(s + 0.045, BELT)), m(at(s + 0.045, ROOF)), m(at(s - 0.045, ROOF)), [0, 0.2, sg]);
    for (const s of spec.doors) { add('paint', DARK, m(at(s - 0.006, SIDE), 0.002), m(at(s + 0.006, SIDE), 0.002), m(at(s + 0.006, 4), 0.002), m(at(s - 0.006, 4), 0.002), [0, 0, sg]); }
    for (let d = 0; d < spec.doors.length - 1; d++) { const s = spec.doors[d + 1] - 0.2, p = at(s, 4); box('paint', DARK, s, p[1] - 0.05, (p[2] + 0.006) * sg, 0.07, 0.012, 0.008); }
    { const a = at(spec.wheels[0] + spec.wr + 0.12, SIDE), b = at(spec.wheels[1] - spec.wr - 0.12, SIDE); add('paint', DARK, m([a[0], spec.clr, a[2]]), m([b[0], spec.clr, b[2]]), m([b[0], spec.clr + 0.07, b[2]]), m([a[0], spec.clr + 0.07, a[2]]), [0, 0, sg]); }
    { const ca = S0[3][0] + 0.02, cb = S0[spec.kind.indexOf('cab') + 1][0]; for (let j = 0; j < 4; j++) { const sa = ca + (cb - ca) * j / 4, sb = ca + (cb - ca) * (j + 1) / 4, A = at(sa, BELT), B = at(sb, BELT); add('paint', DARK, m([A[0], A[1] - 0.018, A[2]], 0.003), m([B[0], B[1] - 0.018, B[2]], 0.003), m([B[0], B[1] + 0.012, B[2]], 0.003), m([A[0], A[1] + 0.012, A[2]], 0.003), [0, 0.3, sg]); } }
    // retroviseur : coquille couleur caisse sur un pied sombre, miroir
    { const p = at(spec.mirror, BELT), zc = (p[2] + 0.1) * sg; box('paint', DARK, spec.mirror, p[1] + 0.035, (p[2] + 0.03) * sg, 0.02, 0.014, 0.04); box('car', BODY, spec.mirror, p[1] + 0.085, zc, 0.03, 0.05, 0.075);
      add('carGlass', [0.1, 0.12, 0.14], [spec.mirror + 0.032, p[1] + 0.05, zc - 0.06], [spec.mirror + 0.032, p[1] + 0.05, zc + 0.06], [spec.mirror + 0.032, p[1] + 0.12, zc + 0.06], [spec.mirror + 0.032, p[1] + 0.12, zc - 0.06], [1, 0, 0]); }
    // roues : passage sombre, flanc du pneu a epaule arrondie, jante de l'atlas, bande de roulement
    for (const ws of spec.wheels) {
      const r = spec.wr, f0 = at(ws, SIDE)[2], zf = (f0 + 0.008) * sg, zi = (f0 - 0.2) * sg, n = 20, cell = CARCELL[spec.rim];
      for (let i = 0; i < n; i++) {
        const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), R = (rr, c, s, z) => [ws + c * rr, r + s * rr, z];
        if (s0 >= -0.2 || s1 >= -0.2) add('paint', [0.012, 0.012, 0.014], R(0, 0, 0, (f0 + 0.003) * sg), R(r + 0.05, c0, s0, (f0 + 0.003) * sg), R(r + 0.05, c1, s1, (f0 + 0.003) * sg), R(r + 0.05, c1, s1, (f0 + 0.003) * sg), [0, 0, sg]);
        add('paint', [0.03, 0.03, 0.032], R(r * 0.64, c0, s0, zf), R(r * 0.93, c0, s0, zf), R(r * 0.93, c1, s1, zf), R(r * 0.64, c1, s1, zf), [0, 0, sg]);
        add('paint', [0.026, 0.026, 0.028], R(r * 0.93, c0, s0, zf), R(r, c0, s0, zf - 0.03 * sg), R(r, c1, s1, zf - 0.03 * sg), R(r * 0.93, c1, s1, zf), [(c0 + c1) * 0.4, (s0 + s1) * 0.4, sg]);
        const q = quads.length; add('paint', [0.028, 0.028, 0.03], R(r, c0, s0, zf - 0.03 * sg), R(r, c1, s1, zf - 0.03 * sg), R(r, c1, s1, zi), R(r, c0, s0, zi), [(c0 + c1), (s0 + s1), 0]);
        quads[q].n = quads[q].p.map((p) => { const l = Math.hypot(p[0] - ws, p[1] - r) || 1; return [(p[0] - ws) / l, (p[1] - r) / l, 0]; });
      }
      const h = r * 0.66, zq = zf - 0.006 * sg;
      add('carDecal', WHITE1, [ws - h * sg, r - h, zq], [ws + h * sg, r - h, zq], [ws + h * sg, r + h, zq], [ws - h * sg, r + h, zq], [0, 0, sg], -1, [[cell.u0, cell.v0], [cell.u1, cell.v0], [cell.u1, cell.v1], [cell.u0, cell.v1]]);
    }
  }
  // faces avant et arriere : calandre, optiques, feux, plaques, boucliers
  { const F = rows[0], B = rows[NS - 1], fb = F[0][1], ft = F[7][1], fw = F[3][2], fd = ft - fb, bb = B[0][1], bt = B[7][1], bw = B[3][2], bd = bt - bb, e = 0.005;
    const hz = fw * 0.27, hy = Math.min(hz * 0.5, fd * 0.17), ly = fb + fd * 0.7;
    for (const sg of [1, -1]) decalEnd(CARCELL.head, x0 - e, -1, ly, fw * 0.66 * sg, hy, hz, sg < 0);
    decalEnd(CARCELL.grille, x0 - e, -1, ly - 0.005, 0, Math.min(hy * 0.8, 0.07), fw * 0.36);
    box('paint', DARK, x0, fb + fd * 0.17, 0, 0.012, fd * 0.1, fw * 0.74);                               // entree d'air du bouclier
    spec.plateF = [x0 - e - 0.004, fb + fd * 0.39]; spec.plateR = [x1 + e + 0.004, bb + Math.min(bd * 0.42, 0.42)];
    if (spec.tail === 'H') { const tz = bw * 0.25, ty = Math.min(tz * 0.5, bd * 0.16); for (const sg of [1, -1]) decalEnd(CARCELL.tailH, x1 + e, 1, bb + bd * 0.74, bw * 0.67 * sg, ty, tz, sg > 0); }
    else { const ty = Math.min(0.19, bd * 0.2), tz = ty * 0.5, cyl = bb + Math.min(bd * 0.62, 0.72); for (const sg of [1, -1]) decalEnd(spec.rim === 'steel' ? CARCELL.tailV : CARCELL.tailV2, x1 + e, 1, cyl, (bw - tz - 0.03) * sg, ty, tz, sg > 0); }
    box('paint', DARK, x1, bb + bd * 0.09, 0, 0.012, Math.min(bd * 0.08, 0.07), bw * 0.8);              // bouclier arriere
    if (kinds[NS - 2] === 'panel') {
      for (const sg of [1, -1]) { const zc = bw * 0.44 * sg, yc2 = bb + bd * 0.74, hh = bd * 0.13, hw2 = bw * 0.36, xg = x1 + 0.004; quads.push({ mat: 'carGlass', g: -1, col: GLASS, p: [[xg, yc2 - hh, zc + hw2], [xg, yc2 - hh, zc - hw2], [xg, yc2 + hh, zc - hw2], [xg, yc2 + hh, zc + hw2]], n: [[1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0]], fn: [1, 0, 0], cols: [[0.03, 0.04, 0.05], [0.03, 0.04, 0.05], [0.14, 0.18, 0.22], [0.14, 0.18, 0.22]] }); } box('paint', DARK, x1 + 0.004, bb + bd * 0.5, 0, 0.004, bd * 0.42, 0.006); box('paint', DARK, x1 + 0.008, bb + bd * 0.5, 0.1, 0.008, 0.012, 0.05); }   // portes battantes
  }
  // jonc sombre a la base du pare-brise
  box('paint', DARK, S0[3][0] - 0.02, S0[3][1] + S0[3][4] + 0.004, 0, 0.03, 0.008, W2 * 0.8);
  let hood = 0; for (const s of S0) if (s[2] <= s[1] + 0.08 && s[0] < 0) hood = Math.max(hood, s[1]);
  return { quads, L: x1 - x0, W: spec.W, top: Math.max(...S.map((s) => s[2] + s[4])), hood, x0, x1, cab0: S0[3][0], spec };
}

function makeCars(kit) {
  const protos = Object.fromEntries(Object.entries(SPECS).map(([k, s]) => [k, carProto(s)]));
  const { H } = kit, spots = [];
  const DUST = [0.36, 0.31, 0.25];
  // pose une voiture centree en (x,z), tournee vers (dx,dz) ; renvoie false si le sol ne convient pas
  function place(type, x, z, dx, dz, color, R) {
    const pr = protos[type], sp = pr.spec, lx = dz, lz = -dx;                    // axe lateral (repere direct)
    const hF = H(x + dx * -sp.wheels[0], z + dz * -sp.wheels[0]), hR = H(x - dx * sp.wheels[1], z - dz * sp.wheels[1]);
    const hL = H(x + lx * 0.75, z + lz * 0.75), hRt = H(x - lx * 0.75, z - lz * 0.75);
    const pitch = (hF - hR) / (sp.wheels[1] - sp.wheels[0]), roll = (hL - hRt) / 1.5;
    if (Math.abs(pitch) > 0.2 || Math.abs(roll) > 0.14) return false;
    const y0 = (hF + hR) / 2 + 0.015 + pitch * (sp.wheels[0] + sp.wheels[1]) / 2;
    const dirt = 0.82 + R() * 0.18, dusty = 0.1 + R() * 0.3;
    const W = (p) => [x - dx * p[0] + lx * p[2], y0 + p[1] - p[0] * pitch + p[2] * roll, z - dz * p[0] + lz * p[2]];
    const emit = (q) => {
      const m = kit.M(q.mat, x, z), k = m.p.length / 3, c = q.col || [color.r * dirt, color.g * dirt, color.b * dirt];
      for (let i = 0; i < 4; i++) {
        const p = q.p[i], n = q.n[i], cc = q.cols ? q.cols[i] : c;
        // bas de caisse sali : voile de poussiere qui monte depuis les roues
        const d = q.col || q.cols ? 0 : dusty * Math.max(0, 1 - (p[1] - sp.clr) / 0.55);
        m.p.push(...W(p));
        m.n.push(-dx * n[0] + lx * n[2], n[1], -dz * n[0] + lz * n[2]);
        if (q.uv) m.u.push(q.uv[i][0], q.uv[i][1]); else m.u.push(p[0] * 0.5, p[1] * 0.5);
        m.c.push(cc[0] * (1 - d) + DUST[0] * d, cc[1] * (1 - d) + DUST[1] * d, cc[2] * (1 - d) + DUST[2] * d);
      }
      m.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    for (const q of pr.quads) emit(q);
    // plaques : une immatriculation de l'atlas par voiture
    { const cell = CARCELL.plates[(R() * CARCELL.plates.length) | 0], uv = [[cell.u0, cell.v0], [cell.u1, cell.v0], [cell.u1, cell.v1], [cell.u0, cell.v1]], hz = 0.26, hy = 0.055;
      for (const [[px, py], dir] of [[sp.plateF, -1], [sp.plateR, 1]]) { const s = -dir; emit({ mat: 'carDecal', col: WHITE1, uv, p: [[px, py - hy, -hz * s], [px, py - hy, hz * s], [px, py + hy, hz * s], [px, py + hy, -hz * s]], n: [[dir, 0, 0], [dir, 0, 0], [dir, 0, 0], [dir, 0, 0]] }); } }
    // ombre de contact sous la caisse
    { const cxm = (pr.x0 + pr.x1) / 2, ox = x - dx * cxm, oz = z - dz * cxm;
      kit.stain(ox, oz, pr.L / 2 + 0.18, pr.W / 2 + 0.16, Math.atan2(-dz, -dx), STAIN.blob, null, { lift: 0.014, n: 2, yFn: (px, pz) => { const ls = -((px - x) * dx + (pz - z) * dz), lt = (px - x) * lx + (pz - z) * lz; return y0 - ls * pitch + lt * roll; } }); }
    // collisions : caisse pleine, capot et toit praticables
    const tx = -dx, tz = -dz, hs = pr.L / 2, cx = x - dx * (pr.x0 + pr.x1) / 2, cz = z - dz * (pr.x0 + pr.x1) / 2, yb = Math.min(hF, hR) - 0.3;
    kit.solidBox(cx, cz, tx, tz, hs, pr.W / 2, yb, y0 + pr.hood, false);
    kit.platRect(cx, cz, tx, tz, hs + 0.04, pr.W / 2 + 0.04, (s) => { const ls = s + (pr.x0 + pr.x1) / 2; return y0 - ls * pitch + (ls < pr.cab0 + 0.35 ? pr.hood : type === 'pickup' && ls > 0.7 ? pr.hood + 0.04 : pr.top); });
    for (const s of [-1.6, 0, 1.6]) kit.occupy(x + dx * s, z + dz * s, 1.2);
    spots.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, type]);
    return true;
  }
  return { place, protos, spots };
}

const pickType = (R) => { const r = R(); return r < 0.46 ? 'city' : r < 0.66 ? 'suv' : r < 0.84 ? 'pickup' : 'van'; };
const pickColor = (R, type) => (type === 'van' && R() < 0.7 ? CAR_COLORS[0] : CAR_COLORS[(R() * CAR_COLORS.length) | 0]);

function parkCars(kit, out) {
  const { world } = kit, cars = makeCars(kit), R = rng(86420), LOW = !!globalThis.__LOWQ;
  let n = 0;
  const crossings = world.pois.filter((p) => /crossing|bus_stop|give_way|stop$/.test(p.kind)), heva = world.pois.find((p) => p.name === 'Heva');
  const clear = (x, z, w) => {
    if (heva && Math.hypot(x - heva.x, z - heva.z) < 16) return false;
    for (const p of crossings) if (Math.hypot(p.x - x, p.z - z) < 7) return false;
    for (const s of kit.segs) {                                                   // pas a moins de 8 m d'un carrefour
      if (s.way === w || !CAR.has(s.way.kind) || s.way.name === w.name) continue;
      if (x < Math.min(s.ax, s.bx) - 7 || x > Math.max(s.ax, s.bx) + 7 || z < Math.min(s.az, s.bz) - 7 || z > Math.max(s.az, s.bz) + 7) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz; let t = ((x - s.ax) * dx + (z - s.az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < 7) return false;
    }
    return true;
  };
  // ---- stationnement le long des rues ----
  world.ways.forEach((w) => {
    if (!CAR.has(w.kind) || w.bridge || w.tunnel) return;
    const hw = (w.w || 4) / 2; if (hw < 2.6) return;                       // chaussee d'au moins 5,2 m : sinon la voiture bouche la ruelle
    let total = 0; for (let i = 0; i < w.p.length - 1; i++) total += Math.hypot(w.p[i + 1][0] - w.p[i][0], w.p[i + 1][1] - w.p[i][1]);
    let next = 9 + R() * 14, acc = 0, lastSide = 0;
    for (let i = 0; i < w.p.length - 1; i++) {
      const [ax, az] = w.p[i], [bx, bz] = w.p[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      while (next <= acc + L) {
        const s = next - acc, cx = ax + tx * s, cz = az + tz * s, dC = Math.hypot(cx, cz);
        const here = next; next += (dC < 170 ? 12 + R() * 22 : dC < 380 ? 24 + R() * 32 : 45 + R() * 60) * (LOW ? 2 : 1);
        if (here < 9 || here > total - 9 || !world.inPlay(cx, cz, 12) || n >= (LOW ? 60 : 140)) continue;
        if (i > 0 && s < 2.6) { const [px, pz] = w.p[i - 1], pl = Math.hypot(ax - px, az - pz) || 1; if (((ax - px) * tx + (az - pz) * tz) / pl < 0.96) continue; }   // pas dans un virage
        if (i < w.p.length - 2 && L - s < 2.6) { const [qx, qz] = w.p[i + 2], ql = Math.hypot(qx - bx, qz - bz) || 1; if (((qx - bx) * tx + (qz - bz) * tz) / ql < 0.96) continue; }
        const type = pickType(R), W = SPECS[type].W, side = lastSide && R() < 0.8 ? lastSide : R() < 0.5 ? 1 : -1, off = hw - W / 2 + 0.12 - R() * 0.1;   // serree contre le bord, deux roues sur le bas-cote
        lastSide = side;
        const x = cx - tz * side * off, z = cz + tx * side * off, face = (R() < 0.85 ? 1 : -1) * side;
        if (!kit.asphalt(cx - tz * side * (off - 0.5), cz + tx * side * (off - 0.5), 0.5)) continue;
        if (kit.inBuilding(x, z, 1.2) || kit.occupied(x, z, 1.0) || !clear(cx, cz, w)) continue;
        const a = (R() - 0.5) * 0.05, dx = tx * face - tz * face * a, dz = tz * face + tx * face * a, dl = Math.hypot(dx, dz);
        if (cars.place(type, x, z, dx / dl, dz / dl, pickColor(R, type), R)) n++;
      }
      acc += L;
    }
  });
  // ---- parkings OSM : rangees en epi droit le long du plus grand cote ----
  let lots = 0;
  for (const a of world.areas) {
    if (a.kind !== 'parking' || !a.p || a.p.length < 3) continue;
    let bi = 0, bl = 0; a.p.forEach((p, i) => { const q = a.p[(i + 1) % a.p.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > bl) { bl = l; bi = i; } });
    const p0 = a.p[bi], p1 = a.p[(bi + 1) % a.p.length], tx = (p1[0] - p0[0]) / bl, tz = (p1[1] - p0[1]) / bl;
    let cx = 0, cz = 0; for (const p of a.p) { cx += p[0] / a.p.length; cz += p[1] / a.p.length; }
    let nx = -tz, nz = tx; if ((cx - p0[0]) * nx + (cz - p0[1]) * nz < 0) { nx = -nx; nz = -nz; }
    for (let row = 0; row < 2; row++) for (let s = 1.6; s < bl - 1.4; s += 2.55) {
      const o = 2.7 + row * 11.5, x = p0[0] + tx * s + nx * o, z = p0[1] + tz * s + nz * o;
      if (R() < (LOW ? 0.8 : 0.58) || !world.inPlay(x, z, 6)) continue;
      const ok = [[0, 0], [2.3, 0], [-2.3, 0], [0, 1], [0, -1]].every(([u, v]) => inPoly(a.p, x + nx * u + tx * v, z + nz * u + tz * v));
      if (!ok || kit.inBuilding(x, z, 1.5) || kit.occupied(x, z, 1.0)) continue;
      const type = pickType(R), f = row ? 1 : -1, j = (R() - 0.5) * 0.06, dx = nx * f + tx * j, dz = nz * f + tz * j, dl = Math.hypot(dx, dz);
      if (cars.place(type, x, z, dx / dl, dz / dl, pickColor(R, type), R)) { n++; lots++; }
    }
  }
  out['voitures garees'] = n; out['dont sur parkings'] = lots;
  return cars.spots;
}

// ------------------------------------------------------------------------------------------------
// Bac roulant a ordures (cuve grise, couvercle jaune ou vert), comme devant chaque case
// ------------------------------------------------------------------------------------------------
const BIN_BODY = ['#3f4a44', '#454b50', '#39423c', '#4c5257'].map(hex), LIDS = ['#d2aa1e', '#d2aa1e', '#35603f', '#444a4e', '#2f5d8a'].map(hex);
// peau lissee entre sections rectangulaires a coins arrondis : sec = [[hauteur, demi-largeur, demi-profondeur, rayon, decalage avant], ...]
function loft(m, O, tx, tz, fx, fz, sec, col, { capTop = true, tones = null } = {}) {
  const NC = 4, ring = (s) => { const [y, hw, hd, r, o = 0] = s, pts = []; for (let c = 0; c < 4; c++) { const sx = c === 0 || c === 3 ? 1 : -1, sz = c < 2 ? 1 : -1; for (let k = 0; k <= NC; k++) { const a = (c + k / NC) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a); pts.push([sx * (hw - r) + ca * r, y, sz * (hd - r) + sa * r + o, ca, sa]); } } return pts; };
  const rings = sec.map(ring), n = rings[0].length, k0 = m.p.length / 3;
  rings.forEach((rg, j) => { const c = tones ? shade(col, tones[j]) : col, slope = j < sec.length - 1 ? (sec[j + 1][1] - sec[j][1]) / Math.max(1e-4, sec[j + 1][0] - sec[j][0]) : 0; for (const [a, y, b, ca, sa] of rg) { const nl = Math.hypot(1, slope); m._v([O[0] + tx * a + fx * b, O[1] + y, O[2] + tz * a + fz * b], [(tx * ca + fx * sa) / nl, -slope / nl, (tz * ca + fz * sa) / nl], a * 2, y * 2, c); } });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const A = k0 + j * n + i, B = k0 + j * n + (i + 1) % n; m.i.push(A, B + n, A + n, A, B, B + n); }
  if (capTop) { const top = rings[rings.length - 1], kc = m.p.length / 3, c = tones ? shade(col, tones[tones.length - 1]) : col, s = sec[sec.length - 1]; m._v([O[0] + fx * (s[4] || 0), O[1] + s[0] + 0.006, O[2] + fz * (s[4] || 0)], [0, 1, 0], 0, 0, c); for (const [a, y, b] of top) m._v([O[0] + tx * a + fx * b, O[1] + y, O[2] + tz * a + fz * b], [0, 1, 0], a * 2, b * 2, c); for (let i = 0; i < n; i++) m.i.push(kc, kc + 1 + i, kc + 1 + (i + 1) % n); }
}
// roue : disque epais d'axe horizontal (ax, az)
function wheel(m, c, ax, az, r, hw, col, n = 14) {
  const px = -az, pz = ax, k0 = m.p.length / 3;
  for (const s of [1, -1]) for (let i = 0; i <= n; i++) { const a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a); m._v([c[0] + px * ca * r + ax * hw * s, c[1] + sa * r, c[2] + pz * ca * r + az * hw * s], [px * ca, sa, pz * ca], i / n, s, col); }
  for (let i = 0; i < n; i++) { const A = k0 + i, B = k0 + n + 1 + i; m.i.push(A, B, B + 1, A, B + 1, A + 1, A + 1, B + 1, B, A + 1, B, A); }
  for (const s of [1, -1]) { const kc = m.p.length / 3; m._v([c[0] + ax * hw * s, c[1], c[2] + az * hw * s], [ax * s, 0, az * s], 0, 0, shade(col, 1.6)); for (let i = 0; i <= n; i++) { const a = i / n * TAU; m._v([c[0] + px * Math.cos(a) * r + ax * hw * s, c[1] + Math.sin(a) * r, c[2] + pz * Math.cos(a) * r + az * hw * s], [ax * s, 0, az * s], 0, 0, col); } for (let i = 0; i < n; i++) m.i.push(kc, kc + 1 + i, kc + 2 + i, kc, kc + 2 + i, kc + 1 + i); }
}
function wheelieBin(kit, x, z, fx, fz, R) {
  // bac roulant 240 L : cuve evasee a coins arrondis et collerette, couvercle bombe a charniere, poignee et deux roues a l'arriere
  const a = (R() - 0.5) * 0.5, ca = Math.cos(a), sa = Math.sin(a); [fx, fz] = [fx * ca - fz * sa, fx * sa + fz * ca];
  const y = kit.H(x, z) + 0.012, m = kit.M('paint', x, z), tx = -fz, tz = fx, lid = shade(LIDS[(R() * LIDS.length) | 0], 0.8 + R() * 0.25), body = shade(BIN_BODY[(R() * BIN_BODY.length) | 0], 0.85 + R() * 0.3), O = [x, y, z];
  loft(m, O, tx, tz, fx, fz, [[0.045, 0.2, 0.2, 0.05, 0.02], [0.12, 0.215, 0.225, 0.055, 0.015], [0.9, 0.265, 0.3, 0.06], [0.93, 0.285, 0.32, 0.05], [0.985, 0.285, 0.32, 0.04]], body, { tones: [0.72, 0.85, 1, 1.05, 1] });
  loft(m, O, tx, tz, fx, fz, [[0.985, 0.295, 0.335, 0.05, 0.01], [1.02, 0.295, 0.335, 0.05, 0.01], [1.05, 0.27, 0.31, 0.07, 0.01], [1.062, 0.2, 0.24, 0.07, 0.01]], lid, { tones: [0.9, 1, 1.06, 1.1, 1.1] });
  // nervures du couvercle, poignee, axe et roues
  for (const k of [-1, 1]) m.box(x + tx * 0.1 * k + fx * 0.01, y + 1.066, z + tz * 0.1 * k + fz * 0.01, [fx, fz], 0.2, 0.006, 0.02, shade(lid, 1.08));
  m.box(x - fx * 0.345, y + 1.0, z - fz * 0.345, [tx, tz], 0.2, 0.016, 0.016, shade(body, 0.8));
  for (const k of [-1, 1]) m.box(x + tx * 0.2 * k - fx * 0.32, y + 0.99, z + tz * 0.2 * k - fz * 0.32, [fx, fz], 0.035, 0.022, 0.012, shade(body, 0.8));
  m.box(x - fx * 0.21, y + 0.1, z - fz * 0.21, [tx, tz], 0.27, 0.012, 0.012, hex('#2a2c2e'));
  for (const k of [-1, 1]) wheel(m, [x + tx * 0.265 * k - fx * 0.21, y + 0.09, z + tz * 0.265 * k - fz * 0.21], tx, tz, 0.1, 0.022, hex('#131414'));
  m.box(x + fx * 0.262, y + 0.62, z + fz * 0.262, [tx, tz], 0.1, 0.07, 0.004, shade(body, 1.25));                                // etiquette de collecte, vierge
  kit.stain(x, z, 0.42, 0.42, 0, STAIN.blob, null, { lift: 0.02, n: 1 });
  kit.solidDisc(x, z, 0.3, y - 0.4, y + 1.05, 6, true); kit.occupy(x, z, 0.45);
}

// ------------------------------------------------------------------------------------------------
// Terrasses : gueridons, chaises monobloc et parasols unis devant les restaurants
// ------------------------------------------------------------------------------------------------
const PARASOL = ['#e8e2d0', '#e8e2d0', '#8f2a26', '#2f5d46', '#c9a13a'].map(hex);
export function terraceSet(kit, x, z, R, parasol, color = null) {
  const y = kit.H(x, z) + 0.01, m = kit.M('paint', x, z), tc = R() < 0.5 ? hex('#e9e7e0') : hex('#25503a');
  lathe(m, x, y, z, [[0.2, 0], [0.2, 0.025], [0.035, 0.05], [0.03, 0.7], [0.36, 0.71], [0.37, 0.74], [0, 0.745]], 16, tc);
  const n = 2 + ((R() * 3) | 0), a0 = R() * TAU;
  for (let k = 0; k < n; k++) {
    const a = a0 + k / n * TAU + (R() - 0.5) * 0.4, d = 0.62 + R() * 0.14, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
    if (kit.inBuilding(cx, cz, 0.2) || kit.asphalt(cx, cz)) continue;
    const cy = kit.H(cx, cz);
    kit.inst('plastic_monobloc_chair_01', cx, cy - 0.01, cz, Math.atan2(x - cx, z - cz) + (R() - 0.5) * 0.5);
    kit.solidDisc(cx, cz, 0.24, cy - 0.3, cy + 0.44, 5, true);
  }
  if (parasol) {
    const c = color || PARASOL[(R() * PARASOL.length) | 0], mc = kit.M('cloth', x, z), top = y + 2.32, rim = y + 2.0, rr = 1.15, seg = 8, rot = R();
    cyl(m, x, y + 0.74, z, 0.02, 0.02, 1.62, 8, hex('#d8d6d0'));
    for (let k = 0; k < seg; k++) {
      const a = rot + k / seg * TAU, b = rot + (k + 1) / seg * TAU, A = [x + Math.cos(a) * rr, rim, z + Math.sin(a) * rr], B = [x + Math.cos(b) * rr, rim, z + Math.sin(b) * rr];
      const cc = shade(c, k % 2 ? 0.94 : 1);
      mc.tri(A, B, [x, top, z], cc, [Math.cos((a + b) / 2), 1.5, Math.sin((a + b) / 2)]);
      mc.quad([A[0], rim - 0.1, A[2]], [B[0], rim - 0.1, B[2]], B, A, shade(cc, 0.92), [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)]);
    }
  }
  kit.solidDisc(x, z, 0.36, y - 0.3, y + 0.75, 6, true); kit.occupy(x, z, 1.1);
}

function terraces(kit, out) {
  const { world } = kit; let n = 0;
  world.pois.forEach((p, i) => {
    if (!/^amenity:(restaurant|cafe|bar|fast_food)$/.test(p.kind) || !world.inPlay(p.x, p.z, 6)) return;
    const R = rng(7700 + i), r = kit.nearRoad(p.x, p.z, false, 45); if (!r || r.d < 0.5) return;
    const dx = (r.qx - p.x) / r.d, dz = (r.qz - p.z) / r.d;
    let s = 0; while (s < r.d && kit.inBuilding(p.x + dx * s, p.z + dz * s, 0.9)) s += 0.3;
    const room = r.d - r.w / 2 - s; if (room < 1.2) return;
    const want = 2 + ((R() * 3) | 0); let done = 0;
    for (let k = 0; k < 9 && done < want; k++) {
      const a = ((k % 2 ? 1 : -1) * Math.ceil(k / 2)) * 2.1 + (R() - 0.5) * 0.5, b = s + 0.5 + R() * Math.min(1.6, Math.max(0, room - 1.3));
      const x = p.x + dx * b - dz * a, z = p.z + dz * b + dx * a;
      if (kit.asphalt(x, z, 0.15) || kit.inBuilding(x, z, 0.75) || kit.occupied(x, z, 1.0)) continue;
      const g = kit.ground(x, z, 0.8); if (g.hi - g.lo > 0.22) continue;
      terraceSet(kit, x, z, R, R() < 0.7); done++; n++;
    }
  });
  out['tables de terrasse'] = n;
}

// ------------------------------------------------------------------------------------------------
// Cordes a linge, bacs roulants, jardinieres, bidons : les abords des cases
// ------------------------------------------------------------------------------------------------
const LINEN = ['#f2f0ea', '#f2f0ea', '#e9e4d6', '#d9dfe6', '#c94a3f', '#3f6f9c', '#e0b04a', '#7fae8f', '#d98aa0', '#2f3b52', '#f2f0ea'].map(hex);
function laundry(kit, x, z, tx, tz, R) {
  const { H } = kit, L = 2.6 + R() * 1.6, ax = x - tx * L / 2, az = z - tz * L / 2, bx = x + tx * L / 2, bz = z + tz * L / 2;
  const ya = H(ax, az), yb = H(bx, bz); if (Math.abs(ya - yb) > 0.5) return false;
  const mw = kit.M('pole', x, z), mc = kit.M('cloth', x, z), wood = shade(hex('#7a6a58'), 0.8 + R() * 0.3), nx = -tz, nz = tx;
  for (const [px, pz, py] of [[ax, az, ya], [bx, bz, yb]]) {
    mw.box(px, py + 0.85, pz, [tx, tz], 0.035, 1.05, 0.035, wood, 0.5); mw.box(px, py + 1.84, pz, [nx, nz], 0.28, 0.025, 0.025, wood, 0.5);
    kit.solidDisc(px, pz, 0.07, py - 0.3, py + 1.9, 4);
  }
  const top = Math.max(ya, yb) + 1.84, wire = hex('#7d8387');
  for (const o of [-0.2, 0.2]) {
    const sag = 0.05 + R() * 0.05, Y = (t) => ya + 1.84 + (yb - ya) * t - sag * 4 * t * (1 - t), P = (t, dy = 0) => [ax + (bx - ax) * t + nx * o, Y(t) + dy, az + (bz - az) * t + nz * o];
    const mp = kit.M('paint', x, z);
    for (let k = 0; k < 6; k++) mp.quad(P(k / 6, -0.004), P((k + 1) / 6, -0.004), P((k + 1) / 6, 0.004), P(k / 6, 0.004), wire, [nx, 0, nz]);
    let t = 0.06 + R() * 0.1;
    while (t < 0.9) {
      const w = (0.3 + R() * 0.55) / L, h = 0.35 + R() * 0.75, c = shade(LINEN[(R() * LINEN.length) | 0], 0.9 + R() * 0.1), sw = (R() - 0.5) * 0.12;
      if (t + w > 0.95) break;
      if (R() < 0.8) {
        const A = P(t), B = P(t + w), mid = [(A[0] + B[0]) / 2, 0, (A[2] + B[2]) / 2];
        const C = [B[0] + nx * sw, B[1] - h, B[2] + nz * sw], D = [A[0] + nx * sw, A[1] - h, A[2] + nz * sw], E = [mid[0] + nx * sw * 1.6, (A[1] + B[1]) / 2 - h * 0.5, mid[2] + nz * sw * 1.6];
        // drap legerement gonfle : deux bandes
        const A2 = [(A[0] + D[0]) / 2 + nx * sw * 0.5, (A[1] + D[1]) / 2, (A[2] + D[2]) / 2 + nz * sw * 0.5], B2 = [(B[0] + C[0]) / 2 + nx * sw * 0.5, (B[1] + C[1]) / 2, (B[2] + C[2]) / 2 + nz * sw * 0.5];
        mc.quad(A, B, B2, A2, c, [nx, 0.1, nz]); mc.quad(A2, B2, C, D, shade(c, 0.95), [nx, 0.1, nz]); void E;
      }
      t += w + (0.02 + R() * 0.1);
    }
  }
  void top; kit.occupy(x, z, L / 2 + 0.3);
  return true;
}

function yards(kit, ctx, out) {
  const { H, world } = kit, spots = []; let bins = 0, lines = 0, planters = 0, misc = 0;
  for (const B of ctx.buildings || []) {
    try {
      if (!B.b || !Number.isFinite(B.cx) || !world.inPlay(B.cx, B.cz, 6) || B.b.type === 'ruins') continue;
      const R = rng((B.b.id >>> 0) ^ 0x0badcafe), r = kit.nearRoad(B.cx, B.cz, true, 28);
      // bacs roulants au bord de la rue, cote maison
      if (r && r.d > r.w / 2 + 1 && !B.landmark && R() < 0.42) {
        const nx = (B.cx - r.qx) / r.d, nz = (B.cz - r.qz) / r.d, a = (R() < 0.5 ? -1 : 1) * (1.2 + R() * 3), nb = R() < 0.45 ? 2 : 1;
        for (let k = 0; k < nb; k++) {
          const o = r.w / 2 + 0.55 + R() * 0.2, x = r.qx + nx * o + r.tx * (a + k * 0.62), z = r.qz + nz * o + r.tz * (a + k * 0.62);
          if (kit.asphalt(x, z, 0.12) || kit.inBuilding(x, z, 0.35) || kit.occupied(x, z, 0.4)) continue;
          const g = kit.ground(x, z, 0.3); if (g.hi - g.lo > 0.18) continue;
          wheelieBin(kit, x, z, -nx, -nz, R); bins++;
        }
      }
      if (!B.front) continue;
      const fx = B.front[0] ?? B.front.x, fz = B.front[2] ?? B.front.z; if (!Number.isFinite(fx)) continue;
      const l = Math.hypot(fx - B.cx, fz - B.cz) || 1, nx = (fx - B.cx) / l, nz = (fz - B.cz) / l, tx = -nz, tz = nx;
      // corde a linge derriere ou a cote de la case
      if (B.creole && !B.landmark && R() < (globalThis.__LOWQ ? 0.12 : 0.3)) {
        for (let k = 0; k < 4; k++) {
          const back = k < 2, d = back ? l + 2.2 + R() * 1.5 : 0, s = back ? (R() - 0.5) * 3 : (k === 2 ? 1 : -1) * (l + 5 + R() * 2);
          const x = B.cx - nx * d + tx * s, z = B.cz - nz * d + tz * s;
          if (kit.inBuilding(x, z, 1.6) || kit.paved(x, z, 0.2) || kit.occupied(x, z, 1.8) || !world.inPlay(x, z, 6)) continue;
          const rr = kit.nearRoad(x, z, false, 6); if (rr) continue;
          const g = kit.ground(x, z, 1.6); if (g.hi - g.lo > 0.5) continue;
          if (laundry(kit, x, z, back ? tx : nx, back ? tz : nz, R)) { lines++; spots.push([Math.round(x), Math.round(z)]); break; }
        }
      }
      // jardiniere de bois, grande plante en pot, bidon de recuperation d'eau, arrosoir
      if (B.creole) {
        const tries = [['planter_box_01', 0.5, 1.1], ['potted_plant_01', 0.3, 0.85], ['potted_plant_02', 0.35, 0.9], ['barrel_03', 0.1, 1], ['watering_can_metal_01', 0.1, 1.2]];
        for (const [model, prob, sc] of tries) {
          if (R() >= prob) continue;
          const side = R() < 0.5 ? -1 : 1, a = side * (1.6 + R() * 2.6), b = model === 'barrel_03' ? -0.2 - R() * 0.3 : -0.5 + R() * 0.9;
          const x = fx + tx * a + nx * b, z = fz + tz * a + nz * b;
          if (kit.inBuilding(x, z, model === 'barrel_03' ? 0.4 : 0.3) || kit.paved(x, z) || kit.occupied(x, z, 0.45)) continue;
          const g = kit.ground(x, z, 0.3); if (g.hi - g.lo > 0.2) continue;
          const y = H(x, z), s = sc * (0.9 + R() * 0.25);
          kit.inst(model, x, y - 0.02, z, model === 'planter_box_01' ? Math.atan2(tx, tz) + Math.PI / 2 : R() * TAU, s);
          if (model === 'planter_box_01') { kit.solidBox(x, z, tx, tz, 0.46 * s, 0.21 * s, y - 0.3, y + 0.4 * s); planters++; } else if (model === 'barrel_03') { kit.solidDisc(x, z, 0.32 * s, y - 0.3, y + 0.92 * s, 6, true); misc++; } else if (model !== 'watering_can_metal_01') { kit.solidDisc(x, z, 0.17, y - 0.3, y + 0.3, 5); planters++; } else misc++;
          kit.occupy(x, z, 0.5);
        }
      }
    } catch (e) { /* ignore */ }
  }
  out['bacs roulants'] = bins; out['cordes a linge'] = lines; out.jardinieres = planters; out['bidons et arrosoirs'] = misc;
  return spots;
}

export function buildLife(kit, ctx, out) {
  const run = (name, fn) => { try { fn(); } catch (e) { console.error('[props] vie/' + name, e); } };
  let cars = [];
  run('voitures', () => { cars = parkCars(kit, out); });
  run('terrasses', () => terraces(kit, out));
  let linge = [];
  run('cours', () => { linge = yards(kit, ctx, out); });
  return { cars, linge };
}
