// Collisions 2D + hauteur : segments bloquants et plateformes (murets, toits, objets)
const CELL = 8;
const key = (i, j) => (i + 512) * 4096 + (j + 512);

export class Colliders {
  constructor(world) { this.world = world; this.segs = new Map(); this.plats = new Map(); }
  _put(map, minx, minz, maxx, maxz, o) {
    for (let i = Math.floor(minx / CELL); i <= Math.floor(maxx / CELL); i++)
      for (let j = Math.floor(minz / CELL); j <= Math.floor(maxz / CELL); j++) {
        const k = key(i, j); let a = map.get(k); if (!a) map.set(k, a = []); a.push(o);
      }
  }
  // mur vertical entre bottom et top (altitudes absolues)
  addSegment(ax, az, bx, bz, bottom, top) {
    this._put(this.segs, Math.min(ax, bx) - 0.5, Math.min(az, bz) - 0.5, Math.max(ax, bx) + 0.5, Math.max(az, bz) + 0.5, { ax, az, bx, bz, bottom, top });
  }
  // surface sur laquelle on peut se tenir : heightAt(x,z) renvoie l'altitude ou -Infinity
  addPlatform(minx, minz, maxx, maxz, heightAt) { this._put(this.plats, minx, minz, maxx, maxz, { heightAt }); }

  // Sol sous (x,z) pour un corps a l'altitude y : plus haute surface atteignable (marche <= step)
  ground(x, z, y, step = 0.32) {
    let h = this.world.heightAt(x, z);
    const a = this.plats.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (a) for (const p of a) { const t = p.heightAt(x, z); if (t > h && t <= y + step) h = t; }
    return h;
  }
  // Repousse un disque de rayon r hors des murs. Modifie p {x,z}.
  resolve(p, r, y, height = 0.3) {
    for (let it = 0; it < 3; it++) {
      let hit = false;
      const i0 = Math.floor((p.x - r) / CELL), i1 = Math.floor((p.x + r) / CELL), j0 = Math.floor((p.z - r) / CELL), j1 = Math.floor((p.z + r) / CELL);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const a = this.segs.get(key(i, j)); if (!a) continue;
        for (const s of a) {
          if (y >= s.top - 0.3 || y + height <= s.bottom) continue;
          const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz || 1e-6;
          let t = ((p.x - s.ax) * dx + (p.z - s.az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = s.ax + dx * t, qz = s.az + dz * t; let ex = p.x - qx, ez = p.z - qz; const d = Math.hypot(ex, ez);
          if (d < r) {
            if (d < 1e-5) { ex = -dz; ez = dx; const l = Math.hypot(ex, ez); ex /= l; ez /= l; } else { ex /= d; ez /= d; }
            p.x = qx + ex * r; p.z = qz + ez * r; hit = true;
          }
        }
      }
      if (!hit) break;
    }
  }
  // Le segment (x0,z0,y0)->(x1,z1,y1) est-il degage ? Renvoie la fraction libre [0..1]
  sight(x0, y0, z0, x1, y1, z1) {
    let best = 1;
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.25));
    const seen = new Set();
    for (let k = 0; k <= n; k++) {
      const t = k / n; if (t >= best) break;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t;
      if (y < this.world.heightAt(x, z) + 0.1) { best = Math.min(best, Math.max(t - 1 / n, 0)); break; }
      const kk = key(Math.floor(x / CELL), Math.floor(z / CELL));
      if (seen.has(kk)) continue; seen.add(kk);
      const a = this.segs.get(kk); if (!a) continue;
      for (const s of a) {
        const rx = x1 - x0, rz = z1 - z0, sx = s.bx - s.ax, sz = s.bz - s.az, den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-9) continue;
        const u = ((s.ax - x0) * sz - (s.az - z0) * sx) / den, v = ((s.ax - x0) * rz - (s.az - z0) * rx) / den;
        if (u <= 0 || u >= best || v < 0 || v > 1) continue;
        const yy = y0 + (y1 - y0) * u;
        if (yy < s.top && yy > s.bottom) best = u;
      }
    }
    return best;
  }
}
