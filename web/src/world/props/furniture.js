// Mobilier urbain issu des points d'interet OpenStreetMap + decor des cours creoles.
import { rng, hex, shade, cyl, SPRITE, TAU } from './kit.js';
import { fountain, hevaSquare, memorial, guetali, thermes, folioKiosk, villaMarthePortal } from './landmarks.js';
import { wallLine } from './walls.js';
import { ruinWall } from './ruins.js';
import { folioGarden } from './gardens.js';

const SIGN_KINDS = /^(amenity:(restaurant|cafe|bar|fast_food|post_office|pharmacy)|shop:.*|tourism:(hotel|guest_house|museum|information))$/;
// panneaux patrimoniaux demandes (plus grands, plus lisibles)
const HERITAGE = [
  ['Maison Folio', null, -111.65, 8.18], ['Maison Morange', 'Musée des Musiques et Instruments de l\'océan Indien', -70.38, -3.0],
  ['Villa Marthe', null, -146.37, 140.97], ['Office de Tourisme', null, 30.98, 31.93], ['Chez Alice', null, -24.23, 89.86],
  ['Le Relais des Cimes', null, -103.02, 110.96], ['Les Jardins d\'Héva', null, 106.24, 393.3], ['Église Saint-Henri', null, -165.19, 21.76],
];

