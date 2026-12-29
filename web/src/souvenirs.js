// Le fil conducteur : neuf petites scenes de vie posees dans le village, une rose pres de chacune,
// un carnet qui se remplit, et un rosier au cimetiere qui fleurit a mesure. Rien n'est nomme : les objets parlent.
import * as THREE from 'three';
import { SOUVENIRS, FIN } from './souvenirs-textes.js';

const CLE = 'hellbourg.souvenirs.v1', TAU = Math.PI * 2;
const C = (h) => new THREE.Color(h);

// ------------------------------------------------------------------ petit modeleur (boites, cylindres), couleurs par sommet
function builder() {
  const p = [], c = [];
  const tri = (a, b, d, col) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) c.push(col.r, col.g, col.b); };
  const quad = (a, b, d, e, col) => { tri(a, b, d, col); tri(a, d, e, col); };
  const api = {
    box(cx, cy, cz, hx, hy, hz, col, rot = 0) {
      const co = Math.cos(rot), si = Math.sin(rot), P = (i, j, k) => { const x = hx * i, z = hz * k; return [cx + x * co + z * si, cy + hy * j, cz - x * si + z * co]; };
      quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), col); quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), col);
      quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), col); quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), col);
      quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), col); quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), col);
      return api;
    },
    cyl(cx, y0, cz, r0, r1, h, col, n = 14, top = col) {
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, b = (i + 1) / n * TAU, A = (r, t, y) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
        quad(A(r0, b, y0), A(r0, a, y0), A(r1, a, y0 + h), A(r1, b, y0 + h), col);
        if (top) tri([cx, y0 + h, cz], A(r1, b, y0 + h), A(r1, a, y0 + h), top);
      }
      return api;
    },
    ball(cx, cy, cz, r, col, n = 10) {
      const m = 6; for (let j = 0; j < m; j++) { const a0 = -Math.PI / 2 + j / m * Math.PI, a1 = -Math.PI / 2 + (j + 1) / m * Math.PI; api.cyl(cx, cy + Math.sin(a0) * r, cz, Math.cos(a0) * r, Math.cos(a1) * r, (Math.sin(a1) - Math.sin(a0)) * r, col, n, null); }
      return api;
    },
    mesh(mat) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
    },
  };
  return api;
}

