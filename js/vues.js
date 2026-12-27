/* Les affichages de l'accueil : ce que racontent les traces quand on les colore autrement.
   Chaque sortie est coupée en petits morceaux ; chaque morceau connaît son altitude, sa pente,
   sa date et le nombre de sorties différentes passées au même endroit. */
const Vues = (() => {
  const mois = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }), nb = v => Math.round(v).toLocaleString('fr-FR');
  const rampe = (x, a, b, couleurs) => ['interpolate', ['linear'], x, ...couleurs.flatMap((c, i) => [a + (Math.max(b, a + .01) - a) * i / (couleurs.length - 1), c])];
  const avec = (champ, expr) => ['case', ['has', champ], expr, '#7f8bab'];
  const LAVE = ['#b8322f', '#ef5a24', '#ffa41f', '#ffe27a', '#fffbe6'], BRAISE = ['#7f6fe6', '#c0499f', '#ff6a3d', '#ffd84d'], GLACIER = ['#3b7bea', '#3fc0dd', '#b5efe6', '#ffffff'], PENTE = ['#3f9bff', '#8fb6e6', '#b3bace', '#f08a7a', '#ff4630'];

  /* nuit : la carte s'assombrit. tri : ce qui passe au-dessus quand des traces se recouvrent. */
  const TOUS = {
    classique: { nom: 'Classique', apercu: ['#f0541e', '#f0541e'] },
    chaleur: { nom: 'Chaleur', nuit: 1, apercu: LAVE, tri: ['get', 'n'], couleur: b => rampe(['ln', ['get', 'n']], 0, Math.log(b.n), LAVE), bornes: b => ['1 sortie', b.n + ' sorties'] },
    date: { nom: 'Par date', nuit: 1, apercu: BRAISE, tri: ['get', 'j'], couleur: b => rampe(['get', 'j'], b.j0, b.j1, BRAISE), bornes: b => [mois(b.d0), mois(b.d1)] },
    altitude: { nom: 'Altitude', nuit: 1, apercu: GLACIER, tri: ['coalesce', ['get', 'a'], 0], couleur: b => avec('a', rampe(['get', 'a'], b.a0, b.a1, GLACIER)), bornes: b => [nb(b.a0) + ' m', nb(b.a1) + ' m'] },
    pente: { nom: 'Pente', nuit: 1, apercu: PENTE, tri: ['abs', ['coalesce', ['get', 'p'], 0]], couleur: () => avec('p', rampe(['get', 'p'], -9, 9, PENTE)), bornes: () => ['−9 %', '+9 %'] },
    fantomes: { nom: 'Fantômes', nuit: 1, fantomes: 1, apercu: ['#4d5f95', '#ffd76a', '#ffffff'], tri: 0, couleur: () => '#4d5f95' }
  };

  let cache = null; const trait = (properties, coordinates) => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } });
  function morceaux(sorties) {
    if (cache?.sorties === sorties) return cache;
    /* Passages : une grille de 50 m où chaque sortie ne compte qu'une fois par case, voisines comprises */
    const G = 2 ** 19, grille = new Map(), total = sorties.reduce((t, s) => t + s.long, 0), pas = Math.max(250, total / 16000);
    sorties.forEach((s, i) => {
      let ax = -1, ay = -1;
      for (let k = 1; k < s.c.length; k++) {
        const x = s.m[k * 2 - 2] * G, y = s.m[k * 2 - 1] * G, dx = s.m[k * 2] * G - x, dy = s.m[k * 2 + 1] * G - y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .7));
        for (let q = 0; q <= n; q++) {
          const X = Math.floor(x + dx * q / n), Y = Math.floor(y + dy * q / n); if (X === ax && Y === ay) continue; ax = X; ay = Y;
          for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const c = (X + u) * G + Y + v, e = grille.get(c); if (!e) grille.set(c, [1, i]); else if (e[1] !== i) { e[0]++; e[1] = i; } }
        }
      }
    });
    const jours = s => Math.round(Date.parse(s.date.slice(0, 10)) / 864e5), pres = [], loin = [], b = { n: 1, a0: 9e3, a1: -9e3, j0: Infinity, j1: -Infinity };
    for (const s of sorties) {
      const j = jours(s); if (j < b.j0) { b.j0 = j; b.d0 = s.date.slice(0, 10); } if (j > b.j1) { b.j1 = j; b.d1 = s.date.slice(0, 10); }
      const l = []; for (let d = 0, k = 1; d < s.long; d += pas) {
        const f = Math.min(s.long, d + pas), A = Geo.a(s, d), B = Geo.a(s, f), M = Geo.a(s, (d + f) / 2), c = [[A.lon, A.lat]];
        while (k < s.c.length && s.cum[k] <= d) k++; while (k < s.c.length && s.cum[k] < f) c.push(s.c[k++]); c.push([B.lon, B.lat]);
        const [x, y] = Geo.merc(M.lon, M.lat), n = grille.get(Math.floor(x * G) * G + Math.floor(y * G))?.[0] || 1, p = { o: s.o, j, n }; b.n = Math.max(b.n, n);
        if (s.alt) { const e0 = Math.max(0, d - 80), e1 = Math.min(s.long, f + 80); p.a = Math.round(M.alt); p.p = Math.round((Geo.a(s, e1).alt - Geo.a(s, e0).alt) / Math.max(120, e1 - e0) * 1000) / 10; b.a0 = Math.min(b.a0, p.a); b.a1 = Math.max(b.a1, p.a); }
        l.push(trait(p, c));
      }
      /* Vus de loin, des morceaux plus courts que l'épaisseur du trait le hérissent : on les réunit par cinq, en faisant la moyenne */
      for (let i = 0; i < l.length; i += 5) {
        const g = l.slice(i, i + 5), moy = q => Math.round(g.reduce((t, m) => t + m.properties[q], 0) / g.length * 10) / 10, p = { o: s.o, j, n: moy('n') }; if (s.alt) { p.a = moy('a'); p.p = moy('p'); }
        loin.push(trait(p, g.flatMap((m, u) => m.geometry.coordinates.slice(u ? 1 : 0))));
      }
      pres.push(...l);
    }
    return cache = { sorties, pres, loin, b };
  }

  /* La course de fantômes : une comète par sortie, sur un calque à part */
  function fantomes(map, still) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.id = 'fantomes'; map.getCanvas().after(cv);
    let liste = null, t = 0, avant = 0, bouge = 0, image0 = 0; const DUREE = 34, N = 7;
    /* Projeter un point sur le relief coûte cher : ceux de la traîne sont gardés tant que la carte ne bouge pas */
    map.on('move', () => { image0++; bouge = performance.now(); });
    const point = (f, j) => { if (f.image !== image0) { f.image = image0; f.pts = new Map(); } let p = f.pts.get(j); if (!p) { const a = Geo.a(f.s, j * f.pas); f.pts.set(j, p = map.project([a.lon, a.lat])); f.pts.delete(j - N - 1); } return p; };
    function image(n) {
      if (!liste) return; requestAnimationFrame(image); const dt = Math.min(.05, (n - avant) / 1000 || 0); avant = n; if (!still) t += dt;
      const w = map.getCanvas().clientWidth, h = map.getCanvas().clientHeight, r = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
      g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      const e = Geo.clamp(1 + (map.getZoom() - 6) * .22, .9, 2.4), vus = map.getBounds(), traine = n - bouge < 200 ? 3 : N;
      for (const f of liste) {
        const p = t / f.duree; if (p > 1.12) continue;
        const b = f.s.boite; if (b[2] < vus.getWest() || b[0] > vus.getEast() || b[3] < vus.getSouth() || b[1] > vus.getNorth()) continue;
        const d = Math.min(1, p) * f.s.long, a = Geo.a(f.s, d), q = [map.project([a.lon, a.lat])], j = Math.floor(d / f.pas); if (p < 1) for (let k = 0; k < traine && j >= k; k++) q.push(point(f, j - k));
        if (p >= 1) { const k = (p - 1) / .12; g.strokeStyle = `rgba(255,215,106,${1 - k})`; g.lineWidth = 2; g.beginPath(); g.arc(q[0].x, q[0].y, (3 + 13 * k) * e, 0, 7); g.stroke(); continue; }
        for (let k = q.length - 1; k > 0; k--) { g.strokeStyle = `rgba(255,${110 + 90 * (1 - k / N) | 0},50,${.85 * (1 - (k - .5) / N)})`; g.lineWidth = (4.4 - k * .45) * e; g.beginPath(); g.moveTo(q[k].x, q[k].y); g.lineTo(q[k - 1].x, q[k - 1].y); g.stroke(); }
        g.fillStyle = 'rgba(255,190,80,.35)'; g.beginPath(); g.arc(q[0].x, q[0].y, 6.5 * e, 0, 7); g.fill(); g.fillStyle = '#fff8dc'; g.beginPath(); g.arc(q[0].x, q[0].y, 2.8 * e, 0, 7); g.fill();
      }
      if (t > DUREE * 1.12 + 1.5) t = 0;
    }
    return {
      montrer(sorties) {
        const oui = !!sorties; if (oui === !!liste) return; g.clearRect(0, 0, cv.width, cv.height); if (!oui) { liste = null; return; }
        const m = Math.max(...sorties.map(s => s.long)); liste = sorties.map(s => ({ s, pas: s.long * .011, duree: DUREE * Math.sqrt(s.long / m) })); t = still ? DUREE * .3 : 0; avant = 0; requestAnimationFrame(image);
      }
    };
  }
  return { TOUS, morceaux, fantomes };
})();
