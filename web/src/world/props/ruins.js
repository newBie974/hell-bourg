// Murs en ruine : maconnerie CONTINUE de moellons de basalte gris de lichen (un seul ruban de geometrie par pan,
// texture qui file d'un bout a l'autre), arase irreguliere au profil bruite, couronnement de mousse qui deborde,
// pied sombre et humide, pierres roulees au pied, fougeres. Escaliers et terrasses de pierre.
import { rng, hex, shade, SPRITE, lathe } from './kit.js';

const MOSS = ['#a3b45a', '#8fa34c', '#b0bd62', '#7f9444', '#9aa850'].map((c) => shade(hex(c), 1.9));   // la texture de mousse est sombre : on la remonte
const LICHEN = hex('#f2f6f4'), DAMP = hex('#7f9070'), MOSSY = hex('#9cc24a');

// bruit 1D lisse deterministe
function noise1(seed) { const R = rng(seed), v = []; for (let i = 0; i < 64; i++) v.push(R()); return (s) => { const i = Math.floor(s), f = s - i, a = v[((i % 64) + 64) % 64], b = v[(((i + 1) % 64) + 64) % 64], t = f * f * (3 - 2 * f); return a + (b - a) * t; }; }
const mix = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });

// triangle oriente vers "want" (les sommets sont deja dans le mesher)
function tri(m, a, b, c, want) {
  const P = m.p, ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], e1 = [P[b * 3] - ax, P[b * 3 + 1] - ay, P[b * 3 + 2] - az], e2 = [P[c * 3] - ax, P[c * 3 + 1] - ay, P[c * 3 + 2] - az];
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) m.i.push(a, c, b); else m.i.push(a, b, c);
}

// tapis de mousse : nappe mince et mate qui epouse le dessus d'une pierre (demi-longueur hs, demi-largeur hf)
export function mossPad(kit, x, y, z, t, hs, hf, R) {
  const m = kit.M('moss', x, z), n = hs > 0.2 && R() < 0.5 ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const f = n === 1 ? 0.85 + R() * 0.15 : 0.4 + R() * 0.15, o = n === 1 ? (R() - 0.5) * hs * 0.1 : (k ? 1 : -1) * hs * 0.5;
    m.box(x + t[0] * o, y + 0.006, z + t[1] * o, t, hs * f, 0.008 + R() * 0.01, hf * (0.8 + R() * 0.2), shade(MOSS[(R() * MOSS.length) | 0], 0.4 + R() * 0.35), 0.45);
  }
}

// pierre tombee : moellon arrondi (galet lisse, normales continues), a demi enterre, parfois verdi de mousse
export function rubble(kit, x, z, R, s = 1) {
  const y = kit.H(x, z) - 0.04, r = (0.11 + R() * 0.15) * s, h = r * (0.6 + R() * 0.5), rot = R() * 6.28, el = 0.6 + R() * 0.45, m = kit.M('ruin', x, z), k0 = m.p.length / 3;
  const NA = 9, NR = 4, c = shade(LICHEN, 0.6 + R() * 0.35), mossy = R() < 0.5, cs = Math.cos(rot), sn = Math.sin(rot), bump = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(() => 0.85 + R() * 0.3);
  for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) {
    const v = j / NR * Math.PI / 2, a = i / NA * 6.2832, rr = Math.cos(v) * r * bump[i] * (j === 0 ? 0.92 : 1), lx = Math.cos(a) * rr, lz = Math.sin(a) * rr * el, ny = Math.sin(v);
    const nxl = Math.cos(a) * Math.cos(v), nzl = Math.sin(a) * Math.cos(v) / el, px = x + lx * cs - lz * sn, pz = z + lx * sn + lz * cs;
    m._v([px, y + Math.sin(v) * h, pz], [nxl * cs - nzl * sn, ny + 0.2, nxl * sn + nzl * cs], px / 1.1, (pz + Math.sin(v) * h) / 1.1, mossy && j >= 2 ? mix(c, MOSSY, 0.55) : j === 0 ? shade(c, 0.6) : c);
  }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const A = k0 + j * NA + i, B = k0 + j * NA + (i + 1) % NA; m.i.push(A, A + NA, B + NA, A, B + NA, B); }
}