// ------------------------------------------------------------------ les objets
const BOIS = C('#7a5a3c'), BOIS2 = C('#5f4630'), PAILLE = C('#d2b673'), BLANC = C('#eeece4'), NOIR = C('#151312'), FER = C('#8b8f90'), SUIE = C('#1c1a19');
const rose = (g, x, z, s = 1) => {                  // une rose dans une boite de conserve
  g.cyl(x, 0, z, 0.045 * s, 0.045 * s, 0.1 * s, C('#8d8478'), 10, C('#3a2a20')).box(x, 0.2 * s, z, 0.006, 0.11 * s, 0.006, C('#2f5a2a'));
  g.box(x + 0.03, 0.2 * s, z, 0.03, 0.004, 0.018, C('#356b2e'), 0.5).box(x - 0.03, 0.16 * s, z, 0.03, 0.004, 0.018, C('#356b2e'), -0.6);
  g.cyl(x, 0.3 * s, z, 0.012, 0.034, 0.03, C('#a0122a'), 8, null).cyl(x, 0.33 * s, z, 0.034, 0.022, 0.025, C('#c21a36'), 8, C('#8f0f24'));
};
const caisse = (g, x, z, h = 0.22, col = BOIS) => { g.box(x, h / 2, z, 0.17, h / 2, 0.13, col); for (const k of [-1, 1]) g.box(x, h * 0.5, z + 0.133 * k, 0.17, 0.012, 0.004, BOIS2); };
const OBJETS = {
  chapeau(g) {
    g.box(0, 0.2, 0, 0.5, 0.025, 0.16, BOIS); for (const k of [-1, 1]) g.box(0.36 * k, 0.09, 0, 0.06, 0.09, 0.14, C('#6f6f6c'));
    g.cyl(0.12, 0.225, 0, 0.2, 0.2, 0.012, PAILLE, 18).cyl(0.12, 0.237, 0, 0.095, 0.088, 0.085, PAILLE, 16).cyl(0.12, 0.238, 0, 0.097, 0.096, 0.022, C('#3b2b22'), 16, null);
    rose(g, -0.33, 0.02, 0.9); g.sub = { rose: [-0.33, 0.02] };
  },
  cafe(g) {
    caisse(g, 0, 0, 0.24);
    g.cyl(-0.05, 0.24, 0, 0.05, 0.047, 0.09, FER, 12).cyl(-0.05, 0.33, 0, 0.045, 0.04, 0.075, C('#9a9d9c'), 12, C('#6d7071')).box(0.008, 0.3, 0, 0.012, 0.035, 0.006, FER).box(-0.105, 0.3, 0, 0.02, 0.006, 0.006, FER);
    g.cyl(0.09, 0.24, 0.03, 0.045, 0.05, 0.006, BLANC, 12).cyl(0.09, 0.246, 0.03, 0.022, 0.03, 0.042, BLANC, 12, C('#1a0f0a')).box(0.125, 0.268, 0.03, 0.008, 0.012, 0.004, BLANC);
    rose(g, 0.3, 0.1);
  },
  feu(g) {
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; g.box(Math.cos(a) * 0.2, 0.07, Math.sin(a) * 0.2, 0.08, 0.07, 0.06, C('#3b3936'), -a); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; g.box(Math.cos(a) * 0.16, 0.035, Math.sin(a) * 0.16, 0.19, 0.022, 0.022, C('#3a2a1e'), -a); }
    g.cyl(0, 0.14, 0, 0.14, 0.18, 0.17, SUIE, 14, null).cyl(0, 0.31, 0, 0.19, 0.185, 0.015, SUIE, 14).cyl(0, 0.325, 0, 0.03, 0.02, 0.03, SUIE, 8);
    for (const k of [-1, 1]) g.box(0.2 * k, 0.27, 0, 0.025, 0.008, 0.02, SUIE);
    rose(g, 0.55, 0.3);
  },
  grains(g) {
    g.cyl(-0.18, 0, 0, 0.15, 0.13, 0.3, C('#b39a6c'), 12, C('#5a1410')).cyl(0.16, 0, 0.08, 0.14, 0.12, 0.26, C('#a89065'), 12, C('#5b5a2a'));
    g.cyl(0.02, 0, -0.34, 0.24, 0.26, 0.035, C('#c4a565'), 16, C('#6b2018'));
    rose(g, 0.42, -0.2);
  },
  mercredi(g) {
    g.box(0, 0.42, 0, 0.42, 0.015, 0.28, BOIS); for (const i of [-1, 1]) for (const k of [-1, 1]) g.box(0.37 * i, 0.2, 0.23 * k, 0.02, 0.2, 0.02, BOIS2);
    g.box(0, 0.437, 0, 0.36, 0.003, 0.3, C('#d9d4c6'));
    for (const [x, z] of [[-0.24, -0.13], [0.0, 0.13], [0.24, -0.13], [-0.24, 0.13], [0.24, 0.13]]) g.cyl(x, 0.44, z, 0.05, 0.075, 0.012, BLANC, 12).cyl(x, 0.452, z, 0.05, 0.03, 0.022, C('#e9d48a'), 10);
    g.cyl(0, 0.44, -0.1, 0.07, 0.09, 0.07, C('#8d9092'), 12, C('#e9d48a'));
    rose(g, 0.62, 0.3);
  },
  chaises(g) {
    const cols = ['#3f6a52', '#7a5a3c', '#8a2f2a', '#c9c2ae', '#2f4f6b', '#6b5238'];
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.36, z = Math.abs(i - 2.5) * 0.07, h = 0.22 + (i % 3) * 0.03, col = C(cols[i]), r = (i - 2.5) * -0.12;
      g.box(x, h, z, 0.14, 0.012, 0.14, col, r); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + 0.12 * a, h / 2, z + 0.12 * b, 0.014, h / 2, 0.014, col, r);
      g.box(x, h + 0.17, z - 0.13, 0.14, 0.035, 0.012, col, r); for (const a of [-1, 1]) g.box(x + 0.12 * a, h + 0.1, z - 0.13, 0.014, 0.1, 0.014, col, r);
    }
    rose(g, 1.15, 0.15);
  },
  jouets(g) {
    g.ball(0, 0.09, 0, 0.09, C('#c9372c')).box(0.32, 0.06, 0.1, 0.11, 0.03, 0.06, C('#2f5f8a'), 0.4);
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.cyl(0.32 + 0.08 * a, 0.0, 0.1 + 0.07 * b, 0.03, 0.03, 0.03, NOIR, 8);
    for (const [x, z, col] of [[-0.2, 0.18, '#3f8a5a'], [-0.26, 0.12, '#d9b23a'], [-0.16, 0.26, '#7a3f9a']]) g.ball(x, 0.014, z, 0.014, C(col), 6);
    rose(g, 0.1, -0.35);
  },
  chapelet(g) {
    g.box(0, 0.2, 0, 0.45, 0.02, 0.13, BOIS2); for (const k of [-1, 1]) g.box(0.36 * k, 0.09, 0, 0.03, 0.09, 0.12, BOIS2);
    for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; g.ball(Math.cos(a) * 0.09 + 0.1, 0.226, Math.sin(a) * 0.055, 0.006, C('#2a1c14'), 5); }
    g.box(0.215, 0.224, 0, 0.022, 0.003, 0.004, C('#b9b3a4')).box(0.208, 0.224, 0, 0.004, 0.003, 0.012, C('#b9b3a4'));
    rose(g, -0.28, 0, 0.9);
  },
  chats(g) {
    g.cyl(0, 0, 0, 0.07, 0.095, 0.045, BLANC, 12, C('#d8d2bf')).cyl(0, 0.045, 0, 0.095, 0.097, 0.006, C('#2f4f8a'), 12, null);
    g.cyl(0.24, 0, 0.05, 0.06, 0.08, 0.04, C('#9aa0a2'), 12, C('#5d7f8a'));
    rose(g, -0.26, 0.05);
  },
};