export function buildFurniture(kit, signs, out) {
  const { world, H, M } = kit;
  const pois = world.pois.filter((p) => world.inPlay(p.x, p.z, 3));
  const count = (k) => { out[k] = (out[k] || 0) + 1; };
  // ecarte un point de la chaussee
  const offRoad = (x, z, extra = 0.4) => {
    const r = kit.nearRoad(x, z, true, 25); if (!r) return { x, z, fx: 0, fz: 1 };
    const dx = r.d > 0.05 ? (x - r.qx) / r.d : -r.tz, dz = r.d > 0.05 ? (z - r.qz) / r.d : r.tx;
    for (let k = 0; k < 12 && kit.asphalt(x, z); k++) { x += dx * 0.3; z += dz * 0.3; }
    if (kit.asphalt(x - dx * extra, z - dz * extra)) { x += dx * extra; z += dz * extra; }
    return { x, z, fx: -dx, fz: -dz };
  };
  const facing = (x, z) => { const r = kit.nearRoad(x, z, false, 40); return r && r.d > 0.2 ? [(r.qx - x) / r.d, (r.qz - z) / r.d] : [0, 1]; };

  function lamp(x, z) {
    const q = offRoad(x, z, 0.5); if (kit.inBuilding(q.x, q.z, 0.2)) return;
    const y = H(q.x, q.z);
    const Rl = rng(((q.x * 13 + q.z * 7) | 0) + 99);
    kit.inst('street_lamp_01', q.x, y - 0.05, q.z, Math.atan2(q.fx, q.fz) + (Rl() - 0.5) * 0.5, 1, 0, [(Rl() - 0.5) * 0.03, (Rl() - 0.5) * 0.03]);
    const g = M('glow'); cyl(g, q.x, y + 3.2, q.z, 0.085, 0.085, 0.16, 6, null);
    kit.solidDisc(q.x, q.z, 0.1, y - 0.5, y + 3.8, 4); kit.occupy(q.x, q.z, 0.4); count('lampadaires');
  }
  function bench(x, z, f, bin = true, seed = 1) {
    if (kit.inBuilding(x, z, 0.3)) return false;
    const y = H(x, z), rot = Math.atan2(f[0], f[1]), t = [Math.cos(rot), -Math.sin(rot)];
    kit.bench(x, y - 0.02, z, rot);
    kit.solidBox(x - f[0] * 0.1, z - f[1] * 0.1, t[0], t[1], 0.58, 0.25, y - 0.4, y + 0.45);
    kit.col.addSegment(x - f[0] * 0.33 - t[0] * 0.58, z - f[1] * 0.33 - t[1] * 0.58, x - f[0] * 0.33 + t[0] * 0.58, z - f[1] * 0.33 + t[1] * 0.58, y, y + 0.89);
    kit.occupy(x, z, 0.8); count('bancs');
    if (bin) trash(x + t[0] * 1.15, z + t[1] * 1.15, seed);
    return true;
  }
  function trash(x, z, seed = 0) {
    if (kit.inBuilding(x, z, 0.3) || kit.asphalt(x, z) || kit.occupied(x, z, 0.3)) return;
    const y = H(x, z); kit.inst('metal_trash_can', x, y - 0.02, z, seed * 1.7, 1, seed & 1);
    kit.solidDisc(x, z, 0.28, y - 0.4, y + 0.9, 6, true); kit.occupy(x, z, 0.4); count('poubelles');
  }
  // borne-fontaine : fut de beton coule a tete arrondie, robinet de laiton, cuvette a grille au pied, sol mouille.
  // Jamais sur un chemin ni un pont : on l'ecarte de la voie, et une seule borne par endroit.
  const taps = [];
  function tap(x, z) {
    const r = kit.nearRoad(x, z, false, 8);
    if (r && r.d < r.w / 2 + 0.8) { const dx = r.d > 0.05 ? (x - r.qx) / r.d : -r.tz, dz = r.d > 0.05 ? (z - r.qz) / r.d : r.tx, o = r.w / 2 + 0.9; x = r.qx + dx * o; z = r.qz + dz * o; }
    if (taps.some((q) => Math.hypot(q[0] - x, q[1] - z) < 6) || kit.inBuilding(x, z, 0.3) || kit.paved(x, z, 0.3)) return;
    taps.push([x, z]);
    const f = r ? [(r.qx - x) / (Math.hypot(r.qx - x, r.qz - z) || 1), (r.qz - z) / (Math.hypot(r.qx - x, r.qz - z) || 1)] : [0, 1], t = [-f[1], f[0]];
    const g = kit.ground(x, z, 0.3), y = g.hi, m = M('mason', x, z), c = hex('#a9a69c'), p = M('paint', x, z), brass = hex('#9a7b34');
    m.box(x, (y + 0.78 + g.lo - 0.3) / 2, z, t, 0.1, (y + 0.78 - g.lo + 0.3) / 2, 0.1, shade(c, 0.9), 1.3);
    m.box(x, y + 0.8, z, t, 0.115, 0.03, 0.115, shade(c, 0.8), 1.3); m.box(x, y + 0.85, z, t, 0.08, 0.025, 0.08, shade(c, 0.86), 1.3);
    m.box(x + f[0] * 0.3, (y + 0.07 + g.lo - 0.2) / 2, z + f[1] * 0.3, t, 0.2, (y + 0.07 - g.lo + 0.2) / 2, 0.2, shade(c, 0.72), 1.3);                 // cuvette
    p.box(x + f[0] * 0.3, y + 0.074, z + f[1] * 0.3, t, 0.13, 0.004, 0.13, hex('#1d1f20'));                                                       // grille
    for (let k = -2; k <= 2; k++) p.box(x + f[0] * 0.3 + t[0] * k * 0.05, y + 0.08, z + f[1] * 0.3 + t[1] * k * 0.05, f, 0.12, 0.004, 0.008, hex('#4b4f52'));
    cyl(p, x + f[0] * 0.115, y + 0.6, z + f[1] * 0.115, 0.022, 0.022, 0.035, 8, brass);                                                           // corps du robinet
    p.box(x + f[0] * 0.16, y + 0.615, z + f[1] * 0.16, f, 0.05, 0.012, 0.012, brass); p.box(x + f[0] * 0.2, y + 0.585, z + f[1] * 0.2, f, 0.012, 0.03, 0.012, brass);
    p.box(x + f[0] * 0.13, y + 0.66, z + f[1] * 0.13, t, 0.035, 0.006, 0.01, shade(brass, 0.8));                                                  // croisillon
    kit.stain(x + f[0] * 0.32, z + f[1] * 0.32, 0.55, 0.45, 0, 0, hex('#0f100d'), { n: 2, lift: 0.03 });
    kit.solidBox(x, z, t[0], t[1], 0.1, 0.1, y - 0.4, y + 0.87); kit.occupy(x, z, 0.6); count('robinets');
  }
  function shelter(x, z, R) {
    const f = facing(x, z), t = [-f[1], f[0]], g = kit.ground(x, z, 2), y = g.hi, mw = M('wood', x, z), wood = hex('#6a5038');
    for (const [a, b] of [[-1.7, -1], [1.7, -1], [1.7, 1], [-1.7, 1]]) { const px = x + t[0] * a + f[0] * b, pz = z + t[1] * a + f[1] * b; mw.box(px, (y + 2.3 + g.lo - 0.3) / 2, pz, t, 0.07, (y + 2.3 - g.lo + 0.3) / 2, 0.07, wood, 0.5); kit.solidDisc(px, pz, 0.08, g.lo - 0.5, y + 2.3, 4); }
    const P = (a, b, h) => [x + t[0] * a + f[0] * b, y + h, z + t[1] * a + f[1] * b], mr = M('roof', x, z), c = hex(R() < 0.5 ? '#a8423a' : '#b8bec2');
    mr.quad(P(-2.1, -1.4, 2.3), P(2.1, -1.4, 2.3), P(2.1, 0, 2.9), P(-2.1, 0, 2.9), c, [0, 1, 0], 1); mr.quad(P(-2.1, 1.4, 2.3), P(2.1, 1.4, 2.3), P(2.1, 0, 2.9), P(-2.1, 0, 2.9), c, [0, 1, 0], 1);
    kit.col.addPlatform(x - 2.6, z - 2.6, x + 2.6, z + 2.6, (px, pz) => { const a = (px - x) * t[0] + (pz - z) * t[1], b = (px - x) * f[0] + (pz - z) * f[1]; return Math.abs(a) > 2.1 || Math.abs(b) > 1.4 ? -Infinity : y + 2.9 - 0.6 * Math.abs(b) / 1.4; });
    kit.inst('wooden_picnic_table', x, H(x, z), z, Math.atan2(t[0], t[1]), 0.8); count('abris');
  }
  // oratoire "ti bon dieu" : petite niche rouge au bord de la route
  function shrine(x, z) {
    const q = offRoad(x, z, 1.0), y = kit.ground(q.x, q.z, 0.4), rot = Math.atan2(q.fx, q.fz), t = [Math.cos(rot), -Math.sin(rot)], f = [q.fx, q.fz];
    const m = M('mason', q.x, q.z), red = hex('#b3261e'), y0 = y.hi;
    m.box(q.x, (y0 + 0.45 + y.lo - 0.3) / 2, q.z, t, 0.38, (y0 + 0.45 - y.lo + 0.3) / 2, 0.3, shade(red, 0.85), 2);
    for (const k of [-1, 1]) m.box(q.x + t[0] * 0.3 * k, y0 + 0.85, q.z + t[1] * 0.3 * k, t, 0.05, 0.4, 0.25, red, 2);
    m.box(q.x - f[0] * 0.22, y0 + 0.85, q.z - f[1] * 0.22, t, 0.25, 0.4, 0.03, shade(red, 0.7), 2);
    m.box(q.x, y0 + 1.28, q.z, t, 0.4, 0.035, 0.32, red, 2);
    const P = (a, b, h) => [q.x + t[0] * a + f[0] * b, y0 + h, q.z + t[1] * a + f[1] * b];
    for (const k of [-1, 1]) { m.quad(P(0.42 * k, -0.34, 1.31), P(0.42 * k, 0.34, 1.31), P(0, 0.34, 1.58), P(0, -0.34, 1.58), shade(red, 0.9), [t[0] * k, 1, t[1] * k], 2); }
    m.tri(P(-0.42, 0.34, 1.31), P(0.42, 0.34, 1.31), P(0, 0.34, 1.58), red, [f[0], 0, f[1]], 2); m.tri(P(-0.42, -0.34, 1.31), P(0.42, -0.34, 1.31), P(0, -0.34, 1.58), red, [-f[0], 0, -f[1]], 2);
    const w = hex('#f2efe8'); m.box(q.x, y0 + 1.75, q.z, t, 0.025, 0.17, 0.025, w, 2); m.box(q.x, y0 + 1.8, q.z, t, 0.09, 0.025, 0.025, w, 2);
    cyl(m, q.x, y0 + 0.9, q.z - f[1] * 0.05 - f[0] * 0, 0.06, 0.035, 0.3, 6, w, { scale: 2 });
    kit.sprite(q.x + t[0] * 0.15 + f[0] * 0.12, y0 + 0.9, q.z + t[1] * 0.15 + f[1] * 0.12, 0.22, 0.24, SPRITE.bouquet[0], 0.5);
    kit.sprite(q.x - t[0] * 0.16 + f[0] * 0.14, y0 + 0.9, q.z - t[1] * 0.16 + f[1] * 0.14, 0.2, 0.22, SPRITE.bouquet[3], 1.5);
    kit.solidBox(q.x, q.z, t[0], t[1], 0.4, 0.32, y.lo - 0.5, y0 + 1.3); kit.occupy(q.x, q.z, 0.7); count('oratoires');
  }
  function recycling(x, z, R) {
    const q = offRoad(x, z, 1.2), t = [-q.fz, q.fx];
    for (let k = -1; k <= 1; k++) {
      const px = q.x + t[0] * k * 1.35, pz = q.z + t[1] * k * 1.35; if (kit.inBuilding(px, pz, 0.3)) continue;
      const g = kit.ground(px, pz, 0.6), m = M('paint', px, pz), c = [hex('#2f6b3f'), hex('#3d5f8a'), hex('#8a8f92')][k + 1];
      m.box(px, (g.hi + 1.5 + g.lo) / 2, pz, t, 0.6, (g.hi + 1.5 - g.lo) / 2, 0.55, c); m.box(px, g.hi + 1.55, pz, t, 0.5, 0.05, 0.45, shade(c, 0.7));
      m.box(px + q.fx * 0.56, g.hi + 1.15, pz + q.fz * 0.56, t, 0.14, 0.14, 0.01, hex('#15181a'));
      kit.solidBox(px, pz, t[0], t[1], 0.6, 0.55, g.lo - 0.5, g.hi + 1.6); kit.occupy(px, pz, 0.8);
    }
    count('conteneurs');
  }

  let heva = null;
  pois.forEach((p, i) => {
    try {
      const R = rng(4000 + i);
      switch (p.kind) {
        case 'highway:street_lamp': lamp(p.x, p.z); break;
        case 'amenity:bench': bench(p.x, p.z, facing(p.x, p.z), R() < 0.6, i); break;
        case 'leisure:picnic_table': {
          if (kit.inBuilding(p.x, p.z, 0.5) || kit.occupied(p.x, p.z, 1.2)) break;
          const y = kit.ground(p.x, p.z, 1).hi, rot = R() * TAU, t = [Math.cos(rot), -Math.sin(rot)];
          kit.inst('wooden_picnic_table', p.x, y - 0.03, p.z, rot);
          kit.solidBox(p.x, p.z, t[0], t[1], 0.63, 1.47, y - 0.5, y + 0.75);
          kit.platRect(p.x, p.z, t[0], t[1], 1.12, 1.5, (s) => (Math.abs(s) > 0.72 ? y + 0.45 : -Infinity));
          kit.occupy(p.x, p.z, 1.7); count('tables'); break;
        }
        case 'amenity:fountain':
          if (p.name === 'Heva') { hevaSquare(kit, p.x, p.z); heva = p; } else if (Math.hypot(p.x + 118, p.z - 8) < 12) fountain(kit, p.x, p.z, 1.2, { h: 0.55, center: 'vasque' }); else fountain(kit, p.x, p.z, 0.75, { h: 0.6, center: 'column' });
          count('fontaines'); break;
        case 'amenity:drinking_water': tap(p.x, p.z); break;
        case 'emergency:fire_hydrant': { const q = offRoad(p.x, p.z, 0.5), y = H(q.x, q.z); kit.inst('fire_hydrant', q.x, y - 0.02, q.z, R() * 6, 1, i & 1); kit.solidDisc(q.x, q.z, 0.15, y - 0.4, y + 0.8, 5, true); count('bornes incendie'); break; }
        case 'amenity:shelter': shelter(p.x, p.z, R); break;
        case 'amenity:recycling': recycling(p.x, p.z, R); break;
        case 'historic:wayside_shrine': shrine(p.x, p.z); break;
        case 'historic:memorial': { memorial(kit, p.x, p.z); count('monument'); break; }
        case 'historic:ruins': { thermes(kit, p.x, p.z); signs.board('Anciens Thermes', p.x - 8.5, p.z + 8.6, -0.5, 0.866, { heritage: true, sub: 'Vestiges de l\'établissement thermal — XIXᵉ siècle' }); count('thermes'); break; }
        default:
      }
    } catch (e) { console.warn('[props] poi', p.kind, e); }
  });

  // OSM ne recense aucun oratoire : deux "ti bon dieu" poses au bord de routes (emplacements choisis)
  for (const [x, z] of [[-290, -200], [112, 198]]) { try { const r = kit.nearRoad(x, z, true, 60); if (r) shrine(r.qx + (x - r.qx) / (r.d || 1) * (r.w / 2 + 1.2), r.qz + (z - r.qz) / (r.d || 1) * (r.w / 2 + 1.2)); } catch (e) { console.warn('[props] oratoire', e); } }

  // guetali de la Villa Barau
  try {
    const b = world.buildings.find((q) => q.id === 67032382) || { p: [[119.22, -44.87], [121.02, -42.16], [117.96, -40.15], [116.16, -42.86]] };
    const g = guetali(kit, b.p);
    signs.board('Villa Barau et son guétali', g.x - g.t[0] * 4.2 - g.fx * 2.6, g.z - g.t[1] * 4.2 - g.fz * 2.6, g.fx, g.fz, { heritage: true });
    count('guetali');
  } catch (e) { console.warn('[props] guetali', e); }

  // batiments en ruine (anciens thermes) : pans de murs de moellons moussus, hauteurs inegales, sans toit
  for (const b of world.buildings) {
    if (b.type !== 'ruins') continue;
    const Rr = rng(b.id % 100000);
    b.p.forEach((a, i) => {
      const c = b.p[(i + 1) % b.p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.8) return;
      const n = Math.max(1, Math.round(L / 3.4));
      for (let k = 0; k < n; k++) {
        if (Rr() < 0.16) continue;                                       // breche
        const t0 = k / n, t1 = (k + 1) / n - 0.03;
        try { ruinWall(kit, [a[0] + (c[0] - a[0]) * t0, a[1] + (c[1] - a[1]) * t0], [a[0] + (c[0] - a[0]) * t1, a[1] + (c[1] - a[1]) * t1], { h: 0.7 + Rr() * 1.9, th: 0.5, seed: 900 + i * 7 + k + (b.id % 97) * 13 }); } catch (e) { /* ignore */ }
      }
    });
    count('ruines');
  }

  // kiosque octogonal du jardin de la Maison Folio
  // (le vrai kiosque est l'octogone OSM 67032113 ; tant que buildings.js y construit un petit batiment, on garde l'ancien emplacement)
  try {
    const built = new Set((kit.ctx.buildings || []).map((B) => B.b && B.b.id)), kid = !built.has(67032113) && world.buildings.some((q) => q.id === 67032113) ? 67032113 : 67032111;
    const b = world.buildings.find((q) => q.id === kid); let kc = null;
    if (b && !built.has(kid)) { folioKiosk(kit, b.p, [-118.4, 8.2]); count('kiosque Folio'); kc = [0, 0]; for (const q of b.p) { kc[0] += q[0] / b.p.length; kc[1] += q[1] / b.p.length; } }
    folioGarden(kit, kc); count('jardin Folio');
  } catch (e) { console.warn('[props] kiosque Folio', e); }

  // portail a piliers de basalte et terrasse de la Villa Marthe
  try { const b = (kit.ctx.buildings || []).find((q) => q.b && q.b.id === 67034653); if (b && villaMarthePortal(kit, b)) count('portail Villa Marthe'); } catch (e) { console.warn('[props] Villa Marthe', e); }

  // ---- enseignes ----
  for (const [name, sub, x, z] of HERITAGE) { try { if (signs.auto(name, x, z, { heritage: true, sub })) count('panneaux patrimoine'); } catch (e) { console.warn('[props] panneau', name, e); } }
  const crates = [];
  for (const p of pois) {
    try {
      if (p.kind === 'highway:bus_stop') { const s = signs.busStop(p.name, p.x, p.z); if (s) { count('arrets de bus'); if ((out['arrets de bus'] % 3) === 0) trash(s.x + s.tx * 0.8, s.z + s.tz * 0.8, out['arrets de bus']); } continue; }
      if (!p.name || !SIGN_KINDS.test(p.kind)) continue;
      if (signs.auto(p.name, p.x, p.z)) { count('enseignes'); if (/^shop:|restaurant|fast_food/.test(p.kind)) crates.push(signs.placed[signs.placed.length - 1]); }
    } catch (e) { console.warn('[props] enseigne', p.name, e); }
  }
  // quelques caisses et bacs a cote des commerces
  crates.slice(0, 14).forEach((s, i) => {
    try {
      const R = rng(600 + i), a = R() * TAU, x = s.x + Math.cos(a) * 1.8, z = s.z + Math.sin(a) * 1.8;
      if (kit.inBuilding(x, z, 0.5) || kit.asphalt(x, z) || kit.occupied(x, z, 0.6)) return;
      const y = H(x, z), rot = R() * TAU;
      if (i % 2 === 0 && i < 12) { kit.inst('wooden_crate_02', x, y - 0.02, z, rot); kit.solidBox(x, z, Math.cos(rot), -Math.sin(rot), 0.27, 0.58, y - 0.4, y + 0.46); count('caisses'); } else kit.pot(x, y, z, 1.3, R);
      kit.occupy(x, z, 0.7);
    } catch (e) { /* ignore */ }
  });
  return { heva };
}

