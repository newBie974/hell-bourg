// Lieux emblematiques construits a la main : fontaines, monument aux morts « L'Ame de la France »,
// guetali de la Villa Barau, ruines des anciens thermes.
import * as THREE from 'three';
import { rng, hex, shade, cyl, ring, lathe, TAU, SPRITE } from './kit.js';
import { wallLine } from './walls.js';
import { pbr, neutralize } from '../../assets.js';
import { terraceSet } from './life.js';
import { ruinWall, rubble, ruinStair } from './ruins.js';
import { plantingSystem } from './cemetery.js';
import { STAIN, plaqueMesh, placePlaque } from './detail.js';
import { sdfGeometry, triplanarMaterial, sculptMesh } from './sculpt.js';
import { waterRibbons, waterFilm, waterRipples } from './waterfx.js';

const BRONZE = hex('#2f2a22'), PALE = hex('#d6d0bf'), BASALT = hex('#e6e6e6'), CEMENT = hex('#7d7c77');

// silhouette stylisee en bronze (debout ou assise), tournee vers rot
export function figure(kit, x, y, z, rot, { seated = false, winged = false, s = 1 } = {}) {
  const m = kit.M('bronze', x, z), c = BRONZE, c2 = shade(BRONZE, 1.25);
  const fx = Math.sin(rot), fz = Math.cos(rot), rx = Math.cos(rot), rz = -Math.sin(rot), t = [rx, rz];
  let yb = y;
  if (seated) {
    m.box(x + fx * 0.12 * s, y + 0.2 * s, z + fz * 0.12 * s, t, 0.2 * s, 0.2 * s, 0.26 * s, c);
    yb = y + 0.36 * s;
  } else { cyl(m, x, y, z, 0.3 * s, 0.17 * s, 1.15 * s, 8, c); yb = y + 1.15 * s; }
  cyl(m, x, yb, z, 0.18 * s, 0.2 * s, 0.42 * s, 8, c2);
  cyl(m, x, yb + 0.42 * s, z, 0.2 * s, 0.07 * s, 0.1 * s, 8, c2);
  cyl(m, x, yb + 0.5 * s, z, 0.07 * s, 0.11 * s, 0.12 * s, 7, c);
  cyl(m, x, yb + 0.62 * s, z, 0.11 * s, 0.06 * s, 0.12 * s, 7, c);
  // bras : un le long du corps, un leve (palme)
  m.box(x - rx * 0.24 * s, yb + 0.16 * s, z - rz * 0.24 * s, t, 0.045 * s, 0.26 * s, 0.05 * s, c);
  if (!seated) {
    m.box(x + rx * 0.25 * s, yb + 0.62 * s, z + rz * 0.25 * s, t, 0.04 * s, 0.3 * s, 0.045 * s, c);
    m.box(x + rx * 0.25 * s, yb + 1.08 * s, z + rz * 0.25 * s, t, 0.035 * s, 0.2 * s, 0.1 * s, c2);
  } else m.box(x + rx * 0.24 * s, yb + 0.16 * s, z + rz * 0.24 * s, t, 0.045 * s, 0.26 * s, 0.05 * s, c);
  if (winged) for (const k of [-1, 1]) {
    const bx = x - fx * 0.17 * s, bz = z - fz * 0.17 * s, P = (a, h, b) => [bx + rx * a * k * s - fx * b * s, yb + h * s, bz + rz * a * k * s - fz * b * s];
    m.quad(P(0.05, 0.42, 0), P(0.5, 0.75, 0.12), P(0.62, 1.25, 0.2), P(0.1, 0.05, 0.05), c2, [-fx, 0.2, -fz]);
    m.quad(P(0.05, 0.42, 0.01), P(0.5, 0.75, 0.13), P(0.62, 1.25, 0.21), P(0.1, 0.05, 0.06), c, [fx, 0, fz]);
  }
}

// fontaine ronde en basalte : margelle praticable, eau, element central
export function fountain(kit, x, z, R, { h = 0.7, center = 'column' } = {}) {
  const { M, col } = kit, g = kit.ground(x, z, R + 0.2), top = g.hi + h, bot = g.lo - 0.4, n = R > 1.2 ? 20 : 12, wt = Math.min(0.32, R * 0.3), Rn = rng((x * 31 + z * 17) | 0);
  const ms = M('stone', x, z), mm = M('mason', x, z), wy = top - 0.16;
  // Keep n below for collision. Visual wall/lip profiles share 32 radial samples.
  lathe(ms, x, bot, z, [[R - 0.02, 0], [R, 0.03], [R, top - bot - 0.08], [R - 0.02, top - bot]], 32, shade(BASALT, 0.95), { scale: 1.8 });
  lathe(mm, x, top, z, [[R - 0.02, -0.07], [R + 0.015, -0.025], [R + 0.03, 0.015], [R + 0.015, 0.05], [R - wt, 0.05], [R - wt - 0.02, 0.025], [R - wt, -0.04]], 32, shade(CEMENT, 0.8), { scale: 2 });
  lathe(ms, x, top, z, [[R - wt, -0.04], [R - wt, wy - top - 0.36], [R - wt - 0.04, wy - top - 0.4], [0, wy - top - 0.4]], 32, shade(BASALT, 0.65), { scale: 1.8 });
  ring(M('water'), x, wy, z, 0, R - wt, 32, null);
  if (center === 'statue') {
    lathe(ms, x, wy - 0.4, z, [[0.5, 0], [0.5, 0.08], [0.46, 0.12], [0.43, 0.18], [0.40, 0.86], [0.45, 0.92], [0.5, 0.96], [0.5, 1.04], [0.48, 1.06], [0, 1.06]], 24, BASALT, { scale: 1.8 });
    figure(kit, x, wy + 0.66, z, Rn() * TAU, { seated: true, s: 1.15 });
  } else if (center === 'vasque') {
    cyl(ms, x, wy - 0.4, z, 0.2, 0.16, 1.15, 8, BASALT, { scale: 1.8 });
    lathe(mm, x, wy + 0.75, z, [[0.18, 0], [0.28, 0.025], [0.46, 0.085], [0.59, 0.135], [0.61, 0.17], [0.59, 0.19], [0.56, 0.17], [0.43, 0.11], [0.25, 0.06], [0, 0.06]], 32, shade(CEMENT, 0.9), { scale: 2 });
    ring(M('water'), x, wy + 0.89, z, 0, 0.51, 32, null);
    cyl(mm, x, wy + 0.89, z, 0.07, 0.05, 0.3, 6, shade(CEMENT, 0.9));
  } else if (center === 'column') {
    cyl(ms, x, wy - 0.4, z, 0.16, 0.13, 0.95, 8, BASALT, { scale: 1.8 });
    cyl(mm, x, wy + 0.55, z, 0.17, 0.17, 0.06, 8, shade(CEMENT, 0.9));
  }
  for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; col.addSegment(x + Math.cos(a0) * R, z + Math.sin(a0) * R, x + Math.cos(a1) * R, z + Math.sin(a1) * R, bot - 0.5, top + 0.05); }
  col.addPlatform(x - R - 0.1, z - R - 0.1, x + R + 0.1, z + R + 0.1, (px, pz) => { const d = Math.hypot(px - x, pz - z); return d > R + 0.06 ? -Infinity : d >= R - wt - 0.04 ? top + 0.05 : wy - 0.1; });
  if (center !== 'none') kit.solidDisc(x, z, center === 'statue' ? 0.5 : 0.2, bot, wy + 0.6, 6);
  kit.occupy(x, z, R + 0.4);
}

// ---- Fontaine Heva (place du bourg), d'apres photos : bassin rond et bas en blocs de basalte sombre, margelle
// arrondie, eau verdatre ; au centre un socle rond a deux gradins, noir et luisant d'eau, porte la statue de basalte
// (Gilbert Clain) : femme accroupie, genoux hauts et ecartes, mains sur les genoux, longue chevelure epaisse.
// L'eau sourd du socle en filets qui retombent dans le bassin et ruisselle en voile sur les gradins.
const LOWQ = () => !!globalThis.__LOWQ;

