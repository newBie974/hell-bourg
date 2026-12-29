// Test de bout en bout des cas d'usage, dans un Chrome sans fenetre.
//   node tests/parcours.mjs [url de base]        (defaut : http://localhost:5174)
// Profil ordinateur (clavier) puis profil telephone (ecran tactile). Sortie : une ligne OK / ECHEC par cas.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
const BASE = (process.argv[2] || 'http://localhost:5174').replace(/\/$/, '');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dort = (s) => new Promise((r) => setTimeout(r, s * 1000));
const res = []; const note = (profil, cas, ok, detail = '') => { res.push({ profil, cas, ok }); console.log((ok ? 'OK     ' : 'ECHEC  ') + profil + ' | ' + cas + (detail ? ' — ' + detail : '')); };

async function session(profil, mobile, corps) {
  const port = 9340 + (mobile ? 1 : 0), dir = mkdtempSync(tmpdir() + '/hb-test-');
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--window-size=' + (mobile ? '844,390' : '1440,810'), 'about:blank'], { stdio: 'ignore' });
  try {
    let tabs; for (let k = 0; k < 40; k++) { await dort(0.5); try { tabs = await (await fetch('http://127.0.0.1:' + port + '/json')).json(); break; } catch { /* pas encore pret */ } }
    const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let id = 0; const att = new Map(), erreurs = [];
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && att.has(d.id)) { att.get(d.id)(d.result || d.error); att.delete(d.id); }
      if (d.method === 'Runtime.exceptionThrown') erreurs.push(String(d.params.exceptionDetails.exception?.description).slice(0, 200));
      if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') erreurs.push(d.params.args.map((a) => a.value || a.description).join(' ').slice(0, 200)); };
    const cdp = (method, params = {}) => new Promise((r) => { att.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'erreur page'); return r.result?.value; };
    await cdp('Runtime.enable'); await cdp('Page.enable');
    if (mobile) { await cdp('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 3, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
    const T = {
      ev, erreurs,
      aller: async (chemin) => { await cdp('Page.navigate', { url: BASE + chemin }); await dort(1); },
      attendre: async (expr, s = 120) => { for (let k = 0; k < s * 2; k++) { if (await ev(expr).catch(() => false)) return true; await dort(0.5); } return false; },
      touche: async (code, duree = 0.08, extra = {}) => { const key = code.replace(/^Key|^Digit/, '').replace('Space', ' '); await cdp('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: code === 'Tab' ? 9 : code === 'Escape' ? 27 : code === 'Space' ? 32 : key.toUpperCase().charCodeAt(0), ...extra }); await dort(duree); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', code, key }); await dort(0.15); },
      bas: (code) => cdp('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code.replace(/^Key/, '') }),
      haut: (code) => cdp('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code.replace(/^Key/, '') }),
      clic: (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`),
      centre: (sel) => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; })()`),
      doigt: (type, pts) => cdp('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) }),
      capture: async (fichier) => { const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 72 }); (await import('node:fs')).writeFileSync(fichier, Buffer.from(data, 'base64')); },
    };
    const cas = async (nom, f) => { try { const r = await f(); const ok = Array.isArray(r) ? r[0] : !!r; note(profil, nom, ok, Array.isArray(r) ? String(r[1] ?? '') : ''); } catch (e) { note(profil, nom, false, String(e.message).slice(0, 160)); } };
    await corps(T, cas);
    const uniques = [...new Set(erreurs)];
    note(profil, 'aucune erreur dans la console', uniques.length === 0, uniques.slice(0, 4).join(' / '));
    ws.close();
  } finally { ch.kill(); }
}

const POS = 'JSON.stringify([__game.cat.pos.x, __game.cat.pos.y, __game.cat.pos.z])';
const pos = async (T) => JSON.parse(await T.ev(POS));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const CAPT = process.env.CAPTURES;

async function commun(T, cas, mobile) {
  await T.aller('/?reset&souv=reset' + (mobile ? '' : '&notouch'));
  await cas('la présentation s’affiche avec son texte', async () => [await T.ev(`!!document.querySelector('#intro') && getComputedStyle(document.querySelector('#intro')).display !== 'none' && /Hell-Bourg/.test(document.querySelector('#intro').textContent)`)]);
  await cas('le village finit de charger', async () => [await T.attendre(`document.querySelector('#intro')?.classList.contains('pret') && !!window.__game`, 150)]);
  await cas('bouton « Activer le son » : le libellé change', async () => { const a = await T.ev(`document.querySelector('#son').textContent`); await T.clic('#son'); await dort(0.6); const b = await T.ev(`document.querySelector('#son').textContent`); return [a !== b, a + ' → ' + b]; });
  await cas('« Découvrir le village » mène à l’écran d’accueil', async () => { await T.clic('#igo'); await dort(1.5); return [await T.ev(`document.querySelector('#intro').classList.contains('parti') && !document.querySelector('#play').disabled`)]; });
  if (CAPT) await T.capture(`${CAPT}/test-${mobile ? 'tel' : 'ordi'}-accueil.jpg`);
  await cas('« Commandes » ouvre l’aide des touches', async () => { await T.clic('#howbtn'); await dort(0.4); const v = await T.ev(`(() => { const h = document.querySelector('#how'); return !!h && getComputedStyle(h).display !== 'none' && h.getBoundingClientRect().height > 20; })()`); await T.clic('#howbtn'); return [v]; });
  await cas('le lien « Crédits » pointe vers la page de crédits', async () => [await T.ev(`[...document.querySelectorAll('#start a')].some(a => /credits\\.html/.test(a.getAttribute('href')))`)]);
  await cas('« Entrer dans le village » lance le jeu', async () => { await T.clic('#play'); await dort(2.5); return [await T.ev(`document.querySelector('#start').classList.contains('gone') && !document.querySelector('#hud').hidden`)]; });
  await cas('le jeu tourne (images par seconde)', async () => { await dort(3); const f = await T.ev('window.__fps'); return [f >= 20, f + ' images/s']; });
  await cas('la mini-carte et le nom de la rue sont affichés', async () => [await T.ev(`!!document.querySelector('#carte canvas, canvas#carte, #carte') && document.querySelector('#place').textContent.trim().length > 2`), await T.ev(`document.querySelector('#place').textContent.trim()`)]);
}

await session('ordinateur', false, async (T, cas) => {
  await commun(T, cas, false);
  let p0 = await pos(T);
  await cas('Z fait avancer le chat', async () => { await T.bas('KeyW'); await dort(1.6); await T.haut('KeyW'); const p = await pos(T), d = dist(p, p0); return [d > 0.8, d.toFixed(1) + ' m']; });
  await cas('Maj fait courir plus vite', async () => { const a = await pos(T); await T.bas('KeyW'); await dort(1.2); await T.haut('KeyW'); const b = await pos(T); await dort(0.4); await T.bas('ShiftLeft'); await T.bas('KeyW'); await dort(1.2); await T.haut('KeyW'); await T.haut('ShiftLeft'); const c = await pos(T); return [dist(c, b) > dist(b, a) * 1.2, dist(b, a).toFixed(1) + ' m puis ' + dist(c, b).toFixed(1) + ' m']; });
  await cas('Q et D font tourner / déplacer de côté', async () => { const a = await pos(T); await T.bas('KeyA'); await dort(1); await T.haut('KeyA'); const b = await pos(T); return [dist(a, b) > 0.3, dist(a, b).toFixed(1) + ' m']; });
  await cas('Espace fait sauter', async () => { await dort(0.5); const y0 = (await pos(T))[1]; await T.bas('Space'); let m = 0; for (let k = 0; k < 12; k++) { await dort(0.06); m = Math.max(m, (await pos(T))[1] - y0); } await T.haut('Space'); return [m > 0.15, m.toFixed(2) + ' m']; });
  await cas('C fait asseoir le chat', async () => { await dort(1); await T.touche('KeyC'); await dort(0.8); const s = await T.ev('!!__game.cat.sitting'); await T.touche('KeyW', 0.4); return [s]; });
  await cas('F fait miauler sans erreur', async () => { const n = T.erreurs.length; await T.touche('KeyF'); await dort(0.5); return [T.erreurs.length === n]; });
  await cas('Tab ouvre la liste des lieux', async () => { await T.touche('Tab'); await dort(0.5); const r = await T.ev(`(() => { const p = document.querySelector('.on li, #panneau.on, [id*=lieux].on'); const n = document.querySelectorAll('.on li').length; return [!!p, n]; })()`); await T.touche('Tab'); return [r[0] && r[1] >= 13, r[1] + ' lieux listés']; });
  await cas('N masque puis réaffiche la mini-carte', async () => { const q = `document.querySelector('#carte').classList.contains('off')`; await T.touche('KeyN'); await dort(0.3); const a = await T.ev(q); await T.touche('KeyN'); await dort(0.3); const b = await T.ev(q); return [a && !b]; });
  await cas('P active le mode photo (interface masquée)', async () => { await T.touche('KeyP'); await dort(0.3); const a = await T.ev(`document.querySelector('#hud').classList.contains('photo')`); await T.touche('KeyP'); return [a]; });
  await cas('H affiche ou masque l’aide', async () => { const q = `document.querySelector('#help').classList.contains('off')`; const a = await T.ev(q); await T.touche('KeyH'); await dort(0.3); const b = await T.ev(q); return [a !== b]; });
  await cas('M coupe le son sans erreur', async () => { const n = T.erreurs.length; await T.touche('KeyM'); await dort(0.3); await T.touche('KeyM'); return [T.erreurs.length === n]; });
  await cas('un lieu se découvre quand le chat s’en approche', async () => {
    const avant = await T.ev(`document.querySelector('#found').textContent.trim()`);
    const cibles = JSON.parse(await T.ev(`JSON.stringify(__game.buildings.filter(b => b.landmark).map(b => [b.landmark, ...(b.front ? [b.front[0], b.front[2]] : [b.cx, b.cz])]))`));
    for (const [, x, z] of cibles.slice(0, 6)) { await T.ev(`__game.cat.place(${x}, ${z}, 0)`); await dort(1.2); }
    const apres = await T.ev(`document.querySelector('#found').textContent.trim()`);
    return [parseInt(apres) > parseInt(avant), avant + ' → ' + apres + ' (' + cibles.length + ' monuments repérés)'];
  });
  await cas('les murs arrêtent le chat (20 maisons, approche des 4 côtés)', async () => {
    const r = JSON.parse(await T.ev(`(() => { const g = __game, dedans = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; } return c; };
      let essais = 0, traverses = 0; const L = g.buildings.filter(b => b.b && b.b.p && b.b.p.length >= 8 && b.b.area > 40).slice(0, 20);
      for (const b of L) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let x = b.cx + dx * 14, z = b.cz + dz * 14; if (dedans(b.b.p, x, z)) continue; essais++; let y = g.world.heightAt(x, z);
        for (let k = 0; k < 160; k++) { const q = { x: x - dx * 0.1, z: z - dz * 0.1 }; g.col.resolve(q, 0.16, y, 0.3); x = q.x; z = q.z; y = g.world.heightAt(x, z); }
        if (dedans(b.b.p, x, z) && Math.hypot(x - b.cx, z - b.cz) < 1.2) traverses++; }
      return JSON.stringify([essais, traverses]); })()`));
    return [r[0] > 30 && r[1] === 0, r[0] + ' approches, ' + r[1] + ' traversées'];
  });
  await cas('les souvenirs se ramassent et le carnet s’ouvre (J)', async () => {
    const n = await T.ev('__souvenirs.items.length');
    for (let k = 0; k < n; k++) { await T.ev(`(() => { const i = __souvenirs.items[${k}]; __game.cat.place(i.x, i.z, 0); })()`); await dort(0.9); }
    const vus = await T.ev('__souvenirs.nb()'); const phrase = await T.ev(`document.querySelector('#souv').textContent.length`);
    await T.touche('KeyJ'); await dort(0.4); const ouvert = await T.ev(`document.querySelector('#carnet').classList.contains('on')`); const lignes = await T.ev(`document.querySelectorAll('#carnet p b').length`);
    if (CAPT) await T.capture(`${CAPT}/test-ordi-carnet.jpg`);
    await T.touche('Escape'); await dort(0.3); const ferme = !(await T.ev(`document.querySelector('#carnet').classList.contains('on')`));
    return [vus === n && phrase > 10 && ouvert && lignes === n && ferme, vus + ' sur ' + n + ' ramassés, carnet ' + lignes + ' textes'];
  });
  await cas('la fin se déclenche assis sur le banc, tous les souvenirs trouvés', async () => {
    await T.ev(`(() => { const b = __souvenirs.banc; __game.cat.place(b.x, b.z, 0); })()`); await dort(1); await T.touche('KeyC'); await dort(9);
    const v = await T.ev(`document.querySelector('#fin').classList.contains('on')`); const txt = await T.ev(`document.querySelector('#fin p').textContent`);
    if (CAPT) await T.capture(`${CAPT}/test-ordi-fin.jpg`);
    await T.clic('#fin-suite'); await dort(1);
    return [v, txt.slice(0, 70)];
  });
  await cas('la progression est gardée après rechargement', async () => { await T.aller('/?auto&notouch'); await T.attendre('!!window.__game && !!window.__souvenirs', 150); await dort(2); const s = await T.ev('__souvenirs.nb()'); const l = await T.ev(`document.querySelector('#found').textContent.trim()`); return [s > 0 && parseInt(l) > 0, s + ' souvenirs, lieux ' + l]; });
  await cas('?reset et ?souv=reset remettent à zéro', async () => { await T.aller('/?auto&notouch&reset&souv=reset&at=-900,-700,0'); await T.attendre('!!window.__game && !!window.__souvenirs', 150); await dort(2); const s = await T.ev('__souvenirs.nb()'); const l = await T.ev(`document.querySelector('#found').textContent.trim()`); return [s === 0 && parseInt(l) <= 1, s + ' souvenirs, lieux ' + l]; });
  await cas('« Survoler le village » : vol libre, sans le jeu', async () => {
    await T.aller('/?notouch'); await T.attendre(`document.querySelector('#intro')?.classList.contains('pret')`, 150); await T.clic('#igo'); await dort(1.2); await T.clic('#fly'); await dort(2);
    const a = JSON.parse(await T.ev(`JSON.stringify({ vol: !!__game.vol, cls: document.documentElement.classList.contains('vol'), p: [__game.camera.position.x, __game.camera.position.y, __game.camera.position.z], sol: __game.world.heightAt(__game.camera.position.x, __game.camera.position.z) })`));
    await T.bas('KeyW'); await dort(1.5); await T.haut('KeyW'); await dort(0.3); const y1 = await T.ev('__game.camera.position.y'); await T.bas('Space'); await dort(1.2); await T.haut('Space'); const monte = (await T.ev('__game.camera.position.y')) - y1;
    const b = JSON.parse(await T.ev(`JSON.stringify([__game.camera.position.x, __game.camera.position.y, __game.camera.position.z])`));
    if (CAPT) await T.capture(`${CAPT}/test-ordi-survol.jpg`);
    const compteurCache = await T.ev(`getComputedStyle(document.querySelector('#found')).display === 'none'`);
    await T.touche('KeyV'); await dort(1); const retour = await T.ev('!__game.vol');
    return [a.vol && a.cls && dist(a.p, b) > 3 && monte > 1 && compteurCache && retour, 'hauteur ' + Math.round(a.p[1] - a.sol) + ' m, avance ' + dist(a.p, b).toFixed(0) + ' m, Espace monte de ' + monte.toFixed(0) + ' m, V rend la main : ' + retour];
  });
  await cas('« Suivre la visite » : les 10 souvenirs défilent seuls, puis le remerciement', async () => {
    await T.aller('/?notouch&souv=reset'); await T.attendre(`document.querySelector('#intro')?.classList.contains('pret')`, 150); await T.clic('#igo'); await dort(1.2);
    if (!(await T.clic('#tour'))) return [false, 'bouton absent']; await dort(2);
    const titres = new Set(); let fini = false;
    for (let k = 0; k < 60 && !fini; k++) { await dort(0.45); const e = JSON.parse(await T.ev(`JSON.stringify({ t: document.querySelector('#visite .texte b').textContent, f: document.querySelector('#visite').classList.contains('fini') })`)); if (e.t) titres.add(e.t); fini = e.f; if (!fini) await T.clic('#visite .suivant'); }
    await dort(6); const merci = await T.ev(`getComputedStyle(document.querySelector('#visite .fin')).opacity > 0.5 ? document.querySelector('#visite .fin p').textContent : ''`);
    const intact = (await T.ev('__souvenirs.nb()')) === 0;
    await T.clic('#visite .jouer'); await dort(1); const rendu = await T.ev(`document.querySelector('#visite').hidden && !__game.vol && !document.querySelector('#hud').hidden`);
    return [titres.size === 11 && fini && merci.length > 10 && intact && rendu, (titres.size - 1) + ' souvenirs montrés, progression du joueur intacte : ' + intact + ', retour au jeu : ' + rendu];
  });
  await cas('page Crédits : auteur, liens et hommage', async () => { await T.aller('/credits.html'); await dort(1); const r = JSON.parse(await T.ev(`JSON.stringify({ t: document.body.textContent, l: [...document.querySelectorAll('a')].map(a => a.href) })`)); return [/Aymeric Dijoux/.test(r.t) && /En hommage à notre mamie/.test(r.t) && r.l.some((h) => h.includes('linkedin.com/in/aymeric-dijoux')) && r.l.some((h) => h.includes('github.com')), r.l.length + ' liens']; });
});

await session('téléphone', true, async (T, cas) => {
  await commun(T, cas, true);
  await cas('mode allégé activé automatiquement', async () => [await T.ev('!!globalThis.__LOWQ && __game.renderer.getPixelRatio() <= 1.25')]);
  await cas('les commandes tactiles sont affichées', async () => [await T.ev(`(() => { const t = document.querySelector('#touch'); return !!t && !t.hidden && document.querySelectorAll('#tbtn button').length >= 4; })()`)]);
  await cas('le pouce gauche dirige le chat', async () => { const a = await pos(T); await T.doigt('touchStart', [[160, 290]]); await dort(0.1); for (let k = 1; k <= 6; k++) { await T.doigt('touchMove', [[160, 290 - k * 12]]); await dort(0.05); } await dort(1.6); await T.doigt('touchEnd', []); const b = await pos(T); return [dist(a, b) > 0.8, dist(a, b).toFixed(1) + ' m']; });
  await cas('glisser à droite tourne la caméra', async () => { const q = '(() => { const d = new (__game.camera.position.constructor)(); __game.camera.getWorldDirection(d); return Math.atan2(d.x, d.z); })()'; const a = await T.ev(q); await T.doigt('touchStart', [[520, 150]]); for (let k = 1; k <= 8; k++) { await T.doigt('touchMove', [[520 + k * 14, 150]]); await dort(0.04); } await T.doigt('touchEnd', []); await dort(0.5); const b = await T.ev(q); return [Math.abs(a - b) > 0.05, 'cap ' + (Math.abs(a - b) * 57.3).toFixed(0) + '°']; });
  for (const [k, nom, verif] of [['jump', 'bouton Saut', null], ['sit', 'bouton Assis', '!!__game.cat.sitting'], ['meow', 'bouton Miaou', null]]) {
    await cas(nom, async () => { const c = await T.centre(`#tbtn button[data-k="${k}"]`); if (!c) return [false, 'bouton introuvable']; const y0 = (await pos(T))[1]; await T.doigt('touchStart', [c]); let m = 0; for (let i = 0; i < 10; i++) { await dort(0.06); m = Math.max(m, (await pos(T))[1] - y0); } await T.doigt('touchEnd', []); await dort(0.7); return k === 'jump' ? [m > 0.15, m.toFixed(2) + ' m'] : [verif ? await T.ev(verif) : true]; });
  }
  await cas('bouton Lieux ouvre la liste', async () => { const c = await T.centre('#tmenu button[data-key="Tab"]'); await T.doigt('touchStart', [c]); await T.doigt('touchEnd', []); await dort(0.6); const n = await T.ev(`document.querySelectorAll('.on li').length`); await T.doigt('touchStart', [c]); await T.doigt('touchEnd', []); return [n >= 13, n + ' lieux']; });
  await cas('les boutons tactiles ne se chevauchent pas', async () => { const r = JSON.parse(await T.ev(`JSON.stringify([...document.querySelectorAll('#tbtn button, #tmenu button')].map(b => { const r = b.getBoundingClientRect(); return [b.textContent, r.left, r.top, r.right, r.bottom]; }))`)); const ch = []; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const a = r[i], b = r[j]; if (a[1] < b[3] - 2 && b[1] < a[3] - 2 && a[2] < b[4] - 2 && b[2] < a[4] - 2) ch.push(a[0] + '/' + b[0]); } return [ch.length === 0, ch.join(', ')]; });
  if (CAPT) await T.capture(`${CAPT}/test-tel-jeu.jpg`);
});

const ko = res.filter((r) => !r.ok);
console.log(`\n${res.length - ko.length} cas réussis sur ${res.length}` + (ko.length ? ' — échecs : ' + ko.map((r) => r.profil + ' / ' + r.cas).join(' ; ') : ''));
process.exit(ko.length ? 1 : 0);
