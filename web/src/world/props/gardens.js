// Jardins amenages autour des lieux : allees dallees bordees de pierres, portails (baro) a piliers de basalte,
// pots et bancs. Les traces viennent des sentiers et des portails OpenStreetMap.
import { rng, hex, shade } from './kit.js';
import { STAIN } from './detail.js';

const BASALT = hex('#e6e6e6'), CEMENT = hex('#7d7c77');

// allee dallee le long d'une polyligne, largeur w, bordee de pierres de basalte
export function pavedPath(kit, pts, w = 1.6, { seed = 1, kerb = true, mat = 'paving' } = {}) {
  const { M } = kit, R = rng(seed), S = [];
  for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.6)); for (let k = 0; k < n; k++) S.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); }
  S.push(pts[pts.length - 1]);
  const N = S.map((p, i) => { const a = S[Math.max(i - 2, 0)], b = S[Math.min(i + 2, S.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  const Y = (x, z) => kit.surfaceY(x, z) + 0.085, hw = w / 2;
  for (let i = 0; i < S.length - 1; i++) {
    const mx = (S[i][0] + S[i + 1][0]) / 2, mz = (S[i][1] + S[i + 1][1]) / 2;
    if (kit.inBuilding(mx, mz, 0.1) || kit.asphalt(mx, mz, 0.5)) continue;
    const m = M(mat, mx, mz);
    for (const [w0, w1] of [[-hw, 0], [0, hw]]) {
      const q = [[S[i][0] + N[i][0] * w0, S[i][1] + N[i][1] * w0], [S[i][0] + N[i][0] * w1, S[i][1] + N[i][1] * w1], [S[i + 1][0] + N[i + 1][0] * w1, S[i + 1][1] + N[i + 1][1] * w1], [S[i + 1][0] + N[i + 1][0] * w0, S[i + 1][1] + N[i + 1][1] * w0]].map(([x, z]) => [x, Y(x, z), z]);
      m.quadUV(q[0], q[1], q[2], q[3], ...q.map((p) => [p[0] / 1.5, p[2] / 1.5]), shade(hex('#ffffff'), 0.5 + R() * 0.14), [0, 1, 0]);
    }
    if (kerb) for (const k of [-1, 1]) {
      const x = mx + (N[i][0] + N[i + 1][0]) / 2 * (hw + 0.07) * k, z = mz + (N[i][1] + N[i + 1][1]) / 2 * (hw + 0.07) * k, l = Math.hypot(S[i + 1][0] - S[i][0], S[i + 1][1] - S[i][1]) || 1, t = [(S[i + 1][0] - S[i][0]) / l, (S[i + 1][1] - S[i][1]) / l];
      if (R() < 0.08) continue;
      M('stone', x, z).box(x, kit.surfaceY(x, z) + 0.07 + R() * 0.03, z, t, l / 2 - 0.02 - R() * 0.03, 0.09, 0.06 + R() * 0.02, shade(BASALT, 0.6 + R() * 0.3), 1.2);
    }
    if (R() < 0.12) kit.stain(mx, mz, 0.5 + R() * 0.5, 0.4 + R() * 0.4, R() * 3, STAIN.grime, hex('#17150f'), { lift: 0.1 });
  }
  return S;
}

// portail de jardin : deux piliers de basalte a chapeau, grille de fer forge ; (tx,tz) = sens du mur
export function gatePortal(kit, x, z, tx, tz, { half = 1.42, h = 2.1, gate = true } = {}) {
  const { M } = kit, ms = M('stone', x, z), mm = M('mason', x, z), nx = -tz, nz = tx;
  for (const k of [-1, 1]) {
    const px = x + tx * half * k, pz = z + tz * half * k, g = kit.ground(px, pz, 0.35), n = 7, top = g.hi + h;
    if (kit.inBuilding(px, pz, 0.2)) continue;
    ms.box(px, (g.hi + g.lo - 0.3) / 2, pz, [tx, tz], 0.3, (g.hi - g.lo + 0.3) / 2 + 0.01, 0.3, shade(BASALT, 0.8), 1.2);
    for (let c = 0; c < n; c++) { const y0 = g.hi + h * c / n, w = 0.27 - (c % 2) * 0.008; ms.box(px, y0 + h / n / 2, pz, [tx, tz], w, h / n / 2 - 0.006, w, shade(BASALT, 1.1 + ((c * 5 + (k > 0 ? 2 : 0)) % 4) * 0.08), 1.1); }
    const cap = shade(CEMENT, 1.05);
    mm.box(px, top + 0.035, pz, [tx, tz], 0.33, 0.035, 0.33, cap, 1); mm.box(px, top + 0.095, pz, [tx, tz], 0.29, 0.03, 0.29, shade(cap, 0.92), 1);
    const P = (a, b, y) => [px + tx * a + nx * b, top + y, pz + tz * a + nz * b];
    for (const [a, b, hint] of [[[-1, -1], [1, -1], [-nx, 0.6, -nz]], [[1, -1], [1, 1], [tx, 0.6, tz]], [[1, 1], [-1, 1], [nx, 0.6, nz]], [[-1, 1], [-1, -1], [-tx, 0.6, -tz]]]) mm.tri(P(a[0] * 0.27, a[1] * 0.27, 0.125), P(b[0] * 0.27, b[1] * 0.27, 0.125), P(0, 0, 0.32), shade(cap, 0.96), hint, 1);
    kit.solidBox(px, pz, tx, tz, 0.3, 0.3, g.lo - 0.5, top + 0.12);
  }
  if (gate) kit.inst('large_iron_gate', x, kit.H(x, z) - 0.02, z, Math.atan2(tx, tz) + Math.PI / 2, [0.74, 0.7, 0.74]);
  kit.occupy(x, z, 2.2);
}

// Jardin de la Maison Folio : portail sur la rue, allee dallee jusqu'a la fontaine et au kiosque, pots, bancs
export function folioGarden(kit, kioskXZ) {
  const { world, H } = kit, R = rng(1869);
  const gatePoi = world.pois.find((p) => p.kind === 'barrier:gate' && Math.hypot(p.x + 132.3, p.z - 18.8) < 6) || { x: -132.3, z: 18.8 };
  const fnt = world.pois.find((p) => p.kind === 'amenity:fountain' && Math.hypot(p.x + 118.4, p.z - 8.2) < 8) || { x: -118.4, z: 8.2 };
  const way = world.ways.find((w) => (w.kind === 'footway' || w.kind === 'path') && w.p.some((q) => Math.hypot(q[0] - gatePoi.x, q[1] - gatePoi.z) < 2.5) && w.p.some((q) => Math.hypot(q[0] - fnt.x, q[1] - fnt.z) < 6));
  const main = way ? way.p.map((q) => [q[0], q[1]]) : [[gatePoi.x, gatePoi.z], [-119, 10], [-114, 7]];
  if (Math.hypot(main[0][0] - gatePoi.x, main[0][1] - gatePoi.z) > Math.hypot(main[main.length - 1][0] - gatePoi.x, main[main.length - 1][1] - gatePoi.z)) main.reverse();
  // allee principale : contourne la fontaine par un rond dalle
  pavedPath(kit, main, 1.7, { seed: 61 });
  kit.groundPatch('paving', fnt.x - 3, fnt.z - 3, fnt.x + 3, fnt.z + 3, (px, pz) => { const d = Math.hypot(px - fnt.x, pz - fnt.z); return d < 2.7 && d > 1.05 && !kit.inBuilding(px, pz, 0.1); }, () => shade(hex('#ffffff'), 0.5 + R() * 0.14), 0.085, 0.45, 1.5);
  kit.stain(fnt.x, fnt.z, 2.5, 2.5, 1, STAIN.ring, hex('#0d0f0c'), { n: 5, lift: 0.1 });
  // branche vers la porte du kiosque
  if (kioskXZ) {
    const dx = fnt.x - kioskXZ[0], dz = fnt.z - kioskXZ[1], l = Math.hypot(dx, dz) || 1;
    if (l > 6 && l < 40) pavedPath(kit, [[fnt.x - dx / l * 2.6, fnt.z - dz / l * 2.6], [kioskXZ[0] + dx / l * 3.3, kioskXZ[1] + dz / l * 3.3]], 1.3, { seed: 62 });
  }
  // portail (baro) a l'entree de l'allee
  { const a = main[0], b = main[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    const gx = a[0] + dx * 0.8, gz = a[1] + dz * 0.8;
    if (!kit.asphalt(gx, gz, 0.3) && !kit.inBuilding(gx, gz, 1)) gatePortal(kit, gx, gz, -dz, dx, { half: 1.3, gate: false }); }
  // pots de part et d'autre de l'allee, bancs tournes vers la fontaine
  let acc = 0;
  for (let i = 0; i < main.length - 1; i++) {
    const a = main[i], b = main[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    for (let s = (3.2 - acc % 3.2) % 3.2; s < l; s += 3.2) for (const k of [-1, 1]) {
      const x = a[0] + dx * s - dz * 1.25 * k, z = a[1] + dz * s + dx * 1.25 * k;
      if (Math.hypot(x - fnt.x, z - fnt.z) < 3.2 || Math.hypot(x - main[0][0], z - main[0][1]) < 2.4 || kit.inBuilding(x, z, 0.4) || kit.paved(x, z, 0.2) || kit.occupied(x, z, 0.35)) continue;
      const y = H(x, z); kit.pot(x, y - 0.01, z, 0.95 + R() * 0.35, R, R() < 0.2 ? 'bouquet' : 'potted'); kit.solidDisc(x, z, 0.17, y - 0.3, y + 0.3, 5); kit.occupy(x, z, 0.4);
    }
    acc += l;
  }
  for (const ang of [0.9, 2.5, 4.3]) {
    const x = fnt.x + Math.cos(ang) * 3.4, z = fnt.z + Math.sin(ang) * 3.4;
    if (kit.inBuilding(x, z, 0.6) || kit.occupied(x, z, 0.7) || kit.paved(x, z, 0.2)) continue;
    const g = kit.ground(x, z, 0.6); if (g.hi - g.lo > 0.3) continue;
    const y = H(x, z), rot = Math.atan2(fnt.x - x, fnt.z - z);
    kit.bench(x, y - 0.02, z, rot, 3); kit.solidBox(x, z, Math.cos(rot), -Math.sin(rot), 0.58, 0.25, y - 0.4, y + 0.45); kit.occupy(x, z, 1.2);
  }
}
