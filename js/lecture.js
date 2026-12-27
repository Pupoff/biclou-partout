/* Lit des sorties dans le navigateur : GPX, FIT, TCX, et les archives zip de Garmin, Strava ou Suunto.
   Mêmes calculs que atelier.py : la carte est la même, que la trace passe par ici ou par Python. */
const Lecture = (() => {
  class Souci extends Error {}
  const AUTRE = /run|walk|hik|swim|ski|snow|yoga|paragl|row|strength|fitness|course|marche|rando|natation/i, VELO = [2, 21]; // FIT : 2 = vélo, 21 = vélo électrique
  const metres = (a, b) => Geo.metres([a[1], a[0]], [b[1], b[0]]); // ici un point est [lat, lon, altitude, heure]

  /* ---- Formats ---- */
  const nombre = t => t === undefined || t === null || t.trim() === '' || isNaN(t) ? null : +t, heure = t => { const v = Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(t = (t || '').trim()) ? t : t + 'Z') / 1000; return isNaN(v) ? null : v; };
  function xml(texte) {
    const d = new DOMParser().parseFromString(texte, 'application/xml'), tous = (e, n) => [...e.getElementsByTagNameNS('*', n)], un = (e, n) => { for (const c of e.children) if (c.localName === n) return c.textContent; };
    if (d.getElementsByTagName('parsererror').length) throw new Souci('Fichier illisible');
    const tcx = tous(d, 'Activity')[0];
    if (tcx) return { sport: tcx.getAttribute('Sport'), pts: tous(d, 'Trackpoint').flatMap(p => { const q = tous(p, 'Position')[0]; return q ? [[+un(q, 'LatitudeDegrees'), +un(q, 'LongitudeDegrees'), nombre(un(p, 'AltitudeMeters')), heure(un(p, 'Time'))]] : []; }) };
    const trk = tous(d, 'trk'), pts = tous(d, 'trkpt');
    return { nom: trk.map(t => (un(t, 'name') || '').trim()).find(Boolean), sport: trk.map(t => un(t, 'type')).find(Boolean), pts: (pts.length ? pts : tous(d, 'rtept')).map(p => [+p.getAttribute('lat'), +p.getAttribute('lon'), nombre(un(p, 'ele')), heure(un(p, 'time'))]) };
  }

  const LIRE = { 1: ['getInt8', 1], 3: ['getInt16', 2], 4: ['getUint16', 2], 5: ['getInt32', 4], 6: ['getUint32', 4], 8: ['getFloat32', 4], 9: ['getFloat64', 8], 11: ['getUint16', 2], 12: ['getUint32', 4] }, VIDE = { 3: 0x7fff, 4: 0xffff, 5: 0x7fffffff, 6: 0xffffffff, 11: 0, 12: 0 };
  function fit(octets) {
    const v = new DataView(octets); if (octets.byteLength < 14 || v.getUint32(8) !== 0x2e464954) throw new Souci('Fichier illisible');
    const defs = [], pts = [], seances = []; let i = v.getUint8(0), nature = null, t = 0, decal; const fin = Math.min(octets.byteLength, i + v.getUint32(4, true));
    while (i < fin) {
      const e = v.getUint8(i++), compact = e & 128, n = compact ? e >> 5 & 3 : e & 15;
      if (!compact && e & 64) {
        const petit = !v.getUint8(i + 1), d = { petit, num: v.getUint16(i + 2, petit), champs: [], reste: 0 }, k = v.getUint8(i + 4); i += 5;
        for (let q = 0; q < k; q++, i += 3) d.champs.push([v.getUint8(i), v.getUint8(i + 1), v.getUint8(i + 2) & 31]);
        if (e & 32) { const m = v.getUint8(i++); for (let q = 0; q < m; q++, i += 3) d.reste += v.getUint8(i + 1); }
        defs[n] = d; continue;
      }
      const d = defs[n]; if (!d) throw new Souci('Fichier illisible'); const m = {}, utile = [0, 18, 20, 34].includes(d.num);
      for (const [f, taille, type] of d.champs) { if (utile || f === 253) { const [lire, w] = LIRE[type] || ['getUint8', 1]; if (type !== 7 && w <= taille && i + w <= octets.byteLength) { const x = v[lire](i, d.petit); if (x !== (VIDE[type] ?? 255)) m[f] = x; } } i += taille; }
      i += d.reste; if (compact) { const o = e & 31; t = t - t % 32 + o + (o < t % 32 ? 32 : 0); } else if (m[253]) t = m[253];
      if (d.num === 0) nature ??= m[0]; else if (d.num === 18) seances.push(m); else if (d.num === 34 && m[5] && Math.abs(m[5] - m[253]) < 54e3) decal = Math.round((m[5] - m[253]) / 900) * 900;
      else if (d.num === 20 && m[0] !== undefined && m[1] !== undefined && (m[0] || m[1])) { const a = m[78] ?? m[2], k = 180 / 2 ** 31; pts.push([m[0] * k, m[1] * k, a === undefined ? null : a / 5 - 500, t + 631065600]); }
    }
    if (nature !== null && nature !== 4) return null; // sommeil, réglages… : pas une activité
    const s = seances.find(s => VELO.includes(s[5])) || seances[0] || {}, debut = s[2] ? s[2] + 631065600 : null;
    return { sport: !s[5] || VELO.includes(s[5]) ? '' : 'running', debut, decal, km: s[9] / 100, dplus: s[22], duree: s[8] / 1000, pts: seances.length > 1 && debut ? pts.filter(p => p[3] >= debut - 1 && p[3] <= debut + (s[7] || 0) / 1000 + 1) : pts };
  }

  /* ---- Archives ---- */
  const detendre = (blob, mode) => new Response(blob.stream().pipeThrough(new DecompressionStream(mode))).blob();
  async function zip(blob) {
    const bout = Math.max(0, blob.size - 65557), q = new DataView(await blob.slice(bout).arrayBuffer()); let i = q.byteLength - 22; while (i >= 0 && q.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) throw new Souci('Archive illisible'); const debut = q.getUint32(i + 16, true); if (debut === 0xffffffff) throw new Souci('Archive de plus de 4 Go : décompresse-la et dépose les fichiers');
    const v = new DataView(await blob.slice(debut, debut + q.getUint32(i + 12, true)).arrayBuffer()), l = [], dit = new TextDecoder();
    for (let k = 0; k + 46 <= v.byteLength && v.getUint32(k, true) === 0x02014b50;) {
      const n = v.getUint16(k + 28, true), ou = v.getUint32(k + 42, true), taille = v.getUint32(k + 20, true), mode = v.getUint16(k + 10, true);
      l.push({ nom: dit.decode(new Uint8Array(v.buffer, k + 46, n)), async lire() { const e = new DataView(await blob.slice(ou, ou + 30).arrayBuffer()), d = ou + 30 + e.getUint16(26, true) + e.getUint16(28, true), b = blob.slice(d, d + taille); return mode === 8 ? detendre(b, 'deflate-raw') : b; } });
      k += 46 + n + v.getUint16(k + 30, true) + v.getUint16(k + 32, true);
    }
    return l.filter(e => !/^__MACOSX|\/$/.test(e.nom));
  }
  /* Strava range les noms des sorties à part, dans activities.csv */
  function noms(csv) {
    const l = [[]]; let c = '', dans = false; const pose = () => { l.at(-1).push(c); c = ''; };
    for (let i = 0; i < csv.length; i++) { const x = csv[i]; if (dans) x !== '"' ? c += x : csv[i + 1] === '"' ? (c += x, i++) : dans = false; else if (x === '"') dans = true; else if (x === ',') pose(); else if (x === '\n') { pose(); l.push([]); } else if (x !== '\r') c += x; }
    pose(); const n = l[0].findIndex(t => /activity name|nom de l.activité/i.test(t)), r = new Map(); for (const e of l) { const f = e.find(t => /^activities\/./.test(t)); if (f && e[n < 0 ? 2 : n]) r.set(f, e[n < 0 ? 2 : n].trim()); } return r;
  }

  /* ---- De la trace à la sortie ---- */
  function denivele(pts) { let haut = 0, ref = null; for (const p of pts) { const a = p[2]; if (a === null) continue; if (ref === null || a < ref) ref = a; else if (a - ref > 3) { haut += a - ref; ref = a; } } return haut; }
  /* Douglas-Peucker en 3D : la trace et le profil restent à 4 m près */
  function simplifier(pts, tol = 4) {
    const n = pts.length, k = Math.cos(pts[0][0] * Geo.RAD) * 111320, X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n), garde = new Uint8Array(n), pile = [[0, n - 1]]; garde[0] = garde[n - 1] = 1;
    pts.forEach((p, i) => { X[i] = (p[1] - pts[0][1]) * k; Y[i] = (p[0] - pts[0][0]) * 110574; Z[i] = p[2] || 0; });
    while (pile.length) {
      const [a, b] = pile.pop(), dx = X[b] - X[a], dy = Y[b] - Y[a], dz = Z[b] - Z[a], l = dx * dx + dy * dy + dz * dz; let pire = tol * tol, qui = 0;
      for (let i = a + 1; i < b; i++) { const ux = X[i] - X[a], uy = Y[i] - Y[a], uz = Z[i] - Z[a], t = l ? Math.max(0, Math.min(1, (ux * dx + uy * dy + uz * dz) / l)) : 0, d = (ux - t * dx) ** 2 + (uy - t * dy) ** 2 + (uz - t * dz) ** 2; if (d > pire) { pire = d; qui = i; } }
      if (qui) { garde[qui] = 1; pile.push([a, qui], [qui, b]); }
    }
    return pts.filter((p, i) => garde[i]);
  }
  function coder(valeurs) { let t = '', avant = 0; for (const v of valeurs) { let e = v - avant; avant = v; e = e < 0 ? ~(e << 1) : e << 1; while (e >= 32) { t += String.fromCharCode((32 | e & 31) + 63); e >>= 5; } t += String.fromCharCode(e + 63); } return t; }
  const mettreTrace = (s, pts) => { s.lat = coder(pts.map(p => Math.round(p[0] * 1e5))); s.lon = coder(pts.map(p => Math.round(p[1] * 1e5))); delete s.alt; if (pts.every(p => p[2] !== null)) s.alt = coder(pts.map(p => Math.round(p[2]))); return s; };
  /* L'heure du lieu si la montre l'a notée, sinon celle de ce navigateur */
  const locale = (t, decal) => new Date((t + (decal ?? -new Date(t * 1000).getTimezoneOffset() * 60)) * 1000).toISOString().slice(0, 16);
  const moment = d => { const h = +d.slice(11, 13), j = new Date(d.slice(0, 10) + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long' }); return j[0].toUpperCase() + j.slice(1) + (h < 5 || h > 21 ? ' de nuit' : h < 12 ? ' matin' : h < 18 ? ' après-midi' : ' soir'); };
  function creer(id, r, nom) {
    let pts = r.pts.filter(p => Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180), a = pts.find(p => p[2] !== null)?.[2] ?? null; if (pts.length < 2) return null;
    if (a !== null) pts = pts.map(p => [p[0], p[1], a = p[2] ?? a, p[3]]); // quelques altitudes manquantes : on prolonge la précédente
    let long = 0, t0 = null, t1 = null; pts.forEach((p, i) => { if (i) long += metres(pts[i - 1], p); if (p[3]) { t0 ??= p[3]; t1 = p[3]; } });
    const date = locale(r.debut || t0 || Date.now() / 1000, r.decal);
    return mettreTrace({ id, nom: (r.nom || nom || moment(date)).slice(0, 80), date, km: Math.round((r.km || long) / 100) / 10, dplus: Math.round(r.dplus ?? denivele(pts)), duree: Math.round(r.duree || (t0 ? t1 - t0 : 0)), photos: [] }, simplifier(pts));
  }
  async function cle(octets) { return 'x' + [...new Uint8Array(await crypto.subtle.digest('SHA-1', octets))].slice(0, 6).map(o => o.toString(16).padStart(2, '0')).join(''); }

  /* Rend au fur et à mesure { sortie } ou { ecart: 'sport' | 'trace' | 'illisible', mot } */
  async function* sorties(fichiers) {
    const pile = [...fichiers].map(f => ({ nom: f.name, lire: async () => f })).reverse();
    while (pile.length) {
      const { nom, titre, lire } = pile.pop(), ext = nom.toLowerCase().match(/\.(gpx|fit|tcx|zip)(\.gz)?$/); if (!ext) { if (!nom.includes('/')) yield { ecart: 'illisible', mot: `Format non pris en charge : ${nom}` }; continue; }
      try {
        let b = await lire(); if (ext[2]) b = await detendre(b, 'gzip');
        if (ext[1] === 'zip') {
          const l = await zip(b), base = n => n.replace(/\.\w+(\.gz)?$/, ''), fits = new Set(l.filter(e => /\.fit(\.gz)?$/i.test(e.nom)).map(e => base(e.nom))), index = l.find(e => /(^|\/)activities\.csv$/.test(e.nom)), n = index ? noms(await (await index.lire()).text()) : new Map();
          /* Suunto donne chaque activité en GPX et en FIT : le FIT suffit */
          for (const e of l.reverse()) if (/\.(gpx|fit|tcx|zip)(\.gz)?$/i.test(e.nom) && !(/\.gpx$/i.test(e.nom) && fits.has(base(e.nom)))) pile.push({ ...e, nom: '/' + e.nom, titre: n.get(e.nom) });
          continue;
        }
        if (AUTRE.test(nom.match(/\d-([a-z_]+)\.\w+$/)?.[1] || '')) { yield { ecart: 'sport' }; continue; } // Suunto : le sport est dans le nom du fichier
        const o = await b.arrayBuffer(), r = ext[1] === 'fit' ? fit(o) : xml(new TextDecoder().decode(o)); if (!r) continue;
        if (r.sport && AUTRE.test(r.sport)) { yield { ecart: 'sport' }; continue; }
        if (nom.includes('/') && r.pts.length && !r.pts.some(p => p[3])) continue; // un itinéraire prévu, pas une sortie
        const simple = nom.includes('/') || ext[1] !== 'gpx' ? '' : nom.replace(/\.\w+(\.gz)?$/, ''), s = creer(await cle(o), titre ? { ...r, nom: titre } : r, simple); yield s ? { sortie: s } : { ecart: 'trace' };
      } catch (e) { yield { ecart: 'illisible', mot: e instanceof Souci ? e.message : 'Fichier illisible' }; }
      await new Promise(f => setTimeout(f)); // laisse la page respirer entre deux fichiers
    }
  }
  return { sorties, mettreTrace, metres };
})();
