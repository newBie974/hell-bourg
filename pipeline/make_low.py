#!/usr/bin/env python3
"""Fabrique la version legere des assets, servie aux telephones (web/public/assets-low, world/*_low).

Un telephone ferme l'onglet s'il doit decoder des centaines d'images 1024 x 1024 au chargement.
On livre donc des fichiers deja reduits : textures des modeles 3D a 256 px, textures de matieres
a 512 (couleur) et 256 (relief, rugosite), orthophotos et ciel reduits. La geometrie ne change pas.

    python3 pipeline/make_low.py
"""
import io, json, os, struct, sys, glob, shutil
from PIL import Image

PUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'public')
SRC, DST = os.path.join(PUB, 'assets'), os.path.join(PUB, 'assets-low')


def reduit(im, cote):
    k = cote / max(im.size)
    return im if k >= 1 else im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def glb_leger(src, dst, cote=256):
    b = open(src, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    bin0 = 20 + jl + 8
    binaire = b[bin0:bin0 + struct.unpack('<I', b[20 + jl:24 + jl])[0]]
    images = {im['bufferView']: im for im in j.get('images', []) if 'bufferView' in im}
    sortie, vues = bytearray(), j.get('bufferViews', [])
    for k, bv in enumerate(vues):
        d = binaire[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
        if k in images:
            im = Image.open(io.BytesIO(d))
            alpha = im.mode in ('RGBA', 'LA', 'P')
            petit = reduit(im.convert('RGBA' if alpha else 'RGB'), cote)
            t = io.BytesIO()
            if alpha: petit.save(t, 'PNG', optimize=True); images[k]['mimeType'] = 'image/png'
            else: petit.save(t, 'JPEG', quality=82); images[k]['mimeType'] = 'image/jpeg'
            d = t.getvalue()
        while len(sortie) % 4: sortie.append(0)
        bv['byteOffset'] = len(sortie); bv['byteLength'] = len(d)
        sortie += d
    while len(sortie) % 4: sortie.append(0)
    j['buffers'][0]['byteLength'] = len(sortie)
    # les images ne sont plus en WebP : on retire l'extension correspondante
    for t in j.get('textures', []):
        ext = t.get('extensions', {}).pop('EXT_texture_webp', None)
        if ext is not None: t['source'] = ext['source']
        if 'extensions' in t and not t['extensions']: del t['extensions']
    for cle in ('extensionsUsed', 'extensionsRequired'):
        if cle in j:
            j[cle] = [e for e in j[cle] if e != 'EXT_texture_webp']
            if not j[cle]: del j[cle]
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(sortie)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(sortie), 0x004E4942)); f.write(sortie)


def hdr_leger(src, dst, large=512):
    """Lit un .hdr Radiance (RGBE, RLE) et l'ecrit reduit, sans compression."""
    import numpy as np
    b = open(src, 'rb').read()
    fin = b.index(b'\n\n') + 2
    ligne = b[fin:b.index(b'\n', fin)].split()
    H, W = int(ligne[1]), int(ligne[3]); p = b.index(b'\n', fin) + 1
    px = np.zeros((H, W, 4), np.uint8)
    for y in range(H):
        assert b[p] == 2 and b[p + 1] == 2, 'format RLE attendu'
        p += 4
        for c in range(4):
            x = 0
            while x < W:
                n = b[p]; p += 1
                if n > 128: n -= 128; px[y, x:x + n, c] = b[p]; p += 1
                else: px[y, x:x + n, c] = np.frombuffer(b, np.uint8, n, p); p += n
                x += n
    f = W // large
    e = px[..., 3].astype(np.float32)
    lin = px[..., :3].astype(np.float32) * np.where(e > 0, np.exp2(e - 136), 0)[..., None]
    H1, W1 = H // f, W // f
    lin = lin[:H1 * f, :W1 * f].reshape(H1, f, W1, f, 3).mean(axis=(1, 3))
    m = np.maximum(lin.max(axis=2), 1e-32)
    ex = np.ceil(np.log2(m) + 1e-9).astype(np.int32); ex = np.where(m >= np.exp2(ex), ex + 1, ex)
    rgb = np.clip(lin / np.exp2(ex - 8)[..., None], 0, 255).astype(np.uint8)
    out = np.dstack([rgb, np.clip(ex + 128, 0, 255).astype(np.uint8)])
    out[m <= 1e-32] = 0
    with open(dst, 'wb') as fo:
        fo.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n' + f'-Y {H1} +X {W1}\n'.encode()); fo.write(out.tobytes())


def main():
    if os.path.isdir(DST): shutil.rmtree(DST)
    n = 0
    for dossier in ('models', 'cat'):
        os.makedirs(os.path.join(DST, dossier), exist_ok=True)
        for f in glob.glob(os.path.join(SRC, dossier, '*.glb')):
            glb_leger(f, os.path.join(DST, dossier, os.path.basename(f)), 512 if dossier == 'cat' else 256); n += 1
    for f in glob.glob(os.path.join(SRC, 'textures', '*', '*.jpg')):
        d = os.path.join(DST, 'textures', os.path.basename(os.path.dirname(f))); os.makedirs(d, exist_ok=True)
        atlas = 'atlas' in f or 'impostor' in f
        cote = 1024 if atlas else 512 if os.path.basename(f) == 'color.jpg' else 256
        reduit(Image.open(f).convert('RGB'), cote).save(os.path.join(d, os.path.basename(f)), 'JPEG', quality=84); n += 1
    os.makedirs(os.path.join(DST, 'sky'), exist_ok=True)
    for f in glob.glob(os.path.join(SRC, 'sky', '*.hdr')):
        hdr_leger(f, os.path.join(DST, 'sky', os.path.basename(f))); n += 1
    W = os.path.join(PUB, 'world')
    for nom, cote in (('mid', 1024), ('far', 1024)):
        reduit(Image.open(os.path.join(W, nom + '.jpg')).convert('RGB'), cote).save(os.path.join(W, nom + '_low.jpg'), 'JPEG', quality=86); n += 1
    os.makedirs(os.path.join(W, 'ortho_low'), exist_ok=True)
    for f in glob.glob(os.path.join(W, 'ortho', '*.jpg')):
        reduit(Image.open(f).convert('RGB'), 512).save(os.path.join(W, 'ortho_low', os.path.basename(f)), 'JPEG', quality=84); n += 1
    taille = lambda d: sum(os.path.getsize(os.path.join(r, x)) for r, _, fs in os.walk(d) for x in fs) / 1e6
    print(f'{n} fichiers ; assets {taille(SRC):.0f} Mo -> assets-low {taille(DST):.0f} Mo')


if __name__ == '__main__':
    main()
