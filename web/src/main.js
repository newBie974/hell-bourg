import './ambiance.js';
import { note, precedent } from './diag.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { N8AOPass } from 'n8ao';
import { loadWorld } from './world/data.js';
import { buildTerrain, buildRing } from './world/terrain.js';
import { buildSky, GRADE } from './world/sky.js';
import { buildMist } from './world/mist.js';
import { Colliders } from './world/collide.js';
import { createInput, isTouch } from './input.js';
import { createCat } from './player/cat.js';
import { installLowMem, memoireTextures, libererTableaux, envoyerTout } from './lowmem.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const STEPS = 10; let done = 0;
const tas = (window.__tas = []), noteTas = (l) => { note(l); globalThis.gc?.(); if (performance.memory) tas.push(l + ' ' + Math.round(performance.memory.usedJSHeapSize / 1e6)); };
const ARRET = new URLSearchParams(location.search).get('arret');
const step = (label) => { done++; noteTas(label); if (ARRET && label.startsWith(ARRET)) throw new Error('arret de diagnostic : ' + label); $('bar').firstElementChild.style.width = Math.min(done / STEPS, 1) * 100 + '%'; $('status').textContent = 'Chargement : ' + label + '…';
  const ib = $('ibar'); if (ib) { ib.firstElementChild.style.width = Math.min(done / STEPS, 1) * 100 + '%'; $('istatus').textContent = 'Le village se charge : ' + label + '…'; } };

