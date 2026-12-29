import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const ASSETS = import.meta.env.BASE_URL + 'assets/';
// Telephone : memes fichiers, deja reduits (pipeline/make_low.py), pour ne pas decoder des centaines de grandes images
export const assetDir = () => (globalThis.__LOWQ ? import.meta.env.BASE_URL + 'assets-low/' : ASSETS);
export const texPath = (name, kind) => `${assetDir()}textures/${name}/${kind}.jpg`;

export async function loadImage(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Image manquante : ' + url);
  return createImageBitmap(await r.blob());
}

const tl = new THREE.TextureLoader();
const cache = new Map();
// Jeu de textures PBR repetables (color / normal / arm ou rough)
export function pbr(name, { repeat = 1, aniso = 8, arm = true } = {}) {
  const key = [name, repeat, aniso, arm].join('|');
  if (cache.has(key)) return cache.get(key);
  const mk = (kind, srgb) => {
    const t = tl.load(texPath(name, kind));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = aniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  const set = { map: mk('color', true), normalMap: mk('normal', false) };
  if (arm) { const a = mk('arm', false); set.roughnessMap = a; set.aoMap = a; set.aoMapIntensity = 0.65; }
  cache.set(key, set);
  return set;
}

const gl = new GLTFLoader();
export const loadGLB = (path) => gl.loadAsync(assetDir() + path);

// Moyenne (lineaire) d'une texture de couleur : sert a neutraliser une texture qu'on veut teinter
const avgCache = new Map();
export function avgColor(name) {
  if (!avgCache.has(name)) avgCache.set(name, loadImage(texPath(name, 'color')).then((img) => {
    const c = new OffscreenCanvas(32, 32), g = c.getContext('2d'); g.drawImage(img, 0, 0, 32, 32);
    img.close();
    const linear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const d = g.getImageData(0, 0, 32, 32).data; let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += linear(d[i]); gg += linear(d[i + 1]); b += linear(d[i + 2]); }
    const n = d.length / 4; return new THREE.Color(r / n, gg / n, b / n);
  }));
  return avgCache.get(name);
}
// Regle material.color pour que texture x couleur de sommet = couleur voulue (texture ramenee a ~blanc)
export async function neutralize(mat, name, level = 0.9) {
  const a = await avgColor(name);
  mat.color.setRGB(level / Math.max(a.r, 0.02), level / Math.max(a.g, 0.02), level / Math.max(a.b, 0.02));
}

// Low-frequency patina breaks repetition without changing the physical size of the PBR maps.
// Applied after vertex colour: neutralising a dark source must not produce >1 diffuse reflectance.
export function weatherMaterial(mat, { strength = 0.12, roughnessFloor = 0.65, roof = false } = {}) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurfaceWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurfaceWorld = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSurfaceWorld;
      float patinaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float patinaNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(patinaHash(i), patinaHash(i + vec2(1.,0.)), f.x),
          mix(patinaHash(i + vec2(0.,1.)), patinaHash(i + 1.), f.x), f.y);
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float patina = patinaNoise(vSurfaceWorld.xz * 0.27 + vSurfaceWorld.y * 0.13);
        ${roof ? `patina = mix(patina, patinaNoise(vec2(vMapUv.x * 9., vMapUv.y * 0.65)), 0.65);` : ''}
        diffuseColor.rgb *= 1. - ${strength.toFixed(3)} * patina;
        diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.82));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + patina * 0.06, ${roughnessFloor.toFixed(3)}, 1.);`);
  };
  mat.customProgramCacheKey = () => `patina-v1:${strength}:${roughnessFloor}:${roof}`;
  return mat;
}

// Metre-scaled procedural grain for painted metal/wood, clay and lettering.
// Independent of atlas UVs; derivative filtering suppresses distant sparkle.
// Composes with weatherMaterial and respects instanced transforms.
export function surfaceDetail(mat, { strength = 0.09, bump = 0.00018, roughness = 0.08 } = {}) {
  const previous = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, renderer) => {
    previous.call(mat, s, renderer);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDetailWorld;')
      .replace('#include <project_vertex>', `vec4 detailPosition = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          detailPosition = instanceMatrix * detailPosition;
        #endif
        vDetailWorld = (modelMatrix * detailPosition).xyz;
        #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vDetailWorld;
      float grainHash(vec3 p) { return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float grainNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(grainHash(i),grainHash(i+vec3(1,0,0)),f.x),mix(grainHash(i+vec3(0,1,0)),grainHash(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(grainHash(i+vec3(0,0,1)),grainHash(i+vec3(1,0,1)),f.x),mix(grainHash(i+vec3(0,1,1)),grainHash(i+vec3(1,1,1)),f.x),f.y),f.z);
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grainFootprint = max(length(dFdx(vDetailWorld)), length(dFdy(vDetailWorld)));
        float grainFine = mix(0.5, grainNoise(vDetailWorld * 384.), 1. - smoothstep(0.001, 0.006, grainFootprint));
        float grain = mix(grainNoise(vDetailWorld * 55.), grainFine, 0.35);
        float grainMacro = grainNoise(vDetailWorld * 1.7);
        diffuseColor.rgb *= 1. - ${strength.toFixed(4)} * (grain * 0.65 + grainMacro * 0.35);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (grain - 0.5) * ${roughness.toFixed(4)}, 0.04, 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 grainDx = dFdx(-vViewPosition), grainDy = dFdy(-vViewPosition);
        vec3 grainR1 = cross(grainDy, normal), grainR2 = cross(normal, grainDx);
        float grainDet = dot(grainDx, grainR1);
        vec3 grainGradient = sign(grainDet) * (dFdx(grain) * grainR1 + dFdy(grain) * grainR2);
        normal = normalize(max(abs(grainDet), 1e-10) * normal - ${bump.toFixed(6)} * grainGradient);`);
  };
  mat.customProgramCacheKey = () => `detail-v1:${key}:${strength}:${bump}:${roughness}`;
  return mat;
}
