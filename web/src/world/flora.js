// Flore des Hauts de Salazie, generee en geometrie (pas de modele importe) :
//   fanjan (Cyathea, fougere arborescente), tamarin des Hauts (Acacia heterophylla), mahot (Dombeya),
//   calumet (Nastus borbonicus, bambou endemique), fleurs jaunes (Hypericum lanceolatum), palmiste rouge (Acanthophoenix rubra),
//   grands feuillus du village, et plantes des jardins creoles (bananier, hortensia, arum, azalee, geranium en pot, chouchou sur treille).
// Le feuillage est fait de « cartes » : rubans textures (rameaux entiers decoupes par l'alpha) aux normales arrondies,
// ce qui donne un houppier dense et doux pour tres peu de triangles.
// Chaque espece = { parts: [{geo, mat}], height, radius } compatible avec le systeme d'instances de vegetation.js.
import * as THREE from 'three';
import { pbr, surfaceDetail, loadImage, texPath, avgColor } from '../assets.js';
import { rng } from './mesher.js';

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const AC = 4;   // atlas de feuillage : 4 x 4 cases
export const CELL = { broad: 0, conifer: 1, narrow: 2, small: 3, yellow: 4, fern: 5, palm: 6, banana: 7, hydrangea: 8, heart: 9, geranium: 10, bamboo: 11, umbel: 12, azalea: 13, bush: 14, arum: 15 };

