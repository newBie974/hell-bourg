import * as THREE from 'three';

// Sculpture du chat en pose de repos. Le modele d'origine est un tube : torse de 8 cm de large, tete en boule plus large
// que le corps, petits yeux, petites oreilles. Plutot qu'une mise a l'echelle globale, on deplace les sommets zone par zone
// (zones = poids de skinning regroupes par os), puis on recalcule des normales lisses. Le resultat sert aussi a decrire le
// pelage : longueur du poil et sens du peigne par sommet (attributs aComb / aFurLen / aBreath).

const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export const EYE = { x: 0.0203, y: 0.2627, z: 0.2225, r: 0.011 };          // spheres des yeux du modele d'origine
const NOSE = { y: 0.2435, z: 0.2465 };
// Orbite gauche du modele d'origine (la droite est son miroir) : centre et normale du plan du bord des paupieres, mesures sur
// le maillage. L'ouverture y fait 25 x 22 mm pour une tete de 99 mm (un oeil de chaton de dessin anime) et regarde a 33 degres
// vers l'exterieur, parce que la tete est une boule. Un chat adulte : 17 x 13 mm, 15 a 20 degres.
const ORB = (() => {
  const o = new THREE.Vector3(0.0229, 0.2638, 0.2327), n = new THREE.Vector3(0.55, 0.082, 0.831).normalize();
  const t1 = new THREE.Vector3(n.z, 0, -n.x).normalize(), t2 = new THREE.Vector3().crossVectors(n, t1);
  return { o, n, t1, t2 };
})();
// coordonnees d'un point dans le repere de l'orbite de son cote : u vers la tempe, v vers le haut, a vers l'avant
function orbitUVA(x, y, z, out) {
  const dx = Math.abs(x) - ORB.o.x, dy = y - ORB.o.y, dz = z - ORB.o.z;
  out.u = dx * ORB.t1.x + dz * ORB.t1.z; out.v = dx * ORB.t2.x + dy * ORB.t2.y + dz * ORB.t2.z; out.a = dx * ORB.n.x + dy * ORB.n.y + dz * ORB.n.z;
  out.rho = Math.hypot(out.u, out.v); return out;
}
const ob = { u: 0, v: 0, a: 0, rho: 0 };
export const EYE_FIT = { ku: 0.29, kTop: 0.56, kBot: 0.46, tilt: 0.13, inward: 0.0055, radius: 0.0115, sink: 0.0008 };
export const FACE = { flat: 0.0065, muzzle: 0.007 };
export const COAT = { desat: 0.22, cream: 1 };

const ZONES = {
  head: ['Head', 'Jaw'], ear: ['Ear_L', 'Ear_R'], neck: ['Neck1', 'Neck2'], chest: ['Chest'], spine: ['Spine'], hips: ['Hips'],
  tail1: ['Tail1'], tail: ['Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6'],
  fu: ['Front_Upper_L', 'Front_Upper_R'], fl: ['Front_Lower_L', 'Front_Lower_R', 'Front_Pastern_L', 'Front_Pastern_R'], fp: ['Front_Paw_L', 'Front_Paw_R'],
  hu: ['Hind_Upper_L', 'Hind_Upper_R'], hl: ['Hind_Lower_L', 'Hind_Lower_R', 'Hind_Pastern_L', 'Hind_Pastern_R'], hp: ['Hind_Paw_L', 'Hind_Paw_R'],
};
const ZK = Object.keys(ZONES);

// doigts : 0 hors du bout de la patte, 1 au fond des trois sillons qui separent les quatre doigts (pose de repos d'origine)
const PAW = { f: { cx: 0.024, hw: 0.0128, z0: 0.089, z1: 0.104 }, h: { cx: 0.02635, hw: 0.0121, z0: -0.161, z1: -0.149 } };
function toeGroove(ax, y, z, front) {
  const P = front ? PAW.f : PAW.h, lx = (ax - P.cx) / P.hw; if (Math.abs(lx) > 0.8 || y > 0.02) return 0;
  return Math.pow(0.5 + 0.5 * Math.cos(lx * Math.PI * 4), 4) * sstep(P.z0, P.z1, z) * (1 - sstep(0.62, 0.8, Math.abs(lx)));
}

