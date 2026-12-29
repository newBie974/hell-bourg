#!/usr/bin/env python3
"""Construit le monde de Hell-Bourg a partir de donnees ouvertes.

Sources :
  - OpenStreetMap (ODbL) via Overpass : batiments, voies, murs, cours d'eau, POI
  - IGN LiDAR HD (Licence Ouverte Etalab 2.0) : MNT (sol), MNH (hauteur du sursol)
  - IGN BD ORTHO (Licence Ouverte Etalab 2.0) : orthophotos
  - IGN RGE ALTI : relief lointain du cirque

Repere local : x = est, z = sud, y = altitude (m) ; origine au centre du village.
Sorties dans web/public/world/.
"""
import json, math, os, struct, subprocess, sys, hashlib, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(ROOT, "cache")
OUT = os.path.join(ROOT, "..", "web", "public", "world")
os.makedirs(CACHE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(OUT, "ortho"), exist_ok=True)

LAT0, LON0 = -21.0652, 55.5195
W, H = 1400, 1200            # zone jouable (m) : x in [-700,700], z in [-600,600]
TILE = 200                   # taille d'une dalle de terrain (m)
ORTHO_PX = 800               # pixels par dalle (0.25 m/px)
UA = "hellbourg-world-builder/1.0"
WMS = "https://data.geopf.fr/wms-r"


# ---------- projection UTM 40S (EPSG:2975 ~ EPSG:32740) ----------
def utm40s(lat, lon):
    a, f = 6378137.0, 1 / 298.257222101
    k0, lon_0 = 0.9996, math.radians(57.0)
    e2 = f * (2 - f)
    n = f / (2 - f)
    A = a / (1 + n) * (1 + n**2 / 4 + n**4 / 64)
    al = [n / 2 - 2 * n**2 / 3 + 5 * n**3 / 16,
          13 * n**2 / 48 - 3 * n**3 / 5,
          61 * n**3 / 240]
    phi, lam = math.radians(lat), math.radians(lon) - lon_0
    s = math.sin(phi)
    e = math.sqrt(e2)
    t = math.sinh(math.atanh(s) - e * math.atanh(e * s))
    xi = math.atan2(t, math.cos(lam))
    eta = math.atanh(math.sin(lam) / math.sqrt(1 + t * t))
    E = 500000 + k0 * A * (eta + sum(al[j] * math.cos(2 * (j + 1) * xi) * math.sinh(2 * (j + 1) * eta) for j in range(3)))
    N = 10000000 + k0 * A * (xi + sum(al[j] * math.sin(2 * (j + 1) * xi) * math.cosh(2 * (j + 1) * eta) for j in range(3)))
    return E, N


E0, N0 = utm40s(LAT0, LON0)


def to_local(lat, lon):
    E, N = utm40s(lat, lon)
    return E - E0, N0 - N


# ---------- telechargements avec cache ----------
def fetch(url, name, post=None, tries=4):
    path = os.path.join(CACHE, name)
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    for i in range(tries):
        cmd = ["curl", "-s", "-f", "-m", "180", "-A", UA, "-o", path + ".tmp"]
        if post is not None:
            cmd += ["--data-urlencode", post]
        cmd.append(url)
        r = subprocess.run(cmd)
        if r.returncode == 0 and os.path.getsize(path + ".tmp") > 0:
            os.replace(path + ".tmp", path)
            return path
        time.sleep(3 + 5 * i)
    raise RuntimeError("echec telechargement " + name)


def wms(layer, x0, z0, x1, z1, w, h, fmt, name):
    """bbox en coordonnees locales ; renvoie le chemin du fichier."""
    bbox = f"{E0 + x0:.2f},{N0 - z1:.2f},{E0 + x1:.2f},{N0 - z0:.2f}"
    url = (f"{WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={layer}&STYLES=&CRS=EPSG:2975"
           f"&BBOX={bbox}&WIDTH={w}&HEIGHT={h}&FORMAT={fmt}")
    return fetch(url, name)