class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; this.i = []; }
  vert(p, n, c, u = 0, v = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.uv.push(u, v); return this.p.length / 3 - 1; }
  // ruban texture le long d'une polyligne (carte de feuillage, fronde) : 3 sommets en travers, plie en V
  // nOut = normale « arrondie » (du coeur du houppier vers l'exterieur) melangee a celle de la carte
  strip(pts, wid, cell, c, nOut = null, fold = 0.1, roll = 0, c1 = c) {
    const cx = cell % AC, cy = (cell / AC) | 0, n = pts.length, rows = [];
    for (let k = 0; k < n; k++) {
      const t = pts[Math.min(k + 1, n - 1)].clone().sub(pts[Math.max(k - 1, 0)]).normalize();
      const s = V().crossVectors(t, UP); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize();
      if (roll) s.applyAxisAngle(t, roll);
      const nr = V().crossVectors(s, t).normalize();
      const f = k / (n - 1), w = (typeof wid === 'function' ? wid(f) : wid) / 2;
      const nn = nOut ? nr.clone().multiplyScalar(nr.dot(nOut) < 0 ? -0.4 : 0.4).add(nOut).normalize() : nr.clone().multiplyScalar(nr.y < 0 ? -0.6 : 0.6).add(V(0, 0.55, 0)).normalize();
      const cc = c.clone().lerp(c1, f), v = (cy + 1 - (0.012 + f * 0.976)) / AC;
      const a = this.vert(pts[k].clone().addScaledVector(s, w).addScaledVector(nr, fold * w * 2), nn.clone().addScaledVector(s, 0.3).normalize(), cc, (cx + 0.988) / AC, v);
      const m = fold ? this.vert(pts[k], nn, cc, (cx + 0.5) / AC, v) : -1;
      const b = this.vert(pts[k].clone().addScaledVector(s, -w).addScaledVector(nr, fold * w * 2), nn.clone().addScaledVector(s, -0.3).normalize(), cc, (cx + 0.012) / AC, v);
      rows.push([a, m, b]);
    }
    for (let k = 0; k < n - 1; k++) {
      const [a, m, b] = rows[k], [d, e, f] = rows[k + 1];
      if (fold) this.i.push(a, d, m, m, d, e, m, e, b, b, e, f); else this.i.push(a, d, b, b, d, f);   // fold = 0 : ruban plat, moitie moins de triangles
    }
  }
  // carte de feuillage simple : base -> pointe, legerement retombante
  card(base, dir, len, wid, cell, c, nOut = null, roll = 0, droop = 0.25, c1 = c, fold = 0, flat = false) {
    if (flat) return this.strip([base, base.clone().addScaledVector(dir, len).add(V(0, -droop * len * 0.3, 0))], wid, cell, c, nOut, 0, roll, c1);   // 2 triangles : houppiers des grands arbres
    this.strip([base, base.clone().addScaledVector(dir, len * 0.5).add(V(0, -droop * len * 0.1, 0)), base.clone().addScaledVector(dir, len).add(V(0, -droop * len * 0.42, 0))], wid, cell, c, nOut, fold, roll, c1);
  }
  // tube le long d'une polyligne (tronc, branche, chaume)
  tube(pts, rad, sides, c, vScale = 1, exact = false) {
    const radii = pts.map((_, k) => typeof rad === 'function' ? rad(k / (pts.length - 1)) : rad);
    const radius = Math.max(...radii);
    if (!exact) sides = Math.max(sides, radius < 0.025 ? 5 : radius < 0.06 ? 7 : radius < 0.15 ? 10 : 14);
    const rings = []; let v = 0, previousAxis = null;
    for (let k = 0; k < pts.length; k++) {
      const t = pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)]).normalize();
      let a = previousAxis ? previousAxis.clone().addScaledVector(t, -previousAxis.dot(t)) : V().crossVectors(t, Math.abs(t.y) > 0.95 ? V(1, 0, 0) : UP);
      if (a.lengthSq() < 1e-8) a = V().crossVectors(t, V(0, 0, 1));
      a.normalize(); previousAxis = a; const b = V().crossVectors(t, a).normalize();
      if (k) v += pts[k].distanceTo(pts[k - 1]);
      const r = radii[k], ring = [];
      const lo = Math.max(k - 1, 0), hi = Math.min(k + 1, pts.length - 1);
      const taper = (radii[hi] - radii[lo]) / Math.max(pts[hi].distanceTo(pts[lo]), 1e-6);
      for (let s = 0; s <= sides; s++) {
        const an = s / sides * TAU, n = a.clone().multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
        ring.push(this.vert(pts[k].clone().addScaledVector(n, r), n.clone().addScaledVector(t, -taper).normalize(), typeof c === 'function' ? c(k / (pts.length - 1)) : c, s / sides * Math.max(1, Math.round(TAU * radius * vScale)), v * vScale));
      }
      rings.push(ring);
    }
    // faces tournees vers l'exterieur (sinon on voit l'interieur du tube, noir)
    for (let k = 0; k < rings.length - 1; k++) for (let s = 0; s < sides; s++) {
      const a = rings[k][s], b = rings[k][s + 1], d = rings[k + 1][s], e = rings[k + 1][s + 1];
      this.i.push(a, b, d, b, e, d);
    }
  }
  // disque horizontal (terre d'un pot)
  disc(ctr, r, c, n = 10) {
    const o = this.vert(ctr, UP, c, 0.5, 0.5), ring = [];
    for (let k = 0; k <= n; k++) { const a = k / n * TAU; ring.push(this.vert(ctr.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)), UP, c, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5)); }
    for (let k = 0; k < n; k++) this.i.push(o, ring[k + 1], ring[k]);
  }
  // coeur opaque et sombre d'un houppier, d'une haie, d'un arbuste : bouche les trouees entre les cartes de feuillage
  // (ellipsoide a 20 faces ; texture prise au centre plein de la case « hortensia », teinte par la couleur de sommet)
  blob(ctr, rx, ry, rz, c, R = null) {
    const b = this.p.length / 3, u = ((CELL.hydrangea % AC) + 0.5) / AC, v = (((CELL.hydrangea / AC) | 0) + 0.51) / AC, lo = c.clone().multiplyScalar(0.6);
    for (const q of ICO_V) {
      const n = V(q[0], q[1], q[2]).normalize(), k = R ? 0.82 + R() * 0.36 : 1;
      this.vert(V(ctr.x + n.x * rx * k, ctr.y + n.y * ry * k, ctr.z + n.z * rz * k), n, n.y < -0.2 ? lo : c, u, v);
    }
    for (const i of ICO_F) this.i.push(b + i);
  }
  // inflorescence en demi-boule (hortensia) : sommet + 2 couronnes, texture en disque, normales rayonnantes
  head(p, d, r, c, cell, R) {
    const cx = cell % AC, cy = (cell / AC) | 0, s = V().crossVectors(d, UP); if (s.lengthSq() < 1e-3) s.set(1, 0, 0); s.normalize();
    const t = V().crossVectors(d, s).normalize(), a0 = R() * TAU, N = 6, uv = (q, a) => [(cx + 0.5 + Math.cos(a) * q * 0.4) / AC, (cy + 0.512 + Math.sin(a) * q * 0.4) / AC];
    const top = this.vert(p.clone().addScaledVector(d, r * 0.62), d, c.clone().multiplyScalar(1.12), ...uv(0, 0)), rings = [];
    for (const [q, hh, sh] of [[0.66, 0.4, 1], [1, -0.12, 0.8]]) {
      const ring = [];
      for (let k = 0; k < N; k++) {
        const a = a0 + (k + (q < 1 ? 0.5 : 0)) / N * TAU, o = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a));
        ring.push(this.vert(p.clone().addScaledVector(o, r * q).addScaledVector(d, r * hh), o.clone().multiplyScalar(q).addScaledVector(d, 1.05 - q).normalize(), c.clone().multiplyScalar(sh), ...uv(q, a)));
      }
      rings.push(ring);
    }
    for (let k = 0; k < N; k++) {
      const a = rings[0][k], b = rings[0][(k + 1) % N], e = rings[1][k], f = rings[1][(k + 1) % N];
      this.i.push(top, a, b, a, f, b, a, e, f);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

const ICO_T = 1.618, ICO_V = [[-1, ICO_T, 0], [1, ICO_T, 0], [-1, -ICO_T, 0], [1, -ICO_T, 0], [0, -1, ICO_T], [0, 1, ICO_T], [0, -1, -ICO_T], [0, 1, -ICO_T], [ICO_T, 0, -1], [ICO_T, 0, 1], [-ICO_T, 0, -1], [-ICO_T, 0, 1]];
const ICO_F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
const mix = (a, b, t) => a.clone().lerp(b, t);
const jit = (c, R, k = 0.18) => c.clone().multiplyScalar(1 - k / 2 + R() * k);
const randDir = (R, flat = 1) => { const a = R() * TAU, y = (R() * 2 - 1) * flat, r = Math.sqrt(Math.max(1 - y * y, 0)); return V(Math.cos(a) * r, y, Math.sin(a) * r).normalize(); };

// ================= ATLAS DE FEUILLAGE (peint a partir des feuilles photographiees) =================
// decoupe des feuilles d'un atlas photo (couleur + opacite), recadrees sur leur contour
async function sprites(name, rects) {
  const [ci, oi] = await Promise.all([loadImage(texPath(name, 'color')), loadImage(texPath(name, 'opacity'))]);
  const w = ci.width, h = ci.height, c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(oi, 0, 0, w, h); const o = g.getImageData(0, 0, w, h).data;
  g.drawImage(ci, 0, 0); const d = g.getImageData(0, 0, w, h);
  for (let i = 0; i < o.length; i += 4) d.data[i + 3] = Math.min(Math.max((o[i] - 110) * 5, 0), 255);
  ci.close(); oi.close();
  return rects.map(([rx, ry, rw, rh]) => {
    const x0 = (rx * w) | 0, y0 = (ry * h) | 0, x1 = ((rx + rw) * w) | 0, y1 = ((ry + rh) * h) | 0;
    let a = x1, b = y1, e = x0, f = y0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (d.data[(y * w + x) * 4 + 3] > 128) { if (x < a) a = x; if (x > e) e = x; if (y < b) b = y; if (y > f) f = y; }
    if (e <= a || f <= b) { a = x0; b = y0; e = x1 - 1; f = y1 - 1; }
    const s = new OffscreenCanvas(e - a + 1, f - b + 1); s.getContext('2d', { willReadFrequently: true }).putImageData(d, -a, -b, a, b, e - a + 1, f - b + 1);
    return s;
  });
}
// variante teintee (multiplication) d'une feuille, alpha conserve
function tinted(s, col) {
  const c = new OffscreenCanvas(s.width, s.height), g = c.getContext('2d', { willReadFrequently: true });   // tout en memoire centrale : aucune relecture depuis la carte graphique
  g.drawImage(s, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(s, 0, 0);
  return c;
}
const shades = (list, cols) => cols.map((col) => list.map((s) => tinted(s, col)));
// pose une feuille : attache en (x, y), angle 0 = vers le haut
const put = (g, s, x, y, ang, len, wk = 1) => { const w = len * s.width / s.height * wk; g.save(); g.translate(x, y); g.rotate(ang); g.drawImage(s, -w / 2, -len, w, len); g.restore(); };
// les verts peints sont desatures (un limbe reel reflechit presque autant de rouge que de vert) : sinon feuillage fluo
const hsl = (h, s, l) => `hsl(${h | 0} ${(h > 70 && h < 165 ? s * 0.66 : s) | 0}% ${l | 0}%)`;

// rameau feuille : tige, rameaux secondaires, feuilles alternes ; les feuilles sombres dessous, claires dessus
function sprig(g, R, tex, { len = 330, leaf = 110, wk = 1, spread = 1, twigs = 2.5, stem = '#4d4230', sw = 5, fan = 1, dens = 0.6 } = {}) {
  const L = [], lines = [];
  const twig = (x, y, a, ln, w, depth) => {
    const k = Math.max(3, Math.round(ln / (leaf * 0.3)));
    for (let i = 1; i <= k; i++) {
      const px = x, py = y; a += (R() - 0.5) * 0.25; x += Math.sin(a) * ln / k; y -= Math.cos(a) * ln / k; lines.push([px, py, x, y, w * (1 - 0.5 * i / k)]);
      const s = i % 2 ? 1 : -1;
      L.push([x, y, a + s * spread * (0.65 + R() * 0.5), leaf * (0.75 + R() * 0.4)]);
      if (R() < dens) L.push([x, y, a - s * spread * (0.6 + R() * 0.6), leaf * (0.7 + R() * 0.4)]);
      if (depth > 0 && i < k && R() < twigs / k) twig(x, y, a + s * (0.45 + R() * 0.5), ln * (1 - i / k) * 0.85 + leaf * 0.7, w * 0.6, depth - 1);
    }
    L.push([x, y, a + (R() - 0.5) * 0.3, leaf * (0.9 + R() * 0.25)]);
  };
  for (let f = 0; f < fan; f++) twig(256, 504, fan > 1 ? (f / (fan - 1) - 0.5) * 1.3 + (R() - 0.5) * 0.15 : (R() - 0.5) * 0.12, len * (fan > 1 ? 0.8 + R() * 0.25 : 1), sw, 1);
  g.strokeStyle = stem; g.lineCap = 'round';
  for (const [a, b, c, d, w] of lines) { g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
  for (let i = L.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0;[L[i], L[j]] = [L[j], L[i]]; }
  L.forEach(([x, y, a, l], i) => { const t = tex[Math.min((i / L.length * tex.length) | 0, tex.length - 1)]; put(g, t[(R() * t.length) | 0], x, y, a, l, wk); });
  return L;
}
// corolle : ombre portee douce, petales de clarte inegale assombris vers l'onglet, coeur petit et fondu
function flower(g, x, y, r, col, ctr, n, rot) {
  g.fillStyle = 'rgba(20,30,12,0.22)'; g.beginPath(); g.arc(x + r * 0.12, y + r * 0.2, r * 0.95, 0, TAU); g.fill();
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU + rot, px = x + Math.cos(a) * r * 0.52, py = y + Math.sin(a) * r * 0.52;
    g.fillStyle = col; g.beginPath(); g.ellipse(px, py, r * 0.52, r * 0.37, a, 0, TAU); g.fill();
    g.fillStyle = k % 2 ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.08)'; g.beginPath(); g.ellipse(px, py, r * 0.5, r * 0.34, a, 0, TAU); g.fill();
  }
  const gr = g.createRadialGradient(x, y, 0, x, y, r * 0.5); gr.addColorStop(0, ctr); gr.addColorStop(0.35, ctr); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 0.5, 0, TAU); g.fill();
}
// feuille en coeur (mahot, chouchou, arum) : attache en (x, y), pointe a la distance s
function heart(g, x, y, a, s, fill, vein, kx = 1) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(kx, 1);
  g.beginPath(); g.moveTo(0, -s * 0.12); g.bezierCurveTo(-s * 0.25, s * 0.12, -s * 0.62, -s * 0.05, -s * 0.5, -s * 0.42); g.bezierCurveTo(-s * 0.4, -s * 0.72, -s * 0.1, -s * 0.88, 0, -s);
  g.bezierCurveTo(s * 0.1, -s * 0.88, s * 0.4, -s * 0.72, s * 0.5, -s * 0.42); g.bezierCurveTo(s * 0.62, -s * 0.05, s * 0.25, s * 0.12, 0, -s * 0.12); g.fillStyle = fill; g.fill();
  g.strokeStyle = vein; g.lineWidth = Math.max(s * 0.009, 0.8);
  for (const k of [-0.85, -0.45, 0, 0.45, 0.85]) { g.beginPath(); g.moveTo(0, -s * 0.12); g.quadraticCurveTo(k * s * 0.3, -s * 0.45, k * s * 0.44, -s * (0.5 + 0.45 * (1 - Math.abs(k)))); g.stroke(); }
  g.restore();
}
// fronde bipennee de fougere arborescente
function fernFrond(g, R) {
  const N = 27;
  g.strokeStyle = '#5d5a2c'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(256, 508); g.lineTo(256, 14); g.stroke();
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), y = 500 - t * 484, pl = 238 * Math.pow(Math.sin(Math.PI * Math.min(t * 0.86 + 0.13, 1)), 0.8) * (0.9 + R() * 0.14);
    for (const s of [-1, 1]) {
      // penne : lame effilee au bord dente (des pinnules minuscules moiraient a distance), nervure plus sombre
      const a = s * (1.3 - t * 0.5 + (R() - 0.5) * 0.08), dx = Math.sin(a), dy = -Math.cos(a), px = -dy, py = dx, m = Math.max(5, Math.round(pl / 8)), w0 = 9.5 + R() * 3;
      const at = (j, q) => { const u = j / m, w = (w0 * Math.pow(1 - u, 0.7) + 0.8) * (j % 2 ? 1 : 0.55); return [256 + dx * pl * u + px * w * q, y + dy * pl * u + py * w * q]; };
      g.fillStyle = hsl(90 + R() * 18, 42 + R() * 12, 25 + R() * 9 + t * 6);
      g.beginPath(); g.moveTo(256, y);
      for (let j = 0; j <= m; j++) g.lineTo(...at(j, 1));
      for (let j = m; j >= 0; j--) g.lineTo(...at(j, -1));
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(38,58,24,0.4)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(256, y); g.lineTo(256 + dx * pl * 0.94, y + dy * pl * 0.94); g.stroke();
    }
  }
}
// palme pennee : folioles longues et etroites
function palmFrond(g, R) {
  g.strokeStyle = '#70763a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(256, 508); g.lineTo(256, 16); g.stroke();
  for (let i = 0; i < 58; i++) {
    const t = i / 57, y = 492 - t * 470, pl = 226 * Math.pow(Math.sin(Math.PI * Math.min(t * 0.8 + 0.2, 1)), 0.55) * (0.88 + R() * 0.16);
    for (const s of [-1, 1]) {
      const a = s * (1.05 - t * 0.6 + (R() - 0.5) * 0.12), dx = Math.sin(a), dy = -Math.cos(a), px = -dy, py = dx, w = 5.2 + R() * 1.6;
      g.fillStyle = hsl(92 + R() * 16, 36 + R() * 12, 18 + R() * 9);
      g.beginPath(); g.moveTo(256 - px * 2, y - py * 2); g.lineTo(256 + dx * pl * 0.3 - px * w, y + dy * pl * 0.3 - py * w); g.lineTo(256 + dx * pl, y + dy * pl + 6);
      g.lineTo(256 + dx * pl * 0.3 + px * w, y + dy * pl * 0.3 + py * w); g.lineTo(256 + px * 2, y + py * 2); g.closePath(); g.fill();
    }
  }
}
// grande feuille de bananier : limbe en pagaie, nervures, dechirures
function bananaLeaf(g, R) {
  const gr = g.createLinearGradient(140, 0, 372, 0); gr.addColorStop(0, '#58803e'); gr.addColorStop(0.5, '#7d9f52'); gr.addColorStop(1, '#5b8440');
  g.fillStyle = gr; g.beginPath(); g.moveTo(256, 470);
  g.bezierCurveTo(150, 440, 132, 250, 170, 110); g.bezierCurveTo(196, 40, 236, 14, 256, 10); g.bezierCurveTo(276, 14, 316, 40, 342, 110); g.bezierCurveTo(380, 250, 362, 440, 256, 470); g.fill();
  g.strokeStyle = 'rgba(30,70,20,0.28)'; g.lineWidth = 1.4;
  for (let y = 452; y > 30; y -= 6.5) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256, y); g.lineTo(256 + s * 124, y - 30); g.stroke(); }
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (let k = 0; k < 15; k++) { const s = R() < 0.5 ? -1 : 1, y = 70 + R() * 360, d = 20 + R() * 75, w = 3 + R() * 8; g.beginPath(); g.moveTo(256 + s * 130, y - 32 - w); g.lineTo(256 + s * (125 - d), y - 32 + d * 0.24); g.lineTo(256 + s * 130, y - 32 + w); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = '#93a96c'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(256, 508); g.lineTo(256, 22); g.stroke();
}