// L'Ame de la France (Carlo Sarrabezolles) : femme drapee, debout, les deux bras leves vers le ciel,
// la main droite brandissant une couronne de laurier. Bronze sombre a patine verte, environ 2,9 m.
function ameStatue(kit, x, y, z, rot) {
  const geo = sdfGeometry(({ V, blob, limb, torus, drum }) => {
    drum(V(0, 0, 0), 0.33, 0.1);                                                // terrasse
    limb(V(0, 0.1, 0), V(0, 0.62, 0.0), 0.27, 0.2);                             // bas de la robe evasee
    limb(V(0, 0.62, 0), V(0, 1.08, -0.01), 0.2, 0.185);                         // cuisses sous le drape
    for (let k = 0; k < 11; k++) { const a = k / 11 * Math.PI * 2 + 0.2, w = 0.8 + 0.4 * Math.sin(k * 2.1); limb(V(Math.sin(a) * 0.27, 0.06, Math.cos(a) * 0.26), V(Math.sin(a + 0.25) * 0.165, 1.04, Math.cos(a + 0.25) * 0.15), 0.034 * w, 0.02, { k: 0.016 }); }   // plis du drape
    limb(V(0.06, 0.45, 0.17), V(0.03, 0.9, 0.15), 0.07, 0.05, { k: 0.05 });      // genou droit qui avance sous l'etoffe
    blob(V(0, 1.1, -0.01), 0.19, 0.13, 0.15);                                   // hanches
    torus(V(0, 1.16, -0.01), V(0.1, 1, 0.05), 0.16, 0.022, { k: 0.02 });         // ceinture nouee
    limb(V(0, 1.1, 0), V(0, 1.42, -0.03), 0.155, 0.135);                        // taille
    limb(V(0, 1.4, -0.03), V(0, 1.62, -0.05), 0.15);                            // torse cambre
    for (const k of [-1, 1]) blob(V(0.075 * k, 1.56, 0.085), 0.068, 0.068, 0.06);   // poitrine
    blob(V(0, 1.7, -0.05), 0.2, 0.065, 0.11);                                   // epaules
    limb(V(0, 1.72, -0.05), V(0, 1.84, -0.065), 0.05);                          // cou
    blob(V(0, 1.93, -0.08), 0.082, 0.105, 0.095);                               // tete levee vers le ciel
    blob(V(0, 1.905, -0.01), 0.05, 0.06, 0.04, { k: 0.02 });                    // visage
    limb(V(0, 1.93, 0.02), V(0, 1.9, 0.035), 0.012, 0.016, { k: 0.01 });        // nez
    blob(V(0, 1.96, -0.12), 0.095, 0.1, 0.085);                                 // chignon
    // bras gauche tendu vers le ciel, main ouverte
    limb(V(-0.19, 1.7, -0.05), V(-0.33, 2.0, -0.02), 0.058, 0.05); limb(V(-0.33, 2.0, -0.02), V(-0.43, 2.3, 0.03), 0.046, 0.036); blob(V(-0.45, 2.4, 0.04), 0.04, 0.085, 0.028, { k: 0.02 });
    // bras droit leve, la couronne de laurier tenue haut
    limb(V(0.19, 1.7, -0.05), V(0.33, 2.0, 0.0), 0.058, 0.05); limb(V(0.33, 2.0, 0), V(0.4, 2.3, 0.05), 0.046, 0.036); blob(V(0.405, 2.37, 0.055), 0.042, 0.05, 0.04, { k: 0.02 });
    torus(V(0.44, 2.56, 0.06), V(-0.32, 0.2, 0.92), 0.2, 0.04, { k: 0.012 });
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, c = V(0.44 + Math.cos(a) * 0.2 * 0.95, 2.56 + Math.sin(a) * 0.2, 0.06 + Math.cos(a) * 0.2 * 0.3); blob(c, 0.03, 0.055, 0.03, { k: 0.008 }); }   // feuilles
    // manteau qui tombe des epaules dans le dos, en larges plis
    limb(V(-0.17, 1.66, -0.1), V(-0.22, 0.4, -0.22), 0.05, 0.12); limb(V(0.17, 1.66, -0.1), V(0.22, 0.4, -0.22), 0.05, 0.12); limb(V(0, 1.62, -0.13), V(0, 0.3, -0.24), 0.06, 0.13);
  }, { cell: LOWQ() ? 0.026 : 0.016, grain: 0.0025, k: 0.035 });
  const mat = triplanarMaterial({ texture: 'basalt', tint: 0xb9d8c6, level: 0.3, scale: 1.3, roughness: 0.46, metalness: 0.78, bump: 0.004, env: 1.15 });
  sculptMesh(kit, geo, mat, x, y, z, rot, 1.3, 'ame');
}

function hevaStatue(kit, x, y, z, rot, scale = 1) {
  const geo = sdfGeometry(({ V, blob, limb }) => {
    blob(V(0, 0.09, -0.08), 0.42, 0.14, 0.36);                                    // rocher d'assise
    blob(V(0, 0.3, -0.1), 0.25, 0.2, 0.22);                                       // bassin large
    blob(V(0, 0.48, 0.02), 0.19, 0.17, 0.16);                                     // ventre
    limb(V(0, 0.45, -0.03), V(0, 0.86, -0.02), 0.17, 0.165);                      // buste droit
    blob(V(0, 0.85, -0.01), 0.23, 0.12, 0.15);                                    // thorax
    for (const k of [-1, 1]) {
      blob(V(0.092 * k, 0.75, 0.105), 0.08, 0.09, 0.075, { k: 0.045 });          // poitrine
      blob(V(0.235 * k, 0.92, -0.02), 0.085, 0.075, 0.085);                       // epaule
      limb(V(0.12 * k, 0.3, 0.0), V(0.33 * k, 0.55, 0.2), 0.118, 0.096);          // cuisse relevee, ouverte
      blob(V(0.34 * k, 0.575, 0.22), 0.095, 0.095, 0.095);                        // genou
      limb(V(0.34 * k, 0.55, 0.24), V(0.17 * k, 0.1, 0.34), 0.085, 0.06);         // jambe
      blob(V(0.17 * k, 0.05, 0.4), 0.065, 0.05, 0.12);                            // pied
      limb(V(0.25 * k, 0.9, -0.02), V(0.375 * k, 0.68, 0.08), 0.066, 0.055);      // bras
      limb(V(0.375 * k, 0.68, 0.08), V(0.35 * k, 0.635, 0.24), 0.052, 0.045);     // avant-bras
      blob(V(0.345 * k, 0.66, 0.275), 0.06, 0.034, 0.075, { k: 0.02 });           // main posee sur le genou
      limb(V(0.14 * k, 1.2, 0.0), V(0.21 * k, 0.84, 0.0), 0.078, 0.06);           // chevelure sur les epaules
      limb(V(0.11 * k, 1.12, 0.085), V(0.145 * k, 0.83, 0.105), 0.042, 0.03, { k: 0.018 });   // meches devant
      blob(V(0.07 * k, 1.115, 0.115), 0.04, 0.04, 0.035, { k: 0.03 });            // pommettes
    }
    limb(V(0, 0.95, 0.0), V(0, 1.05, 0.02), 0.07);                                // cou
    blob(V(0, 1.15, 0.04), 0.118, 0.14, 0.125);                                   // tete ronde
    blob(V(0, 1.095, 0.068), 0.098, 0.088, 0.088);                                // bas du visage
    blob(V(0, 1.205, 0.128), 0.095, 0.022, 0.04, { k: 0.018 });                   // arcade marquee
    limb(V(0, 1.19, 0.158), V(0, 1.122, 0.186), 0.016, 0.034, { k: 0.012 });      // nez large
    for (const k of [-1, 1]) blob(V(0.024 * k, 1.118, 0.176), 0.02, 0.016, 0.02, { k: 0.008 });   // ailes du nez
    blob(V(0, 1.086, 0.168), 0.05, 0.016, 0.024, { k: 0.008 });                   // levre superieure
    blob(V(0, 1.06, 0.164), 0.044, 0.018, 0.024, { k: 0.008 });                   // levre inferieure
    blob(V(0, 1.028, 0.118), 0.042, 0.03, 0.036, { k: 0.02 });                    // menton
    for (const k of [-1, 1]) blob(V(0.05 * k, 1.168, 0.178), 0.036, 0.024, 0.03, { cut: true, k: 0.012 });   // orbites
    for (const k of [-1, 1]) blob(V(0.05 * k, 1.163, 0.16), 0.027, 0.015, 0.016, { k: 0.005 });             // paupieres closes, bombees
    blob(V(0, 1.073, 0.195), 0.055, 0.005, 0.02, { cut: true, k: 0.004 });        // fente de la bouche
    blob(V(0, 1.1, 0.185), 0.014, 0.012, 0.012, { cut: true, k: 0.008 });         // sillon sous le nez
    blob(V(0, 1.21, -0.02), 0.168, 0.172, 0.168);                                 // masse de la chevelure
    blob(V(0, 0.8, -0.15), 0.22, 0.42, 0.1);                                      // cheveux longs dans le dos
    for (let i = -4; i <= 4; i++) limb(V(i * 0.045, 1.3 - Math.abs(i) * 0.02, -0.12 + Math.abs(i) * 0.012), V(i * 0.058, 0.46, -0.215 + Math.abs(i) * 0.014), 0.026, 0.02, { k: 0.01 });   // meches du dos
    for (let i = -3; i <= 3; i++) { if (!i) continue; const a = i * 0.45; limb(V(Math.sin(a) * 0.04, 1.375, 0.0), V(Math.sin(a) * 0.165, 1.25, 0.09 * Math.cos(a) + 0.02), 0.024, 0.02, { k: 0.01 }); }   // raie et meches du front
    blob(V(0.135, 1.285, 0.09), 0.036, 0.036, 0.022, { k: 0.008 });               // fleur dans les cheveux
    for (let q = 0; q < 5; q++) { const a = q / 5 * 6.283; blob(V(0.135 + Math.cos(a) * 0.035, 1.285 + Math.sin(a) * 0.035, 0.1), 0.02, 0.02, 0.012, { k: 0.006 }); }
  }, { cell: LOWQ() ? 0.02 : 0.0115, grain: 0.0032, k: 0.03 });
  const mat = triplanarMaterial({ texture: 'basalt_dark', level: 0.2, scale: 2.2, roughness: 0.82, wet: [0.2, 0.7], bump: 0.01, env: 0.9 });
  sculptMesh(kit, geo, mat, x, y, z, rot, scale, 'heva');
  return mat;
}

