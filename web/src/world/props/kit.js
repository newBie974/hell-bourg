// Boite a outils commune au mobilier : materiaux, accumulateurs de geometrie par dalle,
// instances de modeles glb, requetes spatiales (routes, batiments) et aides de collision.
import * as THREE from 'three';
import { pbr, neutralize, loadGLB, weatherMaterial, surfaceDetail } from '../../assets.js';
import { Mesher, rng, hex } from '../mesher.js';
import { stainTexture, carDecalTexture, rippleNormal } from './detail.js';

export { rng, hex };
export const TAU = Math.PI * 2;
export const CAR = new Set(['secondary', 'tertiary', 'unclassified', 'residential']);
export const lerp = (a, b, t) => a + (b - a) * t;
export const shade = (c, k) => new THREE.Color(c.r * k, c.g * k, c.b * k);
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// Visual tessellation only; solidDisc and all collision callers retain their old counts.
// Millimetre stems stay cheap. Large basins get a <1 cm chord error.
export function radialSegments(radius, requested = 0) {
  return Math.max(requested, radius < 0.008 ? 3 : radius < 0.025 ? 8 : radius < 0.09 ? 12 : radius < 0.3 ? 16 : radius < 0.8 ? 24 : radius < 2 ? 32 : 48);
}

// Lathe profile [radius, height], traversed from outside bottom to lip to inside bottom.
// Each profile interval has its own normals (real moulding edges); azimuth is smooth.
export function lathe(m, x, y, z, profile, n, col, { scale = 1, rot = 0, ellipse = 1 } = {}) {
  n = radialSegments(Math.max(...profile.map(p => p[0])), n);
  let v = 0;
  for (let j = 0; j < profile.length - 1; j++) {
    const [r0, h0] = profile[j], [r1, h1] = profile[j + 1];
    const dr = r1 - r0, dh = h1 - h0, len = Math.hypot(dr, dh);
    if (len < 1e-8) continue;
    for (let i = 0; i < n; i++) {
      const a = rot + i / n * TAU, b = rot + (i + 1) / n * TAU;
      const P = (r, h, angle) => [x + Math.cos(angle) * r, y + h, z + Math.sin(angle) * r * ellipse];
      const N = angle => { const q = [dh * Math.cos(angle), -dr, dh * Math.sin(angle) / ellipse], l = Math.hypot(...q); return q.map(v => v / l); };
      const k = m.p.length / 3, c = col || new THREE.Color(1, 1, 1);
      const points = [P(r0, h0, a), P(r1, h1, a), P(r1, h1, b), P(r0, h0, b)];
      const ns = [N(a), N(a), N(b), N(b)];
      // Planar annuli use XZ projection. Walls use physical arc length and profile distance.
      const uv = (p, r, angle, vv) => Math.abs(dh) < 1e-8 ? [p[0] / scale, p[2] / scale] :
        [(angle - rot) * r * Math.sqrt((1 + ellipse * ellipse) / 2) / scale, vv / scale];
      const us = [uv(points[0], r0, a, v), uv(points[1], r1, a, v + len), uv(points[2], r1, b, v + len), uv(points[3], r0, b, v)];
      for (let q = 0; q < 4; q++) m._v(points[q], ns[q], ...us[q], c);
      // Skip collapsed apex triangles.
      if (r1 > 0) m.i.push(k, k + 1, k + 2);
      if (r0 > 0) m.i.push(k, k + 2, k + 3);
    }
    v += len;
  }
}
export function cyl(m, x, y0, z, r0, r1, h, n, col, { cap = true, scale = 1, rot = 0 } = {}) {
  lathe(m, x, y0, z, [[r0, 0], [r1, h]], n, col, { scale, rot });
  if (cap && r1 > 0) ring(m, x, y0 + h, z, 0, r1, radialSegments(Math.max(r0, r1), n), col, scale);
}
export function ring(m, x, y, z, ri, ro, n, col, scale = 1) {
  lathe(m, x, y, z, [[ro, 0], [ri, 0]], n, col, { scale });
}

