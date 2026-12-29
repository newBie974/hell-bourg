import { emplacements } from '../souvenirs.js';
import * as THREE from 'three';
import { loadGLB } from '../assets.js';
import { rng } from './mesher.js';
import { buildFlora, leafify } from './flora.js';
import { isPavedPath } from './terrain.js';

const wind = { uTime: { value: 0 } };
// Ajoute un balancement au vent a un materiau de feuillage (instancie)
function windify(mat, amp = 0.03) {
  if (mat.userData.wind) return mat;
  mat.userData.wind = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    prev && prev(s, r);
    s.uniforms.uTime = wind.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float wph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.27;
          float wh = max(transformed.y, 0.) ;
          float wa = ${amp.toFixed(4)} * wh * (0.6 + 0.4 * sin(uTime * 0.37 + wph * 0.2));
          transformed.x += sin(uTime * 1.7 + wph + transformed.y * 1.3) * wa;
          transformed.z += cos(uTime * 1.3 + wph * 1.3 + transformed.x * 0.9) * wa * 0.7;
        #endif`);
  };
  mat.customProgramCacheKey = () => 'wind' + amp + (mat.userData.key || '');
  return mat;
}

function prepMat(m) {
  if (m.alphaTest > 0 || m.transparent) { m.transparent = false; m.alphaTest = Math.max(m.alphaTest, 0.4); m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; m.userData.leaf = true; leafify(m); }
  m.envMapIntensity = 0.7;
  return m;
}

// Charge un modele ; split=true : chaque maillage est une variante recentree ; sinon un seul objet en plusieurs pieces
async function loadModel(name, split) {
  const g = await loadGLB(`models/${name}.glb`);
  g.scene.updateMatrixWorld(true);
  const parts = [];
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
    // socle plat livre avec certains modeles (disque de sable clair au pied) : ecarte
    geo.computeBoundingBox(); { const b = geo.boundingBox; if (b.max.y - b.min.y < 0.06 * Math.max(b.max.x - b.min.x, b.max.z - b.min.z)) return; }
    parts.push({ geo, mat: prepMat(o.material), node: o.parent?.isGroup && o.parent !== g.scene ? o.parent.uuid : o.uuid });
  });
  const center = (ps) => {
    const box = new THREE.Box3();
    for (const p of ps) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
    const c = box.getCenter(new THREE.Vector3());
    for (const p of ps) { p.geo.translate(-c.x, -box.min.y, -c.z); p.geo.computeBoundingSphere(); }
    return { parts: ps, height: box.max.y - box.min.y, radius: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 };
  };
  if (!split) return [center(parts)];
  const groups = new Map();
  for (const p of parts) { if (!groups.has(p.node)) groups.set(p.node, []); groups.get(p.node).push(p); }
  return [...groups.values()].map(center);
}

// Rend un modele dans une texture (imposteur pour le lointain) : profil dans les 2/3 bas, vue de dessus dans le tiers haut
function bakeImpostor(renderer, model) {
  const W = 256, H = 768;
  const rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace });
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0x9aa88a, 3.4));
  const d = new THREE.DirectionalLight(0xfff0d8, 1.2); d.position.set(0.6, 1, 0.8); sc.add(d);
  for (const p of model.parts) sc.add(new THREE.Mesh(p.geo, p.mat));
  const r = model.radius * 1.05, h = model.height * 1.02;
  const side = new THREE.OrthographicCamera(-r, r, h, 0, 0.1, 500); side.position.set(0, 0, 250);
  const top = new THREE.OrthographicCamera(-r, r, r, -r, 0.1, 500); top.position.set(0, 250, 0); top.up.set(0, 0, -1); top.lookAt(0, 0, 0);
  const prev = renderer.getRenderTarget(), cc = new THREE.Color(), auto = renderer.autoClear; renderer.getClearColor(cc); const ca = renderer.getClearAlpha();
  renderer.autoClear = false; renderer.setClearColor(0x1c2a16, 0);
  rt.viewport.set(0, 0, W, H); renderer.setRenderTarget(rt); renderer.clear();
  rt.viewport.set(0, 0, W, 512); renderer.setRenderTarget(rt); renderer.render(sc, side);
  rt.viewport.set(0, 512, W, 256); renderer.setRenderTarget(rt); renderer.render(sc, top);
  rt.viewport.set(0, 0, W, H);
  renderer.setRenderTarget(prev); renderer.setClearColor(cc, ca); renderer.autoClear = auto;
  rt.texture.generateMipmaps = false; rt.texture.minFilter = THREE.LinearFilter;
  return { tex: rt.texture, w: r * 2, h };
}

// croisillon de l'imposteur + un panneau horizontal (vue de dessus) a la hauteur yTop : vu d'en haut, le houppier reste plein
function crossGeometry(yTop) {
  const g = new THREE.BufferGeometry();
  const p = [], u = [], n = [], idx = [], V = 2 / 3;
  for (let k = 0; k < 2; k++) {
    const a = k * Math.PI / 2, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5, b = k * 4;
    p.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); u.push(0, 0, 1, 0, 1, V, 0, V);
    for (let i = 0; i < 4; i++) n.push(0, 1, 0);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  p.push(-0.5, yTop, 0.5, 0.5, yTop, 0.5, 0.5, yTop, -0.5, -0.5, yTop, -0.5); u.push(0, V, 1, V, 1, 1, 0, 1);
  for (let i = 0; i < 4; i++) n.push(0, 1, 0);
  idx.push(8, 9, 10, 8, 10, 11);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(idx);
  return g;
}

