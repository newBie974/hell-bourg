import * as THREE from 'three';
import { pbr, neutralize, surfaceDetail } from '../assets.js';
import { rng, hex } from './mesher.js';
import { HMesher, wallMaterial, roofMaterial, glassTexture, louverTexture } from './buildings-mat.js';
import { opening, facade, TRIM } from './buildings-detail.js';

// Palette creole (murs / volets), d'apres docs/reference-visuelle.md
const WALLS_CREOLE = ['#F1EEE4', '#F1EEE4', '#F1EEE4', '#F1EEE4', '#EBCB5E', '#EBCB5E', '#EBCB5E', '#B5403F', '#B5403F', '#3FA596', '#3FA596', '#B9C4CC', '#B9C4CC', '#EDE2B8', '#EDE2B8', '#7DB8A0', '#e8b9ae', '#c9785c', '#e9c46a', '#f0c9a8', '#a9b89a'];
const SHUTTERS = ['#1F7A4D', '#1F7A4D', '#2F86B5', '#D2402B', '#f4f1e8', '#f4f1e8', '#3f7f86', '#5b3a29'];
const WALLS_MODERN = ['#f1eee6', '#f1eee6', '#ebe4d2', '#f4f1ea', '#e6dcc6', '#f1e3bd', '#d5e0e2', '#efd3c4', '#e1e9d4', '#f0d9a0', '#e7c2a8', '#cfdccb', '#d9d5cb'];

function lambrequinTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 34);
  for (let i = 0; i < 4; i++) {
    const x = i * 64;
    g.beginPath(); g.moveTo(x + 2, 30); g.lineTo(x + 62, 30); g.lineTo(x + 62, 62);
    g.quadraticCurveTo(x + 56, 96, x + 32, 124); g.quadraticCurveTo(x + 8, 96, x + 2, 62); g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 4; i++) {
    const x = i * 64 + 32;
    g.beginPath(); g.arc(x, 58, 9, 0, 7); g.fill();
    g.beginPath(); g.arc(x, 88, 5, 0, 7); g.fill();
    g.beginPath(); g.moveTo(x - 20, 40); g.lineTo(x - 12, 52); g.lineTo(x - 20, 60); g.lineTo(x - 26, 50); g.fill();
    g.beginPath(); g.moveTo(x + 20, 40); g.lineTo(x + 12, 52); g.lineTo(x + 20, 60); g.lineTo(x + 26, 50); g.fill();
    g.fillRect(i * 64 - 1, 34, 3, 94);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function balusterTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#fff';
  g.fillRect(0, 0, 128, 10); g.fillRect(0, 108, 128, 9);
  for (let i = 0; i < 4; i++) g.fillRect(i * 32 + 11, 0, 10, 128);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export async function init(ctx) {
  const { world, scene, col, step } = ctx;
  step('maisons');
  const tile = world.meta.tile;
  const mats = {
    wood: new THREE.MeshStandardMaterial({ ...pbr('wood_planks_white'), vertexColors: true, roughness: 1 }),
    plaster: new THREE.MeshStandardMaterial({ ...pbr('plaster'), vertexColors: true, roughness: 1 }),
    shingle: new THREE.MeshStandardMaterial({ ...pbr('wood_shingles'), vertexColors: true, roughness: 1 }),
    clap: new THREE.MeshStandardMaterial({ ...pbr('wood_planks_painted'), vertexColors: true, roughness: 1 }),
    block: new THREE.MeshStandardMaterial({ ...pbr('concrete'), vertexColors: true, roughness: 1 }),
    roof: new THREE.MeshStandardMaterial({ ...pbr('corrugated_metal_clean'), vertexColors: true, roughness: 1, metalness: 0.0, side: THREE.DoubleSide }),
    roofGalva: new THREE.MeshStandardMaterial({ ...pbr('corrugated_metal_clean'), vertexColors: true, roughness: 1, metalness: 0.7, side: THREE.DoubleSide }),
    base: new THREE.MeshStandardMaterial({ ...pbr('stone_wall'), vertexColors: true, roughness: 1 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }),
    glass: new THREE.MeshStandardMaterial({ map: glassTexture(), vertexColors: true, roughness: 0.07, metalness: 0.0, envMapIntensity: 1.5 }),
    lace: new THREE.MeshStandardMaterial({ map: lambrequinTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, vertexColors: true }),
    rail: new THREE.MeshStandardMaterial({ map: balusterTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, vertexColors: true }),
    louver: new THREE.MeshStandardMaterial({ map: louverTexture(), vertexColors: true, roughness: 0.8 }),
  };
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) { const t = mats.wood[k] = mats.wood[k].clone(); t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; t.needsUpdate = true; }
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) { const t = mats.clap[k] = mats.clap[k].clone(); t.repeat.set(1, 2); t.needsUpdate = true; }
  mats.clap.normalScale.set(0.65, 0.65); mats.shingle.normalScale.set(0.75, 0.75);
  mats.roof.normalScale.set(0.65, 0.65); mats.roofGalva.normalScale.set(0.65, 0.65);
  mats.plaster.normalScale.set(0.45, 0.45); mats.block.normalScale.set(0.55, 0.55);
  await Promise.all([neutralize(mats.shingle, 'wood_shingles', 0.8), neutralize(mats.clap, 'wood_planks_painted', 0.8), neutralize(mats.block, 'concrete', 0.6), neutralize(mats.wood, 'wood_planks_white', 0.8), neutralize(mats.plaster, 'plaster', 0.8), neutralize(mats.roof, 'corrugated_metal_clean', 0.82), neutralize(mats.base, 'stone_wall', 0.65), neutralize(mats.roofGalva, 'corrugated_metal_clean', 0.72)]);
  const HI = !globalThis.__LOWQ;
  const WOODEN = { wood: 1, shingle: 1, clap: 1 };
  // bois peint : mat (sinon le bardage renvoie le ciel comme un plastique mouille), peinture qui s'ecaille avec l'age
  for (const k of ['wood', 'plaster', 'shingle', 'clap', 'block', 'base']) {
    wallMaterial(mats[k], { grime: k === 'plaster' || k === 'block' ? 1 : k === 'base' ? 0.62 : 0.6, wood: !!WOODEN[k], plaster: k === 'plaster' || k === 'block', roughnessFloor: WOODEN[k] ? 0.88 : 0.7 });
    if (WOODEN[k]) mats[k].envMapIntensity = 0.3;
    // grain fin visible a bout portant (un chat passe son temps au pied des murs)
    if (HI) surfaceDetail(mats[k], k === 'base' ? { strength: 0.2, bump: 0.0005, roughness: 0.12 } : { strength: 0.08, bump: 0.00018 });
  }
  roofMaterial(mats.roof, { strength: 0.22, roughnessFloor: 0.7, painted: true });
  roofMaterial(mats.roofGalva, { strength: 0.18, roughnessFloor: 0.46, painted: false });
  surfaceDetail(mats.trim, { strength: 0.07, bump: 0.00012 });
  const tiles = new Map();
  const bucket = (x, z, m) => {
    const k = Math.floor((x - world.X0) / tile) + ',' + Math.floor((z - world.Z0) / tile);
    let t = tiles.get(k); if (!t) tiles.set(k, t = {});
    if (!t[m]) { t[m] = new HMesher(); if (m === 'base' || m === 'block') t[m].bevel = 0.012; }
    return t[m];
  };

  // points de voirie, pour orienter les facades
  const roadPts = [];
  for (const w of world.ways) {
    if (['path', 'steps', 'track'].includes(w.kind)) continue;
    for (let i = 0; i < w.p.length - 1; i++) {
      const [ax, az] = w.p[i], [bx, bz] = w.p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5));
      for (let k = 0; k < n; k++) roadPts.push(ax + (bx - ax) * k / n, az + (bz - az) * k / n);
    }
  }
  // distance au bord de la chaussee la plus proche (negative : sur la chaussee)
  const carWays = world.ways.filter((w) => !['path', 'steps', 'track', 'footway', 'pedestrian'].includes(w.kind) && !w.bridge);
  const roadEdge = (x, z) => {
    let b = 1e9;
    for (const w of carWays) for (let i = 0; i < w.p.length - 1; i++) {
      const [ax, az] = w.p[i], [bx, bz] = w.p[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - (w.w || 3) / 2;
      if (d < b) b = d;
    }
    return b;
  };
  const roadDist = (x, z) => { let b = 1e9; for (let i = 0; i < roadPts.length; i += 2) { const d = (roadPts[i] - x) ** 2 + (roadPts[i + 1] - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };

  // ---- lieux emblematiques : batiment le plus proche du point OSM, avec son aspect releve sur place ----
  const LANDMARKS = [
    { name: 'Maison Folio', id: 67032048, x: -111.65, z: 8.18, wall: '#F1EEE4', shut: '#1F7A4D', roof: '#6F7C88', mat: 'clap' },
    // villa maconnee terracotta (photos) : corps principal, pavillon a pignon et baie cintree, varangue a colonnes toscanes sur un large perron de basalte
    // (corps decrits dans le repere de l'emprise OSM : origine = angle nord-ouest, u = le long du mur nord)
    { name: 'Maison Morange', id: 67032096, x: -70.38, z: -3.0, wall: '#CE8150', shut: '#EDE2B8', roof: '#6E757B', mat: 'plaster', noLace: true,
      frame: { o: [-81.1, -16.6], u: [0.932, -0.362] }, floor: 0.92,
      parts: [
        { c: [7.7, 6.75], h: [7.7, 6.75], ax: [1, 0], front: [0, -1], shape: 'hip', eave: 3.9, pitch: 0.42, noPorch: true },
        { c: [9.18, 19.14], h: [7.0, 6.5], ax: [-0.856, 0.518], front: [0.518, 0.856], shape: 'hip', eave: 3.9, pitch: 0.42, porch: 3.1, columns: true, bays: 5 },
        { c: [14.95, 8.4], h: [1.95, 3.0], ax: [1, 0], front: [1, 0], shape: 'gable', eave: 3.9, pitch: 0.62, noPorch: true, noDoor: true, single: true, arch: true },
      ] },
    { name: 'Le Relais des Cimes', id: 67034677, x: -103, z: 111, wall: '#F0DC7A', shut: '#C5303A', roof: '#A8423A', mat: 'clap' },   // bardage jaune, volets et portes rouges
    { name: 'Villa Marthe', x: -146.37, z: 140.97, wall: '#F4F2EA', shut: '#B98552', roof: '#8C99A4', mat: 'clap' },   // bardage blanc, menuiseries bois, toit de tole grise
    { name: 'Office de Tourisme', id: 67032018, x: 30.98, z: 31.93, wall: '#E0687E', shut: '#EE8FA0', roof: '#A8423A', mat: 'clap', eave: 5.7, balcony: true, faceTo: [25.5, 24.6] },   // grande case rose a etage et balcon filant, sur la place de la fontaine
    { name: 'Maison Barau', id: 67032038, x: 109.4, z: -15.8, wall: '#F4F1E8', shut: '#F4F1E8', roof: '#C8473A', mat: 'clap' },   // villa blanche a toit rouge, au-dessus du guetali
    { name: 'Chez Alice', x: -24.23, z: 89.86, wall: '#F1E9C4', shut: '#2F8A45', roof: '#7F8992', mat: 'plaster' },   // murs creme, menuiseries vertes, tole grise
    { name: "Les Jardins d'Héva", x: 106.24, z: 393.3, wall: '#7FC4BC', shut: '#D2402B', roof: '#B0352C', mat: 'clap' },   // bungalows turquoise, volets rouges, toits rouges
    { name: 'Église Saint-Henri', id: 67032139, x: -165, z: 22, church: true, roof: '#C2553F', wall: '#6f7074' },
  ];
  const landmarkOf = new Map();
  const centroid = (b) => { let x = 0, z = 0; for (const q of b.p) { x += q[0]; z += q[1]; } return [x / b.p.length, z / b.p.length]; };
  for (const lm of LANDMARKS) {
    let best = lm.id ? world.buildings.find((b) => b.id === lm.id) : null;
    if (!best) { let bd = 45; for (const b of world.buildings) { if (b.area < 45 || landmarkOf.has(b.id)) continue; const [x, z] = centroid(b), d = Math.hypot(x - lm.x, z - lm.z); if (d < bd) { bd = d; best = b; } } }
    if (best) landmarkOf.set(best.id, lm); else console.warn('lieu sans batiment', lm.name);
  }
  const SKIP = new Set([67032382, 67032113, 67032139]);   // guetali de la Villa Barau, kiosque octogonal de la Maison Folio (props/furniture.js), eglise Saint-Henri (props/church.js)
  //   // + kiosque de la Maison Folio          // Villa Barau : le guetali est construit par props.js
  const list = [];
  for (const b0 of world.buildings) {
    if (SKIP.has(b0.id) || b0.type === 'ruins') continue;     // ruines : murs de basalte sans toit, construits par props
    if (b0.p.length === 8 && b0.area < 26 && !landmarkOf.has(b0.id) && isRegular(b0.p)) { try { list.push(pavilion(b0)); } catch (e) { console.warn('pavillon', b0.id, e); } continue; }
    // une grande emprise est batie en plusieurs corps, chacun avec son toit et son niveau de plancher
    let first = null;
    for (const b of partsOf(b0, landmarkOf.get(b0.id), world)) {
      try { const rec = build(b, first); if (!first) { first = rec; rec.b = b0; list.push(rec); } } catch (e) { console.warn('batiment', b0.id, e); }
    }
  }

  function build(b, inh) {
    const R = rng(b.seed ?? b.id), R2 = rng((b.seed ?? b.id) ^ 0x5bd1e995), lm = landmarkOf.get(b.id), opt = b.opt || {};      // R2 : tirages independants (patine), sans decaler ceux de R
    const sibs = b.sibs || [];
    const blocked = sibs.length ? (x, z) => sibs.some((q) => inPoly(q, x, z)) : () => false;      // contre (ou dans) un autre corps du meme batiment
    // hauteurs lidar aberrantes (arbre au-dessus du toit, batiment a flanc de pente) : plafonnees selon la taille
    const smallB = b.area < 22 || (b.type === 'hut' && b.area < 40) || b.type === 'roof' || b.type === 'container' || b.type === 'greenhouse';      // (un 'hut' de 60 m2 est une maison)
    const capE = smallB ? 2.6 : b.type === 'apartments' ? 9.2 : b.area < 45 ? 3.4 : (b.parent || b).area < 240 ? 6.4 : 8.6;
    const eaveH = Math.min(b.eave, capE), ridgeH = eaveH + Math.min(Math.max(b.ridge - b.eave, 0), 5);
    const P = b.p, n = P.length;
    let cx = 0, cz = 0; for (const [x, z] of P) { cx += x; cz += z; } cx /= n; cz /= n;
    let [ux, uz] = b.axis;                           // axe du faitage
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    const Q = P.map(([x, z]) => [(x - cx) * ux + (z - cz) * uz, -(x - cx) * uz + (z - cz) * ux]);
    for (const [u, v] of Q) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const rect = b.area / ((u1 - u0) * (v1 - v0));
    // emprise en L, en T, en U : un corps principal et des ailes, chacun sous son propre toit (au lieu d'un seul toit sur le rectangle englobant)
    let wings = [];
    if (!lm && rect < 0.8 && b.area > 60 && (b.shape === 'gable' || b.shape === 'hip') && !['roof', 'ruins', 'hut', 'container', 'greenhouse'].includes(b.type)) {
      let parts = decompose(Q, u0, u1, v0, v1, b.area);
      if (parts.length > 1) {
        if (parts[0].v1 - parts[0].v0 > (parts[0].u1 - parts[0].u0) * 1.15) { [ux, uz] = [-uz, ux]; parts = parts.map((q) => ({ u0: q.v0, u1: q.v1, v0: -q.u1, v1: -q.u0 })); }
        ({ u0, u1, v0, v1 } = parts[0]); wings = parts.slice(1);
      }
    }
    // recentre le repere local sur le rectangle englobant
    const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2; cx += mu * ux - mv * uz; cz += mu * uz + mv * ux;
    const hu = (u1 - u0) / 2, hv = (v1 - v0) / 2;
    const W = (u, v, y) => [cx + u * ux - v * uz, y, cz + u * uz + v * ux];
    wings = wings.map((q) => ({ u0: q.u0 - mu, u1: q.u1 - mu, v0: q.v0 - mv, v1: q.v1 - mv }));
    const gMean = (b.g + b.gmax) / 2;
    const small = smallB;
    const heritage = !!lm && !lm.church;
    const central = Math.hypot(cx + 60, cz - 20) < 420;
    const creole = lm?.parts ? true : inh ? inh.creole && Math.min(hu, hv) > 2.4 : heritage || (!small && !lm && b.type !== 'ruins' && rect > 0.8 && b.area > 34 && b.area < 420 && b.shape !== 'flat' && Math.min(hu, hv) > 2.4
      && R() < (central ? 0.72 : 0.42));
    const F = lm?.floor != null ? (b.parent || b).gmax + lm.floor : small ? b.gmax + 0.03 : Math.min(b.gmax, b.g + 1.3) + (creole ? 0.42 : 0.14);       // niveau du plancher
    let wallTop = lm?.church ? F + 1.7 : opt.eave ? F + opt.eave : lm?.eave ? F + lm.eave : Math.max(gMean + eaveH, F + (small ? 1.9 : 2.35));
    let yR = Math.max(gMean + ridgeH, wallTop + 0.2);
    const o = small ? 0.2 : creole ? 0.55 : 0.4;       // debord de toit
    const a = hu + o, bb = hv + o;
    let shape = lm?.church ? 'gable' : b.shape;
    if (shape === 'flat' && creole) shape = 'hip';
    const hutSlab = small && shape === 'flat' && b.type !== 'roof' && (b.type === 'container' || b.id % 3 === 0);      // petit local en dur sous dalle
    if (small && shape === 'flat' && !hutSlab) shape = 'shed';      // appentis : une tole en pente douce, pas une dalle
    const wide = !lm?.church && shape === 'gable' && hv > 5.5;      // grande emprise : un pignon unique ferait un triangle geant, les grandes cases ont des toits a quatre pans
    if (wide) shape = 'hip';
    if (shape !== 'flat') {
      const minRise = (shape === 'shed' ? 0.12 : 0.3) * bb * (shape === 'shed' ? 2 : 1), maxRise = 0.95 * bb * (shape === 'shed' ? 1 : 1);
      yR = Math.min(Math.max(yR, wallTop + minRise), wallTop + Math.max(maxRise, 0.5));
      if (!lm?.church && hv > 5.5) yR = Math.min(yR, wallTop + 3.3);
      if (shape === 'shed') yR = Math.min(yR, wallTop + Math.max(minRise, Math.min(2.4, bb * 0.7)));
      if (opt.pitch) yR = wallTop + opt.pitch * bb;
    }
    const yE = wallTop - (shape === 'flat' ? 0 : 0.1);
    const r = Math.max(a - bb, 0);
    let roofCol = lm?.roof ? deepRed(satur(hex(lm.roof), 1.25).multiplyScalar(0.66)) : fadeRoof(deepRed(roofTint(b.roof, R)), b.roof, R2);
    const wallHex = lm?.wall || (creole ? WALLS_CREOLE[(R() * WALLS_CREOLE.length) | 0] : WALLS_MODERN[(R() * WALLS_MODERN.length) | 0]);
    let wallCol = hex(wallHex).multiplyScalar((creole ? 0.86 : 0.97) + R() * 0.1);
    let shutCol = hex(lm?.shut || SHUTTERS[(R() * SHUTTERS.length) | 0]);
    const rw = R();
    let wm = lm?.church ? 'base' : lm?.mat ? lm.mat : small ? (hutSlab ? 'block' : rw < 0.45 ? 'roof' : rw < 0.75 ? 'wood' : 'block') : creole ? (rw < 0.36 ? 'shingle' : rw < 0.84 ? 'clap' : 'plaster') : (rw < 0.1 ? 'clap' : rw < 0.2 ? 'block' : 'plaster');
    let fasciaCol = creole ? (R() < 0.6 ? roofCol.clone().multiplyScalar(0.85) : TRIM) : hex('#d8d4cc');
    const roofHSL = {}; roofCol.getHSL(roofHSL, THREE.SRGBColorSpace);
    let roofKind = !lm && roofHSL.s < 0.12 && R() < 0.65 ? 'roofGalva' : 'roof';
    // ---- age de la maison : rouille de la tole, salissures des murs, peinture passee ----
    let age = lm ? 0.34 : R();
    if (inh) ({ roofCol, wallCol, shutCol, wm, fasciaCol, roofKind, age } = { ...inh.style, roofCol: inh.style.roofCol.clone(), wallCol: inh.style.wallCol.clone().multiplyScalar(0.97 + R() * 0.06) });
    else if (!lm) satur(wallCol, (creole ? 0.86 : 1) - 0.3 * age);      // les couleurs vives passent avec les annees
    else if (wm === 'clap' || wm === 'shingle') satur(wallCol, 0.8);      // bardages peints des lieux connus : teinte relevee sur photo, mais passee par le soleil et la pluie
    const rustAmt = small ? 0.15 + 0.7 * R() : lm ? 0.05 : roofKind === 'roofGalva' ? 0.05 + age * 0.7 : Math.max(0, age - 0.22) * 1.12;
    const dirt = lm ? 0.5 : 0.45 + age * 0.55;
    const roofAux = [rustAmt, R(), lm ? 0.3 : age], a2 = [age, R()];
    // maillage de la dalle pour ce materiau, remis a l'etat de cette maison (les maillages sont partages entre maisons)
    const bk = (m) => { const q = bucket(cx, cz, m); q.aux2 = a2; q.aux = m === 'roof' || m === 'roofGalva' ? roofAux : [0, 0, 0]; return q; };
    const mWall = bk(wm), mBase = bk('base'), mTrim = bk('trim'), mRoof = bk(roofKind);
    const mGlass = bk('glass'), mLace = bk('lace'), mRail = bk('rail'), mWood = bk('wood'), mLouver = bk('louver'), mCel = bk('plaster');
    const masonry = wm === 'plaster' || wm === 'block' || wm === 'base';
    const stoneBase = creole || small || !!lm || R() < 0.45;         // soubassement de moellons de basalte, sinon beton
    const mB = stoneBase ? mBase : bk('block');
    const baseCol = !stoneBase ? hex('#9a968d').lerp(wallCol, 0.2).multiplyScalar(0.92) : hex(creole ? '#88888c' : '#96938d');
    const gutters = !small && b.type !== 'roof' && shape !== 'flat' && R() < (creole ? 0.5 : 0.8);
    const gutCol = R() < 0.5 ? hex('#aeb2b2') : hex('#e4e2da');
    const frameCol = creole ? TRIM : R() < 0.7 ? hex('#e9e7e1') : hex('#5d5f61');
    const grille = !creole && R() < 0.22;
    const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
    const wallColS = small && wm === 'roof' ? roofCol.clone().lerp(hex('#8a8f92'), 0.5) : wm === 'block' ? hex('#8b8a86').multiplyScalar(0.9 + R() * 0.2) : wallCol;
    const louver = R() < 0.45;                                          // volets persiennes
    const winCap = !creole && !small && masonry && R2() < 0.3 ? wallColS.clone().multiplyScalar(0.9) : null;      // casquettes de beton au-dessus des baies
    const plinth = !creole && !small && (wm === 'plaster') && R() < 0.4 ? wallColS.clone().multiplyScalar(0.6).lerp(hex('#77726a'), 0.4) : null;      // soubassement peint
    const plankCol = hex(['#6b5a48', '#3f6b52', '#7a4a3a', '#7f8587', '#5d6f86'][(R() * 5) | 0]);
    const cellarCol = masonry ? wallColS.clone().multiplyScalar(0.93) : hex('#a9a498').multiplyScalar(0.88 + 0.12 * R());
    // soubassement entre deux points [x, z] : moellons ; s'il depasse 1,15 m, plinthe de moellons qui suit le terrain + mur de cave enduit et ses soupiraux
    const baseWall = (p0, p1, g0, g1, hintV, key) => {
      const y0 = Math.min(g0, F) - 0.5, y1 = Math.min(g1, F) - 0.5, len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const high = !small && Math.max(F - g0, F - g1) >= 1.15;
      const hl = Math.hypot(hintV[0], hintV[2]) || 1, tdir = [(p1[0] - p0[0]) / (len || 1), (p1[1] - p0[1]) / (len || 1)];
      // soupiraux d'un haut soubassement ; s'il fait un vrai niveau (terrain en pente), de petites fenetres de sous-sol a barreaux
      const vents = () => {
        if (!HI || len < 2.4) return;
        const nV = Math.max(1, Math.floor(len / 3.4));
        for (let k = 0; k < nV; k++) {
          const f = (k + 0.5) / nV, g = g0 + (g1 - g0) * f, hh = F - g; if (hh < 1.0) continue;
          const x = p0[0] + (p1[0] - p0[0]) * f + hintV[0] / hl * 0.012, z = p0[1] + (p1[1] - p0[1]) * f + hintV[2] / hl * 0.012;
          if (blocked(x + hintV[0] / hl * 0.6, z + hintV[2] / hl * 0.6)) continue;
          if (hh > 2.25) {
            const yv = g + 1.55, P = (ds, dy, off) => [x + tdir[0] * ds + hintV[0] / hl * off, yv + dy, z + tdir[1] * ds + hintV[2] / hl * off];
            mTrim.box(x, yv, z, tdir, 0.52, 0.36, 0.03, hex('#c9c5ba')); mTrim.box(x, yv - 0.39, z + 0, tdir, 0.58, 0.03, 0.06, hex('#b5b0a4'));
            mGlass.quadUV(P(-0.45, -0.3, 0.034), P(0.45, -0.3, 0.034), P(0.45, 0.3, 0.034), P(-0.45, 0.3, 0.034), [0.01, 0.55], [0.24, 0.55], [0.24, 0.8], [0.01, 0.8], hex('#8f9698'), hintV);
            mRail.quadUV(P(-0.45, -0.3, 0.05), P(0.45, -0.3, 0.05), P(0.45, 0.3, 0.05), P(-0.45, 0.3, 0.05), [0, 0.1], [0.9 / 0.44, 0.1], [0.9 / 0.44, 0.84], [0, 0.84], hex('#2b2c2e'), hintV);
          } else {
            const yv = g + 0.42 + (hh - 0.42) * 0.6;
            mTrim.box(x, yv, z, tdir, 0.26, 0.11, 0.012, hex('#b5b0a4')); mTrim.box(x, yv, z, tdir, 0.21, 0.07, 0.016, hex('#17181a'));
          }
        }
      };
      if (!high || stoneBase) {
        mB.quad([p0[0], y0, p0[1]], [p1[0], y1, p1[1]], [p1[0], F, p1[1]], [p0[0], F, p0[1]], baseCol, hintV, 1.6);
        mB.last4([0, dirt * 1.3, key], [0, dirt * 1.3, key + len], [high ? dirt * 0.55 : 0, dirt * (0.9 - 0.5 * clamp01((F - g1) / 1.2)), key + len], [high ? dirt * 0.55 : 0, dirt * (0.9 - 0.5 * clamp01((F - g0) / 1.2)), key]);
        if (high) vents();
        return;
      }
      const q0 = Math.min(F, g0 + 0.42), q1 = Math.min(F, g1 + 0.42);
      mB.quad([p0[0], y0, p0[1]], [p1[0], y1, p1[1]], [p1[0], q1, p1[1]], [p0[0], q0, p0[1]], baseCol, hintV, 1.6);
      mB.last4([0, dirt * 1.5, key], [0, dirt * 1.5, key + len], [0, dirt * 1.1, key + len], [0, dirt * 1.1, key]);
      mCel.quad([p0[0], q0, p0[1]], [p1[0], q1, p1[1]], [p1[0], F, p1[1]], [p0[0], F, p0[1]], cellarCol, hintV, 2.0);
      mCel.last4([0, dirt * 1.25, key], [0, dirt * 1.25, key + len], [dirt * 0.75, 0, key + len], [dirt * 0.75, 0, key]);
      vents();
    };
    // escalier droit devant un seuil : marches de beton salies ; P2(f) = [x, z] a la distance f du mur, sdir = direction des nez de marche
    const stairs = (P2, sdir, hw, f0, first, so = {}) => {
      let n = 1, g0 = 0, sink = 0;
      for (let it = 0; it < 3; it++) { const e = P2(f0 + n * 0.29 + 0.25); g0 = world.heightAt(e[0], e[1]); n = Math.min(13, Math.max(1, Math.ceil((F - g0) / 0.18))); }
      if (so.side && n > 1) { const far = P2(f0 + (n - 1) * 0.29 + 0.2); if (roadEdge(far[0], far[1]) < 0.25) { const alt = so.side(); return stairs(alt.P2, alt.sdir, alt.hw, alt.f0, first, { ...so, side: null }); } }
      const rise = Math.max(F - g0, 0.04), mS = bk(so.stone ? 'base' : 'block'), sc = so.stone ? hex('#85858a') : hex('#a5a198'), bv = mS.bevel;
      mS.aux = [0, dirt * 0.85, 0]; mS.bevel = 0;      // marches coulees a aretes vives (et quatre fois moins de triangles)
      for (let k = 0; k < n; k++) {
        const top = F - (k + first) * rise / (n + first), c = P2(f0 + k * 0.29), gk = Math.min(world.heightAt(c[0], c[1]), top - 0.05), hy = (top - gk) / 2 + 0.25;
        mS.box(c[0], top - hy, c[1], sdir, hw, hy, 0.15, sc, 1.5);
        platformRect(c[0], c[1], sdir[0], sdir[1], hw, 0.15, top);
        sink = Math.max(sink, top - gk);
      }
      mS.aux = [0, 0, 0]; mS.bevel = bv;
      if (HI && n >= 5 && !so.stone) {      // rampe de fer d'un cote
        const ir = hex('#2c2d30'), a = P2(f0 - 0.05), e = P2(f0 + (n - 1) * 0.29), ya = F, ye = F - (n - 1 + first) * rise / (n + first), o = [sdir[0] * (hw - 0.05), sdir[1] * (hw - 0.05)];
        const A0 = [a[0] + o[0], ya, a[1] + o[1]], E0 = [e[0] + o[0], ye, e[1] + o[1]];
        for (const q of [A0, E0]) mTrim.beam(q, [q[0], q[1] + 0.9, q[2]], 0.014, 0.014, ir, false);
        mTrim.beam([A0[0], A0[1] + 0.9, A0[2]], [E0[0], E0[1] + 0.9, E0[2]], 0.016, 0.016, ir, true);
        mTrim.beam([A0[0], A0[1] + 0.45, A0[2]], [E0[0], E0[1] + 0.45, E0[2]], 0.01, 0.01, ir, false);
      }
    };

    const wallScale = wm === 'roof' ? 1.12 : wm === 'shingle' ? 1.4 : wm === 'clap' ? 2.56 : wm === 'wood' ? 1.8 : 2.0;

    // ---- hauteur du toit en (u,v) local ----
    const roofLocal = (u, v) => {
      if (Math.abs(u) > a || Math.abs(v) > bb) return -Infinity;
      if (shape === 'flat') return wallTop + 0.16;
      if (shape === 'shed') return yE + (yR - yE) * (v + bb) / (2 * bb);
      const tv = 1 - Math.abs(v) / bb;
      if (shape === 'gable') return yE + (yR - yE) * tv;
      const tu = (a - Math.abs(u)) / Math.max(a - r, 0.01);
      return yE + (yR - yE) * Math.min(tv, tu, 1);
    };
    const wingRoofs = [];                              // hauteur des toits d'ailes, en (u,v)
    const roofAt = (x, z) => {
      const u = (x - cx) * ux + (z - cz) * uz, v = -(x - cx) * uz + (z - cz) * ux;
      let y = roofLocal(u, v); for (const f of wingRoofs) { const t = f(u, v); if (t > y) y = t; }
      return y;
    };

    // ---- plan des murs ----
    let front = -1, plan = P.map(([x, z]) => [x, z]), porch = null;
    const faceTo = opt.faceTo || lm?.faceTo;
    if (creole) {
      // facade = cote du rectangle le plus proche d'une rue
      const sides = [[a + 2, 0], [-a - 2, 0], [0, bb + 2], [0, -bb - 2]];
      let bd = 1e9; sides.forEach(([u, v], i) => {
        const p = W(u, v, 0); let d = faceTo ? Math.hypot(p[0] - faceTo[0], p[2] - faceTo[1]) : roadDist(p[0], p[2]);
        if (!faceTo) { if (world.heightAt(p[0], p[2]) > F + 0.35) d += 60; if (blocked(p[0], p[2])) d += 300; }      // ni contre un talus plus haut que le plancher, ni contre un autre corps
        if (d < bd) { bd = d; front = i; }
      });
      // repere facade : f = direction de la facade (vers la rue), s = le long de la facade
      const along = front < 2 ? hv : hu, depth = front < 2 ? hu : hv, sgn = front % 2 === 0 ? 1 : -1;
      const pd = opt.noPorch ? 0 : opt.porch ? opt.porch : depth * 2 > 5.4 ? Math.min(1.9, depth * 0.55) : 0;       // profondeur de la varangue
      const L = (s, f, y) => front < 2 ? W(sgn * f, s, y) : W(s, sgn * f, y);
      porch = { along, depth, pd, L };
      const q = [L(-along, -depth, 0), L(along, -depth, 0), L(along, depth - pd, 0), L(-along, depth - pd, 0)].map((p) => [p[0], p[2]]);
      plan = area2(q) > 0 ? q : q.reverse();
    }

    // ---- murs + ouvertures ----
    const N = plan.length;
    let frontEdge = -1;
    if (porch) {
      const fm = porch.L(0, porch.depth - porch.pd, 0);
      let bd = 1e9; for (let i = 0; i < N; i++) { const mx = (plan[i][0] + plan[(i + 1) % N][0]) / 2, mz = (plan[i][1] + plan[(i + 1) % N][1]) / 2, d = Math.hypot(mx - fm[0], mz - fm[2]); if (d < bd) { bd = d; frontEdge = i; } }
    } else if (b.type !== 'roof') {
      let bd = 1e9; for (let i = 0; i < N; i++) {
        const A = plan[i], B = plan[(i + 1) % N], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < (small ? 1.5 : 2.6)) continue;
        const nx = (B[1] - A[1]) / L, nz = -(B[0] - A[0]) / L, mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
        let d = roadDist(mx + nx * 3, mz + nz * 3) - L * 0.2;
        if (world.heightAt(mx + nx * 0.8, mz + nz * 0.8) > F + 0.15) d += 60;      // pas de porte la ou le sol est plus haut que le seuil
        if (blocked(mx + nx * 0.6, mz + nz * 0.6)) d += 500;
        if (d < bd) { bd = d; frontEdge = i; }
      }
    }
    for (let i = 0; i < N; i++) {
      const A = plan[i], B = plan[(i + 1) % N], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      const tx = dx / L, tz = dz / L, nx = tz, nz = -tx, hint = [nx, 0, nz];
      const gA = world.heightAt(A[0], A[1]), gB = world.heightAt(B[0], B[1]);
      const uoff = ((A[0] * 0.37 + A[1] * 0.61) % 1 + 1) % 1;
      const isFront = i === frontEdge;
      const at = (s, y, off) => [A[0] + tx * s + nx * off, y, A[1] + tz * s + nz * off];
      // ouvertures de ce pan (decidees avant de monter le mur, qui est perce a leur emplacement)
      const ops = [];
      const tall = creole && wallTop - F > 3.3 && wallTop - F <= 4.9;      // grande case a hauts plafonds : croisees hautes
      const wW = creole ? (tall ? 0.98 : 0.86) : 1.05, wH = creole ? (tall ? 2.05 : 1.45) : Math.min(1.5, 1.15 + Math.max(0, Math.min(wallTop - F, 4.3) - 2.9) * 0.35), sill = F + (creole ? (tall ? 0.6 : 0.72) : 0.95);      // murs hauts : baies plus hautes
      const gAt = (s) => world.heightAt(A[0] + tx * s + nx * 0.35, A[1] + tz * s + nz * 0.35);      // sol au pied du mur
      const blind = blocked((A[0] + B[0]) / 2 + nx * 0.6, (A[1] + B[1]) / 2 + nz * 0.6);          // mur mitoyen d'un autre corps : aveugle
      const hasDoor = isFront && L > 2.4 && !small && b.type !== 'roof' && !blind && !opt.noDoor;
      const freeAt = (s) => !blocked(A[0] + tx * s + nx * 0.6, A[1] + tz * s + nz * 0.6);      // pas d'ouverture contre un autre corps du batiment
      if (!small && b.type !== 'roof' && wallTop - F >= 2.15) {
        const archF = !!opt.arch && isFront;
        const slots = Math.max(0, Math.floor((L - 0.9) / (creole ? 2.3 : 2.9)));
        const count = archF && opt.single ? 1 : hasDoor ? (slots % 2 === 0 ? slots + 1 : slots) : slots;
        const two = wallTop - F > (creole ? 4.9 : 4.3), f2 = F + Math.max(2.45, Math.min(2.85, wallTop - F - 2.3)), sill2 = f2 + (creole ? 0.6 : 0.8);
        const three = !creole && wallTop - F > 7.3, sill3 = f2 + 2.8 + 0.8;
        let made = 0;
        for (let k = 0; k < count; k++) {
          const s = L * (k + 0.5) / count, g = gAt(s);
          if (!freeAt(s)) continue;
          const door = hasDoor && k === (count - 1) / 2 && g < F + 0.3;
          if (!door && !isFront && R() < (k === count - 1 && !made ? 0 : 0.18)) continue;
          const w = door ? (tall ? 1.1 : 0.92) : archF ? 1.3 : wW, y0 = door ? F + 0.02 : sill;
          const y1 = door ? F + (tall ? 2.65 : creole && wallTop - F > 2.8 && !two ? 2.5 : 2.08) : archF ? Math.min(sill + 1.8 + w / 2, wallTop - 0.4) : Math.min(sill + wH, wallTop - 0.25);
          const shut = creole || R() < 0.3;
          if (door || g < y0 - 0.15) { ops.push({ s, w, y0, y1, door, shut, arch: archF, closed: !door && !archF && R() < (creole ? 0.42 : 0.06) }); made++; }      // jamais de fenetre a demi enterree
          if (two) { ops.push({ s, w: wW, y0: sill2, y1: Math.min(sill2 + wH, wallTop - 0.22), door: false, shut, closed: R() < (creole ? 0.42 : 0.06) }); made++; }
          if (three) ops.push({ s, w: wW, y0: sill3, y1: Math.min(sill3 + wH, wallTop - 0.22), door: false, shut, closed: R() < 0.06 });
        }
        // jamais de long pan aveugle : la ou le terrain monte trop haut pour une fenetre, des impostes hautes sous la rive
        if (!made && L > 4) for (const f of L > 9 ? [0.28, 0.72] : [0.5]) {
          const s = L * f, y1 = wallTop - 0.3, y0 = Math.max(gAt(s) + 0.55, y1 - 0.62);
          if (freeAt(s) && y1 - y0 > 0.4) ops.push({ s, w: 0.95, y0, y1, door: false, shut: false, closed: false });
        }
      }
      // appentis : une porte de planches cote rue
      if (small && b.type !== 'roof' && isFront && L > 1.5 && wallTop - F >= 1.85 && gAt(L / 2) < F + 0.3) ops.push({ s: L / 2, w: Math.min(0.82, L - 0.6), y0: F + 0.02, y1: F + 1.76, door: true });
      if (b.type !== 'roof') {
        // soubassement en legere saillie (avec son rejet d'eau), sali par le rejaillissement
        const bo = small ? 0 : 0.045;
        const a0 = [A[0] + (nx - tx) * bo, A[1] + (nz - tz) * bo], b0 = [B[0] + (nx + tx) * bo, B[1] + (nz + tz) * bo];
        baseWall(a0, b0, gA, gB, hint, uoff * 7);
        if (bo) mB.quad([A[0], F, A[1]], [B[0], F, B[1]], [b0[0], F, b0[1]], [a0[0], F, a0[1]], baseCol.clone().multiplyScalar(1.08), [0, 1, 0], 1.6);
        // mur : bandes verticales entre les ouvertures, allege / trumeau / linteau au droit de chacune
        const sheltered = porch && isFront && porch.pd > 0 ? 0.3 : 1;       // sous la varangue, le mur reste propre
        const pt = (s, y) => [A[0] + tx * s, y, A[1] + tz * s];
        const uvw = (s, y) => [(s + uoff) / wallScale, (y - F) / wallScale];
        const piece = (sa, sb, ya, yb, sillY) => {
          if (sb - sa < 0.005 || yb - ya < 0.005) return;
          const ys = [ya, yb];
          for (const q of [F + 0.8, wallTop - 0.9, sillY != null ? sillY - 0.8 : null, plinth ? F + 0.55 : null]) if (q != null && q > ya + 0.03 && q < yb - 0.03) ys.push(q);
          ys.sort((p, q) => p - q);
          const aux = (s, y) => [sheltered * dirt * (0.62 * clamp01((y - (wallTop - 0.9)) / 0.9) + (sillY != null ? 0.9 * clamp01(1 - (sillY - y) / 0.8) : 0)), sheltered * dirt * 1.3 * clamp01(1 - (y - F) / 0.8), s + uoff * 7];
          for (let j = 0; j < ys.length - 1; j++) {
            const y0 = ys[j], y1 = ys[j + 1];
            mWall.quadUV(pt(sa, y0), pt(sb, y0), pt(sb, y1), pt(sa, y1), uvw(sa, y0), uvw(sb, y0), uvw(sb, y1), uvw(sa, y1), plinth && y1 <= F + 0.56 ? plinth : wallColS, hint);
            if (wm !== 'roof') mWall.last4(aux(sa, y0), aux(sb, y0), aux(sb, y1), aux(sa, y1));      // (un mur de tole garde les attributs de la tole : rouille, graine)
          }
        };
        const holes = ops.filter((q) => !q.closed);
        const xs = [0, L]; for (const q of holes) xs.push(Math.max(0, q.s - q.w / 2), Math.min(L, q.s + q.w / 2));
        xs.sort((p, q) => p - q);
        for (let j = 0; j < xs.length - 1; j++) {
          const sa = xs[j], sb = xs[j + 1]; if (sb - sa < 0.005) continue;
          const mid = (sa + sb) / 2; let y = F;
          for (const q of holes.filter((q) => Math.abs(mid - q.s) < q.w / 2).sort((p, q) => p.y0 - q.y0)) { piece(sa, sb, y, q.y0, q.door ? null : q.y0); y = q.y1; }
          piece(sa, sb, y, wallTop, null);
        }
        col.addSegment(A[0], A[1], B[0], B[1], Math.min(gA, gB) - 1, wallTop);
      } else {
        const iron = b.id === 67032111;      // marquise d'entree de la Maison Folio : colonnettes de fonte verte
        for (const q of [A, B]) mTrim.box(q[0] - nx * 0.1 - tx * 0.05, (Math.min(gA, gB) + wallTop) / 2, q[1] - nz * 0.1 - tz * 0.05, [tx, tz], iron ? 0.035 : 0.06, (wallTop - Math.min(gA, gB)) / 2, iron ? 0.035 : 0.06, hex(iron ? '#2f5d46' : '#6b5a48'));
        if (iron) { mLace.quadUV([A[0], wallTop - 0.32, A[1]], [B[0], wallTop - 0.32, B[1]], [B[0], wallTop - 0.06, B[1]], [A[0], wallTop - 0.06, A[1]], [0, 0], [L / 0.62, 0], [L / 0.62, 1], [0, 1], hex('#2f5d46'), hint); mTrim.beam([A[0], wallTop - 0.05, A[1]], [B[0], wallTop - 0.05, B[1]], 0.03, 0.04, hex('#2f5d46'), false); }
      }
      const K = { creole, masonry, shutCol, wallCol: wallColS, frameCol, grille, mTrim, mGlass, mRail, mWood, mLouver, louver, R, HI, mWall, wallScale, cap: winCap };
      if (small) for (const q of ops) opening(q, at, hint, [tx, tz], { ...K, creole: false, plank: plankCol });
      if (small || b.type === 'roof') continue;
      // encadrements d'angle
      if (wm === 'wood' || wm === 'clap' || wm === 'shingle') mTrim.box(A[0] + nx * 0.012, (F + wallTop) / 2, A[1] + nz * 0.012, [tx, tz], 0.07, (wallTop - F) / 2, 0.02, TRIM);
      // villa maconnee de notable : pilastres d'angle blancs
      if (lm?.parts) for (const sE of [0.16, L - 0.16]) { const c = at(sE, (F + wallTop) / 2, 0.02); if (L > 1 && freeAt(sE)) mTrim.box(c[0], c[1], c[2], [tx, tz], 0.16, (wallTop - F) / 2, 0.025, TRIM); }
      if (wallTop - F < 2.15) continue;
      for (const q of ops) opening(q, at, hint, [tx, tz], K);
      if (HI && central && !blind && !lm?.parts) facade({ at, t: [tx, tz], hint, L, F, wallTop, ops, door: ops.find((q) => q.door), creole, R, mTrim, gAt });
      if (wallTop - F > 4.9) { const c = at(L / 2, F + 2.72, 0.02); mTrim.box(c[0], c[1], c[2], [tx, tz], L / 2, 0.06, 0.025, TRIM); }
      else if (!creole && wallTop - F > 4.3) { const c = at(L / 2, F + Math.max(2.45, Math.min(2.85, wallTop - F - 2.3)) - 0.12, 0.012); mTrim.box(c[0], c[1], c[2], [tx, tz], L / 2, 0.09, 0.012, wallColS.clone().multiplyScalar(0.86)); }      // bandeau de plancher
      if (tall && masonry) for (const [dy, hy, hf] of [[0.1, 0.1, 0.03], [0.26, 0.035, 0.05]]) { const c = at(L / 2, wallTop - dy, hf); mTrim.box(c[0], c[1], c[2], [tx, tz], L / 2 + hf, hy, hf, TRIM); }   // corniche moulure
      // auvent de tole au-dessus de la porte (maisons recentes sans varangue)
      if (hasDoor && ops.some((q) => q.door) && !porch && !creole && wallTop - F > 2.6 && R() < 0.4) {
        const s = L / 2, hw = 0.95;
        mRoof.quad(at(s - hw, F + 2.5, 0.0), at(s + hw, F + 2.5, 0.0), at(s + hw, F + 2.26, 0.9), at(s - hw, F + 2.26, 0.9), roofCol, [0, 1, 0], 1.12);
        for (const e of [-1, 1]) mTrim.beam(at(s + e * (hw - 0.08), F + 1.95, 0.03), at(s + e * (hw - 0.08), F + 2.25, 0.82), 0.02, 0.02, hex('#4a4a4c'), false);
        mTrim.beam(at(s - hw, F + 2.235, 0.88), at(s + hw, F + 2.235, 0.88), 0.02, 0.03, fasciaCol, true);
      }
      // seuil / marches devant la porte d'une maison sans varangue
      if (hasDoor && ops.some((q) => q.door) && !(porch && porch.pd > 0)) stairs((f) => { const c = at(L / 2, 0, f); return [c[0], c[2]]; }, [tx, tz], 0.7, 0.18, 0,
        { side: () => { const sg = gAt(L / 2 + 2) >= gAt(L / 2 - 2) ? 1 : -1; return { P2: (f) => { const c = at(L / 2 + sg * f, 0, 0.66); return [c[0], c[2]]; }, sdir: [nx, nz], hw: 0.48, f0: 0 }; } });
    }

    // ---- varangue ----
    if (porch && porch.pd > 0) {
      const { along, depth, pd, L } = porch;
      const f0 = depth - pd, f1 = depth;
      const floorCol = opt.columns ? hex('#7d3528') : hex(['#8f7f6a', '#8f7f6a', '#7a4a3a', '#85888a', '#9a8f7c', '#6f6a5f'][(R2() * 6) | 0]);
      // plancher : lames usees et salies vers le bord expose a la pluie ; tomettes rouges sous les colonnes d'une villa maconnee
      if (opt.columns) { mCel.quad(L(-along, f0, F), L(-along, f1, F), L(along, f1, F), L(along, f0, F), floorCol, [0, 1, 0], 2); mCel.last4([0, 0.1, 0], [0, dirt * 0.8, 0], [0, dirt * 0.8, 0], [0, 0.1, 0]); }
      else {
        const fm = f1 - Math.min(0.7, pd * 0.45), a2 = mWood.aux2; mWood.aux2 = [Math.max(a2[0], 0.5), a2[1]];
        mWood.quad(L(-along, f0, F), L(-along, fm, F), L(along, fm, F), L(along, f0, F), floorCol, [0, 1, 0], 1.8); mWood.last4([0, 0.12, 0], [0, 0.3, 0], [0, 0.3, 0], [0, 0.12, 0]);
        mWood.quad(L(-along, fm, F), L(-along, f1, F), L(along, f1, F), L(along, fm, F), floorCol, [0, 1, 0], 1.8); mWood.last4([0, 0.3, 0], [0, dirt * 1.15, 0], [0, dirt * 1.15, 0], [0, 0.3, 0]);
        mWood.aux2 = a2;
      }
      const fd = L(0, 1, 0), o0 = L(0, 0, 0), fdir = [fd[0] - o0[0], fd[2] - o0[2]], sd = L(1, 0, 0), sdir = [sd[0] - o0[0], sd[2] - o0[2]];
      const pc = L(0, (f0 + f1) / 2, 0);
      platformRect(pc[0], pc[2], sdir[0], sdir[1], along, pd / 2, F);
      // soubassement de la varangue (3 cotes)
      for (const [s0, fa, s1, fb] of [[-along, f1, along, f1], [-along, f0, -along, f1], [along, f1, along, f0]]) {
        const p0 = L(s0, fa, 0), p1 = L(s1, fb, 0), mid = L((s0 + s1) / 2, (fa + fb) / 2, 0);
        baseWall([p0[0], p0[2]], [p1[0], p1[2]], world.heightAt(p0[0], p0[2]), world.heightAt(p1[0], p1[2]), [mid[0] - pc[0], 0, mid[2] - pc[2]], s0 + fa);
      }
      // rive du plancher (nez de plancher blanc)
      { const c = L(0, f1 + 0.01, F - 0.05); mTrim.box(c[0], c[1], c[2], sdir, along + 0.02, 0.05, 0.025, TRIM); }
      // poteaux, garde-corps, lambrequin de facade
      const bays = Math.max(2, Math.round(along * 2 / 2.3)) | 1;      // nombre impair de travees
      // hauteur commune des poteaux : sous le point le plus bas du toit le long de la facade (pignon en facade => rives),
      // avec une sabliere horizontale qui les relie, comme sur les vraies varangues
      const yMid = roofLocalAtL(L, 0, f1 - 0.1), yTop = Math.min(yMid, roofLocalAtL(L, -along + 0.1, f1 - 0.1), roofLocalAtL(L, along - 0.1, f1 - 0.1));
      if (yMid - yTop > 0.25) { const c = L(0, f1 - 0.08, yTop - 0.07); mTrim.box(c[0], c[1], c[2], sdir, along, 0.07, 0.06, TRIM); }
      // plafond lambrisse de la varangue
      { const yc = yTop - (yMid - yTop > 0.25 ? 0.14 : 0.02); mWood.quad(L(-along, f0, yc), L(-along, f1 - 0.03, yc), L(along, f1 - 0.03, yc), L(along, f0, yc), hex('#d5d9e2').multiplyScalar(0.8), [0, -1, 0], 1.8); }
      if (opt.columns) {
        // colonnes toscanes maconnees sous un entablement (architrave, frise, corniche) ; pas de garde-corps : le perron prend toute la largeur
        const nb = opt.bays || 5, eh = 0.4, yA = yTop - 0.02;
        const ent = (s0, fa, s1, fb) => {
          const p0 = L(s0, fa, 0), p1 = L(s1, fb, 0), l = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), dd = [(p1[0] - p0[0]) / l, (p1[2] - p0[2]) / l], mx = (p0[0] + p1[0]) / 2, mz = (p0[2] + p1[2]) / 2;
          mTrim.box(mx, yA - eh / 2 - 0.07, mz, dd, l / 2 + 0.17, eh / 2, 0.17, TRIM); mTrim.box(mx, yA - 0.035, mz, dd, l / 2 + 0.25, 0.035, 0.25, TRIM); mTrim.box(mx, yA - eh - 0.095, mz, dd, l / 2 + 0.2, 0.025, 0.2, TRIM);
        };
        ent(-along + 0.27, f1 - 0.27, along - 0.27, f1 - 0.27); ent(-along + 0.27, f0, -along + 0.27, f1 - 0.27); ent(along - 0.27, f0, along - 0.27, f1 - 0.27);
        for (let k = 0; k <= nb; k++) { const p = L(-along + 0.27 + (2 * along - 0.54) * k / nb, f1 - 0.27, 0); column(p[0], p[2], F, yA - eh - 0.12, 0.23, sdir); }
      } else
      for (let k = 0; k <= bays; k++) {
        const s = -along + 0.08 + (2 * along - 0.16) * k / bays, p = L(s, f1 - 0.08, 0);
        const yP = Math.min(roofLocalAtL(L, s, f1 - 0.1), yTop);            // chaque poteau s'arrete sous le toit a son aplomb (pignon en facade : le toit descend vers les rives)
        mTrim.box(p[0], (F + yP) / 2, p[2], sdir, 0.055, (yP - F) / 2, 0.055, TRIM);
        if (HI) { mTrim.box(p[0], F + 0.07, p[2], sdir, 0.075, 0.07, 0.075, TRIM); mTrim.box(p[0], yP - 0.05, p[2], sdir, 0.08, 0.04, 0.08, TRIM); }      // base et chapiteau
        if (k < bays && k !== (bays - 1) / 2) {
          const s1 = -along + 0.08 + (2 * along - 0.16) * (k + 1) / bays;
          const q0 = L(s, f1 - 0.08, F), q1 = L(s1, f1 - 0.08, F), q2 = L(s1, f1 - 0.08, F + 0.82), q3 = L(s, f1 - 0.08, F + 0.82);
          mRail.quadUV(q0, q1, q2, q3, [0, 0], [(s1 - s) / 0.5, 0], [(s1 - s) / 0.5, 1], [0, 1], TRIM, [fdir[0], 0, fdir[1]]);
          col.addSegment(q0[0], q0[2], q1[0], q1[2], F - 0.6, F + 0.82);      // garde-corps : le chat doit sauter par-dessus
          const hm = L((s + s1) / 2, f1 - 0.08, F + 0.84);
          mTrim.box(hm[0], hm[1], hm[2], sdir, (s1 - s) / 2, 0.025, 0.04, TRIM);
        }
      }
      // balcon filant a l'etage (grandes cases a etage) : plancher, garde-corps continu, retours
      if (lm?.balcony && wallTop - F > 4.6) {
        const F2 = F + 2.85;
        mTrim.quad(L(-along, f0, F2), L(along, f0, F2), L(along, f1, F2), L(-along, f1, F2), floorCol, [0, 1, 0]);
        mTrim.quad(L(-along, f0, F2 - 0.14), L(-along, f1, F2 - 0.14), L(along, f1, F2 - 0.14), L(along, f0, F2 - 0.14), TRIM, [0, -1, 0]);
        { const c = L(0, f1 - 0.02, F2 - 0.07); mTrim.box(c[0], c[1], c[2], sdir, along, 0.08, 0.04, TRIM); }
        mRail.quadUV(L(-along, f1 - 0.08, F2), L(along, f1 - 0.08, F2), L(along, f1 - 0.08, F2 + 0.9), L(-along, f1 - 0.08, F2 + 0.9), [0, 0], [along * 4, 0], [along * 4, 1], [0, 1], TRIM, [fdir[0], 0, fdir[1]]);
        { const c = L(0, f1 - 0.08, F2 + 0.92); mTrim.box(c[0], c[1], c[2], sdir, along, 0.03, 0.045, TRIM); }
        for (const sEnd of [-along + 0.08, along - 0.08]) mRail.quadUV(L(sEnd, f0, F2), L(sEnd, f1 - 0.08, F2), L(sEnd, f1 - 0.08, F2 + 0.9), L(sEnd, f0, F2 + 0.9), [0, 0], [pd / 0.5, 0], [pd / 0.5, 1], [0, 1], TRIM, [sdir[0] * Math.sign(sEnd), 0, sdir[1] * Math.sign(sEnd)]);
        platformRect(pc[0], pc[2], sdir[0], sdir[1], along, pd / 2, F2);
      }
      for (const sEnd of opt.columns ? [] : [-along + 0.08, along - 0.08]) {      // retours lateraux
        const q0 = L(sEnd, f0, F), q1 = L(sEnd, f1 - 0.08, F), q2 = L(sEnd, f1 - 0.08, F + 0.82), q3 = L(sEnd, f0, F + 0.82);
        mRail.quadUV(q0, q1, q2, q3, [0, 0], [pd / 0.5, 0], [pd / 0.5, 1], [0, 1], TRIM, [sdir[0] * Math.sign(sEnd), 0, sdir[1] * Math.sign(sEnd)]);
        col.addSegment(q0[0], q0[2], q1[0], q1[2], F - 0.6, F + 0.82);
      }
      // marches centrales
      if (opt.columns) stairs((f) => { const c = L(0, f1 + f, 0); return [c[0], c[2]]; }, sdir, along - 0.05, 0.15, 1, { stone: true });
      else stairs((f) => { const c = L(0, f1 + f, 0); return [c[0], c[2]]; }, sdir, 0.85, 0.15, 1,
        { side: () => { const sg = world.heightAt(...xz(L(2, f1 + 0.5, 0))) >= world.heightAt(...xz(L(-2, f1 + 0.5, 0))) ? 1 : -1; return { P2: (f) => xz(L(sg * f, f1 + 0.52, 0)), sdir: fdir, hw: 0.48, f0: 0 }; } });
    }
    function xz(p) { return [p[0], p[2]]; }
    // colonne toscane : plinthe, tore, fut legerement galbe, astragale, echine et abaque
    function column(x, z, y0, y1, r, dd) {
      const N = 12, pl = 0.1, ab = 0.07;
      mTrim.box(x, y0 + pl / 2, z, dd, r * 1.45, pl / 2, r * 1.45, TRIM); mTrim.box(x, y1 - ab / 2, z, dd, r * 1.42, ab / 2, r * 1.42, TRIM);
      const ring = (ya, yb, ra, rb) => {
        for (let i = 0; i < N; i++) {
          const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
          // normales rayonnantes : le fut parait rond et non a facettes
          const k = mTrim.p.length / 3, sl = (ra - rb) / Math.max(yb - ya, 0.01), nl = Math.hypot(1, sl);
          for (const [aa, rr, yy] of [[a0, ra, ya], [a1, ra, ya], [a1, rb, yb], [a0, rb, yb]]) mTrim._v([x + Math.cos(aa) * rr, yy, z + Math.sin(aa) * rr], [Math.cos(aa) / nl, sl / nl, Math.sin(aa) / nl], aa, yy, TRIM);
          mTrim.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
        }
      };
      ring(y0 + pl, y0 + pl + 0.08, r * 1.32, r * 1.04); ring(y0 + pl + 0.08, y1 - ab - 0.12, r, r * 0.85);
      ring(y1 - ab - 0.12, y1 - ab - 0.08, r * 0.97, r * 0.97); ring(y1 - ab - 0.08, y1 - ab, r * 0.88, r * 1.32);
      col.addSegment(x - r, z, x + r, z, y0 - 0.5, y1); col.addSegment(x, z - r, x, z + r, y0 - 0.5, y1);      // le chat contourne la colonne
    }
    function roofLocalAtL(L, s, f) { const p = L(s, f, 0); const y = roofAt(p[0], p[2]); return isFinite(y) ? y - 0.06 : wallTop; }

    // ---- toit ----
    const up = [0, 1, 0];
    const eaves = [];                                 // aretes d'egout (pour rives et lambrequins)
    if (shape === 'flat') {
      // dalle de beton epaisse qui suit l'emprise et deborde : dessus tache, sous-face, chant enduit avec ses coulures
      const yT = wallTop + 0.16, yS = wallTop - 0.02, mS = bk('block'), np = plan.length, off = [];
      for (let i = 0; i < np; i++) {
        const A = plan[(i + np - 1) % np], B = plan[i], C = plan[(i + 1) % np], l0 = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, l1 = Math.hypot(C[0] - B[0], C[1] - B[1]) || 1;
        const n0 = [(B[1] - A[1]) / l0, -(B[0] - A[0]) / l0], n1 = [(C[1] - B[1]) / l1, -(C[0] - B[0]) / l1], k = o / Math.max(0.4, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
        off.push([B[0] + (n0[0] + n1[0]) * k, B[1] + (n0[1] + n1[1]) * k]);
      }
      const sof = wallCol.clone().multiplyScalar(0.82), edge = wallCol.clone().multiplyScalar(0.9);
      mS.aux = [dirt * 0.55, dirt * 0.6, 0];
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(off.map((p) => new THREE.Vector2(p[0], p[1])), [])) {
        mS.tri([off[i][0], yT, off[i][1]], [off[j][0], yT, off[j][1]], [off[k][0], yT, off[k][1]], hex('#8c8c88'), up, 1.5);
        mCel.tri([off[i][0], yS, off[i][1]], [off[j][0], yS, off[j][1]], [off[k][0], yS, off[k][1]], sof, [0, -1, 0], 2);
      }
      mS.aux = [0, 0, 0];
      for (let i = 0; i < np; i++) {
        const A = off[i], B = off[(i + 1) % np];
        mCel.quad([A[0], yS, A[1]], [B[0], yS, B[1]], [B[0], yT, B[1]], [A[0], yT, A[1]], edge, [B[1] - A[1], 0, -(B[0] - A[0])], 2);
        mCel.last4([dirt * 0.5, 0, 0], [dirt * 0.5, 0, 0], [dirt * 0.9, 0, 0], [dirt * 0.9, 0, 0]);
      }
      // fers en attente aux angles : la maison attend son etage
      if (HI && !small && b.type !== 'roof' && R() < 0.3) for (let i = 0; i < np && i < 6; i++) {
        const B = plan[i], dx = cx - B[0], dz = cz - B[1], l = Math.hypot(dx, dz) || 1, x = B[0] + dx / l * 0.22, z = B[1] + dz / l * 0.22;
        mS.box(x, yT + 0.05, z, [ux, uz], 0.1, 0.05, 0.1, hex('#8c8c88'));
        for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mTrim.beam([x + ex * 0.06, yT + 0.08, z + ez * 0.06], [x + ex * 0.06 + (R() - 0.5) * 0.1, yT + 0.45 + R() * 0.4, z + ez * 0.06 + (R() - 0.5) * 0.1], 0.007, 0.007, hex('#4a2a1a'), false);
      }
    } else if (shape === 'shed') {
      mRoof.quad(W(-a, -bb, yE), W(a, -bb, yE), W(a, bb, yR), W(-a, bb, yR), roofCol, up, 1.12);
      eaves.push([[-a, -bb, yE], [a, -bb, yE]]);
      // pignons et mur haut
      const yH = yE + (yR - yE) * (hv + bb) / (2 * bb), yL = yE + (yR - yE) * (bb - hv) / (2 * bb);
      if (b.type !== 'roof') {
        mWall.quad(W(-hu, hv, wallTop), W(hu, hv, wallTop), W(hu, hv, yH), W(-hu, hv, yH), wallColS, [-uz, 0, ux], wallScale);
        for (const s of [-1, 1]) mWall.tri(W(s * hu, -hv, Math.max(wallTop, yL)), W(s * hu, hv, wallTop), W(s * hu, hv, yH), wallColS, [s * ux, 0, s * uz], wallScale);
      }
    } else {
      const g = shape === 'gable';
      const rr = g ? a : r;
      mRoof.quad(W(-a, -bb, yE), W(a, -bb, yE), W(rr, 0, yR), W(-rr, 0, yR), roofCol, up, 1.12);
      mRoof.quad(W(a, bb, yE), W(-a, bb, yE), W(-rr, 0, yR), W(rr, 0, yR), roofCol, up, 1.12);
      eaves.push([[-a, -bb, yE], [a, -bb, yE]], [[a, bb, yE], [-a, bb, yE]]);
      if (g) {
        const yG = yE + (yR - yE) * (1 - 0 / bb);
        for (const s of [-1, 1]) {
          if (b.type !== 'roof') mWall.tri(W(s * hu, -hv, wallTop), W(s * hu, hv, wallTop), W(s * hu, 0, wallTop + (yR - yE) * hv / bb), wallColS, [s * ux, 0, s * uz], wallScale);
          if (creole && !lm?.noLace) for (const t of [-1, 1]) lace(W(s * a, t * bb, yE), W(s * a, 0, yG), 0.2);
          const gr = (yR - yE) * hv / bb;
          if (HI && central && !small && b.type !== 'roof' && hv > 2.2 && gr > 1.15) {
            const G = (v, y, off) => W(s * (hu + off), v, y), yv = wallTop + gr * 0.3, vh = Math.min(0.36, gr * 0.25), hn = [s * ux, 0, s * uz];
            mTrim.quad(G(-0.31, yv - 0.05, 0.008), G(0.31, yv - 0.05, 0.008), G(0.31, yv + vh + 0.05, 0.008), G(-0.31, yv + vh + 0.05, 0.008), creole ? TRIM : frameCol, hn);
            mLouver.quadUV(G(-0.26, yv, 0.014), G(0.26, yv, 0.014), G(0.26, yv + vh, 0.014), G(-0.26, yv + vh, 0.014), [0, 0], [1, 0], [1, vh / 0.36], [0, vh / 0.36], creole ? TRIM : frameCol, hn);
          }
        }
      } else {
        mRoof.tri(W(a, -bb, yE), W(a, bb, yE), W(r, 0, yR), roofCol, up, 1.12);
        mRoof.tri(W(-a, bb, yE), W(-a, -bb, yE), W(-r, 0, yR), roofCol, up, 1.12);
        eaves.push([[a, -bb, yE], [a, bb, yE]], [[-a, bb, yE], [-a, -bb, yE]]);
      }
      // faitiere et aretiers : bandes de tole pliee a cheval sur les deux versants
      if (rr > 0.2) cap(-rr, 0, rr, 0);
      if (!g && HI) for (const su of [-1, 1]) for (const sv of [-1, 1]) cap(su * a, sv * bb, su * r, 0);
      // planches de rive des pignons
      if (g) for (const su of [-1, 1]) for (const sv of [-1, 1]) mTrim.beam(W(su * a, sv * bb, yE - 0.085), W(su * a, 0, yR - 0.085), 0.018, 0.085, fasciaCol, true);
    }
    if (shape === 'shed') {
      for (const su of [-1, 1]) mTrim.beam(W(su * a, -bb, yE - 0.085), W(su * a, bb, yR - 0.085), 0.018, 0.085, fasciaCol, true);
      mTrim.beam(W(-a, bb, yR - 0.085), W(a, bb, yR - 0.085), 0.018, 0.085, fasciaCol, true);
    }
    function cap(u0, v0, u1, v1, w = 0.15) {
      const du = u1 - u0, dv = v1 - v0, l = Math.hypot(du, dv) || 1, pu = -dv / l * w, pv = du / l * w;
      const rl = (u, v) => roofLocal(Math.max(-a, Math.min(a, u)), Math.max(-bb, Math.min(bb, v)));
      const C = (u, v) => W(u, v, rl(u, v) + 0.055), E = (u, v, sg) => W(u + pu * sg, v + pv * sg, rl(u + pu * sg, v + pv * sg) + 0.02);
      const cc = roofCol.clone().multiplyScalar(0.86);
      for (const sg of [-1, 1]) mRoof.quad(E(u0, v0, sg), E(u1, v1, sg), C(u1, v1), C(u0, v0), cc, up, 1.12);
    }
    // ---- ailes : toit a deux pans dont le faitage vient mourir dans le toit principal ----
    let ext = Math.hypot(a, bb);
    for (const w of wings) {
      if (shape !== 'gable' && shape !== 'hip') break;
      const pr = [w.u1 - hu, -hu - w.u0, w.v1 - hv, -hv - w.v0], k = pr.indexOf(Math.max(...pr));
      if (pr[k] < 1.2) continue;
      const alongU = k < 2, sg = k % 2 === 0 ? 1 : -1;
      const e = alongU ? [sg, 0] : [0, sg], f = alongU ? [0, 1] : [1, 0];
      const hw = alongU ? (w.v1 - w.v0) / 2 : (w.u1 - w.u0) / 2, mid = alongU ? (w.v0 + w.v1) / 2 : (w.u0 + w.u1) / 2;
      const c0 = alongU ? [sg * Math.max(0, hu - bb), mid] : [mid, 0];
      const len = (alongU ? (sg > 0 ? w.u1 : -w.u0) : (sg > 0 ? w.v1 : -w.v0)) - (alongU ? Math.abs(c0[0]) : 0);
      const ww = hw + o, T = len + o, yW = Math.min(yR, yE + (yR - yE) / bb * ww);
      const Pw = (t, q, y) => W(c0[0] + e[0] * t + f[0] * q, c0[1] + e[1] * t + f[1] * q, y);
      for (const q of [-1, 1]) {
        mRoof.quad(Pw(0, q * ww, yE), Pw(T, q * ww, yE), Pw(T, 0, yW), Pw(0, 0, yW), roofCol, up, 1.12);
        mTrim.quad(Pw(0, q * ww, yE - 0.16), Pw(T, q * ww, yE - 0.16), Pw(T, q * ww, yE), Pw(0, q * ww, yE), fasciaCol, [(alongU ? -uz : ux) * q, 0, (alongU ? ux : uz) * q]);
        mTrim.beam(Pw(T, q * ww, yE - 0.085), Pw(T, 0, yW - 0.085), 0.018, 0.085, fasciaCol, true);
        const sl = (yW - yE) / ww * 0.15;
        mRoof.quad(Pw(0, q * 0.15, yW - sl + 0.02), Pw(T, q * 0.15, yW - sl + 0.02), Pw(T, 0, yW + 0.055), Pw(0, 0, yW + 0.055), roofCol.clone().multiplyScalar(0.86), up, 1.12);
        if (gutters) mTrim.beam(Pw(Math.max(0, T - pr[k] - o), q * (ww + 0.06), yE - 0.035), Pw(T, q * (ww + 0.06), yE - 0.035), 0.055, 0.04, gutCol, true);
      }
      { const d0 = Pw(len, 0, 0), d1 = Pw(len + 1, 0, 0); mWall.aux = [dirt * 0.35, 0, 0]; mWall.tri(Pw(len, -hw, wallTop), Pw(len, hw, wallTop), Pw(len, 0, wallTop + (yW - yE) * hw / ww), wallColS, [d1[0] - d0[0], 0, d1[2] - d0[2]], wallScale); mWall.aux = wm === 'roof' ? roofAux : [0, 0, 0]; }
      wingRoofs.push((u, v) => {
        const du = u - c0[0], dv = v - c0[1], t = du * e[0] + dv * e[1], q = Math.abs(du * f[0] + dv * f[1]);
        return t >= 0 && t <= T && q <= ww ? yE + (yW - yE) * (1 - q / ww) : -Infinity;
      });
      ext = Math.max(ext, Math.hypot(Math.abs(c0[0]) + T + ww, Math.abs(c0[1]) + T + ww));
    }
    // gouttieres pendantes et descentes
    if (gutters) {
      let pipes = 0;
      for (const [p, q] of eaves) {
        const mx = (p[0] + q[0]) / 2, mv = (p[1] + q[1]) / 2, ou = Math.abs(mx) > 0.01 ? Math.sign(mx) : 0, ov = Math.abs(mv) > 0.01 ? Math.sign(mv) : 0;
        if (ou === 0 && ov === 0) continue;
        const g0 = W(p[0] + ou * 0.06, p[1] + ov * 0.06, p[2] - 0.035), g1 = W(q[0] + ou * 0.06, q[1] + ov * 0.06, q[2] - 0.035);
        mTrim.beam(g0, g1, 0.055, 0.04, gutCol, true);
        if (!ov || pipes >= 2) continue;            // descentes sur les longs pans seulement
        for (const su of R() < 0.5 ? [-1, 1] : [1, -1]) {
          const cw = W(su * hu, ov * hv, 0);
          if (!plan.some((v) => Math.hypot(v[0] - cw[0], v[1] - cw[2]) < 0.8)) continue;
          const uP = su * (hu - 0.28), top = W(uP, ov * (bb + 0.06), yE - 0.08), wl = W(uP, ov * (hv + 0.07), yE - 0.08 - Math.max(0.25, (bb - hv) * 0.8));
          const gy = world.heightAt(wl[0], wl[2]);
          mTrim.beam(top, wl, 0.034, 0.034, gutCol, false);
          mTrim.beam(wl, [wl[0], gy + 0.12, wl[2]], 0.034, 0.034, gutCol, false);
          const sh = W(uP, ov * (hv + 0.24), 0);
          mTrim.beam([wl[0], gy + 0.14, wl[2]], [sh[0], gy + 0.05, sh[2]], 0.034, 0.034, gutCol, true);
          pipes++; break;
        }
      }
    }
    // chauffe-eau solaire sur le versant le mieux expose (maisons recentes)
    if (HI && !creole && !small && !lm && b.type !== 'roof' && (shape === 'gable' || shape === 'hip') && bb > 2.6 && R() < 0.22) {
      const rr = shape === 'gable' ? a : r, sv = ux > 0 ? -1 : 1;
      if (rr > 1.6) {
        const uc = (R() - 0.5) * (rr - 1.4), vc = sv * bb * 0.52, Pn = (u, v, lift) => W(u, v, roofLocal(u, v) + lift);
        mGlass.quadUV(Pn(uc - 1, vc + sv * 0.55, 0.09), Pn(uc + 1, vc + sv * 0.55, 0.09), Pn(uc + 1, vc - sv * 0.55, 0.09), Pn(uc - 1, vc - sv * 0.55, 0.09), [0.01, 0.9], [0.2, 0.9], [0.2, 0.98], [0.01, 0.98], hex('#3a4a66'), up);
        for (const e of [-1, 1]) mTrim.beam(Pn(uc + e, vc + sv * 0.55, 0.05), Pn(uc + e, vc - sv * 0.55, 0.05), 0.025, 0.05, hex('#b9bcc0'), true);
        mTrim.beam(Pn(uc - 0.8, vc - sv * 0.72, 0.24), Pn(uc + 0.8, vc - sv * 0.72, 0.24), 0.2, 0.2, hex('#dcdcd8'), true);
      }
    }
    for (const [p, q] of eaves) {
      const P0 = W(p[0], p[1], p[2]), P1 = W(q[0], q[1], q[2]);
      // planche de rive
      const m = [(P0[0] + P1[0]) / 2 - cx, 0, (P0[2] + P1[2]) / 2 - cz];
      mTrim.quad([P0[0], P0[1] - 0.16, P0[2]], [P1[0], P1[1] - 0.16, P1[2]], P1, P0, fasciaCol, m);
      if (creole && !lm?.noLace) lace(P0, P1, 0.14);
      // abouts de chevrons visibles sous le debord (on les voit d'en bas, a hauteur de chat)
      if (HI && central && !small && b.type !== 'roof' && o > 0.3) {
        const du = q[0] - p[0], dv = q[1] - p[1], len = Math.hypot(du, dv), alongU = Math.abs(du) > Math.abs(dv);
        const inU = alongU ? 0 : -Math.sign(p[0]), inV = alongU ? -Math.sign(p[1]) : 0;
        const slope = shape === 'shed' ? (yR - yE) / (2 * bb) : alongU ? (yR - yE) / bb : (yR - yE) / Math.max(a - r, 0.01);
        const nR = Math.max(2, Math.round(len / 1.1)), rc = creole ? TRIM.clone().multiplyScalar(0.92) : hex('#8d8072'), hw = 0.024 / len;
        for (let k = 0; k <= nR; k++) {
          const f = 0.02 + 0.96 * k / nR;
          // trois faces seulement (dessous et joues) : le dessus est contre la tole
          const C = (side, far, low) => W(p[0] + du * (f + side * hw) + inU * (far ? o + 0.04 : 0.02), p[1] + dv * (f + side * hw) + inV * (far ? o + 0.04 : 0.02), yE - (low ? 0.115 : 0.03) + slope * (far ? o + 0.04 : 0.02));
          mTrim.quad(C(-1, 0, 1), C(1, 0, 1), C(1, 1, 1), C(-1, 1, 1), rc, [0, -1, 0]);
          for (const sd of [-1, 1]) mTrim.quad(C(sd, 0, 1), C(sd, 1, 1), C(sd, 1, 0), C(sd, 0, 0), rc, [(du * ux - dv * uz) * sd, 0, (du * uz + dv * ux) * sd]);
        }
      }
    }
    function lace(P0, P1, drop) {
      const L = Math.hypot(P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]), hgt = 0.26, y0 = P0[1] - drop, y1 = P1[1] - drop;
      mLace.quadUV([P0[0], y0 - hgt, P0[2]], [P1[0], y1 - hgt, P1[2]], [P1[0], y1, P1[2]], [P0[0], y0, P0[2]], [0, 0], [L / 0.62, 0], [L / 0.62, 1], [0, 1], TRIM, [P0[0] + P1[0] - 2 * cx, 0, P0[2] + P1[2] - 2 * cz]);
    }
    // plateforme du toit (le chat peut y grimper)
    col.addPlatform(cx - ext, cz - ext, cx + ext, cz + ext, roofAt);
    return { b, cx, cz, creole, landmark: lm?.name, wallTop, yR, F, roofAt, front: porch ? porch.L(0, porch.depth + 1.5, 0) : null, style: { roofCol, wallCol, shutCol, wm, fasciaCol, roofKind, age }, parts: b.parent ? b.nparts : 1 };
  }

  // Petite emprise octogonale : pavillon de jardin ouvert (soubassement de basalte, poteaux, garde-corps, lambrequin, toit pointu de tole)
  function pavilion(b) {
    const R = rng(b.id), P = b.p, n = P.length; let cx = 0, cz = 0; for (const [x, z] of P) { cx += x; cz += z; } cx /= n; cz /= n;
    const bk = (m) => { const q = bucket(cx, cz, m); q.aux2 = [0.5, R()]; q.aux = [0, 0, 0]; return q; };
    const mBase = bk('base'), mTrim = bk('trim'), mRoof = bk('roof'), mWood = bk('wood'), mLace = bk('lace'), mRail = bk('rail');
    const F = b.gmax + 0.3, yE = F + 2.3, rad = Math.hypot(P[0][0] - cx, P[0][1] - cz), yR = yE + rad * 0.85, o = 0.32, up = [0, 1, 0];
    const roofCol = fadeRoof(deepRed(roofTint(b.roof, R)), b.roof, R), baseCol = hex('#808085'), floorCol = hex('#8f7f6a');
    mRoof.aux = [0.25 + 0.3 * R(), R(), 0.5];
    const out = (q, k) => [cx + (q[0] - cx) * k, cz + (q[1] - cz) * k], kE = 1 + o / rad;
    let door = 0, bd = 1e9;
    for (let i = 0; i < n; i++) { const A = P[i], B = P[(i + 1) % n], d = roadDist((A[0] + B[0]) / 2, (A[1] + B[1]) / 2) + (world.heightAt(...out([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], 1.5)) > F + 0.2 ? 50 : 0); if (d < bd) { bd = d; door = i; } }
    for (let i = 0; i < n; i++) {
      const A = P[i], B = P[(i + 1) % n], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, t = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], hint = [(A[0] + B[0]) / 2 - cx, 0, (A[1] + B[1]) / 2 - cz];
      const gA = Math.min(world.heightAt(A[0], A[1]), F) - 0.5, gB = Math.min(world.heightAt(B[0], B[1]), F) - 0.5;
      mBase.quad([A[0], gA, A[1]], [B[0], gB, B[1]], [B[0], F, B[1]], [A[0], F, A[1]], baseCol, hint, 1.6); mBase.last4([0, 0.9, 0], [0, 0.9, L], [0, 0.3, L], [0, 0.3, 0]);
      mWood.tri([cx, F, cz], [A[0], F, A[1]], [B[0], F, B[1]], floorCol, up, 1.8);
      mTrim.box(A[0] + (cx - A[0]) * 0.04, (F + yE) / 2, A[1] + (cz - A[1]) * 0.04, t, 0.05, (yE - F) / 2, 0.05, TRIM);
      mTrim.beam([A[0], yE - 0.06, A[1]], [B[0], yE - 0.06, B[1]], 0.04, 0.06, TRIM, false);
      if (i !== door) {
        mRail.quadUV([A[0], F, A[1]], [B[0], F, B[1]], [B[0], F + 0.82, B[1]], [A[0], F + 0.82, A[1]], [0, 0], [L / 0.5, 0], [L / 0.5, 1], [0, 1], TRIM, hint);
        mTrim.beam([A[0], F + 0.84, A[1]], [B[0], F + 0.84, B[1]], 0.035, 0.025, TRIM, false);
        col.addSegment(A[0], A[1], B[0], B[1], F - 0.6, F + 0.82);
      } else {
        const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], nx = hint[0] / (Math.hypot(hint[0], hint[2]) || 1), nz = hint[2] / (Math.hypot(hint[0], hint[2]) || 1);
        for (let k = 0; k < 2; k++) { const top = F - (k + 1) * 0.15, x = m[0] + nx * (0.16 + k * 0.29), z = m[1] + nz * (0.16 + k * 0.29), g = Math.min(world.heightAt(x, z), top - 0.05), hy = (top - g) / 2 + 0.2; mBase.box(x, top - hy, z, t, Math.min(0.6, L / 2), hy, 0.15, baseCol, 1.6); platformRect(x, z, t[0], t[1], Math.min(0.6, L / 2), 0.15, top); }
      }
      const E0 = out(A, kE), E1 = out(B, kE);
      mRoof.tri([E0[0], yE, E0[1]], [E1[0], yE, E1[1]], [cx, yR, cz], roofCol, up, 1.12);
      mTrim.quad([E0[0], yE - 0.13, E0[1]], [E1[0], yE - 0.13, E1[1]], [E1[0], yE, E1[1]], [E0[0], yE, E0[1]], TRIM, hint);
      mLace.quadUV([E0[0], yE - 0.39, E0[1]], [E1[0], yE - 0.39, E1[1]], [E1[0], yE - 0.13, E1[1]], [E0[0], yE - 0.13, E0[1]], [0, 0], [L * kE / 0.62, 0], [L * kE / 0.62, 1], [0, 1], TRIM, hint);
    }
    mTrim.beam([cx, yR - 0.05, cz], [cx, yR + 0.55, cz], 0.02, 0.02, hex('#3a3b3e'), true);      // epi de faitage
    const roofAt = (x, z) => { const d = Math.hypot(x - cx, z - cz), re = rad * kE * 0.95; return d > re ? -Infinity : yE + (yR - yE) * (1 - d / re); };
    col.addPlatform(cx - rad - o, cz - rad - o, cx + rad + o, cz + rad + o, roofAt);
    col.addPlatform(cx - rad, cz - rad, cx + rad, cz + rad, (x, z) => Math.hypot(x - cx, z - cz) < rad * 0.93 ? F : -Infinity);
    return { b, cx, cz, creole: false, landmark: undefined, wallTop: yE, yR, F, roofAt, front: null, style: { roofCol, wallCol: TRIM.clone(), shutCol: TRIM.clone(), wm: 'wood', fasciaCol: TRIM.clone(), roofKind: 'roof', age: 0.5 }, parts: 1 };
  }

  function platformRect(px, pz, tx, tz, hs, hf, top) {
    const e = Math.hypot(hs, hf);
    col.addPlatform(px - e, pz - e, px + e, pz + e, (x, z) => {
      const s = (x - px) * tx + (z - pz) * tz, f = -(x - px) * tz + (z - pz) * tx;
      return Math.abs(s) <= hs && Math.abs(f) <= hf ? top : -Infinity;
    });
  }

  // ---- assemble les maillages par dalle ----
  const group = new THREE.Group(); group.name = 'buildings';
  for (const t of tiles.values()) for (const m in t) {
    const g = t[m].geometry(); if (!g) continue;
    const mesh = new THREE.Mesh(g, mats[m]);
    mesh.castShadow = m !== 'glass'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  tiles.clear();
  scene.add(group);
  ctx.buildings = list;
  return { list };
}