export function hevaFountain(kit, x, z, face) {
  const { M, col } = kit, R = 1.9, wt = 0.34, h = 0.58, g = kit.ground(x, z, R + 0.3), top = g.hi + h, bot = g.lo - 0.4, wy = top - 0.17, Rn = rng(77), scene = kit.ctx.scene;
  const ms = M('stone', x, z), mm = M('mason', x, z);
  // paroi : assises de blocs de basalte sombre (texture continue sur le pourtour), pied noirci et verdi par les
  // eclaboussures, trainees claires de calcaire sous la margelle. Couleurs par sommet => degrades doux.
  { const NS = 96, rr = R, ph = [Rn() * 9, Rn() * 9, Rn() * 9], f = [], lt = [], dk = [];
    for (let k = 0; k < NS; k++) { const a = k / NS * TAU; f.push(0.82 + 0.05 * Math.sin(a * 5 + ph[0]) + 0.04 * Math.sin(a * 13 + ph[1]) + 0.03 * Math.sin(a * 31 + ph[2]) + (Rn() - 0.5) * 0.05); lt.push(Rn() < 0.25 ? 0.05 + Rn() * 0.14 : 0); dk.push(Rn() < 0.3 ? 0.08 + Rn() * 0.14 : 0); }
    const ys = [[bot, 0.03], [g.hi + 0.02, 0.03], [g.hi + 0.2, 0.012], [top - 0.22, 0], [top - 0.1, 0]], k0 = ms.p.length / 3;
    for (let k = 0; k <= NS; k++) {
      const a = k / NS * TAU, q = k % NS, cx = Math.cos(a), sz = Math.sin(a);
      ys.forEach(([yy, o], r) => {
        let v = f[q]; if (r < 2) v *= 0.62 - dk[q]; else if (r === 2) v = v * 0.85 - dk[q] * 0.7; else if (r === 3) v = v + lt[q] * 0.5 - dk[q] * 0.3; else v = v * 0.95 + lt[q];
        const gr = r < 3 ? 1.1 : 1, bl = r < 3 ? 0.84 : 1;
        ms._v([x + cx * (rr + o), yy, z + sz * (rr + o)], [cx, 0, sz], a * rr / 1.35, yy / 1.35, { r: 0.9 * v, g: 0.9 * v * gr, b: 0.92 * v * bl });
      });
    }
    const nr = ys.length;
    for (let k = 0; k < NS; k++) for (let r = 0; r < nr - 1; r++) { const A = k0 + k * nr + r, B = k0 + (k + 1) * nr + r; ms.i.push(A, A + 1, B + 1, A, B + 1, B); }
  }
  // margelle : blocs tailles a bord arrondi (boudin), texture enroulee => joints rayonnants
  { const prof = [[R, -0.1, 1, 0], [R + 0.035, -0.09, 0.8, -0.6], [R + 0.055, -0.055, 1, 0], [R + 0.05, -0.02, 0.8, 0.6], [R + 0.025, 0, 0.2, 1], [R - wt + 0.02, 0, 0, 1], [R - wt, -0.015, -0.7, 0.7], [R - wt, -0.2, -1, 0]], NS = 96, k0 = ms.p.length / 3, np = prof.length;
    let v = 0; const vs = prof.map((p, i) => { if (i) v += Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]); return v; });
    for (let k = 0; k <= NS; k++) { const a = k / NS * TAU, cx = Math.cos(a), sz = Math.sin(a), q = k % NS, tone = 0.86 + 0.1 * Math.sin(q * 1.7) * Math.sin(q * 0.53 + 1) + (q % 7 === 0 ? -0.06 : 0);
      prof.forEach(([r, y, nr2, ny], i) => { const l = Math.hypot(nr2, ny); ms._v([x + cx * r, top + y, z + sz * r], [cx * nr2 / l, ny / l, sz * nr2 / l], a * (R - wt / 2) / 0.95, vs[i] / 0.95 + 0.3, shade(BASALT, tone * (i === np - 1 ? 0.6 : 1))); }); }
    for (let k = 0; k < NS; k++) for (let i = 0; i < np - 1; i++) { const A = k0 + k * np + i, B = A + np; ms.i.push(A, A + 1, B + 1, A, B + 1, B); }
  }
  // cuve : enduit noirci d'algues sous l'eau ; eau sombre et verdatre
  lathe(mm, x, top, z, [[R - wt, -0.2], [R - wt, wy - top - 0.4], [0, wy - top - 0.4]], 48, shade(hex('#39452f'), 0.55), { scale: 1.6 });
  lathe(mm, x, wy, z, [[R - wt - 0.004, -0.06], [R - wt - 0.004, 0.05]], 48, shade(hex('#2c3a22'), 0.6), { scale: 1.6 });   // lisere d'algues a fleur d'eau
  ring(M('waterGreen'), x, wy, z, 0, R - wt, 48, null);
  // socle a deux gradins (meme basalte que la statue, entierement mouille) + statue
  const sy = wy - 0.4, T1 = 0.6, T2 = 0.92, R1 = 0.8, R2 = 0.52;
  { const pts = [[0.0, 0], [R1 + 0.02, 0], [R1 + 0.02, T1 - 0.1], [R1, T1 - 0.03], [R1 - 0.04, T1], [R2 + 0.03, T1 + 0.005], [R2 + 0.02, T2 - 0.08], [R2, T2 - 0.025], [R2 - 0.035, T2], [0, T2 + 0.01]].map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(pts, 48); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(0.85), 3));
    sculptMesh(kit, geo, triplanarMaterial({ texture: 'basalt_dark', level: 0.17, scale: 1.7, roughness: 0.8, wet: [50, 51], bump: 0.012, env: 0.9 }), x, sy, z, 0, 1, 'heva-socle'); }
  hevaStatue(kit, x, sy + T2 - 0.01, z, Math.atan2(face[0], face[1]), 1.02);
  // eau vive : filets qui sourdent du gradin haut et retombent dans le bassin, voile sur les gradins, rides aux impacts
  { const jets = [], src = [], nj = LOWQ() ? 6 : 9;
    for (let k = 0; k < nj; k++) { const a = k / nj * TAU + 0.35, dr = 0.62 + Rn() * 0.12, vy = 0.42 + Rn() * 0.12; jets.push({ a, r0: R2 + 0.01, dr, y0: T2 - 0.4 - 0.05, vy, g: vy + T2 - 0.4 - 0.05 + 0.03, w: 0.8 + Rn() * 0.5 }); src.push([Math.cos(a) * (R2 + 0.01 + dr), Math.sin(a) * (R2 + 0.01 + dr), 0.7 + Rn() * 0.4]); }
    const rib = waterRibbons(jets, { seg: LOWQ() ? 10 : 18 }); rib.position.set(x, wy, z); scene.add(rib);
    if (!LOWQ()) {
      const film = waterFilm([[R2 - 0.03, T2 + 0.004], [R2 + 0.003, T2 - 0.025], [R2 + 0.023, T2 - 0.08], [R2 + 0.033, T1 + 0.012], [R1 - 0.04, T1 + 0.006], [R1 + 0.003, T1 - 0.03], [R1 + 0.023, T1 - 0.1], [R1 + 0.023, 0.4]], { strength: 0.34 }); film.position.set(x, sy, z); scene.add(film);
      for (let k = 0; k < 5; k++) { const a = Rn() * TAU; src.push([Math.cos(a) * (R1 + 0.03), Math.sin(a) * (R1 + 0.03), 0.35]); }
      const rip = waterRipples(R - wt - 0.01, src, { ri: R1 + 0.02 }); rip.position.set(x, wy + 0.004, z); scene.add(rip);
    } }
  // pied : aureole humide sur le dallage, mousse dans l'angle
  for (let k = 0; k < 16; k++) { const a = Rn() * TAU, d = R + 0.1 + Rn() * 0.16, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; kit.stain(px, pz, 0.12 + Rn() * 0.2, 0.08 + Rn() * 0.1, a + 1.57, STAIN.grime, hex('#27381a'), { n: 1, lift: 0.034 }); }
  kit.stain(x, z, R + 1.25, R + 1.25, Rn() * 3, STAIN.ring, hex('#0b0d0c'), { n: 6, lift: 0.032 });
  // cordon de galets ronds au sol
  { const n = 132, geo = new THREE.SphereGeometry(1, 10, 7), mat = new THREE.MeshStandardMaterial({ color: 0x5f5e5a, roughness: 0.9 }), im = new THREE.InstancedMesh(geo, mat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let k = 0; k < n; k++) { const a = k / n * TAU, rr = R + 0.52 + (Rn() - 0.5) * 0.04, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, s = 0.042 + Rn() * 0.018; im.setMatrixAt(k, m4.compose(v.set(px, kit.H(px, pz) + 0.02, pz), q, sc.set(s, s * 0.6, s * 1.15))); }
    im.castShadow = true; im.receiveShadow = true; im.name = 'props:galets'; scene.add(im); }
  const nc = 20;
  for (let i = 0; i < nc; i++) { const a0 = i / nc * TAU, a1 = (i + 1) / nc * TAU; col.addSegment(x + Math.cos(a0) * R, z + Math.sin(a0) * R, x + Math.cos(a1) * R, z + Math.sin(a1) * R, bot - 0.5, top + 0.02); }
  col.addPlatform(x - R - 0.1, z - R - 0.1, x + R + 0.1, z + R + 0.1, (px, pz) => { const d = Math.hypot(px - x, pz - z); return d > R + 0.06 ? -Infinity : d >= R - wt - 0.02 ? top + 0.01 : d < R2 ? sy + T2 : d < R1 ? sy + T1 : wy - 0.12; });
  kit.solidDisc(x, z, 0.4, bot, sy + T2 + 1.25, 8);
  kit.occupy(x, z, R + 0.7);
}

export function hevaSquare(kit, x, z) {
  const R = rng(1234), r = 8.5, road = kit.nearRoad(x, z, true, 60);
  let fx = 0, fz = 1; if (road && road.d > 0.1) { fx = (road.qx - x) / road.d; fz = (road.qz - z) / road.d; }
  // dallage de basalte sombre, dalles irregulieres
  kit.groundPatch('paving', x - r, z - r, x + r, z + r, (px, pz) => Math.hypot(px - x, pz - z) < r * 1.15 && Math.max(Math.abs(px - x), Math.abs(pz - z)) < r - 0.2 && !kit.asphalt(px, pz, 0.5) && !kit.inBuilding(px, pz, 0.15), () => shade(hex('#ffffff'), 0.5 + R() * 0.16), 0.025, 0.9, 1.5);
  hevaFountain(kit, x, z, [fx, fz]);
  // abords : fanjans, arbustes tailles jaune-vert, banc, jardiniere de pierre
  const spots = kit.ctx.floraSpots || (kit.ctx.floraSpots = []), ok = (px, pz) => !kit.asphalt(px, pz, 0.3) && !kit.inBuilding(px, pz, 0.8) && !kit.occupied(px, pz, 0.6);
  const sx = -fz, sz = fx, at = (a, b) => [x + sx * a - fx * b, z + sz * a - fz * b];
  for (const [a, b, kind, h] of [[-3.6, 2.6, 'fanjan', 3.4], [4.4, 3.4, 'fanjan', 2.8], [-3.2, -0.6, 'dore', 1.1], [3.4, 0.4, 'dore', 1.25], [2.4, 3.6, 'dore', 1.0], [-5.2, 3.2, 'dore', 0.95]]) {
    const [px, pz] = at(a, b); if (!ok(px, pz)) continue; spots.push({ kind, x: px, z: pz, h }); kit.occupy(px, pz, 0.8);
  }
  { const [px, pz] = at(-5.4, -1.6); if (ok(px, pz)) { const y = kit.H(px, pz), rot = Math.atan2(sx, sz); kit.bench(px, y - 0.02, pz, rot); kit.solidBox(px, pz, Math.cos(rot), -Math.sin(rot), 0.58, 0.25, y - 0.4, y + 0.45); kit.occupy(px, pz, 1.3); } }
  for (const [a, b, ra] of [[5.9, 1.2, -1], [-5.6, 1.4, 0]]) { const [px, pz] = at(a, b); if (!ok(px, pz) || kit.asphalt(px, pz, 0.1)) continue; const y = kit.H(px, pz), dxp = x - px, dzp = z - pz, rot = Math.atan2(dxp, dzp); kit.bench(px, y - 0.02, pz, rot, 7); kit.solidBox(px, pz, Math.cos(rot), -Math.sin(rot), 0.58, 0.25, y - 0.4, y + 0.45); kit.occupy(px, pz, 1.3); void ra; }
  // salissures du dallage : traces sombres, mousse dans les joints a l'ombre
  { const Rs = rng(808); for (let k = 0; k < 22; k++) { const a = Rs() * TAU, d = 2.6 + Rs() * 5.4, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (kit.paved(px, pz, 0.15) || kit.inBuilding(px, pz, 0.3)) continue; const sz2 = 0.5 + Rs() * 1.3; kit.stain(px, pz, sz2, sz2 * (0.6 + Rs() * 0.6), Rs() * 3, Rs() < 0.75 ? STAIN.grime : STAIN.blob, Rs() < 0.3 ? hex('#161a12') : hex('#15120f'), { n: 2, lift: 0.03 }); } }
  // terrasse du restaurant voisin : gueridons et parasols jaunes au fond de la place (photos)
  { const Rt = rng(5151), yellow = hex('#e0b428');
    for (const [a, b] of [[-2.6, 4.9], [-0.2, 5.6], [2.3, 5.0], [0.9, 7.4], [-1.9, 7.3]]) {
      const [px, pz] = at(a, b); if (!ok(px, pz) || kit.occupied(px, pz, 1.0) || kit.inBuilding(px, pz, 1.1)) continue;
      const gg = kit.ground(px, pz, 0.8); if (gg.hi - gg.lo > 0.25) continue;
      terraceSet(kit, px, pz, Rt, Rt() < 0.8, yellow);
    } }
  { const [px, pz] = at(3.9, -2.3); if (ok(px, pz)) { const y = kit.H(px, pz); kit.M('stone', px, pz).box(px, y + 0.22, pz, [sx, sz], 0.42, 0.26, 0.42, shade(BASALT, 0.8), 1.4); kit.solidBox(px, pz, sx, sz, 0.42, 0.42, y - 0.3, y + 0.48); spots.push({ kind: 'dore', x: px, z: pz, h: 0.75 }); kit.occupy(px, pz, 0.9); } }
}

