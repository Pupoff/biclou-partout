#!/usr/bin/env python3
"""Fabrique ce qui ne change jamais : le relief de base, les arbres-jouets et la liste des cols.

À relancer seulement pour agrandir la zone couverte. Demande numpy et pillow.
    python3 outils/fabriquer_fond.py [relief] [terrain] [cols] [details]
"""
import gzip, io, json, math, struct, sys, urllib.error, urllib.parse, urllib.request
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


# ---- Lacs, fleuves, frontières, grandes routes et villes des zooms 7 à 10, tirés une fois des tuiles vectorielles

def entier(b, i):
    r = s = 0
    while True:
        c = b[i]
        r, s, i = r | (c & 127) << s, s + 7, i + 1
        if c < 128:
            return r, i


def champs(b):
    """Les champs (numéro, valeur) d'un message protobuf."""
    i = 0
    while i < len(b):
        k, i = entier(b, i)
        if k & 7 == 0:
            v, i = entier(b, i)
        else:
            n, i = entier(b, i) if k & 7 == 2 else (4 if k & 7 == 5 else 8, i)
            v, i = b[i:i + n], i + n
        yield k >> 3, v


def valeur(b):
    for f, v in champs(b):
        return v.decode() if f == 1 else struct.unpack("<f", v)[0] if f == 2 else struct.unpack("<d", v)[0] if f == 3 else (v >> 1) ^ -(v & 1) if f == 6 else v


def objets(b, voulues):
    """-> couche, attributs, type (1 point, 2 ligne, 3 surface), [[(x, y)…]…] en unités de tuile"""
    b = gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b
    for f, couche in champs(b):
        q = list(champs(couche)) if f == 3 else []
        nom = next((v.decode() for g, v in q if g == 1), "")
        if nom not in voulues:
            continue
        cles, vals = [v.decode() for g, v in q if g == 3], [valeur(v) for g, v in q if g == 4]
        for d in (dict(champs(v)) for g, v in q if g == 2):
            def liste(o):
                l, i = [], 0
                while i < len(o):
                    n, i = entier(o, i)
                    l.append(n)
                return l
            e, g = liste(d.get(2, b"")), liste(d.get(4, b""))
            morceaux, x, y, i = [], 0, 0, 0
            while i < len(g):
                ordre, n, i = g[i] & 7, g[i] >> 3, i + 1
                if ordre == 7:
                    morceaux[-1].append(morceaux[-1][0])
                    continue
                for _ in range(n):
                    x, y, i = x + ((g[i] >> 1) ^ -(g[i] & 1)), y + ((g[i + 1] >> 1) ^ -(g[i + 1] & 1)), i + 2
                    morceaux.append([(x, y)]) if ordre == 1 else morceaux[-1].append((x, y))
            yield nom, {cles[a]: vals[c] for a, c in zip(e[::2], e[1::2])}, d.get(3, 0), morceaux


def alleger_ligne(l, tol):
    garde, pile = {0, len(l) - 1}, [(0, len(l) - 1)]
    while pile:
        a, b = pile.pop()
        (ax, ay), (bx, by) = l[a], l[b]
        n, pire, qui = math.hypot(bx - ax, by - ay), tol, None
        for i in range(a + 1, b):
            d = abs((l[i][0] - ax) * (by - ay) - (l[i][1] - ay) * (bx - ax)) / n if n else math.hypot(l[i][0] - ax, l[i][1] - ay)
            if d > pire:
                pire, qui = d, i
        if qui:
            garde.add(qui)
            pile += [(a, qui), (qui, b)]
    return [l[i] for i in sorted(garde)]


def couper(l):
    """La partie d'une ligne qui est dans sa tuile : les voisines se recouvrent un peu."""
    sortie = []
    for (ax, ay), (bx, by) in zip(l, l[1:]):
        t0, t1 = 0, 1
        for d, a in ((bx - ax, ax), (by - ay, ay)):
            if not d:
                t0 = t0 if 0 <= a <= 4096 else 2
                continue
            u, v = sorted((-a / d, (4096 - a) / d))
            t0, t1 = max(t0, u), min(t1, v)
        if t0 < t1:
            p, q = (ax + t0 * (bx - ax), ay + t0 * (by - ay)), (ax + t1 * (bx - ax), ay + t1 * (by - ay))
            sortie[-1].append(q) if sortie and sortie[-1][-1] == p else sortie.append([p, q])
    return sortie