def wms_float(layer, x0, z0, x1, z1, w, h, name, block=2000):
    """Raster float32 (rangee 0 = nord), telecharge par blocs."""
    out = np.zeros((h, w), np.float32)
    for by in range(0, h, block):
        for bx in range(0, w, block):
            bw, bh = min(block, w - bx), min(block, h - by)
            sx, sz = (x1 - x0) / w, (z1 - z0) / h
            p = wms(layer, x0 + bx * sx, z0 + by * sz, x0 + (bx + bw) * sx, z0 + (by + bh) * sz,
                    bw, bh, "image/x-bil;bits=32", f"{name}_{bx}_{by}.bil")
            a = np.fromfile(p, "<f4")
            if a.size != bw * bh:
                raise RuntimeError(f"bil inattendu {name}: {a.size} vs {bw*bh}: {open(p,'rb').read(200)!r}")
            out[by:by + bh, bx:bx + bw] = a.reshape(bh, bw)
    return out


MNT_L = "IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.RGR92UTM40S"
MNH_L = "IGNF_LIDAR-HD_MNH_ELEVATION.ELEVATIONGRIDCOVERAGE.RGR92UTM40S"
RGE_L = "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES"
ORTHO_L = "ORTHOIMAGERY.ORTHOPHOTOS"

X0, Z0, X1, Z1 = -W / 2, -H / 2, W / 2, H / 2
meta = {"lat0": LAT0, "lon0": LON0, "E0": E0, "N0": N0, "width": W, "height": H, "tile": TILE,
        "orthoPx": ORTHO_PX}

# ---------- 1. relief de la zone jouable ----------
print("MNT 1 m…")
mnt = wms_float(MNT_L, X0, Z0, X1, Z1, W, H, "mnt1")
bad = ~np.isfinite(mnt) | (mnt < -50) | (mnt > 4000)
if bad.any():
    print("  trous MNT:", int(bad.sum()))
    idx = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True)
    mnt = mnt[tuple(idx)]
print("MNH 0.5 m…")
mnh = wms_float(MNH_L, X0, Z0, X1, Z1, W * 2, H * 2, "mnh05")
mnh[~np.isfinite(mnh) | (mnh < 0) | (mnh > 80)] = 0

# ---------- 2. orthophotos ----------
print("Orthophotos…")
nx, nz = W // TILE, H // TILE
ortho_small = Image.new("RGB", (W * 2, H * 2))
for tz in range(nz):
    for tx in range(nx):
        x0, z0 = X0 + tx * TILE, Z0 + tz * TILE
        p = wms(ORTHO_L, x0, z0, x0 + TILE, z0 + TILE, ORTHO_PX, ORTHO_PX, "image/jpeg", f"ortho_{tx}_{tz}.jpg")
        im = Image.open(p).convert("RGB")
        im.save(os.path.join(OUT, "ortho", f"{tx}_{tz}.jpg"), quality=82)
        ortho_small.paste(im.resize((TILE * 2, TILE * 2), Image.LANCZOS), (tx * TILE * 2, tz * TILE * 2))
ortho = np.asarray(ortho_small).astype(np.float32) / 255.0      # 0.5 m/px
ortho_small.resize((W // 2, H // 2), Image.LANCZOS).save(os.path.join(OUT, "ortho_overview.jpg"), quality=80)

# ---------- 3. OSM ----------
print("OSM…")
pad = 0.0012
lat_s, lat_n = LAT0 - (H / 2) / 110700 - pad, LAT0 + (H / 2) / 110700 + pad
lon_w = LON0 - (W / 2) / (111320 * math.cos(math.radians(LAT0))) - pad
lon_e = LON0 + (W / 2) / (111320 * math.cos(math.radians(LAT0))) + pad
q = f"[out:json][timeout:120];(way({lat_s},{lon_w},{lat_n},{lon_e});node({lat_s},{lon_w},{lat_n},{lon_e})[~\".\"~\".\"];);out geom;"
osm = None
for host in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
    try:
        osm = json.load(open(fetch(host, "osm_geom.json", post="data=" + q)))
        break
    except Exception as ex:
        print("  overpass:", ex)
if osm is None:
    sys.exit("OSM indisponible")
els = osm["elements"]


def px(pts, res):
    return [((x - X0) / res, (z - Z0) / res) for x, z in pts]


def inside(x, z, m=0):
    return X0 - m <= x <= X1 + m and Z0 - m <= z <= Z1 + m


def poly_area(p):
    return 0.5 * sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))


