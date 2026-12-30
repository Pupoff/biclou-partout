#!/usr/bin/env python3
"""L'atelier : le petit serveur local qui alimente la carte.

    python3 atelier.py               ouvre la carte, avec les boutons pour ajouter et modifier
    python3 atelier.py installer     installe les bibliothèques (Garmin, photos) dans .libs/
    python3 atelier.py garmin        se connecte à Garmin (une fois), puis récupère les sorties
    python3 atelier.py exporter      prépare publication/, le site à mettre en ligne, sans aucune de mes sorties
    python3 atelier.py essayer       ouvre ce site comme le verra un ami

Tout est rangé dans des fichiers : data/sorties.js (les sorties), data/velo.js (le carnet d'entretien),
photos/ et brut/ (GPX d'origine).
Le mot de passe Garmin n'est jamais enregistré, seul un jeton l'est, dans ~/.garminconnect.
"""
import errno
import getpass
import hashlib
import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import uuid
import webbrowser
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse
from zoneinfo import ZoneInfo

ICI = Path(__file__).resolve().parent
LIBS = ICI / ".libs"
sys.path.insert(0, str(LIBS))
FICHIER, PHOTOS, BRUT = ICI / "data/sorties.js", ICI / "photos", ICI / "brut"
REGLAGES = ICI / "reglages.json"
PREFIXE = "window.SORTIES="
VELO, PREFIXE_VELO = ICI / "data/velo.js", "window.VELO="
JETONS = os.environ.get("GARMINTOKENS", "~/.garminconnect")
PARIS = ZoneInfo("Europe/Paris")
verrou = threading.RLock()
synchro = threading.Lock()


class Souci(Exception):
    """Une erreur à montrer telle quelle à l'utilisateur."""


# ---------------------------------------------------------------- stockage
def charger():
    return json.loads(FICHIER.read_text("utf8")[len(PREFIXE):]) if FICHIER.exists() else []


def ecrire(chemin, texte):
    chemin.parent.mkdir(parents=True, exist_ok=True)
    tmp = chemin.with_suffix(".tmp")
    tmp.write_text(texte, "utf8")
    tmp.replace(chemin)


def en_js(sorties):
    lignes = ",\n".join(json.dumps(s, ensure_ascii=False, separators=(",", ":")) for s in sorties)
    return PREFIXE + "[" + lignes + "]"


def enregistrer(sorties):
    sorties.sort(key=lambda s: s["date"], reverse=True)
    ecrire(FICHIER, en_js(sorties))


def reglages():
    return json.loads(REGLAGES.read_text("utf8")) if REGLAGES.exists() else {}


def ignorees():
    f = BRUT / "retirees.json"
    return set(json.loads(f.read_text())) if f.exists() else set()


# ---------------------------------------------------------------- traces
def metres(a, b):
    r = math.pi / 180
    x = (b[1] - a[1]) * r * math.cos((a[0] + b[0]) / 2 * r)
    return math.hypot(x, (b[0] - a[0]) * r) * 6371000