// deplacement d'un point de la pose de repos ; w = poids par zone (somme 1)
function deform(p, w) {
  let { x, y, z } = p;
  const sg = x >= 0 ? 1 : -1, x0 = Math.abs(x), y0 = y, z0 = z;
  const hw = w.head + w.ear;
  if (hw > 0.001) {
    // yeux : l'ouverture des paupieres se resserre autour de son centre (plus en hauteur qu'en largeur : amande), le coin
    // externe remonte un peu, et l'oeil entier glisse vers le nez (ils etaient trop ecartes)
    orbitUVA(x, y, z, ob);
    const ef = (1 - sstep(0.012, 0.032, ob.rho)) * (1 - sstep(0.016, 0.03, Math.abs(ob.a))) * hw;
    if (ef > 0) {
      const us = ob.u * (1 - EYE_FIT.ku * ef), u2 = us - EYE_FIT.inward * ef * sstep(0, 0.012, Math.abs(x));
      const v2 = ob.v * (1 - (ob.v > 0 ? EYE_FIT.kTop : EYE_FIT.kBot) * ef) + EYE_FIT.tilt * us * ef;
      x = sg * (ORB.o.x + u2 * ORB.t1.x + v2 * ORB.t2.x + ob.a * ORB.n.x); y = ORB.o.y + v2 * ORB.t2.y + ob.a * ORB.n.y; z = ORB.o.z + u2 * ORB.t1.z + v2 * ORB.t2.z + ob.a * ORB.n.z;
    }
    // face : la tete d'origine est une boule, les orbites y regardent sur les cotes. On avance les pommettes et le coin externe
    // des yeux (arcades zygomatiques), ce qui tourne les yeux vers l'avant ; puis on avance le museau et le menton.
    { const ax = Math.abs(x), fr = sstep(0.185, 0.215, z) * w.head;
      z += FACE.flat * sstep(0.008, 0.032, ax) * (1 - sstep(0.036, 0.052, ax)) * Math.exp(-((y - 0.262) ** 2) / (2 * 0.016 ** 2)) * fr;
      z += FACE.muzzle * (1 - sstep(0.007, 0.026, ax)) * sstep(0.258, 0.244, y) * sstep(0.196, 0.212, y) * sstep(0.17, 0.21, z) * w.head; }
    // truffe : plus petite (le modele a un grand triangle rose de dessin anime)
    { const nr = Math.hypot(x, y - NOSE.y, z - NOSE.z), nk = 1 - 0.26 * (1 - sstep(0.009, 0.022, nr)) * w.head; x *= nk; y = NOSE.y + (y - NOSE.y) * nk; z = NOSE.z + (z - NOSE.z) * (1 - (1 - nk) * 0.4); }
    // bas du visage : les bajoues s'affinent vers le menton (le modele est le plus large au niveau du museau)
    x *= 1 - 0.2 * sstep(0.25, 0.203, y) * w.head;
    // museau : deux coussinets de moustaches qui avancent, chanfrein qui recule un peu entre les yeux (le "stop")
    const front = sstep(0.2, 0.232, z) * w.head;
    const pad = Math.exp(-(((Math.abs(x) - 0.0095) ** 2) / (2 * 0.0095 ** 2) + ((y - 0.233) ** 2) / (2 * 0.0085 ** 2)));
    const stop = Math.exp(-((x * x) / (2 * 0.013 ** 2) + ((y - 0.266) ** 2) / (2 * 0.009 ** 2)));
    const chin = Math.exp(-((x * x) / (2 * 0.012 ** 2) + ((y - 0.215) ** 2) / (2 * 0.007 ** 2)));
    z += (0.0062 * pad - 0.0035 * stop + 0.005 * chin) * front;
    // pommettes un peu plus larges sous les yeux, crane un rien plus etroit en haut
    x *= 1 + (0.04 * Math.exp(-((y - 0.248) ** 2) / (2 * 0.014 ** 2)) - 0.03 * sstep(0.275, 0.3, y)) * w.head;
    // crane moins bombe : le dessus de la tete descend (les oreilles suivent), la tete devient plus large que haute
    if (y > 0.272) y = 0.272 + (y - 0.272) * (1 - 0.3 * hw);
  }
  if (w.ear > 0.001) {
    // oreilles : 3,7 cm de haut a l'origine, 5 cm chez un vrai chat ; plus larges a la base et legerement ecartees
    const bx = sg * 0.024, by = 0.272 + (0.2915 - 0.272) * 0.7, bz = 0.186, e = w.ear;
    const up = Math.max(y - by, 0);
    x = bx + (x - bx) * (1 + 0.3 * e) + sg * up * 0.1 * e;
    y = by + (y - by) * (1 + 0.75 * e);
    z = bz + (z - bz) * (1 + 0.12 * e) - up * 0.1 * e;
  }
  // torse : cage thoracique, taille, bassin ; epaules et cuisses suivent
  x *= 1 + 0.42 * w.chest + 0.3 * w.spine + 0.36 * w.hips + 0.3 * w.neck + 0.33 * w.fu + 0.36 * w.hu + 0.22 * w.tail1 + 0.12 * w.tail;
  // bas des pattes : ecartees pour rester sous les epaules et les hanches elargies, un peu plus epaisses
  const fl = w.fl + w.fp, hl = w.hl + w.hp;
  if (fl > 0.001) { const cx = sg * 0.025; x = cx + (x - cx) * (1 + 0.14 * fl) + sg * 0.0078 * fl; }
  if (hl > 0.001) { const cx = sg * 0.028; x = cx + (x - cx) * (1 + 0.14 * hl) + sg * 0.0098 * hl; }
  if (w.fl > 0.001) { const cz = 0.071 + (0.142 - y) * 0.07; z = cz + (z - cz) * (1 + 0.1 * w.fl); }
  // poitrail plus profond, leger ventre
  y -= 0.009 * w.chest * sstep(0.2, 0.14, y) + 0.012 * w.spine * sstep(0.2, 0.145, y) + 0.004 * w.hips * sstep(0.2, 0.17, y);
  z += 0.007 * w.chest * sstep(0.09, 0.15, z) * sstep(0.245, 0.17, y);
  // --- silhouette : le modele est un tube a dos plat ---
  const trunk = w.chest + w.spine + w.hips, top = sstep(0.2, 0.235, y), under = sstep(0.2, 0.15, y);
  const G = (c, s) => Math.exp(-((z - c) ** 2) / (2 * s * s));
  // ligne du dos : garrot (omoplates) saillant, leger creux derriere, croupe arrondie qui retombe vers la queue
  y += top * ((w.chest + w.neck * 0.6 + w.fu * 0.5) * 0.0075 * G(0.085, 0.028) - (w.chest + w.spine) * 0.0035 * G(0.02, 0.03)
    + (w.hips + w.spine * 0.5) * 0.004 * G(-0.095, 0.03) - (w.hips + w.tail1) * 0.006 * sstep(-0.14, -0.185, z));
  // ventre qui remonte vers l'aine (le "retroussis" du flanc), taille marquee devant les cuisses
  y += under * (w.spine + w.hips) * 0.013 * sstep(-0.01, -0.1, z);
  x *= 1 - 0.09 * (w.spine + w.hips * 0.6) * G(-0.055, 0.03);
  // encolure : gorge plus pleine, pour que la tete ne sorte pas d'un tuyau
  y -= 0.007 * w.neck * sstep(0.24, 0.205, y);
  // cuisse : masse musculaire plus large d'avant en arriere en haut, affinee vers le jarret
  if (w.hu > 0.001) { const cz = -0.138 + (0.219 - y) * 0.6, kz = 0.3 * w.hu * sstep(0.09, 0.17, y); z = cz + (z - cz) * (1 + kz) + 0.006 * kz; }
  // epaule et bras : meme chose, plus discretement
  if (w.fu > 0.001) { const cz = 0.116 - (0.174 - y) * 1.4, kz = 0.16 * w.fu; z = cz + (z - cz) * (1 + kz); }
  // pieds : ceux du modele sont minuscules (2,5 cm) ; un chat a des pattes rondes plus larges que le poignet
  if (w.fp > 0.001) { const cx = sg * 0.0338, cz = 0.098; x = cx + (x - cx) * (1 + 0.3 * w.fp); z = cz + (z - cz) * (1 + 0.26 * w.fp); y *= 1 + 0.14 * w.fp; }
  if (w.hp > 0.001) { const cx = sg * 0.0388, cz = -0.155; x = cx + (x - cx) * (1 + 0.28 * w.hp); z = cz + (z - cz) * (1 + 0.24 * w.hp); y *= 1 + 0.14 * w.hp; }
  // doigts : trois sillons au bout de chaque patte, les deux doigts du milieu un peu plus avances
  if (w.fp + w.hp > 0.3) {
    const front = w.fp > w.hp, g = toeGroove(x0, y0, z0, front), P = front ? PAW.f : PAW.h, tip = sstep(P.z0, P.z1, z0) * (w.fp + w.hp);
    z += (-0.0034 * g + 0.0022 * tip * (1 - Math.min(Math.abs((x0 - P.cx) / P.hw), 1) ** 2)) * (w.fp + w.hp);
    y -= 0.0022 * g * sstep(0.004, 0.012, y0) * (w.fp + w.hp);
  }
  p.x = x; p.y = y; p.z = z;
}

