// Mode exploration : survol libre du cirque, sans le chat ni la partie jeu (pas de decouvertes, pas de souvenirs).
import * as THREE from 'three';

export async function init(ctx) {
  const { world } = ctx;
  const p = new THREE.Vector3(), cible = new THREE.Vector3(), vit = new THREE.Vector3(), veut = new THREE.Vector3();
  let Y = 0, P = -0.5, base = 30;
  // ce que l'interface (carte, boussole, nom des rues) lit a la place du chat
  const proxy = { pos: p, sitting: false, speed: 0, onGround: false, get yaw() { return Y + Math.PI; }, get camYaw() { return Y; } };
  const touches = new Set();
  addEventListener('keydown', (e) => { touches.add(e.code); if (e.code === 'KeyV' && !e.repeat && ctx.volPret) basculer(); });
  addEventListener('keyup', (e) => touches.delete(e.code));
  addEventListener('blur', () => touches.clear());
  const aide = document.getElementById('help'), aideChat = aide?.innerHTML;
  const AIDE_VOL = 'ZQSD&nbsp;: voler · Souris&nbsp;: regarder · Espace&nbsp;: monter · C&nbsp;: descendre · Maj&nbsp;: plus vite · Molette&nbsp;: avancer · N&nbsp;: carte · V&nbsp;: revenir au chat';

  function demarrer(pose) {
    const c = ctx.cat?.pos || { x: 20, z: 18 };
    if (pose) { p.set(pose[0], world.heightAt(pose[0], pose[1]) + (pose[2] ?? 120), pose[1]); Y = pose[3] ?? 0; P = pose[4] ?? -0.5; }
    else { p.set(c.x + 30, world.heightAt(c.x, c.z) + 190, c.z + 330); Y = 0.09; P = -0.52; }   // vue d'ensemble, face au nord
    vit.set(0, 0, 0); ctx.vol = proxy; ctx.volPret = true;
    if (ctx.cat?.root) ctx.cat.root.visible = false;
    document.documentElement.classList.add('vol'); if (aide) { aide.innerHTML = AIDE_VOL; aide.classList.remove('off'); }
  }
  function arreter() {
    ctx.vol = null; ctx.freeCam = null; if (ctx.cat?.root) ctx.cat.root.visible = true;
    document.documentElement.classList.remove('vol'); if (aide && aideChat) aide.innerHTML = aideChat;
  }
  const basculer = () => (ctx.vol ? arreter() : demarrer());

  function update(dt) {
    if (!ctx.vol) return;
    const input = ctx.input; if (!input) return;
    Y -= input.look.x * 0.0026; P = Math.min(Math.max(P - input.look.y * 0.0022, -1.5), 1.2);
    const cp = Math.cos(P), fx = -Math.sin(Y) * cp, fy = Math.sin(P), fz = -Math.cos(Y) * cp, rx = Math.cos(Y), rz = -Math.sin(Y);
    const sol0 = world.heightAt(p.x, p.z), haut = Math.max(p.y - sol0, 2);
    // plus on est haut, plus on va vite : on traverse le cirque d'en haut, on flane au ras des toits
    const v = base * (0.35 + Math.min(haut, 400) / 110) * (input.run ? 3 : 1);
    const mont = (touches.has('Space') || input.jumpHeld ? 1 : 0) - (touches.has('KeyC') ? 1 : 0);
    veut.set((fx * input.axis.y + rx * input.axis.x) * v, (fy * input.axis.y + mont * 0.7) * v, (fz * input.axis.y + rz * input.axis.x) * v);
    vit.lerp(veut, 1 - Math.exp(-dt * 5));
    p.addScaledVector(vit, dt);
    if (input.wheel) { const d = -input.wheel * 0.06 * (0.4 + haut / 60); p.x += fx * d; p.y += fy * d; p.z += fz * d; }
    input.look.x = input.look.y = input.wheel = 0; input.jumpPressed = input.sitPressed = input.meowPressed = false;
    // limites : le cirque entier, jamais sous le sol ni au-dessus des nuages
    const L = (world.mid?.size || 3000) / 2 - 40; p.x = Math.min(Math.max(p.x, -L), L); p.z = Math.min(Math.max(p.z, -L), L);
    const sol = world.heightAt(p.x, p.z); p.y = Math.min(Math.max(p.y, sol + 2.2), sol0 + 1400);
    cible.set(p.x + fx, p.y + fy, p.z + fz);
    ctx.freeCam = { p, t: cible };
  }
  return { update, demarrer, arreter, basculer };
}
