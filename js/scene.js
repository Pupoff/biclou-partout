/* L'atelier en 3D : décor, lumières, sol qui reflète, plateau tournant. L'image n'est redessinée que si quelque chose bouge. */
const Scene = (() => {
  const T = THREE, lin = h => new T.Color(h).convertSRGBToLinear(), still = matchMedia('(prefers-reduced-motion:reduce)').matches, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), PI = Math.PI;
  const toile = (l, h, f) => { const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d'), l, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };

  /* ---- Le studio que la peinture reflète ---- */
  function ambiance(renderer) {
    const s = new T.Scene(), boite = (l, h, p, x, y, z, c, i) => { const m = new T.Mesh(new T.BoxGeometry(l, h, p), new T.MeshBasicMaterial({ color: lin(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
    s.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: lin('#1a2233').multiplyScalar(.9), side: T.BackSide }))); boite(40, .1, 40, 0, -4, 0, '#2a2622', .7);
    boite(9, .1, 2.2, 0, 6, 2.5, '#fff4e4', 11); boite(7, .1, 1, 0, 5.500, -3.500, '#dfeaff', 7); boite(.1, 5, 1.6, -8, 2, 3, '#cfe2ff', 6); boite(.1, 4, 2.4, 8, 2, 1, '#ffd9ae', 4.500); boite(8, 1.2, .1, 0, 1, 9, '#ffffff', 1.4);
    const g = new T.PMREMGenerator(renderer), e = g.fromScene(s, .025).texture; g.dispose(); return e;
  }

  /* ---- Le décor ---- */
  function decor(scene) {
    const mat = (c, o) => new T.MeshStandardMaterial({ color: lin(c), roughness: .8, ...o }), pave = (l, h, p, x, y, z, m) => { const o = new T.Mesh(new T.BoxGeometry(l, h, p), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
    const lueur = (c, i) => new T.MeshBasicMaterial({ color: lin(c).multiplyScalar(i) });
    const brique = toile(1024, 512, (g, l, h) => { g.fillStyle = '#39404f'; g.fillRect(0, 0, l, h); for (let r = 0; r < 16; r++) for (let c = -1; c < 16; c++) { const v = 50 + Math.random() * 14; g.fillStyle = `rgb(${v},${v + 6},${v + 20})`; g.fillRect(c * 64 + (r % 2) * 32 + 1.500, r * 32 + 1.500, 61, 29); } }); brique.wrapS = brique.wrapT = T.RepeatWrapping; brique.repeat.set(4, 2);
    const mur = new T.Mesh(new T.PlaneGeometry(16, 5), mat('#ffffff', { map: brique, roughness: .92 })); mur.position.set(0, 2.5, -3.2); mur.receiveShadow = true; scene.add(mur);
    for (const c of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(12, 5), mur.material); m.position.set(8 * c, 2.5, 2.500); m.rotation.y = -PI / 2 * c; scene.add(m); }
    pave(16, .14, .05, 0, .07, -3.17, mat('#151a26'));
    /* Tubes au mur et lumière qu'ils y projettent */
    for (const [x, y, l, w] of [[-3.1, 2.75, 1.9, 0], [3.1, 2.75, 1.9, 0]]) { pave(l + .1, .07, .06, x, y, -3.14, mat('#20242e')); const t = new T.Mesh(new T.CylinderGeometry(.018, .018, l, 12), lueur('#e4f0ff', 7)); t.rotation.z = PI / 2; t.position.set(x, y - .02, -3.08); scene.add(t); const p = new T.PointLight(lin('#cfe2ff'), 1.1, 5, 2); p.position.set(x, y - .1, -2.700); scene.add(p); }
    /* Panneau d'outils : silhouettes peintes */
    const outils = toile(1024, 512, (g, l, h) => {
      g.fillStyle = '#6b5137'; g.fillRect(0, 0, l, h); g.fillStyle = 'rgba(20,12,6,.55)'; for (let x = 16; x < l; x += 32) for (let y = 16; y < h; y += 32) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
      g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.shadowOffsetY = 7; g.lineCap = 'round';
      const cle = (x, y, t, c) => { g.save(); g.translate(x, y); g.strokeStyle = c; g.lineWidth = 15 * t; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 170 * t); g.stroke(); g.lineWidth = 13 * t; g.beginPath(); g.arc(0, -22 * t, 21 * t, .35 * PI + PI / 6, 2.65 * PI - PI / 6 - .05 * PI, false); g.stroke(); g.beginPath(); g.arc(0, 190 * t, 19 * t, 0, 7); g.stroke(); g.restore(); };
      [1, .9, .8, .7, .62].forEach((t, i) => cle(80 + i * 62, 90, t, '#c9ced6'));
      const tournevis = (x, c) => { g.fillStyle = '#c9ced6'; g.fillRect(x - 5, 170, 10, 130); g.fillStyle = c; g.beginPath(); g.roundRect ? g.roundRect(x - 15, 60, 30, 115, 11) : g.rect(x - 15, 60, 30, 115); g.fill(); }; ['#c63f12', '#ffc928', '#0f6480'].forEach((c, i) => tournevis(430 + i * 52, c));
      g.strokeStyle = '#aab0ba'; g.lineWidth = 9; for (let i = 0; i < 5; i++) { const x = 610 + i * 34, t = 1 - i * .12; g.beginPath(); g.moveTo(x, 70); g.lineTo(x, 70 + 190 * t); g.lineTo(x + 34 * t, 70 + 190 * t); g.stroke(); }
      g.strokeStyle = '#23262d'; g.lineWidth = 26; g.beginPath(); g.arc(890, 150, 74, 0, 7); g.stroke(); g.strokeStyle = '#a9743f'; g.lineWidth = 8; g.beginPath(); g.arc(890, 150, 58, 0, 7); g.stroke();
      g.strokeStyle = '#8d9198'; g.lineWidth = 9; g.setLineDash([7, 9]); g.beginPath(); g.moveTo(430, 370); g.bezierCurveTo(500, 500, 620, 500, 690, 370); g.stroke(); g.setLineDash([]);
      g.strokeStyle = '#c63f12'; g.lineWidth = 16; for (const x of [90, 150]) { g.beginPath(); g.moveTo(x, 470); g.quadraticCurveTo(x + (x < 120 ? 8 : -8), 400, 120, 360); g.stroke(); } g.strokeStyle = '#c9ced6'; g.beginPath(); g.moveTo(108, 330); g.lineTo(120, 360); g.lineTo(134, 330); g.stroke();
    });
    const pan = pave(2.300, 1.150, .04, 3.05, 1.850, -3.15, mat('#4a3826')); const face = new T.Mesh(new T.PlaneGeometry(2.240, 1.100), mat('#ffffff', { map: outils, roughness: .75 })); face.position.set(3.05, 1.850, -3.125); scene.add(face);
    /* Établi, servante rouge, pompe, pneus au mur */
    const bois = mat('#7b5a38', { roughness: .7 }), fonce = mat('#1c212c', { roughness: .6, metalness: .3 }), rouge = mat('#a92f0c', { roughness: .38, metalness: .25 }), alu = mat('#b9bec6', { roughness: .3, metalness: .9 });
    pave(2.600, .07, .7, 3.05, .92, -2.780, bois); for (const x of [1.850, 4.250]) pave(.08, .9, .6, x, .45, -2.780, fonce); pave(2.400, .05, .6, 3.05, .3, -2.780, bois); for (const [x, l, h, c] of [[2.300, .42, .26, '#2b4a5a'], [2.850, .36, .2, '#ffc928'], [3.700, .5, .3, '#39404f']]) pave(l, h, .36, x, .325 + h / 2, -2.780, mat(c));
    pave(.16, .15, .2, 2.150, 1.03, -2.700, fonce); pave(.3, .12, .12, 3.900, 1.015, -2.750, mat('#c63f12'));
    const sx = -3.300; pave(.82, .82, .5, sx, .53, -2.740, rouge); for (let i = 0; i < 5; i++) { pave(.76, .005, .02, sx, .2 + i * .155, -2.482, fonce); pave(.5, .018, .03, sx, .29 + i * .155, -2.475, alu); } pave(.86, .04, .54, sx, .96, -2.740, fonce); for (const x of [-.33, .33]) { const r = new T.Mesh(new T.CylinderGeometry(.06, .06, .05, 20), fonce); r.rotation.x = PI / 2; r.position.set(sx + x, .06, -2.560); scene.add(r); }
    for (const [x, y] of [[-4.550, 1.700], [-3.950, 1.850]]) { const p = new T.Mesh(new T.TorusGeometry(.34, .023, 14, 64), mat('#17171a', { roughness: .95 })); p.position.set(x, y, -3.080); p.castShadow = true; scene.add(p); const f = new T.Mesh(new T.TorusGeometry(.322, .017, 10, 64), mat('#a9743f')); f.position.set(x, y, -3.070); scene.add(f); }
    const tige = (r, h, x, y, z, m) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, h, 18), m); o.position.set(x, y, z); o.castShadow = true; scene.add(o); return o; }; tige(.03, .55, -2.400, .3, -2.650, mat('#ffc928', { roughness: .4 })); tige(.01, .2, -2.400, .66, -2.650, alu); pave(.3, .03, .035, -2.400, .77, -2.650, fonce); pave(.24, .02, .1, -2.400, .02, -2.650, fonce);
    /* Enseigne au néon */
    const enseigne = toile(1024, 256, (g, l, h) => { g.font = '700 190px Caveat, cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; for (const [w, c, f] of [[0, '#ff7a45', 46], [0, '#ff9a66', 22], [0, '#fff1e4', 5]]) { g.shadowColor = '#ff5a1e'; g.shadowBlur = f; g.fillStyle = c; g.fillText('Atelier', l / 2, h / 2); } });
    const neon = new T.Mesh(new T.PlaneGeometry(1.280, .32), new T.MeshBasicMaterial({ map: enseigne, transparent: true, depthWrite: false, color: new T.Color(1.500, 1.500, 1.500) })); neon.position.set(-1.180, 1.050, -3.100); scene.add(neon); const ln = new T.PointLight(lin('#ff7a3d'), .8, 2.600, 2); ln.position.set(-1.180, 1.050, -2.800); scene.add(ln);
  }

  /* ---- Le sol : béton ciré ---- */
  function sol(scene, reflet) {
    const beton = toile(1024, 1024, (g, l) => { g.fillStyle = '#343a46'; g.fillRect(0, 0, l, l); for (let i = 0; i < 900; i++) { const r = 20 + Math.random() * 120, x = Math.random() * l, y = Math.random() * l, d = g.createRadialGradient(x, y, 0, x, y, r), v = Math.random() < .5 ? '255,255,255' : '10,14,24'; d.addColorStop(0, `rgba(${v},.035)`); d.addColorStop(1, `rgba(${v},0)`); g.fillStyle = d; g.fillRect(x - r, y - r, 2 * r, 2 * r); } for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},.07)`; g.fillRect(Math.random() * l, Math.random() * l, 1.500, 1.500); } }); beton.wrapS = beton.wrapT = T.RepeatWrapping; beton.repeat.set(5, 5);
    const m = new T.MeshStandardMaterial({ map: beton, roughness: .55, metalness: 0, envMapIntensity: .35 }), u = { tR: { value: reflet.texture }, mR: { value: new T.Matrix4() } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u); s.vertexShader = 'uniform mat4 mR;varying vec4 vR;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvR=mR*modelMatrix*vec4(transformed,1.);');
      s.fragmentShader = 'uniform sampler2D tR;varying vec4 vR;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', `vec2 q=vR.xy/vR.w;vec3 rf=vec3(0.);float gr=texture2D(map,vUv*1.7).r;
        for(int i=0;i<12;i++){float a=float(i)*2.399+gr*9.,d=sqrt(float(i)+.5)*.0017;rf+=min(texture2D(tR,q+vec2(cos(a),sin(a)*1.6)*d,.7).rgb,vec3(6.));}rf/=12.;
        float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);gl_FragColor.rgb+=rf*mix(.34,.9,fr)*(.7+gr);
        #include <tonemapping_fragment>`);
    };
    const p = new T.Mesh(new T.PlaneGeometry(16, 12), m); p.rotation.x = -PI / 2; p.position.z = 2.800; p.receiveShadow = true; scene.add(p);
    return { mesh: p, u };
  }

  function creer(boite, nom, sans) {
    const canvas = boite.querySelector('canvas'), renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(27, 1, .1, 30); scene.background = lin('#0b101c'); scene.environment = ambiance(renderer); scene.fog = new T.Fog(lin('#0b101c'), 7, 17);
    const RT = { type: T.HalfFloatType, format: T.RGBAFormat }, image = new T.WebGLMultisampleRenderTarget(4, 4, RT), reflet = new T.WebGLRenderTarget(4, 4, { ...RT, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); image.samples = 4;
    decor(scene); const plancher = sol(scene, reflet);
    /* Plateau tournant : le vélo, un liseré lumineux et des graduations */
    const plateau = new T.Group(); let velo, teintes; scene.add(plateau);
    const marques = toile(1024, 1024, (g, l) => { g.translate(l / 2, l / 2); g.strokeStyle = 'rgba(228,241,248,.5)'; for (let i = 0; i < 72; i++) { g.save(); g.rotate(i * PI / 36); g.lineWidth = i % 6 ? 2 : 5; g.beginPath(); g.moveTo(i % 6 ? 470 : 452, 0); g.lineTo(486, 0); g.stroke(); g.restore(); } g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 440, 0, 7); g.stroke(); });
    const plat = (geo, m, y, ou) => { const o = new T.Mesh(geo, m); o.rotation.x = -PI / 2; o.position.y = y; ou.add(o); return o; };
    plat(new T.PlaneGeometry(2.560, 2.560), new T.MeshBasicMaterial({ map: marques, transparent: true, opacity: .4, depthWrite: false }), .002, plateau); plat(new T.RingGeometry(1.245, 1.262, 160), new T.MeshBasicMaterial({ color: lin('#bfe6f5').multiplyScalar(3.200) }), .003, scene);
    const halo = toile(512, 512, (g, l) => { const d = g.createRadialGradient(l / 2, l / 2, l * .32, l / 2, l / 2, l / 2); d.addColorStop(0, 'rgba(120,200,230,0)'); d.addColorStop(.45, 'rgba(120,200,230,.5)'); d.addColorStop(1, 'rgba(120,200,230,0)'); g.fillStyle = d; g.fillRect(0, 0, l, l); }); plat(new T.PlaneGeometry(3.100, 3.100), new T.MeshBasicMaterial({ map: halo, transparent: true, opacity: .28, depthWrite: false, blending: T.AdditiveBlending }), .001, scene);
    /* Lumières */
    const spot = (x, y, z, c, i, ombre) => { const l = new T.SpotLight(lin(c), i, 14, .42, .7, 1.500); l.position.set(x, y, z); l.target.position.set(0, .4, 0); if (ombre) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 5; l.shadow.bias = -.0004; l.shadow.normalBias = .004; l.shadow.camera.near = 1; l.shadow.camera.far = 9; } scene.add(l, l.target); return l; };
    spot(-1.200, 4.300, 2.600, '#fff1dd', 2.600, true); spot(3.200, 3.200, 1.600, '#ffd2a0', .8); spot(-3.400, 2.600, -1.200, '#a8d4ff', 1.700); scene.add(new T.HemisphereLight(lin('#8ea6cc'), lin('#2c2620'), .5));

    /* ---- Image finale : tons, couleurs, vignettage ---- */
    const fin = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: image.texture }, e: { value: still ? 1 : 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;uniform sampler2D t;uniform float e;
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c=texture2D(t,v).rgb*e*.92;vec2 d=v-.5;c*=1.-dot(d,d)*.75;c=aces(c);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(c,1.);}` });
    const ecran = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), fin), ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; ecran.add(quad);
    const miroir = new T.PerspectiveCamera(), coupe = [new T.Plane(new T.Vector3(0, 1, 0), .002)], BIAIS = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    function dessiner() {
      const c = cam.position, d = cam.getWorldDirection(new T.Vector3()); miroir.position.set(c.x, -c.y, c.z); miroir.up.set(0, -1, 0); miroir.lookAt(c.x + d.x, -c.y - d.y, c.z + d.z); miroir.updateMatrixWorld(); miroir.projectionMatrix.copy(cam.projectionMatrix); miroir.projectionMatrix.elements[8] *= -1; miroir.projectionMatrixInverse.copy(miroir.projectionMatrix).invert(); // vue du dessous, la gauche et la droite s'échangent
      plancher.u.mR.value.copy(BIAIS).multiply(miroir.projectionMatrix).multiply(miroir.matrixWorldInverse); plancher.mesh.visible = false; renderer.clippingPlanes = coupe; renderer.setRenderTarget(reflet); renderer.render(scene, miroir);
      plancher.mesh.visible = true; renderer.clippingPlanes = []; renderer.setRenderTarget(image); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(ecran, ortho);
    }

    /* ---- Caméra : le vélo tourne, le décor reste ---- */
    const REPOS = { rot: 0, dist: 4.250, haut: .1, x: 60, y: 210, z: 0 }, vue = { ...REPOS, eclat: 0, dist: still ? 5 : 6.500, rot: still ? 0 : -1.100 }, but = { ...REPOS, eclat: 0 };
    let sale = true, L = 1, H = 1, marge = { gauche: 0, bas: 0, haut: 0 }, butMarge = marge, allure = 0, vitesse = 0, calme = false, usure = null, survol = null, choisie = null; const abonnes = [];
    const versMonde = (p, out = new T.Vector3()) => out.set(p[0] / 1000, (p[1] - velo.sol) / 1000, p[2] / 1000).applyAxisAngle(new T.Vector3(0, 1, 0), vue.rot);
    function placer() {
      const c = versMonde([vue.x, vue.y, vue.z]), k = Math.max(1, 1.950 / (2 * Math.tan(cam.fov * PI / 360)) * H / (L - marge.gauche) / REPOS.dist); // le vélo entier (1,95 m) tient toujours dans la partie libre de l'écran
      const d = vue.dist * (vue.dist > 2.500 ? k : Math.min(k, 1.350)); scene.fog.near = d + 1.500; scene.fog.far = d + 12; cam.position.set(c.x, c.y + Math.sin(vue.haut) * d, c.z + Math.cos(vue.haut) * d); cam.position.y = Math.max(.06, cam.position.y); cam.lookAt(c); cam.updateMatrixWorld(); plateau.rotation.y = vue.rot; plateau.updateMatrixWorld();
    }
    function tailler() {
      L = boite.clientWidth; H = boite.clientHeight; const r = Math.min(2, devicePixelRatio || 1); renderer.setPixelRatio(r); renderer.setSize(L, H, false); image.setSize(L * r, H * r); reflet.setSize(Math.round(L * r / 2), Math.round(H * r / 2));
      centrer();
    }
    /* Le vélo au milieu de ce que le panneau laisse libre */
    function centrer() { cam.aspect = L / H; cam.setViewOffset(L, H, -marge.gauche / 2, (marge.bas - marge.haut) / 2, L, H); cam.updateProjectionMatrix(); sale = true; }
    /* Couleur d'usure ou mise en avant d'une pièce, en douceur */
    const teinter = pieces => Object.fromEntries(Object.entries(pieces).map(([k, g]) => { const s = new Set(); g.traverse(o => o.material && !Array.isArray(o.material) && o.material.emissive && s.add(o.material)); return [k, { liste: [...s].map(m => [m, m.color.clone(), m.metalness]), t: 0, c: new T.Color(), e: 0, u: 0 }]; }));
    /* Met un vélo sur le plateau ; chacun n'est construit qu'une fois, quand on le demande */
    const parc = {}; function monter(nom, sans = []) { if (velo) plateau.remove(velo.racine); if (!parc[nom]) { const v = Velo3D.creer(nom); parc[nom] = { v, t: teinter(v.pieces) }; } velo = parc[nom].v; teintes = parc[nom].t; plateau.add(velo.racine); for (const k in velo.pieces) velo.pieces[k].visible = !sans.includes(k); velo.eclater(vue.eclat); survol = null; renderer.shadowMap.needsUpdate = sale = true; }
    monter(nom, sans);
    function teindre(dt) {
      let bouge = false; const f = 1 - Math.exp(-dt * 9);
      for (const [k, t] of Object.entries(teintes)) {
        const u = usure ? 1 : 0, e = k === survol ? .06 : k === choisie && !usure ? .012 : 0; if (Math.abs(t.u - u) < .004 && Math.abs(t.e - e) < .002 && t.u === t.vu && t.e === t.ve) continue; bouge = true;
        t.u = Math.abs(t.u - u) < .004 ? u : t.u + (u - t.u) * f; t.e = Math.abs(t.e - e) < .002 ? e : t.e + (e - t.e) * f; t.vu = t.u; t.ve = t.e; if (usure) t.c.copy(lin(usure[k] || '#8b98b0'));
        for (const [m, c, me] of t.liste) { m.color.copy(c).lerp(t.c, t.u * .94); m.metalness = me * (1 - t.u * .8); m.emissive.copy(t.c).multiplyScalar(t.u * .13); m.emissive.r += t.e * .35; m.emissive.g += t.e * .75; m.emissive.b += t.e; }
      }
      return bouge;
    }
    let avant = 0;
    function image_(n) {
      requestAnimationFrame(image_); const dt = Math.min(.05, (n - avant) / 1000 || 0); avant = n; if (document.hidden) return; let bouge = false; const f = still ? 1 : 1 - Math.exp(-dt * 5.500);
      if (Math.abs(vitesse) > .0004) { but.rot += vitesse * dt * 60; vitesse *= Math.exp(-dt * 3.500); }
      for (const k in but) { const e = but[k] - vue[k]; if (e) { const fini = Math.abs(e) < (k === 'x' || k === 'y' || k === 'z' ? 2 : .003); vue[k] = fini ? but[k] : vue[k] + e * f; if (k === 'eclat') velo.eclater(vue.eclat); if (k === 'eclat' || k === 'rot') renderer.shadowMap.needsUpdate = true; bouge = true; } }
      for (const k in butMarge) { const e = butMarge[k] - marge[k]; if (e) { marge[k] = Math.abs(e) < 1 ? butMarge[k] : marge[k] + e * f; centrer(); bouge = true; } }
      if (allure !== allureBut) { allure += (allureBut - allure) * (1 - Math.exp(-dt * 2)); if (Math.abs(allure - allureBut) < 2) allure = allureBut; } if (allure) { velo.pedaler(allure * dt); renderer.shadowMap.needsUpdate = true; sale = true; }
      if (fin.uniforms.e.value < 1) { fin.uniforms.e.value = Math.min(1, fin.uniforms.e.value + dt / 1.300); sale = true; } if (teindre(dt)) sale = true;
      if (bouge) sale = true; if (sale) { sale = false; placer(); dessiner(); }
      if (bouge === calme) { calme = !bouge; abonnes.forEach(a => a(calme)); }
    }
    let allureBut = 0; renderer.shadowMap.needsUpdate = true;

    /* ---- Toucher ---- */
    const rayon = new T.Raycaster(), viser = (x, y) => { rayon.setFromCamera(new T.Vector2(x / L * 2 - 1, 1 - y / H * 2), cam); const h = rayon.intersectObject(velo.racine, true)[0]; let o = h?.object; while (o && !o.userData.piece) o = o.parent; return o && velo.pieces[o.userData.piece]?.visible ? o.userData.piece : null; };
    let auSurvol = () => { }, repere = () => null; // la pièce dont le point de repère est sous le doigt passe avant ce que touche le rayon
    const doigts = new Map(); let parti = null, ecart = 0, toucher = () => { };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.offsetX, e.offsetY]); parti = doigts.size === 1 ? [e.offsetX, e.offsetY] : null; vitesse = 0; if (doigts.size === 2) { const [a, b] = [...doigts.values()]; ecart = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    canvas.addEventListener('pointermove', e => {
      const p = doigts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { const k = repere(e.offsetX, e.offsetY, 13) || viser(e.offsetX, e.offsetY); if (k !== survol) { survol = k; canvas.style.cursor = k ? 'pointer' : 'grab'; auSurvol(k); } } return; }
      const dx = e.offsetX - p[0], dy = e.offsetY - p[1]; doigts.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (doigts.size === 2) { const [a, b] = [...doigts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); but.dist = clamp(but.dist * ecart / (d || 1), .6, 7.500); ecart = d; return; }
      if (parti && Math.hypot(e.offsetX - parti[0], e.offsetY - parti[1]) > 5) parti = null; if (parti) return; canvas.style.cursor = 'grabbing';
      but.rot += dx * .0075; vue.rot += dx * .0055; vitesse = dx * .0075 * .35; but.haut = clamp(but.haut + dy * .004, .02, .9);
    });
    const lacher = e => { if (!doigts.delete(e.pointerId)) return; canvas.style.cursor = 'grab'; if (parti && e.type === 'pointerup') { const k = repere(...parti, e.pointerType === 'touch' ? 22 : 13) || viser(...parti); if (k) toucher(k); } parti = null; }; canvas.addEventListener('pointerup', lacher); canvas.addEventListener('pointercancel', lacher); canvas.addEventListener('pointerleave', () => { survol = null; auSurvol(null); });
    canvas.addEventListener('wheel', e => { e.preventDefault(); but.dist = clamp(but.dist * Math.exp(e.deltaY * (e.deltaMode ? .03 : .0011)), .6, 7.500); }, { passive: false });

    addEventListener('resize', tailler); tailler(); requestAnimationFrame(image_);
    const proche = r => r + Math.round((vue.rot - r) / (2 * PI)) * 2 * PI; // tourner par le plus court chemin
    return {
      still, get calme() { return calme; }, quandCalme: f => abonnes.push(f), touche: f => { toucher = f; }, reperes: f => { repere = f; }, quandSurvol: f => { auSurvol = f; }, taille: () => [L, H],
      marges(m, doux) { butMarge = m; if (!doux || still) { marge = { ...m }; tailler(); } },
      /* Vue d'ensemble, ou gros plan sur une pièce */
      cadrer(k) {
        choisie = k; vitesse = 0; if (!k) { Object.assign(but, REPOS, { rot: proche(0), dist: but.eclat ? 7.200 : REPOS.dist, y: but.eclat ? 300 : REPOS.y, z: 0 }); return; }
        const [p, rot, dist, haut] = velo.vues[k], d = velo.decal(k); Object.assign(but, { x: p[0] + d.x * but.eclat, y: p[1] + d.y * but.eclat, z: p[2] + d.z * but.eclat, rot: proche(rot), dist: dist * 1.500, haut });
      },
      /* Change de vélo dans un tour de plateau ; sens = 1 pour le suivant */
      changer(nom, sens, sans) { monter(nom, sans); this.cadrer(null); if (!still) { vue.rot = but.rot + sens * 1.7; fin.uniforms.e.value = .1; } },
      eclater(v) { but.eclat = v ? 1 : 0; this.cadrer(choisie); }, usure(couleurs) { usure = couleurs; for (const t of Object.values(teintes)) t.vu = -1; }, pedaler(v) { allureBut = v ? 700 : 0; }, survoler(k) { survol = k; },
      /* Position à l'écran du point d'une pièce */
      ecran(k) { const p = velo.vues[k][0], d = velo.decal(k), v = versMonde([p[0] + d.x * vue.eclat, p[1] + d.y * vue.eclat, p[2] + d.z * vue.eclat]).project(cam); return [(v.x + 1) / 2 * L, (1 - v.y) / 2 * H]; },
      renderer
    };
  }
  return { creer };
})();
