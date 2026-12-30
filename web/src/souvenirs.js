// Le fil conducteur : dix petites scenes de vie posees dans le village, une rose pres de chacune,
// un carnet qui se remplit, et un rosier au cimetiere qui fleurit a mesure. Rien n'est nomme : les objets parlent.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SOUVENIRS, FIN, generique } from './souvenirs-textes.js';

const CLE = 'hellbourg.souvenirs.v1', TAU = Math.PI * 2;
const C = (h) => new THREE.Color(h);

// ------------------------------------------------------------------ petit modeleur (boites, cylindres), couleurs par sommet
function builder() {
  const p = [], c = [];
  const tri = (a, b, d, col) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) c.push(col.r, col.g, col.b); };
  const quad = (a, b, d, e, col) => { tri(a, b, d, col); tri(a, d, e, col); };
  const api = {
    roses: [], extra: [],      // roses a planter et pieces arrondies (modelees a part, en ombrage lisse)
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

// ------------------------------------------------------------------ formes arrondies (ombrage lisse) et matieres
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// colore une geometrie (attribut couleur par sommet), la place, et la rend fusionnable
function piece(geo, col, m) {
  const g = geo.index ? geo.toNonIndexed() : geo; if (geo.index) geo.dispose();
  const n = g.attributes.position.count, c = new Float32Array(n * 3), k = typeof col === 'function' ? col : null;
  for (let i = 0; i < n; i++) { const q = k ? k(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : col; c[i * 3] = q.r; c[i * 3 + 1] = q.g; c[i * 3 + 2] = q.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (m) g.applyMatrix4(m); return g;
}
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
const fondre = (liste, mat) => { const g = mergeGeometries(liste, false); liste.forEach((q) => q.dispose()); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; };
const V2 = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
let _mats = null;
function mats() {
  if (_mats) return _mats;
  const toile = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#b89a66'; g.fillRect(0, 0, 64, 64);      // toile de jute : trame serree
    for (let i = 0; i < 64; i += 4) { g.fillStyle = i % 8 ? 'rgba(70,50,25,.28)' : 'rgba(240,220,170,.2)'; g.fillRect(i, 0, 2, 64); g.fillRect(0, i, 64, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 5); return t; })();
  const petale = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');      // petale : coeur sombre, bord plus clair, nervures fines
    const v = g.createLinearGradient(0, 128, 0, 0); v.addColorStop(0, '#4a0612'); v.addColorStop(0.35, '#8e0f25'); v.addColorStop(0.8, '#b8172f'); v.addColorStop(1, '#d23a4e'); g.fillStyle = v; g.fillRect(0, 0, 64, 128);
    const h = g.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(40,0,8,.45)'); h.addColorStop(0.5, 'rgba(255,120,130,.10)'); h.addColorStop(1, 'rgba(40,0,8,.45)'); g.fillStyle = h; g.fillRect(0, 0, 64, 128);
    g.strokeStyle = 'rgba(60,0,12,.22)'; g.lineWidth = 1; for (let i = -5; i <= 5; i++) { g.beginPath(); g.moveTo(32, 128); g.quadraticCurveTo(32 + i * 4, 70, 32 + i * 7, 0); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  return (_mats = {
    lisse: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.02 }),
    brillant: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.02 }),
    jute: new THREE.MeshStandardMaterial({ map: toile, vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    petale: new THREE.MeshStandardMaterial({ map: petale, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }),
    vert: new THREE.MeshStandardMaterial({ color: 0x35602b, roughness: 0.8 }),
    acier: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.85, side: THREE.DoubleSide }),
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
    feuille: new THREE.MeshStandardMaterial({ map: feuilleTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7 }),
  });
}

