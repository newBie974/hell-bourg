import * as THREE from 'three';
import { Mesher } from './mesher.js';

// Mesher des maisons : attribut supplementaire "aux" (3 flottants par sommet)
//   murs  : aux = (coulures noires, eclaboussures/mousse du pied de mur, abscisse en metres le long du mur)
//   toits : aux = (taux de rouille de la maison, graine, age)
//   aux2 = (age de la maison 0..1, graine) : peinture passee, ecaillee, fissures
export class HMesher extends Mesher {
  constructor() { super(); this.x = []; this.x2 = []; this.aux = [0, 0, 0]; this.aux2 = [0, 0]; }
  _v(p, n, u, v, c) { super._v(p, n, u, v, c); this.x.push(this.aux[0], this.aux[1], this.aux[2]); this.x2.push(this.aux2[0], this.aux2[1]); }
  // fixe aux des 4 derniers sommets (ordre a, b, c, d du dernier quad)
  last4(xa, xb, xc, xd) { const k = this.x.length - 12; [xa, xb, xc, xd].forEach((q, i) => { this.x[k + i * 3] = q[0]; this.x[k + i * 3 + 1] = q[1]; this.x[k + i * 3 + 2] = q[2]; }); }
  // poutre de section rectangulaire entre deux points quelconques : hs = demi-largeur horizontale, hy = demi-hauteur
  beam(p0, p1, hs, hy, col, caps = true, scale = 1) {
    let d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]; const L = Math.hypot(...d); if (L < 1e-4) return;
    d = [d[0] / L, d[1] / L, d[2] / L];
    let side = [d[2], 0, -d[0]]; const ls = Math.hypot(side[0], side[2]);
    side = ls < 1e-4 ? [1, 0, 0] : [side[0] / ls, 0, side[2] / ls];
    let up = [side[1] * d[2] - side[2] * d[1], side[2] * d[0] - side[0] * d[2], side[0] * d[1] - side[1] * d[0]];
    if (up[1] < 0 || (Math.abs(up[1]) < 1e-6 && up[2] < 0)) up = [-up[0], -up[1], -up[2]];
    const P = (q, a, b) => [q[0] + side[0] * a + up[0] * b, q[1] + side[1] * a + up[1] * b, q[2] + side[2] * a + up[2] * b];
    const neg = (v) => [-v[0], -v[1], -v[2]];
    this.quad(P(p0, hs, -hy), P(p1, hs, -hy), P(p1, hs, hy), P(p0, hs, hy), col, side, scale);
    this.quad(P(p0, -hs, -hy), P(p1, -hs, -hy), P(p1, -hs, hy), P(p0, -hs, hy), col, neg(side), scale);
    this.quad(P(p0, -hs, hy), P(p1, -hs, hy), P(p1, hs, hy), P(p0, hs, hy), col, up, scale);
    this.quad(P(p0, -hs, -hy), P(p1, -hs, -hy), P(p1, hs, -hy), P(p0, hs, -hy), col, neg(up), scale);
    if (caps) {
      this.quad(P(p0, -hs, -hy), P(p0, hs, -hy), P(p0, hs, hy), P(p0, -hs, hy), col, neg(d), scale);
      this.quad(P(p1, -hs, -hy), P(p1, hs, -hy), P(p1, hs, hy), P(p1, -hs, hy), col, d, scale);
    }
  }
  geometry() {
    const g = super.geometry();
    if (g) { g.setAttribute('aux', new THREE.Float32BufferAttribute(this.x, 3)); g.setAttribute('aux2', new THREE.Float32BufferAttribute(this.x2, 2)); }
    this.x = []; this.x2 = [];
    return g;
  }
}

const NOISE = `
  varying vec3 vHWorld; varying vec3 vHAux; varying vec2 vHAux2; varying float vHS; varying float vHT;
  float hHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float hNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hHash(i), hHash(i + vec2(1.,0.)), f.x), mix(hHash(i + vec2(0.,1.)), hHash(i + 1.), f.x), f.y);
  }`;