def lire_gpx(texte):
    """-> nom, [(lat, lon, altitude|None, horodatage|None)]"""
    try:
        racine = ET.fromstring(texte)
    except ET.ParseError:
        raise Souci("Ce fichier GPX est illisible")
    pts, nom = [], ""
    for e in racine.iter():
        balise = e.tag.rsplit("}", 1)[-1]
        if balise == "trk" and not nom:
            nom = next((c.text or "" for c in e if c.tag.endswith("name")), "").strip()
        if balise not in ("trkpt", "rtept"):
            continue
        alt = t = None
        for c in e:
            n = c.tag.rsplit("}", 1)[-1]
            try:
                if n == "ele":
                    alt = float(c.text)
                elif n == "time":
                    d = datetime.fromisoformat(c.text.strip().replace("Z", "+00:00"))
                    t = (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp()
            except (TypeError, ValueError, AttributeError):
                pass
        pts.append((float(e.get("lat")), float(e.get("lon")), alt, t))
    if len(pts) < 2:
        raise Souci("Aucune trace GPS dans ce fichier")
    return nom, pts


def denivele(pts):
    haut, ref = 0, None
    for p in pts:
        if p[2] is None:
            continue
        if ref is None or p[2] < ref:
            ref = p[2]
        elif p[2] - ref > 3:
            haut, ref = haut + p[2] - ref, p[2]
    return haut


def simplifier(pts, tol=4.0):
    """Douglas-Peucker en 3D : la trace et le profil restent à 4 m près."""
    k = math.cos(math.radians(pts[0][0])) * 111320
    q = [((p[1] - pts[0][1]) * k, (p[0] - pts[0][0]) * 110574, p[2] or 0) for p in pts]
    garde, pile = {0, len(q) - 1}, [(0, len(q) - 1)]
    while pile:
        a, b = pile.pop()
        ax, ay, az = q[a]
        dx, dy, dz = q[b][0] - ax, q[b][1] - ay, q[b][2] - az
        n = dx * dx + dy * dy + dz * dz
        pire, qui = tol * tol, None
        for i in range(a + 1, b):
            ux, uy, uz = q[i][0] - ax, q[i][1] - ay, q[i][2] - az
            t = max(0, min(1, (ux * dx + uy * dy + uz * dz) / n)) if n else 0
            d = (ux - t * dx) ** 2 + (uy - t * dy) ** 2 + (uz - t * dz) ** 2
            if d > pire:
                pire, qui = d, i
        if qui:
            garde.add(qui)
            pile += [(a, qui), (qui, b)]
    return [pts[i] for i in sorted(garde)]


def coder(valeurs):
    """Écarts successifs façon « encoded polyline » de Google : environ 5 octets par point."""
    sortie, avant = [], 0
    for v in valeurs:
        e, avant = v - avant, v
        e = ~(e << 1) if e < 0 else e << 1
        while e >= 32:
            sortie.append(chr((32 | (e & 31)) + 63))
            e >>= 5
        sortie.append(chr(e + 63))
    return "".join(sortie)


def decoder(texte):
    sortie, v, i = [], 0, 0
    while i < len(texte):
        r = d = 0
        while True:
            c = ord(texte[i]) - 63
            i += 1
            r |= (c & 31) << d
            d += 5
            if c < 32:
                break
        v += ~(r >> 1) if r & 1 else r >> 1
        sortie.append(v)
    return sortie


def mettre_trace(s, pts):
    s["lat"] = coder([round(p[0] * 1e5) for p in pts])
    s["lon"] = coder([round(p[1] * 1e5) for p in pts])
    s.pop("alt", None)
    if all(p[2] is not None for p in pts):
        s["alt"] = coder([round(p[2]) for p in pts])


def points(s):
    return [(a / 1e5, b / 1e5) for a, b in zip(decoder(s["lat"]), decoder(s["lon"]))]


def heure_locale(t):
    return datetime.fromtimestamp(t, PARIS).strftime("%Y-%m-%dT%H:%M")


def creer_sortie(cle, texte, nom="", resume=None):
    nom_gpx, pts = lire_gpx(texte)
    resume = resume or {}
    if None in [p[2] for p in pts]:  # quelques altitudes manquantes : on prolonge la précédente
        derniere = next((p[2] for p in pts if p[2] is not None), None)
        if derniere is not None:
            plein = []
            for p in pts:
                derniere = derniere if p[2] is None else p[2]
                plein.append((p[0], p[1], derniere, p[3]))
            pts = plein
    dates = [p[3] for p in pts if p[3]]
    long = sum(metres(a, b) for a, b in zip(pts, pts[1:]))
    s = {
        "id": cle,
        "nom": (resume.get("activityName") or nom_gpx or nom or "Sortie")[:80],
        "date": (resume.get("startTimeLocal") or "").replace(" ", "T")[:16]
        or heure_locale(dates[0] if dates else time.time()),
        "km": round((resume.get("distance") or long) / 1000, 1),
        "dplus": round(resume.get("elevationGain") or denivele(pts)),
        "duree": round(resume.get("movingDuration") or resume.get("duration")
                       or (dates[-1] - dates[0] if dates else 0)),
        "photos": [],
    }
    mettre_trace(s, simplifier(pts))
    ecrire(BRUT / f"{cle}.gpx", texte)
    with verrou:
        sorties = charger()
        ancienne = next((a for a in sorties if a["id"] == cle), None)
        if ancienne:  # réimport : on garde ce qui a été écrit à la main
            s.update({k: ancienne[k] for k in ("nom", "note", "photos") if k in ancienne})
            sorties.remove(ancienne)
        enregistrer(sorties + [s])
    return s


# ---------------------------------------------------------------- photos
def exif(image):
    """-> horodatage, (lat, lon), chacun pouvant manquer"""
    e = image.getexif()
    detail, gps = e.get_ifd(0x8769), e.get_ifd(0x8825)
    t = ou = None
    try:
        d = datetime.strptime(str(detail.get(0x9003) or e[0x0132])[:19], "%Y:%m:%d %H:%M:%S")
        decal = re.match(r"([+-])(\d\d):(\d\d)", str(detail.get(0x9011) or ""))
        if decal:
            ecart = timedelta(hours=int(decal[2]), minutes=int(decal[3]))
            fuseau = timezone(ecart if decal[1] == "+" else -ecart)
        else:
            fuseau = PARIS
        t = d.replace(tzinfo=fuseau).timestamp()
    except (KeyError, ValueError):
        pass
    try:
        def degres(v, signe):
            return (float(v[0]) + float(v[1]) / 60 + float(v[2]) / 3600) * (-1 if signe in ("S", "W") else 1)
        ou = degres(gps[2], gps[1]), degres(gps[4], gps[3])
        if not (math.isfinite(ou[0]) and math.isfinite(ou[1])) or ou == (0, 0):
            ou = None
    except (KeyError, IndexError, TypeError, ZeroDivisionError, ValueError):
        pass
    return t, ou


def caler(s, t, ou):
    """Place une photo sur la trace, par sa position GPS sinon par son heure. -> (écart, lat, lon, distance)"""
    trace = points(s)
    cumul = [0]
    for a, b in zip(trace, trace[1:]):
        cumul.append(cumul[-1] + metres(a, b))
    if not ou and t:
        f = BRUT / f"{s['id']}.gpx"
        brut = [p for p in lire_gpx(f.read_text("utf8"))[1] if p[3]] if f.exists() else []
        if brut and brut[0][3] - 1800 <= t <= brut[-1][3] + 1800:
            ou = min(brut, key=lambda p: abs(p[3] - t))[:2]
    if not ou:
        return None
    i = min(range(len(trace)), key=lambda i: metres(trace[i], ou))
    return metres(trace[i], ou), ou[0], ou[1], cumul[i]


def ajouter_photo(octets, cle=None, legende="", t=None):
    try:
        from PIL import Image, ImageOps
    except ImportError:
        raise Souci("Il manque une bibliothèque : lance « python3 atelier.py installer »")
    try:
        from pillow_heif import register_heif_opener
        register_heif_opener()
    except ImportError:
        pass
    try:
        image = Image.open(io.BytesIO(octets))
        t_exif, ou = exif(image)
        image = ImageOps.exif_transpose(image).convert("RGB")
    except Exception:
        raise Souci("Photo illisible (format non pris en charge)")
    t = t_exif or t
    with verrou:
        sorties = charger()
        # Une photo déposée sur une sortie ouverte y va ; sinon on cherche la sortie du même jour.
        jour = heure_locale(t)[:10] if t else None
        visees = [s for s in sorties if s["id"] == cle] if cle else [s for s in sorties if s["date"][:10] == jour]
        essais = [(c, s) for s in visees if (c := caler(s, t, ou)) and (cle or c[0] < 3000)]
        if essais:
            (_, lat, lon, d), s = min(essais, key=lambda e: e[0][0])
        elif cle and visees:  # ni heure ni position : au milieu, faute de mieux
            s = visees[0]
            trace = points(s)
            (lat, lon), d = trace[len(trace) // 2], s["km"] * 500
        else:
            raise Souci("Aucune sortie ne correspond à cette photo. Ouvre la sortie puis dépose-la dessus")
        nom = hashlib.sha1(octets).hexdigest()[:12]
        if any(p["f"].endswith(nom + ".jpg") for p in s["photos"]):
            return s, False
        dossier = PHOTOS / s["id"]
        dossier.mkdir(parents=True, exist_ok=True)
        # Réenregistrées sans EXIF : la position exacte ne part pas avec le fichier.
        for suffixe, cote in (("", 1600), ("-mini", 240)):
            copie = image.copy()
            copie.thumbnail((cote, cote))
            copie.save(dossier / f"{nom}{suffixe}.jpg", quality=84, optimize=True)
        s["photos"].append({"f": f"photos/{s['id']}/{nom}.jpg", "lat": round(lat, 5), "lon": round(lon, 5),
                            "d": round(d), "legende": legende})
        s["photos"].sort(key=lambda p: p["d"])
        enregistrer(sorties)
        return s, True


# ---------------------------------------------------------------- carnet d'entretien
def charger_velo():
    velo = json.loads(VELO.read_text("utf8")[len(PREFIXE_VELO):]) if VELO.exists() else {}
    return {"depuis": None, "journal": [], "modeles": {}, "reperes": {}, **velo}


def maintenant():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def noter_velo(m, rang=0):
    """Applique une modification : date d'arrivée du vélo, intervention, modèle d'une pièce ou repère d'usure.
    rang : 0 pour le vélo principal, sinon sa place dans « autres », à partir de 1."""
    def jour(v):
        try:
            d = date.fromisoformat(str(v)[:10])
        except ValueError:
            raise Souci("Cette date est illisible")
        if d > date.today():
            raise Souci("Cette date est dans le futur")
        return str(v)[:16] if re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d", str(v)[:16]) else d.isoformat()

    def piece(v):
        if not re.fullmatch(r"[a-z_]{2,20}", str(v)):
            raise Souci("Pièce inconnue")
        return v

    if not isinstance(m, dict):
        raise Souci("Demande illisible")
    with verrou:
        tout = velo = charger_velo()
        if rang:
            if not 0 < rang <= len(tout.get("autres", [])) or tout["autres"][rang - 1].get("fin"):
                raise Souci("Ce vélo n’a pas de carnet")
            velo = tout["autres"][rang - 1]
            for champ, vide in (("journal", []), ("modeles", {}), ("reperes", {})):
                velo.setdefault(champ, vide)
        if "depuis" in m:
            velo["depuis"] = jour(m["depuis"])[:10]
        if "ajouter" in m:
            a = m["ajouter"]
            if a.get("type") not in ("pose", "soin", "note", "compteur"):
                raise Souci("Intervention inconnue")
            e = {"id": uuid.uuid4().hex[:10], "le": jour(a.get("le")), "type": a["type"], "texte": str(a.get("texte") or "").strip()[:500]}
            if a["type"] == "compteur":
                try:
                    e["km"] = round(float(a.get("km")), 1)
                except (TypeError, ValueError):
                    raise Souci("Ce kilométrage est illisible")
                if not 0 < e["km"] <= 200000:
                    raise Souci("Ce kilométrage est illisible")
            elif a.get("piece"):
                e["piece"] = piece(a["piece"])
            if a["type"] in ("pose", "soin") and "piece" not in e or a["type"] == "note" and not e["texte"]:
                raise Souci("Il manque quelque chose dans cette note")
            velo["journal"].append(e)
        if "retirer" in m:
            velo["journal"] = [e for e in velo["journal"] if e["id"] != m["retirer"]]
        for k, v in (m.get("modeles") or {}).items():
            velo["modeles"][piece(k)] = str(v).strip()[:80]
        for k, v in (m.get("reperes") or {}).items():
            try:
                propre = {u: min(200000, max(1, int(v[u]))) for u in ("km", "mois") if v.get(u)}
            except (TypeError, ValueError, AttributeError):
                raise Souci("Ce repère est illisible")
            velo["reperes"][piece(k)] = {**velo["reperes"].get(k, {}), **propre}
        velo["journal"].sort(key=lambda e: e["le"], reverse=True)
        tout["maj"] = maintenant()  # le carnet le plus récent l'emporte quand on ouvre un fichier
        ecrire(VELO, PREFIXE_VELO + json.dumps(tout, ensure_ascii=False, indent=1))
        return tout


# ---------------------------------------------------------------- Garmin
def garmin(interactif=False):
    try:
        from garminconnect import Garmin
    except ImportError:
        raise Souci("Il manque la bibliothèque Garmin : lance « python3 atelier.py installer »")
    try:
        g = Garmin()
        g.login(JETONS)
        return g
    except Exception as e:
        if not interactif:
            raise Souci("Connexion Garmin à faire une fois dans le terminal : « python3 atelier.py garmin »") from e
    print("Connexion à Garmin Connect. Le mot de passe n'est pas enregistré, seul un jeton l'est.")
    g = Garmin(input("E-mail Garmin : ").strip(), getpass.getpass("Mot de passe : "),
               prompt_mfa=lambda: input("Code reçu par e-mail ou SMS : ").strip())
    g.login(JETONS)
    return g


def telecharger_gpx(g, activite, dire, attentes=(4, 12)):
    """Garmin fabrique le GPX à la demande : pour une longue sortie, il en renvoie parfois un vide au début."""
    for attente in (*attentes, None):
        gpx = g.download_activity(str(activite), dl_fmt=g.ActivityDownloadFormat.GPX)
        if gpx.count(b"<trkpt") > 1:
            return gpx.decode("utf8")
        if attente:
            dire(f"  Garmin prépare la trace, nouvel essai dans {attente} s")
            time.sleep(attente)
    raise Souci("Garmin a renvoyé une trace vide, on réessaiera à la prochaine synchro")


def recuperer(g, dire=print):
    """Télécharge les sorties vélo absentes, de la plus ancienne à la plus récente."""
    if not synchro.acquire(blocking=False):
        raise Souci("Une synchro est déjà en cours")
    try:
        # Les sorties ratées sont notées ici. Tant que le fichier n'existe pas, on relit toute la liste.
        reprises = BRUT / "a_reprendre.json"
        ratees = json.loads(reprises.read_text()) if reprises.exists() else None
        connues = {s["id"]: s for s in charger()}
        dates = [s["date"][:10] for i, s in connues.items() if i.startswith("g")]
        origine = reglages().get("garmin_depuis", "2010-01-01")
        recent = (date.fromisoformat(max(dates)) - timedelta(days=7)).isoformat() if dates else origine
        debut = origine if ratees is None else min([recent, *ratees.values()])
        liste = g.get_activities_by_date(debut, date.today().isoformat(), "cycling", "asc")
        retirees, nouvelles, photos, encore = ignorees(), [], 0, {}
        dire(f"{len(liste)} sorties vélo chez Garmin depuis le {debut}")
        for a in liste:
            cle, jour = f"g{a['activityId']}", (a.get("startTimeLocal") or debut)[:10]
            if cle in retirees or a.get("hasPolyline") is False:  # home-trainer : pas de trace
                continue
            neuve = cle not in connues
            if neuve:
                try:
                    s = creer_sortie(cle, telecharger_gpx(g, a["activityId"], dire), resume=a)
                except (Souci, OSError) as e:
                    encore[cle] = jour
                    dire(f"  {jour}  {a.get('activityName')} : {e}")
                    continue
                nouvelles.append(cle)
                dire(f"  + {s['date'][:10]}  {s['nom']}, {s['km']} km")
                time.sleep(.4)  # on reste poli avec leurs serveurs
            if not neuve and jour < recent:
                continue
            for im in g.get_activity_images(a["activityId"]):
                try:
                    with urllib.request.urlopen(im["url"], timeout=60) as r:
                        photos += ajouter_photo(r.read(), cle)[1]
                except (Souci, OSError, KeyError) as e:
                    dire(f"  photo ignorée : {e}")
        ecrire(reprises, json.dumps(encore))
        return {"nouvelles": nouvelles, "photos": photos, "a_reprendre": len(encore)}
    finally:
        synchro.release()


# ---------------------------------------------------------------- serveur
class Atelier(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ICI), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        # Le relief ne change jamais ; le reste est revalidé pour qu'une modification se voie tout de suite.
        self.send_header("Cache-Control", "max-age=604800" if self.path.startswith(("/fond/relief/", "/photos/"))
                         else "no-cache")
        super().end_headers()

    def repondre(self, donnees, code=200):
        corps = json.dumps(donnees, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)

    def do_GET(self):
        if urlparse(self.path).path == "/api/atelier":
            return self.repondre({"atelier": True})
        super().do_GET()

    def api(self):
        corps = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        # L'en-tête maison empêche un autre site ouvert dans le navigateur d'écrire ici.
        hote = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        if self.headers.get("X-Atelier") != "1" or hote not in ("localhost", "127.0.0.1"):
            return self.repondre({"erreur": "Refusé"}, 403)
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        morceaux = [unquote(m) for m in url.path.strip("/").split("/")]
        try:
            self.repondre(self.agir(self.command, morceaux[1:], q, corps))
        except Souci as e:
            self.repondre({"erreur": str(e)}, 400)
        except Exception as e:
            print("Erreur :", repr(e), file=sys.stderr)
            self.repondre({"erreur": f"Erreur inattendue : {e}"}, 500)

    do_POST = do_PATCH = do_DELETE = api

    def agir(self, verbe, chemin, q, corps):
        match (verbe, *chemin):
            case ("POST", "garmin"):
                return recuperer(garmin())
            case ("POST", "gpx"):
                cle = "x" + hashlib.sha1(corps).hexdigest()[:12]
                return creer_sortie(cle, corps.decode("utf8", "replace"), re.sub(r"\.gpx$", "", q.get("nom", ""), flags=re.I))
            case ("POST", "photo"):
                s, neuve = ajouter_photo(corps, q.get("sortie"))
                return {"sortie": s["id"], "neuve": neuve}
            case ("POST", "velo"):
                return noter_velo(json.loads(corps))
            case ("POST", "velo", rang) if rang.isdigit():
                return noter_velo(json.loads(corps), int(rang))
            case ("PATCH", "sortie", cle):
                modif = json.loads(corps)
                with verrou:
                    sorties = charger()
                    s = self.trouver(sorties, cle)
                    for champ, taille in (("nom", 80), ("note", 4000)):
                        if champ in modif:
                            s[champ] = str(modif[champ]).strip()[:taille]
                            s["maj"] = maintenant()
                    for p in s["photos"]:
                        if p["f"] == modif.get("photo"):
                            p["legende"] = str(modif.get("legende", "")).strip()[:200]
                    enregistrer(sorties)
                return s
            case ("DELETE", "sortie", cle):
                with verrou:
                    sorties = charger()
                    sorties.remove(self.trouver(sorties, cle))
                    enregistrer(sorties)
                    ecrire(BRUT / "retirees.json", json.dumps(sorted(ignorees() | {cle})))
                return {"retiree": cle}
            case ("DELETE", "photo", *reste):
                f = "/".join(reste)
                with verrou:
                    sorties = charger()
                    for s in sorties:
                        s["photos"] = [p for p in s["photos"] if p["f"] != f]
                    enregistrer(sorties)
                return {"retiree": f}
        raise Souci("Demande inconnue")

    @staticmethod
    def trouver(sorties, cle):
        s = next((s for s in sorties if s["id"] == cle), None)
        if not s:
            raise Souci("Cette sortie n'existe plus")
        return s


# ---------------------------------------------------------------- mise en ligne
def exporter(avec_mes_sorties=False):
    """Le site, où chacun ajoute ses propres sorties dans son navigateur. Rien de personnel n'est copié."""
    dest = ICI / "publication"
    dest.mkdir(exist_ok=True)
    for d in ("css", "js", "fond", "photos", "data"):  # le reste du dossier n'est pas touché
        shutil.rmtree(dest / d, ignore_errors=True)
    for d in ("css", "js", "fond"):
        shutil.copytree(ICI / d, dest / d)
    for f in ("index.html", "atelier.html"):
        shutil.copy(ICI / f, dest)
    (dest / "data").mkdir()
    shutil.copy(ICI / "data/demo.js", dest / "data")
    for d in PHOTOS.glob("demo-*"):
        shutil.copytree(d, dest / "photos" / d.name)
    ecrire(dest / "data/sorties.js", en_js([]))
    if avec_mes_sorties:
        return exporter_mes_sorties(dest)
    print("publication/ est prêt : le site seul, sans aucune de tes sorties.")


def exporter_mes_sorties(dest):
    """En plus, mes sorties et mon vélo en lecture seule, les traces coupées autour des zones privées."""
    zones = reglages().get("zones_privees", [])
    sorties, publiees = charger(), []

    def cache(p):
        return any(metres(p, (z["lat"], z["lon"])) < z.get("rayon", 400) for z in zones)

    for s in sorties:
        trace, alt = points(s), decoder(s["alt"]) if "alt" in s else None
        vus = [i for i, p in enumerate(trace) if not cache(p)]
        if len(vus) < 2:
            continue
        coupe = sum(metres(p, q) for p, q in zip(trace[:vus[0]], trace[1:vus[0] + 1]))
        mettre_trace(s, [(*trace[i], alt[i] if alt else None) for i in vus])
        s["photos"] = [{**p, "d": max(0, p["d"] - round(coupe))} for p in s["photos"] if not cache((p["lat"], p["lon"]))]
        for p in s["photos"]:
            for f in (p["f"], p["f"].replace(".jpg", "-mini.jpg")):
                (dest / f).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(ICI / f, dest / f)
        publiees.append(s)
    ecrire(dest / "data/sorties.js", en_js(publiees))
    if VELO.exists():
        shutil.copy(VELO, dest / "data")
    print(f"publication/ est prêt : {len(publiees)} sorties, {len(zones)} zone(s) privée(s) masquée(s).")
    if not zones:
        print("Attention : aucune zone privée dans reglages.json, le départ de tes sorties sera visible.")


def installer():
    subprocess.run([sys.executable, "-m", "pip", "install", "--upgrade", "--target", str(LIBS),
                    "garminconnect", "pillow", "pillow-heif"], check=True)
    print("C'est installé. Étape suivante : python3 atelier.py garmin")


def essayer(port=8020):
    """Le site publié, servi sans l'atelier : ce que verra un ami. Ses données restent à part, l'adresse n'est pas la même."""
    exporter()

    class Site(SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(ICI / "publication"), **k)

        def log_message(self, *a):
            pass

        def end_headers(self):
            self.send_header("Cache-Control", "no-cache")
            super().end_headers()

    try:
        serveur = ThreadingHTTPServer(("127.0.0.1", port), Site)
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise
        raise Souci(f"Le port {port} est déjà pris, sans doute par un essai encore ouvert")
    print(f"Le site vu par un ami : http://localhost:{port}/  (Ctrl+C pour arrêter)")
    if "--sans-navigateur" not in sys.argv:
        webbrowser.open(f"http://localhost:{port}/")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nEssai arrêté.")


def deja_ouvert(adresse):
    """Est-ce bien un atelier qui répond à cette adresse ?"""
    try:
        with urllib.request.urlopen(adresse + "api/atelier", timeout=3) as r:
            return json.load(r).get("atelier") is True
    except (OSError, ValueError, AttributeError):
        return False


def servir(port=8017):
    adresse = f"http://localhost:{port}/"
    try:
        serveur = ThreadingHTTPServer(("127.0.0.1", port), Atelier)
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise
        if not deja_ouvert(adresse):
            raise Souci(f"Un autre programme occupe déjà le port {port}")
        print(f"L'atelier tourne déjà dans une autre fenêtre : {adresse}")
        if "--sans-navigateur" not in sys.argv:
            webbrowser.open(adresse)
        return
    print(f"Carte ouverte sur {adresse}  (Ctrl+C pour arrêter)")
    if "--sans-navigateur" not in sys.argv:
        webbrowser.open(adresse)
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nAtelier arrêté.")


if __name__ == "__main__":
    action = next((a for a in sys.argv[1:] if not a.startswith("-")), "")
    try:
        if action == "installer":
            installer()
        elif action == "garmin":
            r = recuperer(garmin(interactif=True))
            print(f"{len(r['nouvelles'])} nouvelle(s) sortie(s), {r['photos']} photo(s), {r['a_reprendre']} à reprendre plus tard.")
        elif action == "exporter":
            exporter("--avec-mes-sorties" in sys.argv)
        elif action == "essayer":
            essayer()
        elif action:
            print(__doc__)
        else:
            servir()
    except Souci as e:
        sys.exit(str(e))