// Une tete de rose : trente petales poses en spirale, serres et droits au coeur, ouverts et recourbes au bord.
function teteDeRose(graine = 1) {
  const R = rnd(7 + graine * 131), L = [], BL = C('#ffffff');
  const couches = [[3, 0.004, 0.030, 0.024, 0.04, 1.25, 0.0, 0.55], [5, 0.008, 0.034, 0.030, 0.2, 1.0, 0.08, 0.7], [5, 0.014, 0.038, 0.036, 0.4, 0.75, 0.3, 0.85], [6, 0.020, 0.039, 0.042, 0.66, 0.55, 0.6, 0.95], [7, 0.025, 0.037, 0.046, 0.95, 0.4, 0.9, 1.0]];
  couches.forEach(([n, r, h, w, tilt, cup, curl, teinte], ci) => { for (let k = 0; k < n; k++) {
    const g = new THREE.PlaneGeometry(1, 1, 4, 5), P = g.attributes.position, phi = (k + (ci % 2) * 0.5) / n * TAU + ci * 0.9 + (R() - 0.5) * 0.25, t = tilt + (R() - 0.5) * 0.12, hh = h * (0.92 + R() * 0.16);
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i), v = P.getY(i) + 0.5, hw = w / 2 * Math.pow(Math.sin(Math.PI * (0.1 + 0.8 * v)), 0.7), x = u * 2 * hw;
      let y = v * hh, z = -cup * (u * 2) * (u * 2) * w * 0.42 * (0.35 + 0.65 * v) + (v > 0.55 ? curl * hh * (v - 0.55) * (v - 0.55) * 2.2 : 0);
      const y2 = y * Math.cos(t) - z * Math.sin(t), z2 = y * Math.sin(t) + z * Math.cos(t) + r;
      P.setXYZ(i, x * Math.cos(phi) + z2 * Math.sin(phi), y2, -x * Math.sin(phi) + z2 * Math.cos(phi));
    }
    g.computeVertexNormals(); const sh = teinte * (0.92 + R() * 0.12); L.push(piece(g, new THREE.Color(sh, sh, sh)));
  } });
  const fleur = fondre(L, mats().petale), tete = new THREE.Group(); tete.add(fleur);
  const sep = []; for (let k = 0; k < 5; k++) sep.push(piece(new THREE.ConeGeometry(0.008, 0.03, 4), BL, M4(Math.cos(k / 5 * TAU) * 0.012, -0.006, Math.sin(k / 5 * TAU) * 0.012, 0, -k / 5 * TAU, 0).multiply(M4(0, 0, 0, 0, 0, 2.2))));
  sep.push(piece(new THREE.SphereGeometry(0.011, 8, 6), BL, M4(0, -0.004, 0)));
  tete.add(fondre(sep, mats().vert));
  return tete;
}
// Une rose sur sa tige, avec deux feuilles (pour la boite de conserve pres de chaque souvenir)
function roseSurTige(graine, long = 0.24) {
  const R = rnd(31 + graine * 977), g = new THREE.Group(), pen = (R() - 0.5) * 0.05;
  const courbe = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(pen * 0.6, long * 0.5, pen), new THREE.Vector3(pen * 1.6, long, pen * 0.4)]);
  const tige = new THREE.Mesh(new THREE.TubeGeometry(courbe, 8, 0.004, 5, false), mats().vert); tige.castShadow = true; g.add(tige);
  const fg = new THREE.PlaneGeometry(0.13, 0.065); fg.translate(0.065, 0, 0);
  for (let k = 0; k < 2; k++) { const lf = new THREE.Mesh(fg, mats().feuille); lf.position.copy(courbe.getPoint(0.42 + k * 0.22)); lf.rotation.set((R() - 0.5) * 0.6, k ? 2.4 + R() : -0.6 + R(), 0.4 + R() * 0.3, 'YXZ'); lf.castShadow = true; g.add(lf); }
  const t = teteDeRose(graine); t.position.copy(courbe.getPoint(1)); t.rotation.set(0.12, R() * TAU, 0.08); g.add(t);
  return g;
}

