import * as THREE from 'three';
import { loadGLB } from '../assets.js';
import { sculptCat } from './catSculpt.js';
import { addFurShells, patchSkin, furUniforms } from './catFur.js';
import { makeEyeMaterial } from './catEyes.js';
import { createRig } from './catRig.js';

const WALK = 0.8, TROT = 2.1, RUN = 5.4;         // m/s
// Cadence (foulees par seconde) et part du cycle ou chaque patte est en appui, selon la vitesse reelle. La longueur de
// l'appui s'en deduit (vitesse x appui / cadence) : le pied pose recule exactement a la vitesse du sol, sans patiner.
const CADENCE = [[0, 1.3], [0.8, 2.3], [2.1, 3.6], [5.4, 4.8]], DUTY = [[0, 0.72], [0.8, 0.62], [2.1, 0.4], [5.4, 0.25]];
const table = (tab, x) => { for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const a = tab[i - 1], b = tab[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return tab[tab.length - 1][1]; };
const sstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const CAT_SCALE = 1.08; // shoulder surface ~25 cm; preserve authored proportions
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
// saut de chat : impulsion nette, retombee rapide (apogee ~1,4 m en 0,35 s)
const GRAV = 24, FALL = 1.3, JUMP = 8.2, COYOTE = 0.12, BUFFER = 0.15, R = 0.13;

export async function createCat(scene, world, col, input, camera) {
  const gltf = await loadGLB('cat/cat.glb');
  const model = gltf.scene;
  model.scale.multiplyScalar(CAT_SCALE);
  const materials = new Map();
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    // Keep authored smooth normals and UV seams; only repair missing normals.
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    else o.geometry.normalizeNormals();
    const prepare = original => {
      if (materials.has(original)) return materials.get(original);
      const m = new THREE.MeshPhysicalMaterial();
      // StandardMaterial.copy supports both standard and physical source materials.
      THREE.MeshStandardMaterial.prototype.copy.call(m, original);
      m.defines = { STANDARD: '', PHYSICAL: '' };
      m.name = original.name; m.metalness = 0; m.envMapIntensity = 0.65;
      if (m.map) { m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 8; }
      if (m.normalMap) m.normalMap.colorSpace = THREE.NoColorSpace;
      if (/fur/i.test(m.name)) {
        m.roughness = 0.93; m.specularIntensity = 0.22;
        m.sheen = 0.22; m.sheenColor.setRGB(0.35, 0.25, 0.16); m.sheenRoughness = 0.9;
        m.normalScale.set(0.4, 0.4); m.clearcoat = 0;
      } else if (/eye/i.test(m.name)) {
        m.roughness = 0.16; m.specularIntensity = 0.65; m.clearcoat = 0.65; m.clearcoatRoughness = 0.08;
      } else {
        m.roughness = /nose/i.test(m.name) ? 0.48 : /pad/i.test(m.name) ? 0.8 : 0.86;
        m.specularIntensity = 0.3; m.normalScale.set(0.35, 0.35);
      }
      materials.set(original, m); return m;
    };
    o.material = Array.isArray(o.material) ? o.material.map(prepare) : prepare(o.material);
  });
  // --- proportions : sculpture par zones en pose de repos (torse, tete, yeux, oreilles, pattes), sens et longueur du poil ---
  const shape = sculptCat(model);
  // --- yeux proceduraux, moustaches plus fines ---
  let eyes = null;
  model.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (m) => {
      if (/eye/i.test(m.name)) { eyes = eyes || makeEyeMaterial(m, shape); return eyes.material; }
      if (/whisker/i.test(m.name)) { m.transparent = true; m.opacity = 0.85; m.roughness = 0.6; m.color.setRGB(0.93, 0.9, 0.84); }
      if (/nose/i.test(m.name)) { m.color.setRGB(0.3, 0.115, 0.1); m.roughness = 0.5; m.vertexColors = true; }
      if (/fur/i.test(m.name)) patchSkin(m);
      return m;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  // --- pelage : fourrure en coques (voir catFur.js), desactivee en mode allege ---
  const furOn = !globalThis.__LOWQ && !new URLSearchParams(location.search).has('nofur');
  if (furOn && shape.furMesh) { addFurShells(shape.furMesh); [].concat(shape.furMesh.material).forEach((m) => { if (m.userData.under) m.userData.under.value = 0.72; }); }
  // --- ombre de contact : tache douce sous le corps, qui suit la pente et s'efface quand le chat saute ---
  const blob = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g2 = cv.getContext('2d');
    const gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [st, al] of [[0, 1], [0.2, 0.82], [0.4, 0.5], [0.6, 0.22], [0.8, 0.06], [1, 0]]) gr.addColorStop(st, 'rgba(255,255,255,' + al + ')');   // cloche douce, sans bord
    g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: tex, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, toneMapped: false });
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mk = (name) => { const mesh = new THREE.Mesh(geo, name ? mat.clone() : mat); mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.name = name || 'cat-contact-shadow'; scene.add(mesh); return mesh; };
    const mesh = mk();
    // une petite tache sous chaque patte : c'est elle qui ancre le pied au sol
    mesh.userData.paws = [0, 1, 2, 3].map((i) => mk('cat-paw-shadow-' + i));
    return mesh;
  })();
  const pivot = new THREE.Group();           // orientation sur la pente
  const root = new THREE.Group();            // position + cap
  model.position.y += 0.006;                 // la chaussee est posee 2,5 cm au-dessus du sol calcule : sans cela les coussinets s'y enfoncent
  pivot.add(model); root.add(pivot); scene.add(root);
  const mixer = new THREE.AnimationMixer(model);
  const act = {};
  for (const c of gltf.animations) {
    let clip = c;
    if (c.name === 'Meow') {
      // Jaw-only additive overlay: a full-body meow must not reset locomotion or sitting.
      clip = c.clone(); clip.tracks = clip.tracks.filter(t => t.name.startsWith('Jaw.'));
      THREE.AnimationUtils.makeClipAdditive(clip, 0, c);
    }
    act[c.name] = mixer.clipAction(clip); act[c.name].play(); act[c.name].setEffectiveWeight(0);
  }
  const weights = { Idle: 1, Walk: 0, Trot: 0, Run: 0, Sit: 0, Meow: 0 };
  const rig = createRig(model, mixer, act), bones = rig.bones;
  const pos = new THREE.Vector3(0, 0, 0), vel = new THREE.Vector3();
  let yaw = 0, vy = 0, onGround = true, sitting = false, meow = 0, speed = 0, idleT = 0, airT = 0;
  let camYaw = Math.PI, camPitch = 0.22, camDist = 1.7, camDistCur = 1.7;
  const camTarget = new THREE.Vector3();
  const tmp = new THREE.Vector3(), p2 = { x: 0, z: 0 }, probe = { x: 0, z: 0 };
  let lookIdle = 9, coyote = 0, jumpBuf = 0, hopCd = 0, manualJump = false;
  let pitch = 0, roll = 0, lean = 0, headYaw = 0, gaitSpeed = 0, contactLift = 0, gaitPhase = 0;
  let prevYaw = 0, yawRate = 0, wGround = 0, wAir = 0, squash = 0, exertion = 0, breath = 0, tailUp = 0.3, tailLag = 0, tailFlick = 0;
  let blinkT = 2, blink = 0, pupil = 0.2, shade = 0, shadeT = 0, glance = 0, glanceT = 3, earT = [1.5, 2.6], earA = [0, 0], earGoal = [0, 0], turnLook = 0;
  const upAxis = new THREE.Vector3(0, 1, 0), sideAxis = new THREE.Vector3(1, 0, 0), frontAxis = new THREE.Vector3(0, 0, 1);
  const pawNames = ['Front_Paw_L', 'Front_Paw_R', 'Hind_Paw_L', 'Hind_Paw_R'].filter(n => bones[n]);
  // Bind-pose paw pivots are 12.26 mm above the soles; skin bounds start at y=0.
  const sole = 0.0122565 * CAT_SCALE, pawPositions = pawNames.map(() => new THREE.Vector3());
  const tailBones = [1, 2, 3, 4, 5, 6].map((i) => bones['Tail' + i]).filter(Boolean), tailP = tailBones.map(() => new THREE.Vector3());
  const tA = new THREE.Vector3(), tB = new THREE.Vector3(), wp = new THREE.Vector3(), rootRest = bones.Root ? bones.Root.position.clone() : null;
  const rootInv = new THREE.Quaternion();
  let sun = null; scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) sun = o; });
  const sunDir = new THREE.Vector3(0.3, 0.8, 0.3);
  let gNow = 0;
  const legState = { phase: 0, duty: 0.6, stanceTime: 0.3, vz: 0, omega: 0, wGround: 0, wAir: 0, air: 0, weights: null, run: 0, dt: 0.016,
    // ecart (unites du modele) entre la vraie surface sous le pied et le plan moyen sur lequel le corps est pose
    groundAt(toe) {
      const ry = sole / CAT_SCALE; wp.set(toe.x, ry, toe.z).applyMatrix4(model.matrixWorld);
      const gy = col.ground(wp.x, wp.z, gNow + 0.05, 0.12);
      if (Math.abs(gy - gNow) > 0.16) return 0;
      return THREE.MathUtils.clamp((gy + sole + 0.006 - wp.y) / CAT_SCALE, -0.06, 0.06);
    } };

  function place(x, z, heading = 0) {
    pos.set(x, world.heightAt(x, z), z); pos.y = col.ground(x, z, pos.y, 0.6); yaw = heading; camYaw = heading + Math.PI; vy = 0;
    root.position.copy(pos); root.rotation.y = yaw;
    pitch = roll = lean = headYaw = gaitSpeed = contactLift = gaitPhase = 0; prevYaw = yaw; yawRate = wGround = wAir = squash = 0;
    pivot.rotation.set(0, 0, 0); pivot.position.y = 0;
  }

  function update(dt, t) {
    // --- camera (souris) ---
    lookIdle = input.look.x || input.look.y ? 0 : lookIdle + dt;
    camYaw -= input.look.x * 0.0026; camPitch += input.look.y * 0.0022;
    camPitch = Math.min(Math.max(camPitch, -0.35), 1.35);
    camDist = Math.min(Math.max(camDist * (1 + input.wheel * 0.0012), 0.55), 9);
    input.look.x = input.look.y = input.wheel = 0;

    // --- deplacement relatif a la camera ---
    let mx = input.axis.x, mz = input.axis.y;
    const ml = Math.hypot(mx, mz);
    let target = 0;
    if (ml > 0.05) {
      mx /= ml; mz /= ml;
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);        // avant camera
      const dx = fx * mz + -fz * mx, dz = fz * mz + fx * mx;
      const want = Math.atan2(dx, dz);
      let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const turn = damp(onGround ? 9 : 4, dt);
      yaw += d * turn; lean += ((-d * Math.min(speed, 4) * 0.12) - lean) * damp(6, dt);
      target = input.run ? RUN : input.slow ? WALK : TROT;
      target *= Math.max(0.25, Math.cos(d));
      sitting = false; idleT = 0;
      // la camera revient d'elle-meme derriere le chat quand on avance sans toucher la souris (pas en marche arriere)
      if (lookIdle > 0.7 && mz > -0.1) {
        let cd = yaw + Math.PI - camYaw; cd = Math.atan2(Math.sin(cd), Math.cos(cd));
        camYaw += cd * damp((0.9 + Math.min(speed, 4) * 0.35) * Math.max(mz, 0.35), dt);
      }
    } else { lean += (0 - lean) * damp(6, dt); idleT += dt; }
    if (input.sitPressed) { sitting = !sitting; input.sitPressed = false; }
    if (input.meowPressed) { meow = 1.5; if (act.Meow) act.Meow.reset().play(); input.meowPressed = false; api.onMeow && api.onMeow(); }
    const acc = target > speed ? 9 : 14;
    speed += Math.sign(target - speed) * Math.min(Math.abs(target - speed), acc * dt);

    // pente : on ralentit en montee raide
    const hx = Math.sin(yaw), hz = Math.cos(yaw);
    const gAhead = col.ground(pos.x + hx * 0.25, pos.z + hz * 0.25, pos.y);
    const slope = (gAhead - pos.y) / 0.25;
    const sp = speed * (onGround ? Math.min(1, Math.max(0.35, 1 - Math.max(slope - 0.35, 0) * 0.9)) : 1);

    // collisions : deplacement par petits pas (pas de traversee a pleine vitesse) et trois disques le long du corps
    // (poitrail, milieu, arriere-train) pour que ni la tete ni la croupe n'entrent dans les murs
    { const dist = sp * dt, ns = Math.max(1, Math.ceil(dist / 0.045)), cy = pos.y + (onGround ? 0 : 0.02);
      p2.x = pos.x; p2.z = pos.z;
      for (let k = 0; k < ns; k++) {
        p2.x += hx * dist / ns; p2.z += hz * dist / ns;
        col.resolve(p2, R, cy, 0.3);
        for (const [o, r] of [[0.2, 0.1], [-0.17, 0.1]]) {
          probe.x = p2.x + hx * o; probe.z = p2.z + hz * o; const qx = probe.x, qz = probe.z;
          col.resolve(probe, r, cy, 0.3); p2.x += probe.x - qx; p2.z += probe.z - qz;
        }
      } }
    // limites du monde jouable
    const lx = world.meta.width / 2 - 3, lz = world.meta.height / 2 - 3;
    p2.x = Math.min(Math.max(p2.x, -lx), lx); p2.z = Math.min(Math.max(p2.z, -lz), lz);
    const moved = Math.hypot(p2.x - pos.x, p2.z - pos.z) / Math.max(dt, 1e-4);
    // bute contre un petit obstacle (muret, bordure, tombe, marche) : le chat le franchit d'un bond tout seul
    hopCd -= dt;
    if (onGround && target > 0 && sp > 0.4 && moved < sp * 0.5 && hopCd <= 0) {
      const ah = col.ground(pos.x + hx * 0.42, pos.z + hz * 0.42, pos.y + 0.95, 0.05) - pos.y;
      if (ah > 0.3 && ah < 0.95) { vy = Math.sqrt(2 * GRAV * (ah + 0.14)); onGround = false; hopCd = 0.5; manualJump = false; speed = Math.max(speed, 1.6); api.onJump && api.onJump(); }
    }
    if (moved < sp * 0.5 && onGround) speed = Math.max(Math.min(speed, moved + 0.6), 0);
    pos.x = p2.x; pos.z = p2.z;

    // --- vertical ---
    const g = col.ground(pos.x, pos.z, pos.y, onGround ? 0.34 : 0.05);
    // tolerances : saut encore possible juste apres avoir quitte un bord, et appui pris en compte juste avant de toucher le sol
    coyote = onGround ? COYOTE : coyote - dt; jumpBuf = input.jumpPressed ? BUFFER : jumpBuf - dt;
    input.jumpPressed = false;
    if (jumpBuf > 0 && coyote > 0 && vy <= 0.01) { vy = JUMP * (input.run ? 1.1 : 1); onGround = false; sitting = false; coyote = 0; jumpBuf = 0; manualJump = true; api.onJump && api.onJump(); }
    if (onGround) {
      if (g < pos.y - 0.4) { onGround = false; vy = 0; } else pos.y += (g - pos.y) * Math.min(1, dt * 22);
    }
    if (!onGround) {
      airT += dt; vy -= GRAV * (vy < 0 ? FALL : !manualJump || input.jumpHeld ? 1 : 2.2) * dt; vy = Math.max(vy, -22); pos.y += vy * dt;
      if (pos.y <= g && vy <= 0) { pos.y = g; onGround = true; if (airT > 0.25) { api.onLand && api.onLand(Math.abs(vy)); squash = Math.min(Math.abs(vy) * 0.0035, 0.03); } vy = 0; airT = 0; }
    }

    // --- orientation sur le sol ---
    const e = 0.17;
    const gf = col.ground(pos.x + hx * e, pos.z + hz * e, pos.y + 0.1), gb = col.ground(pos.x - hx * e, pos.z - hz * e, pos.y + 0.1);
    const gl = col.ground(pos.x + hz * 0.07, pos.z - hx * 0.07, pos.y + 0.1), gr = col.ground(pos.x - hz * 0.07, pos.z + hx * 0.07, pos.y + 0.1);
    let tp = onGround ? Math.atan2(gb - gf, 2 * e) : THREE.MathUtils.clamp(-Math.atan2(vy, Math.max(sp, 4)) * 0.5, -0.5, 0.42);   // cabre a l'impulsion, pique modere a la reception
    let tr = onGround ? Math.atan2(gr - gl, 0.14) : 0;
    // A kerb under one probe is a step, not a sudden 70-degree body roll.
    if (onGround && Math.abs(gf - gb) > 0.24) tp = pitch;
    if (onGround && Math.abs(gr - gl) > 0.09) tr = roll;
    tp = Math.min(Math.max(tp, -0.9), 0.9); tr = Math.min(Math.max(tr, -0.5), 0.5);
    pitch += (tp - pitch) * damp(10, dt); roll += (tr - roll) * damp(10, dt);
    root.position.copy(pos); root.rotation.y = yaw;
    pivot.rotation.set(pitch, 0, roll + THREE.MathUtils.clamp(lean, -0.12, 0.12), 'YXZ');
    if (onGround) root.position.y = g; // visual contact follows ground; physics position is unchanged

    // --- animation ---
    const w = { Idle: 0, Walk: 0, Trot: 0, Run: 0, Sit: 0, Meow: 0 };
    const actualSpeed = moved < 0.025 ? 0 : moved;
    gaitSpeed += (actualSpeed - gaitSpeed) * damp(18, dt);
    const s = gaitSpeed < 0.025 ? 0 : gaitSpeed;
    let dy = yaw - prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); prevYaw = yaw;
    yawRate += (dy / Math.max(dt, 1e-4) - yawRate) * damp(14, dt);
    // un chat qui pivote sur place fait des pas : la cadence suit aussi la rotation
    const sEff = Math.max(s, Math.min(Math.abs(yawRate) * 0.1, 0.7));
    const sit = onGround && (sitting || (idleT > 14 && !api.still));
    if (!onGround) { w.Idle = 0.55; w.Run = 0.45; }
    else if (sit) w.Sit = 1;
    else if (sEff < 0.05) w.Idle = 1;
    else if (sEff < WALK) { const k = sstep(0, 1, sEff / WALK); w.Idle = (1 - k) * 0.6; w.Walk = 1 - w.Idle; }
    else if (sEff < TROT) { const k = (sEff - WALK) / (TROT - WALK); w.Walk = 1 - k; w.Trot = k; }
    else { const k = Math.min((sEff - TROT) / (RUN - TROT), 1); w.Trot = 1 - k; w.Run = k; }
    if (meow > 0) { meow = Math.max(0, meow - dt); w.Meow = Math.min(meow * 4, 1) * 0.85; }
    const kb = damp(w.Sit || weights.Sit > 0.05 ? 5 : 9, dt);
    for (const n in weights) {
      weights[n] += (w[n] - weights[n]) * kb;
      if (act[n]) act[n].setEffectiveWeight(weights[n]);
    }
    // une seule horloge de foulee pour les trois allures et pour les pattes
    const cadence = table(CADENCE, sEff), duty = table(DUTY, sEff);
    if (onGround && sEff > 0.03) gaitPhase = (gaitPhase + cadence * dt) % 1;
    for (const name of ['Walk', 'Trot', 'Run']) if (act[name]) { act[name].time = gaitPhase * act[name].getClip().duration; act[name].timeScale = 0; }
    rig.restore();
    mixer.update(dt);
    rig.capture();

    const runK = sstep(TROT, RUN, s), moveK = sstep(0.05, 0.5, sEff), sitK = weights.Sit;
    // corps : s'abaisse avec la vitesse (foulee plus longue), s'ecrase a la reception d'un saut
    squash += (0 - squash) * damp(9, dt);
    wGround += ((onGround && !sit ? sstep(0.03, 0.2, sEff) : 0) - wGround) * damp(sit ? 6 : 12, dt);
    wAir += ((onGround ? 0 : 1) - wAir) * damp(onGround ? 22 : 14, dt);
    if (bones.Root && rootRest) {
      const drop = (wGround * (0.004 + 0.012 * runK + 0.004 * sstep(WALK, TROT, s)) + squash) * (1 - sitK);
      // petit rebond vertical : deux par foulee au trot, un par foulee au galop
      const bob = wGround * (weights.Trot * 0.0022 * Math.sin(gaitPhase * Math.PI * 4) + weights.Run * 0.005 * Math.sin(gaitPhase * Math.PI * 2 + 1.2));
      bones.Root.position.y -= drop - bob;
    }
    // galop : le dos se voute quand les quatre pattes se regroupent sous le corps et se creuse en extension
    if (runK > 0.01 && wGround > 0.01) {
      const L = rig.legs, mid = (a, b) => Math.atan2(Math.sin(a * 6.2832) + Math.sin(b * 6.2832), Math.cos(a * 6.2832) + Math.cos(b * 6.2832)) / 6.2832;
      if (L.length === 4) {
        const front = mid(L[0].off, L[1].off), hind = mid(L[2].off, L[3].off);
        let gap = (hind - front + 2) % 1;                                    // du poser des anterieurs a celui des posterieurs
        const gathered = front + gap * 0.62, flex = Math.cos((gaitPhase - gathered) * Math.PI * 2) * runK * wGround * (1 - wAir);
        rig.rot('Spine', sideAxis, 0.085 * flex); rig.rot('Hips', sideAxis, -0.05 * flex); rig.rot('Chest', sideAxis, 0.03 * flex); rig.rot('Neck1', sideAxis, -0.065 * flex);
      }
    }
    // --- pattes : cinematique inverse ---
    model.updateWorldMatrix(true, false); gNow = g;
    legState.phase = gaitPhase; legState.duty = duty; legState.stanceTime = duty / cadence; legState.vz = s / CAT_SCALE; legState.omega = yawRate;
    legState.wGround = wGround; legState.wAir = wAir; legState.air = THREE.MathUtils.clamp(vy / 6.5, -1, 1); legState.weights = weights; legState.run = runK; legState.dt = dt;
    rig.updateLegs(legState);

    // --- tete et cou : regard vers la camera a l'arret, vers l'interieur du virage en mouvement, coups d'oeil au repos ---
    let look = camYaw + Math.PI - yaw; look = Math.atan2(Math.sin(look), Math.cos(look));
    glanceT -= dt;
    if (glanceT < 0) { glanceT = 2.5 + Math.random() * 5; glance = s < 0.1 ? (Math.random() - 0.5) * 1.3 : 0; }
    turnLook += (THREE.MathUtils.clamp(yawRate * 0.16, -0.45, 0.45) - turnLook) * damp(6, dt);
    const headGoal = s < 0.1 ? (sitK < 0.5 && Math.abs(look) > 0.25 && lookIdle < 6 ? THREE.MathUtils.clamp(look, -1.0, 1.0) * 0.55 : glance) : turnLook;
    const headTarget = api.still ? 0 : headGoal;
    headYaw += (headTarget - headYaw) * damp(s < 0.1 ? 3.2 : 6, dt);
    rig.rot('Neck1', upAxis, headYaw * 0.22); rig.rot('Neck2', upAxis, headYaw * 0.28); rig.rot('Head', upAxis, headYaw * 0.5);
    rig.rot('Head', frontAxis, -headYaw * 0.12 + lean * 0.5);
    // la tete reste a l'horizontale et se porte un peu plus bas a la course
    rig.rot('Neck1', sideAxis, 0.16 * runK + 0.05 * moveK - wAir * 0.12 * legState.air); rig.rot('Head', sideAxis, -0.1 * runK);

    // --- oreilles : pivotent chacune de leur cote, se couchent a la course, tressaillent ---
    for (const [i, name] of ['Ear_L', 'Ear_R'].entries()) {
      earT[i] -= dt;
      if (earT[i] < 0) { earT[i] = 0.8 + Math.random() * 4; earGoal[i] = (Math.random() - 0.35) * 0.5; }
      earA[i] += (earGoal[i] - earA[i]) * damp(10, dt);
      const twitch = Math.pow(Math.max(0, Math.sin(t * 0.73 + i * 2.7)), 24);
      rig.rot(name, upAxis, (i ? -1 : 1) * (earA[i] * (1 - runK) + 0.14 * runK + headYaw * (i ? -0.2 : 0.2)));
      rig.rot(name, sideAxis, -0.13 * runK - 0.08 * wAir - twitch * 0.1);
    }

    // --- queue : portee haute au pas et au trot, dans le prolongement du dos a la course, balancier dans les virages ---
    const upGoal = sitK > 0.3 ? 0 : !onGround ? 1.6 : 0.32 + 1.4 * sstep(0.1, 0.7, s) - 0.12 * runK;
    tailUp += (upGoal - tailUp) * damp(3.5, dt);
    tailLag += (THREE.MathUtils.clamp(-yawRate * 0.085, -0.35, 0.35) - tailLag) * damp(5, dt);
    tailFlick = Math.max(0, tailFlick - dt * 1.4); if (s < 0.1 && Math.random() < dt * 0.22) tailFlick = 1;
    const TAIL_UP = [0.3, 0.26, 0.2, 0.14, 0.06, -0.02], amp = 0.035 + 0.05 * moveK - 0.03 * runK;
    tailBones.forEach((b, i) => rig.rot(b.name, sideAxis, tailUp * TAIL_UP[i] + (i > 2 ? 1 : 0) * 0.1 * Math.sin(t * 1.1 + i) * (1 - moveK) * (1 - sitK)
      + runK * 0.05 * Math.sin(gaitPhase * Math.PI * 2 - i * 0.7)));
    tailBones.forEach((b, i) => rig.P(b, tailP[i]));
    tailBones.forEach((b, i) => {
      // axe du balancement : perpendiculaire au segment de queue et a l'axe gauche-droite
      const j = Math.min(i, tailBones.length - 2); tA.copy(tailP[j + 1]).sub(tailP[j]).normalize(); tB.crossVectors(tA, sideAxis).normalize();
      const wave = Math.sin((moveK > 0.3 ? gaitPhase * Math.PI * 2 : t * 1.5) - i * 0.6) * amp * (0.5 + i * 0.22);
      rig.rot(b.name, tB, wave + tailLag * (0.5 + i * 0.12) + (i > 3 ? tailFlick * Math.sin(tailFlick * 9) * 0.35 : 0));
    });
    // --- assis : bassin au sol, dos voute, anterieurs joints, cuisses repliees, queue enroulee (voir catRig.js) ---
    rig.sitPose(sitK, tailFlick * Math.sin(tailFlick * 9));

    // --- yeux : clignement, pupille qui s'ouvre a l'ombre et a l'effort ---
    if (eyes) {
      blinkT -= dt; if (blinkT < 0) blinkT = 2.2 + Math.random() * 4.5;
      const bt = blinkT < 0.17 ? 1 - Math.abs(blinkT / 0.085 - 1) : 0;
      blink = Math.max(bt, sitK * (0.07 + 0.06 * Math.sin(t * 0.4)));
      eyes.uniforms.uBlink.value = blink;
      shadeT -= dt;
      if (shadeT < 0) {
        shadeT = 0.3;
        if (sun) sunDir.copy(sun.position).sub(sun.target.position).normalize();
        const ex = pos.x + hx * 0.2, ey = pos.y + 0.3, ez = pos.z + hz * 0.2;
        shade = col.sight(ex, ey, ez, ex + sunDir.x * 30, ey + sunDir.y * 30, ez + sunDir.z * 30) < 0.995 || sunDir.y < 0.05 ? 1 : 0;
      }
      pupil += (THREE.MathUtils.clamp(0.2 + 0.5 * shade + 0.25 * runK + 0.3 * wAir, 0, 1) - pupil) * damp(shade ? 2.2 : 3.5, dt);
      eyes.uniforms.uPupil.value = pupil;
      eyes.uniforms.uGaze.value.set(THREE.MathUtils.clamp((headTarget - headYaw) * 0.35, -0.2, 0.2), 0);
    }
    // --- respiration : flancs qui se soulevent, plus vite apres une course ---
    exertion += ((runK > 0.3 ? 1 : 0) - exertion) * damp(runK > 0.3 ? 0.5 : 0.12, dt);
    breath += dt * Math.PI * 2 * (0.5 + 1.6 * exertion);
    furUniforms.uBreath.value = (0.0011 + 0.0016 * exertion) * (0.5 + 0.5 * Math.sin(breath));

    // A l'arret et assis, l'animation d'origine tient les pattes : on pose alors la semelle la plus basse sur le sol.
    pivot.position.y = 0; root.updateMatrixWorld(true);
    let lowest = Infinity;
    pawNames.forEach((name, i) => { bones[name].getWorldPosition(pawPositions[i]); lowest = Math.min(lowest, pawPositions[i].y - sole); });
    let correction = -Infinity;
    if (onGround) for (const p of pawPositions) if (p.y - sole < lowest + 0.008) {
      const support = col.ground(p.x, p.z, g + 0.05, 0.12);
      if (Math.abs(support - g) < 0.16) correction = Math.max(correction, support - (p.y - sole));
    }
    const lift = Number.isFinite(correction) ? THREE.MathUtils.clamp(correction, -0.045, 0.045) * (1 - Math.max(wGround, wAir)) : 0;
    contactLift += (lift - contactLift) * (lift > contactLift ? 1 : damp(18, dt));
    pivot.position.y = onGround ? contactLift : 0;

    // --- ombre de contact ---
    { const h = Math.max(pos.y - g, 0), k = Math.max(0, 1 - h / 1.4);
      blob.position.set(pos.x, g + 0.014, pos.z); blob.quaternion.copy(root.quaternion).multiply(pivot.quaternion);
      blob.position.addScaledVector(tmp.set(hx, 0, hz), -0.05 * sitK);
      blob.scale.set((0.3 + h * 0.25) * (1 + sitK * 0.2), 1, (0.62 + h * 0.3) * (1 - sitK * 0.36));
      const sunK = shade ? 1 : 0.6;                                        // au soleil, l'ombre portee fait deja le travail
      blob.material.opacity = 0.6 * sunK * k * k; blob.visible = k > 0.01;
      blob.userData.paws.forEach((pb, i) => {
        const p = pawPositions[i]; if (!p) { pb.visible = false; return; }
        // sol sous la patte : plan incline du corps (tangage, roulis)
        const fo = (p.x - pos.x) * hx + (p.z - pos.z) * hz, so = (p.x - pos.x) * hz - (p.z - pos.z) * hx, gp = g - fo * Math.tan(pitch) - so * Math.tan(roll);
        const ph = Math.max(p.y + pivot.position.y - sole - gp, 0), pk = Math.max(0, 1 - ph / 0.07) * (onGround ? 1 : 0);
        pb.visible = pk > 0.02; if (!pb.visible) return;
        pb.position.set(p.x, gp + 0.015, p.z); pb.quaternion.copy(blob.quaternion); pb.scale.set(0.1 + ph * 0.5, 1, 0.115 + ph * 0.5);
        pb.material.opacity = 0.6 * sunK * pk * pk;
      }); }

    // --- camera a ressort ---
    camTarget.set(pos.x, pos.y + 0.24, pos.z);
    const cp = Math.cos(camPitch), ox = Math.sin(camYaw) * cp, oy = Math.sin(camPitch), oz = Math.cos(camYaw) * cp;
    const free = col.sight(camTarget.x, camTarget.y, camTarget.z, camTarget.x + ox * camDist, camTarget.y + oy * camDist, camTarget.z + oz * camDist);
    const want = Math.max(camDist * free - 0.12, 0.3);
    camDistCur += (want - camDistCur) * Math.min(1, dt * (want < camDistCur ? 20 : 4));
    tmp.set(camTarget.x + ox * camDistCur, camTarget.y + oy * camDistCur, camTarget.z + oz * camDistCur);
    const floor = world.heightAt(tmp.x, tmp.z) + 0.09;
    if (tmp.y < floor) tmp.y = floor;
    camera.position.copy(tmp);
    camera.lookAt(camTarget.x, camTarget.y + 0.05, camTarget.z);
    api.speed = s; api.onGround = onGround; api.sitting = w.Sit > 0; api.gaitPhase = gaitPhase; api.cadence = onGround && sEff > 0.03 ? cadence : 0;
  }
  const api = { root, model, pos, update, place, rig, eyes, shape, gaitPhase: 0, cadence: 0, speed: 0, onGround: true, sitting: false, get yaw() { return yaw; }, sitTune: rig.SIT, get dbg() { return { weights, wGround, wAir, tailUp, pupil, shade, yawRate }; }, get camYaw() { return camYaw; } };
  return api;
}
