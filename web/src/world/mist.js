import * as THREE from 'three';
import { rng } from './mesher.js';

// Nuages accroches aux cretes des remparts du cirque (cumulus de pente, typiques de Salazie en matinee).
// Uniquement en altitude, loin du village : aucun voile bas, aucune brume sur les rues.

// bruit de valeur lisse + fbm, pour dessiner les textures de nuage
function makeNoise(seed) {
  const R = rng(seed), P = new Float32Array(4096);
  for (let i = 0; i < 4096; i++) P[i] = R();
  const at = (x, y) => P[((x & 63) + (y & 63) * 64)];
  const val = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  return (x, y, oct = 5) => { let s = 0, a = 0.5, f = 1, n = 0; for (let o = 0; o < oct; o++) { s += val(x * f, y * f) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; };
}
const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// Un cumulus vu de loin : contour bourgeonnant net (chou-fleur), base plate gris-bleu, relief eclaire par
// le haut. Le relief vient de la pente de la densite (comme une carte de hauteur), pas d'un simple degrade.
function cloudTexture(seed) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data, fbm = makeNoise(seed);
  const ox = seed * 17.3, oy = seed * 9.1;
  const bil = (x, y) => { let s = 0, a = 0.5, f = 1, n = 0; for (let o = 0; o < 4; o++) { s += Math.abs(2 * fbm(x * f + o * 7.1, y * f - o * 3.7, 1) - 1) * a; n += a; a *= 0.5; f *= 2.1; } return s / n; };
  const dens = (u, v) => {
    const vv = v > 0.18 ? 0.18 + (v - 0.18) * 2.6 : v * 1.15;    // base aplatie
    const r = Math.sqrt(u * u * 0.8 + vv * vv);
    return (1 - r) + (fbm(u * 2.2 + ox, v * 2.2 + oy, 4) - 0.5) * 0.95 + (bil(u * 3.4 + oy, v * 3.4 + ox) - 0.42) * 0.42;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / (N - 1) * 2 - 1, v = j / (N - 1) * 2 - 1;      // v > 0 : bas de l'image
    const dn = dens(u, v), up = dens(u + 0.012, v - 0.05);       // vers la lumiere (haut, un peu de cote)
    const edge = Math.min(1 - Math.abs(u), 1 - Math.abs(v));    // aucun bord net au cadre
    const a = sstep(0.3, 0.46, dn) * sstep(0, 0.14, edge);
    const relief = sstep(-0.06, 0.07, dn - up);                  // bosses tournees vers le haut : claires
    const thick = sstep(0.4, 1.0, dn);
    const base = sstep(-0.25, 0.35, v);                          // dessous a l'ombre
    const k = Math.min(Math.max(0.38 + relief * 0.62 - base * (0.35 + 0.3 * thick) + (1 - thick) * 0.18, 0), 1);
    const o = (j * N + i) * 4;
    d[o] = 132 + 123 * k; d[o + 1] = 146 + 107 * k; d[o + 2] = 172 + 78 * k; d[o + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function buildMist(world, scene) {
  const LOW = !!globalThis.__LOWQ, R = rng(11), group = new THREE.Group(); group.name = 'mist';
  const texs = (LOW ? [1, 2, 3] : [1, 2, 3, 4]).map(cloudTexture);
  const items = [];
  const hAt = (x, z) => (Math.abs(x) < world.mid.size / 2 - 50 && Math.abs(z) < world.mid.size / 2 - 50 ? world.ringAt(world.mid, x, z) : world.ringAt(world.far, x, z));
  const add = (x, y, z, w, h, op, lum) => {
    const m = new THREE.SpriteMaterial({ map: texs[(R() * texs.length) | 0], transparent: true, depthWrite: false, fog: true, opacity: op, color: new THREE.Color(1.12 * lum, 1.1 * lum, 1.07 * lum) });
    m.rotation = (R() - 0.5) * 0.1;
    const s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.set(w * (R() < 0.5 ? -1 : 1), h, 1); s.renderOrder = 5;
    s.userData.treatAsOpaque = true;                       // ignore par l'occlusion ambiante
    group.add(s); items.push({ s, x, z, ph: R() * 6.28, op, sp: 0.6 + R() * 0.8 });
  };
  // Le long de chaque azimut, on cherche la crete (point le plus haut du rempart) et on y accroche un banc
  // fait de plusieurs petits cumulus qui se chevauchent (jamais une seule grande tache blanche) ; par
  // paquets, avec des trouees : les remparts doivent rester lisibles.
  const fbm = makeNoise(77), lim = world.far.size / 2 - 300;
  const NA = LOW ? 36 : 64;
  for (let k = 0; k < NA; k++) {
    const a = (k + R() * 0.6) / NA * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const cover = fbm(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7 + 5, 3);
    if (cover < 0.4) continue;                              // trouee de ciel clair
    let best = 0, bd = 0;
    for (let dd = 1500; dd < 9000; dd += 120) {
      const x = ca * dd, z = sa * dd; if (Math.abs(x) > lim || Math.abs(z) > lim) break;
      const y = hAt(x, z); if (y > best + 25) { best = y; bd = dd; }
    }
    if (best < 1350) continue;                              // seulement les hauts remparts (village a 930 m)
    const n = (LOW ? 3 : 4) + ((R() * 4) | 0), w0 = (300 + R() * 260) * (0.75 + cover * 0.6) * (0.6 + bd / 6000);
    for (let i = 0; i < n; i++) {
      // etales le long de la crete (tangente) ; les plus bas sont plus sombres
      const tan = (i - (n - 1) / 2) * w0 * 0.55 + (R() - 0.5) * w0 * 0.4, rad = bd + 60 + R() * 420;
      const x = ca * rad - sa * tan, z = sa * rad + ca * tan, up = R();
      const w = w0 * (0.75 + R() * 0.6), h = w * (0.5 + R() * 0.14);
      // toujours derriere la crete et a sa hauteur : le nuage depasse sur le ciel, jamais plaque sur un versant
      // (une tache blanche sur une pente se lit comme de la neige)
      const y = Math.max(hAt(x, z), best - 60) + h * (0.05 + up * 0.36);
      add(x, y, z, w, h, 0.86 + R() * 0.12, 0.9 + up * 0.14);
    }
  }
  scene.add(group);
  return {
    group,
    update(dt, t) {
      // derive tres lente (alize) et respiration de l'opacite
      for (const it of items) {
        it.s.position.x = it.x + Math.sin(t * 0.012 * it.sp + it.ph) * 60;
        it.s.position.z = it.z + Math.cos(t * 0.009 * it.sp + it.ph) * 45;
        it.s.material.opacity = it.op * (0.9 + 0.1 * Math.sin(t * 0.04 * it.sp + it.ph));
      }
    },
  };
}
