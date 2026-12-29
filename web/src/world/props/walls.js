// Murets de basalte, murs de soutenement, haies taillees, barrieres : suivent le terrain,
// bloquent le chat et offrent un couronnement praticable.
import { rng, hex, shade, SPRITE, polyDist } from './kit.js';

const CEMENT = hex('#8f8e88'), WHITE = hex('#ece8dd'), HEDGE = hex('#c4d2b4');

// Construit un mur le long d'une polyligne [[x,z]..]. Renvoie la longueur construite.
export function wallLine(kit, pts, style, { h = 0.9, th, seed = 1, coping = true } = {}) {
  const { H, M, col } = kit, R = rng(seed);
  if (pts.length < 2) return 0;
  const S = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2));
    for (let k = 0; k < n; k++) S.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  S.push(pts[pts.length - 1]);
  const N = S.length; if (N < 2) return 0;
  th = th ?? (style === 'hedge' ? 0.9 : style === 'retaining' ? 0.45 : style === 'fence' ? 0.08 : 0.35);
  const nr = [], top = [], bot = [], dist = [0];
  for (let i = 0; i < N; i++) {
    const a = S[Math.max(i - 1, 0)], b = S[Math.min(i + 1, N - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
    nr.push([tz, -tx]);
    if (i) dist.push(dist[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
    const [x, z] = S[i], nx = tz, nz = -tx;
    if (style === 'retaining') {
      let lo = H(x, z), hi = lo;
      for (const d of [-1.7, -0.9, 0.9, 1.7]) { const g = H(x + nx * d, z + nz * d); if (g < lo) lo = g; if (g > hi) hi = g; }
      top.push(Math.min(Math.max(hi + 0.3, lo + 1.0), lo + 3.2)); bot.push(lo - 0.45);
    } else {
      const g = H(x, z), g1 = H(x + nx * th / 2, z + nz * th / 2), g2 = H(x - nx * th / 2, z - nz * th / 2);
      top.push(Math.max(g, g1, g2) + h); bot.push(Math.min(g, g1, g2) - 0.35);
    }
  }
  // tous les murets ne sont pas couronnes de ciment : beaucoup sont en pierre seche, arase irreguliere
  const dry = coping && (style === 'stone' || style === 'mossy') && R() < 0.55;
  if (dry) for (let i = 0; i < N; i++) top[i] += (R() - 0.5) * 0.1;
  if (style === 'retaining') for (let pass = 0; pass < 2; pass++) { const t = top.slice(); for (let i = 1; i < N - 1; i++) top[i] = Math.max((t[i - 1] + t[i] * 2 + t[i + 1]) / 4, H(S[i][0], S[i][1]) + 0.25); }

  const matName = style === 'mossy' || (style === 'retaining' && seed % 3 === 0) ? 'mossy' : style === 'hedge' ? 'hedge' : style === 'white' ? 'whiteStone' : 'stone';
  const sc = style === 'hedge' ? 1.1 : matName === 'mossy' ? 2 : 1.8, hw = th / 2, cop = coping && !dry && style !== 'hedge' && style !== 'fence' ? 0.055 : 0;
  const tone = style === 'white' ? WHITE : style === 'hedge' ? HEDGE : hex('#ffffff');
  const green = matName === 'mossy', damp = 0.18 + R() * 0.3, foot = style === 'white' ? 0.74 : 0.55 + R() * 0.15;
  for (let i = 0; i < N - 1; i++) {
    const [x0, z0] = S[i], [x1, z1] = S[i + 1], n0 = nr[i], n1 = nr[i + 1], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const len = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / len, tz = (z1 - z0) / len, nx = tz, nz = -tx;
    const u0 = dist[i] / sc, u1 = dist[i + 1] / sc, t0 = top[i], t1 = top[i + 1], b0 = bot[i], b1 = bot[i + 1];
    const c = shade(tone, style === 'white' ? 0.9 + R() * 0.1 : style === 'hedge' ? 0.9 + R() * 0.25 : 0.8 + R() * 0.28);
    if (style === 'fence') { fencePiece(kit, x0, z0, x1, z1, t0, t1, b0, b1, R); }
    else {
      const m = M(matName, mx, mz);
      const side = (s, w0, w1, ya0, ya1, yb0, yb1, tb = 0.88, tt = 1) => {      // bande laterale entre deux hauteurs, a la demi-largeur w0 (bas) / w1 (haut)
        const A = [x0 + n0[0] * w0 * s, ya0, z0 + n0[1] * w0 * s], B = [x1 + n1[0] * w0 * s, ya1, z1 + n1[1] * w0 * s];
        const C = [x1 + n1[0] * w1 * s, yb1, z1 + n1[1] * w1 * s], D = [x0 + n0[0] * w1 * s, yb0, z0 + n0[1] * w1 * s];
        m.quadUV(A, B, C, D, [u0, ya0 / sc], [u1, ya1 / sc], [u1, yb1 / sc], [u0, yb0 / sc], c, [nx * s, 0.3, nz * s]);
        for (let k = m.c.length - 12; k < m.c.length - 6; k++) m.c[k] *= tb * (green && k % 3 !== 1 ? 0.93 : 1);
        for (let k = m.c.length - 6; k < m.c.length; k++) m.c[k] *= tt;
      };
      const lid = (mm, w, y0, y1, cc) => mm.quad([x0 + n0[0] * w, y0, z0 + n0[1] * w], [x1 + n1[0] * w, y1, z1 + n1[1] * w], [x1 - n1[0] * w, y1, z1 - n1[1] * w], [x0 - n0[0] * w, y0, z0 - n0[1] * w], cc, [0, 1, 0], sc);
      const endCap = (e, w, ya, yb, mm, cc) => { const [x, z] = S[e], n = nr[e]; mm.quad([x + n[0] * w, ya, z + n[1] * w], [x - n[0] * w, ya, z - n[1] * w], [x - n[0] * w, yb, z - n[1] * w], [x + n[0] * w, yb, z + n[1] * w], cc, e ? [tx, 0, tz] : [-tx, 0, -tz], sc); };
      if (style === 'hedge') {
        // haie vive : arbustes de fleurs jaunes plantes serres (geometrie generee dans flora.js, instanciee par vegetation.js)
        const spots = kit.ctx.floraSpots || (kit.ctx.floraSpots = []), L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.75));
        for (let k = 0; k < n; k++) {
          const f = (k + 0.2 + R() * 0.6) / n, off = (R() - 0.5) * 0.25;
          spots.push({ kind: 'hedge', x: x0 + (x1 - x0) * f + nx * off, z: z0 + (z1 - z0) * f + nz * off, h: (t0 + (t1 - t0) * f) - (b0 + (b1 - b0) * f) + 0.15 + R() * 0.45, w: th * 1.3 });
        }
      } else {
        // pied du mur assombri par l'humidite et les eclaboussures (verdi sur les murs moussus), fruit leger en pierre seche
        const m0 = Math.min(b0 + 0.35 + damp, t0 - 0.05), m1 = Math.min(b1 + 0.35 + damp, t1 - 0.05), wt = dry ? hw - 0.035 : hw;
        for (const s of [1, -1]) { side(s, hw, hw, b0, b1, m0, m1, foot, 0.84); side(s, hw, wt, m0, m1, t0, t1, 0.84, 1); }
        if (i === 0) endCap(0, hw, b0, t0, m, c); if (i === N - 2) endCap(N - 1, hw, b1, t1, m, c);
        if (cop) {
          const mc = M('mason', mx, mz), cc = style === 'white' ? shade(WHITE, 0.95) : shade(CEMENT, 0.68 + R() * 0.32), w = hw + 0.022;
          lid(mc, w, t0 + cop, t1 + cop, cc);
          for (const s of [1, -1]) mc.quad([x0 + n0[0] * w * s, t0, z0 + n0[1] * w * s], [x1 + n1[0] * w * s, t1, z1 + n1[1] * w * s], [x1 + n1[0] * w * s, t1 + cop, z1 + n1[1] * w * s], [x0 + n0[0] * w * s, t0 + cop, z0 + n0[1] * w * s], cc, [nx * s, 0, nz * s], 2);
          if (i === 0) endCap(0, w, t0, t0 + cop, mc, cc); if (i === N - 2) endCap(N - 1, w, t1, t1 + cop, mc, cc);
        } else lid(m, dry ? hw - 0.035 : hw, t0, t1, shade(c, 1.06));
      }
    }
    // collisions : deux faces bloquantes + couronnement praticable
    const segTop = (t0 + t1) / 2 + cop, segBot = Math.min(b0, b1) - 0.5, off = style === 'hedge' ? hw - 0.15 : style === 'fence' ? 0 : hw;
    if (off > 0) for (const s of [1, -1]) col.addSegment(x0 + n0[0] * off * s, z0 + n0[1] * off * s, x1 + n1[0] * off * s, z1 + n1[1] * off * s, segBot, segTop);
    else col.addSegment(x0, z0, x1, z1, segBot, segTop);
    if (style !== 'hedge' && style !== 'fence') kit.platRect(mx, mz, tx, tz, len / 2 + 0.06, hw + 0.1, (s) => t0 + cop + (t1 - t0) * (s / len + 0.5));
    kit.occupy(mx, mz, 1.1); kit.occupy(x0, z0, 1.1);
  }
  kit.occupy(S[N - 1][0], S[N - 1][1], 1.1);
  return dist[N - 1];
}

// barriere blanche a piquets
const FW = hex('#efece4');
function fencePiece(kit, x0, z0, x1, z1, t0, t1, b0, b1, R) {
  const m = kit.M('paint', x0, z0), len = Math.hypot(x1 - x0, z1 - z0), t = [(x1 - x0) / len, (z1 - z0) / len], n = Math.max(2, Math.round(len / 0.16));
  const c = shade(FW, 0.9 + R() * 0.1);
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, yt = t0 + (t1 - t0) * f, yb = b0 + (b1 - b0) * f + 0.4;
    m.box(x, (yt + yb) / 2, z, t, 0.04, (yt - yb) / 2, 0.011, c);
  }
  const g0 = b0 + 0.35, g1 = b1 + 0.35, nx = t[1], nz = -t[0];
  for (const [fy, o] of [[0.25, 0.03], [0.72, 0.03]]) {
    const ya = g0 + (t0 - g0) * fy, yb = g1 + (t1 - g1) * fy;
    m.quad([x0 + nx * o, ya - 0.04, z0 + nz * o], [x1 + nx * o, yb - 0.04, z1 + nz * o], [x1 + nx * o, yb + 0.04, z1 + nz * o], [x0 + nx * o, ya + 0.04, z0 + nz * o], c, [nx, 0, nz]);
    m.quad([x0 - nx * o, ya - 0.04, z0 - nz * o], [x1 - nx * o, yb - 0.04, z1 - nz * o], [x1 - nx * o, yb + 0.04, z1 - nz * o], [x0 - nx * o, ya + 0.04, z0 - nz * o], c, [-nx, 0, -nz]);
  }
  m.box(x0, (t0 + b0) / 2 + 0.05, z0, t, 0.045, (t0 - b0) / 2 + 0.05, 0.045, c);
}

