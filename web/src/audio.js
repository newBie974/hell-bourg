// Ambiance sonore — Web Audio API, sans bibliotheque.
// Enregistrements CC0 (voir public/assets/audio/CREDITS.md) + sons de synthese
// (pas sur sol dur, saut, reception ; vent / ruisseau / cloche de secours si un fichier manque).

const BASE = import.meta.env.BASE_URL + 'assets/audio/';
const FICHIERS = {
  oiseaux: ['oiseaux.mp3'], vent: ['vent.mp3'], ruisseau: ['ruisseau.mp3'], ronron: ['ronron.mp3'],
  cloche: ['cloche.mp3'], coq: ['coq1.mp3', 'coq2.mp3'], chien: ['chien1.mp3', 'chien2.mp3'],
  miaou: ['miaou1.mp3', 'miaou2.mp3', 'miaou3.mp3'],
  herbe: ['pas_herbe1.mp3', 'pas_herbe2.mp3'], gravier: ['pas_gravier1.mp3', 'pas_gravier2.mp3'],
};
const EGLISE = { x: -165, z: 22 };          // Eglise Saint-Henri : la cloche vient de la
const PORTEE_EAU = 60;                      // m

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const dejaDit = new Set();
const avertir = (msg) => { if (!dejaDit.has(msg)) { dejaDit.add(msg); console.warn('[audio] ' + msg); } };