// pots de fleurs et chaises devant les cases creoles
export function buildYards(kit, ctx, out) {
  const { H } = kit; let chairs = 0, pots = 0;
  for (const B of ctx.buildings || []) {
    try {
      if (!B.front || !B.b || !B.creole) continue;
      const fx = B.front[0] ?? B.front.x, fz = B.front[2] ?? B.front.z; if (!Number.isFinite(fx) || Math.hypot(fx, fz) > 420) continue;
      const R = rng((B.b.id >>> 0) ^ 0x1234567), l = Math.hypot(fx - B.cx, fz - B.cz) || 1, nx = (fx - B.cx) / l, nz = (fz - B.cz) / l, tx = -nz, tz = nx;
      const n = 1 + ((R() * 4) | 0);
      for (let k = 0; k < n; k++) {
        const a = (R() < 0.5 ? -1 : 1) * (1.3 + R() * 2.2), b = -0.9 + R() * 1.2, x = fx + tx * a + nx * b, z = fz + tz * a + nz * b;
        if (kit.inBuilding(x, z, 0.25) || kit.paved(x, z) || kit.occupied(x, z, 0.35)) continue;
        kit.pot(x, H(x, z) - 0.01, z, 0.9 + R() * 0.7, R, R() < 0.3 ? 'bouquet' : 'potted'); kit.occupy(x, z, 0.3); pots++;
      }
      if (chairs < 6 && R() < 0.3) {
        const a = (R() < 0.5 ? -1 : 1) * (2 + R()), x = fx + tx * a + nx * 0.6, z = fz + tz * a + nz * 0.6;
        if (!kit.inBuilding(x, z, 0.4) && !kit.paved(x, z) && !kit.occupied(x, z, 0.5)) { const y = H(x, z), rot = Math.atan2(nx, nz) + (R() - 0.5); kit.inst('plastic_monobloc_chair_01', x, y - 0.01, z, rot); kit.solidDisc(x, z, 0.26, y - 0.3, y + 0.44, 5, true); kit.occupy(x, z, 0.5); chairs++; }
      }
    } catch (e) { /* ignore */ }
  }
  out['pots de fleurs'] = pots; out.chaises = chairs;
}