// longueur relative du poil (1 = flanc) et direction du peigne, en pose de repos
function furAt(p0, n, w, out) {
  const { x, y, z } = p0;
  const sg = x >= 0 ? 1 : -1;
  let len = 1.0 * (w.chest + w.spine + w.hips) + 1.15 * w.neck + 0.52 * w.head + 0.12 * w.ear + 1.3 * w.tail1 + 1.45 * w.tail
    + 0.85 * w.fu + 0.9 * w.hu + 0.42 * w.fl + 0.5 * w.hl + 0.26 * (w.fp + w.hp);
  // poitrail et ventre plus fournis
  len += 0.4 * w.chest * sstep(0.2, 0.15, y) + 0.3 * w.spine * sstep(0.19, 0.15, y) + 0.25 * w.neck * sstep(0.23, 0.2, y);
  if (w.head > 0.3) {
    len *= 0.35 + 0.65 * sstep(0.235, 0.2, z);                                                   // face rase, joues plus longues
    len *= 0.05 + 0.95 * sstep(0.013, 0.024, orbitUVA(x, y, z, ob).rho);                          // paupieres rases
    len *= 0.1 + 0.9 * sstep(0.007, 0.017, Math.hypot(x, y - NOSE.y, z - NOSE.z));              // ni sur la truffe
  }
  if (w.fp + w.hp > 0.2) len *= 0.1 + 0.9 * sstep(0.003, 0.012, y);                              // pas de poil sous les coussinets
  // sens du poil : de la truffe vers l'arriere sur la tete, vers la croupe sur le dos, vers le bas sur les pattes, vers la pointe sur la queue
  const body = w.chest + w.spine + w.hips + w.neck + w.fu * 0.5 + w.hu * 0.5, leg = w.fl + w.hl + w.fp + w.hp + w.fu * 0.5 + w.hu * 0.5;
  let fx = 0, fy = -0.45 * body - 1.0 * leg - 0.9 * w.tail - 0.4 * w.tail1 + 0.6 * w.ear, fz = -1.0 * body - 0.15 * leg - 0.45 * w.tail - 0.9 * w.tail1;
  if (w.head > 0) { const hx = x, hy = y - 0.24, hz = z - 0.262, l = Math.hypot(hx, hy, hz) || 1; fx += w.head * hx / l; fy += w.head * hy / l; fz += w.head * (hz / l - 0.6); }
  const d = fx * n.x + fy * n.y + fz * n.z; fx -= n.x * d; fy -= n.y * d; fz -= n.z * d;      // couche dans le plan de la peau
  const l = Math.hypot(fx, fy, fz) || 1, k = Math.min(l * 2.5, 1) / l;
  out.set(fx * k, fy * k, fz * k, len);
}