// les meubles sont modeles petits : on les ramene a taille reelle (table 75 cm, chaise 43 cm)
const ECHELLE = { mercredi: 1.75, chaises: 1.95, feu: 1.35, grains: 1.3, chapelet: 1.5, jouets: 1.15 };

// ------------------------------------------------------------------ le rosier du cimetiere
// Buisson de rosier ancien : cannes ligneuses arquees, feuilles composees dentelees, boutons qui s'ouvrent en roses.
function feuilleTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  // feuille composee : cinq folioles dentelees sur un petiole
  g.strokeStyle = '#3d5a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(2, 32); g.lineTo(112, 32); g.stroke();
  const fol = (x, y, rx, ry, rot) => { g.save(); g.translate(x, y); g.rotate(rot); const gr = g.createLinearGradient(-rx, 0, rx, 0); gr.addColorStop(0, '#2c5a26'); gr.addColorStop(1, '#4a7d35'); g.fillStyle = gr; g.beginPath();
    for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, k = 1 + (i % 2 ? 0.1 : 0); const px = Math.cos(a) * rx * k, py = Math.sin(a) * ry * k * (1 - 0.25 * Math.cos(a)); if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,50,18,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-rx, 0); g.lineTo(rx, 0); g.stroke(); g.restore(); };
  fol(104, 32, 20, 11, 0); fol(70, 15, 17, 9, -0.5); fol(70, 49, 17, 9, 0.5); fol(36, 17, 14, 8, -0.5); fol(36, 47, 14, 8, 0.5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function rosier(n) {
  // Un vase de roses pose sur une pierre : une tige de plus a chaque souvenir retrouve.
  const group = new THREE.Group(), fleurs = []; let seed = 7919; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const V2 = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
  // pierre de basalte
  const pierre = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.36), new THREE.MeshStandardMaterial({ color: 0x2b2a29, roughness: 0.97 }));
  pierre.position.y = 0.07; pierre.rotation.y = 0.25; pierre.castShadow = pierre.receiveShadow = true; group.add(pierre);
  // vase de faience blanc casse, filet bleu
  const Y0 = 0.14, prof = [[0.001, 0], [0.07, 0], [0.078, 0.012], [0.1, 0.07], [0.112, 0.14], [0.104, 0.2], [0.075, 0.255], [0.058, 0.29], [0.06, 0.315], [0.074, 0.335], [0.066, 0.335], [0.05, 0.31]];
  const vase = new THREE.Mesh(new THREE.LatheGeometry(V2(prof), 28), new THREE.MeshPhysicalMaterial({ color: 0xe9e4d6, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.25, side: THREE.DoubleSide }));
  vase.position.y = Y0; vase.castShadow = true; group.add(vase);
  const filet = new THREE.Mesh(new THREE.LatheGeometry(V2([[0.1135, 0.128], [0.1145, 0.14], [0.1135, 0.152]]), 28), new THREE.MeshStandardMaterial({ color: 0x2f4f8a, roughness: 0.4 }));
  filet.position.y = Y0; group.add(filet);
  // tiges, feuilles, roses
  const vert = new THREE.MeshStandardMaterial({ color: 0x35602b, roughness: 0.8 });
  const fm = new THREE.MeshStandardMaterial({ map: feuilleTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7 }), fg = new THREE.PlaneGeometry(0.15, 0.075); fg.translate(0.075, 0, 0);
  const reds = [0x7d0c1f, 0x9c1228, 0xb81c36].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide }));
  const petales = (r, h, open, k) => { const g = new THREE.LatheGeometry(V2([[r * 0.2, 0], [r * 0.75, h * 0.3], [r * open, h * 0.75], [r * open * 1.08, h], [r * open * 0.98, h * 1.04]]), 10); const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), t = P.getY(i) / h; P.setY(i, P.getY(i) + Math.cos(a * 5 + k) * 0.006 * t); } g.computeVertexNormals(); return g; };
  const top = Y0 + 0.335;
  for (let i = 0; i < n; i++) {
    // la premiere au centre, les autres en couronne ouverte
    const ring = i === 0 ? 0 : i < 4 ? 1 : 2, a = i === 0 ? 0 : ring === 1 ? (i - 1) / 3 * TAU + 0.5 : (i - 4) / 5 * TAU + 0.2, lean = [0.02, 0.1, 0.2][ring] + R() * 0.03, len = [0.36, 0.3, 0.24][ring] + R() * 0.04;
    const o = new THREE.Vector3(Math.cos(a) * 0.012, top - 0.2, Math.sin(a) * 0.012), tip = new THREE.Vector3(Math.cos(a) * lean, top + len, Math.sin(a) * lean);
    const mid = o.clone().lerp(tip, 0.5); mid.x *= 0.75; mid.z *= 0.75;
    const curve = new THREE.CatmullRomCurve3([o, mid, tip]), st = new THREE.Group();
    const tige = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.0045, 5, false), vert); tige.castShadow = true; st.add(tige);
    for (let k = 0; k < 2; k++) { const lp = curve.getPoint(0.55 + k * 0.2), lf = new THREE.Mesh(fg, fm); lf.position.copy(lp); lf.rotation.set((R() - 0.5) * 0.8, -(a + (k ? 1.3 : -1.3) + (R() - 0.5) * 0.5), 0.35 + R() * 0.3, 'YXZ'); lf.castShadow = true; st.add(lf); }
    const fl = new THREE.Group(); fl.position.copy(tip); const dir = curve.getTangent(1); fl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); fl.rotateY(R() * TAU); fl.scale.setScalar(0.9 + R() * 0.25);
    const sep = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.03, 5), vert); sep.rotation.x = Math.PI; sep.position.y = -0.008; fl.add(sep);
    [[0.04, 0.05, 1.05, 2], [0.036, 0.058, 0.9, 1], [0.029, 0.064, 0.78, 2], [0.021, 0.068, 0.64, 1], [0.012, 0.07, 0.5, 0]].forEach(([r, h, op, mi], k) => { const c = new THREE.Mesh(petales(r, h, op, k * 1.7), reds[mi]); c.rotation.y = k * 0.63; c.castShadow = true; fl.add(c); });
    st.add(fl); group.add(st); fleurs.push(st);
  }
  return { group, fleurs };
}