async function boot() {
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  // mode allege sur telephone (ou ?low) : resolution plafonnee, pas de post-traitement, ombres et vegetation reduites
  const LOW = globalThis.__LOWQ = !params.has('high') && (params.has('low') || isTouch());
  if (LOW) installLowMem();
  renderer.setPixelRatio(Math.min(devicePixelRatio, params.has('dpr') ? +params.get('dpr') : LOW ? 1.25 : 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  // etalonnage : courbe AgX + contraste/saturation (sky.js), identique avec ou sans post-traitement
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = params.has('exp') ? +params.get('exp') : GRADE.exposure;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.06, 26000);

  const world = await loadWorld(step);
  const col = new Colliders(world);
  step('ciel');
  const sky = await buildSky(scene, renderer, params.get('sky') || 'alps_field');
  const terrain = await buildTerrain(world, renderer, scene, step);
  step('cirque');
  for (const ring of [buildRing(world, world.mid, 'mid', 2, world.meta.width / 2, world.meta.height / 2, renderer), buildRing(world, world.far, 'far', 2, world.mid.size / 2, world.mid.size / 2, renderer)]) {
    ring.material.fog = true;                       // les remparts lointains recoivent la perspective aerienne
    scene.add(ring);
  }

  const PAUSE = params.has('pause') ? +params.get('pause') : LOW ? 600 : 0;
  const ctx = { scene, renderer, camera, world, col, sky, terrain, step, params };
  if (PAUSE) await new Promise((ok) => setTimeout(ok, PAUSE));
  const mods = {};
  // nuages accroches aux cretes des remparts (en altitude seulement : aucun voile sur le village)
  if (!params.get('no')?.split(',').includes('mist')) mods.mist = buildMist(world, scene);
  for (const [name, load] of [
    ['roads', () => import('./world/roads.js')],
    ['buildings', () => import('./world/buildings.js')],
    ['props', () => import('./world/props.js')],
    ['vegetation', () => import('./world/vegetation.js')],
    ['audio', () => import('./audio.js')],
    ['hud', () => import('./ui/hud.js')],
    ['souvenirs', () => import('./souvenirs.js')],
    ['survol', () => import('./survol.js')],
    ['visite', () => import('./visite.js')],
  ]) {
    if (params.get('no')?.split(',').includes(name)) continue;
    try { mods[name] = await (await load()).init(ctx); } catch (e) { console.error('[module ' + name + ']', e); }
    noteTas('apres ' + name);
    if (PAUSE) await new Promise((ok) => setTimeout(ok, PAUSE));      // laisse le navigateur rendre la memoire de travail de l'etape
  }

  step('chat');
  const input = createInput(canvas);
  const cat = await createCat(scene, world, col, input, camera);
  ctx.cat = cat; ctx.input = input;
  const [sx, sz, sh] = (params.get('at') || '20,18,0.9').split(',').map(Number);
  cat.place(sx, sz, sh || 0);

  // --- post-traitement ---
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 }));
  // Occlusion ambiante : rayon de 2,2 m, ce qui creuse les varangues, le dessous des debords de toit et des
  // buissons, et pose l'ombre de contact au pied des murs, bassins, poteaux, voitures. L'ancien reglage
  // (intensite 2,2, decroissance 0,55) etait quasi invisible a l'ecran (vu en mode AO seule) : decor "pose".
  // Teinte bleu nuit plutot que noire : une zone occultee recoit encore du ciel.
  const ao = new N8AOPass(scene, camera, innerWidth, innerHeight);
  Object.assign(ao.configuration, { aoRadius: 2.2, distanceFalloff: 1, intensity: 4, aoSamples: 12, denoiseSamples: 6, denoiseRadius: 10,
    transparencyAware: true, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false, color: new THREE.Color(0.03, 0.045, 0.08) });
  composer.addPass(ao);
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass());
  ctx.ao = ao; ctx.composer = composer;
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  // --- boucle ---
  const clock = new THREE.Clock(); let t = 0;
  const usePost = !params.has('nopost') && !LOW, fwd = new THREE.Vector3(), shadowAt = new THREE.Vector3();
  // Suivi fiable : compteurs cumules sur toute l'image (ombres + scene + passes), remis a zero a la main.
  renderer.info.autoReset = false;
  // Resolution adaptative : sous 45 images/s pendant 2 s on descend d'un cran (1,5 > 1,25 > 1), et on ne
  // remonte qu'apres 20 s vraiment fluides. ?dpr=x fige la resolution (mesures).
  const PR_MAX = renderer.getPixelRatio(), PR_STEPS = [1.5, 1.25, 1].filter((v) => v < PR_MAX), fixedPR = params.has('dpr');
  let wall = performance.now(), wAcc = 0, wFrames = 0, slow = 0, fast = 0, prLevel = -1;
  const setPR = (lv) => { prLevel = lv; renderer.setPixelRatio(lv < 0 ? PR_MAX : PR_STEPS[lv]); resize(); slow = fast = 0; };
  let images = -1;
  // accueil sur telephone tenu a la verticale : le panneau couvre tout l'ecran, on ne calcule pas d'image derriere (defilement fluide, batterie)
  const cache = matchMedia('(max-width:760px) and (orientation:portrait)'); let accueil = true, tirees = 0;
  function frame() {
    if (accueil && cache.matches && tirees > 3) { clock.getDelta(); wall = performance.now(); requestAnimationFrame(frame); return; } tirees++;
    if (images >= 0 && (images < 4 || images === 30 || images === 300)) note('image ' + images); if (images >= 0) images++;
    const dt = Math.min(clock.getDelta(), 0.05); t += dt;
    const now = performance.now(), real = (now - wall) / 1000; wall = now;
    if (!ctx.vol) cat.update(dt, t);
    if (ctx.freeCam) { camera.position.copy(ctx.freeCam.p); camera.lookAt(ctx.freeCam.t); }
    // zone d'ombres : decalee devant la camera (on voit loin devant, peu derriere), posee au sol
    camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() > 1e-6) fwd.normalize();
    const sp = ctx.freeCam ? camera.position : cat.pos, lead = sky.shadowRange * 0.55;
    shadowAt.set(sp.x + fwd.x * lead, 0, sp.z + fwd.z * lead); shadowAt.y = world.heightAt(shadowAt.x, shadowAt.z);
    sky.follow(shadowAt);
    sky.update?.(dt, t);
    for (const n in mods) mods[n]?.update?.(dt, t, ctx);
    renderer.info.reset();
    if (usePost) composer.render(dt); else renderer.render(scene, camera);
    // images/s en temps reel (onglet en arriere-plan ignore)
    if (real < 1) { wFrames++; wAcc += real; }
    if (wAcc > 1) {
      const fps = wFrames / wAcc; window.__fps = Math.round(fps); wFrames = 0; wAcc = 0;
      window.__stats = { fps: window.__fps, appels: renderer.info.render.calls, triangles: renderer.info.render.triangles, pixelRatio: renderer.getPixelRatio(), geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
      if (!fixedPR && t > 6) {
        slow = fps < 45 ? slow + 1 : 0; fast = fps > 57 ? fast + 1 : 0;
        if (slow >= 2 && prLevel < PR_STEPS.length - 1) setPR(prLevel + 1);
        else if (fast >= 20 && prLevel >= 0) setPR(prLevel - 1);
      }
    }
    requestAnimationFrame(frame);
  }
  if (params.has('plat')) scene.overrideMaterial = new THREE.MeshLambertMaterial({ color: 0xbbbbbb });      // diagnostic : un seul programme de rendu
  canvas.addEventListener('webglcontextlost', () => note('CONTEXTE GRAPHIQUE PERDU'));
  window.__game = ctx;
  window.__mem = () => ({ ...memoireTextures(scene), geometries: renderer.info.memory.geometries, triangles: renderer.info.render.triangles });
  // camera libre de mise au point : __shot(x, z, hauteur au-dessus du sol, cap en degres (0 = nord), inclinaison)
  window.__shot = (x, z, h = 1.6, yaw = 0, pitch = 0) => {
    if (x === undefined) { ctx.freeCam = null; return; }
    const p = new THREE.Vector3(x, world.heightAt(x, z) + h, z), a = yaw * Math.PI / 180, e = pitch * Math.PI / 180;
    ctx.freeCam = { p, t: p.clone().add(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))) };
  };
  // ecran d'accueil : le village tourne lentement derriere le titre une fois charge
  let attract = true; const a0 = performance.now();
  mods.accueil = { update() {
    if (!attract) return;
    // tour lent de la place de la fontaine ; le sujet est decale a droite du panneau
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, a = (still ? 0 : (performance.now() - a0) / 1000 * 0.04) + 3.6, c = cat.pos, r = 25, px = c.x + Math.sin(a) * r, pz = c.z + Math.cos(a) * r;
    const lx = Math.cos(a), lz = -Math.sin(a), off = innerWidth > 760 ? -5 : 0;
    ctx.freeCam = { p: new THREE.Vector3(px, c.y + 13, pz), t: new THREE.Vector3(c.x + 4 + lx * off, c.y + 2.2, c.z + 5 + lz * off) };
  } };
  $('start').classList.add('ready');
  if (precedent) {      // la visite precedente a ete coupee net : on montre ou, pour pouvoir le signaler
    const j = document.createElement('details'); j.id = 'journal';
    j.innerHTML = '<summary>La visite précédente s’est interrompue. Voir le détail</summary><pre></pre>';
    j.querySelector('pre').textContent = precedent.lignes.slice(-14).join('\n');
    ($('start').querySelector('.card') || $('start')).appendChild(j);
  }
  // presentation de chargement : le bouton apparait quand tout est pret, puis elle s'efface sur le village
  { const intro = $('intro'), go = $('igo'); if (intro && go) { intro.classList.add('pret'); go.disabled = false; go.addEventListener('click', () => { intro.classList.add('parti'); $('play')?.focus(); }); } }
  $('howbtn').addEventListener('click', () => { const h = $('how'), v = h.hidden; h.hidden = !v; $('howbtn').setAttribute('aria-expanded', String(v)); });
  step('pret'); $('status').textContent = 'Prêt.'; $('bar').firstElementChild.style.width = '100%';
  const play = $('play'); play.disabled = false; play.textContent = 'Entrer dans le village';
  const start = (libre = false) => { note('lancement'); images = 0; dispatchEvent(new Event('hb:jeu')); attract = false; accueil = false; ctx.freeCam = null; $('start').classList.add('gone'); $('hud').hidden = false; if (!input.touch && !libre) canvas.requestPointerLock?.()?.catch?.(() => {}); input.showTouch?.(true); mods.audio?.start?.(); };
  play.addEventListener('click', () => start());
  // mode exploration : survol libre, sans le chat ni la partie jeu (?vol ou ?vol=x,z,hauteur,cap,inclinaison)
  const voler = (pose) => { start(); mods.survol?.demarrer(pose); };
  const visiter = () => { start(true); mods.visite?.demarrer?.(); };
  const tour = $('tour'); if (tour) { tour.disabled = !mods.visite?.demarrer; tour.addEventListener('click', visiter); }
  const fly = $('fly'); if (fly) { fly.disabled = false; fly.addEventListener('click', () => voler()); }
  if (params.has('vol')) voler(params.get('vol') ? params.get('vol').split(',').map(Number) : null);
  else if (params.has('visite')) visiter();
  else if (params.has('auto')) start();
  if (LOW && !params.has('garder')) { window.__allege = libererTableaux(scene); if (params.has('envoi')) try { window.__allege.envoyes = envoyerTout(renderer, scene, camera); } catch (e) { console.warn('envoi', e); } }
  frame();
}
boot().catch((e) => { console.error(e); $('status').textContent = 'Erreur : ' + e.message; });
