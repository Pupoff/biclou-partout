/* L'interface : le carnet, les marqueurs, la relecture d'une sortie et, en local, l'atelier. */
(() => {
  const $ = s => document.querySelector(s), pages = $('#pages'), large = matchMedia('(min-width:761px)');
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const nb = (v, d = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: d }), pl = (n, mot, s = 's') => `${nb(n)} ${mot}${n > 1 ? s : ''}`;
  const jour = (d, o = { day: 'numeric', month: 'long' }) => new Date(d.length < 11 ? d + 'T12:00' : d).toLocaleDateString('fr-FR', o);
  const heures = s => s ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}` : '–';
  const ico = i => `<svg class="ico" aria-hidden="true"><use href="#i-${i}"/></svg>`, img = i => `<svg aria-hidden="true"><use href="#${i}"/></svg>`;
  const mini = f => f.replace(/\.jpg$/, '-mini.jpg');

  /* qui : 'moi', 'tous' ou l'identifiant d'un ami. perso : pas d'atelier.py derrière, chacun garde ses sorties dans son navigateur. */
  let qui = 'moi', miennes = window.SORTIES || [], mienVelo = window.VELO, amis = [], perso = false; const publie = miennes.length > 0;
  const TEINTES = ['#f0541e', '#1f5fd0', '#950465', '#30a692', '#864d13', '#6b30a6'], teinte = r => TEINTES[r] || '#5a6a86', ecrit = () => (atelier || perso) && qui === 'moi' && !demo;
  let sorties = [], jeu, demo = false, atelier = false, onglet = 'accueil', choisie = null, jouets = null, film = null;
  /* L'affichage choisi sur l'accueil est retenu d'une visite à l'autre */
  let affichage = 'classique'; try { affichage = localStorage.getItem('affichage') || affichage; } catch {} if (!Vues.TOUS[affichage]) affichage = 'classique';

  /* ---- Message ---- */
  let mt = 0; const dire = (html, duree = 3600, classe = '') => { const m = $('#message'); m.className = 'on ' + classe; m.innerHTML = html; clearTimeout(mt); mt = setTimeout(() => m.classList.remove('on'), duree); };

  /* ---- Carte et vues ---- */
  const marge = () => { const { gauche, bas } = Panneau.place(); return { left: gauche, top: large.matches ? 0 : 40, right: 0, bottom: bas }; };
  const VUES = {
    france: () => large.matches ? { center: [2.6, 46.1], zoom: 5.35, pitch: 44, bearing: 0 } : { center: [2.6, 46.2], zoom: 4.45, pitch: 36, bearing: 0 },
    region: () => ({ center: [5.35, 45.25], zoom: large.matches ? 7.5 : 6.6, pitch: 54, bearing: -14 })
  };
  const carte = Carte.creer('carte', VUES.france()), { map, still } = carte; map.setPadding(marge()); window.carte = map;
  const loin = c => c && Math.abs((c.lng ?? c[0]) - map.getCenter().lng) > 40; // d'un continent à l'autre, on saute : le vol chargerait tout un océan
  const voler = o => map.flyTo({ padding: marge(), duration: still ? 0 : 2600, curve: 1.3, ...o, ...(loin(o.center) && { duration: 0 }) });
  const cadrer = (b, o = {}, bas = 50) => { const m = marge(), c = map.cameraForBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { left: 60, right: 60, top: 80, bottom: bas }, maxZoom: 14.5 }); if (c) voler({ center: c.center, zoom: c.zoom - .25, pitch: 52, bearing: 0, padding: m, ...o }); };
  Panneau.quand(() => map.easeTo({ padding: marge(), duration: still ? 0 : 300 }));
  const fantomes = Vues.fantomes(map, still);
  /* Chaque onglet a sa carte : l'accueil colore les traces, Sorties pose les bulles, Cols les cols, Conquête les cases et les coffres.
     Une sortie ouverte ne garde que ses photos et ses propres cols. */
  function scene() {
    legende(); if (!carte.pret) return; const accueil = onglet === 'accueil' && !choisie, a = Vues.TOUS[accueil && !(film && Vues.TOUS[affichage].fantomes) ? affichage : 'classique'];
    carte.affichage(a); carte.cols(choisie ? choisie.cols.map(c => c.i) : onglet === 'cols' ? 'tous' : null); carte.conquete(!choisie && onglet === 'conquete');
    jouets?.montrer(carte.enExploration && !a.nuit); /* la nuit, les arbres cacheraient les traces */ fantomes.montrer(a.fantomes ? sorties : null); marqueurs();
  }
  /* La vignette montre l'autre vue : on la touche pour y passer */
  const vue = $('#vue'), afficherVue = () => { const [k, nom] = carte.enExploration ? ['carte', 'Plan'] : ['exploration', 'Exploration']; vue.dataset.mode = k; vue.title = `Passer à la vue ${nom}`; vue.querySelector('use').setAttribute('href', '#v-' + k); vue.querySelector('span').textContent = nom; };
  vue.onclick = () => { carte.mode(vue.dataset.mode); scene(); afficherVue(); }; afficherVue();
  const dites = {}; map.on('error', e => { const m = String(e.error?.message || e.error || ''); console.warn(m); const q = m.includes('relief') ? 'Le relief détaillé' : m.includes('openfreemap') ? 'Le fond de carte' : ''; if (q && !dites[q]) { dites[q] = 1; dire(q + ' ne se charge pas, vérifie la connexion'); } });

  /* ---- Couleur des traces : un seul bouton posé sur la carte, qui sert aussi de légende ---- */
  const couleurs = $('#couleurs'), choixCouleur = $('#choix'), boutonLegende = $('#legende'), ruban = c => `<i style="background:linear-gradient(90deg,${c.join()})"></i>`;
  choixCouleur.innerHTML = Object.entries(Vues.TOUS).map(([k, v]) => `<button data-affiche="${k}">${ruban(v.apercu)}${v.nom}</button>`).join('');
  const derouler = v => { choixCouleur.hidden = !v; boutonLegende.setAttribute('aria-expanded', v); };
  function legende() {
    couleurs.hidden = !sorties.length || onglet !== 'accueil' || !!choisie || !!film; if (couleurs.hidden) return derouler(false);
    const a = Vues.TOUS[affichage], b = a.bornes?.(Vues.morceaux(sorties).b) || ['', '']; boutonLegende.innerHTML = `<b>${a.nom}</b><span>${qui === 'tous' && affichage === 'classique' ? personnes().slice(0, large.matches ? 5 : 2).map(p => point(p) + esc(p.nom)).join('') : b[0] + ruban(a.apercu) + b[1]}</span>${ico('suite')}`;
    choixCouleur.querySelectorAll('button').forEach(e => e.setAttribute('aria-pressed', e.dataset.affiche === affichage));
  }
  boutonLegende.onclick = () => derouler(choixCouleur.hidden);
  choixCouleur.onclick = e => { const k = e.target.closest('button')?.dataset.affiche; if (!k) return; affichage = k; try { localStorage.setItem('affichage', k); } catch {} scene(); }; // reste ouvert, pour comparer
  addEventListener('pointerdown', e => { if (!couleurs.contains(e.target)) derouler(false); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !choixCouleur.hidden) { derouler(false); boutonLegende.focus(); } });

  /* ---- Vignettes ---- */
  const trace = s => {
    const k = Math.max(s.mbox[2] - s.mbox[0], s.mbox[3] - s.mbox[1]) || 1, ox = (k - s.mbox[2] + s.mbox[0]) / 2, oy = (k - s.mbox[3] + s.mbox[1]) / 2, pas = Math.max(1, Math.floor(s.c.length / 90)); let d = '';
    for (let i = 0; i < s.c.length; i += pas) d += (i ? 'L' : 'M') + (10 + (s.m[i * 2] - s.mbox[0] + ox) / k * 40).toFixed(1) + ' ' + (10 + (s.m[i * 2 + 1] - s.mbox[1] + oy) / k * 40).toFixed(1);
    return `<svg class="vignette"${s.teinte ? ` style="--trace:${s.teinte}"` : ''} viewBox="0 0 60 60" aria-hidden="true"><path d="${d}"/></svg>`;
  };
  const vignette = s => s.photos[0] ? `<img class="vignette" src="${esc(mini(s.photos[0].f))}" alt="" loading="lazy">` : trace(s);

  /* ---- Marqueurs : regroupés dès qu'ils se touchent ---- */
  const jeux = { sorties: new Map(), photos: new Map(), coffres: new Map() };
  function poser(nom, items, ecart, creer) {
    const la = jeux[nom], garde = new Set(), groupes = [];
    for (const it of items) { const p = map.project(it.ou), g = groupes.find(g => Math.hypot(g.p.x - p.x, g.p.y - p.y) < ecart); g ? g.l.push(it) : groupes.push({ p, l: [it] }); }
    for (const g of groupes) {
      const k = g.l.map(i => i.id).join('|'); garde.add(k); if (la.has(k)) continue;
      const m = new maplibregl.Marker({ element: creer(g.l), anchor: nom === 'sorties' ? 'center' : 'bottom', opacityWhenCovered: '.35' }).setLngLat(g.l[0].ou).addTo(map); la.set(k, m);
    }
    for (const [k, m] of la) if (!garde.has(k)) { m.remove(); la.delete(k); }
  }
  const noeud = (html, clic) => { const d = document.createElement('div'); d.innerHTML = html; d.querySelector('button').onclick = e => { e.stopPropagation(); clic(); }; return d; };
  function marqueurs() {
    if (!jeu) return;
    poser('sorties', !choisie && onglet === 'sorties' ? sorties.map(s => ({ id: s.id, ou: s.loin, s })) : [], 62, l => {
      const s = l[0].s, seul = l.length < 2;
      return noeud(`<button class="bulle" aria-label="${seul ? esc(s.nom) : l.length + ' sorties'}">${vignette(s)}${seul ? `<span>${esc(s.nom)}</span>` : `<b>${l.length}</b>`}</button>`, () => {
        if (seul || map.getZoom() > 12) return ouvrir(s);
        cadrer(l.reduce((b, i) => [Math.min(b[0], i.s.boite[0]), Math.min(b[1], i.s.boite[1]), Math.max(b[2], i.s.boite[2]), Math.max(b[3], i.s.boite[3])], [180, 90, -180, -90]));
      });
    });
    poser('photos', choisie ? choisie.photos.map((p, i) => ({ id: p.f, ou: [p.lon, p.lat], i })) : [], 46, l => noeud(`<div class="incline"><button class="polaroid" aria-label="Voir la photo"><img src="${esc(mini(choisie.photos[l[0].i].f))}" alt=""></button></div>`, () => voirPhoto(l[0].i)));
    poser('coffres', !choisie && onglet === 'conquete' ? jeu.coffres.filter(c => !c.ouvert).map((c, i) => ({ id: c.type + c.lon, ou: [c.lon, c.lat], c })) : [], 48, l => noeud(`<button class="tresor bulle" aria-label="${l.length > 1 ? l.length + ' coffres' : 'Coffre : ' + esc(l[0].c.nom || l[0].c.type)}">${img('coffre')}${l.length > 1 ? `<b>${l.length}</b>` : ''}</button>`, () => l.length > 1 ? cadrer(l.reduce((b, { c }) => [Math.min(b[0], c.lon), Math.min(b[1], c.lat), Math.max(b[2], c.lon), Math.max(b[3], c.lat)], [180, 90, -180, -90])) : allerCoffre(l[0].c)));
  }
  let mq = 0; const bientot = () => { if (!mq) mq = setTimeout(() => { mq = 0; marqueurs(); }, 90); }; map.on('move', bientot); map.on('moveend', bientot);
  const allerCoffre = c => { fermer(); voler({ center: [c.lon, c.lat], zoom: c.col === undefined ? 12.6 : 12, pitch: 55 }); dire(img('coffre') + `<span><b>${esc(c.nom || c.type)}</b>${c.nom ? `Franchis ce col avant dimanche soir` : 'Passe dans cette zone avant dimanche soir'}</span>`, 5000); };

  /* ---- Carnet ---- */
  const dessiner = () => { choisie ? pageSortie() : pageAccueil(); };
  const personnes = () => [...(miennes.length ? [{ id: 'moi', nom: 'Moi', rang: 0, sorties: miennes, velo: mienVelo }] : []), ...amis], point = p => `<i class="point" style="background:${teinte(p.rang)}"></i>`;
  /* À qui est la carte affichée, et de quoi ajouter quelqu'un ; rien tant qu'il n'y a que la démonstration */
  const cartes = () => { if (!amis.length && (!miennes.length || !(atelier || perso))) return ''; const l = personnes(); return `<div class="qui" role="group" aria-label="Cartes">${(miennes.length ? l : [{ id: 'moi', nom: 'Moi', rang: 0 }, ...l]).map(p => `<button data-qui="${esc(p.id)}" aria-pressed="${p.id === qui}">${point(p)}${esc(p.nom)}</button>`).join('')}${l.length > 1 ? `<button data-qui="tous" aria-pressed="${qui === 'tous'}">Ensemble</button>` : ''}${atelier || perso ? fichiers(amis.length ? '' : 'Carte d’un ami', amis.length ? 'seul' : '', ico('plus'), 'ami', 'Ajouter la carte d’un ami') : ''}</div>`; };
  /* Sous les sorties enregistrées, le total réel : elles, plus les trajets sans trace que l'atelier connaît */
  const enTout = () => { const plus = personnes().filter(p => qui === 'tous' || p.id === qui).reduce((t, p) => t + Entretien.sansTrace(p.velo, p.sorties), 0); return plus < 1 ? '' : `<b title="Avec les trajets sans trace">${nb(jeu.km + plus)} km en tout</b>`; };
  function pageAccueil() {
    pages.innerHTML = `<div class="tete"><h1>${qui === 'moi' ? 'Mes sorties' : qui === 'tous' ? 'Ensemble' : esc(amis.find(a => a.id === qui)?.nom)}</h1><p>${demo ? 'Sorties de démonstration' : `${pl(sorties.length, 'sortie')}, ${nb(jeu.km)} km<span>, ${nb(jeu.dplus)} m D+</span>${enTout()}`}</p></div>${cartes()}
      <div class="onglets" role="tablist">${[['accueil', 'Accueil'], ['sorties', 'Sorties'], ['cols', 'Cols'], ['conquete', 'Conquête']].map(([k, n]) => `<button role="tab" data-onglet="${k}" aria-selected="${k === onglet}">${n}</button>`).join('')}</div>
      <div class="corps">${{ accueil, sorties: listeSorties, cols: listeCols, conquete: conquete }[onglet]()}</div>`;
  }
  const fichiers = (mot, classe = '', plus = '', aqui = '', dit = mot) => `<label class="bouton fichier ${classe}"${mot ? '' : ` title="${dit}"`}>${plus}${mot}<input type="file" multiple data-aqui="${aqui}" aria-label="${dit}"></label>`; // sans filtre : les téléphones grisent les .gpx et les .fit
  const mesSorties = () => fichiers('Mes sorties', 'fort', ico('plus'), 'moi');
  const commencer = () => `<section class="commencer"><h2>Pour commencer</h2><p>Ouvre tes traces (GPX, FIT, zip de Garmin, Strava ou Suunto) ou la carte d’un ami, tout reste dans ce navigateur.</p><div class="actions">${mesSorties()}${fichiers('Carte d’un ami', '', '', 'ami')}</div></section>`;
  const outils = cible => perso ? cible || qui !== 'moi' ? '' : !demo ? `<div class="actions">${fichiers('Ajouter', '', ico('plus'))}<button data-action="partager">Partager</button></div>` : amis.length ? `<div class="actions">${mesSorties()}</div>` : commencer()
    : atelier && qui === 'moi' ? `<div class="actions">${cible ? '' : `<button class="fort" data-action="garmin">${ico('synchro')}Garmin</button>`}<label class="bouton fichier">${ico('plus')}${cible ? 'Ajouter des photos' : 'GPX, photos'}<input type="file" multiple accept="${cible ? '' : '.gpx,.json,'}image/*,.heic" aria-label="Ajouter des fichiers"></label>${cible || demo ? '' : '<button data-action="partager">Partager</button>'}</div>` : '';
  const ligneSortie = (s, g, o) => `<button class="sortie" data-sortie="${esc(s.id)}">${vignette(s)}<span><strong>${esc(s.nom)}</strong><small>${qui === 'tous' ? esc(s.nomQui) + ', ' : ''}${jour(s.date, o)}, ${nb(s.km)} km, ${nb(s.dplus)} m D+</small>${g ? `<small class="gains">${g}</small>` : ''}</span></button>`;
  function accueil() {
    const plus = f => sorties.reduce((m, s) => f(s) > f(m) ? s : m), haut = s => (s.alt || []).reduce((m, a) => Math.max(m, a), 0), cime = plus(haut), choix = new Map();
    for (const [s, mot] of [[plus(s => s.km), 'La plus longue'], [plus(s => s.dplus || 0), 'La plus grimpante'], [cime, `La plus haute, ${nb(haut(cime))} m`]]) choix.has(s) ? choix.set(s, choix.get(s) + ', ' + mot.toLowerCase()) : choix.set(s, mot);
    return `${demo ? outils() : ''}${sorties.length > 1 ? `<button class="${demo && perso ? '' : 'fort '}histoire" data-action="histoire">Rejouer toutes les sorties</button>` : ''}
      <h3 class="annee">Records</h3>${[...choix].map(([s, mot]) => ligneSortie(s, mot, { day: 'numeric', month: 'long', year: 'numeric' })).join('')}
      ${(atelier || perso) && amis.some(a => a.id === qui) ? '<button class="discret" data-action="retirerCarte">Retirer cette carte</button>' : ''}`;
  }
  function listeSorties() {
    let an = ''; const l = sorties.map(s => {
      const a = s.date.slice(0, 4), t = a !== an ? `<h3 class="annee">${an = a}</h3>` : '', g = [s.premiers.length && pl(s.premiers.length, 'nouveau col', '').replace('nouveau col', s.premiers.length > 1 ? 'nouveaux cols' : 'nouveau col'), s.neuves && '+' + pl(s.neuves, 'case'), s.coffres && pl(s.coffres, 'coffre')].filter(Boolean).join(', ');
      return t + ligneSortie(s, g);
    }).join('');
    return outils() + l;
  }
  function listeCols() {
    const pris = [...jeu.pris].map(([i, s]) => ({ i, s, c: Jeu.COLS[i] })).sort((a, b) => b.c[3] - a.c[3]), n = pris.length;
    return `<div class="bloc"><h2>${n < 100 ? `${n} sur 100 cols` : pl(n, 'col')}</h2><div class="jauge"><i style="width:${Math.min(100, n)}%"></i></div>
      <p class="aide" style="margin:0">Le Club des Cent Cols demande 100 cols différents, dont 5 à plus de 2 000 m (${jeu.hauts} pour l’instant).</p></div>
      ${n ? `<div class="medailles">${pris.map(({ i, s, c }) => `<button data-col="${i}">${img('medaille')}<span>${esc(c[0])}</span><small>${c[3] ? nb(c[3]) + ' m' : jour(s.date)}</small></button>`).join('')}</div>` : ''}
      <div class="bloc"><h2>À portée de roue</h2>${proches().map(({ i, d }) => `<button class="ligne" data-col="${i}"><span>${esc(Jeu.COLS[i][0])}</span><span>${nb(Jeu.COLS[i][3])} m, à ${nb(d / 1000)} km</span></button>`).join('')}</div>`;
  }
  const proches = () => {
    const pts = new Map(); for (const s of sorties) for (const q of s.c) pts.set(Math.round(q[0] * 40) + ':' + Math.round(q[1] * 50), q); const l = [...pts.values()];
    return Jeu.COLS.map((c, i) => ({ i, c })).filter(({ i, c }) => c[3] && !jeu.pris.has(i)).map(({ i, c }) => { let d = 1e9; for (const q of l) if (Math.abs(q[1] - c[2]) < .4) d = Math.min(d, Geo.metres(q, [c[1], c[2]])); return { i, d }; }).sort((a, b) => a.d - b.d).slice(0, 8);
  };
  function conquete() {
    const r = jeu.region;
    return `<div class="bloc">${r ? `<h2>Rhône-Alpes : ${nb(r, r < 10 ? 1 : 0)} %</h2><div class="jauge"><i style="width:${Math.min(100, r)}%"></i></div>` : '<h2>Cases</h2>'}<p class="aide" style="margin:0">Chaque case fait environ 1,7 km de côté. Passe dedans et elle est à toi.</p></div>
      <div class="chiffres"><div><b>${nb(jeu.vues.size)}</b><span>cases</span></div><div><b>${jeu.carre.n} × ${jeu.carre.n}</b><span>plus grand carré</span></div><div><b>${jeu.ouverts}</b><span>coffre${jeu.ouverts > 1 ? 's' : ''} ouvert${jeu.ouverts > 1 ? 's' : ''}</span></div></div>
      <div class="bloc"><h2>${pl(jeu.lieux.size, 'lieu').replace('lieus', 'lieux')} sur ${Monuments.LIEUX.length}</h2><div class="jauge"><i style="width:${jeu.lieux.size / Monuments.LIEUX.length * 100}%"></i></div><p class="aide" style="margin:0">Passe à moins de ${Monuments.PRES / 1000} km d’un lieu pour le faire apparaître sur la carte.</p></div>
      <div class="bloc"><h2>Coffres de la semaine</h2><p class="aide" style="margin:0 0 10px">Trois nouveaux chaque lundi, posés au bord de ce que tu connais.</p>${jeu.coffres.map((c, i) => `<button class="coffre ${c.ouvert ? 'ouvert' : ''}" data-coffre="${i}">${img('coffre')}<span><b>${esc(c.nom || c.type)}</b>${c.ouvert ? 'Ouvert' : c.nom ? nb(c.ele) + ' m, jamais franchi' : c.type === 'Détour' ? 'Une zone inconnue, un peu plus loin' : 'Juste à côté d’une de tes traces'}</span></button>`).join('')}</div>`;
  }

  /* ---- Une sortie ---- */
  const H = 96, km = (s, d) => nb(d / s.long * s.km, 1); // la trace simplifiée est un peu plus courte que la vraie
  function profil(s) {
    if (!s.alt) return { html: `<div class="profil"><svg viewBox="0 0 100 ${H}" preserveAspectRatio="none"><path class="sol" d="M0 48H100"/></svg>${curseurs(s)}</div>`, y: () => 48 };
    let lo = Infinity, hi = -Infinity; for (const a of s.alt) { lo = Math.min(lo, a); hi = Math.max(hi, a); } hi = Math.max(hi, lo + 60);
    const y = a => H - 4 - (a - lo) / (hi - lo) * (H - 14); let d = ''; s.alt.forEach((a, i) => d += (i ? 'L' : 'M') + (s.cum[i] / s.long * 100).toFixed(2) + ' ' + y(a).toFixed(1));
    return { html: `<div class="profil"><svg viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="aire" d="${d}V${H}H0Z"/><path class="sol" d="M0 ${H}H100"/><path class="trait" d="${d}"/></svg>${curseurs(s)}</div>`, y };
  }
  const curseurs = s => s.cols.map(c => `<i class="repere" style="left:${c.d / s.long * 100}%"></i>`).join('') + '<i class="curseur"></i><input type="range" min="0" max="1000" value="1000" aria-label="Position dans la sortie">';
  let prof = null, lect = null;
  function pageSortie() {
    const s = choisie; prof = profil(s);
    const etapes = [{ d: 0, t: 'Départ' }, ...s.cols.map(c => ({ d: c.d, t: c.nom, sous: (c.ele ? nb(c.ele) + ' m' : '') + (s.premiers.includes(c) ? (c.ele ? ', ' : '') + 'première fois' : ''), col: 1 })), ...s.photos.map((p, i) => ({ d: p.d, p, i })), { d: s.long, t: 'Arrivée' }].sort((a, b) => a.d - b.d);
    pages.innerHTML = `<div class="barre"><button data-action="retour">${ico('retour')}Carnet</button><span><button class="rond" data-voisine="1" aria-label="Sortie précédente">${ico('retour')}</button> <button class="rond" data-voisine="-1" aria-label="Sortie suivante">${ico('suite')}</button></span></div>
      <article class="fiche"><h2 ${ecrit() ? 'contenteditable="plaintext-only" spellcheck="false" aria-label="Nom de la sortie"' : ''}>${esc(s.nom)}</h2><p class="quand">${jour(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${demo ? ' (démo)' : qui === 'tous' ? ', ' + esc(s.nomQui) : ''}</p>
      <div class="chiffres"><div><b>${nb(s.km, 1)}</b><span>km</span></div><div><b>${nb(s.dplus)}</b><span>m D+</span></div><div><b>${heures(s.duree)}</b><span>${s.neuves ? '+' + pl(s.neuves, 'case') : 'en selle'}</span></div></div>
      ${prof.html}<div class="lecture"><span id="ou"></span><span id="alt"></span></div>
      <div class="actions" style="margin-top:12px"><button class="fort" data-action="rouler">Rouler</button><button data-action="cadrer">Toute la trace</button></div>
      ${ecrit() ? `<textarea rows="3" placeholder="Notes sur la sortie…" aria-label="Récit">${esc(s.note)}</textarea>` : s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
      <div class="journal">${etapes.map(e => `<div class="etape ${e.col ? 'col' : ''}">${e.p ? `<button data-voir="${e.i}"><img src="${esc(e.p.f)}" alt="${esc(e.p.legende || 'Photo de la sortie')}" loading="lazy"></button>${ecrit() ? `<input type="text" data-legende="${esc(e.p.f)}" value="${esc(e.p.legende)}" placeholder="Légende" aria-label="Légende">` : e.p.legende ? `<p>${esc(e.p.legende)}</p>` : ''}<small>km ${km(s, e.d)}</small>` : `<button data-aller="${e.d}">${esc(e.t)}</button><small>km ${km(s, e.d)}${e.sous ? ', ' + e.sous : ''}</small>`}</div>`).join('')}</div>
      ${ecrit() ? `<div class="pied">${outils(true)}<button data-action="retirer">Retirer la sortie</button></div>` : ''}</article>`;
    pages.scrollTop = 0; lect = { ou: $('#ou'), alt: $('#alt'), cur: pages.querySelector('.curseur'), plage: pages.querySelector('.profil input'), rouler: pages.querySelector('[data-action=rouler]') };
    lect.plage.oninput = () => { arreter(); placer(lect.plage.value / 1000 * s.long); if (!map.getBounds().contains(velo.getLngLat())) map.easeTo({ center: velo.getLngLat(), duration: 400 }); };
    const h = pages.querySelector('h2[contenteditable]'); if (h) { h.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); h.blur(); } }; h.onblur = () => { const v = h.textContent.trim(); if (v && v !== s.nom) modifier({ nom: v }); else h.textContent = s.nom; }; }
    const n = pages.querySelector('textarea'); if (n) n.onchange = () => modifier({ note: n.value });
    pages.querySelectorAll('[data-legende]').forEach(i => i.onchange = () => modifier({ photo: i.dataset.legende, legende: i.value }));
  }
  let defile = 0;
  function ouvrir(s, vol = true) {
    if (!s) return; Panneau.ouvrir(); arreter(); finFilm(); if (!choisie) defile = pages.scrollTop; if (choisie !== s) carte.devoiler(null, true);
    choisie = s; carte.choisir(s); history.replaceState(null, '', '#' + s.id); pageSortie(); placer(s.long); velo.addTo(map); scene(); if (vol) cadrer(s.boite);
  }
  function fermer() { if (!choisie) return; arreter(); carte.devoiler(null, true); choisie = null; carte.choisir(null); velo.remove(); history.replaceState(null, '', location.pathname + location.search); pageAccueil(); pages.scrollTop = defile; scene(); if (loin(VUES.france().center)) voler(VUES.france()); }

  /* ---- Relecture ---- */
  const veloEl = document.createElement('div'); veloEl.className = 'cycliste'; veloEl.innerHTML = img('velo'); veloEl.style.pointerEvents = 'none';
  const velo = new maplibregl.Marker({ element: veloEl, anchor: 'bottom', opacityWhenCovered: '1' }).setLngLat([0, 0]);
  /* Repeindre la trace oblige la carte à redessiner tout le relief : on ne le fait qu'une fois par seconde.
     Entre deux, l'encre fraîche (du dernier point imprimé jusqu'au vélo) est un simple trait SVG. */
  map.getCanvas().insertAdjacentHTML('afterend', '<svg id="encre"><polyline stroke="#fff"/><polyline stroke="#f0541e"/></svg>');
  const encre = [...document.querySelectorAll('#encre polyline')]; let imprime = 0;
  function tracerEncre(oui) {
    let pts = ''; if (oui && d > imprime) { const s = choisie, a = Geo.a(s, imprime), b = Geo.a(s, d), l = [[a.lon, a.lat], ...s.c.slice(a.i + 1, b.i + 1), [b.lon, b.lat]]; pts = l.map(q => { const p = map.project(q); return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' '); }
    const e = 5 + Math.max(0, map.getZoom() - 10) * .5; encre.forEach((n, i) => { n.setAttribute('points', pts); n.setAttribute('stroke-width', i ? e : e + 3.4); });
  }
  let d = 0, roule = false, suit = false, cap = 0, pause = 0, peint = 0, brume = 0;
  function placer(v, leger) {
    const s = choisie; d = Geo.clamp(v, 0, s.long); const q = Geo.a(s, d), k = d / s.long * 100; velo.setLngLat([q.lon, q.lat]);
    lect.cur.style.left = k + '%'; lect.cur.style.setProperty('--y', prof.y(q.alt) + 'px'); lect.plage.value = k * 10; lect.ou.textContent = `km ${km(s, d)} sur ${nb(s.km, 1)}`; lect.alt.textContent = q.alt === null ? '' : nb(q.alt) + ' m';
    if (!leger) { imprime = d; carte.avancer(q.p); } return q;
  }
  const bouton = () => { if (lect) lect.rouler.textContent = roule ? 'Pause' : d > 0 && d < choisie.long ? 'Continuer' : 'Rouler'; };
  function arreter() { if (!roule) return; roule = suit = false; placer(d); tracerEncre(false); bouton(); }
  function rouler() {
    if (roule) return arreter(); if (d >= choisie.long) { placer(0); carte.devoiler(0, true); }
    roule = suit = true; pause = 0; cap = map.getBearing(); $('#carnet').classList.remove('grand'); bouton();
  }
  map.on('dragstart', () => suit = false);
  const rencontre = (a, b) => {
    const p = choisie.photos.find(p => p.d > a && p.d <= b), c = choisie.cols.find(c => c.d > a && c.d <= b);
    if (p) { pause = 2.8; dire(`<img src="${esc(p.f)}" alt="">${p.legende ? `<b>${esc(p.legende)}</b>` : ''}`, 2700, 'photo'); } else if (c) dire(img('medaille') + `<span><b>${esc(c.nom)}</b>${c.ele ? nb(c.ele) + ' m' : ''}</span>`, 2600);
  };
  let avant = 0; function image(t) {
    requestAnimationFrame(image); const dt = Math.min(.05, (t - avant) / 1000 || 0); avant = t; if (film?.joue) tourner(dt); if (!choisie) return; const s = choisie;
    if (roule && (pause -= dt) <= 0) {
      const v = d, q = placer(d + dt * s.long / Geo.clamp(s.long / 750, 30, 130), t - peint < 1000); if (t - peint >= 1000) peint = t; rencontre(v, d);
      if (t - brume > 450) { brume = t; carte.devoiler(q.i); }
      if (d >= s.long) { arreter(); carte.devoiler(null, true); carte.avancer(1); setTimeout(() => choisie === s && !roule && cadrer(s.boite), 900); }
    }
    const e = Math.max(40, s.long * .003), a = Geo.a(s, d - e), b = Geo.a(s, d + e), A = map.project([a.lon, a.lat]), B = map.project([b.lon, b.lat]), g = Geo.clamp((map.getZoom() - 6) / 7, .5, 1.05); veloEl.firstChild.style.transform = `scale(${B.x < A.x ? -g : g},${g})`;
    if (suit) {
      const q = Geo.a(s, d), dir = Math.atan2((b.lon - a.lon) * Math.cos(a.lat * Geo.RAD), b.lat - a.lat) / Geo.RAD, c = map.getCenter(), z = Geo.clamp(15.4 - Math.log2(s.long / 6000) * .62, 12.7, 15.6), f = 1 - Math.exp(-dt * 3.5);
      cap += (((dir + 20 - cap + 540) % 360 + 360) % 360 - 180) * (1 - Math.exp(-dt * .55));
      map.jumpTo({ center: [c.lng + (q.lon - c.lng) * f, c.lat + (q.lat - c.lat) * f], zoom: map.getZoom() + (z - map.getZoom()) * (1 - Math.exp(-dt * 1.5)), pitch: map.getPitch() + (58 - map.getPitch()) * f, bearing: cap, padding: marge() });
    }
    if (roule) tracerEncre(true);
  }

  /* ---- Le film : toutes les sorties dans l'ordre, le brouillard qui recule ---- */
  const hud = $('#film'), hudPlage = hud.querySelector('input'), hudPause = hud.querySelector('[data-film=pause]');
  /* Le cadre qui contient l'essentiel des sorties, sans se laisser étirer par les voyages */
  const coeur = () => { const tri = l => l.sort((a, b) => a - b), m = [0, 1].map(k => tri(sorties.map(s => s.boite[k]))[sorties.length >> 1]), l = sorties.filter(s => Math.abs(s.boite[0] - m[0]) < 12 && Math.abs(s.boite[1] - m[1]) < 9), t = [0, 1, 2, 3].map(k => tri(l.map(s => s.boite[k]))), q = (k, p) => t[k][Math.round(p * (l.length - 1))]; return [q(0, .04), q(1, .04), q(2, .96), q(3, .96)]; };
  function histoire() {
    finFilm(); let km = 0, cases = 0, cols = 0; const l = [...sorties].sort((a, b) => a.o - b.o).map(s => ({ s, km: km += s.km, cases: cases += s.neuves, cols: cols += s.premiers.length }));
    film = { l, k: 0, v: 0, joue: true, rythme: l.length / Geo.clamp(l.length * .4, 8, 32) }; hudPlage.max = l.length; hud.hidden = false; $('#carnet').classList.remove('grand'); scene(); planche(1); cadrer(coeur(), { pitch: 40 }, 190);
  }
  function planche(k) {
    if (film.k !== k) { film.k = k; const e = film.l[k - 1]; carte.jusqua(k, e.s); jouets?.jusqua(k); hudPlage.value = k; hud.querySelector('strong').textContent = jour(e.s.date, { month: 'long', year: 'numeric' }); hud.querySelector('span').textContent = [pl(k, 'sortie'), nb(e.km) + ' km', pl(e.cases, 'case'), e.cols && pl(e.cols, 'col')].filter(Boolean).join(', '); }
    hudPause.textContent = film.joue ? 'Pause' : k >= film.l.length ? 'Revoir' : 'Continuer';
  }
  function tourner(dt) { film.v += dt * film.rythme; const n = film.l.length, k = Math.min(n, 1 + Math.floor(film.v)); if (film.v >= n) film.joue = false; if (k !== film.k || !film.joue) planche(k); }
  function finFilm() { if (!film) return; film = null; hud.hidden = true; carte.jusqua(null); jouets?.jusqua(null); scene(); }
  hudPlage.oninput = () => { film.joue = false; film.v = +hudPlage.value - 1; planche(+hudPlage.value); };
  hud.onclick = e => { const q = e.target.closest('button')?.dataset.film; if (q === 'fin') finFilm(); else if (q) { film.joue = !film.joue; if (film.joue && film.k >= film.l.length) film.v = 0; planche(film.v ? film.k : 1); } };

  /* ---- Photos ---- */
  const vis = $('#visionneuse'); let iPhoto = 0;
  function voirPhoto(i) { arreter(); const l = choisie.photos; iPhoto = (i + l.length) % l.length; const p = l[iPhoto]; vis.querySelector('img').src = p.f; vis.querySelector('p').textContent = p.legende || `km ${km(choisie, p.d)}`; vis.querySelectorAll('[data-photo="1"],[data-photo="-1"]').forEach(b => b.hidden = l.length < 2); if (!vis.open) vis.showModal(); placer(p.d); map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 12.5), duration: still ? 0 : 900 }); }
  vis.onclick = e => { const b = e.target.closest('[data-photo]'); if (b && +b.dataset.photo) voirPhoto(iPhoto + +b.dataset.photo); else if (b || e.target === vis) vis.close(); };
  vis.onkeydown = e => { if (e.key === 'ArrowRight') voirPhoto(iPhoto + 1); if (e.key === 'ArrowLeft') voirPhoto(iPhoto - 1); };

  /* ---- Clics du carnet ---- */
  const quandPret = f => carte.pret ? f() : map.once('style.load', () => setTimeout(f));
  const ACTIONS = { retour: fermer, rouler, cadrer: () => { arreter(); cadrer(choisie.boite); }, garmin, retirer, retirerCarte, histoire, partager: () => partager() };
  pages.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
    const garder = s => pages.querySelector(s)?.focus({ preventScroll: true });
    if (q.onglet) { finFilm(); onglet = q.onglet; pageAccueil(); pages.scrollTop = 0; scene(); garder(`[data-onglet=${onglet}]`); }
    else if (q.qui) { basculer(q.qui); garder(`[data-qui="${CSS.escape(q.qui)}"]`); }
    else if (q.sortie) quandPret(() => ouvrir(sorties.find(s => s.id === q.sortie)));
    else if (q.voisine) ouvrir(sorties[(sorties.indexOf(choisie) + +q.voisine + sorties.length) % sorties.length]);
    else if (q.col) { const c = Jeu.COLS[q.col]; voler({ center: [c[1], c[2]], zoom: 12.8, pitch: 60 }); direCol(+q.col); }
    else if (q.coffre) allerCoffre(jeu.coffres[q.coffre]);
    else if (q.voir) voirPhoto(+q.voir);
    else if (q.aller) { arreter(); const p = placer(+q.aller); voler({ center: [p.lon, p.lat], zoom: 13.4, pitch: 58, duration: still ? 0 : 1500 }); }
    else ACTIONS[q.action]?.(b);
  };
  const direCol = i => { const c = Jeu.COLS[i], l = sorties.filter(s => s.cols.some(q => q.i === i)), n = l.length, s = jeu.pris.get(i); dire(img('medaille') + `<span><b>${esc(c[0])}</b>${[c[3] && nb(c[3]) + ' m', !n ? 'jamais franchi' : n > 1 ? `franchi ${n} fois depuis le ${jour(s.date, { day: 'numeric', month: 'long', year: 'numeric' })}` : `franchi le ${jour(s.date, { day: 'numeric', month: 'long', year: 'numeric' })}`].filter(Boolean).join(', ')}</span>`, 5000); };
  const direLieu = l => { const s = jeu.lieux.get(l.i); dire(`<span><b>${esc(l.nom)}</b>Découvert le ${jour(s.date, { day: 'numeric', month: 'long', year: 'numeric' })}</span>`, 4000); };
  /* Un col passe devant la trace qui le traverse */
  map.on('click', e => {
    if (!carte.pret) return; const col = map.queryRenderedFeatures(e.point, { layers: ['cols'] })[0]; if (col) return direCol(col.properties.i);
    const l = !choisie && jouets?.viser(e.point); if (l) return direLieu(l);
    const t = !choisie && map.queryRenderedFeatures(e.point, { layers: ['traces-cible'] })[0]; if (t) ouvrir(sorties[t.properties.i]);
  });
  for (const [ev, c] of [['mouseenter', 'pointer'], ['mouseleave', '']]) for (const l of ['traces-cible', 'cols']) map.on(ev, l, () => map.getCanvas().style.cursor = choisie && l !== 'cols' ? '' : c);

  /* ---- Ajouter et modifier : avec atelier.py, sinon dans ce navigateur ---- */
  const api = async (verbe, chemin, corps) => { const r = await fetch('api/' + chemin, { method: verbe, body: corps, headers: { 'X-Atelier': '1' } }), j = await r.json(); if (!r.ok) throw new Error(j.erreur); return j; };
  const erreur = e => dire(esc(e.message), 6500);
  /* La sortie affichée est une copie : ce qu'on note va aussi dans « miennes », d'où part le fichier à partager. La page a pu être fermée entre-temps. */
  let note = Promise.resolve();
  const modifier = m => { const s = choisie; return note = (perso ? Carnets.modifier(s.id, m) : api('PATCH', 'sortie/' + s.id, JSON.stringify(m))).then(r => {
    for (const l of [s, miennes.find(q => q.id === s.id)]) if (l) for (const k of ['nom', 'note', 'photos', 'maj']) l[k] = r[k] ?? l[k];
    if (!choisie) { const y = pages.scrollTop; dessiner(); pages.scrollTop = y; } dire('C’est noté', 1400);
  }).catch(erreur); };
  async function garmin(b) { b.disabled = true; dire('Je regarde chez Garmin…', 6e5); try { const r = await api('POST', 'garmin'); await recharger(r.nouvelles.length ? '' : r.photos ? pl(r.photos, 'nouvelle photo') : 'Rien de nouveau chez Garmin'); if (r.a_reprendre) setTimeout(() => dire(`${pl(r.a_reprendre, 'sortie')} pas encore prête${r.a_reprendre > 1 ? 's' : ''} chez Garmin. Relance la synchro dans quelques minutes`, 8000), r.nouvelles.length ? 6200 : 0); } catch (e) { erreur(e); } b.disabled = false; }
  let sur = 0; async function retirer() { if (Date.now() - sur > 4000) { sur = Date.now(); return dire('Touche encore une fois pour retirer cette sortie'); } try { await (perso ? Carnets.retirer(choisie.id) : api('DELETE', 'sortie/' + choisie.id)); fermer(); await recharger('Sortie retirée'); } catch (e) { erreur(e); } }
  async function retirerCarte() { if (Date.now() - sur > 4000) { sur = Date.now(); return dire('Touche encore une fois pour retirer cette carte'); } const { nom } = amis.find(a => a.id === qui); amis = await Carnets.retirerAmi(qui); basculer('moi'); dire(`Carte de ${esc(nom)} retirée`); }
  async function deposer(fichiers, aqui) {
    const l = [...fichiers], c = l.filter(f => /\.json$/i.test(f.name)); if (dialogue.open) dialogue.close(); for (const f of c) await recevoir(f, aqui).catch(erreur);
    fichiers = l.filter(f => !c.includes(f)); if (!fichiers.length) return; if (aqui === 'ami') return erreur(new Error('Ce fichier n’est pas une carte')); if (qui !== 'moi') basculer('moi'); if (perso) return importer(fichiers).catch(erreur);
    let rates = [], photos = 0, faits = 0, ou = null; const cible = choisie && !demo ? choisie.id : ''; fichiers = [...fichiers].sort((a, b) => /\.gpx$/i.test(b.name) - /\.gpx$/i.test(a.name));
    for (const f of fichiers) {
      dire(`${++faits} sur ${fichiers.length}…`, 6e5);
      try { if (/\.gpx$/i.test(f.name)) ou = (await api('POST', 'gpx?nom=' + encodeURIComponent(f.name), f)).id; else { ou = (await api('POST', 'photo?' + (cible ? 'sortie=' + cible : ''), f)).sortie; photos++; } } catch (e) { rates.push(e.message); }
    }
    if (ou) await recharger(photos ? pl(photos, 'photo') + ' en place' : ''); if (rates.length) erreur(new Error((rates.length > 1 ? rates.length + ' fichiers refusés. ' : '') + rates[0])); if (cible || (photos && ou)) ouvrir(sorties.find(s => s.id === (cible || ou)), !cible);
  }
  document.addEventListener('change', e => { if (e.target.type === 'file' && e.target.files.length) deposer(e.target.files, e.target.dataset.aqui); });
  /* Lit les fichiers ici même, sans rien envoyer */
  async function importer(l) {
    const n = [], ecarts = { sport: 0, trace: 0, illisible: 0 }; let mot = ''; dire('Lecture…', 6e5);
    for await (const r of Lecture.sorties(l)) { if (r.sortie) { n.push(r.sortie); if (n.length % 5 === 0) dire(`${pl(n.length, 'sortie')} lue${n.length > 1 ? 's' : ''}…`, 6e5); } else { ecarts[r.ecart]++; mot ||= r.mot; } }
    const k = n.length ? await Carnets.ajouter(n) : 0, reste = [k < n.length && `${pl(n.length - k, 'sortie')} déjà dans le carnet`, ecarts.sport && `${pl(ecarts.sport, 'activité')} d’un autre sport`, ecarts.trace && `${ecarts.trace} sans trace GPS`, ecarts.illisible && (ecarts.illisible > 1 ? `${ecarts.illisible} fichiers non lus` : mot)].filter(Boolean).join(', ');
    if (!k) return dire(esc(reste || 'Aucune sortie dans ce fichier'), 6500); await recharger(pl(k, 'sortie') + ' ajoutée' + (k > 1 ? 's' : ''));
    const suite = [reste && 'Laissé de côté : ' + reste, !Carnets.durable && 'Ce navigateur ne garde rien : fais une sauvegarde avant de fermer'].filter(Boolean).join('. '); if (suite) setTimeout(() => dire(esc(suite), 8000), 6200);
  }

  /* ---- Partager : un fichier par carte ---- */
  const dialogue = $('#partage'); dialogue.onclick = e => { if (e.target === dialogue) dialogue.close(); };
  function basculer(q, force) {
    if (q === qui && !force) return; fermer(); finFilm(); qui = q; installer(); montrer(); pageAccueil(); pages.scrollTop = 0; scene();
    const b = map.getBounds(); if (!demo && !sorties.some(s => b.contains(s.c[0]))) cadrer(coeur(), { pitch: 40 });
  }
  async function partager() {
    const r = await Carnets.reglages();
    dialogue.innerHTML = `<div class="barre"><h2>Partager</h2><button class="rond" data-fin aria-label="Fermer">${ico('croix')}</button></div>
      <label class="champ">Ton prénom<input type="text" required pattern=".*\\S.*" maxlength="24" autocomplete="given-name" value="${esc(r.nom)}"></label>
      <button class="fort large" data-envoi>Créer ma carte à envoyer</button>`;
    const nom = dialogue.querySelector('input[type=text]'); nom.onchange = () => Carnets.reglages({ nom: nom.value.trim() });
    if (!dialogue.open) dialogue.showModal();
  }
  dialogue.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
    if ('fin' in q) dialogue.close();
    else if ('envoi' in q) {
      const nom = dialogue.querySelector('input[type=text]'); if (!nom.reportValidity()) return;
      b.disabled = true; try { await Carnets.reglages({ nom: nom.value.trim() }); await envoyer(); } catch (e) { dialogue.close(); erreur(e); } b.disabled = false;
    }
  });
  async function envoyer() {
    await note;
    const monVelo = perso ? await Carnets.velo() : await fetch('data/velo.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => t ? JSON.parse(t.slice(t.indexOf('=') + 1)) : null), fichier = await Carnets.fichier(miennes, monVelo);
    if (!large.matches && navigator.canShare?.({ files: [fichier] })) try { await navigator.share({ files: [fichier] }); return dialogue.close(); } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(fichier); a.download = fichier.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
    dialogue.close(); dire(`<span><b>${esc(fichier.name)}</b>${pl(miennes.length, 'sortie')}</span>`, 6000);
  }
  async function recevoir(f, aqui) {
    const r = await Carnets.recevoir(f, perso, Carnets.demander(dialogue), aqui); if (!r) return; if (r.propre) return dire('C’est ta propre carte');
    if (r.moi) { const n = r.ajoutees, c = r.changees; amis = await Carnets.amis(); if (qui !== 'moi') basculer('moi'); return recharger(n ? pl(n, 'sortie') + ' retrouvée' + (n > 1 ? 's' : '') : c ? pl(c, 'sortie') + ' mise' + (c > 1 ? 's' : '') + ' à jour' : ''); }
    amis = r.amis; basculer(r.ami, true); dire(`<span><b>${esc(r.carte.nom)}</b>${pl(r.carte.sorties.length, 'sortie')}</span>`);
  }
  let survol = 0; for (const ev of ['dragenter', 'dragover', 'dragleave', 'drop']) addEventListener(ev, e => {
    if (!(atelier || perso) || !e.dataTransfer?.types.includes('Files')) return; e.preventDefault();
    clearTimeout(survol); $('#depot').hidden = ev === 'drop'; if (ev === 'drop') deposer(e.dataTransfer.files); else survol = setTimeout(() => $('#depot').hidden = true, 200);
  });
  /* Relit les sorties et annonce le butin */
  async function recharger(mot) {
    const avantJeu = demo ? null : jeu, id = choisie?.id; finFilm();
    if (perso) [miennes, mienVelo] = [await Carnets.miennes(), await Carnets.velo()]; else { const t = await (await fetch('data/sorties.js', { cache: 'no-store' })).text(); miennes = JSON.parse(t.slice(t.indexOf('=') + 1)); }
    installer(); montrer(); choisie = null;
    const s = sorties.find(s => s.id === id); s ? ouvrir(s, false) : (carte.choisir(null), velo.remove(), dessiner(), scene());
    const c = jeu.vues.size - (avantJeu?.vues.size || 0), k = jeu.pris.size - (avantJeu?.pris.size || 0), o = jeu.ouverts - (avantJeu?.ouverts || 0), l = jeu.lieux.size - (avantJeu?.lieux.size || 0);
    if (c > 0) { fermer(); perso ? cadrer(coeur(), { pitch: 40 }) : voler(VUES.region()); dire(img(o > 0 ? 'coffre' : 'medaille') + `<span><b>Carte mise à jour</b>${['+' + pl(c, 'case'), k > 0 && (k > 1 ? nb(k) + ' nouveaux cols' : '1 nouveau col'), l > 0 && (l > 1 ? l + ' nouveaux lieux' : '1 nouveau lieu'), o > 0 && pl(o, 'coffre')].filter(Boolean).join(', ')}</span>`, 6000); } else dire(mot || 'Déjà dans le carnet');
  }

  /* ---- Démarrage ---- */
  function installer() {
    const p = personnes(), l = qui === 'tous' ? p : p.filter(p => p.id === qui), vus = new Set(); demo = !l.length;
    sorties = demo ? (window.DEMO || []).map(Geo.preparer) : l.flatMap(p => p.sorties.filter(s => !vus.has(s.id) && vus.add(s.id)).map(s => ({ ...Geo.preparer(s), nomQui: p.nom, teinte: p.rang ? teinte(p.rang) : '' }))); if (qui === 'tous') sorties.sort((a, b) => a.date < b.date ? 1 : -1); [...sorties].sort((a, b) => a.date < b.date ? -1 : 1).forEach((s, i) => s.o = i);
    for (const s of sorties) { let m = 0; s.loin = s.c[0]; for (const q of s.c) { const e = Geo.metres(s.c[0], q); if (e > m) { m = e; s.loin = q; } } }
    jeu = Jeu.calculer(sorties); jeu.lieux = Monuments.reveilles([...sorties].sort((a, b) => a.o - b.o));
  }
  const montrer = () => { carte.sorties(sorties, jeu); jouets?.sorties(sorties, jeu.lieux); };
  const local = location.protocol.startsWith('http') && ['localhost', '127.0.0.1'].includes(location.hostname);
  installer(); if (publie) dessiner();
  const reponse = local ? api('GET', 'atelier').then(r => r.atelier, () => false) : Promise.resolve(false);
  const debut = Promise.all([reponse, Carnets.amis().catch(() => []), publie ? 0 : Carnets.miennes().catch(() => []), publie ? 0 : Carnets.velo().catch(() => null)]).then(([v, a, m, w]) => {
    atelier = v; perso = !v && !publie; amis = a; if (perso && m.length) { miennes = m; mienVelo = w; installer(); } dessiner();
  });
  map.once('style.load', async () => {
    try { jouets = Jouets.creer(carte, () => VUES.france().zoom); } catch (e) { console.warn('Pas de jouets 3D', e); }
    await debut; montrer();
    const s = sorties.find(s => '#' + s.id === location.hash); if (s) ouvrir(s); else { dessiner(); scene(); }
    requestAnimationFrame(image);
  });
  large.addEventListener('change', () => map.setPadding(marge()));
})();