async function leafAtlas() {
  const CS = globalThis.__LOWQ ? 256 : 512, S = CS * AC, k = CS / 512;
  const cv = new OffscreenCanvas(S, S), g = cv.getContext('2d', { willReadFrequently: true });
  const third = [0, 1, 2].flatMap((j) => [0, 1, 2].map((i) => [i / 3 + 0.01, j / 3 + 0.005, 0.313, 0.325]));
  const [broad, long, narrow] = await Promise.all([
    sprites('atlas_leaves_broad', third.slice(0, 6)),
    sprites('atlas_leaves_long', [0, 1].flatMap((j) => [0, 1, 2].map((i) => [i / 3 + 0.01, j / 2 + 0.01, 0.31, 0.48]))),
    sprites('atlas_leaves_narrow', [0, 1, 2, 3, 4].map((i) => [(i + 1) / 6 + 0.012, 0.02, 0.142, 0.96])),
  ]);
  // rameaux de cryptomeria photographies (couches dans l'atlas, pointe a gauche)
  const con = await sprites('atlas_conifer_sprigs', [[0.27, 0.05, 0.46, 0.24], [0.06, 0.3, 0.86, 0.33], [0.03, 0.63, 0.93, 0.36]]).catch(() => null);
  const R = rng(5150);
  const cell = (id, fn) => { g.save(); g.setTransform(k, 0, 0, k, (id % AC) * CS, ((id / AC) | 0) * CS); g.beginPath(); g.rect(5, 5, 502, 502); g.clip(); fn(); g.restore(); };
  const bS = shades(broad, ['#748a6e', '#aec2a2', '#e4eed4']), lS = shades(long, ['#5a7652', '#88a274', '#c0d2a2']), nS = shades(narrow, ['#607c4c', '#8ea668', '#c6d69a']);
  const sm = shades(long, ['#52684a', '#839a6c', '#bccb9c']);
  cell(CELL.broad, () => sprig(g, R, bS, { len: 330, leaf: 118, spread: 0.95, twigs: 3 }));
  cell(CELL.conifer, () => {   // trois rameaux en eventail depuis le bas de la case
    if (!con) return sprig(g, R, sm, { len: 380, leaf: 40, spread: 0.6, twigs: 8, dens: 0.95, sw: 4, fan: 3 });
    g.strokeStyle = '#5a4634'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(256, 508); g.lineTo(256, 60); g.stroke();
    const tw = (x, y, a, ln, k) => { const sp = con[k], w = ln * sp.height / sp.width * 1.2; g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.drawImage(sp, -ln, -w / 2, ln, w); g.restore(); };
    for (let i = 0; i < 28; i++) { const t = i / 27, sd = i % 2 ? 1 : -1; tw(256, 492 - t * 420, sd * (1.1 - t * 0.55 + (R() - 0.5) * 0.3), (150 + R() * 70) * (1 - t * 0.4), (R() * 3) | 0); }
    tw(256, 175, 0, 168, 1);
  });
  cell(CELL.narrow, () => sprig(g, R, nS, { len: 350, leaf: 78, spread: 0.7, twigs: 5, wk: 1.2, dens: 0.92, stem: '#5b5440', sw: 4, fan: 2 }));
  cell(CELL.small, () => sprig(g, R, sm, { len: 380, leaf: 46, spread: 0.9, twigs: 7, wk: 0.9, dens: 0.95, sw: 4, fan: 3 }));
  cell(CELL.bush, () => sprig(g, R, lS, { len: 370, leaf: 60, spread: 0.9, twigs: 6, wk: 0.95, fan: 4, dens: 0.95, sw: 4 }));   // rameau touffu a petites feuilles : houppiers
  cell(CELL.bamboo, () => sprig(g, R, nS, { len: 340, leaf: 92, spread: 0.55, twigs: 6, wk: 0.6, dens: 0.95, stem: '#8a9048', sw: 3, fan: 3 }));
  for (const [id, hue, sat, lig, ctr, n, r] of [[CELL.yellow, 51, 84, 54, 'rgba(206,150,18,0.9)', 5, 8.5], [CELL.azalea, 327, 60, 50, 'rgba(150,34,92,0.85)', 5, 11.5]]) cell(id, () => {
    const L = sprig(g, R, sm, { len: 370, leaf: 50, spread: 0.9, twigs: 7, wk: 0.9, dens: 0.9, sw: 4, fan: 3 });
    // fleurs groupees en bouquets au bout des rameaux
    for (let i = 0; i < L.length; i += 2) { const [x, y] = L[i]; if (y > 430 || R() < 0.3) continue; for (let q = 0, nq = 1 + ((R() * 3) | 0); q < nq; q++) flower(g, x + (R() - 0.5) * 34, y + (R() - 0.5) * 34, r * (0.7 + R() * 0.5), hsl(hue + (R() - 0.5) * 12, sat + (R() - 0.5) * 10, lig + (R() - 0.5) * 16), ctr, n, R() * 6); }
  });
  cell(CELL.fern, () => fernFrond(g, R));
  cell(CELL.palm, () => palmFrond(g, R));
  cell(CELL.banana, () => bananaLeaf(g, R));
  cell(CELL.hydrangea, () => {   // inflorescence en boule, quasi blanche : teintee bleu / rose / mauve par la couleur de sommet
    const fl = []; for (let i = 0; i < 300; i++) { const a = R() * TAU, rr = Math.sqrt(R()) * 204; fl.push([256 + Math.cos(a) * rr, 262 + Math.sin(a) * rr, rr]); }
    fl.sort((a, b) => b[2] - a[2]);
    g.fillStyle = hsl(225, 12, 58); g.beginPath(); g.arc(256, 262, 200, 0, TAU); g.fill();
    for (const [x, y, rr] of fl) {
      const r = 15 + R() * 6, rot = R() * TAU, l = 66 + (1 - rr / 204) * 20 + R() * 9;
      g.fillStyle = 'rgba(40,44,70,0.3)'; g.beginPath(); g.arc(x + 1.5, y + 2.5, r * 1.08, 0, TAU); g.fill();
      for (let k = 0; k < 4; k++) {
        const a = k / 4 * TAU + rot, px = x + Math.cos(a) * r * 0.5, py = y + Math.sin(a) * r * 0.5, gr = g.createRadialGradient(x, y, r * 0.1, px, py, r * 0.66);
        gr.addColorStop(0, hsl(225, 16, l - 9)); gr.addColorStop(0.45, hsl(225, 13, l + (k % 2 ? 3 : 0))); gr.addColorStop(1, hsl(225, 12, l + 5));
        g.fillStyle = gr; g.beginPath(); g.ellipse(px, py, r * 0.6, r * 0.52, a, 0, TAU); g.fill();
      }
      g.fillStyle = hsl(225, 22, l - 16); g.beginPath(); g.arc(x, y, r * 0.09, 0, TAU); g.fill();
    }
  });
  cell(CELL.heart, () => {
    const lv = []; for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.5 + (R() - 0.5) * 0.25, d = 110 + R() * 190; lv.push([256 + Math.sin(a) * d, 500 - Math.cos(a) * d * 0.95, a + (R() - 0.5) * 0.5, 150 + R() * 45]); }
    g.strokeStyle = '#6f8a42'; g.lineWidth = 5; for (const [x, y] of lv) { g.beginPath(); g.moveTo(256, 506); g.quadraticCurveTo(256, (y + 506) / 2, x, y); g.stroke(); }
    lv.sort((a, b) => a[1] - b[1]);
    lv.forEach(([x, y, a, s], i) => heart(g, x, y, a, s, hsl(100 + R() * 14, 44 + R() * 10, 21 + i * 1.6 + R() * 5), 'rgba(150,185,105,0.2)'));
  });
  cell(CELL.arum, () => {
    const lv = []; for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.2 + (R() - 0.5) * 0.2, d = 120 + R() * 150; lv.push([256 + Math.sin(a) * d, 500 - Math.cos(a) * d, a + (R() - 0.5) * 0.4, 170 + R() * 40]); }
    g.strokeStyle = '#4d7a35'; g.lineWidth = 6; for (const [x, y] of lv) { g.beginPath(); g.moveTo(256, 506); g.quadraticCurveTo(256, (y + 506) / 2, x, y); g.stroke(); }
    lv.sort((a, b) => a[1] - b[1]);
    lv.forEach(([x, y, a, s], i) => heart(g, x, y, a, s, hsl(118 + R() * 10, 48, 17 + i * 1.5 + R() * 4), 'rgba(120,165,95,0.2)', 0.72));
    for (let i = 0; i < 4; i++) {   // spathes blanches en cornet, spadice jaune
      const a = (i / 3 - 0.5) * 1.3 + (R() - 0.5) * 0.2, d = 330 + R() * 120, x = 256 + Math.sin(a) * d, y = 500 - Math.cos(a) * d;
      g.strokeStyle = '#5d8a3c'; g.lineWidth = 5; g.beginPath(); g.moveTo(256, 506); g.quadraticCurveTo(256 + Math.sin(a) * 40, 300, x, y); g.stroke();
      g.save(); g.translate(x, y); g.rotate(a + (R() - 0.5) * 0.4);
      g.fillStyle = '#f4f2e6'; g.beginPath(); g.moveTo(0, 12); g.bezierCurveTo(-46, -8, -40, -62, 4, -92); g.bezierCurveTo(34, -58, 44, -6, 0, 12); g.fill();
      g.fillStyle = '#dcd8c4'; g.beginPath(); g.moveTo(0, 12); g.bezierCurveTo(-18, -8, -14, -44, 2, -60); g.bezierCurveTo(14, -40, 16, -8, 0, 12); g.fill();
      g.strokeStyle = '#e8b520'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -4); g.lineTo(2, -44); g.stroke(); g.restore();
    }
  });
  cell(CELL.geranium, () => {
    const lv = []; for (let i = 0; i < 16; i++) { const a = (R() - 0.5) * 2.6, d = 60 + R() * 220; lv.push([256 + Math.sin(a) * d, 500 - Math.cos(a) * d * 0.8, 50 + R() * 22]); }
    lv.sort((a, b) => a[1] - b[1]);
    g.strokeStyle = '#6a8a45'; g.lineWidth = 4; for (const [x, y] of lv) { g.beginPath(); g.moveTo(256, 506); g.lineTo(x, y); g.stroke(); }
    lv.forEach(([x, y, r], i) => {
      const rot = R() * 6; g.fillStyle = hsl(108 + R() * 12, 42, 26 + i * 0.9 + R() * 5); g.beginPath();
      for (let q = 0; q <= 48; q++) { const a = q / 48 * TAU, rr = r * (1 + 0.07 * Math.cos(a * 9 + rot)); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill();
      g.strokeStyle = 'rgba(40,70,30,0.35)'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(x, y, r * 0.55, 0, TAU); g.stroke();
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 5 - 0.5) * 1.7 + (R() - 0.5) * 0.2, d = 300 + R() * 150, x = 256 + Math.sin(a) * d, y = 500 - Math.cos(a) * d, hue = R() < 0.7 ? 356 : 338;
      g.strokeStyle = '#6a8a45'; g.lineWidth = 4; g.beginPath(); g.moveTo(256 + Math.sin(a) * 80, 420); g.lineTo(x, y); g.stroke();
      for (let q = 0; q < 12; q++) { const b = R() * TAU, rr = Math.sqrt(R()) * 40; flower(g, x + Math.cos(b) * rr, y + Math.sin(b) * rr, 15 + R() * 5, hsl(hue, 82, 44 + R() * 14), '#7a1420', 5, R() * 6); }
    }
  });
  cell(CELL.umbel, () => {   // ombelles roses du mahot
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.2 + (R() - 0.5) * 0.2, d = 150 + R() * 260, x = 256 + Math.sin(a) * d, y = 500 - Math.cos(a) * d * 0.95;
      g.strokeStyle = '#7d7a50'; g.lineWidth = 4; g.beginPath(); g.moveTo(256, 506); g.quadraticCurveTo(256, (y + 506) / 2, x, y); g.stroke();
      for (let q = 0; q < 16; q++) { const b = R() * TAU, rr = Math.sqrt(R()) * 52; flower(g, x + Math.cos(b) * rr, y + Math.sin(b) * rr, 13 + R() * 5, hsl(338 + R() * 12, 55, 78 + R() * 12), 'rgba(196,110,130,0.8)', 5, R() * 6); }
    }
  });
  // les pixels transparents prennent la couleur moyenne de leur case : pas de lisere noir au filtrage
  const im = g.getImageData(0, 0, S, S), d = im.data;
  for (let cj = 0; cj < AC; cj++) for (let ci = 0; ci < AC; ci++) {
    let r = 0, gg = 0, b = 0, n = 0;
    for (let y = cj * CS; y < (cj + 1) * CS; y += 2) for (let x = ci * CS; x < (ci + 1) * CS; x += 2) { const o = (y * S + x) * 4; if (d[o + 3] > 200) { r += d[o]; gg += d[o + 1]; b += d[o + 2]; n++; } }
    if (!n) continue; r /= n; gg /= n; b /= n;
    for (let y = cj * CS; y < (cj + 1) * CS; y++) for (let x = ci * CS; x < (ci + 1) * CS; x++) {
      const o = (y * S + x) * 4, a = d[o + 3] / 255;
      if (a < 0.99) { d[o] = d[o] * a + r * (1 - a); d[o + 1] = d[o + 1] * a + gg * (1 - a); d[o + 2] = d[o + 2] * a + b * (1 - a); }
    }
  }
  // niveaux de detail calcules a la main : l'alpha de chaque case est renforce pour conserver sa couverture
  // (sinon, de loin ou en vue rasante, un rameau ajoure devient un rectangle plein ou disparait)
  const cover = (a, w, ci, cj, cs, k) => { let n = 0; for (let y = cj * cs; y < (cj + 1) * cs; y++) for (let x = ci * cs; x < (ci + 1) * cs; x++) if (a[(y * w + x) * 4 + 3] * k >= 128) n++; return n / (cs * cs); };
  const base = new Uint8Array(d.buffer), mips = [{ data: base, width: S, height: S }], cov = [];
  for (let cj = 0; cj < AC; cj++) for (let ci = 0; ci < AC; ci++) cov.push(cover(base, S, ci, cj, CS, 1));
  for (let w = S, prev = base; w > 1;) {
    const nw = w >> 1, nd = new Uint8Array(nw * nw * 4);
    for (let y = 0; y < nw; y++) for (let x = 0; x < nw; x++) { const o = (y * nw + x) * 4, a = (y * 2 * w + x * 2) * 4, b = a + w * 4; for (let c = 0; c < 4; c++) nd[o + c] = (prev[a + c] + prev[a + 4 + c] + prev[b + c] + prev[b + 4 + c] + 2) >> 2; }
    const cs = nw / AC;
    if (cs >= 2) for (let cj = 0; cj < AC; cj++) for (let ci = 0; ci < AC; ci++) {
      const want = cov[cj * AC + ci]; let lo = 0.5, hi = 6;
      for (let it = 0; it < 10; it++) { const mid = (lo + hi) / 2; if (cover(nd, nw, ci, cj, cs, mid) < want) lo = mid; else hi = mid; }
      for (let y = cj * cs; y < (cj + 1) * cs; y++) for (let x = ci * cs; x < (ci + 1) * cs; x++) { const o = (y * nw + x) * 4 + 3; nd[o] = Math.min(nd[o] * hi, 255); }
    }
    mips.push({ data: nd, width: nw, height: nw }); prev = nd; w = nw;
  }
  const tex = new THREE.DataTexture(base, S, S, THREE.RGBAFormat);
  tex.mipmaps = mips; tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 8; tex.needsUpdate = true;
  return tex;
}

