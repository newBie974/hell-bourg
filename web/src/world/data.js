// Chargement des donnees du monde (produites par pipeline/build_world.py)
const BASE = import.meta.env.BASE_URL + 'world/';

async function bin(name, Type) {
  const r = await fetch(BASE + name);
  if (!r.ok) throw new Error('Fichier monde manquant : ' + name);
  return new Type(await r.arrayBuffer());
}
async function json(name) {
  const r = await fetch(BASE + name);
  if (!r.ok) throw new Error('Fichier monde manquant : ' + name);
  return r.json();
}
async function pixels(name) {
  const img = await createImageBitmap(await (await fetch(BASE + name)).blob());
  const c = new OffscreenCanvas(img.width, img.height);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  return { w: img.width, h: img.height, data: g.getImageData(0, 0, img.width, img.height).data };
}

export async function loadWorld(step) {
  const meta = await json('meta.json');
  step('relief');
  const [h16, mid16, far16, bjson, feat, trees, surface, veg] = await Promise.all([
    bin('height.bin', Uint16Array), bin('mid.bin', Uint16Array), bin('far.bin', Uint16Array),
    json('buildings.json'), json('features.json'), bin('trees.bin', Float32Array),
    pixels('surface.png'), pixels('veg.png'),
  ]);
  const W = meta.gridW, H = meta.gridH;
  const height = new Float32Array(W * H);
  const k = (meta.hmax - meta.hmin) / 65535;
  for (let i = 0; i < height.length; i++) height[i] = meta.hmin + h16[i] * k;

  const ring = (m, d) => {
    const a = new Float32Array(d.length), kk = (m.hmax - m.hmin) / 65535;
    for (let i = 0; i < a.length; i++) a[i] = m.hmin + d[i] * kk;
    return { ...m, data: a };
  };
  const mid = ring(meta.mid, mid16), far = ring(meta.far, far16);
  const X0 = -meta.width / 2, Z0 = -meta.height / 2;

  function ringAt(r, x, z) {
    const s = r.size / r.n;
    let i = (x + r.size / 2) / s - 0.5, j = (z + r.size / 2) / s - 0.5;
    i = Math.min(Math.max(i, 0), r.n - 1.001); j = Math.min(Math.max(j, 0), r.n - 1.001);
    const i0 = i | 0, j0 = j | 0, fx = i - i0, fz = j - j0, d = r.data, n = r.n;
    return (d[j0 * n + i0] * (1 - fx) + d[j0 * n + i0 + 1] * fx) * (1 - fz) +
      (d[(j0 + 1) * n + i0] * (1 - fx) + d[(j0 + 1) * n + i0 + 1] * fx) * fz;
  }
  // Altitude du terrain nu (interpolation bilineaire). Hors zone jouable : couronne moyenne.
  function heightAt(x, z) {
    let i = x - X0 - 0.5, j = z - Z0 - 0.5;
    if (i < 0 || j < 0 || i > W - 1 || j > H - 1) {
      const m = Math.max(X0 - x, x + X0, Z0 - z, z + Z0);          // distance hors zone
      const out = Math.abs(x) < mid.size / 2 - 5 && Math.abs(z) < mid.size / 2 - 5 ? ringAt(mid, x, z) : ringAt(far, x, z);
      if (m > 12) return out;
      i = Math.min(Math.max(i, 0), W - 1.001); j = Math.min(Math.max(j, 0), H - 1.001);
      const inn = sample(i, j), t = Math.max(m, 0) / 12;
      return inn * (1 - t) + out * t;
    }
    return sample(Math.min(i, W - 1.001), Math.min(j, H - 1.001));
  }
  function sample(i, j) {
    const i0 = i | 0, j0 = j | 0, fx = i - i0, fz = j - j0, o = j0 * W + i0;
    return (height[o] * (1 - fx) + height[o + 1] * fx) * (1 - fz) + (height[o + W] * (1 - fx) + height[o + W + 1] * fx) * fz;
  }
  function normalAt(x, z, out) {
    const e = 0.6;
    const dx = heightAt(x + e, z) - heightAt(x - e, z), dz = heightAt(x, z + e) - heightAt(x, z - e);
    const l = Math.hypot(dx, 2 * e, dz);
    out.set(-dx / l, 2 * e / l, -dz / l);
    return out;
  }
  // masque de surface (0.5 m) : r asphalte, g beton, b terre, a bati
  function surfaceAt(x, z) {
    const i = Math.min(Math.max(((x - X0) * 2) | 0, 0), surface.w - 1), j = Math.min(Math.max(((z - Z0) * 2) | 0, 0), surface.h - 1);
    const o = (j * surface.w + i) * 4, d = surface.data;
    return { asphalt: d[o] / 255, concrete: d[o + 1] / 255, dirt: d[o + 2] / 255 };
  }
  // vegetation (1 m) : r basse, g canopee, b verdure
  function vegAt(x, z) {
    const i = Math.min(Math.max((x - X0) | 0, 0), veg.w - 1), j = Math.min(Math.max((z - Z0) | 0, 0), veg.h - 1);
    const o = (j * veg.w + i) * 4, d = veg.data;
    return { low: d[o] / 255, canopy: d[o + 1] / 255, green: d[o + 2] / 255 };
  }
  const inPlay = (x, z, m = 0) => x > X0 + m && x < -X0 - m && z > Z0 + m && z < -Z0 - m;

  return {
    meta, W, H, X0, Z0, height, mid, far, buildings: bjson.buildings, ...feat, trees,
    heightAt, normalAt, surfaceAt, vegAt, ringAt, inPlay, base: BASE,
  };
}