// pilier de portillon
function pillar(kit, x, z, t, h, style) {
  const g = kit.ground(x, z, 0.25), top = g.hi + h, mat = style === 'white' ? 'mason' : style === 'mossy' ? 'mossy' : 'stone';
  kit.M(mat, x, z).box(x, (top + g.lo - 0.3) / 2, z, t, 0.21, (top - g.lo + 0.3) / 2, 0.21, style === 'white' ? WHITE : hex('#e8e8e8'), 1.8);
  kit.M('mason', x, z).box(x, top + 0.04, z, t, 0.25, 0.04, 0.25, style === 'white' ? WHITE : CEMENT, 2);
  kit.solidBox(x, z, t[0], t[1], 0.21, 0.21, g.lo - 0.5, top + 0.08);
}

export function buildWalls(kit, ctx) {
  const { world, H } = kit;
  const out = { osm: 0, generated: 0, metres: 0, hedges: 0, fences: 0, sample: [] };
  // ---- murs OpenStreetMap ----
  world.walls.forEach((w, i) => {
    try {
      if (!w.p || w.p.length < 2) return;
      const R = rng(9000 + i);
      const style = w.kind === 'retaining_wall' ? 'retaining' : w.kind === 'hedge' ? 'hedge' : w.kind === 'fence' ? 'fence' : R() < 0.4 ? 'mossy' : 'stone';
      const h = w.h || (style === 'hedge' ? 1.2 + R() * 0.6 : style === 'fence' ? 1.0 : 0.6 + R() * 0.6);
      out.metres += wallLine(kit, w.p.filter(([x, z]) => world.inPlay(x, z, 2)), style, { h, seed: 9100 + i }); out.osm++;
    } catch (e) { console.warn('[props] mur', i, e); }
  });

  // ---- murets generes devant les cases creoles ----
  for (const B of ctx.buildings || []) {
    try {
      if (!B.front || !B.b) continue;
      const fx = B.front[0] ?? B.front.x, fz = B.front[2] ?? B.front.z;
      if (!Number.isFinite(fx) || Math.hypot(fx, fz) > 520) continue;
      const R = rng((B.b.id >>> 0) ^ 0x5bd1e995);
      // mur parallele a la rue la plus proche, au bord du revetement
      const r = kit.nearRoad(B.cx, B.cz, true, 30); if (!r || r.d < 2) continue;
      const side = (B.cx - r.qx) * -r.tz + (B.cz - r.qz) * r.tx > 0 ? 1 : -1, nx = -r.tz * side, nz = r.tx * side, tx = r.tx, tz = r.tz;
      let s0 = 1e9, s1 = -1e9; for (const p of B.b.p) { const q = (p[0] - r.qx) * tx + (p[1] - r.qz) * tz; s0 = Math.min(s0, q); s1 = Math.max(s1, q); }
      s0 -= 1.5 + R() * 1.5; s1 += 1.5 + R() * 1.5; if (s1 - s0 > 18) { const m = (s0 + s1) / 2; s0 = m - 9; s1 = m + 9; }
      const gate = 1.15, gs = Math.min(Math.max((fx - r.qx) * tx + (fz - r.qz) * tz, s0 + 2), s1 - 2), rr = R();
      const style = rr < 0.5 ? 'stone' : rr < 0.66 ? 'mossy' : rr < 0.84 ? 'hedge' : rr < 0.93 ? 'fence' : 'white';
      const h = style === 'hedge' ? 1.2 + R() * 0.5 : style === 'fence' ? 0.95 : style === 'white' ? 1.0 : 0.55 + R() * 0.55;
      const ok = (x, z) => !kit.paved(x, z) && !kit.inBuilding(x, z, 0.6) && !kit.occupied(x, z, 0.3) && world.inPlay(x, z, 4);
      const at = (q, o) => [r.qx + tx * q + nx * o, r.qz + tz * q + nz * o];
      const n = Math.floor((s1 - s0) / 0.5);
      let best = null;
      for (let o = r.w / 2 + 0.5; o < Math.min(r.w / 2 + 5, r.d - 1); o += 0.35) {
        const v = []; let cnt = 0;
        for (let k = 0; k <= n; k++) { const q = s0 + k * 0.5, p = at(q, o), p2 = at(q + 0.5, o); const g = Math.abs(q - gs) >= gate / 2 && ok(p[0], p[1]) && Math.abs(H(p[0], p[1]) - H(p2[0], p2[1])) < 0.4; v.push(g); if (g) cnt++; }
        if (cnt >= 0.65 * n && cnt >= 8) { best = { o, v }; break; }
      }
      if (!best) continue;
      let built = 0; const runs = [];
      for (let k = 0, st = -1; k <= n + 1; k++) {
        if (k <= n && best.v[k]) { if (st < 0) st = k; continue; }
        if (st >= 0 && k - 1 - st >= 4) runs.push([s0 + st * 0.5, s0 + (k - 1) * 0.5]);
        st = -1;
      }
      for (const [qa, qb] of runs) {
        const a = at(qa, best.o), b = at(qb, best.o);
        if (style !== 'hedge' && style !== 'fence') for (const [q, p] of [[qa, a], [qb, b]]) if (Math.abs(Math.abs(q - gs) - gate / 2) < 0.6) pillar(kit, p[0], p[1], [tx, tz], h + 0.25, style);
        out.metres += wallLine(kit, [a, b], style, { h, seed: (B.b.id + built) >>> 0 }); built++;
      }
      const cx = r.qx + tx * gs + nx * best.o, cz = r.qz + tz * gs + nz * best.o;
      if (built) { if (out.sample.length < 40) out.sample.push([Math.round(cx), Math.round(cz), style]); out.generated++; if (style === 'hedge') out.hedges++; if (style === 'fence') out.fences++; }
    } catch (e) { console.warn('[props] muret', e); }
  }
  return out;
}
export { polyDist };