// Globes et paupieres. Le modele d'origine pose une bille dans un trou rond ; on la remplace par un globe plus grand et
// enfonce dont seule une calotte depasse, et on moule le bord du pelage dessus : les paupieres sont de la vraie geometrie
// (elles portent une ombre, cachent l'oeil de profil), bordees d'un fin lisere sombre.
function fitEyes(fur, furRest, eye, eyeRest) {
  const P = fur.geometry.attributes.position, C = fur.geometry.attributes.color, index = fur.geometry.index, R = EYE_FIT.radius;
  const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), res = [];
  const dark = (i) => !!C && C.getX(i) + C.getY(i) + C.getZ(i) < 0.45;         // paroi noire de l'orbite
  for (const sd of [1, -1]) {
    const near = [], BINS = 16, bins = Array.from({ length: BINS }, () => ({ p: new THREE.Vector3(), n: 0 }));
    for (let i = 0; i < P.count; i++) {
      if (furRest[i * 3] * sd <= 0) continue;
      orbitUVA(furRest[i * 3], furRest[i * 3 + 1], furRest[i * 3 + 2], ob);
      if (ob.rho > 0.03 || Math.abs(ob.a) > 0.02) continue;
      const d = dark(i); near.push(i * 2 + (d ? 1 : 0));
      if (!d && ob.rho < 0.0135 && ob.a > -0.002) { const b = bins[Math.floor((Math.atan2(ob.v, ob.u) / (Math.PI * 2) + 0.5) * BINS) % BINS]; b.p.add(v.fromBufferAttribute(P, i)); b.n++; }
    }
    const ring = bins.filter((b) => b.n).map((b) => b.p.multiplyScalar(1 / b.n));
    if (ring.length < 6) { res.push(null); continue; }
    // plan du bord des paupieres apres sculpture : centre, normale, demi-axes
    const c0 = new THREE.Vector3(); ring.forEach((q) => c0.add(q)); c0.multiplyScalar(1 / ring.length);
    const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    ring.forEach((q, k) => { a.copy(q).sub(c0); b.copy(ring[(k + 1) % ring.length]).sub(c0); n.add(a.cross(b)); });
    n.normalize(); if (n.z < 0) n.negate();
    const t1 = new THREE.Vector3().crossVectors(up, n).normalize(), t2 = new THREE.Vector3().crossVectors(n, t1);
    let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
    ring.forEach((q) => { a.copy(q).sub(c0); const uu = a.dot(t1), vv = a.dot(t2); u0 = Math.min(u0, uu); u1 = Math.max(u1, uu); v0 = Math.min(v0, vv); v1 = Math.max(v1, vv); });
    c0.addScaledVector(t1, (u0 + u1) / 2).addScaledVector(t2, (v0 + v1) / 2);
    const au = (u1 - u0) / 2, av = (v1 - v0) / 2;
    const c = c0.clone().addScaledVector(n, -(Math.sqrt(Math.max(R * R - au * au, 1e-8)) + EYE_FIT.sink));
    // paupieres : le pelage ne passe jamais sous la surface du globe ; pres de lui, il s'en ecarte en douceur
    for (const e of near) {
      const i = e >> 1; if (e & 1) continue;
      v.fromBufferAttribute(P, i).sub(c); const d = v.length(), t = (d - R - 0.0004) / 0.002;
      if (t < 1) { v.multiplyScalar((R + 0.0004 + 0.002 * (t <= -1 ? 0 : (t + 1) * (t + 1) / 4)) / d).add(c); P.setXYZ(i, v.x, v.y, v.z); }
    }
    res.push({ c, n, au, av });
  }
  // lisere : les sommets clairs qui touchent la paroi sombre prennent un brun fonce (bord des paupieres)
  if (C && index) {
    const hit = new Uint8Array(P.count), ia = index.array;
    for (let t = 0; t < ia.length; t += 3) { const i = ia[t], j = ia[t + 1], k = ia[t + 2], di = dark(i), dj = dark(j), dk = dark(k); if ((di || dj || dk) && !(di && dj && dk)) { hit[i] = hit[j] = hit[k] = 1; } }
    const todo = []; for (let i = 0; i < P.count; i++) if (hit[i] && !dark(i)) { orbitUVA(furRest[i * 3], furRest[i * 3 + 1], furRest[i * 3 + 2], ob); if (ob.rho < 0.03) todo.push(i); }
    for (const i of todo) C.setXYZ(i, 0.24, 0.115, 0.06);
    C.needsUpdate = true;
  }
  // globes : spheres rigides replacees derriere les paupieres
  const E = eye.geometry.attributes.position;
  for (let i = 0; i < E.count; i++) {
    const sd = eyeRest[i * 3] > 0 ? 1 : -1, r = res[sd > 0 ? 0 : 1]; if (!r) continue;
    v.set(eyeRest[i * 3] - sd * EYE.x, eyeRest[i * 3 + 1] - EYE.y, eyeRest[i * 3 + 2] - EYE.z).setLength(R).add(r.c); E.setXYZ(i, v.x, v.y, v.z);
  }
  E.needsUpdate = true; P.needsUpdate = true;
  return res;
}