const vertexPatch = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aux; attribute vec2 aux2; varying vec3 vHWorld; varying vec3 vHAux; varying vec2 vHAux2; varying float vHS; varying float vHT;')
    // vHS : abscisse en metres le long du mur, deduite de la normale (valable aussi sur les pignons et les boites)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vHWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vHAux = aux; vHAux2 = aux2;
      vec3 hWn = normalize(mat3(modelMatrix) * normal);
      vHS = abs(hWn.y) > 0.9 ? vHWorld.x + vHWorld.z * 0.37 : dot(vHWorld.xz, normalize(vec2(-hWn.z, hWn.x)));
      // vHT : seconde coordonnee de la face (hauteur sur un mur, travers sur un plancher) : l'usure reste en deux dimensions sur les sols
      vHT = abs(hWn.y) > 0.9 ? vHWorld.z - vHWorld.x * 0.37 : vHWorld.y;`);
};

// Murs : patine basse frequence + coulures noires sous les rives et les appuis + pied de mur sali (terre rouge, algues)
export function wallMaterial(mat, { strength = 0.12, roughnessFloor = 0.65, grime = 1, wood = false, plaster = false } = {}) {
  mat.onBeforeCompile = (s) => {
    vertexPatch(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float patina = hNoise(vHWorld.xz * 0.27 + vHWorld.y * 0.13);
        diffuseColor.rgb *= 1. - ${strength.toFixed(3)} * patina;
        float hs = vHS, hAge = clamp(vHAux2.x, 0., 1.), hSeed = vHAux2.y * 37.0;
        // peinture passee au soleil : grandes plages plus claires et moins saturees
        float fadeN = hNoise(vec2(hs * 0.31 + hSeed, vHT * 0.42));
        float hLum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(hLum) * 1.05 + 0.01, (0.08 + 0.30 * hAge) * smoothstep(0.3, 0.8, fadeN));
        // lessivage vertical diffus par la pluie
        diffuseColor.rgb *= 1. - (0.03 + 0.11 * hAge) * hNoise(vec2(hs * 7.0 + hSeed, vHT * 0.22));
        float peel = 0.;
        ${wood ? `// peinture ecaillee : le bois gris reapparait par plaques allongees dans le fil, d'abord en bas de mur
        float pn = hNoise(vec2(hs * 3.1 + hSeed, vHT * 6.5)) * 0.4 + hNoise(vec2(hs * 0.45 + hSeed * 1.7, vHT * 0.8)) * 0.45 + hNoise(vec2(hs * 19., vHT * 23.)) * 0.15;
        float pth = 0.93 - 0.33 * hAge - 0.16 * clamp(vHAux.y, 0., 1.);
        peel = smoothstep(pth, pth + 0.05, pn) * smoothstep(0.35, 0.5, hAge);
        vec3 bare = vec3(0.20, 0.185, 0.165) * (0.7 + 0.6 * hNoise(vec2(hs * 31., vHT * 3.)));
        diffuseColor.rgb = mix(diffuseColor.rgb, bare, peel * 0.7);` : ''}
        ${plaster ? `// faiencage : fissures fines de l'enduit, visibles de pres seulement
        float cw = fwidth(hs) + fwidth(vHT);
        if (cw < 0.009) {
        float cn = abs(hNoise(vec2(hs * 1.7 + hSeed, vHT * 1.3)) + (hNoise(vec2(hs * 13., vHT * 11.)) - 0.5) * 0.09 + (hNoise(vec2(hs * 41., vHT * 37.)) - 0.5) * 0.03 - 0.5);
        float crack = (1. - smoothstep(0.0008, 0.0035, cn)) * smoothstep(0.55, 0.8, hNoise(vec2(hs * 0.37 + hSeed, vHT * 0.45))) * (0.2 + 0.8 * hAge) * (1. - smoothstep(0.002, 0.009, cw));
        diffuseColor.rgb *= 1. - 0.3 * crack;
        }` : ''}
        // coulures : filets verticaux irreguliers, plus denses par endroits
        float d1 = hNoise(vec2(hs * 4.3, vHT * 0.45)) * 0.6 + hNoise(vec2(hs * 11.0 + 5.1, vHT * 0.3)) * 0.4;
        float d2 = hNoise(vec2(hs * 23.0, vHT * 1.3 + 3.7));
        float drip = d1 * 0.65 + d2 * 0.35;
        float sx = clamp(vHAux.x, 0., 1.) * mix(0.3, 1.2, smoothstep(0.25, 0.75, hNoise(vec2(hs * 0.33 + 17.3, 0.5))));
        // pres de la source tout est sali ; plus bas seules les plus longues coulures subsistent
        float streak = smoothstep(1.3 - sx * 1.5, 1.5 - sx * 1.0, drip + 0.25) * step(0.004, sx) * ${grime.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.36, 0.38, 0.34) + vec3(0.005, 0.007, 0.004), streak * 0.7);
        // pied de mur : rejaillissement de terre et voile vert d'humidite, bord superieur irregulier
        float sn = hNoise(vec2(hs * 1.9, vHT * 2.3)) * 0.6 + hNoise(vec2(hs * 9.0, vHT * 7.0)) * 0.4;
        float splash = smoothstep(0.28, 0.95, clamp(vHAux.y, 0., 1.) * (0.55 + 0.9 * sn)) * ${grime.toFixed(2)};
        vec3 soil = mix(vec3(0.105, 0.070, 0.045), vec3(0.060, 0.082, 0.040), smoothstep(0.35, 0.7, hNoise(vec2(hs * 0.6 + 9.1, vHT * 0.5))));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.55, soil, 0.6), splash * 0.62);
        diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.82));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + patina * 0.06 + streak * 0.2 + splash * 0.2 + peel * 0.3, ${roughnessFloor.toFixed(3)}, 1.);`);
  };
  mat.customProgramCacheKey = () => `hwall-v10:${strength}:${roughnessFloor}:${grime}:${wood}:${plaster}`;
  return mat;
}