def sample_h(x, z):
    i = min(max((x - X0) - 0.5, 0), W - 1.001)
    j = min(max((z - Z0) - 0.5, 0), H - 1.001)
    i0, j0 = int(i), int(j)
    fx, fz = i - i0, j - j0
    a = mnt[j0, i0] * (1 - fx) + mnt[j0, i0 + 1] * fx
    b = mnt[j0 + 1, i0] * (1 - fx) + mnt[j0 + 1, i0 + 1] * fx
    return float(a * (1 - fz) + b * fz)


# ---------- 3 bis. batiments de la BD TOPO (IGN) absents d'OpenStreetMap ----------
# OSM ne couvre qu'une partie du bati de Hell-Bourg : on complete avec la base officielle, sans doublon.
print("BD TOPO…")
try:
    bb = f"{lat_s},{lon_w},{lat_n},{lon_e},urn:ogc:def:crs:EPSG::4326"
    topo = json.load(open(fetch("https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:batiment"
                                "&SRSNAME=EPSG:4326&OUTPUTFORMAT=application/json&COUNT=5000&BBOX=" + bb, "bdtopo_batiment.json")))["features"]
    om = Image.new("L", (W * 2, H * 2), 0)
    od = ImageDraw.Draw(om)
    for e in els:
        if e["type"] == "way" and "building" in e.get("tags", {}) and "geometry" in e and len(e["geometry"]) >= 4:
            od.polygon(px([to_local(g["lat"], g["lon"]) for g in e["geometry"]], 0.5), fill=1)
    n_add = 0
    for k, ft in enumerate(sorted(topo, key=lambda f: f["properties"].get("cleabs") or "")):
        pr, gm = ft["properties"], ft["geometry"]
        if (pr.get("etat_de_l_objet") or "En service") != "En service":
            continue
        rings = gm["coordinates"] if gm["type"] == "Polygon" else gm["coordinates"][0]
        ll = [(c[1], c[0]) for c in rings[0]]
        pts = [to_local(la, lo) for la, lo in ll]
        if len(pts) < 4 or abs(poly_area(pts[:-1])) < 12:
            continue
        pp = px(pts, 0.5)
        xs, zs = [q[0] for q in pp], [q[1] for q in pp]
        bx0, bz0 = max(int(min(xs)) - 1, 0), max(int(min(zs)) - 1, 0)
        bx1, bz1 = min(int(max(xs)) + 2, W * 2), min(int(max(zs)) + 2, H * 2)
        if bx1 - bx0 < 2 or bz1 - bz0 < 2:
            continue
        mk = Image.new("L", (bx1 - bx0, bz1 - bz0), 0)
        ImageDraw.Draw(mk).polygon([(x - bx0, z - bz0) for x, z in pp], fill=1)
        mk = np.asarray(mk).astype(bool)
        if mk.sum() < 8 or (np.asarray(om)[bz0:bz1, bx0:bx1][mk] > 0).mean() > 0.12:
            continue                                  # deja dans OSM (ou le chevauche)
        od.polygon(pp, fill=1)                         # deux objets BD TOPO superposes : le premier gagne
        tags = {"building": "hut" if pr.get("construction_legere") else "house" if pr.get("usage_1") == "Résidentiel" else "yes"}
        if pr.get("nombre_d_etages"):
            tags["building:levels"] = str(pr["nombre_d_etages"])
        els.append({"type": "way", "id": 9_000_000_000 + k, "tags": tags, "geometry": [{"lat": la, "lon": lo} for la, lo in ll]})
        n_add += 1
    print("  ", n_add, "batiments ajoutes depuis la BD TOPO")
except Exception as ex:
    print("  BD TOPO indisponible :", ex)

