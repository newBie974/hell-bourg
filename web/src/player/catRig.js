import * as THREE from 'three';

// Squelette du chat : cinematique dans le repere du modele (z = avant, y = haut, unites du fichier), pattes posees par
// cinematique inverse. Les animations fournies font des foulees trois fois trop courtes pour les vitesses du jeu : les pattes
// patinaient. Ici chaque patte suit une trajectoire calculee (appui qui recule exactement a la vitesse du sol, puis retour
// en l'air), calee sur la cadence et l'ordre des posers des animations d'origine, qui restent en charge du dos et du cou.

const LEGS = [
  { key: 'FL', names: ['Front_Upper_L', 'Front_Lower_L', 'Front_Pastern_L', 'Front_Paw_L'], front: true },
  { key: 'FR', names: ['Front_Upper_R', 'Front_Lower_R', 'Front_Pastern_R', 'Front_Paw_R'], front: true },
  { key: 'HL', names: ['Hind_Upper_L', 'Hind_Lower_L', 'Hind_Pastern_L', 'Hind_Paw_L'], front: false },
  { key: 'HR', names: ['Hind_Upper_R', 'Hind_Lower_R', 'Hind_Pastern_R', 'Hind_Paw_R'], front: false },
];
// ordre des posers si une animation ne permet pas de le mesurer (phase du milieu de l'appui)
const FALLBACK = { Walk: [0.25, 0.75, 0.0, 0.5], Trot: [0.0, 0.5, 0.5, 0.0], Run: [0.1, 0.2, 0.6, 0.7] };
const X = new THREE.Vector3(1, 0, 0);
const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