// Feuillage : ombrage doux (normales arrondies, ou redressees vers le ciel pour les modeles importes),
// ambiance relevee sous le houppier et translucidite : une feuille vue par sa face a l'ombre laisse passer le soleil.
export function leafify(mat) {
  if (mat.userData.leafy) return mat;
  const prev = mat.onBeforeCompile, round = !!mat.userData.round;
  mat.userData.leafy = true; mat.userData.key = (mat.userData.key || '') + 'leafy2' + round;
  mat.onBeforeCompile = (s, r) => {
    prev && prev.call(mat, s, r);
    s.fragmentShader = s.fragmentShader
      // les verts sont ramenes vers un vert moyen desature (les fleurs gardent leur couleur)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float leafL = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
          float leafG = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) / max(diffuseColor.g, 1e-4) * 2.5, 0., 1.);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(leafL) * vec3(1.02, 1.0, 0.8), 0.4 * leafG); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' + (round ? '#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif' : 'normal = normalize(normal + (viewMatrix * vec4(0., 1., 0., 0.)).xyz * 0.9);'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${round ? 'reflectedLight.directSpecular = vec3(0.); reflectedLight.indirectSpecular = vec3(0.);   // normale non retournee : les reflets divergeraient sur les faces vues de dos (voile gris)' : 'reflectedLight.directSpecular *= 0.3; reflectedLight.indirectSpecular *= 0.3;'}
        reflectedLight.indirectDiffuse *= 1.3;
        #if NUM_DIR_LIGHTS > 0
        { vec3 sunL = directionalLights[0].direction;
          vec3 faceN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));   // vraie normale de la carte, tournee vers l'oeil
          float back = max(dot(-faceN, sunL), 0.);
          float glow = pow(max(dot(geometryViewDir, -sunL), 0.), 4.);
          // 0.05 : lumiere diffusee dans le houppier, meme a l'ombre (pas de relecture de l'ombre portee : trop couteux sur un feuillage dense)
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.95, 1.0, 0.55) * directionalLights[0].color * RECIPROCAL_PI * (0.05 + back * (0.28 + 0.4 * glow)); }
        #endif`);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => 'leafy3' + round + (key ? key() : '');
  return mat;
}