// tole rouge : sous le soleil et le tone mapping filmique un rouge moyen sort rose saumon ; on le garde sombre et sature (rouge sang-de-boeuf des toles peintes)
function deepRed(c) {
  const h = {}; c.getHSL(h, THREE.SRGBColorSpace);
  if ((h.h < 0.07 || h.h > 0.94) && h.s > 0.3) { satur(c, 1.05).multiplyScalar(0.52); c.b *= 0.85; }
  return c;
}
// Tole rouge passee : plus la couleur vue du ciel est pale, plus la peinture a farine ; quelques toits virent au brun rouille ou au gris
function fadeRoof(c, h, R) {
  const o = {}, k = {}; hex(h).getHSL(o, THREE.SRGBColorSpace); c.getHSL(k, THREE.SRGBColorSpace);
  if (!((k.h < 0.07 || k.h > 0.94) && k.s > 0.3)) return c;
  const f = Math.max(0.08, Math.min(0.85, 0.95 - o.s * 1.5 + (R() - 0.5) * 0.5)), l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722, u = R();
  return c.lerp(u < 0.6 ? new THREE.Color(l * 2.3, l * 1.6, l * 1.4) : u < 0.86 ? new THREE.Color(l * 2.0, l * 1.3, l * 0.95) : new THREE.Color(l * 1.7, l * 1.75, l * 1.8), f);
}
// Decoupe une emprise (en coordonnees locales) en rectangles : le plus grand rectangle inscrit, puis les suivants ;
// les cellules restantes proches sont rattachees au rectangle voisin, qui s'agrandit pour les couvrir
function decompose(Q, u0, u1, v0, v1, area) {
  const g = 0.5, nx = Math.ceil((u1 - u0) / g), ny = Math.ceil((v1 - v0) / g);
  if (nx < 4 || ny < 4 || nx * ny > 40000) return [];
  const inside = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = u0 + (i + 0.5) * g, y = v0 + (j + 0.5) * g; let c = 0;
    for (let k = 0, l = Q.length - 1; k < Q.length; l = k++) { const [xa, ya] = Q[k], [xb, yb] = Q[l]; if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) c ^= 1; }
    inside[j * nx + i] = c;
  }
  const rects = [];
  for (let it = 0; it < 4; it++) {
    const h = new Int32Array(nx); let best = null;
    for (let j = 0; j < ny; j++) {
      const st = [];
      for (let i = 0; i <= nx; i++) {
        if (i < nx) h[i] = inside[j * nx + i] ? h[i] + 1 : 0;
        const cur = i < nx ? h[i] : 0; let start = i;
        while (st.length && st[st.length - 1][1] > cur) { const [si, sh] = st.pop(), ar = sh * (i - si); if (!best || ar > best.ar) best = { ar, i0: si, i1: i, j0: j - sh + 1, j1: j + 1 }; start = si; }
        st.push([start, cur]);
      }
    }
    if (!best) break;
    const w = (best.i1 - best.i0) * g, d = (best.j1 - best.j0) * g;
    if (it > 0 && (w * d < Math.max(9, area * 0.08) || Math.min(w, d) < 2.5)) break;
    rects.push(best);
    for (let j = best.j0; j < best.j1; j++) for (let i = best.i0; i < best.i1; i++) inside[j * nx + i] = 0;
  }
  if (rects.length < 2) return [];
  const grown = rects.map((q) => ({ ...q }));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!inside[j * nx + i]) continue;
    let bd = 5, bk = -1;
    rects.forEach((q, k) => { const d = Math.max(q.i0 - i, i - q.i1 + 1, q.j0 - j, j - q.j1 + 1, 0); if (d < bd) { bd = d; bk = k; } });
    if (bk >= 0) { const q = grown[bk]; q.i0 = Math.min(q.i0, i); q.i1 = Math.max(q.i1, i + 1); q.j0 = Math.min(q.j0, j); q.j1 = Math.max(q.j1, j + 1); }
  }
  return grown.map((q) => ({ u0: u0 + q.i0 * g, u1: u0 + q.i1 * g, v0: v0 + q.j0 * g, v1: v0 + q.j1 * g }));
}
function isRegular(P) {      // octogone a peu pres regulier
  let cx = 0, cz = 0; for (const [x, z] of P) { cx += x; cz += z; } cx /= P.length; cz /= P.length;
  const r = P.map(([x, z]) => Math.hypot(x - cx, z - cz)), m = r.reduce((a, v) => a + v, 0) / r.length;
  return r.every((v) => Math.abs(v - m) < m * 0.22);
}
function inPoly(P, x, z) { let c = false; for (let k = 0, l = P.length - 1; k < P.length; l = k++) { const [xa, za] = P[k], [xb, zb] = P[l]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c; }
// Grande emprise (hotel, restaurant, longere) : decoupee en corps rectangulaires de 12 m de portee au plus,
// chacun bati comme une maison (son toit, son plancher cale sur le terrain sous lui), tous de la meme facture
function partsOf(b, lm, world) {
  if (lm?.parts) {
    const [ox, oz] = lm.frame.o, [ax, az] = lm.frame.u, Wd = (u, v) => [ox + u * ax - v * az, oz + u * az + v * ax];
    const polys = lm.parts.map((q) => { const [e0, e1] = q.ax, f = [-e1, e0]; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => Wd(q.c[0] + e0 * q.h[0] * i + f[0] * q.h[1] * j, q.c[1] + e1 * q.h[0] * i + f[1] * q.h[1] * j)); });
    return lm.parts.map((q, k) => {
      const p = polys[k], c = Wd(q.c[0], q.c[1]), a0 = Wd(q.c[0] + q.ax[0], q.c[1] + q.ax[1]), fr = Wd(q.c[0] + q.front[0] * 40, q.c[1] + q.front[1] * 40);
      return { ...b, p, area: 4 * q.h[0] * q.h[1], axis: [a0[0] - c[0], a0[1] - c[1]], eave: q.eave, ridge: q.eave + 2, shape: q.shape, seed: b.id + (k + 1) * 7919, part: k, nparts: lm.parts.length, parent: b,
        sibs: polys.filter((_, j) => j !== k), opt: { ...q, faceTo: fr } };
    });
  }
  if (lm?.church || lm?.eave || b.area <= 240 || ['roof', 'ruins', 'hut', 'container', 'greenhouse', 'church', 'kiosk'].includes(b.type)) return [b];
  const P = b.p, n = P.length, [ux, uz] = b.axis;
  let cx = 0, cz = 0; for (const [x, z] of P) { cx += x; cz += z; } cx /= n; cz /= n;
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  const Q = P.map(([x, z]) => [(x - cx) * ux + (z - cz) * uz, -(x - cx) * uz + (z - cz) * ux]);
  for (const [u, v] of Q) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const rect = b.area / ((u1 - u0) * (v1 - v0));
  let rects = rect < 0.9 ? decompose(Q, u0, u1, v0, v1, b.area) : [];
  if (rects.length < 2) { if (rect < 0.86) return [b]; rects = [{ u0, u1, v0, v1 }]; }
  const out = [];
  for (const q of rects) {
    const du = q.u1 - q.u0, dv = q.v1 - q.v0, alongU = du >= dv, long = Math.max(du, dv), short = Math.min(du, dv);
    const nS = short > 13.5 ? 2 : 1, nL = long > 21 ? Math.round(long / 11.5) : 1;
    for (let i = 0; i < nL; i++) for (let j = 0; j < nS; j++) {
      const l0 = i / nL, l1 = (i + 1) / nL, s0 = j / nS, s1 = (j + 1) / nS;
      out.push(alongU ? { u0: q.u0 + du * l0, u1: q.u0 + du * l1, v0: q.v0 + dv * s0, v1: q.v0 + dv * s1, alongU } : { u0: q.u0 + du * s0, u1: q.u0 + du * s1, v0: q.v0 + dv * l0, v1: q.v0 + dv * l1, alongU });
    }
  }
  if (out.length < 2) return [b];
  const W = (u, v) => [cx + u * ux - v * uz, cz + u * uz + v * ux];
  return out.map((q, k) => {
    const p = [W(q.u0, q.v0), W(q.u1, q.v0), W(q.u1, q.v1), W(q.u0, q.v1)];
    let g = 1e9, gmax = -1e9;
    for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) { const w = W(q.u0 + (q.u1 - q.u0) * i / 2, q.v0 + (q.v1 - q.v0) * j / 2), h = world.heightAt(w[0], w[1]); g = Math.min(g, h); gmax = Math.max(gmax, h); }
    const dh = k % 2 && b.eave > 2.7 ? 0.32 : 0;      // un corps sur deux un peu plus bas : la ligne de toit se brise
    return { ...b, p, area: (q.u1 - q.u0) * (q.v1 - q.v0), axis: q.alongU ? [ux, uz] : [-uz, ux], g, gmax, eave: b.eave - dh, ridge: b.ridge - dh, shape: b.shape === 'shed' ? 'gable' : b.shape, seed: b.id + (k + 1) * 7919, part: k, nparts: out.length, parent: b };
  }).map((q, k, all) => ({ ...q, sibs: all.filter((_, j) => j !== k).map((o) => o.p) }));
}
function area2(q) { let s = 0; for (let i = 0; i < q.length; i++) s += q[i][0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * q[i][1]; return s; }

// La couleur vue du ciel est delavee et ombree : on la ramene vers une teinte de tole plausible
function roofTint(h, R) {
  const c = hex(h), hsl = {}; c.getHSL(hsl, THREE.SRGBColorSpace);
  // Classify photographic colours in sRGB, then blend colours in linear light.
  const red = hsl.h < 0.09 || hsl.h > 0.92;
  const reference = hsl.s > 0.15 && red ? '#9c3226' : hsl.s > 0.2 ? '#4b6c58' : hsl.l > 0.6 ? '#b8bec2' : '#6f7c88';
  const mixed = c.lerp(hex(reference), red && hsl.s > 0.15 ? 0.7 : 0.48);
  return (red && hsl.s > 0.15 ? satur(mixed, 1.2).multiplyScalar(0.66 + R() * 0.14) : mixed.multiplyScalar(0.86 + R() * 0.16));
}
// renforce la saturation : le soleil fort et le tone mapping delavent les toles rouges en rose
function satur(c, k) { const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; c.r = Math.max(0, l + (c.r - l) * k); c.g = Math.max(0, l + (c.g - l) * k); c.b = Math.max(0, l + (c.b - l) * k); return c; }
