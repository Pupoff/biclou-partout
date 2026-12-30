/* Les vélos de l'atelier, construits pièce par pièce d'après leur géométrie. Ici, l'outillage, le BMC URS AL TWO tel qu'il roule aujourd'hui et le Triban GRVL 120 ; les autres sont dans js/velos.js.
   Unités : millimètres. x vers l'avant, y vers le haut, z vers la droite (côté transmission). Origine : l'axe de pédalier. */
const Velo3D = (() => {
  const T = THREE, V = (x, y, z = 0) => new T.Vector3(x, y, z), TAU = Math.PI * 2, lin = h => new T.Color(h).convertSRGBToLinear();
  const ARRIERE = [-424.4, 69]; // axe arrière du BMC et du Triban

  /* ---- Matières ---- */
  const MATIERES = {
    petrole: { p: 1, color: '#0f6480', metalness: .45, roughness: .36, clearcoat: 1, clearcoatRoughness: .07 }, blanc: { p: 1, color: '#e9ecec', metalness: .1, roughness: .35, clearcoat: 1, clearcoatRoughness: .08 },
    laque: { p: 1, color: '#0c0d10', metalness: .2, roughness: .4, clearcoat: .9, clearcoatRoughness: .12 }, noir: { color: '#17181b', metalness: .55, roughness: .42 }, mat: { color: '#141518', metalness: .1, roughness: .78 },
    gomme: { color: '#17171a', roughness: .93 }, flanc: { color: '#7f5c38', roughness: .95 }, ruban: { color: '#121316', roughness: .88 }, selle: { color: '#16171a', roughness: .66 },
    acier: { color: '#b9bec6', metalness: .95, roughness: .3 }, bruni: { color: '#5d6068', metalness: .9, roughness: .38 }, maille: { color: '#8d9198', metalness: .92, roughness: .34 },
    mousse: { p: 1, color: '#33463a', metalness: .3, roughness: .5, clearcoat: .35, clearcoatRoughness: .4 }, carbone: { p: 1, color: '#2c2f33', metalness: .25, roughness: .5, clearcoat: .5, clearcoatRoughness: .3 }, boitier: { color: '#1b1c1f', metalness: .1, roughness: .6 },
    feu: { p: 1, color: '#d41e1e', metalness: .1, roughness: .32, clearcoat: .9, clearcoatRoughness: .1 },
    poli: { color: '#bfc3c8', metalness: .9, roughness: .27 }, alu: { color: '#c6cace', metalness: .92, roughness: .36 }, argent: { p: 1, color: '#8b9299', metalness: .6, roughness: .4, clearcoat: .8, clearcoatRoughness: .12 },
    indigo: { p: 1, color: '#15134a', metalness: .3, roughness: .4, clearcoat: 1, clearcoatRoughness: .07 }, rouge: { p: 1, color: '#c3151a', metalness: .4, roughness: .36, clearcoat: 1, clearcoatRoughness: .07 }, jaune: { p: 1, color: '#f0c80a', metalness: 0, roughness: .45, clearcoat: .6, clearcoatRoughness: .2 },
    celeste: { color: '#35bfc0', metalness: 0, roughness: .45 }, bleu: { color: '#1a5cc4', roughness: .82 }, anodise: { color: '#1f5fd0', metalness: .7, roughness: .35 }, ivoire: { color: '#c3c7c8', metalness: 0, roughness: .5 }, cuivre: { p: 1, color: '#b5654a', metalness: .25, roughness: .45, clearcoat: .4, clearcoatRoughness: .3 }, ambre: { p: 1, color: '#ff8a12', metalness: 0, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 },
    /* Le ruban irisé vire du violet au bleu-vert selon l'angle ; quand la pièce est teintée par son usure, l'effet s'efface */
    irise: { p: 1, color: '#ffffff', metalness: .72, roughness: .34, clearcoat: .5, clearcoatRoughness: .3, onBeforeCompile: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float f = 1. - abs(dot(normalize(normal), normalize(vViewPosition))), b = smoothstep(.55, .95, min(diffuse.r, min(diffuse.g, diffuse.b))); vec3 c = mix(vec3(.20, .07, .62), vec3(.02, .22, .55), smoothstep(.05, .45, f)); c = mix(c, vec3(.42, .05, .50), smoothstep(.5, .95, f)); diffuseColor.rgb *= mix(vec3(1.), c, b); }`); } }
  };
  let cache = {};
  /* Une copie par pièce et par vélo, pour pouvoir en éclairer une seule */
  function matiere(piece, nom, plus) { const k = piece + ':' + nom; if (!cache[k]) { const { p, color, ...o } = MATIERES[nom]; cache[k] = new (p ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ color: lin(color), ...o, ...plus }); } return cache[k]; }

  /* ---- Formes ---- */
  const lisser = (S, pas) => {
    const out = [], n = S.length;
    for (let i = 0; i < n - 1; i++) for (let q = 0; q < pas; q++) {
      const t = q / pas, a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(n - 1, i + 2)];
      out.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
    return [...out, S[n - 1]];
  };
  /* Un tube libre : sections [x, y, z, demi-largeur, demi-hauteur, exposant] ; exposant 2 = ovale, 4 = presque carré. large : la direction de la largeur, sinon en travers du vélo */
  function loft(S, pas = 6, seg = 28, large) {
    S = S.map(s => s.length < 6 ? [...s, 2] : s); if (pas > 1) S = lisser(S, pas); const n = S.length, P = [], I = [];
    const anneau = i => {
      const a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)], t = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), z = large ? V(...large) : Math.abs(t.z) > .9 ? V(1, 0, 0) : V(0, 0, 1);
      const L = z.sub(t.clone().multiplyScalar(z.dot(t))).normalize(), N = t.clone().cross(L), s = S[i], e = 2 / s[5];
      for (let j = 0; j < seg; j++) { const w = TAU * j / seg, c = Math.cos(w), d = Math.sin(w), u = s[3] * Math.sign(c) * Math.abs(c) ** e, v = s[4] * Math.sign(d) * Math.abs(d) ** e; P.push(s[0] + L.x * u + N.x * v, s[1] + L.y * u + N.y * v, s[2] + L.z * u + N.z * v); }
    };
    for (let i = 0; i < n; i++) anneau(i);
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); }
    for (const [i, sens] of [[0, -1], [n - 1, 1]]) { const o = P.length / 3; anneau(i); P.push(S[i][0], S[i][1], S[i][2]); for (let j = 0; j < seg; j++) { const a = o + j, b = o + (j + 1) % seg; sens > 0 ? I.push(a, b, o + seg) : I.push(b, a, o + seg); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const cyl = (a, b, r, r2 = r, seg = 24) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r2, r, d.length(), seg); g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()))); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g; };
  const tuyau = (pts, r, seg = 60, rad = 10) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, rad);
  const tour = (profil, seg = 96) => { const g = new T.LatheGeometry(profil.map(([r, z]) => new T.Vector2(r, z)), seg); g.rotateX(Math.PI / 2); return g; };
  const plaque = (forme, ep, z = 0, biseau = 0) => { const g = new T.ExtrudeGeometry(forme, { depth: ep - 2 * biseau, bevelEnabled: !!biseau, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, z - ep / 2 + biseau); return g; };
  /* Une roue dentée : rayon primitif pour une chaîne de 12,7 mm */
  const primitif = n => 12.7 / (2 * Math.sin(Math.PI / n));
  function denture(n, trou) {
    const s = new T.Shape(), r = primitif(n); for (let i = 0; i < n; i++) for (const [f, h] of [[-.5, -3.4], [-.3, -3.2], [-.13, 3.2], [.13, 3.2], [.3, -3.2]]) { const w = TAU * (i + f) / n, R = r + h; i || f > -.5 ? s.lineTo(Math.cos(w) * R, Math.sin(w) * R) : s.moveTo(Math.cos(w) * R, Math.sin(w) * R); }
    s.closePath(); if (trou) { const h = new T.Path(); h.absarc(0, 0, trou, 0, TAU, true); s.holes.push(h); } return s;
  }
  /* Un évidement en haricot, entre deux rayons et deux angles */
  const haricot = (r0, r1, a0, a1) => { const p = new T.Path(), m = (r1 - r0) * .32 / r1; p.absarc(0, 0, r1, a0 + m * .5, a1 - m * .5, false); p.absarc(0, 0, r0, a1 - m, a0 + m, true); p.closePath(); return p; };
  const gelule = (x0, y0, x1, y1, r0, r1 = r0) => { const s = new T.Shape(), w = Math.atan2(y1 - y0, x1 - x0), k = Math.acos((r0 - r1) / Math.hypot(x1 - x0, y1 - y0)); s.absarc(x0, y0, r0, w + k, w - k + TAU, false); s.absarc(x1, y1, r1, w - k, w + k, false); s.closePath(); return s; };

  /* ---- Inscriptions ---- */
  function inscription(l, h, dessin) { const c = document.createElement('canvas'); c.width = l; c.height = h; dessin(c.getContext('2d'), l, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }
  const mot = (texte, police, couleur, l, h, etire = 1) => inscription(l, h, g => { g.font = police; g.fillStyle = couleur; g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(l / 2, h / 2); g.scale(etire, 1); g.fillText(texte, 0, 0); });
  /* Posée entre deux points d'une face du vélo ; cote = 1 à droite, -1 à gauche (le texte se lit des deux côtés) */
  function decalque(tex, a, b, haut, cote) {
    const A = V(...a), B = V(...b); if (cote < 0) { [A.x, B.x] = [B.x, A.x];[A.y, B.y] = [B.y, A.y];[A.z, B.z] = [B.z, A.z]; }
    const d = B.clone().sub(A), u = d.clone().normalize(), n = V(0, 0, cote).sub(u.clone().multiplyScalar(u.z * cote)).normalize(), v = n.clone().cross(u), g = new T.PlaneGeometry(d.length(), haut);
    g.applyMatrix4(new T.Matrix4().makeBasis(u, v, n)); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    return new T.Mesh(g, new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: .45, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  }
  /* Posée sur un tube et courbée avec lui. Le texte va de la section A à la section B, ou suit toute une liste de sections (A) si le tube est cintré ; haut : sa hauteur sur la peau ; decale : de combien son milieu remonte */
  function enrouler(tex, A, B, haut, cote, decale = 0) {
    const S = B ? [0, .25, .5, .75, 1].map(f => A.map((v, i) => v + (B[i] - v) * f)) : A, Q = S.map(s => V(...s)), P = [], U = [], I = [], m = 16, n = S.length; let d = 0; const cum = Q.map((p, i) => d += i ? p.distanceTo(Q[i - 1]) : 0);
    S.forEach((s, i) => {
      const u = Q[Math.min(n - 1, i + 1)].clone().sub(Q[Math.max(0, i - 1)]).normalize(), z = V(0, 0, cote).sub(u.clone().multiplyScalar(u.z * cote)).normalize(), v = z.clone().cross(u), L = s[3] + .4, H = s[4] + .4;
      for (let j = 0; j <= m; j++) { const w = (decale + haut * (j / m - .5)) / (L + H) * 2, p = Q[i].clone().addScaledVector(z, L * Math.cos(w)).addScaledVector(v, H * Math.sin(w)); P.push(p.x, p.y, p.z); U.push(cum[i] / d, j / m); if (i < n - 1 && j < m) { const k = i * (m + 1) + j; I.push(k, k + m + 1, k + m + 2, k, k + m + 2, k + 1); } }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    return new T.Mesh(g, new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: .45, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  }
  /* Un arc de texte sur le flanc du pneu ; z1 quand le bord extérieur n'est pas dans le même plan */
  function arc(tex, r0, r1, a0, a1, z, z1 = z) {
    const n = 40, P = [], U = [], I = []; for (let i = 0; i <= n; i++) { const w = a0 + (a1 - a0) * i / n; for (const [r, v] of [[r0, 0], [r1, 1]]) { P.push(Math.cos(w) * r, Math.sin(w) * r, v ? z1 : z); U.push(i / n, v); } if (i < n) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    return new T.Mesh(g, new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false }));
  }

  /* Une demi-selle : sections [x, dessus, bord intérieur, bord extérieur, tombée vers l'extérieur, épaisseur] */
  function coque(S, c, m = 24) {
    S = lisser(S, 5); const P = [], I = [], n = S.length, tri = (a, b, d) => c > 0 ? I.push(a, d, b) : I.push(a, b, d), q = v => Math.sign(v) * Math.abs(v) ** (2 / 3);
    for (const [x, y, a, b, d, e] of S) for (let j = 0; j < m; j++) { const w = TAU * j / m, s = (1 + q(Math.cos(w))) / 2, i = Math.max(.2, a); P.push(x, y - d * s * s + (q(Math.sin(w)) - 1) * e / 2, (i + (b - i) * s) * c); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; tri(a, b, a + m); tri(b, b + m, a + m); }
    for (const [i, sens] of [[0, 1], [n - 1, -1]]) { const o = P.length / 3, [x, y, a, b, d, e] = S[i]; P.push(x, y - d / 4 - e / 2, (a + b) / 2 * c); for (let j = 0; j < m; j++) { const p = i * m + j, r = i * m + (j + 1) % m; sens > 0 ? tri(o, r, p) : tri(o, p, r); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  /* Une inscription qui épouse le dessus de cette demi-selle */
  function etoffe(S, c, i0, i1, s0, s1, tex) {
    S = lisser(S, 5).slice(i0, i1 + 1); const P = [], U = [], I = [], m = 10, n = S.length; S.forEach(([x, y, a, b, d, e], i) => { for (let j = 0; j <= m; j++) { const s = s0 + (s1 - s0) * j / m, f = i / (n - 1); P.push(x, y - d * s * s + (Math.cbrt(1 - Math.abs(2 * s - 1) ** 3) - 1) * e / 2 + .7, (a + (b - a) * s) * c); U.push(c > 0 ? f : 1 - f, 1 - j / m); if (i < n - 1 && j < m) { const k = i * (m + 1) + j; I.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); } } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return new T.Mesh(g, new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: .6, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  }

  /* ---- La chaîne : le tour exact des quatre pignons ---- */
  function courroie(C) { // C : [x, y, r, sens] ; sens 1 = horaire vu de droite
    const n = C.length, L = C.map((a, i) => { const b = C[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.atan2(dy, dx) - Math.asin((a[2] * a[3] - b[2] * b[3]) / Math.hypot(dx, dy)), nx = -Math.sin(t), ny = Math.cos(t); return [[a[0] + nx * a[2] * a[3], a[1] + ny * a[2] * a[3]], [b[0] + nx * b[2] * b[3], b[1] + ny * b[2] * b[3]]]; }), P = [];
    L.forEach(([p, q], i) => {
      P.push(p, q); const c = C[(i + 1) % n], r = L[(i + 1) % n][0]; let a = Math.atan2(q[1] - c[1], q[0] - c[0]), b = Math.atan2(r[1] - c[1], r[0] - c[0]);
      if (c[3] > 0) while (b > a) b -= TAU; else while (b < a) b += TAU; const k = Math.ceil(Math.abs(b - a) / .05); for (let j = 1; j < k; j++) { const w = a + (b - a) * j / k; P.push([c[0] + Math.cos(w) * c[2], c[1] + Math.sin(w) * c[2]]); }
    });
    P.push(P[0]); const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const total = cum[cum.length - 1];
    return { total, en(d) { d = ((d % total) + total) % total; let a = 0, b = cum.length - 1; while (b - a > 1) { const m = a + b >> 1; cum[m] <= d ? a = m : b = m; } const f = (d - cum[a]) / (cum[b] - cum[a] || 1); return [P[a][0] + (P[b][0] - P[a][0]) * f, P[a][1] + (P[b][1] - P[a][1]) * f]; } };
  }

  /* ---- Les cotes de chaque vélo ; le boîtier est à l'origine. ----
     Un vélo peut monter lui-même une pièce : la fonction du même nom dans « montage » remplace alors celle d'ici. */
  const MODELES = {
    urs: {
      AV: [643.3, 69], ROUE: 356, DIR: [.342, -.94], TETE: [410, 580], DOUILLE: 150, COL: 19, potence: { L: 50, angle: 0, texte: 'PRO' }, guidon: { R: 65, D: 105, w: 220, W: 263 }, selle: [0, 0],
      leviers: 'GRX', pedalier: { dents: 40, bras: 4, L: 172.5, texte: 'SHIMANO GRX' }, cassette: [46, 37, 32, 28, 24, 21, 19, 17, 15, 13, 11],
      jante: { r: 293, n: 24, texte: 'DT SWISS', p: [[293, -4], [296, -9], [304, -13.2], [312, -14], [318, -14], [318, -12], [311, -12], [311, 12], [318, 12], [318, 14], [312, 14], [304, 13.2], [296, 9], [293, 4], [293, -4]] },
      pneu: { R: 332.6, r: 22.4, textes: [['GRAVEL THUNDERO', ' HD', 1.6, .3], ['TUFO', '', -1.5, .12]], rangs: [...[-2, -1, 0, 1, 2].map(i => [Math.PI / 2 + i * .135, 200, 2.7, 1.1, 5.6, i % 2 ? .5 : 0]), ...[-1, 1].flatMap(c => [[Math.PI / 2 + c * .43, 180, 3.6, 1.7, 6.6, 0], [Math.PI / 2 + c * .63, 180, 3.8, 1.9, 6.6, .5], [Math.PI / 2 + c * .84, 150, 5.4, 2.5, 8.5, 0]])] }
    },
    triban: {
      AV: [590, 69], ROUE: 349, DIR: [.317, -.948], TETE: [376, 580], DOUILLE: 155, COL: 27, potence: { L: 90, angle: .1, texte: '90' }, guidon: { R: 72, D: 125, w: 210, W: 232 }, selle: [-8, 7],
      leviers: 'XLE', pedalier: { dents: 38, bras: 5, L: 170 }, cassette: [42, 36, 32, 28, 24, 21, 18, 15, 13, 11],
      jante: { r: 297, n: 28, texte: 'TRIBAN', p: [[297, -4], [300, -9], [308, -12.5], [318, -12.5], [318, -10.8], [311, -10.8], [311, 10.8], [318, 10.8], [318, 12.5], [308, 12.5], [300, 9], [297, 4], [297, -4]] },
      pneu: { R: 329, r: 19.4, textes: [['HUTCHINSON  OVERIDE', '', 1.6, .32], ['HUTCHINSON  OVERIDE', '', -1.5, .32]], rangs: [[Math.PI / 2, 170, 7, .7, 5, 0], ...[-1, 1].flatMap(c => [[Math.PI / 2 + c * .34, 170, 3, 1, 5.5, .5], [Math.PI / 2 + c * .56, 170, 3, 1.3, 5.5, 0], [Math.PI / 2 + c * .8, 150, 4, 1.8, 6.5, .5]])] }
    }
  };

  /* ---- Montage ---- */
  function creer(nom = 'urs') {
    cache = {}; const racine = new T.Group(), pieces = {}, eclats = [], tourne = { arriere: [], avant: [], pedalier: [], galets: [] }, urs = nom === 'urs';
    const modele = MODELES[nom], { AR = ARRIERE, AV, ROUE, DIR, TETE, DOUILLE, COL, potence, guidon, selle, pedalier, cassette, jante, pneu, montage = {} } = modele, SOL = AR[1] - ROUE;
    const piece = (k, eclat = [0, 0, 0]) => { const g = new T.Group(); g.userData.piece = k; racine.add(g); pieces[k] = g; eclats.push([g, V(...eclat)]); return g; };
    const mettre = (k, geo, mat, ou = pieces[k]) => { const m = new T.Mesh(geo, matiere(k, mat)); m.castShadow = m.receiveShadow = true; ou.add(m); return m; };
    const moyeu = (k, [x, y], liste, eclat) => { const g = new T.Group(), r = new T.Group(); g.add(r); r.position.set(x, y, 0); pieces[k].add(g); tourne[liste].push(r); if (eclat) eclats.push([g, V(...eclat)]); return r; };
    const semer = (k, geo, mat, matrices, ou) => { const m = new T.InstancedMesh(geo, matiere(k, mat), matrices.length); matrices.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = true; m.frustumCulled = false; m.raycast = () => { }; ou.add(m); return m; };
    const cotes = f => { f(1); f(-1); };
    const axe = d => [TETE[0] - DIR[0] * d, TETE[1] - DIR[1] * d, 0], tubeSelle = y => [-y * .2962, y, 0]; // le long du pivot (0 = haut de la douille) ; le long du tube de selle du Triban, à 73,5°
    const o = { modele, pieces, piece, mettre, moyeu, semer, cotes, axe, eclats, AR, AV, eclat: (g, ...v) => eclats.push([g, V(...v)]) }, fait = (k, ...a) => montage[k] ? (montage[k](o, ...a), true) : false;
    /* Un point de la fourche ou de la direction : d vers le bas depuis le haut de la douille, a vers l'avant du pivot */
    o.pivot = (d, a = 0, z = 0) => [TETE[0] + DIR[0] * d - DIR[1] * a, TETE[1] + DIR[1] * d + DIR[0] * a, z]; o.pente = Math.atan2(DIR[0], -DIR[1]);
    /* Tête et fourreaux d'un seul tenant. L va du milieu de la tête à une patte : [distance sous la douille, avancée, écart, demi-épaisseur, demi-profondeur, exposant] */
    o.arche = (L, mat) => { const S = L.map(([d, a, z, w, h, e = 2.4]) => [...o.pivot(DOUILLE + d, a, z), h, w, e]); mettre('fourche', loft([...S.slice(1).reverse().map(([x, y, z, ...r]) => [x, y, -z, ...r]), ...S], 7, 36, [-DIR[1], DIR[0], 0]), mat); };

    /* Cadre */
    piece('cadre');
    if (fait('cadre')); else if (urs) {
      mettre('cadre', loft([[1, -4, 0, 23, 23], [-8, 28, 0, 22, 22, 2.4], [-60, 209, 0, 18, 20, 2.4], [-105, 366, 0, 17, 18], [-131, 456.6, 0, 17, 17]]), 'petrole');
      mettre('cadre', loft([[-112, 421, 0, 15, 15, 2.6], [-60, 436, 0, 17, 16, 3.2], [120, 486, 0, 18, 17, 3.6], [330, 540, 0, 20, 20, 3.4], [416, 561, 0, 21, 22, 2.6]]), 'petrole');
      mettre('cadre', loft([[8, 16, 0, 30, 25, 2.6], [50, 64, 0, 27, 28, 3.6], [220, 252, 0, 25, 31, 4.2], [370, 418, 0, 24, 33, 3.8], [438, 494, 0, 22, 30, 2.8]]), 'petrole');
      mettre('cadre', loft([[410, 580, 0, 23, 24], [424, 541, 0, 22.5, 24], [446, 481, 0, 25, 27], [461.3, 439, 0, 29, 29]]), 'petrole');
      mettre('cadre', cyl([0, 0, -42], [0, 0, 42], 27, 27, 40), 'petrole');
      cotes(c => {
        mettre('cadre', loft([[-92, 330, 9 * c, 7, 11], [-118, 316, 30 * c, 6.5, 9], [-160, 288, 42 * c, 6, 8.5], [-280, 199, 53 * c, 6, 8], [-400, 110, 66 * c, 6, 9], [-420, 88, 69 * c, 5, 13, 3]]), 'petrole');
        mettre('cadre', loft([[-10, -4, 26 * c, 11, 19, 3], [-70, -1, 35 * c, 6.5, 17, 3], [-120, 6, 41 * c, 8, 14, 3], [-260, 34, 55 * c, 9, 15, 3.4], [-390, 58, 68 * c, 7, 17, 3.4], [-424, 67, 72 * c, 5, 19, 3]]), 'petrole');
      });
      for (const [x, y, nx, ny] of [[-31, 184, .96, .28], [-49, 247, .96, .28], [146, 214, -.74, .67], [189, 262, -.74, .67], [300, 552, -.25, .97], [352, 566, -.25, .97], [116, 100, .74, -.67]]) mettre('cadre', cyl([x, y, 0], [x + nx * 6, y + ny * 6, 0], 5, 4.4, 12), 'noir');
      const bmc = mot('BMC', '900 250px Arial, sans-serif', '#0a5069', 1024, 256, 1.75), un = mot('UNRESTRICTED', 'italic 800 100px Nunito, Arial, sans-serif', '#f4f7f8', 1024, 128, 1.05);
      cotes(c => { pieces.cadre.add(decalque(bmc, [150, 176, 25.6 * c], [345, 391, 24.8 * c], 47, c)); pieces.cadre.add(decalque(un, [-362, 53, 76 * c], [-218, 26, 61.2 * c], 17, c)); });
    } else {
      /* Tubes droits en alu : diagonale presque carrée, le reste rond et fin */
      mettre('cadre', loft([[...tubeSelle(-2), 20, 20], [...tubeSelle(60), 17, 18], [...tubeSelle(300), 15.5, 15.5], [...tubeSelle(479), 16, 16]]), 'mousse');
      mettre('cadre', loft([[-130, 452, 0, 13, 12], [-60, 466, 0, 14.5, 13, 2.6], [130, 503, 0, 15, 14, 2.8], [330, 543, 0, 15, 15.5, 2.6], [386, 554, 0, 15, 17]]), 'mousse');
      mettre('cadre', loft([[8, 10, 0, 23, 22, 2.6], [44, 48, 0, 20.5, 24, 3.4], [212, 232, 0, 20.5, 28, 3.8], [366, 399, 0, 21, 29, 3.6], [416, 454, 0, 21, 26, 2.8]]), 'mousse');
      mettre('cadre', loft([[...axe(0), 22, 22], [...axe(-50), 21, 21], [...axe(-120), 23, 23], [...axe(-DOUILLE), 26, 26]]), 'mousse'); mettre('cadre', cyl([0, 0, -36], [0, 0, 36], 23, 23, 40), 'mousse'); mettre('cadre', cyl([-157, 356, -31], [-157, 356, 31], 6, 6, 16), 'mousse');
      cotes(c => {
        mettre('cadre', loft([[-116, 400, 7 * c, 7, 9], [-140, 374, 26 * c, 6.5, 8.5], [-200, 312, 41 * c, 6, 8], [-300, 203, 55 * c, 6, 7.5], [-403, 94, 66 * c, 6, 8], [-420, 82, 69 * c, 5, 13, 3]]), 'mousse');
        mettre('cadre', loft([[-10, -4, 24 * c, 9, 13, 2.6], [-70, 0, 33 * c, 6.5, 11.5], [-130, 9, 41 * c, 7, 10.5], [-260, 34, 56 * c, 7.5, 10], [-390, 58, 68 * c, 7, 11, 2.6], [-424, 67, 72 * c, 5, 19, 3]]), 'mousse');
      });
      for (const [x, y, nx, ny] of [[-59, 200, .96, .28], [-78, 264, .96, .28], [128, 173, -.74, .67], [172, 220, -.74, .67]]) mettre('cadre', cyl([x + nx * 8, y + ny * 8, 0], [x + nx * 21, y + ny * 21, 0], 4.4, 4, 12), 'noir');
      const triban = mot('TRIBAN', '800 190px Nunito, Arial, sans-serif', '#1c2620', 1024, 224, 1.28), grvl = mot('GRVL 120', '800 84px Nunito, Arial, sans-serif', '#1c2620', 512, 112, 1.1);
      cotes(c => { pieces.cadre.add(decalque(triban, [118, 130, 21.6 * c], [318, 347, 21.8 * c], 42, c)); pieces.cadre.add(decalque(grvl, [262, 529.4, 15.6 * c], [336, 544.4, 15.6 * c], 16, c)); });
    }
    if (!montage.cadre) cotes(c => { mettre('cadre', cyl([...AR, 60 * c], [...AR, 79 * c], 11), 'noir'); mettre('cadre', cyl([...AR, 79 * c], [...AR, 80.5 * c], 6, 6, 6), 'acier'); });

    /* Fourche : blanche et noire sur l'URS, carbone gris sur le Triban */
    piece('fourche', [150, -10, 0]);
    if (fait('fourche')); else if (urs) {
      mettre('fourche', cyl([462.5, 436, 0], [466, 426, 0], 28, 27, 32), 'blanc');
      o.arche([[25, 2, 0, 17, 30], [27, 2, 14, 17, 29.6], [34, 2, 29, 16, 29.2], [48, 2, 41, 13.6, 29], [67, 3, 45.6, 11.6, 29, 2.7], [139, 11.7, 48, 10, 25, 2.9], [274, 26.4, 52, 9, 18, 2.9], [388, 38.5, 57, 7, 11]], 'blanc');
      cotes(c => {
        mettre('fourche', loft([[492, 387, 47 * c, 10.6, 13, 3], [510, 350, 49 * c, 11.4, 22, 3], [548, 272, 51 * c, 10.6, 19.5, 3], [596, 172, 54.5 * c, 9.6, 15, 3], [634, 92, 58 * c, 8.4, 12.5, 2.6], [645, 66, 59 * c, 7.6, 15]]), 'laque');
        for (const t of [.2, .42, .64]) mettre('fourche', cyl([520 + 112 * t, 330 - 232 * t, 56 * c], [520 + 112 * t, 330 - 232 * t, 64 * c], 4.6, 4, 12), 'bruni');
      });
    } else {
      mettre('fourche', cyl(axe(-DOUILLE - 6), axe(-DOUILLE - 18), 26, 26, 32), 'carbone');
      o.arche([[26, 1, 0, 16, 25], [28, 1, 14, 16, 24.6], [35, 1, 28, 15.4, 24.2], [49, .6, 38.5, 13.2, 24], [70, .3, 43.4, 11, 24, 2.7], [137, 5.7, 47, 9.5, 21, 2.9], [254, 19, 52, 8.6, 15.5, 2.9], [364, 34, 57.5, 7.6, 12], [400, 40.8, 59, 7.4, 14.5, 2]], 'carbone');
    }
    if (!montage.fourche) cotes(c => mettre('fourche', cyl([...AV, 48 * c], [...AV, 68 * c], 9.5), 'noir'));

    /* Direction : jeu de direction et entretoises */
    piece('direction', [40, 95, 0]); const rb = modele.rb || (urs ? 30 : 27.5), [bague, entretoise, rayonCol, finCol = COL] = modele.bagues || ['noir', 'mat', 19];
    mettre('direction', cyl(axe(0), axe(9), rb - 5, Math.min(21, rb - 4), 32), bague); mettre('direction', cyl(axe(9), axe(finCol), rayonCol, rayonCol, 32), entretoise); mettre('direction', cyl(axe(-DOUILLE), axe(-DOUILLE - 7.4), rb, rb, 32), bague);

    /* Potence : du pivot au cintre, puis le capot et ses quatre vis */
    piece('cintre', [90, 230, 0]); const A = axe(COL + 20), wp = Math.atan2(DIR[0], -DIR[1]) + potence.angle, u = [Math.cos(wp), Math.sin(wp)], long = (d, h = 0, z = 0) => [A[0] + u[0] * d - u[1] * h, A[1] + u[1] * d + u[0] * h, z], [bx, by] = long(potence.L), L = potence.L; Object.assign(o, { bx, by, long });
    if (!fait('cintre')) {
      mettre('cintre', cyl(axe(COL), axe(COL + 40), 19.5, 19.5, 28), 'noir'); mettre('cintre', cyl(axe(COL + 40), axe(COL + 44), 18, 14, 28), 'mat');
      mettre('cintre', loft([[...long(6), 18.5, 17, 3.6], [...long(L * .48), 15, 14, 3.8], [...long(L - 13), 21, 18, 3.8]]), 'noir'); mettre('cintre', cyl(long(L, 0, -21), long(L, 0, 21), 21.5, 21.5, 28), 'noir'); mettre('cintre', loft([[...long(L + 6), 21, 19, 4], [...long(L + 21), 20, 15, 3.4]], 1), 'noir');
      for (const h of [-10, 10]) mettre('cintre', cyl(long(-20, h, -13), long(-20, h, 13), 4, 4, 10), 'bruni');
      cotes(c => {
        mettre('cintre', cyl([bx, by, 20 * c], [bx, by, 92 * c], 15.9, 12.5), 'mat'); for (const h of [-13, 13]) mettre('cintre', cyl(long(L + 14, h, 14 * c), long(L + 23, h * .85, 14 * c), 3.2, 3.2, 8), 'bruni');
        pieces.cintre.add(decalque(mot(potence.texte, potence.police || 'italic 900 100px Arial, sans-serif', '#e6e9ec', 256, 128, 1.1), long(L * .48 - 13, 0, 16.4 * c), long(L * .48 + 13, 0, 16.4 * c), 13, c));
      });
    }
    fait('accessoires');

    /* Guidoline : elle suit le cintre jusqu'aux embouts. R : avancée, D : plongée, w et W : demi-largeur aux cocottes et en bas */
    piece('guidoline', [150, 330, 0]); const { R, D, w: wh, W: wb, tourne: tg = 0 } = guidon, ev = t => wh + (wb - wh) * t, guidoler = () => {
      const spire = inscription(64, 64, g => { const d = g.createLinearGradient(0, 0, 64, 0); d.addColorStop(0, '#fff'); d.addColorStop(.72, '#aaa'); d.addColorStop(.86, '#000'); d.addColorStop(1, '#fff'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); }); spire.wrapS = spire.wrapT = T.RepeatWrapping; spire.encoding = T.LinearEncoding; spire.repeat.set(34, 1);
      const ruban = modele.ruban || 'ruban'; matiere('guidoline', ruban, { bumpMap: spire, bumpScale: modele.ruban ? .05 : .5 }); const courbe = c => [[0, 0, 72], [0, 0, wh * .55], [1, 0, wh * .79], [R * .14, 0, wh * .925], [R * .5, 0, wh * .985], [R * .82, -D * .05, wh], [R, -D * .26, ev(.12)], [R * .97, -D * .56, ev(.36)], [R * .64, -D * .85, ev(.64)], [R * .12, -D * .98, ev(.85)], [-R * .5, -D, wb]].map(([x, y, z]) => [bx + x * Math.cos(tg) - y * Math.sin(tg), by + y * Math.cos(tg) + x * Math.sin(tg), z * c]); // tg : de combien le cintre est basculé vers le haut
      cotes(c => {
        const S = courbe(c), fin = S[10], g = tuyau(S, 15.4, 160, 18), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + uv.getY(i) / 34); mettre('guidoline', g, ruban);
        mettre('guidoline', cyl(fin, [fin[0] - 6, fin[1] - .4, fin[2] + .6 * c], 15.6, 12), 'mat'); mettre('guidoline', cyl([bx, by, 68 * c], [bx, by, 78 * c], 15.9, 15.9), 'mat');
      });
    };
    if (!fait('guidoline')) guidoler();

    /* Leviers : ils penchent avec l'évasement du cintre */
    piece('leviers', [300, 300, 0]); Object.assign(o, { R, D, wh, wb, tg });
    if (!fait('leviers')) {
      const marque = mot(MODELES[nom].leviers, 'italic 900 88px Arial, sans-serif', '#eceff2', 384, 96, 1.15);
      cotes(c => {
        const g = new T.Group(); g.position.set(bx + R - 92, by, wh * c); g.rotation.x = -c * Math.min(.14, (wb - wh) / D * .32); pieces.leviers.add(g); const l = (S, m) => mettre('leviers', loft(S), m, g);
        l([[58, -1, 0, 15.5, 17.5, 2.4], [76, 3, 0, 16, 21, 2.6], [104, 10, 0, 16, 24, 2.8], [130, 20, 0, 15.5, 26, 3], [150, 29, 0, 14, 23, 3]], 'mat');
        l([[134, 22, 0, 15, 19, 2.8], [141, 46, 0, 14.5, 17, 2.8], [148, 68, 0, 13.5, 14, 2.6], [152, 82, 0, 11, 11, 2.4], [153, 87, 0, 6, 6]], 'mat'); mettre('leviers', cyl([151, 27, -15.5], [151, 27, 15.5], 5, 5, 16), 'bruni', g);
        l([[152, 38, 0, 9.5, 8, 3], [160, 8, 0, 9, 6.5, 3], [163, -30, 0, 8, 5, 3], [168, -66, 0, 7, 4.5, 3], [178, -88, 0, 5.5, 3.6]], 'laque'); if (c > 0 || urs) l([[140, 6, -c, 5, 7, 3], [145, -16, -2 * c, 6, 10, 3], [151, -44, -3 * c, 4, 7]], 'laque');
        g.add(decalque(marque, [160, 12, 9.6 * c], [163.5, -36, 8.6 * c], 10, c));
      });
    }

    /* Durites de frein hydraulique et gaine dans le cadre pour l'URS ; tout en gaines, dehors, pour le Triban */
    if (fait('liquide')); else if (urs) { piece('liquide', [170, 150, 0]); mettre('liquide', tuyau([[bx + 2, by - 4, -66], [bx + 40, by - 20, -58], [bx + 50, by - 84, -42], [bx + 34, by - 152, -31], [484, 416, -34]], 2.6), 'mat'); mettre('liquide', tuyau([[bx + 2, by - 4, 60], [bx + 36, by - 18, 48], [bx + 38, by - 66, 34], [bx + 12, by - 106, 25], [434, 512, 21]], 2.6), 'mat'); }
    piece('cable', [-170, 20, 210]);
    if (fait('cable')); else if (urs) mettre('cable', tuyau([[bx + 2, by - 6, 48], [bx + 24, by - 26, 40], [bx + 18, by - 70, 32], [bx - 8, by - 92, 25], [424, 528, 21]], 2.3), 'mat');
    else {
      const sous = (t, z) => [34 + 400 * t, -10 + 440 * t, z];
      mettre('cable', tuyau([[bx + 2, by - 4, -66], [bx + 44, by - 26, -58], [bx + 46, by - 120, -48], [446, 440, -50], [470, 320, -62], [520, 200, -66], [538, 142, -58]], 2.5), 'mat');
      for (const [z, e] of [[8, 0], [-8, 6]]) mettre('cable', tuyau([[bx + 2, by - 5, 46 + z], [bx + 40 - e, by - 26, 44 + z], [bx + 34 - e, by - 110, 32], [430 - e, 480, 27 + z * .5], sous(.92, z), sous(.5, z), sous(.12, z * .8), [6, -29, z], ...(z > 0 ? [[-70, -17, 34], [-260, 20, 57], [-396, 44, 74]] : [[-70, -17, -34], [-230, 17, -54], [-330, 86, -60]])], 2.4, 160), 'mat');
    }
    if (!montage.cable) { mettre('cable', tuyau([[-396, 48, 76], [-440, 52, 84], [-476, 36, 88], [-478, 4, 88], [-452, -14, 86], [-430, -14, 84]], 2.4), 'mat'); mettre('cable', cyl([-430, -14, 84], [-412, -14, 83], 1, 1, 6), 'acier'); }

    /* Selle : la SMP VT30 (283 × 155 mm), évidée jusqu'au bec ; une selle pleine sur le Triban */
    const [sx, sy] = selle; piece('selle', [-30, 330, 0]);
    if (fait('selle')); else if (urs) {
      const S = [[-338, 703, 34, 50, 2, 6], [-331, 710, 27, 63, 5, 12], [-321, 717, 18, 71, 9, 16], [-307, 723, 8, 76, 14, 18], [-293, 726, 1, 77.5, 19, 19], [-273, 727, .4, 76, 24, 19], [-253, 725, .4, 67, 27, 19], [-236, 722, 5, 55, 26, 18], [-219, 719, 11.5, 44, 20, 17], [-196, 716, 11, 35.5, 14, 16], [-154, 714, 8.6, 29.5, 10, 15], [-112, 714, 5.5, 26, 9, 15], [-88, 711, 3, 22, 9, 15], [-73, 705, .3, 17, 9, 14], [-61, 696, .2, 11, 6, 11], [-55, 689, .2, 4, 2, 5]], logo = mot('SMP', 'italic 900 150px Arial, sans-serif', '#8b9098', 512, 160, 1.35), vt = mot('VT30', 'italic 900 90px Arial, sans-serif', '#6d727a', 256, 96, 1.1);
      cotes(c => { mettre('selle', coque(S, c), 'selle'); pieces.selle.add(etoffe(S, c, 14, 38, .38, .84, logo), etoffe(S, c, 53, 57, .25, .8, vt)); mettre('selle', tuyau([[-304, 700, 26 * c], [-272, 682, 23 * c], [-236, 672, 21 * c], [-172, 672, 21 * c], [-134, 682, 16 * c], [-84, 697, 8 * c]], 3.6), 'bruni'); });
    } else {
      mettre('selle', loft([[-326, 716, 0, 30, 5, 2.4], [-318, 716, 0, 58, 10, 2.6], [-290, 713, 0, 70, 13, 2.6], [-250, 707, 0, 63, 13, 2.6], [-205, 703, 0, 41, 13, 2.4], [-155, 704, 0, 25, 14], [-105, 706, 0, 20, 14], [-78, 704, 0, 17, 12], [-68, 701, 0, 8, 6]].map(([x, y, ...r]) => [x + sx, y + sy, ...r]), 6, 40), 'selle');
      cotes(c => mettre('selle', tuyau([[-300, 700, 26 * c], [-270, 682, 23 * c], [-232, 672, 21 * c], [-176, 672, 21 * c], [-140, 682, 16 * c], [-96, 698, 8 * c]].map(([x, y, z]) => [x + sx, y + sy, z]), 3.6), 'bruni'));
    }
    piece('tige', [-70, 190, 0]);
    if (!fait('tige')) {
      const col = urs ? [[-128, 447, 0], [-133, 464, 0]] : [tubeSelle(468), tubeSelle(486)];
      mettre('tige', cyl(urs ? [-117, 408, 0] : tubeSelle(430), [-186 + sx, 648 + sy, 0], 13.6, 13.6, 32), 'noir'); mettre('tige', loft([[-184 + sx, 640 + sy, 0, 13, 14], [-194 + sx, 656 + sy, 0, 16, 15, 3], [-206 + sx, 667 + sy, 0, 20, 12, 3.4]]), 'noir'); mettre('tige', cyl([-205 + sx, 672 + sy, -29], [-205 + sx, 672 + sy, 29], 7, 7, 16), 'mat');
      mettre('tige', cyl(...col, 20, 20, 32), 'mat'); mettre('tige', cyl([col[0][0] - 24, col[0][1] + 5, -9], [col[0][0] - 24, col[0][1] + 5, 9], 5, 5, 12), 'bruni');
    }

    /* Garmin Varia RTL515 (99 × 40 × 20 mm), sanglé sur la tige et tourné vers l'arrière */
    if (urs) {
      piece('varia', [-260, 20, 0]); const g = new T.Group(), b = new T.Group(); g.position.set(-160, 556, 0); g.rotation.z = .28; b.rotation.y = -Math.PI / 2; g.add(b); pieces.varia.add(g); const face = 44, boitier = new T.Shape(); boitier.absarc(0, 29.5, 17.4, 0, Math.PI, false); boitier.absarc(0, -29.5, 17.4, Math.PI, TAU, false); boitier.closePath();
      mettre('varia', cyl([0, -11, 0], [0, 11, 0], 15.4), 'mat', b); mettre('varia', cyl([0, 0, 10], [0, 0, 27], 13, 13), 'mat', b); mettre('varia', plaque(boitier, 19.7, face - 9.85, 2.4), 'boitier', b);
      mettre('varia', cyl([0, 27, face - .5], [0, 27, face + .9], 14.6, 14.2, 40), 'laque', b); mettre('varia', cyl([0, 27, face], [0, 27, face + 1.6], 12.8, 12, 40), 'feu', b); cotes(c => mettre('varia', new T.BoxGeometry(1.4, 15, 8).translate(19.3 * c, 25, face - 8), 'feu', b));
      const led = new T.Mesh(new T.CircleGeometry(4.6, 24), new T.MeshBasicMaterial({ color: lin('#ff6a4a').multiplyScalar(3) })); led.position.set(0, 27, face + 1.8); b.add(led); b.add(decalque(mot('GARMIN', '800 84px Arial, sans-serif', '#59606a', 512, 96, 1.1), [9, -38, face + .3], [9, -8, face + .3], 5.6, 1));
    }

    /* Roues : jante, rayons, moyeu */
    const cercle = tour(jante.p), rayon = new T.CylinderGeometry(1.15, 1.15, 1, 6), ecrou = new T.CylinderGeometry(2.4, 2.4, 12, 8), nr = jante.n, { mat: mj = 'mat', rayons: mr = 'noir', ecrous: me = 'bruni', moyeu: mm = 'noir', croix = [.98, .98] } = jante;
    const roue = (k, c, liste, [zg, zd, demi], eclat) => {
      piece(k, eclat); const g = moyeu(k, c, liste), M = [], E = []; mettre(k, cercle, mj, g); const torsion = croix[liste === 'avant' ? 0 : 1];
      for (let i = 0; i < nr; i++) {
        const cote = i % 2 ? 1 : -1, z = cote > 0 ? zd : zg, s = i % 4 < 2 ? 1 : -1, w = TAU * (Math.floor(i / 2) * 2 + (cote > 0 ? .62 : 0)) / nr, h = w + s * torsion, a = V(Math.cos(h) * 24, Math.sin(h) * 24, z), b = V(Math.cos(w) * (jante.r + 1), Math.sin(w) * (jante.r + 1), cote * 2.5), d = b.clone().sub(a), q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
        M.push(new T.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), q, V(1, d.length(), 1))); E.push(new T.Matrix4().compose(b.clone().addScaledVector(d.normalize(), -5), q, V(1, 1, 1)));
      }
      const cible = new T.Mesh(new T.RingGeometry(95, Math.min(296, jante.r + 3), 40), matiere(k, 'mat')); cible.visible = false; cible.material.side = T.DoubleSide; g.add(cible); // on peut toucher la roue entre deux rayons
      semer(k, rayon, mr, M, g); semer(k, ecrou, me, E, g);
      mettre(k, tour([[0, zg - 10], [13, zg - 10], [15, zg - 4], [28, zg - 3], [28, zg + 1], [15, zg + 6], [12, 0], [15, zd - 6], [28, zd - 1], [28, zd + 3], [15, zd + 4], [13, zd + 8], [0, zd + 8]], 40), mm, g); mettre(k, cyl([0, 0, -demi], [0, 0, demi], 9.5), 'bruni', g);
      if (fait('roue', k, g)) return; const t = mot(jante.texte, 'italic 900 84px Arial, sans-serif', urs ? '#e9ecef' : '#7d858e', 512, 96, 1.05), zt = jante.p[3][1]; for (const w of [.5, 3.64]) cotes(c => g.add(arc(t, 303, 314, w + .13 * c, w - .13 * c, (Math.abs(zt) + .3) * c)));
    };
    const [mav, mar] = modele.moyeux || [[-25, 34, 49], [-37, 20, 66]]; roue('roue_av', AV, 'avant', mav, [420, 0, 0]); roue('roue_ar', AR, 'arriere', mar, [-390, 0, 0]);

    /* Pneus : gomme, flancs beiges, crampons du vrai dessin et étiquette noire */
    const { R: Rp, r: rp } = pneu, bande = [], flancs = [1, -1].map(c => { const p = []; for (let i = 0; i <= 10; i++) { const w = -.72 + i / 10 * 1.32; p.push([Rp + Math.sin(w) * rp, c * Math.cos(w) * rp]); } return tour(c > 0 ? p.reverse() : p); }); for (let i = 0; i <= 14; i++) { const w = .58 + i / 14 * (Math.PI - 1.16); bande.push([Rp + Math.sin(w) * (rp - .8), Math.cos(w) * (rp + .2)]); }
    const roule = tour(bande.reverse()), crampon = new T.BoxGeometry(1, 1, 1), crampons = []; for (const [w, n, l, h, L, dec, biais = 0] of pneu.rangs)
      for (let i = 0; i < n; i++) { const a = TAU * (i + dec) / n, r = Rp + Math.sin(w) * (rp - .6), z = Math.cos(w) * (rp - .6), q = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), a).multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -(Math.PI / 2 - w))); if (biais) q.multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), biais)); crampons.push(new T.Matrix4().compose(V(Math.cos(a) * r, Math.sin(a) * r, z), q, V(h * 2, L, l))); }
    const [b0, b1] = pneu.bande || [-8, 4], etiquettes = pneu.textes.map(([t, rouge, w, e, c1 = '#f3f1ec', c2 = '#ff3b2f']) => [inscription(Math.round(e * 3400 * 12 / (b1 - b0)), 104, (g, l, h) => { g.fillStyle = '#141416'; g.fillRect(0, 0, l, h); g.font = 'italic 900 76px Arial, sans-serif'; g.textBaseline = 'middle'; const a = g.measureText(t).width, b = g.measureText(rouge).width, k = Math.min(1.15, (l - 60) / (a + b)) * (pneu.etire || 1); g.translate((l - (a + b) * k) / 2, h / 2 + 4); g.scale(k, 1); g.fillStyle = c1; g.fillText(t, 0, 0); g.fillStyle = c2; g.fillText(rouge, a, 0); }), w, e]);
    const gommer = (k, c, liste, eclat) => {
      piece(k, eclat); const g = moyeu(k, c, liste); mettre(k, roule, 'gomme', g); flancs.forEach(f => mettre(k, f, pneu.flanc || 'flanc', g)); semer(k, crampon, 'gomme', crampons, g);
      for (const [t, w, e] of etiquettes) cotes(c => g.add(arc(t, Rp + b0, Rp + b1, w + e * c, w - e * c, (rp + .5) * c)));
    };
    gommer('pneu_av', AV, 'avant', [800, 0, 0]); gommer('pneu_ar', AR, 'arriere', [-770, 0, 0]);

    /* Disques et étriers, côté gauche. RT-CL800 : piste en acier sur une étoile noire, serrée au centre */
    const rond = (r, trou) => { const f = new T.Shape(); f.absarc(0, 0, r, 0, TAU, false); if (trou) { const h = new T.Path(); h.absarc(0, 0, trou, 0, TAU, true); f.holes.push(h); } return f; };
    if (!fait('freins')) {
      piece('disques'); const percer = (f, r) => { for (let i = 0; i < 36; i++) { const h = new T.Path(), w = TAU * i / 36, d = r[i % 3]; h.absarc(Math.cos(w) * d, Math.sin(w) * d, 2.2, 0, TAU, true); f.holes.push(h); } return f; };
      const etoile = rond(urs ? 65 : 80), nb = urs ? 5 : 6; for (let i = 0; i < nb; i++) etoile.holes.push(haricot(urs ? 25 : 27, urs ? 55 : 62, TAU * i / nb + .1, TAU * (i + 1) / nb - (urs ? .22 : .1)));
      const lots = urs ? [[plaque(percer(rond(80, 63), [67, 71.5, 76]), 1.9), 'acier'], [plaque(etoile, 3, 0, .5), 'laque']] : [[plaque(percer(etoile, [67, 71.5, 76]), 1.9), 'acier']];
      for (const [c, l, z, e] of [[AV, 'avant', -40, [420, 0, -170]], [AR, 'arriere', -57, [-390, 0, -170]]]) { const g = moyeu('disques', c, l, e); for (const [f, m] of lots) mettre('disques', f, m, g).position.z = z; mettre('disques', cyl([0, 0, z - 5], [0, 0, z + 5], 17, 17, 24), 'noir', g).castShadow = false; }
      const etrier = (k, x, y, w, z) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.z = w; pieces[k].add(g); mettre(k, loft([[-32, 0, 0, 12, 9, 3], [-22, 1, 0, 18, 14, 3.4], [0, 2, 0, 20, 16, 3.6], [22, 1, 0, 18, 14, 3.4], [32, 0, 0, 12, 9, 3]]), 'noir', g); mettre(k, cyl([-8, 3, -23], [-8, 3, 23], 11, 11, 24), 'mat', g); mettre(k, new T.BoxGeometry(22, 20, 5).translate(2, -12, 0), 'bruni', g); for (const u of [-27, 27]) mettre(k, cyl([u, 5, 0], [u, 14, 0], 4, 4, 8), 'bruni', g); if (!urs && !modele.hydraulique) mettre(k, loft([[-8, 3, -25, 7, 3, 3], [16, 22, -25, 5, 3, 3]], 1), 'mat', g); };
      piece('plaq_av', [420, 60, -330]); etrier('plaq_av', AV[0] - 55, AV[1] + 55, -1.12, -44); piece('plaq_ar', [-300, 60, -330]); etrier('plaq_ar', AR[0] + 68.4, AR[1] + 21, .24, -58); if (urs) mettre('plaq_ar', tuyau([[-330, 92, -60], [-296, 74, -62], [-250, 48, -62], [-214, 36, -58]], 2.5), 'mat');
    }

    /* Transmission */
    const { cog: COG = 21, centre = 5, pas = 3.7, mats: mc = ['maille', 'bruni'] } = modele.transmission || {}, Z = 47, dents = cassette, DP = pedalier.dents; o.Z = Z;
    piece('cassette', [-390, 0, 190]); const cas = moyeu('cassette', AR, 'arriere'); dents.forEach((n, i) => mettre('cassette', plaque(denture(n, i < dents.length - 1 ? primitif(dents[i + 1]) - 9 : 12), 1.8, Z + (i - centre) * pas), mc[i % 2], cas)); mettre('cassette', cyl([0, 0, Z - 20], [0, 0, Z + 21], 13.5), 'bruni', cas);
    piece('plateau', [0, 0, 260]); const ped = moyeu('plateau', [0, 0], 'pedalier');
    if (!fait('plateau', ped)) {
      const pl = denture(DP), nb2 = pedalier.bras; for (let i = 0; i < nb2; i++) pl.holes.push(haricot(34, 65, TAU * i / nb2 + .16 + .3, TAU * (i + 1) / nb2 - .16 + .3));
      mettre('plateau', plaque(pl, 3.6, Z), 'noir', ped); mettre('plateau', cyl([0, 0, Z - 3], [0, 0, 68], 22, 20, 32), 'noir', ped); mettre('plateau', cyl([0, 0, -68], [0, 0, 68], 12, 12, 20), 'bruni', ped); for (let i = 0; i < nb2; i++) { const w = TAU * i / nb2 + .3; mettre('plateau', cyl([Math.cos(w) * 57, Math.sin(w) * 57, Z - 5], [Math.cos(w) * 57, Math.sin(w) * 57, Z + 5], 5, 5, 12), 'bruni', ped); }
      if (!urs) mettre('plateau', plaque(rond(84, 74), 2.4, Z + 5.5, .4), 'mat', ped); // le protège-chaîne
      cotes(c => { mettre('plateau', loft([[-14 * c, 0, 62 * c, 7, 16, 2.6], [10 * c, 0, 63 * c, 8, 17, 2.8], [70 * c, 0, 68 * c, 7.5, 13, 3], [140 * c, 0, 73 * c, 7, 12, 3], [178 * c, 0, 75 * c, 6.5, 13.5, 2.6]]), 'laque', ped); mettre('plateau', cyl([0, 0, 68 * c], [0, 0, 72.5 * c], 12, 11, 24), 'bruni', ped); });
      if (pedalier.texte) ped.add(decalque(mot(pedalier.texte, 'italic 900 88px Arial, sans-serif', '#eceff2', 640, 110, .92), [44, 0, 73.6], [128, 0, 80.2], 13, 1));
    }
    piece('pedales', [0, 0, 420]); const pp = [1, -1].map(c => { const g = new T.Group(); pieces.pedales.add(g); mettre('pedales', cyl([0, 0, 74 * c], [0, 0, 92 * c], 6, 6, 16), 'acier', g); if (!fait('pedale', g, c)) mettre('pedales', loft([[0, 0, 88 * c, 26, 8, 3], [0, 0, 98 * c, 42, 10, 4], [0, 0, 140 * c, 44, 10, 4], [0, 0, 158 * c, 32, 8, 3]], 4), 'mat', g); if (c < 0) eclats.push([g, V(0, 0, -840)]); return [g, c]; });
    piece('boitier', [0, 0, 130]); cotes(c => mettre('boitier', cyl([0, 0, 42 * c], [0, 0, 46.5 * c], 24, 22, 32), 'bruni')); mettre('boitier', cyl([0, 0, -44], [0, 0, 44], 17, 17, 24), 'noir');

    /* Dérailleur */
    piece('derailleur', [-300, -20, 150]); const [G1, G2] = modele.galets || [[-419, -36], [-452, -104]], rg = primitif(11);
    if (!fait('derailleur', G1, G2)) {
      mettre('derailleur', plaque(gelule(-424, 58, -414, 30, 13, 11), 7, 75), 'bruni'); mettre('derailleur', cyl([-414, 30, 70], [-414, 30, 94], 13, 12, 28), 'noir');
      mettre('derailleur', loft([[-413, 32, 87, 8, 9, 3], [-399, 14, 89, 9, 9.5, 3.6], [-396, -8, 84, 9, 9.5, 3.6], [-408, -27, 78, 8, 9, 3]]), 'noir'); mettre('derailleur', loft([[-429, 24, 82, 5, 5, 3], [-424, 2, 80, 5, 5.5, 3], [-424, -18, 76, 5, 5, 3]]), 'laque');
      mettre('derailleur', cyl([-411, -30, 52], [-411, -30, 84], 16, 15, 32), 'noir'); mettre('derailleur', cyl([-411, -30, 84], [-411, -30, 86], 9, 9, 6), 'bruni');
      for (const z of [Z + 6.5, Z - 6.5]) mettre('derailleur', plaque(gelule(...G1, ...G2, 17, 13), 1.8, z, .3), 'noir');
    }
    for (const c of [G1, G2]) { const g = moyeu('derailleur', c, 'galets'); mettre('derailleur', plaque(denture(11, 4), 3, Z), 'mat', g); mettre('derailleur', cyl([0, 0, Z - 9], [0, 0, Z + 9], 4.5, 4.5, 12), 'bruni', g); }

    /* Chaîne : un maillon sur deux est large */
    piece('chaine', [0, 0, 340]); const tourc = courroie([[0, 0, primitif(DP), 1], [...G2, rg, 1], [...G1, rg, -1], [...AR, primitif(COG), 1]]), N = 2 * Math.round(tourc.total / 25.4), pasC = tourc.total / N;
    const maillon = (e, r) => { const l = new T.Shape(), k = pasC / 2; l.absarc(-k, 0, r, Math.PI * .28, Math.PI * 1.72, false); l.quadraticCurveTo(0, -r * .5, k + Math.cos(Math.PI * 1.28) * r, Math.sin(Math.PI * 1.28) * r); l.absarc(k, 0, r, Math.PI * 1.28, Math.PI * 2.72, false); l.quadraticCurveTo(0, r * .5, -k + Math.cos(Math.PI * .28) * r, Math.sin(Math.PI * .28) * r); return [plaque(l, 1, e), plaque(l, 1, -e)]; };
    const files = [maillon(2.7, 4), maillon(1.6, 3.9)].map(p => p.map(g => { const m = new T.InstancedMesh(g, matiere('chaine', 'maille'), N / 2); m.castShadow = true; m.frustumCulled = false; pieces.chaine.add(m); return m; })), axes = new T.InstancedMesh(new T.CylinderGeometry(2.2, 2.2, 7, 8).rotateX(Math.PI / 2), matiere('chaine', 'bruni'), N); axes.frustumCulled = false; pieces.chaine.add(axes);
    const M = new T.Matrix4(), q = new T.Quaternion(), UN = V(1, 1, 1), zz = V(0, 0, 1); let phase = 0;
    /* Fait avancer la transmission de d millimètres de chaîne */
    function pedaler(d) {
      phase += d; const wp = -phase / primitif(DP) - .06, wr = -phase / primitif(COG); tourne.pedalier.forEach(g => g.rotation.z = wp); tourne.arriere.forEach(g => g.rotation.z = wr); tourne.avant.forEach(g => g.rotation.z = wr); tourne.galets.forEach((g, i) => g.rotation.z = (i ? -1 : 1) * phase / rg);
      pp.forEach(([g, c]) => g.position.set(Math.cos(wp) * pedalier.L * c, Math.sin(wp) * pedalier.L * c, 0));
      for (let i = 0; i < N; i++) { const a = tourc.en(phase + i * pasC), b = tourc.en(phase + (i + 1) * pasC); q.setFromAxisAngle(zz, Math.atan2(b[1] - a[1], b[0] - a[0])); M.compose(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Z), q, UN); files[i % 2].forEach(m => m.setMatrixAt(i >> 1, M)); M.compose(V(a[0], a[1], Z), q, UN); axes.setMatrixAt(i, M); }
      files.flat().concat(axes).forEach(m => m.instanceMatrix.needsUpdate = true);
    }
    pedaler(0);
    let ouvert = 0; const eclater = k => { ouvert = k; for (const [g, v] of eclats) if (!pp.some(([p]) => p === g)) g.position.copy(v).multiplyScalar(k); };
    /* Les pédales gauches tournent ET s'éclatent : on les décale à part */
    const base = pedaler; const tout = d => { base(d); const v = eclats.find(([g]) => g === pp[1][0])[1]; pp[1][0].position.z = v.z * ouvert; };
    const decal = k => { const e = eclats.find(([g]) => g === pieces[k]); return e ? e[1] : V(0, 0, 0); };
    racine.scale.setScalar(.001); racine.position.y = -SOL / 1000;
    /* Les points d'étiquette suivent la géométrie ; une pièce absente du modèle garde le sien */
    const place = { cintre: [bx, by + 12, 10], guidoline: [bx + R * .9, by - D * .62, ev(.4)], leviers: [bx + R + 51, by + 70, wh], direction: [...axe(4).slice(0, 2), 10], liquide: [bx + 46, by - 92, -40], selle: [-270 + sx, 722 + sy, 24], pneu_av: [AV[0], urs ? 411 : 406, 10], roue_av: [AV[0] + 197, -138, 8], disques: [AV[0] + 39, 112, -40], plaq_av: [AV[0] - 55, 130, -58], ...(urs ? {} : { fourche: [506, 236, 52], cadre: [212, 232, 21], tige: [-170, 574, 13] }), ...modele.reperes };
    const suit = k => { const [x, y, z] = VUES[k][0]; return /_ar$|cassette|derailleur|cable/.test(k) ? [x + (AR[0] - ARRIERE[0]), y + (AR[1] - ARRIERE[1]), z] : VUES[k][0]; }; // ce qui tient à la roue arrière la suit
    const vues = Object.fromEntries(Object.keys(VUES).map(k => [k, [place[k] || suit(k), ...(modele.angles?.[k] || VUES[k].slice(1))]]));
    return { racine, pieces, vues, sol: SOL, pedaler: tout, eclater: k => { eclater(k); tout(0); }, decal };
  }

  /* Où pointe l'étiquette de chaque pièce, et d'où on la regarde le mieux : angle du plateau, distance (m), hauteur de vue */
  const VUES = {
    cadre: [[205, 236, 26], .25, 2.6, .1], fourche: [[566, 236, 54], .75, 1.5, .12], direction: [[409, 584, 10], .6, 1, .25], cintre: [[465, 640, 10], 1.15, 1.2, .4], guidoline: [[553, 560, 221], .45, 1.1, .12], leviers: [[608, 700, 212], .5, 1, .12],
    liquide: [[497, 540, -40], 2.5, 1, .2], cable: [[-478, 10, 88], -.35, .8, .1], selle: [[-270, 720, 20], .85, .95, .62], tige: [[-162, 562, 13], -.2, 1.1, .12], varia: [[-212, 566, 0], 1.12, .62, .16],
    pneu_av: [[643, 411, 10], .85, 1.5, .1], pneu_ar: [[-424, 411, 10], -.85, 1.5, .1], roue_av: [[840, -138, 8], .35, 2, .08], roue_ar: [[-616, -138, 8], -.35, 2, .08],
    disques: [[682, 112, -40], 2.75, 1.1, .1], plaq_av: [[588, 130, -58], 2.6, .85, .15], plaq_ar: [[-356, 94, -72], 3.6, .85, .15],
    chaine: [[-190, 98, 50], -.15, 1.5, .1], cassette: [[-424, 120, 62], -.45, .8, .1], plateau: [[62, -50, 52], .2, .95, .08], boitier: [[0, 0, 46], .95, .75, .05], derailleur: [[-436, -70, 58], -.4, .75, .05], pedales: [[172, -4, 130], .45, .95, .2]
  };
  return { creer, MODELES, outils: { MATIERES, V, T, TAU, lisser, loft, cyl, tuyau, tour, plaque, primitif, denture, haricot, gelule, inscription, mot, decalque, enrouler, arc, coque, etoffe } };
})();
