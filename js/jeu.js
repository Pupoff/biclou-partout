/* Le jeu. Rien n'est enregistré : cases, cols et coffres se recalculent à partir des sorties. */
const Jeu = (() => {
  const Z = 14, N = 2 ** Z, cle = (x, y) => x * N + y, xy = k => [Math.floor(k / N), k % N];
  const COLS = window.COLS || [], RA = window.CONTOURS.rhoneAlpes, FR = window.CONTOURS.france;

  const dedans = (lon, lat, a) => {
    let d = false;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) if ((a[i][1] > lat) !== (a[j][1] > lat) && lon < (a[j][0] - a[i][0]) * (lat - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
    return d;
  };

  /* Les cases de Rhône-Alpes (environ 1,7 km de côté), ligne par ligne */
  const REGION = (() => {
    const s = new Set(), p = RA.map(q => Geo.merc(q[0], q[1]).map(v => v * N)), ys = p.map(q => q[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const t = y + .5, x = [];
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > t) !== (p[j][1] > t)) x.push((p[j][0] - p[i][0]) * (t - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]);
      x.sort((a, b) => a - b);
      for (let i = 0; i + 1 < x.length; i += 2) for (let c = Math.ceil(x[i] - .5); c + .5 < x[i + 1]; c++) s.add(cle(c, y));
    }
    return s;
  })();

  function casesDe(s) {
    const r = new Set();
    for (let i = 1; i < s.c.length; i++) {
      const x = s.m[i * 2 - 2] * N, y = s.m[i * 2 - 1] * N, dx = s.m[i * 2] * N - x, dy = s.m[i * 2 + 1] * N - y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .1));
      for (let k = 0; k <= n; k++) r.add(cle(Math.floor(x + dx * k / n), Math.floor(y + dy * k / n)));
    }
    return r;
  }

  /* Le plus grand carré plein, façon « max square » des chasseurs de cases */
  function carreMax(set) {
    const t = new Map(); let best = { n: 0 };
    for (const k of [...set].sort((a, b) => a - b)) {
      const v = 1 + Math.min(t.get(k - N) || 0, t.get(k - 1) || 0, t.get(k - N - 1) || 0); t.set(k, v);
      if (v > best.n) { const [x, y] = xy(k); best = { n: v, x: x - v + 1, y: y - v + 1 }; }
    }
    return best;
  }

  /* Cols franchis : la trace passe à moins de 120 m */
  const PAS = .02, grille = new Map();
  COLS.forEach((c, i) => { const k = Math.floor(c[1] / PAS) + ':' + Math.floor(c[2] / PAS); grille.has(k) ? grille.get(k).push(i) : grille.set(k, [i]); });
  function colsDe(s) {
    const vus = new Map();
    for (let i = 1; i < s.c.length; i++) {
      const a = s.c[i - 1], b = s.c[i], kx = 111320 * Math.cos(a[1] * Geo.RAD), ky = 110574;
      const f = (u, v, w) => { const r = []; for (let q = Math.floor((Math.min(u, v) - w) / PAS); q <= Math.floor((Math.max(u, v) + w) / PAS); q++) r.push(q); return r; };
      for (const gx of f(a[0], b[0], .0016)) for (const gy of f(a[1], b[1], .0011)) for (const j of grille.get(gx + ':' + gy) || []) {
        const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky, ux = (COLS[j][1] - a[0]) * kx, uy = (COLS[j][2] - a[1]) * ky;
        const t = Geo.clamp((ux * dx + uy * dy) / (dx * dx + dy * dy || 1), 0, 1), e = Math.hypot(ux - t * dx, uy - t * dy);
        if (e < 120 && !(vus.get(j)?.e <= e)) vus.set(j, { e, i: j, nom: COLS[j][0], ele: COLS[j][3], lon: COLS[j][1], lat: COLS[j][2], d: s.cum[i - 1] + t * (s.cum[i] - s.cum[i - 1]) });
      }
    }
    return [...vus.values()].sort((x, y) => x.d - y.d);
  }

  /* Coffres : trois par semaine, tirés au sort autour de ce qui était déjà découvert le lundi matin.
     Même semaine + mêmes sorties = mêmes coffres, pour toi comme pour tes amis. */
  const lundi = d => { const j = new Date(d.slice(0, 10) + 'T12:00:00Z'); j.setUTCDate(j.getUTCDate() - (j.getUTCDay() + 6) % 7); return j.toISOString().slice(0, 10); };
  const hasard = g => { let h = 2166136261; for (const c of g) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
  function coffresDe(semaine, liste, vues, pris) {
    if (!liste.length) return [];
    const r = hasard(semaine), out = [];
    for (const [type, a, b] of [['Tout près', 1, 2], ['Détour', 4, 8]]) for (let e = 0; e < 300; e++) {
      const [x, y] = xy(liste[Math.floor(r() * liste.length)]), t = r() * 2 * Math.PI, d = a + r() * (b - a), X = Math.round(x + Math.cos(t) * d), Y = Math.round(y + Math.sin(t) * d);
      if (vues.has(cle(X, Y))) continue;
      const [lon, lat] = Geo.demerc((X + .5) / N, (Y + .5) / N);
      if (!FR.some(f => dedans(lon, lat, f))) continue;
      out.push({ type, k: cle(X, Y), lon, lat }); break;
    }
    for (let e = 0; e < 60; e++) {
      const [x, y] = xy(liste[Math.floor(r() * liste.length)]), o = Geo.demerc(x / N, y / N);
      const i = COLS.reduce((m, c, i) => { if (!c[3] || pris.has(i)) return m; const d = Math.abs(c[1] - o[0]) * .7 + Math.abs(c[2] - o[1]); return d < m.d ? { d, i } : m; }, { d: .6, i: -1 }).i;
      if (i >= 0) { out.push({ type: 'Sommet', col: i, nom: COLS[i][0], ele: COLS[i][3], lon: COLS[i][1], lat: COLS[i][2] }); break; }
    }
    return out;
  }

  /* Rejoue toute l'histoire, de la première sortie à aujourd'hui */
  function calculer(sorties, aujourdhui = new Date().toISOString()) {
    const vues = new Set(), liste = [], pris = new Map(), ordre = [...sorties].sort((a, b) => a.date < b.date ? -1 : 1);
    let ouverts = 0, semaine = null, coffres = [];
    for (const s of ordre) {
      if (lundi(s.date) !== semaine) { semaine = lundi(s.date); coffres = coffresDe(semaine, liste, vues, pris); }
      s.cases ??= casesDe(s); s.cols ??= colsDe(s); s.neuves = 0; s.premiers = []; s.coffres = 0;
      for (const c of coffres) if (!c.ouvert && (c.col === undefined ? s.cases.has(c.k) : s.cols.some(q => q.i === c.col))) { c.ouvert = s; s.coffres++; ouverts++; }
      for (const k of s.cases) if (!vues.has(k)) { vues.add(k); liste.push(k); s.neuves++; }
      for (const c of s.cols) if (!pris.has(c.i)) { pris.set(c.i, s); s.premiers.push(c); }
    }
    if (lundi(aujourdhui) !== semaine) coffres = coffresDe(lundi(aujourdhui), liste, vues, pris);
    let reg = 0; for (const k of vues) if (REGION.has(k)) reg++;
    const h = [...pris.keys()].map(i => COLS[i][3]);
    return { vues, pris, coffres, ouverts, carre: carreMax(vues), region: reg / REGION.size * 100, km: sorties.reduce((t, s) => t + s.km, 0), dplus: sorties.reduce((t, s) => t + (s.dplus || 0), 0), plusHaut: Math.max(0, ...h), hauts: h.filter(e => e >= 2000).length };
  }

  const carre = (x, y, n = 1) => { const [w, h] = Geo.demerc(x / N, y / N), [e, s] = Geo.demerc((x + n) / N, (y + n) / N); return [[[w, h], [e, h], [e, s], [w, s], [w, h]]]; };
  return { calculer, carre, xy, COLS };
})();
