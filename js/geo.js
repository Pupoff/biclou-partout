/* Petites maths de carte : distances, projection, traces compressées. Une sortie préparée porte :
   c [[lon,lat]…], cum (mètres cumulés), alt, m (mercator 0..1 à plat), mcum, boite, mbox. */
const Geo = (() => {
  const RAD = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lisse = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const metres = (a, b) => Math.hypot((b[0] - a[0]) * RAD * Math.cos((a[1] + b[1]) / 2 * RAD), (b[1] - a[1]) * RAD) * 6371000;
  const merc = (lon, lat) => [(lon + 180) / 360, .5 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / (2 * Math.PI)];
  const demerc = (x, y) => [x * 360 - 180, (2 * Math.atan(Math.exp((.5 - y) * 2 * Math.PI)) - Math.PI / 2) / RAD];

  function decoder(t) {
    const out = []; let v = 0, i = 0;
    while (i < t.length) {
      let r = 0, d = 0, c;
      do { c = t.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32);
      v += r & 1 ? ~(r >> 1) : r >> 1; out.push(v);
    }
    return out;
  }

  function preparer(s) {
    const la = decoder(s.lat), lo = decoder(s.lon), n = la.length;
    const c = la.map((v, i) => [lo[i] / 1e5, v / 1e5]), m = new Float64Array(n * 2), cum = new Float64Array(n), mcum = new Float64Array(n);
    const mbox = [1, 1, 0, 0], boite = [180, 90, -180, -90];
    c.forEach((q, i) => {
      const [x, y] = merc(q[0], q[1]); m[i * 2] = x; m[i * 2 + 1] = y;
      if (i) { cum[i] = cum[i - 1] + metres(c[i - 1], q); mcum[i] = mcum[i - 1] + Math.hypot(x - m[i * 2 - 2], y - m[i * 2 - 1]); }
      mbox[0] = Math.min(mbox[0], x); mbox[1] = Math.min(mbox[1], y); mbox[2] = Math.max(mbox[2], x); mbox[3] = Math.max(mbox[3], y);
      boite[0] = Math.min(boite[0], q[0]); boite[1] = Math.min(boite[1], q[1]); boite[2] = Math.max(boite[2], q[0]); boite[3] = Math.max(boite[3], q[1]);
    });
    return { ...s, photos: s.photos || [], c, m, cum, mcum, long: cum[n - 1] || 1, mlong: mcum[n - 1] || 1, alt: s.alt ? decoder(s.alt) : null, boite, mbox };
  }

  /* Où est-on après d mètres ? p = avancement « mercator », celui que comprend line-progress. */
  function a(s, d) {
    d = clamp(d, 0, s.long); let g = 0, h = s.cum.length - 1;
    while (h - g > 1) { const k = (g + h) >> 1; s.cum[k] <= d ? g = k : h = k; }
    const f = (d - s.cum[g]) / ((s.cum[h] - s.cum[g]) || 1), mix = (u, v) => u + (v - u) * f;
    return { lon: mix(s.c[g][0], s.c[h][0]), lat: mix(s.c[g][1], s.c[h][1]), alt: s.alt ? mix(s.alt[g], s.alt[h]) : null, i: g, p: mix(s.mcum[g], s.mcum[h]) / s.mlong };
  }

  return { decoder, RAD, clamp, lisse, metres, merc, demerc, preparer, a };
})();