// ------------------------------------------------------------------ emplacements
function inPoly(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
export function emplacements(world) {
  const B = world.buildings, near = (x, z, m) => B.some((b) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of b.p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } return x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m && (inPoly(b.p, x, z) || b.p.some((q, i) => { const r = b.p[(i + 1) % b.p.length], dx = r[0] - q[0], dz = r[1] - q[1], t = Math.min(1, Math.max(0, ((x - q[0]) * dx + (z - q[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - q[0] - dx * t, z - q[1] - dz * t) < m; })); });
  const wayDist = (x, z) => { let d = 1e9; for (const w of world.ways) for (let i = 0; i < w.p.length - 1; i++) { const a = w.p[i], b = w.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - (w.w || 3) / 2); } return d; };
  const flat = (x, z, r) => { const h = world.heightAt(x, z); let m = 0; for (let i = 0; i < 6; i++) m = Math.max(m, Math.abs(world.heightAt(x + Math.cos(i) * r, z + Math.sin(i) * r) - h)); return m; };
  // la petite case : une maison modeste, a l'ecart de la rue principale, avec une cour libre et plane devant un long mur
  let best = null;
  for (const b of B) {
    if (b.area < 34 || b.area > 78 || b.name || (b.tags && Object.keys(b.tags).length) || ['hut', 'roof', 'ruins', 'container', 'greenhouse', 'church'].includes(b.type)) continue;
    const cx = b.p.reduce((s, q) => s + q[0], 0) / b.p.length, cz = b.p.reduce((s, q) => s + q[1], 0) / b.p.length, dC = Math.hypot(cx - 20, cz - 18);
    if (dC < 110 || dC > 300 || !world.inPlay?.(cx, cz, 30)) continue;
    for (let i = 0; i < b.p.length; i++) {
      const a = b.p[i], q = b.p[(i + 1) % b.p.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 6) continue;
      const tx = (q[0] - a[0]) / L, tz = (q[1] - a[1]) / L; let nx = -tz, nz = tx; const mx = (a[0] + q[0]) / 2, mz = (a[1] + q[1]) / 2;
      if ((mx + nx - cx) * nx + (mz + nz - cz) * nz < 0) { nx = -nx; nz = -nz; }
      const yx = mx + nx * 3.4, yz = mz + nz * 3.4; let ok = true;
      for (const [s, o] of [[0, 3.4], [-4, 2.5], [4, 2.5], [-5, 5], [5, 5], [0, 6.2], [-2.5, 0.8], [2.5, 0.8]]) { const x = mx + tx * s + nx * o, z = mz + tz * s + nz * o; if (near(x, z, 0.5) || wayDist(x, z) < 1.2) { ok = false; break; } }
      if (!ok || flat(yx, yz, 4) > 0.5) continue;
      const wd = wayDist(yx, yz), score = Math.abs(dC - 190) * 0.02 + Math.abs(wd - 9) * 0.25 + flat(yx, yz, 4) * 6 - Math.min(L, 9) * 0.3;
      if (wd < 3 || wd > 26) continue;
      if (!best || score < best.score) best = { score, o: [mx, mz], t: [tx, tz], n: [nx, nz], id: b.id };
    }
  }
  const out = {};
  if (best) {
    const P = (s, o, face = 0) => ({ x: best.o[0] + best.t[0] * s + best.n[0] * o, z: best.o[1] + best.t[1] * s + best.n[1] * o, rot: Math.atan2(best.n[0], best.n[1]) + face });
    out.cafe = P(-1.5, 0.55); out.chats = P(1.3, 0.45); out.chaises = P(3.2, 1.2); out.mercredi = P(2.6, 4.0, 0.3); out.feu = P(-3.4, 4.2); out.grains = P(-5.0, 2.6, 0.6); out.jouets = P(-0.3, 5.9, 1.1);
    out._case = best;
  }
  // le chapeau : sur un petit banc, place de la fontaine
  const heva = world.pois?.find((q) => q.name === 'Heva') || { x: 22, z: 20 };
  for (let k = 0; k < 24 && !out.chapeau; k++) { const a = k / 24 * TAU + 0.9, r = 6.5 + (k % 3), x = heva.x + Math.cos(a) * r, z = heva.z + Math.sin(a) * r; if (!near(x, z, 1.2) && wayDist(x, z) > 1.0 && flat(x, z, 1) < 0.15) out.chapeau = { x, z, rot: Math.atan2(heva.x - x, heva.z - z) }; }
  // le chapelet : sous le porche de l'eglise
  const ch = B.find((q) => q.id === 67032139);
  if (ch) {
    let U = [ch.axis[0], ch.axis[1]]; if (U[0] < 0) U = [-U[0], -U[1]]; const V = [-U[1], U[0]];
    const us = ch.p.map((q) => q[0] * U[0] + q[1] * U[1]), vs = ch.p.map((q) => q[0] * V[0] + q[1] * V[1]), u1 = Math.max(...us), v0 = Math.min(...vs), u = u1 - 2.2, v = v0 + 4.4;
    out.chapelet = { x: u * U[0] + v * V[0], z: u * U[1] + v * V[1], rot: Math.atan2(V[0], V[1]), lift: 0.14 };
  }
  return out;
}

// ------------------------------------------------------------------ module
export async function init(ctx) {
  const { world, scene, params } = ctx, LOW = !!globalThis.__LOWQ;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
  const pos = emplacements(world), items = [];
  let vus = []; try { vus = JSON.parse(localStorage.getItem(CLE) || '[]'); } catch { /* stockage indisponible */ }
  if (params?.get('souv') === 'reset') vus = [];
  if (params?.get('souv') === 'tout') vus = SOUVENIRS.map((s) => s.id);
  const H = (x, z) => { const h = world.heightAt(x, z); try { const g = ctx.col.ground(x, z, h + 0.5, 0.1); if (Number.isFinite(g) && g > h && g < h + 0.4) return g; } catch { /* sol nu */ } return h; };
  // obstacle rond : le chat contourne l'objet (ou saute par-dessus s'il est bas)
  const disque = (x, z, r, y0, y1, n = 6) => { try { for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; ctx.col.addSegment(x + Math.cos(a0) * r, z + Math.sin(a0) * r, x + Math.cos(a1) * r, z + Math.sin(a1) * r, y0, y1); } } catch { /* sans collision */ } };
  for (const s of SOUVENIRS) {
    const e = pos[s.id]; if (!e || !OBJETS[s.id]) continue;
    const g = builder(); OBJETS[s.id](g); const m = g.mesh(mat); m.name = 'souvenir:' + s.id;
    m.position.set(e.x, H(e.x, e.z) + (e.lift || 0), e.z); m.rotation.y = e.rot || 0; m.scale.setScalar(ECHELLE[s.id] || 1); scene.add(m);
    items.push({ ...s, x: e.x, z: e.z, y: m.position.y, vu: vus.includes(s.id), mesh: m });
    { const sc = ECHELLE[s.id] || 1, r = Math.min(({ mercredi: 0.42, chaises: 0.4, chapeau: 0.45, chapelet: 0.42, feu: 0.26, grains: 0.3, cafe: 0.24, jouets: 0.16, chats: 0.2 }[s.id] || 0.22) * sc, 0.8); disque(e.x, e.z, r, m.position.y - 0.3, m.position.y + Math.min(0.45 * sc, 0.8)); }
  }
  // braises du feu de bois
  let braise = null;
  { const f = items.find((i) => i.id === 'feu'); if (f) { braise = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.09, 8), new THREE.MeshStandardMaterial({ color: 0x2a0a02, emissive: 0xff5a14, emissiveIntensity: 1.6, roughness: 1 })); braise.position.set(f.x, f.y + 0.08, f.z); braise.scale.setScalar(1.35); scene.add(braise); } }

  // ---- cimetiere : un banc, un rosier qui fleurit a mesure ----
  const cim = ctx.props?.cemetery, fleurs = []; let banc = null;
  if (cim?.center) {
    const area = world.areas?.find((a) => a.kind === 'cemetery');
    let spot = null;
    for (let k = 0; k < 60 && !spot; k++) { const a = k * 2.4, r = 3 + k * 0.35, x = cim.center[0] + Math.cos(a) * r, z = cim.center[1] + Math.sin(a) * r; let free = true; try { free = !ctx.col.resolve || Math.abs(ctx.col.ground(x, z, world.heightAt(x, z) + 3, 0.6) - world.heightAt(x, z)) < 0.12; } catch { free = true; } if (free && (!area || inPoly(area.p, x, z)) && Math.abs(world.heightAt(x + 1, z) - world.heightAt(x - 1, z)) < 0.25) spot = [x, z]; }
    spot ||= cim.center;
    const [bx, bz] = spot, by = world.heightAt(bx, bz), g = builder(), rot = Math.atan2(-bx, -bz);     // le banc regarde vers le village et le cirque
    g.box(0, 0.24, 0, 0.6, 0.02, 0.17, BOIS).box(0, 0.42, -0.17, 0.6, 0.09, 0.015, BOIS); for (const k of [-1, 1]) g.box(0.5 * k, 0.12, 0, 0.03, 0.12, 0.15, C('#5d5f60')).box(0.5 * k, 0.33, -0.17, 0.02, 0.18, 0.02, C('#5d5f60'));
    const m = g.mesh(mat); m.position.set(bx, by, bz); m.rotation.y = rot; m.name = 'souvenir:banc'; scene.add(m);
    try { ctx.col.addPlatform?.(bx - 0.9, bz - 0.9, bx + 0.9, bz + 0.9, (x, z) => (Math.hypot(x - bx, z - bz) < 0.55 ? by + 0.26 : -Infinity)); } catch { /* sans collision */ }
    { const r = rosier(SOUVENIRS.length); r.group.position.set(1.25, 0, 0.05); m.add(r.group); fleurs.push(...r.fleurs); }
    { const c = Math.cos(rot), sn = Math.sin(rot), vx = bx + c * 1.25 + sn * 0.05, vz = bz - sn * 1.25 + c * 0.05; disque(vx, vz, 0.27, by - 0.3, by + 0.75);      // la pierre et le vase
      const dx = -sn * 0.17, dz = -c * 0.17; try { ctx.col.addSegment(bx + dx - c * 0.6, bz + dz + sn * 0.6, bx + dx + c * 0.6, bz + dz - sn * 0.6, by + 0.2, by + 0.52); } catch { /* sans collision */ } }   // dossier du banc
    // le chapeau, pose sur le banc une fois tout retrouve
    const hg = builder(); hg.cyl(0, 0, 0, 0.2, 0.2, 0.012, PAILLE, 18).cyl(0, 0.012, 0, 0.095, 0.088, 0.085, PAILLE, 16).cyl(0, 0.013, 0, 0.097, 0.096, 0.022, C('#3b2b22'), 16, null);
    const hat = hg.mesh(mat); hat.position.set(-0.3, 0.26, 0); m.add(hat);
    banc = { x: bx, z: bz, y: by, rot, hat };
  }
  const nb = () => items.reduce((n, i) => n + (i.vu ? 1 : 0), 0);
  const majRosier = () => { const n = nb(); fleurs.forEach((f, i) => { f.visible = i < n; if (f.userData.bouton) f.userData.bouton.visible = i >= n; }); if (banc) banc.hat.visible = n >= items.length && items.length > 0; };
  majRosier();

  // ---- interface : la phrase qui passe, le carnet, la fin ----
  const st = document.createElement('style');
  st.textContent = `#souv{position:fixed;left:50%;bottom:19vh;transform:translateX(-50%);max-width:min(34rem,86vw);text-align:center;font:italic 1.25rem/1.5 "Bodoni 72","Didot","Bodoni MT",Georgia,serif;color:#fbf8ee;text-shadow:0 1px 10px rgba(0,0,0,.75),0 0 2px rgba(0,0,0,.6);opacity:0;transition:opacity 1.6s ease;pointer-events:none;z-index:20}
#souv.on{opacity:1}
#carnet{position:fixed;inset:0;display:none;place-items:center;background:rgba(20,22,20,.55);z-index:40}
#carnet.on{display:grid}
#carnet .page{width:min(34rem,90vw);max-height:84vh;overflow:auto;background:#f6f3ea;color:#2b2d2f;padding:2rem 2.2rem;border-top:10px solid #b3352b;font:1rem/1.55 Georgia,"Times New Roman",serif}
#carnet h2{font:400 1.7rem/1.1 "Bodoni 72","Didot","Bodoni MT",Georgia,serif;margin:0 0 1.1rem}
#carnet p{margin:0 0 .9rem}#carnet p.vide{color:#9a978c}
#carnet p b{display:block;font-weight:400;font-style:italic;color:#1f7a4d}
#carnet .bas{margin-top:1.2rem;font-size:.9rem;color:#6d6a60}
#fin{position:fixed;inset:0;display:none;place-items:end center;padding-bottom:16vh;z-index:45;pointer-events:none}
#fin.on{display:grid}
#fin div{text-align:center;opacity:0;transition:opacity 2.5s ease;pointer-events:auto}
#fin.vu div{opacity:1}
#fin p{font:italic 1.5rem/1.4 "Bodoni 72","Didot","Bodoni MT",Georgia,serif;color:#fbf8ee;text-shadow:0 1px 12px rgba(0,0,0,.8);margin:0 0 1rem}
#fin a,#fin button{font:1rem Georgia,serif;text-transform:none;letter-spacing:0;border-radius:0;box-shadow:none;color:#fbf8ee;background:none;border:0;border-bottom:1px solid rgba(251,248,238,.7);padding:.1rem 0;margin:0 .8rem;cursor:pointer;text-decoration:none}`;
  document.head.appendChild(st);
  const el = (tag, id) => { const e = document.createElement(tag); e.id = id; document.body.appendChild(e); return e; };
  const phrase = el('div', 'souv'), carnet = el('div', 'carnet'), fin = el('div', 'fin');
  phrase.setAttribute('role', 'status');
  const esc = (s) => s.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  const pageCarnet = () => { carnet.innerHTML = `<div class="page" role="dialog" aria-label="Carnet"><h2>Carnet</h2>${items.map((i) => (i.vu ? `<p><b>${esc(i.titre)}</b>${esc(i.texte)}</p>` : '<p class="vide">…</p>')).join('')}<p class="bas">${nb()} sur ${items.length}. Une rose n’est jamais loin. Touche J ou Échap pour refermer.</p></div>`; };
  const ouvrirCarnet = (v) => { if (v) pageCarnet(); carnet.classList.toggle('on', v); if (v) document.exitPointerLock?.(); };
  addEventListener('keydown', (e) => { if (e.code === 'KeyJ' && document.getElementById('start')?.classList.contains('gone')) ouvrirCarnet(!carnet.classList.contains('on')); else if (e.code === 'Escape') ouvrirCarnet(false); });
  carnet.addEventListener('click', (e) => { if (e.target === carnet) ouvrirCarnet(false); });
  fin.innerHTML = `<div><p>${esc(FIN)}</p><button type="button" id="fin-suite">Continuer la balade</button><a href="/credits.html">Crédits</a></div>`;
  let phraseFin = 0, finT = -1, finVue = false;
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(items.filter((i) => i.vu).map((i) => i.id))); } catch { /* stockage indisponible */ } };
  fin.querySelector('#fin-suite').addEventListener('click', () => { fin.classList.remove('on', 'vu'); finT = -1; ctx.freeCam = null; });

  // la visite guidee montre le bouquet complet sans toucher a la progression (n = null : retour a l'etat reel)
  const fleurir = (n) => { if (n == null) return majRosier(); fleurs.forEach((f, i) => { f.visible = i < n; if (f.userData.bouton) f.userData.bouton.visible = i >= n; }); if (banc) banc.hat.visible = n >= items.length; };
  window.__souvenirs = { items, banc, pos, nb, fleurir };
  return {
    items, banc,
    update(dt, t) {
      if (braise) braise.material.emissiveIntensity = 1.3 + Math.sin(t * 7) * 0.25 + Math.sin(t * 13.7) * 0.2;
      if (phraseFin && t > phraseFin) { phrase.classList.remove('on'); phraseFin = 0; }
      const cat = ctx.cat; if (!cat || !document.getElementById('start')?.classList.contains('gone')) return;
      if (finT >= 0) {                                   // la fin : la camera se leve lentement vers le cirque
        finT += dt; const k = Math.min(1, finT / 14), e = k * k * (3 - 2 * k), b = banc, fx = Math.sin(b.rot), fz = Math.cos(b.rot);
        ctx.freeCam = { p: new THREE.Vector3(b.x - fx * (3 + e * 5), b.y + 1.1 + e * 7, b.z - fz * (3 + e * 5)), t: new THREE.Vector3(b.x + fx * 30, b.y + 1 + e * 22, b.z + fz * 30) };
        if (finT > 6 && !fin.classList.contains('vu')) { fin.classList.add('on'); requestAnimationFrame(() => fin.classList.add('vu')); document.exitPointerLock?.(); }
        return;
      }
      if (ctx.freeCam) return;
      for (const i of items) {
        if (i.vu || Math.hypot(cat.pos.x - i.x, cat.pos.z - i.z) > 1.25 || Math.abs(cat.pos.y - i.y) > 1.5) continue;
        i.vu = true; sauver(); majRosier(); phrase.textContent = i.texte; phrase.classList.add('on'); phraseFin = t + 7.5;
      }
      if (banc && !finVue && items.length && nb() >= items.length && cat.sitting && Math.hypot(cat.pos.x - banc.x, cat.pos.z - banc.z) < 1.6) { finVue = true; finT = 0; }
    },
  };
}
