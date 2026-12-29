import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { assetDir } from '../assets.js';
import { rng } from './mesher.js';

const AIR = new THREE.Color(0.36, 0.52, 0.76);                  // lumiere diffusee par l'air entre l'oeil et les remparts

// Etalonnage commun aux deux modes de rendu (direct et post-traitement) : courbe AgX (les blancs
// s'enroulent au lieu de bruler) puis un peu de contraste et de saturation, sans dominante.
// Perspective aerienne : remplace le brouillard standard par une diffusion de Rayleigh (extinction par
// canal + lumiere bleue ajoutee), nulle pres du village. A appeler avant la premiere compilation.
let installed = false;
export function installAtmosphere(sunDir) {
  if (installed) return; installed = true;
  const C = THREE.ShaderChunk, f = (v) => v.toFixed(5);
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  vec3 c = AgXToneMapping( color );
  c = pow( c, vec3( 1. / 2.2 ) );
  c = clamp( ( c - 0.5 ) * 1.0 + 0.5, 0., 1. );
  c = mix( c, c * c * ( 3. - 2. * c ), GRADE_CONTRAST );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = mix( vec3( l ), c, GRADE_SAT );
  return pow( clamp( c, 0., 1. ), vec3( 2.2 ) );
}`.replace('GRADE_CONTRAST', f(GRADE.contrast)).replace('GRADE_SAT', f(GRADE.sat)));
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogV;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogV = mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogV; uniform float fogNear; uniform float fogFar;\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
  {
    float fd = length( vFogV );
    float od = max( fd - fogNear, 0. ) / fogFar;
    vec3 fT = exp( - od * vec3( 0.52, 1.0, 1.85 ) );
    float fmu = dot( vFogV / max( fd, 1e-3 ), mat3( viewMatrix ) * vec3( ${f(sunDir.x)}, ${f(sunDir.y)}, ${f(sunDir.z)} ) );
    vec3 fIn = fogColor * ( 0.9 + 0.12 * fmu * fmu ) * ( 1. + 2.2 * pow( max( fmu, 0. ), 3. ) * vec3( 1.25, 1.0, 0.72 ) );
    #ifdef TONE_MAPPING
      fIn = toneMapping( fIn );
    #endif
    fIn = linearToOutputTexel( vec4( fIn, 1. ) ).rgb;
    gl_FragColor.rgb = gl_FragColor.rgb * fT + fIn * ( 1. - fT );
  }
#endif`;
}
export const GRADE = { contrast: 0.5, sat: 1.18, exposure: 0.9 };