// ------------------------------------------------------------------ les objets
const BOIS = C('#7a5a3c'), BOIS2 = C('#5f4630'), PAILLE = C('#d2b673'), BLANC = C('#eeece4'), NOIR = C('#151312'), FER = C('#8b8f90'), SUIE = C('#1c1a19');
const rose = (g, x, z, s = 1) => {                  // une rose dans une boite de conserve (la fleur elle-meme : roseSurTige)
  g.cyl(x, 0, z, 0.045 * s, 0.045 * s, 0.1 * s, C('#8d8478'), 10, C('#3a2a20')); g.roses.push([x, z, s]);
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
    // deux sacs de jute ouverts, bord roule : haricots rouges dans l'un, lentilles dans l'autre ; un van pour trier
    const R = rnd(4242), J = C('#ffffff'), sacs = [], graines = [];
    const sac = (x, z, k) => { sacs.push(piece(new THREE.LatheGeometry(V2([[0.001, 0], [0.115, 0], [0.15, 0.035], [0.162, 0.13], [0.152, 0.22], [0.135, 0.275], [0.13, 0.29]]), 20), J, M4(x, 0, z, 0, 0, 0, k)));
      sacs.push(piece(new THREE.TorusGeometry(0.132, 0.017, 6, 20), J, M4(x, 0.292 * k, z, Math.PI / 2, 0, 0, k))); };
    sac(-0.2, 0, 1); sac(0.17, 0.07, 0.9);
    const tas = (x, y, z, r, bombe, n, sx, sy, sz, cols) => { for (let i = 0; i < n; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r, q = C(cols[(R() * cols.length) | 0]); q.multiplyScalar(0.8 + R() * 0.4);
      graines.push(piece(new THREE.SphereGeometry(1, 6, 4), q, M4(x + Math.cos(a) * d, y + bombe * (1 - (d / r) * (d / r)) + R() * 0.004, z + Math.sin(a) * d, R() * 3, R() * 6, R() * 3, sx, sy, sz))); } };
    graines.push(piece(new THREE.CircleGeometry(0.128, 18), C('#3a0d0c'), M4(-0.2, 0.262, 0, -Math.PI / 2))); graines.push(piece(new THREE.CircleGeometry(0.115, 18), C('#4a4526'), M4(0.17, 0.236, 0.07, -Math.PI / 2)));
    tas(-0.2, 0.266, 0, 0.122, 0.03, 190, 0.0115, 0.0072, 0.0072, ['#7a1414', '#8e1a17', '#641010']);                 // haricots rouges
    tas(0.17, 0.24, 0.07, 0.108, 0.026, 300, 0.0062, 0.0026, 0.0062, ['#6f6a3c', '#857245', '#5d5b34', '#93794a']);      // lentilles
    // le van : plateau de vannerie, a moitie trie
    sacs.push(piece(new THREE.LatheGeometry(V2([[0.001, 0.012], [0.2, 0.012], [0.245, 0.03], [0.255, 0.05], [0.262, 0.05], [0.25, 0.022], [0.2, 0], [0.001, 0]]), 24), C('#f0d9a0'), M4(0.02, 0, -0.36)));
    for (let i = 0; i < 150; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.19, gauche = Math.cos(a) < (R() - 0.5) * 0.5, q = C(gauche ? '#7a1414' : '#77703f'); q.multiplyScalar(0.8 + R() * 0.4);
      graines.push(piece(new THREE.SphereGeometry(1, 6, 4), q, M4(0.02 + Math.cos(a) * d, 0.017 + R() * 0.003, -0.36 + Math.sin(a) * d, R() * 3, R() * 6, R() * 3, gauche ? 0.0115 : 0.0062, gauche ? 0.0072 : 0.0026, gauche ? 0.0072 : 0.0062))); }
    g.extra.push(fondre(sacs, mats().jute), fondre(graines, mats().brillant));
    rose(g, 0.46, -0.16);
  },

  mercredi(g) {
    g.box(0, 0.42, 0, 0.42, 0.015, 0.28, BOIS); for (const i of [-1, 1]) for (const k of [-1, 1]) g.box(0.37 * i, 0.2, 0.23 * k, 0.02, 0.2, 0.02, BOIS2);
    g.box(0, 0.437, 0, 0.36, 0.003, 0.3, C('#d9d4c6'));
    // cinq assiettes creuses de coquillettes au beurre, une fourchette a cote, la marmite au milieu
    const R = rnd(909), vaisselle = [], pates = [], BL = C('#f4f1e8');
    const coude = (x, y, z, k = 1) => { const q = C('#f1dc93'); q.multiplyScalar(0.86 + R() * 0.2); pates.push(piece(new THREE.TorusGeometry(0.0085 * k, 0.0034 * k, 5, 7, Math.PI * (0.8 + R() * 0.5)), q, M4(x, y, z, R() * 1.2 - 0.6, R() * TAU, R() * 1.2 - 0.6))); };
    for (const [x, z] of [[-0.24, -0.13], [0.0, 0.15], [0.24, -0.13], [-0.24, 0.15], [0.24, 0.15]]) {
      vaisselle.push(piece(new THREE.LatheGeometry(V2([[0.001, 0.004], [0.04, 0.004], [0.062, 0.016], [0.08, 0.019], [0.081, 0.016], [0.06, 0.011], [0.04, 0], [0.001, 0]]), 20), BL, M4(x, 0.44, z)));
      for (let i = 0; i < 46; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.042; coude(x + Math.cos(a) * d, 0.449 + 0.02 * (1 - (d / 0.042) * (d / 0.042)) * (0.4 + R() * 0.6), z + Math.sin(a) * d); }
      pates.push(piece(new THREE.BoxGeometry(0.014, 0.007, 0.011), C('#f8eeb4'), M4(x + 0.004, 0.474, z - 0.003, 0.1, R() * 3, 0.1)));      // la noix de beurre
      g.box(x + 0.098, 0.441, z, 0.0035, 0.0015, 0.042, FER).box(x + 0.098, 0.441, z - 0.045, 0.008, 0.0015, 0.014, FER);                    // la fourchette
    }
    g.cyl(0, 0.44, -0.1, 0.07, 0.09, 0.07, C('#8d9092'), 12, C('#d9c173'));
    for (const k of [-1, 1]) g.box(0.1 * k, 0.495, -0.1, 0.018, 0.005, 0.012, C('#6d7071'));
    for (let i = 0; i < 40; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.075; coude(Math.cos(a) * d, 0.512 + R() * 0.008, -0.1 + Math.sin(a) * d, 1.05); }
    g.extra.push(fondre(vaisselle, mats().brillant), fondre(pates, mats().lisse));
    rose(g, 0.62, 0.3);
  },

  chaises(g) {
    const cols = ['#3f6a52', '#7a5a3c', '#8a2f2a', '#c9c2ae', '#2f4f6b'];      // cinq chaises : une par enfant
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.36, z = Math.abs(i - 2) * 0.07, h = 0.22 + (i % 3) * 0.03, col = C(cols[i]), r = (i - 2) * -0.12;
      g.box(x, h, z, 0.14, 0.012, 0.14, col, r); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(x + 0.12 * a, h / 2, z + 0.12 * b, 0.014, h / 2, 0.014, col, r);
      g.box(x, h + 0.17, z - 0.13, 0.14, 0.035, 0.012, col, r); for (const a of [-1, 1]) g.box(x + 0.12 * a, h + 0.1, z - 0.13, 0.014, 0.1, 0.014, col, r);
    }
    rose(g, 1.0, 0.15);
  },
  jouets(g) {
    const Q = ['#c9372c', '#f1ede2', '#2f5f8a', '#e2b93b', '#c9372c', '#f1ede2', '#3f8a5a', '#e2b93b'].map(C), BL = C('#f1ede2');
    const ballon = piece(new THREE.SphereGeometry(0.09, 32, 20), (x, y, z) => (Math.abs(y) > 0.082 ? BL : Q[Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 8) % 8]), M4(0, 0.09, 0, 0.5, 0.3, 0.2));
    const billes = [[-0.2, 0.18, '#3f8a5a'], [-0.26, 0.12, '#d9b23a'], [-0.16, 0.26, '#7a3f9a'], [-0.3, 0.22, '#2f6fa8']].map(([x, z, col]) => piece(new THREE.SphereGeometry(0.014, 14, 10), C(col), M4(x, 0.014, z)));
    // petite voiture de bois : caisse, cabine, quatre roues sur leur axe
    g.box(0.32, 0.06, 0.1, 0.11, 0.022, 0.055, C('#2f5f8a'), 0.4).box(0.305, 0.098, 0.106, 0.055, 0.02, 0.048, C('#3c74a6'), 0.4);
    const co = Math.cos(0.4), si = Math.sin(0.4), roues = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const lx = 0.07 * a, lz = 0.06 * b; roues.push(piece(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 16), C('#1b1a19'), M4(0.32 + lx * co + lz * si, 0.032, 0.1 - lx * si + lz * co, Math.PI / 2, 0.4, 0))); }
    g.extra.push(fondre([ballon, ...billes], mats().brillant), fondre(roues, mats().lisse));
    rose(g, 0.1, -0.35);
  },

  terre(g) {
    // un carre de terre fraichement retournee, trois jeunes plants, et la petite pelle au manche de bois plantee dedans
    const R = rnd(5151), terre = [], plants = [], T = ['#2a1d13', '#332416', '#21170f', '#3b2a1a'].map(C);
    terre.push(piece(new THREE.SphereGeometry(1, 20, 10), (x, y, z) => T[Math.abs(Math.floor(x * 9 + z * 7 + y * 5)) % 4], M4(0, -0.02, 0, 0, 0, 0, 0.42, 0.075, 0.3)));
    for (let i = 0; i < 46; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.36, k = 0.012 + R() * 0.02, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.72;      // mottes
      terre.push(piece(new THREE.DodecahedronGeometry(1, 0), T[(R() * 4) | 0], M4(x, 0.05 * (1 - (d / 0.4) ** 2) + k * 0.3, z, R() * 3, R() * 3, R() * 3, k, k * 0.7, k))); }
    for (const [x, z] of [[-0.22, -0.06], [-0.05, -0.1], [0.12, -0.05]]) { plants.push(piece(new THREE.CylinderGeometry(0.003, 0.004, 0.07, 5), C('#4f8a3a'), M4(x, 0.085, z)));
      for (let k = 0; k < 4; k++) { const f = new THREE.SphereGeometry(1, 8, 5); plants.push(piece(f, C(k % 2 ? '#5c9a40' : '#4a8636'), M4(x, 0.1 + k * 0.006, z, 0, k * 1.57 + x * 9, 0.5).multiply(M4(0.034, 0, 0, 0, 0, 0, 0.034, 0.003, 0.016)))); } }
    // la pelle : lame d'acier creuse et pointue, col, virole, manche de bois tourne (modelee debout, puis plantee de biais)
    const pose = M4(0.16, 0.085, 0.1, 0.42, 0.6, 0.12, 1.5), lame = new THREE.PlaneGeometry(1, 1, 6, 8), P = lame.attributes.position;
    for (let i = 0; i < P.count; i++) { const u = P.getX(i) * 2, v = P.getY(i) + 0.5, w = 0.04 * Math.min(1, Math.pow(Math.max(v, 0.001) / 0.42, 0.6)) * (v > 0.9 ? 1 - (v - 0.9) * 5 : 1);
      P.setXYZ(i, u * w, -0.03 + v * 0.17, 0.016 * u * u - 0.006 * v); }
    lame.computeVertexNormals();
    const metal = [piece(lame, C('#b9bcbd'), pose), piece(new THREE.CylinderGeometry(0.006, 0.008, 0.06, 8), C('#a9acad'), pose.clone().multiply(M4(0, 0.165, 0.004, 0.25))), piece(new THREE.CylinderGeometry(0.0125, 0.011, 0.028, 12), C('#c8cacb'), pose.clone().multiply(M4(0, 0.203, 0.012)))];
    const bois = [piece(new THREE.LatheGeometry(V2([[0.001, 0], [0.011, 0], [0.0125, 0.02], [0.0155, 0.06], [0.016, 0.1], [0.0145, 0.125], [0.01, 0.138], [0.001, 0.142]]), 14), (x, y, z) => C('#a87440').multiplyScalar(0.86 + 0.14 * Math.sin(y * 380 + x * 90)), pose.clone().multiply(M4(0, 0.214, 0.012)))];
    g.extra.push(fondre(terre, mats().mat), fondre(plants, mats().lisse), fondre(metal, mats().acier), fondre(bois, mats().lisse));
    rose(g, -0.5, 0.22);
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
    const ring = i === 0 ? 0 : i < 4 ? 1 : 2, a = i === 0 ? 0 : ring === 1 ? (i - 1) / 3 * TAU + 0.5 : (i - 4) / Math.max(5, n - 4) * TAU + 0.2, lean = [0.02, 0.1, 0.2][ring] + R() * 0.03, len = [0.36, 0.3, 0.24][ring] + R() * 0.04;
    const o = new THREE.Vector3(Math.cos(a) * 0.012, top - 0.2, Math.sin(a) * 0.012), tip = new THREE.Vector3(Math.cos(a) * lean, top + len, Math.sin(a) * lean);
    const mid = o.clone().lerp(tip, 0.5); mid.x *= 0.75; mid.z *= 0.75;
    const curve = new THREE.CatmullRomCurve3([o, mid, tip]), st = new THREE.Group();
    const tige = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.0045, 5, false), vert); tige.castShadow = true; st.add(tige);
    for (let k = 0; k < 2; k++) { const lp = curve.getPoint(0.55 + k * 0.2), lf = new THREE.Mesh(fg, fm); lf.position.copy(lp); lf.rotation.set((R() - 0.5) * 0.8, -(a + (k ? 1.3 : -1.3) + (R() - 0.5) * 0.5), 0.35 + R() * 0.3, 'YXZ'); lf.castShadow = true; st.add(lf); }
    const fl = new THREE.Group(); fl.position.copy(tip); const dir = curve.getTangent(1); fl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); fl.rotateY(R() * TAU); fl.scale.setScalar(0.9 + R() * 0.25);
    fl.add(teteDeRose(i + 20)); fl.scale.multiplyScalar(1.05);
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
    out.cafe = P(-1.5, 0.55); out.chats = P(1.3, 0.45); out.chaises = P(3.2, 1.2); out.mercredi = P(2.6, 4.0, 0.3); out.feu = P(-3.4, 4.2); out.grains = P(-5.0, 2.6, 0.6); out.jouets = P(-0.3, 5.9, 1.1); out.terre = P(5.1, 5.7, -0.5);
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
    for (const x of g.extra) m.add(x);
    g.roses.forEach(([rx, rz, rs], k) => { const fl = roseSurTige(items.length * 3 + k, 0.24 * rs); fl.position.set(rx, 0.085 * rs, rz); fl.scale.setScalar(1.15 / (ECHELLE[s.id] || 1)); m.add(fl); });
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
#fin{position:fixed;inset:0;display:none;place-items:end center;padding-bottom:13vh;z-index:45;--d:.4s}
#fin.on{display:grid}
#fin>div{width:min(38rem,90vw);text-align:center;opacity:0;transition:opacity 2.5s ease;pointer-events:auto}
#fin.vu>div{opacity:1}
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
  fin.innerHTML = `<div>${generique(FIN)}<span class="gb"><button type="button" id="fin-suite">Continuer la balade</button><a href="/credits.html">Crédits</a></span></div>`;
  fin.addEventListener('click', (e) => { if (!e.target.closest('button, a')) fin.classList.add('direct'); });
  let phraseFin = 0, finT = -1, finVue = false;
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(items.filter((i) => i.vu).map((i) => i.id))); } catch { /* stockage indisponible */ } };
  fin.querySelector('#fin-suite').addEventListener('click', () => { fin.classList.remove('on', 'vu', 'direct'); finT = -1; ctx.freeCam = null; });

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
