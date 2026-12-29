import * as THREE from 'three';

export const hex = (h) => new THREE.Color(h);
const WHITE = new THREE.Color(1, 1, 1);

// generateur pseudo-aleatoire deterministe
export function rng(seed) {
  let a = (seed >>> 0) ^ 0x9e3779b9;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Accumulateur de geometrie (positions, normales, uv, couleurs)
export class Mesher {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  _v(p, n, u, v, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(c.r, c.g, c.b); }
  // quad a,b,c,d (contour) ; hint = direction vers laquelle la face doit regarder ; uv automatiques (metres / scale)
  quad(a, b, c, d, col, hint, scale = 1) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l1 = Math.hypot(...e1) || 1;
    const t = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [t[1] * e2[2] - t[2] * e2[1], t[2] * e2[0] - t[0] * e2[2], t[0] * e2[1] - t[1] * e2[0]];
    const ln = Math.hypot(...n) || 1; n = [n[0] / ln, n[1] / ln, n[2] / ln];
    const bt = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
    const uv = (p) => { const r = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]; return [(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]) / scale, (r[0] * bt[0] + r[1] * bt[1] + r[2] * bt[2]) / scale]; };
    // decale les uv selon la position monde pour eviter que tout s'aligne
    const off = (a[0] * 0.37 + a[2] * 0.61) % 1;
    const ua = uv(a), ub = uv(b), uc = uv(c), ud = uv(d);
    for (const q of [ua, ub, uc, ud]) q[0] += off;
    this.quadUV(a, b, c, d, ua, ub, uc, ud, col, hint, n);
  }
  quadUV(a, b, c, d, ua, ub, uc, ud, col, hint, n) {
    if (!n) {
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
    }
    col = col || WHITE;
    const flip = hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0;
    if (flip) n = [-n[0], -n[1], -n[2]];
    const k = this.p.length / 3;
    this._v(a, n, ua[0], ua[1], col); this._v(b, n, ub[0], ub[1], col); this._v(c, n, uc[0], uc[1], col); this._v(d, n, ud[0], ud[1], col);
    if (flip) this.i.push(k, k + 2, k + 1, k, k + 3, k + 2); else this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(a, b, c, col, hint, scale = 1) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l1 = Math.hypot(...e1) || 1, t = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [t[1] * e2[2] - t[2] * e2[1], t[2] * e2[0] - t[0] * e2[2], t[0] * e2[1] - t[1] * e2[0]];
    const ln = Math.hypot(...n) || 1; n = [n[0] / ln, n[1] / ln, n[2] / ln];
    const bt = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
    const uv = (p) => { const r = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]; return [(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]) / scale, (r[0] * bt[0] + r[1] * bt[1] + r[2] * bt[2]) / scale]; };
    col = col || WHITE;
    const flip = hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0;
    if (flip) n = [-n[0], -n[1], -n[2]];
    const k = this.p.length / 3;
    for (const p of [a, b, c]) { const q = uv(p); this._v(p, n, q[0], q[1], col); }
    if (flip) this.i.push(k, k + 2, k + 1); else this.i.push(k, k + 1, k + 2);
  }
  // boite orientee : t = direction horizontale [tx,tz] ; demi-tailles hs (le long de t), hy, hf (perpendiculaire)
  box(cx, cy, cz, t, hs, hy, hf, col, scale = 1) {
    if (this.bevel && Math.min(hs, hy, hf) >= 0.035 && Math.max(hs, hy, hf) > 0.25)
      return this.bevelBox(cx, cy, cz, t, hs, hy, hf, col, scale, Math.min(this.bevel, hs * 0.18, hy * 0.18, hf * 0.18));
    const tx = t[0], tz = t[1], nx = tz, nz = -tx;
    const P = (s, y, f) => [cx + tx * s + nx * f, cy + y, cz + tz * s + nz * f];
    const f = (a, b, c, d, h) => this.quad(a, b, c, d, col, h, scale);
    f(P(-hs, -hy, hf), P(hs, -hy, hf), P(hs, hy, hf), P(-hs, hy, hf), [nx, 0, nz]);
    f(P(hs, -hy, -hf), P(-hs, -hy, -hf), P(-hs, hy, -hf), P(hs, hy, -hf), [-nx, 0, -nz]);
    f(P(hs, -hy, hf), P(hs, -hy, -hf), P(hs, hy, -hf), P(hs, hy, hf), [tx, 0, tz]);
    f(P(-hs, -hy, -hf), P(-hs, -hy, hf), P(-hs, hy, hf), P(-hs, hy, -hf), [-tx, 0, -tz]);
    f(P(-hs, hy, hf), P(hs, hy, hf), P(hs, hy, -hf), P(-hs, hy, -hf), [0, 1, 0]);
  }
  bevelBox(cx, cy, cz, t, hs, hy, hf, col, scale = 1, bevel = 0.012) {
    const h = [hs, hy, hf], inner = h.map(v => v - bevel);
    const P = p => [cx + t[0] * p[0] + t[1] * p[2], cy + p[1], cz + t[1] * p[0] - t[0] * p[2]];
    const N = p => [t[0] * p[0] + t[1] * p[2], p[1], t[1] * p[0] - t[0] * p[2]];
    const face = (ps, normal, edge = false) => {
      const c = col || WHITE, tone = edge ? c.clone().multiplyScalar(1.035) : c;
      const q = ps.map(P);
      // One local projection per face, preserving metres rather than stretching each bevel.
      if (q.length === 4) this.quad(...q, tone, N(normal), scale);
      else this.tri(...q, tone, N(normal), scale);
    };
    for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3, normal = [0, 0, 0]; normal[axis] = sign;
      face([[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => { const p = [0,0,0]; p[axis] = h[axis] * sign; p[a] = inner[a] * u; p[b] = inner[b] * v; return p; }), normal);
    }
    for (let axis = 0; axis < 3; axis++) for (const sa of [-1,1]) for (const sb of [-1,1]) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3, normal = [0,0,0]; normal[a] = sa; normal[b] = sb;
      face([[-1,0],[1,0],[1,1],[-1,1]].map(([end, side]) => { const p = [0,0,0]; p[axis] = inner[axis] * end; p[a] = (side ? inner[a] : h[a]) * sa; p[b] = (side ? h[b] : inner[b]) * sb; return p; }), normal, true);
    }
    for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) {
      const signs = [x,y,z]; face([0,1,2].map(axis => inner.map((v,i) => signs[i] * (i === axis ? h[i] : v))), signs, true);
    }
  }
  geometry() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    if (globalThis.__LOWQ && !/[?&]nocomp/.test(location.search)) {      // telephone : normales et couleurs sur un octet (quatre fois moins de memoire)
      const n = new Int8Array(this.n.length), c = new Uint8Array(this.c.length);
      for (let k = 0; k < n.length; k++) n[k] = Math.round(Math.max(-1, Math.min(1, this.n[k])) * 127);
      for (let k = 0; k < c.length; k++) c[k] = Math.round(Math.max(0, Math.min(1, this.c[k])) * 255);
      g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
      g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
    } else {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere(); g.computeBoundingBox();
    // les listes de travail ne servent plus : on les rend tout de suite (elles pesent le double de la geometrie finale)
    this.p = []; this.n = []; this.u = []; this.c = []; this.i = [];
    return g;
  }
}