// Monument aux morts « L'Ame de la France » : figure ailee en bronze sur un fut de pierre claire
export function memorial(kit, x, z) {
  const { M, H } = kit, r = kit.nearRoad(x, z, true, 80);
  let fx = 0, fz = 1; if (r && r.d > 0.1) { fx = (r.qx - x) / r.d; fz = (r.qz - z) / r.d; }
  const rot = Math.atan2(fx, fz), t = [Math.cos(rot), -Math.sin(rot)], g = kit.ground(x, z, 3.4), y0 = g.hi, R = rng(1930);
  const ms = M('stone', x, z), mm = M('mason', x, z);
  // entourage bas + parterre de scorie
  const hs = 3.3;
  // chaque pan descend sous le terrain le plus bas de son emprise (jupe) : aucun angle ne decolle sur la pente
  const footOf = (cx, cz, tt, half) => { let lo = 1e9; for (let q = -half; q <= half + 0.01; q += 0.4) for (const o of [-0.2, 0.2]) lo = Math.min(lo, H(cx + tt[0] * q - tt[1] * o, cz + tt[1] * q + tt[0] * o)); return lo - 0.6; };
  for (const [a, b, along] of [[0, hs, true], [0, -hs, true], [hs, 0, false], [-hs, 0, false]]) {
    const cx = x + t[0] * a + fx * b, cz = z + t[1] * a + fz * b, tt = along ? t : [fx, fz];
    if (b === hs) { for (const k of [-1, 1]) { const px = cx + t[0] * 2.1 * k, pz = cz + t[1] * 2.1 * k, lo = footOf(px, pz, tt, 1.2); ms.box(px, (y0 + 0.3 + lo) / 2, pz, tt, 1.2, (y0 + 0.3 - lo) / 2, 0.16, BASALT, 1.8); } }   // ouverture cote rue
    else { const lo = footOf(cx, cz, tt, hs + 0.16); ms.box(cx, (y0 + 0.3 + lo) / 2, cz, tt, hs + 0.16, (y0 + 0.3 - lo) / 2, 0.16, BASALT, 1.8); }
    if (b !== hs) kit.solidBox(cx, cz, tt[0], tt[1], hs + 0.16, 0.16, g.lo - 1.6, y0 + 0.3);
  }
  kit.groundPatch('gravel', x - hs * 1.5, z - hs * 1.5, x + hs * 1.5, z + hs * 1.5, (px, pz) => Math.abs((px - x) * t[0] + (pz - z) * t[1]) < hs && Math.abs((px - x) * fx + (pz - z) * fz) < hs, () => shade(hex('#5f3c33'), 0.9 + R() * 0.2), 0.04, 0.7);
  // emmarchement de basalte
  let y = y0;
  for (const s of [2.15, 1.85, 1.55, 1.25]) { ms.box(x, (y + 0.17 + g.lo - 0.2) / 2, z, t, s, (y + 0.17 - g.lo + 0.2) / 2, s, shade(BASALT, 0.9), 1.8); kit.solidBox(x, z, t[0], t[1], s, s, g.lo - 0.5, y + 0.17); y += 0.17; }
  // fut de pierre claire, corniche, plaque vierge
  // socle haut en pierre de taille grise (assises visibles), base et corniche moulurees, plaque de marbre clair
  const GS = hex('#a09e98'), top = y + 2.95;
  mm.box(x, y + 0.14, z, t, 0.86, 0.14, 0.86, shade(GS, 0.82), 1); mm.box(x, y + 0.34, z, t, 0.76, 0.06, 0.76, shade(GS, 0.9), 1);
  for (let k = 0; k < 6; k++) { const y0c = y + 0.4 + k * 0.38, w = 0.66 - k * 0.012; mm.box(x, y0c + 0.19, z, t, w, 0.186, w, shade(GS, 0.86 + ((k * 7) % 3) * 0.07), 1); }
  mm.box(x, y + 2.72, z, t, 0.68, 0.04, 0.68, shade(GS, 0.95), 1); mm.box(x, y + 2.82, z, t, 0.76, 0.06, 0.76, shade(GS, 0.85), 1); mm.box(x, y + 2.915, z, t, 0.7, 0.035, 0.7, shade(GS, 0.92), 1);
  placePlaque(kit.ctx.scene, plaqueMesh(0.8, 0.72, [{ t: 'LA COMMUNE', size: 46 }, { t: 'DE SALAZIE', size: 46 }, { t: 'À SES ENFANTS', size: 40, bold: false }, { t: 'MORTS', size: 58, gold: true }, { t: 'POUR LA FRANCE', size: 52, gold: true }], { style: 'marble', seed: 30 }), x + fx * 0.672, y + 1.45, z + fz * 0.672, fx, fz);
  kit.solidBox(x, z, t[0], t[1], 0.8, 0.8, y, top);
  ameStatue(kit, x, top, z, rot);
  // massifs d'oeillets d'Inde : touffes en volume (feuillage + capitules), plantees en bordure
  { const ps = plantingSystem(), cols = ['#e58a1c', '#f0a524', '#d9641a', '#f2c230', '#c9421c'].map(hex);
    for (let k = 0; k < 170; k++) {
      const a = (R() - 0.5) * 2 * (hs - 0.35), b = (R() - 0.5) * 2 * (hs - 0.35); if (Math.max(Math.abs(a), Math.abs(b)) < 2.25 || (b > hs - 1.2 && Math.abs(a) < 1.1)) continue;
      const px = x + t[0] * a + fx * b, pz = z + t[1] * a + fz * b;
      ps.add(px, H(px, pz) + 0.03, pz, 0.6 + R() * 0.4, R() * TAU, R() < 0.8 ? 0 : 1, cols[(R() * cols.length) | 0], shade(hex('#ffffff'), 0.8 + R() * 0.4), R() < 0.9);
    }
    ps.build(kit.ctx.scene); }
  // petit pupitre de basalte a plaque de bronze, au bord de l'entree (remplace le grand panneau de bois)
  { const px = x + fx * (hs + 0.55) + t[0] * 1.55, pz = z + fz * (hs + 0.55) + t[1] * 1.55, gy = H(px, pz);
    ms.box(px, gy + 0.2, pz, t, 0.2, 0.42, 0.13, shade(BASALT, 0.85), 1.2);
    const P = (a, b, yy) => [px + t[0] * a + fx * b, gy + yy, pz + t[1] * a + fz * b];
    mm.quad(P(-0.24, 0.17, 0.6), P(0.24, 0.17, 0.6), P(0.24, -0.15, 0.82), P(-0.24, -0.15, 0.82), shade(CEMENT, 0.7), [fx, 1, fz], 1);
    for (const k of [-1, 1]) mm.tri(P(0.24 * k, 0.17, 0.6), P(0.24 * k, -0.15, 0.82), P(0.24 * k, -0.15, 0.6), shade(CEMENT, 0.6), [t[0] * k, 0, t[1] * k], 1);
    mm.quad(P(-0.24, -0.15, 0.6), P(0.24, -0.15, 0.6), P(0.24, -0.15, 0.82), P(-0.24, -0.15, 0.82), shade(CEMENT, 0.6), [-fx, 0, -fz], 1);
    const c = P(0, 0.016, 0.716); placePlaque(kit.ctx.scene, plaqueMesh(0.4, 0.3, [{ t: 'L\u2019Âme de la France', size: 60 }, { t: 'Monument aux morts', size: 40, bold: false, italic: true }], { seed: 12 }), c[0] + fx * 0.006, c[1] + 0.006, c[2] + fz * 0.006, fx, fz, -Math.atan2(0.32, 0.22));
    kit.solidBox(px, pz, t[0], t[1], 0.24, 0.17, gy - 0.4, gy + 0.72); kit.occupy(px, pz, 0.6); }
  kit.occupy(x, z, 4.5);
  return { x: x + fx * (hs + 1.2) + t[0] * 2.6, z: z + fz * (hs + 1.2) + t[1] * 2.6, nx: fx, nz: fz };
}