# ---------- 4. batiments ----------
print("Batiments…")
R = 0.5
bmask_all = Image.new("L", (W * 2, H * 2), 0)
bdraw = ImageDraw.Draw(bmask_all)
buildings = []
lum = ortho.mean(axis=2)
for e in els:
    t = e.get("tags", {})
    if e["type"] != "way" or "building" not in t or "geometry" not in e:
        continue
    pts = [to_local(g["lat"], g["lon"]) for g in e["geometry"]]
    if len(pts) < 4:
        continue
    if pts[0] == pts[-1]:
        pts = pts[:-1]
    cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    if not inside(cx, cz, -6):
        continue
    if poly_area(pts) < 0:
        pts = pts[::-1]
    area = abs(poly_area(pts))
    if area < 4:
        continue
    pp = px(pts, R)
    bdraw.polygon(pp, fill=255)
    xs, zs = [p[0] for p in pp], [p[1] for p in pp]
    bx0, bz0 = max(int(min(xs)) - 2, 0), max(int(min(zs)) - 2, 0)
    bx1, bz1 = min(int(max(xs)) + 3, W * 2), min(int(max(zs)) + 3, H * 2)
    if bx1 - bx0 < 2 or bz1 - bz0 < 2:
        continue
    m = Image.new("L", (bx1 - bx0, bz1 - bz0), 0)
    ImageDraw.Draw(m).polygon([(x - bx0, z - bz0) for x, z in pp], fill=1)
    m = np.asarray(m).astype(bool)
    me = ndi.binary_erosion(m, iterations=1) if m.sum() > 40 else m
    if me.sum() < 6:
        me = m
    hh = mnh[bz0:bz1, bx0:bx1]
    vals = hh[me]
    if vals.size == 0:
        continue
    ridge = float(np.percentile(vals, 96))
    eave = float(np.percentile(vals, 18))
    lidar_ok = ridge > 1.8
    if not lidar_ok:                      # batiment absent du LiDAR (recent, ou erreur OSM)
        ridge, eave = 4.2, 2.8
    eave = min(max(eave, 2.3), ridge - 0.15) if ridge > 2.6 else max(ridge - 0.3, 1.6)
    # axe principal : rectangle englobant d'aire minimale
    best = None
    for i in range(len(pts)):
        ax, az = pts[(i + 1) % len(pts)][0] - pts[i][0], pts[(i + 1) % len(pts)][1] - pts[i][1]
        L = math.hypot(ax, az)
        if L < 0.5:
            continue
        ux, uz = ax / L, az / L
        us = [p[0] * ux + p[1] * uz for p in pts]
        vs = [-p[0] * uz + p[1] * ux for p in pts]
        a = (max(us) - min(us)) * (max(vs) - min(vs))
        if best is None or a < best[0]:
            best = (a, ux, uz, min(us), max(us), min(vs), max(vs))
    _, ux, uz, u0, u1, v0, v1 = best
    lu, lv = u1 - u0, v1 - v0
    # le faitage suit l'axe le long duquel la hauteur varie le moins
    jj, ii = np.nonzero(me)
    wx = X0 + (ii + bx0 + 0.5) * R
    wz = Z0 + (jj + bz0 + 0.5) * R
    uu = (wx * ux + wz * uz - (u0 + u1) / 2) / max(lu, 0.1) * 2      # -1..1
    vv = (-wx * uz + wz * ux - (v0 + v1) / 2) / max(lv, 0.1) * 2
    hv = hh[jj, ii]
    shape, ridge_axis = "hip", (0 if lu >= lv else 1)
    if lidar_ok and hv.size > 30 and ridge - eave > 0.5:
        cu = np.corrcoef(np.abs(uu), hv)[0, 1] if np.std(hv) > 0.05 else 0
        cv = np.corrcoef(np.abs(vv), hv)[0, 1] if np.std(hv) > 0.05 else 0
        cu, cv = (0 if np.isnan(cu) else cu), (0 if np.isnan(cv) else cv)
        ridge_axis = 0 if cv < cu else 1          # la hauteur chute en s'eloignant de l'axe du faitage
        along, across = (uu, vv) if ridge_axis == 0 else (vv, uu)
        mid = hv[(np.abs(across) < 0.3) & (np.abs(along) < 0.4)]
        end = hv[(np.abs(across) < 0.3) & (np.abs(along) > 0.75)]
        if mid.size > 3 and end.size > 3:
            drop = (np.median(mid) - np.median(end)) / max(ridge - eave, 0.3)
            shape = "hip" if drop > 0.35 else "gable"
        if min(cu, cv) > -0.15:
            # ni l'un ni l'autre : un seul pan ou toit plat
            shape = "flat" if ridge - eave < 0.9 else "shed"
    elif ridge - eave <= 0.5:
        shape = "flat"
    if ridge_axis == 1:                           # u devient l'axe du faitage
        ux, uz = -uz, ux
    # couleur du toit : pixels eclaires de l'ortho
    col = ortho[bz0:bz1, bx0:bx1][me]
    l = lum[bz0:bz1, bx0:bx1][me]
    c = col[l >= np.median(l)].mean(axis=0) if col.size else np.array([0.6, 0.3, 0.25])
    ground = [sample_h(x, z) for x, z in pts]
    buildings.append({
        "id": e["id"], "p": [[round(x, 2), round(z, 2)] for x, z in pts],
        "g": round(min(ground), 2), "gmax": round(max(ground), 2),
        "eave": round(eave, 2), "ridge": round(max(ridge, eave + 0.15), 2),
        "shape": shape, "axis": [round(ux, 4), round(uz, 4)],
        "roof": "#%02x%02x%02x" % tuple(int(min(max(v, 0), 1) * 255) for v in c),
        "area": round(area, 1), "lidar": bool(lidar_ok),
        "type": t.get("building"), "name": t.get("name"),
        "tags": {k: t[k] for k in ("amenity", "tourism", "shop", "historic", "religion", "building:levels", "roof:shape") if k in t},
    })
