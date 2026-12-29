import * as THREE from 'three';
import { loadImage, texPath } from '../assets.js';

// Couches de detail du sol : 0 herbe, 1 asphalte, 2 beton, 3 terre, 4 gravier, 5 litiere de sous-bois,
// 6 roche moussue (talus raides), 7 herbe en touffes, 8 terre enherbee (lisiere des pelouses), 9 sol moussu de sous-bois
const LAYERS = ['grass', 'asphalt', 'concrete', 'dirt_red', 'gravel', 'forest_floor', 'rock_mossy', 'grass_patchy', 'leaf_litter', 'dirt_mossy'];
const NL = LAYERS.length;

async function arrayTexture(kind, srgb, renderer, SIZE) {
  const data = new Uint8Array(SIZE * SIZE * 4 * NL);
  const avg = [];
  const linear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const c = new OffscreenCanvas(SIZE, SIZE), g = c.getContext('2d', { willReadFrequently: true });
  for (let l = 0; l < NL; l++) {
    const img = await loadImage(texPath(LAYERS[l], kind));
    g.drawImage(img, 0, 0, SIZE, SIZE);
    img.close();
    const px = g.getImageData(0, 0, SIZE, SIZE).data;
    data.set(px, l * SIZE * SIZE * 4);
    let r = 0, gg = 0, b = 0;
    for (let i = 0; i < px.length; i += 64) { r += linear(px[i]); gg += linear(px[i + 1]); b += linear(px[i + 2]); }
    const n = px.length / 64;
    avg.push(new THREE.Vector3(r / n, gg / n, b / n));
  }
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, NL);
  t.format = THREE.RGBAFormat;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.needsUpdate = true;
  return { t, avg };
}

// Carte de proximite a 2 m : r = pres d'une chaussee (accotements), g = pres d'un mur (pied des maisons), b = sous les arbres,
// a = pelouse de stade ou verdure relevee (masque de vegetation).
// Les masques fins sont reduits par moities puis adoucis : un seul echantillon dans le shader donne une distance approchee.
function proximityTexture(surfImg, builtImg, vegImg, pitchC) {
  const w = 700, h = 600;
  const shrink = (img) => {
    let c = img, cw = img.width, ch = img.height;
    do {
      const nw = Math.max(w, cw >> 1), nh = Math.max(h, ch >> 1), k = new OffscreenCanvas(nw, nh), g = k.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true; g.drawImage(c, 0, 0, nw, nh); c = k; cw = nw; ch = nh;
    } while (cw > w);
    return c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  };
  const s = shrink(surfImg), b = shrink(builtImg), v = shrink(vegImg), pt = pitchC.getContext('2d').getImageData(0, 0, w, h).data;
  let ch = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
  for (let i = 0; i < w * h; i++) { ch[0][i] = Math.min(255, s[i * 4] + s[i * 4 + 1]); ch[1][i] = b[i * 4]; ch[2][i] = v[i * 4 + 1]; ch[3][i] = Math.max(pt[i * 4], v[i * 4 + 2] * 0.9, v[i * 4] * 0.9); }
  const blur = (a) => {
    const t = new Float32Array(w * h), o = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) t[j * w + i] = (a[j * w + Math.max(i - 1, 0)] + a[j * w + i] * 2 + a[j * w + Math.min(i + 1, w - 1)]) / 4;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o[j * w + i] = (t[Math.max(j - 1, 0) * w + i] + t[j * w + i] * 2 + t[Math.min(j + 1, h - 1) * w + i]) / 4;
    return o;
  };
  ch = ch.map((a) => blur(a));
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = ch[0][i]; data[i * 4 + 1] = ch[1][i]; data[i * 4 + 2] = ch[2][i]; data[i * 4 + 3] = ch[3][i]; }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

// Etalonnage commun de l'orthophoto (sol lointain et remparts) : la photo aerienne sort jaune-vert et ses ombres bouchees.
// On ramene la vegetation vers le vert profond de la foret tropicale et on rouvre les ombres avec une teinte de ciel
// (les versants a l'ombre sont eclaires par le ciel : bleu-vert sombre, pas noir) ; aucun voile ajoute.
const GRADE = `
  vec3 orthoGrade(vec3 c, float lift) {
    float l = dot(c, vec3(0.3, 0.55, 0.15));
    float veg = smoothstep(1.0, 1.14, c.g / max(max(c.r, c.b), 1e-3));
    // les ombres d'une photo aerienne virent au bleu : on les ramene vers le vert sombre du couvert, puis on les rouvre
    float dark = 1. - smoothstep(0.0, 0.085, l);
    c = mix(c, l * vec3(0.8, 1.1, 0.74), (1. - smoothstep(0.0, 0.1, l)) * mix(0.4, 0.92, lift));
    c = c * (1. + lift * 1.35 * dark) + vec3(0.0045, 0.009, 0.007) * lift * dark * dark;
    veg = smoothstep(1.0, 1.14, c.g / max(max(c.r, c.b), 1e-3));
    c.r *= mix(1., 0.67, veg); c.g *= mix(1., 0.87, veg); c.b *= mix(1., 0.96, veg);
    c *= mix(1., 0.76, veg * smoothstep(0.1, 0.26, l));
    // versants au soleil : le vert-jaune acide de la photo descend vers le vert profond de la foret
    float l2 = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(c, l2 * vec3(0.7, 1.08, 0.46), 0.42 * lift * veg * smoothstep(0.07, 0.2, l2));
    return c;
  }`;

// Lisse (Chaikin) puis reechantillonne une polyligne a pas constant
export function resample(p, step) {
  let q = p.map((a) => [a[0], a[1]]);
  for (let it = 0; it < 2 && q.length > 2; it++) {
    const r = [q[0]];
    for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1]; r.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    r.push(q[q.length - 1]); q = r;
  }
  const out = [q[0]]; let acc = 0;
  for (let i = 0; i < q.length - 1; i++) {
    const a = q[i], b = q[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = step - acc;
    while (t <= l) { out.push([a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]); t += step; }
    acc = (acc + l) % step;
  }
  const e = q[q.length - 1], la = out[out.length - 1];
  if (Math.hypot(e[0] - la[0], e[1] - la[1]) > 0.3) out.push(e);
  return out;
}

const ROADS = new Set(['secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian', 'track']);
const PATHS = new Set(['footway', 'path', 'steps']);
// Les sentiers revetus (beton) et les escaliers que roads.js maille : memes criteres des deux cotes
export const isPavedPath = (w) => !w.bridge && PATHS.has(w.kind) && (w.cls === 1 || w.kind === 'steps');