export function createRig(model, mixer, act) {
  const bones = {}, list = [];
  model.traverse((o) => { if (o.isBone) { bones[o.name] = o; list.push(o); } });
  // --- cinematique directe dans le repere du modele (les noeuds intermediaires n'ont pas d'echelle) ---
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
  const Q = (o, out) => { if (o === model) return out.identity(); Q(o.parent, out); return out.multiply(o.quaternion); };
  const P = (o, out) => {
    if (o === model) return out.set(0, 0, 0);
    const chain = []; for (let n = o; n !== model; n = n.parent) chain.push(n);
    out.set(0, 0, 0); q3.identity();
    for (let i = chain.length - 1; i >= 0; i--) { out.add(v5.copy(chain[i].position).applyQuaternion(q3)); q3.multiply(chain[i].quaternion); }
    return out;
  };
  const setQ = (bone, qModel) => { Q(bone.parent, q1).invert(); bone.quaternion.copy(q1.multiply(qModel)).normalize(); };
  // rotation d'un os autour d'un axe exprime dans le repere du modele
  const rot = (name, axis, angle) => {
    const b = bones[name]; if (!b || !angle) return;
    Q(b, q1); q2.setFromAxisAngle(axis, angle); q2.multiply(q1); setQ(b, q2);
  };

  // --- pose de repos ---
  const rest = new Map();
  for (const b of list) rest.set(b, { q: b.quaternion.clone(), p: b.position.clone(), qm: Q(b, new THREE.Quaternion()).clone(), pm: P(b, new THREE.Vector3()).clone() });
  // instantane de la pose purement animee : le melangeur ne reecrit une valeur que si elle change, il faut donc lui rendre
  // ses valeurs avant chaque mise a jour, sinon nos retouches s'accumulent
  const snap = list.map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() }));
  const restore = () => { for (const s of snap) { s.b.quaternion.copy(s.q); s.b.position.copy(s.p); } };
  const capture = () => { for (const s of snap) { s.q.copy(s.b.quaternion); s.p.copy(s.b.position); } };

  const legs = LEGS.filter((l) => l.names.every((n) => bones[n])).map((l) => {
    const [upper, lower, pastern, paw] = l.names.map((n) => bones[n]);
    const toe = rest.get(paw).pm.clone(), wrist = rest.get(pastern).pm.clone();
    return { ...l, upper, lower, pastern, paw, toe, vec: wrist.clone().sub(toe), qPastern: rest.get(pastern).qm.clone(), qPaw: rest.get(paw).qm.clone(),
      upperRestP: rest.get(upper).p.clone(), side: toe.x >= 0 ? 1 : -1, off: 0, adapt: 0, target: new THREE.Vector3(), theta: 0, planted: 0, sigma: 0 };
  });

  // --- mesure des animations de deplacement : pour chaque patte, phase du milieu de l'appui ---
  const gait = {};
  const all = Object.values(act);
  for (const name of ['Walk', 'Trot', 'Run']) {
    const a = act[name]; if (!a) continue;
    const saved = all.map((x) => x.getEffectiveWeight()); all.forEach((x) => x.setEffectiveWeight(x === a ? 1 : 0));
    const N = 48, dur = a.getClip().duration, ys = legs.map(() => []), zs = legs.map(() => []);
    for (let i = 0; i < N; i++) { a.time = (i / N) * dur; a.timeScale = 0; mixer.update(0); legs.forEach((l, k) => { P(l.paw, v1); ys[k].push(v1.y); zs[k].push(v1.z); }); }
    gait[name] = legs.map((l, k) => {
      const lo = Math.min(...ys[k]), hi = Math.max(...ys[k]); let sx = 0, sy = 0, n = 0;
      for (let i = 0; i < N; i++) if (ys[k][i] < lo + (hi - lo) * 0.3 && zs[k][(i + 1) % N] < zs[k][i]) { const an = (i / N) * Math.PI * 2; sx += Math.cos(an); sy += Math.sin(an); n++; }
      const ok = n > 2 && hi - lo > 0.004 && Math.hypot(sx, sy) / n > 0.3;
      return { phase: ok ? (Math.atan2(sy, sx) / (Math.PI * 2) + 1) % 1 : FALLBACK[name][k], measured: ok, duty: n / N, lift: hi - lo, reach: Math.max(...zs[k]) - Math.min(...zs[k]) };
    });
    all.forEach((x, i) => x.setEffectiveWeight(saved[i]));
  }
  mixer.update(0); capture();

  // --- pattes ---
  const T = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), dir = new THREE.Vector3(), perp = new THREE.Vector3(), nb = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qd = new THREE.Quaternion(), pastQ = new THREE.Quaternion(), pawQ = new THREE.Quaternion();
  function solveLeg(l, wrist, theta, thetaPaw, w, poleX = 0) {
    // cible du poignet / jarret : melange avec la pose de l'animation
    P(l.pastern, c); T.copy(c).lerp(wrist, w);
    Q(l.pastern, qa); const qPast = qb.setFromAxisAngle(X, theta).multiply(l.qPastern); qa.slerp(qPast, w); pastQ.copy(qa);
    Q(l.paw, qa); const qPaw = qb.setFromAxisAngle(X, thetaPaw).multiply(l.qPaw); qa.slerp(qPaw, w); pawQ.copy(qa);
    P(l.upper, a); P(l.lower, b);
    const la = a.distanceTo(b), lb = b.distanceTo(c);
    dir.copy(T).sub(a); const d0 = dir.length() || 1e-6; dir.multiplyScalar(1 / d0);
    const d = Math.min(Math.max(d0, Math.abs(la - lb) + 1e-4), (la + lb) * 0.996);
    const cosA = Math.min(Math.max((la * la + d * d - lb * lb) / (2 * la * d), -1), 1), sinA = Math.sqrt(1 - cosA * cosA);
    perp.set(poleX, 0, l.front ? -1 : 1); perp.addScaledVector(dir, -perp.dot(dir)).normalize();     // coude vers l'arriere, genou vers l'avant
    nb.copy(dir).multiplyScalar(cosA * la).addScaledVector(perp, sinA * la);                      // epaule -> coude voulu
    qd.setFromUnitVectors(v1.copy(b).sub(a).normalize(), v2.copy(nb).normalize());
    Q(l.upper, qa); setQ(l.upper, qd.multiply(qa));
    P(l.lower, b); P(l.pastern, c);
    v3.copy(a).addScaledVector(dir, d);
    qd.setFromUnitVectors(v1.copy(c).sub(b).normalize(), v2.copy(v3).sub(b).normalize());
    Q(l.lower, qa); setQ(l.lower, qd.multiply(qa));
    setQ(l.pastern, pastQ); setQ(l.paw, pawQ);
  }

  const wristOf = new THREE.Vector3(), toeT = new THREE.Vector3(), rv = new THREE.Vector3();
  // st : { phase, duty, stanceTime, vz, omega (vitesses en unites du modele), wGround, wAir, air (-1..1), weights {Walk,Trot,Run}, run (0..1), groundAt(leg, toe) -> dy, dt }
  function updateLegs(st) {
    const wIK = Math.max(st.wGround, st.wAir);
    // phase d'appui de chaque patte : moyenne circulaire des animations en cours
    for (let k = 0; k < legs.length; k++) {
      let sx = 0, sy = 0;
      for (const n in gait) { const g = gait[n][k], ww = st.weights[n] || 0, an = g.phase * Math.PI * 2; sx += Math.cos(an) * ww; sy += Math.sin(an) * ww; }
      if (Math.hypot(sx, sy) > 0.05) legs[k].off = (Math.atan2(sy, sx) / (Math.PI * 2) + 1) % 1;
    }
    if (wIK < 0.002) { for (const l of legs) { l.planted = 0; l.adapt = 0; } return; }
    for (const l of legs) {
      const mid = l.toe, bias = l.front ? 0.03 : 0.012;
      // balayage de l'appui : le pied recule a la vitesse du sol (translation + rotation du corps)
      const sxx = st.omega * mid.z * st.stanceTime, szz = (st.vz - st.omega * mid.x) * st.stanceTime;
      let u = (st.phase - l.off + 1.5) % 1 - 0.5, x, y, z, th, thPaw, planted;
      if (Math.abs(u) < st.duty / 2) {
        const sg = u / st.duty + 0.5;                                   // 0 = poser, 1 = lever
        x = mid.x - sxx * (sg - 0.5); z = mid.z + bias - szz * (sg - 0.5); y = mid.y;
        th = -0.22 + 0.8 * sg * sg * sstep(0.05, 0.25, Math.abs(szz) * 4); thPaw = 0; planted = 1; l.sigma = sg;   // le talon se leve en fin d'appui
      } else {
        const sw = (u > 0 ? u - st.duty / 2 : u + 1 - st.duty / 2) / (1 - st.duty), e = sw * sw * (3 - 2 * sw);
        const lift = (l.front ? 0.03 : 0.024) + 0.02 * st.run + Math.min(Math.abs(szz), 0.2) * 0.12;
        x = mid.x + sxx * (e - 0.5); z = mid.z + bias + szz * (e - 0.5); y = mid.y + lift * Math.pow(Math.sin(Math.PI * Math.pow(sw, 0.85)), 1.2);
        const amp = sstep(0.05, 0.25, Math.abs(szz) * 4);
        th = (0.58 + (-0.22 - 0.58) * e) * amp + (l.front ? 0.75 : 0.5) * Math.sin(Math.PI * sw) * (0.4 + 0.6 * amp); thPaw = th * 0.75; planted = 0; l.sigma = -1;
      }
      // en l'air : pattes regroupees a l'apogee, tendues vers l'arriere a l'impulsion, vers l'avant a la reception
      if (st.wAir > 0.001) {
        const up = Math.max(st.air, 0), dn = Math.max(-st.air, 0), apex = 1 - Math.abs(st.air);
        const ax = mid.x * (1 - 0.15 * apex);
        const az = l.front ? mid.z + 0.03 + 0.055 * dn + 0.03 * up : mid.z - 0.085 * up + 0.035 * apex + 0.065 * dn;
        const ay = l.front ? mid.y + 0.055 * apex + 0.04 * up + 0.006 * dn : mid.y + 0.012 * up + 0.06 * apex + 0.02 * dn;
        const ath = l.front ? 0.95 * apex + 0.6 * up - 0.15 * dn : 0.85 * up + 0.55 * apex - 0.05 * dn;
        x += (ax - x) * st.wAir; y += (ay - y) * st.wAir; z += (az - z) * st.wAir; th += (ath - th) * st.wAir; thPaw += (ath * 0.7 - thPaw) * st.wAir; planted *= 1 - st.wAir;
      }
      toeT.set(x, y, z);
      // le pied se pose sur la vraie surface (bordure, marche), pas sur le plan moyen
      const dy = st.wAir < 0.5 ? st.groundAt(toeT) : 0;
      l.adapt += (dy - l.adapt) * Math.min(1, st.dt * 22);
      toeT.y += l.adapt * (planted ? 1 : 0.6);
      l.planted = planted; l.theta = th; l.target.copy(toeT);
      // l'epaule glisse le long du thorax avec la foulee (omoplate), ce qui allonge la portee des anterieurs
      // (et, plus discretement, la hanche : la cuisse pivote moins et ne sort plus de la croupe)
      {
        const slide = (l.front ? Math.min(Math.max((z - mid.z - bias) * 0.38, -0.034), 0.034) : Math.min(Math.max((z - mid.z - bias) * 0.28, -0.022), 0.022)) * st.wGround * (1 - st.wAir);
        Q(l.upper.parent, q1).invert(); l.upper.position.copy(l.upperRestP).add(v1.set(0, 0, slide).applyQuaternion(q1));
      }
      rv.copy(l.vec).applyAxisAngle(X, th); wristOf.copy(toeT).add(rv);
      solveLeg(l, wristOf, th, thPaw, wIK);
    }
  }

  // --- pose assise ---
  // L'animation fournie assoit le chat comme un chien qui s'etire : dos presque a plat, anterieurs loin devant, genoux en
  // pointe au-dessus du flanc. On la corrige : bassin bascule sous le corps, dos voute, anterieurs joints a l'aplomb des
  // epaules, cuisses couchees le long du ventre (jarret sous la hanche, pied a plat), queue enroulee au sol.
  // Le buste est redresse (bassin presque vertical, dos rond, encolure droite) et les anterieurs ramenes entre les pieds :
  // sinon le chat est penche en avant, tete basse, sur des pattes avant tendues loin devant lui.
  const SIT = { hips: -0.8, spine: 0.2, chest: 0.5, neck: -0.85, head: 0.58, rootY: 0, rootZ: 0, fx: 0.013, fz: 0.0, hx: 0.05, hz: -0.05, hth: -1.15, knee: 0.45,
    tail: [0.3, 0.8, 1.3, 1.75, 2.1, 2.4], tailSide: 1, tailY: 0.017 };
  const tailB = [1, 2, 3, 4, 5, 6].map((i) => bones['Tail' + i]).filter(Boolean);
  const tailRest = tailB.map((b, i) => { const j = Math.min(i, tailB.length - 2); return rest.get(tailB[j + 1]).pm.clone().sub(rest.get(tailB[j]).pm); });
  const tailLen = tailRest.map((d) => d.length()); tailRest.forEach((d) => d.normalize());
  for (const l of legs) l.reach = rest.get(l.upper).pm.distanceTo(rest.get(l.lower).pm) + rest.get(l.lower).pm.distanceTo(rest.get(l.pastern).pm);
  const sitT = new THREE.Vector3(), sitW = new THREE.Vector3(), td = new THREE.Vector3();
  function sitPose(k, flick = 0) {
    if (k < 0.002) return;
    const t = SIT;
    if (bones.Root) { bones.Root.position.y += t.rootY * k; bones.Root.position.z += t.rootZ * k; }
    rot('Hips', X, t.hips * k); rot('Spine', X, t.spine * k); rot('Chest', X, t.chest * k);
    // les anterieurs doivent atteindre le sol : si l'epaule est trop haute, le dos se couche un peu plus
    const fl = legs.find((l) => l.front);
    if (fl) for (let it = 0; it < 3; it++) {
      sitW.set(fl.side * t.fx, fl.toe.y, t.fz).add(fl.vec); P(fl.upper, sitT);
      const over = sitT.distanceTo(sitW) - fl.reach * 0.985;
      if (over > 0.0005) rot('Spine', X, Math.min(over / 0.16, 0.3)); else break;
    }
    rot('Neck1', X, t.neck * k); rot('Head', X, t.head * k);
    for (const l of legs) {
      if (l.front) { sitW.set(l.side * t.fx, l.toe.y, t.fz).add(l.vec); solveLeg(l, sitW, 0, 0, k); }
      else { sitW.copy(l.vec).applyAxisAngle(X, t.hth); sitW.x += l.side * t.hx; sitW.y += l.toe.y; sitW.z += t.hz; solveLeg(l, sitW, t.hth, 0, k, l.side * t.knee); }
    }
    // queue : descend au sol puis s'enroule sur le cote, vers les pattes
    tailB.forEach((b, i) => {
      P(b, sitT);
      const ph = t.tail[i] + (i > 3 ? flick * 0.5 : 0), dy = Math.min(Math.max((t.tailY - sitT.y) / tailLen[i], -0.8), 0.4), c = Math.sqrt(1 - dy * dy);
      td.set(t.tailSide * Math.sin(ph) * c, dy, -Math.cos(ph) * c);
      q2.setFromUnitVectors(tailRest[i], td).multiply(rest.get(b).qm);
      Q(b, q1).slerp(q2, k); q2.copy(q1); setQ(b, q2);
    });
  }

  return { bones, legs, gait, rest, rot, Q, P, setQ, restore, capture, updateLegs, sitPose, SIT };
}