export function sculptCat(model) {
  const meshes = []; model.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  const v = new THREE.Vector3(), n = new THREE.Vector3(), o4 = new THREE.Vector4(), w = {};
  const has = (mesh, re) => [].concat(mesh.material).some((m) => re.test(m.name));
  const info = new Map();
  let furMesh = null, eyeMesh = null;
  // --- 1. deplacement des sommets, zone par zone ---
  for (const mesh of meshes) {
    const g = mesh.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    const zoneOf = mesh.skeleton.bones.map((b) => ZK.find((k) => ZONES[k].includes(b.name)) || null);
    const count = P.count, rest = new Float32Array(count * 3), N0 = g.attributes.normal, rn = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { rest[i * 3] = P.getX(i); rest[i * 3 + 1] = P.getY(i); rest[i * 3 + 2] = P.getZ(i); if (N0) { rn[i * 3] = N0.getX(i); rn[i * 3 + 1] = N0.getY(i); rn[i * 3 + 2] = N0.getZ(i); } }
    const zw = new Float32Array(count * ZK.length);
    for (let i = 0; i < count; i++) {
      let tot = 0; for (const k of ZK) w[k] = 0;
      for (let j = 0; j < 4; j++) { const z = zoneOf[SI.getComponent(i, j)], ww = SW.getComponent(i, j); if (z) w[z] += ww; tot += ww; }
      for (let k = 0; k < ZK.length; k++) { w[ZK[k]] /= tot || 1; zw[i * ZK.length + k] = w[ZK[k]]; }
      v.fromBufferAttribute(P, i); deform(v, w); P.setXYZ(i, v.x, v.y, v.z);
    }
    info.set(mesh, { rest, rn, zw });
    if (has(mesh, /nose/i)) shapeNose(mesh, rest);
    if (has(mesh, /fur/i)) furMesh = mesh;
    if (has(mesh, /eye/i)) eyeMesh = mesh;
    // moustaches : le modele fournit des tubes de 1,4 mm, trois fois trop epais ; on les resserre autour de leur axe, en pointe
    if (has(mesh, /whisker/i)) {
      const np = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        let cx = 0, cy = 0, cz = 0, c = 0; const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        for (let j = 0; j < count; j++) { const dx = P.getX(j) - x, dy = P.getY(j) - y, dz = P.getZ(j) - z; if (dx * dx + dy * dy + dz * dz < 0.0022 * 0.0022) { cx += P.getX(j); cy += P.getY(j); cz += P.getZ(j); c++; } }
        const k = 0.5 - 0.36 * sstep(0.012, 0.075, Math.abs(x));
        np[i * 3] = cx / c + (x - cx / c) * k; np[i * 3 + 1] = cy / c + (y - cy / c) * k; np[i * 3 + 2] = cz / c + (z - cz / c) * k;
      }
      for (let i = 0; i < count; i++) P.setXYZ(i, np[i * 3], np[i * 3 + 1], np[i * 3 + 2]);
    }
    P.needsUpdate = true;
  }
  // --- 2. yeux : globes enfonces, paupieres moulees dessus ---
  let eyes = null;
  if (furMesh && eyeMesh) eyes = fitEyes(furMesh, info.get(furMesh).rest, eyeMesh, info.get(eyeMesh).rest);
  // --- 3. robe : teinte, zones creme (voir paintCoat) ---
  if (furMesh) paintCoat(furMesh, info.get(furMesh).rest, info.get(furMesh).zw);
  // --- 4. normales, attributs du pelage ---
  for (const mesh of meshes) {
    const g = mesh.geometry, P = g.attributes.position, count = P.count, { rest, rn, zw } = info.get(mesh);
    // normales lisses : les sommets dedoubles le long des coutures d'UV (meme position d'origine) partagent leur normale
    g.computeVertexNormals();
    const N = g.attributes.normal, acc = new Map();
    // (meme position ET meme normale d'origine : les deux faces d'une oreille ou d'une moustache ne doivent pas s'annuler)
    const key = (i) => Math.round(rest[i * 3] * 2e4) + '_' + Math.round(rest[i * 3 + 1] * 2e4) + '_' + Math.round(rest[i * 3 + 2] * 2e4)
      + '_' + Math.round(rn[i * 3] * 3) + '_' + Math.round(rn[i * 3 + 1] * 3) + '_' + Math.round(rn[i * 3 + 2] * 3);
    for (let i = 0; i < count; i++) { const k = key(i); let a = acc.get(k); if (!a) acc.set(k, a = [0, 0, 0]); a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); }
    for (let i = 0; i < count; i++) {
      const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]);
      if (l > 1e-6) N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); else N.setXYZ(i, rn[i * 3], rn[i * 3 + 1] || 1, rn[i * 3 + 2]);
    }
    N.needsUpdate = true;
    g.computeBoundingBox(); g.computeBoundingSphere();
    if (mesh === furMesh) {
      const comb = new Float32Array(count * 4), fx = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        for (let k = 0; k < ZK.length; k++) w[ZK[k]] = zw[i * ZK.length + k];
        v.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]); n.fromBufferAttribute(N, i);
        furAt(v, n, w, o4); comb.set([o4.x, o4.y, o4.z, o4.w], i * 4);
        // respiration : les flancs et le ventre se soulevent, pas le dos ni les pattes
        fx[i] = (w.chest * 0.7 + w.spine + w.hips * 0.35) * (0.35 + 0.65 * Math.abs(n.x)) * sstep(0.262, 0.23, rest[i * 3 + 1]);
      }
      g.setAttribute('aComb', new THREE.BufferAttribute(comb, 4));
      g.setAttribute('aBreath', new THREE.BufferAttribute(fx, 1));
    }
  }
  const L = eyes && eyes[0], Rr = eyes && eyes[1];
  return { furMesh, eyeL: L ? L.c : new THREE.Vector3(EYE.x, EYE.y, EYE.z), eyeR: Rr ? Rr.c : new THREE.Vector3(-EYE.x, EYE.y, EYE.z), eyeRadius: EYE_FIT.radius,
    eyeAxis: L ? L.n : ORB.n.clone(), eyeAp: L ? new THREE.Vector2(L.au, L.av) : new THREE.Vector2(0.008, 0.006) };
}

