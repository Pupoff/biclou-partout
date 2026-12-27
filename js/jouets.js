/* Les jouets : arbres, monuments, bateaux, montgolfière et nuages, posés sur le vrai relief.
   Ils partagent le contexte WebGL et la profondeur de la carte : une montagne les cache pour de bon.
   Unité de la scène : environ 20 km ; x vers l'est, z vers le sud, y vers le haut. */
const Jouets = (() => {
  const { lisse: ss, clamp } = Geo, K = .0007206049956620445, CX = 2.6, M0 = Geo.merc(2.6, 46.35)[1];
  const xz = (lon, lat) => { const [x, y] = Geo.merc(lon, lat); return [(x - Geo.merc(CX, 0)[0]) / K, (y - M0) / K]; };
  const rnd = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const F = (a, n) => new THREE.Float32BufferAttribute(a, n), C = new THREE.Color();
  const lam = (c, x) => new THREE.MeshLambertMaterial({ color: c, ...x });
  const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n), cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
  const peindre = (g, f) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, c = []; for (let i = 0; i < p.count; i += 3) { C.set(f((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, i)); for (let j = 0; j < 3; j++) c.push(C.r, C.g, C.b); } g.setAttribute('color', F(c, 3)); g.computeVertexNormals(); return g; };
  const souder = gs => { const o = { position: [], normal: [], color: [] }, g = new THREE.BufferGeometry(); for (const k in o) { for (const q of gs) o[k].push(...q.attributes[k].array); g.setAttribute(k, F(o[k], 3)); } return g; };
  const tronc = (r, h) => { const g = cyl(r, r * 1.25, h, 5); g.translate(0, h / 2, 0); return peindre(g, () => '#8a5a3c'); };
  const sapin = () => souder([[.5, .85, .75], [.4, .75, 1.2], [.27, .62, 1.62]].map(([r, h, y], i) => { const g = cone(r, h, 6); g.translate(0, y, 0); return peindre(g, () => ['#1f9455', '#2aa861', '#3dbd70'][i]); }).concat(tronc(.1, .45)));
  const chene = () => souder([[0, .95, 0, .52], [.3, .78, .12, .34], [-.28, .8, -.1, .36]].map(([x, y, z, r], i) => { const g = new THREE.IcosahedronGeometry(r, 1); g.translate(x, y, z); return peindre(g, () => ['#4fc14f', '#3fae49', '#68d25a'][i]); }).concat(tronc(.09, .55)));
  const galet = () => { const g = new THREE.CircleGeometry(.62, 14); g.rotateX(-Math.PI / 2); g.scale(1.25, 1, .8); g.translate(.22, .05, .1); return g; };

  /* Une foule d'objets identiques ; l'altitude (m) et « découvert ou non » voyagent dans des attributs */
  function foule(geo, liste, uM, uT, ombre) {
    const n = liste.length, g = geo.clone(), alt = new Float32Array(n), vu = new Float32Array(n);
    const mat = ombre ? new THREE.MeshBasicMaterial({ color: '#2b3a6b', transparent: true, opacity: .2, depthWrite: false }) : lam('#fff', { vertexColors: true });
    mat.onBeforeCompile = s => {
      s.uniforms.uM = uM; s.uniforms.uT = uT;
      s.vertexShader = 'attribute float aAlt,aVu;uniform float uM,uT;varying float vVu;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vVu=aVu;vec3 transformed=position*(aVu<0.?0.:uT);').replace('#include <project_vertex>', 'vec4 mvPosition=instanceMatrix*vec4(transformed,1.);mvPosition.y+=aAlt*uM;mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;');
      if (!ombre) s.fragmentShader = 'varying float vVu;\n' + s.fragmentShader.replace('#include <dithering_fragment>', 'float gr=dot(gl_FragColor.rgb,vec3(.3,.5,.2));vec3 gel=mix(vec3(.55,.67,.83),vec3(.93,.965,1.),smoothstep(.1,.85,gr));gl_FragColor.rgb=mix(gel,gl_FragColor.rgb,vVu);');
    };
    mat.customProgramCacheKey = () => ombre ? 'ombre' : 'foule';
    const m = new THREE.InstancedMesh(g, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), haut = new THREE.Vector3(0, 1, 0);
    liste.forEach((a, i) => { M.compose(new THREE.Vector3(a.x, 0, a.z), q.setFromAxisAngle(haut, ombre ? 0 : a.r), new THREE.Vector3(a.t, a.t, a.t)); m.setMatrixAt(i, M); alt[i] = a.alt; });
    g.setAttribute('aAlt', new THREE.InstancedBufferAttribute(alt, 1)); g.setAttribute('aVu', new THREE.InstancedBufferAttribute(vu, 1));
    m.frustumCulled = false; m.renderOrder = ombre ? 0 : 1; m.userData = { liste, vu: g.attributes.aVu };
    return m;
  }

  function creer(carte) {
    const { map, exag, still } = carte, scene = new THREE.Scene(), cam = new THREE.Camera(), uM = { value: 1 }, niveaux = [{ value: 1 }, { value: 0 }], foules = [], props = [];
    scene.add(new THREE.HemisphereLight('#ffffff', '#a9b8e8', .72)); const soleil = new THREE.DirectionalLight('#fff1d0', .6); soleil.position.set(-1.1, 1.25, -.55); scene.add(soleil);
    (window.ARBRES || []).forEach((liste, n) => {
      const L = liste.map(([lon, lat, alt, t, sap]) => { const [x, z] = xz(lon, lat); return { x, z, alt, sap, lon, lat, t: t * (n ? .31 : .75), r: rnd(lon, lat) * 6.3 }; });
      for (const [geo, sel] of [[sapin(), L.filter(a => a.sap)], [chene(), L.filter(a => !a.sap)]]) for (const o of [true, false]) { const m = foule(o ? galet() : geo, sel, uM, niveaux[n], o); m.userData.n = n; foules.push(m); scene.add(m); }
    });

    /* Monuments et compagnie, repris du premier jet */
    const pose = (lon, lat, alt, f, opt = {}) => { const [x, z] = xz(lon, lat), g = new THREE.Group(); f(g); const o = new THREE.Mesh(galet(), new THREE.MeshBasicMaterial({ color: '#2b3a6b', transparent: true, opacity: .2, depthWrite: false })); o.scale.set(1.5, 1, 1.5); if (!opt.vole) g.add(o); props.push({ g, x, z, alt, ...opt }); scene.add(g); };
    const M = (g, geo, c, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, typeof c === 'string' ? lam(c) : c); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.renderOrder = 1; g.add(m); return m; };
    const carre4 = g => { g.rotateY(Math.PI / 4); return g; };
    pose(2.35, 48.86, 40, g => { for (const i of [-1, 1]) for (const j of [-1, 1]) M(g, box(.2, 1.1, .2), '#a8643f', i * .4, .5, j * .4, -j * .3, i * .3); M(g, box(.8, .13, .8), '#8d5032', 0, 1.02); M(g, carre4(cyl(.13, .36, 1.3, 4)), '#a8643f', 0, 1.75); M(g, box(.36, .1, .36), '#8d5032', 0, 2.4); M(g, carre4(cyl(.02, .12, 1.3, 4)), '#a8643f', 0, 3.05); });
    pose(4.835, 45.76, 200, g => { [[-.75, .25, .8, 0], [-.3, .5, 1.15, 1], [.2, .35, .95, 2], [.65, .55, .75, 3], [0, -.3, 1.3, 1], [.55, -.25, 1, 0], [-.6, -.4, .7, 2]].forEach(([x, z, h, c]) => { M(g, box(.42, h, .42), ['#fff1d8', '#ffe0b0', '#ffd2a0', '#fff7ea'][c], x, h / 2, z); M(g, carre4(cone(.36, .34, 4)), '#ec5f3c', x, h + .17, z); }); M(g, cyl(.07, .12, 2.3, 6), '#f6f2ff', -1.05, 1.15, -.1); M(g, cone(.12, .4, 6), '#ec5f3c', -1.05, 2.45, -.1); });
    pose(-5.1, 48.45, 0, g => { M(g, new THREE.IcosahedronGeometry(.6, 0), '#8f97ad', 0, .05); ['#fff', '#ee4b2f', '#fff', '#ee4b2f'].forEach((c, i) => M(g, cyl(.24 - i * .03, .27 - i * .03, .5), c, 0, .7 + i * .5)); M(g, cyl(.16, .16, .26), '#ffe27a', 0, 2.55); M(g, cone(.24, .3), '#22304a', 0, 2.83); });
    const voile = (p, c) => { const s = new THREE.Shape(); p.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return [new THREE.ShapeGeometry(s), lam(c, { side: THREE.DoubleSide })]; };
    [[-3.6, 46.2, '#ee4b2f'], [-3.2, 44.6, '#22304a'], [4.6, 42.4, '#ee4b2f'], [-1.2, 49.95, '#c98a3f'], [7.2, 42.7, '#22304a']].forEach(([a, b, c], i) => pose(a, b, 0, g => { M(g, box(.95, .26, .38), c, 0, .12); M(g, cyl(.03, .03, 1.3, 5), '#7a4b30', 0, .85); M(g, ...voile([[0, 0], [.62, .05], [0, 1.05]], '#fff'), .05, .38); M(g, ...voile([[0, 0], [-.42, .05], [0, .85]], '#ffd34d'), -.05, .38); }, { flotte: i + 1 }));
    pose(-6.2, 46.9, 0, g => { const b = new THREE.SphereGeometry(1, 14, 10, 0, 7, 0, 1.6); b.scale(1.35, .75, .8); M(g, b, '#3b5b9a'); const t = cone(.45, .7, 4); t.scale(1, 1, .3); M(g, t, '#3b5b9a', -1.7, .42, 0, 0, .9); M(g, new THREE.SphereGeometry(.07, 8, 6), '#fff', .95, .32, .55); for (const i of [-.22, 0, .22]) M(g, new THREE.SphereGeometry(.13, 8, 6), '#d8f4ff', .3 + i, 1.35 + (i ? 0 : .2), 0); }, { flotte: 3 });
    pose(3.4, 46.9, 0, g => { const b = new THREE.SphereGeometry(.85, 14, 12), p = b.attributes.position, c = []; b.scale(1, 1.12, 1); for (let i = 0; i < p.count; i++) { C.set(Math.floor((Math.atan2(p.getZ(i), p.getX(i)) + Math.PI) / Math.PI * 7) % 2 ? '#ff5b3a' : '#fff3d6'); c.push(C.r, C.g, C.b); } b.setAttribute('color', F(c, 3)); M(g, b, lam('#fff', { vertexColors: true }), 0, 1.75); M(g, cyl(.5, .16, .5), '#ff5b3a', 0, .72); M(g, box(.34, .28, .34), '#9b6238', 0, .12); }, { vole: 6 });

    /* Nuages et leur ombre */
    const N = 34, nuees = Array.from({ length: N }, (_, i) => ({ x: rnd(i, 1) * 110, z: -46 + rnd(i, 2) * 92, t: .75 + rnd(i, 3) * .9, v: .2 + rnd(i, 4) * .3, y: 5.6 + rnd(i, 5) * 2.4 }));
    const flocon = souder([[0, 0, 0, 1], [1.05, -.12, .1, .76], [-1.05, -.15, 0, .72], [.45, .38, -.25, .72], [-.45, .3, .3, .66], [1.75, -.25, 0, .44], [-1.7, -.28, .1, .42]].map(([x, y, z, r]) => { const g = new THREE.IcosahedronGeometry(r, 2); g.scale(1, .8, 1); g.translate(x, y, z); return peindre(g, () => '#fff'); }));
    const nuages = new THREE.InstancedMesh(flocon, lam('#fff', { vertexColors: true, emissive: '#b9d9f2', emissiveIntensity: .28 }), N), rondOmbre = new THREE.CircleGeometry(1.7, 20); rondOmbre.rotateX(-Math.PI / 2); rondOmbre.scale(1, 1, .5);
    const ombres = new THREE.InstancedMesh(rondOmbre, new THREE.MeshBasicMaterial({ color: '#2b3a6b', transparent: true, opacity: .13, depthWrite: false, depthTest: false }), N);
    nuages.frustumCulled = ombres.frustumCulled = false; nuages.renderOrder = 2; ombres.renderOrder = -1; scene.add(nuages, ombres);

    const modele = new THREE.Matrix4().set(K, 0, 0, Geo.merc(CX, 0)[0], 0, 0, K, M0, 0, K, 0, 0, 0, 0, 0, 1), mvp = new THREE.Matrix4(), A = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), E = new THREE.Vector3();
    let gl, temps = 0, vie = 1, cible = 1;
    const couche = {
      id: 'jouets', type: 'custom', renderingMode: '3d',
      onAdd(_, ctx) { gl = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: ctx, antialias: true }); gl.autoClear = false; },
      onRemove() { gl.dispose(); },
      render(_, args) {
        const z = map.getZoom(); if (z > 10.2 || vie < .01) return;
        const s = 2 ** (-Math.max(0, z - 6.3) * .9), presence = vie * (1 - ss(9, 10.1, z));
        uM.value = exag(z) / (40030174 * Math.cos(map.getCenter().lat * Geo.RAD)) / K;
        niveaux[0].value = s * vie * (1 - ss(7, 8.4, z)); niveaux[1].value = 2 ** (-Math.max(0, z - 7.6) * .9) * ss(6.6, 7.8, z) * presence;
        for (const m of foules) m.visible = niveaux[m.userData.n].value > .002;
        for (const q of props) {
          q.g.position.set(q.x + (q.vole ? Math.sin(temps * .12) * 3 : 0), q.vole ? (q.vole + Math.sin(temps * .7) * .35) * s : q.alt * uM.value + (q.flotte ? Math.sin(temps * 1.6 + q.flotte) * .05 * s : 0), q.z);
          q.g.scale.setScalar(Math.max(1e-4, s * 1.1 * presence)); if (q.flotte) q.g.rotation.set(0, q.flotte, Math.sin(temps * 1.3 + q.flotte) * .07);
        }
        const ciel = vie * (1 - ss(7.4, 8.8, z)); nuages.visible = ombres.visible = ciel > .01;
        if (nuages.visible) {
          nuees.forEach((n, i) => { const x = (n.x + temps * n.v) % 110 - 55, bord = ss(55, 49, Math.abs(x)), t = Math.max(1e-4, n.t * s * ciel * bord); nuages.setMatrixAt(i, A.compose(V.set(x, n.y * s, n.z), Q, E.set(t, t, t))); ombres.setMatrixAt(i, A.compose(V.set(x + 2.2 * s, .02, n.z + 1.4 * s), Q, E.set(t, t, t))); });
          nuages.instanceMatrix.needsUpdate = ombres.instanceMatrix.needsUpdate = true;
        }
        mvp.fromArray(args.defaultProjectionData.mainMatrix).multiply(modele); cam.projectionMatrix.copy(mvp); cam.projectionMatrixInverse.copy(mvp).invert();
        gl.resetState(); gl.render(scene, cam); gl.resetState();
      }
    };
    map.addLayer(couche, 'nom-eau');

    /* Le décor vit à 30 images/s, seulement quand on le voit */
    let avant = 0;
    const boucle = n => {
      requestAnimationFrame(boucle); if (n - avant < 32) return; const dt = Math.min(.06, (n - avant) / 1000); avant = n;
      if (vie !== cible) { vie = cible > vie ? Math.min(cible, vie + dt * 1.8) : Math.max(cible, vie - dt * 1.8); return map.triggerRepaint(); }
      if (still || document.hidden || !vie || map.getZoom() > 8.8) return; temps += dt; map.triggerRepaint();
    };
    requestAnimationFrame(boucle);

    return {
      montrer(v) { cible = v ? 1 : 0; if (still) vie = cible; map.triggerRepaint(); },
      /* Un arbre reprend ses couleurs dès qu'une sortie passe dans les parages ; collé à la trace, il s'efface pour la laisser voir */
      sorties(liste) {
        for (const m of foules) {
          const r = m.userData.n ? 9000 : 30000, vus = new Map(); for (const s of liste) s.c.forEach(q => vus.set(Math.round(q[0] * 2e5 / r) + ':' + Math.round(q[1] * 3e5 / r), q)); const zones = [...vus.values()];
          m.userData.liste.forEach((a, i) => { let d = 1e9; for (const q of zones) if (Math.abs(q[1] - a.lat) < .5) d = Math.min(d, Geo.metres(q, [a.lon, a.lat])); m.userData.vu.array[i] = d < r * .3 ? -1 : 1 - ss(r * .8, r * 1.15, d); });
          m.userData.vu.needsUpdate = true;
        }
        map.triggerRepaint();
      }
    };
  }
  return { creer };
})();