print("  ", len(buildings), "batiments ;", {s: sum(1 for b in buildings if b["shape"] == s) for s in ("hip", "gable", "shed", "flat")})
bmask = np.asarray(bmask_all) > 0

# ---------- 5. voies, murs, eau ----------
print("Voies…")
WIDTH = {"secondary": 6.2, "tertiary": 5.6, "unclassified": 4.6, "residential": 4.4, "living_street": 4.2,
         "pedestrian": 4.0, "service": 3.0, "track": 2.4, "footway": 1.5, "path": 0.9, "steps": 1.5, "cycleway": 1.6}
PAVED = {"asphalt": 0, "concrete": 1, "paving_stones": 1, "concrete:lanes": 1, "paved": 0, "sett": 1, "pebblestone": 1,
         "wood": 1, "metal": 1}
ways, walls, water, areas = [], [], [], []
for e in els:
    t = e.get("tags", {})
    if e["type"] != "way" or "geometry" not in e:
        continue
    pts = [to_local(g["lat"], g["lon"]) for g in e["geometry"]]
    if not any(inside(x, z, 30) for x, z in pts):
        continue
    P = [[round(x, 2), round(z, 2)] for x, z in pts]
    hw = t.get("highway")
    if hw in WIDTH:
        surf = t.get("surface")
        if surf in PAVED:
            cls = PAVED[surf]
        elif surf:
            cls = 2
        else:
            cls = 0 if hw in ("secondary", "tertiary", "unclassified", "residential", "living_street", "service") else (1 if hw in ("footway", "steps", "pedestrian") else 2)
        w = float(t["width"]) if t.get("width", "").replace(".", "", 1).isdigit() else WIDTH[hw]
        ways.append({"p": P, "w": w, "kind": hw, "cls": cls, "name": t.get("name"), "bridge": t.get("bridge") == "yes"})
    elif t.get("barrier") in ("wall", "retaining_wall", "fence", "hedge"):
        walls.append({"p": P, "kind": t["barrier"], "h": float(t["height"]) if t.get("height", "").replace(".", "", 1).isdigit() else None})
    elif t.get("waterway"):
        water.append({"p": P, "kind": t["waterway"], "name": t.get("name")})
    elif t.get("amenity") == "parking" or t.get("leisure") in ("pitch", "park", "garden") or t.get("landuse") in ("grass", "cemetery", "brownfield") or t.get("natural") in ("water", "cliff"):
        areas.append({"p": P, "kind": t.get("amenity") or t.get("leisure") or t.get("landuse") or t.get("natural"), "name": t.get("name")})