// ---- atlas de "sprites" vegetaux peints (touffes de feuillage, bouquets artificiels, plantes en pot) ----
export const SPRITE = { foliage: [0, 1, 2, 3], bouquet: [4, 5, 6, 7, 8, 9, 10, 11], potted: [12, 13, 14, 15] };
function spriteAtlas() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 4;
  const g = c.getContext('2d'), R = rng(4242);
  const leaf = (x, y, rx, ry, a, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill(); if (ry > 5) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.ellipse(0, ry * 0.3, rx * 0.95, ry * 0.62, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(210,235,170,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-rx, 0); g.lineTo(rx, 0); g.stroke(); } g.restore(); };
  const greens = ['#2f5d27', '#3c7430', '#4f8a3a', '#2a4f25', '#5d9a45', '#39692c'];
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * S, (i >> 2) * S); g.beginPath(); g.rect(2, 2, S - 4, S - 2); g.clip(); fn(); g.restore(); };
  // touffes de feuillage (franges de haie)
  for (let i = 0; i < 4; i++) cell(i, () => {
    for (let k = 0; k < 150; k++) {
      const a = R() * TAU, r = Math.sqrt(R()) * 52, x = 64 + Math.cos(a) * r, y = 74 + Math.sin(a) * r * 0.9;
      leaf(x, y, 5 + R() * 5, 2.5 + R() * 3, R() * TAU, greens[(R() * greens.length) | 0]);
    }
  });
  // bouquets de fleurs artificielles, couleurs vives
  const pal = [['#e3202a', '#ff5a4d'], ['#f08a1c', '#ffc23d'], ['#e8559a', '#ffa3cc'], ['#f4d21f', '#fff07a'], ['#f6f3ee', '#ffffff'], ['#7b4fc0', '#b89cf0'], ['#e3202a', '#f4d21f'], ['#e8559a', '#f6f3ee']];
  for (let i = 0; i < 8; i++) cell(4 + i, () => {
    for (let k = 0; k < 26; k++) { const a = -Math.PI / 2 + (R() - 0.5) * 2.2, r = 20 + R() * 50; leaf(64 + Math.cos(a) * r * 0.75, 126 + Math.sin(a) * r, 11, 3.6, a, greens[(R() * greens.length) | 0]); }
    for (let k = 0; k < 24; k++) {
      const a = -Math.PI / 2 + (R() - 0.5) * 2.3, r = 46 + R() * 62, x = 64 + Math.cos(a) * r * 0.72, y = 126 + Math.sin(a) * r, rad = 7 + R() * 6, col = pal[i][(R() * 2) | 0];
      g.fillStyle = col; for (let p = 0; p < 6; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.047) * rad * 0.55, y + Math.sin(p * 1.047) * rad * 0.55, rad * 0.52, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(60,30,10,0.55)'; g.beginPath(); g.arc(x, y, rad * 0.26, 0, 7); g.fill();
    }
  });
  // plantes en pot : cordyline pourpre, feuillage large, fougere, anthurium
  cell(12, () => { for (let k = 0; k < 34; k++) { const a = -Math.PI / 2 + (R() - 0.5) * 2.4, l = 60 + R() * 58; leaf(64 + Math.cos(a) * l / 2, 127 + Math.sin(a) * l / 2, l / 2, 4 + R() * 3, a, ['#8e2f4a', '#6f2140', '#a8405a', '#5a2a3a'][(R() * 4) | 0]); } });
  cell(13, () => { for (let k = 0; k < 26; k++) { const a = -Math.PI / 2 + (R() - 0.5) * 2.2, l = 40 + R() * 62; leaf(64 + Math.cos(a) * l * 0.8, 127 + Math.sin(a) * l * 0.8, 20, 11, a, greens[(R() * greens.length) | 0]); } });
  cell(14, () => { for (let k = 0; k < 22; k++) { const a = -Math.PI / 2 + (R() - 0.5) * 2.6, l = 70 + R() * 50; for (let s = 0.15; s < 1; s += 0.07) { const x = 64 + Math.cos(a) * l * s, y = 127 + Math.sin(a) * l * s; leaf(x, y, 9 * (1.1 - s), 2.6, a + 1.2, greens[k % 6]); leaf(x, y, 9 * (1.1 - s), 2.6, a - 1.2, greens[(k + 2) % 6]); } } });
  cell(15, () => {
    for (let k = 0; k < 22; k++) { const a = -Math.PI / 2 + (R() - 0.5) * 2.2, l = 36 + R() * 56; leaf(64 + Math.cos(a) * l * 0.8, 127 + Math.sin(a) * l * 0.8, 18, 10, a, greens[(R() * greens.length) | 0]); }
    for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (R() - 0.5) * 1.8, l = 70 + R() * 40, x = 64 + Math.cos(a) * l * 0.8, y = 127 + Math.sin(a) * l * 0.8; leaf(x, y, 10, 7.5, a, '#d4202b'); leaf(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 6, 1.8, a, '#f0d890'); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// feuillage dense repetable pour le corps des haies taillees
function hedgeTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = rng(77);
  g.fillStyle = '#28501f'; g.fillRect(0, 0, S, S);
  const cols = ['#2f5f25', '#3d7830', '#4a8c38', '#5a9a42', '#356a2a', '#68a84e', '#2a5222'];
  for (let k = 0; k < 2600; k++) {
    const x = R() * S, y = R() * S, a = R() * TAU, rx = 4 + R() * 4, ry = 2 + R() * 2;
    g.fillStyle = cols[(R() * cols.length) | 0];
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -12 || x + dx > S + 12 || y + dy < -12 || y + dy > S + 12) continue; g.save(); g.translate(x + dx, y + dy); g.rotate(a); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill(); g.restore(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
// frise de lambrequin (meme principe que buildings.js) : 4 dents par repetition
function laceTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 34);
  for (let i = 0; i < 4; i++) { const x = i * 64; g.beginPath(); g.moveTo(x + 2, 30); g.lineTo(x + 62, 30); g.lineTo(x + 62, 62); g.quadraticCurveTo(x + 56, 96, x + 32, 124); g.quadraticCurveTo(x + 8, 96, x + 2, 62); g.closePath(); g.fill(); }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 4; i++) { const x = i * 64 + 32; g.beginPath(); g.arc(x, 58, 9, 0, 7); g.fill(); g.beginPath(); g.arc(x, 88, 5, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export async function createKit(ctx) {
  const { world, col } = ctx;
  const H = world.heightAt;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const po = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const mats = {
    stone: std({ ...pbr('stone_wall'), vertexColors: true, roughness: 1 }),
    mossy: std({ ...pbr('stone_wall_mossy'), vertexColors: true, roughness: 1 }),
    mason: std({ ...pbr('plaster'), vertexColors: true, roughness: 1 }),
    wood: std({ ...pbr('wood_planks_painted'), vertexColors: true, roughness: 1 }),
    pole: std({ ...pbr('bark_cryptomeria'), vertexColors: true, roughness: 1 }),
    gravel: std({ ...pbr('gravel'), vertexColors: true, roughness: 1, ...po }),
    earth: std({ ...pbr('dirt_red'), vertexColors: true, roughness: 1, ...po }),
    whiteStone: std({ ...pbr('stone_wall'), vertexColors: true, roughness: 1 }),
    shingle: std({ ...pbr('wood_shingles'), vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    iron: std({ vertexColors: true, roughness: 0.64, metalness: 0.45 }),
    bronze: std({ vertexColors: true, roughness: 0.57, metalness: 0.75 }),
    ceramic: std({ ...pbr('plaster'), vertexColors: true, roughness: 0.9 }),
    paving: std({ ...pbr('paving_stones'), vertexColors: true, roughness: 1, ...po }),
    roof: std({ ...pbr('corrugated_metal_clean'), vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }),
    lace: std({ map: laceTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, vertexColors: true }),
    hedge: std({ map: hedgeTexture(), normalMap: pbr('moss').normalMap, vertexColors: true, roughness: 0.92 }),
    sprite: std({ map: spriteAtlas(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 }),
    paint: std({ vertexColors: true, roughness: 0.78, metalness: 0 }),
    water: std({ color: 0x2c4a4c, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.88 }),
    glow: std({ color: 0xffe6b8, emissive: 0xffb860, emissiveIntensity: 0.08, roughness: 0.5 }),
    car: std({ vertexColors: true, roughness: 0.34, metalness: 0.3 }),                     // laque de carrosserie
    carGlass: std({ vertexColors: true, roughness: 0.07, metalness: 0.55 }),              // vitrages, optiques, enjoliveurs
    cloth: std({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }),   // linge, toiles de parasol
    ruin: std({ ...pbr('stone_wall_mossy'), vertexColors: true, roughness: 1 }),                    // maconnerie ruinee, ramenee au gris de lichen
    moss: std({ ...pbr('moss'), vertexColors: true, roughness: 1 }),                                 // coussins de mousse sur la pierre
    pond: std({ color: 0x1a2416, roughness: 0.16, metalness: 0, transparent: true, opacity: 0.95 }),   // eau stagnante sombre (bassins des thermes)
    stain: std({ map: stainTexture(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),   // salissures, ombres de contact
    carDecal: std({ map: carDecalTexture(), vertexColors: true, alphaTest: 0.5, roughness: 0.32, metalness: 0.25 }),   // plaques, optiques, jantes
  };
  mats.waterGreen = mats.water.clone(); mats.waterGreen.color.set(0x2a3a24); mats.waterGreen.opacity = 0.9;   // eau verdie d'algues (fontaine Heva)
  { const rip = rippleNormal(); mats.waterGreen.normalMap = rip; mats.waterGreen.normalScale.set(0.3, 0.3); rip.repeat.set(1.3, 1.3); mats.water.normalMap = rip; mats.water.normalScale.set(0.3, 0.3);
    const rip2 = rip.clone(); rip2.repeat.set(0.7, 0.7); rip2.needsUpdate = true; mats.pond.normalMap = rip2; mats.pond.normalScale.set(0.035, 0.035); }
  for (const m of Object.values(mats)) m.envMapIntensity = 0.7;
  mats.car.envMapIntensity = 1; mats.carGlass.envMapIntensity = 1.5; mats.pond.envMapIntensity = 0.4; mats.moss.envMapIntensity = 0.25; mats.moss.normalScale.set(1.4, 1.4); mats.stain.envMapIntensity = 0.2; mats.cloth.shadowSide = THREE.DoubleSide;
  mats.stone.color.setRGB(1.3, 1.34, 1.36);            // moellons de basalte gris moyen (photos), pas noirs
  mats.mossy.color.setRGB(1.0, 1.04, 1.0);           // la texture moussue est beige : on la ramene vers le gris basalte
  await Promise.all([neutralize(mats.ceramic, 'plaster', 0.72), neutralize(mats.mason, 'plaster', 0.76), neutralize(mats.wood, 'wood_planks_painted', 0.72), neutralize(mats.pole, 'bark_cryptomeria', 0.9), neutralize(mats.gravel, 'gravel', 0.9), neutralize(mats.roof, 'corrugated_metal_clean', 0.75), neutralize(mats.earth, 'dirt_red', 0.82), neutralize(mats.whiteStone, 'stone_wall', 0.7), neutralize(mats.shingle, 'wood_shingles', 0.65), neutralize(mats.ruin, 'stone_wall_mossy', 0.27)]);

  for (const k of ['stone', 'mossy', 'ruin', 'mason', 'whiteStone', 'wood', 'shingle', 'earth', 'gravel', 'paving']) {
    mats[k].normalScale.set(k === 'mason' ? 0.4 : 0.7, k === 'mason' ? 0.4 : 0.7);
    weatherMaterial(mats[k], { strength: 0.12, roughnessFloor: ['wood', 'mason'].includes(k) ? 0.56 : 0.7 });
  }
  // maconnerie ruinee : contraste de la texture adouci (pierres moins blanches, joints moins noirs), comme sous le lichen
  { const prev = mats.ruin.onBeforeCompile, key = mats.ruin.customProgramCacheKey();
    mats.ruin.onBeforeCompile = (sh, r) => { prev.call(mats.ruin, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.6)) * 0.42;'); };
    mats.ruin.customProgramCacheKey = () => key + ':ruin'; }
  mats.ceramic.normalScale.set(0.18, 0.18);
  for (const k of ['paint', 'iron', 'bronze', 'ceramic', 'lace']) surfaceDetail(mats[k], { strength: k === 'bronze' ? 0.18 : 0.09 });
  mats.pole.normalScale.set(0.55, 0.55);
  mats.roof.normalScale.set(0.65, 0.65);
  weatherMaterial(mats.roof, { roof: true, strength: 0.2, roughnessFloor: 0.62 });

  // ---- accumulateurs : par dalle pour les materiaux repandus, global sinon ----
  const TILE = Object.fromEntries(['stone', 'mossy', 'ruin', 'hedge', 'mason', 'sprite', 'paint', 'earth', 'whiteStone', 'iron', 'shingle', 'ceramic', 'bronze', 'wood', 'pole', 'car', 'carGlass', 'cloth', 'moss', 'stain', 'carDecal'].map((k) => [k, 140]));
  const meshers = new Map();
  function M(mat, x = 0, z = 0) {
    const t = TILE[mat], k = t ? mat + '|' + Math.floor((x - world.X0) / t) + ',' + Math.floor((z - world.Z0) / t) : mat;
    let m = meshers.get(k); if (!m) {
      meshers.set(k, m = new Mesher());
      if (['mason', 'whiteStone', 'stone', 'mossy', 'ruin'].includes(mat)) m.bevel = 0.012;
    }
    return m;
  }

  // ---- instances de modeles glb ----
  const insts = new Map();
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  function inst(model, x, y, z, rot = 0, scale = 1, variant = 0, tilt = null) {
    const ts = model === 'street_lamp_01' ? 350 : 700, k = model + '|' + variant + '|' + Math.floor((x - world.X0) / ts) + ',' + Math.floor((z - world.Z0) / ts);
    let e = insts.get(k); if (!e) insts.set(k, e = { model, variant, mats: [] });
    _p.set(x, y, z); _q.setFromEuler(_e.set(tilt ? tilt[0] : 0, rot, tilt ? tilt[1] : 0, 'YXZ')); if (typeof scale === 'number') _s.setScalar(scale); else _s.set(scale[0], scale[1], scale[2]);
    e.mats.push(_m.compose(_p, _q, _s).toArray());
  }

  // ---- voirie ----
  const segs = [];
  for (const w of world.ways) for (let i = 0; i < w.p.length - 1; i++) {
    const [ax, az] = w.p[i], [bx, bz] = w.p[i + 1];
    if (Math.hypot(bx - ax, bz - az) < 0.01) continue;
    segs.push({ ax, az, bx, bz, w: w.w || 3, car: CAR.has(w.kind) || w.kind === 'service', way: w });
  }
  // voie la plus proche : distance a l'axe, point projete, tangente
  function nearRoad(x, z, carOnly = false, maxD = 1e9) {
    let best = null, bd = maxD;
    for (const s of segs) {
      if (carOnly && !s.car) continue;
      if (x < Math.min(s.ax, s.bx) - bd || x > Math.max(s.ax, s.bx) + bd || z < Math.min(s.az, s.bz) - bd || z > Math.max(s.az, s.bz) + bd) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
      let t = ((x - s.ax) * dx + (z - s.az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = s.ax + dx * t, qz = s.az + dz * t, d = Math.hypot(x - qx, z - qz);
      if (d < bd) { bd = d; const l = Math.sqrt(l2); best = { d, qx, qz, tx: dx / l, tz: dz / l, w: s.w, way: s.way }; }
    }
    return best;
  }
  const paved = (x, z, lim = 0.35) => { const s = world.surfaceAt(x, z); return s.asphalt + s.concrete > lim; };
  const asphalt = (x, z, lim = 0.3) => world.surfaceAt(x, z).asphalt > lim;

  // ---- batiments (point dans polygone, grille 20 m) ----
  const bgrid = new Map(), BC = 20;
  for (const b of world.buildings) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of b.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let i = Math.floor((x0 - 3) / BC); i <= Math.floor((x1 + 3) / BC); i++) for (let j = Math.floor((z0 - 3) / BC); j <= Math.floor((z1 + 3) / BC); j++) {
      const k = i + ',' + j; let a = bgrid.get(k); if (!a) bgrid.set(k, a = []); a.push(b);
    }
  }
  function inBuilding(x, z, margin = 0, skip = null) {
    const a = bgrid.get(Math.floor(x / BC) + ',' + Math.floor(z / BC)); if (!a) return false;
    for (const b of a) {
      if (b === skip || b.id === skip) continue;
      if (inPoly(b.p, x, z)) return true;
      if (margin > 0 && polyDist(b.p, x, z) < margin) return true;
    }
    return false;
  }

  // ---- registre de points occupes (evite que les objets se chevauchent) ----
  const occ = new Map();
  function occupy(x, z, r = 0.5) { const k = Math.floor(x / 4) + ',' + Math.floor(z / 4); let a = occ.get(k); if (!a) occ.set(k, a = []); a.push(x, z, r); }
  function occupied(x, z, r = 0.5) {
    const i0 = Math.floor(x / 4), j0 = Math.floor(z / 4);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const a = occ.get(i + ',' + j); if (!a) continue;
      for (let k = 0; k < a.length; k += 3) if (Math.hypot(a[k] - x, a[k + 1] - z) < a[k + 2] + r) return true;
    }
    return false;
  }

  // ---- zones a garder degagees de toute vegetation (bassins, escaliers) : exposees a vegetation.js via ctx.props.occupied ----
  const zones = [];
  function clear(x, z, r) { zones.push(x, z, r); }
  function cleared(x, z, r = 0) { for (let k = 0; k < zones.length; k += 3) if (Math.hypot(zones[k] - x, zones[k + 1] - z) < zones[k + 2] + r) return true; return false; }

  // ---- collisions ----
  function platRect(px, pz, tx, tz, hs, hf, top) {
    const e = Math.hypot(hs, hf), fn = typeof top === 'function' ? top : null;
    col.addPlatform(px - e, pz - e, px + e, pz + e, (x, z) => {
      const s = (x - px) * tx + (z - pz) * tz, f = -(x - px) * tz + (z - pz) * tx;
      return Math.abs(s) <= hs && Math.abs(f) <= hf ? (fn ? fn(s, f) : top) : -Infinity;
    });
  }
  // boite pleine : 4 segments bloquants + dessus praticable
  function solidBox(px, pz, tx, tz, hs, hf, bottom, top, walk = true) {
    const nx = -tz, nz = tx, c = [[-hs, -hf], [hs, -hf], [hs, hf], [-hs, hf]].map(([s, f]) => [px + tx * s + nx * f, pz + tz * s + nz * f]);
    for (let i = 0; i < 4; i++) col.addSegment(c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1], bottom, top);
    if (walk) platRect(px, pz, tx, tz, hs + 0.04, hf + 0.04, top);
  }
  function solidDisc(px, pz, r, bottom, top, n = 6, walk = false) {
    for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; col.addSegment(px + Math.cos(a0) * r, pz + Math.sin(a0) * r, px + Math.cos(a1) * r, pz + Math.sin(a1) * r, bottom, top); }
    if (walk) col.addPlatform(px - r, pz - r, px + r, pz + r, (x, z) => (Math.hypot(x - px, z - pz) <= r + 0.04 ? top : -Infinity));
  }

  // deux quads croises alpha (bouquet, plante, touffe) poses en (x,y,z)
  function sprite(x, y, z, w, h, cellId, rot = 0, tint = null, n = 2) {
    const m = M('sprite', x, z), cu = cellId % 4, cv = cellId >> 2, u0 = cu / 4 + 0.006, u1 = (cu + 1) / 4 - 0.006, v1 = 1 - cv / 4 - 0.006, v0 = 1 - (cv + 1) / 4 + 0.004;
    for (let i = 0; i < n; i++) {
      const a = rot + i * Math.PI / n, cx = Math.cos(a) * w / 2, cz = Math.sin(a) * w / 2;
      m.quadUV([x - cx, y, z - cz], [x + cx, y, z + cz], [x + cx, y + h, z + cz], [x - cx, y + h, z - cz], [u0, v0], [u1, v0], [u1, v1], [u0, v1], tint);
    }
  }
  // pot en terre cuite + plante peinte
  const POT = [hex('#a8573a'), hex('#8f4a33'), hex('#c4c0b6'), hex('#3d4a5c')];
  function pot(x, y, z, s, R, kind = 'potted') {
    lathe(M('ceramic', x, z), x, y, z, [[0.10, 0], [0.105, 0.02], [0.137, 0.205], [0.15, 0.21], [0.15, 0.235], [0.14, 0.245], [0.125, 0.235], [0.12, 0.18]].map(([r, h]) => [r * s, h * s]), 16, POT[(R() * POT.length) | 0], { scale: 1 });
    ring(M('earth', x, z), x, y + 0.185 * s, z, 0, 0.122 * s, 16, hex('#554033'), 2);
    const ids = SPRITE[kind];
    sprite(x, y + 0.2 * s, z, (kind === 'potted' ? 0.75 : 0.5) * s, (kind === 'potted' ? 0.8 : 0.5) * s, ids[(R() * ids.length) | 0], R() * 3);
  }

  // banc public : pietement de fonte sombre, assise et dossier en lattes de bois (face = rot, comme l'ancien modele)
  const BENCH_WOOD = ['#7b5a3e', '#6a4c34', '#8a6a48', '#3c6248', '#7b5a3e'].map(hex), BENCH_IRON = hex('#1f2a26');
  function bench(x, y, z, rot, seed = 0) {
    const R = rng(((x * 73 + z * 131) | 0) + seed), F = [Math.sin(rot), Math.cos(rot)], T = [Math.cos(rot), -Math.sin(rot)];
    const mw = M('wood', x, z), mi = M('iron', x, z), wc = BENCH_WOOD[(R() * BENCH_WOOD.length) | 0], W = 0.66;
    const P = (a, f) => [x + T[0] * a + F[0] * f, z + T[1] * a + F[1] * f];
    for (const k of [-1, 1]) {
      const a = k * (W - 0.09);
      { const [px, pz] = P(a, 0.17); mi.box(px, y + 0.21, pz, T, 0.022, 0.23, 0.028, BENCH_IRON); }                 // pied avant
      { const [px, pz] = P(a, -0.2); mi.box(px, y + 0.3, pz, T, 0.022, 0.32, 0.028, BENCH_IRON); }                  // pied arriere
      { const [px, pz] = P(a, -0.265); mi.box(px, y + 0.7, pz, T, 0.022, 0.2, 0.022, BENCH_IRON); }                 // montant du dossier, deporte
      { const [px, pz] = P(a, -0.02); mi.box(px, y + 0.41, pz, T, 0.022, 0.022, 0.22, BENCH_IRON); mi.box(px, y + 0.63, pz, T, 0.024, 0.016, 0.2, BENCH_IRON); }   // traverse + accoudoir
      { const [px, pz] = P(a, 0.17); mi.box(px, y + 0.53, pz, T, 0.022, 0.1, 0.02, BENCH_IRON); }
    }
    for (let i = 0; i < 5; i++) { const [px, pz] = P(0, 0.19 - i * 0.092); mw.box(px, y + 0.447 - (i === 0 ? 0.008 : 0), pz, T, W, 0.014, 0.038, shade(wc, 0.85 + R() * 0.25), 0.6); }
    for (let i = 0; i < 3; i++) { const [px, pz] = P(0, -0.232 - i * 0.012); mw.box(px, y + 0.58 + i * 0.115, pz, T, W, 0.044, 0.012, shade(wc, 0.85 + R() * 0.25), 0.6); }
  }

  // dalle au sol epousant le terrain (allees, pavages) : polygone = fonction inside(x,z), maille reguliere
  function groundPatch(mat, x0, z0, x1, z1, inside, colFn, lift = 0.04, cell = 0.8, scale = 2) {
    const m = M(mat, (x0 + x1) / 2, (z0 + z1) / 2);
    const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    const P = (x, z) => [x, H(x, z) + lift, z];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const xa = x0 + i * dx, za = z0 + j * dz, xb = xa + dx, zb = za + dz;
      if (!inside((xa + xb) / 2, (za + zb) / 2)) continue;
      m.quadUV(P(xa, za), P(xa, zb), P(xb, zb), P(xb, za), [xa / scale, za / scale], [xa / scale, zb / scale], [xb / scale, zb / scale], [xb / scale, za / scale], colFn((xa + xb) / 2, (za + zb) / 2), [0, 1, 0]);
    }
  }

  // sol reel : le terrain, ou la chaussee / le trottoir poses quelques centimetres au-dessus
  function surfaceY(x, z) { const h = H(x, z); try { const c = col.ground(x, z, h + 0.4, 0.1); if (Number.isFinite(c) && c > h && c < h + 0.25) return c; } catch { /* sol nu */ } return h; }
  // decalque au sol (salissure, aureole humide, ombre de contact) : ellipse rx x rz tournee de rot, teinte tint
  function stain(x, z, rx, rz, rot, cell, tint, { lift = 0.03, n = 2, yFn = null } = {}) {
    const m = M('stain', x, z), cs = Math.cos(rot), sn = Math.sin(rot), cu = cell % 2, cv = cell >> 1, k0 = m.p.length / 3, c = tint || { r: 0, g: 0, b: 0 };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const a = (i / n * 2 - 1) * rx, b = (j / n * 2 - 1) * rz, px = x + cs * a - sn * b, pz = z + sn * a + cs * b;
      m._v([px, (yFn ? yFn(px, pz) : surfaceY(px, pz)) + lift, pz], [0, 1, 0], (cu + 0.02 + 0.96 * i / n) / 2, 1 - (cv + 0.02 + 0.96 * j / n) / 2, c);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const A = k0 + j * (n + 1) + i, B = A + 1, C = A + n + 2, D = A + n + 1; m.i.push(A, D, C, A, C, B); }
  }

  // extremes du terrain sur un disque
  function ground(x, z, r) {
    let lo = H(x, z), hi = lo;
    if (r > 0) for (let i = 0; i < 8; i++) { const h = H(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r); if (h < lo) lo = h; if (h > hi) hi = h; }
    return { lo, hi };
  }

  // ---- assemblage final ----
  async function finalize(scene) {
    const group = new THREE.Group(); group.name = 'props';
    const stats = { meshes: 0, tris: 0, instMeshes: 0, instTris: 0, instances: 0 };
    for (const [k, m] of meshers) {
      const g = m.geometry(); if (!g) continue;
      const name = k.split('|')[0], mesh = new THREE.Mesh(g, mats[name]);
      mesh.castShadow = !['water', 'waterGreen', 'pond', 'stain', 'carDecal', 'glow', 'gravel', 'earth', 'paving', 'sign', 'lace'].includes(name); mesh.receiveShadow = name !== 'glow'; mesh.matrixAutoUpdate = false; mesh.name = 'props:' + k;
      if (name === 'water' || name === 'waterGreen' || name === 'pond') { mesh.renderOrder = 2; const t = mats[name].normalMap, sp = name === 'water' ? 1 : 0.25; if (t) mesh.onBeforeRender = () => { const s = performance.now() / 1000 * sp; t.offset.set(s * 0.05, s * 0.031); }; }
      if (name === 'stain') { mesh.renderOrder = 1; mesh.userData.treatAsOpaque = true; }
      group.add(mesh); stats.meshes++; stats.tris += g.index.count / 3;
    }
    const names = [...new Set([...insts.values()].map((e) => e.model))], loaded = {};
    await Promise.all(names.map(async (n) => {
      try {
        const g = await loadGLB(`models/${n}.glb`);
        const kids = [...g.scene.children].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        loaded[n] = kids.map((kid) => {
          const parts = [];
          kid.updateMatrixWorld(true);
          kid.traverse((o) => {
            if (!o.isMesh) return;
            const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
            const mat = o.material; mat.envMapIntensity = 0.7;
            if (mat.alphaTest > 0) { mat.side = THREE.DoubleSide; mat.shadowSide = THREE.DoubleSide; }
            if (mat.transparent) { mat.depthWrite = false; if (/glass/.test(mat.name)) { mat.emissive.set(0xffc47a); mat.emissiveIntensity = 0.06; mat.opacity = Math.max(mat.opacity, 0.55); } }
            parts.push({ geo, mat });
          });
          return parts;
        }).filter((p) => p.length);
      } catch (e) { console.warn('[props] modele manquant', n, e); }
    }));
    for (const e of insts.values()) {
      const vs = loaded[e.model]; if (!vs || !vs.length) continue;
      for (const p of vs[e.variant % vs.length]) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, e.mats.length);
        for (let i = 0; i < e.mats.length; i++) im.setMatrixAt(i, _m.fromArray(e.mats[i]));
        im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.computeBoundingBox();
        im.castShadow = !p.mat.transparent && !/^(flower_|celandine)/.test(e.model); im.receiveShadow = true; im.matrixAutoUpdate = false; im.name = 'props:' + e.model;
        group.add(im); stats.instMeshes++; stats.instTris += (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3 * e.mats.length;
      }
      stats.instances += e.mats.length;
    }
    scene.add(group);
    return { group, stats };
  }

  return { ctx, world, col, H, mats, M, inst, segs, nearRoad, paved, asphalt, inBuilding, occupy, occupied, clear, cleared, platRect, solidBox, solidDisc, sprite, pot, bench, groundPatch, ground, surfaceY, stain, finalize };
}

export function inPoly(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const zi = p[i][1], zj = p[j][1];
    if ((zi > z) !== (zj > z) && x < (p[j][0] - p[i][0]) * (z - zi) / (zj - zi) + p[i][0]) c = !c;
  }
  return c;
}
export function polyDist(p, x, z) {
  let b = 1e9;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j][0], az = p[j][1], dx = p[i][0] - ax, dz = p[i][1] - az, l2 = dx * dx + dz * dz || 1e-9;
    let t = ((x - ax) * dx + (z - az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < b) b = d;
  }
  return b;
}
