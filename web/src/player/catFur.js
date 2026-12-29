import * as THREE from 'three';

// Pelage en coques (shell texturing) : la peau est redessinee en couches successives qui ne gardent que la section des poils
// a cette hauteur. Par rapport a une simple extrusion le long de la normale :
//  - longueur du poil par sommet (aComb.w) : ras sur la face et les pattes, fourni au poitrail et a la queue ;
//  - poil couche dans le sens du peigne (aComb.xyz), de plus en plus vers la pointe ;
//  - meches dessinees dans l'espace de la pose de repos (independant des UV, qui se repetent 27 fois par metre) et dont la
//    taille suit la distance a l'ecran : jamais plus fines qu'un pixel, donc pas de grain qui scintille sur la silhouette.
const SHELLS = 14, LENGTH = 0.0085, LAY = 1.15, CELLS = 2400;       // metres du modele ; 2400 meches par metre de pres

export const furUniforms = { uBreath: { value: 0 } };

const VERT_HEAD = `#include <common>
attribute vec4 aComb; attribute float aBreath; uniform float uBreath; uniform float uH; varying vec3 vRestP; varying vec3 vRestN; varying float vFurLen;`;
const VERT_BODY = `#include <begin_vertex>
vRestP = position; vRestN = normal; vFurLen = aComb.w;
transformed += normalize(objectNormal) * (aBreath * uBreath + ${LENGTH.toFixed(5)} * aComb.w * uH * (1.0 - 0.25 * uH))
  + aComb.xyz * (${(LENGTH * LAY).toFixed(5)} * aComb.w * uH * uH);`;

// la peau respire avec les coques
export function patchSkin(m) {
  m.userData.under = { value: 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBreath = furUniforms.uBreath; sh.uniforms.uH = { value: 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT_BODY);
    // sous-poil : la peau visible entre les meches est dans l'ombre du pelage
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(1.0, uUnder, clamp(vFurLen * 2.5 - 0.3, 0.0, 1.0));')   // pas d'ombre la ou le poil est ras (paupieres, truffe, oreilles)
      .replace('#include <common>', '#include <common>\nuniform float uUnder; varying float vFurLen;');
    sh.uniforms.uUnder = m.userData.under;
  };
  m.customProgramCacheKey = () => 'cat-skin';
  m.needsUpdate = true;
}

export function addFurShells(skin) {
  const shells = [];
  const mk = (src, h) => {
    const m = new THREE.MeshStandardMaterial({ map: src.map, vertexColors: src.vertexColors, roughness: 1, metalness: 0, side: THREE.FrontSide });
    m.envMapIntensity = 0.55;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uBreath = furUniforms.uBreath; sh.uniforms.uH = { value: h };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT_BODY);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uH; varying vec3 vRestP; varying vec3 vRestN;
        float furHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 an = abs(vRestN); vec2 g = an.x > an.y && an.x > an.z ? vRestP.zy : an.y > an.z ? vRestP.xz : vRestP.xy;
          // taille des meches : au moins ~1,5 pixel a l'ecran
          float px = ${CELLS.toFixed(1)} * max(length(dFdx(vRestP)), length(dFdy(vRestP)));
          float lod = max(0.0, ceil(log2(px * 1.5)));
          g *= ${CELLS.toFixed(1)} * exp2(-lod);
          vec2 id = floor(g) + lod * 17.0, f = fract(g) - 0.5;
          float r = furHash(id), r2 = furHash(id + 41.3);
          f += (vec2(r2, furHash(id + 7.7)) - 0.5) * 0.45;
          // poils de longueurs inegales, effiles vers la pointe ; de loin les couches hautes s'effacent en bloc
          float far = smoothstep(4.0, 7.0, lod);
          if (r * 0.75 + 0.25 < uH + far * 0.5 || length(f) > 0.7 * (1.0 - uH * 0.74)) discard;
          diffuseColor.rgb *= mix(0.76, 1.03, uH) * (0.92 + r2 * 0.16); }`);        // ombre a la racine, pointes claires, meches inegales
    };
    m.customProgramCacheKey = () => 'cat-fur-shell';
    return m;
  };
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  for (let k = 1; k <= SHELLS; k++) {
    const h = k / SHELLS;
    const one = (src) => (/fur/i.test(src.name) ? mk(src, h) : hidden);
    const shell = new THREE.SkinnedMesh(skin.geometry, Array.isArray(skin.material) ? skin.material.map(one) : one(skin.material));
    shell.bind(skin.skeleton, skin.bindMatrix); shell.position.copy(skin.position); shell.quaternion.copy(skin.quaternion); shell.scale.copy(skin.scale);
    shell.frustumCulled = false; shell.castShadow = false; shell.receiveShadow = true; shell.name = 'fur-shell';
    skin.parent.add(shell); shells.push(shell);
  }
  return shells;
}