// Truffe. Celle du modele est un triangle plat de 22 mm (un chat : 12 a 13 mm, bombee, avec deux narines en virgule).
// On la resserre, on l'arrondit et on lui donne des couleurs de sommets : narines et sillon median sombres.
function shapeNose(mesh, rest) {
  const P = mesh.geometry.attributes.position, col = new Float32Array(P.count * 3), cy = 0.2455;
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9, z1 = -9;
  for (let i = 0; i < P.count; i++) { x0 = Math.min(x0, P.getX(i)); x1 = Math.max(x1, P.getX(i)); y0 = Math.min(y0, P.getY(i)); y1 = Math.max(y1, P.getY(i)); z1 = Math.max(z1, P.getZ(i)); }
  const hx = (x1 - x0) / 2 || 1, hy = (y1 - y0) / 2 || 1, my = (y0 + y1) / 2;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const ox = rest[i * 3] / 0.0112, oy = (rest[i * 3 + 1] - cy) / 0.0065;     // coordonnees d'origine, -1..1
    const lx = x / hx, ly = (y - my) / hy, front = sstep(z1 - 0.006, z1 - 0.001, z);
    x *= 0.8; y = my + (y - my) * 0.86;                                         // plus etroite, moins haute
    z -= (0.0026 * lx * lx + 0.0012 * ly * ly + 0.0008) * front;                // bombee au lieu de plate
    // narines : deux virgules de part et d'autre du sillon median (peintes : creusees, le poil du museau passait au travers)
    const nd = Math.hypot((Math.abs(ox) - 0.36) / 0.2, (oy - 0.05 + 0.5 * (Math.abs(ox) - 0.36)) / 0.3), nostril = (1 - sstep(0.55, 1.1, nd)) * front;
    const groove = (1 - sstep(0.0, 0.1, Math.abs(ox))) * sstep(0.2, -0.3, oy) * front;
    P.setXYZ(i, x, y, z);
    const k = (1 - 0.82 * nostril) * (1 - 0.5 * groove) * (0.82 + 0.18 * sstep(-1, 0.6, oy));
    col[i * 3] = k; col[i * 3 + 1] = k * (0.94 + 0.06 * k); col[i * 3 + 2] = k * (0.92 + 0.08 * k);
  }
  mesh.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  P.needsUpdate = true;
}