def enchainer(lignes, grille):
    """Bout à bout, les tronçons qui se touchent. Sur une grille grossière, les deux sens d'une autoroute n'en font qu'un."""
    pas = {tuple(sorted((a, b))) for l in lignes for p, q in zip(l, l[1:]) for a, b in [[(round(x / grille) * grille, round(y / grille) * grille) for x, y in (p, q)]] if a != b}
    lignes = sorted(pas)
    bouts, faites, sortie = {}, set(), []
    for i, l in enumerate(lignes):
        for b in (l[0], l[-1]):
            bouts.setdefault(b, []).append(i)
    for i, l in enumerate(lignes):
        if i in faites:
            continue
        faites.add(i)
        l = list(l)
        for _ in range(2):
            while (k := next((k for k in bouts[l[-1]] if k not in faites), None)) is not None:
                faites.add(k)
                s = lignes[k] if lignes[k][0] == l[-1] else lignes[k][::-1]
                l += s[1:]
            l.reverse()
        sortie.append(l)
    return sortie


def details(z=7):
    sys.path.insert(0, str(ICI))
    from atelier import coder
    pays = json.loads((FOND / "contours.js").read_text().split("=", 1)[1])["france"]
    adresse = json.loads(telecharger("https://tiles.openfreemap.org/planet"))["tiles"][0]
    (x0, y0), (x1, y1) = tuile(-5.6, 51.4, z), tuile(10.2, 41.2, z)
    sortie, villes = {"eau": [], "fleuves": [], "frontieres": [], "routes": []}, {}
    for x in range(int(x0), int(x1) + 1):
        for y in range(int(y0), int(y1) + 1):
            def lieu(p):
                a = math.pi * (1 - 2 * (y + p[1] / 4096) / 2 ** z)
                return (x + p[0] / 4096) / 2 ** z * 360 - 180, math.degrees(math.atan(math.sinh(a)))

            def code(l):
                q = [lieu(p) for p in l]
                return coder([round(a * 2e3) for a, _ in q]) + " " + coder([round(b * 2e3) for _, b in q])

            octets = telecharger(adresse.replace("{z}/{x}/{y}", f"{z}/{x}/{y}"))
            troncons = {}
            for nom, a, genre, m in objets(octets, ("water", "waterway", "boundary", "transportation", "place")):
                if nom == "water":  # une surface = un contour, puis ses îles ; le sens de rotation les distingue
                    for l in m:
                        aire = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(l, l[1:])) / 2
                        l = alleger_ligne(l, 1.2) if abs(aire) > 40 else []
                        if len(l) > 3:
                            sortie["eau"].append([code(l)]) if aire > 0 or not sortie["eau"] else sortie["eau"][-1].append(code(l))
                elif nom == "place" and a.get("class") == "city" and a.get("rank", 99) <= 9:
                    lon, lat = lieu(m[0][0])
                    villes[a.get("name:fr") or a["name"]] = [round(lon, 3), round(lat, 3), a["rank"]]
                else:
                    ou = {"waterway": "fleuves", "boundary": "frontieres" if a.get("admin_level") == 2 and not a.get("maritime") else None,
                          "transportation": "routes" if a.get("class") in ("motorway", "trunk") and a.get("brunnel") != "tunnel" else None}.get(nom)
                    if ou and genre == 2:
                        troncons.setdefault((ou, a.get("class") if ou == "routes" else None), []).extend(m)
            for (ou, classe), m in troncons.items():
                for l in enchainer(m, 5 if ou == "routes" else 1):
                    for c in couper(alleger_ligne(l, 2.5 if ou == "routes" else 1.2)):
                        if ou != "routes" or sum(math.dist(p, q) for p, q in zip(c, c[1:])) > 40 and dedans(*lieu(c[len(c) // 2]), pays):
                            sortie[ou].append(([classe] if classe else []) + [code(c)])
    sortie["villes"] = [[n, *v] for n, v in villes.items()]
    f = FOND / "details.js"
    f.write_text("window.DETAILS=" + json.dumps(sortie, ensure_ascii=False, separators=(",", ":")))
    print("détails :", {k: len(v) for k, v in sortie.items()}, f.stat().st_size // 1024, "Ko")


if __name__ == "__main__":
    voulu = sys.argv[1:] or ["relief", "terrain", "cols", "details"]
    if "relief" in voulu:
        contours()
        arbres(relief())
    if "terrain" in voulu:
        relief(ZOOMS_TERRAIN)
    if "cols" in voulu:
        cols()
    if "details" in voulu:
        details()