// Champ de nuages : texture de bruit periodique (se repete sans couture). R = bourgeons (bruit "billow"),
// V = grandes masses lisses (couverture), B = detail fin. Calculee une fois au chargement.
function cloudField() {
  const N = globalThis.__LOWQ ? 256 : 512, R = rng(4217), P = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) P[i] = R();
  const val = (x, y, per, o) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => P[(((i % per) + o * 37) & 255) + ((((j % per) + o * 91) & 255) << 8)];
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const fbm = (u, v, base, oct, billow, o0) => {
    let s = 0, a = 0.5, n = 0, f = base;
    for (let o = 0; o < oct; o++) { const w = val(u * f, v * f, f, o + o0); s += (billow ? Math.abs(2 * w - 1) : w) * a; n += a; a *= 0.5; f *= 2; }
    return s / n;
  };
  const data = new Uint8Array(N * N * 4), cl = (v) => Math.max(0, Math.min(255, v * 255));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, o = (j * N + i) * 4;
    // masse lisse + bourgeons : des paquets aux bords festonnes plutot qu'un bruit uniforme
    data[o] = cl(fbm(u, v, 4, 4, false, 0) * 0.62 + fbm(u, v, 8, 5, true, 5) * 0.55);
    data[o + 1] = cl(fbm(u, v, 4, 3, false, 11));
    data[o + 2] = cl(fbm(u, v, 16, 4, true, 17) * 1.4);
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// Le HDRI sert d'eclairage ambiant et donne la direction du soleil ; le fond visible est procedural
export async function buildSky(scene, renderer, name = 'alps_field') {
  const hdr = await new HDRLoader().loadAsync(`${assetDir()}sky/${name}.hdr`);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = hdr;
  // Fond : ciel procedural d'un matin humide dans le cirque (le HDRI ne sert plus qu'a l'eclairage ambiant :
  // son ciel d'altitude, bleu dur avec une trainee d'avion, n'avait rien de Salazie). Degrade de Rayleigh
  // voile, aureole du soleil, et un champ de cumulus projete sur un plan (perspective correcte : les
  // nuages se tassent vers l'horizon, la ou ils s'accrochent aux remparts) qui derive avec l'alize.
  const cloudTex = cloudField();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { tCloud: { value: cloudTex }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 },
      uZen: { value: new THREE.Color(0.25, 0.41, 0.72) }, uHor: { value: new THREE.Color(0.74, 0.83, 0.93) },
      uCover: { value: 0.43 }, uCloud: { value: new THREE.Color(1.45, 1.42, 1.36) }, uBase: { value: new THREE.Color(0.58, 0.64, 0.76) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D tCloud; uniform vec3 uSun; uniform float uTime; uniform vec3 uZen; uniform vec3 uHor; uniform float uCover; uniform vec3 uCloud; uniform vec3 uBase; varying vec3 vDir;
      #include <common>
      void main(){
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.);
        float mu = max(dot(d, uSun), 0.);
        // air humide : horizon laiteux bleute, zenith d'un bleu moyen (pas le bleu sombre de haute montagne)
        vec3 c = mix(uZen, uHor, pow(1. - y, 3.4));
        vec3 glow = vec3(1.0, 0.88, 0.7) * (0.22 * pow(mu, 6.) + 1.1 * pow(mu, 90.) + 7. * pow(mu, 1800.));
        c += glow;
        c += vec3(26., 24., 20.) * smoothstep(0.99991, 0.99997, mu);
        // cumulus : densite lue dans une texture de bruit periodique, sur le plan des bases de nuage
        vec2 p = d.xz / (y + 0.11);
        float r = length(p);
        vec2 q = p * 0.26 + uTime * vec2(-0.0011, 0.0004);
        float big = texture2D(tCloud, q * 0.23 + 0.37).g;
        float det = texture2D(tCloud, q * 2.3 + 0.11).b;
        float dn = texture2D(tCloud, q).r + (det - 0.5) * 0.11;
        // plus de nuages vers le bas du ciel (ils bourgeonnent sur les cretes), zenith degage par trouees
        float cov = mix(uCover + 0.14, uCover - 0.1, smoothstep(0.4, 4.5, r)) - (big - 0.5) * 0.55;
        float a = smoothstep(cov, cov + 0.25, dn);
        vec2 s2 = normalize(uSun.xz + 1e-4) * 0.02;
        float dS = texture2D(tCloud, q + s2).r;
        float lit = clamp(0.55 - (dS - dn) * 4., 0., 1.);               // face tournee vers le soleil
        float th = smoothstep(cov + 0.04, cov + 0.34, dn);                 // epaisseur : base grise vue d'en dessous
        vec3 cc = mix(uCloud, uBase, th * 0.85) * (0.66 + 0.5 * lit);
        cc += glow * 0.6 * (1. - th);                                     // lisere lumineux pres du soleil
        cc = mix(cc, uHor * 1.05, smoothstep(2.5, 8.5, r) * 0.75);        // les nuages lointains fondent dans l'air
        a *= smoothstep(-0.01, 0.05, d.y);
        c = mix(c, cc, a);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -1000; dome.name = 'sky';
  scene.add(dome); scene.background = new THREE.Color(0x9db3c9);
  scene.backgroundIntensity = 1.0;
  // pixel le plus lumineux = soleil
  const { data, width, height } = hdr.image;
  const ch = data.length / (width * height);
  let best = -1, bi = 0;
  const decode = hdr.type === THREE.HalfFloatType ? THREE.DataUtils.fromHalfFloat : (v) => v;
  // Search only the part of the HDR that is actually displayed as sky.
  const skyRows = Math.floor(height * (0.5 - 0.33 / Math.PI));
  for (let i = 0; i < width * skyRows; i++) {
    const l = 0.2126 * decode(data[i * ch]) + 0.7152 * decode(data[i * ch + 1]) + 0.0722 * decode(data[i * ch + 2]);
    if (l > best) { best = l; bi = i; }
  }
  const u = (bi % width + 0.5) / width, v = (Math.floor(bi / width) + 0.5) / height;
  const phi = (u - 0.5) * Math.PI * 2, el0 = (0.5 - v) * Math.PI, theta = Math.PI / 2 - Math.max((el0 - 0.33) * 1.5708 / (1.5708 - 0.33), 0.3);
  const dir = new THREE.Vector3(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)).normalize();
  if (dir.y < 0.25) { dir.y = 0.25; dir.normalize(); }
  // Equilibre soleil / ciel d'un matin clair a 930 m sous les tropiques. Mesure a l'ecran : avec un soleil
  // a 3 et un ambiant fort (hemisphere 0.95 + HDRI 0.6), un sol a l'ombre recevait pres des deux tiers de
  // l'eclairement d'un sol au soleil : les ombres portees ne se lisaient plus et tout paraissait plat.
  // Reel : soleil a 30 degres, le ciel donne environ un quart de l'eclairement total au sol. D'ou un soleil
  // fort et chaud, un ciel plus faible et franchement bleu (ombres bleutees), un rebond chaud du sol.
  // Plancher : en dessous de ce niveau d'ambiant, le sous-bois des thermes et les versants a l'ombre
  // virent au noir (verifie a l'ecran).
  // Couleur "sol" de l'hemisphere = rebond du soleil sur les sols clairs (albedo ~0,2 x eclairement solaire) :
  // plus fort que le ciel lui-meme sur les murs et feuillages a l'ombre, sans eclaircir les ombres au sol.
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.5, 0.68, 1.0), new THREE.Color(1.1, 0.95, 0.7), 0.55);
  scene.add(hemi);
  scene.environmentIntensity = 0.3;
  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.9, 0.76), 8);
  dome.material.uniforms.uSun.value.copy(dir);
  installAtmosphere(dir);
  sun.castShadow = true;
  sun.shadow.mapSize.set(globalThis.__LOWQ ? 1024 : 4096, globalThis.__LOWQ ? 1024 : 4096);
  const R = globalThis.__LOWQ ? 60 : 85;       // demi-largeur couverte par les ombres (m)
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 420 });
  sun.shadow.bias = -0.00008; sun.shadow.normalBias = 0.02;
  sun.shadow.radius = globalThis.__LOWQ ? 1.5 : 2.5;                 // penombre : le soleil n'est pas un point
  scene.add(sun, sun.target);
  // Perspective aerienne (voir installAtmosphere) : rien avant fog.near, puis un bleuissement progressif.
  // fog.far = longueur d'extinction (m) du vert ; les remparts sont a 2-8 km. Ce n'est PAS un voile blanc.
  scene.fog = new THREE.Fog(AIR.clone(), 200, 20000);
  const N = sun.shadow.mapSize.x;
  // La carte d'ombres redessine tout le decor proche (plusieurs millions de triangles) : c'est la moitie du
  // cout d'une image. Elle n'est recalculee qu'une image sur deux quand la zone d'ombre se deplace, et une
  // sur quatre quand elle est immobile (seuls le feuillage au vent et le chat y bougent alors) ; la
  // matrice d'ombre reste celle de la derniere carte calculee.
  sun.shadow.autoUpdate = false; let tick = 0, lx = 1e9, lz = 1e9, still = 0;
  function follow(p) {
    const moved = Math.abs(p.x - lx) + Math.abs(p.z - lz) > 0.02; lx = p.x; lz = p.z;
    still = moved ? 0 : still + 1;
    if ((tick++ & (still > 20 ? 3 : 1)) === 0) sun.shadow.needsUpdate = true;
    // p = centre de la zone a ombrer (main.js le place devant la camera, au sol).
    // On cale la camera d'ombre sur une grille pour eviter le scintillement.
    const s = (2 * R) / N * 8;
    const x = Math.round(p.x / s) * s, z = Math.round(p.z / s) * s;
    sun.target.position.set(x, p.y, z);
    sun.position.set(x, p.y, z).addScaledVector(dir, 200);
    sun.target.updateMatrixWorld();
  }
  const update = (dt, t) => { dome.material.uniforms.uTime.value = t; };
  // Telephone : l'image de ciel ne sert qu'a l'eclairage ambiant ; une version 512 x 256 suffit (4 Mo au lieu de 64)
  if (globalThis.__LOWQ && hdr.image.width > 512) {
    const src = hdr.image.data, W0 = hdr.image.width, H0 = hdr.image.height, nc = src.length / (W0 * H0), f = Math.floor(W0 / 512), W1 = Math.floor(W0 / f), H1 = Math.floor(H0 / f);
    const demi = hdr.type === THREE.HalfFloatType, lire = demi ? THREE.DataUtils.fromHalfFloat : (v) => v, out = new src.constructor(W1 * H1 * nc);
    for (let y = 0; y < H1; y++) for (let x = 0; x < W1; x++) for (let c = 0; c < nc; c++) {
      let somme = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) somme += lire(src[((y * f + j) * W0 + x * f + i) * nc + c]);
      const v = c === 3 ? 1 : Math.min(somme / (f * f), 60000);
      out[(y * W1 + x) * nc + c] = demi ? THREE.DataUtils.toHalfFloat(v) : v;
    }
    hdr.image = { data: out, width: W1, height: H1 }; hdr.needsUpdate = true;
  }
  return { sun, hemi, dir, follow, update, hdr, dome, shadowRange: R };
}