// Mur ruine de a vers b. h = hauteur maximale ; ends = [gauche, droite] : true si l'extremite est effondree ;
// level = 1 : arase presque reguliere (bassins), 0 : tres ruinee.
export function ruinWall(kit, a, b, { h = 1.4, th = 0.5, seed = 1, ends = null, level = 0, rubbleK = 1 } = {}) {
  const { H, M, col } = kit, R = rng(seed * 7919 + 13), nA = noise1(seed * 31 + 5), nB = noise1(seed * 17 + 3), nC = noise1(seed * 53 + 11);
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.4) return 0;
  const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = tz, nz = -tx, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ms = M('ruin', mx, mz), mo = M('moss', mx, mz);
  const fall = ends || [R() < 0.6, R() < 0.6], notch = !level && R() < 0.55 ? 0.2 + R() * 0.6 : -1, SC = 1.9, uo = R() * 3;
  const n = Math.max(2, Math.round(L / 0.24)), rows = [];
  for (let i = 0; i <= n; i++) {
    const s = L * i / n, x = a[0] + tx * s, z = a[1] + tz * s;
    let e = level ? 0.86 + 0.14 * nA(s * 0.5) : 0.55 + 0.45 * nA(s * 0.5);
    if (fall[0]) e *= Math.min(1, 0.12 + s / 1.6); if (fall[1]) e *= Math.min(1, 0.12 + (L - s) / 1.6);
    if (notch > 0) { const d = Math.abs(s / L - notch) * L; if (d < 1.0) e *= 0.22 + 0.78 * Math.pow(d, 1.5); }
    const jag = ((nB(s * 2.6) - 0.5) * 0.16 + (nC(s * 7) - 0.5) * 0.05) * (level ? 0.4 : 1), hh = Math.max(0.16, h * e + jag);
    const hw = th / 2 * (0.92 + 0.16 * nC(s * 0.9 + 7)), g = H(x, z), gP = H(x + nx * hw, z + nz * hw), gM = H(x - nx * hw, z - nz * hw), lo = Math.min(g, gP, gM), top = (Math.max(g, gP, gM) + lo) / 2 + hh;
    rows.push({ s, x, z, hw, gP, gM, lo, top, tone: 0.7 + 0.36 * nB(s * 0.35 + 3), green: nA(s * 0.8 + 9), drape: 0.03 + 0.2 * nC(s * 1.3 + 2) * nB(s * 0.6 + 5) });
  }
  // ---- section de pierre (des deux cotes) et de mousse (couronnement), une rangee de sommets par pas ----
  const NS = 5, NM = 5, NR = NS * 2 + 3, s0 = ms.p.length / 3, m0 = mo.p.length / 3, r2 = Math.SQRT1_2;
  for (const r of rows) {
    r.cov = Math.min(1, Math.max(0, (r.green - 0.36) * 3.2));
    const base = shade(LICHEN, r.tone), foot = mix(shade(DAMP, r.tone * 0.62), shade(base, 0.6), 0.4), up = mix(mix(base, shade(hex('#cfe0b8'), r.tone), 0.3), shade(MOSSY, 0.7 + r.tone * 0.3), r.cov * 0.85);
    for (const k of [1, -1]) {
      const g = k > 0 ? r.gP : r.gM, P = (f, y) => [r.x + nx * f * k, y, r.z + nz * f * k], N = (a2, b2) => [nx * k * a2, b2, nz * k * a2], u = r.s / SC + uo + (k < 0 ? 0.47 : 0);
      const mid = Math.max(g + 0.3, (g + r.top) / 2);
      ms._v(P(r.hw + 0.05, g - 0.4), N(1, 0), u, (g - 0.4) / SC, foot);
      ms._v(P(r.hw + 0.035, Math.min(g + 0.2, r.top - 0.1)), N(1, 0), u, (g + 0.2) / SC, mix(foot, base, 0.45));
      ms._v(P(r.hw + 0.01, Math.min(mid, r.top - 0.09)), N(1, 0), u, mid / SC, base);
      ms._v(P(r.hw, r.top - 0.08), N(0.94, 0.34), u, (r.top - 0.08) / SC, up);
      ms._v(P(r.hw - 0.07, r.top), N(r2, r2), u, (r.top + 0.02) / SC, shade(up, 0.9));
    }
    // arase : pierre grise, verdie de mousse par plaques (teinte par sommet : aucun volume rapporte)
    const Q = (f, y) => [r.x + nx * f, y, r.z + nz * f], tc = mix(shade(LICHEN, r.tone * 0.92), shade(MOSSY, 0.75 + r.tone * 0.3), r.cov);
    ms._v(Q(r.hw - 0.07, r.top), [0, 1, 0], r.s / SC + uo, 0.31, tc); ms._v(Q(0, r.top + 0.015), [0, 1, 0], r.s / SC + uo, 0.31 + r.hw / SC, tc); ms._v(Q(-r.hw + 0.07, r.top), [0, 1, 0], r.s / SC + uo, 0.31 + 2 * r.hw / SC, tc);
  }
  for (let i = 0; i < n; i++) {
    for (const [k, o] of [[1, 0], [-1, NS]]) for (let j = 0; j < NS - 1; j++) {
      const A = s0 + i * NR + o + j, B = A + NR, w = j === NS - 2 ? [nx * k, 1, nz * k] : [nx * k, 0, nz * k];
      tri(ms, A, B, B + 1, w); tri(ms, A, B + 1, A + 1, w);
    }
    for (let j = 0; j < 2; j++) { const A = s0 + i * NR + NS * 2 + j, B = A + NR; tri(ms, A, B, B + 1, [0, 1, 0]); tri(ms, A, B + 1, A + 1, [0, 1, 0]); }
  }
  // abouts : la section fermee par un parement
  for (const [i, sg] of [[0, -1], [n, 1]]) {
    const r = rows[i], k0 = ms.p.length / 3, c = shade(LICHEN, r.tone * 0.9), nrm = [tx * sg, 0, tz * sg], g = Math.min(r.gP, r.gM);
    const sec = [[r.hw + 0.05, r.gP - 0.4], [r.hw + 0.02, (r.gP + r.top) / 2], [r.hw - 0.02, r.top - 0.05], [0, r.top + 0.01], [-r.hw + 0.02, r.top - 0.05], [-r.hw - 0.02, (r.gM + r.top) / 2], [-r.hw - 0.05, r.gM - 0.4]];
    ms._v([r.x, (g + r.top) / 2, r.z], nrm, 0.5, (g + r.top) / 2 / SC, c);
    for (const [f, y] of sec) ms._v([r.x + nx * f, y, r.z + nz * f], nrm, 0.5 + f / SC, y / SC, y < g + 0.1 ? shade(c, 0.6) : c);
    for (let j = 0; j < sec.length - 1; j++) tri(ms, k0, k0 + 1 + j, k0 + 2 + j, nrm);
    tri(ms, k0, k0 + sec.length, k0 + 1, nrm);
  }
  // ---- collisions : faces bloquantes + dessus praticable, par troncon d'environ un demi-metre ----
  for (let i = 0; i < n; i += 2) {
    const j = Math.min(n, i + 2), A = rows[i], B = rows[j]; let top = -1e9, lo = 1e9, hw = 0;
    for (let q = i; q <= j; q++) { top = Math.max(top, rows[q].top); lo = Math.min(lo, rows[q].lo); hw = Math.max(hw, rows[q].hw); }
    for (const k of [1, -1]) col.addSegment(A.x + nx * hw * k, A.z + nz * hw * k, B.x + nx * hw * k, B.z + nz * hw * k, lo - 0.8, top);
    const cx = (A.x + B.x) / 2, cz = (A.z + B.z) / 2;
    kit.platRect(cx, cz, tx, tz, (B.s - A.s) / 2 + 0.03, hw + 0.08, top + 0.02);
    kit.occupy(cx, cz, 0.7);
  }
  for (const [e, k] of [[a, 0], [b, 1]]) { const px = e[0] + tx * (k ? 0.01 : -0.01), pz = e[1] + tz * (k ? 0.01 : -0.01), y = H(px, pz); col.addSegment(px + nx * th / 2, pz + nz * th / 2, px - nx * th / 2, pz - nz * th / 2, y - 0.8, y + 0.3); }
  // ---- eboulis au pied (surtout du cote des extremites effondrees), fougeres au pied et dans les joints ----
  const nr = Math.round(L * (0.35 + R() * 0.5) * rubbleK);
  for (let k = 0; k < nr; k++) {
    let f = R(); if (fall[0] && R() < 0.5) f = R() * 0.2; else if (fall[1] && R() < 0.5) f = 1 - R() * 0.2;
    const side = R() < 0.5 ? 1 : -1, d = th / 2 + 0.14 + R() * R() * 0.9, px = a[0] + tx * f * L + nx * d * side, pz = a[1] + tz * f * L + nz * d * side;
    if (kit.inBuilding(px, pz, 0.1)) continue;
    rubble(kit, px, pz, R);
  }
  const nf = Math.round(L * 0.5);
  for (let k = 0; k < nf; k++) {
    const r = rows[(R() * (n + 1)) | 0], side = R() < 0.5 ? 1 : -1, wallFern = R() < 0.35 && r.top - r.lo > 0.7, d = wallFern ? r.hw + 0.03 : r.hw + 0.12 + R() * 0.2, px = r.x + nx * d * side, pz = r.z + nz * d * side;
    const y = wallFern ? r.lo + (r.top - r.lo) * (0.45 + R() * 0.4) : H(px, pz) - 0.03, sz = wallFern ? 0.38 + R() * 0.2 : 0.6 + R() * 0.3;
    kit.sprite(px, y, pz, sz, sz * 0.8, SPRITE.potted[2], R() * 3, shade(hex('#ffffff'), 0.7 + R() * 0.25), wallFern ? 2 : 3);
  }
  return L;
}

