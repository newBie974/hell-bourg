// Ambiance du chargement et de l'accueil : oiseaux de La Reunion, vent leger, et une nappe musicale tres calme
// generee dans le navigateur. Un navigateur n'autorise aucun son avant un geste : elle demarre au premier clic
// (bouton « Activer le son » ou n'importe quel clic sur la presentation) et s'efface quand le jeu commence.
const BASE = import.meta.env.BASE_URL + 'assets/audio/';
const direct = document.documentElement.classList.contains('direct');
const btn = document.getElementById('son');
let ac = null, master = null, etat = 'arret', coupe = false, minuterie = 0;

const note = (demi) => 293.66 * Math.pow(2, demi / 12);          // re3 = 0
// quatre accords lents en re majeur : re add9, si mineur 7, sol majeur 7, la 6
const ACCORDS = [[-12, 0, 7, 14, 16], [-15, -3, 4, 9, 14], [-19, -5, 2, 6, 11], [-17, -5, 4, 9, 14]];
const PENTA = [12, 14, 16, 19, 21, 24, 26, 28];

async function boucle(nom, gain, filtre) {
  try {
    const buf = await ac.decodeAudioData(await (await fetch(BASE + nom)).arrayBuffer());
    if (etat !== 'marche') return;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0;
    g.gain.setTargetAtTime(gain, ac.currentTime, 2.5);
    if (filtre) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filtre; s.connect(f).connect(g); } else s.connect(g);
    g.connect(master); s.start();
  } catch { /* son absent : la nappe suffit */ }
}

function nappe(sortie) {
  // echo long et doux, pour l'espace de la montagne
  const echo = ac.createDelay(1.5), retour = ac.createGain(), voile = ac.createBiquadFilter();
  echo.delayTime.value = 0.62; retour.gain.value = 0.42; voile.type = 'lowpass'; voile.frequency.value = 1500;
  echo.connect(voile).connect(retour).connect(echo); voile.connect(sortie);
  const bus = ac.createGain(); bus.gain.value = 1; bus.connect(sortie); bus.connect(echo);
  let k = 0;
  const accord = () => {
    if (etat !== 'marche') return;
    const t = ac.currentTime, duree = 13;
    for (const d of ACCORDS[k % ACCORDS.length]) for (const des of [-4, 5]) {
      const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = d < -6 ? 'sine' : 'triangle'; o.frequency.value = note(d); o.detune.value = des;
      f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 0.3;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(d < -6 ? 0.05 : 0.026, t + 4.5); g.gain.setTargetAtTime(0, t + duree - 4, 2.4);
      o.connect(f).connect(g).connect(bus); o.start(t); o.stop(t + duree + 9);
    }
    // quelques notes claires, espacees, comme des gouttes
    for (let i = 0, quand = 1.5 + Math.random() * 2; i < 3 && quand < duree - 2; i++, quand += 2.8 + Math.random() * 3.5) {
      const o = ac.createOscillator(), g = ac.createGain(), d = PENTA[(Math.random() * PENTA.length) | 0];
      o.type = 'sine'; o.frequency.value = note(d);
      g.gain.setValueAtTime(0, t + quand); g.gain.linearRampToValueAtTime(0.034, t + quand + 0.03); g.gain.setTargetAtTime(0, t + quand + 0.08, 0.9);
      o.connect(g).connect(bus); o.start(t + quand); o.stop(t + quand + 6);
    }
    k++; minuterie = setTimeout(accord, 9000);
  };
  accord();
}

function libelle() { if (btn) { btn.textContent = etat !== 'marche' ? 'Activer le son' : coupe ? 'Remettre le son' : 'Couper le son'; btn.setAttribute('aria-pressed', String(etat === 'marche' && !coupe)); } }

function demarrer() {
  if (etat !== 'arret') return;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); etat = 'marche';
    master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    master.gain.setTargetAtTime(0.85, ac.currentTime + 0.05, 1.6);
    const musique = ac.createGain(); musique.gain.value = 1; musique.connect(master);
    nappe(musique); boucle('oiseaux.mp3', 0.5); boucle('vent.mp3', 0.13, 1800);
  } catch { etat = 'fini'; }
  libelle();
}
function arreter() {
  if (etat !== 'marche') { etat = 'fini'; if (btn) btn.hidden = true; return; }
  etat = 'fini'; clearTimeout(minuterie); if (btn) btn.hidden = true;
  const ctx = ac; master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, 0.9);
  setTimeout(() => ctx.close().catch(() => {}), 5000);
}

if (direct) { if (btn) btn.hidden = true; } else {
  btn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (etat === 'arret') { demarrer(); return; }
    if (etat !== 'marche') return;
    coupe = !coupe; master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(coupe ? 0 : 0.85, ac.currentTime, 0.25); libelle();
  });
  // le premier clic sur la presentation ou l'accueil suffit a lancer l'ambiance
  const premier = (e) => { if (e.target?.closest?.('#son, #play, #fly, a')) return; removeEventListener('pointerdown', premier, true); if (etat === 'arret') demarrer(); };
  addEventListener('pointerdown', premier, true);
  addEventListener('hb:jeu', arreter, { once: true });
  libelle();
}