// Villa Marthe : portail sur rue a deux piliers de basalte appareille, grille de fer, muret a grille de part et d'autre,
// petite terrasse dallee et ses tables. L'emprise OSM colle la facade a la chaussee : le portail est donc pose
// dans le prolongement de la maison, le long de la rue.
export function villaMarthePortal(kit, B) {
  const { M, H } = kit, poly = B.b ? B.b.p : B.p;
  let cx = 0, cz = 0; for (const p of poly) { cx += p[0] / poly.length; cz += p[1] / poly.length; }
  const r = kit.nearRoad(cx, cz, true, 40); if (!r) return null;
  const side = (cx - r.qx) * -r.tz + (cz - r.qz) * r.tx > 0 ? 1 : -1, nx = -r.tz * side, nz = r.tx * side, tx = r.tx, tz = r.tz;
  let s0 = 1e9, s1 = -1e9; for (const p of poly) { const q = (p[0] - r.qx) * tx + (p[1] - r.qz) * tz; s0 = Math.min(s0, q); s1 = Math.max(s1, q); }
  const o = r.w / 2 + 0.7, at = (s, d = 0) => [r.qx + tx * s + nx * (o + d), r.qz + tz * s + nz * (o + d)];
  const free = (s) => { for (let k = -3.4; k <= 3.4; k += 0.85) { const [x, z] = at(s + k); if (kit.inBuilding(x, z, 0.5) || kit.asphalt(x, z, 0.25)) return false; } const a = at(s - 3), b = at(s + 3); return Math.abs(H(a[0], a[1]) - H(b[0], b[1])) < 1.4; };
  let sc = null; for (const c of [s1 + 4.2, s0 - 4.2, s1 + 6, s0 - 6, s1 + 8, s0 - 8]) if (free(c)) { sc = c; break; }
  if (sc === null) return null;
  const dir = sc > s1 ? 1 : -1, half = 1.42, ms = M('stone', ...at(sc)), mm = M('mason', ...at(sc)), mp = M('paint', ...at(sc)), GR = hex('#22302a');
  // piliers : assises de basalte taille, chapiteau mouluré, pointe de diamant
  for (const k of [-1, 1]) {
    const [px, pz] = at(sc + k * half), g = kit.ground(px, pz, 0.35), hh = 2.25, n = 7, top = g.hi + hh;
    ms.box(px, (g.hi + g.lo - 0.3) / 2, pz, [tx, tz], 0.3, (g.hi - g.lo + 0.3) / 2 + 0.01, 0.3, shade(BASALT, 0.8), 1.2);
    for (let c = 0; c < n; c++) { const y0 = g.hi + hh * c / n, w = 0.27 - (c % 2) * 0.008; ms.box(px, y0 + hh / n / 2, pz, [tx, tz], w, hh / n / 2 - 0.006, w, shade(BASALT, 0.92 + ((c * 5 + (k > 0 ? 2 : 0)) % 4) * 0.07), 1.1); }
    const cap = shade(CEMENT, 1.05);
    mm.box(px, top + 0.035, pz, [tx, tz], 0.33, 0.035, 0.33, cap, 1); mm.box(px, top + 0.095, pz, [tx, tz], 0.29, 0.03, 0.29, shade(cap, 0.92), 1);
    const P = (a, b, y) => [px + tx * a + nx * b, top + y, pz + tz * a + nz * b];
    for (const [a, b, c, hint] of [[[-1, -1], [1, -1], 0, [-nx, 0.6, -nz]], [[1, -1], [1, 1], 0, [tx, 0.6, tz]], [[1, 1], [-1, 1], 0, [nx, 0.6, nz]], [[-1, 1], [-1, -1], 0, [-tx, 0.6, -tz]]]) mm.tri(P(a[0] * 0.27, a[1] * 0.27, 0.125), P(b[0] * 0.27, b[1] * 0.27, 0.125), P(0, 0, 0.32), shade(cap, 0.96), hint, 1);
    kit.solidBox(px, pz, tx, tz, 0.3, 0.3, g.lo - 0.5, top + 0.12);
    // muret bas et grille a barreaux de part et d'autre
    const a0 = at(sc + k * (half + 0.3)), a1 = at(sc + k * (half + 0.3 + (k === dir ? 4.5 : Math.max(1.2, Math.min(4.5, Math.abs(sc - (dir > 0 ? s1 : s0)) - half - 0.6)))));
    if (kit.inBuilding(a1[0], a1[1], 0.2)) continue;
    try { wallLine(kit, [a0, a1], 'stone', { h: 0.75, seed: 1500 + k }); } catch (e) { /* ignore */ }
    const L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), nb = Math.round(L / 0.13);
    for (let i = 0; i <= nb; i++) {
      const bx = a0[0] + (a1[0] - a0[0]) * i / nb, bz = a0[1] + (a1[1] - a0[1]) * i / nb, y = H(bx, bz) + 0.8;
      mp.box(bx, y + 0.45, bz, [tx, tz], 0.009, 0.45, 0.009, GR);
      if (i % 2 === 0) mp.tri([bx - tx * 0.02, y + 0.9, bz - tz * 0.02], [bx + tx * 0.02, y + 0.9, bz + tz * 0.02], [bx, y + 1.0, bz], GR, [nx, 0, nz]);
    }
    for (const yy of [0.9, 1.6]) { const y0 = H(a0[0], a0[1]) + yy, y1 = H(a1[0], a1[1]) + yy; for (const s of [1, -1]) mp.quad([a0[0], y0 - 0.018, a0[1]], [a1[0], y1 - 0.018, a1[1]], [a1[0], y1 + 0.018, a1[1]], [a0[0], y0 + 0.018, a0[1]], GR, [nx * s, 0, nz * s]); }
  }
  // grille a deux vantaux, entrouverte (modele de fer forge)
  { const [gx, gz] = at(sc), y = H(gx, gz); kit.inst('large_iron_gate', gx, y - 0.02, gz, Math.atan2(tx, tz) + Math.PI / 2, [0.74, 0.7, 0.74]);
    kit.col.addSegment(...at(sc - half + 0.3), ...at(sc + half - 0.3), y - 0.5, y + 2.0); }
  // terrasse dallee derriere le portail et tables
  { const c = at(sc, 3.3), R = rng(4141), w = 3.6, d = 2.4;
    kit.groundPatch('paving', c[0] - 5, c[1] - 5, c[0] + 5, c[1] + 5, (px, pz) => { const a = (px - c[0]) * tx + (pz - c[1]) * tz, b = (px - c[0]) * nx + (pz - c[1]) * nz; return Math.abs(a) < w && Math.abs(b) < d + 0.6 && !kit.inBuilding(px, pz, 0.1) && !kit.asphalt(px, pz, 0.4); }, () => shade(hex('#ffffff'), 0.55 + R() * 0.15), 0.03, 0.8, 1.5);
    for (const [a, b] of [[-2.1, 0.3], [0.3, 0.9], [2.3, 0.1]]) {
      const x = c[0] + tx * a + nx * b, z = c[1] + tz * a + nz * b, g = kit.ground(x, z, 0.8);
      if (g.hi - g.lo > 0.3 || kit.inBuilding(x, z, 0.8) || kit.occupied(x, z, 0.9)) continue;
      terraceSet(kit, x, z, R, true);
    } }
  kit.occupy(...at(sc), 3);
  return { x: at(sc)[0], z: at(sc)[1] };
}

// Guetali : petit kiosque creole perche sur le mur de jardin, d'ou l'on regardait la rue
// Guetali de la villa Barau, d'apres photos : kiosque rectangulaire pose a l'angle du mur de la propriete.
// De bas en haut : mur de moellons de basalte moussus, etage de crepi gris encadre de piliers de pierre de taille a chapiteau,
// pavillon de bois blanc aux panneaux ajoures (claustras), large baie cote rue frangee de lambrequins,
// toit bas a quatre pans en zinc gris-bleu borde de lambrequins blancs, epi de faitage ; grille de fer vert sombre sur le mur.
function fretMaterial() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 64 + 32, y = j * 64 + 32;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.ellipse(x + Math.cos(a) * 15, y + Math.sin(a) * 15, 12, 6.5, a, 0, 7); g.fill(); }   // quadrilobe
    hole(x, y, 5); hole(i * 64, j * 64, 9); hole(i * 64 + 32, j * 64, 4); hole(i * 64, j * 64 + 32, 4);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.7 });
}