# masque de surfaces a 0.5 m : R asphalte, G beton/pave, B terre/gravier, A emprise batie
SS = 2  # sur-echantillonnage
chan = [Image.new("L", (W * 2 * SS, H * 2 * SS), 0) for _ in range(3)]
draws = [ImageDraw.Draw(c) for c in chan]
order = sorted(ways, key=lambda w: w["w"])
for a in areas:
    if a["kind"] == "parking" and len(a["p"]) > 2:
        draws[0].polygon(px(a["p"], R / SS), fill=255)
    if a["kind"] == "pitch" and len(a["p"]) > 2:
        draws[1].polygon(px(a["p"], R / SS), fill=255)
for wy in order:
    pts = px(wy["p"], R / SS)
    wpx = wy["w"] / (R / SS)
    for k in range(3):
        d = draws[k]
        fill = 255 if k == wy["cls"] else 0
        d.line(pts, fill=fill, width=int(round(wpx)))
        r = wpx / 2
        for x, z in pts:
            d.ellipse((x - r, z - r, x + r, z + r), fill=fill)
chs = [np.asarray(c.resize((W * 2, H * 2), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.6))) for c in chan]
Image.merge("RGB", [Image.fromarray(c) for c in chs]).save(os.path.join(OUT, "surface.png"), optimize=True)
road_any = (chs[0].astype(int) + chs[1] + chs[2]) > 60