// touffe d'herbe : « fine » brins droits (un seul triangle effile) et « curved » brins longs et courbes (3 triangles)
// aBl = alea par brin (teinte)
function grassGeometry(fine, curved, wMul = 1, seed = 7, rad = 0.2) {
  const p = [], n = [], u = [], bl = [], idx = [], R = rng(seed);
  for (let b = 0; b < fine + curved; b++) {
    const a = R() * 6.283, rd = 0.01 + Math.sqrt(R()) * rad, bx = Math.cos(a) * rd, bz = Math.sin(a) * rd, cv = b >= fine;
    const h = cv ? 0.72 + R() * 0.28 : 0.3 + R() * 0.55, w = (0.0034 + R() * 0.0036) * wMul * (cv ? 0.8 : 1), lean = 0.08 + R() * 0.5, fa = a + (R() - 0.5) * 2.4, rb = R();
    const dx = Math.cos(fa), dz = Math.sin(fa), sx = -dz, sz = dx, k = p.length / 3;
    const row = (t, ww) => { const off = lean * t * t * h; for (const sd of ww > 0 ? [-1, 1] : [0]) { p.push(bx + dx * off + sx * ww * sd, h * t * (1 - 0.12 * lean * t), bz + dz * off + sz * ww * sd); n.push(dx * 0.35, 0.94, dz * 0.35); u.push(sd * 0.5 + 0.5, t); bl.push(rb); } };
    if (cv) { row(0, w); row(0.55, w * 0.72); row(1, 0); idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
    else { row(0, w); row(1, 0); idx.push(k, k + 1, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aBl', new THREE.Float32BufferAttribute(bl, 1)); g.setIndex(idx);
  return g;
}

export async function init(ctx) {
  const { world, scene, renderer, col, step } = ctx;
  step('végétation');
  const T0 = performance.now(), LQ = !!globalThis.__LOWQ, tm = {}, mark = (n) => { tm[n] = Math.round(performance.now() - T0); };
  // orthophoto basse resolution cote CPU, pour accorder la couleur de l'herbe au sol
  const oi = await createImageBitmap(await (await fetch(world.base + 'ortho_overview.jpg')).blob());
  const oc = new OffscreenCanvas(oi.width, oi.height), og = oc.getContext('2d'); og.drawImage(oi, 0, 0);
  const od = og.getImageData(0, 0, oi.width, oi.height).data;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const orthoAt = (x, z, out) => {
    const i = Math.min(Math.max(((x - world.X0) / world.meta.width * oi.width) | 0, 0), oi.width - 1), j = Math.min(Math.max(((z - world.Z0) / world.meta.height * oi.height) | 0, 0), oi.height - 1), o = (j * oi.width + i) * 4;
    const r = lin(od[o]), g = lin(od[o + 1]), b = lin(od[o + 2]);
    return out.setRGB(r, g, b);
  };
  world.orthoAt = orthoAt;

  // ================= ESPECES =================
  // feuillus importes ; les coniferes (cryptomerias) et toute la flore des Hauts sont generes dans flora.js
  const defs = [
    { name: 'island_tree_01', min: 4, max: 9, w: 0.2 },
    { name: 'island_tree_02', min: 3, max: 6.5, w: 0.2 },
    { name: 'island_tree_03', min: 2.5, max: 5, w: 0.15 },
    { name: 'tree_small_02', min: 4, max: 8, w: 0.15 },
    { name: 'searsia_lucida', min: 2.5, max: 7, w: 0.2 },
  ];
  // chaque fichier contient plusieurs variantes : chacune devient une espece, jamais etiree a plus de 1,45 fois sa taille (sinon feuilles geantes)
  const loaded = (await Promise.all(defs.map((d) => loadModel(d.name, true).then((vs) => vs.map((m, i) => ({ ...d, name: d.name + i, w: d.w / vs.length, ...m, min: Math.max(d.min, m.height * 0.7), max: Math.min(d.max, m.height * 1.45) })), () => { console.warn('modele absent', d.name); return []; })))).flat();
  const opt = (name) => loadModel(name, true).catch(() => { console.warn('modele absent', name); return []; });
  const [periwinkle, gazania, ursinia, celandine, dandelion, rocks, stones] = await Promise.all(['periwinkle_plant', 'flower_gazania', 'flower_ursinia', 'celandine_01', 'dandelion_01', 'rock_moss_set_01', 'rock_07'].map(opt));
  mark('modeles');
  // flore des Hauts generee : fanjans, tamarins des Hauts, mahots, cryptomerias, calumets, fleurs jaunes, palmistes, jardins creoles
  for (const f of await buildFlora()) loaded.push(f);
  mark('flore');
  for (const s of loaded) for (const p of s.parts) if (p.mat.alphaTest > 0 || p.mat.userData.leaf) windify(p.mat, 0.012);
  const byName = (re) => loaded.map((d, k) => (re.test(d.name) ? k : -1)).filter((k) => k >= 0);

  const T = world.trees, nT = T.length / 8, under = loaded.map((d, k) => (d.under ? k : -1)).filter((k) => k >= 0), fan = under.length ? 0 : -1;
  const bySpecies = loaded.map(() => []);
  const R = rng(974), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), nrm0 = new THREE.Vector3();

  // ================= OCCUPATION DU SOL =================
  // batiments, voies, murs, mobilier (cordes a linge, voitures), places dallees, parkings, terrains de sport, jardins
  const GS = 16, bgrid = new Map(), sgrid = new Map(), wgrid = new Map(), lgrid = new Map(), key = (x, z) => Math.floor(x / GS) + ',' + Math.floor(z / GS);
  const put = (grid, x0, z0, x1, z1, val) => { for (let i = Math.floor(Math.min(x0, x1) / GS); i <= Math.floor(Math.max(x0, x1) / GS); i++) for (let j = Math.floor(Math.min(z0, z1) / GS); j <= Math.floor(Math.max(z0, z1) / GS); j++) { const k = i + ',' + j; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(val); } };
  const built = new Set();   // mailles de 8 m a moins de ~12 m d'un batiment : le village (haies de facade)
  for (const b of world.buildings) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of b.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    put(bgrid, x0 - 3, z0 - 3, x1 + 3, z1 + 3, b);
    if (b.area >= 14 && b.type !== 'ruins') for (let i = Math.floor((x0 - 12) / 8); i <= Math.floor((x1 + 12) / 8); i++) for (let j = Math.floor((z0 - 12) / 8); j <= Math.floor((z1 + 12) / 8); j++) built.add(i + ',' + j);
  }
  const inVillage = (x, z) => built.has(Math.floor(x / 8) + ',' + Math.floor(z / 8));
  // segments a eviter : voies et chemins (largeur genereuse pour les jardins), murs et murets
  for (const w of world.ways) {
    const m = /path|steps|footway|track/.test(w.kind) ? 1.5 : /pedestrian|service/.test(w.kind) ? 2.6 : 4.2, hw = (w.w || 3) / 2 + 0.25 + (w.sw ? 1.6 : 0);
    for (let i = 0; i < w.p.length - 1; i++) {
      put(sgrid, w.p[i][0] - m, w.p[i][1] - m, w.p[i + 1][0] + m, w.p[i + 1][1] + m, [w.p[i][0], w.p[i][1], w.p[i + 1][0], w.p[i + 1][1], m]);
      put(wgrid, w.p[i][0] - hw - 4, w.p[i][1] - hw - 4, w.p[i + 1][0] + hw + 4, w.p[i + 1][1] + hw + 4, [w.p[i][0], w.p[i][1], w.p[i + 1][0], w.p[i + 1][1], hw]);
    }
  }
  for (const w of world.walls || []) for (let i = 0; i < w.p.length - 1; i++) {
    const s = [w.p[i][0], w.p[i][1], w.p[i + 1][0], w.p[i + 1][1], 0.7];
    put(sgrid, s[0] - 1, s[1] - 1, s[2] + 1, s[3] + 1, s); put(lgrid, s[0] - 3, s[1] - 3, s[2] + 3, s[3] + 3, s);
  }
  const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0), 1); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  // m <= 3 (marge de la grille)
  const nearBuilding = (x, z, m) => { for (const b of bgrid.get(key(x, z)) || []) { if (inPoly(b.p, x, z)) return true; for (let i = 0; i < b.p.length; i++) { const A = b.p[i], B = b.p[(i + 1) % b.p.length]; if (segD(x, z, A[0], A[1], B[0], B[1]) < m) return true; } } return false; };
  const nearIn = (grid, x, z, r) => { for (const s of grid.get(key(x, z)) || []) if (segD(x, z, s[0], s[1], s[2], s[3]) < s[4] + r) return true; return false; };
  const nearSeg = (x, z, r) => nearIn(sgrid, x, z, r);          // voies (bande large) et murs
  const nearRoad = (x, z, r) => nearIn(wgrid, x, z, r);         // bord reel de la chaussee ou du chemin (r <= 4)
  const nearWall = (x, z, r) => nearIn(lgrid, x, z, r);
  // sentiers et escaliers mailles par le terrain : ni herbe ni plante dessus
  const pgrid = new Map();
  for (const w of world.ways) if (isPavedPath(w)) { const hw = (w.w || 1.5) / 2 + 0.3; for (let i = 0; i < w.p.length - 1; i++) put(pgrid, w.p[i][0] - hw - 1, w.p[i][1] - hw - 1, w.p[i + 1][0] + hw + 1, w.p[i + 1][1] + hw + 1, [w.p[i][0], w.p[i][1], w.p[i + 1][0], w.p[i + 1][1], hw]); }
  const onPath = (x, z) => nearIn(pgrid, x, z, 0);
  const fronts = new Map(); for (const B of ctx.buildings || []) if (B.front) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const kk = (Math.floor(B.front[0] / GS) + i) + ',' + (Math.floor(B.front[2] / GS) + j); let a = fronts.get(kk); if (!a) fronts.set(kk, a = []); a.push(B.front[0], B.front[2]); } }
  const nearFront = (x, z, r) => { const a = fronts.get(key(x, z)); if (a) for (let i = 0; i < a.length; i += 2) if (Math.hypot(a[i] - x, a[i + 1] - z) < r) return true; return false; };
  const occ = new Map(), taken = (x, z, r) => { const i0 = Math.floor(x / 4), j0 = Math.floor(z / 4); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const a = occ.get(i + ',' + j); if (a) for (let k = 0; k < a.length; k += 3) if (Math.hypot(a[k] - x, a[k + 1] - z) < a[k + 2] + r) return true; } return false; };
  const take = (x, z, r) => { const k = Math.floor(x / 4) + ',' + Math.floor(z / 4); let a = occ.get(k); if (!a) occ.set(k, a = []); a.push(x, z, r); };
  // la cour des souvenirs reste degagee : ni arbre, ni massif, ni herbe haute sur les objets (on doit les voir et tourner autour)
  try { const sv = emplacements(world), c = sv._case;
    if (c) for (let u = -6.5; u <= 6; u += 2.2) for (let o = 0.6; o <= 7.4; o += 2.2) take(c.o[0] + c.t[0] * u + c.n[0] * o, c.o[1] + c.t[1] * u + c.n[1] * o, 2.4);
    for (const k in sv) if (k[0] !== '_' && sv[k] && Number.isFinite(sv[k].x)) take(sv[k].x, sv[k].z, 2.2);
  } catch (e) { console.warn('[vegetation] cour des souvenirs', e); }
  // mobilier pose par ailleurs : rien a moins de 2,5 m d'une corde a linge ni de 3 m d'une voiture
  { const life = ctx.props?.life || {}; for (const p of life.linge || []) take(p[0], p[1], 2.5); for (const p of life.cars || []) take(p[0], p[1], 3.0); }
  const propAt = ctx.props?.occupied || null;   // registre du mobilier, s'il est expose un jour
  const hard = (x, z) => { const s = world.surfaceAt(x, z); return s.asphalt + s.concrete; };
  // surfaces nommees (OSM)
  const area = (kinds, test = () => true) => {
    const L = (world.areas || []).filter((a) => kinds.includes(a.kind) && a.p.length > 2).map((a) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ar = 0; a.p.forEach((p, i) => { const n = a.p[(i + 1) % a.p.length]; ar += p[0] * n[1] - n[0] * p[1]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }); return { p: a.p, x0, x1, z0, z1, ar: Math.abs(ar) / 2 }; }).filter(test);
    const f = (x, z) => { for (const a of L) if (x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1 && inPoly(a.p, x, z)) return true; return false; };
    f.list = L; return f;
  };
  const inParking = area(['parking']), inStadium = area(['pitch'], (a) => a.ar >= 2500), inCourt = area(['pitch'], (a) => a.ar < 2500), inGarden = area(['garden']);
  // lieux amenages par ailleurs (place de la fontaine, monuments, kiosques, parkings) : on n'y plante rien
  const keep = [], pavedSq = [], pavedC = [];
  for (const p of world.pois || []) {
    const x = p.x ?? p.p?.[0], z = p.z ?? p.p?.[1]; if (x === undefined) continue;
    if (/fountain|memorial|monument|artwork|information|picnic|shelter|parking|worship|viewpoint|attraction|bench/.test(p.kind || '')) keep.push(x, z, inGarden(x, z) ? 4 : 13);
    if (p.kind === 'amenity:fountain' && p.name === 'Heva') pavedSq.push(x, z, 8.7);            // place dallee (carre aligne sur les axes)
    else if (/fountain/.test(p.kind || '')) pavedC.push(x, z, inGarden(x, z) ? 7 : 2.6);   // bassin du jardin Folio : parvis pave autour
    else if (/memorial/.test(p.kind || '')) pavedC.push(x, z, 5);
    else if (/picnic|shelter|bench/.test(p.kind || '')) pavedC.push(x, z, 1.8);
  }
  // anciens thermes : bassin ovale (8 x 5 m) et trois cuves rondes poses par le mobilier
  const pavedE = [];
  for (const p of world.pois || []) if (p.kind === 'historic:ruins') { pavedE.push(p.x - 2, p.z + 2, 5.2, 3.7); for (const [dx, dz, r] of [[6.2, -1.6, 0.95], [8.3, 0.9, 0.85], [6.4, 2.6, 0.9]]) pavedC.push(p.x + dx, p.z + dz, r + 0.9); }
  for (const f of ctx.floraSpots || []) if (f.kind !== 'hedge') keep.push(f.x, f.z, 9);
  const reserved = (x, z, m = 0) => { for (let i = 0; i < keep.length; i += 3) if (Math.hypot(keep[i] - x, keep[i + 1] - z) < keep[i + 2] + m) return true; return false; };
  // sol revetu hors masque de surface : ni herbe ni plante
  const paved = (x, z) => {
    for (let i = 0; i < pavedSq.length; i += 3) if (Math.max(Math.abs(x - pavedSq[i]), Math.abs(z - pavedSq[i + 1])) < pavedSq[i + 2]) return true;
    for (let i = 0; i < pavedC.length; i += 3) if (Math.hypot(x - pavedC[i], z - pavedC[i + 1]) < pavedC[i + 2]) return true;
    for (let i = 0; i < pavedE.length; i += 4) if (((x - pavedE[i]) / pavedE[i + 2]) ** 2 + ((z - pavedE[i + 1]) / pavedE[i + 3]) ** 2 < 1) return true;
    return inParking(x, z) || inCourt(x, z);
  };

  // ================= ARBRES RELEVES (trees.bin : position, hauteur et envergure reelles) =================
  const push = (k, x, z, sy, sxz, rot, br, warm, y = -0.1) => bySpecies[k].push({ x, y: world.heightAt(x, z) + y, z, sy, sxz, rot, r: br * (0.86 + warm * 0.26), g: br, b: br * (0.98 - warm * 0.24) });
  const trunks = [];
  for (let i = 0; i < nT; i++) {
    const x = T[i * 8], z = T[i * 8 + 1], h = T[i * 8 + 2], rad = T[i * 8 + 3], rnd = T[i * 8 + 7];
    if (!world.inPlay(x, z, 2)) continue;
    const s = world.surfaceAt(x, z); if (s.asphalt + s.concrete > 0.15) continue;
    { let onRoad = false;   // pas de tronc sur ou au bord de la chaussee (cime detectee au-dessus de la voie)
      for (let k = 0; k < 6 && !onRoad; k++) { const a = k * 1.047, q = world.surfaceAt(x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6); onRoad = q.asphalt + q.concrete > 0.3; }
      if (onRoad) continue; }
    if (nearBuilding(x, z, 0.5) || nearRoad(x, z, 0.3) || paved(x, z) || taken(x, z, h < 9 ? 0 : -1.2)) continue;   // ni dans une case, ni sur un chemin, ni a travers le mobilier
    let tot = 0; const ok = [];
    const bourg = inVillage(x, z);   // le tamarin des Hauts (tronc couche) reste en foret
    loaded.forEach((d, k) => { if (h >= d.min && h <= d.max && !(bourg && d.wild)) { ok.push(k); tot += d.w; } });
    if (!ok.length) continue;
    let pick = rnd * tot, k = ok[0]; for (const o of ok) { pick -= loaded[o].w; if (pick <= 0) { k = o; break; } }
    const d = loaded[k], sy = h / d.height, sxz = Math.min(Math.max(rad / d.radius, sy * 0.6), sy * (d.slim ? 1.05 : 1.4));   // slim : fut droit, on n'elargit pas le tronc avec le houppier
    push(k, x, z, sy, sxz, R() * 6.283, 0.72 + R() * 0.42, R(), -0.15);   // teintes variees d'un arbre a l'autre : du vert sombre bleute au vert jaune
    trunks.push(x, z);
    for (let u = 0; u < 4; u++) if (h > 7 && fan >= 0 && R() < [0.85, 0.65, 0.45, 0.3][u]) {
      const a = R() * 6.283, dd = 1.8 + R() * 4.5, fx = x + Math.cos(a) * dd, fz = z + Math.sin(a) * dd, fs = world.surfaceAt(fx, fz);
      if (world.inPlay(fx, fz, 2) && fs.asphalt + fs.concrete < 0.2 && world.vegAt(fx, fz).green > 0.5 && !taken(fx, fz, 0.3) && !nearBuilding(fx, fz, 1) && !nearRoad(fx, fz, 0.8) && !paved(fx, fz)) {
        const uk = under[(R() * under.length) | 0], ud = loaded[uk]; if (ud.ground && world.vegAt(fx, fz).canopy < 0.5) continue; const fh = Math.min(ud.min + R() * (ud.max - ud.min) * 0.7, h * 0.7), fsy = fh / ud.height;
        push(uk, fx, fz, fsy, fsy * (0.9 + R() * 0.3), R() * 6.283, 0.78 + R() * 0.3, R() * 0.6);
      }
    }
    const tr = Math.min(0.12 + h * 0.012, 0.4), y0 = world.heightAt(x, z);
    col.addSegment(x - tr, z, x + tr, z, y0 - 1, y0 + h * 0.45); col.addSegment(x, z - tr, x, z + tr, y0 - 1, y0 + h * 0.45);
  }
  for (let i = 0; i < trunks.length; i += 2) take(trunks[i], trunks[i + 1], 0.7);

  mark('arbres');
  // ================= SOUS-BOIS ET LISIERES =================
  // sous la canopee relevee (veg.png) : fanjans, jeunes feuillus, mahots, fleurs jaunes, calumets ; plus serre en lisiere
  const P = { fanjan: byName(/^fanjan/), jeune: byName(/^feuillu0/), mahot: byName(/^mahot0/), fj: byName(/^fleursjaunes/), calumet: byName(/^calumet/), fougere: byName(/^fougere/) };
  const stats = { sousBois: 0, ravines: 0, jardins: 0, haies: 0, folio: 0, murs: 0 };
  {
    const FS = LQ ? 8 : 4.6, Ru = rng(3301), canopy = (x, z) => world.vegAt(x, z).canopy > 0.5;
    const one = (x, z, edge, r1, r2) => {
      const [pool, h0, h1] = edge ? (r1 < 0.34 ? [P.fj, 1.5, 3.2] : r1 < 0.62 ? [P.fanjan, 2.2, 4.2] : r1 < 0.8 ? [P.calumet, 3, 6] : r1 < 0.92 ? [P.jeune, 3, 6] : [P.mahot, 3, 5.5])
        : (r1 < 0.36 ? [P.fanjan, 2.4, 5.2] : r1 < 0.58 ? [P.jeune, 3, 7] : r1 < 0.7 ? [P.mahot, 3, 6] : r1 < 0.92 ? [P.fj, 1.4, 3] : [P.calumet, 3, 6.5]);
      if (!pool.length) return;
      const k = pool[(Ru() * pool.length) | 0], d = loaded[k], sy = (h0 + r2 * (h1 - h0)) / d.height;
      push(k, x, z, sy, sy * (0.9 + Ru() * 0.3), Ru() * 6.283, (edge ? 0.8 : 0.7) + Ru() * 0.3, Ru() * 0.7); stats.sousBois++;
    };
    for (let gx = world.X0 + 4; gx < -world.X0 - 4; gx += FS) for (let gz = world.Z0 + 4; gz < -world.Z0 - 4; gz += FS) {
      const x = gx + Ru() * FS, z = gz + Ru() * FS, r1 = Ru(), r2 = Ru(), r3 = Ru();
      const vg = world.vegAt(x, z); if (vg.canopy < 0.5 || vg.green < 0.4) continue;
      if (hard(x, z) > 0.1 || nearRoad(x, z, 1.0) || nearBuilding(x, z, 1.6) || paved(x, z) || taken(x, z, 0.4) || world.cemeteryContains?.(x, z)) continue;
      if (world.normalAt(x, z, nrm0).y < 0.5) continue;
      const edge = !canopy(x + 5, z) || !canopy(x - 5, z) || !canopy(x, z + 5) || !canopy(x, z - 5);
      if (!edge && r3 < 0.25) continue;
      one(x, z, edge, r1, r2);
      if (edge && !LQ) { const a = Ru() * 6.283, x2 = x + Math.cos(a) * 1.9, z2 = z + Math.sin(a) * 1.9; if (hard(x2, z2) < 0.1 && !nearRoad(x2, z2, 1.0) && !nearBuilding(x2, z2, 1.6) && !taken(x2, z2, 0.4) && !paved(x2, z2)) one(x2, z2, true, Ru(), Ru()); }
    }
    // bords de ravine : calumets, fanjans et fleurs jaunes le long des cours d'eau
    for (const w of world.water || []) {
      if (!w.p || w.p.length < 2) continue;
      for (let i = 0; i < w.p.length - 1; i++) {
        const A = w.p[i], B = w.p[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.01) continue;
        if (Math.abs(A[0]) > 760 && Math.abs(B[0]) > 760 || Math.abs(A[1]) > 660 && Math.abs(B[1]) > 660) continue;
        const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
        for (let d = Ru() * 3; d < L; d += (LQ ? 5 : 3) + Ru() * 2.5) for (const sd of [-1, 1]) {
          const off = 2.2 + Ru() * 4.5, x = A[0] + tx * d - tz * sd * off, z = A[1] + tz * d + tx * sd * off, r1 = Ru(), r2 = Ru();
          if (!world.inPlay(x, z, 3) || hard(x, z) > 0.1 || nearRoad(x, z, 1.2) || nearBuilding(x, z, 1.6) || paved(x, z) || taken(x, z, 0.6) || world.cemeteryContains?.(x, z)) continue;
          if (world.normalAt(x, z, nrm0).y < 0.45) continue;
          const [pool, h0, h1] = r1 < 0.42 ? [P.calumet, 3.5, 6.5] : r1 < 0.8 ? [P.fanjan, 2.2, 4.5] : [P.fj, 1.4, 2.8]; if (!pool.length) continue;
          const k = pool[(Ru() * pool.length) | 0], dd = loaded[k], sy = (h0 + r2 * (h1 - h0)) / dd.height;
          push(k, x, z, sy, sy * (0.9 + Ru() * 0.3), Ru() * 6.283, 0.8 + Ru() * 0.3, Ru() * 0.6); take(x, z, 0.8); stats.ravines++;
        }
      }
    }
  }

  mark('sousBois');
  // haies vives le long des murs (trace fourni par le mobilier) : une meme essence par troncon
  const hedgeSp = loaded.map((d, k) => (d.hedge ? k : -1)).filter((k) => k >= 0);
  const hsh = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  for (const hs of ctx.floraSpots || []) {
    const pool = hs.kind === 'hedge' ? hedgeSp : loaded.map((d, k) => (d.name.startsWith(hs.kind) ? k : -1)).filter((k) => k >= 0); if (!pool.length) continue;
    if (hs.kind === 'hedge' && taken(hs.x, hs.z, 0)) continue;   // pas de haie a travers une corde a linge ou une voiture
    const k = pool[((hs.kind === 'hedge' ? hsh(Math.floor(hs.x / 14), Math.floor(hs.z / 14), 3) : R()) * pool.length) | 0], d = loaded[k], sy = hs.h / d.height, b2 = 0.8 + R() * 0.28;
    if (hs.kind !== 'hedge') { const tr = hs.kind === 'dore' ? 0.3 : 0.14, y0 = world.heightAt(hs.x, hs.z), ht = hs.kind === 'dore' ? hs.h * 0.7 : hs.h * 0.8; col.addSegment(hs.x - tr, hs.z, hs.x + tr, hs.z, y0 - 1, y0 + ht); col.addSegment(hs.x, hs.z - tr, hs.x, hs.z + tr, y0 - 1, y0 + ht); }
    bySpecies[k].push({ x: hs.x, y: world.heightAt(hs.x, hs.z) - 0.08, z: hs.z, sy, sxz: hs.kind === 'hedge' ? Math.max(sy, (hs.w || 1) / d.radius / 2) : sy * (0.9 + R() * 0.25), rot: R() * 6.283, r: b2 * 0.96, g: b2, b: b2 * 0.94 });
    take(hs.x, hs.z, 0.5);
  }
  // lisiere du cimetiere paysager : fanjans, calumets et fleurs jaunes tout autour
  { const cem = world.areas.find((a) => a.kind === 'cemetery');
    if (cem) {
      let cx = 0, cz = 0; for (const p of cem.p) { cx += p[0] / cem.p.length; cz += p[1] / cem.p.length; }
      for (let i = 0; i < cem.p.length; i++) {
        const a = cem.p[i], b = cem.p[(i + 1) % cem.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / 3.2);
        for (let j = 0; j < n; j++) {
          let x = a[0] + (b[0] - a[0]) * (j + R()) / n, z = a[1] + (b[1] - a[1]) * (j + R()) / n; const dl = Math.hypot(x - cx, z - cz) || 1, off = 1.6 + R() * 2.5;
          x += (x - cx) / dl * off; z += (z - cz) / dl * off;
          const sf = world.surfaceAt(x, z); if (!world.inPlay(x, z, 2) || sf.asphalt + sf.concrete + sf.dirt > 0.2) continue;
          if (world.ways.some((w) => w.p.some((q) => Math.hypot(q[0] - x, q[1] - z) < 3.5))) continue;
          if (taken(x, z, 0.5)) continue;
          const k = under[(R() * under.length) | 0], d = loaded[k], hh = d.min + R() * (d.max - d.min) * 0.6, sy = hh / d.height;
          push(k, x, z, sy, sy * (0.9 + R() * 0.3), R() * 6.283, 0.8 + R() * 0.3, R() * 0.5); take(x, z, 0.6);
        }
      }
    } }

  // ================= JARDINS CREOLES =================
  // au pied des cases : hortensias, azalees, arums, geraniums en pot ; dans la cour : bananiers, fanjans, fruitiers,
  // treille a chouchou, calumets ; haies taillees en facade de parcelle. Jamais sur la chaussee ou un chemin, jamais devant
  // une porte (milieu des facades et perron), jamais dans un batiment ni a travers le mobilier.
  {
    const G = {}; loaded.forEach((d, k) => { if (d.garden) (G[d.garden] || (G[d.garden] = [])).push(k); });
    G.calumet = P.calumet;
    // r = encombrement au sol ; wallM = distance mini aux murs
    const free = (x, z, r, wallM, pot) => {
      if (!world.inPlay(x, z, 3) || world.cemeteryContains?.(x, z)) return false;
      const s = world.surfaceAt(x, z); if (s.asphalt > 0.1 || (!pot && s.concrete > 0.12)) return false;
      for (let k = 0; k < 6; k++) { const a = k * 1.047, w = world.surfaceAt(x + Math.cos(a) * (r + 0.5), z + Math.sin(a) * (r + 0.5)); if (w.asphalt > 0.12 || (!pot && w.concrete > 0.3)) return false; }
      if (world.normalAt(x, z, nrm0).y < 0.8) return false;
      if (nearRoad(x, z, Math.min(r + 0.25, 4)) || onPath(x, z)) return false;   // bord reel de la chaussee, trottoir compris : rien ne deborde
      return !nearBuilding(x, z, wallM) && !nearSeg(x, z, r) && !nearFront(x, z, 2.6 + r) && !taken(x, z, r) && !paved(x, z) && !(propAt && propAt(x, z, r));
    };
    const TRUNK = { fruitier: 1, fanjan: 1, bananier: 1, palmiste: 1 };
    const plant = (kind, x, z, h, rot, R, tint = 1, wide = 0) => {
      const pool = G[kind]; if (!pool || !pool.length) return false; const k = pool[(R() * pool.length) | 0], d = loaded[k], sy = h / d.height, b = (0.82 + R() * 0.28) * tint;
      if (TRUNK[kind]) { const y0 = world.heightAt(x, z), tr = 0.1; col.addSegment(x - tr, z, x + tr, z, y0 - 1, y0 + h * 0.4); col.addSegment(x, z - tr, x, z + tr, y0 - 1, y0 + h * 0.4); }
      bySpecies[k].push({ x, y: world.heightAt(x, z) - 0.04, z, sy, sxz: wide || sy * (0.92 + R() * 0.2), rot: rot ?? R() * 6.283, r: b * 0.97, g: b, b: b * 0.94 });
      return true;
    };
    const SIZE = { fruitier: [3, 5.5, 1.6], arbuste: [1.1, 2.1, 0.7], fougere: [0.5, 0.9, 0.45], songe: [0.8, 1.25, 0.6], hortensia: [0.8, 1.3, 0.6], azalee: [0.7, 1.15, 0.45], arum: [0.6, 0.9, 0.35], geranium: [0.5, 0.72, 0.2],
      bananier: [2.6, 4.2, 1.0], fanjan: [2.2, 3.8, 0.9], palmiste: [6, 9, 0.6], chouchou: [2.2, 2.5, 2.1], haie: [0.95, 1.45, 0.6], calumet: [3.2, 5.5, 1.1] };
    const pickKind = (r, table) => { for (let i = 0; i < table.length; i += 2) if (r < table[i]) return table[i + 1]; return table[table.length - 1]; };

    // ---- jardin de la Maison Folio (et jardins nommes) : une jungle ordonnee, tres dense, allees degagees ----
    const FOLIO = [0.2, 'fougere', 0.29, 'songe', 0.37, 'arum', 0.5, 'hortensia', 0.59, 'azalee', 0.66, 'arum', 0.76, 'fanjan', 0.83, 'bananier', 0.9, 'arbuste', 0.925, 'calumet', 0.94, 'palmiste', 0.97, 'fruitier', 1, 'haie'];
    for (const a of inGarden.list) {
      const Rg = rng(7711), st = LQ ? 2.3 : 1.45;
      for (let gx = a.x0; gx < a.x1; gx += st) for (let gz = a.z0; gz < a.z1; gz += st) {
        const x = gx + Rg() * st, z = gz + Rg() * st, r1 = Rg(), r2 = Rg();
        if (!inPoly(a.p, x, z)) continue;
        const kind = pickKind(r1, FOLIO), [h0, h1, r] = SIZE[kind], big = r > 0.8;
        if (hard(x, z) > 0.08 || reserved(x, z) || nearRoad(x, z, big ? 1.6 : 0.9) || !free(x, z, r * 0.55, big ? r + 0.5 : r * 0.8 + 0.25)) continue;
        if (plant(kind, x, z, h0 + r2 * (h1 - h0), null, Rg)) { take(x, z, r * 0.55); stats.folio++; }
      }
    }

    // ---- haies de facade : en limite de parcelle, le long des rues du village, avec des ouvertures ----
    if (G.haie) {
      const Rh = rng(8121);
      world.ways.forEach((w, wi) => {
        if (/path|steps|footway|track|pedestrian/.test(w.kind) || w.bridge) return;
        const hw = (w.w || 3) / 2 + 0.25 + (w.sw ? 1.6 : 0), off = hw + 1.15, stp = 0.92;
        for (const sd of [-1, 1]) {
          let s = Rh() * 6, run = -1, on = false, kind = 'haie', variant = 0, hh = 1.2;
          for (let i = 0; i < w.p.length - 1; i++) {
            const A = w.p[i], B = w.p[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.01) continue;
            const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L, nx = -tz * sd, nz = tx * sd;
            for (let d = (stp - (s % stp)) % stp; d < L; d += stp) {
              const sAbs = s + d, ri = Math.floor(sAbs / 13);
              if (ri !== run) { run = ri; const hv = hsh(wi * 2 + (sd > 0 ? 1 : 0), ri, 11), hk = hsh(wi, ri, 17 + sd); on = hv < 0.62; kind = hk < 0.62 ? 'haie' : hk < 0.78 ? 'arbuste' : hk < 0.92 ? 'hortensia' : 'calumet'; variant = (hsh(wi, ri, 5) * 3) | 0; hh = 1.0 + hsh(wi, ri, 7) * 0.5; }
              if (!on || sAbs - ri * 13 < 2.6) continue;                                // ouverture (portail, entree de cour)
              if (kind === 'calumet' && Math.round(sAbs / stp) % 3) continue;
              if (kind !== 'haie' && kind !== 'calumet' && Math.round(sAbs / stp) % 2 && kind !== 'hortensia') continue;
              const x = A[0] + tx * d + nx * off, z = A[1] + tz * d + nz * off;
              if (!world.inPlay(x, z, 3) || !inVillage(x, z) || reserved(x, z, -4) || paved(x, z) || world.cemeteryContains?.(x, z)) continue;
              if (hard(x, z) > 0.12 || hard(x + nx * 0.6, z + nz * 0.6) > 0.25 || world.surfaceAt(x - nx * 0.5, z - nz * 0.5).asphalt > 0.4) continue;
              if (nearRoad(x, z, kind === 'haie' ? 0.7 : 1.0) || nearWall(x, z, 0.6) || nearBuilding(x, z, 0.7) || nearFront(x, z, 3.2) || taken(x, z, 0.3) || (propAt && propAt(x, z, 0.5))) continue;
              if (world.normalAt(x, z, nrm0).y < 0.82) continue;
              if (kind === 'haie') {
                const k = G.haie[variant % G.haie.length], dd = loaded[k], sy = hh / dd.height, b = 0.84 + Rh() * 0.2;
                bySpecies[k].push({ x, y: world.heightAt(x, z) - 0.05, z, sy, sxz: 0.95 + Rh() * 0.15, rot: Math.atan2(-tz, tx) + (Rh() - 0.5) * 0.12, r: b * 0.97, g: b, b: b * 0.94 });
              } else { const [h0, h1] = SIZE[kind]; plant(kind, x, z, h0 + Rh() * (h1 - h0), null, Rh); }
              take(x, z, 0.45); stats.haies++;
            }
            s += L;
          }
        }
      });
    }

    // ---- pied des murs et murets : fougeres, arums, songes, quelques hortensias et fanjans ----
    {
      const Rw = rng(6421), FOOT = [0.42, 'fougere', 0.62, 'arum', 0.78, 'songe', 0.86, 'hortensia', 0.93, 'azalee', 1, 'fanjan'];
      for (const w of world.walls || []) for (let i = 0; i < w.p.length - 1; i++) {
        const A = w.p[i], B = w.p[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 1) continue;
        const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
        for (const sd of [-1, 1]) for (let d = Rw() * 1.5; d < L; d += (LQ ? 1.8 : 0.9) + Rw() * 1.6) {
          const kind = pickKind(Rw(), FOOT), [h0, h1, r] = SIZE[kind], off = 0.45 + r * 0.6 + Rw() * 0.3, x = A[0] + tx * d - tz * sd * off, z = A[1] + tz * d + tx * sd * off, r2 = Rw();
          if (!world.inPlay(x, z, 3) || hard(x, z) > 0.1 || nearRoad(x, z, Math.min(r + 0.3, 4)) || onPath(x, z) || nearBuilding(x, z, r * 0.6 + 0.2) || nearFront(x, z, 2.4) || taken(x, z, r * 0.6) || paved(x, z) || reserved(x, z, -4) || world.cemeteryContains?.(x, z)) continue;
          if (plant(kind, x, z, kind === 'fanjan' ? 1.8 + r2 * 1.2 : h0 + r2 * (h1 - h0), null, Rw)) { take(x, z, r * 0.6); stats.murs++; }
        }
      }
    }

    // ---- autour de chaque case ----
    const YARD = [0.13, 'fruitier', 0.25, 'bananier', 0.37, 'fanjan', 0.51, 'hortensia', 0.63, 'arbuste', 0.71, 'songe', 0.78, 'azalee', 0.88, 'fougere', 0.91, 'calumet', 0.93, 'palmiste', 0.97, 'haie', 1, 'arum'];
    const ROW2 = [0.22, 'fanjan', 0.4, 'bananier', 0.62, 'arbuste', 0.8, 'hortensia', 0.92, 'songe', 1, 'fruitier'];
    for (const b of world.buildings) {
      if (b.type === 'roof' || b.type === 'ruins' || b.type === 'container' || b.area < 14) continue;
      const Pb = b.p, N = Pb.length, Rb = rng(b.id % 2147483647);
      let ar = 0; for (let i = 0; i < N; i++) { const A = Pb[i], B = Pb[(i + 1) % N]; ar += A[0] * B[1] - B[0] * A[1]; }
      const sg = ar > 0 ? 1 : -1, lush = 0.72 + Rb() * 0.28;
      const border = [['hortensia', 'fougere', 'azalee', 'arum', 'arbuste', 'arum'], ['hortensia', 'arum', 'fougere', 'geranium', 'songe', 'azalee'], ['azalee', 'fougere', 'geranium', 'geranium', 'arbuste', 'fougere'], ['hortensia', 'hortensia', 'fougere', 'arum', 'songe', 'azalee']][(Rb() * 4) | 0];
      for (let i = 0; i < N; i++) {
        const A = Pb[i], B = Pb[(i + 1) % N], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 1.8) continue;
        const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L, nx = tz * sg, nz = -tx * sg;
        // plates-bandes au pied du mur (hors milieu de facade : c'est la que s'ouvrent les portes)
        for (let s2 = 0.45 + Rb() * 0.5; s2 < L - 0.4; s2 += 0.55 + Rb() * 0.75) {
          const kind = border[(Rb() * 6) | 0], [h0, h1, r] = SIZE[kind], off = kind === 'geranium' ? 0.32 + Rb() * 0.1 : r + 0.25 + Rb() * 0.35, r1 = Rb(), r2 = Rb();
          if (Math.abs(s2 - L / 2) < 1.5 || r1 > lush) continue;
          const x = A[0] + tx * s2 + nx * off, z = A[1] + tz * s2 + nz * off;
          if (reserved(x, z, -3) || !free(x, z, r * 0.7, kind === 'geranium' ? 0.2 : r * 0.75, kind === 'geranium')) continue;
          if (plant(kind, x, z, h0 + r2 * (h1 - h0), null, Rb)) { take(x, z, r * 0.7); stats.jardins++; }
        }
        // second rang, plus haut : fanjans, bananiers, arbustes
        if (!LQ) for (let s2 = 0.8 + Rb() * 1.5; s2 < L - 0.6; s2 += 1.7 + Rb() * 2.2) {
          const kind = pickKind(Rb(), ROW2), [h0, h1, r] = SIZE[kind], off = 1.7 + r * 0.6 + Rb() * 0.9, r1 = Rb(), r2 = Rb();
          if (Math.abs(s2 - L / 2) < 2.2 || r1 > lush) continue;
          const x = A[0] + tx * s2 + nx * off, z = A[1] + tz * s2 + nz * off;
          if (hard(x, z) > 0.1 || reserved(x, z) || !free(x, z, r * 0.8, r + 0.5)) continue;
          if (plant(kind, x, z, h0 + r2 * (h1 - h0), null, Rb)) { take(x, z, r * 0.8); stats.jardins++; }
        }
      }
      // la cour : bananiers en bouquet, fanjans, fruitiers, treille a chouchou, massifs d'hortensias, palmiste
      for (let qn = 0, nq = LQ ? 12 : 30; qn < nq; qn++) {
        const i = (Rb() * N) | 0, A = Pb[i], B = Pb[(i + 1) % N], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L, nx = tz * sg, nz = -tx * sg;
        const s2 = Rb() * L, off = 1.8 + Rb() * 9.5, x = A[0] + tx * s2 + nx * off, z = A[1] + tz * s2 + nz * off, r1 = Rb(), r2 = Rb();
        if (r2 > lush + 0.1) continue;
        const kind = qn === 0 && r1 < 0.4 ? 'chouchou' : pickKind(r1, YARD), [h0, h1, r] = SIZE[kind];
        if (hard(x, z) > 0.1 || reserved(x, z) || !free(x, z, r, r + 0.6)) continue;
        if (!plant(kind, x, z, h0 + Rb() * (h1 - h0), kind === 'chouchou' ? Math.atan2(-tz, tx) : null, Rb)) continue;
        take(x, z, r); stats.jardins++;
        if (kind === 'chouchou') { const y0 = world.heightAt(x, z); for (const [a, cc] of [[-1.5, -1], [1.5, -1], [1.5, 1], [-1.5, 1]]) { const px = x + tx * a + nx * cc, pz = z + tz * a + nz * cc; col.addSegment(px - 0.05, pz, px + 0.05, pz, y0 - 1, y0 + 2); col.addSegment(px, pz - 0.05, px, pz + 0.05, y0 - 1, y0 + 2); } }
        if (kind === 'bananier' || kind === 'hortensia' || kind === 'songe' || kind === 'fougere' || kind === 'azalee') for (let e = 0; e < 4; e++) {   // en bouquet
          const a = Rb() * 6.283, d = r * 1.3 + Rb() * r, x2 = x + Math.cos(a) * d, z2 = z + Math.sin(a) * d;
          if (Rb() < 0.8 && hard(x2, z2) < 0.1 && free(x2, z2, r * 0.8, r + 0.4)) { plant(kind, x2, z2, h0 + Rb() * (h1 - h0), null, Rb); take(x2, z2, r * 0.8); stats.jardins++; }
        }
      }
    }
  }
  mark('jardins');
  // vitrine de mise au point (?flore) : une instance de chaque espece alignee pres du point de depart
  if (ctx.params?.has('flore')) {
    const [ox, oz] = (ctx.params.get('at') || '20,18').split(',').map(Number);
    loaded.forEach((d, k) => { const x = ox - 36 + (k % 9) * 9, z = oz + 14 + ((k / 9) | 0) * 12; bySpecies[k].push({ x, y: world.heightAt(x, z), z, sy: 1, sxz: 1, rot: 0.5, r: 1, g: 1, b: 1 }); });
    window.__flore = loaded.map((d, k) => d.name + ' h=' + d.height.toFixed(1) + ' @' + (ox - 36 + (k % 9) * 9) + ',' + (oz + 14 + ((k / 9) | 0) * 12));
  }

  // ================= INSTANCES : maillage complet pres de la camera, imposteur au-dela =================
  // rayon de detail selon la taille : petites plantes de jardin 26 m, sous-bois et arbustes 42 m, arbres 64 m.
  // Seules les plantes du champ de vision (plus une marge derriere, pour les ombres) recoivent un maillage complet ;
  // les imposteurs des petites plantes ne sont poses que jusqu'a 120 m (300 m pour le sous-bois).
  const treeGroup = new THREE.Group(); treeGroup.name = 'trees'; scene.add(treeGroup);
  // collisions : tout vegetal a tronc (sous-bois, ravines, jardins compris) arrete le chat, sauf s'il en a deja une
  { const CELLC = 8, kc = (i, j) => (i + 512) * 4096 + (j + 512), SOUPLE = /^(haie|hortensia|azalee|arum|songe|geranium|fougere|dore|fleursjaunes|calumet|chouchou)/;
    const deja = (x, z, y) => { const a = col.segs.get(kc(Math.floor(x / CELLC), Math.floor(z / CELLC))); if (a) for (const g of a) if (Math.abs((g.ax + g.bx) / 2 - x) < 0.45 && Math.abs((g.az + g.bz) / 2 - z) < 0.45 && g.top > y + 0.3 && Math.hypot(g.bx - g.ax, g.bz - g.az) < 1) return true; return false; };
    let nTr = 0;
    loaded.forEach((d, k) => { if (d.hedge || d.ground || SOUPLE.test(d.name)) return;
      for (const e of bySpecies[k]) { const h = d.height * e.sy; if (h < 2.2) continue; const y0 = world.heightAt(e.x, e.z); if (deja(e.x, e.z, y0)) continue;
        const tr = Math.min(0.1 + h * 0.012, 0.35); col.addSegment(e.x - tr, e.z, e.x + tr, e.z, y0 - 1, y0 + h * 0.4); col.addSegment(e.x, e.z - tr, e.x, e.z + tr, y0 - 1, y0 + h * 0.4); nTr++; } });
    stats.troncsAjoutes = nTr; }
  const SMALL = /^(haie|hortensia|azalee|arum|songe|geranium|fougere|dore)/, MID = /^(fanjan|fleursjaunes|calumet|bananier|chouchou)/;
  const k0 = LQ ? 0.72 : 1, TG = 32;
  const species = loaded.map((d, k) => {
    const list = bySpecies[k]; if (!list.length) return null;
    const small = SMALL.test(d.name), mid = MID.test(d.name);
    const near = (small ? 26 : mid ? 42 : 64) * k0, far = small ? 120 * k0 : mid ? 300 * k0 : 1e9, cap = Math.min(list.length, small ? 700 : 500);
    const meshes = d.parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geo, p.mat, cap);
      im.castShadow = !small || /^haie/.test(d.name); im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      im.userData.leaf = p.mat.alphaTest > 0 || !!p.mat.userData.leaf;
      treeGroup.add(im); return im;
    });
    const grid = new Map();
    list.forEach((t, i) => { const kk = Math.floor(t.x / TG) + ',' + Math.floor(t.z / TG); let a = grid.get(kk); if (!a) grid.set(kk, a = []); a.push(i); });
    return { list, meshes, cap, near, far, grid, name: d.name, d, imp: null, ext: Math.max(d.radius, 1) };
  }).filter(Boolean);
  // imposteurs : toutes les plantes, masques pres de la camera. Cuits un par image apres le chargement
  // (chaque cuisson compile des shaders : faites d'un bloc, elles figeaient la page plusieurs secondes)
  const bakeQueue = species.slice().sort((a, b) => b.list.length - a.list.length);
  let lastT = null;
  const makeImpostor = (sp) => {
    const d = sp.d, list = sp.list, near = sp.near, bake = bakeImpostor(renderer, d), dyn = sp.far < 1e8, cap = dyn ? Math.min(list.length, LQ ? 1200 : 2600) : list.length;
    let ly = 0, ln = 0; for (const p of d.parts) if (p.mat.alphaTest > 0 || p.mat.userData.leaf) { p.geo.computeBoundingBox(); ly += (p.geo.boundingBox.min.y + p.geo.boundingBox.max.y) / 2; ln++; }
    const yTop = Math.min(Math.max(ln ? ly / ln / d.height : 0.6, 0.45), 0.9) / 1.02;
    const mat = new THREE.MeshLambertMaterial({ map: bake.tex, alphaTest: 0.45, side: THREE.DoubleSide });
    const uNear = { value: near };
    mat.onBeforeCompile = (s) => {
      s.uniforms.uNear = uNear;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCamD;')
        // le panneau horizontal ne sert que vu d'en haut : replie quand la camera est sous le houppier
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            if (position.y > 0.05 && position.y < 0.95) { vec4 topW = modelMatrix * instanceMatrix * vec4(0., position.y, 0., 1.); if (cameraPosition.y < topW.y + 3.) transformed = vec3(0.); }
          #endif`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvCamD = length(mvPosition.xyz);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNear; varying float vCamD;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nif (vCamD < uNear) discard;')
        // meme eclairage sur les deux faces des croisillons (sinon un panneau sur deux, vu de dos, est noir)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    const imp = new THREE.InstancedMesh(crossGeometry(yTop), mat, cap);
    imp.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    if (dyn) imp.count = 0;
    else list.forEach((t, i) => {
      q.setFromAxisAngle(up, t.rot); v.set(t.x, t.y, t.z); sc.set(bake.w * t.sxz, bake.h * t.sy, bake.w * t.sxz);
      imp.setMatrixAt(i, m4.compose(v, q, sc)); imp.setColorAt(i, c.setRGB(t.r * 0.74, t.g * 0.74, t.b * 0.74));
    });
    imp.frustumCulled = false; imp.receiveShadow = false; imp.castShadow = false;
    treeGroup.add(imp);
    sp.imp = { mesh: imp, w: bake.w, h: bake.h, dyn, cap };
    if (dyn) lastT = null;   // a remplir au prochain rafraichissement
  };

  mark('instances');
  const cB = new THREE.Color(), camF = new THREE.Vector3();
  // (px, pz) : camera ; (fx, fz) : direction de visee a plat ; tanH : tangente du demi-champ elargi (0 = pas de tri par le champ)
  function refreshTrees(px, pz, fx, fz, tanH) {
    const ax = px - fx * 5, az = pz - fz * 5;   // sommet du cone recule : rien ne manque au bord de l'ecran
    for (const s of species) {
      let n = 0, ni = 0; const R1 = s.near + 6, r2 = R1 * R1, imp = s.imp && s.imp.dyn ? s.imp : null, RR = imp ? Math.max(s.far, R1) : R1, RR2 = RR * RR;
      const i0 = Math.floor((px - RR) / TG), i1 = Math.floor((px + RR) / TG), j0 = Math.floor((pz - RR) / TG), j1 = Math.floor((pz + RR) / TG);
      for (let gi = i0; gi <= i1; gi++) for (let gj = j0; gj <= j1; gj++) {
        const cellL = s.grid.get(gi + ',' + gj); if (!cellL) continue;
        for (const ti of cellL) {
          const t = s.list[ti], dx = t.x - px, dz = t.z - pz, d2 = dx * dx + dz * dz;
          if (d2 > RR2) continue;
          if (tanH > 0) {   // hors champ : ecarte, sauf tout pres (ombres portees dans l'image, demi-tour rapide)
            const m = s.ext * t.sxz + s.d.height * t.sy * 0.7 + 6, ex = t.x - ax, ez = t.z - az, al = ex * fx + ez * fz, la = Math.abs(ex * fz - ez * fx);
            if (d2 > (m + 8) * (m + 8) && (al < -m || la > Math.max(al, 0) * tanH + m)) continue;
          }
          const full = d2 < r2 && n < s.cap;
          if (!full && !imp) continue;
          q.setFromAxisAngle(up, t.rot); v.set(t.x, t.y, t.z);
          if (full) {
            sc.set(t.sxz, t.sy, t.sxz); m4.compose(v, q, sc); c.setRGB(t.r, t.g, t.b);
            const lum = 0.82 + 0.3 * Math.min(t.g, 1.1); cB.setRGB(lum, lum * 0.985, lum * 0.96);   // l'ecorce garde sa couleur : seule sa clarte varie
            for (const m of s.meshes) { m.setMatrixAt(n, m4); m.setColorAt(n, m.userData.leaf ? c : cB); }
            n++;
          }
          if (imp && ni < imp.cap && d2 > (s.near - 5) * (s.near - 5)) {
            sc.set(imp.w * t.sxz, imp.h * t.sy, imp.w * t.sxz); imp.mesh.setMatrixAt(ni, m4.compose(v, q, sc)); imp.mesh.setColorAt(ni, c.setRGB(t.r * 0.74, t.g * 0.74, t.b * 0.74)); ni++;
          }
        }
      }
      for (const m of s.meshes) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
      if (imp) { imp.mesh.count = ni; imp.mesh.instanceMatrix.needsUpdate = true; imp.mesh.instanceColor.needsUpdate = true; }
    }
  }

  // ================= COUVERT DU SOL =================
  const kinds = [];           // { parts, cap, meshes, n }
  const addKind = (model, cap, shadow = true, amp = 0.02) => {
    const meshes = model.parts.map((p) => {
      if (p.mat.alphaTest > 0) windify(p.mat, amp);
      const im = new THREE.InstancedMesh(p.geo, p.mat, cap);
      im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      scene.add(im); return im;
    });
    kinds.push({ meshes, cap, n: 0, model }); return kinds.length - 1;
  };
  const ids = (arr, cap, shadow, amp) => arr.map((m) => addKind(m, cap, shadow, amp));
  const mdl = (re) => loaded.filter((d) => re.test(d.name));
  const K = {
    fern: ids(mdl(/^fougere/), LQ ? 350 : 900, false, 0.03), songe: ids(mdl(/^songe/), 300, false, 0.02), arum: ids(mdl(/^arum/), 360, false, 0.02),
    shrub: ids(mdl(/^fleursjaunes/), 90, true, 0.012), periwinkle: ids(periwinkle, 120, false, 0.02),
    flower: [...ids(gazania, 160, false, 0.03), ...ids(ursinia, 160, false, 0.03), ...ids(celandine, 160, false, 0.03), ...ids(dandelion, 200, false, 0.03)],
    rock: ids(rocks, 60, true, 0), stone: ids(stones, 200, false, 0),
  };
  // herbe : touffes de brins
  const GCAP = LQ ? 9000 : 30000;
  const gMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0, transparent: true, depthWrite: true });   // « transparent » : exclu de l'occlusion ambiante
  gMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aBl; varying vec2 vT; varying float vBl;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vT = uv;
        vBl = fract(aBl + instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7);   // un alea par brin
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.3;
        float sw = sin(uTime * 2.1 + ph) * 0.06 + sin(uTime * 0.9 + ph * 0.3) * 0.08;
        transformed.x += sw * uv.y * uv.y; transformed.z += sw * 0.6 * uv.y * uv.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vT; varying float vBl;')
      // pied sombre, pointe claire et un peu jaunie, nervure centrale, teinte variable d'un brin a l'autre
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(0.62, 1.1, vT.y) * (0.82 + 0.36 * vBl) * (0.86 + 0.14 * smoothstep(0.0, 0.3, abs(vT.x - 0.5)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.12, 0.6), smoothstep(0.55, 1.0, vT.y) * (0.25 + 0.5 * vBl));`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * vec3(0., 1., 0.) + normal * 0.25 * (gl_FrontFacing ? 1. : -1.));')
      // normale forcee vers le ciel : sans cela le reflet du ciel en vue rasante voile l'herbe de gris
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular = vec3(0.); reflectedLight.directSpecular *= 0.2;');
  };
  // deux nappes : touffes fournies autour du chat, touffes legeres et elargies jusqu'a GR
  const GNCAP = LQ ? 3000 : 11000, NG = LQ ? 6 : 11;
  const mkGrass = (geo, cap) => { const m = new THREE.InstancedMesh(geo, gMat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.count = 0; scene.add(m); return m; };
  // pres du chat : 34 brins fins + 5 longs par touffe (49 triangles) ; au-dela : 11 brins un peu plus larges (11 triangles)
  const grassN = mkGrass(grassGeometry(LQ ? 16 : 34, LQ ? 2 : 5, 1.25, 7, 0.21), GNCAP), grass = mkGrass(grassGeometry(LQ ? 7 : 11, 0, 2.0, 9, 0.24), GCAP);

  const CELL = 6, cells = new Map(), GR = LQ ? 15 : 32, PR = LQ ? 30 : 44;
  const tmpC = new THREE.Color(), nrm = new THREE.Vector3();
  // bruit de valeur lisse : plages d'herbe haute, plages plus seches
  const vn = (x, z, s, k) => { const i = Math.floor(x / s), j = Math.floor(z / s), fx = x / s - i, fz = z / s - j, u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz); return (hsh(i, j, k) * (1 - u) + hsh(i + 1, j, k) * u) * (1 - w) + (hsh(i, j + 1, k) * (1 - u) + hsh(i + 1, j + 1, k) * u) * w; };
  function makeCell(ci, cj) {
    const g = [], pl = [];
    const x0 = ci * CELL, z0 = cj * CELL, Rr = rng((ci * 73856093) ^ (cj * 19349663));
    // herbe : semis serre, hauteur continue (pelouse rase -> plages d'herbe haute), herbes folles eparses sur les accotements
    const sp = LQ ? 0.3 : 0.2, n = Math.round(CELL / sp);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const x = x0 + (a + Rr()) * sp, z = z0 + (b + Rr()) * sp, rank = Rr(), r2 = Rr(), r3 = Rr(), r4 = Rr(), rot = Rr() * 6.283;
      if (!world.inPlay(x, z, 1) || world.cemeteryContains?.(x, z)) continue;
      const s = world.surfaceAt(x, z), stadium = inStadium(x, z);     // le masque range la pelouse du stade dans le beton
      if (s.asphalt + (stadium ? 0 : s.concrete) + s.dirt > 0.22) continue;
      if (nearBuilding(x, z, 0.3) || paved(x, z) || onPath(x, z)) continue;          // ni dans les cases (marge 30 cm), ni sur les places dallees, parkings, plateaux sportifs, sentiers mailles
      const vg = world.vegAt(x, z), lawn = stadium || inGarden(x, z);
      orthoAt(x, z, tmpC);
      let weed = false;
      if (!lawn) {
        if (vg.green < 0.5 && r2 > (inVillage(x, z) ? 0.3 : 0.05)) continue;
        if (vg.canopy > 0.5 && r2 > 0.45) continue;
        if (tmpC.g < Math.max(tmpC.r, tmpC.b) * 0.95 && r2 > 0.06) continue;
        // pied des murs (dalle, gravier) : presque rien ; accotements (gravier, terre) : quelques herbes folles, puis l'herbe reprend peu a peu
        if (nearBuilding(x, z, 1.0)) { if (r4 > 0.025) continue; weed = true; }
        else if (nearRoad(x, z, 2.2) || nearBuilding(x, z, 1.8) || nearWall(x, z, 1.0)) { if (r4 > 0.09) continue; weed = true; }
        else if (nearRoad(x, z, 3.4) && r4 > 0.5) continue;
      } else if (nearRoad(x, z, 0.5)) continue;
      const tall = vg.low > 0.4 && !stadium, tn = vn(x, z, 7, 5) * 0.6 + vn(x, z, 2.3, 6) * 0.4, dry = vn(x, z, 9, 7);
      let hgt = stadium ? 0.04 + r3 * 0.025 : tall ? 0.16 + r3 * 0.2 + tn * 0.26 : 0.06 + r3 * 0.07 + Math.max(tn - 0.42, 0) * 0.55;
      if (weed) hgt = 0.1 + r3 * 0.2; else if (!stadium && r4 < 0.12) hgt = Math.min(hgt * (1 + (0.12 - r4) * 8), 0.46);     // epis montes en graine : du simple au double, sans rupture
      // la photo aerienne module surtout la clarte de l'herbe ; sa teinte reste verte (sinon herbe grise ou blanchatre sur sol clair)
      const tl = stadium ? 1.25 + 0.2 * tn : lawn ? 0.9 + 0.2 * tn : Math.min(Math.max((tmpC.r * 0.3 + tmpC.g * 0.55 + tmpC.b * 0.15) / 0.085, 0.45), 1.25);
      const tr = lawn ? tl : tl * 0.8 + 0.2 * Math.min(Math.max(tmpC.r / 0.07, 0.35), 1.3), tg = tl, tb = lawn ? tl : tl * 0.8 + 0.2 * Math.min(Math.max(tmpC.b / 0.035, 0.35), 1.2);
      const k = (0.8 + r2 * 0.36) * (weed ? 1.3 : 1.12), straw = Rr() < 0.04 + dry * 0.1 + (weed ? 0.2 : 0) ? 1 : 0, yl = stadium ? 0.1 : dry * 0.45 + straw * 0.9 + (weed ? 0.25 : 0);   // touffes jaunies, brins de paille
      g.push(x, world.heightAt(x, z) - 0.01, z, weed ? -hgt : hgt, stadium ? 0.8 + r3 * 0.3 : (tall ? 1.25 : 1.0) + r3 * 0.4, rot, weed ? rank * 0.3 : rank,
        0.105 * (0.4 + 0.6 * tr) * k * (0.95 + yl * 0.9), 0.155 * (0.4 + 0.6 * tg) * k * (0.95 + yl * 0.12), 0.042 * (0.4 + 0.6 * tb) * k * (0.95 - yl * 0.3));   // albedo accorde a la texture d'herbe du terrain (des brins plus sombres se detachaient en noir)
    }
    // plantes
    const ps = 1.5, m = Math.round(CELL / ps);
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
      const x = x0 + (a + Rr()) * ps, z = z0 + (b + Rr()) * ps, r1 = Rr(), r2 = Rr(), r3 = Rr(), rot = Rr() * 6.283;
      if (!world.inPlay(x, z, 1) || world.cemeteryContains?.(x, z)) continue;
      const s = world.surfaceAt(x, z); if (s.asphalt + s.concrete > 0.08 || s.dirt > 0.4) continue;
      const vg = world.vegAt(x, z); if (vg.green < 0.5) continue;
      world.normalAt(x, z, nrm); if (nrm.y < 0.72) continue;
      if (nearBuilding(x, z, 0.5) || paved(x, z) || nearRoad(x, z, 0.9) || onPath(x, z) || taken(x, z, 0.2)) continue;
      const verge = nearRoad(x, z, 2.4) || nearBuilding(x, z, 1.8), wet = vn(x, z, 11, 21) > 0.62;   // plages fraiches : arums et songes en masse
      let kind = null, scl = 1;
      if (verge) { if (r1 < 0.05) { kind = K.flower; scl = 1 + r2 * 0.6; } else if (r1 < 0.08) { kind = K.fern; scl = 0.6 + r2 * 0.4; } }
      else if (wet && (vg.low > 0.4 || vg.canopy > 0.5)) {
        if (r1 < 0.42) { kind = K.arum; scl = 0.75 + r2 * 0.5; } else if (r1 < 0.62) { kind = K.songe; scl = 0.6 + r2 * 0.6; } else if (r1 < 0.8) { kind = K.fern; scl = 0.7 + r2 * 0.9; }
      } else if (vg.low > 0.4) {
        if (r1 < 0.3) { kind = K.fern; scl = 0.7 + r2 * 0.9; } else if (r1 < 0.37) { kind = K.songe; scl = 0.6 + r2 * 0.5; } else if (r1 < 0.41) { kind = K.arum; scl = 0.7 + r2 * 0.4; } else if (r1 < 0.47) { kind = K.shrub; scl = 0.4 + r2 * 0.4; }
        else if (r1 < 0.51) { kind = K.arum; scl = 0.7 + r2 * 0.5; } else if (r1 < 0.55) { kind = K.periwinkle; scl = 1 + r2; } else if (r1 < 0.63) { kind = K.flower; scl = 1.1 + r2 * 0.7; }
      } else if (vg.canopy > 0.5) {
        if (r1 < 0.46) { kind = K.fern; scl = 0.7 + r2 * 1.1; } else if (r1 < 0.54) { kind = K.songe; scl = 0.6 + r2 * 0.6; } else if (r1 < 0.56) { kind = K.rock; scl = 0.15 + r2 * 0.25; }
        else if (r1 < 0.62) { kind = K.shrub; scl = 0.4 + r2 * 0.5; } else if (r1 < 0.66) { kind = K.arum; scl = 0.7 + r2 * 0.5; }
      } else {
        if (r1 < 0.1) { kind = K.flower; scl = 1.1 + r2 * 0.7; } else if (r1 < 0.115) { kind = K.fern; scl = 0.7 + r2 * 0.5; }
      }
      if (!kind || !kind.length) continue;
      pl.push(kind[(r3 * kind.length) | 0], x, world.heightAt(x, z) - 0.02, z, scl, rot, 0.82 + r3 * 0.3);
    }
    return { g, pl };
  }
  let lastG = null, first = true;
  function refreshGround(px, pz) {
    const ci0 = Math.floor((px - PR) / CELL), ci1 = Math.floor((px + PR) / CELL), cj0 = Math.floor((pz - PR) / CELL), cj1 = Math.floor((pz + PR) / CELL);
    let gn = 0, nn = 0; for (const k of kinds) k.n = 0;
    const t0 = performance.now(), budget = first ? 500 : 5; let pending = false; first = false;   // mailles nouvelles : 5 ms par image au plus (pas d'a-coup en marchant)
    const fa = grass.instanceMatrix.array, fc = grass.instanceColor.array, na = grassN.instanceMatrix.array, nc = grassN.instanceColor.array;
    for (let ci = ci0; ci <= ci1; ci++) for (let cj = cj0; cj <= cj1; cj++) {
      const cx = (ci + 0.5) * CELL, cz = (cj + 0.5) * CELL, cd = Math.hypot(cx - px, cz - pz);
      if (cd > PR + CELL) continue;
      const key = ci + ',' + cj; let cell = cells.get(key);
      if (!cell) { if (performance.now() - t0 > budget) { pending = true; continue; } cells.set(key, cell = makeCell(ci, cj)); }
      if (cd < GR + CELL) {
        const g = cell.g;
        for (let i = 0; i < g.length; i += 10) {
          const d = Math.hypot(g[i] - px, g[i + 2] - pz); if (d > GR) continue;
          const near = d < NG && nn < GNCAP; if (!near && gn >= GCAP) continue;
          const dens = near ? 1 : 1 - Math.max(d - NG, 0) / (GR - NG) * 0.8; if (g[i + 6] > dens) continue;
          if (g[i + 3] < 0 && !near) continue;   // herbes folles des accotements : de pres seulement (au loin, des touffes sombres isolees)
          const w = g[i + 4] * (near ? 1 : 1 + Math.max(d - NG, 0) / (GR - NG) * 0.9), hgt = Math.abs(g[i + 3]), cs = Math.cos(g[i + 5]) * w, sn = Math.sin(g[i + 5]) * w;
          const ga = near ? na : fa, gc = near ? nc : fc, q3 = near ? nn++ : gn++, o = q3 * 16;
          ga[o] = cs; ga[o + 1] = 0; ga[o + 2] = -sn; ga[o + 3] = 0; ga[o + 4] = 0; ga[o + 5] = hgt; ga[o + 6] = 0; ga[o + 7] = 0;
          ga[o + 8] = sn; ga[o + 9] = 0; ga[o + 10] = cs; ga[o + 11] = 0; ga[o + 12] = g[i]; ga[o + 13] = g[i + 1]; ga[o + 14] = g[i + 2]; ga[o + 15] = 1;
          gc[q3 * 3] = g[i + 7]; gc[q3 * 3 + 1] = g[i + 8]; gc[q3 * 3 + 2] = g[i + 9];
        }
      }
      const pl = cell.pl;
      for (let i = 0; i < pl.length; i += 7) {
        const k = kinds[pl[i]]; if (k.n >= k.cap) continue;
        if (Math.hypot(pl[i + 1] - px, pl[i + 3] - pz) > PR) continue;
        q.setFromAxisAngle(up, pl[i + 5]); v.set(pl[i + 1], pl[i + 2], pl[i + 3]); sc.setScalar(pl[i + 4]); m4.compose(v, q, sc);
        const t = pl[i + 6]; c.setRGB(t * 0.97, t, t * 0.93);
        for (const m of k.meshes) { m.setMatrixAt(k.n, m4); m.setColorAt(k.n, c); }
        k.n++;
      }
    }
    grass.count = gn; grass.instanceMatrix.needsUpdate = true; grass.instanceColor.needsUpdate = true;
    grassN.count = nn; grassN.instanceMatrix.needsUpdate = true; grassN.instanceColor.needsUpdate = true;
    for (const k of kinds) for (const m of k.meshes) { m.count = k.n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    if (cells.size > 900) { for (const key of cells.keys()) { cells.delete(key); if (cells.size < 600) break; } }
    return pending;
  }

  // bilan de mise au point
  window.__veg = { ms: Math.round(performance.now() - T0), tm, ...stats, especes: Object.fromEntries(species.map((s) => [s.name, s.list.length])), proches: () => Object.fromEntries(species.map((s) => [s.name, s.meshes[0].count])), herbe: () => [grassN.count, grass.count] };

  return {
    update(dt, t, ctx) {
      wind.uTime.value = t;
      if (bakeQueue.length) makeImpostor(bakeQueue.shift());
      const p = ctx.freeCam ? ctx.camera.position : ctx.cat.pos;
      // arbres : centres sur la camera, tries par le champ de vision (elargi de 16 degres : on ne rafraichit que tous les 9 degres)
      const cam = ctx.camera, cp = cam.position; cam.getWorldDirection(camF);
      const flat = Math.hypot(camF.x, camF.z), cone = flat > 0.55, fx = cone ? camF.x / flat : 0, fz = cone ? camF.z / flat : 1;
      if (!lastT || Math.hypot(cp.x - lastT.x, cp.z - lastT.z) > 5 || cone !== lastT.cone || (cone && fx * lastT.fx + fz * lastT.fz < 0.9877)) {
        lastT = { x: cp.x, z: cp.z, fx, fz, cone };
        const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + 0.28;
        refreshTrees(cp.x, cp.z, fx, fz, cone && half < 1.45 ? Math.tan(half) : 0);
      }
      if (!lastG || Math.hypot(p.x - lastG.x, p.z - lastG.z) > 2.5) { lastG = { x: p.x, z: p.z }; if (refreshGround(p.x, p.z)) lastG = null; }
    },
  };
}