// Robe. Les couleurs de sommets du modele sont un orange uniforme tres sature : on le desature un peu et on eclaircit en
// creme ce qui l'est chez un chat roux (menton, babines, gorge, poitrail, ventre, bout des pattes, tour des yeux).
const CREAM = [0.8, 0.63, 0.43];
function paintCoat(fur, rest, zw) {
  const C = fur.geometry.attributes.color; if (!C) return;
  const Z = (i, k) => zw[i * ZK.length + ZK.indexOf(k)], G = (d, s) => Math.exp(-(d * d) / (2 * s * s));
  for (let i = 0; i < C.count; i++) {
    let r = C.getX(i), g = C.getY(i), b = C.getZ(i);
    if (r + g + b < 0.45) continue;                                             // paroi de l'orbite, lisere des paupieres
    const x = Math.abs(rest[i * 3]), y = rest[i * 3 + 1], z = rest[i * 3 + 2];
    const l = 0.3 * r + 0.55 * g + 0.15 * b; r += (l - r) * COAT.desat; g += (l - g) * COAT.desat; b += (l - b) * COAT.desat;
    const head = Z(i, 'head'), fp = Z(i, 'fp'), hp = Z(i, 'hp');
    let k = head * (0.85 * sstep(0.234, 0.218, y) * sstep(0.185, 0.212, z) + 0.6 * G(x - 0.0095, 0.011) * G(y - 0.232, 0.009) * sstep(0.21, 0.235, z));
    if (head > 0.3) k += 0.3 * head * (1 - sstep(0.013, 0.021, orbitUVA(x, y, z, ob).rho));
    k += (Z(i, 'neck') + Z(i, 'chest')) * 0.75 * sstep(0.228, 0.19, y) * sstep(0.05, 0.12, z);
    k += (Z(i, 'spine') + 0.7 * Z(i, 'hips') + 0.5 * Z(i, 'chest')) * 0.55 * sstep(0.178, 0.152, y);
    k += (fp + hp) * 0.6 + (Z(i, 'fl') + Z(i, 'hl')) * 0.14;
    k = Math.min(k, 0.9) * COAT.cream;
    r += (CREAM[0] - r) * k; g += (CREAM[1] - g) * k; b += (CREAM[2] - b) * k;
    if (fp + hp > 0.3) { const d = 1 - 0.5 * toeGroove(x, y, z, fp > hp); r *= d; g *= d; b *= d; }
    C.setXYZ(i, r, g, b);
  }
  C.needsUpdate = true;
}
