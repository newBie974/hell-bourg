// Renault Super 5 trois portes, sans badge. Coordonnees locales : avant = -X, haut = Y.
// Coque ~3,59 x 1,585 x 1,39 m ; chaque materiau est rassemble dans son propre BufferGeometry.
import * as THREE from 'three';

const W2 = 0.7925, WR = 0.275, ARCH = 0.309;
// Drawing coordinates: distance behind the front bumper, height above the tyre contact.
// All shell, glass, trim and cabin fittings use this same section (local origin unchanged).
const SHAPE = {
  length: 3.59, origin: 1.795, axles: [0.61, 3.02],
  bonnet: [[0.07, 0.77], [0.97, 0.945]],
  windscreen: [[0.97, 0.945], [1.53, 1.38]],
  roof: [[1.53, 1.38], [1.58, 1.384], [2.98, 1.374], [3.03, 1.37]],
  hatch: [[3.26, 0.91], [3.03, 1.37]],
  nose: [[0.19, 0.14], [0.52, 0.02], [0.77, 0.07]],
  tail: [[0.19, 3.54], [0.60, 3.57], [0.91, 3.26], [1.37, 3.03]],
  belt: [[0.07, 0.77], [0.97, 0.945], [1.10, 0.92], [3.26, 0.91], [3.57, 0.60]],
  halfWidths: [[0.19, 0.752], [0.28, 0.775], [0.55, 0.7835], [0.77, 0.775], [0.91, 0.755], [1.39, 0.623]],
  door: [1.00, 2.30],
};
const interpolate = (knots, t) => {
  const i = Math.max(0, Math.min(knots.length - 2, knots.findIndex((p) => p[0] >= t) - 1));
  const k = t > knots.at(-1)[0] ? knots.length - 2 : i;
  const [a, b] = [knots[k], knots[k + 1]];
  return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
};
const profile = (x) => {
  const belt = interpolate(SHAPE.belt, x);
  const top = interpolate([...SHAPE.bonnet, SHAPE.windscreen[1], ...SHAPE.roof.slice(1),
    SHAPE.hatch[0], [3.57, 0.60]], x);
  const width = (y) => interpolate(SHAPE.halfWidths, y) - Math.max(0, 0.20 - x) * 0.16 - Math.max(0, x - 3.45) * 0.12;
  return { s: x - SHAPE.origin, belt, top, width,
    point: (y, sign = 1, offset = 0) => [x - SHAPE.origin, y, sign * (width(y) + offset)] };
};
const WHEELS = SHAPE.axles.map((x) => profile(x).s);
const NAVY = [0.012, 0.025, 0.065], GREY = [0.085, 0.09, 0.096];
const BLACK = [0.009, 0.011, 0.013], TYRE = [0.022, 0.023, 0.025];
const STEEL = [0.37, 0.39, 0.41], CLOTH = [0.028, 0.032, 0.038];
const V = (p) => new THREE.Vector3(...p);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function plateTexture(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  for (const [y, bg] of [[0, '#f1f1ec'], [128, '#e8c21a']]) {
    g.fillStyle = bg; g.fillRect(0, y, 512, 128); g.strokeStyle = '#161616'; g.lineWidth = 5; g.strokeRect(6, y + 6, 500, 116);
    g.fillStyle = '#141414'; g.font = '700 84px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, y + 68, 470);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildSuper5(kit, out, opt = {}) {
  // sol reel : le terrain, ou la chaussee posee quelques centimetres au-dessus
  const H = (px, pz) => { const h = kit.H(px, pz); let g = h; try { const c = kit.col.ground(px, pz, h + 0.4, 0.1); if (Number.isFinite(c) && c > h && c < h + 0.2) g = c; } catch { /* sol nu */ } return g; };
  const x = opt.x ?? -324.15, z = opt.z ?? -254.1;
  let dx = opt.dx ?? 0.6, dz = opt.dz ?? 0.8; { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }   // direction du capot
  const bufs = {};
  // Copy transformed primitives into material batches, then release the temporary geometry.
  const add = (material, color, geometry, position = [0, 0, 0], rotation = null, scale = null) => {
    if (scale) geometry.scale(...scale);
    if (rotation) geometry.applyQuaternion(rotation);
    geometry.translate(...position);
    const b = bufs[material] || (bufs[material] = { p: [], n: [], c: [], u: [], i: [] });
    const pos = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
    const offset = b.p.length / 3;
    for (let i = 0; i < pos.count; i++) {
      b.p.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      b.n.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      b.c.push(...color);
      b.u.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    const index = geometry.getIndex();
    for (let i = 0; i < (index ? index.count : pos.count); i++) b.i.push(offset + (index ? index.getX(i) : i));
    geometry.dispose();
  };
  // Normals are computed on shared vertices WITHIN a panel. Separate panels retain their creases.
  const geometry = (points, indices, hint = null, uv = null) => {
    const g = new THREE.BufferGeometry(), clean = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      const n = V(points[b]).sub(V(points[a])).cross(V(points[c]).sub(V(points[a])));
      if (n.lengthSq() < 1e-16) continue;
      if (hint && n.dot(V(hint)) < 0) clean.push(a, c, b); else clean.push(a, b, c);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2));
    g.setIndex(clean); g.computeVertexNormals();
    return g;
  };
  const grid = (mat, col, nu, nv, point, hint) => {
    const p = [], idx = [], uv = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      p.push(point(i / nu, j / nv)); uv.push([i / nu, j / nv]);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + nv + 1;
      idx.push(a, b, b + 1, a, b + 1, a + 1);
    }
    add(mat, col, geometry(p, idx, hint, uv));
  };
  const quad = (mat, col, p, hint, uv = null) => add(mat, col, geometry(p, [0, 1, 2, 0, 2, 3], hint, uv));
  const polygon = (mat, col, outline, holes, map, hint) => {
    const contours = [outline, ...holes].map((c) => c.map((p) => new THREE.Vector2(...p)));
    const faces = THREE.ShapeUtils.triangulateShape(contours[0], contours.slice(1));
    add(mat, col, geometry(contours.flat().map((p) => map([p.x, p.y])), faces.flat(), hint));
  };
  const ring = (mat, col, outer, inner, hint) => {
    const points = [...outer, ...inner], indices = [], n = outer.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; indices.push(i, j, j + n, i, j + n, i + n); }
    add(mat, col, geometry(points, indices, hint));
  };
  const box = (mat, col, p, size, rotation = null) => add(mat, col, new THREE.BoxGeometry(...size), p, rotation);
  const axisRotation = (axis, angle) => new THREE.Quaternion().setFromAxisAngle(V(axis), angle);
  // Analytic rounded-box normals keep bevels smooth without rounding away large flat faces.
  const roundedBox = (mat, col, p, size, radius, rotation = null) => {
    const half = size.map((v) => v / 2), r = Math.min(radius, ...half);
    const samples = half.map((h) => r >= 0.02 ? [-h, -h + r * 0.293, -h + r, h - r, h - r * 0.293, h] : [-h, -h + r, h - r, h]);
    const count = samples[0].length;
    const points = [], normals = [], indices = [];
    for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3, base = points.length;
      for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) {
        const q = [0, 0, 0]; q[axis] = half[axis] * sign; q[u] = samples[u][i]; q[v] = samples[v][j];
        const core = q.map((a, k) => THREE.MathUtils.clamp(a, -half[k] + r, half[k] - r));
        const n = V(q).sub(V(core)).normalize();
        points.push(V(core).addScaledVector(n, r).toArray()); normals.push(n.toArray());
      }
      for (let i = 0; i < count - 1; i++) for (let j = 0; j < count - 1; j++) {
        const a = base + i * count + j, b = a + count;
        if (sign > 0) indices.push(a, b, b + 1, a, b + 1, a + 1);
        else indices.push(a, b + 1, b, a, a + 1, b + 1);
      }
    }
    const g = geometry(points, indices);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals.flat(), 3));
    add(mat, col, g, p, rotation);
  };
  const rod = (mat, col, a, b, radius, sides = 4) => {
    const delta = V(b).sub(V(a));
    if (delta.lengthSq() < 1e-12) return;
    add(mat, col, new THREE.CylinderGeometry(radius, radius, delta.length(), sides), mix(a, b, 0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
  };
  const line = (mat, col, points, radius, closed = false) => {
    for (let i = 1; i < points.length; i++) rod(mat, col, points[i - 1], points[i], radius);
    if (closed) rod(mat, col, points[points.length - 1], points[0], radius);
  };
  const lathe = (mat, col, profile, center, sign = 1, segments = 48, rotation = null) => {
    add(mat, col, new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), segments), center,
      rotation || axisRotation([1, 0, 0], sign * Math.PI / 2));
  };
  const torus = (mat, col, radius, tube, center, rotation = null, segments = 48) =>
    add(mat, col, new THREE.TorusGeometry(radius, tube, tube < 0.003 ? 4 : 8, segments), center, rotation);

  const sideW = (s, y) => profile(s + SHAPE.origin).width(y);
  const sidePoint = (s, y, sign, offset = 0) => profile(s + SHAPE.origin).point(y, sign, offset);
  const bodyPoint = ([x, y], sign, offset = 0) => profile(x).point(y, sign, offset);
  const centerPoint = (x, y, z = 0) => [profile(x).s, y, z];
  const noseX = (y) => interpolate(SHAPE.nose, y);
  const tailX = (y) => interpolate(SHAPE.tail, y);
  const facePoint = (rear, y, z, offset = 0) => centerPoint((rear ? tailX(y) : noseX(y)) + (rear ? offset : -offset), y, z);

  // Clip the actual shell outline into cross-section bands. Wheel openings are part
  // of the contour, so the shoulder and the round arch lip share exactly the same edge.
  const shell = [[noseX(0.19), 0.19]];
  for (const wheel of SHAPE.axles) {
    shell.push([wheel - ARCH, 0.19]);
    for (let i = 0; i <= 48; i++) shell.push([wheel - ARCH * Math.cos(i * Math.PI / 48), WR + ARCH * Math.sin(i * Math.PI / 48)]);
    shell.push([wheel + ARCH, 0.19]);
  }
  shell.push([tailX(0.19), 0.19], [3.57, 0.60], ...SHAPE.belt.slice(0, -1).toReversed(), [noseX(0.52), 0.52]);
  const clip = (points, axis, value, above) => {
    const result = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const insideA = above ? a[axis] >= value : a[axis] <= value;
      const insideB = above ? b[axis] >= value : b[axis] <= value;
      if (insideA) result.push(a);
      if (insideA !== insideB) result.push(mix(a, b, (value - a[axis]) / (b[axis] - a[axis])));
    }
    return result;
  };
  const bands = [0.19, 0.28, 0.55, 0.77, 0.91, 0.945];
  for (const sign of [-1, 1]) for (let i = 1; i < bands.length; i++) for (const [left, right] of [[0, 0.20], [0.20, 3.45], [3.45, SHAPE.length]]) {
    const contour = clip(clip(clip(clip(shell, 1, bands[i - 1], true), 1, bands[i], false), 0, left, true), 0, right, false);
    if (contour.length >= 3) polygon('body', NAVY, contour, [], (p) => bodyPoint(p, sign), [0, 0, sign]);
  }
  box('interior', BLACK, centerPoint(1.84, 0.24), [1.73, 0.12, 1.19]);
  for (const sign of [-1, 1]) {
    // Painted sill, with only a thin grey rubbing strip above it.
    roundedBox('body', NAVY, bodyPoint([1.81, 0.215], sign, -0.02), [1.72, 0.045, 0.035], 0.008);
    grid('plastic', GREY, 24, 4, (u, v) => bodyPoint([0.94 + 1.75 * u, 0.535 + 0.030 * v], sign,
      0.002 + 0.007 * Math.sin(Math.PI * v)), [0, 0, sign]);
    const [doorStart, doorEnd] = SHAPE.door;
    line('rubber', BLACK, [[doorStart, profile(doorStart).belt], [doorStart + 0.015, 0.68], [doorStart + 0.035, 0.29],
      [doorStart + 0.10, 0.25], [doorEnd - 0.06, 0.25], [doorEnd, 0.30], [doorEnd, profile(doorEnd).belt]]
      .map((p) => bodyPoint(p, sign, 0.0015)), 0.0017);
    const handleX = doorEnd - 0.18, handleY = profile(handleX).belt - 0.085;
    roundedBox('rubber', BLACK, bodyPoint([handleX, handleY], sign, 0.005), [0.15, 0.038, 0.013], 0.008);
    roundedBox('plastic', [0.025, 0.027, 0.03], bodyPoint([handleX, handleY + 0.004], sign, 0.014), [0.111, 0.018, 0.018], 0.005);
    rod('metal', STEEL, bodyPoint([handleX + 0.103, handleY], sign, 0.002), bodyPoint([handleX + 0.103, handleY], sign, 0.009), 0.007, 12);
  }

  // The bonnet and wings share their entire edge; a 6 mm crown keeps the wedge clear.
  const bonnet = (u, v) => {
    const x = SHAPE.bonnet[0][0] + (SHAPE.bonnet[1][0] - SHAPE.bonnet[0][0]) * u;
    const p = profile(x), across = 2 * v - 1;
    return [p.s, p.top + 0.006 * (1 - across * across), across * p.width(p.top)];
  };
  const bonnetCuts = [0, (0.20 - 0.07) / 0.90, (0.91 - 0.77) / 0.175, 1];
  for (let i = 1; i < bonnetCuts.length; i++) grid('body', NAVY, 8, 16,
    (u, v) => bonnet(bonnetCuts[i - 1] + (bonnetCuts[i] - bonnetCuts[i - 1]) * u, v), [0, 1, 0]);
  for (const v of [0.055, 0.945]) line('rubber', BLACK, Array.from({ length: 19 }, (_, i) => {
    const p = bonnet(i / 18, v); p[1] += 0.001; return p;
  }), 0.0013);
  line('rubber', BLACK, Array.from({ length: 17 }, (_, i) => { const p = bonnet(0.99, i / 16); p[1] += 0.001; return p; }), 0.0015);

  const cabin = [SHAPE.windscreen[0], ...SHAPE.belt.filter(([x]) => x > 0.97 && x <= 3.26), ...SHAPE.roof.toReversed()];
  const frontWindow = [[1.055, profile(1.055).belt + 0.018], [SHAPE.door[1] - 0.028, profile(SHAPE.door[1]).belt + 0.018],
    [SHAPE.door[1] - 0.028, profile(SHAPE.door[1]).top - 0.035], [1.55, profile(1.55).top - 0.035]];
  const rearWindow = [[SHAPE.door[1] + 0.030, profile(SHAPE.door[1]).belt + 0.018], [3.207, profile(3.207).belt + 0.018],
    [3.004, profile(3.004).top - 0.035], [SHAPE.door[1] + 0.030, profile(SHAPE.door[1]).top - 0.035]];
  for (const sign of [-1, 1]) {
    polygon('body', NAVY, cabin, [frontWindow, rearWindow], (p) => bodyPoint(p, sign), [0, 0, sign]);
    for (const opening of [frontWindow, rearWindow]) {
      const center = opening.reduce((a, b) => [a[0] + b[0] / 4, a[1] + b[1] / 4], [0, 0]);
      const inner = opening.map((p) => [center[0] + (p[0] - center[0]) * 0.985, center[1] + (p[1] - center[1]) * 0.966]);
      ring('rubber', BLACK, opening.map((p) => bodyPoint(p, sign, 0.001)), inner.map((p) => bodyPoint(p, sign, 0.002)), [0, 0, sign]);
      ring('rubber', BLACK, inner.map((p) => bodyPoint(p, sign, 0.002)), inner.map((p) => bodyPoint(p, sign, -0.014)), [0, 0, sign]);
      polygon('glass', [0.19, 0.23, 0.25], inner, [], (p) => bodyPoint(p, sign, -0.009), [0, 0, sign]);
    }
    const b = SHAPE.door[1];
    polygon('plastic', BLACK, [[b - 0.022, profile(b).belt + 0.003], [b + 0.024, profile(b).belt + 0.003],
      [b + 0.024, profile(b).top - 0.018], [b - 0.022, profile(b).top - 0.018]], [], (p) => bodyPoint(p, sign, 0.002), [0, 0, sign]);
    ring('interior', [0.035, 0.036, 0.04], cabin.map((p) => bodyPoint(p, sign, -0.003)), cabin.map((p) => bodyPoint(p, sign, -0.028)), [0, 0, sign]);
    line('rubber', BLACK, SHAPE.belt.filter(([x]) => x >= 0.97 && x <= 3.26).map((p) => bodyPoint(p, sign, 0.002)), 0.003);
    line('body', NAVY, SHAPE.roof.map((p) => bodyPoint(p, sign, 0.002)), 0.003);
  }
  // Longitudinal end radii and transverse crown, with an edge identical to the pillars.
  const roofPoint = (x, v) => {
    const p = profile(x), across = 2 * v - 1;
    return [p.s, p.top + 0.006 * (1 - across * across), across * p.width(p.top)];
  };
  for (let i = 1; i < SHAPE.roof.length; i++) grid('body', NAVY, i === 2 ? 24 : 4, 20,
    (u, v) => roofPoint(SHAPE.roof[i - 1][0] + (SHAPE.roof[i][0] - SHAPE.roof[i - 1][0]) * u, v), [0, 1, 0]);

  // Screen borders use exactly the same side section, bonnet crown and roof crown.
  const screen = (rear) => {
    const [bottom, top] = rear ? SHAPE.hatch : SHAPE.windscreen;
    const normal = V([rear ? 1 : -1, Math.abs(top[0] - bottom[0]) / (top[1] - bottom[1]), 0]).normalize().toArray();
    const point = (u, v, off = 0) => {
      const [x, y] = mix(bottom, top, u), p = profile(x), across = 2 * v - 1;
      return [p.s + normal[0] * off, y + 0.006 * (1 - across * across) + normal[1] * off, across * p.width(y)];
    };
    // Subdivided frame strips preserve the bowed top/bottom edges without cracks.
    const patch = (mat, col, a, b, c, d, off) => grid(mat, col, Math.max(1, Math.ceil((b - a) * 12)), Math.max(1, Math.ceil((d - c) * 16)),
      (u, v) => point(a + (b - a) * u, c + (d - c) * v, off), normal);
    patch('body', NAVY, 0, 0.045, 0, 1, 0); patch('body', NAVY, 0.955, 1, 0, 1, 0);
    patch('body', NAVY, 0.045, 0.955, 0, 0.029, 0); patch('body', NAVY, 0.045, 0.955, 0.971, 1, 0);
    patch('rubber', BLACK, 0.045, 0.061, 0.029, 0.971, 0.002); patch('rubber', BLACK, 0.939, 0.955, 0.029, 0.971, 0.002);
    patch('rubber', BLACK, 0.061, 0.939, 0.029, 0.039, 0.002); patch('rubber', BLACK, 0.061, 0.939, 0.961, 0.971, 0.002);
    for (const u of [0.061, 0.939]) grid('rubber', BLACK, 1, 16, (depth, v) => point(u, 0.039 + 0.922 * v, 0.002 - 0.004 * depth), normal);
    for (const v of [0.039, 0.961]) grid('rubber', BLACK, 12, 1, (u, depth) => point(0.061 + 0.878 * u, v, 0.002 - 0.004 * depth), normal);
    patch('glass', [0.21, 0.25, 0.26], 0.061, 0.939, 0.039, 0.961, -0.002);
    return point;
  };
  const frontScreen = screen(false), rearScreen = screen(true);

  // Interior dimensions are anchored to the belt, roof and long door, with clearance
  // for the raked screen. Door cards follow the inside surface instead of floating boxes.
  const dashX = SHAPE.windscreen[0][0] + 0.18, dashY = profile(dashX).belt - 0.10;
  roundedBox('interior', [0.025, 0.029, 0.034], centerPoint(dashX, dashY), [0.34, 0.16, 1.35], 0.045);
  roundedBox('interior', BLACK, centerPoint(dashX + 0.10, dashY + 0.08, 0.35), [0.19, 0.08, 0.40], 0.025);
  box('interior', [0.065, 0.069, 0.068], centerPoint(dashX + 0.198, dashY + 0.08, 0.35), [0.005, 0.05, 0.28]);
  const seatX = SHAPE.door[1] - 0.39, seatY = profile(seatX).belt - 0.45;
  for (const sign of [-1, 1]) {
    const z = sign * profile(seatX).width(seatY) * 0.43;
    roundedBox('interior', CLOTH, centerPoint(seatX, seatY, z), [0.48, 0.15, 0.47], 0.055);
    roundedBox('interior', CLOTH, centerPoint(seatX + 0.24, seatY + 0.27, z), [0.15, 0.53, 0.46], 0.05, axisRotation([0, 0, 1], -0.13));
    const headY = profile(seatX + 0.28).top - 0.27;
    for (const dz of [-0.10, 0.10]) rod('metal', [0.2, 0.21, 0.22], centerPoint(seatX + 0.27, seatY + 0.51, z + dz), centerPoint(seatX + 0.27, headY, z + dz), 0.006);
    roundedBox('interior', CLOTH, centerPoint(seatX + 0.28, headY, z), [0.13, 0.16, 0.28], 0.035);
    grid('interior', [0.022, 0.026, 0.032], 12, 4, (u, v) => {
      const x = SHAPE.door[0] + 0.03 + (SHAPE.door[1] - SHAPE.door[0] - 0.06) * u;
      return bodyPoint([x, 0.32 + (profile(x).belt - 0.36) * v], sign, -0.038);
    }, [0, 0, -sign]);
    line('interior', BLACK, [[SHAPE.door[1], profile(SHAPE.door[1]).top - 0.12], [SHAPE.door[1] - 0.02, 0.68], [SHAPE.door[1] - 0.11, 0.48]]
      .map((p) => bodyPoint(p, sign, -0.08)), 0.012);
    for (const dz of [-0.11, 0.11]) line('interior', [0.048, 0.052, 0.058], [centerPoint(seatX - 0.18, seatY + 0.077, z + dz), centerPoint(seatX + 0.15, seatY + 0.077, z + dz)], 0.002);
  }
  const rearSeatX = SHAPE.hatch[0][0] - 0.48, rearSeatY = profile(rearSeatX).belt - 0.42;
  roundedBox('interior', CLOTH, centerPoint(rearSeatX, rearSeatY), [0.42, 0.15, 1.15], 0.045);
  roundedBox('interior', CLOTH, centerPoint(rearSeatX + 0.20, rearSeatY + 0.26), [0.16, 0.48, 1.15], 0.045, axisRotation([0, 0, 1], -0.12));
  box('interior', [0.025, 0.028, 0.032], centerPoint(SHAPE.hatch[0][0] - 0.10, SHAPE.hatch[0][1] - 0.055), [0.25, 0.025, 1.25]);
  const steeringCenter = centerPoint(dashX + 0.28, dashY + 0.08, 0.35), steeringNormal = V([-0.8, 0.6, 0]).normalize();
  const steeringRotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), steeringNormal);
  torus('rubber', BLACK, 0.145, 0.012, steeringCenter, steeringRotation, 40);
  for (const angle of [0, Math.PI, Math.PI * 1.5]) {
    const end = new THREE.Vector3(Math.cos(angle) * 0.14, Math.sin(angle) * 0.14, 0).applyQuaternion(steeringRotation).add(V(steeringCenter)).toArray();
    rod('plastic', BLACK, steeringCenter, end, 0.011);
  }
  roundedBox('plastic', BLACK, steeringCenter, [0.065, 0.07, 0.09], 0.015);
  rod('interior', BLACK, centerPoint(seatX - 0.11, 0.32), centerPoint(seatX - 0.155, 0.58), 0.012);
  add('plastic', BLACK, new THREE.SphereGeometry(0.026, 12, 8), centerPoint(seatX - 0.155, 0.58));
  const mirrorTop = frontScreen(0.85, 0.5, -0.025);
  rod('rubber', BLACK, mirrorTop, [mirrorTop[0] + 0.08, mirrorTop[1] - 0.05, 0], 0.009);
  roundedBox('plastic', BLACK, [mirrorTop[0] + 0.09, mirrorTop[1] - 0.07, 0], [0.028, 0.065, 0.19], 0.009);

  // Sloping front face. Wide low lamps retain the reflector bowls, flutes and bulbs.
  const lampOpening = (sign) => [[0.335 * sign, 0.637], [0.645 * sign, 0.637], [0.645 * sign, 0.767], [0.335 * sign, 0.767]];
  const grilleHole = [[-0.31, 0.642], [0.31, 0.642], [0.31, 0.755], [-0.31, 0.755]];
  const faceWidth = (y) => profile(noseX(y)).width(y);
  polygon('body', NAVY, [[-faceWidth(0.52), 0.52], [faceWidth(0.52), 0.52], [faceWidth(0.55), 0.55],
    [faceWidth(0.77), 0.77], [-faceWidth(0.77), 0.77], [-faceWidth(0.55), 0.55]],
    [lampOpening(-1), lampOpening(1), grilleHole], ([z, y]) => facePoint(false, y, z), [-1, 0.2, 0]);
  for (const [low, high] of [[0.19, 0.28], [0.28, 0.52]]) grid('body', NAVY, 4, 16, (u, v) => {
    const y = low + (high - low) * u;
    return facePoint(false, y, (2 * v - 1) * faceWidth(y));
  }, [-1, -0.3, 0]);
  grid('body', NAVY, 2, 16, (u, v) => mix(facePoint(false, 0.77, (2 * v - 1) * faceWidth(0.77)), bonnet(0, v), u), [-1, 1, 0]);
  quad('rubber', BLACK, grilleHole.map(([z, y]) => facePoint(false, y, z, -0.025)), [-1, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const y = 0.652 + i * 0.030;
    roundedBox('plastic', [0.035, 0.039, 0.044], facePoint(false, y, 0, 0.004), [0.018, 0.009, 0.604], 0.003);
  }
  for (const z of [-0.20, 0, 0.20]) rod('plastic', BLACK, facePoint(false, 0.646, z, -0.005), facePoint(false, 0.75, z, -0.005), 0.0035);
  for (const sign of [-1, 1]) {
    const center = sign * 0.49, cy = 0.702;
    const rectangle = (off, hy, hz) => [[center - hz, cy - hy], [center + hz, cy - hy], [center + hz, cy + hy], [center - hz, cy + hy]]
      .map(([z, y]) => facePoint(false, y, z, off));
    ring('rubber', BLACK, rectangle(0.002, 0.065, 0.155), rectangle(0.004, 0.055, 0.146), [-1, 0.2, 0]);
    ring('reflector', [0.73, 0.75, 0.77], rectangle(0.001, 0.054, 0.145), rectangle(-0.035, 0.034, 0.116), [-1, 0.2, 0]);
    quad('reflector', [0.56, 0.58, 0.61], rectangle(-0.036, 0.034, 0.116), [-1, 0, 0]);
    add('reflector', [0.87, 0.86, 0.79], new THREE.SphereGeometry(0.020, 12, 8), facePoint(false, cy, center, -0.018), null, [0.45, 1, 1]);
    grid('lens', [0.93, 0.97, 1], 6, 14, (u, v) => facePoint(false, cy - 0.054 + 0.108 * u, center - 0.145 + 0.290 * v,
      0.006 + 0.005 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)), [-1, 0.2, 0]);
    for (let i = 1; i < 15; i++) {
      const z = center - 0.145 + i * 0.290 / 15;
      rod('lens', [0.78, 0.84, 0.87], facePoint(false, cy - 0.049, z, 0.011), facePoint(false, cy + 0.049, z, 0.011), 0.0011, 4);
    }
    const indicatorPoint = (u, y) => {
      const corner = noseX(y), w = profile(corner).width(y);
      const path = [[corner - 0.004, 0.655], [corner - 0.003, w - 0.025], [corner + 0.025, w + 0.003], [0.20, profile(0.20).width(y) + 0.002]];
      const segment = Math.min(2, Math.floor(u * 3)), t = u * 3 - segment;
      const [x, z] = mix(path[segment], path[segment + 1], t);
      return centerPoint(x, y, sign * z);
    };
    grid('amber', [0.83, 0.25, 0.012], 12, 4, (u, v) => indicatorPoint(u, 0.643 + 0.111 * v), [-1, 0.2, sign]);
    for (const y of [0.641, 0.756]) line('rubber', BLACK, Array.from({ length: 13 }, (_, i) => indicatorPoint(i / 12, y)), 0.0025);
    for (let i = 1; i < 5; i++) line('amber', [0.60, 0.16, 0.007], Array.from({ length: 13 }, (_, j) => indicatorPoint(j / 12, 0.643 + i * 0.022)), 0.0012);
  }

  // Continuous bumper sweeps, including the side returns to the arch mouths.
  const bumper = (rear) => {
    const direction = rear ? 1 : -1, endX = rear ? SHAPE.length : 0;
    const centerX = endX - direction * 0.16, path = [];
    const returnX = rear ? SHAPE.axles[1] + ARCH : SHAPE.axles[0] - ARCH;
    path.push([returnX, -0.7925]);
    for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; path.push([centerX + direction * 0.16 * Math.sin(a), -0.6325 - 0.16 * Math.cos(a)]); }
    for (let i = 1; i <= 12; i++) path.push([endX, -0.6325 + 1.265 * i / 12]);
    for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI / 2; path.push([centerX + direction * 0.16 * Math.cos(a), 0.6325 + 0.16 * Math.sin(a)]); }
    path.push([returnX, 0.7925]);
    const low = rear ? 0.30 : 0.28, high = rear ? 0.55 : 0.52;
    const section = [[low, -0.022], [low + 0.006, -0.006], [low + 0.018, 0], [high - 0.018, 0], [high - 0.006, -0.006],
      [high, -0.022], [high - 0.01, -0.09], [low + 0.01, -0.09], [low, -0.022]];
    grid('plastic', GREY, path.length - 1, section.length - 1, (u, v) => {
      const i = Math.round((rear ? 1 - u : u) * (path.length - 1)), j = Math.round(v * (section.length - 1));
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      const tangent = new THREE.Vector2(b[0] - a[0], b[1] - a[1]).normalize();
      return centerPoint(path[i][0] + section[j][1] * direction * tangent.y, section[j][0], path[i][1] - section[j][1] * direction * tangent.x);
    }, null);
    for (const i of [0, path.length - 1]) polygon('plastic', GREY, section.slice(0, -1).map(([y, inset]) => [inset, y]), [],
      ([inset, y]) => centerPoint(path[i][0], y, path[i][1] + (i === 0 ? -1 : 1) * inset), [-direction, 0, 0]);
    line('rubber', [0.025, 0.027, 0.03], path.map(([x, z]) => centerPoint(x - direction * 0.001, high - 0.024, z * 0.997)), 0.003);
  };
  bumper(false); bumper(true);
  // Dark slot above the plate, just proud of the bumper surface to avoid z-fighting.
  roundedBox('rubber', BLACK, centerPoint(-0.0015, 0.475), [0.001, 0.040, 0.98], 0.0005);

  // Sloping hatch panel, with no horizontal boot ledge. Its top edge matches the
  // crowned rear-screen sill and its side edges match the quarter panels.
  for (const [low, high] of [[0.19, 0.28], [0.28, 0.55], [0.55, 0.60], [0.60, 0.72], [0.72, 0.77], [0.77, 0.91]]) grid('body', NAVY, 4, 16, (u, v) => {
    const y = low + (high - low) * u, x = tailX(y), across = 2 * v - 1;
    return centerPoint(x, y + (high === 0.91 ? 0.006 * u * (1 - across * across) : 0), across * profile(x).width(y));
  }, [1, 0.7, 0]);
  for (const sign of [-1, 1]) line('rubber', BLACK, [0.56, 0.60, 0.75, 0.91].map((y) => facePoint(true, y, sign * 0.56, 0.002)), 0.0018);
  line('rubber', BLACK, [facePoint(true, 0.56, -0.56, 0.002), facePoint(true, 0.56, 0.56, 0.002)], 0.0018);
  roundedBox('plastic', BLACK, facePoint(true, 0.79, 0, 0.010), [0.025, 0.026, 0.16], 0.006);
  // Tall, narrow corner lamps follow both slopes of the hatch, wrapping onto the wing.
  const rearLampPoint = (u, y, off = 0) => {
    const x = tailX(y), w = profile(x).width(y);
    const path = [[x + 0.004 + off, w - 0.126], [x + 0.004 + off, w - 0.018], [x - 0.018, w + 0.003 + off], [x - 0.035, profile(x - 0.035).width(y) + 0.003 + off]];
    const segment = Math.min(2, Math.floor(u * 3));
    const p = mix(path[segment], path[segment + 1], u * 3 - segment);
    return centerPoint(p[0], y, p[1]);
  };
  for (const sign of [-1, 1]) {
    const lp = (u, y, off = 0) => { const p = rearLampPoint(u, y, off); p[2] *= sign; return p; };
    for (const [low, high] of [[0.715, 0.91], [0.91, 1.085]]) grid('rubber', BLACK, 12, 8, (u, v) => lp(u, low + (high - low) * v), [1, 0.6, sign]);
    for (const [mat, col, low, high] of [['red', [0.42, 0.008, 0.014], 0.723, 0.802], ['white', [0.61, 0.65, 0.64], 0.810, 0.866],
      ['amber', [0.85, 0.25, 0.012], 0.874, 0.956], ['red', [0.52, 0.012, 0.018], 0.964, 1.077]]) {
      const cuts = low < 0.91 && high > 0.91 ? [low, 0.91, high] : [low, high];
      for (let i = 1; i < cuts.length; i++) grid(mat, col, 12, 4, (u, v) => lp(0.035 + 0.93 * u, cuts[i - 1] + (cuts[i] - cuts[i - 1]) * v, 0.003), [1, 0.6, sign]);
      for (let i = 1; i < 8; i++) line(mat, col.map((v) => v * 0.78), cuts.map((y) => lp(i / 8, y, 0.004)), 0.0012);
    }
  }

  // Wipers remain attached to the new glass surfaces.
  for (const offset of [0, 0.43]) {
    const a = frontScreen(0.055, 0.17 + offset, 0.012), b = frontScreen(0.20, 0.31 + offset, 0.015);
    rod('metal', [0.03, 0.034, 0.037], a, b, 0.004);
    rod('rubber', BLACK, frontScreen(0.205, 0.18 + offset, 0.019), frontScreen(0.205, 0.45 + offset, 0.019), 0.006);
    rod('plastic', BLACK, frontScreen(0.055, 0.17 + offset, 0), a, 0.014, 12);
  }
  rod('plastic', BLACK, rearScreen(0.056, 0.5, 0.004), rearScreen(0.056, 0.5, 0.022), 0.016, 12);
  rod('plastic', BLACK, rearScreen(0.056, 0.5, 0.022), rearScreen(0.25, 0.61, 0.024), 0.005);
  rod('rubber', BLACK, rearScreen(0.25, 0.46, 0.027), rearScreen(0.25, 0.77, 0.027), 0.006);
  for (const sign of [-1, 1]) {
    const mirrorX = SHAPE.windscreen[0][0] + 0.17, mirrorY = profile(mirrorX).belt + 0.09;
    polygon('plastic', BLACK, [[mirrorX - 0.06, profile(mirrorX).belt + 0.02], [mirrorX + 0.075, profile(mirrorX).belt + 0.02], [mirrorX + 0.075, mirrorY + 0.065]], [],
      (p) => bodyPoint(p, sign, 0.003), [0, 0, sign]);
    const mount = bodyPoint([mirrorX, mirrorY], sign, 0.003), housing = bodyPoint([mirrorX, mirrorY + 0.018], sign, 0.044);
    rod('plastic', BLACK, mount, housing, 0.012, 8);
    roundedBox('plastic', [0.035, 0.038, 0.042], housing, [0.126, 0.080, 0.048], 0.016);
    roundedBox('reflector', [0.35, 0.42, 0.44], [housing[0] + 0.064, housing[1], housing[2]], [0.003, 0.058, 0.035], 0.001);
  }
  const fuelX = SHAPE.axles[1] - 0.23, fuelY = profile(fuelX).belt - 0.12;
  line('rubber', BLACK, [[fuelX - 0.067, fuelY - 0.055], [fuelX + 0.067, fuelY - 0.055], [fuelX + 0.067, fuelY + 0.055], [fuelX - 0.067, fuelY + 0.055]]
    .map((p) => bodyPoint(p, -1, 0.002)), 0.0017, true);
  rod('rubber', BLACK, bodyPoint([fuelX - 0.047, fuelY - 0.01], -1, 0.003), bodyPoint([fuelX - 0.047, fuelY + 0.01], -1, 0.003), 0.004);
  // Exhaust stays inside the bumper envelope; no mast above the measured roof height.
  lathe('metal', [0.17, 0.18, 0.19], [[0.023, 0], [0.023, 0.16], [0.017, 0.16], [0.017, 0]],
    centerPoint(SHAPE.length - 0.185, 0.215, -0.44), 1, 24, axisRotation([0, 0, 1], -Math.PI / 2));
  add('rubber', BLACK, new THREE.CircleGeometry(0.017, 16), centerPoint(SHAPE.length - 0.065, 0.215, -0.44), axisRotation([0, 1, 0], Math.PI / 2));

  // 155/70 R13: 0.55 m diameter, 0.155 m width, rounded shoulders and recessed steel wheels.
  for (const sign of [-1, 1]) for (const wheel of WHEELS) {
    const center = [wheel, WR, sign * 0.702];
    lathe('rubber', TYRE, [[0.165, -0.061], [0.192, -0.071], [0.224, -0.0775], [0.248, -0.071], [0.265, -0.059],
      [0.273, -0.041], [0.275, -0.018], [0.275, 0.018], [0.273, 0.041], [0.265, 0.059], [0.248, 0.071],
      [0.224, 0.0775], [0.192, 0.073], [0.165, 0.061], [0.158, 0.046], [0.158, -0.046], [0.165, -0.061]], center, sign);
    for (const offset of [-0.028, 0.028]) torus('rubber', [0.008, 0.009, 0.01], 0.2735, 0.0013, [wheel, WR, sign * (0.702 + offset)], null, 48);
    torus('rubber', [0.031, 0.032, 0.034], 0.218, 0.0012, [wheel, WR, sign * 0.780], null, 32);
    lathe('metal', STEEL, [[0.164, 0.058], [0.170, 0.064], [0.169, 0.070], [0.158, 0.072], [0.149, 0.054],
      [0.134, 0.050], [0.107, 0.060], [0.075, 0.071], [0.035, 0.075], [0, 0.075]], center, sign, 48);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5, r = 0.127;
      add('rubber', BLACK, new THREE.CircleGeometry(1, 12), [wheel + Math.cos(a) * r, WR + Math.sin(a) * r, sign * 0.757],
        new THREE.Quaternion().setFromEuler(new THREE.Euler(sign < 0 ? Math.PI : 0, 0, a + Math.PI / 2)), [0.020, 0.009, 1]);
    }
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4, p = [wheel + Math.cos(a) * 0.047, WR + Math.sin(a) * 0.047, sign * 0.782];
      rod('metal', [0.22, 0.24, 0.26], [p[0], p[1], sign * 0.774], p, 0.009, 6);
    }
    lathe('metal', [0.29, 0.31, 0.33], [[0.032, 0.076], [0.030, 0.081], [0.019, 0.085], [0, 0.086]], center, sign, 32);
    // Black inner wheelhouse and rolled painted lip; lower ends continue vertically to the sill.
    const archPoint = (u, radius, offset) => {
      const a = u * Math.PI, s = wheel + Math.cos(a) * radius, y = WR + Math.sin(a) * radius;
      return sidePoint(s, y, sign, offset);
    };
    grid('interior', BLACK, 64, 1, (u, v) => { const p = archPoint(u, ARCH, -0.009); p[2] -= sign * v * 0.23; return p; }, [0, -1, 0]);
    const lip = [[ARCH - 0.008, -0.012], [ARCH - 0.005, 0.003], [ARCH + 0.004, 0.007], [ARCH + 0.015, 0.001]];
    grid('body', NAVY, 64, lip.length - 1, (u, v) => { const [r, off] = lip[Math.round(v * (lip.length - 1))]; return archPoint(u, r, off); }, [0, 0, sign]);
    const well = [[wheel - ARCH, 0.19], [wheel + ARCH, 0.19]];
    for (let i = 0; i <= 48; i++) well.push([wheel + ARCH * Math.cos(i / 48 * Math.PI), WR + ARCH * Math.sin(i / 48 * Math.PI)]);
    polygon('interior', BLACK, well, [], ([s, y]) => [s, y, sign * 0.51], [0, 0, sign]);
    for (const end of [-1, 1]) {
      quad('body', NAVY, [sidePoint(wheel + end * ARCH, 0.19, sign), sidePoint(wheel + end * (ARCH + 0.014), 0.19, sign),
        sidePoint(wheel + end * (ARCH + 0.014), WR, sign, 0.004), sidePoint(wheel + end * ARCH, WR, sign, 0.004)], [0, 0, sign]);
    }
  }

  // Original white-front/yellow-rear atlas and unchanged registration text.
  const plate = (rear, y, v0) => {
    const direction = rear ? 1 : -1, x = rear ? SHAPE.length + 0.001 : -0.001;
    const point = (dy, z) => centerPoint(x, y + dy, z);
    roundedBox('rubber', BLACK, centerPoint(x - direction * 0.0045, y), [0.008, 0.126, 0.543], 0.003);
    quad('plate', [1, 1, 1], [point(-0.055, 0.26 * direction), point(-0.055, -0.26 * direction),
      point(0.055, -0.26 * direction), point(0.055, 0.26 * direction)], [direction, 0, 0],
    [[0, v0], [1, v0], [1, v0 + 0.5], [0, v0 + 0.5]]);
    for (const sign of [-1, 1]) rod('metal', [0.37, 0.38, 0.37], point(0, sign * 0.239),
      centerPoint(x + direction * 0.0005, y, sign * 0.239), 0.003, 8);
  };
  plate(false, 0.365, 0.5); plate(true, 0.425, 0);

  const standard = (roughness, metalness = 0) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  const lamp = () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.20, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 });
  const mats = {
    body: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.20, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1 }),
    plastic: standard(0.72), rubber: standard(0.88), interior: standard(0.96), metal: standard(0.32, 0.76),
    reflector: standard(0.16, 0.86), red: lamp(), amber: lamp(), white: lamp(),
    glass: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.10, metalness: 0, transparent: true, opacity: 0.48,
      ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true }),
    lens: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.23,
      ior: 1.49, clearcoat: 1, clearcoatRoughness: 0.08, depthWrite: false }),
    plate: new THREE.MeshStandardMaterial({ map: plateTexture(opt.plate || '5005 RS 974'), roughness: 0.45, metalness: 0.05 }),
  };
  const group = new THREE.Group(); group.name = 'super5';
  for (const [name, b] of Object.entries(bufs)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    g.setIndex(b.i); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mats[name]); mesh.name = 'super5:' + name;
    mesh.castShadow = name !== 'glass' && name !== 'lens'; mesh.receiveShadow = !mats[name].transparent;
    group.add(mesh);
  }
  // ---- pose : assiette selon le sol aux deux essieux ----
  const lx = dz, lz = -dx;
  const hF = H(x - dx * WHEELS[0], z - dz * WHEELS[0]), hR = H(x - dx * WHEELS[1], z - dz * WHEELS[1]), hA = H(x + lx * 0.7, z + lz * 0.7), hB = H(x - lx * 0.7, z - lz * 0.7);
  const wb = WHEELS[1] - WHEELS[0], pitch = (hR - hF) / wb, y0 = hF + 0.004 - pitch * WHEELS[0];
  group.rotation.order = 'YZX';
  group.rotation.y = Math.atan2(dz, -dx);
  group.rotation.z = Math.atan(pitch);
  { const g2 = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), group.rotation.y), s = Math.sign(g2.x * lx + g2.z * lz) || 1; group.rotation.x = -Math.atan((hA - hB) / 1.4) * s; }
  group.position.set(x, y0, z);
  kit.ctx.scene.add(group);
  // collisions : caisse pleine, capot et toit praticables
  const tx = -dx, tz = -dz, yb = Math.min(hF, hR) - 0.3;
  kit.solidBox(x, z, tx, tz, 1.78, W2, yb, y0 + 0.78, false);
  kit.platRect(x, z, tx, tz, 1.82, W2 + 0.04, (s) => y0 + s * pitch + (s < -0.6 ? 0.8 : s > 1.35 ? 0.9 : 1.39));
  for (const s of [-1.6, 0, 1.6]) kit.occupy(x + dx * s, z + dz * s, 1.6);
  if (out) out.super5 = [x, z];
  return group;
}