// Remise en forme du relief avant tout le reste (le maillage, les rues, les maisons et les plantes lisent world.heightAt).
// Le MNT a 1 m porte des plates-formes et des chaussees taillees par pixels entiers : leurs bords en biais sortent en
// dents de scie et les talus en gradins. On retaille donc, par distance exacte : chaussees et sentiers a profil en
// travers plat avec un talus court, plates-formes des maisons debordant d'un metre, le tout sur un relief adouci.
// Le plat deborde la chaussee d'un bon metre (le relief est echantillonne au metre : sans cette marge la rive du ruban
// remonte deja sur le talus, l'enrobe se retrousse contre les murs et le sol perce en dents de scie).
function conditionRelief(world) {
  const { W, H, X0, Z0, height: h } = world;
  if (world.__conditioned) return; world.__conditioned = true;
  const N = W * H, src = h.slice(), b = new Float32Array(N), t = new Float32Array(N);
  const blur = (a, o) => {
    for (let j = 0; j < H; j++) { const r = j * W; t[r] = a[r]; t[r + W - 1] = a[r + W - 1]; for (let i = 1; i < W - 1; i++) t[r + i] = (a[r + i - 1] + a[r + i] * 2 + a[r + i + 1]) * 0.25; }
    for (let i = 0; i < W; i++) { o[i] = t[i]; o[N - W + i] = t[N - W + i]; }
    for (let j = 1; j < H - 1; j++) { const r = j * W; for (let i = 0; i < W; i++) o[r + i] = (t[r - W + i] + t[r + i] * 2 + t[r + W + i]) * 0.25; }
  };
  blur(src, b); for (let k = 0; k < 4; k++) blur(b, b);       // ecart-type ~1,6 m : les ressauts en biais ne sortent plus en dents de scie
  const at = (a, x, z) => {
    const i = Math.min(Math.max(x - X0 - 0.5, 0), W - 1.001), j = Math.min(Math.max(z - Z0 - 0.5, 0), H - 1.001), i0 = i | 0, j0 = j | 0, fx = i - i0, fz = j - j0, o = j0 * W + i0;
    return (a[o] * (1 - fx) + a[o + 1] * fx) * (1 - fz) + (a[o + W] * (1 - fx) + a[o + W + 1] * fx) * fz;
  };
  const smooth = (x) => { const e = Math.min(Math.max((x), 0), 1); return e * e * (3 - 2 * e); };
  // --- chaussees et sentiers : distance signee au bord, altitude de l'axe lissee en long ---
  // deux couches : sentiers puis rues. La rue s'applique en dernier : dans son emprise c'est son niveau qui vaut, meme la ou
  // un sentier ou un escalier la rejoint (sinon le palier du sentier mord sur la chaussee, qui se retrousse et que le sol perce)
  const mk = () => ({ S: new Float32Array(N).fill(1e9), T: new Float32Array(N), RM: new Float32Array(N) });
  const LP = mk(), LR = mk(), { S, T, RM } = LR;
  const carve = (w, half, ramp, win, L) => {
    const pts = resample(w.p, 0.5), n = pts.length; if (n < 2) return;
    const raw = pts.map((q) => at(b, q[0], q[1])), hs = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = -win; k <= win; k++) s += raw[Math.min(Math.max(i + k, 0), n - 1)]; hs[i] = s / (2 * win + 1); }
    // escalier : pente en long bornee (une volee praticable, contremarches regulieres), quitte a entailler le talus
    if (w.kind === 'steps') {
      const f = Float32Array.from(hs), g = Float32Array.from(hs), k = 0.72 * 0.5;
      for (let i = 1; i < n; i++) f[i] = Math.min(Math.max(f[i], f[i - 1] - k), f[i - 1] + k);
      for (let i = n - 2; i >= 0; i--) g[i] = Math.min(Math.max(g[i], g[i + 1] - k), g[i + 1] + k);
      for (let i = 0; i < n; i++) hs[i] = (f[i] + g[i]) / 2;
    }
    const r = half + ramp;
    for (let k = 0; k < n; k++) {
      const x = pts[k][0], z = pts[k][1];
      const i0 = Math.max(Math.ceil(x - r - X0 - 0.5), 0), i1 = Math.min(Math.floor(x + r - X0 - 0.5), W - 1), j0 = Math.max(Math.ceil(z - r - Z0 - 0.5), 0), j1 = Math.min(Math.floor(z + r - Z0 - 0.5), H - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i + X0 + 0.5 - x, j + Z0 + 0.5 - z) - half, o = j * W + i;
        if (d < L.S[o] && d < ramp) { L.S[o] = d; L.T[o] = hs[k]; L.RM[o] = ramp; }
      }
    }
  };
  for (const w of world.ways) if (isPavedPath(w)) carve(w, (w.w || 1.5) / 2 + (w.kind === 'steps' ? 0.2 : 0.85), 1.1, w.kind === 'steps' ? 3 : 5, LP);
  for (const w of world.ways.filter((w) => ROADS.has(w.kind) && !w.bridge).sort((u, v) => u.w - v.w)) carve(w, w.w / 2 + (w.sw ? 2.7 : 1.05), 2.2, 8, LR);
  // --- plates-formes des maisons : niveau = mediane de l'emprise, debord plat d'un metre, talus de raccord ---
  const padIn = new Float32Array(N).fill(NaN), padW = new Float32Array(N), padS = new Float32Array(N), padT = new Float32Array(N);
  const tmp = [];
  for (const bd of world.buildings) {
    const P = bd.p, m = P.length; if (m < 3) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    const E = 3.4, i0 = Math.max(Math.ceil(x0 - E - X0 - 0.5), 0), i1 = Math.min(Math.floor(x1 + E - X0 - 0.5), W - 1), j0 = Math.max(Math.ceil(z0 - E - Z0 - 0.5), 0), j1 = Math.min(Math.floor(z1 + E - Z0 - 0.5), H - 1);
    if (i1 < i0 || j1 < j0) continue;
    const cw = i1 - i0 + 1, dd = new Float32Array(cw * (j1 - j0 + 1)); tmp.length = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i + X0 + 0.5, z = j + Z0 + 0.5; let inside = false, d2 = 1e9;
      for (let a = 0, c = m - 1; a < m; c = a++) {
        const ax = P[a][0], az = P[a][1], bx = P[c][0], bz = P[c][1];
        if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6; let u = ((x - ax) * ex + (z - az) * ez) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const qx = ax + ex * u - x, qz = az + ez * u - z, q2 = qx * qx + qz * qz; if (q2 < d2) d2 = q2;
      }
      const d = inside ? -Math.sqrt(d2) : Math.sqrt(d2); dd[(j - j0) * cw + (i - i0)] = d;
      if (inside) tmp.push(src[j * W + i]);
    }
    let lvl;
    if (tmp.length) { tmp.sort((u, v) => u - v); lvl = tmp[tmp.length >> 1]; } else lvl = at(src, (x0 + x1) / 2, (z0 + z1) / 2);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = dd[(j - j0) * cw + (i - i0)], o = j * W + i;
      if (d <= 0.15) { if (!(d > 0 && padIn[o] === padIn[o])) padIn[o] = lvl; continue; }
      const wgt = 1 - smooth((d - 1.0) / 2.3); if (wgt <= 0) continue;
      const w2 = wgt * wgt * wgt; padS[o] += w2; padT[o] += w2 * lvl; if (wgt > padW[o]) padW[o] = wgt;
    }
  }
  // --- composition (rien ne bouge a moins de 12 m du bord : raccord avec la couronne) ---
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const o = j * W + i, e = smooth((Math.min(i, j, W - 1 - i, H - 1 - j) - 12) / 12); if (e <= 0) continue;
    let v = b[o];
    const sp = LP.S[o], sr = S[o];
    if (sp < 1e8) v += (LP.T[o] - v) * (1 - smooth(sp / LP.RM[o]));
    if (sr < 1e8) v += (T[o] - v) * (1 - smooth(sr / RM[o]));
    const s = Math.min(sp, sr), road = s < 1e8;
    if (padIn[o] === padIn[o]) v = road && s < -0.3 ? v : padIn[o];
    else if (padW[o] > 0) v += (padT[o] / padS[o] - v) * padW[o] * (road ? smooth(s / 0.9) : 1);
    h[o] = src[o] + (v - src[o]) * e;
  }
}

