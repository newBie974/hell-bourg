// Mode allege (telephone) : toutes les images sont reduites AVANT d'etre envoyees a la carte graphique.
// Sans cela le jeu decode environ 1 Go de textures et le navigateur d'un telephone ferme l'onglet
// (« impossible d'ouvrir cette page »). Les grandes images sont remplacees par une copie plus petite.
import * as THREE from 'three';

const plafond = (url) => (/^blob:|^data:/.test(url) ? 512 : /world\/mid(_low)?\.jpg/.test(url) ? 1024 : /world\/far(_low)?\.jpg/.test(url) ? 1024 : /world\/ortho(_low)?\//.test(url) ? 512 : /atlas|impostor/.test(url) ? 1024 : /color\.jpg/.test(url) ? 512 : 256);

export function installLowMem() {
  const reduire = (img, max) => {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = max / Math.max(w, h);
    if (!(k < 1)) return img;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    if (img.src && img.removeAttribute) img.removeAttribute('src');      // libere tout de suite l'image d'origine
    return c;
  };
  const IL = THREE.ImageLoader.prototype.load;
  THREE.ImageLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    return IL.call(this, url, (img) => { let out = img; try { out = reduire(img, plafond(String(url))); } catch { /* image gardee telle quelle */ } onLoad && onLoad(out); }, onProgress, onError);
  };
  // modeles glb : leurs textures passent par ImageBitmapLoader (ou par ImageLoader sur les vieux Safari)
  const BL = THREE.ImageBitmapLoader.prototype.load;
  THREE.ImageBitmapLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    return BL.call(this, url, (bmp) => {
      const k = 512 / Math.max(bmp.width, bmp.height);
      if (!(k < 1) || typeof createImageBitmap !== 'function') { onLoad && onLoad(bmp); return; }
      createImageBitmap(bmp, { resizeWidth: Math.max(1, Math.round(bmp.width * k)), resizeHeight: Math.max(1, Math.round(bmp.height * k)), resizeQuality: 'medium' })
        .then((petit) => { bmp.close?.(); onLoad && onLoad(petit); }, () => onLoad && onLoad(bmp));
    }, onProgress, onError);
  };
}

// Estimation de la memoire des textures presentes dans une scene (octets, mipmaps compris) : sert aux mesures.
export function memoireTextures(scene) {
  const vues = new Set(); let total = 0;
  scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t && t.isTexture && !vues.has(t.uuid)) { vues.add(t.uuid); const i = t.image; if (i) total += (i.width || 0) * (i.height || 0) * (i.depth || 1) * 4 * 1.33; } } });
  return { textures: vues.size, mo: Math.round(total / 1e6) };
}

// Une fois la geometrie envoyee a la carte graphique, la copie gardee en memoire ne sert plus pour un decor fixe.
// On la libere (mode allege seulement) : c'est plusieurs centaines de Mo sur les maisons, le terrain et les rues.
export function libererTableaux(scene, seuil = 200e3) {
  function jeter() { this.array = null; }
  let n = 0, octets = 0;
  scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    let p = o, chat = false; while (p) { if (/Orange_Tabby|^cat|chat|souvenir|^trees$|flora|grass|herbe/i.test(p.name || '')) { chat = true; break; } p = p.parent; } if (chat) return;
    const G = o.geometry; if (!G || G.userData.allege) return;
    let b = 0; for (const k in G.attributes) b += G.attributes[k].array?.byteLength || 0; if (G.index) b += G.index.array?.byteLength || 0;
    if (b < seuil || Object.keys(G.morphAttributes || {}).length) return;
    if (!G.boundingSphere) G.computeBoundingSphere(); if (!G.boundingBox) G.computeBoundingBox();
    for (const a of [...Object.values(G.attributes), G.index]) { if (!a || a.isInterleavedBufferAttribute || a.usage !== 35044 || !a.array) continue; a.onUploadCallback = jeter; }
    G.userData.allege = true; n++; octets += b;
  });
  return { geometries: n, mo: Math.round(octets / 1e6) };
}

// Envoie d'un coup toute la geometrie fixe a la carte graphique (un seul rendu, sans tri de visibilite) :
// les copies gardees en memoire sont alors rendues immediatement au lieu d'attendre que le joueur passe devant.
export function envoyerTout(renderer, scene, camera) {
  const vus = [];
  const caches = [], lods = [];
  scene.traverse((o) => { if (o.isLOD && o.autoUpdate) { o.autoUpdate = false; lods.push(o); } });      // sinon le niveau de detail remasque les dalles pendant le rendu
  scene.traverse((o) => { if (!o.isMesh || !o.geometry?.userData.allege) return; if (o.frustumCulled) { o.frustumCulled = false; vus.push(o); } if (!o.visible) { o.visible = true; caches.push(o); } });
  const ombres = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  try { renderer.render(scene, camera); } finally { for (const o of vus) o.frustumCulled = true; for (const o of caches) o.visible = false; for (const o of lods) o.autoUpdate = true; renderer.shadowMap.autoUpdate = ombres; renderer.shadowMap.needsUpdate = true; }
  return vus.length;
}