// branche recursive : renvoie les extremites feuillees
function branch(W, start, dir, len, r0, depth, R, o, tips) {
  const pts = [start.clone()], n = 4; let p = start.clone(), d = dir.clone();
  for (let k = 0; k < n; k++) {
    d.add(V((R() - 0.5) * o.wander, o.lift + (R() - 0.5) * o.wander * 0.6, (R() - 0.5) * o.wander)).normalize();
    p = p.clone().addScaledVector(d, len / n); pts.push(p);
  }
  const r1 = r0 * (depth > 0 ? 0.64 : 0.3);
  // les rameaux fins sont simplifies (3 points, 4 ou 6 cotes) : ils disparaissent dans le feuillage
  if (depth <= 1 && depth < o.depth) W.tube([pts[0], pts[2], pts[4]], (t) => r0 + (r1 - r0) * t, depth ? 5 : 3, o.bark, 1, true);
  else W.tube(pts, (t) => r0 + (r1 - r0) * t + (o.flare && depth === o.depth && t < 0.26 ? r0 * o.flare * (1 - t / 0.26) ** 2 : 0), 8, depth === o.depth ? (t) => mix(C('#7d8468'), o.bark, Math.min(t * 2.2 + 0.25, 1)) : o.bark, 1);
  if (depth <= 0) { tips.push({ p, d }); tips.push({ p: pts[2], d }); return; }
  if (depth < o.depth) tips.push({ p: pts[3], d, inner: true });
  const kids = o.kids + (R() < 0.4 ? 1 : 0);
  for (let k = 0; k < kids; k++) {
    const a = (k + R() * 0.6) / kids * TAU, sp = o.spread * (0.7 + R() * 0.6);
    const nd = d.clone().multiplyScalar(Math.cos(sp)).add(V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(Math.sin(sp))).add(V(0, o.up, 0)).normalize();
    branch(W, pts[k === 0 ? n : 2 + ((R() * 2) | 0)], nd, len * o.shrink * (0.8 + R() * 0.4), r1, depth - 1, R, o, tips);
  }
}
// houppier : cartes de rameaux autour des extremites, normales tournees vers l'exterieur du houppier, dessous assombri
function crown(L, tips, R, o) {
  if (!tips.length) return;
  const ctr = V(); for (const t of tips) ctr.add(t.p); ctr.multiplyScalar(1 / tips.length); ctr.y -= o.sink || 0;
  let rmax = 0.01; for (const t of tips) rmax = Math.max(rmax, t.p.distanceTo(ctr));
  // coeur sombre autour de chaque fourche : le houppier ne se troue plus a contre-ciel
  if (o.core) for (const t of tips) if (t.inner) { const r = o.core * (0.8 + R() * 0.4); L.blob(t.p.clone().addScaledVector(t.d, r * 0.5), r, r * 0.8, r, CORE, R); }
  for (const t of tips) {
    const n = t.inner ? Math.ceil(o.n * 0.75) : o.n;
    for (let k = 0; k < n; k++) {
      const d = t.d.clone().multiplyScalar(o.fwd ?? 0.45).add(randDir(R, o.flat ?? 0.75)).normalize();
      const base = t.p.clone().addScaledVector(randDir(R, 1), R() * o.rad * (t.inner ? 1.5 : 1));
      const out = base.clone().addScaledVector(d, o.len * 0.5).sub(ctr), depth = Math.min(out.length() / rmax, 1.2); out.normalize(); if (out.y < -0.3) out.y = -0.3; out.normalize();
      const c = jit(mix(o.c0, o.c1, R() * (0.4 + 0.6 * depth)), R, 0.22).multiplyScalar((0.74 + 0.26 * Math.min(depth, 1)) * (0.88 + 0.12 * Math.max(out.y * 0.5 + 0.5, 0)));
      const len = o.len * (0.75 + R() * 0.5);
      L.card(base, d, len, len * (o.wk || 0.9), o.cells[(R() * o.cells.length) | 0], c, out, R() * Math.PI, o.droop ?? 0.3, c.clone().multiplyScalar(1.12), 0, !!o.flat2);
    }
  }
}

const CORE = C('#34432a');
function finish(W, L, barkMat, leafMat) {
  const parts = [], box = new THREE.Box3();
  for (const [g, mat] of [[W, barkMat], [L, leafMat]]) { if (!g.i.length) continue; const geo = g.build(); box.union(geo.boundingBox); parts.push({ geo, mat }); }
  return { parts, height: box.max.y, radius: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 };
}