export function guetali(kit, poly) {
  const { M, H } = kit;
  let x = 0, z = 0; for (const p of poly) { x += p[0] / poly.length; z += p[1] / poly.length; }
  const r = kit.nearRoad(x, z, true, 60);
  let fx = 0, fz = -1; if (r && r.d > 0.1) { fx = (r.qx - x) / r.d; fz = (r.qz - z) / r.d; }
  const t = [-fz, fx], hw = 1.85, hd = 1.6, g = kit.ground(x, z, 2.4), W = hex('#f4f2ea'), ZINC = hex('#8ea2b3');
  const street = H(x + fx * (hd + 0.8), z + fz * (hd + 0.8)), yB = Math.max(g.hi + 0.25, street + 1.2), floor = yB + 1.3;
  const P = (a, b, y) => [x + t[0] * a + fx * b, y, z + t[1] * a + fz * b];
  if (!kit.mats.fret) kit.mats.fret = fretMaterial();
  const ms = M('mossy', x, z), mst = M('stone', x, z), mm = M('mason', x, z), mp = M('paint', x, z), mw = M('wood', x, z), mf = M('fret', x, z);
  // 1. soubassement de moellons moussus
  ms.box(x, (yB + g.lo - 0.5) / 2, z, t, hw + 0.12, (yB - g.lo + 0.5) / 2, hd + 0.12, hex('#ffffff'), 1.6);
  // 2. etage de crepi gris : panneaux encadres d'un bandeau clair, piliers de pierre de taille, chapiteaux
  mm.box(x, (yB + floor) / 2, z, t, hw - 0.02, (floor - yB) / 2, hd - 0.02, shade(hex('#b4b3ad'), 1), 0.7);
  const band = hex('#dedbd0');
  for (const [a, b, tt, half] of [[0, hd, t, hw], [0, -hd, t, hw], [hw, 0, [fx, fz], hd], [-hw, 0, [fx, fz], hd]]) {
    const c = P(a, b, 0), nx = Math.sign(a) * t[0] + Math.sign(b) * fx, nz = Math.sign(a) * t[1] + Math.sign(b) * fz, ox = c[0] + nx * 0.005, oz = c[2] + nz * 0.005;
    for (const yy of [yB + 0.13, floor - 0.13]) mm.box(ox, yy, oz, tt, half - 0.34, 0.035, 0.02, band, 0.7);
    for (const k of [-1, 1]) mm.box(ox + tt[0] * (half - 0.37) * k, (yB + floor) / 2, oz + tt[1] * (half - 0.37) * k, tt, 0.035, (floor - yB) / 2 - 0.1, 0.02, band, 0.7);
  }
  for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
    const c = P(a, b, 0);
    for (let k = 0; k < 4; k++) { const y0 = yB + (floor - yB) * k / 4, hh = (floor - yB) / 8; mst.box(c[0], y0 + hh, c[2], t, 0.19 - (k % 2) * 0.012, hh - 0.008, 0.19 - (k % 2) * 0.012, shade(BASALT, 1.25 + (k % 2) * 0.12), 0.9); }
    mm.box(c[0], floor + 0.035, c[2], t, 0.25, 0.035, 0.25, shade(hex('#77756f'), 1), 1); mm.box(c[0], floor + 0.1, c[2], t, 0.21, 0.03, 0.21, shade(hex('#77756f'), 0.9), 1);
  }
  mm.box(x, floor + 0.02, z, t, hw + 0.04, 0.03, hd + 0.04, shade(hex('#8a8883'), 0.9), 1);
  const floorY = floor + 0.05, eave = floorY + 2.15;
  kit.solidBox(x, z, t[0], t[1], hw + 0.1, hd + 0.1, g.lo - 0.8, floorY);
  // 3. pavillon de bois blanc : soubassement de planches, panneaux ajoures, baie ouverte cote rue
  const ew = hw - 0.14, ed = hd - 0.14;
  for (const [a, b] of [[-ew, -ed], [ew, -ed], [ew, ed], [-ew, ed]]) { const c = P(a, b, 0); mp.box(c[0], (floorY + eave) / 2, c[2], t, 0.06, (eave - floorY) / 2, 0.06, W); }
  const sides = [[0, -ed, t, ew, false, [-fx, -fz]], [ew, 0, [fx, fz], ed, false, t], [-ew, 0, [fx, fz], ed, false, [-t[0], -t[1]]], [0, ed, t, ew, true, [fx, fz]]];
  for (const [a, b, tt, half, open, nrm] of sides) {
    const c = P(a, b, 0), Q = (s, y) => [c[0] + tt[0] * s, y, c[2] + tt[1] * s];
    mp.box(c[0], eave - 0.06, c[2], tt, half, 0.06, 0.05, W);                                        // sabliere
    if (open) {
      // baie cote rue : allege basse, frange de lambrequin et consoles d'angle
      mw.box(c[0], floorY + 0.14, c[2], tt, half, 0.14, 0.03, W, 0.5);
      M('lace', x, z).quadUV(Q(-half, eave - 0.36), Q(half, eave - 0.36), Q(half, eave - 0.1), Q(-half, eave - 0.1), [0, 0], [half * 2 / 0.6, 0], [half * 2 / 0.6, 1], [0, 1], W, [nrm[0], 0, nrm[1]]);
      for (const k of [-1, 1]) mf.quadUV(Q(half * k, eave - 0.75), Q((half - 0.55) * k, eave - 0.75), Q((half - 0.55) * k, eave - 0.1), Q(half * k, eave - 0.1), [0, 0], [0.9, 0], [0.9, 1.05], [0, 1.05], W, [nrm[0], 0, nrm[1]]);
      kit.col.addSegment(...[Q(-half, 0), Q(half, 0)].flatMap((q) => [q[0], q[2]]), floorY - 0.2, floorY + 0.3);
    } else {
      mw.box(c[0], floorY + 0.36, c[2], tt, half, 0.36, 0.025, W, 0.5);                               // soubassement plein
      mp.box(c[0], floorY + 0.74, c[2], tt, half, 0.03, 0.04, W);
      const n = half > 1.6 ? 4 : 3, pw = (half * 2) / n;
      for (let k = 0; k < n; k++) {
        const s0 = -half + k * pw + 0.07, s1 = -half + (k + 1) * pw - 0.07;
        mf.quadUV(Q(s0, floorY + 0.78), Q(s1, floorY + 0.78), Q(s1, eave - 0.16), Q(s0, eave - 0.16), [0, 0], [(s1 - s0) / 0.62, 0], [(s1 - s0) / 0.62, (eave - floorY - 0.94) / 0.62], [0, (eave - floorY - 0.94) / 0.62], W, [nrm[0], 0, nrm[1]]);
        for (const sx of [s0 - 0.035, s1 + 0.035]) { const q = Q(sx, (floorY + eave) / 2 + 0.3); mp.box(q[0], q[1], q[2], tt, 0.03, (eave - floorY) / 2 - 0.4, 0.035, W); }
        for (const yy of [floorY + 0.79, eave - 0.15]) { const q = Q((s0 + s1) / 2, yy); mp.box(q[0], q[1], q[2], tt, (s1 - s0) / 2, 0.02, 0.03, W); }
      }
      kit.col.addSegment(...[Q(-half, 0), Q(half, 0)].flatMap((q) => [q[0], q[2]]), floorY - 0.2, eave);
    }
  }
  // 4. toit bas a quatre pans en zinc, lambrequins, epi de faitage
  const ow = hw + 0.42, od = hd + 0.42, rise = 0.78, rl = ow - od, mr = M('roof', x, z), ml = M('lace', x, z);
  const c4 = [P(-ow, -od, eave), P(ow, -od, eave), P(ow, od, eave), P(-ow, od, eave)], rA = P(-rl, 0, eave + rise), rB = P(rl, 0, eave + rise);
  mr.quad(c4[0], c4[1], rB, rA, ZINC, [-fx, 1, -fz], 1); mr.quad(c4[2], c4[3], rA, rB, ZINC, [fx, 1, fz], 1);
  mr.tri(c4[1], c4[2], rB, ZINC, [t[0], 1, t[1]], 1); mr.tri(c4[3], c4[0], rA, ZINC, [-t[0], 1, -t[1]], 1);
  for (let i = 0; i < 4; i++) {
    const A = c4[i], B = c4[(i + 1) % 4], out = [(A[0] + B[0]) / 2 - x, 0, (A[2] + B[2]) / 2 - z], L = Math.hypot(B[0] - A[0], B[2] - A[2]);
    mp.box((A[0] + B[0]) / 2, eave - 0.03, (A[2] + B[2]) / 2, [(B[0] - A[0]) / L, (B[2] - A[2]) / L], L / 2, 0.04, 0.02, W);
    ml.quadUV([A[0], A[1] - 0.3, A[2]], [B[0], B[1] - 0.3, B[2]], [B[0], B[1] - 0.04, B[2]], [A[0], A[1] - 0.04, A[2]], [0, 0], [L / 0.55, 0], [L / 0.55, 1], [0, 1], W, out);
  }
  { const top = P(0, 0, eave + rise); lathe(mp, top[0], top[1] - 0.02, top[2], [[0.05, 0], [0.06, 0.05], [0.03, 0.1], [0.055, 0.17], [0.03, 0.24], [0.012, 0.3], [0, 0.5]], 12, shade(ZINC, 0.9)); }
  const roofAt = (px, pz) => { const a = Math.abs((px - x) * t[0] + (pz - z) * t[1]), b = Math.abs((px - x) * fx + (pz - z) * fz); if (a > ow || b > od) return -Infinity; return eave + rise * Math.min(1 - b / od, a > rl ? (ow - a) / (ow - rl) : 1); };
  kit.col.addPlatform(x - ow * 1.5, z - ow * 1.5, x + ow * 1.5, z + ow * 1.5, roofAt);
  // 5. mur de moellons et grille de fer vert sombre de part et d'autre, le long de la rue
  for (const k of [-1, 1]) {
    const a0 = [x + t[0] * (hw + 0.12) * k + fx * (hd - 0.1), z + t[1] * (hw + 0.12) * k + fz * (hd - 0.1)], a1 = [a0[0] + t[0] * 9 * k, a0[1] + t[1] * 9 * k];
    try { wallLine(kit, [a0, a1], 'mossy', { h: 1.0, seed: 500 + k }); } catch (e) { /* ignore */ }
    const GR = hex('#2c4636'), n = 64;
    for (let i = 0; i <= n; i++) {
      const px = a0[0] + (a1[0] - a0[0]) * i / n, pz = a0[1] + (a1[1] - a0[1]) * i / n; if (kit.asphalt(px, pz, 0.4)) continue;
      mp.box(px, H(px, pz) + 1.0 + 0.55, pz, t, 0.011, 0.55, 0.011, GR);
    }
    for (const yy of [1.15, 1.95]) { const y0 = H(a0[0], a0[1]) + yy, y1 = H(a1[0], a1[1]) + yy; mp.quad([a0[0], y0 - 0.02, a0[1]], [a1[0], y1 - 0.02, a1[1]], [a1[0], y1 + 0.02, a1[1]], [a0[0], y0 + 0.02, a0[1]], GR, [fx, 0, fz]); mp.quad([a1[0], y1 - 0.02, a1[1]], [a0[0], y0 - 0.02, a0[1]], [a0[0], y0 + 0.02, a0[1]], [a1[0], y1 + 0.02, a1[1]], GR, [-fx, 0, -fz]); }
  }
  kit.occupy(x, z, 2.8);
  return { x, z, fx, fz, t };
}

