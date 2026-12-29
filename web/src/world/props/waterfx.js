// Eau vive des fontaines : filets d'eau en rubans (face a la camera, etires le long de la trajectoire, qui se
// brisent en gouttes), voile ruisselant sur un socle, rides concentriques a l'impact. Tout est procedural.
import * as THREE from 'three';

const NOISE = `float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
const clock = { value: 0 };
const tick = () => { clock.value = performance.now() / 1000; };

// jets : [{ a (azimut), r0, dr, y0, vy, g, w }] dans le repere local ; trajectoire r = r0 + dr t, y = y0 + vy t - g t^2, t dans [0,1]
export function waterRibbons(jets, { seg = 18, width = 0.011 } = {}) {
  const n = jets.length * (seg + 1) * 2, A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 3), P = new Float32Array(n * 3), idx = [];
  jets.forEach((j, ji) => {
    for (let s = 0; s <= seg; s++) for (let k = 0; k < 2; k++) {
      const i = (ji * (seg + 1) + s) * 2 + k;
      A.set([j.a, j.r0, j.dr, j.y0], i * 4); B.set([j.vy, j.g, s / seg, k ? 1 : -1], i * 4); C.set([ji * 7.31 + 1.7, (j.w || 1) * width, 0], i * 3);
      if (s < seg && k === 0) idx.push(i, i + 1, i + 3, i, i + 3, i + 2);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aA', new THREE.BufferAttribute(A, 4)); geo.setAttribute('aB', new THREE.BufferAttribute(B, 4)); geo.setAttribute('aC', new THREE.BufferAttribute(C, 3)); geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), 3);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: clock },
    vertexShader: `attribute vec4 aA; attribute vec4 aB; attribute vec3 aC; uniform float uT; varying vec3 vU;
      void main() {
        float t = aB.z, wob = sin(uT * 7.0 + aC.x * 3.0 + t * 9.0) * 0.012 * t;
        float r = aA.y + aA.z * t, y = aA.w + aB.x * t - aB.y * t * t, a = aA.x + wob;
        vec3 p = vec3(cos(a) * r, y, sin(a) * r), tg = vec3(cos(a) * aA.z, aB.x - 2.0 * aB.y * t, sin(a) * aA.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vec3 tv = normalize(mat3(modelViewMatrix) * tg);
        vec3 sd = normalize(cross(tv, normalize(mv.xyz)));
        mv.xyz += sd * aB.w * aC.y * (0.55 + 1.5 * t);
        gl_Position = projectionMatrix * mv; vU = vec3(aB.w, t, aC.x);
      }`,
    fragmentShader: `${NOISE} uniform float uT; varying vec3 vU;
      void main() {
        float t = vU.y, flow = t * 7.0 - uT * 2.6 + vU.z;
        float core = 1.0 - vU.x * vU.x;
        float strand = 0.55 + 0.45 * vn(vec2(vU.x * 2.2 + vU.z, flow * 2.0));
        float brk = smoothstep(0.35, 0.95, t), drops = smoothstep(0.42, 0.62, vn(vec2(vU.x * 1.4 + vU.z * 3.0, flow * 3.2)));
        float a = core * strand * mix(1.0, drops, brk) * smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.96, 1.0, t));
        float spark = smoothstep(0.75, 1.0, vn(vec2(vU.z * 5.0, flow * 5.0))) * core;
        gl_FragColor = vec4(vec3(0.74, 0.8, 0.82) + spark * 0.3, a * 0.62);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'props:jets'; mesh.userData.treatAsOpaque = true; mesh.renderOrder = 4; mesh.onBeforeRender = tick;
  return mesh;
}

// voile d'eau ruisselant sur une surface de revolution : profil [[r, y], ...] (repere local), n secteurs
export function waterFilm(profile, { n = 40, strength = 0.5, speed = 0.55 } = {}) {
  const pos = [], uv = [], idx = []; let v = 0;
  for (let j = 0; j < profile.length; j++) {
    if (j) v += Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]);
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a) * profile[j][0], profile[j][1], Math.sin(a) * profile[j][0]); uv.push(i / n, v); }
  }
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < n; i++) { const A = j * (n + 1) + i, B = A + n + 1; idx.push(A, A + 1, B + 1, A, B + 1, B); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uT: clock, uK: { value: strength }, uS: { value: speed } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${NOISE} uniform float uT; uniform float uK; uniform float uS; varying vec2 vUv;
      void main() {
        float u = vUv.x * 70.0, f = vUv.y * 6.0 - uT * uS * 6.0;
        float lanes = smoothstep(0.45, 0.95, vn(vec2(u * 0.5, 3.0)) * 0.55 + vn(vec2(u * 0.17, uT * 0.07)) * 0.65);
        float run = 0.3 + 0.7 * vn(vec2(u * 1.3, f * 1.5)) * vn(vec2(u * 3.1 + 7.0, f * 0.8));
        float glint = smoothstep(0.7, 0.95, vn(vec2(u * 2.3, f * 2.4)));
        gl_FragColor = vec4(vec3(0.6, 0.67, 0.68) + glint * 0.3, (0.08 + lanes * run * 0.6 + glint * lanes * 0.45) * uK);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'props:voile'; mesh.userData.treatAsOpaque = true; mesh.renderOrder = 3; mesh.onBeforeRender = tick;
  return mesh;
}

// rides a la surface : disque plat (rayon R) ; sources = [[x, z, force]] (points d'impact), plus un clapotis general
export function waterRipples(R, sources, { ri = 0 } = {}) {
  const geo = new THREE.RingGeometry(Math.max(ri, 0.001), R, 48, 1); geo.rotateX(-Math.PI / 2);
  const src = sources.slice(0, 12), ns = src.length;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    uniforms: { uT: clock, uSrc: { value: src.map((s) => new THREE.Vector3(s[0], s[1], s[2] ?? 1)) } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${NOISE} uniform float uT; uniform vec3 uSrc[${Math.max(1, ns)}]; varying vec2 vP;
      void main() {
        float a = 0.0, foam = 0.0;
        for (int i = 0; i < ${ns}; i++) {
          vec2 q = vP - uSrc[i].xy; float d = length(q) * (1.0 + 0.12 * vn(q * 14.0 + float(i))), w = sin(d * 46.0 - uT * 8.0 + float(i) * 1.7);
          a += smoothstep(0.6, 1.0, w) * exp(-d * 9.0) * smoothstep(0.0, 0.05, d) * uSrc[i].z;
          foam += smoothstep(0.085, 0.0, d) * (0.35 + 0.65 * vn(vP * 110.0 + uT * 7.0)) * uSrc[i].z;
        }
        float c = clamp(a * 0.2 + foam * 0.55, 0.0, 0.6);
        gl_FragColor = vec4(vec3(0.7, 0.78, 0.76), c);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'props:rides'; mesh.userData.treatAsOpaque = true; mesh.renderOrder = 3; mesh.onBeforeRender = tick;
  return mesh;
}