export async function buildFlora() {
  const atlas = await leafAtlas();
  // ecorce : la photo est tres sombre ; on regle la couleur du materiau pour que texture x teinte = couleur visee
  // (sinon tronc noir a l'ombre du houppier)
  const bark = async (name, target, ns = 0.8) => {
    const m = new THREE.MeshStandardMaterial({ ...pbr(name), vertexColors: true, roughness: 1, metalness: 0 });
    const a = await avgColor(name).catch(() => C('#40382c')), t = C(target);
    m.color.setRGB(t.r / Math.max(a.r, 0.02), t.g / Math.max(a.g, 0.02), t.b / Math.max(a.b, 0.02));
    m.normalScale.set(ns, ns); m.envMapIntensity = 0.5; m.aoMapIntensity = 0.4; return m;
  };
  const leafMat = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 });
  leafMat.envMapIntensity = 1.0; leafMat.color.setScalar(0.6); leafMat.userData.leaf = true; leafMat.userData.round = true; leafMat.shadowSide = THREE.DoubleSide; leafify(leafMat);
  const [barkMossy, barkGrey, barkFern, barkCrypto] = await Promise.all([bark('bark_mossy', '#57543f', 1.5), bark('bark_cryptomeria', '#5a534a', 1.6), bark('bark_mossy', '#45362b', 1.4), bark('bark_cryptomeria', '#4f3d32', 1.7)]);
  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  const white = C('#ffffff'), out = [];
  const add = (name, o, s) => out.push({ name, ...o, ...s });

  // ---- fanjan : stipe fibreux, couronne en parasol, jeunes frondes dressees, jupe de frondes seches ----
  const fernCrown = (L, R, top, nF, len, o = {}) => {
    const g0 = C('#c2d0ae'), g1 = C('#eef4d6');
    const fr = (yaw, ln, rise, sag, wid, c0, c1, seg = 7) => {
      const dh = V(Math.cos(yaw), 0, Math.sin(yaw)), pts = [];
      for (let k = 0; k <= seg; k++) { const t = k / seg; pts.push(top.clone().addScaledVector(dh, 0.06 + ln * (t - 0.12 * t * t)).add(V(0, rise * t - sag * t * t, 0))); }
      L.strip(pts, wid, CELL.fern, c0, null, 0.07, (R() - 0.5) * 0.5, c1);
    };
    for (let k = 0; k < nF; k++) { const c = jit(mix(g0, g1, R() * 0.5), R, 0.15), ring = k % 3; fr(k / nF * TAU + R() * 0.35, len * (0.85 + R() * 0.3), len * (0.4 - ring * 0.13) + R() * 0.2, len * (0.3 + R() * 0.16 + ring * 0.06), len * 0.5, c, c.clone().multiplyScalar(1.15)); }
    for (let k = 0; k < (o.young ?? 4); k++) { const c = C('#dff0a8'); fr(R() * TAU, len * 0.5, len * 0.62, len * 0.12, len * 0.24, c, c, 4); }
    for (let k = 0; k < (o.dry ?? 3); k++) { const c = jit(C('#c9a878'), R, 0.25); fr(R() * TAU, len * 0.55, -len * 0.05, len * 0.6, len * 0.3, c, c.clone().multiplyScalar(0.8), 4); }
  };
  for (let v = 0; v < 3; v++) {
    const R = rng(4100 + v), W = new Geo(), L = new Geo(), h = 3 + v * 0.7, lean = V((R() - 0.5) * 0.6, 0, (R() - 0.5) * 0.6);
    const pts = []; for (let k = 0; k <= 6; k++) pts.push(V(lean.x * (k / 6) ** 2, -0.2 + (h + 0.2) * k / 6, lean.z * (k / 6) ** 2));
    W.tube(pts, (t) => 0.13 - 0.03 * t + (t < 0.2 ? 0.07 * (1 - t / 0.2) : 0) + (t > 0.85 ? 0.03 : 0), 10, white, 1.4);
    fernCrown(L, R, pts[6], 14 + v * 2, 2.5 + v * 0.2);
    add('fanjan' + v, finish(W, L, barkFern, leafMat), { min: 2.5, max: 7, w: 0.3, under: true, garden: 'fanjan' });
  }

  // ---- palmiste rouge : stipe fin annele, manchon rougeatre, palmes arquees aux folioles retombantes ----
  {
    const R = rng(4200), W = new Geo(), L = new Geo(), h = 8.5, pts = [];
    for (let k = 0; k <= 8; k++) pts.push(V(0.25 * Math.sin(k * 0.4), -0.2 + (h + 0.2) * k / 8, 0.12 * k / 8));
    W.tube(pts, (t) => 0.13 - 0.04 * t + (t < 0.08 ? 0.07 : 0), 10, white, 1);
    const top = pts[8], sh = [top.clone(), top.clone().add(V(0, 0.5, 0)), top.clone().add(V(0, 1.0, 0))];
    W.tube(sh, (t) => 0.135 - 0.05 * t, 10, C('#b8604a'), 1);
    for (let k = 0; k < 13; k++) {
      const yaw = k / 13 * TAU + R() * 0.3, dh = V(Math.cos(yaw), 0, Math.sin(yaw)), ln = 2.9 + R() * 0.5, rise = 1.3 - (k % 3) * 0.75, sag = 1.6 + R() * 0.8, p = [];
      for (let j = 0; j <= 7; j++) { const t = j / 7; p.push(sh[2].clone().addScaledVector(dh, ln * t).add(V(0, rise * t - sag * t * t, 0))); }
      const c = jit(C('#c2d2ae'), R, 0.2); L.strip(p, 1.5, CELL.palm, c, null, -0.16, (R() - 0.5) * 0.4, c.clone().multiplyScalar(1.1));
    }
    add('palmiste', finish(W, L, barkGrey, leafMat), { min: 6, max: 13, w: 0.1, garden: 'palmiste' });
  }

  // ---- tamarin des Hauts : tronc couche et tortueux, houppier etale gris-vert, phyllodes en faucille ----
  for (let v = 0; v < 3; v++) {
    const R = rng(4300 + v), W = new Geo(), L = new Geo(), tips = [], s = 1 + v * 0.45;
    const o = { wander: 0.4, lift: 0.05, kids: 2, spread: 0.8, up: 0.1, shrink: 0.7, bark: white, depth: 3, flare: 0.5 };
    branch(W, V(0, -0.25, 0), V(0.12 + R() * 0.16, 1, (R() - 0.5) * 0.3).normalize(), 3.4 * s, 0.24 * s, 3, R, o, tips);
    { const len = Math.min(1.25 * s, 1.25); crown(L, tips, R, { n: Math.round(7 * (1.25 * s / len) ** 1.4), rad: 0.5 * s, len, wk: 0.95, cells: [CELL.narrow, CELL.narrow, CELL.small], c0: C('#9aa894'), c1: C('#dfe6d0'), flat: 0.5, fwd: 0.5, droop: 0.35, sink: 0.6 * s, flat2: v > 0 }); }
    add('tamarin' + v, finish(W, L, barkMossy, leafMat), { min: [5, 7.5, 11][v], max: [9, 13, 19][v], w: 0.5, wild: true });
  }

  // ---- mahot : houppier arrondi, grandes feuilles en coeur, ombelles roses ----
  for (let v = 0; v < 2; v++) {
    const R = rng(4400 + v), W = new Geo(), L = new Geo(), tips = [], s = 1 + v * 0.5;
    const o = { wander: 0.3, lift: 0.08, kids: 3, spread: 0.62, up: 0.25, shrink: 0.68, bark: white, depth: 3, flare: 0.4 };
    branch(W, V(0, -0.25, 0), V((R() - 0.5) * 0.2, 1, (R() - 0.5) * 0.2).normalize(), 2.5 * s, 0.17 * s, 3, R, o, tips);
    { const len = 0.95; crown(L, tips, R, { n: Math.round(6 * (1.05 * s / len) ** 1.5), rad: 0.45 * s, len, wk: 1, cells: [CELL.heart, CELL.heart, CELL.broad], c0: C('#a3b39a'), c1: C('#eaf0d8'), flat: 0.8, droop: 0.5, sink: 0.4 * s, flat2: v > 0 }); }
    crown(L, tips.filter(() => R() < 0.3), R, { n: 1, rad: 0.3 * s, len: 0.7 * s, wk: 1, cells: [CELL.umbel], c0: white, c1: white, flat: 0.5, fwd: 0.3, droop: 0.1 });
    add('mahot' + v, finish(W, L, barkGrey, leafMat), { min: [3, 6][v], max: [7.5, 12][v], w: 0.5 });
  }

  // ---- grands feuillus du village et des remparts (camphrier, bois de couleurs) : fut droit, houppier ample et dense ----
  for (let v = 0; v < 5; v++) {
    const R = rng(4800 + v), W = new Geo(), L = new Geo(), tips = [], s = [1, 1.5, 2.1, 2.9, 2.7][v];
    const o = { wander: 0.28, lift: 0.1, kids: 3, spread: 0.7, up: 0.2, shrink: 0.7, bark: white, depth: 3, flare: 0.7 };
    branch(W, V(0, -0.3, 0), V((R() - 0.5) * 0.12, 1, (R() - 0.5) * 0.12).normalize(), 3.4 * s, 0.2 * s, 3, R, o, tips);
    const dark = v % 2 === 0, len = Math.min(1.35 * s, 1.3), n = Math.round(6 * (1.35 * s / len) ** 1.4);
    // cartes plafonnees a 1,75 m (feuilles d'une quinzaine de cm) et multipliees : le houppier des grands arbres reste fin
    crown(L, tips, R, { n, rad: 0.58 * s, len, wk: 0.95, cells: dark ? [CELL.bush, CELL.bush, CELL.small] : [CELL.bush, CELL.broad, CELL.bush], c0: dark ? C('#8a9a84') : C('#9aab8a'), c1: dark ? C('#d5e2c4') : C('#ecf2d0'), flat: 0.8, droop: 0.35, sink: 0.5 * s, flat2: v > 0 });
    add('feuillu' + v, finish(W, L, v % 2 ? barkMossy : barkGrey, leafMat), { min: [3, 9, 13, 19, 18][v], max: [10, 15, 22, 99, 99][v], w: 0.6, under: v < 1, garden: v < 1 ? 'fruitier' : undefined });
  }

  // ---- cryptomeria (plantations autour du village) : fut droit a l'ecorce rousse, houppier conique dense, rameaux retombants ----
  for (let v = 0; v < 3; v++) {
    const R = rng(6100 + v), W = new Geo(), L = new Geo(), H = [10, 14, 19][v], pts = [], lean = (R() - 0.5) * 0.35, r0 = 0.12 + H * 0.0085;
    const axis = (t) => V(lean * t * t, -0.3 + (H + 0.3) * t, 0);
    for (let k = 0; k <= 8; k++) pts.push(axis(k / 8));
    W.tube(pts, (t) => r0 * (1 - t * 0.92) + (t < 0.08 ? r0 * 0.4 * (1 - t / 0.08) ** 2 : 0), 10, (t) => mix(C('#8f9478'), white, Math.min(t * 6 + 0.3, 1)), 0.6);
    // houppier conique dense : verticilles serres de branches en eventail (une carte a plat + une carte de chant qui pend),
    // bout de branche releve, coeur sombre qui masque le fut ; le bas du fut reste nu
    const y0 = H * (0.2 + v * 0.04), st = 0.44 + v * 0.05, nL = Math.round((H - y0) / st), Rm = 1.35 + H * 0.08;
    for (let k = 0; k < 4; k++) { const t = k / 4, yy = y0 + 0.9 + (H - y0 - 2.2) * t, rr = Rm * 0.42 * (1 - t * 0.72); L.blob(axis((yy + 0.3) / (H + 0.3)), rr, (H - y0) * 0.17, rr, CORE.clone().multiplyScalar(0.8), R); }
    for (let l = 0; l < nL; l++) {
      const t = l / (nL - 1), y = y0 + (H - y0 - 0.7) * t, rr = Rm * (0.16 + 0.84 * Math.pow(1 - t, 0.85)) * (t < 0.1 ? 0.62 + t * 3.8 : 1), nb = t > 0.8 ? 5 : t > 0.5 ? 7 : 8, o = axis((y + 0.3) / (H + 0.3));
      for (let b = 0; b < nb; b++) {
        const a = (b + R() * 0.6) / nb * TAU + l * 2.4, dh = V(Math.cos(a), 0, Math.sin(a)), ln = rr * (0.8 + R() * 0.4), dr = 0.1 + R() * 0.12 + (1 - t) * 0.14;
        const p = [o.clone().addScaledVector(dh, ln * 0.08), o.clone().addScaledVector(dh, ln * 0.55).add(V(0, -ln * dr, 0)), o.clone().addScaledVector(dh, ln).add(V(0, -ln * dr * 0.75, 0))];
        const c = jit(mix(C('#cfdcc0'), C('#f4f8e6'), R()), R, 0.2).multiplyScalar(1.2 * (0.82 + 0.18 * t)), c0 = c.clone().multiplyScalar(0.62), nO = dh.clone().add(V(0, 0.7, 0)).normalize();
        L.strip(p, ln * 0.82, CELL.conifer, c0, nO, 0, (R() - 0.5) * 0.5, c.clone().multiplyScalar(1.12));
        const q = p.map((w, k) => w.clone().add(V(0, -ln * (0.1 + 0.06 * k), 0)));
        L.strip(q, ln * (0.42 + R() * 0.16), CELL.conifer, c0, nO, 0, Math.PI / 2 + (R() - 0.5) * 0.5, c);
        if (t < 0.35 && b % 2 === 0) W.tube([o, p[1], p[2].clone().lerp(p[1], 0.4)], (u) => 0.035 * (1 - u * 0.7) * (1 + H * 0.03), 5, white, 0.6);
      }
    }
    for (let k = 0; k < 3; k++) { const c = C('#ffffff').multiplyScalar(1.3), top = axis(1); L.strip([top.clone().add(V(0, -1.5, 0)), top.clone().add(V(0, -0.5, 0)), top.clone().add(V(0, 0.45, 0))], 1.15, CELL.conifer, c, V(Math.cos(k * 1.05), 0.6, Math.sin(k * 1.05)).normalize(), 0, k * Math.PI / 3, c); }
    add('cryptomeria' + v, finish(W, L, barkCrypto, leafMat), { min: [7, 11, 16][v], max: [13, 19, 32][v], w: 0.7, slim: true });
  }

  // ---- calumet : touffe serree de chaumes arques, bouquets de feuilles etroites a chaque noeud ----
  for (let v = 0; v < 2; v++) {
    const R = rng(4500 + v), W = new Geo(), L = new Geo(), nC = 52 + v * 16;
    L.blob(V(0, 2.6, 0), 0.9 + v * 0.2, 2.2, 0.9 + v * 0.2, CORE, R);
    for (let k = 0; k < nC; k++) {
      const a = R() * TAU, r0 = Math.sqrt(R()) * (0.75 + v * 0.2), h = 4.2 + R() * 3.4, bend = 0.3 + R() * 1.5, pts = [];
      for (let j = 0; j <= 5; j++) { const t = j / 5; pts.push(V(Math.cos(a) * (r0 + bend * t * t), -0.1 + h * t - bend * 0.4 * t * t * t, Math.sin(a) * (r0 + bend * t * t))); }
      W.tube([pts[0], pts[1], pts[2], pts[3], pts[5]], (t) => 0.042 - 0.03 * t, k % 3 ? 3 : 5, jit(mix(C('#7c9150'), C('#a39a52'), R()), R).multiplyScalar(0.8), 1, true);
      for (let j = 1; j <= 5; j++) for (let q = 0; q < (j > 2 ? 4 : j > 1 ? 3 : 1); q++) {
        const d = randDir(R, 0.5).add(V(Math.cos(a) * 0.5, 0.15, Math.sin(a) * 0.5)).normalize(), c = jit(mix(C('#aebb98'), C('#e6eec8'), R()), R, 0.2).multiplyScalar(0.8 + 0.06 * j), b = pts[j].clone().lerp(pts[j - 1], R()), ln = 0.7 + R() * 0.5;
        L.card(b, d, ln, ln * 0.85, CELL.bamboo, c, d.clone().add(UP).normalize(), R() * Math.PI, 0.8, c.clone().multiplyScalar(1.12), 0, true);
      }
    }
    add('calumet' + v, finish(W, L, surfaceDetail(new THREE.MeshStandardMaterial({ ...pbr('bamboo'), vertexColors: true, roughness: 0.7 }), { strength: 0.06 }), leafMat), { min: 2.5, max: 7.5, w: 0.5, under: true });
  }

  // arbuste en dome : cartes rayonnantes depuis le pied
  const dome = (L, R, n, rad, hgt, cells, c0, c1, o = {}) => {
    // coeur petit et tres sombre : il doit se lire comme l'ombre de l'interieur, jamais comme un volume
    if (o.core !== 0) L.blob(V(0, (o.y0 ?? 0.1) + hgt * (o.lift < 0 ? 0.05 : 0.36), 0), rad * 0.56, hgt * (o.lift < 0 ? 0.6 : 0.4), rad * 0.56, CORE.clone().multiplyScalar((o.coreGain ?? 1) * 0.5), R);
    for (let k = 0; k < n; k++) {
      const d = randDir(R, 1); d.y = Math.abs(d.y) * (o.squash ?? 1) + (o.lift ?? 0.1); d.normalize();
      const rr = 0.35 + 0.65 * Math.sqrt(R()), tip = V(d.x * rad * rr, (o.y0 ?? 0.1) + d.y * hgt * rr, d.z * rad * rr), len = (o.len ?? 0.5) * (0.8 + R() * 0.4);
      const c = jit(mix(c0, c1, R() * rr), R, 0.18).multiplyScalar((0.62 + 0.38 * rr) * (o.gain ?? 1));
      L.card(tip.clone().addScaledVector(d, -len * 0.75), d.clone().add(randDir(R, 1).multiplyScalar(0.35)).normalize(), len, len * (o.wk ?? 0.9), cells[(R() * cells.length) | 0], c, d, R() * Math.PI, o.droop ?? 0.2, c.clone().multiplyScalar(1.1));
    }
  };

  // ---- fleurs jaunes (millepertuis des Hauts) : arbuste dense, petites feuilles lanceolees, corolles jaunes ----
  for (let v = 0; v < 3; v++) {
    const R = rng(4600 + v), W = new Geo(), L = new Geo(), nS = 6 + v;
    for (let k = 0; k < nS; k++) { const a = k / nS * TAU + R() * 0.5, sp = 0.25 + R() * 0.3, h = (0.7 + R() * 0.35) * [1, 0.8, 1.1][v]; W.tube([V(0, -0.05, 0), V(Math.cos(a) * sp * 0.4, h * 0.5, Math.sin(a) * sp * 0.4), V(Math.cos(a) * sp, h, Math.sin(a) * sp)], (t) => 0.022 - 0.014 * t, 5, C('#7a6650'), 1); }
    dome(L, R, 190 + v * 25, [0.95, 1.1, 0.85][v], [2.0, 1.75, 2.15][v], [CELL.small, CELL.small, CELL.yellow, v === 2 ? CELL.yellow : CELL.small], C('#a3b890'), C('#f4f7d6'), { len: 0.5, y0: 0.15, squash: [1, 0.8, 1.2][v] });
    add('fleursjaunes' + v, finish(W, L, barkMossy, leafMat), { min: 1.2, max: 3.6, w: 0.5, under: true, hedge: true, garden: 'arbuste' });
  }
  // ---- arbuste taille jaune-vert des jardins et de la place (boule dense) ----
  // quatre ports : boule, coussin etale, ovoide dresse, boule irreguliere a deux lobes
  for (let v = 0; v < 4; v++) {
    const R = rng(4700 + v), W = new Geo(), L = new Geo(), rad = [0.58, 0.7, 0.46, 0.5][v], hg = [0.62, 0.46, 0.78, 0.56][v], y0 = [0.5, 0.36, 0.62, 0.46][v];
    const c0 = [C('#f2ee8a'), C('#e2e884'), C('#eee27c'), C('#dfe890')][v], c1 = [C('#ffffb0'), C('#f6fbb0'), C('#fff6a4'), C('#f4ffb4')][v];
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; W.tube([V(0, -0.05, 0), V(Math.cos(a) * 0.2, 0.45, Math.sin(a) * 0.2)], 0.02, 5, C('#6a5a48'), 1); }
    dome(L, R, v === 3 ? 170 : 240, rad, hg, [CELL.small], c0, c1, { len: 0.28, y0, squash: 1, lift: -0.25, wk: 1, gain: 1.9, coreGain: 3.4 });
    if (v === 3) { const L2 = new Geo(); dome(L2, R, 110, 0.36, 0.44, [CELL.small], c0, c1, { len: 0.26, y0: 0.42, squash: 1, lift: -0.25, wk: 1, gain: 1.9, coreGain: 3.4 }); const b0 = L.p.length / 3; for (let i = 0; i < L2.p.length; i += 3) { L.p.push(L2.p[i] + 0.4, L2.p[i + 1], L2.p[i + 2] + 0.22); } L.n.push(...L2.n); L.c.push(...L2.c); L.uv.push(...L2.uv); for (const i of L2.i) L.i.push(b0 + i); }
    add('dore' + v, finish(W, L, plain, leafMat), { min: 99, max: 99, w: 0 });
  }

  // ---- haie taillee des cours (bloc dense de petites feuilles) : verte, fleurie, jaune-vert ----
  for (let v = 0; v < 3; v++) {
    const R = rng(6200 + v), W = new Geo(), L = new Geo(), hx = 0.64, hz = 0.36, h = 1.3;
    const cells = [[CELL.small, CELL.small, CELL.bush], [CELL.small, CELL.azalea, CELL.small, CELL.bush], [CELL.small, CELL.small, CELL.yellow, CELL.small]][v], c0 = [C('#8f9f88'), C('#a2b096'), C('#b9c08e')][v], c1 = [C('#d2dcc0'), C('#f0f4e0'), C('#f2f0c0')][v];
    for (let k = 0; k < 3; k++) { const x = -hx * 0.6 + k * hx * 0.6; W.tube([V(x, -0.05, 0), V(x + (R() - 0.5) * 0.15, h * 0.3, (R() - 0.5) * 0.15)], 0.02, 5, C('#4a3f33'), 1); }
    L.blob(V(0, h * 0.5, 0), hx * 1.05, h * 0.5, hz * 0.86, CORE.clone().multiplyScalar(v ? 1.25 : 1), R);
    for (let k = 0; k < 215; k++) {
      const f = R(); let p, n;
      if (f < 0.28) { p = V((R() * 2 - 1) * hx, h + (R() - 0.5) * 0.08, (R() * 2 - 1) * hz); n = V((R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5); }
      else if (f < 0.82) { const sd = R() < 0.5 ? -1 : 1; p = V((R() * 2 - 1) * hx, 0.04 + Math.pow(R(), 1.35) * (h - 0.04), sd * hz); n = V((R() - 0.5) * 0.4, 0.35, sd); }
      else { const sd = R() < 0.5 ? -1 : 1; p = V(sd * hx, 0.04 + Math.pow(R(), 1.35) * (h - 0.04), (R() * 2 - 1) * hz); n = V(sd, 0.35, (R() - 0.5) * 0.4); }
      n.normalize(); const d = n.clone().add(randDir(R, 1).multiplyScalar(0.55)).normalize(), len = 0.36 + R() * 0.16;
      const c = jit(mix(c0, c1, R()), R, 0.2).multiplyScalar(0.8 + 0.2 * p.y / h);
      L.card(p.clone().addScaledVector(d, -len * 0.72), d, len, len * 0.95, cells[(R() * cells.length) | 0], c, n, R() * Math.PI, 0.1, c.clone().multiplyScalar(1.1), 0, true);
    }
    add('haie' + v, finish(W, L, plain, leafMat), { min: 99, max: 99, w: 0, hedge: true, garden: 'haie', small: true });
  }

  // ================= JARDINS CREOLES =================
  // ---- bananier : faux-tronc, grandes feuilles en pagaie dechirees, feuilles seches pendantes ----
  for (let v = 0; v < 2; v++) {
    const R = rng(4900 + v), W = new Geo(), L = new Geo();
    for (let st = 0; st < 2 + v; st++) {
      const ox = st ? (R() - 0.5) * 1.3 : 0, oz = st ? (R() - 0.5) * 1.3 : 0, h = st ? 1.2 + R() * 1.1 : 2.3 + v * 0.4, lean = V((R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3);
      const pts = []; for (let k = 0; k <= 4; k++) pts.push(V(ox + lean.x * (k / 4) ** 2, -0.1 + (h + 0.1) * k / 4, oz + lean.z * (k / 4) ** 2));
      W.tube(pts, (t) => (0.16 - 0.07 * t) * (st ? 0.7 : 1), 10, jit(mix(C('#8f9a5c'), C('#8a744c'), R()), R), 1);
      const nL = st ? 6 : 11;
      for (let k = 0; k < nL; k++) {
        const yaw = k / nL * TAU + R() * 0.6, dh = V(Math.cos(yaw), 0, Math.sin(yaw)), ln = (st ? 1.4 : 2.2) * (0.85 + R() * 0.3), rise = ln * (0.8 - k / nL * 0.8), sag = ln * (0.25 + R() * 0.35), p = [];
        for (let j = 0; j <= 5; j++) { const t = j / 5; p.push(pts[4].clone().addScaledVector(dh, ln * t * 0.85).add(V(0, rise * t - sag * t * t, 0))); }
        const dry = !st && k >= nL - 1, c = dry ? C('#9a7440') : jit(C('#b4c6a0'), R, 0.2);
        L.strip(p, ln * 0.46, CELL.banana, c, null, 0.06, (R() - 0.5) * 1.4, c.clone().multiplyScalar(dry ? 0.8 : 1.08));
      }
    }
    add('bananier' + v, finish(W, L, barkMossy, leafMat), { min: 99, max: 99, w: 0, garden: 'bananier' });
  }
  // ---- hortensia : boule de feuilles sombres couverte d'inflorescences bleues, roses ou mauves ----
  // tetes de 15 a 20 cm, nombreuses, de teinte inegale (jeunes tetes vert creme, tetes passees plus ternes)
  [['#8ea4ea', '#c1ccf6'], ['#e79bbb', '#f8d0de'], ['#a993e0', '#d8caf4'], ['#8fa0e6', '#c9b4ee']].forEach(([a, b], v) => {
    const R = rng(5000 + v), W = new Geo(), L = new Geo(), rad = 0.62 + (v % 2) * 0.08, hg = 0.92 - (v % 2) * 0.1;
    for (let k = 0; k < 4; k++) { const an = k / 4 * TAU + R(); W.tube([V(0, -0.05, 0), V(Math.cos(an) * 0.16, 0.3, Math.sin(an) * 0.16)], 0.016, 5, C('#5a4c3a'), 1); }
    dome(L, R, 84, rad, hg, [CELL.broad, CELL.broad, CELL.bush], C('#7f9a7a'), C('#c6dcae'), { len: 0.44, y0: 0.05, wk: 0.95 });
    for (let k = 0; k < 64; k++) {
      const d = randDir(R, 1); d.y = Math.abs(d.y) * 0.95 + 0.12; d.normalize();
      const rr = k < 54 ? 1 : 0.72, p = V(d.x * rad * rr, 0.14 + d.y * hg * rr, d.z * rad * rr), r = 0.078 + R() * 0.032, q = R();
      const c = q < 0.1 ? jit(C('#dfe8c0'), R, 0.12) : jit(mix(C(a), C(b), R()), R, 0.16).lerp(C('#cfc6d8'), q > 0.9 ? 0.4 : 0);
      L.head(p, d.clone().add(V(0, 0.35, 0)).normalize(), r, c, CELL.hydrangea, R);
    }
    add('hortensia' + v, finish(W, L, plain, leafMat), { min: 99, max: 99, w: 0, garden: 'hortensia' });
  });
  // ---- azalee : petit arbuste couvert de fleurs roses ----
  {
    const R = rng(5100), W = new Geo(), L = new Geo();
    dome(L, R, 120, 0.55, 0.9, [CELL.azalea, CELL.azalea, CELL.small], C('#b4c4a4'), C('#ffffff'), { len: 0.36, y0: 0.08 });
    add('azalee0', finish(W, L, plain, leafMat), { min: 99, max: 99, w: 0, garden: 'azalee' });
  }
  // ---- arum : touffe de feuilles sagittees et spathes blanches (tres present dans les jardins de Salazie) ----
  {
    const R = rng(5200), W = new Geo(), L = new Geo();
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + R(), d = V(Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45).normalize(), c = jit(C('#e9f2de'), R, 0.2); L.card(V(Math.cos(a) * 0.08, -0.03, Math.sin(a) * 0.08), d, 0.75 + R() * 0.25, 0.75, CELL.arum, c, d.clone().add(UP).normalize(), R() * Math.PI, 0.5, c); }
    add('arum0', finish(W, L, plain, leafMat), { min: 99, max: 99, w: 0, garden: 'arum' });
  }
  // ---- fougere de sous-bois et de plate-bande : rosette de frondes arquees ----
  for (let v = 0; v < 2; v++) {
    const R = rng(5500 + v), W = new Geo(), L = new Geo(), n = 9 + v * 3;
    for (let k = 0; k < n; k++) {
      const yaw = k / n * TAU + R() * 0.5, dh = V(Math.cos(yaw), 0, Math.sin(yaw)), ln = 0.6 + R() * 0.3, rise = 1.05 - (k % 3) * 0.22, p = [];
      for (let j = 0; j <= 4; j++) { const t = j / 4; p.push(V(0, 0, 0).addScaledVector(dh, 0.03 + ln * t * (0.55 + 0.45 * t)).add(V(0, rise * t - 0.5 * t * t, 0))); }
      const c = jit(mix(C('#a9bb94'), C('#dfe8c4'), R()), R, 0.2); L.strip(p, ln * 0.42, CELL.fern, c, null, 0.08, (R() - 0.5) * 0.5, c.clone().multiplyScalar(1.12));
    }
    add('fougere' + v, finish(W, L, plain, leafMat), { min: 0.5, max: 1.1, w: 0, under: true, ground: true, garden: 'fougere' });
  }
  // ---- songe (taro) : grandes feuilles en coeur sur de longs petioles, au frais des ravines et des cours ----
  {
    const R = rng(5600), W = new Geo(), L = new Geo();
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + R(), d = V(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize(), c = jit(mix(C('#b7cf9c'), C('#eef8cc'), R()), R, 0.2); L.card(V(Math.cos(a) * 0.06, -0.03, Math.sin(a) * 0.06), d, 0.95 + R() * 0.3, 1.0, CELL.heart, c, d.clone().add(UP).normalize(), R() * Math.PI, 0.55, c); }
    add('songe0', finish(W, L, plain, leafMat), { min: 99, max: 99, w: 0, garden: 'songe' });
  }
  // ---- geranium en pot de terre cuite ----
  for (let v = 0; v < 2; v++) {
    const R = rng(5300 + v), W = new Geo(), L = new Geo(), terra = jit(C(v ? '#a8583a' : '#b9694a'), R, 0.1), pr = 0.13 + v * 0.03, ph = 0.24 + v * 0.05;
    W.tube([V(0, 0, 0), V(0, ph * 0.86, 0), V(0, ph * 0.87, 0), V(0, ph, 0)], (t) => t < 0.6 ? pr * (0.7 + 0.3 * t / 0.6) : pr * 1.12, 12, terra, 1);
    W.disc(V(0, ph - 0.015, 0), pr * 1.08, C('#3a2c20'));
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + R(), d = V(Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7).normalize(), c = jit(C('#f4f4ea'), R, 0.15); L.card(V(Math.cos(a) * 0.03, ph - 0.03, Math.sin(a) * 0.03), d, 0.34 + R() * 0.12, 0.4, CELL.geranium, c, d.clone().add(UP).normalize(), R() * Math.PI, 0.3, c); }
    add('geranium' + v, finish(W, L, plain, leafMat), { min: 99, max: 99, w: 0, garden: 'geranium' });
  }
  // ---- chouchou (chayote) sur treille : poteaux, traverses, tapis de feuilles en coeur et sarments retombants ----
  {
    const R = rng(5400), W = new Geo(), L = new Geo(), wood = C('#8a7a66'), hx = 1.5, hz = 1.0, h = 2.0;
    for (const [x, z] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) W.tube([V(x, -0.2, z), V(x, h, z)], 0.04, 6, jit(wood, R), 1);
    for (const z of [-hz, 0, hz]) W.tube([V(-hx - 0.2, h, z), V(hx + 0.2, h, z)], 0.028, 5, jit(wood, R), 1);
    for (let k = 0; k < 6; k++) { const x = -hx + k * hx * 2 / 5; W.tube([V(x, h + 0.03, -hz - 0.15), V(x, h + 0.03, hz + 0.15)], 0.02, 5, jit(wood, R), 1); }
    for (let k = 0; k < 110; k++) {
      const p = V((R() * 2 - 1) * (hx + 0.25), h - 0.05 + R() * 0.3, (R() * 2 - 1) * (hz + 0.25)), d = randDir(R, 0.7), c = jit(mix(C('#b9cf9c'), C('#f4fbd0'), R()), R, 0.2);
      L.card(p, d, 0.7 + R() * 0.35, 0.8, CELL.heart, c, UP, R() * Math.PI, 0.3, c);
    }
    for (let k = 0; k < 44; k++) {   // sarments qui retombent sur les bords et grimpent aux poteaux
      const e = (R() * 4) | 0, t = R() * 2 - 1, p = e < 2 ? V(t * hx, h, (e ? 1 : -1) * (hz + 0.15)) : V((e === 2 ? 1 : -1) * (hx + 0.15), h, t * hz), c = jit(mix(C('#a9c08c'), C('#e6f2c0'), R()), R, 0.2);
      L.card(p, V((R() - 0.5) * 0.3, -1, (R() - 0.5) * 0.3).normalize(), 0.6 + R() * 0.8, 0.7, CELL.heart, c, p.clone().setY(0).normalize().add(V(0, 0.4, 0)).normalize(), R() * Math.PI, 0, c);
    }
    add('chouchou0', finish(W, L, plain, leafMat), { min: 99, max: 99, w: 0, garden: 'chouchou' });
  }
  return out;
}
