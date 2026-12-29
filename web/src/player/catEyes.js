import * as THREE from 'three';

// Yeux proceduraux. Le modele fournit deux spheres texturees (pupille figee, pas de relief). Ici l'iris est dessine dans le
// repere de chaque oeil (pose de repos), ce qui permet : une pupille en fente qui s'ouvre a l'ombre, des fibres d'iris, un
// anneau limbique, un iris en retrait derriere la cornee (parallaxe selon l'angle de vue), des paupieres qui clignent.
// Le reflet corneen est celui du vernis (clearcoat) : il vient du vrai soleil et du vrai ciel.
export function makeEyeMaterial(src, info) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 });
  m.name = src.name; m.envMapIntensity = 1.1; m.specularIntensity = 0.5;
  const R = info.eyeRadius;
  const u = {
    uPupil: { value: 0.2 }, uBlink: { value: 0 }, uGaze: { value: new THREE.Vector2() },
    uEyeL: { value: info.eyeL.clone() }, uEyeR: { value: info.eyeR.clone() }, uAxis: { value: info.eyeAxis.clone().normalize() },
    uIris: { value: 0.72 }, uAp: { value: new THREE.Vector2(info.eyeAp.x / R, info.eyeAp.y / R) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform vec3 uEyeL; uniform vec3 uEyeR; uniform vec3 uAxis;
      varying vec3 vEyeD; varying vec3 vEyeA; varying vec3 vIrisR; varying vec3 vIrisU;`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
      { float sd = position.x > 0.0 ? 1.0 : -1.0;
        vEyeD = position - (sd > 0.0 ? uEyeL : uEyeR);
        vec3 eA = normalize(vec3(uAxis.x * sd, uAxis.y, uAxis.z)), eR = normalize(cross(vec3(0.0, 1.0, 0.0), eA)), eU = cross(eA, eR);
        vEyeA = eA;
        #ifdef USE_SKINNING
          vIrisR = normalMatrix * (skinMatrix * vec4(eR, 0.0)).xyz; vIrisU = normalMatrix * (skinMatrix * vec4(eU, 0.0)).xyz;
        #else
          vIrisR = normalMatrix * eR; vIrisU = normalMatrix * eU;
        #endif
      }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uPupil; uniform float uBlink; uniform vec2 uGaze; uniform float uIris; uniform vec2 uAp;
      varying vec3 vEyeD; varying vec3 vEyeA; varying vec3 vIrisR; varying vec3 vIrisU;
      float eyeLid;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 d = normalize(vEyeD), eA = normalize(vEyeA), eR = normalize(cross(vec3(0.0, 1.0, 0.0), eA)), eU = cross(eA, eR);
        vec2 q0 = vec2(dot(d, eR), dot(d, eU));
        // le regard porte vers l'avant, pas dans l'axe (divergent) de l'orbite : l'iris est decale vers le nez
        vec3 fw = normalize(vec3(eA.x * 0.5, eA.y * 0.6, eA.z));
        vec2 q = (q0 - vec2(dot(fw, eR), dot(fw, eU))) / uIris;
        // l'iris est en retrait derriere la cornee : il se decale a l'oppose du regard de l'observateur
        vec3 vv = normalize(vViewPosition);
        q -= vec2(dot(vv, normalize(vIrisR)), dot(vv, normalize(vIrisU))) * 0.1 + uGaze;
        float rr = length(q), ang = atan(q.y, q.x);
        // pupille : fente verticale en plein soleil, presque ronde a l'ombre
        float pw = mix(0.07, 0.56, uPupil), ph = mix(0.64, 0.6, uPupil);
        float py = clamp(q.y / ph, -1.0, 1.0);
        float pe = abs(q.x) - pw * pow(max(cos(py * 1.5708), 0.0), 0.75);       // distance signee au bord de la pupille
        float aa = max(fwidth(q.x) * 1.2, 0.012);
        float pupil = (1.0 - smoothstep(-aa, aa, pe)) * (1.0 - smoothstep(ph - aa, ph + aa, abs(q.y)));
        // iris : vert dore pres de la pupille, ambre au bord, fibres radiales, anneau limbique sombre
        float fib = 0.5 + 0.5 * sin(ang * 41.0 + sin(ang * 13.0) * 2.3 + rr * 7.0), fib2 = 0.5 + 0.5 * sin(ang * 17.0 - rr * 11.0);
        vec3 col = mix(vec3(0.27, 0.3, 0.085), vec3(0.34, 0.19, 0.035), smoothstep(0.2, 0.95, rr + (fib - 0.5) * 0.18));
        col *= 0.72 + 0.32 * fib + 0.14 * fib2;
        col *= mix(0.5, 1.0, smoothstep(0.0, 0.16, pe));                         // collerette sombre autour de la pupille
        col *= 1.0 - 0.9 * smoothstep(0.8, 1.0, rr);
        col = mix(col, vec3(0.03, 0.016, 0.01), smoothstep(0.97, 1.03, rr));    // au-dela de l'iris : coin de l'oeil, sombre
        col = mix(col, vec3(0.003), pupil);
        col *= mix(1.0, 0.5, smoothstep(0.0, 1.1 * uAp.y, q0.y));        // ombre portee de la paupiere superieure
        // clignement : la paupiere superieure (teinte du pelage, mate) descend sur le globe, la paupiere inferieure monte un peu
        float bow = 0.45 * q0.x * q0.x / max(uAp.x, 0.1);
        float top = mix(1.5 * uAp.y, -0.75 * uAp.y, uBlink) - bow, bot = mix(-1.6 * uAp.y, -0.8 * uAp.y, uBlink) + bow;
        float la = max(fwidth(q0.y) * 1.2, 0.015);
        eyeLid = max(smoothstep(top - la, top + la, q0.y), 1.0 - smoothstep(bot - la, bot + la, q0.y));
        float edge = 1.0 - smoothstep(0.0, 0.07, min(abs(q0.y - top), abs(q0.y - bot)));
        col = mix(col * (1.0 - 0.5 * smoothstep(top - 0.14, top, q0.y)), vec3(0.42, 0.21, 0.08) * (0.86 + 0.14 * fib2) * (1.0 - 0.8 * edge), eyeLid);
        diffuseColor.rgb = col; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      // paupiere fermee : peinte sur le globe, on aplatit sa normale vers l'axe de l'oeil pour qu'elle ne brille pas comme une bille
      normal = normalize(mix(normal, normalize(cross(vIrisR, vIrisU)), eyeLid * 0.8));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, eyeLid);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - eyeLid;\n#endif');
  };
  m.customProgramCacheKey = () => 'cat-eye-4';
  return { material: m, uniforms: u };
}