// Tole ondulee : plaques (recouvrements horizontaux, legere difference de teinte d'une plaque a l'autre),
// peinture farinee par le soleil, rouille par plaques partant des bas de plaque, reflet du ciel attenue (sinon le rouge vire au rose)
export function roofMaterial(mat, { strength = 0.2, roughnessFloor = 0.7, painted = true, uvScale = 1.12 } = {}) {
  mat.onBeforeCompile = (s) => {
    vertexPatch(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 rm = vMapUv * ${uvScale.toFixed(3)};                 // metres : x le long de l'egout, y en remontant la pente
        float rseed = vHAux.y * 61.0;
        float sheetL = 2.2 + fract(rseed * 0.37) * 0.9;           // longueur des plaques
        float row = rm.y / sheetL, fr = fract(row);
        float sheetId = hHash(vec2(floor(rm.x / 0.86 + rseed), floor(row) + rseed));
        float patina = hNoise(vHWorld.xz * 0.27 + vHWorld.y * 0.13);
        patina = mix(patina, hNoise(vec2(rm.x * 8., rm.y * 0.6 + rseed)), 0.6);
        diffuseColor.rgb *= 1. - ${strength.toFixed(3)} * patina;
        diffuseColor.rgb *= 1. - (0.07 + 0.20 * vHAux.z) * sheetId;
        // plaque remplacee : une tole plus recente, d'une autre teinte, sur les vieux toits
        float sheetNew = step(0.955 - 0.05 * vHAux.z, hHash(vec2(floor(rm.x / 0.86 + rseed) + 7.3, floor(row) - rseed))) * step(0.45, vHAux.z) * step(0.5, row);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.13, 1.1) + 0.01, sheetNew);
        // peinture farinee : taches plus claires et moins saturees
        float chalk = smoothstep(0.45, 0.9, hNoise(rm * vec2(0.35, 0.22) + rseed)) * ${painted ? '0.20' : '0.10'} * (0.35 + vHAux.z);
        float rlum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(rlum) * 1.15 + 0.01, chalk);
        // recouvrement : ombre fine sous le bas de la plaque du dessus
        float lapD = min(fr, 1. - fr) * sheetL;
        float lapW = max(0.03, fwidth(rm.y) * 1.3);
        float lap = (1. - smoothstep(lapW * 0.35, lapW, lapD)) * step(0.5, row) * min(1., 0.10 / lapW);
        diffuseColor.rgb *= 1. - 0.5 * lap;
        // le haut de chaque plaque, abrite par la suivante, reste un peu plus net ; le bas se salit
        diffuseColor.rgb *= 1. - (0.05 + 0.10 * vHAux.z) * (1. - fr) * step(0.5, row + 0.5);
        // coulures sombres dans le sens de la pente (poussiere, algues)
        float grime = hNoise(vec2(rm.x * 2.7 + rseed, rm.y * 0.18)) * hNoise(vec2(rm.x * 0.5, rm.y * 0.6 + rseed));
        diffuseColor.rgb *= 1. - 0.42 * smoothstep(0.18, 0.6, grime) * (0.35 + 0.65 * vHAux.x);
        // rouille : par plaques, nait en bas de plaque et le long des recouvrements
        float rn = hNoise(rm * vec2(1.1, 0.45) + rseed * 3.1) * 0.6 + hNoise(rm * vec2(4.3, 1.7) + rseed) * 0.28 + hNoise(rm * vec2(17., 9.)) * 0.12;
        float lowEdge = exp(-fr * sheetL * 1.6) * 0.42 + sheetId * 0.16;
        float rust = smoothstep(1.25 - vHAux.x * 0.7, 1.42 - vHAux.x * 0.62, rn + lowEdge) * step(0.02, vHAux.x) * (1. - sheetNew);
        vec3 rustCol = mix(vec3(0.060, 0.026, 0.012), vec3(0.150, 0.062, 0.022), hNoise(rm * vec2(6., 3.) + 5.3));
        diffuseColor.rgb = mix(diffuseColor.rgb, rustCol, rust * 0.92);
        diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.82));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + patina * 0.06 + rust * 0.4 + chalk * 0.5, ${roughnessFloor.toFixed(3)}, 1.);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor *= 1. - rust;`)
      .replace('#include <lights_fragment_end>', `${painted ? 'radiance *= 0.3;' : ''}
        #include <lights_fragment_end>`);
  };
  mat.customProgramCacheKey = () => `hroof-v7:${strength}:${roughnessFloor}:${painted}:${uvScale}`;
  return mat;
}

