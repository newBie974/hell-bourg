// Cimetiere paysager d'Hell-Bourg : rangees de tombes basses tres fleuries, allees de terre,
// grande croix centrale, portail couvert et muret blanc. Aucune inscription : tombes volontairement anonymes.
import { rng, hex, shade, cyl, inPoly, polyDist, TAU } from './kit.js';
import { wallLine } from './walls.js';
import { Mesher } from '../mesher.js';
import * as THREE from 'three';
import { STAIN } from './detail.js';

// Three compact living clumps: calendula, impatiens and azalea-like planting.
// Leaf volume and flowers share the same transform; no floating corollas or stretched GLBs.
const BLOOM = ['#d87924', '#e58a29', '#cc527d', '#a92f57', '#b52d36', '#ddd6cc', '#cc7297'].map(hex);
export function plantingSystem() {
  const prototypes = [0, 1, 2].map((kind) => {
    const R = rng(731 + kind), leaves = new Mesher(), flowers = new Mesher();
    const radius = kind === 2 ? 0.26 : 0.21, height = kind === 2 ? 0.37 : 0.26;
    // Folded, pointed leaves fill the entire mound down to the soil (4 triangles each).
    const NL = 38 + kind * 5;
    for (let k = 0; k < NL; k++) {
      const a = k * 2.39996, rad = radius * Math.sqrt((k + 0.5) / NL);
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const y = 0.045 + height * (1 - 0.68 * rad / radius) + (R() - 0.5) * 0.07;
      const len = 0.06 + R() * 0.04, width = kind === 0 ? 0.014 + R() * 0.006 : 0.024 + R() * 0.012;
      const dx = Math.cos(a), dz = Math.sin(a), sx = -dz * width, sz = dx * width;
      const A = [x - dx * len, y - 0.055, z - dz * len], B = [x + sx, y, z + sz];
      const C = [x + dx * len, y - 0.03 - R() * 0.03, z + dz * len], D = [x - sx, y, z - sz], ridge = [x, y + 0.017, z];
      const c = shade(hex(R() < 0.3 ? '#476a3a' : '#527543'), 0.55 + R() * 0.6);
      for (const [p, q] of [[A, B], [B, C], [C, D], [D, A]]) leaves.tri(p, q, ridge, c, [0, 1, 0]);
    }
    const heads = kind === 0 ? 5 : kind === 1 ? 7 : 9;
    const petals = kind === 0 ? 12 : 5;
    for (let k = 0; k < heads; k++) {
      const a = k * 2.39996 + R(), rad = radius * Math.sqrt((k + 0.3) / heads) * 0.7;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad, y = height * (1.1 - rad / radius * 0.25) + R() * 0.035;
      // A short stem joins each bloom to the leaf mound.
      cyl(leaves, x, 0.02, z, 0.003, 0.002, y - 0.02, 3, hex('#4b6536'), { cap: false });
      const r = kind === 0 ? 0.037 : kind === 1 ? 0.045 : 0.04;
      const tiltX = (R() - 0.5) * 0.65, tiltZ = (R() - 0.5) * 0.65;
      const at = (u, v, h) => [x + u, y + h + u * tiltX + v * tiltZ, z + v];
      for (let j = 0; j < petals; j++) {
        const th = j / petals * TAU + a, w = Math.PI / petals * 0.86;
        const A = at(0, 0, -0.006), B = at(Math.cos(th - w) * r * 0.75, Math.sin(th - w) * r * 0.75, 0.003);
        const C = at(Math.cos(th) * r, Math.sin(th) * r, 0), D = at(Math.cos(th + w) * r * 0.75, Math.sin(th + w) * r * 0.75, 0.003);
        flowers.quad(A, B, C, D, new THREE.Color().setScalar(0.82 + R() * 0.18), [0, 1, 0]);
      }
      for (let j = 0; j < 6; j++) {
        const a0 = j / 6 * TAU, a1 = (j + 1) / 6 * TAU, rr = kind === 0 ? 0.009 : 0.005;
        flowers.tri(at(0, 0, 0.004), at(Math.cos(a0) * rr, Math.sin(a0) * rr, 0.002), at(Math.cos(a1) * rr, Math.sin(a1) * rr, 0.002), hex('#655332'), [0, 1, 0]);
      }
    }
    return { leaves: leaves.geometry(), flowers: flowers.geometry() };
  });
  const batches = new Map();
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.88 });
  const flowerMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  return {
    add(x, y, z, scale, rot, kind, color, foliage = new THREE.Color(1, 1, 1), flowering = true) {
      const key = `${Math.floor(x / 20)},${Math.floor(z / 20)}:${kind}:${flowering}`;
      let b = batches.get(key); if (!b) batches.set(key, b = { kind, flowering, list: [] });
      b.list.push({ x, y, z, scale, rot, color, foliage });
    },
    build(scene) {
      const group = new THREE.Group(); group.name = 'cemetery:planting';
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      let triangles = 0, heads = 0;
      for (const b of batches.values()) for (const part of b.flowering ? ['leaves', 'flowers'] : ['leaves']) {
        const geo = prototypes[b.kind][part], im = new THREE.InstancedMesh(geo, part === 'leaves' ? leafMat : flowerMat, b.list.length);
        b.list.forEach((v, i) => {
          q.setFromAxisAngle(up, v.rot);
          im.setMatrixAt(i, m.compose(p.set(v.x, v.y, v.z), q, s.setScalar(v.scale)));
          im.setColorAt(i, part === 'leaves' ? v.foliage : v.color);
        });
        im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
        im.computeBoundingSphere(); im.computeBoundingBox(); im.matrixAutoUpdate = false;
        im.castShadow = part === 'leaves'; im.receiveShadow = true; im.name = `cemetery:${part}:${b.kind}`;
        triangles += geo.index.count / 3 * b.list.length;
        if (part === 'flowers') heads += b.list.length * [5, 7, 9][b.kind];
        group.add(im);
      }
      scene.add(group);
      return { heads, triangles, draws: group.children.length };
    },
  };
}