// moignon de pilier ou de refend : court pan epais aux deux bouts effondres
export function ruinPillar(kit, x, z, h, R) {
  const a = R() * 3.14, l = 0.7 + R() * 0.5, tx = Math.cos(a) * l, tz = Math.sin(a) * l;
  ruinWall(kit, [x - tx, z - tz], [x + tx, z + tz], { h: h * 0.75, th: 0.62, seed: ((x * 13 + z * 7) | 0) + 3, ends: [true, true] });
}

// Escalier de pierre massif montant vers une terrasse (reste de plancher sureleve), d'apres les photos des thermes :
// marches larges a nez arrondi, uses et moussues, limons bas de moellons, palier herbu.
// (x, z) = pied de l'escalier, dir = sens de la montee ; renvoie la cote du palier.
export function ruinStair(kit, x, z, dir, { steps = 6, w = 1.5, rise = 0.17, run = 0.34, deck = 2.4, seed = 1 } = {}) {
  const { H, M } = kit, R = rng(seed * 101 + 7), t = [-dir[1], dir[0]], ms = M('ruin', x, z), g0 = Math.min(H(x, z), H(x + dir[0] * (steps * run + deck), z + dir[1] * (steps * run + deck))) - 0.4, y0 = H(x, z);
  const topY = y0 + steps * rise;
  for (let k = 0; k < steps; k++) {
    const c = [x + dir[0] * (k + 0.5) * run, z + dir[1] * (k + 0.5) * run], top = y0 + (k + 1) * rise, tone = shade(LICHEN, 0.62 + R() * 0.22);
    ms.box(c[0], (top - 0.05 + g0) / 2, c[1], t, w / 2, (top - 0.05 - g0) / 2, run / 2, shade(tone, 0.8), 1.9);
    // dalle de marche debordante (nez), legerement de travers
    const a = (R() - 0.5) * 0.03, tt = [t[0] * Math.cos(a) - t[1] * Math.sin(a), t[0] * Math.sin(a) + t[1] * Math.cos(a)];
    ms.box(c[0] - dir[0] * 0.025, top - 0.03, c[1] - dir[1] * 0.025, tt, w / 2 + 0.02, 0.035, run / 2 + 0.03, tone, 1.3);
    if (R() < 0.75) { const o = (R() < 0.5 ? -1 : 1) * (w / 2 - 0.22 - R() * 0.2); mossPad(kit, c[0] + t[0] * o + dir[0] * 0.07, top + 0.004, c[1] + t[1] * o + dir[1] * 0.07, t, 0.14 + R() * 0.12, 0.07 + R() * 0.05, R); }
    kit.solidBox(c[0], c[1], t[0], t[1], w / 2, run / 2, g0 - 0.3, top);
  }
  // terrasse : massif de maconnerie, dessus herbu
  const dc = [x + dir[0] * (steps * run + deck / 2), z + dir[1] * (steps * run + deck / 2)], hwd = w / 2 + 0.7;
  ms.box(dc[0], (topY + g0) / 2, dc[1], t, hwd, (topY - g0) / 2, deck / 2, shade(LICHEN, 0.66), 1.9);
  { const mo = M('moss', dc[0], dc[1]), k0 = mo.p.length / 3, nq = 6;
    for (let j = 0; j <= nq; j++) for (let i = 0; i <= nq; i++) { const aa = (i / nq * 2 - 1) * (hwd - 0.03), bb = (j / nq * 2 - 1) * (deck / 2 - 0.03), edge = i === 0 || j === 0 || i === nq || j === nq, px = dc[0] + t[0] * aa + dir[0] * bb, pz = dc[1] + t[1] * aa + dir[1] * bb; mo._v([px, topY + (edge ? 0.006 : 0.02 + R() * 0.025), pz], [0, 1, 0], px / 0.6, pz / 0.6, shade(MOSS[(R() * MOSS.length) | 0], edge ? 0.3 : 0.4 + R() * 0.3)); }
    for (let j = 0; j < nq; j++) for (let i = 0; i < nq; i++) { const A = k0 + j * (nq + 1) + i; tri(mo, A, A + 1, A + nq + 2, [0, 1, 0]); tri(mo, A, A + nq + 2, A + nq + 1, [0, 1, 0]); } }
  kit.solidBox(dc[0], dc[1], t[0], t[1], hwd, deck / 2, g0 - 0.3, topY + 0.02);
  for (let k = 0; k < 5; k++) { const aa = (R() * 2 - 1) * (hwd - 0.3), bb = (R() * 2 - 1) * (deck / 2 - 0.3); kit.sprite(dc[0] + t[0] * aa + dir[0] * bb, topY, dc[1] + t[1] * aa + dir[1] * bb, 0.5 + R() * 0.3, 0.4 + R() * 0.25, SPRITE.potted[2], R() * 3, shade(hex('#ffffff'), 0.75 + R() * 0.2), 3); }
  // limons : murets bas qui accompagnent la volee
  for (const k of [-1, 1]) {
    const o = w / 2 + 0.22, p0 = [x + t[0] * o * k - dir[0] * 0.25, z + t[1] * o * k - dir[1] * 0.25], p1 = [x + t[0] * o * k + dir[0] * steps * run, z + t[1] * o * k + dir[1] * steps * run];
    ruinWall(kit, p0, p1, { h: 0.55 + steps * rise * 0.55, th: 0.4, seed: seed * 7 + k + 5, ends: [true, false], rubbleK: 0.5 });
  }
  kit.occupy(dc[0], dc[1], deck);
  return topY;
}