// Vitres : atlas 4 x 2 d'interieurs vus de dehors (piece sombre, voilages, rideaux, persiennes de verre...)
export const GLASS_COLS = 4, GLASS_ROWS = 2;
export function glassTexture() {
  const CW = 128, CH = 256, c = document.createElement('canvas'); c.width = CW * GLASS_COLS; c.height = CH * GLASS_ROWS;
  const g = c.getContext('2d');
  const cell = (i, fn) => {
    g.save(); g.translate((i % GLASS_COLS) * CW, Math.floor(i / GLASS_COLS) * CH); g.beginPath(); g.rect(0, 0, CW, CH); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, CH); gr.addColorStop(0, '#07090a'); gr.addColorStop(0.55, '#101415'); gr.addColorStop(1, '#1c2020');
    g.fillStyle = gr; g.fillRect(0, 0, CW, CH); fn(); g.restore();
  };
  const folds = (x0, x1, col, a = 0.16) => { g.strokeStyle = col; g.lineWidth = 2; for (let x = x0 + 4; x < x1; x += 7 + ((x * 7) % 5)) { g.globalAlpha = a + ((x * 13) % 7) * 0.012; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + ((x % 3) - 1) * 2, CH); g.stroke(); } g.globalAlpha = 1; };
  cell(0, () => { g.fillStyle = 'rgba(60,70,72,0.25)'; g.fillRect(70, 150, 40, 106); });                       // piece sombre, meuble devine
  cell(1, () => {                                                                                              // voilages ecartes
    g.fillStyle = '#b9b4a6';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(52, 0); g.quadraticCurveTo(44, 120, 14, 170); g.lineTo(18, 256); g.lineTo(0, 256); g.fill();
    g.beginPath(); g.moveTo(128, 0); g.lineTo(76, 0); g.quadraticCurveTo(84, 120, 114, 170); g.lineTo(110, 256); g.lineTo(128, 256); g.fill();
    folds(0, 50, '#6f6b60'); folds(80, 128, '#6f6b60');
  });
  cell(2, () => { g.fillStyle = 'rgba(176,172,158,0.72)'; g.fillRect(0, 0, CW, CH); folds(0, CW, '#5e5b52', 0.2); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, CW, 14); });   // voilage tire
  cell(3, () => { g.fillStyle = '#8d7a5c'; g.beginPath(); g.moveTo(0, 0); g.lineTo(78, 0); g.quadraticCurveTo(70, 150, 40, 256); g.lineTo(0, 256); g.fill(); folds(0, 70, '#4e4332', 0.25); });   // un rideau ocre
  cell(4, () => {                                                                                              // store a lamelles a demi baisse
    for (let y = 0; y < 132; y += 9) { g.fillStyle = y % 18 ? '#a9a595' : '#b6b2a2'; g.fillRect(0, y, CW, 6.5); }
    g.fillStyle = '#8f8b7d'; g.fillRect(0, 130, CW, 6); g.fillStyle = 'rgba(70,80,82,0.22)'; g.fillRect(18, 176, 52, 80);
  });
  cell(5, () => {                                                                                              // nacos : lames de verre horizontales
    for (let y = 6; y < CH; y += 26) { const l = g.createLinearGradient(0, y, 0, y + 22); l.addColorStop(0, 'rgba(150,170,175,0.55)'); l.addColorStop(0.25, 'rgba(60,75,80,0.35)'); l.addColorStop(1, 'rgba(10,14,16,0.2)'); g.fillStyle = l; g.fillRect(0, y, CW, 22); g.fillStyle = '#050606'; g.fillRect(0, y + 22, CW, 4); }
  });
  cell(6, () => { g.fillStyle = '#7b4a44'; g.fillRect(0, 0, CW, CH); folds(0, CW, '#3d2320', 0.3); g.fillStyle = '#0b0d0e'; g.fillRect(58, 0, 9, CH); });   // rideaux rouge passe
  cell(7, () => {                                                                                              // plante sur le rebord
    g.fillStyle = '#b9b4a6'; g.beginPath(); g.moveTo(128, 0); g.lineTo(90, 0); g.quadraticCurveTo(96, 130, 120, 256); g.lineTo(128, 256); g.fill();
    g.strokeStyle = '#2c4a2a'; g.lineWidth = 5; g.lineCap = 'round';
    for (let k = 0; k < 9; k++) { const a = -2.6 + k * 0.26; g.beginPath(); g.moveTo(44, 236); g.quadraticCurveTo(44 + Math.cos(a) * 20, 200, 44 + Math.cos(a) * 44, 236 + Math.sin(a) * 60 - 20); g.stroke(); }
    g.fillStyle = '#5b4032'; g.fillRect(30, 232, 28, 24);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Persiennes : lames horizontales inclinees (blanc, teinte par la couleur de sommet)
export function louverTexture() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 128;
  const g = c.getContext('2d');
  for (let k = 0; k < 8; k++) {
    const y = k * 16, l = g.createLinearGradient(0, y, 0, y + 16);
    l.addColorStop(0, '#ffffff'); l.addColorStop(0.55, '#cfcfcf'); l.addColorStop(0.78, '#9a9a9a'); l.addColorStop(0.8, '#2e2e2e'); l.addColorStop(1, '#1c1c1c');
    g.fillStyle = l; g.fillRect(0, y, 32, 16);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
