/* D'autres vélos pour l'atelier, dans le repère de js/velo3d.js : le Bianchi Mega Pro L, le Rockrider 5.1, le Sunn Maxe remonté en gravel et le Peugeot Performance 5000.
   Chacun donne ses cotes et monte lui-même les pièces que le BMC et le Triban n'ont pas. */
(() => {
  const { MATIERES, V, T, TAU, lisser, loft, cyl, tuyau, tour, plaque, primitif, denture, haricot, gelule, inscription, mot, enrouler, arc, coque, etoffe } = Velo3D.outils, PI = Math.PI;

  /* ---- Outils communs ---- */
  const COTES = [1, -1], entre = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), plus = (a, b) => a.map((v, i) => v + (b[i] || 0));
  /* Un trait d'épaisseur variable, à découper dans une plaque : points [x, y, demi-largeur] */
  function trait(S, pas = 5) {
    const P = pas > 1 ? lisser(S, pas) : S, n = P.length, g = [], d = [], pente = i => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    P.forEach(([x, y, w], i) => { const t = pente(i); g.push([x - Math.sin(t) * w, y + Math.cos(t) * w]); d.unshift([x + Math.sin(t) * w, y - Math.cos(t) * w]); });
    const bout = (i, t0) => [1, 2, 3, 4, 5].map(j => { const t = t0 - PI * j / 6; return [P[i][0] + Math.cos(t) * P[i][2], P[i][1] + Math.sin(t) * P[i][2]]; });
    return new T.Shape([...g, ...bout(n - 1, pente(n - 1) + PI / 2), ...d, ...bout(0, pente(0) - PI / 2)].map(p => new T.Vector2(...p)));
  }
  const rectangle = (l, h, r) => { const s = new T.Shape(), x = l / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; };
  const troue = (f, ...trous) => { f.holes.push(...trous); return f; }, rond = (x, y, r) => { const h = new T.Path(); h.absarc(x, y, r, 0, TAU, true); return h; };
  /* Dessinée de face (x : largeur, y : hauteur), la forme est dressée en travers du vélo */
  const face = (forme, ep, x = 0, biseau = 0) => plaque(forme, ep, x, biseau).applyMatrix4(new T.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)));
  /* Dessinée du dessus (x : avant, y : largeur) */
  const dessus = (forme, ep, y = 0, biseau = 0) => plaque(forme, ep, 0, biseau).rotateX(PI / 2).translate(0, y, 0);
  /* Un mot étiré aux dimensions de sa place */
  const titre = (texte, couleur, l, h, { police = '900', nom = 'Arial, sans-serif', gras = 0, corps = .98, fond, contour } = {}) => inscription(l, h, g => {
    if (fond) { g.fillStyle = fond; g.fillRect(0, 0, l, h); } g.font = `${police} ${h * corps}px ${nom}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; const m = g.measureText(texte), b = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    g.translate(l / 2, h / 2 + b); g.scale((l * .96 - gras * 2) / m.width, 1); if (contour) { g.strokeStyle = contour; g.lineWidth = gras * 2 + h * .06; g.strokeText(texte, 0, 0); } g.fillStyle = g.strokeStyle = couleur; if (gras) { g.lineWidth = gras; g.strokeText(texte, 0, 0); } g.fillText(texte, 0, 0);
  });
  /* Un nom en lettres carrées, tracé à main levée dans une grille de 4 sur 5 */
  const LETTRES = { r: 'M0 5V1.2Q0 0 1.2 0H3.6', o: 'M1 0H3Q4 0 4 1V4Q4 5 3 5H1Q0 5 0 4V1Q0 0 1 0Z', c: 'M4 0H1Q0 0 0 1V4Q0 5 1 5H4', k: 'M0 0V5M0 2.6H2.8Q4 2.6 4 1.4V0M2.8 2.6Q4 2.6 4 3.8V5', i: 'M0 0V5', d: 'M0 0H3Q4 0 4 1V4Q4 5 3 5H0Z', e: 'M4 5H1Q0 5 0 4V1Q0 0 1 0H3Q4 0 4 1V2.6H0', P: 'M0 5V0H3Q4 0 4 1V2.1Q4 3.1 3 3.1H0', E: 'M4 0H0V5H4M0 2.5H3.7', U: 'M0 0V4Q0 5 1 5H3Q4 5 4 4V0', G: 'M4 0H1Q0 0 0 1V4Q0 5 1 5H4V2.7H2.4', T: 'M0 0H4M2 0V5' }; LETTRES.O = LETTRES.o;
  const lettrer = (g, texte, l, h, couleur, { trait = 1.15, ecart = 1.9, bout = 'round' } = {}) => { const large = [...texte].map(c => c === 'i' ? 0 : c === 'r' ? 3.6 : 4), total = large.reduce((a, b) => a + b + ecart, -ecart), k = (l - 12) / (total + trait), m = (h - 10) / (5 + trait); g.save(); g.translate(6 + k * trait / 2, 5 + m * trait / 2); g.scale(k, m); g.strokeStyle = couleur; g.lineWidth = trait; g.lineCap = bout; g.lineJoin = bout === 'round' ? 'round' : 'miter'; [...texte].forEach((c, i) => { g.stroke(new Path2D(LETTRES[c])); g.translate(large[i] + ecart, 0); }); g.restore(); };
  /* Des deux côtés d'un tube, lisible de chacun. A et B vont de l'arrière vers l'avant */
  const deux = (o, k, tex, A, B, haut, decale = 0) => COTES.forEach(c => o.pieces[k].add(enrouler(tex, c > 0 ? A : B, c > 0 ? B : A, haut, c, decale)));
  /* Le même sens de lecture des deux côtés : pour un tube de selle */
  const memeSens = (o, k, tex, A, B, haut, decale = 0) => COTES.forEach(c => o.pieces[k].add(enrouler(tex, A, B, haut, c, decale)));
  /* Le long d'une base cintrée, entre x0 et x1 : S est la liste de sections du tube, côté droit. tex reçoit le côté */
  const surBase = (o, tex, S, x0, x1, haut, cotes = COTES) => cotes.forEach(c => { const L = lisser(S.map(s => s.length < 6 ? [...s, 2] : s), 8).filter(s => s[0] >= x0 && s[0] <= x1).sort((a, b) => (a[0] - b[0]) * c).map(([x, y, z, ...r]) => [x, y, z * c, ...r]); o.pieces.cadre.add(enrouler(typeof tex === 'function' ? tex(c) : tex, L, null, haut, c)); });
  const poser = (o, k, x, y, rot = 0) => { const g = new T.Group(); g.position.set(x, y, 0); g.rotation.z = rot; o.pieces[k].add(g); return g; };
  const vis = (o, k, x, y, z0, z1, r = 4, mat = 'acier', ou) => o.mettre(k, cyl([x, y, z0], [x, y, z1], r, r, 14), mat, ou);

  /* Serrage rapide : un écrou à droite, le levier à gauche */
  const rapide = (o, k, [x, y], z, vers = 1) => {
    vis(o, k, x, y, z, z + 11, 8.5, 'alu'); vis(o, k, x, y, -z, -z - 12, 9, 'alu'); o.mettre(k, plaque(trait([[0, 0, 7], [8 * vers, 18, 5.5], [10 * vers, 38, 5], [6 * vers, 56, 4]]), 4, 0, 1).translate(x, y, -z - 14), 'alu');
  };
  const patte = (o, mat, trou = true) => { // les pattes arrière et celle du dérailleur
    const [x, y] = o.AR; COTES.forEach(c => { o.mettre('cadre', plaque(gelule(x, y, x + 32, y - 2, 13, 8.5), 6, 68 * c, 1), mat); o.mettre('cadre', plaque(gelule(x, y, x + 21, y + 33, 13, 8), 5.6, 68 * c, 1), mat); }); o.mettre('cadre', plaque(gelule(x + 2, y - 4, x + 8, y - 28, 11, 9), 6, 70, 1), mat);
  };

  /* Selle : sections [x, dessus, demi-largeur, tombée des bords, épaisseur] */
  const q = v => Math.sign(v) * Math.abs(v) ** (2 / 3), CREUX = 2.4;
  function assise(S, m = 40) {
    S = lisser(S, 5); const P = [], I = [], n = S.length; for (const [x, y, b, d, e] of S) for (let j = 0; j < m; j++) { const w = TAU * j / m, s = q(Math.cos(w)); P.push(x, y - d * Math.abs(s) ** CREUX + (q(Math.sin(w)) - 1) * e / 2, b * s); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; I.push(a, a + m, b, b, a + m, b + m); }
    for (const [i, sens] of [[0, 1], [n - 1, -1]]) { const c = P.length / 3, [x, y, , d, e] = S[i]; P.push(x, y - e / 2, 0); for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; sens > 0 ? I.push(c, a, b) : I.push(c, b, a); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  /* Un motif qui épouse le dessus de cette selle, de s0 à s1 en travers (-1 : bord gauche, 1 : bord droit) */
  function broder(o, S, i0, i1, s0, s1, tex, envers) {
    S = lisser(S, 5).slice(i0, i1 + 1); const P = [], U = [], I = [], m = 16, n = S.length;
    S.forEach(([x, y, b, d, e], i) => { for (let j = 0; j <= m; j++) { const s = s0 + (s1 - s0) * j / m, f = i / (n - 1); P.push(x, y - d * Math.abs(s) ** CREUX + (Math.cbrt(1 - Math.abs(s) ** 3) - 1) * e / 2 + .8, b * s); U.push(envers ? 1 - f : f, 1 - j / m); if (i < n - 1 && j < m) { const k = i * (m + 1) + j; I.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); } } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); o.pieces.selle.add(new T.Mesh(g, new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: .5, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })));
  }
  const rails = (o, dx, dy, mat = 'bruni') => COTES.forEach(c => o.mettre('selle', tuyau([[-306, 700, 28 * c], [-274, 682, 23 * c], [-236, 672, 21.5 * c], [-172, 672, 21.5 * c], [-134, 683, 15 * c], [-92, 699, 7 * c]].map(([x, y, z]) => [x + dx, y + dy, z]), 3.6), mat));
  const reglee = (S, dx, dy) => S.map(([x, y, ...r]) => [x + dx, y + dy, ...r]);
  /* Tige de selle dans l'axe du tube : s donne un point du tube, haut est la hauteur du chariot */
  function tige(o, s, d0, haut, mat, r = 13.6, tete = mat) {
    const y1 = s(1)[1], t = s(haut / y1), [x, y] = t; o.mettre('tige', cyl(s(d0), t, r, r, 32), mat); o.mettre('tige', loft([[x + 2, y - 10, 0, r, r + .4], [x - 4, y + 4, 0, 16, 15, 3], [x - 14, y + 15, 0, 20, 10, 3.4]]), tete); o.mettre('tige', cyl([x - 13, y + 23, -29], [x - 13, y + 23, 29], 7, 7, 16), tete); o.mettre('tige', loft([[x - 36, y + 29, 0, 17, 4, 4], [x + 10, y + 29, 0, 17, 4, 4]], 1), tete); vis(o, 'tige', x - 13, y + 22, -9, 9, 9.5, 'bruni');
  }
  const collier = (o, s, d, r, mat) => o.mettre('tige', cyl(s(d - 8), s(d + 8), r, r, 32), mat);

  /* Un point du repère d'un frein, remis dans celui du vélo */
  const vers = ([x, y], rot, [a, b, c]) => [x + a * Math.cos(rot) - b * Math.sin(rot), y + a * Math.sin(rot) + b * Math.cos(rot), c];
  /* Étrier sur jante, à double pivot, tenu par sa vis en [x, y] ; la jante est à « jeu » en dessous. sens : 1 vers l'avant, -1 vers l'arrière ; cote : celui du câble */
  function etrierJante(o, k, [x, y], rot, sens, jeu, cote = 1) {
    const g = poser(o, k, x, y, rot), X = v => v * sens, m = (geo, mat) => o.mettre(k, geo, mat, g), bas = -jeu, bras = S => trait(S.map(([a, b, w]) => [a * cote, b, w]));
    m(cyl([X(-16), 0, 0], [X(21), 0, 0], 4.6, 4.6, 16), 'acier'); m(cyl([X(19), 0, 0], [X(24), 0, 0], 8, 7, 16), 'alu');
    m(face(bras([[2, 6, 8], [-16, 11, 7.5], [-28, -4, 6.5], [-29, bas * .6, 6], [-23, bas, 6.5]]), 9, X(5) * -1, 1.5), 'alu'); // le bras du fond
    m(face(bras([[-2, 0, 9], [13, 14, 8], [27, 3, 7], [29, bas * .55, 6], [23, bas, 6.5]]), 9, X(14.5) * -1, 1.5), 'alu');
    m(face(bras([[10, 12, 6], [22, 24, 5.5], [33, 33, 5]]), 7, X(14.5) * -1, 1), 'alu'); m(cyl([X(14), 26, 33 * cote], [X(14), 50, 33 * cote], 4.6, 4, 12), 'bruni'); m(face(bras([[-26, 2, 4], [-34, 16, 3.6], [-36, 32, 3]]), 4, X(5) * -1, .8), 'alu');
    COTES.forEach(c => { m(new T.BoxGeometry(50, 9, 5).translate(X(6), bas, 16.4 * c), 'alu'); m(new T.BoxGeometry(52, 8.4, 7).translate(X(6), bas, 13.4 * c), 'gomme'); m(cyl([X(9), bas, 17 * c], [X(9), bas, 30 * c], 4.4, 4.4, 12), 'acier'); });
  }
  /* V-brake : deux bras sur leurs pivots, la jante est à « jeu » au-dessus */
  function vbrake(o, k, [x, y], rot, sens, jeu, cote) {
    const g = poser(o, k, x, y, rot), X = v => v * sens, m = (geo, mat) => o.mettre(k, geo, mat, g);
    COTES.forEach(c => {
      m(loft([[X(8), -8, 42 * c, 7, 7, 3], [X(13), 18, 41 * c, 6, 8.5, 3], [X(15), 55, 38 * c, 5.4, 7, 3], [X(14), 98, 31 * c, 5, 5.6, 3]]), 'noir'); vis(o, k, X(9), 0, 30 * c, 52 * c, 3, 'acier', g); m(cyl([X(-8), 0, 41 * c], [X(19), 0, 41 * c], 5.4, 5.4, 14), 'acier');
      m(loft([[X(5) - 34, jeu + 1, 18 * c, 4, 5, 3], [X(5), jeu - 1, 18.6 * c, 5.4, 6, 3], [X(5) + 34, jeu - 5, 18 * c, 4, 5, 3]], 3), 'gomme'); m(cyl([X(9), jeu, 20 * c], [X(9), jeu, 50 * c], 4, 4, 12), 'acier'); m(cyl([X(9), jeu, 46 * c], [X(9), jeu, 52 * c], 6.6, 6.6, 14), 'bruni');
    });
    m(cyl([X(14), 96, -30], [X(14), 96, 32], 1.1, 1.1, 6), 'acier'); m(cyl([X(14), 96, 12 * cote], [X(14), 96, -22 * cote], 3, 4.4, 12), 'gomme');
    m(tuyau([[X(14), 96, 8 * cote], [X(14), 96, 34 * cote], [X(14), 101, 50 * cote], [X(14), 118, 57 * cote], [X(14), 138, 57 * cote]], 2.8, 30), 'alu');
  }

  /* Pédalier : anneaux [dents, z, matière, rayon du trou], une étoile à cinq branches et les manivelles */
  function pedalier(o, ped, { anneaux, etoile: [n, r, z, mat, larg = 8], bras, trappu = 1, garde, texte, coul = '#30343a' }) {
    const m = (geo, mt) => o.mettre('plateau', geo, mt, ped); for (const [d, z, mt, trou] of anneaux) m(plaque(denture(d, trou), 3, z, .4), mt);
    for (let i = 0; i < n; i++) { const w = TAU * i / n + .3, c = Math.cos(w), s = Math.sin(w), P = (d, zz, ep, l) => [c * d, s * d, zz, ep, l, 2.8]; m(loft([P(12, 60, 6, 13), P(30, z + 4, 4.5, larg * 1.25), P(r * .7, z, 3.6, larg), P(r + 5, z, 3, larg * 1.05)]), mat); m(cyl([c * r, s * r, z - 5], [c * r, s * r, z + 5.4], 5.2, 5.2, 14), 'acier'); }
    if (garde) m(rondelle(garde[0], garde[1], 2.6, garde[2]), garde[3]);
    m(cyl([0, 0, -70], [0, 0, 70], 11, 11, 20), 'bruni'); m(cyl([0, 0, o.Z], [0, 0, 66], 21, 19, 32), bras);
    COTES.forEach(c => { m(loft([[-15 * c, 0, 62 * c, 7, 15 * trappu, 2.4], [8 * c, 0, 63 * c, 8, 16.5 * trappu, 2.6], [70 * c, 0, 68 * c, 7, 12 * trappu, 2.8], [140 * c, 0, 73 * c, 6.4, 11 * trappu, 2.8], [o.modele.pedalier.L * c, 0, 75 * c, 6.5, 13 * trappu, 2.4], [(o.modele.pedalier.L + 11) * c, 0, 75.4 * c, 4, 7 * trappu, 2.2]]), bras); m(cyl([0, 0, 68 * c], [0, 0, 72 * c], 11, 10, 24), 'acier'); m(cyl([0, 0, 71.8 * c], [0, 0, 72.6 * c], 6, 6, 6), 'bruni'); });
    if (texte) COTES.forEach(c => ped.add(Velo3D.outils.decalque(titre(texte, coul, 640, 96, { police: 'italic 900', corps: .9 }), [40 * c, 0, 73.6 * c], [124 * c, 0, 80 * c], 11, c)));
  }
  const rondelle = (r, trou, ep, z) => tour([[trou, z - ep / 2], [trou, z + ep / 2], [r, z + ep / 2], [r, z - ep / 2], [trou, z - ep / 2]].reverse(), 128); // bien ronde, au contraire d'une plaque découpée

  /* Pédale à cage : deux flasques, deux barrettes crantées */
  function cage(o, g, c, mat, corps, reflet) {
    const m = (geo, mt) => o.mettre('pedales', geo, mt, g); m(loft([[0, 0, 84 * c, 13, 10, 3], [0, 0, 118 * c, 15, 11, 3], [0, 0, 152 * c, 12, 9, 3]], 4), corps);
    for (const z of [94, 160]) m(plaque(troue(rectangle(84, 25, 8), rond(-26, 0, 6), rond(26, 0, 6)), 3, z * c, .5), mat);
    for (const x of [-1, 1]) { const f = new T.Shape(); f.moveTo(-34, -11); f.lineTo(34, -11); for (let i = 0; i <= 8; i++) { f.lineTo(34 - i * 8.5, i % 2 ? 7 : 12.5); } f.closePath(); m(plaque(f, 3, 0, .5).rotateY(PI / 2).translate(41 * x, 0, 127 * c), mat); if (reflet) m(new T.BoxGeometry(3.4, 11, 40).translate(43.4 * x, -2, 127 * c), reflet); }
    for (const x of [-22, 22]) m(cyl([x, 0, 94 * c], [x, 0, 160 * c], 3, 3, 10), corps);
  }

  /* Dérailleur arrière : B sa vis sur la patte, G1 et G2 les axes de ses galets */
  function derailleur(o, G1, G2, { corps, cage: mc, dore = corps, r = 1, texte }) {
    const [x, y] = o.AR, B = [x + 8, y - 30], K = [G1[0] + 6 * r, G1[1] + 7 * r], m = (g, mt) => o.mettre('derailleur', g, mt), Z = o.Z;
    m(cyl([...B, 72], [...B, 96], 12.5 * r, 11 * r, 28), corps); m(cyl([...B, 96], [...B, 98], 6, 6, 6), 'bruni');
    m(loft([[B[0] + 1, B[1] + 2, 88, 8 * r, 9 * r, 3], [B[0] + 14 * r, B[1] - 13 * r, 91, 8.5 * r, 9.5 * r, 3.4], [K[0] + 14 * r, K[1] + 21 * r, 86, 8.5 * r, 9.5 * r, 3.4], [K[0] + 2, K[1] + 2, 79, 7.5 * r, 9 * r, 3]]), corps);
    m(loft([[B[0] - 12 * r, B[1] - 5, 83, 5, 5, 3], [B[0] - 9 * r, B[1] - 24 * r, 82, 5, 5.6, 3], [K[0] - 10 * r, K[1] + 8, 77, 5, 5, 3]]), dore);
    m(cyl([...K, 53], [...K, 86], 15 * r, 14 * r, 32), corps); m(cyl([...K, 86], [...K, 88], 8, 8, 6), 'bruni');
    for (const z of [Z + 6.5, Z - 6.5]) m(plaque(gelule(...G1, ...G2, 15 * r, 12 * r), 1.8, z, .3), mc);
    if (texte) o.pieces.derailleur.add(Velo3D.outils.decalque(texte, [B[0] + 9, B[1] - 8, 100.4], [K[0] + 13, K[1] + 14, 95.5], 11, 1));
  }
  /* Dérailleur avant : un collier sur le tube de selle et une fourchette au-dessus du grand plateau. R : rayon de ce plateau, w : l'angle de son milieu */
  function deravant(o, s, d, r, R, w, Z, mat, eclat) {
    const g = new T.Group(); o.pieces.derailleur.add(g); o.eclat(g, ...eclat); const m = (geo, mt) => o.mettre('derailleur', geo, mt, g), secteur = (r0, r1, a0, a1) => { const f = new T.Shape(); f.absarc(0, 0, r1, a0, a1, false); f.absarc(0, 0, r0, a1, a0, true); f.closePath(); return f; };
    if (r) m(cyl(s(d - 7), s(d + 7), r + 2.6, r + 2.6, 32), mat); m(plaque(secteur(R + 1, R + 19, w - .24, w + .34), 1.8, Z + 7.4, .4), mat); m(plaque(secteur(R - 9, R + 17, w - .2, w + .34), 1.8, Z - 6.4, .4), mat);
    m(face(rectangle(16, 5, 1), 9, 0).rotateZ(w - PI / 2).translate(Math.cos(w + .3) * (R + 17), Math.sin(w + .3) * (R + 17), Z), mat);
    const p = s(d), a = [Math.cos(w) * (R + 16), Math.sin(w) * (R + 16)]; m(loft([[p[0], p[1], 14, 6, 8, 3], [(p[0] + a[0]) / 2 - 4, (p[1] + a[1]) / 2 + 3, 26, 6, 9, 3], [a[0], a[1], 38, 4, 8, 3]]), mat);
  }

  /* Une poignée de cintre de course : ce qu'on y dessine suit le cintre basculé. Rend de quoi retrouver un de ses points */
  function cocotte(o, c, dessin) {
    const g = new T.Group(), d = o.R - 92; g.position.set(o.bx + d * Math.cos(o.tg), o.by + d * Math.sin(o.tg), o.wh * c); g.rotation.set(-c * Math.min(.14, (o.wb - o.wh) / o.D * .32), 0, o.tg); o.pieces.leviers.add(g); dessin((S, m, pas) => o.mettre('leviers', loft(S, pas), m, g), (geo, m) => o.mettre('leviers', geo, m, g), g); g.updateMatrix();
    o.vers = o.vers || {}; o.vers[c] = p => V(...p).applyMatrix4(g.matrix).toArray();
  }
  /* Shimano STI : corps noir, leviers argentés et gaines qui sortent sur le côté, par un capuchon de couleur */
  function sti(o, bouchon, groupe) {
    const nom = titre('SHIMANO', '#3b4048', 512, 90, { police: 'italic 900' }), cent = groupe && titre(groupe, '#3b4048', 200, 110, { police: 'italic 900' });
    COTES.forEach(c => cocotte(o, c, (l, m, g) => {
      l([[58, -1, 0, 15.5, 17.5, 2.4], [78, 3, 0, 15.5, 20.5, 2.6], [104, 11, 0, 15.5, 23, 2.8], [126, 25, 0, 15, 24, 3], [140, 46, 0, 14.4, 20, 3], [147, 68, 0, 13, 14, 2.8], [150, 80, 0, 8, 7]], 'mat');
      l([[153, 82, 0, 9, 6, 2.6], [159, 68, 0, 13, 8.5, 2.8], [163, 48, 0, 14.4, 10, 3], [165, 28, 0, 13, 9, 3], [167, 8, 0, 10, 7, 3]], 'alu'); l([[166, 14, 0, 11, 6.5, 3], [172, -12, 0, 10, 5, 3], [177, -46, 0, 8.6, 4.4, 3], [185, -80, 0, 7.6, 4, 3], [198, -106, 0, 6.4, 3.6, 2.6], [206, -114, 0, 4, 3]], 'alu');
      l([[156, 14, -5 * c, 5, 6, 3], [161, -12, -6 * c, 6, 8, 3], [166, -38, -7 * c, 5.6, 9, 3], [170, -56, -7 * c, 3.6, 6]], 'bruni'); m(cyl([154, 74, 0], [162, 85, 0], 9.6, 7.4, 24), bouchon); m(cyl([152, 64, -8 * c], [153, 65, -21 * c], 5.6, 4.6, 16), bouchon);
      g.add(Velo3D.outils.decalque(nom, [174, 58, 5 * c], [175, 14, 5 * c], 7, c)); if (cent) g.add(Velo3D.outils.decalque(cent, [167, 40, 14.8 * c], [167, 26, 13.6 * c], 8, c));
    }));
  }
  /* Où se posent les étiquettes qui suivent les roues */
  const surRoues = ({ AV: [x, y], AR: [u, v], ROUE: r, jante }) => ({ pneu_av: [x, y + r - 8, 8], pneu_ar: [u, v + r - 8, 8], roue_av: [x + jante.r * .69, y - jante.r * .73, 8], roue_ar: [u - jante.r * .69, v - jante.r * .73, 8] });
  /* Une gaine se tend en un seul arc : une courbe de Bézier entre deux points, tirée par b et c */
  const courbe = (a, b, c, d, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return a.map((_, k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); });
  const gaine = (o, pts, mat = 'mat', r = 2.5, seg = 90) => o.mettre('cable', tuyau(pts, r, seg), mat), fil = (o, a, b) => o.mettre('cable', cyl(a, b, .8, .8, 6), 'acier');

  /* ---- Bianchi Mega Pro L : alu 7005, fourche carbone, freins sur jante et triple plateau ---- */
  const s74 = d => [-.2756 * d, .9613 * d, 0], OR = '#f0c808', FREIN = { av: { p: [451.6, 405.5], rot: .297 }, ar: { p: [-226.8, 380.5], rot: -.575 } };
  /* Coups de pinceau céleste ; ils s'effilent vers la gauche, ou vers la droite si « envers » */
  const pinceau = (l, h, traits, envers) => inscription(l, h, g => { if (envers) { g.translate(l, 0); g.scale(-1, 1); } g.fillStyle = '#35c3bd'; for (const [x0, y0, x1, y1, e] of traits) { const mx = (x0 + x1) / 2 * l, my = (y0 + y1) / 2 * h; g.beginPath(); g.moveTo(x0 * l, y0 * h); g.quadraticCurveTo(mx, my - e * h * 1.6, x1 * l, y1 * h); g.quadraticCurveTo(mx, my + e * h * .5, x0 * l, y0 * h); g.fill(); } });
  const bianchi = {
    AR: [-404, 70], AV: [576, 70], ROUE: 336, DIR: [.2924, -.9563], TETE: [389, 535], DOUILLE: 118, COL: 30, rb: 22.5, bagues: ['noir', 'alu', 17.5], potence: { L: 100, angle: -.25, texte: 'Bianchi', police: 'italic 900 62px Arial, sans-serif' },
    guidon: { R: 80, D: 138, w: 205, W: 205, tourne: .2 }, ruban: 'bleu', selle: [0, 0], pedalier: { dents: 52, L: 170 }, cassette: [25, 23, 21, 19, 17, 15, 14, 13, 12], transmission: { cog: 17, centre: 4, pas: 4.3 }, galets: [[-392, -12], [-410, -72]],
    jante: { r: 294, n: 20, mat: 'laque', rayons: 'noir', ecrous: 'alu', moyeu: 'laque', croix: [.55, .98], p: [[294, -3], [297, -7], [304.5, -9.7], [318, -9.8], [318, -8.2], [311, -8.2], [311, 8.2], [318, 8.2], [318, 9.8], [304.5, 9.7], [297, 7], [294, 3], [294, -3]] }, moyeux: [[-32, 32, 49], [-36, 20, 64]],
    pneu: { R: 323.4, r: 12.6, flanc: 'gomme', bande: [-5.6, 3], etire: .8, textes: [1.25, -1.9].map(w => ['Continental   ', 'ULTRA SPORT', w, .34, '#e98a2b', '#f1f0ea']), rangs: [-1, 1].map(c => [PI / 2 + c * .5, 150, .9, .3, 9, 0, c * .5]) },
    montage: {
      cadre(o) {
        const m = (S, mat = 'indigo') => o.mettre('cadre', loft(S), mat), dt = d => [.68 * d, .733 * d + 2, 0], TT = x => [x, 508, 0, 17, 17.5], ST = d => [...s74(d), 17.4, 17.4], DT = d => [...dt(d), 20.5, 21.8], BASE = [[-8, -3, 24, 9, 12], [-70, 9, 31, 7.6, 12], [-160, 27, 43, 7.6, 10.5], [-300, 53, 59, 7, 9], [-386, 68, 67, 5.5, 8.5]];
        m([[...s74(0), 19, 19], [...s74(60), 17.4, 17.4], [...s74(300), 17.4, 17.4], [...s74(541), 17.4, 17.4]]); m([[-150, 508, 0, 16, 16.5], TT(0), TT(300), [397, 508, 0, 16.4, 18.5]]); m([[...dt(6), 20, 20], DT(70), DT(500), [...dt(608), 19.5, 24]]);
        m([[...o.axe(1), 20, 20], [...o.axe(-14), 18.6, 18.6], [...o.axe(-104), 18.6, 18.6], [...o.axe(-119), 20.5, 20.5]]); o.mettre('cadre', cyl([0, 0, -34], [0, 0, 34], 20.5, 20.5, 40), 'indigo');
        COTES.forEach(c => { m([[-139, 496, 9 * c, 7, 9], [-162, 461, 24 * c, 7.5, 8.5], [-212, 382, 34 * c, 7.5, 8.5], [-300, 244, 50 * c, 7, 8], [-392, 97, 65 * c, 6, 7.5]]); m(BASE.map(([x, y, z, ...r]) => [x, y, z * c, ...r])); });
        patte(o, 'indigo'); o.mettre('cadre', cyl([-209, 370, -32], [-209, 370, 32], 6, 6, 16), 'indigo'); o.mettre('cadre', cyl([-64, 8, -30], [-64, 8, 30], 6, 6, 16), 'indigo'); rapide(o, 'cadre', o.AR, 74);
        for (const [x, y, a, b] of [[...dt(230).slice(0, 2), -.733, .68], [...dt(294).slice(0, 2), -.733, .68], [...s74(205).slice(0, 2), .9613, .2756], [...s74(269).slice(0, 2), .9613, .2756]]) o.mettre('cadre', cyl([x + a * 15, y + b * 15, 0], [x + a * 25, y + b * 25, 0], 4.4, 4, 12), 'noir');
        const nom = (l, h, gras) => titre('Bianchi', OR, l, h, { gras, corps: 1.2 });
        deux(o, 'cadre', nom(1536, 222, 15), DT(150), DT(478), 40); memeSens(o, 'cadre', nom(1024, 170, 11), ST(240), ST(418), 27);
        const coups = [[0, .72, .95, .5, .1], [.02, .3, .8, .32, .12], [.1, .95, .9, .75, .08], [.2, .06, 1, .15, .07]];
        COTES.forEach(c => { const a = TT(168), b = TT(312); o.pieces.cadre.add(enrouler(pinceau(1024, 180, coups, c > 0), c > 0 ? a : b, c > 0 ? b : a, 25, c)); }); surBase(o, c => pinceau(1024, 120, coups, c > 0), BASE, -215, -40, 17);
        deux(o, 'cadre', nom(1024, 150, 9), TT(120), TT(242), 17);
        deux(o, 'cadre', inscription(320, 160, (g, l, h) => { g.textAlign = 'center'; g.fillStyle = '#e9d873'; g.font = '700 66px Nunito, Arial, sans-serif'; g.fillText('PRO L', l / 2, 62); g.fillStyle = OR; g.fillRect(6, 78, l - 12, 72); g.fillStyle = '#17164a'; g.font = '900 50px Arial, sans-serif'; g.fillText('LITE ALLOY', l / 2, 132, l - 28); }), TT(-76), TT(-30), 23);
        o.mettre('cadre', cyl(s74(131), s74(194), 17.9, 17.9, 40), 'jaune'); deux(o, 'cadre', inscription(512, 110, (g, l, h) => { g.fillStyle = '#d7e6ee'; g.fillRect(0, 8, l, h - 16); g.fillStyle = '#2aa79f'; g.font = 'italic 900 56px Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText('Bianchi', 14, h / 2 + 3); g.fillStyle = '#31537c'; g.font = '800 30px Arial, sans-serif'; g.fillText('HANDMADE', 262, 42); g.fillText('IN ITALY', 262, 78); }), DT(62), DT(150), 17);
      },
      fourche(o) {
        const P = o.pivot; o.mettre('fourche', cyl(P(125), P(140), 21, 21, 32), 'laque');
        const L = [[22, 1, 0, 12.5, 19.6], [24, 1, 11, 12.5, 19.6], [30, .6, 22, 12, 20], [44, .2, 30.4, 10.8, 20.4], [66, 0, 34, 9.5, 20.4], [122, 1, 36.6, 8.6, 19.5], [222, 7, 41.5, 7.8, 15.5], [312, 23, 46, 6.8, 11.5], [368, 38, 49, 5.8, 9]]; o.arche(L, 'laque');
        COTES.forEach(c => { o.mettre('fourche', plaque(gelule(...P(484, 37).slice(0, 2), ...o.AV, 9, 11), 6, 49 * c, 1), 'noir'); });
        const blanc = inscription(256, 150, (g, l, h) => { g.fillStyle = '#e8edee'; g.fillRect(0, 0, l, h); g.fillStyle = '#28a89f'; g.fillRect(70, 16, 170, 62); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = '900 54px Arial, sans-serif'; g.fillText('BIAN', 76, 50, 158); g.fillStyle = '#28a89f'; g.font = 'italic 800 40px Arial, sans-serif'; g.fillText('Handmade', 24, 112, 210); });
        const S = d => { const k = L.findIndex(l => l[0] > d - 118), [a, b] = [L[k - 1], L[k]], [e, v, z, l, h] = entre(a, b, (d - 118 - a[0]) / (b[0] - a[0])); return [...P(e + 118, v, -z), l, h]; }; o.pieces.fourche.add(enrouler(blanc, plus(S(232), [9, 3]), plus(S(232), [-9, -3]), 16, -1)); rapide(o, 'fourche', o.AV, 54, -1);
      },
      accessoires(o) { // la sonnette, contre la potence
        const m = (geo, mat) => o.mettre('cintre', geo.rotateX(-PI / 2).rotateZ(-.15).translate(o.bx - 2, o.by + 17, -52), mat); m(tour([[0, 17], [14, 16.2], [21, 12], [24, 5], [24.4, 0], [23, 0], [23, -1], [0, -1]].reverse(), 40), 'cuivre'); m(tour([[0, -2], [22.6, -2], [23.6, -5], [22, -10], [0, -11]].reverse(), 40), 'cuivre'); m(tour([[0, .5], [22, .5], [22, -3], [0, -3]].reverse(), 40), 'mat');
      },
      leviers(o) { sti(o, 'celeste', '105'); },
      cable(o) {
        const { bx, by } = o; COTES.forEach(c => { // chaque gaine passe en arc devant la douille et finit de l'autre côté
          const [x, y, z] = o.vers[c]([153, 65, -21 * c]); gaine(o, courbe([x, y, z], [x + 62 + 8 * c, y + 6, z - 118 * c], [508 + 8 * c, 548, -30 * c], [390, 398, -24 * c]), 'celeste'); fil(o, [390, 398, -19 * c], [24, -14, -9 * c]);
        });
        { const f = vers(FREIN.av.p, FREIN.av.rot, [14, 50, 33]); gaine(o, courbe([bx + 2, by - 6, -30], [bx + 46, by - 14, -34], [f[0] - 14, f[1] + 82, 40], f)); } fil(o, vers(FREIN.av.p, FREIN.av.rot, [14, 50, 33]), vers(FREIN.av.p, FREIN.av.rot, [14, 4, 33]));
        gaine(o, [[bx + 2, by - 6, -36], [bx + 20, by - 26, -36], [bx - 20, by - 62, -28], [386, 498, -23], [330, 489, -9], [100, 488, -6], [-100, 488, -8], [-128, 488, -22], [-176, 500, -30], vers(FREIN.ar.p, FREIN.ar.rot, [-14, 50, -33])], 'mat', 2.5, 160); fil(o, vers(FREIN.ar.p, FREIN.ar.rot, [-14, 50, -33]), vers(FREIN.ar.p, FREIN.ar.rot, [-14, 4, -33]));
        fil(o, [-4, -22, 9], [-346, 48, 70]); gaine(o, [[-346, 48, 70], [-392, 52, 82], [-436, 48, 92], [-446, 24, 94], [-424, 10, 92], [-402, 12, 90]]);
      },
      selle(o) {
        const S = [[-330, 714, 22, 10, 6], [-322, 721, 49, 22, 12], [-305, 725, 64, 32, 17], [-280, 725, 67, 36, 20], [-250, 722, 58, 31, 20], [-220, 719, 43, 22, 19], [-185, 717, 31, 14, 18], [-150, 717, 25, 11, 17], [-110, 719, 21.5, 10, 17], [-80, 719, 18, 10, 16], [-62, 714, 13, 8, 13], [-52, 707, 6, 4, 8]];
        o.mettre('selle', assise(S), 'selle'); rails(o, 0, 0); const f = titre('filante', '#aeb3ba', 512, 130, { police: 'italic 900' }), t = titre('selle ITALIA', '#1a1b1e', 900, 170, { contour: '#8b9098', gras: 0 });
        COTES.forEach(c => { broder(o, S, 39, 47, .5 * c, .95 * c, f, c < 0); broder(o, S, 6, 25, .5 * c, .96 * c, t, c < 0); });
      },
      tige(o) { tige(o, s74, 440, 648, 'alu'); collier(o, s74, 540, 19.6, 'noir'); vis(o, 'tige', s74(540)[0] - 23, 526, -9, 9, 4.6, 'acier'); },
      roue(o, k, g) {
        const marque = titre('AKSIUM', '#f2f3f4', 1100, 72, { police: 'italic 900', gras: 3 }), race = titre('RACE', '#d5202a', 700, 72, { police: 'italic 900', gras: 3 }), mavic = titre('MAVIC', '#15161a', 256, 90, { fond: '#f6cf1a', corps: .7 });
        COTES.forEach(c => { o.mettre(k, rondelle(317.6, 305, .6, 9.9 * c), 'alu', g).castShadow = false; for (const w of [.35, .35 + PI]) for (const [t, a, e] of [[marque, 0, .29], [race, -.52, .2], [mavic, .42, .045]]) g.add(arc(t, 296.6, 304.6, w + (a + e) * c, w + (a - e) * c, 7.3 * c, 10.1 * c)); });
      },
      freins(o) { o.piece('plaq_av', [420, 60, -330]); etrierJante(o, 'plaq_av', FREIN.av.p, FREIN.av.rot, 1, 45); o.piece('plaq_ar', [-300, 60, -330]); etrierJante(o, 'plaq_ar', FREIN.ar.p, FREIN.ar.rot, -1, 45, -1); },
      plateau(o, ped) { pedalier(o, ped, { anneaux: [[52, 47, 'bruni', 68], [42, 40.5, 'alu', 56], [30, 34, 'bruni', 37]], etoile: [5, 65, 44, 'alu'], bras: 'alu', texte: 'SHIMANO 105' }); },
      pedale(o, g, c) { // pédale automatique de route : un corps en coin et sa boucle à l'avant
        const m = (geo, mat) => o.mettre('pedales', geo, mat, g); m(loft([[-38, 3, 120 * c, 20, 5, 3], [-24, 1, 120 * c, 29, 8, 3], [6, 0, 120 * c, 28, 9.5, 3], [28, 0, 120 * c, 19, 7, 3]]), 'mat'); m(tuyau([[14, 1, 101 * c], [44, 0, 104 * c], [60, -1, 113 * c], [60, -1, 127 * c], [44, 0, 136 * c], [14, 1, 139 * c]], 5.4, 50, 12), 'mat'); m(plaque(rectangle(38, 36, 4), 1.6, 0, .4).rotateX(PI / 2).translate(-8, 9.4, 120 * c), 'bruni');
      },
      derailleur(o, G1, G2) { derailleur(o, G1, G2, { corps: 'alu', cage: 'alu', dore: 'bruni', texte: titre('SHIMANO', '#40454c', 400, 90, { police: 'italic 900' }) }); deravant(o, s74, 172, 0, primitif(52), 1.94, 47, 'alu', [300, 70, 40]); }
    }
  };
  bianchi.reperes = { ...surRoues(bianchi), fourche: [512, 262, 44], cadre: [196, 214, 21], tige: [-170, 590, 13], plaq_av: [466, 408, 30], plaq_ar: [-236, 372, 26], leviers: [644, 700, 205] };

  /* Des freins sur jante se regardent de face et de dos, pas du côté des disques */
  const angles = { plaq_av: [-1.05, .9, .14], plaq_ar: [1.1, .95, .24] };
  Object.assign(bianchi, { angles });

  /* ---- Rockrider 5.1 : alu rouge et argent, fourche télescopique, V-brakes, 21 vitesses. Le vélo tel qu'il sortait du magasin ---- */
  const s71 = d => [-.3173 * d, .9483 * d, 0], VB = { av: { p: [582.7, 266.8], rot: .3316 }, ar: { p: [-296, 249], rot: -.565 } }, RR = { bx: 550.3, by: 707.4 };
  const barre = z => { const a = Math.max(0, Math.abs(z) - 60); return [RR.bx - a * .085, RR.by + a * .025, z]; };
  const rockrider = (l, h, couleur = '#f4f5f6', trait) => inscription(l, h, g => lettrer(g, 'rockrider', l, h, couleur, { trait }));
  /* L'éclat noir et blanc et son triangle, à la limite des deux couleurs */
  const eclat = (l, h, fond = '#101113') => inscription(l, h, g => {
    if (fond) { g.fillStyle = fond; g.fillRect(0, 0, l, h); } g.translate(l / 2, h / 2); const r = Math.max(l, h) * .62; for (let i = 0; i < 30; i++) { const w = TAU * i / 30, e = i % 3 ? .018 : .045, d = r * (i % 2 ? .8 : 1); g.fillStyle = i % 3 ? '#c9cdd2' : '#fff'; g.beginPath(); g.moveTo(Math.cos(w) * h * .16, Math.sin(w) * h * .16); g.lineTo(Math.cos(w - e) * d, Math.sin(w - e) * d); g.lineTo(Math.cos(w + e) * d, Math.sin(w + e) * d); g.fill(); }
    g.fillStyle = '#d4183c'; g.beginPath(); g.arc(0, 0, h * .17, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = h * .022; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-h * .07, h * .065); g.lineTo(h * .075, h * .065); g.lineTo(0, -h * .085); g.closePath(); g.stroke();
  });
  const vtt = {
    AR: [-421, 26], AV: [690, 26], ROUE: 330, DIR: [.3256, -.9455], TETE: [466, 560], DOUILLE: 157, COL: 68, rb: 25.5, bagues: ['noir', 'noir', 14.5], potence: { L: 130, angle: .183, texte: '' },
    guidon: { R: 60, D: 40, w: 230, W: 230 }, selle: [-35, 13], pedalier: { dents: 34, L: 170 }, cassette: [28, 24, 22, 20, 18, 16, 14], transmission: { cog: 20, centre: 3, pas: 5, mats: ['noir', 'bruni'] }, galets: [[-411, -56], [-394, -114]],
    jante: { r: 266, n: 36, mat: 'alu', rayons: 'acier', ecrous: 'acier', moyeu: 'alu', p: [[266, -4], [268, -9], [272, -11.6], [287, -11.6], [287, -10], [279, -10], [279, 10], [287, 10], [287, 11.6], [272, 11.6], [268, 9], [266, 4], [266, -4]] }, moyeux: [[-34, 34, 49], [-36, 20, 64]],
    pneu: { R: 304, r: 23.5, flanc: 'gomme', textes: [], rangs: [[PI / 2 - .13, 64, 7, 2.6, 15, 0], [PI / 2 + .13, 64, 7, 2.6, 15, .5], ...[-1, 1].flatMap(c => [[PI / 2 + c * .42, 64, 7, 2.8, 12, .25 + c * .25], [PI / 2 + c * .78, 64, 9, 3.4, 14, .25 - c * .25]])] },
    montage: {
      cadre(o) {
        const m = (S, mat) => o.mettre('cadre', loft(S), mat), TT = t => [-155 + 632 * t, 460 + 68 * t, 0, 17.6, 18], DT = t => [14 + 490 * t, 20 + 426 * t, 0, 22, 25], ST = d => [...s71(d), 17.2, 17.2], BASE = [[-10, -5, 26, 9, 13], [-84, -2, 41, 8.4, 13], [-200, 5, 53, 9, 13], [-330, 17, 64, 8, 12], [-403, 24, 68, 5.6, 11]], bague = (f, a, b, mat, plus = .3) => o.mettre('cadre', loft([a, b].map(t => { const [x, y, z, l, h] = f(t); return [x, y, z, l + plus, h + plus]; }), 1, 40), mat);
        m([[...s71(0), 20, 20], [...s71(50), 17.2, 17.2], ST(300), ST(532)], 'argent'); m([TT(0), TT(.13), TT(.256)], 'argent'); m([TT(.255), TT(.6), [...TT(1).slice(0, 3), 18, 21]], 'rouge'); m([[...DT(0).slice(0, 3), 20, 22], DT(.12), DT(.562)], 'argent'); m([DT(.56), DT(.9), [...DT(1).slice(0, 3), 21, 28]], 'rouge');
        m([[...o.axe(1), 24.5, 24.5], [...o.axe(-16), 22.6, 22.6], [...o.axe(-140), 22.6, 22.6], [...o.axe(-158), 24.5, 24.5]], 'rouge'); o.mettre('cadre', cyl([0, 0, -36], [0, 0, 36], 21.5, 21.5, 40), 'argent');
        COTES.forEach(c => { m([[-151, 452, 9 * c, 8, 11], [-176, 414, 28 * c, 8.4, 10], [-236, 319, 44 * c, 8.4, 9.6], [-330, 171, 58 * c, 7.6, 9], [-408, 48, 67 * c, 6, 9]], 'argent'); m(BASE.map(([x, y, z, ...r]) => [x, y, z * c, ...r]), 'argent'); });
        patte(o, 'argent'); o.mettre('cadre', cyl([-216, 350, -38], [-216, 350, 38], 7, 7, 16), 'argent'); o.mettre('cadre', cyl([-76, -2, -34], [-76, -2, 34], 7, 7, 16), 'argent'); COTES.forEach(c => vis(o, 'cadre', ...o.AR, 71 * c, 80 * c, 8.5, 'acier'));
        for (const [x, y, a, b] of [[150, 138, -.656, .755], [198, 180, -.656, .755]]) o.mettre('cadre', cyl([x + a * 20, y + b * 20, 0], [x + a * 29, y + b * 29, 0], 4.4, 4, 12), 'noir');
        /* Les éclats font le tour du tube ; au-delà, le rouge */
        bague(ST, 218, 357, 'rouge'); for (const [f, a, b, l] of [[TT, .2, .31, 300], [DT, .486, .635, 330], [ST, 356, 396, 190]]) { bague(f, a, b, 'laque'); deux(o, 'cadre', eclat(512, Math.round(512 * 100 / l) + 110), f(a), f(b), (f(a)[3] + f(a)[4]) * PI / 2 - 1); }
        deux(o, 'cadre', rockrider(1400, 110), TT(.325), TT(.69), 17, 1); deux(o, 'cadre', titre('ALUMINIUM', '#e6a9a9', 700, 44, { police: 'italic 700', corps: 1.2 }), TT(.5), TT(.7), 5, -12);
        deux(o, 'cadre', titre('DECATHLON', '#f4f5f6', 1400, 190, { gras: 9, corps: 1.2 }), DT(.65), DT(.885), 27, 4); deux(o, 'cadre', titre('Cycle', '#f0c7c4', 300, 90, { police: 'italic 600', nom: 'Nunito, Arial, sans-serif', corps: .9 }), DT(.79), DT(.885), 11, -18);
        memeSens(o, 'cadre', rockrider(900, 110), ST(352), ST(238), 13);
        const url = inscription(1400, 90, (g, l, h) => { g.fillStyle = '#101113'; g.beginPath(); g.moveTo(0, h); g.lineTo(40, 0); g.lineTo(l, 0); g.lineTo(l, h); g.fill(); g.textBaseline = 'middle'; g.fillStyle = '#eef0f2'; g.font = '700 40px Nunito, Arial, sans-serif'; g.fillText('www.', 70, h / 2 + 4); const a = g.measureText('www.').width; g.font = '900 54px Nunito, Arial, sans-serif'; g.fillText('decathlon', 74 + a, h / 2); const b = g.measureText('decathlon').width; g.font = '700 40px Nunito, Arial, sans-serif'; g.fillText('cycle.com', 80 + a + b, h / 2 + 4); g.beginPath(); g.arc(l - 60, h / 2, 26, 0, TAU); g.lineWidth = 5; g.strokeStyle = '#eef0f2'; g.stroke(); });
        surBase(o, url, BASE, -350, -95, 14);
      },
      fourche(o) { // deux plongeurs sous leurs soufflets, une arche au-dessus du pneu
        const P = o.pivot, m = (S, mat = 'noir', pas) => o.mettre('fourche', loft(S, pas), mat); o.mettre('fourche', cyl(P(164), P(176), 24, 22, 32), 'noir');
        m([[...P(190, 15, -60), 18, 15, 3], [...P(186, 9, -30), 19, 16, 3], [...P(184, 4, 0), 21, 17, 3], [...P(186, 9, 30), 19, 16, 3], [...P(190, 15, 60), 18, 15, 3]]);
        COTES.forEach(c => {
          const z = 60 * c; o.mettre('fourche', cyl(P(170, 16, z), P(212, 16, z), 18.5, 19.5, 28), 'noir'); o.mettre('fourche', cyl(P(166, 16, z), P(170, 16, z), 12, 17, 24), 'mat');
          const S = []; for (let i = 0; i <= 30; i++) S.push([...P(210 + i * 3.2, 16, z), i % 2 ? 17.4 : 22, i % 2 ? 17.4 : 22]); m(S, 'gomme', 1);
          m([[...P(304, 16, z), 21, 21], [...P(318, 16, z), 21, 21], [...P(350, 16, z), 18.6, 18.6], [...P(470, 16, z), 17, 17], [...P(552, 17, z), 15.4, 16.4], [...P(566, 19, z), 10, 12]]); o.mettre('fourche', plaque(gelule(...P(548, 22).slice(0, 2), ...o.AV, 13, 14), 10, 55 * c, 1.5), 'noir'); vis(o, 'fourche', ...o.AV, 59 * c, 68 * c, 8.5, 'acier');
          o.pieces.fourche.add(enrouler(eclat(256, 256, null), c > 0 ? [...P(394, 16, z), 18, 18] : [...P(360, 16, z), 18.6, 18.6], c > 0 ? [...P(360, 16, z), 18.6, 18.6] : [...P(394, 16, z), 18, 18], 34, c), enrouler(rockrider(900, 130, '#cfd4d9'), [...P(402, 16, z), 18, 18], [...P(528, 16.6, z), 16, 16.6], 15, c));
        });
        o.mettre('fourche', tuyau([P(322, 26, -58), P(286, 33, -57), P(248, 32, -42), P(231, 30, -16), P(231, 30, 16), P(248, 32, 42), P(286, 33, 57), P(322, 26, 58)], 7.6, 70, 14), 'noir');
      },
      cintre(o) { // potence en acier qui remonte, cintre droit
        const m = (geo, mat = 'noir') => o.mettre('cintre', geo, mat), L = 130; m(cyl(o.axe(62), o.axe(106), 17, 17, 28)); m(cyl(o.axe(106), o.axe(110), 15, 12, 28), 'mat'); m(cyl(o.long(6), o.long(L - 12), 14.6, 14.6, 28)); m(cyl(o.long(L, 0, -21), o.long(L, 0, 21), 18.5, 18.5, 28)); m(new T.BoxGeometry(18, 10, 30).rotateZ(.5).translate(...o.long(L - 6, -21))); m(cyl(o.long(L - 6, -30, 0), o.long(L - 6, -14, 0), 4, 4, 10), 'acier');
        m(tuyau([-292, -200, -120, -62, 0, 62, 120, 200, 292].map(barre), 11.2, 80, 16)); m(cyl(barre(-34), barre(34), 13, 13, 20));
      },
      guidoline(o) { COTES.forEach(c => { const S = []; for (let i = 0; i <= 26; i++) S.push([...barre((170 + i * 4.7) * c), i % 2 && i > 1 && i < 25 ? 15 : 16.4, i % 2 && i > 1 && i < 25 ? 15 : 16.4]); o.mettre('guidoline', loft(S, 1), 'gomme'); o.mettre('guidoline', cyl(barre(166 * c), barre(171 * c), 18, 18, 24), 'mat'); o.mettre('guidoline', cyl(barre(292 * c), barre(295 * c), 16.4, 13, 24), 'mat'); }); },
      leviers(o) { // poignées tournantes et leviers à deux doigts
        const m = (geo, mat) => o.mettre('leviers', geo, mat), chiffres = titre('1 2 3 4 5 6 7', '#f1f2f3', 512, 64, { police: '700' });
        COTES.forEach(c => {
          const S = []; for (let i = 0; i <= 16; i++) S.push([...barre((122 + i * 2.6) * c), i % 2 ? 16.6 : 18.2, i % 2 ? 16.6 : 18.2]); m(loft(S, 1), 'mat'); const [x, y, z] = barre(108 * c); m(cyl(barre(98 * c), barre(121 * c), 20, 19, 28), 'mat'); m(loft([[x + 6, y - 6, z, 9, 9, 3], [x + 26, y - 14, z, 8, 8, 3]], 2), 'mat');
          const f = barre(86 * c); m(cyl(barre(77 * c), barre(93 * c), 15.6, 15.6, 24), 'noir'); m(loft([[f[0] + 8, f[1] - 1, f[2], 9, 9, 3], [f[0] + 30, f[1] - 5, f[2] + 3 * c, 9, 8, 3], [f[0] + 44, f[1] - 9, f[2] + 6 * c, 6, 6, 3]]), 'noir');
          m(dessus(trait([[0, 0, 6], [10, 16, 5.6], [15, 42, 5], [12, 74, 4.6], [9, 104, 5.4]].map(([a, b, w]) => [a, b * c, w])), 9, 0, 2).rotateZ(-.18).translate(f[0] + 38, f[1] - 8, f[2] + 6 * c), 'noir'); vis(o, 'leviers', f[0] + 38, f[1] - 8, f[2] - 2, f[2] + 16, 3.4, 'acier'); m(cyl([f[0] + 28, f[1] - 4, f[2] - 6 * c], [f[0] + 36, f[1] - 6, f[2] - 26 * c], 4.6, 3.8, 12), 'bruni');
          const h = barre(98 * c), k = barre(121 * c); o.pieces.leviers.add(Velo3D.outils.decalque(chiffres, [h[0] + 19.8, h[1] + 4, Math.min(h[2], k[2])], [k[0] + 19.4, k[1] + 4, Math.max(h[2], k[2])], 5, 1));
        });
      },
      cable(o) { // tout passe sur le tube horizontal, sauf le frein avant
        const h = (z, x = 34) => { const [a, b] = barre(z); return [a + x, b - 6, z * .72]; }, nav = vers(VB.av.p, VB.av.rot, [14, 138, 57]), nar = vers(VB.ar.p, VB.ar.rot, [-14, 138, -57]), T0 = (t, z) => [-155 + 632 * t - 2, 460 + 68 * t + 20, z];
        gaine(o, courbe(h(-86, 36), [688, 690, -20], [nav[0] - 20, nav[1] + 190, 62], nav));
        for (const [z, x, d, t] of [[86, 36, 0, 8], [108, 26, 14, 0], [-108, 26, 24, -8]]) { { const s = z > 0 ? 1 : -1, q = [486, 549 - d * .2, 27 * s]; gaine(o, [...courbe(h(z, x), [682 - d, 680 - d, z * .5], [612 - d * 1.4, 556 - d * .6, 34 * s], q).slice(0, -1), q, [446, 545, t + 14 * s], T0(.86, t), T0(.84, t)]); } fil(o, T0(.84, t), T0(.1, t)); }
        o.mettre('cable', loft([[...T0(.83, 0).slice(0, 2), 0, 14, 4, 3], [...T0(.87, 0).slice(0, 2), 0, 14, 4, 3]], 1), 'rouge'); o.mettre('cable', loft([[...T0(.08, 0).slice(0, 2), 0, 14, 4, 3], [...T0(.12, 0).slice(0, 2), 0, 14, 4, 3]], 1), 'argent');
        gaine(o, [T0(.1, 8), T0(.02, 12), [-196, 470, -20], [-250, 440, -56], [nar[0] - 2, nar[1] + 26, -58], nar], 'mat', 2.5); gaine(o, [T0(.1, -8), T0(.02, -14), [-196, 446, -22], [-176, 380, -12], [-142, 330, -8]], 'mat', 2.5); fil(o, [-142, 330, -8], [-62, 122, 20]);
        gaine(o, [T0(.1, 0), T0(.02, 16), [-190, 452, 40], [-232, 360, 54]], 'mat', 2.5); fil(o, [-232, 360, 54], [-352, 160, 72]); gaine(o, [[-352, 160, 72], [-392, 102, 84], [-446, 62, 98], [-476, 22, 104], [-456, -8, 102], [-424, -10, 96]], 'mat', 2.5);
      },
      selle(o) { // large et rembourrée, le bec rouge
        const S = reglee([[-332, 712, 34, 8, 14], [-322, 718, 60, 16, 24], [-300, 721, 76, 26, 32], [-268, 720, 78, 32, 34], [-236, 716, 66, 28, 32], [-204, 713, 47, 19, 29], [-168, 712, 32, 12, 27], [-128, 713, 25, 9, 25], [-94, 713, 21, 8, 22], [-74, 709, 15, 6, 17], [-64, 703, 8, 3, 9]], -35, 13);
        o.mettre('selle', assise(S), 'selle'); rails(o, -35, 13, 'acier'); const bec = inscription(512, 256, (g, l, h) => { g.fillStyle = '#a80f1f'; g.beginPath(); g.moveTo(l, 0); g.lineTo(l * .42, 0); g.quadraticCurveTo(l * .2, h * .12, 0, h * .3); g.quadraticCurveTo(l * .1, h * .5, 0, h * .7); g.quadraticCurveTo(l * .2, h * .88, l * .42, h); g.lineTo(l, h); g.fill(); }); broder(o, S, 17, 50, -.97, .97, bec);
      },
      tige(o) { tige(o, s71, 420, 661, 'noir', 13.4, 'acier'); collier(o, s71, 528, 20, 'noir'); const [x, y] = s71(528); o.mettre('tige', cyl([x - 24, y, -14], [x - 24, y, 14], 5, 5, 12), 'noir'); o.mettre('tige', dessus(trait([[0, 0, 5], [16, 14, 5], [40, 17, 4.6]].map(([a, b, w]) => [a, -b, w])), 5, 0, 1).translate(x - 22, y, -10), 'noir'); },
      roue(o, k, g) { // un catadioptre orange entre les rayons, la valve en face
        for (const c of COTES) o.mettre(k, plaque(rectangle(64, 17, 6), 4, 3.2 * c, 1).rotateZ(PI / 2).translate(208, 0, 0).rotateZ(.14), 'ambre', g); o.mettre(k, cyl([-268, 0, 0], [-232, 0, 0], 3.4, 2.6, 10), 'mat', g);
      },
      freins(o) { o.piece('plaq_av', [420, 60, -330]); vbrake(o, 'plaq_av', VB.av.p, VB.av.rot, 1, 25, 1); o.piece('plaq_ar', [-300, 60, -330]); vbrake(o, 'plaq_ar', VB.ar.p, VB.ar.rot, -1, 25, -1); },
      plateau(o, ped) { pedalier(o, ped, { anneaux: [[42, 53, 'noir', 58], [34, 47, 'noir', 44], [24, 41, 'bruni', 28]], etoile: [5, 52, 50, 'noir', 10], bras: 'noir', garde: [93, 78, 57, 'mat'] }); },
      pedale(o, g, c) { cage(o, g, c, 'mat', 'mat', 'ambre'); },
      derailleur(o, G1, G2) { derailleur(o, G1, G2, { corps: 'alu', cage: 'alu', dore: 'bruni', r: .92, texte: titre('SHIMANO', '#40454c', 400, 90, { police: 'italic 900' }) }); deravant(o, s71, 146, 17.2, primitif(42), 1.98, 47, 'alu', [300, 70, 40]); }
    }
  };
  Object.assign(vtt, { angles, reperes: { ...surRoues(vtt), fourche: [628, 220, 78], cadre: [259, 233, 23], tige: [-200, 600, 13], plaq_av: [598, 330, 44], plaq_ar: [-330, 320, 40], leviers: [596, 700, 130], guidoline: [534, 722, 230], cintre: [500, 688, 10], direction: [462, 580, 12] } });

  /* ---- Sunn Maxe de 1995, cadre Tange nu, taille 45, remonté en gravel : fourche carbone, SRAM et roues du Triban ---- */
  const s73 = d => [-.2924 * d, .9563 * d, 0];
  /* Les vieux autocollants noirs, usés par les années ; le hasard est le même à chaque fois */
  const use = (l, h, graine, dessin) => inscription(l, h, g => { g.fillStyle = g.strokeStyle = '#141416'; dessin(g, l, h); g.globalCompositeOperation = 'destination-out'; let n = graine; const hasard = () => (n = (n * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 90; i++) { const x = hasard() * l, y = hasard() * h, r = (hasard() ** 3) * h * .2 + h * .012; g.beginPath(); g.ellipse(x, y, r * (1 + hasard() * 2), r, hasard() * 3, 0, TAU); g.fill(); } });
  const lettrage = texte => (g, l, h) => { g.font = `900 ${h * 1.15}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(texte); g.translate(l / 2, h / 2 + m.actualBoundingBoxAscent / 2); g.scale(l * .96 / m.width, 1); g.fillText(texte, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); };
  const flamme = (g, l, h) => { g.beginPath(); g.moveTo(l * .02, h * .55); g.bezierCurveTo(l * .1, h * .1, l * .3, h * -.05, l * .42, h * .3); g.bezierCurveTo(l * .5, h * .5, l * .62, h * .1, l * .98, h * .12); g.bezierCurveTo(l * .8, h * .3, l * .82, h * .62, l * .66, h * .86); g.bezierCurveTo(l * .55, h * 1.02, l * .4, h * .92, l * .36, h * .7); g.bezierCurveTo(l * .28, h * .4, l * .2, h * .98, l * .02, h * .55); g.fill(); g.globalCompositeOperation = 'destination-out'; g.font = `italic 900 ${h * .42}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SUNN', l * .52, h * .52, l * .5); };
  const sunn = {
    AR: [-423.6, 35], AV: [631.4, 35], ROUE: 355, DIR: [.3256, -.9455], TETE: [419, 514], DOUILLE: 115, COL: 62, rb: 23.5, bagues: ['bruni', 'laque', 17.5], potence: { L: 70, angle: .04, texte: '' }, guidon: { R: 72, D: 118, w: 210, W: 240, tourne: .06 }, ruban: 'irise', selle: [-12, 0], hydraulique: true,
    pedalier: { dents: 42, L: 172.5 }, cassette: [42, 36, 32, 28, 25, 22, 19, 17, 15, 13, 11], transmission: { cog: 22, centre: 5, pas: 3.9, mats: ['noir', 'bruni'] }, galets: [[-417, -71], [-444, -140]], jante: { ...Velo3D.MODELES.triban.jante, ecrous: 'alu' },
    pneu: { R: 334, r: 21, flanc: 'gomme', bande: [-9, 1], textes: [1.6, -1.5].map(w => ['MICHELIN  ', 'Country Rock', w, .3, '#f3f1ec', '#f3f1ec']), rangs: [-3, -2, -1, 0, 1, 2, 3].map(i => [PI / 2 + i * .235, 170, 1.9, .9, 8.4, i % 2 ? .5 : 0, i % 2 ? .8 : -.8]) },
    montage: {
      cadre(o) {
        const m = (S, mat = 'poli') => o.mettre('cadre', loft(S), mat), ST = d => [...s73(d), 14.4, 14.4], TT = t => [-127 + 552 * t, 412 + 75 * t, 0, 14.4, 14.4], DT = t => [6 + 441 * t, 8 + 424 * t, 0, 16, 16], BASE = [[-10, -3, 25, 8.6, 12], [-72, 2, 35.5, 7.2, 11], [-200, 14, 50, 7.4, 9.4], [-330, 27, 62, 6.6, 8], [-405, 34, 67, 5.6, 7.6]];
        m([[...s73(0), 15.4, 15.4], ST(60), ST(300), ST(449)]); m([TT(0), TT(.5), TT(1)]); m([DT(0), DT(.5), DT(1)]); m([[...o.axe(1), 19.6, 19.6], [...o.axe(-9), 18.2, 18.2], [...o.axe(-106), 18.2, 18.2], [...o.axe(-116), 19.6, 19.6]]); o.mettre('cadre', cyl([0, 0, -36.5], [0, 0, 36.5], 20, 20, 40), 'poli');
        COTES.forEach(c => {
          m([[-122, 404, 11 * c, 7.5, 9], [-150, 366, 28 * c, 8, 8.4], [-205, 298, 39 * c, 8, 8.4], [-300, 183, 54 * c, 7.4, 7.6], [-407, 54, 67 * c, 5.6, 7.4]]); m(BASE.map(([x, y, z, ...r]) => [x, y, z * c, ...r]));
          o.mettre('cadre', cyl([-258, 230, 48 * c], [-279, 247, 48 * c], 5.6, 4.6, 14), 'poli'); o.mettre('cadre', cyl([-279, 247, 48 * c], [-285, 252, 48 * c], 3, 3, 10), 'acier'); // les tasseaux des cantilevers d'origine
        });
        for (const [x, y, z, r] of [[-187, 321, 35, 5.4], [-160, 353, 28, 5], [-72, 3, 32, 6]]) o.mettre('cadre', cyl([x, y, -z], [x, y, z], r, r, 16), 'poli'); patte(o, 'poli'); rapide(o, 'cadre', o.AR, 74); o.mettre('cadre', plaque(trait([[-404, 40, 8], [-376, 62, 7], [-338, 62, 7]]), 5, -62, 1), 'noir'); // la patte ajoutée pour l'étrier
        for (const [x, y, a, b] of [[150, 146.5, -.693, .721], [196, 190.7, -.693, .721], [218, 211.9, .693, -.721], [264, 256, .693, -.721]]) o.mettre('cadre', cyl([x + a * 13, y + b * 13, 0], [x + a * 18.5, y + b * 18.5, 0], 4, 3.8, 12), 'acier');
        o.mettre('cadre', cyl(s73(76), s73(92), 17.4, 17.4, 32), 'anodise'); { const [x, y] = s73(84); o.mettre('cadre', loft([[x + 14, y, 0, 13, 7.4, 4], [x + 25, y - 1, 0, 13, 7, 4]], 1), 'anodise'); vis(o, 'cadre', x + 20, y - 1, -15, 15, 4, 'acier'); }
        deux(o, 'cadre', use(900, 200, 7, flamme), TT(.68), TT(.93), 24, 2); memeSens(o, 'cadre', use(700, 200, 31, flamme), ST(392), ST(250), 27); surBase(o, use(1300, 90, 77, lettrage('ULTIMATE')), BASE, -330, -110, 10.5);
        const los = inscription(260, 220, (g, l, h) => { g.translate(l / 2, h / 2); g.rotate(-PI / 2); g.fillStyle = '#e4e6e6'; g.beginPath(); g.moveTo(0, -l * .48); g.lineTo(h * .47, -l * .2); g.lineTo(h * .47, l * .2); g.lineTo(0, l * .48); g.lineTo(-h * .47, l * .2); g.lineTo(-h * .47, -l * .2); g.fill(); g.fillStyle = '#b23a34'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 44px Arial, sans-serif'; g.fillText('Ultimate', 0, -12, h * .84); g.fillStyle = '#5a5d62'; g.font = '700 26px Arial, sans-serif'; g.fillText('TANGE', 0, 30, h * .7); }); memeSens(o, 'cadre', los, ST(70), ST(32), 32);
        const rondS = use(260, 90, 51, (g, l, h) => { g.lineWidth = 7; g.beginPath(); g.ellipse(l / 2, h / 2, l * .46, h * .4, 0, 0, TAU); g.stroke(); g.font = `italic 900 ${h * .62}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('sunn', l / 2, h / 2 + 2); }); COTES.forEach(c => { const a = [-240, 255.6, 45 * c, 7.8, 8.1], b = [-212, 289.5, 40 * c, 8, 8.4]; o.pieces.cadre.add(enrouler(rondS, c > 0 ? a : b, c > 0 ? b : a, 12, c)); });
      },
      fourche(o) {
        const P = (d, a, z) => o.pivot(o.modele.DOUILLE + d, a, z); o.mettre('fourche', cyl(P(7, 0), P(20, 0), 23, 24, 32), 'mat');
        o.arche([[27, 1, 0, 16, 25], [29, 1, 14, 16, 24.6], [36, 1, 28.5, 15.6, 24.2], [50, .6, 39.4, 13.6, 24], [72, .3, 44.4, 11.6, 24, 2.7], [137, 5, 48, 10, 20.6, 2.9], [254, 18, 53, 8.8, 15.4, 2.9], [364, 35, 57.5, 7.6, 12], [406, 44, 59, 7.4, 14.5, 2]], 'mat'); o.mettre('fourche', cyl(P(27, 24, 0), P(27, 26.6, 0), 4.6, 4.2, 16), 'noir');
        COTES.forEach(c => {
          o.mettre('fourche', cyl([...o.AV, 50 * c], [...o.AV, 69 * c], 9.5, 9.5, 24), 'noir');
          for (const [d, a, z] of [[150, 6.6, 58], [202, 12, 60.4]]) { const [x, y] = P(d, a, 0); o.mettre('fourche', cyl([x, y, (z - 3) * c], [x, y, (z + 1.4) * c], 4.4, 4, 14), 'acier'); }
        }); vis(o, 'fourche', ...o.AV, 69, 80, 7, 'alu'); o.mettre('fourche', plaque(gelule(...o.AV, o.AV[0] - 6, o.AV[1] + 46, 6, 4), 4, 79, 1), 'alu');
      },
      accessoires(o) { // le petit compteur sur la potence et le support noir à côté
        const [x, y] = o.long(34, 0), a = o.pente + .04, m = (geo, mat) => o.mettre('cintre', geo.rotateX(-PI / 2).rotateZ(a).translate(x, y, 0), mat); m(plaque(rectangle(50, 38, 10), 13, 25, 3), 'ivoire'); m(plaque(rectangle(34, 25, 4), 2, 32, .5), 'boitier'); m(plaque(rectangle(30, 26, 4), 6, 17, 1), 'mat');
        const e = inscription(200, 140, (g, l, h) => { g.fillStyle = '#9fb0a2'; g.fillRect(0, 0, l, h); g.fillStyle = '#20262a'; g.font = '700 84px Nunito, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('0.0', l / 2, h / 2 + 4); }), p = new T.Mesh(new T.PlaneGeometry(27, 19).rotateX(-PI / 2).rotateY(-PI / 2).translate(0, 33.4, 0).rotateZ(a).translate(x, y, 0), new T.MeshStandardMaterial({ map: e, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2 })); o.pieces.cintre.add(p);
        o.mettre('cintre', cyl([o.bx, o.by, 44], [o.bx, o.by, 60], 18.6, 18.6, 24), 'mat'); o.mettre('cintre', loft([[o.bx, o.by + 14, 52, 7, 12, 3], [o.bx + 2, o.by + 32, 52, 7, 9, 3]], 2), 'mat'); o.mettre('cintre', cyl([o.bx + 3, o.by + 32, 52], [o.bx + 3, o.by + 39, 52], 14, 14, 24), 'mat');
      },
      leviers(o) { // SRAM : hautes cocottes noires, un seul levier pour freiner et changer
        const nom = titre('SRAM', '#eef0f2', 512, 110, { police: 'italic 900', gras: 3 });
        COTES.forEach(c => cocotte(o, c, (l, m, g) => {
          l([[56, -1, 0, 15.5, 17.5, 2.4], [78, 4, 0, 16, 21, 2.6], [104, 13, 0, 16.4, 25, 2.8], [126, 29, 0, 16.4, 27, 3], [142, 52, 0, 15.8, 23, 3], [152, 78, 0, 15, 17.5, 2.8], [158, 100, 0, 12.5, 13, 2.6], [160, 110, 0, 7, 7]], 'mat'); m(cyl([148, 34, -17], [148, 34, 17], 4.6, 4.6, 14), 'acier');
          l([[158, 46, 0, 9, 8, 3], [168, 18, 0, 9.4, 7, 3], [174, -20, 0, 9, 5.4, 3], [179, -58, 0, 8.4, 5, 3], [190, -92, 0, 7, 4, 3], [197, -100, 0, 4, 3]], 'laque'); if (c > 0) l([[156, 6, -2, 5, 7, 3], [162, -22, -3, 7, 10, 3], [168, -48, -4, 5, 7, 3]], 'laque'); g.add(Velo3D.outils.decalque(nom, [169.4, 14, 10 * c], [176, -36, 9.2 * c], 10, c));
        }));
      },
      cable(o) { // la gaine blanche du dérailleur suit le tube horizontal puis le hauban droit
        const { bx, by } = o, tt = (t, z = 16.5, y = -8) => [-127 + 552 * t, 412 + 75 * t + y, z];
        gaine(o, [...courbe([bx + 1, by - 6, 78], [bx + 62, by - 18, 60], [500, 494, 34], [430, 482, 24]), tt(.93), tt(.9), tt(.5), tt(.1), [-116, 392, 20], [-150, 356, 39], [-205, 288, 50], [-300, 173, 64], [-372, 86, 76], [-420, 34, 92], [-456, -16, 100], [-446, -44, 98], [-416, -38, 94]], 'ivoire', 2.6, 260);
        for (const t of [.86, .12]) o.mettre('cable', cyl(tt(t - .008), tt(t + .008), 5.4, 5.4, 12), 'noir');
      },
      liquide(o) { // freins hydrauliques : une durite derrière le fourreau gauche, l'autre sous le tube diagonal
        const { bx, by } = o, P = (d, a, z) => o.pivot(o.modele.DOUILLE + d, a, z), durite = (pts, seg) => o.mettre('liquide', tuyau(pts, 2.5, seg), 'mat'), ds = (t, z = -9) => [6 + 441 * t + 11, 8 + 424 * t - 15, z]; o.piece('liquide', [170, 150, 0]);
        durite([...courbe([bx + 2, by - 5, -72], [bx + 78, by - 22, -62], [502, 470, -56], P(58, -20, -50)), P(120, -20, -52), P(200, -9, -56), P(270, -2, -58), [560, 128, -52]], 160); o.mettre('liquide', cyl(P(262, -3, -58), P(284, -1, -57), 4, 4, 14), 'bruni');
        durite([...courbe([bx + 2, by - 5, -62], [bx + 60, by - 26, -52], [494, 486, -28], [432, 418, -27]), ds(.82, -12), ds(.5), ds(.1), [2, -26, -12], [-66, -14, -36], [-220, 2, -52], [-316, 26, -66], [-338, 46, -66], [-352, 66, -62]], 240); for (const t of [.78, .3]) o.mettre('liquide', cyl(ds(t - .006), ds(t + .006), 4.6, 4.6, 12), 'noir');
      },
      selle(o) { // nez court et long évidement central
        const S = reglee([[-322, 714, 32, 46, 2, 7], [-317, 719, 22, 60, 6, 13], [-304, 723, 7, 69, 12, 17], [-287, 725, .4, 71, 16, 18], [-266, 725, .3, 69, 19, 18], [-244, 723, 7, 61, 19, 17], [-222, 721, 12, 48, 15, 16], [-198, 719, 13, 38, 11, 15], [-170, 718, 12, 32, 8, 14], [-142, 718, 9, 28, 7, 14], [-120, 718, 2, 25.5, 7, 14], [-102, 717, .3, 22.5, 7, 14], [-88, 714, .2, 17, 6, 12], [-80, 709, .2, 10, 4, 9], [-76, 704, .2, 4, 2, 5]], -12, 0);
        COTES.forEach(c => o.mettre('selle', coque(S, c), 'selle')); rails(o, -12, 0);
      },
      tige(o) { tige(o, s73, 350, 648, 'alu', 13.4); collier(o, s73, 446, 17.6, 'poli'); const [x, y] = s73(446); vis(o, 'tige', x + 22, y - 3, -20, 20, 4.4, 'acier'); for (const c of COTES) vis(o, 'tige', x + 22, y - 3, 17 * c, 24 * c, 6.6, 'alu'); o.mettre('tige', loft([[x + 14, y - 2, 0, 11, 7, 4], [x + 26, y - 3, 0, 11, 7, 4]], 1), 'poli'); },
      plateau(o, ped) { // le pédalier Sunn Brute d'origine, avec son seul grand plateau : deux fenêtres entre deux branches
        const f = denture(42, 47); for (let i = 0; i < 5; i++) for (const [a, b] of [[.13, .6], [.66, 1.13]]) f.holes.push(haricot(60.5, 75, TAU * i / 5 + .3 + a, TAU * i / 5 + .3 + b)); o.mettre('plateau', plaque(f, 3, 47, .4), 'maille', ped);
        pedalier(o, ped, { anneaux: [], etoile: [5, 54, 44, 'alu', 10], bras: 'alu', trappu: .92 });
      },
      pedale(o, g, c) { cage(o, g, c, 'alu', 'alu'); },
      derailleur(o, G1, G2) { derailleur(o, G1, G2, { corps: 'laque', cage: 'noir', dore: 'noir', r: 1.12, texte: titre('APEX', '#e9ebee', 400, 110, { police: 'italic 900', gras: 3 }) }); }
    }
  };
  sunn.reperes = { ...surRoues(sunn), fourche: [540, 225, 58], cadre: [212, 206, 17], tige: [-166, 552, 13], plaq_ar: [-355, 64, -72], disques: [670, 78, -40], leviers: [612, 720, 212] };

  /* ---- Peugeot Performance 5000 : acier Columbus soudé, fourche acier, potence à plongeur, double plateau et roues rouges ---- */
  /* La peinture fond du bleu au blanc à une hauteur propre à chaque tube ; quand la pièce est teintée par son usure, l'effet s'efface */
  Object.assign(MATIERES, {
    rubis: { color: '#d63d16', metalness: .88, roughness: .24 },
    fondu: { p: 1, color: '#ffffff', metalness: .5, roughness: .33, clearcoat: 1, clearcoatRoughness: .07, onBeforeCompile: s => {
      s.vertexShader = 'varying vec3 vLieu;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLieu = position;');
      s.fragmentShader = 'varying vec3 vLieu;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 seuil = vLieu.x > 399. ? vec3(-.3007, .9537, 200.) : vLieu.x > 0. ? vec3(.659, .753, 477.) : vLieu.x > -150. ? vec3(-.2756, .9613, 307.) : vec3(.605, .796, 127.); // fourche, tube diagonal, tube de selle, haubans
      float bleu = vLieu.y > 425. ? 1. : smoothstep(-20., 20., dot(vLieu.xy, seuil.xy) - seuil.z);
      diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.82, .83, .82), vec3(.014, .036, .52), bleu), smoothstep(.55, .95, min(diffuse.r, min(diffuse.g, diffuse.b))));`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= mix(.2, 1., bleu);'); } }
  });
  const ETR = { av: { p: [446.7, 406.7], rot: .305 }, ar: { p: [-196, 369], rot: -.65 } }, ROUGE = '#dc2f27';
  const td = (d, h = 0, z = 0) => [.659 * d - .753 * h, .753 * d + .659 * h, z], th = (s, h = 0, z = 0) => [392 - .9963 * s - .0857 * h, 493.5 - .0857 * s + .9963 * h, z]; // le long du tube diagonal, depuis le boîtier ; le long du tube horizontal, depuis la douille
  /* Une virgule de peinture : points [x, y, demi-largeur] */
  const virgule = (g, S, couleur) => { const P = lisser(S, 12), n = P.length, bord = c => P.map(([x, y, w], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], t = Math.atan2(b[1] - a[1], b[0] - a[0]); return [x - Math.sin(t) * w * c, y + Math.cos(t) * w * c]; }); g.fillStyle = couleur; g.beginPath(); [...bord(1), ...bord(-1).reverse()].forEach(p => g.lineTo(...p)); g.fill(); };
  /* Le nom, cerné de sombre ; en colonne, ses lettres s'empilent le long d'un tube, la première en haut */
  const cerner = (g, texte, l, h, e, o) => { for (let i = 0; i < 12; i++) { g.save(); g.translate(Math.cos(i * PI / 6) * e, Math.sin(i * PI / 6) * e); lettrer(g, texte, l, h, '#4d1620', o); g.restore(); } lettrer(g, texte, l, h, ROUGE, o); };
  const nomPeugeot = () => inscription(1600, 152, (g, l, h) => cerner(g, 'PEUGEOT', l, h, 2.5, { trait: 1.45, ecart: 3.2, bout: 'square' }));
  const colonne = () => inscription(1120, 112, (g, l, h) => [...'PEUGEOT'].forEach((c, i) => { g.save(); g.translate(l - (i + .16) * 160, 0); g.rotate(PI / 2); cerner(g, c, h, 108, 3, { trait: 1.35, bout: 'square' }); g.restore(); }));
  const peugeot = {
    AR: [-398, 68], AV: [578, 68], ROUE: 336, DIR: [.3007, -.9537], TETE: [386, 526], DOUILLE: 108, COL: 58, rb: 21, bagues: ['noir', 'noir', 14, 25], potence: { L: 85, angle: -.305 },
    guidon: { R: 82, D: 138, w: 200, W: 200, tourne: .3 }, selle: [20, -88], pedalier: { dents: 52, L: 170 }, cassette: [26, 23, 21, 19, 17, 15, 14, 13], transmission: { cog: 17, centre: 4, pas: 4.6, mats: ['bruni', 'noir'] }, galets: [[-386, -14], [-404, -74]],
    jante: { r: 301, n: 32, mat: 'rubis', rayons: 'acier', ecrous: 'acier', moyeu: 'rubis', p: [[301, -4], [303, -7.4], [307, -9.5], [318, -9.8], [318, -8.2], [311, -8.2], [311, 8.2], [318, 8.2], [318, 9.8], [307, 9.5], [303, 7.4], [301, 4], [301, -4]] }, moyeux: [[-32, 32, 49], [-36, 20, 64]],
    pneu: { R: 324, r: 12, flanc: 'gomme', bande: [-5.6, 3], textes: [], rangs: [-1, 1].map(c => [PI / 2 + c * .5, 150, .9, .3, 9, 0, c * .5]) },
    montage: {
      cadre(o) {
        const m = (S, mat = 'fondu') => o.mettre('cadre', loft(S), mat), rond = (p, r) => [...p, r, r], HAUBAN = [[-134, 435, 8, 6, 7.4], [-158, 404, 22, 6.6, 7.4], [-191, 360, 32, 6.6, 7.4], [-290, 227, 50, 6.2, 7], [-388, 97, 64, 5.4, 6.6]];
        m([rond(s74(0), 16), rond(s74(60), 14.6), rond(s74(300), 14.6), rond(s74(476), 14.6)]); m([rond(th(516), 13.6), rond(th(300), 14.3), rond(th(0), 14.3)]); m([rond(td(4), 16), rond(td(60), 17.2), rond(td(400), 17.2), rond(td(604), 17.2)]);
        m([rond(o.axe(1), 19.8), rond(o.axe(-11), 19.6), rond(o.axe(-13), 18.3), rond(o.axe(-94), 18.3), rond(o.axe(-96), 19.6), rond(o.axe(-109), 19.8)]); o.mettre('cadre', cyl([0, 0, -34], [0, 0, 34], 20, 20, 40), 'fondu');
        COTES.forEach(c => { m(HAUBAN.map(([x, y, z, ...r]) => [x, y, z * c, ...r])); m([[-8, -2, 23, 8, 11], [-46, 6, 28, 6.6, 11], [-86, 13, 31.6, 5.6, 11], [-150, 24, 41, 7, 9.6], [-290, 49, 57, 6.4, 8], [-382, 65, 66, 5.2, 7]].map(([x, y, z, ...r]) => [x, y, z * c, ...r])); });
        patte(o, 'fondu'); o.mettre('cadre', cyl([-188, 363, -30], [-188, 363, 30], 6, 6, 16), 'fondu'); o.mettre('cadre', cyl([-66, 9, -28], [-66, 9, 28], 5.4, 5.4, 16), 'fondu'); rapide(o, 'cadre', o.AR, 74);
        /* Le haut du tube de selle se serre de lui-même */
        o.mettre('cadre', cyl(s74(462), s74(479), 16.8, 16.8, 32), 'fondu'); { const [x, y] = s74(470); COTES.forEach(c => o.mettre('cadre', plaque(gelule(x - 10, y - 2, x - 25, y - 5, 8, 7), 6, 5.4 * c, 1), 'fondu')); }
        const nom = nomPeugeot(), pile = colonne(); deux(o, 'cadre', nom, rond(td(165), 17.2), rond(td(481), 17.2), 30);
        COTES.forEach(c => { const H = t => { const [a, b] = [HAUBAN[2], HAUBAN[3]], [x, y, z, l, h] = entre(a, b, t); return [x, y, z * c, l, h]; }; o.pieces.cadre.add(enrouler(pile, H(1.02), H(.38), 10, c)); });
        /* Les flammes : des virgules sur le tube de selle, des crochets de part et d'autre du tube horizontal */
        const flamme = envers => inscription(1720, 288, (g, l, h) => {
          if (envers) { g.translate(0, h); g.scale(1, -1); } const p = ([d, v, w]) => [(d - 150) * 8, 144 - v * 8, w * 8], fond = (a, b, c0, c1) => { const d = g.createLinearGradient((a - 150) * 8, 0, (b - 150) * 8, 0); d.addColorStop(0, c0); d.addColorStop(.5, '#f7c51c'); d.addColorStop(1, c1); return d; };
          virgule(g, [[361, 10, .2], [344, 3, 1], [322, -3, 1.7], [300, -6, 2.6], [279, -6.5, 2.4]].map(p), fond(361, 290, '#ff5a1f', '#f2e52a')); virgule(g, [[263, 5, 6.6], [240, 9, 5.4], [215, 5.8, 3.8], [186, 1, 2.1], [153, -8, .2]].map(p), fond(153, 240, '#ff5a1f', '#f2e52a'));
        });
        COTES.forEach(c => o.pieces.cadre.add(enrouler(flamme(c < 0), rond(s74(150), 14.6), rond(s74(365), 14.6), 36, c)));
        const crochets = envers => inscription(2840, 224, g => {
          if (envers) { g.translate(2840, 0); g.scale(-1, 1); } const p = ([s, t, w]) => [(430 - s) * 8, (t - 1) * 8, w * 8], bout = g.createLinearGradient(...p([97, 1]).slice(0, 2), ...p([128, 1]).slice(0, 2)); bout.addColorStop(0, '#f1e23c'); bout.addColorStop(1, '#f58a2a'); // s depuis la douille, t depuis le dessus du tube
          for (const S of [[[94, 13.9, .3], [106, 9.6, 3.2], [130, 6.2, 2.3], [167, 4.6, 1.6], [208, 5, 1.8], [238, 7.2, 3], [262, 10.2, 3.4], [277, 12.5, .3]], [[266, 10.4, 2.4], [257, 14, 3.8], [250, 19.8, .3]], [[250, 19.8, .3], [262, 21.4, 2.6], [290, 24, 1.6], [320, 24.4, 1.4], [346, 22.8, 1.6], [373, 21, 2.1], [398, 17.6, 3], [411, 13.4, .3]], [[411, 13.4, .3], [401, 9, 3], [387, 6.6, 2.5], [360, 5, 1.6], [325, 5, 1], [295, 6.4, .2]], [[352, 9.6, .3], [340, 12.2, 2], [318, 15.4, 1.5], [293, 16.3, .3]], [[352, 9.6, .3], [338, 8.5, 1.4], [315, 9.2, .9], [285, 9.6, .8]]]) virgule(g, S.map(p), '#f1e23c'); virgule(g, [[94, 13.9, .3], [105, 17, 2.4], [128, 19.8, .2]].map(p), bout);
        });
        COTES.forEach(c => o.pieces.cadre.add(enrouler(crochets(c < 0), rond(th(c > 0 ? 430 : 75), 14.3), rond(th(c > 0 ? 75 : 430), 14.3), 28, c, 14.3 * PI / 2 - 15)));
        /* L'étiquette Columbus et le lion de la douille */
        const columbus = inscription(400, 340, (g, l, h) => {
          g.translate(l, 0); g.rotate(PI / 2); g.fillStyle = '#eef0f2'; g.fillRect(0, 0, h, l); g.fillStyle = '#d9203f'; g.fillRect(7, 74, h - 14, l - 81); g.textAlign = 'center'; const e = (t, y, p, c) => { g.font = p; g.fillStyle = c; g.fillText(t, h / 2, y, h - 30); };
          e('COLUMBUS', 58, '900 54px Arial, sans-serif', '#2a4a9c'); e('TUBI RINFORZATI', 106, '600 26px Arial, sans-serif', '#3a0a14'); g.fillStyle = '#f4f2f2'; g.beginPath(); g.arc(h / 2, 170, 48, 0, TAU); g.fill(); g.strokeStyle = '#1c1c20'; g.lineWidth = 9; g.lineJoin = 'round'; g.stroke(new Path2D('M136 160L172 146L160 172L204 164L178 196L150 190')); e('ACC. CrMo', 262, '600 34px Arial, sans-serif', '#3a0a14'); e('CROMOLLY', 318, '900 56px Arial, sans-serif', '#fff'); e('DOPPIO SPESSORE', 366, '700 32px Arial, sans-serif', '#1c1c20');
        });
        o.pieces.cadre.add(enrouler(columbus, rond(td(548), 17.2), rond(td(588), 17.2), 34, 1, 17.2 * PI / 2));
        const lion = inscription(480, 280, (g, l, h) => { g.translate(l, 0); g.rotate(PI / 2); g.fillStyle = '#eef0f1'; g.strokeStyle = '#1a2348'; g.lineWidth = 9; g.beginPath(); g.ellipse(h / 2, l / 2, h / 2 - 8, l / 2 - 8, 0, 0, TAU); g.fill(); g.stroke(); g.translate(26, 34); g.scale(2.35, 2.55); g.fillStyle = g.strokeStyle = '#22262f'; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(43, 36, 14, 0, TAU); g.ellipse(29, 38, 9, 6, -.2, 0, TAU); g.fill(); for (const [d, w] of [['M48 44Q58 56 58 78Q58 92 52 104', 21], ['M52 100Q40 114 50 124L46 139L36 140', 10], ['M60 98Q74 112 66 126L67 139L58 140', 10], ['M54 62Q36 66 20 54', 9], ['M56 78Q38 88 20 80', 9], ['M59 106Q84 98 77 72Q73 58 84 46', 5]]) { g.lineWidth = w; g.stroke(new Path2D(d)); } });
        o.pieces.cadre.add(enrouler(lion, rond(o.axe(-74), 18.3), rond(o.axe(-28), 18.3), 27, 1, -18.3 * PI / 2));
        /* Arrêts de gaine, et le porte-bidon noir à boucle rouge */
        COTES.forEach(c => { m([[...td(500, -7, 18 * c), 4, 4, 3], [...td(514, -7, 18 * c), 4, 4, 3]]); }); for (const s of [101, 406]) m([[...th(s - 7, -17), 4, 4, 3], [...th(s + 7, -17), 4, 4, 3]]);
        for (const d of [208, 272]) o.mettre('cadre', cyl(td(d, 14), td(d, 27), 4.4, 4.4, 12), 'acier'); m([[...td(168, 21), 12, 3, 4], [...td(200, 22), 15, 3, 4], [...td(270, 23), 13, 3, 4], [...td(306, 27), 10, 3, 3], [...td(328, 36), 7, 2.6, 3]], 'mat'); m([[...td(172, 20), 14, 4, 4], [...td(166, 40), 16, 4, 4], [...td(168, 62), 13, 5, 4]], 'mat');
        o.mettre('cadre', tuyau([[168, 58, -9], [169, 76, -19], [176, 95, -30], [204, 101, -37], [244, 102, -33], [270, 102, -16], [274, 102, 0], [270, 102, 16], [244, 102, 33], [204, 101, 37], [176, 95, 30], [169, 76, 19], [168, 58, 9]].map(p => td(...p)), 2.9, 120), 'rubis');
      },
      fourche(o) { // des fourreaux d'acier fins, cintrés dans leur dernier tiers
        const P = o.pivot, L = [[20, 0, 0, 13, 15.6], [22, 0, 10, 13, 15.6], [28, 0, 20, 12, 15.6], [42, 0, 29, 10.4, 15.4], [66, 0, 33.4, 9.2, 15, 2.1], [140, 0, 37, 8.6, 13.4, 2.05], [215, 1, 41, 7.8, 11.6, 2.05], [285, 7, 44.5, 6.8, 9.6, 2.05], [336, 20, 47, 6, 8.2, 2.05], [372, 36, 49, 5.4, 7.2, 2.05]];
        o.mettre('fourche', cyl(P(115), P(136), 17.4, 17.4, 32), 'fondu'); o.arche(L, 'fondu'); COTES.forEach(c => o.mettre('fourche', plaque(gelule(...P(478, 34).slice(0, 2), ...o.AV, 7, 9), 5.6, 49 * c, 1), 'fondu')); rapide(o, 'fourche', o.AV, 53, -1);
        const S = (d, c) => { const k = L.findIndex(l => l[0] > d - 108), [a, b] = [L[k - 1], L[k]], [e, v, z, l, h] = entre(a.slice(0, 5), b, (d - 108 - a[0]) / (b[0] - a[0])); return [...P(e + 108, v, z * c), l, h]; }, pile = colonne(); COTES.forEach(c => o.pieces.fourche.add(enrouler(pile, [320, 300, 280, 260, 240, 214].map(d => S(d, c)), null, 11.5, c)));
      },
      cintre(o) { // la potence en 7, son plongeur dans la fourche, et le cintre nu au milieu
        const m = (geo, mat = 'poli') => o.mettre('cintre', geo, mat), L = 85; m(cyl(o.axe(20), o.axe(80), 11.1, 11.1, 32)); m(loft([[...o.long(-13), 12.6, 13], [...o.long(20), 13, 13.6], [...o.long(L - 14), 12.6, 13]])); m(cyl(o.long(L, 0, -19), o.long(L, 0, 19), 18, 18, 32)); m(cyl(o.axe(88), o.axe(94), 8.4, 7.4, 24), 'alu'); m(cyl(o.axe(94), o.axe(94.8), 4, 4, 6), 'bruni');
        m(loft([[...o.long(L - 6, -13), 13, 6, 4], [...o.long(L - 24, -19), 11, 5, 4]], 1)); m(cyl(o.long(L - 20, -24), o.long(L - 16, -10), 4, 4, 12), 'acier'); m(cyl([o.bx, o.by, -44], [o.bx, o.by, 44], 13, 13, 28), 'alu'); COTES.forEach(c => m(cyl([o.bx, o.by, 44 * c], [o.bx, o.by, 92 * c], 13, 12, 28), 'alu'));
      },
      leviers(o) { sti(o, 'mat'); },
      cable(o) {
        const { bx, by } = o; COTES.forEach(c => { // chaque gaine passe en arc devant la douille et finit de l'autre côté
          const [x, y, z] = o.vers[c]([153, 65, -21 * c]), fin = td(524, -7, -19.4 * c); gaine(o, courbe([x, y, z], [x + 58 + 8 * c, y - 2, z - 140 * c], [490 + 8 * c, 545, -44 * c], fin)); o.mettre('cable', cyl(td(528, -7, -19.4 * c), td(508, -7, -18.4 * c), 4.4, 3.6, 14), 'alu'); fil(o, td(500, -7, -18 * c), [22, -14, -9 * c]);
        });
        { const f = vers(ETR.av.p, ETR.av.rot, [14, 50, 33]); gaine(o, courbe([bx + 2, by - 6, -34], [bx + 62, by - 20, -36], [f[0] - 8, f[1] + 84, 40], f)); fil(o, f, vers(ETR.av.p, ETR.av.rot, [14, 4, 33])); }
        const f = vers(ETR.ar.p, ETR.ar.rot, [-14, 50, -33]); gaine(o, courbe([bx + 2, by - 6, -40], [bx + 44, by - 92, -34], [418, 474, -48], th(94, -17, -2))); fil(o, th(101, -17), th(406, -17)); gaine(o, courbe(th(413, -17, -2), [-64, 430, -20], [-112, 520, -36], f)); fil(o, f, vers(ETR.ar.p, ETR.ar.rot, [-14, 4, -33]));
        fil(o, [-4, -21, 9], [-340, 46, 69]); fil(o, [-16, -16, 5], [-58, 126, 26]); gaine(o, [[-340, 46, 69], [-386, 50, 81], [-430, 46, 91], [-440, 22, 93], [-418, 8, 91], [-396, 10, 89]]);
      },
      selle(o) { o.mettre('selle', assise(reglee([[-328, 712, 20, 9, 8], [-320, 720, 50, 20, 16], [-302, 725, 68, 30, 22], [-276, 724, 70, 34, 24], [-246, 720, 58, 28, 23], [-214, 717, 42, 19, 21], [-178, 716, 29, 12, 20], [-140, 717, 23.5, 10, 19], [-104, 718, 20, 9, 18], [-76, 716, 16, 8, 16], [-60, 711, 11, 6, 13], [-52, 704, 5, 3, 8]], 20, -88)), 'selle'); rails(o, 20, -88); },
      tige(o) { tige(o, s74, 463, 560, 'alu', 13.2); const [x, y] = s74(470); vis(o, 'tige', x - 25, y - 5, -10, 10, 5, 'acier'); },
      roue(o, k, g) { o.mettre(k, cyl([-301, 0, 0], [-262, 0, 0], 2.8, 2.4, 10), 'acier', g); }, // la valve
      freins(o) { o.piece('plaq_av', [420, 60, -330]); etrierJante(o, 'plaq_av', ETR.av.p, ETR.av.rot, 1, 50); o.piece('plaq_ar', [-300, 60, -330]); etrierJante(o, 'plaq_ar', ETR.ar.p, ETR.ar.rot, -1, 50, -1); },
      plateau(o, ped) { // le grand plateau tient par cinq pattes ajourées
        const bras = w => TAU * w / 5 + .3, polaire = (r, w) => [Math.cos(w) * r, Math.sin(w) * r], f = denture(52), trou = new T.Path(); for (let i = 0; i < 180; i++) { const w = TAU * i / 180 + .3, e = Math.abs(((w - .3) / TAU * 5 + .5) % 1 - .5) * TAU / 5, k = Math.min(1, Math.max(0, (e - .27) / .13)), p = polaire(58 + 29 * k * k * (3 - 2 * k), w); i ? trou.lineTo(...p) : trou.moveTo(...p); } trou.closePath(); f.holes.push(trou);
        for (let i = 0; i < 5; i++) for (const c of COTES) { const h = new T.Path(); [[72, .11], [89, .07], [89, .3], [84, .3]].forEach(([r, e], j) => j ? h.lineTo(...polaire(r, bras(i) + e * c)) : h.moveTo(...polaire(r, bras(i) + e * c))); h.closePath(); f.holes.push(h); }
        o.mettre('plateau', plaque(f, 3, 47, .4), 'alu', ped); pedalier(o, ped, { anneaux: [[42, 40.5, 'bruni', 58]], etoile: [5, 65, 44, 'alu', 9.5], bras: 'alu' });
      },
      pedale(o, g, c) { cage(o, g, c, 'noir', 'mat'); },
      derailleur(o, G1, G2) { derailleur(o, G1, G2, { corps: 'alu', cage: 'alu', dore: 'bruni', texte: titre('SHIMANO', '#40454c', 400, 90, { police: 'italic 900' }) }); deravant(o, s74, 140, 14.6, primitif(52), 1.94, 47, 'alu', [300, 70, 40]); }
    }
  };
  peugeot.reperes = { ...surRoues(peugeot), fourche: [473, 260, 52], cadre: [198, 226, 17], tige: [-147, 512, 13], plaq_av: [462, 408, 30], plaq_ar: [-206, 362, 26], leviers: [562, 694, 203] };
  Object.assign(peugeot, { angles });

  Object.assign(Velo3D.MODELES, { bianchi, rockrider: vtt, sunn, peugeot });
})();