// Kiosque du jardin de la Maison Folio, d'apres photos : pavillon octogonal de bois blanc sur un socle de pierre,
// soubassement de planches, hautes baies vitrees, porte verte, toit pointu en bardeaux gris borde de lambrequins, epi.
export function folioKiosk(kit, poly, toward) {
  const { M } = kit;
  let x = 0, z = 0; for (const p of poly) { x += p[0] / poly.length; z += p[1] / poly.length; }
  const R = 1.9, g = kit.ground(x, z, R + 0.3), floorY = g.hi + 0.42, eave = floorY + 2.45, W = hex('#f4f2ea'), GREEN = hex('#1f7a4d'), GREY = hex('#8d9296');
  const a0 = Math.atan2(toward[0] - x, toward[1] - z) - Math.PI / 8;                    // la porte regarde la fontaine
  const pt = (i, r, y) => [x + Math.sin(a0 + i * Math.PI / 4) * r, y, z + Math.cos(a0 + i * Math.PI / 4) * r];
  const mst = M('stone', x, z), mw = M('wood', x, z), mp = M('paint', x, z), ml = M('lace', x, z), mr = M('shingle', x, z);
  for (let i = 0; i < 8; i++) {
    const A = pt(i, R, 0), B = pt(i + 1, R, 0), mx = (A[0] + B[0]) / 2, mz = (A[2] + B[2]) / 2, L = Math.hypot(B[0] - A[0], B[2] - A[2]), tt = [(B[0] - A[0]) / L, (B[2] - A[2]) / L], n = [(mx - x), 0, (mz - z)];
    const nl = Math.hypot(n[0], n[2]); n[0] /= nl; n[2] /= nl;
    const Q = (s, y, o = 0) => [mx + tt[0] * s + n[0] * o, y, mz + tt[1] * s + n[2] * o];
    // socle de pierre + dalle
    const A2 = pt(i, R + 0.22, 0), B2 = pt(i + 1, R + 0.22, 0);
    mst.quad([A2[0], g.lo - 0.4, A2[2]], [B2[0], g.lo - 0.4, B2[2]], [B2[0], floorY, B2[2]], [A2[0], floorY, A2[2]], hex('#ffffff'), n, 1.6);
    mst.tri([A2[0], floorY, A2[2]], [B2[0], floorY, B2[2]], [x, floorY, z], hex('#d8d8d8'), [0, 1, 0], 1.6);
    // poteau d'angle
    mp.box(A[0], (floorY + eave) / 2, A[2], tt, 0.06, (eave - floorY) / 2, 0.06, W);
    mp.box(mx, eave - 0.07, mz, tt, L / 2, 0.07, 0.05, W);
    if (i === 0) {
      // porte verte a deux vantaux, imposte vitree
      for (const k of [-1, 1]) { mw.box(...Q(k * 0.3, floorY + 1.02, -0.01), tt, 0.285, 1.0, 0.025, GREEN, 0.5); mp.box(...Q(k * 0.3, floorY + 1.45, 0.02), tt, 0.2, 0.42, 0.008, shade(GREEN, 0.82)); mp.box(...Q(k * 0.3, floorY + 0.5, 0.02), tt, 0.2, 0.32, 0.008, shade(GREEN, 0.82)); }
      mp.box(...Q(0, floorY + 2.19, 0), tt, 0.6, 0.14, 0.02, hex('#27343a'));
      for (const k of [-1, 1]) mw.box(...Q(k * (L / 2 + 0.6) / 2, (floorY + eave) / 2, 0), tt, (L / 2 - 0.6) / 2, (eave - floorY) / 2, 0.025, W, 0.5);
      mp.box(...Q(0, floorY + 2.05, 0.01), tt, 0.62, 0.03, 0.035, W);
      // trois marches de pierre
      for (let k = 0; k < 3; k++) { const c = Q(0, 0, 0.42 + k * 0.3), top = floorY - 0.14 * (k + 1); mst.box(c[0], (top + g.lo - 0.4) / 2, c[2], tt, 0.75, (top - g.lo + 0.4) / 2, 0.15, hex('#e6e6e6'), 1.6); kit.solidBox(c[0], c[2], tt[0], tt[1], 0.75, 0.15, g.lo - 0.6, top); }
    } else {
      mw.box(...Q(0, floorY + 0.4, 0), tt, L / 2, 0.4, 0.025, W, 0.5);                               // soubassement de planches
      mp.box(...Q(0, floorY + 0.82, 0.01), tt, L / 2, 0.03, 0.045, W);
      mp.box(...Q(0, floorY + 1.52, -0.01), tt, 0.42, 0.66, 0.01, hex('#27343a'));                   // baie vitree
      for (const k of [-1, 1]) { mw.box(...Q(k * (L / 2 + 0.42) / 2, floorY + 1.6, 0), tt, (L / 2 - 0.42) / 2, 0.78, 0.025, W, 0.5); mp.box(...Q(k * 0.44, floorY + 1.52, 0.012), tt, 0.03, 0.69, 0.02, W); }
      mp.box(...Q(0, floorY + 1.52, 0.012), tt, 0.014, 0.66, 0.014, W); for (const yy of [1.2, 1.52, 1.84]) mp.box(...Q(0, floorY + yy, 0.012), tt, 0.42, 0.012, 0.014, W);
      mp.box(...Q(0, floorY + 2.2, 0.012), tt, 0.47, 0.025, 0.03, W); mw.box(...Q(0, floorY + 2.31, 0), tt, L / 2, 0.08, 0.025, W, 0.5);
      for (const k of [-1, 1]) mw.box(...Q(k * 0.56, floorY + 1.52, 0.03), tt, 0.1, 0.66, 0.012, GREEN, 0.5);   // persiennes vertes repliees
    }
    kit.col.addSegment(A[0], A[2], B[0], B[2], g.lo - 0.6, eave);
    // toit a huit pans : coyau doux puis fleche, bardeaux gris ; lambrequins
    const E0 = pt(i, R + 0.5, eave), E1 = pt(i + 1, R + 0.5, eave), K0 = pt(i, R * 0.62, eave + 0.5), K1 = pt(i + 1, R * 0.62, eave + 0.5), top = [x, eave + 2.2, z];
    mr.quad(E0, E1, K1, K0, GREY, [n[0], 1.2, n[2]], 1.2); mr.tri(K0, K1, top, GREY, [n[0], 0.7, n[2]], 1.2);
    const Le = Math.hypot(E1[0] - E0[0], E1[2] - E0[2]);
    ml.quadUV([E0[0], eave - 0.28, E0[2]], [E1[0], eave - 0.28, E1[2]], [E1[0], eave - 0.02, E1[2]], [E0[0], eave - 0.02, E0[2]], [0, 0], [Le / 0.55, 0], [Le / 0.55, 1], [0, 1], W, n);
    mp.quad(pt(i, R + 0.5, eave - 0.03), pt(i + 1, R + 0.5, eave - 0.03), pt(i + 1, R - 0.05, eave - 0.03), pt(i, R - 0.05, eave - 0.03), W, [0, -1, 0]);
  }
  lathe(mp, x, eave + 2.15, z, [[0.07, 0], [0.09, 0.06], [0.04, 0.12], [0.07, 0.2], [0.03, 0.28], [0.012, 0.36], [0, 0.6]], 12, shade(GREY, 0.85));
  kit.solidBox(x, z, 1, 0, R * 0.9, R * 0.9, g.lo - 0.6, floorY);
  const roofAt = (px, pz) => { const d = Math.hypot(px - x, pz - z); return d > R + 0.5 ? -Infinity : d > R * 0.62 ? eave + 0.5 * (R + 0.5 - d) / (R + 0.5 - R * 0.62) : eave + 0.5 + 1.7 * (1 - d / (R * 0.62)); };
  kit.col.addPlatform(x - R - 1, z - R - 1, x + R + 1, z + R + 1, roofAt);
  kit.occupy(x, z, R + 0.8);
}