export async function init(ctx) {
  const { world } = ctx;
  // Les fichiers sont telecharges des maintenant (octets bruts) ; le decodage attend le clic « jouer ».
  const bruts = {};
  await Promise.all(Object.entries(FICHIERS).map(async ([nom, liste]) => {
    bruts[nom] = await Promise.all(liste.map(async (f) => {
      try {
        const r = await fetch(BASE + f);
        if (!r.ok || (r.headers.get('content-type') || '').includes('text/html')) throw new Error(r.status);
        return await r.arrayBuffer();
      } catch { avertir('fichier manquant : ' + f); return null; }
    }));
  }));

  // segments des cours d'eau (pour la distance au ruisseau)
  const eau = [];
  for (const w of world.water || []) for (let i = 1; i < (w.p?.length || 0); i++) eau.push(w.p[i - 1][0], w.p[i - 1][1], w.p[i][0], w.p[i][1]);
  function eauProche(x, z) {
    let bd = 1e12, bx = 0, bz = 0;
    for (let i = 0; i < eau.length; i += 4) {
      const ax = eau[i], az = eau[i + 1], dx = eau[i + 2] - ax, dz = eau[i + 3] - az, l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? clamp(((x - ax) * dx + (z - az) * dz) / l2) : 0;
      const px = ax + dx * t, pz = az + dz * t, d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < bd) { bd = d; bx = px; bz = pz; }
    }
    return { d: Math.sqrt(bd), x: bx, z: bz };
  }

  let ac = null, master = null, pret = false, muet = false, cable = false;
  const buf = {};                 // nom -> AudioBuffer[]
  const g = {};                   // gains nommes (oiseaux, vent, eau, ronron)
  let eauFiltre = null, eauPan = null, ventFiltre = null, bruit = null;
  const etat = { vent: 0, oiseaux: 0, eau: 0, dEau: Infinity, canopee: 0, surface: '', pas: 0, ponctuels: 0 };
  const matin = /morning|matin|misty/.test(ctx.params?.get('sky') || '');

  // ---------------------------------------------------------------- outils
  function tamponBruit(sec) {
    const b = ac.createBuffer(1, Math.floor(ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0);
    let l = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * 0.97 + w * 0.03; d[i] = w * 0.5 + l * 3; }   // blanc + grave
    return b;
  }
  // Rend un tampon bouclable sans couture : on rogne le bourrage mp3 et on fond la fin dans le debut.
  function bouclable(b, fondu = 1.5) {
    const sr = b.sampleRate, rogne = Math.floor(sr * 0.06), n = b.length - 2 * rogne, x = Math.min(Math.floor(sr * fondu), n >> 2);
    if (n < sr) return b;
    const out = ac.createBuffer(b.numberOfChannels, n - x, sr);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const s = b.getChannelData(c).subarray(rogne, rogne + n), d = out.getChannelData(c);
      d.set(s.subarray(0, n - x));
      for (let i = 0; i < x; i++) { const k = i / x; d[i] = s[i] * Math.sqrt(k) + s[n - x + i] * Math.sqrt(1 - k); }
    }
    return out;
  }
  function boucle(b, dest, vol = 0) {
    const s = ac.createBufferSource(); s.buffer = b; s.loop = true;
    const gn = ac.createGain(); gn.gain.value = vol;
    s.connect(gn).connect(dest); s.start(0, Math.random() * b.duration);
    return gn;
  }
  const vers = (param, v, tc = 0.4) => param.setTargetAtTime(v, ac.currentTime, tc);
  // Son ponctuel : tampon -> (passe-bas) -> gain -> panoramique -> master
  function jouer(b, { vol = 1, pan = 0, rate = 1, lp = 0, quand = 0 } = {}) {
    if (!ac || !b) return;
    const s = ac.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const gn = ac.createGain(); gn.gain.value = vol;
    let n = s;
    if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n.connect(f); n = f; }
    n.connect(gn); n = gn;
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p; }
    n.connect(master); s.start(ac.currentTime + quand);
  }
  const auHasard = (nom) => { const l = (buf[nom] || []).filter(Boolean); return l.length ? l[(Math.random() * l.length) | 0] : null; };
  // Rafale de bruit filtree (pas, griffes, choc)
  function souffle({ dur = 0.05, vol = 0.1, type = 'lowpass', f = 900, q = 0.7, quand = 0, pan = 0 }) {
    if (!ac || !bruit) return;
    const t0 = ac.currentTime + quand;
    const s = ac.createBufferSource(); s.buffer = bruit;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const gn = ac.createGain(); gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let n = s.connect(fl).connect(gn);
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
    n.connect(master);
    s.start(t0, Math.random() * (bruit.duration - dur - 0.05), dur + 0.03);
  }
  function coupSourd(vol) {                       // reception : sinus grave descendant + bruit etouffe
    const t0 = ac.currentTime, o = ac.createOscillator(), gn = ac.createGain();
    o.frequency.setValueAtTime(105, t0); o.frequency.exponentialRampToValueAtTime(48, t0 + 0.11);
    gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.006); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    o.connect(gn).connect(master); o.start(t0); o.stop(t0 + 0.2);
    souffle({ dur: 0.09, vol: vol * 0.7, f: 420 });
  }
  function clocheSynth(vol, pan) {                // secours : partiels inharmoniques
    const t0 = ac.currentTime, sortie = ac.createGain(); sortie.gain.value = vol;
    let n = sortie; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n = sortie.connect(p); }
    n.connect(master);
    for (const [r, a, d] of [[0.5, 0.5, 7], [1, 1, 6], [1.19, 0.6, 4.5], [1.5, 0.4, 3.5], [2, 0.5, 2.8], [2.51, 0.25, 2], [3.01, 0.18, 1.4]]) {
      const o = ac.createOscillator(), gn = ac.createGain(); o.frequency.value = 520 * r;
      gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(a * 0.2, t0 + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(gn).connect(sortie); o.start(t0); o.stop(t0 + d + 0.1);
    }
  }

  // ---------------------------------------------------------------- demarrage (clic « jouer »)
  async function start() {
    if (ac) { ac.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { avertir('Web Audio indisponible'); return; }
    try {
      ac = new AC();
      ac.resume?.().catch?.(() => {});
      master = ac.createGain(); master.gain.value = 0;
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.01; comp.release.value = 0.3;
      master.connect(comp).connect(ac.destination);
      master.gain.setTargetAtTime(muet ? 0 : 0.9, ac.currentTime + 0.1, 1.2);      // fondu d'entree
      // si le navigateur garde le contexte suspendu (demarrage sans geste), on le relance au premier geste
      const relance = () => { if (ac.state === 'suspended') ac.resume?.().catch?.(() => {}); };
      addEventListener('pointerdown', relance); addEventListener('keydown', relance);
      bruit = tamponBruit(3);

      const decode = (ab) => new Promise((res) => {
        if (!ab) return res(null);
        try { const p = ac.decodeAudioData(ab.slice(0), res, () => res(null)); p?.catch?.(() => res(null)); } catch { res(null); }
      });
      await Promise.all(Object.keys(bruts).map(async (nom) => {
        buf[nom] = await Promise.all(bruts[nom].map(decode));
        if (buf[nom].some((b, i) => !b && bruts[nom][i])) avertir('decodage impossible : ' + nom);
      }));

      // --- nappes ---
      if (buf.oiseaux[0]) g.oiseaux = boucle(bouclable(buf.oiseaux[0], 2), master);
      ventFiltre = ac.createBiquadFilter(); ventFiltre.type = 'lowpass'; ventFiltre.frequency.value = 2500; ventFiltre.connect(master);
      if (buf.vent[0]) g.vent = boucle(bouclable(buf.vent[0], 2), ventFiltre);
      else {                                       // vent de synthese : bruit passe-bande lent
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.4; bp.connect(ventFiltre);
        g.vent = boucle(bruit, bp); g.ventSynth = true;
      }
      eauFiltre = ac.createBiquadFilter(); eauFiltre.type = 'lowpass'; eauFiltre.frequency.value = 900;
      eauPan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
      eauFiltre.connect(eauPan).connect(master);
      if (buf.ruisseau[0]) g.eau = boucle(bouclable(buf.ruisseau[0], 1.2), eauFiltre);
      else {                                       // ruisseau de synthese
        const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700; hp.connect(eauFiltre);
        g.eau = boucle(bruit, hp); g.eauSynth = true;
      }
      if (buf.ronron[0]) g.ronron = boucle(bouclable(buf.ronron[0], 0.8), master);
      pret = true;
      console.info('[audio] pret —', Object.entries(buf).map(([n, l]) => n + ' ' + l.map((b) => (b ? b.duration.toFixed(1) + ' s' : 'absent')).join('/')).join(', '));
    } catch (e) { avertir('initialisation impossible : ' + (e?.message || e)); }
  }

  function basculerMuet() {
    muet = !muet;
    if (master) { master.gain.cancelScheduledValues(ac.currentTime); vers(master.gain, muet ? 0 : 0.9, 0.12); }
    dispatchEvent(new CustomEvent('hb:son', { detail: { muet } }));
  }

  // ---------------------------------------------------------------- pas, saut, miaulement
  function surface(x, z) {
    const s = world.surfaceAt(x, z);
    if (s.asphalt > 0.45 || s.concrete > 0.45) return 'dur';
    if (s.dirt > 0.45) return 'gravier';
    return 'herbe';
  }
  let phasePas = 0, cote = 1, dernierMiaou = -1;
  function pas(cat, force = 1) {
    const sf = surface(cat.pos.x, cat.pos.z); etat.surface = sf; etat.pas++;
    const v = clamp(0.25 + cat.speed * 0.12, 0.25, 1) * force;      // plus discret au pas
    cote = -cote;
    const b = sf === 'dur' ? null : auHasard(sf);
    if (b) jouer(b, { vol: v * (sf === 'herbe' ? 0.07 : 0.085), rate: rnd(1.5, 1.9), lp: sf === 'herbe' ? 3200 : 5200, pan: cote * 0.08 });
    else if (sf === 'dur') {                      // coussinet sur sol dur : tres doux
      souffle({ dur: 0.045, vol: v * 0.075, f: rnd(650, 900), pan: cote * 0.08 });
      souffle({ dur: 0.012, vol: v * 0.02, type: 'bandpass', f: 2600, q: 1.5, pan: cote * 0.08 });
    } else souffle({ dur: 0.07, vol: v * 0.07, type: 'bandpass', f: sf === 'herbe' ? 1500 : 2400, q: 0.6, pan: cote * 0.08 });
  }
  function miauler() {
    const l = (buf.miaou || []).map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
    if (!ac || !l.length) return;
    let i = l[(Math.random() * l.length) | 0];
    if (l.length > 1 && i === dernierMiaou) i = l[(l.indexOf(i) + 1) % l.length];
    dernierMiaou = i;
    jouer(buf.miaou[i], { vol: 0.5, rate: rnd(0.94, 1.08) });
  }
  function sauter() { if (!pret) return; for (let i = 0; i < 3; i++) souffle({ dur: 0.022, vol: 0.035, type: 'highpass', f: rnd(2800, 4500), quand: i * rnd(0.018, 0.03) }); }
  function atterrir(v, cat) { if (!pret) return; const k = clamp((v || 0) / 11); coupSourd(0.06 + 0.3 * k); if (cat) pas(cat, 1.2 + k); }

  // ---------------------------------------------------------------- sons ponctuels lointains
  let tCoq = rnd(6, 20), tChien = rnd(15, 45), tCloche = rnd(40, 90);
  function ponctuels(t, cat) {
    if (t > tCoq) {
      tCoq = t + (matin ? rnd(18, 45) : rnd(45, 120));
      jouer(auHasard('coq'), { vol: rnd(0.07, 0.2), pan: rnd(-0.9, 0.9), lp: rnd(1800, 4200), rate: rnd(0.95, 1.05) }); etat.ponctuels++;
    }
    if (t > tChien) {
      tChien = t + rnd(50, 140);
      const b = auHasard('chien'), pan = rnd(-0.9, 0.9), vol = rnd(0.05, 0.13), lp = rnd(1400, 3000), n = b && b.duration < 1 ? 2 + ((Math.random() * 3) | 0) : 1;
      for (let i = 0; i < n; i++) jouer(b, { vol, pan, lp, quand: i * rnd(0.45, 0.7) }); etat.ponctuels++;
    }
    if (t > tCloche) {
      tCloche = t + rnd(170, 320);
      // la cloche vient de l'eglise : direction et distance reelles
      const dx = EGLISE.x - cat.pos.x, dz = EGLISE.z - cat.pos.z, d = Math.hypot(dx, dz) || 1;
      const pan = ((dx * Math.cos(cat.camYaw) - dz * Math.sin(cat.camYaw)) / d) * 0.8 * clamp(d / 30);
      const vol = 0.1 + 0.3 * clamp(1 - d / 500), b = auHasard('cloche');
      if (b) jouer(b, { vol, pan, lp: 6000 - 3500 * clamp(d / 600) }); else clocheSynth(vol * 0.6, pan);
      etat.ponctuels++;
    }
  }

  // ---------------------------------------------------------------- boucle
  let tEnv = 0;
  function update(dt, t, c) {
    const cat = c.cat, input = c.input;
    if (!cat) return;
    if (!cable && input) {
      cable = true;
      const avK = input.onKey; input.onKey = (code) => { avK && avK(code); if (code === 'KeyM') basculerMuet(); };
      const avM = cat.onMeow; cat.onMeow = () => { avM && avM(); miauler(); };
      const avJ = cat.onJump; cat.onJump = () => { avJ && avJ(); sauter(); };
      const avL = cat.onLand; cat.onLand = (v) => { avL && avL(v); atterrir(v, cat); };
    }
    if (!pret) return;

    // pas : cadence proportionnelle a la vitesse
    if (cat.onGround && cat.speed > 0.15) {
      phasePas += dt * clamp(2.1 + cat.speed * 1.05, 0, 8.5);
      if (phasePas >= 1) { phasePas -= 1; pas(cat); }
    } else phasePas = 0.6;

    if (t < tEnv) return;
    tEnv = t + 0.12;
    const x = cat.pos.x, z = cat.pos.z, y = c.camera?.position.y ?? cat.pos.y;
    // canopee moyenne autour du chat
    let can = world.vegAt(x, z).canopy;
    for (let i = 0; i < 4; i++) can += world.vegAt(x + (i < 2 ? (i ? 9 : -9) : 0), z + (i > 1 ? (i > 2 ? 9 : -9) : 0)).canopy;
    can /= 5; etat.canopee = can;
    // vent : plus fort en altitude et a decouvert, avec des rafales lentes
    const alt = clamp((y - 880) / 180), rafale = 0.75 + 0.25 * Math.sin(t * 0.23) * Math.sin(t * 0.071 + 1.3) + 0.12 * Math.sin(t * 0.9);
    etat.vent = (0.22 + 0.5 * alt + 0.28 * (1 - can)) * rafale;
    if (g.vent) { vers(g.vent.gain, etat.vent * (g.ventSynth ? 0.2 : 0.38), 0.8); vers(ventFiltre.frequency, 1400 + 5000 * etat.vent, 0.8); }
    // oiseaux : plus presents sous les arbres
    etat.oiseaux = 0.3 + 0.7 * can;
    if (g.oiseaux) vers(g.oiseaux.gain, etat.oiseaux * 0.6, 1.2);
    // ruisseau : volume selon la distance au cours d'eau le plus proche, place dans l'espace
    const e = eauProche(x, z); etat.dEau = e.d;
    const k = clamp(1 - e.d / PORTEE_EAU); etat.eau = k * k;
    if (g.eau) {
      vers(g.eau.gain, etat.eau * (g.eauSynth ? 0.25 : 0.75), 0.35);
      vers(eauFiltre.frequency, 700 + 9000 * k * k, 0.35);
      // droite camera = (cos camYaw, -sin camYaw)
      if (eauPan.pan) vers(eauPan.pan, e.d > 0.5 ? clamp(((e.x - x) * Math.cos(cat.camYaw) - (e.z - z) * Math.sin(cat.camYaw)) / e.d, -1, 1) * 0.75 * clamp(e.d / 8) : 0, 0.25);
    }
    if (g.ronron) vers(g.ronron.gain, cat.sitting ? 0.4 : 0, cat.sitting ? 1.2 : 0.25);
    ponctuels(t, cat);
  }

  const api = {
    update, start, etat, miauler,
    get contexte() { return ac; }, get tampons() { return buf; }, get gains() { return g; }, get muet() { return muet; },
    basculerMuet,
  };
  window.__audio = api;          // pour le debogage
  return api;
}