// Champs de distance a 1 m (calcules une fois, par distance exacte pres des objets puis propagation en chanfrein) :
// dB = distance au mur le plus proche (0 dans les maisons), dR = distance au bord des rues maillees (trottoir compris),
// uT / sT = pistes carrossables non revetues : distance a l'axe en demi-largeurs, et decalage lateral signe.
// Un champ de distance s'interpole lineairement : les limites qu'on en tire sont droites le long des murs et des rues,
// la ou un masque par cellule sort en dents de scie.
const MESHED = new Set(['secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian']);
export function distanceFields(world) {
  if (world.__df) return world.__df;
  const { W, H, X0, Z0 } = world, N = W * H, FAR = 99;
  const dB = new Float32Array(N).fill(FAR), dR = new Float32Array(N).fill(FAR), uT = new Float32Array(N).fill(2), sT = new Float32Array(N);
  for (const bd of world.buildings) {
    const P = bd.p, m = P.length; if (m < 3) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    const E = 3, i0 = Math.max(Math.ceil(x0 - E - X0 - 0.5), 0), i1 = Math.min(Math.floor(x1 + E - X0 - 0.5), W - 1), j0 = Math.max(Math.ceil(z0 - E - Z0 - 0.5), 0), j1 = Math.min(Math.floor(z1 + E - Z0 - 0.5), H - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i + X0 + 0.5, z = j + Z0 + 0.5; let inside = false, d2 = 1e9;
      for (let a = 0, c = m - 1; a < m; c = a++) {
        const ax = P[a][0], az = P[a][1], bx = P[c][0], bz = P[c][1];
        if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6; let u = ((x - ax) * ex + (z - az) * ez) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const qx = ax + ex * u - x, qz = az + ez * u - z, q2 = qx * qx + qz * qz; if (q2 < d2) d2 = q2;
      }
      const d = inside ? -Math.sqrt(d2) : Math.sqrt(d2), o = j * W + i; if (d < dB[o]) dB[o] = d;
    }
  }
  const splat = (w, half, reach, track) => {
    const pts = resample(w.p, 0.5), n = pts.length; if (n < 2) return;
    const r = half + reach;
    for (let k = 0; k < n; k++) {
      const x = pts[k][0], z = pts[k][1], a = pts[Math.max(k - 1, 0)], b = pts[Math.min(k + 1, n - 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / tl, nz = -(b[0] - a[0]) / tl;
      const i0 = Math.max(Math.ceil(x - r - X0 - 0.5), 0), i1 = Math.min(Math.floor(x + r - X0 - 0.5), W - 1), j0 = Math.max(Math.ceil(z - r - Z0 - 0.5), 0), j1 = Math.min(Math.floor(z + r - Z0 - 0.5), H - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const ex = i + X0 + 0.5 - x, ez = j + Z0 + 0.5 - z, d = Math.hypot(ex, ez), o = j * W + i;
        if (track) { const u = d / half; if (u < uT[o]) { uT[o] = u; sT[o] = (ex * nx + ez * nz) / half; } }
        else if (d - half < dR[o]) dR[o] = d - half;
      }
    }
  };
  for (const w of world.ways) {
    if (w.bridge || !w.p || w.p.length < 2) continue;
    if (MESHED.has(w.kind) && w.cls !== 2) splat(w, w.w / 2 + 0.25 + (w.sw ? 1.7 : 0), 3, false);
    else if (ROADS.has(w.kind) && w.cls === 2 && w.w >= 2.4) splat(w, w.w / 2, w.w / 2 + 1, true);
  }
  const chamfer = (a) => {
    const s2 = Math.SQRT2;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const o = j * W + i; let v = a[o];
      if (i > 0 && a[o - 1] + 1 < v) v = a[o - 1] + 1;
      if (j > 0) { if (a[o - W] + 1 < v) v = a[o - W] + 1; if (i > 0 && a[o - W - 1] + s2 < v) v = a[o - W - 1] + s2; if (i < W - 1 && a[o - W + 1] + s2 < v) v = a[o - W + 1] + s2; }
      a[o] = v;
    }
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
      const o = j * W + i; let v = a[o];
      if (i < W - 1 && a[o + 1] + 1 < v) v = a[o + 1] + 1;
      if (j < H - 1) { if (a[o + W] + 1 < v) v = a[o + W] + 1; if (i < W - 1 && a[o + W + 1] + s2 < v) v = a[o + W + 1] + s2; if (i > 0 && a[o + W - 1] + s2 < v) v = a[o + W - 1] + s2; }
      a[o] = v;
    }
  };
  chamfer(dB); chamfer(dR);
  const at = (a, x, z) => {
    const i = Math.min(Math.max(x - X0 - 0.5, 0), W - 1.001), j = Math.min(Math.max(z - Z0 - 0.5, 0), H - 1.001), i0 = i | 0, j0 = j | 0, fx = i - i0, fz = j - j0, o = j0 * W + i0;
    return (a[o] * (1 - fx) + a[o + 1] * fx) * (1 - fz) + (a[o + W] * (1 - fx) + a[o + W + 1] * fx) * fz;
  };
  // distance (m) au mur le plus proche, negative a l'interieur ; distance au bord de la rue la plus proche
  return (world.__df = { dB, dR, uT, sT, toWall: (x, z) => at(dB, x, z), toRoad: (x, z) => at(dR, x, z) });
}
function distanceTexture(world) {
  // distances signees (-2..8 m) : pas de pli au bord des murs et des rues, l'interpolation reste droite
  const { W, H } = world, { dB, dR, uT, sT } = distanceFields(world), data = new Uint8Array(W * H * 4), c = (v) => (v < 0 ? 0 : v > 1 ? 255 : (v * 255 + 0.5) | 0);
  for (let i = 0; i < W * H; i++) { data[i * 4] = c((dB[i] + 2) / 10); data[i * 4 + 1] = c((dR[i] + 2) / 10); data[i * 4 + 2] = c(sT[i] / 4 + 0.5); data[i * 4 + 3] = c(uT[i] / 2); }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

function chunkGeometry(world, x0, z0, size, step) {
  const n = size / step, m = n + 3;                // +2 colonnes de jupe
  const pos = new Float32Array(m * m * 3), nor = new Float32Array(m * m * 3), uv = new Float32Array(m * m * 2);
  const v = new THREE.Vector3();
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const ci = Math.min(Math.max(i - 1, 0), n), cj = Math.min(Math.max(j - 1, 0), n);
    const skirt = i === 0 || j === 0 || i === m - 1 || j === m - 1;
    const x = x0 + ci * step, z = z0 + cj * step, o = (j * m + i) * 3;
    pos[o] = x; pos[o + 1] = world.heightAt(x, z) - (skirt ? 4 : 0); pos[o + 2] = z;
    world.normalAt(x, z, v);
    nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z;
    uv[(j * m + i) * 2] = ci / n; uv[(j * m + i) * 2 + 1] = cj / n;
  }
  const idx = new Uint32Array((m - 1) * (m - 1) * 6);
  let k = 0;
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
    const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
    // diagonale de chaque maille choisie du cote ou le relief varie le moins : un talus en biais (pied de mur, rive de
    // chaussee) sort en plan incline, pas en dents de scie
    if (Math.abs(pos[a * 3 + 1] - pos[d * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[c * 3 + 1])) { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; }
    else { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export async function buildTerrain(world, renderer, scene, step) {
  step('sol');
  const LOW = !!globalThis.__LOWQ;
  conditionRelief(world);
  const [col, nrm, arm, surfImg, builtImg, vegImg] = await Promise.all([
    arrayTexture('color', true, renderer, LOW ? 512 : 1024), arrayTexture('normal', false, renderer, 512), arrayTexture('arm', false, renderer, LOW ? 256 : 512),
    loadImage(world.base + 'surface.png'), loadImage(world.base + 'built.png'), loadImage(world.base + 'veg.png'),
  ]);
  // le masque de surfaces range les terrains de sport dans le beton : vrai pour un plateau sportif, faux pour un stade
  // de football (pelouse). On retire donc les grands terrains du canal beton avant de s'en servir.
  const surfC = new OffscreenCanvas(surfImg.width, surfImg.height), sg = surfC.getContext('2d', { willReadFrequently: true });
  sg.drawImage(surfImg, 0, 0); sg.globalCompositeOperation = 'multiply'; sg.fillStyle = '#ff00ff';
  const pitchC = new OffscreenCanvas(700, 600), pg = pitchC.getContext('2d', { willReadFrequently: true });
  pg.fillStyle = '#000'; pg.fillRect(0, 0, 700, 600); pg.fillStyle = '#fff';
  for (const a of world.areas || []) {
    if (a.kind !== 'pitch' || a.p.length < 3) continue;
    let area = 0; for (let i = 0; i < a.p.length; i++) { const p = a.p[i], q = a.p[(i + 1) % a.p.length]; area += p[0] * q[1] - q[0] * p[1]; }
    if (Math.abs(area) / 2 < 2500) continue;
    sg.beginPath(); a.p.forEach((p, i) => sg[i ? 'lineTo' : 'moveTo']((p[0] - world.X0) * surfImg.width / world.meta.width, (p[1] - world.Z0) * surfImg.height / world.meta.height)); sg.closePath(); sg.fill();
    pg.beginPath(); a.p.forEach((p, i) => pg[i ? 'lineTo' : 'moveTo']((p[0] - world.X0) * 700 / world.meta.width, (p[1] - world.Z0) * 600 / world.meta.height)); pg.closePath(); pg.fill();
  }
  // sentiers betonnes et escaliers : roads.js les maille (dalle a joints, marches). On les retire du masque de beton, sinon
  // le sol peint une bande claire qui deborde sur le talus de part et d'autre.
  {
    const kx = surfImg.width / world.meta.width, kz = surfImg.height / world.meta.height;
    sg.strokeStyle = '#ff00ff'; sg.lineCap = 'butt'; sg.lineJoin = 'round';
    for (const w of world.ways) {
      if (!isPavedPath(w) || w.p.length < 2) continue;
      sg.lineWidth = ((w.w || 1.5) + 2.2) * kx;
      sg.beginPath(); w.p.forEach((p, i) => sg[i ? 'lineTo' : 'moveTo']((p[0] - world.X0) * kx, (p[1] - world.Z0) * kz)); sg.stroke();
    }
  }
  const tProx = proximityTexture(surfC, builtImg, vegImg, pitchC); vegImg.close();
  builtImg.close();
  const tDist = distanceTexture(world);
  // telephone : masque de surfaces a demi-resolution (9 Mo au lieu de 36 sur la carte graphique)
  let surfT = surfC;
  if (globalThis.__LOWQ) { surfT = new OffscreenCanvas(surfC.width >> 1, surfC.height >> 1); const g2 = surfT.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(surfC, 0, 0, surfT.width, surfT.height); }
  const tSurface = new THREE.Texture(surfT);
  tSurface.flipY = false; tSurface.minFilter = THREE.LinearMipmapLinearFilter; tSurface.generateMipmaps = true;
  tSurface.anisotropy = 4; tSurface.needsUpdate = true;
  const shared = {
    tSurface: { value: tSurface }, tDist: { value: tDist }, tProx: { value: tProx }, tDetail: { value: col.t }, tDetailN: { value: nrm.t }, tDetailARM: { value: arm.t },
    uAvg: { value: col.avg },
    uRect: { value: new THREE.Vector4(world.X0, world.Z0, world.meta.width, world.meta.height) },
  };
  const { tile, width, height } = world.meta;
  const group = new THREE.Group(); group.name = 'terrain';
  const chunks = [];
  const loader = new THREE.TextureLoader();
  for (let tz = 0; tz < height / tile; tz++) for (let tx = 0; tx < width / tile; tx++) {
    const x0 = world.X0 + tx * tile, z0 = world.Z0 + tz * tile;
    const map = loader.load(`${world.base}ortho${globalThis.__LOWQ ? '_low' : ''}/${tx}_${tz}.jpg`);
    map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 8;
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz; vWn = normal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          precision highp sampler2DArray;
          uniform sampler2D tSurface; uniform sampler2D tDist; uniform sampler2D tProx; uniform sampler2DArray tDetail; uniform sampler2DArray tDetailN; uniform sampler2DArray tDetailARM;
          uniform vec3 uAvg[${NL}]; uniform vec4 uRect; varying vec3 vWp; varying vec3 vWn;
          vec3 gDetailN; float gRough; float gAO; float gSpec;
          ${GRADE}
          float tHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
          float tNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
            return mix(mix(tHash(i), tHash(i + vec2(1., 0.)), f.x), mix(tHash(i + vec2(0., 1.)), tHash(i + 1.), f.x), f.y);
          }
          float tFbm(vec2 p) { return tNoise(p) * 0.55 + tNoise(p * 2.13 + 17.) * 0.3 + tNoise(p * 4.7 + 41.) * 0.15; }
          // une matiere : grain reel de pres, trame plus large au loin (pas de motif repete ni d'aplat). Les matieres absentes
          // du pixel ne sont pas echantillonnees (derivees fournies : la branche ne casse pas le filtrage).
          void lay(float w, float L, vec2 uv, vec2 dx, vec2 dy, float far, float nf, vec3 tint, inout vec3 col, inout vec3 nrm, inout vec3 arm) {
            if (w < 0.004) return;
            vec3 avg = uAvg[int(L + 0.5)];
            vec3 a = textureGrad(tDetail, vec3(uv, L), dx, dy).rgb / avg;
            ${LOW ? '' : 'vec3 b = textureGrad(tDetail, vec3(uv * 0.23 + vec2(0.37, 0.61), L), dx * 0.23, dy * 0.23).rgb / avg; a = mix(a, b, far) * mix(1., dot(b, vec3(0.333)), 0.35 * (1. - far));'}
            col += w * a * tint;
            if (nf > 0.02) { nrm += w * textureGrad(tDetailN, vec3(uv, L), dx, dy).rgb; arm += w * textureGrad(tDetailARM, vec3(uv, L), dx, dy).rgb; }
            else { nrm += w * vec3(0.5, 0.5, 1.); arm += w * vec3(1., 1., 0.); }
          }`)
        .replace('#include <map_fragment>', `
          vec3 o = texture2D(map, vMapUv).rgb;
          vec2 suv = (vWp.xz - uRect.xy) / uRect.zw;
          vec4 mraw = texture2D(tSurface, suv), m = mraw;
          vec4 prox = texture2D(tProx, suv);              // b sous les arbres, a verdure relevee
          vec4 df = texture2D(tDist, suv);                // distances exactes : mur, bord de rue, piste (laterale signee, radiale)
          float dB = df.r * 10. - 2., dR = df.g * 10. - 2., uT = df.a * 2., sT = abs(df.b * 4. - 2.);
          float built = 1. - smoothstep(0.05, 0.45, dB);
          float dist = distance(vWp, cameraPosition);
          vec3 wdx = dFdx(vWp), wdy = dFdy(vWp);
          float nA = tFbm(vWp.xz * 0.043 + 3.1);          // grandes plages (~25 m)
          float nB = tFbm(vWp.xz * 0.29 + 11.7);          // plaques (~3 m)
          float nC = tNoise(vWp.xz * 1.9 + 5.3);          // mouchetis (~0.5 m)
          float nD = tNoise(vWp.xz * 8.3 + 1.7);          // grain (~12 cm) : dechiquette les limites
          float nMix = nB * 0.4 + nC * 0.25 + nD * 0.2 + tNoise(vWp.xz * 27. + 4.) * 0.15;
          float nE = nMix - 0.5;
          // limites nettes des surfaces revetues (le masque a 0,5 m est flou : sans cela les allees bavent)
          m.rg = smoothstep(0.4, 0.6, m.rg + (nD - 0.5) * 0.12);
          m.r *= smoothstep(0.42, 0.52, dB + (nD - 0.5) * 0.03);     // l'enrobe ne vient jamais mourir contre un soubassement : pied de mur degage
          // chemins de terre : bords ronges, pas un tapis. Les pistes carrossables sont tracees par distance exacte a leur axe :
          // deux ornieres de terre tassee, bande centrale et rives reprises par l'herbe.
          float onTrack = 1. - smoothstep(1.5, 1.9, uT);
          float trackIn = 1. - smoothstep(0.84, 1.0, uT + nE * 0.55);
          float strip = trackIn * (1. - smoothstep(0.14, 0.26, sT + (nB - 0.5) * 0.22 + (nD - 0.5) * 0.1));
          float rut = trackIn * (1. - smoothstep(0.1, 0.3, abs(sT - 0.56)));
          m.b = mix(smoothstep(0.3, 0.7, m.b + nE * 0.7), trackIn * (1. - strip), onTrack);
          // lecture de l'orthophoto : vert = vegetation ; brun-rouge = terre nue
          float green = smoothstep(0.97, 1.12, o.g / max(max(o.r, o.b), 1e-3));
          float ol = dot(o, vec3(0.3, 0.55, 0.15));
          float lush = max(green, prox.a * 0.95);
          float earth = smoothstep(1.1, 1.32, o.r / max(o.g, 1e-3)) * smoothstep(0.04, 0.12, ol) * (1. - lush) * (1. - built);
          // les ombres portees de la photo aerienne sont bleu nuit : on les ramene au vert sombre du couvert
          float oShade = max(1. - smoothstep(0.015, 0.07, ol), smoothstep(0.92, 1.12, o.b / max(o.g, 1e-3)) * (1. - smoothstep(0.1, 0.26, ol)));
          o = mix(o, max(ol, 0.03) * vec3(0.8, 1.1, 0.62), oShade);
          // sous les toits l'orthophoto montre la toiture : on la remplace par une teinte de sol neutre
          o = mix(o, vec3(0.07, 0.085, 0.05), built);
          // la photo porte deja son eclairage : on aplatit sa luminance (le soleil du jeu refait les ombres)
          ol = dot(o, vec3(0.3, 0.55, 0.15));
          o *= clamp(pow(0.085 / max(ol, 0.008), 0.55), 0.55, 2.8);
          o = orthoGrade(o, 0.);
          // et son vert tire sur le jaune acide : on le ramene vers celui du sol de pres
          { float l2 = dot(o, vec3(0.3, 0.55, 0.15)); o = mix(o, l2 * vec3(0.84, 1.08, 0.56), 0.45 * smoothstep(1.0, 1.2, o.g / max(max(o.r, o.b), 1e-3))); }
          float wa = m.r, wc = m.g, wd = m.b;
          float total = wa + wc + wd;
          wa /= max(total, 1.); wc /= max(total, 1.); wd /= max(total, 1.);
          float wn = 1. - min(total, 1.);
          float slope = 1. - normalize(vWn).y;
          float flatK = 1. - smoothstep(0.16, 0.3, slope);
          float forest = smoothstep(0.55, 0.9, prox.b), shadeT = smoothstep(0.15, 0.5, prox.b);
          // --- sol use : distances (en metres, negatif = dedans) aux zones de terre battue et de gravier ---
          // pied des murs ; cour entre la maison et la rue (une parcelle sur deux) ; rive de chaussee ; rive des dalles
          float hsel = tNoise(vWp.xz * 0.021 + 9.), ysel = tNoise(vWp.xz * 0.017 + 53.);
          float eApron = mix(9., dB - (0.4 + 0.8 * nA) + nE * 1.3, flatK);
          float eYard = mix(9., dB + dR - (4.0 + 3.2 * nA) + nE * 2.4, flatK * step(0.47, ysel) * step(dB, 7.6) * step(dR, 7.6));
          float eVerge = dR - (0.28 + 0.4 * nB) + nE * 0.7 + 3. * smoothstep(0.3, 0.45, slope);
          float eSlab = (0.3 - smoothstep(0.03, 0.3, max(mraw.r, mraw.g * 0.8)) * (1. - max(m.r, m.g))) * 1.2 + nE * 0.5;
          float wearD = min(min(eApron, eYard), min(eVerge, eSlab));
          // pelouse rapee et seche par plaques (jamais jusqu'a la terre nue : pas de flaque de terre au milieu d'un jardin)
          float eWorn = max((0.78 - 0.12 * earth - (nA * 0.45 + nB * 0.55)) * 7., 0.42);
          eWorn = min(eWorn, mix(9., max((uT - 1.0) * 1.6, 0.2), onTrack));                     // rives de piste
          float wearS = min(wearD, eWorn);
          float bare = 1. - smoothstep(-0.07, 0.07, wearD);
          float weed = 1. - smoothstep(0.08, 0.7, wearS + (nC - 0.5) * 0.5 + (nD - 0.5) * 0.2);
          float rough = 1. - smoothstep(0.7, 2.4, wearS + (nB - 0.5) * 1.6);
          float frock = smoothstep(0.46, 0.53, slope + (nB - 0.5) * 0.16 + (nD - 0.5) * 0.07 + (nA - 0.5) * 0.06);      // paroi raide : roche moussue
          float talus = smoothstep(0.22, 0.32, slope + (nB - 0.5) * 0.14 + (nD - 0.5) * 0.05);                           // talus : herbe folle, terre moussue
          // trottoir de proprete en beton au pied d'une maison sur deux : bande franche, parallele au mur
          float bandW = 0.68 + 0.26 * tNoise(vWp.xz * 0.05 + 31.);
          float cband = step(0.5, hsel) * (1. - smoothstep(0.3, 0.42, slope)) * (1. - smoothstep(-0.015, 0.015, dB - bandW + (nD - 0.5) * 0.025));
          float gut = (1. - smoothstep(0.5, 0.53, dB + (nD - 0.5) * 0.02)) * (1. - smoothstep(0.1, 0.4, dR));        // caniveau de beton entre chaussee et mur
          cband = max(cband, gut);
          float wR = wn * frock, wN = wn - wR;
          float wC2 = wN * cband; wc += wC2; wN -= wC2;
          float wBare = wN * bare; wN -= wBare;
          float gsel = smoothstep(0.42, 0.58, tNoise(vWp.xz * 0.033 + 7.) + (nC - 0.5) * 0.3 + (nD - 0.5) * 0.2);       // cour gravillonnee ou terre battue
          float wV = wBare * gsel * (1. - 0.7 * forest); wd += wBare - wV;
          wV += wd * rut * 0.55 * step(0.5, nC * 0.6 + nD * 0.4 + 0.12); wd -= wd * rut * 0.55 * step(0.5, nC * 0.6 + nD * 0.4 + 0.12);   // cailloux remontes dans les ornieres
          float wW = wN * weed; wN -= wW;                                                                 // terre enherbee en lisiere
          float kL = smoothstep(0.1, 0.3, prox.b * 0.95 - mix(0.08, 0.7, tFbm(vWp.xz * 0.6 + 23.)));   // litiere sous les houppiers
          float wL = wN * kL * 0.8; wN -= wL;
          float wM = wN * max(max(forest, 0.75 * talus), 0.6 * shadeT) * smoothstep(0.36, 0.56, nB * 0.6 + nC * 0.4); wN -= wM;      // sol moussu : sous-bois, talus humides
          // herbe : en touffes inegales presque partout ; le gazon ras est reserve aux pelouses relevees et aux plages degagees
          float pSel = smoothstep(0.4, 0.56, tFbm(vWp.xz * 0.09 + 5.) + 0.14 - 0.3 * prox.a);
          float wP = wN * max(max(pSel, rough), max(talus, max(forest, strip))), wG = wN - wP;
          float far = smoothstep(5., 32., dist);
          float nf = 1. - smoothstep(30., 110., dist);
          // l'orthophoto teinte legerement les matieres (variations reelles du terrain)
          float tl = clamp(dot(o, vec3(0.3, 0.55, 0.15)) / 0.075, 0.82, 1.2);
          // herbe : vert olive inegal (grasse, jaunie, moussue), jamais un vert de green
          vec3 gcol = mix(vec3(0.036, 0.066, 0.019), vec3(0.064, 0.09, 0.028), nA);
          float dry = smoothstep(0.46, 0.78, tFbm(vWp.xz * 0.17 + 61.)) * (1. - 0.55 * lush);
          gcol = mix(gcol, vec3(0.098, 0.1, 0.042), 0.55 * dry);
          gcol = mix(gcol, vec3(0.03, 0.05, 0.02), 0.6 * smoothstep(0.52, 0.8, tFbm(vWp.xz * 0.113 + 140.)));
          gcol = mix(gcol, vec3(0.085, 0.082, 0.04), 0.5 * rough * (1. - forest));                        // herbe pietinee pres des rives
          gcol *= mix(1., tl, 0.5) * (0.8 + 0.4 * nC);
          gcol = mix(gcol, gcol * vec3(0.72, 0.86, 0.7), 0.6 * forest);                                  // ombre humide du couvert
          float damp = smoothstep(0.58, 0.78, tFbm(vWp.xz * 0.4 + 77.));                                 // traces d'humidite
          vec3 tA = vec3(0.062, 0.062, 0.066) * (0.9 + 0.2 * nA);
          // beton vieilli du village (humide : gris moyen, coulures noires, jamais blanc)
          vec3 tC = vec3(0.112, 0.11, 0.103) * (0.8 + 0.3 * nA) * (1. - 0.3 * damp);
          // dalles de beton coulees selon la trame du village (plan en damier tourne d'environ 35 degres) : joints, teintes inegales
          vec2 jp = mat2(0.823, 0.568, -0.568, 0.823) * vWp.xz / 2.4, jf = abs(fract(jp) - 0.5);
          tC *= 0.87 + 0.22 * tHash(floor(jp) + 3.);
          tC *= 1. - 0.5 * smoothstep(0.49, 0.497, max(jf.x, jf.y)) * (1. - smoothstep(12., 45., dist));
          tC *= (1. - 0.34 * smoothstep(0.42, 0.8, nB * 0.55 + nC * 0.3 + nD * 0.15)) * (1. - 0.42 * gut);                      // algues noires, salissures
          { // mousse : au pied du mur et en rive de dalle, par touffes aux contours ronges (pas d'aplat)
            float mk = max(1. - smoothstep(0.0, 0.45, dB - 0.25 * nB), 1. - smoothstep(0.0, 0.3, abs(dB - bandW) - 0.1 * nB));
            mk *= smoothstep(0.42, 0.62, nC * 0.4 + nD * 0.35 + tNoise(vWp.xz * 27. + 4.) * 0.25 + (nB - 0.5) * 0.3) * (1. - smoothstep(2., 8., dB));
            tC = mix(tC, vec3(0.03, 0.044, 0.02) * (0.7 + 0.6 * nD), 0.72 * mk);
          }
          vec3 tD = mix(vec3(0.1, 0.072, 0.052), vec3(0.082, 0.066, 0.054), nA) * mix(1., tl, 0.3) * (1. - 0.18 * damp) * (1. - 0.22 * rut);
          vec3 tV = mix(vec3(0.1, 0.094, 0.083), vec3(0.076, 0.07, 0.062), nB) * mix(1., tl, 0.3) * (1. - 0.22 * damp);
          vec3 tL = mix(vec3(0.07, 0.052, 0.03), vec3(0.045, 0.05, 0.026), 0.7 * forest) * (0.8 + 0.4 * nB);
          vec3 tR = mix(vec3(0.058, 0.068, 0.048), vec3(0.036, 0.042, 0.032), nB) * (0.85 + 0.3 * nC);
          tR = mix(tR, tR * vec3(0.8, 1.05, 0.7), 0.6 * smoothstep(0.3, 0.8, prox.b));                   // roche verdie sous les arbres
          vec3 tW = mix(vec3(0.064, 0.061, 0.04), gcol * 1.1, 0.6);
          vec3 tM = mix(vec3(0.05, 0.066, 0.028), vec3(0.066, 0.06, 0.034), talus * (1. - forest)) * (0.8 + 0.4 * nB);
          // roche des talus : projetee sur le plan vertical le mieux expose (pas d'etirement dans la pente)
          bool ax = abs(vWn.x) > abs(vWn.z);
          vec2 ruv = vec2(ax ? vWp.z : vWp.x, vWp.y) / 1.7, rdx = vec2(ax ? wdx.z : wdx.x, wdx.y) / 1.7, rdy = vec2(ax ? wdy.z : wdy.x, wdy.y) / 1.7;
          vec2 px = wdx.xz, py = wdy.xz;
          vec3 near = vec3(0.), nacc = vec3(0.), aacc = vec3(0.);
          lay(wG, 0., vWp.xz / 1.4, px / 1.4, py / 1.4, far, nf, gcol, near, nacc, aacc);
          lay(wP, 7., vWp.xz / 1.6, px / 1.6, py / 1.6, far, nf, gcol * vec3(1.14, 1.05, 1.02), near, nacc, aacc);
          lay(wa, 1., vWp.xz / 3., px / 3., py / 3., far, nf, tA, near, nacc, aacc);
          lay(wc, 2., vWp.xz / 3., px / 3., py / 3., far, nf, tC, near, nacc, aacc);
          lay(wd, 3., vWp.xz / 2., px / 2., py / 2., far, nf, tD, near, nacc, aacc);
          lay(wV, 4., vWp.xz / 0.9, px / 0.9, py / 0.9, far, nf, tV, near, nacc, aacc);
          lay(wL, 5., vWp.xz / 1.5, px / 1.5, py / 1.5, far, nf, tL, near, nacc, aacc);
          lay(wR, 6., ruv, rdx, rdy, far, nf, tR, near, nacc, aacc);
          lay(wW, 8., vWp.xz / 1.8, px / 1.8, py / 1.8, far, nf, tW, near, nacc, aacc);
          lay(wM, 9., vWp.xz / 2.1, px / 2.1, py / 2.1, far, nf, tM, near, nacc, aacc);
          float wsum = max(wG + wP + wa + wc + wd + wV + wL + wR + wW + wM, 1e-3);
          near /= wsum; nacc /= wsum; aacc /= wsum;
          // grain fin a hauteur de chat : les textures deviennent floues a moins d'un metre, un bruit serre prend le relais
          near *= 1. + (tNoise(vWp.xz * 140.) * 0.6 + tNoise(vWp.xz * 410. + 9.) * 0.4 - 0.5) * 0.16 * (1. - smoothstep(0.6, 3.5, dist));
          // au loin : la chaussee garde une teinte d'enrobe uniforme (pas les voitures ni le flou de la photo)
          o = mix(o, vec3(0.062, 0.062, 0.066) * 1.05, wa * 0.92);
          o = mix(o, vec3(0.125, 0.122, 0.115), wc * 0.8);
          float fd = smoothstep(45., 260., dist);
          diffuseColor.rgb = mix(near, o, fd * 0.72);
          gDetailN = normalize(nacc * 2. - 1.);
          gDetailN.xy *= nf * 0.75;
          // le sol n'est pas un drap tendu : bosses et creux d'herbe (lumiere seulement), hors surfaces revetues
          ${LOW ? '' : `{ float soft = (wG + wP + wW + wM + wL) / wsum * (1. - smoothstep(25., 70., dist));
            vec2 q = vWp.xz * 0.9; float h0 = tNoise(q) + 0.5 * tNoise(q * 2.7 + 3.);
            gDetailN.xy += soft * 0.22 * vec2(h0 - (tNoise(q + vec2(0.25, 0.)) + 0.5 * tNoise((q + vec2(0.25, 0.)) * 2.7 + 3.)), h0 - (tNoise(q + vec2(0., 0.25)) + 0.5 * tNoise((q + vec2(0., 0.25)) * 2.7 + 3.))) * 4.;
            gDetailN = normalize(gDetailN); }`}
          gRough = mix(clamp(aacc.g, mix(0.72, 0.96, (wG + wP + wL + wW + wM + wR) / wsum), 1.), 1., 1. - nf);
          gAO = mix(mix(1., aacc.r, 0.6), 1., 1. - nf);
          gSpec = 1. - 0.8 * (wG + wP + wL + wW + wM) / wsum;       // l'herbe et la litiere ne brillent pas a contre-jour
        `)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.5, 1.);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= gSpec; reflectedLight.indirectSpecular *= gSpec;')
        .replace('#include <normal_fragment_maps>', `
          vec3 baseN = normalize(vWn);
          vec3 tangent = normalize(vec3(1., 0., 0.) - baseN * baseN.x);
          vec3 bitangent = normalize(cross(baseN, tangent));
          vec3 wnrm = normalize(tangent * gDetailN.x + bitangent * gDetailN.y + baseN * gDetailN.z);
          normal = normalize(mat3(viewMatrix) * wnrm);`)
        .replace('#include <aomap_fragment>', `
          reflectedLight.indirectDiffuse *= gAO;
          reflectedLight.indirectSpecular *= gAO;`);
    };
    mat.customProgramCacheKey = () => 'terrain-pbr-v22';
    const lod = new THREE.LOD();
    const hi = new THREE.Mesh(chunkGeometry(world, x0, z0, tile, 1), mat);
    const lo = new THREE.Mesh(chunkGeometry(world, x0, z0, tile, 5), mat);
    hi.receiveShadow = lo.receiveShadow = true;
    hi.castShadow = true;
    lod.addLevel(hi, 0); lod.addLevel(lo, 330);
    lod.position.set(0, 0, 0);
    // le LOD mesure la distance a son origine : on la place au centre de la dalle
    const cx = x0 + tile / 2, cz = z0 + tile / 2, cy = world.heightAt(cx, cz);
    for (const mesh of [hi, lo]) { mesh.geometry.translate(-cx, -cy, -cz); }
    lod.position.set(cx, cy, cz);
    // les shaders utilisent la position monde : on la reconstruit depuis la matrice modele
    lod.updateMatrixWorld(true);
    group.add(lod); chunks.push(lod);
  }
  scene.add(group);
  return { group, chunks, uniforms: shared };
}

// Couronnes lointaines (relief du cirque), plaquees d'orthophotos
export function buildRing(world, ring, name, stepN, holeHalfX, holeHalfZ, renderer) {
  const n = Math.floor(ring.n / stepN), s = ring.size / n;
  const pos = new Float32Array((n + 1) * (n + 1) * 3), uv = new Float32Array((n + 1) * (n + 1) * 2);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = -ring.size / 2 + i * s, z = -ring.size / 2 + j * s, o = (j * (n + 1) + i) * 3;
    const inside = Math.abs(x) < holeHalfX && Math.abs(z) < holeHalfZ;
    pos[o] = x; pos[o + 1] = world.ringAt(ring, x, z) - (inside ? Math.max(2, s * 0.5) : 0); pos[o + 2] = z;
    uv[(j * (n + 1) + i) * 2] = i / n; uv[(j * (n + 1) + i) * 2 + 1] = j / n;
  }
  const idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -ring.size / 2 + i * s, z = -ring.size / 2 + j * s;
    if (Math.abs(x) < holeHalfX - s && Math.abs(x + s) < holeHalfX - s && Math.abs(z) < holeHalfZ - s && Math.abs(z + s) < holeHalfZ - s) continue;
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const map = new THREE.TextureLoader().load(world.base + name + (globalThis.__LOWQ ? '_low' : '') + '.jpg');
  map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // Remparts : l'orthophoto porte deja son eclairage ; on l'etalonne (vert profond, ombres rouvertes) et le relief IGN
  // module doucement la lumiere pour que les versants a l'ombre restent lisibles. Pas de brume ni de voile.
  const rmat = new THREE.MeshBasicMaterial({ map, fog: false });
  const uSun = { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() };
  rmat.onBeforeCompile = (s) => {
    s.uniforms.uSun = uSun;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRn; varying vec3 vRp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRn = normal; vRp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uSun; varying vec3 vRn; varying vec3 vRp;
        ${GRADE}
        float rHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
        float rNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rHash(i), rHash(i + vec2(1., 0.)), f.x), mix(rHash(i + vec2(0., 1.)), rHash(i + 1.), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb, n = normalize(vRn);
          // versants raides : la photo aerienne, plaquee a la verticale, s'etire en trainees. On la fond dans sa version
          // floue (teinte juste, plus de trainees) et un grain de vegetation projete sur la paroi rend le detail.
          float steep = smoothstep(0.3, 0.7, 1. - n.y);
          c = mix(c, texture2D(map, vMapUv, 3.5 + 2.5 * smoothstep(0.5, 0.85, 1. - n.y)).rgb, 0.85 * steep);
          float l0 = dot(c, vec3(0.3, 0.55, 0.15)), dark = 1. - smoothstep(0.0, 0.1, l0);
          c = orthoGrade(c, 1.);
          // relief : face au soleil un peu plus claire, et dans l'ombre le ciel eclaire les pentes qui lui font face
          float nl = dot(n, uSun), sky = 0.5 + 0.5 * n.y, fill = dot(n, normalize(vec3(-uSun.x, 0.35, -uSun.z)));
          c *= mix(0.84, 1.1, smoothstep(-0.3, 0.9, nl));
          c *= 1. + dark * (0.55 * sky + 0.35 * fill - 0.3);
          // grain de canopee : houppiers par paquets, lisible de pres, efface au loin
          float d = distance(vRp, cameraPosition), k = 1. - smoothstep(500., 2600., d);
          float can = rNoise(vRp.xz * 0.11) * 0.6 + rNoise(vRp.xz * 0.31 + 7.) * 0.4;
          vec2 wall = abs(n.x) > abs(n.z) ? vRp.zy : vRp.xy;
          float canV = rNoise(wall * vec2(0.1, 0.07) + 3.) * 0.45 + rNoise(wall * vec2(0.27, 0.19) + 11.) * 0.35 + rNoise(wall * vec2(0.8, 0.5) + 5.) * 0.2;
          // ravines : stries verticales larges, discretes (ruissellement), sur les parois seulement
          float gully = rNoise(vec2((abs(n.x) > abs(n.z) ? vRp.z : vRp.x) * 0.035, vRp.y * 0.004 + 2.));
          can = mix(can, canV * 0.8 + gully * 0.2, steep);
          float veg = smoothstep(1.0, 1.14, c.g / max(max(c.r, c.b), 1e-3));
          c *= 1. + (can - 0.5) * mix(0.34, 0.6, steep) * max(k, 0.45 * steep * (1. - smoothstep(1500., 5000., d))) * max(veg, 0.6 * steep);
          diffuseColor.rgb = c;
        }`);
  };
  rmat.customProgramCacheKey = () => 'ring-grade-v7';
  const mesh = new THREE.Mesh(g, rmat);
  mesh.name = name; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
  // direction du soleil du jeu (posee par le ciel) : lue une fois la scene complete
  mesh.onBeforeRender = (r, scene) => { const sun = scene.children.find((o) => o.isDirectionalLight); if (sun) { uSun.value.copy(sun.position).sub(sun.target.position).normalize(); mesh.onBeforeRender = () => {}; } };
  return mesh;
}
