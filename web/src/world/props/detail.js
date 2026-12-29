// Details procéduraux partages : salissures et ombres de contact (decalques), atlas des voitures
// (plaques, optiques, calandre, jantes), plaques gravees, jets d'eau en particules, rides de l'eau.
import * as THREE from 'three';
import { rng } from '../mesher.js';

const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---- atlas 2x2 de taches (blanc + alpha, teinte par sommet) : 0 halo doux, 1 crasse, 2 aureole, 3 coulures ----
export const STAIN = { blob: 0, grime: 1, ring: 2, drips: 3 };
export function stainTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const g = c.getContext('2d'), R = rng(909);
  const cell = (i, fn) => { g.save(); g.translate((i % 2) * S, (i >> 1) * S); g.beginPath(); g.rect(3, 3, S - 6, S - 6); g.clip(); fn(); g.restore(); };
  const dot = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  cell(0, () => { dot(128, 128, 122, 0.78); for (let k = 0; k < 30; k++) { const a = R() * 7, r = R() * 60; dot(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 20 + R() * 30, 0.1); } });
  cell(1, () => { for (let k = 0; k < 90; k++) { const a = R() * 7, r = Math.sqrt(R()) * 92; dot(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 6 + R() * R() * 34, 0.1 + R() * 0.22); } });
  cell(2, () => { for (let k = 0; k < 220; k++) { const a = R() * 7, r = 70 + (R() + R() - 1) * 34; dot(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 9 + R() * 18, 0.12 + R() * 0.12); } });
  cell(3, () => { for (let k = 0; k < 26; k++) { const x = 14 + R() * 228, l = 50 + R() * R() * 190, w = 2 + R() * 7, gr = g.createLinearGradient(0, 6, 0, 6 + l); gr.addColorStop(0, `rgba(255,255,255,${0.3 + R() * 0.4})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - w / 2, 6, w, l); } });
  return tex(c);
}

// ---- atlas des voitures ----
const AS = 1024;
const rect = (x, y, w, h) => ({ u0: (x + 1.5) / AS, u1: (x + w - 1.5) / AS, v0: 1 - (y + h - 1.5) / AS, v1: 1 - (y + 1.5) / AS });
export const CARCELL = {
  plates: [0, 1, 2, 3, 4, 5].map((i) => rect(0, i * 112, 512, 112)),
  head: rect(512, 0, 256, 128), tailH: rect(768, 0, 256, 128), tailV: rect(512, 128, 128, 256), tailV2: rect(640, 128, 128, 256),
  grille: rect(512, 384, 512, 128), alloy: rect(0, 704, 256, 256), steel: rect(256, 704, 256, 256), alloy2: rect(512, 704, 256, 256),
};
export function carDecalTexture() {
  const c = document.createElement('canvas'); c.width = c.height = AS;
  const g = c.getContext('2d'), R = rng(974974);
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  // plaques d'immatriculation (format courant, numeros fictifs, identifiant territorial 974)
  const L = 'ABCDEFGHJKLMNPQRSTVWXYZ', pick = () => L[(R() * L.length) | 0];
  for (let i = 0; i < 6; i++) {
    const y = i * 112;
    g.fillStyle = '#0c0c0c'; rr(4, y + 4, 504, 104, 12); g.fill();
    g.fillStyle = i === 5 ? '#e9e6d8' : '#f3f3ee'; rr(9, y + 9, 494, 94, 9); g.fill();
    g.fillStyle = '#1f3f9a'; rr(9, y + 9, 50, 94, 9); g.fill(); rr(453, y + 9, 50, 94, 9); g.fill();
    g.fillStyle = '#f0d23c'; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; g.beginPath(); g.arc(34 + Math.cos(a) * 13, y + 40 + Math.sin(a) * 13, 1.8, 0, 7); g.fill(); }
    g.fillStyle = '#ffffff'; g.font = '700 22px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('F', 34, y + 82); g.fillText('974', 478, y + 78);
    g.fillStyle = '#131313'; g.font = '700 74px "Arial Narrow", Arial, Helvetica, sans-serif';
    g.fillText(`${pick()}${pick()}-${100 + ((R() * 899) | 0)}-${pick()}${pick()}`, 256, y + 60, 380);
    g.fillStyle = 'rgba(90,70,50,0.12)'; for (let k = 0; k < 40; k++) g.fillRect(60 + R() * 390, y + 70 + R() * 30, 2 + R() * 20, 1 + R() * 3);   // poussiere
  }
  // optique avant (cote exterieur = droite de la cellule)
  { g.save(); g.translate(512, 0);
    g.beginPath(); g.moveTo(10, 44); g.quadraticCurveTo(120, 14, 236, 10); g.quadraticCurveTo(250, 60, 240, 112); g.quadraticCurveTo(120, 122, 14, 106); g.closePath();
    g.fillStyle = '#16181b'; g.fill(); g.save(); g.clip();
    const lg = g.createLinearGradient(0, 0, 0, 128); lg.addColorStop(0, '#f1f5f7'); lg.addColorStop(0.55, '#aab3b8'); lg.addColorStop(1, '#6d767b'); g.fillStyle = lg; g.fillRect(8, 8, 240, 112);
    for (const [x, y, r] of [[92, 68, 34], [168, 62, 40]]) { const gr = g.createRadialGradient(x - r * 0.25, y - r * 0.3, 2, x, y, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#e3eaee'); gr.addColorStop(0.8, '#7d878c'); gr.addColorStop(1, '#30363a'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#23282b'; g.lineWidth = 3; g.stroke(); }
    g.fillStyle = '#e8921c'; g.beginPath(); g.moveTo(214, 14); g.lineTo(246, 12); g.lineTo(244, 110); g.lineTo(216, 112); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; for (let x = 20; x < 240; x += 9) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x - 8, 120); g.stroke(); }
    g.restore(); g.strokeStyle = '#0b0c0d'; g.lineWidth = 5; g.stroke(); g.restore(); }
  // feu arriere horizontal (exterieur = droite)
  { g.save(); g.translate(768, 0); rr(8, 12, 240, 104, 22); g.fillStyle = '#1a0606'; g.fill(); g.save(); g.clip();
    const lg = g.createLinearGradient(0, 12, 0, 116); lg.addColorStop(0, '#d8262c'); lg.addColorStop(1, '#7c0c12'); g.fillStyle = lg; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#e99a1e'; g.fillRect(8, 12, 240, 26); g.fillStyle = '#ecebe6'; g.fillRect(14, 78, 62, 34);
    const gr = g.createRadialGradient(176, 78, 2, 176, 78, 34); gr.addColorStop(0, '#ff6a5e'); gr.addColorStop(1, 'rgba(216,38,44,0)'); g.fillStyle = gr; g.fillRect(130, 40, 100, 76);
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1; for (let y = 16; y < 116; y += 6) { g.beginPath(); g.moveTo(8, y); g.lineTo(248, y); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(8, 40, 240, 5);
    g.restore(); g.strokeStyle = '#0b0c0d'; g.lineWidth = 5; g.stroke(); g.restore(); }
  // feux arriere verticaux (utilitaire, pick-up)
  for (const [ox, amber] of [[512, true], [640, false]]) { g.save(); g.translate(ox, 128); rr(14, 8, 100, 240, 16); g.fillStyle = '#1a0606'; g.fill(); g.save(); g.clip();
    const lg = g.createLinearGradient(0, 0, 128, 0); lg.addColorStop(0, '#8a0e14'); lg.addColorStop(0.5, '#d8262c'); lg.addColorStop(1, '#8a0e14'); g.fillStyle = lg; g.fillRect(0, 0, 128, 256);
    g.fillStyle = amber ? '#e99a1e' : '#f05a4a'; g.fillRect(14, 8, 100, 64); g.fillStyle = '#ecebe6'; g.fillRect(14, 196, 100, 52);
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1; for (let y = 12; y < 248; y += 6) { g.beginPath(); g.moveTo(14, y); g.lineTo(114, y); g.stroke(); }
    g.restore(); g.strokeStyle = '#0b0c0d'; g.lineWidth = 5; g.stroke(); g.restore(); }
  // calandre a lames
  { g.save(); g.translate(512, 384); rr(6, 10, 500, 108, 20); g.fillStyle = '#08090a'; g.fill(); g.save(); g.clip();
    for (let y = 22; y < 112; y += 15) { const lg = g.createLinearGradient(0, y, 0, y + 8); lg.addColorStop(0, '#4a4e52'); lg.addColorStop(1, '#17191b'); g.fillStyle = lg; g.fillRect(12, y, 488, 8); }
    g.fillStyle = '#0c0d0e'; for (let x = 60; x < 500; x += 74) g.fillRect(x, 10, 5, 108);
    g.restore(); g.strokeStyle = '#9ea4a8'; g.lineWidth = 4; g.stroke(); g.restore(); }
  // jantes : alliage 5 branches, tole, alliage multibranche
  const wheel = (ox, kind) => { g.save(); g.translate(ox + 128, 704 + 128);
    g.fillStyle = '#0d0d0e'; g.beginPath(); g.arc(0, 0, 124, 0, 7); g.fill();
    const rg = g.createRadialGradient(-30, -40, 10, 0, 0, 120); rg.addColorStop(0, kind === 1 ? '#8a8e92' : '#e2e5e8'); rg.addColorStop(1, kind === 1 ? '#3c4043' : '#8c9196');
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.arc(0, 0, 100, 0, 7, true); g.fill('evenodd');
    if (kind === 1) { g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill(); g.fillStyle = '#0c0c0d'; for (let k = 0; k < 10; k++) { const a = k / 10 * 6.2832; g.beginPath(); g.ellipse(Math.cos(a) * 70, Math.sin(a) * 70, 15, 9, a + 1.5708, 0, 7); g.fill(); } g.fillStyle = '#2a2d30'; g.beginPath(); g.arc(0, 0, 36, 0, 7); g.fill(); }
    else { const n = kind === 0 ? 5 : 10, w = kind === 0 ? 0.26 : 0.11; g.fillStyle = '#1a1b1d'; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill(); g.fillStyle = rg;
      for (let k = 0; k < n; k++) { const a = k / n * 6.2832 - 1.5708; g.beginPath(); g.moveTo(Math.cos(a - 0.5) * 24, Math.sin(a - 0.5) * 24); g.lineTo(Math.cos(a - w) * 104, Math.sin(a - w) * 104); g.lineTo(Math.cos(a + w) * 104, Math.sin(a + w) * 104); g.lineTo(Math.cos(a + 0.5) * 24, Math.sin(a + 0.5) * 24); g.closePath(); g.fill(); }
      g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill(); }
    g.fillStyle = '#17181a'; for (let k = 0; k < 5; k++) { const a = k / 5 * 6.2832; g.beginPath(); g.arc(Math.cos(a) * 17, Math.sin(a) * 17, 3.4, 0, 7); g.fill(); }
    g.fillStyle = '#55595d'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill();
    g.fillStyle = 'rgba(70,55,40,0.22)'; g.beginPath(); g.arc(0, 0, 118, 0.3, 2.9); g.arc(0, 0, 40, 2.9, 0.3, true); g.fill();   // poussiere de frein en bas
    g.restore(); };
  wheel(0, 0); wheel(256, 1); wheel(512, 2);
  return tex(c);
}

// ---- plaque gravee (bronze ou marbre) : renvoie un Mesh plan centre, face +z ----
export function plaqueMesh(w, h, lines, { style = 'bronze', seed = 1 } = {}) {
  const PW = 512, PH = Math.max(64, Math.round(PW * h / w)), c = document.createElement('canvas'); c.width = PW; c.height = PH;
  const g = c.getContext('2d'), R = rng(seed), bronze = style === 'bronze';
  const bg = g.createLinearGradient(0, 0, PW, PH);
  if (bronze) { bg.addColorStop(0, '#4f3f2a'); bg.addColorStop(0.5, '#3c3122'); bg.addColorStop(1, '#46392a'); } else { bg.addColorStop(0, '#d9d6cc'); bg.addColorStop(1, '#c2beb2'); }
  g.fillStyle = bg; g.fillRect(0, 0, PW, PH);
  for (let k = 0; k < 500; k++) { g.fillStyle = bronze ? `rgba(${70 + R() * 50},${110 + R() * 50},${90 + R() * 40},${R() * 0.1})` : `rgba(${90 + R() * 40},${90 + R() * 40},${84 + R() * 40},${R() * 0.09})`; g.beginPath(); g.arc(R() * PW, R() * PH, 2 + R() * 14, 0, 7); g.fill(); }
  if (!bronze) { g.strokeStyle = 'rgba(120,118,110,0.35)'; g.lineWidth = 1.2; for (let k = 0; k < 7; k++) { g.beginPath(); let x = R() * PW, y = 0; g.moveTo(x, y); while (y < PH) { x += (R() - 0.5) * 60; y += 20 + R() * 40; g.lineTo(x, y); } g.stroke(); } }
  // coulures sous le bord superieur
  for (let k = 0; k < 14; k++) { const x = R() * PW, l = 20 + R() * PH * 0.7, gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, bronze ? 'rgba(120,170,140,0.28)' : 'rgba(60,62,52,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, 0, 2 + R() * 5, l); }
  g.strokeStyle = bronze ? '#8d744a' : '#8c8a80'; g.lineWidth = 6; g.strokeRect(10, 10, PW - 20, PH - 20);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const total = lines.reduce((s, l) => s + (l.size || 40) * 1.35, 0); let y = (PH - total) / 2;
  for (const l of lines) {
    const s = l.size || 40; y += s * 0.675;
    g.font = `${l.italic ? 'italic ' : ''}${l.bold === false ? '400' : '700'} ${s}px Georgia, "Times New Roman", serif`;
    if (bronze) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(l.t, PW / 2 + 2, y + 2, PW - 60); g.fillStyle = '#c9a868'; g.fillText(l.t, PW / 2, y, PW - 60); g.fillStyle = 'rgba(255,240,200,0.25)'; g.fillText(l.t, PW / 2 - 1, y - 1, PW - 60); }
    else { g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillText(l.t, PW / 2 + 1, y + 1.5, PW - 60); g.fillStyle = l.gold ? '#8a6d2a' : '#3b3a36'; g.fillText(l.t, PW / 2, y, PW - 60); }
    y += s * 0.675;
  }
  for (const [x, yy] of [[24, 24], [PW - 24, 24], [24, PH - 24], [PW - 24, PH - 24]]) { g.fillStyle = bronze ? '#9a8050' : '#77756c'; g.beginPath(); g.arc(x, yy, 6, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(x + 1, yy + 1.5, 3, 0, 7); g.fill(); }
  const mat = new THREE.MeshStandardMaterial({ map: tex(c), roughness: bronze ? 0.5 : 0.7, metalness: bronze ? 0.55 : 0 });
  mat.envMapIntensity = 0.7;
  const geo = new THREE.BoxGeometry(w, h, 0.018), mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'props:plaque';
  return mesh;
}
// pose une plaque : centre (x,y,z), normale horizontale (nx,nz)
export function placePlaque(scene, mesh, x, y, z, nx, nz, tilt = 0) {
  mesh.position.set(x, y, z); mesh.rotation.order = 'YXZ'; mesh.rotation.y = Math.atan2(nx, nz); mesh.rotation.x = tilt; mesh.updateMatrix(); mesh.matrixAutoUpdate = false; scene.add(mesh);
  return mesh;
}

// ---- jets d'eau : gouttelettes animees le long d'arcs paraboliques (un seul appel de dessin) ----
// jets : [{ a (azimut), r0, dr, y0, vy, g }] dans le repere local du groupe
export function waterJets(jets, { per = 46, speed = 0.85 } = {}) {
  const n = jets.length * per, P = new Float32Array(n * 3), A = new Float32Array(n * 4), B = new Float32Array(n * 4), R = rng(4711);
  jets.forEach((j, ji) => { for (let k = 0; k < per; k++) { const i = ji * per + k; A.set([j.a, (k + R()) / per, R(), R()], i * 4); B.set([j.r0, j.dr, j.vy, j.g], i * 4); P.set([0, j.y0, 0], i * 3); } });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aA', new THREE.BufferAttribute(A, 4)); geo.setAttribute('aB', new THREE.BufferAttribute(B, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), 2.5);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uH: { value: 800 }, uSpeed: { value: speed } },
    vertexShader: `attribute vec4 aA; attribute vec4 aB; uniform float uT; uniform float uH; uniform float uSpeed; varying float vA;
      void main() {
        float t = fract(uT * uSpeed + aA.y);
        float a = aA.x + (aA.z - 0.5) * 0.045 * t;
        float r = aB.x + aB.y * t * (1.0 + (aA.w - 0.5) * 0.1);
        float y = position.y + aB.z * t - aB.w * t * t + (aA.z - 0.5) * 0.025 * t;
        vec4 mv = modelViewMatrix * vec4(cos(a) * r, y, sin(a) * r, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.5, uH * projectionMatrix[1][1] * (0.016 + 0.03 * t + 0.012 * aA.w) / max(0.1, -mv.z));
        vA = (0.6 - 0.32 * t) * smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.93, 1.0, t));
      }`,
    fragmentShader: `varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(0.86, 0.92, 0.95, vA * (1.0 - d * d)); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.name = 'props:jets'; pts.userData.treatAsOpaque = true;
  pts.onBeforeRender = (renderer) => { mat.uniforms.uT.value = performance.now() / 1000; mat.uniforms.uH.value = renderer.domElement.height * 0.5; };
  return pts;
}

// ---- carte de normales de rides, repetable ----
export function rippleNormal(S = 128) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), R = rng(31337);
  const W = []; for (let k = 0; k < 7; k++) W.push([((R() * 5) | 0) + 1, ((R() * 5) | 0) + 1, R() * 6.28, 0.5 + R() * 0.5, R() < 0.5 ? 1 : -1]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let dx = 0, dy = 0;
    for (const [kx, ky, ph, am, sg] of W) { const a = 6.2832 * (kx * x + sg * ky * y) / S + ph, cs = Math.cos(a) * am; dx += cs * kx; dy += cs * sg * ky; }
    const nx = -dx * 0.06, ny = -dy * 0.06, l = Math.hypot(nx, ny, 1), i = (y * S + x) * 4;
    im.data[i] = (nx / l * 0.5 + 0.5) * 255; im.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