const WHITE = hex('#efece2'), GREY = hex('#a9a69d'), BASALT = hex('#e2e2e2'), IRON = hex('#16171a'), WOODC = hex('#5a4534'), SCORIA = hex('#4a3d33'), EARTH = hex('#3a2f27'), AGED = hex('#cfcabb');   // allees en terre battue
const TOPS = ['#cfe0e6', '#e9d3d8', '#f4f1e8', '#d6e4d2', '#e8dcc0', '#b9d3dc'].map(hex);

function segDist(pl, x, z) {
  let b = 1e9;
  for (let i = 0; i < pl.length - 1; i++) {
    const ax = pl[i][0], az = pl[i][1], dx = pl[i + 1][0] - ax, dz = pl[i + 1][1] - az, l2 = dx * dx + dz * dz || 1e-9;
    let t = ((x - ax) * dx + (z - az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dd = Math.hypot(x - ax - dx * t, z - az - dz * t); if (dd < b) b = dd;
  }
  return b;
}

export function buildCemetery(kit, signs, out) {
  const { world, H, M } = kit;
  const area = world.areas.find((a) => a.kind === 'cemetery');
  const info = { fromOSM: !!area };
  let P = area ? area.p.slice() : [[-354, -273], [-314, -273], [-314, -233], [-354, -233]];
  if (P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.01) P = P.slice(0, -1);
  let cx = 0, cz = 0; for (const p of P) { cx += p[0] / P.length; cz += p[1] / P.length; }

  // allee d'entree : sentier OSM qui penetre dans l'enclos
  let O = [cx, cz], d = [0, 1], entry = null;
  const fw = world.ways.find((w) => (w.kind === 'footway' || w.kind === 'path') && w.p.filter((q) => inPoly(P, q[0], q[1])).length >= 3);
  if (fw) {
    const ins = fw.p.map((q) => inPoly(P, q[0], q[1]) || polyDist(P, q[0], q[1]) < 1.5);
    const first = ins.indexOf(true), pts = fw.p.slice(first);
    if (pts.length >= 3) {
      const a = pts[pts.length - 2], b = pts[pts.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      O = a; d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; entry = pts.slice(0, -1);
    }
  }
  if (!entry) entry = [[O[0] - d[0] * 12, O[1] - d[1] * 12], O];
  const e = [-d[1], d[0]];
  const G = entry[0], gl = Math.hypot(entry[1][0] - G[0], entry[1][1] - G[1]) || 1, ed = [(entry[1][0] - G[0]) / gl, (entry[1][1] - G[1]) / gl], gt = [-ed[1], ed[0]];
  const XZ = (u, v) => [O[0] + d[0] * u + e[0] * v, O[1] + d[1] * u + e[1] * v];
  const UV = (x, z) => [(x - O[0]) * d[0] + (z - O[1]) * d[1], (x - O[0]) * e[0] + (z - O[1]) * e[1]];
  // longueur de l'allee principale : tant qu'on reste dans l'enclos sur un sol praticable
  const okGround = (x, z, margin, path = false) => inPoly(P, x, z) && polyDist(P, x, z) > margin && !kit.inBuilding(x, z, 1.5) && !(path ? kit.asphalt(x, z) : kit.paved(x, z)) && !(kit.nearRoad(x, z, true, 6));
  let UMAX = 0; while (UMAX < 90 && okGround(...XZ(UMAX + 1, 0), 2.5, true) && Math.abs(H(...XZ(UMAX + 1, 0)) - H(...XZ(UMAX, 0))) < 0.35) UMAX++;
  const CU = Math.min(30, UMAX * 0.55), Cc = XZ(CU, 0);
  info.center = Cc; info.gate = G; info.alley = UMAX;
  world.cemeteryContains = (x, z) => inPoly(P, x, z);

  const planting = plantingSystem(); let nPlants = 0;
  function plant(x, y, z, s, R, c = BLOOM[(R() * BLOOM.length) | 0], kind) {
    const hsl = {}; c.getHSL(hsl, THREE.SRGBColorSpace);
    kind ??= hsl.h < 0.16 && hsl.h > 0.035 ? 0 : R() < 0.8 ? 1 : 2;
    planting.add(x, y, z, s, R() * TAU, kind, shade(c, 0.85 + R() * 0.15), new THREE.Color().setScalar(0.85 + R() * 0.2));
    nPlants++;
  }

  // ---- portail couvert ----
  try {
    const mm = M('whiteStone', G[0], G[1]), mw = M('wood', G[0], G[1]), gg = kit.ground(G[0], G[1], 1.8), y = gg.hi;
    for (const k of [-1, 1]) {
      const px = G[0] + gt[0] * 1.6 * k, pz = G[1] + gt[1] * 1.6 * k, g2 = kit.ground(px, pz, 0.3);
      mm.box(px, (y + 2.35 + g2.lo - 0.3) / 2, pz, gt, 0.36, (y + 2.35 - g2.lo + 0.3) / 2, 0.3, shade(WHITE, 0.96), 1.2);
      // pan de mur chaule de part et d'autre
      { const wx = px + gt[0] * 1.9 * k, wz = pz + gt[1] * 1.9 * k, g3 = kit.ground(wx, wz, 1.5); mm.box(wx, (y + 1.85 + g3.lo - 0.3) / 2, wz, gt, 1.55, (y + 1.85 - g3.lo + 0.3) / 2, 0.22, shade(AGED, 1.05), 1.2); kit.solidBox(wx, wz, gt[0], gt[1], 1.55, 0.22, g3.lo - 0.5, y + 1.85); }
      
      kit.solidBox(px, pz, gt[0], gt[1], 0.36, 0.3, g2.lo - 0.5, y + 2.35);
      // vantail de fer ouvert vers l'interieur
      const hx = G[0] + gt[0] * 1.32 * k, hz = G[1] + gt[1] * 1.32 * k, lx = ed[0] + gt[0] * 0.18 * k, lz = ed[1] + gt[1] * 0.18 * k, ll = Math.hypot(lx, lz), ld = [lx / ll, lz / ll];
      const mx = hx + ld[0] * 0.64, mz = hz + ld[1] * 0.64, gy = H(mx, mz);
      { const mp = M('iron', mx, mz), FE = hex('#7f878c');      // vantail de fer gris a barreaux
        for (const hy of [0.12, 0.95, 1.7]) mp.box(mx, gy + hy, mz, ld, 0.64, 0.025, 0.02, FE);
        for (let b = 0; b <= 8; b++) { const o = -0.62 + b * 0.155; mp.box(mx + ld[0] * o, gy + 0.93, mz + ld[1] * o, ld, 0.012, 0.85, 0.012, FE); } }
      kit.col.addSegment(hx, hz, hx + ld[0] * 1.28, hz + ld[1] * 1.28, gy - 0.3, gy + 1.6);
      
    }
    const Pr = (a, b, h) => [G[0] + gt[0] * a + ed[0] * b, y + h, G[1] + gt[1] * a + ed[1] * b], mr = M('shingle', G[0], G[1]), red = hex('#897565');   // auvent de bardeaux sombres
    mw.box(G[0], y + 2.52, G[1], gt, 2.05, 0.07, 0.07, WOODC, 0.5);
    for (const k of [-1, 1]) {
      mr.quad(Pr(-2.3, 0.95 * k, 2.5), Pr(2.3, 0.95 * k, 2.5), Pr(2.3, 0, 3.05), Pr(-2.3, 0, 3.05), red, [ed[0] * k, 1, ed[1] * k], 1.4);
      mw.box(G[0] + ed[0] * 0.9 * k, y + 2.47, G[1] + ed[1] * 0.9 * k, gt, 2.25, 0.03, 0.03, WOODC, 0.5);
      M('paint', G[0], G[1]).tri(Pr(2.05 * k, -0.9, 2.5), Pr(2.05 * k, 0.9, 2.5), Pr(2.05 * k, 0, 3.0), shade(WOODC, 0.9), [gt[0] * k, 0, gt[1] * k]);
    }
    kit.col.addPlatform(G[0] - 3, G[1] - 3, G[0] + 3, G[1] + 3, (x, z) => { const a = (x - G[0]) * gt[0] + (z - G[1]) * gt[1], b = (x - G[0]) * ed[0] + (z - G[1]) * ed[1]; return Math.abs(a) > 2.3 || Math.abs(b) > 0.95 ? -Infinity : y + 3.05 - 0.55 * Math.abs(b) / 0.95; });
    // enseigne de bois suspendue sous l'auvent, pierre a plaque et grand arbre a cote de l'entree
    mw.box(G[0] - ed[0] * 0.3, y + 2.22, G[1] - ed[1] * 0.3, gt, 0.75, 0.2, 0.03, shade(WOODC, 1.25), 0.5);
    { const bx = G[0] + gt[0] * 2.6 - ed[0] * 0.75, bz = G[1] + gt[1] * 2.6 - ed[1] * 0.75, by = H(bx, bz); M('stone', bx, bz).box(bx, by + 0.4, bz, gt, 0.45, 0.45, 0.2, shade(BASALT, 0.75), 1.4); M('paint', bx, bz).box(bx - ed[0] * 0.21, by + 0.5, bz - ed[1] * 0.21, gt, 0.2, 0.14, 0.012, hex('#8a7a5a')); kit.solidBox(bx, bz, gt[0], gt[1], 0.45, 0.2, by - 0.4, by + 0.85); }
    { const tx = G[0] + gt[0] * 5.2 + ed[0] * 1.5, tz = G[1] + gt[1] * 5.2 + ed[1] * 1.5; if (!kit.asphalt(tx, tz) && !kit.inBuilding(tx, tz, 1)) { kit.inst('island_tree_01', tx, H(tx, tz) - 0.15, tz, 1.3, 2.1); kit.solidDisc(tx, tz, 0.45, H(tx, tz) - 0.5, H(tx, tz) + 4, 6); kit.occupy(tx, tz, 2.5); } }
    kit.occupy(G[0], G[1], 3);
    // panneau a l'entree
    for (const k of [1, -1]) {
      const sx = G[0] - ed[0] * 1.3 + gt[0] * 3.6 * k, sz = G[1] - ed[1] * 1.3 + gt[1] * 3.6 * k;
      if (kit.asphalt(sx, sz) || kit.inBuilding(sx, sz, 0.5) || kit.occupied(sx, sz, 0.8)) continue;
      signs.board('Cimetière paysager', sx, sz, -ed[0], -ed[1], { heritage: true, sub: 'Hell-Bourg' }); break;
    }
  } catch (err) { console.warn('[props] portail cimetiere', err); }

  // ---- muret blanc d'enceinte ----
  try {
    const water = world.pois.filter((p) => p.kind === 'amenity:fountain' || p.kind === 'amenity:drinking_water');
    const okWall = (x, z) => world.inPlay(x, z, 4) && !kit.paved(x, z, 0.3) && !kit.inBuilding(x, z, 0.6) && Math.hypot(x - G[0], z - G[1]) > 2.1 && !kit.nearRoad(x, z, true, 3.2) && segDist(entry, x, z) > 1.6 && !water.some((p) => Math.hypot(p.x - x, p.z - z) < 1.7);
    let run = [], len = 0;
    const flush = () => { if (run.length >= 3) len += wallLine(kit, run, 'white', { h: 0.8, seed: 31 + run.length }); run = []; };
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2));
      for (let k = 0; k < n; k++) {
        const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, prev = run[run.length - 1];
        if (okWall(x, z) && (!prev || Math.abs(H(x, z) - H(prev[0], prev[1])) < 1.3)) run.push([x, z]); else flush();
      }
    }
    flush(); info.wall = Math.round(len);
  } catch (err) { console.warn('[props] mur cimetiere', err); }

  // ---- grande croix centrale ----
  try {
    const [x, z] = Cc, g = kit.ground(x, z, 1.2), ms = M('stone', x, z), mm = M('mason', x, z); let y = g.hi;
    ms.box(x, (y + 0.3 + g.lo - 0.3) / 2, z, d, 1.1, (y + 0.3 - g.lo + 0.3) / 2, 1.1, BASALT, 1.8); kit.solidBox(x, z, d[0], d[1], 1.1, 1.1, g.lo - 0.5, y + 0.3); y += 0.3;
    mm.box(x, y + 0.25, z, d, 0.75, 0.25, 0.75, WHITE, 2); kit.solidBox(x, z, d[0], d[1], 0.75, 0.75, y - 0.2, y + 0.5); y += 0.5;
    mm.box(x, y + 0.35, z, d, 0.45, 0.35, 0.45, shade(WHITE, 0.97), 2); kit.solidBox(x, z, d[0], d[1], 0.45, 0.45, y - 0.2, y + 0.7); y += 0.7;
    mm.box(x, y + 1.6, z, e, 0.15, 1.6, 0.15, WHITE, 2); mm.box(x, y + 2.25, z, e, 0.8, 0.15, 0.15, WHITE, 2);
    const R = rng(11);
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, r = 1.3 + R() * 0.25, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; vase(px, H(px, pz), pz, R, 1.25); }
    kit.occupy(x, z, 4.6);
  } catch (err) { console.warn('[props] croix', err); }

  // ---- bancs, arbustes tailles, arbres ----
  let nBench = 0, nShrub = 0;
  const benchAt = (u, v, face) => {
    const [x, z] = XZ(u, v); if (!okGround(x, z, 1.5, true) || kit.occupied(x, z, 0.5)) return;
    const y = H(x, z), rot = Math.atan2(face[0], face[1]), t = [Math.cos(rot), -Math.sin(rot)];
    kit.bench(x, y - 0.02, z, rot);
    kit.solidBox(x - face[0] * 0.1, z - face[1] * 0.1, t[0], t[1], 0.58, 0.25, y - 0.4, y + 0.45);
    kit.occupy(x, z, 1.5); nBench++;
  };
  const shrubAt = (u, v, i) => {
    const [x, z] = XZ(u, v); if (!okGround(x, z, 1.2, true) || kit.occupied(x, z, 0.4)) return;
    kit.inst('shrub_02', x, H(x, z) - 0.05, z, i * 2.1, 0.7, 2 + (i % 2)); kit.solidDisc(x, z, 0.35, H(x, z) - 0.5, H(x, z) + 0.8, 5); kit.occupy(x, z, 1.1); nShrub++;
  };
  try {
    benchAt(CU, 4.4, [-e[0], -e[1]]); benchAt(CU, -4.4, e); benchAt(CU * 0.35, 2.3, [-e[0], -e[1]]); benchAt(Math.min(CU + 16, UMAX - 3), 2.3, [-e[0], -e[1]]); benchAt(UMAX + 1.2, 0, [-d[0], -d[1]]);
    let i = 0; for (const [u, v] of [[CU - 3.6, 3.6], [CU + 3.6, 3.6], [CU - 3.6, -3.6], [CU + 3.6, -3.6], [4, 2.4], [4, -2.4], [CU * 0.7, -2.4], [CU + 9, -2.4], [UMAX - 1, 2.6], [UMAX - 1, -2.6]]) shrubAt(u, v, i++);
    let nt = 0;
    for (const [u, v, mdl] of [[6, -13, 'island_tree_02'], [CU + 14, 12, 'island_tree_03'], [-12, 6, 'island_tree_02']]) {
      const [x, z] = XZ(u, v); if (!okGround(x, z, 3) || kit.occupied(x, z, 1)) continue;
      const y = H(x, z); kit.inst(mdl, x, y - 0.1, z, u, 1.5); kit.solidDisc(x, z, 0.3, y - 0.5, y + 3, 5); kit.occupy(x, z, 2.2); nt++;
    }
    info.trees = nt;
  } catch (err) { console.warn('[props] plantations cimetiere', err); }

  // A low, irregular planted boundary leaves the northward relief visible above it.
  {
    const R = rng(812); let count = 0;
    const baseLeaf = hex('#527543'), burgundyTint = hex('#6f304b');
    burgundyTint.setRGB(burgundyTint.r / baseLeaf.r, burgundyTint.g / baseLeaf.g, burgundyTint.b / baseLeaf.b);
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let t = 0.6; t < length && count < 360; t += 0.7) {
        const px = a[0] + (b[0] - a[0]) * t / length, pz = a[1] + (b[1] - a[1]) * t / length;
        const dl = Math.hypot(cx - px, cz - pz) || 1, x = px + (cx - px) / dl * 1.8, z = pz + (cz - pz) / dl * 1.8;
        if (!okGround(x, z, 0.7, true) || segDist(entry, x, z) < 3 || Math.hypot(x - G[0], z - G[1]) < 5) continue;
        const burgundy = count % 9 < 3;
        planting.add(x, H(x, z), z, 2.2 + R() * 0.6, R() * TAU, 2, BLOOM[2], burgundy ? burgundyTint : new THREE.Color(1, 1, 1), false);
        kit.occupy(x, z, 0.65); count++;
      }
    }
    info.boundaryShrubs = count;
  }

  // ---- tombes ----
  function vase(x, y, z, R, s = 1) {
    const c = [WHITE, hex('#3c5a8a'), hex('#a8573a'), hex('#2a2a2c'), hex('#c9c2a8')][(R() * 5) | 0];
    cyl(M('ceramic', x, z), x, y, z, 0.06 * s, 0.085 * s, 0.16 * s, 12, c, { scale: 1 });
    plant(x, y + 0.14 * s, z, 0.62 * s, R);
  }
  function cross(m, x, y, z, h, arm, th, c) { h *= 1.3; arm *= 1.15; m.box(x, y + h / 2, z, e, th / 2, h / 2, th / 2, c, 2); m.box(x, y + h * 0.7, z, e, arm / 2, th / 2, th / 2, c, 2); }
  const graves = new Map(); let nG = 0, nModels = 0;
  const RUST = hex('#5a3524'), SPLASH = hex('#4a3a2c');
  // plaque funeraire : marbre clair ou granit sombre, lignes gravees (aucun nom lisible), adossee au chevet
  function plaque(x, z, y, R, ax, fx, fz) {
    const dark = R() < 0.4, w = 0.1 + R() * 0.05, h = 0.07 + R() * 0.03, mp = M('paint', x, z);
    mp.box(x, y + h, z, ax, w, h, 0.012, dark ? shade(hex('#2c2d31'), 0.8 + R() * 0.4) : shade(hex('#e6e1d4'), 0.85 + R() * 0.15));
    const ink = dark ? hex('#b9a55c') : hex('#4a463e'), nl = 2 + ((R() * 3) | 0);
    for (let l = 0; l < nl; l++) mp.box(x + fx * 0.0135, y + h * 2 - (l + 1) * (h * 2 / (nl + 1)), z + fz * 0.0135, ax, w * (0.45 + R() * 0.4), 0.0045, 0.001, ink);
  }
  // carrelage de faience : joints sombres sur la dalle (tombes carrelees, frequentes a La Reunion)
  function tiles(x, z, y, hl, hw, c) {
    const mp = M('paint', x, z), nA = Math.round(hl * 2 / 0.2), nB = Math.round(hw * 2 / 0.2);
    for (let i = 1; i < nA; i++) { const o = -hl + i * hl * 2 / nA; mp.box(x + d[0] * o, y + 0.001, z + d[1] * o, e, hw, 0.0012, 0.004, c); }
    for (let i = 1; i < nB; i++) { const o = -hw + i * hw * 2 / nB; mp.box(x + e[0] * o, y + 0.001, z + e[1] * o, d, hl, 0.0012, 0.004, c); }
  }
  const U0 = -43.5 + 0.35, BAND = 5.5, COLW = 1.45;
  const mod = (a, b) => ((a % b) + b) % b;
  function grave(u, v, hd, seed) {
    const R = rng(seed); u += (R() - 0.5) * 0.3; v += (R() - 0.5) * 0.16;
    const [x, z] = XZ(u, v);
    let lo = 1e9, hi = -1e9;
    for (const [a, b] of [[-1, -0.45], [1, -0.45], [1, 0.45], [-1, 0.45], [0, 0]]) { const q = XZ(u + a, v + b); if (!okGround(q[0], q[1], 2.2)) return false; const h = H(q[0], q[1]); if (h < lo) lo = h; if (h > hi) hi = h; }
    if (hi - lo > 0.5 || kit.occupied(x, z, 1.0)) return false;
    if (R() < 0.07) return false;                // emplacements libres
    const R2 = rng(seed * 3 + 7), age = Math.pow(R2(), 1.4) * 1.15, OLD = hex(['#77766a', '#858275', '#6f7462', '#8b8778'][(R2() * 4) | 0]), aged = (c) => new THREE.Color(c.r + (OLD.r - c.r) * age * 0.8, c.g + (OLD.g - c.g) * age * 0.8, c.b + (OLD.b - c.b) * age * 0.8), gRot = Math.atan2(d[1], d[0]);
    if (R2() < 0.4) kit.stain(x, z, 1.4, 0.85, gRot, STAIN.blob, hex('#16130e'), { n: 2, lift: 0.05 });
    const type = R(), mm = M('mason', x, z), hx = x + d[0] * 0.86 * hd, hz = z + d[1] * 0.86 * hd;       // tete de la tombe
    const at = (a, b) => [x + d[0] * a * hd + e[0] * b, z + d[1] * a * hd + e[1] * b];
    let top;
    if (type < 0.88) {
      // tombe-jardiniere : bordure basse chaulee (ou pierre), terre, plantes vivantes ; croix de fer, de beton ou de bois
      const kb = R(), stone = kb > 0.86, kc = stone ? shade(BASALT, 0.7 + R() * 0.25) : aged(shade(kb < 0.6 ? WHITE : AGED, 0.88 + R() * 0.12)), mk = stone ? M('stone', x, z) : mm;
      const hk = 0.16 + R() * 0.16, t = 0.055 + R() * 0.03; top = hi + hk;
      for (const k of [-1, 1]) {
        // chaque pan a sa teinte (chaux refaite par morceaux), pied sali par les eclaboussures de terre
        mk.box(x + e[0] * (0.45 - t) * k, (top + lo - 0.2) / 2, z + e[1] * (0.45 - t) * k, d, 1.0, (top - lo + 0.2) / 2, t, shade(kc, 0.9 + R2() * 0.14), 1.8); mk.box(x + d[0] * (1 - t) * k, (top + lo - 0.2) / 2, z + d[1] * (1 - t) * k, e, 0.45, (top - lo + 0.2) / 2, t, shade(kc, 0.9 + R2() * 0.14), 1.8);
        if (!stone) { const sp = shade(new THREE.Color().lerpColors(kc, SPLASH, 0.35 + age * 0.3), 0.9), hs = 0.03 + R2() * 0.035;
          mk.box(x + e[0] * (0.45 - t) * k, lo + hs / 2 - 0.1, z + e[1] * (0.45 - t) * k, d, 1.004, hs + 0.1, t + 0.004, sp, 1.8); mk.box(x + d[0] * (1 - t) * k, lo + hs / 2 - 0.1, z + d[1] * (1 - t) * k, e, 0.454, hs + 0.1, t + 0.004, sp, 1.8); }
      }
      const y = top - 0.05, q = [[-0.94, -0.39], [0.94, -0.39], [0.94, 0.39], [-0.94, 0.39]].map(([a, b]) => { const p = XZ(u + a, v + b); return [p[0], y, p[1]]; });
      M('earth', x, z).quad(q[0], q[3], q[2], q[1], shade(EARTH, 0.8 + R() * 0.35), [0, 1, 0], 1.2);
      const r = R();
      if (r < 0.45) cross(M('iron', x, z), hx, top - 0.1, hz, 0.8 + R() * 0.35, 0.42, 0.04, new THREE.Color().lerpColors(IRON, RUST, age > 0.35 ? 0.35 + R2() * 0.5 : R2() * 0.2));
      else if (r < 0.8) { mm.box(hx, top + 0.07, hz, e, 0.2, 0.09, 0.12, aged(shade(WHITE, 0.9)), 2); cross(mm, hx, top + 0.12, hz, 0.7 + R() * 0.3, 0.4, 0.1, aged(shade(WHITE, 0.9 + R() * 0.1))); }
      else if (r < 0.9) cross(M('pole', x, z), hx, top - 0.1, hz, 0.75 + R() * 0.3, 0.45, 0.07, shade(WOODC, 0.8 + R() * 0.4));
      else mm.box(hx, top + 0.3, hz, e, 0.26, 0.36, 0.05, shade(GREY, 0.85 + R() * 0.2), 2);
      // une couleur dominante par tombe, comme les massifs plantes par les familles
      const dom = BLOOM[(R() * BLOOM.length) | 0];
      // Two staggered rows cover the bed; individual crowns overlap, leaving kerbs visible.
      // plantation de famille : touffes de tailles inegales, posees sans alignement, trous de terre nue, une ou deux intruses
      const nP = 5 + ((R() * 8) | 0), second = BLOOM[(R() * BLOOM.length) | 0];
      for (let k = 0; k < nP; k++) {
        const p = at(-0.8 + (k + R()) / nP * 1.56 + (R() - 0.5) * 0.2, (R() - 0.5) * 0.5);
        plant(p[0], y, p[1], 0.55 + R() * R() * 0.75, R, R() < 0.76 ? dom : R() < 0.6 ? second : BLOOM[5]);
      }
      if (R2() < 0.6) { const p = at(0.7, (R2() - 0.5) * 0.36); plaque(p[0], p[1], y, R2, e, -d[0] * hd, -d[1] * hd); }
      kit.solidBox(x, z, d[0], d[1], 1.0, 0.45, lo - 0.5, top);
      const gk = Math.floor(x / 4) + ',' + Math.floor(z / 4); if (!graves.has(gk)) graves.set(gk, []); graves.get(gk).push(x, z);
      nG++; return true;
    } else {
      const vault = type > 0.96, grey = type > 0.62 && !vault, base = aged(shade(grey ? GREY : WHITE, 0.86 + R() * 0.14));
      const hB = vault ? 0.5 + R() * 0.25 : 0.2 + R() * 0.14;
      top = hi + hB;
      mm.box(x, (top + lo - 0.2) / 2, z, d, 1.0, (top - lo + 0.2) / 2, 0.45, base, 2);
      const slab = R() < 0.38 ? shade(TOPS[(R() * TOPS.length) | 0], 0.9 + R() * 0.1) : shade(base, 1.05);
      mm.box(x, top + 0.045, z, d, vault ? 1.05 : 0.86, 0.045, vault ? 0.5 : 0.34, slab, 2); top += 0.09;
      if (R2() < 0.4) tiles(x, z, top, vault ? 1.05 : 0.86, vault ? 0.5 : 0.34, shade(hex('#6b675e'), 0.7 + R2() * 0.5));
      if (R2() < 0.75) { const yt = top; kit.stain(x, z, 0.82, 0.31, gRot, R2() < 0.7 ? STAIN.grime : STAIN.blob, R2() < 0.5 ? hex('#2a3320') : hex('#221f1a'), { n: 1, lift: 0.004, yFn: () => yt }); }
      // chevet + croix
      const r = R();
      if (r < 0.62) { mm.box(hx, top + 0.13, hz, e, 0.24, 0.13, 0.1, base, 2); cross(mm, hx, top + 0.26, hz, 0.6 + R() * 0.3, 0.38, 0.09, aged(shade(WHITE, 0.92 + R() * 0.08))); }
      else if (r < 0.8) cross(M('iron', x, z), hx, top, hz, 0.8 + R() * 0.25, 0.4, 0.035, IRON);
      else { mm.box(hx, top + 0.28, hz, e, 0.3, 0.28, 0.06, shade(base, 0.95), 2); }
      if (R2() < 0.6) { const p = at(0.2 + R2() * 0.3, (R2() - 0.5) * 0.3); plaque(p[0], p[1], top, R2, e, -d[0] * hd, -d[1] * hd); }
      // plaque vierge
      if (R() < 0.4) { const p = at(0.45, 0); M('paint', x, z).box(p[0], top + 0.012, p[1], d, 0.13, 0.012, 0.18, shade(hex('#3a3b40'), 0.8 + R() * 0.5)); }
    }
    // fleurs artificielles en vase et plantes en pot
    const nv = 1 + ((R() * 4) | 0);
    for (let k = 0; k < nv; k++) {
      const p = k === 0 ? at(0.62, (R() - 0.5) * 0.5) : at(-0.8 + R() * 1.3, (R() < 0.5 ? -1 : 1) * (0.12 + R() * 0.16));
      vase(p[0], top, p[1], R, 0.9 + R() * 0.5);
    }
    kit.solidBox(x, z, d[0], d[1], 1.0, 0.45, lo - 0.5, top);
    const k = Math.floor(x / 4) + ',' + Math.floor(z / 4); if (!graves.has(k)) graves.set(k, []); graves.get(k).push(x, z);
    nG++; return true;
  }
  const mainAlley = (u, v) => u > -1.5 && u < UMAX + 0.5 && Math.abs(v) < 1.1;
  for (let k = 0; k < 34 && nG < 680; k++) {
    const u0 = U0 + k * BAND;
    for (let j = -50; j < 50; j++) {
      if (mod(j, 8) === 7) continue;
      const v = (j + 0.5) * COLW;
      for (const [uc, hd] of [[u0 + 1.05, 1], [u0 + 3.15, -1]]) {
        try {
          if (uc > -3 && uc < UMAX + 2 && Math.abs(v) < 1.85) continue;
          const [x, z] = XZ(uc, v);
          if (Math.abs(x - cx) > 90 || Math.abs(z - cz) > 110) continue;
          if (segDist(entry, x, z) < 2.3 || Math.hypot(x - G[0], z - G[1]) < 5.5) continue;
          grave(uc, v, hd, 77000 + k * 997 + j * 31 + hd);
        } catch (err) { /* ignore */ }
      }
    }
  }
  const nearGrave = (x, z, r) => {
    const i0 = Math.floor(x / 4), j0 = Math.floor(z / 4);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const a = graves.get(i + ',' + j); if (a) for (let q = 0; q < a.length; q += 2) if (Math.hypot(a[q] - x, a[q + 1] - z) < r) return true; }
    return false;
  };

  // ---- fleurs semees entre les tombes (le cimetiere est un jardin) ----
  try {
    const R = rng(909); let nW = 0;
    for (let i = 0; i < 6000 && nW < 420; i++) {
      const x = cx + (R() - 0.5) * 170, z = cz + (R() - 0.5) * 200, q = UV(x, z);
      if (mainAlley(q[0], q[1]) || mod(q[0] - U0, BAND) >= 4.2 || mod(Math.floor(q[1] / COLW), 8) === 7 || segDist(entry, x, z) < 2.4 || !nearGrave(x, z, 2.4) || nearGrave(x, z, 1.15) || !okGround(x, z, 1.2) || kit.occupied(x, z, 0.3)) continue;
      plant(x, H(x, z), z, 1.1 + R() * 0.8, R); nW++;
    }
  } catch (err) { console.warn('[props] fleurs libres', err); }

  // ---- allees de terre ----
  try {
    const mg = M('earth', cx, cz), R = rng(5), C = 0.7, tint = () => shade(SCORIA, 0.96 + R() * 0.07);
    // jamais de terre posee sur la dalle de beton du sentier (les deux nappes se croisaient en dents de scie) : la terre s'arrete au bord
    const slab = (x, z) => { const f = world.surfaceAt(x, z); return f.asphalt + f.concrete > 0.04; };
    const quad = (pts, c) => { if (pts.some(([x, z]) => slab(x, z)) || slab((pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2)) return; const q = pts.map(([x, z]) => [x, H(x, z) + 0.045, z]); mg.quadUV(q[0], q[1], q[2], q[3], ...q.map((p) => [p[0] / 2, p[2] / 2]), c, [0, 1, 0]); };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    let ua = 1e9, ub = -1e9, va = 1e9, vb = -1e9; for (const p of P) { const q = UV(p[0], p[1]); ua = Math.min(ua, q[0]); ub = Math.max(ub, q[0]); va = Math.min(va, q[1]); vb = Math.max(vb, q[1]); }
    for (let u = Math.floor(ua / C) * C; u < ub; u += C) for (let v = Math.floor(va / C) * C; v < vb; v += C) {
      const uc = u + C / 2, vc = v + C / 2, [x, z] = XZ(uc, vc);
      const main = mainAlley(uc, vc) || Math.hypot(x - Cc[0], z - Cc[1]) < 3.5;
      if (!main) {
        const row = mod(uc - U0, BAND) >= 4.2, lon = mod(Math.floor(vc / COLW), 8) === 7 || (Math.abs(vc) < 1.1);
        if (!(row || lon) || !nearGrave(x, z, 2.7)) continue;
      }
      if (!okGround(x, z, 0.8, true) || (kit.occupied(x, z, 0.1) && !main)) continue;
      quad([XZ(u, v), XZ(u, v + C), XZ(u + C, v + C), XZ(u + C, v)], tint());
    }
    // allee d'entree : ruban le long du sentier
    const S = [];
    for (let i = 0; i < entry.length - 1; i++) { const p = entry[i], q = entry[i + 1], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.7)); for (let k = 0; k < n; k++) S.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); }
    S.push(entry[entry.length - 1], XZ(1.2, 0));
    const N = S.map((p, i) => { const a = S[Math.max(i - 2, 0)], b = S[Math.min(i + 2, S.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    const cE = shade(SCORIA, 0.98);
    for (let i = 0; i < S.length - 1; i++) for (const [w0, w1] of [[-1.05, 0], [0, 1.05]]) {
      if (kit.asphalt(S[i][0], S[i][1], 0.6)) continue;
      quad([[S[i][0] + N[i][0] * w0, S[i][1] + N[i][1] * w0], [S[i][0] + N[i][0] * w1, S[i][1] + N[i][1] * w1], [S[i + 1][0] + N[i + 1][0] * w1, S[i + 1][1] + N[i + 1][1] * w1], [S[i + 1][0] + N[i + 1][0] * w0, S[i + 1][1] + N[i + 1][1] * w0]], cE);
    }
  } catch (err) { console.warn('[props] allees cimetiere', err); }

  const flowerStats = planting.build(kit.ctx.scene);
  out.corolles = flowerStats.heads; out.plantes = nPlants; info.planting = flowerStats;
  out.tombes = nG; out['bancs cimetiere'] = nBench; out['arbustes cimetiere'] = nShrub;
  return info;
}
