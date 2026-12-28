/* La carte : un seul monde, du pays à la rue. Le relief est vrai partout ; seule son exagération
   change avec le zoom, en continu. Le brouillard est un calque, qui se resserre sur les traces. */
const Carte = (() => {
  const { clamp, lisse } = Geo, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const exag = z => clamp(1.3 * 2 ** ((12.5 - z) * .55), 1.3, 20);

  const EUROPE = [[-26, 30], [34, 62]];

  /* ---- Relief : embarqué pour les vues larges (instantané), Mapterhorn pour le détail ---- */
  const LOCAL = new Set(location.protocol === 'file:' ? [] : window.RELIEF_LOCAL); // un double-clic sur index.html n'a pas le droit de lire ces fichiers
  const mer = c => { const o = new OffscreenCanvas(c, c), g = o.getContext('2d'); g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, c, c); return createImageBitmap(o); }; // altitude 0 : en pleine mer, la tuile n'existe pas
  /* Les carreaux du réseau : six à la fois, le dernier demandé d'abord ; ceux que la vue a quittés attendent qu'elle revienne */
  const recus = new Map(), demandes = new Map(), provisoires = new Set(); let encours = 0, vueSur = () => true, rafraichir = () => {};
  const lire = async u => { const r = await fetch(u); if (r.status === 404) return null; if (!r.ok) throw new Error('relief ' + r.status); return r.arrayBuffer(); };
  const suivant = () => {
    for (const [t, v] of [...demandes].reverse()) {
      if (encours >= 6) return; if (v.parti) continue;
      if (v.libre && !vueSur(t)) { demandes.delete(t); v.non(new Error('hors de la vue')); continue; }
      v.parti = true; encours++;
      lire(`https://tiles.mapterhorn.com/${t}.webp`).then(d => { recus.set(t, d); if (recus.size > 250) recus.delete(recus.keys().next().value); v.oui(d); if (provisoires.delete(t)) rafraichir(t); }, v.non).finally(() => { demandes.delete(t); encours--; suivant(); });
    }
  };
  const demander = (t, libre) => { let v = demandes.get(t); if (!v) { v = {}; v.p = new Promise((oui, non) => Object.assign(v, { oui, non })); v.p.catch(() => {}); } else if (!v.parti) demandes.delete(t); v.libre = libre; demandes.set(t, v); suivant(); return v; };
  /* En attendant un carreau, on agrandit celui, plus grossier, qui est embarqué : la carte n'a jamais de trou */
  const altitudes = new Map();
  const grossier = async t => {
    const [z, x, y] = t.split('/').map(Number); let k = 1; while (k <= 5 && !LOCAL.has(`${z - k}/${x >> k}/${y >> k}`)) k++; if (k > 5) return null;
    const a = `${z - k}/${x >> k}/${y >> k}`;
    if (!altitudes.has(a)) { if (altitudes.size > 40) altitudes.delete(altitudes.keys().next().value); altitudes.set(a, lire(`fond/relief/${a}.webp`).then(d => createImageBitmap(new Blob([d]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(b => { const g = new OffscreenCanvas(256, 256).getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536); for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] - 32768; return h; })); }
    /* Courbe lisse (spline cubique), d'abord en ligne puis en colonne ; au bord, on prolonge la pente pour que les voisins se raccordent */
    const h = await altitudes.get(a), N = z > 10 ? 512 : 256, im = new ImageData(N, N), d = im.data, e = 256 / N / 2 ** k, L = 256 / 2 ** k + 4, ox = (x % 2 ** k) * 256 / 2 ** k, oy = (y % 2 ** k) * 256 / 2 ** k;
    const bord = (f, i) => i < 0 ? f(0) + i * (f(1) - f(0)) : i > 255 ? f(255) + (i - 255) * (f(255) - f(254)) : f(i), rang = new Float32Array(N * L), poids = new Float32Array(N * 4), pied = new Int32Array(N);
    for (let i = 0; i < N; i++) { const u = (i + .5) * e - .5, u0 = Math.floor(u), f = u - u0, g = 1 - f; pied[i] = u0 - 1; poids.set([g * g * g / 6, (3 * f * f * f - 6 * f * f + 4) / 6, (3 * g * g * g - 6 * g * g + 4) / 6, f * f * f / 6], i * 4); }
    const ligne = new Float32Array(L); for (let j = 0; j < L; j++) {
      for (let i = 0; i < L; i++) ligne[i] = bord(q => bord(r => h[r * 256 + q], oy + j - 2), ox + i - 2);
      for (let i = 0; i < N; i++) { const o = pied[i] + 2, w = i * 4; rang[j * N + i] = ligne[o] * poids[w] + ligne[o + 1] * poids[w + 1] + ligne[o + 2] * poids[w + 2] + ligne[o + 3] * poids[w + 3]; }
    }
    for (let j = 0; j < N; j++) {
      const o = (pied[j] + 2) * N, w = j * 4, a0 = poids[w], a1 = poids[w + 1], a2 = poids[w + 2], a3 = poids[w + 3];
      for (let i = 0; i < N; i++) { const m = Math.max(0, rang[o + i] * a0 + rang[o + N + i] * a1 + rang[o + 2 * N + i] * a2 + rang[o + 3 * N + i] * a3) + 32768, q = (j * N + i) * 4; d[q] = m >> 8; d[q + 1] = m & 255; d[q + 2] = (m - Math.floor(m)) * 256; d[q + 3] = 255; }
    }
    return createImageBitmap(im, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  };
  maplibregl.addProtocol('relief', async ({ url }, ctl) => {
    const t = url.slice(9), z = parseInt(t); if (LOCAL.has(t)) try { return { data: await lire(`fond/relief/${t}.webp`) }; } catch {}
    /* Jusqu'au zoom 10, tout est en 256 px comme le relief embarqué : deux voisines doivent avoir la même taille */
    const fin = async d => ({ data: !d ? await mer(z > 10 ? 512 : 256) : z > 10 ? d.slice(0) : await createImageBitmap(new Blob([d]), { resizeWidth: 256, resizeHeight: 256, resizeQuality: 'pixelated', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }) });
    if (recus.has(t)) return fin(recus.get(t));
    const v = demander(t); ctl.signal.addEventListener('abort', () => { v.libre = true; }); const vite = await Promise.race([v.p, new Promise(r => setTimeout(r, 250, 'lent'))]); if (vite !== 'lent') return fin(vite);
    const g = await grossier(t).catch(() => null); if (recus.has(t)) return fin(recus.get(t)); if (!g) return fin(await v.p);
    v.libre = true; provisoires.add(t); return { data: g };
  });

  /* Le brouillard se calcule ici : il n'attend pas derrière les carreaux qui arrivent du réseau (16 à la fois par défaut) */
  maplibregl.setMaxParallelImageRequests(64);

  /* ---- Brouillard : dessiné à la demande, tuile par tuile, donc net à tous les zooms ---- */
  const T = 256, RAYON = 600;
  const bruit = (() => {
    const h = (x, y, p) => { const v = Math.sin(((x % p + p) % p) * 127.1 + ((y % p + p) % p) * 311.7 + p * 17.3) * 43758.5453; return v - Math.floor(v); }, out = new Float32Array(T * T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      let v = 0, w = .5;
      for (let p = 4; p <= 32; p *= 2) { const X = x / T * p, Y = y / T * p, i = Math.floor(X), j = Math.floor(Y), u = lisse(0, 1, X - i), q = lisse(0, 1, Y - j); v += w * ((h(i, j, p) * (1 - u) + h(i + 1, j, p) * u) * (1 - q) + (h(i, j + 1, p) * (1 - u) + h(i + 1, j + 1, p) * u) * q); w *= .5; }
      out[y * T + x] = clamp((v / .94 - .22) * 1.8, 0, 1);
    }
    return out;
  })();
  /* Vue large : la mer se lit dans le relief embarqué (altitude 0), pas besoin d'attendre les tuiles d'eau */
  const terres = new Map();
  const terre = async t => {
    if (!LOCAL.has(t)) return null;
    if (!terres.has(t)) terres.set(t, fetch(`fond/relief/${t}.webp`).then(r => r.blob()).then(b => createImageBitmap(b, { colorSpaceConversion: 'none' })).then(b => { const c = new OffscreenCanvas(T, T).getContext('2d'); c.drawImage(b, 0, 0); const d = c.getImageData(0, 0, T, T).data, o = new Uint8Array(T * T); for (let i = 0; i < T * T; i++) o[i] = d[i * 4] * 256 + d[i * 4 + 1] > 32768 ? 1 : 0; return o; }).catch(() => null));
    return terres.get(t);
  };
  /* Flou rapide (deux moyennes glissantes de rayon r, en ligne puis en colonne) : un bord en pente douce reste lisse même quand un carreau est étiré */
  const flouter = (a, n, r) => { const l = new Float32Array(n), w = 2 * r + 1; for (const [pas, saut] of [[1, n], [n, 1]]) for (let k = 0; k < n; k++) for (let f = 0; f < 2; f++) { const o = k * saut; let s = 0; for (let i = 0; i < n; i++) l[i] = a[o + i * pas]; for (let i = -r; i < n; i++) { if (i + r < n) s += l[i + r]; if (i - r - 1 >= 0) s -= l[i - r - 1]; if (i >= 0) a[o + i * pas] = s / w; } } };
  let pistes = [], coupe = null, version = 0;
  const URL_BRUME = () => [`brume://{z}/{x}/{y}/${version}`];
  maplibregl.addProtocol('brume', async ({ url }) => {
    const [z, x, y] = url.slice(8).split('/').map(Number), n = 2 ** z, e = T * n, mpp = 27838000 / (512 * n), R = Math.max(RAYON, 26 * mpp) / mpp * T / 512, X = x / n, Y = y / n, M = R * 1.6 / e;
    const l = Math.max(2, Math.round(R * .3)), P = 2 * l, C = T + 2 * P, cv = new OffscreenCanvas(C, C), c = cv.getContext('2d', { willReadFrequently: true });
    let vu = false; c.translate(P, P); c.beginPath();
    for (const s of pistes) {
      const b = s.mbox; if (b[2] < X - M || b[0] > X + 1 / n + M || b[3] < Y - M || b[1] > Y + 1 / n + M) continue;
      const fin = coupe?.s === s ? coupe.i + 1 : s.c.length; let lx, ly; vu = true;
      for (let i = 0; i < fin; i++) { const px = (s.m[i * 2] - X) * e, py = (s.m[i * 2 + 1] - Y) * e; if (!i) c.moveTo(px, py); else if (i === fin - 1 || Math.abs(px - lx) + Math.abs(py - ly) > 1.5) c.lineTo(px, py); else continue; lx = px; ly = py; }
      if (fin === 1) c.lineTo(lx + .01, ly);
    }
    let pas = null; if (vu) { c.lineCap = c.lineJoin = 'round'; c.lineWidth = 1.9 * R; c.stroke(); const q = c.getImageData(0, 0, C, C).data; pas = new Float32Array(C * C); for (let i = 0; i < C * C; i++) pas[i] = q[i * 4 + 3] / 255; flouter(pas, C, l); }
    const im = new ImageData(T, T), d = im.data, sol = z < 8 ? await terre(`${z}/${x}/${y}`) : null;
    for (let i = 0; i < T * T; i++) {
      if (sol && !sol[i]) continue;
      const b = bruit[i], a = pas ? lisse(.3, .62, 1 - pas[((i / T | 0) + P) * C + i % T + P] + (b - .5) * .42) : 1, t = clamp(.48 + (1 - a) * (b * .75 + .3), 0, 1); // uni au large, cotonneux au bord : les carreaux de zooms différents se raccordent
      d[i * 4] = 150 + 92 * t; d[i * 4 + 1] = 176 + 71 * t; d[i * 4 + 2] = 214 + 38 * t; d[i * 4 + 3] = 230 * a;
    }
    return { data: await createImageBitmap(im) };
  });

  /* ---- Style ---- */
  const cls = (...c) => ['in', ['get', 'class'], ['literal', c]], nom = ['coalesce', ['get', 'name:fr'], ['get', 'name']], z = (...v) => ['interpolate', ['linear'], ['zoom'], ...v], zx = (...v) => ['interpolate', ['exponential', 1.7], ['zoom'], ...v];
  const ROUTES = cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'), GRANDES = cls('motorway', 'trunk', 'primary'), rond = { 'line-join': 'round', 'line-cap': 'round' }, PONT = ['==', ['get', 'brunnel'], 'bridge'], SANS_TUNNEL = ['!=', ['get', 'brunnel'], 'tunnel'];
  const police = g => ['Noto Sans ' + (g ? 'Bold' : 'Regular')], halo = { 'text-color': '#22304a', 'text-halo-color': '#fff', 'text-halo-width': 1.8 };
  const EAU = '#35b1ea', ORANGE = '#f0541e', vide = { type: 'FeatureCollection', features: [] };
  const RELIEF = [-10, EAU, 0, EAU, .7, '#ffe9a8', 10, '#94dd66', 180, '#79cf5b', 420, '#a9d65e', 700, '#d9b77a', 1100, '#cd946d', 1600, '#a58fdd', 2100, '#c9bdf0', 2600, '#ffffff', 4900, '#ffffff'];
  const sousLeLieu = e => ['case', ['get', 'bas'], ['literal', [0, e]], ['literal', [0, 0]]]; // le nom d'une ville descend sous son monument, une fois celui-ci découvert
  const LIEUX = [['Paris', 2.35, 48.86], ['Lyon', 4.84, 45.76], ['Marseille', 5.38, 43.3], ['Bordeaux', -.58, 44.84], ['Nantes', -1.55, 47.22], ['Strasbourg', 7.75, 48.57], ['Lille', 3.06, 50.63], ['Toulouse', 1.44, 43.6], ['Brest', -4.49, 48.39], ['Nice', 7.26, 43.7], ['Grenoble', 5.72, 45.19], ['Dijon', 5.04, 47.32], ['Clermont-Ferrand', 3.09, 45.78], ['Annecy', 6.13, 45.9], ['Besançon', 6.03, 47.24], ['Turin', 7.68, 45.07], ['Barcelone', 2.17, 41.39], ['Londres', -.13, 51.5], ['Bruxelles', 4.35, 50.85], ['Alpes', 6.9, 44.75, 1], ['Pyrénées', .4, 42.7, 1], ['Massif central', 2.9, 44.9, 1], ['Jura', 6, 46.58, 1], ['Vosges', 7.0, 48.1, 1]];
  const noms = bas => LIEUX.map(([nom, lon, lat, massif]) => ({ type: 'Feature', properties: { nom, massif: !!massif, bas: bas.includes(nom) }, geometry: { type: 'Point', coordinates: [lon, lat] } }));
  const v = (id, type, sl, extra) => ({ id, type, source: 'o', 'source-layer': sl, ...extra });
  const COLS_TOUS = ['any', ['get', 'pris'], ['>=', ['zoom'], 7.6]];
  const JOUR = { 'sky-color': '#7cc9ee', 'horizon-color': '#e8f6fd', 'fog-color': '#dff1fa', 'fog-ground-blend': .8, 'horizon-fog-blend': .6, 'sky-horizon-blend': .8 }, NUIT = { ...JOUR, 'sky-color': '#0a1124', 'horizon-color': '#26365f', 'fog-color': '#16203f' };
  const OPACITE = {
    exploration: { brume: z(5, .96, 9, .9, 11, .74, 13, .5, 15, .34), relief: z(8, 1, 12, .85, 15, .5) },
    carte: { brume: 0, relief: z(5, .8, 8, .62, 12, .5, 15, .3) }
  };
  const style = {
    version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      /* Avant le zoom 10, ces carreaux pèsent 250 Ko pièce pour quelques lacs et routes : « loin », embarqué, les remplace */
      o: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', minzoom: 10 },
      loin: { type: 'geojson', data: vide, attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' },
      ...Object.fromEntries(['dem', 'dem2'].map(i => [i, { type: 'raster-dem', tiles: ['relief://{z}/{x}/{y}'], tileSize: 512, encoding: 'terrarium', minzoom: 3, maxzoom: 12, attribution: '<a href="https://mapterhorn.com/attribution">Mapterhorn</a>' }])),
      brume: { type: 'raster', tiles: URL_BRUME(), tileSize: 512, minzoom: 3, maxzoom: 14 },
      france: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: window.CONTOURS.france.map(a => [a]) } } },
      dehors: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-40, 20], [50, 20], [50, 70], [-40, 70], [-40, 20]], ...window.CONTOURS.france] } } },
      lieux: { type: 'geojson', data: { type: 'FeatureCollection', features: noms([]) } },
      region: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: window.CONTOURS.rhoneAlpes } } },
      cases: { type: 'geojson', data: vide }, carre: { type: 'geojson', data: vide }, traces: { type: 'geojson', data: vide },  morceaux: { type: 'geojson', data: vide }, 'morceaux-loin': { type: 'geojson', data: vide },
      active: { type: 'geojson', data: vide, lineMetrics: true }, cols: { type: 'geojson', data: vide }
    },
    transition: { duration: 0 }, // pas de fondu : le relief garde en mémoire la première image, la carte resterait bloquée au début du changement
    light: { anchor: 'map', position: [1.4, 250, 40], color: '#fff6e2', intensity: .24 },
    sky: JOUR,
    layers: [
      { id: 'fond', type: 'background', paint: { 'background-color': '#eef3e2' } },
      { id: 'mer', type: 'background', maxzoom: 8, paint: { 'background-color': EAU } },
      { id: 'relief', type: 'color-relief', source: 'dem2', paint: { 'color-relief-opacity': OPACITE.exploration.relief, 'color-relief-color': ['interpolate', ['linear'], ['elevation'], ...RELIEF] } },
      v('bois', 'fill', 'landcover', { minzoom: 7, filter: cls('wood'), paint: { 'fill-color': '#4faa5c', 'fill-opacity': z(7, 0, 9, .5) } }),
      v('bois-arbres', 'fill', 'landcover', { minzoom: 9.5, filter: cls('wood'), paint: { 'fill-pattern': 'foret', 'fill-opacity': z(9.5, 0, 10.5, .9, 15, .55) } }),
      v('herbe', 'fill', 'landcover', { minzoom: 8, filter: cls('grass'), paint: { 'fill-color': '#9ed67f', 'fill-opacity': .5 } }),
      v('glace', 'fill', 'landcover', { minzoom: 7, filter: cls('ice'), paint: { 'fill-color': '#fff', 'fill-opacity': .9 } }),
      v('ville', 'fill', 'landuse', { minzoom: 8, filter: cls('residential', 'suburb', 'neighbourhood'), paint: { 'fill-color': '#fbe9cd', 'fill-opacity': z(8, 0, 10, .8) } }),
      { id: 'brume', type: 'raster', source: 'brume', paint: { 'raster-opacity': OPACITE.exploration.brume, 'raster-fade-duration': 250 } },
      { id: 'ombres', type: 'hillshade', source: 'dem2', paint: { 'hillshade-shadow-color': '#5b4a9a', 'hillshade-highlight-color': '#fffbe8', 'hillshade-accent-color': '#a894d8', 'hillshade-exaggeration': z(4, .85, 8, .6, 12, .4) } },
      { id: 'dehors', type: 'fill', source: 'dehors', maxzoom: 8.5, paint: { 'fill-color': '#eef5fb', 'fill-opacity': z(4, .5, 7, .4, 8.5, 0) } },
      { id: 'france', type: 'line', source: 'france', maxzoom: 9, layout: rond, paint: { 'line-color': '#fff', 'line-width': z(4, 1.6, 8, 3), 'line-opacity': z(7, .95, 8.5, 0) } },
      v('ecume', 'line', 'water', { minzoom: 7, layout: rond, paint: { 'line-color': '#fff', 'line-width': zx(7, 1.2, 12, 2, 18, 18), 'line-opacity': .9 } }),
      v('eau', 'fill', 'water', { minzoom: 7, paint: { 'fill-color': EAU } }),
      v('riviere', 'line', 'waterway', { minzoom: 7, filter: SANS_TUNNEL, layout: rond, paint: { 'line-color': EAU, 'line-width': ['match', ['get', 'class'], 'river', 2.2, 1] } }),
      v('frontieres', 'line', 'boundary', { minzoom: 7.5, filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': '#fff', 'line-width': 3, 'line-opacity': z(7.5, 0, 8.5, .85) } }),
      v('departements', 'line', 'boundary', { minzoom: 7.5, filter: ['==', ['get', 'admin_level'], 6], paint: { 'line-color': '#5b6b86', 'line-opacity': .4, 'line-width': .8, 'line-dasharray': [4, 2] } }),
      { id: 'region', type: 'line', source: 'region', minzoom: 5.5, maxzoom: 10.5, layout: rond, paint: { 'line-color': '#22304a', 'line-width': 2.4, 'line-opacity': z(5.5, 0, 6.3, .55, 9.5, .55, 10.5, 0) } },
      v('chemins', 'line', 'transportation', { minzoom: 13.5, filter: cls('path', 'track'), layout: rond, paint: { 'line-color': '#fff', 'line-width': 1.8, 'line-dasharray': [2, 2] } }),
      v('rails', 'line', 'transportation', { minzoom: 12, filter: cls('rail'), paint: { 'line-color': '#8a93a8', 'line-width': 1.8, 'line-dasharray': [3, 2] } }),
      v('routes-bord', 'line', 'transportation', { minzoom: 9, filter: ['all', ROUTES, SANS_TUNNEL], layout: rond, paint: { 'line-color': '#a89a88', 'line-opacity': z(9, 0, 10, 1), 'line-width': zx(9, ['case', GRANDES, 1.6, 0], 13, ['case', GRANDES, 5, 2.4], 18, ['case', GRANDES, 30, 18]) } }),
      v('routes', 'line', 'transportation', { minzoom: 8, filter: ['all', ROUTES, SANS_TUNNEL], layout: rond, paint: { 'line-color': ['case', cls('motorway'), '#ffc266', GRANDES, '#ffe39a', '#ffffff'], 'line-opacity': z(8, 0, 9.2, 1), 'line-width': zx(8, ['case', cls('motorway'), 1, 0], 9, ['case', GRANDES, 1.2, 0], 13, ['case', GRANDES, 3.6, 1.6], 18, ['case', GRANDES, 25, 14]) } }),
      v('ponts', 'line', 'transportation', { minzoom: 13, filter: ['all', PONT, ROUTES], paint: { 'line-color': '#22304a', 'line-width': zx(13, 3.4, 18, 34) } }),
      v('ponts-route', 'line', 'transportation', { minzoom: 13, filter: ['all', PONT, ROUTES], paint: { 'line-color': '#fff4d9', 'line-width': zx(13, 2, 18, 27) } }),
      { id: 'nuit', type: 'background', paint: { 'background-color': '#101a3c', 'background-opacity': 0 } },
      { id: 'cases', type: 'fill', source: 'cases', layout: { visibility: 'none' }, paint: { 'fill-color': '#ffc928', 'fill-opacity': z(5, .75, 8, .6, 11, .3) } },
      { id: 'cases-bord', type: 'line', source: 'cases', minzoom: 9, layout: { visibility: 'none' }, paint: { 'line-color': '#d98e00', 'line-width': 1, 'line-opacity': .75 } },
      { id: 'carre', type: 'line', source: 'carre', layout: { visibility: 'none', 'line-join': 'round' }, paint: { 'line-color': '#7a3ff0', 'line-width': 4 } },
      { id: 'traces-bord', type: 'line', source: 'traces', layout: rond, paint: { 'line-color': '#fff', 'line-width': zx(5, 3.6, 10, 5.4, 14, 8, 18, 16), 'line-opacity': .95 } },
      { id: 'traces', type: 'line', source: 'traces', layout: rond, paint: { 'line-color': ['get', 't'], 'line-width': zx(5, 2.2, 10, 3.2, 14, 4.8, 18, 10), 'line-opacity': 1 } },
      /* vue-loin reste dessous à tous les zooms : vers l'horizon, la carte utilise des tuiles plus grossières que le zoom affiché */
      { id: 'vue-loin', type: 'line', source: 'morceaux-loin', layout: { visibility: 'none', ...rond }, paint: { 'line-color': ORANGE, 'line-width': zx(5, 2.4, 8, 3.8, 10, 4.2, 14, 6, 18, 12) } },
      { id: 'vue', type: 'line', source: 'morceaux', minzoom: 9, layout: { visibility: 'none', ...rond }, paint: { 'line-color': ORANGE, 'line-width': zx(5, 2.4, 8, 3.8, 10, 4.2, 14, 6, 18, 12) } },
      { id: 'active-bord', type: 'line', source: 'active', layout: rond, paint: { 'line-color': '#fff', 'line-width': zx(5, 6, 10, 8, 14, 11, 18, 22) } },
      { id: 'active', type: 'line', source: 'active', layout: rond, paint: { 'line-width': zx(5, 3.6, 10, 5, 14, 7, 18, 15), 'line-gradient': ['step', ['line-progress'], ORANGE, 1, ORANGE] } },
      { id: 'traces-cible', type: 'line', source: 'traces', paint: { 'line-color': '#000', 'line-opacity': .001, 'line-width': 22 } },
      v('murs', 'fill-extrusion', 'building', { minzoom: 14, filter: ['!=', ['get', 'hide_3d'], true], paint: { 'fill-extrusion-color': '#fdebd3', 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-height': z(14, 0, 14.8, ['coalesce', ['get', 'render_height'], 8]) } }),
      v('toits', 'fill-extrusion', 'building', { minzoom: 14.8, filter: ['!=', ['get', 'hide_3d'], true], paint: { 'fill-extrusion-color': ['match', ['%', ['round', ['coalesce', ['get', 'render_height'], 8]], 3], 0, '#f8dcca', 1, '#f4cfb9', '#eec3ab'], 'fill-extrusion-base': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-height': ['+', ['coalesce', ['get', 'render_height'], 8], 1.6] } }),
      v('nom-eau', 'symbol', 'waterway', { minzoom: 10, filter: ['all', cls('river'), ['has', 'name']], layout: { 'symbol-placement': 'line', 'text-field': nom, 'text-font': police(1), 'text-size': 14 }, paint: { 'text-color': '#fff', 'text-halo-color': '#1e6fa3', 'text-halo-width': 1.6 } }),
      v('nom-rues', 'symbol', 'transportation_name', { minzoom: 14.5, layout: { 'symbol-placement': 'line', 'text-field': nom, 'text-font': police(), 'text-size': 12 }, paint: halo }),
      v('sommets', 'symbol', 'mountain_peak', { minzoom: 9.5, filter: ['all', ['!', cls('saddle')], ['has', 'name']], layout: { 'text-field': ['concat', '▲ ', nom, ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['round', ['to-number', ['get', 'ele'], 0]]], ' m'], '']], 'text-font': police(1), 'text-size': 12 }, paint: { 'text-color': '#54427f', 'text-halo-color': '#fff', 'text-halo-width': 1.8 } }),
      v('villages', 'symbol', 'place', { minzoom: 9.5, filter: cls('town', 'village', 'suburb'), layout: { 'text-field': nom, 'text-font': police(), 'text-size': 13, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint: halo }),
      { id: 'cols', type: 'symbol', source: 'cols', minzoom: 4, filter: COLS_TOUS, layout: { visibility: 'none', 'icon-image': ['case', ['get', 'pris'], 'col-pris', 'col-libre'], 'icon-size': z(5, .55, 9, .75, 13, 1), 'icon-allow-overlap': ['step', ['zoom'], false, 12.5, true], 'symbol-sort-key': ['+', ['case', ['get', 'pris'], 0, 10000], ['-', 3000, ['get', 'ele']]], 'text-field': ['step', ['zoom'], '', 9.4, ['concat', ['get', 'nom'], ['case', ['>', ['get', 'ele'], 0], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']]], 'text-font': police(1), 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 1.2], 'text-optional': true }, paint: { 'text-color': ['case', ['get', 'pris'], '#a34a00', '#5a6a86'], 'text-halo-color': '#fff', 'text-halo-width': 1.8 } },
      { id: 'lieux', type: 'symbol', source: 'lieux', maxzoom: 7.4, layout: { 'text-field': ['get', 'nom'], 'text-font': police(1), 'text-size': ['case', ['get', 'massif'], 15, 13], 'text-letter-spacing': ['case', ['get', 'massif'], .16, 0], 'text-anchor': ['case', ['get', 'bas'], 'top', 'center'], 'text-offset': ['interpolate', ['linear'], ['zoom'], 5, sousLeLieu(.7), 7.4, sousLeLieu(1.6)], 'text-padding': 6 }, paint: { 'text-color': ['case', ['get', 'massif'], '#54427f', '#22304a'], 'text-halo-color': '#fff', 'text-halo-width': 1.8 } },
      v('villes', 'symbol', 'place', { minzoom: 7.4, maxzoom: 14, filter: cls('city'), layout: { 'text-field': nom, 'text-font': police(1), 'text-size': z(5, 13, 11, 20), 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint: halo })
    ]
  };

  style.layers = style.layers.flatMap(l => l.source !== 'o' ? l : [...(['ecume', 'eau', 'riviere', 'frontieres', 'routes-bord', 'routes', 'villes'].includes(l.id) ? [{ ...Object.fromEntries(Object.entries(l).filter(([k]) => k !== 'source-layer')), id: l.id + '-loin', source: 'loin', maxzoom: 10, filter: ['all', ['==', ['get', 'l'], l['source-layer']], l.filter || true] }] : []), { ...l, minzoom: Math.max(10, l.minzoom) }]);
  const details = () => {
    const D = window.DETAILS, ligne = s => { const [a, b] = s.split(' ').map(Geo.decoder); return a.map((v, i) => [v / 2e3, b[i] / 2e3]); }, f = (l, type, coordinates, p) => ({ type: 'Feature', properties: { l, ...p }, geometry: { type, coordinates } });
    return { type: 'FeatureCollection', features: [...D.eau.map(e => f('water', 'Polygon', e.map(ligne))), ...D.fleuves.map(e => f('waterway', 'LineString', ligne(e[0]), { class: 'river' })), ...D.frontieres.map(e => f('boundary', 'LineString', ligne(e[0]), { admin_level: 2, maritime: 0 })), ...D.routes.map(e => f('transportation', 'LineString', ligne(e[1]), { class: e[0] })), ...D.villes.map(([name, lon, lat, rank]) => f('place', 'Point', [lon, lat], { class: 'city', name, rank }))] };
  };

  /* ---- Images dessinées sur place : pastilles de col, motif de forêt ---- */
  const dessin = (t, f) => { const c = document.createElement('canvas'); c.width = c.height = t; const g = c.getContext('2d'); f(g); return g.getImageData(0, 0, t, t); };
  const pastille = (fond, bord, neige) => dessin(76, g => {
    g.lineJoin = 'round';
    g.shadowColor = 'rgba(34,48,74,.4)'; g.shadowBlur = 5; g.shadowOffsetY = 3; g.fillStyle = '#fff'; g.beginPath(); g.arc(38, 36, 30, 0, 7); g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = fond; g.beginPath(); g.arc(38, 36, 25, 0, 7); g.fill();
    g.save(); g.clip(); g.fillStyle = bord; g.beginPath(); g.moveTo(8, 60); g.lineTo(28, 26); g.lineTo(37, 41); g.lineTo(47, 20); g.lineTo(70, 60); g.fill();
    g.fillStyle = neige; g.beginPath(); g.moveTo(47, 20); g.lineTo(54, 33); g.lineTo(48, 31); g.lineTo(44, 36); g.lineTo(41, 32); g.fill(); g.restore();
  });
  const foret = () => dessin(96, g => { for (const [x, y, t] of [[20, 30, 1], [66, 22, .8], [44, 62, 1.1], [84, 74, .9], [12, 80, .85]]) { g.fillStyle = 'rgba(20,70,45,.22)'; g.beginPath(); g.ellipse(x + 3, y + 1, 9 * t, 3.4 * t, 0, 0, 7); g.fill(); for (const [h, l, c] of [[0, 9, '#1f8a50'], [7, 7.4, '#2ca35f'], [14, 5.4, '#41ba70']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - l * t, y - h * t); g.lineTo(x + l * t, y - h * t); g.lineTo(x, y - (h + 13) * t); g.fill(); } } });

  function creer(conteneur, vue) {
    const map = new maplibregl.Map({ container: conteneur, style, ...vue, minZoom: 4, maxZoom: 18, maxBounds: EUROPE, maxPitch: 72, attributionControl: { compact: true }, pixelRatio: Math.min(2, devicePixelRatio || 1), canvasContextAttributes: { antialias: true }, fadeDuration: 200 });
    map.touchZoomRotate.enableRotation();
    let demande = false; const auLoin = () => { if (demande || map.getZoom() < 6.4 && !map.areTilesLoaded()) return; demande = true; const s = document.createElement('script'); s.src = 'fond/details.js'; s.onload = () => map.getSource('loin').setData(details()); document.head.append(s); };
    map.on('zoom', auLoin); map.on('idle', auLoin);
    vueSur = t => { const [z, x, y] = t.split('/').map(Number), n = 2 ** z, b = map.getBounds(), [x0, y0] = Geo.merc(b.getWest(), b.getNorth()), [x1, y1] = Geo.merc(b.getEast(), b.getSouth()); return z <= map.getZoom() + 1.5 && x + 1 > x0 * n && x < x1 * n && y + 1 > y0 * n && y < y1 * n; };
    let neufs = []; rafraichir = t => { if (!neufs.length) setTimeout(() => { for (const s of ['dem', 'dem2']) map.refreshTiles(s, neufs); neufs = []; }, 120); const [z, x, y] = t.split('/').map(Number); neufs.push({ z, x, y }); };
    map.on('moveend', () => { for (const t of provisoires) if (!demandes.has(t) && vueSur(t)) demander(t, true); });
    map.addControl({ onAdd() { const a = document.createElement('a'); a.className = 'maplibregl-ctrl github'; a.href = 'https://github.com/Pupoff/biclou-partout'; a.target = '_blank'; a.rel = 'noopener'; a.title = 'Le code sur GitHub'; a.setAttribute('aria-label', a.title); a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-github" x="4" y="4" width="16" height="16"/></svg>'; return a; }, onRemove() {} }, 'bottom-right');
    const regler = () => { if (map.terrain) map.terrain.exaggeration = exag(map.getZoom()); };
    map.on('style.load', () => {
      map.addImage('col-pris', pastille('#ffc928', '#b8560b', '#fff'), { pixelRatio: 2 }); map.addImage('col-libre', pastille('#d5dfec', '#93a4bf', '#f3f7fc'), { pixelRatio: 2 }); map.addImage('foret', foret(), { pixelRatio: 2 });
      map.setTerrain({ source: 'dem', exaggeration: exag(map.getZoom()) });
    });
    /* Pendant un vol, MapLibre garde l'altitude du départ (énorme, vue de loin, à cause de l'exagération) et ne la corrige qu'au
       prochain geste : un col se retrouverait hors de l'écran. La caméra suit donc le sol, en douceur, puis se pose dessus. */
    let sol = null, vu = 0;
    const suivre = () => {
      const t = map.transform, n = performance.now(), e = map.terrain.exaggeration;
      if (sol === null) sol = t.elevation / e; else sol += (map.terrain.getElevationForLngLatZoom(map.getCenter(), t.tileZoom) / e - sol) * (1 - Math.exp((vu - n) / 220));
      vu = n; t.setElevation(sol * e);
    };
    map.on('movestart', () => sol = null);
    map.on('move', e => { regler(); if (map.terrain && map.isEasing() && !e.originalEvent) suivre(); });
    map.on('moveend', () => { if (map._elevationFreeze) { map._elevationFreeze = false; map.triggerRepaint(); } });
    const poser = (id, features) => map.getSource(id).setData({ type: 'FeatureCollection', features });
    const f = (geometry, properties = {}) => ({ type: 'Feature', properties, geometry });
    let mode = 'exploration', choisie = null, pret = false, sombre = false, toutes = [], poses = null;
    map.once('style.load', () => { pret = true; });
    const voir = (oui, ...l) => { for (const i of l) map.setLayoutProperty(i, 'visibility', oui ? 'visible' : 'none'); };
    /* La nuit : un voile posé sous les traces, plus les étiquettes, le ciel et les maisons */
    const deJour = style.layers.filter(l => l.type === 'symbol' && l.id !== 'cols').map(l => [l.id, l.paint['text-color'], l.paint['text-halo-color']]);
    const murs = ['murs', 'toits'].map(i => [i, style.layers.find(l => l.id === i).paint['fill-extrusion-color']]);
    function nuit(v) {
      if (v === sombre) return; sombre = v; map.setPaintProperty('nuit', 'background-opacity', v ? .76 : 0); map.setSky(v ? NUIT : JOUR); map.setPaintProperty('traces-bord', 'line-color', v ? '#0b1129' : '#fff');
      for (const [i, c, h] of deJour) { map.setPaintProperty(i, 'text-color', v ? '#c9d5ee' : c); map.setPaintProperty(i, 'text-halo-color', v ? '#131c38' : h); }
      for (const [i, c] of murs) map.setPaintProperty(i, 'fill-extrusion-color', v ? '#2b3760' : c);
    }

    return {
      map, exag, still,
      sorties(liste, jeu) {
        /* On ne se perd pas au bout du monde, sauf là où j'ai roulé */
        map.setMaxBounds(liste.reduce((b, { boite: q }) => [[Math.min(b[0][0], q[0] - 6), Math.min(b[0][1], q[1] - 6)], [Math.max(b[1][0], q[2] + 6), Math.max(b[1][1], q[3] + 6)]], EUROPE));
        pistes = toutes = liste; version++; map.getSource('brume').setTiles(URL_BRUME());
        poser('traces', liste.map((s, i) => f({ type: 'LineString', coordinates: s.c }, { i, o: s.o, t: s.teinte || ORANGE })));
        poser('cols', Jeu.COLS.map((c, i) => f({ type: 'Point', coordinates: [c[1], c[2]] }, { i, nom: c[0], ele: c[3], pris: jeu.pris.has(i) })));
        poser('cases', [...jeu.vues].map(k => f({ type: 'Polygon', coordinates: Jeu.carre(...Jeu.xy(k)) })));
        poser('carre', jeu.carre.n > 1 ? [f({ type: 'Polygon', coordinates: Jeu.carre(jeu.carre.x, jeu.carre.y, jeu.carre.n) })] : []);
        const bas = LIEUX.filter(([, lon, lat, massif]) => !massif && [...jeu.lieux.keys()].some(i => Geo.metres([lon, lat], [Monuments.LIEUX[i].lon, Monuments.LIEUX[i].lat]) < 25000)).map(l => l[0]);
        poser('lieux', noms(bas)); map.setLayoutProperty('villes-loin', 'text-offset', ['interpolate', ['linear'], ['zoom'], 7.4, ['case', ['in', ['to-string', nom], ['literal', bas]], ['literal', [0, 2]], ['literal', [0, 0]]], 10, ['literal', [0, 0]]]);
      },
      choisir(s) {
        choisie = s; coupe = null; poser('active', s ? [f({ type: 'LineString', coordinates: s.c })] : []);
        for (const l of ['traces', 'traces-bord']) map.setPaintProperty(l, 'line-opacity', s ? .4 : 1);
        this.avancer(1);
      },
      /* p : part de la trace déjà parcourue. Seul le dégradé change, la géométrie n'est pas renvoyée. */
      avancer(p) { map.setPaintProperty('active', 'line-gradient', ['step', ['line-progress'], ORANGE, clamp(p, 1e-6, 1), p >= 1 ? ORANGE : '#ffc3a8']); },
      /* Pendant la relecture, le brouillard de la sortie se rouvre devant le vélo */
      devoiler(i, large) {
        if (i === null) { if (!coupe) return; coupe = null; } else coupe = { s: choisie, i };
        if (large) { version++; return map.getSource('brume').setTiles(URL_BRUME()); }
        const t = new Map(), z0 = Math.floor(map.getZoom());
        for (const zt of [z0 - 1, z0, z0 + 1]) { const k = clamp(zt, 3, 14), n = 2 ** k, x = choisie.m[i * 2] * n, y = choisie.m[i * 2 + 1] * n; for (const a of [-.25, .25]) for (const b of [-.25, .25]) t.set([k, Math.floor(x + a), Math.floor(y + b)].join(), { z: k, x: Math.floor(x + a), y: Math.floor(y + b) }); }
        map.refreshTiles('brume', [...t.values()]);
      },
      mode(m) { mode = m; map.setPaintProperty('brume', 'raster-opacity', OPACITE[m].brume); map.setPaintProperty('relief', 'color-relief-opacity', OPACITE[m].relief); },
      conquete(v) { voir(v, 'cases', 'cases-bord', 'carre'); },
      /* null : aucun col ; 'tous' ; ou la liste des numéros à montrer */
      cols(v) { voir(v, 'cols'); if (v) map.setFilter('cols', v === 'tous' ? COLS_TOUS : ['in', ['get', 'i'], ['literal', v]]); },
      /* Une entrée de Vues.TOUS */
      affichage(a) {
        if (a.couleur && !toutes.length) return; nuit(!!a.nuit); voir(!a.couleur, 'traces'); voir(!!a.couleur, 'vue', 'vue-loin'); if (!a.couleur) return;
        const { pres, loin, b } = Vues.morceaux(toutes); if (poses !== pres) { poses = pres; poser('morceaux', pres); poser('morceaux-loin', loin); }
        for (const l of ['vue', 'vue-loin']) { map.setPaintProperty(l, 'line-color', a.couleur(b)); map.setLayoutProperty(l, 'line-sort-key', a.tri); }
      },
      /* Le film : seulement les k premières sorties, la dernière mise en lumière ; null pour tout revoir */
      jusqua(k, s) {
        for (const l of ['traces', 'traces-bord', 'traces-cible', 'vue', 'vue-loin']) map.setFilter(l, k === null ? null : ['<', ['get', 'o'], k]);
        pistes = k === null ? toutes : toutes.filter(s => s.o < k); version++; map.getSource('brume').setTiles(URL_BRUME()); poser('active', s ? [f({ type: 'LineString', coordinates: s.c })] : []);
      },
      get pret() { return pret; },
      get enExploration() { return mode === 'exploration'; }
    };
  }
  return { creer, still, exag };
})();
