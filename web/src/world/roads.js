import * as THREE from 'three';
import { pbr, neutralize, weatherMaterial, surfaceDetail, avgColor } from '../assets.js';
import { resample, isPavedPath, distanceFields } from './terrain.js';
import { Mesher, hex, rng } from './mesher.js';

const CARS = new Set(['secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian']);

export async function init(ctx) {
  const { world, scene, col, step } = ctx;
  step('rues');
  const tile = world.meta.tile;
  const mats = {
    asphalt: new THREE.MeshStandardMaterial({ ...pbr('asphalt'), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    concrete: new THREE.MeshStandardMaterial({ ...pbr('concrete'), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    paving: new THREE.MeshStandardMaterial({ ...pbr('cobblestone'), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    // escaliers : beton coule (sentiers revetus) ou pierre de basalte (sentiers de terre)
    stairc: new THREE.MeshStandardMaterial({ ...pbr('concrete'), vertexColors: true, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ ...pbr('stone_wall'), vertexColors: true, roughness: 1 }),
  };
  await Promise.all([neutralize(mats.asphalt, 'asphalt', 0.085), neutralize(mats.concrete, 'concrete', 0.155), neutralize(mats.paving, 'cobblestone', 0.07), neutralize(mats.stairc, 'concrete', 0.2), neutralize(mats.stone, 'stone_wall', 0.1)]);
  const asphAvg = await avgColor('asphalt'), asphLum = (asphAvg.r * 0.3 + asphAvg.g * 0.55 + asphAvg.b * 0.15).toFixed(4);
  const pavAvg = await avgColor('cobblestone'), pavLum = (pavAvg.r * 0.3 + pavAvg.g * 0.55 + pavAvg.b * 0.15).toFixed(4);
  mats.asphalt.normalScale.set(0.5, 0.5); mats.concrete.normalScale.set(0.45, 0.45); mats.stairc.normalScale.set(0.5, 0.5); mats.paving.normalScale.set(1.3, 1.3);
  for (const k of ['asphalt', 'concrete', 'paving']) weatherMaterial(mats[k], { strength: 0.1, roughnessFloor: k === 'asphalt' ? 0.72 : 0.8 });
  weatherMaterial(mats.stairc, { strength: 0.14, roughnessFloor: 0.8 }); weatherMaterial(mats.stone, { strength: 0.14, roughnessFloor: 0.8 });
  weatherMaterial(mats.paint, { strength: 0.1, roughnessFloor: 0.7 });
  surfaceDetail(mats.paint, { strength: 0.16, bump: 0.0003 });
  // --- usure realiste, calculee dans le repere du monde (independante du maillage) ---
  const extend = (mat, key, code) => {
    const prev = mat.onBeforeCompile, k0 = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.82));', 'diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.82));\n' + code); };
    mat.customProgramCacheKey = () => k0 + ':' + key;
  };
  // Petit avantage de profondeur (1 a 2 cm le long du rayon de vue) contre le scintillement avec le sol ; pas plus,
  // sinon la chaussee passe devant les pattes du chat en vue rasante.
  for (const [k, bias] of [['asphalt', 0.012], ['concrete', 0.012], ['paving', 0.012], ['paint', 0.02]]) {
    const mat = mats[k], prev = mat.onBeforeCompile, k0 = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n{ float dcam = length(mvPosition.xyz); mvPosition.xyz *= max(0., 1. - ${bias.toFixed(3)} / max(dcam, 1e-3)); gl_Position = projectionMatrix * mvPosition; }`); };
    mat.customProgramCacheKey = () => k0 + ':bias';
  }
  // enrobe : grandes plages de teinte, reprises de bitume plus sombres aux bords nets, taches, plaques d'egout en fonte
  extend(mats.asphalt, 'road-v7', `{
    vec2 w = vSurfaceWorld.xz;
    float pxw = max(length(dFdx(w)), length(dFdy(w)));                // taille d'un pixel sur la chaussee (m)
    // rive (bleu des sommets) et bout de rue en impasse (vert) codes dans la couleur de sommet : l'enrobe s'y arrete
    // sur une rive qui ondule doucement et s'effrite (pas un trait de regle, pas une dentelle non plus)
    float kb = vColor.b / max(vColor.r, 1e-4), kg = vColor.g / max(vColor.r, 1e-4);
    float eK = max(clamp((1. - kb) / 0.2, 0., 1.), clamp((1. - kg) / 0.2, 0., 1.));
    diffuseColor.b /= max(kb, 0.5); diffuseColor.g /= max(kg, 0.5);
    if (eK > 0.001) {
      float lim = 0.46 + 0.48 * (patinaNoise(w * 0.4 + 31.) * 0.58 + patinaNoise(w * 1.5 + 3.) * 0.3 + patinaNoise(w * 21. + 9.) * 0.12);
      if (eK > lim) discard;
      diffuseColor.rgb *= mix(vec3(1.), vec3(1.22, 1.15, 1.02), 0.8 * smoothstep(lim - 0.6, lim, eK));
    }
    // les fissures de la texture se repetent a chaque dalle, en longs traits larges et flous : on les rebouche toutes
    float txl = dot(texture2D(map, vMapUv).rgb, vec3(0.3, 0.55, 0.15)) / ${asphLum};
    float txb = dot(texture2D(map, vMapUv, 3.5).rgb, vec3(0.3, 0.55, 0.15)) / ${asphLum};            // meme lecture, floutee : voisinage d'une fissure
    float ckm = max(1. - smoothstep(0.6, 0.86, txl), (1. - smoothstep(0.8, 0.95, txb)) * (1. - smoothstep(0.75, 0.97, txl)));
    diffuseColor.rgb *= mix(1., 0.97 / max(txl, 0.04), ckm);
    // la texture a des plages claires et sombres qui reviennent a chaque dalle (quadrillage vu de haut) : on les aplanit,
    // les grandes variations viennent ensuite du repere du monde
    diffuseColor.rgb /= mix(1., clamp(dot(texture2D(map, vMapUv, 6.).rgb, vec3(0.3, 0.55, 0.15)) / ${asphLum}, 0.6, 1.6), 0.85);
    gCrackFlat = 1. - smoothstep(0.86, 0.98, txb);
    diffuseColor.rgb *= 0.86 + 0.26 * patinaNoise(w * 0.07 + 3.7);
    // grain serre de pres (granulat fin : la texture seule devient floue a hauteur de chat)
    float dcam = length(vViewPosition);
    float gr = patinaNoise(w * 95.) * 0.4 + patinaNoise(w * 260. + 7.) * 0.35 + patinaNoise(w * 610. + 3.) * 0.25;
    diffuseColor.rgb *= 1. + (gr - 0.5) * 0.5 * (1. - smoothstep(0.6, 6., dcam));
    diffuseColor.rgb *= 1. + 0.5 * smoothstep(0.7, 0.8, gr) * (1. - smoothstep(0.5, 3., dcam));     // gravillons clairs affleurants
    // reprises d'enrobe dans le repere de la rue : rapiecages le long d'une voie, tranchees de reseau en travers
    vec2 rc = vec2((vMapUv.x - 0.5) * 1.7, vMapUv.y * 1.7);
    float pc = floor(rc.y / 13.), pf = rc.y - pc * 13., ph = patinaHash(vec2(pc, 11.3)), mend = 0.;
    if (ph > 0.6) {
      bool tr = ph > 0.87;
      float a0 = 1. + 5. * patinaHash(vec2(pc, 1.7)), len = tr ? 0.4 + 0.35 * patinaHash(vec2(pc, 3.3)) : 1.6 + 3.6 * patinaHash(vec2(pc, 9.2));
      float l0 = tr ? -9. : -2.1 + 2.6 * patinaHash(vec2(pc, 5.1)), l1 = tr ? 9. : l0 + 0.7 + 1.1 * patinaHash(vec2(pc, 2.9));
      float wob = (patinaNoise(rc * 3.1 + 7.) - 0.5) * 0.03;
      vec2 d = min(vec2(rc.x - l0, pf - a0), vec2(l1 - rc.x, a0 + len - pf)); float inside = min(d.x, d.y) + wob;
      if (inside > 0.) { mend = 1.; diffuseColor.rgb *= mix(0.5, mix(0.68, 0.86, patinaHash(vec2(pc, 0.))), smoothstep(0.003, 0.016, inside)); }
    }
    // fissures fines et nettes (1 a 5 mm), par plages fatiguees seulement ; elles s'interrompent et bifurquent
    float tired = smoothstep(0.5, 0.7, patinaNoise(w * 0.09 + 13.) * 0.65 + patinaNoise(w * 0.31 + 5.) * 0.35) * (1. - mend);
    float f1 = patinaNoise(w * 0.8 + 71.) + 0.3 * patinaNoise(w * 3.3 + 5.) + 0.08 * patinaNoise(w * 14.) - 0.69;
    float f2 = patinaNoise(w * 1.3 + 151.) + 0.25 * patinaNoise(w * 4.1 + 35.) + 0.08 * patinaNoise(w * 17. + 3.) - 0.62;
    // largeur vraie au sol : gradient ramene dans le repere du monde (jacobien ecran -> sol), trait antialiase au pixel
    vec2 jx = dFdx(w), jy = dFdy(w); float jdet = jx.x * jy.y - jx.y * jy.x; jdet = abs(jdet) < 1e-9 ? 1e-9 : jdet;
    vec2 s1 = vec2(dFdx(f1), dFdy(f1)), s2 = vec2(dFdx(f2), dFdy(f2));
    vec2 g1 = vec2(jy.y * s1.x - jx.y * s1.y, -jy.x * s1.x + jx.x * s1.y) / jdet, g2 = vec2(jy.y * s2.x - jx.y * s2.y, -jy.x * s2.x + jx.x * s2.y) / jdet;
    float cw1 = 0.001 + 0.0042 * patinaNoise(w * 2.3 + 17.), cw2 = 0.0008 + 0.0026 * patinaNoise(w * 3.1 + 57.);
    float p1 = cw1 * length(s1) / max(length(g1), 0.05), p2 = cw2 * length(s2) / max(length(g2), 0.05);       // demi-largeur en pixels
    float q1 = abs(f1) / max(length(s1), 1e-6), q2 = abs(f2) / max(length(s2), 1e-6);                         // distance en pixels
    float crack = (1. - smoothstep(max(p1, 0.5) - 0.5, max(p1, 0.5) + 0.5, q1)) * min(1., 2. * p1) * smoothstep(0.42, 0.56, patinaNoise(w * 0.5 + 90.));
    crack = max(crack, (1. - smoothstep(max(p2, 0.5) - 0.5, max(p2, 0.5) + 0.5, q2)) * min(1., 2. * p2) * smoothstep(0.5, 0.62, patinaNoise(w * 0.7 + 190.)));
    diffuseColor.rgb *= 1. - 0.8 * crack * tired;
    diffuseColor.rgb *= 1. - 0.2 * smoothstep(0.66, 0.8, patinaNoise(w * 0.8 + 20.));      // taches sombres (huile, humidite)
    diffuseColor.rgb *= 1. + 0.1 * smoothstep(0.6, 0.85, patinaNoise(w * 2.3 + 50.));      // granulat clair mis a nu
    vec2 mc = vec2(27., 31.), mcell = floor(w / mc), mp = (mcell + 0.25 + 0.5 * vec2(patinaHash(mcell + 4.4), patinaHash(mcell + 8.8))) * mc;
    float md = length(w - mp);
    if (patinaHash(mcell + 0.5) > 0.45 && md < 0.4) {                 // plaque d'egout : couronne de beton + tampon de fonte strie
      float ring = smoothstep(0.31, 0.33, md);
      vec2 g = fract((w - mp) * 14.);
      vec3 iron = vec3(0.028, 0.027, 0.026) * (0.75 + 0.5 * step(0.5, g.x) * step(0.5, g.y));
      diffuseColor.rgb = mix(iron, vec3(0.16, 0.155, 0.15) * (0.8 + 0.3 * patinaNoise(w * 40.)), ring);
      diffuseColor.rgb *= 1. - 0.5 * (1. - smoothstep(0.0, 0.012, abs(md - 0.32))) ;
    }
  }`);
  // le relief et l'occlusion des fissures rebouchees disparaissent avec elles
  {
    const mat = mats.asphalt, prev = mat.onBeforeCompile, k0 = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat gCrackFlat = 0.;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, gCrackFlat * 0.92));')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float k = gCrackFlat * (1. - ambientOcclusion) / max(ambientOcclusion, 0.05); reflectedLight.indirectDiffuse *= 1. + k; }');
    };
    mat.customProgramCacheKey = () => k0 + ':crack';
  }
  // beton des trottoirs, bordures, chemins betonnes et sentiers : joints perpendiculaires a l'axe, dalles de teintes inegales,
  // salissures, mousse dans les joints et en rive (le village est tres humide)
  extend(mats.concrete, 'walk-v6', `{
    float u = vMapUv.x, along = vMapUv.y * 3.0;
    float path = step(19.5, u), kerb = step(9.5, u) * (1. - path), lane = step(2.5, u) * (1. - step(9.5, u)), walk = 1. - step(2.5, u);
    float pitch = mix(mix(mix(2.0, 1.0, kerb), 4.5, lane), 2.5, path), cellA = floor(along / pitch), fa = fract(along / pitch) * pitch;
    vec2 w = vSurfaceWorld.xz;
    float pxw = max(length(dFdx(w)), length(dFdy(w)));
    float nLo = patinaNoise(w * 0.45 + 40.), nMd = patinaNoise(w * 1.3 + 9.), nHi = patinaNoise(w * 7. + 3.), nFine = patinaNoise(w * 31. + 17.), nGr = patinaNoise(w * 97. + 5.);
    diffuseColor.rgb *= 0.86 + 0.22 * patinaHash(vec2(cellA, kerb * 7. + 1. + lane * 3. + path * 5.));
    float across = 0., edge = 0., cu = u * 3.0;
    if (lane > 0.5) {                                                  // chemin betonne : deux traces de roues salies, beton balaye
      across = abs(u - 4.5) * 3.0; cu = (u - 4.5) * 3.0;
      diffuseColor.rgb *= 1. - 0.24 * smoothstep(0.4, 0.1, abs(across - 0.75)) * (0.4 + patinaNoise(w * 0.6));
      diffuseColor.rgb *= 0.93 + 0.1 * patinaNoise(vec2(across * 40., along * 1.5));
      diffuseColor.rgb *= 1. - 0.3 * smoothstep(0.62, 0.8, patinaNoise(w * 0.5 + 70.));
      edge = clamp((1. - vColor.b / max(vColor.r, 1e-4)) / 0.14, 0., 1.);      // rives (teinte des sommets de bord)
    } else if (path > 0.5) {                                           // sentier de beton : balaye en travers, rives humides
      across = abs(u - 20.5) * 3.0; cu = (u - 20.5) * 3.0;
      diffuseColor.rgb *= 0.92 + 0.12 * patinaNoise(vec2(along * 55., across * 2.));
      edge = smoothstep(0.3, 0.72, across);
    } else if (walk > 0.5) {                                           // trottoir : poussiere cote bordure, humidite au pied des murs
      edge = max(smoothstep(0.72, 0.87, u), 0.45 * smoothstep(0.45, 0.36, u));
    } else edge = 0.15;
    diffuseColor.rgb *= 0.9 + 0.2 * (nFine * 0.5 + nGr * 0.5);                                       // grain du beton
    diffuseColor.rgb *= 1. - 0.3 * smoothstep(0.42, 0.85, nMd * 0.5 + nLo * 0.5);                   // coulures et plages humides
    diffuseColor.rgb *= 1. - 0.3 * edge * (0.6 + 0.8 * nMd);                                         // rives encrassees
    // joint : trait sombre
    float jd = min(fa, pitch - fa), joint = 1. - smoothstep(0.004, 0.016, jd);
    diffuseColor.rgb *= 1. - 0.6 * joint;
    // mousse : bruit a plusieurs octaves contre un seuil qui ne descend que la ou l'eau reste (pied de mur, rives, joints).
    // Touffes granuleuses a bord fondu, beton noirci autour : pas d'aplat ni de contour net.
    float jwet = (1. - smoothstep(0.0, 0.1 + 0.08 * nHi, jd)) * (1. - kerb) * smoothstep(0.42, 0.62, patinaNoise(w * 0.9 + 61.));
    float wetK = clamp(edge * 0.8 + jwet * 0.6 + 0.3 * smoothstep(0.55, 0.85, nLo), 0., 1.);
    float mN = nMd * 0.3 + nHi * 0.3 + nFine * 0.24 + nGr * 0.16;
    float thr = mix(0.9, 0.47, wetK);
    float moss = smoothstep(thr, thr + 0.15, mN) * (1. - 0.6 * kerb);
    diffuseColor.rgb *= 1. - 0.32 * smoothstep(thr - 0.16, thr + 0.03, mN);
    vec3 mossC = mix(vec3(0.024, 0.036, 0.013), vec3(0.056, 0.07, 0.022), nGr * 0.6 + nFine * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, mossC, moss * (0.5 + 0.45 * nHi));
    // fissure capillaire (1 a 4 mm) en travers de quelques dalles : trace presque droit, epaisseur qui varie, par troncons
    float ck = patinaHash(vec2(cellA, 91.));
    if (ck > 0.7 && kerb < 0.5) {
      float cx = fa - pitch * (0.3 + 0.4 * patinaHash(vec2(cellA, 17.))) + (patinaNoise(vec2(cu * 1.9, cellA * 7.)) - 0.5) * 0.3 + (patinaNoise(vec2(cu * 13., cellA)) - 0.5) * 0.035;
      float cwid = 0.0007 + 0.0028 * patinaNoise(vec2(cu * 3.7 + 4., cellA));
      float sg = length(vec2(dFdx(cx), dFdy(cx))), hp = cwid * sg, qp = abs(cx) / max(sg, 1e-6);
      float line = (1. - smoothstep(max(hp, 0.5) - 0.5, max(hp, 0.5) + 0.5, qp)) * min(1., 2. * hp) * smoothstep(0.3, 0.5, patinaNoise(vec2(cu * 0.8, cellA * 3.)));
      diffuseColor.rgb *= 1. - 0.7 * line;
    }
  }`);
  // paves de la place : plages humides plus sombres, mousse dans les joints, teinte inegale d'une plage a l'autre
  extend(mats.paving, 'pave-v3', `{
    vec2 w = vSurfaceWorld.xz;
    float txl = dot(texture2D(map, vMapUv).rgb, vec3(0.3, 0.55, 0.15)) / ${pavLum};
    float jointK = 1. - smoothstep(0.45, 0.8, txl);
    // la texture porte des teintes chaudes : on la ramene au gris de basalte, pave par pave un peu different
    float l0 = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
    diffuseColor.rgb = mix(diffuseColor.rgb, l0 * vec3(1.0, 1.0, 1.02), 0.72 * (1. - jointK));
    float wet = smoothstep(0.42, 0.7, patinaNoise(w * 0.33 + 4.) * 0.6 + patinaNoise(w * 1.1 + 9.) * 0.4);
    diffuseColor.rgb *= 0.78 + 0.4 * (patinaNoise(w * 0.11 + 2.) * 0.6 + patinaNoise(w * 0.37 + 12.) * 0.4);       // grandes plages : pas de motif repete lisible
    diffuseColor.rgb *= 1. - 0.26 * wet;
    // joints : terre sombre, mousse la ou l'eau reste
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.02, 0.017), jointK * 0.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.046, 0.018) * (0.6 + 0.8 * patinaNoise(w * 23.)), jointK * wet * 0.85 * smoothstep(0.35, 0.6, patinaNoise(w * 4.7 + 3.)));
    diffuseColor.rgb *= 1. + (patinaNoise(w * 120.) * 0.6 + patinaNoise(w * 330. + 5.) * 0.4 - 0.5) * 0.3 * (1. - smoothstep(0.8, 5., length(vViewPosition)));
  }`);
  for (const k of ['stairc', 'stone']) extend(mats[k], 'stair-v1', `{
    vec3 wp = vSurfaceWorld;
    float nA = patinaNoise(wp.xz * 1.4 + 3.), nB = patinaNoise(wp.xz * 9. + wp.y * 5.);
    diffuseColor.rgb *= 0.8 + 0.3 * nA;
    diffuseColor.rgb *= 0.92 + 0.16 * patinaNoise(wp.xz * 40. + wp.y * 23.);
    // mousse et salissure dans les angles et sur les contremarches humides
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.058, 0.022) * (0.7 + 0.6 * nB), 0.75 * smoothstep(0.52, 0.7, nA * 0.5 + nB * 0.5) * mix(0.55, 1., 1. - abs(normalize(cross(dFdx(wp), dFdy(wp))).y)));
  }`);
  // peinture routiere usee : ecaillee finement (pas de grosses taches), salie par le roulement
  extend(mats.paint, 'paint-v4', `{
    vec2 w = vSurfaceWorld.xz;
    float wear = patinaNoise(w * 13.) * 0.4 + patinaNoise(w * 41.) * 0.35 + patinaNoise(w * 120.) * 0.25;
    float zone = patinaNoise(w * 1.3 + 8.);
    if (wear > mix(0.8, 0.64, zone)) discard;
    diffuseColor.rgb *= (0.7 + 0.3 * (1. - wear)) * (0.82 + 0.18 * patinaNoise(w * 3.1));
  }`);
  const tiles = new Map();
  const bucket = (x, z, m) => {
    const k = Math.floor((x - world.X0) / tile) + ',' + Math.floor((z - world.Z0) / tile);
    let t = tiles.get(k); if (!t) tiles.set(k, t = {});
    return t[m] || (t[m] = new Mesher());
  };
  const up = [0, 1, 0], white = hex('#ffffff'), DF = distanceFields(world);
  const ways = world.ways.filter((w) => CARS.has(w.kind) && !w.bridge).sort((a, b) => a.w - b.w);
  const lines = [];
  // une extremite est une impasse si aucune autre voie n'y arrive
  const dead = (w, e) => world.inPlay(e[0], e[1], 3) && !world.ways.some((o) => o !== w && o.p.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) < 1.5));
  // allee tracee dans un parking : meme enrobe que le parking (pas un ruban de beton clair pose dessus)
  const parkings = (world.areas || []).filter((a) => a.kind === 'parking' && a.p.length > 2);
  const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; } return c; };
  // trace lisse de chaque voie, calcule d'avance : sert a couper les trottoirs au droit des rues qui debouchent
  // chaque voie est prolongee d'une demi-largeur a ses bouts : plus de coin vide la ou deux troncons se rejoignent en angle,
  // et le maillage couvre le bout arrondi du masque de surface
  const extend2 = (q, w, atEnd) => {
    const a = atEnd ? q[q.length - 1] : q[0], b = atEnd ? q[q.length - 2] : q[1], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, e = Math.min(w.w / 2, 1.5);
    const x = [a[0] + (a[0] - b[0]) / l * e, a[1] + (a[1] - b[1]) / l * e];
    if (atEnd) q.push(x); else q.unshift(x);
  };
  const pre = ways.map((w) => { const q = resample(w.p, 1.0); if (q.length > 1 && Math.hypot(w.p[0][0] - w.p[w.p.length - 1][0], w.p[0][1] - w.p[w.p.length - 1][1]) > 0.5) { extend2(q, w, true); extend2(q, w, false); } let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const a of q) { x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); z0 = Math.min(z0, a[1]); z1 = Math.max(z1, a[1]); } return { q, x0, x1, z0, z1, r: w.w / 2 + 0.6 }; });
  const onOtherRoad = (x, z, self) => pre.some((o, k) => k !== self && ways[k].kind !== 'pedestrian' && x > o.x0 - o.r && x < o.x1 + o.r && z > o.z0 - o.r && z < o.z1 + o.r && o.q.some((a) => Math.hypot(a[0] - x, a[1] - z) < o.r));
  // emprise d'une rue, trottoir compris : les sentiers et les escaliers qui y debouchent s'arretent a son bord
  const inStreet = (x, z) => pre.some((o, k) => { const r = ways[k].w / 2 + (ways[k].sw ? 2.0 : 0.35); return x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r && o.q.some((a) => Math.hypot(a[0] - x, a[1] - z) < r); });
  ways.forEach((w, rank) => {
    const pts = pre[rank].q, n = pts.length; if (n < 2) return;
    const aisle = w.cls === 1 && w.kind !== 'pedestrian' && pts.filter((q) => parkings.some((a) => inPoly(q[0], q[1], a.p))).length > n * 0.6;
    const R = rng(rank * 7919 + 13);
    const half = w.w / 2 + (aisle ? 0.7 : 0.25), lift = 0.025 + rank * 0.0006;
    const mat = aisle ? 'asphalt' : w.cls === 1 ? (w.kind === 'pedestrian' ? 'paving' : 'concrete') : w.cls === 2 ? null : 'asphalt';
    if (!mat) return;
    // normales laterales et altitudes (profil en travers plat : altitude de l'axe)
    const side = [], ys = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      side.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]);
      ys.push(world.heightAt(pts[i][0], pts[i][1]) + lift);
    }
    // meme teinte pour tous les troncons d'une meme rue (sinon la couleur saute a chaque raccord)
    let hn = 0; for (const ch of (w.name || '')) hn = (hn * 31 + ch.charCodeAt(0)) >>> 0;
    const tone = 0.9 + (w.name ? rng(hn)() : R()) * 0.2;
    // voie pietonne fermee = place : paves poses selon l'axe de la place (pas en suivant le contour), interieur pave
    const plaza = mat === 'paving' && w.p.length > 3 && Math.hypot(w.p[0][0] - w.p[w.p.length - 1][0], w.p[0][1] - w.p[w.p.length - 1][1]) < 0.5;
    const pax = plaza ? (() => { const dx = w.p[1][0] - w.p[0][0], dz = w.p[1][1] - w.p[0][1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; })() : null;
    const puv = (x, z) => [(x * pax[0] + z * pax[1]) / 2.3, (-x * pax[1] + z * pax[0]) / 2.3];
    // une rue sans trottoir ne vient jamais mourir contre un soubassement : la ou une maison mord sur son emprise, la rive
    // se resserre en douceur pour laisser 50 cm de pied de mur (caniveau de terre ou de beton rendu par le sol)
    const lim = { '-1': new Float32Array(n).fill(1), 1: new Float32Array(n).fill(1) };
    if (!w.sw && !plaza) for (const sd of [-1, 1]) {
      const L = lim[sd], T = new Float32Array(n);
      for (let i = 0; i < n; i++) { let k = 1; while (k > 0.5 && DF.toWall(pts[i][0] + side[i][0] * sd * half * k, pts[i][1] + side[i][1] * sd * half * k) < 0.5) k -= 0.04; L[i] = k; }
      for (let it = 0; it < 3; it++) { for (let i = 0; i < n; i++) T[i] = Math.min(L[i], (L[Math.max(i - 1, 0)] + L[i] + L[Math.min(i + 1, n - 1)]) / 3); L.set(T); }
    }
    const endT = new Float32Array(n);
    if (dead(w, w.p[0])) endT[0] = 1;
    if (dead(w, w.p[w.p.length - 1])) endT[n - 1] = 1;
    // la rive reste nette (pas de liseré ni de bord ronge) la ou elle traverse l'embouchure d'une autre rue
    const mouth = { '-1': new Uint8Array(n), 1: new Uint8Array(n) };
    if (mat === 'asphalt' && !w.sw) for (const sd of [-1, 1]) for (let i = 0; i < n; i++) mouth[sd][i] = onOtherRoad(pts[i][0] + side[i][0] * sd * half, pts[i][1] + side[i][1] * sd * half, rank) ? 1 : 0;
    // trottoir : interrompu au droit des rues qui debouchent, et abaisse en bateau sur 1,6 m la ou il s'arrete
    // (embouchure, ou bout de rue non prolonge par un autre trottoir) : plus de bordure coupee net
    const cutS = { '-1': new Uint8Array(n), 1: new Uint8Array(n) }, kfS = { '-1': new Float32Array(n).fill(1), 1: new Float32Array(n).fill(1) };
    if (w.sw) {
      const cont = (e) => world.ways.some((o) => o !== w && o.sw && o.p.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) < 1.5));
      const c0 = cont(w.p[0]), c1 = cont(w.p[w.p.length - 1]);
      for (const sd of [-1, 1]) {
        for (let i = 0; i < n - 1; i++) { const o = half + 0.93, a = pts[i], b = pts[i + 1]; cutS[sd][i] = onOtherRoad((a[0] + b[0]) / 2 + (side[i][0] + side[i + 1][0]) / 2 * sd * o, (a[1] + b[1]) / 2 + (side[i][1] + side[i + 1][1]) / 2 * sd * o, rank) ? 1 : 0; }
        const dist = new Float32Array(n).fill(1e9);
        for (let i = 0; i < n; i++) { if ((i > 0 && cutS[sd][i - 1]) || (i < n - 1 && cutS[sd][i]) || (i <= 1 && !c0) || (i >= n - 2 && !c1)) dist[i] = 0; }
        for (let i = 1; i < n; i++) dist[i] = Math.min(dist[i], dist[i - 1] + 1);
        for (let i = n - 2; i >= 0; i--) dist[i] = Math.min(dist[i], dist[i + 1] + 1);
        for (let i = 0; i < n; i++) { const e = Math.min(dist[i] / 1.6, 1); kfS[sd][i] = 0.1 + 0.9 * e * e * (3 - 2 * e); }
      }
    }
    let v = R() * 10;
    for (let i = 0; i < n - 1; i++) {
      const p = pts[i], q = pts[i + 1]; if (!world.inPlay(p[0], p[1], 1) || !world.inPlay(q[0], q[1], 1)) continue;
      const s0 = side[i], s1 = side[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      // chaque sommet suit le terrain (jamais sous l'axe de plus de 12 cm : pas de marche dans les devers)
      const P = (k, s, off, dy = 0) => {
        if (off <= half + 1e-6) off *= lim[s][k ? i + 1 : i];
        const x = (k ? q : p)[0] + (k ? s1 : s0)[0] * off * s, z = (k ? q : p)[1] + (k ? s1 : s0)[1] * off * s, yc = k ? ys[i + 1] : ys[i];
        const y = off === 0 ? yc : Math.max(world.heightAt(x, z) + lift, yc - 0.12);
        return [x, Math.min(y, yc + 0.35) + dy, z];
      };
      const m = bucket(p[0], p[1], mat);
      // chaussee en deux demi-largeurs : bords un peu plus clairs et sales que l'axe
      // profil en travers en quatre bandes par cote : le maillage epouse le terrain (plus de sol qui perce) et porte l'usure :
      // axe clair, bandes de roulement polies plus sombres, rives poussiereuses
      const asph = mat === 'asphalt', sc = mat === 'paving' ? 1.8 : 3.0, tsc = asph ? 1.7 : sc, uo = mat === 'concrete' ? 4.5 : 0.5;
      const prof = [[0, 1.0], [0.3, asph ? 0.9 : 1], [0.62, asph ? 0.94 : 1], [0.86, 1.04], [1, asph ? 1.1 : 1.08]];
      // couleur d'un sommet : usure du profil ; pour l'enrobe, rive sans trottoir codee dans le bleu et bout d'impasse dans le vert
      const colAt = (j, idx, sd) => {
        const c = hex('#ffffff').multiplyScalar(tone * (plaza ? 1 : prof[j][1]) * (mat === 'concrete' ? 0.8 : 1));
        if (asph) { if (j === prof.length - 1 && !w.sw && !mouth[sd][idx]) c.b *= 0.8; c.g *= 1 - 0.2 * endT[idx]; }
        else if (j >= prof.length - 2 && !plaza) c.multiply(hex(j === prof.length - 1 ? '#fff0dc' : '#fff6ea'));
        return c;
      };
      for (const s of [-1, 1]) for (let j = 0; j < prof.length - 1; j++) {
        const o0 = prof[j][0] * half, o1 = prof[j + 1][0] * half;
        const a = P(0, s, o0), b = P(1, s, o0), c = P(1, s, o1), d = P(0, s, o1), k = m.p.length / 3;
        if (plaza) { for (const [pt, jj, ii] of [[a, j, i], [b, j, i + 1], [c, j + 1, i + 1], [d, j + 1, i]]) { const t = puv(pt[0], pt[2]); m._v(pt, up, t[0], t[1], colAt(jj, ii, s)); } }
        else { m._v(a, up, uo + s * o0 / tsc, v / tsc, colAt(j, i, s)); m._v(b, up, uo + s * o0 / tsc, (v + l) / tsc, colAt(j, i + 1, s)); m._v(c, up, uo + s * o1 / tsc, (v + l) / tsc, colAt(j + 1, i + 1, s)); m._v(d, up, uo + s * o1 / tsc, v / tsc, colAt(j + 1, i, s)); }
        if (s > 0) m.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else m.i.push(k, k + 2, k + 1, k, k + 3, k + 2);      // faces tournees vers le ciel
      }
      // la chaussee porte le chat : sa surface reelle (axe et rives) sert de sol, sinon les pattes s'enfoncent dans l'enrobe
      {
        const yl0 = P(0, -1, half)[1], yl1 = P(1, -1, half)[1], yr0 = P(0, 1, half)[1], yr1 = P(1, 1, half)[1], yc0 = ys[i], yc1 = ys[i + 1];
        const tx = (q[0] - p[0]) / l, tz = (q[1] - p[1]) / l, nx = (s0[0] + s1[0]) / 2, nz = (s0[1] + s1[1]) / 2, px = p[0], pz = p[1], e = half + l;
        col.addPlatform(Math.min(p[0], q[0]) - e, Math.min(p[1], q[1]) - e, Math.max(p[0], q[0]) + e, Math.max(p[1], q[1]) + e, (x, z) => {
          const t = ((x - px) * tx + (z - pz) * tz) / l; if (t < -0.02 || t > 1.02) return -Infinity;
          const b = ((x - px) * nx + (z - pz) * nz) / half, ab = Math.abs(b); if (ab > 1) return -Infinity;
          const tt = Math.min(Math.max(t, 0), 1), c = yc0 + (yc1 - yc0) * tt, ed = b > 0 ? yr0 + (yr1 - yr0) * tt : yl0 + (yl1 - yl0) * tt;
          return c + (ed - c) * ab;
        });
      }
      v += l;
      if (w.sw) {
        // bordure + trottoir de chaque cote
        const mc = bucket(p[0], p[1], 'concrete'), kh = 0.14;
        const kc = hex('#cfccc4'), sc2 = hex('#ffffff').multiplyScalar(0.84), gut = hex('#a9a69e');
        const v0 = (v - l) / 3, v1 = v / 3;
        // u >= 10 : bordure (le shader y met un joint par metre) ; sinon dalles de trottoir (joint tous les 2 m)
        // pas de trottoir en travers d'une rue qui debouche : on l'interrompt de ce cote
        const cut = { '-1': cutS[-1][i], 1: cutS[1][i] };
        const strip = (o0, y0, o1, y1, col, u0, u1, nrm) => { for (const s of [-1, 1]) { if (cut[s]) continue; const f0 = kfS[s][i], f1 = kfS[s][i + 1]; const A = P(0, s, o0, y0 * f0), B = P(1, s, o0, y0 * f1), C = P(1, s, o1, y1 * f1), D = P(0, s, o1, y1 * f0); if (s > 0) mc.quadUV(A, B, C, D, [u0, v0], [u0, v1], [u1, v1], [u1, v0], col, nrm === 'out' ? [-s0[0] * s, 0.3, -s0[1] * s] : up); else mc.quadUV(B, A, D, C, [u0, v1], [u0, v0], [u1, v0], [u1, v1], col, nrm === 'out' ? [-s0[0] * s, 0.3, -s0[1] * s] : up); } };
        strip(half - 0.3, 0.022, half, 0.016, gut, 0.2, 0.3);                                   // caniveau de beton, legerement en creux vers la bordure
        strip(half, 0.0, half, kh - 0.02, kc, 10.0, 10.05, 'out');                           // face de la bordure
        strip(half, kh - 0.02, half + 0.02, kh, kc.clone().multiplyScalar(1.04), 10.05, 10.06, 'out');   // chanfrein
        strip(half + 0.02, kh, half + 0.15, kh, kc, 10.06, 10.1);                             // dessus de la bordure
        strip(half + 0.15, kh, half + 1.7, kh, sc2, 0.35, 0.87);                              // dalles du trottoir
        for (const s of [-1, 1]) {
          if (cut[s]) continue;
          const ox = (p[0] + q[0]) / 2 + (s0[0] + s1[0]) / 2 * s * (half + 0.93), oz = (p[1] + q[1]) / 2 + (s0[1] + s1[1]) / 2 * s * (half + 0.93);
          const tx = (q[0] - p[0]) / l, tz = (q[1] - p[1]) / l, top = (ys[i] + ys[i + 1]) / 2 + kh * (kfS[s][i] + kfS[s][i + 1]) / 2, e = l / 2 + 1;
          col.addPlatform(ox - e - 1, oz - e - 1, ox + e + 1, oz + e + 1, (x, z) => {
            const a = (x - ox) * tx + (z - oz) * tz, b = -(x - ox) * tz + (z - oz) * tx;
            return Math.abs(a) <= l / 2 + 0.05 && Math.abs(b) <= 0.82 ? top : -Infinity;
          });
        }
      }
    }
    if (plaza) {
      // interieur de la place : dalle de paves qui suit le terrain, juste sous la bande de rive
      const xs = w.p.map((q) => q[0]), zs = w.p.map((q) => q[1]), x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs)), z0 = Math.floor(Math.min(...zs)), z1 = Math.ceil(Math.max(...zs));
      const c = hex('#ffffff').multiplyScalar(tone), fl = lift - 0.006, hy = (x, z) => world.heightAt(x, z) + fl;
      for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) {
        if (!inPoly(x + 0.5, z + 0.5, w.p)) continue;
        const m = bucket(x, z, 'paving'), k = m.p.length / 3;
        for (const [px, pz] of [[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]]) { const t = puv(px, pz); m._v([px, hy(px, pz), pz], up, t[0], t[1], c); }
        m.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
      col.addPlatform(x0, z0, x1, z1, (x, z) => (inPoly(x, z, w.p) ? world.heightAt(x, z) + fl : -Infinity));
    }
    lines.push({ w, pts, side, ys, half });
  });

  // --- sentiers betonnes (footway / path revetus) : ruban de beton coule, joints perpendiculaires a l'axe, rive epaisse ---
  // Allees de jardin que le module des lieux dalle lui-meme (jardin de la Maison Folio : sentier du portail a la fontaine,
  // rond dalle autour du bassin ; memes criteres que props/gardens.js). Le ruban de beton n'y est pas coule, et les
  // sentiers voisins s'arretent au bord du dallage au lieu de le traverser.
  const segD = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1e-6; let t = ((x - a[0]) * ex + (z - a[1]) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z); };
  const gFnt = world.pois.filter((c) => c.kind === 'amenity:fountain'), gGate = world.pois.filter((c) => c.kind === 'barrier:gate');
  const gardenWays = [], gardenFnt = [];
  for (const w of world.ways) {
    if (w.kind !== 'footway' && w.kind !== 'path') continue;
    const f = gFnt.find((c) => w.p.some((q) => Math.hypot(q[0] - c.x, q[1] - c.z) < 6));
    if (f && gGate.some((c) => w.p.some((q) => Math.hypot(q[0] - c.x, q[1] - c.z) < 2.5))) { gardenWays.push(w); gardenFnt.push(f); }
  }
  // les sentiers qui se croisent au bassin d'un tel jardin en sont les autres allees (branche du kiosque) : dallees elles aussi
  const gardenSide = world.ways.filter((w) => (w.kind === 'footway' || w.kind === 'path') && !gardenWays.includes(w) && gardenFnt.some((f) => w.p.some((q) => Math.hypot(q[0] - f.x, q[1] - f.z) < 3)));
  const onGardenPaving = (x, z, m) => gardenFnt.some((f) => Math.hypot(x - f.x, z - f.z) < 2.7 + m) || gardenWays.some((g) => { for (let i = 0; i < g.p.length - 1; i++) if (segD(x, z, g.p[i], g.p[i + 1]) < 0.85 + m) return true; return false; });
  for (const w of world.ways) {
    if (!isPavedPath(w) || w.kind === 'steps' || gardenWays.includes(w) || gardenSide.includes(w)) continue;
    const pts = resample(w.p, 1.0), n = pts.length; if (n < 2) continue;
    let hn = 0; for (const ch of (w.name || '')) hn = (hn * 31 + ch.charCodeAt(0)) >>> 0;
    const R = rng(hn + Math.round(pts[0][0] * 13 + pts[0][1] * 7) + 5), tone = 0.74 + R() * 0.12;
    const half = Math.max((w.w || 1.5) / 2, 0.6), lift = 0.045, side = [], ys = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      side.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); ys.push(world.heightAt(pts[i][0], pts[i][1]) + lift);
    }
    const V = (i, s) => { const x = pts[i][0] + side[i][0] * half * s, z = pts[i][1] + side[i][1] * half * s; return [x, s === 0 ? ys[i] : Math.min(Math.max(world.heightAt(x, z) + lift, ys[i] - 0.05), ys[i] + 0.12), z]; };
    const cc = hex('#ffffff').multiplyScalar(tone), ce = cc.clone().multiply(hex('#f1f4e6')), cs = cc.clone().multiplyScalar(0.72);
    let v = R() * 10;
    for (let i = 0; i < n - 1; i++) {
      const p = pts[i], q = pts[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
      if (!world.inPlay(p[0], p[1], 1) || !world.inPlay(q[0], q[1], 1) || inStreet(mx, mz) || onGardenPaving(mx, mz, half + 0.1)) { v += l; continue; }
      const m = bucket(p[0], p[1], 'concrete'), v0 = v / 3, v1 = (v + l) / 3, uh = half / 3;
      for (const s of [-1, 1]) {
        const A = V(i, 0), B = V(i + 1, 0), C = V(i + 1, s), D = V(i, s), k = m.p.length / 3;
        m._v(A, up, 20.5, v0, cc); m._v(B, up, 20.5, v1, cc); m._v(C, up, 20.5 + s * uh, v1, ce); m._v(D, up, 20.5 + s * uh, v0, ce);
        if (s > 0) m.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else m.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
        // chant de la dalle : le beton a une epaisseur, il ne se fond pas dans l'herbe
        const E = [D[0], D[1] - 0.14, D[2]], F = [C[0], C[1] - 0.14, C[2]], nr = [side[i][0] * s, 0.25, side[i][1] * s];
        m.quadUV(D, C, F, E, [20.5 + s * uh, v0], [20.5 + s * uh, v1], [20.5 + s * (uh + 0.05), v1], [20.5 + s * (uh + 0.05), v0], cs, nr);
      }
      {
        const yl0 = V(i, -1)[1], yl1 = V(i + 1, -1)[1], yr0 = V(i, 1)[1], yr1 = V(i + 1, 1)[1], yc0 = ys[i], yc1 = ys[i + 1];
        const tx = (q[0] - p[0]) / l, tz = (q[1] - p[1]) / l, nx = (side[i][0] + side[i + 1][0]) / 2, nz = (side[i][1] + side[i + 1][1]) / 2, px = p[0], pz = p[1], e = half + l;
        col.addPlatform(Math.min(p[0], q[0]) - e, Math.min(p[1], q[1]) - e, Math.max(p[0], q[0]) + e, Math.max(p[1], q[1]) + e, (x, z) => {
          const t = ((x - px) * tx + (z - pz) * tz) / l; if (t < -0.02 || t > 1.02) return -Infinity;
          const b = ((x - px) * nx + (z - pz) * nz) / half, ab = Math.abs(b); if (ab > 1) return -Infinity;
          const tt = Math.min(Math.max(t, 0), 1), c = yc0 + (yc1 - yc0) * tt, ed = b > 0 ? yr0 + (yr1 - yr0) * tt : yl0 + (yl1 - yl0) * tt;
          return c + (ed - c) * ab;
        });
      }
      v += l;
    }
  }

  // --- escaliers (ways 'steps') : de vraies marches. Le profil en long suit le terrain ; une contremarche de 16,5 cm
  // chaque fois que le sol a monte ou descendu d'autant, le giron s'adapte a la pente (paliers sur le plat). Limons de part et d'autre. ---
  const RISE = 0.165;
  for (const w of world.ways) {
    if (w.kind !== 'steps' || w.bridge) continue;
    let pts = resample(w.p, 0.1);
    { let a = 0, b = pts.length - 1; while (a < b && inStreet(pts[a][0], pts[a][1])) a++; while (b > a && inStreet(pts[b][0], pts[b][1])) b--; pts = pts.slice(a, b + 1); }
    if (pts.length < 6) continue;
    if (!world.inPlay(pts[0][0], pts[0][1], 3) || !world.inPlay(pts[pts.length - 1][0], pts[pts.length - 1][1], 3)) continue;
    const mk = w.cls === 1 ? 'stairc' : 'stone', half = Math.max((w.w || 1.5) / 2, 0.6), lw = 0.16, sc = mk === 'stone' ? 1.1 : 1.6;
    let hs = pts.map((q) => world.heightAt(q[0], q[1]));
    // volees : [debut, fin] en indices d'echantillon, une par marche
    let runs = []; let tops;
    {
      const n0 = pts.length; let cur = hs[0], a0 = 0;
      for (let i = 1; i < n0 - 1; i++) {
        const d = hs[i] - cur;
        if (Math.abs(d) > RISE * 0.75 && i - a0 >= 2) { runs.push([a0, i]); a0 = i; cur += Math.sign(d) * RISE * Math.max(1, Math.round(Math.abs(d) / RISE)); }
      }
      runs.push([a0, n0 - 1]);
      tops = runs.map(([a, b]) => { let t = -1e9; for (let i = a; i <= b; i++) t = Math.max(t, hs[i]); return t + 0.03; });
      // jamais plus de 19 cm d'une marche a l'autre (le chat et les gens montent) : on rehausse les marches voisines d'un ressaut
      for (let k = 1; k < tops.length; k++) tops[k] = Math.max(tops[k], tops[k - 1] - 0.19);
      for (let k = tops.length - 2; k >= 0; k--) tops[k] = Math.max(tops[k], tops[k + 1] - 0.19);
      // si la premiere ou la derniere marche se retrouve au-dessus du sol (talus de la rue), on ajoute des marches de
      // depart vers l'exterieur (20 cm de giron, 18 cm de haut) jusqu'a rejoindre le terrain : l'escalier se prend par son pied
      for (const atEnd of [false, true]) {
        const m = pts.length, i0 = atEnd ? m - 1 : 0, i1 = atEnd ? m - 4 : 3, k0 = atEnd ? tops.length - 1 : 0;
        let tx = pts[i0][0] - pts[i1][0], tz = pts[i0][1] - pts[i1][1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        const ap = [], ah = [], ar = [], at = [];
        let top = tops[k0], edge = hs[i0];
        for (let j = 0; j < 14 && top - edge > 0.19; j++) {
          let g = -1e9;
          for (let q = 1; q <= 2; q++) { const x = pts[i0][0] + tx * 0.1 * (j * 2 + q), z = pts[i0][1] + tz * 0.1 * (j * 2 + q), h = world.heightAt(x, z); ap.push([x, z]); ah.push(h); g = Math.max(g, h); edge = h; }
          top = Math.max(top - 0.18, g + 0.03); ar.push([j * 2, j * 2 + 2]); at.push(top);
        }
        const ne = ar.length; if (!ne) continue;
        if (atEnd) { runs = runs.concat(ar.map(([u, v]) => [u + m - 1, v + m - 1])); tops = tops.concat(at); pts = pts.concat(ap); hs = hs.concat(ah); }
        else {
          const sh = ne * 2;
          runs = ar.map(([u, v]) => [sh - v, sh - u]).reverse().concat(runs.map(([u, v]) => [u + sh, v + sh])); tops = at.slice().reverse().concat(tops);
          pts = ap.slice().reverse().concat(pts); hs = ah.slice().reverse().concat(hs);
        }
      }
    }
    const n = pts.length;
    const tan = (i) => { const a = pts[Math.max(i - 2, 0)], b = pts[Math.min(i + 2, n - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const topAt = new Float32Array(n);                                  // hauteur du giron sur l'intervalle [i, i+1]
    runs.forEach(([a, b], k) => { for (let i = a; i < b; i++) topAt[i] = tops[k]; }); topAt[n - 1] = tops[runs.length - 1];
    const cT = hex('#ffffff').multiplyScalar(mk === 'stone' ? 1.0 : 0.92), cR = cT.clone().multiplyScalar(0.72), cL = cT.clone().multiplyScalar(0.84);
    const E = (i, s, off, y) => { const t = tan(i); return [pts[i][0] + t[1] * off * s, y, pts[i][1] - t[0] * off * s]; };
    const m = bucket(pts[0][0], pts[0][1], mk);
    // sommets des limons : aux nez de marche et tous les 0,5 m sur les paliers
    const rail = [];
    runs.forEach(([a, b], k) => {
      const cuts = [a]; for (let i = a + 5; i < b - 2; i += 5) cuts.push(i); cuts.push(b);
      for (let c = 0; c < cuts.length - 1; c++) {
        const i0 = cuts[c], i1 = cuts[c + 1], T = tops[k];
        m.quad(E(i0, -1, half, T), E(i1, -1, half, T), E(i1, 1, half, T), E(i0, 1, half, T), cT, up, sc);
      }
      for (let c = 0; c < cuts.length; c++) {
        const i = cuts[c], first = c === 0, last = c === cuts.length - 1;
        if (first && k > 0) continue;                                   // nez partage avec la marche precedente
        const hi = last && k < runs.length - 1 ? Math.max(tops[k], tops[k + 1]) : tops[k];
        rail.push([i, hi + 0.2]);
      }
      // contremarche vers la marche suivante
      if (k < runs.length - 1) {
        const lo = Math.min(tops[k], tops[k + 1]) - 0.03, hi2 = Math.max(tops[k], tops[k + 1]), t = tan(b), dir = tops[k + 1] > tops[k] ? -1 : 1;
        m.quad(E(b, -1, half, lo), E(b, 1, half, lo), E(b, 1, half, hi2), E(b, -1, half, hi2), cR, [t[0] * dir, 0, t[1] * dir], sc);
      }
    });
    // nez des deux bouts : petite contremarche jusqu'au sol
    for (const [i, k, dir] of [[0, 0, -1], [n - 1, runs.length - 1, 1]]) { const t = tan(i), T = tops[k]; m.quad(E(i, -1, half + lw, T - 0.6), E(i, 1, half + lw, T - 0.6), E(i, 1, half + lw, T), E(i, -1, half + lw, T), cR, [t[0] * dir, 0, t[1] * dir], sc); }
    // limons
    for (let j = 0; j < rail.length - 1; j++) {
      const [i0, y0] = rail[j], [i1, y1] = rail[j + 1];
      for (const s of [-1, 1]) {
        const t = tan(i0), out = [t[1] * s, 0, -t[0] * s], inn = [-out[0], 0, -out[2]];
        const a = E(i0, s, half, y0), b = E(i1, s, half, y1), c = E(i1, s, half + lw, y1), d = E(i0, s, half + lw, y0);
        m.quad(a, b, c, d, cL, up, sc);
        m.quad(E(i0, s, half, y0 - 0.7), E(i1, s, half, y1 - 0.7), b, a, cL, inn, sc);
        m.quad(E(i0, s, half + lw, y0 - 0.95), E(i1, s, half + lw, y1 - 0.95), c, d, cL, out, sc);
      }
    }
    for (const [j, dir] of [[0, -1], [rail.length - 1, 1]]) {
      const [i, y] = rail[j], t = tan(i);
      for (const s of [-1, 1]) m.quad(E(i, s, half, y - 0.9), E(i, s, half + lw, y - 0.9), E(i, s, half + lw, y), E(i, s, half, y), cL, [t[0] * dir, 0, t[1] * dir], sc);
    }
    // collision : le chat monte marche par marche (hauteur du giron sous ses pattes)
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    const reach = (half + lw) * (half + lw);
    col.addPlatform(x0 - half - 1, z0 - half - 1, x1 + half + 1, z1 + half + 1, (x, z) => {
      let bi = -1, bd = 1e9;
      for (let i = 0; i < n; i += 4) { const dx = pts[i][0] - x, dz = pts[i][1] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
      if (bd > reach + 1) return -Infinity;
      for (let i = Math.max(bi - 4, 0); i <= Math.min(bi + 4, n - 1); i++) { const dx = pts[i][0] - x, dz = pts[i][1] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
      if (bd > reach) return -Infinity;
      // intervalle d'echantillons sous le point : avant ou apres l'echantillon le plus proche
      const t = tan(bi), fwd = (x - pts[bi][0]) * t[0] + (z - pts[bi][1]) * t[1];
      if ((bi === 0 && fwd < -0.03) || (bi === n - 1 && fwd > 0.03)) return -Infinity;        // pas de palier fantome au-dela des bouts
      return topAt[Math.min(Math.max(fwd > 0 ? bi : bi - 1, 0), n - 1)];
    });
  }

  // ligne d'axe discontinue (3 m de trait, 10 m de vide) sur la traversee departementale, la ou la chaussee est assez large
  for (const ln of lines) {
    if (ln.w.kind !== 'secondary' || ln.w.w < 5.5) continue;
    for (let i = 2; i + 3 < ln.pts.length; i += 13) {
      for (let j = i; j < i + 3; j++) {
        const p = ln.pts[j], q = ln.pts[j + 1]; if (!world.inPlay(p[0], p[1], 1)) continue;
        const s0 = ln.side[j], s1 = ln.side[j + 1], y0 = ln.ys[j] + 0.012, y1 = ln.ys[j + 1] + 0.012, m = bucket(p[0], p[1], 'paint'), hw = 0.06;
        m.quad([p[0] - s0[0] * hw, y0, p[1] - s0[1] * hw], [q[0] - s1[0] * hw, y1, q[1] - s1[1] * hw], [q[0] + s1[0] * hw, y1, q[1] + s1[1] * hw], [p[0] + s0[0] * hw, y0, p[1] + s0[1] * hw], hex('#c9c7bf'), up);
      }
    }
  }

  // passages pietons (noeuds OSM highway:crossing)
  for (const c of world.pois) {
    if (c.kind !== 'highway:crossing') continue;
    let best = null, bd = 6;
    for (const ln of lines) for (let i = 0; i < ln.pts.length; i++) { const d = Math.hypot(ln.pts[i][0] - c.x, ln.pts[i][1] - c.z); if (d < bd) { bd = d; best = { ln, i }; } }
    if (!best) continue;
    const { ln, i } = best, p = ln.pts[i], s = ln.side[i], t = [-s[1], s[0]], y = ln.ys[i] + 0.012, m = bucket(p[0], p[1], 'paint');
    const nb = Math.max(3, Math.floor(ln.half * 2 / 0.9));
    for (let k = 0; k < nb; k++) {
      const o = -ln.half + 0.35 + (ln.half * 2 - 0.7) * (k + 0.5) / nb, wdt = 0.25, len = 1.5;
      const P = (a, b) => [p[0] + s[0] * (o + a * wdt) + t[0] * b * len, y, p[1] + s[1] * (o + a * wdt) + t[1] * b * len];
      m.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), hex('#d8d6cf'), up);
    }
  }

  const group = new THREE.Group(); group.name = 'roads';
  for (const t of tiles.values()) for (const m in t) {
    const g = t[m].geometry(); if (!g) continue;
    const mesh = new THREE.Mesh(g, mats[m]); mesh.receiveShadow = true; mesh.castShadow = m === 'stairc' || m === 'stone'; mesh.matrixAutoUpdate = false; group.add(mesh);
  }
  scene.add(group);
  return {};
}
