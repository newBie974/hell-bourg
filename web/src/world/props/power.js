// Reseau electrique aerien : poteaux bois / beton d'un cote des rues, cables en chainette, branchements vers les maisons.
import { rng, hex, shade, cyl, CAR, polyDist } from './kit.js';

const WOOD = hex('#4a3a2c'), CONC = hex('#a5a39c'), CABLE = hex('#101112'), STEEL = hex('#7f8588');

// fut tronconique entre deux points quelconques (poteau penche)
function tube(m, A, B, r0, r1, n, col, scale = 1) {
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d);
  for (let i = 0; i < n; i++) {
    const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, k = m.p.length / 3;
    for (const [a, r, P, v] of [[a0, r0, A, 0], [a0, r1, B, L], [a1, r1, B, L], [a1, r0, A, 0]]) m._v([P[0] + Math.cos(a) * r, P[1], P[2] + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], a * r0 / scale, v / scale, col);
    m.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const k = m.p.length / 3; m._v(B, [0, 1, 0], 0, 0, col);
  for (let i = 0; i <= n; i++) { const a = i / n * 6.2832; m._v([B[0] + Math.cos(a) * r1, B[1], B[2] + Math.sin(a) * r1], [0, 1, 0], Math.cos(a), Math.sin(a), col); }
  for (let i = 0; i < n; i++) m.i.push(k, k + 2 + i, k + 1 + i);
}

// cable pendant entre A et B (tube triangulaire)
function cable(m, A, B, sag, r, n = 8) {
  const dx = B[0] - A[0], dz = B[2] - A[2], l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l;
  const P = (k) => { const s = k / n; return [A[0] + dx * s, A[1] + (B[1] - A[1]) * s - sag * 4 * s * (1 - s), A[2] + dz * s]; };
  const O = [[0, r], [0.87 * r, -0.5 * r], [-0.87 * r, -0.5 * r]];
  let p0 = P(0);
  for (let k = 1; k <= n; k++) {
    const p1 = P(k);
    for (let j = 0; j < 3; j++) {
      const a = O[j], b = O[(j + 1) % 3];
      m.quadUV([p0[0] + sx * a[0], p0[1] + a[1], p0[2] + sz * a[0]], [p1[0] + sx * a[0], p1[1] + a[1], p1[2] + sz * a[0]], [p1[0] + sx * b[0], p1[1] + b[1], p1[2] + sz * b[0]], [p0[0] + sx * b[0], p0[1] + b[1], p0[2] + sz * b[0]],
        [0, 0], [1, 0], [1, 1], [0, 1], CABLE, [sx * (a[0] + b[0]), a[1] + b[1], sz * (a[0] + b[0])]);
    }
    p0 = p1;
  }
}

