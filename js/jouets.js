/* Les jouets : arbres, lieux découverts (monuments.js), bateaux et nuages, posés sur le vrai relief.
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

  /* Une foule d'objets identiques ; l'altitude (m) et la part visible (0 : caché, 1 : en entier) voyagent dans des attributs */
  function foule(geo, liste, uM, uT, ombre) {
    const n = liste.length, g = geo.clone(), alt = new Float32Array(n), vu = new Float32Array(n);
    const mat = ombre ? new THREE.MeshBasicMaterial({ color: '#2b3a6b', transparent: true, opacity: .2, depthWrite: false }) : lam('#fff', { vertexColors: true });
    mat.onBeforeCompile = s => {
      s.uniforms.uM = uM; s.uniforms.uT = uT;
      s.vertexShader = 'attribute float aAlt,aVu;uniform float uM,uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position*aVu*uT;').replace('#include <project_vertex>', 'vec4 mvPosition=instanceMatrix*vec4(transformed,1.);mvPosition.y+=aAlt*uM;mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;');
    };
    mat.customProgramCacheKey = () => ombre ? 'ombre' : 'foule';
    const m = new THREE.InstancedMesh(g, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), haut = new THREE.Vector3(0, 1, 0);
    liste.forEach((a, i) => { M.compose(new THREE.Vector3(a.x, 0, a.z), q.setFromAxisAngle(haut, ombre ? 0 : a.r), new THREE.Vector3(a.t, a.t, a.t)); m.setMatrixAt(i, M); alt[i] = a.alt; });
    g.setAttribute('aAlt', new THREE.InstancedBufferAttribute(alt, 1)); g.setAttribute('aVu', new THREE.InstancedBufferAttribute(vu, 1));
    m.frustumCulled = false; m.renderOrder = ombre ? 0 : 1; m.userData = { liste, vu: g.attributes.aVu };
    return m;
  }

  /* loin() : le zoom de la vue d'ensemble, celui où l'on est au-dessus des nuages */
  function creer(carte, loin) {
    const { map, exag, still } = carte, scene = new THREE.Scene(), cam = new THREE.Camera(), uM = { value: 1 }, niveaux = [{ value: 1 }, { value: 0 }], foules = [], props = [];
    scene.add(new THREE.HemisphereLight('#ffffff', '#a9b8e8', .72)); const soleil = new THREE.DirectionalLight('#fff1d0', .6); soleil.position.set(-1.1, 1.25, -.55); scene.add(soleil);
    const lieux = Monuments.LIEUX.map(l => { const [x, z] = xz(l.lon, l.lat); return { x, z, alt: l.alt, t: 1.7 * l.t, r: 0 }; });
    (window.ARBRES || []).forEach((liste, n) => {
      const L = liste.map(([lon, lat, alt, t, sap]) => { const [x, z] = xz(lon, lat); return { x, z, alt, sap, lon, lat, t: t * (n ? .31 : .75), r: rnd(lon, lat) * 6.3 }; });
      for (const a of L) a.place = lieux.findIndex(l => Math.hypot((a.x - l.x) / 1.2, a.z - l.z) < (n ? .3 : 1.25)); // l'arbre s'efface si ce lieu est découvert
      for (const [geo, sel] of [[sapin(), L.filter(a => a.sap)], [chene(), L.filter(a => !a.sap)]]) for (const o of [true, false]) { const m = foule(o ? galet() : geo, sel, uM, niveaux[n], o); m.userData.n = n; foules.push(m); scene.add(m); }
    });

    /* Les lieux : un seul objet, dont chaque point sait où est son pied et de quel lieu il est. Un lieu découvert sort de terre */
    const uL = { value: 0 }, uV = { value: new Float32Array(lieux.length) }, pousse = new Float32Array(lieux.length); let vus = new Map(), tous = vus;
    const formes = Monuments.fondre(peindre, l => xz(l.lon, l.lat), 1.15), glace = lam('#fff', { vertexColors: true }); glace.color.setScalar(1.15);
    glace.onBeforeCompile = s => {
      s.uniforms.uM = uM; s.uniforms.uT = uL; s.uniforms.uV = uV;
      s.vertexShader = `attribute vec3 aBase;attribute float aLieu;uniform float uM,uT,uV[${lieux.length}];\n` + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position*uT*uV[int(aLieu+.5)]+vec3(aBase.x,aBase.y*uM,aBase.z);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(normal.xy,-normal.z);'); // éclairés de face : on les regarde du sud
    };
    const monuments = new THREE.Mesh(formes, glace), socles = foule(galet(), lieux, uM, uL, true); monuments.frustumCulled = false; monuments.renderOrder = 1; scene.add(socles, monuments);

    /* Bateaux */
    const pose = (lon, lat, alt, f, opt = {}) => { const [x, z] = xz(lon, lat), g = new THREE.Group(); f(g); props.push({ g, x, z, alt, ...opt }); scene.add(g); };
    const M = (g, geo, c, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, typeof c === 'string' ? lam(c) : c); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.renderOrder = 1; g.add(m); return m; };
    const voile = (p, c) => { const s = new THREE.Shape(); p.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return [new THREE.ShapeGeometry(s), lam(c, { side: THREE.DoubleSide })]; };
    [[-3.6, 46.2, '#ee4b2f'], [-3.2, 44.6, '#22304a'], [4.6, 42.4, '#ee4b2f'], [-1.2, 49.95, '#c98a3f'], [7.2, 42.7, '#22304a']].forEach(([a, b, c], i) => pose(a, b, 0, g => { M(g, box(.95, .26, .38), c, 0, .12); M(g, cyl(.03, .03, 1.3, 5), '#7a4b30', 0, .85); M(g, ...voile([[0, 0], [.62, .05], [0, 1.05]], '#fff'), .05, .38); M(g, ...voile([[0, 0], [-.42, .05], [0, .85]], '#ffd34d'), -.05, .38); }, { flotte: i + 1 }));

    /* Nuages : une couche que l'on traverse dès qu'on zoome. Ils montent vers l'œil plus vite que le sol, chacun à son allure, et s'effacent */
    const N = 34, nuees = Array.from({ length: N }, (_, i) => ({ x: rnd(i, 1) * 110, z: -46 + rnd(i, 2) * 92, t: .75 + rnd(i, 3) * .9, v: .2 + rnd(i, 4) * .3, y: 5.6 + rnd(i, 5) * 2.4, m: 16 + rnd(i, 6) * 14 }));
    const flocon = souder([[0, 0, 0, 1], [1.05, -.12, .1, .76], [-1.05, -.15, 0, .72], [.45, .38, -.25, .72], [-.45, .3, .3, .66], [1.75, -.25, 0, .44], [-1.7, -.28, .1, .42]].map(([x, y, z, r]) => { const g = new THREE.IcosahedronGeometry(r, 2); g.scale(1, .8, 1); g.translate(x, y, z); return peindre(g, () => '#fff'); }));
    const nuages = new THREE.InstancedMesh(flocon, lam('#fff', { vertexColors: true, emissive: '#b9d9f2', emissiveIntensity: .28, transparent: true }), N);
    /* D'abord leur seule profondeur : à demi effacé, un nuage ne montre pas ses propres boules à travers lui */
    const fond = new THREE.InstancedMesh(flocon, lam('#fff', { vertexColors: true, colorWrite: false }), N); fond.instanceMatrix = nuages.instanceMatrix;
    nuages.frustumCulled = fond.frustumCulled = false; nuages.renderOrder = fond.renderOrder = 2; scene.add(fond, nuages);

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
        for (const m of foules) m.visible = niveaux[m.userData.n].value > .002; uL.value = s * presence; monuments.visible = socles.visible = uL.value > .002;
        for (const q of props) {
          q.g.position.set(q.x, q.alt * uM.value + (q.flotte ? Math.sin(temps * 1.6 + q.flotte) * .05 * s : 0), q.z);
          q.g.scale.setScalar(Math.max(1e-4, s * 1.1 * presence)); if (q.flotte) q.g.rotation.set(0, q.flotte, Math.sin(temps * 1.3 + q.flotte) * .07);
        }
        const z0 = loin(), e = Math.max(0, z - z0), monte = e * 2 ** (5.35 - z0), ciel = 1 - ss(.2, 1, e); nuages.visible = vie * ciel > .01; fond.visible = nuages.visible && ciel < 1; nuages.material.opacity = ciel;
        if (nuages.visible) {
          nuees.forEach((n, i) => { const x = (n.x + temps * n.v) % 110 - 55, bord = ss(55, 49, Math.abs(x)), t = Math.max(1e-4, n.t * vie * bord); nuages.setMatrixAt(i, A.compose(V.set(x, n.y + n.m * monte, n.z), Q, E.set(t, t, t))); });
          nuages.instanceMatrix.needsUpdate = true;
        }
        mvp.fromArray(args.defaultProjectionData.mainMatrix).multiply(modele); cam.projectionMatrix.copy(mvp); cam.projectionMatrixInverse.copy(mvp).invert();
        gl.resetState(); gl.render(scene, cam); gl.resetState();
      }
    };
    map.addLayer(couche, 'nom-eau');

    const pousser = dt => { let bouge = false; pousse.forEach((v, i) => { const but = vus.has(i) ? 1 : 0; if (v === but) return; bouge = true; pousse[i] = v = clamp(v + Math.sign(but - v) * dt * 1.6, 0, 1); uV.value[i] = socles.userData.vu.array[i] = ss(0, 1, v); }); if (bouge) socles.userData.vu.needsUpdate = true; return bouge; };
    /* Le décor vit à 30 images/s, seulement quand on le voit */
    let avant = 0;
    const boucle = n => {
      requestAnimationFrame(boucle); if (n - avant < 32) return; const dt = Math.min(.06, (n - avant) / 1000); avant = n;
      if (vie !== cible) { vie = cible > vie ? Math.min(cible, vie + dt * 1.8) : Math.max(cible, vie - dt * 1.8); return map.triggerRepaint(); }
      if (pousser(still ? 9 : dt)) map.triggerRepaint();
      if (still || document.hidden || !vie || map.getZoom() > 8.8) return; temps += dt; map.triggerRepaint();
    };
    requestAnimationFrame(boucle);

    return {
      montrer(v) { cible = v ? 1 : 0; if (still) vie = cible; map.triggerRepaint(); },
      /* Le lieu découvert sous ce point de l'écran */
      viser(q) {
        if (vie < .5 || uL.value < .02) return null; const u = K * 512 * 2 ** map.getZoom() * uL.value; let pris = null, ecart = Math.max(15, u * 1.1);
        for (const l of Monuments.LIEUX) { if (!vus.has(l.i)) continue; const p = map.project([l.lon, l.lat]), d = Math.abs(p.x - q.x), h = p.y - q.y; if (d < ecart && h > -Math.max(10, u * .6) && h < Math.max(26, u * 2.6)) { ecart = d; pris = l; } }
        return pris;
      },
      /* Un arbre pousse dès qu'une sortie passe dans les parages : ailleurs, la carte reste nue. Collé à la trace, il s'efface pour la laisser voir */
      sorties(liste, reveilles) {
        tous = reveilles; const ordre = [...liste].sort((a, b) => a.o - b.o);
        for (const m of foules) {
          const r = m.userData.n ? 9000 : 27000, coins = new Map(); for (const s of ordre) for (const q of s.c) { const k = Math.round(q[0] * 2e5 / r) + ':' + Math.round(q[1] * 3e5 / r); if (!coins.has(k)) coins.set(k, [q, s.o]); }
          const zones = [...coins.values()]; m.userData.des = m.userData.liste.map(a => {
            let d = 1e9, des = Infinity; for (const [q, o] of zones) if (Math.abs(q[1] - a.lat) < .5) { const e = Geo.metres(q, [a.lon, a.lat]); d = Math.min(d, e); if (e < r) des = Math.min(des, o); }
            return d < r * .3 || reveilles.has(a.place) ? Infinity : des;
          });
        }
        this.jusqua(null);
      },
      /* Le décor des k premières sorties, pour le film ; null : toutes */
      jusqua(k) {
        k ??= 1e9; vus = new Map([...tous].filter(([, s]) => s.o < k));
        for (const m of foules) { m.userData.des?.forEach((o, i) => { m.userData.vu.array[i] = o < k ? 1 : 0; }); m.userData.vu.needsUpdate = true; }
        map.triggerRepaint();
      }
    };
  }
  return { creer };
})();