# ---------- 6. relief : lissage leger de la chaussee, export ----------
# La chaussee LiDAR est correcte mais bruitee par les vehicules ; on la lisse localement.
road1 = np.asarray(Image.fromarray((road_any * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)).astype(np.float32) / 255
# Chaussee : on taille le relief le long de chaque voie carrossable. Profil en travers plat,
# profil en long = sol LiDAR lisse sur ~16 m. Les voies larges l'emportent aux carrefours.
CARVE = {"secondary", "tertiary", "unclassified", "residential", "living_street", "service", "pedestrian", "track"}
roadH = np.zeros((H, W), np.float32)
roadS = np.full((H, W), 1e9, np.float32)          # distance signee au bord de chaussee
gx = np.arange(W, dtype=np.float32) + X0 + 0.5
gz = np.arange(H, dtype=np.float32) + Z0 + 0.5
for w_ in sorted(ways, key=lambda w: w["w"]):
    if w_["kind"] not in CARVE or w_["bridge"]:
        continue
    w_["sw"] = 1 if (w_.get("name") or "").find("de Gaulle") >= 0 else 0
    P = np.array(w_["p"], np.float32)
    seg = np.hypot(*(P[1:] - P[:-1]).T)
    L = float(seg.sum())
    if L < 1:
        continue
    cum = np.concatenate([[0], np.cumsum(seg)])
    ss = np.arange(0, L + 0.25, 0.5)
    xs = np.interp(ss, cum, P[:, 0]); zs = np.interp(ss, cum, P[:, 1])
    hs = np.array([sample_h(min(max(x, X0 + 1), X1 - 1), min(max(z, Z0 + 1), Z1 - 1)) for x, z in zip(xs, zs)], np.float32)
    k = min(33, max(3, (len(hs) // 2) * 2 - 1))
    hs = np.convolve(np.pad(hs, k // 2, mode="edge"), np.ones(k) / k, mode="valid")
    half = w_["w"] / 2 + (1.75 if w_["sw"] else 0)
    r = half + 2.5
    for x, z, h in zip(xs, zs, hs):
        i0, i1 = int(max(x - r - X0, 0)), int(min(x + r - X0 + 1, W))
        j0, j1 = int(max(z - r - Z0, 0)), int(min(z + r - Z0 + 1, H))
        if i1 <= i0 or j1 <= j0:
            continue
        d = np.hypot(gx[None, i0:i1] - x, gz[j0:j1, None] - z) - half
        cur = roadS[j0:j1, i0:i1]
        m = d < cur
        cur[m] = d[m]
        roadH[j0:j1, i0:i1][m] = h
wr = np.clip(1 - roadS / 2.0, 0, 1)
wr = wr * wr * (3 - 2 * wr)
mnt = mnt * (1 - wr) + roadH * wr
# Terrasses : le LiDAR interpole le sol sous les batiments ; on aplanit chaque emprise
# (niveau = sol bas du pourtour) avec un talus de raccord, sans toucher a la chaussee.
lab = np.zeros((H * 2, W * 2), np.int32)
lab_im = Image.new("I", (W * 2, H * 2), 0)
ld = ImageDraw.Draw(lab_im)
for k, b in enumerate(buildings):
    ld.polygon(px(b["p"], R), fill=k + 1)
lab = np.asarray(lab_im)[::2, ::2]                       # 1 m
levels = np.zeros(len(buildings) + 1, np.float32)
ring_k = ndi.binary_dilation(np.ones((1, 1), bool), iterations=1)
for k, b in enumerate(buildings):
    g = sorted(sample_h(x, z) for x, z in b["p"])
    xs = [p[0] for p in b["p"]]; zs = [p[1] for p in b["p"]]
    i0, i1 = max(int(min(xs) - X0) - 2, 0), min(int(max(xs) - X0) + 3, W)
    j0, j1 = max(int(min(zs) - Z0) - 2, 0), min(int(max(zs) - Z0) + 3, H)
    sub = lab[j0:j1, i0:i1] == k + 1
    if sub.sum() >= 3:
        rim = ndi.binary_dilation(sub, iterations=2) & ~sub
        vals = mnt[j0:j1, i0:i1][rim]
        levels[k + 1] = np.percentile(vals, 40) if vals.size else g[len(g) // 2]
    else:
        levels[k + 1] = g[len(g) // 2]
occ = lab > 0
dist, idx = ndi.distance_transform_edt(~occ, return_indices=True)
near_level = levels[lab[tuple(idx)]]
wgt = np.clip(1 - (dist - 0.8) / 3.2, 0, 1)
wgt = wgt * wgt * (3 - 2 * wgt) * (1 - road1 * 0.9)
wgt[occ] = 1
mnt = mnt * (1 - wgt) + near_level * wgt
mnt = mnt * 0.5 + ndi.gaussian_filter(mnt, 0.7) * 0.5
hmin, hmax = float(mnt.min()), float(mnt.max())
q16 = np.round((mnt - hmin) / (hmax - hmin) * 65535).astype("<u2")
q16.tofile(os.path.join(OUT, "height.bin"))
meta.update({"hmin": hmin, "hmax": hmax, "gridW": W, "gridH": H})
# recale le sol des batiments apres lissage
for b in buildings:
    g = [sample_h(x, z) for x, z in b["p"]]
    b["g"], b["gmax"] = round(min(g), 2), round(max(g), 2)

# ---------- 7. vegetation ----------
print("Vegetation…")
r_, g_, b_ = ortho[..., 0], ortho[..., 1], ortho[..., 2]
green = (g_ > r_ * 1.04) & (g_ > b_ * 1.08)
near_b = ndi.binary_dilation(bmask, iterations=2)
hs = ndi.gaussian_filter(mnh, 1.2)
cand = (hs > 2.5) & ~near_b & (green | (hs > 6))
mx = ndi.maximum_filter(hs, size=9)
peaks = np.argwhere((hs == mx) & cand)
trees = []
rng = np.random.default_rng(974)
for j, i in peaks:
    h = float(hs[j, i])
    # rayon du houppier : distance ou la hauteur passe sous 55 % du sommet
    rad = 1.0
    for rr in range(2, 16):
        ring = hs[max(j - rr, 0):j + rr + 1:rr * 2, max(i - rr, 0):i + rr + 1:rr * 2]
        if ring.size == 0 or ring.mean() < h * 0.55:
            break
        rad = rr * R
    x, z = X0 + (i + 0.5) * R, Z0 + (j + 0.5) * R
    c = ortho[max(j - 2, 0):j + 3, max(i - 2, 0):i + 3].reshape(-1, 3).mean(axis=0)
    trees.append((x, z, min(h, 40), max(rad, 0.8), c[0], c[1], c[2], float(rng.random())))
trees = np.array(trees, np.float32)
trees.tofile(os.path.join(OUT, "trees.bin"))
print("  ", len(trees), "arbres")
meta["trees"] = int(len(trees))
# carte de vegetation a 1 m : R = vegetation basse (0.3-2.5 m, verte), G = canopee, B = verdure de l'ortho
low = ((mnh > 0.3) & (mnh <= 2.5) & green & ~near_b).astype(np.float32)
can = ((mnh > 2.5) & ~near_b).astype(np.float32)
veg = np.stack([low, can, (green & ~bmask).astype(np.float32)], -1)
veg = (ndi.zoom(veg, (0.5, 0.5, 1), order=1) * 255).clip(0, 255).astype(np.uint8)
Image.fromarray(veg).save(os.path.join(OUT, "veg.png"), optimize=True)
# emprise batie elargie (debords de toit visibles sur l'orthophoto), 0.5 m
bd = ndi.binary_dilation(bmask, iterations=3).astype(np.float32)
Image.fromarray((ndi.gaussian_filter(bd, 1.0) * 255).astype(np.uint8)).save(os.path.join(OUT, "built.png"), optimize=True)

# ---------- 8. POI ----------
pois = []
for e in els:
    t = e.get("tags", {})
    if e["type"] == "node":
        x, z = to_local(e["lat"], e["lon"])
    elif e["type"] == "way" and "geometry" in e and ("name" in t) and ("building" in t or "amenity" in t or "tourism" in t or "historic" in t or "leisure" in t):
        g = e["geometry"]
        x, z = to_local(sum(p["lat"] for p in g) / len(g), sum(p["lon"] for p in g) / len(g))
    else:
        continue
    if not inside(x, z, -2):
        continue
    kind = None
    for k in ("amenity", "tourism", "shop", "historic", "highway", "leisure", "natural", "barrier", "man_made", "power", "place", "emergency"):
        if k in t:
            kind = k + ":" + t[k]
            break
    if not kind:
        continue
    pois.append({"x": round(x, 2), "z": round(z, 2), "y": round(sample_h(x, z), 2), "kind": kind, "name": t.get("name"),
                 "dir": t.get("direction")})
print("  ", len(pois), "points d'interet")

for w_ in ways:
    w_["y"] = [round(sample_h(min(max(x, X0), X1), min(max(z, Z0), Z1)), 2) for x, z in w_["p"]]
json.dump({"buildings": buildings}, open(os.path.join(OUT, "buildings.json"), "w"), separators=(",", ":"))
json.dump({"ways": ways, "walls": walls, "water": water, "areas": areas, "pois": pois},
          open(os.path.join(OUT, "features.json"), "w"), separators=(",", ":"), ensure_ascii=False)

# ---------- 9. couronnes lointaines ----------
print("Couronnes lointaines…")


def ring(name, size, n, ortho_px, layer):
    a = wms_float(layer, -size / 2, -size / 2, size / 2, size / 2, n, n, name)
    bad = ~np.isfinite(a) | (a < -50) | (a > 4000)
    if bad.any():
        a[bad] = 0
    lo, hi = float(a.min()), float(a.max())
    np.round((a - lo) / max(hi - lo, 1) * 65535).astype("<u2").tofile(os.path.join(OUT, name + ".bin"))
    half = ortho_px // 2
    im = Image.new("RGB", (ortho_px, ortho_px))
    for qz in range(2):
        for qx in range(2):
            p = wms(ORTHO_L, -size / 2 + qx * size / 2, -size / 2 + qz * size / 2, -size / 2 + (qx + 1) * size / 2,
                    -size / 2 + (qz + 1) * size / 2, half, half, "image/jpeg", f"{name}_ortho_{qx}_{qz}.jpg")
            im.paste(Image.open(p).convert("RGB"), (qx * half, qz * half))
    im.save(os.path.join(OUT, name + ".jpg"), quality=84)
    meta[name] = {"size": size, "n": n, "hmin": lo, "hmax": hi}


ring("mid", 4800, 960, 4096, MNT_L)        # 5 m
ring("far", 20000, 800, 4096, RGE_L)       # 25 m

json.dump(meta, open(os.path.join(OUT, "meta.json"), "w"), indent=1)
print("OK ->", os.path.abspath(OUT))
