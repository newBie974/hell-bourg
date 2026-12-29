// Enseignes en bois peint : le nom du lieu (OpenStreetMap) est dessine dans un atlas CanvasTexture partage.
import * as THREE from 'three';
import { surfaceDetail } from '../../assets.js';
import { rng, hex, shade, hashStr, cyl } from './kit.js';

const AW = 2048, AH = 4096, CW = 512, CH = 128;
const STYLES = [['#6e1f2a', '#f1e6c4'], ['#ede2b8', '#1f5a3d'], ['#1f5a3d', '#f1e6c4'], ['#2a5f7f', '#f6f3ec'], ['#e3bd62', '#4a2c1a'], ['#f1eee4', '#a8322f'], ['#4a2c1a', '#edd9a0']];
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function createSigns(kit) {
  // telephone : atlas dessine a demi-taille (les coordonnees restent exprimees en 2048 x 4096)
  const ECH = globalThis.__LOWQ ? 0.5 : 1;
  const canvas = document.createElement('canvas'); canvas.width = AW * ECH; canvas.height = AH * ECH;
  const g = canvas.getContext('2d'); g.scale(ECH, ECH);
  g.fillStyle = '#6e1f2a'; g.fillRect(0, 0, AW, AH);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  kit.mats.sign = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, envMapIntensity: 0.6 });
  surfaceDetail(kit.mats.sign, { strength: 0.05, bump: 0.0001, roughness: 0.12 });
  let nSmall = 0, nBig = 0;
  const placed = [];           // {key, x, z}

  // decoupe en lignes pour tenir dans la largeur
  function fit(text, font, w, h, maxLines) {
    const words = text.split(/\s+/);
    for (let lines = 1; lines <= maxLines; lines++) for (let px = Math.floor(h / lines * 0.78); px >= 9; px -= 1) {
      g.font = font.replace('%', px);
      const out = []; let cur = '';
      for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (g.measureText(t).width <= w || !cur) cur = t; else { out.push(cur); cur = wd; } }
      out.push(cur);
      if (out.length <= lines && out.every((l) => g.measureText(l).width <= w) && (px >= h / lines * 0.5 || lines === maxLines)) return { px, lines: out };
    }
    return { px: 9, lines: [text] };
  }
  function paint(x, y, w, h, name, sub, bg, fg, kind) {
    const R = rng(hashStr(name));
    g.save(); g.beginPath(); g.rect(x + 4, y + 4, w - 8, h - 8); g.clip();
    g.fillStyle = bg; g.fillRect(x, y, w, h);
    // veinage et usure discrets
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + R() * 0.04})`; g.fillRect(x, y + R() * h, w, 1 + R() * 2); }
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(30,25,20,${0.03 + R() * 0.05})`; g.fillRect(x + R() * w, y, 2 + R() * 5, h); }
    const b = Math.max(2, h * 0.045);
    if (kind !== 'bus') { g.strokeStyle = fg; g.lineWidth = b; g.strokeRect(x + b * 2, y + b * 2, w - b * 4, h - b * 4); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const font = kind === 'bus' ? 'bold %px "Helvetica Neue", Arial, sans-serif' : 'bold %px Georgia, "Times New Roman", serif';
    const iw = w - b * 9, ih = h - b * 7;
    if (sub) {
      const a = fit(name, font, iw, ih * 0.52, 1), s2 = fit(sub, font.replace('bold', 'italic'), iw, ih * 0.44, 2);
      g.font = font.replace('%', a.px); g.fillText(a.lines[0], x + w / 2, y + b * 3.5 + ih * 0.27);
      g.font = font.replace('bold', 'italic').replace('%', s2.px);
      s2.lines.forEach((l, i) => g.fillText(l, x + w / 2, y + b * 3.5 + ih * 0.56 + (i + 0.5) * ih * 0.44 / s2.lines.length));
    } else {
      const a = fit(name, font, iw, ih, 2); g.font = font.replace('%', a.px);
      a.lines.forEach((l, i) => g.fillText(l, x + w / 2, y + b * 3.5 + (i + 0.5) * ih / a.lines.length + 1));
    }
    g.restore();
    // Extrude a four-pixel gutter; inset samples keep mip levels away from neighbours.
    g.drawImage(canvas, x + 4, y + 4, w - 8, 1, x + 4, y, w - 8, 4);
    g.drawImage(canvas, x + 4, y + h - 5, w - 8, 1, x + 4, y + h - 4, w - 8, 4);
    g.drawImage(canvas, x + 4, y, 1, h, x, y, 4, h);
    g.drawImage(canvas, x + w - 5, y, 1, h, x + w - 4, y, 4, h);
    return [(x + 4) / AW, 1 - (y + h - 4) / AH, (x + w - 4) / AW, 1 - (y + 4) / AH];   // u0, v0, u1, v1
  }
  function cell(name, { heritage = false, sub = null, kind = 'board' } = {}) {
    const R = rng(hashStr(name) ^ 77);
    if (heritage) {
      if (nBig >= 12) return null;
      const i = nBig++; return paint((i % 2) * 1024, AH - 256 * (1 + (i >> 1)), 1024, 256, name, sub, '#5e1b26', '#f3e8c8', kind);
    }
    if (nSmall >= 80) return null;
    const i = nSmall++, st = kind === 'bus' ? ['#f4f4f0', '#15356b'] : STYLES[(R() * STYLES.length) | 0];
    return paint((i % 4) * CW, (i >> 2) * CH, CW, CH, name, sub, st[0], st[1], kind);
  }

  // panneau pose en (x,z), tourne vers (nx,nz). Trois facons de le porter, comme dans le village :
  // deux poteaux de bois (patrimoine, grands panneaux), potence a enseigne suspendue, chevalet de trottoir.
  function board(name, x, z, nx, nz, opt = {}) {
    const uv = cell(name, opt); if (!uv) return false;
    const { H, M } = kit, R = rng(hashStr(name) ^ 991), her = !!opt.heritage, variant = her || opt.low ? 0 : (hashStr(name) >>> 3) % 3;
    const rx = nz, rz = -nx, wood = shade(hex('#6a513c'), 0.75 + R() * 0.4), mw = M('pole', x, z), ms = M('sign'), g0 = H(x, z);
    const face = (cx, cy, cz, w, h, ax, az, fx, fz, o) => {
      for (const s of [1, -1]) {
        const bx = ax * s, bz = az * s, ox = fx * s * o, oz = fz * s * o;
        ms.quadUV([cx - bx * w / 2 + ox, cy, cz - bz * w / 2 + oz], [cx + bx * w / 2 + ox, cy, cz + bz * w / 2 + oz], [cx + bx * w / 2 + ox, cy + h, cz + bz * w / 2 + oz], [cx - bx * w / 2 + ox, cy + h, cz - bz * w / 2 + oz],
          [uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]], null, [fx * s, 0, fz * s]);
      }
    };
    if (variant === 1) {
      // potence : un poteau, un bras, l'enseigne suspendue perpendiculaire a la rue (lisible en marchant)
      const w = 1.0, h = w / 4, top = g0 + 2.55 + R() * 0.25, iron = hex('#1c1d1f'), mi = M('iron', x, z);
      mw.box(x, (g0 - 0.25 + top) / 2, z, [rx, rz], 0.05, (top - g0 + 0.25) / 2, 0.05, wood, 0.5);
      const cx = x + nx * (w / 2 + 0.16), cz = z + nz * (w / 2 + 0.16);
      mi.box(x + nx * (w / 2 + 0.1), top - 0.1, z + nz * (w / 2 + 0.1), [nx, nz], w / 2 + 0.16, 0.014, 0.014, iron);
      { const A = [x, top - 0.55, z], B = [x + nx * 0.42, top - 0.1, z + nz * 0.42]; mi.quad([A[0], A[1] - 0.012, A[2]], [B[0], B[1] - 0.012, B[2]], [B[0], B[1] + 0.012, B[2]], [A[0], A[1] + 0.012, A[2]], iron, [rx, 0, rz]); mi.quad([A[0], A[1] - 0.012, A[2]], [B[0], B[1] - 0.012, B[2]], [B[0], B[1] + 0.012, B[2]], [A[0], A[1] + 0.012, A[2]], iron, [-rx, 0, -rz]); }
      const y0 = top - 0.2 - h;
      for (const k of [-1, 1]) mi.box(cx + nx * k * (w / 2 - 0.12), y0 + h + 0.045, cz + nz * k * (w / 2 - 0.12), [nx, nz], 0.006, 0.05, 0.006, iron);
      mw.box(cx, y0 + h / 2, cz, [nx, nz], w / 2 + 0.012, h / 2 + 0.014, 0.016, shade(wood, 0.8), 0.5);
      face(cx, y0, cz, w, h, nx, nz, -rx, -rz, 0.019);
      kit.col.addSegment(x - 0.06, z, x + 0.06, z, g0 - 0.3, top);
      kit.occupy(x, z, 0.5);
    } else if (variant === 2) {
      // chevalet de trottoir : deux panneaux d'ardoise adosses, le nom en fronton
      const w = 0.58, hh = 0.98, sp = 0.24, slate = hex('#232826'), fr = shade(hex('#7a5a3c'), 0.8 + R() * 0.3), mp = M('paint', x, z);
      for (const s of [1, -1]) {
        const bx = x + nx * s * sp, bz = z + nz * s * sp, gy = H(bx, bz), P = (a, t) => [bx + (x - bx) * t + rx * a, gy + (g0 + hh - gy) * t, bz + (z - bz) * t + rz * a];
        mp.quad(P(-w / 2, 0), P(w / 2, 0), P(w / 2, 1), P(-w / 2, 1), fr, [nx * s, 0.3, nz * s], 0.5);
        const O = (a, t) => { const p = P(a, t); return [p[0] + nx * s * 0.006, p[1] + 0.002, p[2] + nz * s * 0.006]; };
        mp.quad(O(-w / 2 + 0.04, 0.1), O(w / 2 - 0.04, 0.1), O(w / 2 - 0.04, 0.76), O(-w / 2 + 0.04, 0.76), slate, [nx * s, 0.3, nz * s], 3);
        const a = O(-w / 2 + 0.03, 0.8), b = O(w / 2 - 0.03, 0.8), c2 = O(w / 2 - 0.03, 0.95), d = O(-w / 2 + 0.03, 0.95), q = (p) => [p[0] + nx * s * 0.004, p[1], p[2] + nz * s * 0.004];
        if (s === 1) ms.quadUV(q(a), q(b), q(c2), q(d), [uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]], null, [nx, 0.3, nz]);
        else ms.quadUV(q(b), q(a), q(d), q(c2), [uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]], null, [-nx, 0.3, -nz]);
      }
      kit.solidBox(x, z, rx, rz, w / 2, sp, g0 - 0.3, g0 + hh, false);
      kit.occupy(x, z, 0.55);
    } else {
      const w = her ? 1.9 : 1.25, h = w / 4, y0 = g0 + (opt.low ? 0.75 : her ? 1.15 : 1.2 + R() * 0.25);
      for (const s of [-1, 1]) {
        const px = x + rx * s * (w / 2 + 0.05), pz = z + rz * s * (w / 2 + 0.05), gy = H(px, pz) - 0.25, ty = y0 + h + 0.12 + (her ? 0 : R() * 0.08);
        mw.box(px, (gy + ty) / 2, pz, [rx, rz], 0.045, (ty - gy) / 2, 0.045, wood, 0.5);
        kit.col.addSegment(px - 0.05, pz, px + 0.05, pz, gy, ty);
      }
      mw.box(x, y0 + h / 2, z, [rx, rz], w / 2 + 0.01, h / 2 + 0.02, 0.022, shade(wood, 0.8), 0.5);
      if (her) mw.box(x, y0 + h + 0.1, z, [rx, rz], w / 2 + 0.16, 0.018, 0.14, shade(wood, 0.9), 0.5);       // petit auvent des panneaux patrimoniaux
      face(x, y0, z, w, h, rx, rz, nx, nz, 0.026);
      kit.occupy(x, z, w / 2 + 0.2);
    }
    placed.push({ key: norm(name), x, z });
    return true;
  }

  // cherche un emplacement devant le batiment, face a la voie la plus proche
  function locate(x, z) {
    const r = kit.nearRoad(x, z, false, 90);
    let dx = 0, dz = 1, s = 0;
    if (r && r.d > 0.01) {
      dx = (r.qx - x) / r.d; dz = (r.qz - z) / r.d;
      while (s < Math.min(r.d, 30) && kit.inBuilding(x + dx * s, z + dz * s, 2.1)) s += 0.3;   // 2.1 m : degage la varangue/le garde-corps qui deborde de l'emprise, plus la demi-largeur du panneau
      const lim = r.d - r.w / 2 - 0.7; if (s > lim) s = Math.max(lim, 0);
      for (let k = 0; k < 8 && s > 0 && kit.asphalt(x + dx * s, z + dz * s); k++) s -= 0.3;
    }
    let px = x + dx * s, pz = z + dz * s;
    for (let k = 1; k <= 6 && (kit.occupied(px, pz, 0.8) || kit.inBuilding(px, pz, 0.2)); k++) { const o = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.6; px = x + dx * s - dz * o; pz = z + dz * s + dx * o; }
    // le panneau est large (jusqu'a 1.9 m) : ses deux bouts doivent rester degages des facades et varangues, sinon on le glisse
    // le long de la rue (ou vers elle) jusqu'a ce qu'il ne traverse plus rien
    const hw = 1.05, hit = (k) => kit.inBuilding(px - dz * hw * k, pz + dx * hw * k, 0.9);
    for (let k = 0; k < 14; k++) {
      const a = hit(1), b = hit(-1), c = kit.inBuilding(px, pz, 0.9); if (!a && !b && !c) break;
      if (a !== b) { const o = a ? -0.4 : 0.4; px -= dz * o; pz += dx * o; }
      else if (!kit.asphalt(px + dx * 0.9, pz + dz * 0.9)) { px += dx * 0.3; pz += dz * 0.3; } else break;
    }
    return { x: px, z: pz, nx: dx, nz: dz };
  }
  function auto(name, x, z, opt = {}) {
    const key = norm(name);
    for (const p of placed) if (Math.hypot(p.x - x, p.z - z) < 70 && (p.key.includes(key) || key.includes(p.key))) return false;
    const l = locate(x, z);
    return board(name, l.x, l.z, l.nx, l.nz, opt);
  }

  // arret de bus : poteau + plaque au nom de l'arret
  function busStop(name, x, z) {
    const { H, M } = kit, r = kit.nearRoad(x, z, true, 40);
    let tx = 1, tz = 0;
    if (r) {
      tx = r.tx; tz = r.tz;
      const dx = r.d > 0.05 ? (x - r.qx) / r.d : -tz, dz = r.d > 0.05 ? (z - r.qz) / r.d : tx, want = r.w / 2 + 0.9;
      if (r.d < want) { x = r.qx + dx * want; z = r.qz + dz * want; }
      for (let k = 0; k < 8 && kit.asphalt(x, z); k++) { x += dx * 0.3; z += dz * 0.3; }
    }
    if (kit.inBuilding(x, z, 0.3) || kit.occupied(x, z, 0.3)) return false;
    const y = H(x, z), m = M('paint', x, z), steel = hex('#8d9296');
    cyl(m, x, y - 0.15, z, 0.028, 0.028, 2.8, 12, steel);
    const nx = tx, nz = tz, rx = nz, rz = -nx;       // plaque perpendiculaire a la route
    m.box(x + rx * 0.24, y + 2.42, z + rz * 0.24, [rx, rz], 0.2, 0.2, 0.012, hex('#1c6a78'));
    m.box(x + rx * 0.24, y + 2.42, z + rz * 0.24, [rx, rz], 0.13, 0.13, 0.016, hex('#f2f2ee'));
    const uv = name ? cell(name, { kind: 'bus' }) : null;
    if (uv) {
      const w = 0.72, h = 0.18, y0 = y + 1.98, ms = M('sign'), cx = x + rx * 0.38, cz = z + rz * 0.38;
      m.box(cx, y0 + h / 2, cz, [rx, rz], w / 2 + 0.01, h / 2 + 0.01, 0.008, steel);
      for (const s of [1, -1]) {
        const ax = rx * s, az = rz * s, ox = nx * s * 0.012, oz = nz * s * 0.012;
        ms.quadUV([cx - ax * w / 2 + ox, y0, cz - az * w / 2 + oz], [cx + ax * w / 2 + ox, y0, cz + az * w / 2 + oz], [cx + ax * w / 2 + ox, y0 + h, cz + az * w / 2 + oz], [cx - ax * w / 2 + ox, y0 + h, cz - az * w / 2 + oz],
          [uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]], null, [nx * s, 0, nz * s]);
      }
    }
    kit.solidDisc(x, z, 0.06, y - 0.5, y + 2.6, 4);
    kit.occupy(x, z, 0.5);
    return { x, z, tx, tz };
  }

  const done = () => { tex.needsUpdate = true; return { small: nSmall, big: nBig }; };
  return { board, auto, locate, busStop, done, placed };
}