export function buildPower(kit, ctx, out) {
  const { world, H, M } = kit;
  const poles = [], grid = new Map(), key = (x, z) => Math.floor(x / 16) + ',' + Math.floor(z / 16);
  const near = (x, z, r) => {
    const i0 = Math.floor(x / 16), j0 = Math.floor(z / 16); let best = null, bd = r;
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const p of grid.get(i + ',' + j) || []) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    return best;
  };
  const valid = (x, z) => world.inPlay(x, z, 6) && !kit.asphalt(x, z, 0.2) && !kit.inBuilding(x, z, 1.0) && !kit.occupied(x, z, 0.25) && kit.ground(x, z, 0.6).hi - kit.ground(x, z, 0.6).lo < 0.9;
  function addPole(x, z, R, toRoad) {
    const g = kit.ground(x, z, 0.2), h = 8 + R() * 1.2, conc = R() < 0.3;
    // faux aplomb : les poteaux bois penchent presque tous un peu (jusqu'a ~2 degres), le beton beaucoup moins
    const la = R() * 6.2832, lm = (conc ? 0.008 : 0.012 + R() * R() * 0.035) * h;
    const p = { x, z, y: g.lo, top: g.lo + h, conc, toRoad, links: 0, lx: Math.cos(la) * lm, lz: Math.sin(la) * lm };
    p.at = (dy) => { const f = 1 - dy / h; return [x + p.lx * f, p.top - dy, z + p.lz * f]; };
    poles.push(p); const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p);
    kit.occupy(x, z, 0.4);
    return p;
  }
  const links = [];
  // poteaux recenses dans OSM
  world.pois.forEach((p, i) => { if (p.kind === 'power:pole' && world.inPlay(p.x, p.z, 6) && !kit.inBuilding(p.x, p.z, 0.5) && !kit.asphalt(p.x, p.z)) addPole(p.x, p.z, rng(3000 + i), null); });
  // un cote de chaque rue carrossable
  world.ways.forEach((w, wi) => {
    try {
      if (!CAR.has(w.kind) || w.bridge) return;
      const R = rng(2000 + wi), side0 = R() < 0.5 ? 1 : -1, hw = (w.w || 4) / 2;
      let next = 6 + R() * 10, acc = 0, prev = null;
      for (let i = 0; i < w.p.length - 1; i++) {
        const [ax, az] = w.p[i], [bx, bz] = w.p[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue;
        const tx = (bx - ax) / L, tz = (bz - az) / L;
        while (next <= acc + L) {
          const s = next - acc, cx = ax + tx * s, cz = az + tz * s; next += 31 + R() * 8;
          let node = null;
          search: for (const side of [side0, -side0]) for (const o of [1.3, 2.0, 2.8]) for (const sh of [0, 4, -4]) {
            const x = cx + tx * sh + tz * side * (hw + o), z = cz + tz * sh - tx * side * (hw + o);
            const ex = near(x, z, 13); if (ex) { node = ex; break search; }
            if (valid(x, z)) { node = addPole(x, z, R, [-tz * side, tx * side]); break search; }
          }
          if (!node) continue;
          if (prev && prev !== node && Math.hypot(prev.x - node.x, prev.z - node.z) < 75) links.push([prev, node]);
          prev = node;
        }
        acc += L;
      }
    } catch (e) { console.warn('[props] poteaux', e); }
  });

  // geometrie
  const seen = new Set(); let cables = 0;
  for (const [a, b] of links) {
    const k = poles.indexOf(a) < poles.indexOf(b) ? poles.indexOf(a) + '-' + poles.indexOf(b) : poles.indexOf(b) + '-' + poles.indexOf(a);
    if (seen.has(k)) continue; seen.add(k); a.links++; b.links++;
    const m = M('paint', (a.x + b.x) / 2, (a.z + b.z) / 2), l = Math.hypot(b.x - a.x, b.z - a.z);
    // deux torsades basse tension + une ligne telecom plus basse
    for (const [dy, sag, r] of [[0.25, 0.018, 0.022], [0.75, 0.024, 0.026], [1.9, 0.03, 0.016]]) { cable(m, a.at(dy), b.at(dy), sag * l * (0.8 + ((cables * 7) % 5) * 0.1), r); cables++; }
  }
  const blds = ctx.buildings || [];
  poles.forEach((p, i) => {
    try {
      const R = rng(5000 + i), m = M(p.conc ? 'mason' : 'pole', p.x, p.z), mp = M('paint', p.x, p.z), h = p.top - p.y;
      const base = [p.x - p.lx * 0.05, p.y - 0.4, p.z - p.lz * 0.05], tip = p.at(0);
      if (p.conc) tube(m, base, tip, 0.17, 0.1, 4, shade(CONC, 0.9 + R() * 0.15), 2);
      else tube(m, base, tip, 0.13, 0.085, 10, shade(WOOD, 0.75 + R() * 0.5), 1.2);
      // ferrures, isolateurs
      for (const dy of [0.25, 0.75, 1.9]) { const q = p.at(dy + 0.04); cyl(mp, q[0], q[1], q[2], 0.125, 0.125, 0.07, 8, STEEL, { cap: false }); }
      // traverse de bois et isolateurs de porcelaine sur un poteau bois sur trois
      if (!p.conc && i % 3 === 0) {
        const q = p.at(0.45), a = R() * 3.14, t = [Math.cos(a), Math.sin(a)];
        m.box(q[0], q[1], q[2], t, 0.75, 0.045, 0.045, shade(WOOD, 0.9), 0.6);
        for (const o of [-0.65, -0.3, 0.3, 0.65]) { cyl(mp, q[0] + t[0] * o, q[1] + 0.045, q[2] + t[1] * o, 0.03, 0.022, 0.1, 8, hex('#d9d6cc')); }
      }
      // transformateur sur poteau (cuve grise) de loin en loin
      if (i % 17 === 5) {
        const q = p.at(2.9), a = R() * 6.28, ox = Math.cos(a) * 0.36, oz = Math.sin(a) * 0.36, gc = hex('#8e9698');
        cyl(mp, q[0] + ox, q[1] - 0.4, q[2] + oz, 0.24, 0.24, 0.75, 12, gc); cyl(mp, q[0] + ox, q[1] + 0.35, q[2] + oz, 0.05, 0.03, 0.16, 8, hex('#d9d6cc'));
        mp.box(q[0] + ox * 0.5, q[1] - 0.2, q[2] + oz * 0.5, [Math.cos(a), Math.sin(a)], 0.2, 0.03, 0.03, STEEL); mp.box(q[0] + ox * 0.5, q[1] + 0.15, q[2] + oz * 0.5, [Math.cos(a), Math.sin(a)], 0.2, 0.03, 0.03, STEEL);
      }
      // plaque d'identification et coffret de branchement a hauteur d'homme
      if (i % 4 === 1) { const q = p.at(h - 1.5), a = R() * 6.28; mp.box(q[0] + Math.cos(a) * 0.17, q[1], q[2] + Math.sin(a) * 0.17, [-Math.sin(a), Math.cos(a)], 0.1, 0.16, 0.05, hex('#b9b6a8')); }
      // crosse d'eclairage "tete de cobra" sur un poteau sur deux
      if (p.toRoad && i % 2 === 0) {
        const [dx, dz] = p.toRoad, y = p.y + 6.9, t = [dx, dz];
        mp.box(p.x + dx * 0.75, y, p.z + dz * 0.75, t, 0.75, 0.025, 0.025, STEEL);
        mp.box(p.x + dx * 1.6, y + 0.02, p.z + dz * 1.6, t, 0.3, 0.05, 0.11, shade(STEEL, 1.1));
        const g = M('glow'); g.quad([p.x + dx * 1.38 - dz * 0.08, y - 0.035, p.z + dz * 1.38 + dx * 0.08], [p.x + dx * 1.82 - dz * 0.08, y - 0.035, p.z + dz * 1.82 + dx * 0.08], [p.x + dx * 1.82 + dz * 0.08, y - 0.035, p.z + dz * 1.82 - dx * 0.08], [p.x + dx * 1.38 + dz * 0.08, y - 0.035, p.z + dz * 1.38 - dx * 0.08], null, [0, -1, 0]);
      }
      // branchements vers les maisons proches
      if (p.links) {
        let n = 0;
        for (const B of blds) {
          if (n >= 2) break;
          const d = Math.hypot(B.cx - p.x, B.cz - p.z); if (d > 26 || d < 4 || !B.b || !Number.isFinite(B.wallTop)) continue;
          if (polyDist(B.b.p, p.x, p.z) > 16) continue;
          let best = null, bd = 1e9; for (const q of B.b.p) { const dd = Math.hypot(q[0] - p.x, q[1] - p.z); if (dd < bd) { bd = dd; best = q; } }
          if (!best || bd < 2) continue;
          cable(M('paint', p.x, p.z), p.at(1.0), [best[0], B.wallTop - 0.15, best[1]], bd * 0.035, 0.014, 6); n++; cables++;
        }
      }
      kit.solidDisc(p.x, p.z, 0.15, p.y - 0.5, p.top, 4);
    } catch (e) { console.warn('[props] poteau', e); }
  });
  out.poteaux = poles.length; out.cables = cables;
}
