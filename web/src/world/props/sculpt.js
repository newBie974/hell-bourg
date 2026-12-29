// Sculpture par champ de distance : les volumes (ellipsoides, membres, tores) sont fondus les uns dans les autres
// (union lisse), des creux peuvent etre tailles (yeux, plis), puis la surface est extraite en un seul maillage
// continu ("surface nets"). Rendu : pierre en projection triplanaire (aucun UV a etirer) ou bronze patine.
import * as THREE from 'three';
import { pbr, neutralize } from '../../assets.js';

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// build(api) decrit la figure ; renvoie une BufferGeometry indexee (position, normal, color = occlusion des creux)
export function sdfGeometry(build, { cell = 0.016, grain = 0.004, k = 0.03 } = {}) {
  const prims = [];
  const V = (a, b, c) => new THREE.Vector3(a, b, c);
  const api = {
    V,
    // ellipsoide
    blob(c, sx, sy, sz, o = {}) { prims.push({ t: 0, c, r: [sx, sy, sz], k: o.k ?? k, cut: !!o.cut, ext: Math.max(sx, sy, sz) }); },
    // membre : capsule de rayon r (en a) a r2 (en b)
    limb(a, b, r, r2 = r, o = {}) { prims.push({ t: 1, a, b, r, r2, k: o.k ?? k, cut: !!o.cut }); },
    // tore d'axe n
    torus(c, n, R, r, o = {}) { prims.push({ t: 2, c, n: n.clone().normalize(), R, r, k: o.k ?? k, cut: !!o.cut }); },
    // cylindre vertical a bords arrondis (socles, terrasses)
    drum(c, R, h, o = {}) { prims.push({ t: 3, c, R, h, k: o.k ?? k, cut: !!o.cut }); },
  };
  build(api);
  // boites englobantes
  const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9);
  for (const p of prims) {
    let a, b;
    if (p.t === 0) { a = V(p.c.x - p.r[0], p.c.y - p.r[1], p.c.z - p.r[2]); b = V(p.c.x + p.r[0], p.c.y + p.r[1], p.c.z + p.r[2]); }
    else if (p.t === 1) { const m = Math.max(p.r, p.r2); a = V(Math.min(p.a.x, p.b.x) - m, Math.min(p.a.y, p.b.y) - m, Math.min(p.a.z, p.b.z) - m); b = V(Math.max(p.a.x, p.b.x) + m, Math.max(p.a.y, p.b.y) + m, Math.max(p.a.z, p.b.z) + m); }
    else if (p.t === 2) { const m = p.R + p.r; a = V(p.c.x - m, p.c.y - m, p.c.z - m); b = V(p.c.x + m, p.c.y + m, p.c.z + m); }
    else { a = V(p.c.x - p.R, p.c.y, p.c.z - p.R); b = V(p.c.x + p.R, p.c.y + p.h, p.c.z + p.R); }
    p.lo = a; p.hi = b; if (!p.cut) { lo.min(a); hi.max(b); }
  }
  const pad = cell * 3 + grain * 2; lo.addScalar(-pad); hi.addScalar(pad);
  const nx = Math.ceil((hi.x - lo.x) / cell) + 1, ny = Math.ceil((hi.y - lo.y) / cell) + 1, nz = Math.ceil((hi.z - lo.z) / cell) + 1;
  const F = new Float32Array(nx * ny * nz).fill(1), id = (i, j, l) => i + nx * (j + ny * l);
  const dist = (p, x, y, z) => {
    if (p.t === 0) { const ax = (x - p.c.x) / p.r[0], ay = (y - p.c.y) / p.r[1], az = (z - p.c.z) / p.r[2], k0 = Math.hypot(ax, ay, az), k1 = Math.hypot(ax / p.r[0], ay / p.r[1], az / p.r[2]); return k1 < 1e-9 ? -Math.min(p.r[0], p.r[1], p.r[2]) : k0 * (k0 - 1) / k1; }
    if (p.t === 1) { const bx = p.b.x - p.a.x, by = p.b.y - p.a.y, bz = p.b.z - p.a.z, px = x - p.a.x, py = y - p.a.y, pz = z - p.a.z; let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (p.r + (p.r2 - p.r) * t); }
    if (p.t === 2) { const px = x - p.c.x, py = y - p.c.y, pz = z - p.c.z, h = px * p.n.x + py * p.n.y + pz * p.n.z, q = Math.hypot(px - p.n.x * h, py - p.n.y * h, pz - p.n.z * h); return Math.hypot(q - p.R, h) - p.r; }
    const q = Math.hypot(x - p.c.x, z - p.c.z) - p.R, e = Math.abs(y - p.c.y - p.h / 2) - p.h / 2, rr = 0.012; return Math.min(Math.max(q + rr, e + rr), 0) + Math.hypot(Math.max(q + rr, 0), Math.max(e + rr, 0)) - rr;
  };
  for (const pass of [false, true]) for (const p of prims) {
    if (p.cut !== pass) continue;
    const m = p.k + cell * 2;
    const i0 = Math.max(0, Math.floor((p.lo.x - m - lo.x) / cell)), i1 = Math.min(nx - 1, Math.ceil((p.hi.x + m - lo.x) / cell));
    const j0 = Math.max(0, Math.floor((p.lo.y - m - lo.y) / cell)), j1 = Math.min(ny - 1, Math.ceil((p.hi.y + m - lo.y) / cell));
    const l0 = Math.max(0, Math.floor((p.lo.z - m - lo.z) / cell)), l1 = Math.min(nz - 1, Math.ceil((p.hi.z + m - lo.z) / cell));
    for (let l = l0; l <= l1; l++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = dist(p, lo.x + i * cell, lo.y + j * cell, lo.z + l * cell), q = id(i, j, l);
      F[q] = pass ? -smin(-F[q], d, p.k) : smin(F[q], d, p.k);
    }
  }
  // grain de taille : bosses lentes + piquetage fin
  if (grain > 0) for (let l = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = id(i, j, l); if (Math.abs(F[q]) > 0.05) continue;
    const x = lo.x + i * cell, y = lo.y + j * cell, z = lo.z + l * cell;
    F[q] += grain * (Math.sin(x * 23.1 + y * 11.3) * Math.sin(z * 19.7 - y * 7.9) + 0.6 * Math.sin(x * 57 - z * 31 + 1.3) * Math.sin(y * 49 + z * 43) + 0.35 * Math.sin(x * 131 + y * 97) * Math.sin(z * 113 - x * 71 + y * 59));
  }
  // surface nets
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const f = new Float32Array(8);
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; for (let c = 0; c < 8; c++) { f[c] = F[id(i + C[c][0], j + C[c][1], l + C[c][2])]; if (f[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) { if ((f[a] < 0) === (f[b] < 0)) continue; const t = f[a] / (f[a] - f[b]); sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; n++; }
    vid[id(i, j, l)] = pos.length / 3; pos.push(lo.x + (i + sx / n) * cell, lo.y + (j + sy / n) * cell, lo.z + (l + sz / n) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = F[id(i, j, l)] < 0;
    if (s0 !== (F[id(i + 1, j, l)] < 0)) quad(vid[id(i, j - 1, l - 1)], vid[id(i, j, l - 1)], vid[id(i, j, l)], vid[id(i, j - 1, l)], !s0);
    if (s0 !== (F[id(i, j + 1, l)] < 0)) quad(vid[id(i - 1, j, l - 1)], vid[id(i - 1, j, l)], vid[id(i, j, l)], vid[id(i, j, l - 1)], !s0);
    if (s0 !== (F[id(i, j, l + 1)] < 0)) quad(vid[id(i - 1, j - 1, l)], vid[id(i, j - 1, l)], vid[id(i, j, l)], vid[id(i - 1, j, l)], !s0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(idx); geo.computeVertexNormals();
  // occlusion des creux : on sonde le champ un peu au-dessus de la surface, le long de la normale
  const N = geo.attributes.normal, col = new Float32Array(pos.length);
  const sample = (x, y, z) => {
    const gx = Math.min(nx - 1.001, Math.max(0, (x - lo.x) / cell)), gy = Math.min(ny - 1.001, Math.max(0, (y - lo.y) / cell)), gz = Math.min(nz - 1.001, Math.max(0, (z - lo.z) / cell));
    const i = gx | 0, j = gy | 0, l = gz | 0, u = gx - i, v = gy - j, w = gz - l, L = (a, b, t) => a + (b - a) * t;
    return L(L(L(F[id(i, j, l)], F[id(i + 1, j, l)], u), L(F[id(i, j + 1, l)], F[id(i + 1, j + 1, l)], u), v), L(L(F[id(i, j, l + 1)], F[id(i + 1, j, l + 1)], u), L(F[id(i, j + 1, l + 1)], F[id(i + 1, j + 1, l + 1)], u), v), w);
  };
  for (let i = 0; i < pos.length / 3; i++) {
    let ao = 0; for (const d of [0.03, 0.07]) ao += Math.min(1, Math.max(0, sample(pos[i * 3] + N.getX(i) * d, pos[i * 3 + 1] + N.getY(i) * d, pos[i * 3 + 2] + N.getZ(i) * d) / d)) * 0.5;
    const v = 0.38 + 0.62 * ao; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  return geo;
}

// materiau de pierre sculptee : texture en projection triplanaire (repere de l'objet), relief tire de la texture,
// partie basse mouillee (plus sombre, luisante) sous la cote wet[0], seche au-dessus de wet[1]
// level = reflectance moyenne voulue (la texture est ramenee a cette valeur), tint = teinte appliquee ensuite
export function triplanarMaterial({ texture = 'basalt_dark', tint = 0xffffff, level = 0.2, scale = 1.6, roughness = 0.9, metalness = 0, wet = null, bump = 0.012, env = 0.7, gain = 1 } = {}) {
  const t = pbr(texture).map, mat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness, metalness, vertexColors: true });
  neutralize(mat, texture, level).then(() => mat.color.multiply(new THREE.Color(tint))).catch(() => {});
  mat.envMapIntensity = env;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTri = { value: t }; sh.uniforms.uTS = { value: scale }; sh.uniforms.uWet = { value: new THREE.Vector2(wet ? wet[0] : -1e3, wet ? wet[1] : -999) }; sh.uniforms.uBump = { value: bump }; sh.uniforms.uGain = { value: gain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; uniform sampler2D uTri; uniform float uTS; uniform vec2 uWet; uniform float uBump; uniform float uGain;')
      .replace('#include <map_fragment>', `vec3 triW = pow(abs(normalize(vON)), vec3(4.0)); triW /= (triW.x + triW.y + triW.z);
        vec3 triC = texture2D(uTri, vOP.zy * uTS).rgb * triW.x + texture2D(uTri, vOP.xz * uTS).rgb * triW.y + texture2D(uTri, vOP.xy * uTS).rgb * triW.z;
        vec3 triD = texture2D(uTri, vOP.zy * uTS * 4.3 + 0.37).rgb * triW.x + texture2D(uTri, vOP.xz * uTS * 4.3 + 0.37).rgb * triW.y + texture2D(uTri, vOP.xy * uTS * 4.3 + 0.37).rgb * triW.z;
        float triH = dot(triC, vec3(0.6)) + dot(triD, vec3(0.4));
        float triWet = (1.0 - smoothstep(uWet.x, uWet.y, vOP.y + 0.05 * sin(vOP.x * 17.0 + vOP.z * 13.0))) ;
        diffuseColor.rgb *= mix(triC, triD, 0.35) * uGain * mix(1.0, 0.58, triWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness + (0.35 - triH) * 0.5, 0.16, triWet * 0.85), 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), r1 = cross(sY, normal), r2 = cross(normal, sX); float det = dot(sX, r1);
          vec3 grad = sign(det) * (dFdx(triH) * r1 + dFdy(triH) * r2) * uBump * (1.0 - 0.6 * triWet);
          normal = normalize(abs(det) * normal - grad); }`);
  };
  return mat;
}

// pose la sculpture dans la scene
export function sculptMesh(kit, geo, mat, x, y, z, rot, scale = 1, name = 'statue') {
  const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.rotation.y = rot; mesh.scale.setScalar(scale);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'props:' + name; mesh.updateMatrix(); mesh.matrixAutoUpdate = false; kit.ctx.scene.add(mesh);
  return mesh;
}
