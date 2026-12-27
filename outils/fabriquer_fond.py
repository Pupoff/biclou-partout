#!/usr/bin/env python3
"""Fabrique ce qui ne change jamais : le relief de base, les arbres-jouets et la liste des cols.

À relancer seulement pour agrandir la zone couverte. Demande numpy et pillow.
    python3 outils/fabriquer_fond.py [relief] [terrain] [cols]
"""
import io, json, math, sys, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ICI = Path(__file__).resolve().parent.parent
FOND, DATA = ICI / "fond", ICI / "data"
ZONE = (-6.5, 40.5, 11.5, 52.0)  # ouest, sud, est, nord
LARGE = (-26, 33, 33, 61)        # tout ce que la vue France peut montrer, pour les zooms 3 à 5
CONTOUR = "https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/metropole-version-simplifiee.geojson"
ZOOMS = range(3, 8)
TERRAIN = (3.6, 43.9, 7.3, 46.7)  # là où on roule le plus : relief embarqué jusqu'au zoom 10
ZOOMS_TERRAIN = range(8, 11)      # au-delà (ou ailleurs), le relief fin vient de Mapterhorn
AGENT = {"User-Agent": "carte-velo/1.0"}


def telecharger(url, data=None):
    with urllib.request.urlopen(urllib.request.Request(url, data, AGENT), timeout=90) as r:
        return r.read()


def tuile(lon, lat, z):
    n = 2 ** z
    r = math.radians(lat)
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(r)) / math.pi) / 2 * n


def lire(octets):
    a = np.asarray(Image.open(io.BytesIO(octets)).convert("RGB")).astype(float)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def alleger(h, z):
    """512 -> 256 px et altitudes arrondies : cinq fois plus léger, invisible à ces zooms."""
    terre = (h > 0.25).reshape(256, 2, 256, 2).mean((1, 3)) >= 0.5
    m = np.maximum(h, 0).reshape(256, 2, 256, 2).mean((1, 3))
    pas = np.where(m < 40, 1, np.where(m < 250, 5, 12)) if z < 8 else {8: 8, 9: 5, 10: 3}[z]
    m = np.where(terre, np.maximum(1, np.round(m / pas) * pas), 0)
    v = m + 32768
    return m, np.stack([v // 256, v % 256, 0 * v], -1).astype("uint8")


def relief(zooms=ZOOMS):
    liste = []
    for z in zooms:
        zone = LARGE if z < 6 else ZONE if z < 8 else TERRAIN
        (x0, y1), (x1, y0) = tuile(zone[0], zone[1], z), tuile(zone[2], zone[3], z)
        liste += [(z, x, y) for x in range(int(x0), int(x1) + 1) for y in range(int(y0), int(y1) + 1)]

    def une(t):
        z, x, y = t
        try:
            h = lire(telecharger(f"https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"))
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            h = np.zeros((512, 512))  # pleine mer : la tuile n'existe pas
        m, rgb = alleger(h, z)
        f = FOND / "relief" / str(z) / str(x) / f"{y}.webp"
        f.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(rgb).save(f, "WEBP", lossless=True, quality=70, method=4)
        return t, m

    with ThreadPoolExecutor(8) as ex:
        haut = dict(ex.map(une, liste))
    fichiers = sorted((FOND / "relief").rglob("*.webp"))
    (FOND / "relief" / "tuiles.js").write_text("window.RELIEF_LOCAL=" + json.dumps(
        [f.relative_to(FOND / "relief").with_suffix("").as_posix() for f in fichiers], separators=(",", ":")))
    print(len(fichiers), "tuiles de relief,", sum(f.stat().st_size for f in fichiers) // 1024, "Ko")
    return haut


def contours():
    """France précise (dépôt france-geojson) ; Rhône-Alpes vient du premier jet et ne bouge pas."""
    f = FOND / "contours.js"
    c = json.loads(f.read_text().split("=", 1)[1])
    g = json.loads(telecharger(CONTOUR))["geometry"]
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    c["france"] = [[[round(x, 3), round(y, 3)] for x, y in p[0]] for p in polys if len(p[0]) > 12]
    f.write_text("window.CONTOURS=" + json.dumps(c, separators=(",", ":")))
    print("France :", [len(a) for a in c["france"]], "points")


def dedans(lon, lat, anneaux):
    d = False
    for a in anneaux:
        j = len(a) - 1
        for i in range(len(a)):
            (xi, yi), (xj, yj) = a[i], a[j]
            if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                d = not d
            j = i
    return d


def arbres(haut):
    """[lon, lat, altitude, taille, espèce] ; niveau 0 pour la vue France, 1 pour la vue région."""
    pays = json.loads((FOND / "contours.js").read_text().split("=", 1)[1])["france"]
    z = max(ZOOMS)

    def alt(lon, lat):
        x, y = tuile(lon, lat, z)
        m = haut.get((z, int(x), int(y)))
        return None if m is None else float(m[int(y % 1 * 256), int(x % 1 * 256)])

    rng, sortie = np.random.default_rng(7), []
    for pas in (0.27, 0.115):
        niveau = []
        for i, lat in enumerate(np.arange(41.2, 51.3, pas * 0.7)):
            for lon in np.arange(-5.3, 9.8, pas):
                a, b = lon + (i % 2) * pas / 2 + rng.normal(0, pas * .22), lat + rng.normal(0, pas * .16)
                h = alt(a, b)
                bosquet = math.sin(a * 5.1 + b * 2.3) + math.sin(b * 7.7 - a * 3.1)
                if not h or h > 1900 or (h < 450 and bosquet < -.25) or not dedans(a, b, pays):
                    continue
                sapin = h > 650 or (h > 350 and rng.random() < .5)
                niveau.append([round(a, 3), round(b, 3), int(h), round(float(rng.uniform(.75, 1.2)), 2), int(sapin)])
        sortie.append(niveau)
    (FOND / "arbres.js").write_text("window.ARBRES=" + json.dumps(sortie, separators=(",", ":")))
    print("arbres :", [len(n) for n in sortie])


def cols():
    q = ('[out:json][timeout:60];area["ISO3166-1"="FR"][admin_level=2]->.a;'
         'node["mountain_pass"="yes"]["name"](area.a);out body;')
    pts = json.loads(telecharger("https://overpass-api.de/api/interpreter",
                                 urllib.parse.urlencode({"data": q}).encode()))["elements"]
    vus, liste = set(), []
    for p in pts:
        nom = p["tags"]["name"].strip()
        try:
            ele = round(float(p["tags"].get("ele", "").replace(",", ".").replace("m", "")))
        except ValueError:
            ele = 0
        cle = (nom.lower(), round(p["lat"], 2), round(p["lon"], 2))
        if cle not in vus:
            vus.add(cle)
            liste.append([nom, round(p["lon"], 5), round(p["lat"], 5), ele])
    liste.sort(key=lambda c: -c[3])
    (FOND / "cols.js").write_text("window.COLS=" + json.dumps(liste, ensure_ascii=False, separators=(",", ":")))
    print(len(liste), "cols, dont", sum(1 for c in liste if c[3]), "avec altitude")


if __name__ == "__main__":
    voulu = sys.argv[1:] or ["relief", "terrain", "cols"]
    if "relief" in voulu:
        contours()
        arbres(relief())
    if "terrain" in voulu:
        relief(ZOOMS_TERRAIN)
    if "cols" in voulu:
        cols()