// Anciens thermes, d'apres photos : vestiges bas et continus de maconnerie de basalte grise de lichen, dans une clairiere.
// Bassin rond a sec envahi d'herbe avec son plot central, bassins rectangulaires, cuves rondes, grand escalier de pierre
// montant a une terrasse, pans de murs aux arases irregulieres coiffees de mousse.
export function thermes(kit, x, z) {
  const { M, col, H } = kit, R = rng(1852), ms = M('ruin', x, z), GREY = hex('#f2f6f4');
  const tone = () => shade(GREY, 0.72 + R() * 0.26);
  const MOSSC = ['#a3b45a', '#8fa34c', '#b0bd62', '#7f9444'].map((c) => shade(hex(c), 1.9));
  // couronne de mousse continue sur une margelle ronde (teinte qui varie doucement, bords dechiquetes)
  const mossRing = (cx, cz, ro, ri, y) => {
    const mo = M('moss', cx, cz), n = 44, k0 = mo.p.length / 3, ph = R() * 6;
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = i % n, v = 0.5 + 0.5 * Math.sin(q * 0.9 + ph) * Math.sin(q * 0.37 + ph * 2), cc = shade(MOSSC[q % 4], 0.5 + 0.45 * v), w = (ro - ri) * (0.1 + 0.12 * (0.5 + 0.5 * Math.sin(q * 0.55 + ph)));
      mo._v([cx + Math.cos(a) * (ro + 0.012), y - 0.05 - 0.1 * v, cz + Math.sin(a) * (ro + 0.012)], [Math.cos(a), 0.2, Math.sin(a)], a * ro / 0.5, 0, shade(cc, 0.8));
      mo._v([cx + Math.cos(a) * (ro - 0.03), y + 0.012, cz + Math.sin(a) * (ro - 0.03)], [0, 1, 0], a * ro / 0.5, 0.2, cc);
      mo._v([cx + Math.cos(a) * (ri + w), y + 0.02, cz + Math.sin(a) * (ri + w)], [0, 1, 0], a * ro / 0.5, 0.8, cc);
      mo._v([cx + Math.cos(a) * (ri - 0.01), y - 0.04, cz + Math.sin(a) * (ri - 0.01)], [-Math.cos(a), 0.3, -Math.sin(a)], a * ro / 0.5, 1, shade(cc, 0.75)); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const A = k0 + i * 4 + j, B = A + 4; mo.i.push(A, A + 1, B + 1, A, B + 1, B); }
  };
  // fond de bassin a sec : tapis d'herbe rase et de mousse, bossele, feuilles mortes, fougeres, flaque eventuelle
  const dryFloor = (cx, cz, r, y, puddle) => {
    const mo = M('moss', cx, cz), k0 = mo.p.length / 3, nr = 4, na = 20;
    mo._v([cx, y + 0.05, cz], [0, 1, 0], cx / 0.7, cz / 0.7, shade(hex('#7d9a4a'), 1.5));
    for (let j = 1; j <= nr; j++) for (let i = 0; i < na; i++) { const a = i / na * TAU, rr = r * j / nr, px = cx + Math.cos(a) * rr, pz = cz + Math.sin(a) * rr; mo._v([px, y + (j === nr ? 0.0 : 0.02 + R() * 0.05), pz], [0, 1, 0], px / 0.7, pz / 0.7, shade(hex(['#7d9a4a', '#8aa552', '#6f8a44', '#93a35c', '#7a7f52'][(R() * 5) | 0]), j === nr ? 0.9 : 1.2 + R() * 0.6)); }
    for (let i = 0; i < na; i++) mo.i.push(k0, k0 + 1 + (i + 1) % na, k0 + 1 + i);
    for (let j = 0; j < nr - 1; j++) for (let i = 0; i < na; i++) { const A = k0 + 1 + j * na + i, B = k0 + 1 + j * na + (i + 1) % na; mo.i.push(A, B, B + na, A, B + na, A + na); }
    for (let k = 0; k < Math.round(r * r * 2.2); k++) { const a = R() * TAU, d = Math.sqrt(R()) * (r - 0.3); kit.stain(cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.25 + R() * 0.35, 0.2 + R() * 0.3, R() * 3, STAIN.grime, hex(R() < 0.6 ? '#4a3418' : '#2a2a14'), { n: 1, lift: 0.09, yFn: () => y }); }
    for (let k = 0; k < Math.round(r * 2.4); k++) { const a = R() * TAU, d = (0.55 + R() * 0.4) * (r - 0.15), fern = R() < 0.6; kit.sprite(cx + Math.cos(a) * d, y + 0.01, cz + Math.sin(a) * d, fern ? 0.55 + R() * 0.3 : 0.4 + R() * 0.2, fern ? 0.42 + R() * 0.25 : 0.24 + R() * 0.12, fern ? SPRITE.potted[2] : SPRITE.foliage[(R() * 4) | 0], R() * 3, shade(hex('#ffffff'), 0.7 + R() * 0.25), 3); }
    if (puddle) { const a = R() * TAU, px = cx + Math.cos(a) * r * 0.35, pz = cz + Math.sin(a) * r * 0.35; lathe(M('pond'), px, y + 0.075, pz, [[r * 0.34, 0], [0, 0]], 24, null, { ellipse: 0.62, rot: a }); kit.stain(px, pz, r * 0.5, r * 0.36, a, STAIN.ring, hex('#10140c'), { n: 2, lift: 0.07, yFn: () => y }); }
  };
  // ---- bassin rond (5,2 m) : margelle basse et epaisse, plot central tronconique ----
  const bx = x - 2, bz = z + 2, ra = 2.6, n = 24, g = kit.ground(bx, bz, ra), top = g.hi + 0.52, bot = g.lo - 0.4, wt = 0.42, fl = top - 0.46;
  lathe(ms, bx, top, bz, [[ra + 0.04, bot - top], [ra + 0.02, -0.3], [ra, -0.05], [ra - 0.03, 0], [ra - wt + 0.03, 0], [ra - wt, -0.04], [ra - wt, fl - top - 0.02]], 48, tone(), { scale: 1.9 });
  mossRing(bx, bz, ra, ra - wt, top);
  dryFloor(bx, bz, ra - wt, fl, true);
  for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; col.addSegment(bx + Math.cos(a0) * ra, bz + Math.sin(a0) * ra, bx + Math.cos(a1) * ra, bz + Math.sin(a1) * ra, bot - 0.5, top); }
  col.addPlatform(bx - ra, bz - ra, bx + ra, bz + ra, (px, pz) => { const d = Math.hypot(px - bx, pz - bz); return d > ra + 0.04 ? -Infinity : d >= ra - wt - 0.03 ? top : fl + 0.04; });
  lathe(ms, bx, fl, bz, [[0.5, -0.05], [0.47, 0.1], [0.36, 0.5], [0.3, 0.62], [0.33, 0.66], [0.33, 0.74], [0.27, 0.78], [0, 0.78]], 24, tone(), { scale: 1.6 });   // plot central
  lathe(ms, bx, fl + 0.782, bz, [[0.27, 0], [0, 0.012]], 24, shade(hex('#9cc24a'), 0.8), { scale: 1.6 });   // dessus du plot verdi
  kit.solidDisc(bx, bz, 0.42, bot, fl + 0.78, 8, true);
  kit.stain(bx, bz, ra + 1.2, ra + 1.2, 0, STAIN.ring, hex('#141a10'), { n: 6, lift: 0.04 });
  if (kit.clear) kit.clear(bx, bz, ra + 0.6);
  // ---- pans de murs : maconnerie continue, hauteurs inegales, extremites effondrees ----
  const runs = [[[-9, -3], [-5.5, -3.4], 2.1, [false, false]], [[-5.5, -3.4], [-3, -3.7], 1.4, [false, false]], [[-3, -3.7], [-0.5, -3.9], 0.8, [false, true]], [[-9, -3], [-9.4, 0.5], 1.7, [false, false]], [[-9.4, 0.5], [-9.7, 3], 1.0, [false, true]],
    [[3.5, -4.2], [6.5, -4.4], 1.8, [true, false]], [[6.5, -4.4], [9, -4.5], 1.2, [false, false]], [[9, -4.5], [9.2, -1.5], 1.4, [false, true]], [[-1.6, 6.4], [1.6, 6.2], 0.7, [true, true]],
    [[-5.4, 6.3], [-3.6, 6.5], 1.3, [true, true]], [[2.9, 6.3], [4.6, 5.9], 1.5, [true, true]]];
  runs.forEach(([a, b, h, ends], i) => { try { ruinWall(kit, [x + a[0], z + a[1]], [x + b[0], z + b[1]], { h, th: 0.55, seed: 700 + i, ends }); } catch (e) { console.warn('[props] ruine', e); } });
  // ---- bassins rectangulaires a sec : murets bas presque arases, herbe au fond ----
  for (const [cx0, cz0, hl, hw, rot, sd] of [[3.2, 1.6, 1.6, 1.0, 0.06, 1], [-7.2, 3.9, 1.35, 0.9, -0.1, 2]]) {
    const cx = x + cx0, cz = z + cz0, c = Math.cos(rot), s = Math.sin(rot), P = (a, b) => [cx + c * a - s * b, cz + s * a + c * b], gg = kit.ground(cx, cz, 1.5);
    if (gg.hi - gg.lo > 0.9) continue;
    const cn = [P(-hl, -hw), P(hl, -hw), P(hl, hw), P(-hl, hw)];
    for (let i = 0; i < 4; i++) { try { ruinWall(kit, cn[i], cn[(i + 1) % 4], { h: 0.5, th: 0.36, seed: 760 + sd * 9 + i, ends: [false, false], level: i === 2 && sd === 1 ? 0 : 1, rubbleK: 0.4 }); } catch (e) { /* ignore */ } }
    kit.stain(cx, cz, hl * 0.95, hw * 0.95, rot, STAIN.blob, hex('#1c2412'), { n: 3, lift: 0.04 });
    for (let k = 0; k < 7; k++) { const p = P((R() * 2 - 1) * (hl - 0.4), (R() * 2 - 1) * (hw - 0.35)); kit.sprite(p[0], H(p[0], p[1]) - 0.02, p[1], 0.5 + R() * 0.3, 0.38 + R() * 0.25, R() < 0.6 ? SPRITE.potted[2] : SPRITE.foliage[(R() * 4) | 0], R() * 3, shade(hex('#ffffff'), 0.7 + R() * 0.25), 3); }
    if (kit.clear) kit.clear(cx, cz, hl + 0.3);
  }
  // ---- cuves rondes : une seule garde une eau croupie, les autres sont a sec ----
  [[6.2, -1.6, 0.95, 0.7], [8.3, 0.9, 0.85, 0.6], [6.4, 2.9, 0.9, 0.45]].forEach(([dx, dz, r, h], i) => {
    const cx = x + dx, cz = z + dz, gg = kit.ground(cx, cz, r), tp = gg.hi + h;
    lathe(ms, cx, tp, cz, [[r + 0.03, gg.lo - 0.3 - tp], [r, -0.05], [r - 0.03, 0], [r - 0.21, 0], [r - 0.24, -0.03], [r - 0.24, -0.47]], 32, tone(), { scale: 1.9 });
    mossRing(cx, cz, r, r - 0.24, tp);
    if (i === 1) { lathe(ms, cx, tp, cz, [[r - 0.24, -0.47], [0, -0.47]], 32, shade(GREY, 0.3), { scale: 1.9 }); ring(M('pond'), cx, tp - 0.2, cz, 0, r - 0.24, 24, null); }
    else dryFloor(cx, cz, r - 0.24, tp - 0.45, false);
    kit.solidDisc(cx, cz, r, gg.lo - 0.5, tp, 10); col.addPlatform(cx - r, cz - r, cx + r, cz + r, (px, pz) => { const d = Math.hypot(px - cx, pz - cz); return d > r + 0.04 ? -Infinity : d > r - 0.26 ? tp : tp - 0.41; });
    for (let k = 0; k < 2; k++) { const a = R() * TAU, d = r + 0.25 + R() * 0.5; rubble(kit, cx + Math.cos(a) * d, cz + Math.sin(a) * d, R); }
    if (kit.clear) kit.clear(cx, cz, r + 0.3);
  });
  // ---- grand escalier de pierre et terrasse, dans l'angle des murs hauts ----
  try { const sx = x - 4.7, sz = z - 1.5, dir = [-1, 0], gA = H(sx, sz), gB = H(sx - 3.6, sz); if (Math.abs(gA - gB) < 1.2) { ruinStair(kit, sx, sz, dir, { steps: 6, w: 1.5, deck: 2.3, seed: 4 }); if (kit.clear) kit.clear(sx - 2, sz, 2.6); } } catch (e) { console.warn('[props] escalier thermes', e); }
  // pierres eparses dans l'herbe
  for (let k = 0; k < 10; k++) { const a = R() * TAU, d = 4 + R() * 6, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!kit.occupied(px, pz, 0.5)) rubble(kit, px, pz, R, 0.8 + R() * 0.8); }
  kit.occupy(x, z, 10);
}
