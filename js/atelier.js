/* L'atelier : le panneau d'entretien, les étiquettes autour du vélo et ce qu'on note dans le carnet :
   avec atelier.py dans data/velo.js, sinon dans ce navigateur. */
(() => {
  const $ = s => document.querySelector(s), pages = $('#pages'), large = matchMedia('(min-width:761px)');
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), nb = (v, d = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });
  const jour = (d, o = { day: 'numeric', month: 'long', year: 'numeric' }) => (d instanceof Date ? d : new Date(d.length < 11 ? d + 'T12:00' : d)).toLocaleDateString('fr-FR', o).replace(/^1 /, '1er '), ico = i => `<svg class="ico" aria-hidden="true"><use href="#i-${i}"/></svg>`;
  const { PIECES, FAMILLES, NIVEAUX } = Entretien, COULEURS = { bon: '#2fa36b', surveiller: '#ffc928', changer: '#e2452a', libre: '#8b98b0' };
  const local = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16), aujourdhui = () => local().slice(0, 10);

  /* perso : pas d'atelier.py derrière. qui : 'moi', ou un ami dont la carte contient le vélo. */
  const publie = (window.SORTIES || []).length > 0 || !!window.VELO; let perso = false, qui = 'moi', amis = [], miennes = window.SORTIES || [], mien = window.VELO || {};
  const brut = () => qui !== 'moi' ? amis.find(a => a.id === qui).sorties : miennes.length || perso ? miennes : window.DEMO || []; let velo = mien, C = null, CLES = [], rang = 0, atelier = false, onglet = 'pieces', choisie = null, saisie = null, famille = null, survolee = null, S = null, defile = 0;
  let mt = 0; const dire = (html, duree = 3600) => { const m = $('#message'); m.className = 'on'; m.innerHTML = html; clearTimeout(mt); mt = setTimeout(() => m.classList.remove('on'), duree); };

  /* La flotte : le vélo principal, puis les autres. Un vélo parti se regarde seulement ; un vélo gardé a aussi son carnet, sans kilomètres : les sorties ne disent pas lequel roulait.
     Sans date, ou avec « usure: false », on n'en montre que les pièces */
  const flotte = () => [velo, ...(velo.autres || [])], actuel = () => flotte()[rang], ecrire = () => (atelier || perso) && qui === 'moi' && !C.fini;
  const compter = () => { const v = actuel(), nu = rang > 0 && (!v.depuis || v.usure === false), second = rang > 0 && !v.fin; C = Entretien.creer({ ...v, second, ...(nu && { fin: aujourdhui() }) }, second ? [] : Entretien.toutes(velo, brut())); C.nu = nu; CLES = Object.keys(C.pieces); };
  const COURT = { day: 'numeric', month: 'short', year: 'numeric' }, arrivee = o => C.annee || jour(C.depuis, o), quand = (e, o) => e.entre ? `entre le ${jour(e.entre[0], { day: 'numeric', month: 'long' })} et le ${jour(e.entre[1], o)}` : jour(e.le, o);

  /* ---- Panneau ---- */
  const anneau = p => `<i class="anneau ${p.niveau}" style="--u:${Math.min(1, p.usure ?? 0) * 100}%"></i>`;
  const ligne = p => C.fini ? `<button class="piece" data-piece="${p.k}"><span><strong>${p.nom}</strong><small>${esc(p.modele)}</small></span></button>` : `<button class="piece" data-piece="${p.k}">${anneau(p)}<span><strong>${p.nom}</strong><small>${p.niveau === 'changer' || p.niveau === 'surveiller' ? `<b class="${p.niveau}">${NIVEAUX[p.niveau]}</b>` : esc(p.modele)}</small></span><span class="age"><b>${p.age.texte}</b><small>${p.kmPose ? nb(p.kmPose) + ' km' : ''}</small></span></button>`;
  const arriveeLe = titre => { const date = `<input type="date" id="depuis" value="${C.depuis}" max="${aujourdhui()}" required>`; return `<form class="carte-question" data-form="depuis"><label for="depuis">${titre}</label>${perso ? `${date}<input type="text" name="nom" maxlength="40" aria-label="Nom du vélo" placeholder="Nom du vélo" value="${esc(velo.vierge && !C.confirme ? '' : actuel().nom)}"><select name="modele3d" aria-label="Modèle en 3D">${Object.entries(Entretien.MODELES).map(([k, m]) => `<option value="${k}" ${k === actuel().modele3d ? 'selected' : ''}>En 3D : ${m.nom}</option>`).join('')}</select>` : `<p>Les pièces d’origine comptent leur âge depuis ce jour.${C.confirme ? '' : ' Sans réponse, je pars de la première sortie enregistrée.'}</p>`}<div class="actions">${perso ? '' : date}<button class="fort">Valider</button></div></form>`; };
  const fichier = (k, mot, classe = '', dit = mot) => `<label class="bouton fichier ${classe}"${dit === mot ? '' : ` title="${dit}"`}>${mot}<input type="file" data-aqui="${k}" aria-label="${dit}"></label>`, garage = () => amis.filter(a => a.velo);
  const maCarte = () => `<div class="actions ouvrir">${fichier('moi', 'Ma carte')}</div>`, commence = () => miennes.length || mien.depuis || amis.length;
  const ouvrirFichier = () => !commence() ? `<section class="commencer"><h2>Pour commencer</h2><p>Ouvre ta carte ou celle d’un ami, ou présente ton vélo juste en dessous.</p><div class="actions">${fichier('moi', 'Ma carte', 'fort')}${fichier('ami', 'Carte d’un ami')}</div></section>` : miennes.length ? '' : maCarte();
  function liste() {
    return `${ecrire() && !C.confirme ? (perso ? ouvrirFichier() : '') + arriveeLe('Depuis quand as-tu ce vélo ?') : ''}
      ${C.urgence.length ? `<h3 class="annee">À prévoir</h3>${C.urgence.map(ligne).join('')}` : ''}
      ${C.fini ? '' : '<h3 class="annee">Toutes les pièces</h3>'}${Object.entries(FAMILLES).map(([f, n]) => { const l = C.liste.filter(p => p.famille === f), ouverte = f === famille; return l.length ? `<section class="famille"><button data-famille="${f}" aria-expanded="${ouverte}"><strong>${n}</strong><small>${l.length}</small>${ico('suite')}</button>${ouverte ? l.map(ligne).join('') : ''}</section>` : ''; }).join('')}`;
  }
  const VERBES = { pose: e => { const p = C.pieces[e.piece]; return p?.ajout && p.faits.filter(f => f.type === 'pose').pop() === e ? 'Installé' : p?.change || 'Pièce changée'; }, soin: e => e.texte || 'Entretien', note: () => '', compteur: e => `Compteur à ${nb(e.km, 1)} km` };
  const sansTrace = e => { const r = C.releves.find(r => r.id === e.id); return !r ? ', non compté' : r.plus >= .5 ? `, dont ${nb(r.plus)} km sans trace` : ''; };
  const relever = () => `<form class="saisie" data-form="compteur"><label>Compteur du vélo, en km<input type="number" name="km" value="${Math.round(C.km) || ''}" min="1" max="200000" step="0.1" inputmode="decimal" required></label><label>Relevé le<input type="date" name="le" value="${aujourdhui()}" min="${C.depuis}" max="${aujourdhui()}" required></label><div class="actions"><button class="fort">Enregistrer</button><button type="button" data-action="annuler">Annuler</button></div></form>`;
  const fait = (e, avecNom) => { const v = VERBES[e.type](e), t = e.type === 'soin' ? '' : e.texte; return `<div class="etape ${e.type}"><strong>${avecNom && PIECES[e.piece] ? `<button data-piece="${e.piece}">${(C.pieces[e.piece] || PIECES[e.piece]).nom}</button>` : ''}${esc(avecNom && e.piece ? v.toLowerCase() : v || t)}</strong><small>${quand(e)}${e.type === 'compteur' ? sansTrace(e) : C.manque || C.fini && !C.km || !C.mesure ? '' : `, ${nb(C.compteur(e.le))} km au compteur`}</small>${t && v ? `<p>${esc(t)}</p>` : ''}${ecrire() ? `<button class="retirer" data-retirer="${e.id}" aria-label="Retirer cette ligne">${ico('croix')}</button>` : ''}</div>`; };
  /* Un vélo refait d'un coup : une seule ligne pour toutes ses pièces */
  const etapes = () => { const vus = new Set(); return C.journal.map(e => { const l = e.type === 'pose' && e.entre ? C.journal.filter(f => f.type === 'pose' && f.entre && f.le === e.le) : []; if (l.length < 6) return fait(e, true); if (vus.has(e.le)) return ''; vus.add(e.le); return `<div class="etape pose"><strong>${l.length} pièces changées</strong><small>${quand(e)}</small><p>${l.map(f => (C.pieces[f.piece] || PIECES[f.piece])?.nom).filter(Boolean).join(', ')}</p></div>`; }).join(''); };
  function carnet() {
    return `${ecrire() ? `<form data-form="note" class="note-libre"><textarea name="texte" rows="2" placeholder="Une note : révision, bruit bizarre, pression des pneus…" aria-label="Note" required></textarea><div class="actions"><input type="date" name="le" value="${aujourdhui()}" max="${aujourdhui()}" aria-label="Date" required><button class="fort">Noter</button></div></form>` : ''}
      <div class="journal">${etapes()}<div class="etape"><strong>Arrivée du vélo</strong><small>${arrivee()}</small></div></div>${!ecrire() ? '' : saisie === 'depuis' ? arriveeLe('Arrivée du vélo') : `${C.mesure ? '<button class="discret" data-saisie="compteur">Relever le compteur</button>' : ''}<button class="discret" data-saisie="depuis">${perso ? 'Modifier le vélo' : 'Corriger la date d’arrivée'}</button>${perso ? maCarte() : ''}`}${C.journal.length ? '' : '<p class="aide" style="margin-top:14px">Pour noter une pièce changée ou un graissage, touche la pièce sur le vélo.</p>'}`;
  }
  const manque = () => C.manque ? `<p class="manque">Kilomètres comptés à partir du ${jour(C.manque)}, première sortie enregistrée sur ce vélo.</p>` : '';
  /* À qui est le vélo, et de quoi ajouter quelqu'un */
  const cartes = () => { const l = garage(); return l.length || atelier || perso && commence() ? `<div class="qui" role="group" aria-label="Vélos">${[{ id: 'moi', nom: 'Moi' }, ...l].map(a => `<button data-qui="${esc(a.id)}" aria-pressed="${a.id === qui}">${esc(a.nom)}</button>`).join('')}${atelier || perso ? fichier('ami', ico('plus') + (l.length ? '' : 'Carte d’un ami'), l.length ? 'seul' : '', 'Ajouter la carte d’un ami') : ''}</div>` : ''; };
  const parti = v => `${esc(v.raison || 'parti')} ${v.fin.length === 4 ? 'en ' + v.fin : 'le ' + jour(v.fin)}`;
  const vide = () => velo.vierge && !C.confirme && !C.km; // ni vélo ni sortie
  function accueil() {
    const v = actuel(), tel = C.nu || !C.mesure ? v.depuis ? `Depuis ${arrivee()}<span>, ${v.fin ? parti(v) : v.modifie ? 'modifié ' + esc(v.modifie) : C.age.texte}</span>` : ' ' : '', fin = tel || C.fini && `Depuis ${C.depuis.slice(0, 4)}<span>, ${parti(v)}</span>`;
    pages.innerHTML = `<div class="tete"><h1>${esc(v.nom || 'Mon vélo')}${v.millesime ? ` <small title="Année du modèle">${esc(v.millesime)}</small>` : ''}</h1><p>${v.usage ? `<i class="usage">${esc(v.usage)}</i> ` : ''}${fin || (vide() ? '' : `${ecrire() ? `<button data-saisie="compteur" title="Relever le compteur">${nb(C.km)} km</button>` : `${nb(C.km)} km`}<span> en ${C.age.texte}</span>`)}</p></div>${cartes()}
      ${C.nu ? `<div class="corps">${liste()}</div>` : C.fini ? `<div class="corps"><p class="bilan">Arrivé ${C.annee ? 'en ' + C.annee : 'le ' + jour(C.depuis)}. ${C.km ? nb(C.km) + ' km roulés.' : 'Aucune sortie enregistrée sur ce vélo pour l’instant.'}</p>${liste()}</div>`
        : `<div class="onglets" role="tablist">${[['pieces', 'Pièces'], ['carnet', 'Carnet']].map(([k, n]) => `<button role="tab" data-onglet="${k}" aria-selected="${k === onglet}">${n}</button>`).join('')}</div><div class="corps">${saisie === 'compteur' ? relever() : ''}${onglet === 'carnet' ? carnet() : `${C.urgence.length || vide() || !C.mesure ? '' : '<p class="bilan">Tout est en forme</p>'}${manque()}${liste()}`}</div>`}`;
  }
  function echeance(p) {
    const { km, mois } = p.repere; if (p.ajout) return 'Pas d’échéance : il suffit de le garder chargé.'; if (!C.mesure && km && !mois) return `On change en moyenne vers ${nb(km)} km.`; if (p.usure === null) return 'Cette pièce n’a pas d’échéance. Surveille le jeu, les fissures et les bruits.';
    const rep = [km && nb(km) + ' km', mois && (mois % 12 ? mois + ' mois' : mois / 12 + (mois > 12 ? ' ans' : ' an'))].filter(Boolean).join(' ou '), depasse = [km && p.kmPose >= km && nb(p.kmPose - km) + ' km', mois && p.age.mois >= mois && (p.age.mois - mois ? p.age.mois - mois + ' mois' : 'peu')].filter(Boolean);
    if (p.usure >= 1) return `On change en moyenne vers ${rep}. Dépassé${depasse.length ? ' de ' + depasse.join(' et ') : ''} : à contrôler.`;
    return `On change en moyenne vers ${rep}.${!p.quand ? '' : p.quand - Date.now() > 3 * 3156e7 ? ' À ce rythme, rien à prévoir avant plusieurs années.' : ` À ce rythme, ce sera vers ${jour(p.quand, { month: 'long', year: 'numeric' })}.`}`;
  }
  function fiche() {
    const p = C.pieces[choisie], poser = p.change || 'Pièce changée';
    const forme = saisie === 'pose' ? `<form class="saisie" data-form="pose"><label>Changée le<input type="date" name="le" value="${aujourdhui()}" max="${aujourdhui()}" required></label><label>Modèle<input type="text" name="modele" value="${esc(p.modele)}" maxlength="80"></label><label>Note<input type="text" name="texte" placeholder="Prix, magasin, réglage…" maxlength="300"></label><div class="actions"><button class="fort">Enregistrer</button><button type="button" data-action="annuler">Annuler</button></div></form>`
      : saisie === 'soin' ? `<form class="saisie" data-form="soin"><label>Fait le<input type="date" name="le" value="${aujourdhui()}" max="${aujourdhui()}" required></label><label>Quoi<input type="text" name="texte" value="${esc(p.soin)}" maxlength="300" required></label><div class="actions"><button class="fort">Enregistrer</button><button type="button" data-action="annuler">Annuler</button></div></form>`
        : saisie === 'repere' ? `<form class="saisie" data-form="repere">${p.km && C.mesure ? `<label>Changer vers (km)<input type="number" name="km" value="${p.repere.km}" min="100" max="200000" step="100" required></label>` : ''}${p.mois ? `<label>Changer après (mois)<input type="number" name="mois" value="${p.repere.mois}" min="1" max="240" required></label>` : ''}<label>Modèle<input type="text" name="modele" value="${esc(p.modele)}" maxlength="80"></label><div class="actions"><button class="fort">Enregistrer</button><button type="button" data-action="annuler">Annuler</button></div></form>` : '';
    pages.innerHTML = `<div class="barre"><button data-action="retour">${ico('retour')}Pièces</button><span><button class="rond" data-voisine="-1" aria-label="Pièce précédente">${ico('retour')}</button> <button class="rond" data-voisine="1" aria-label="Pièce suivante">${ico('suite')}</button></span></div>
      <article class="fiche"><h2>${p.nom}</h2><p class="quand">${esc(p.modele) || 'Modèle non précisé'}</p>
      ${C.nu ? '' : `<div class="chiffres deux"><div><b>${p.age.texte}</b><span>${p.origine ? 'd’origine' : p.entre ? 'environ, depuis ' + jour(p.le, { month: 'long', year: 'numeric' }) : 'depuis le ' + jour(p.le, COURT)}</span></div>${!C.mesure ? '' : `<div><b>${C.fini && !C.km ? '?' : nb(p.kmPose)} km</b><span>${C.fini && !C.km ? 'aucune sortie enregistrée' : ''}${C.manque && p.le < C.manque ? 'depuis le ' + jour(C.manque, COURT) : C.fini && !C.km ? '' : 'roulés avec'}</span></div>`}</div>`}
      ${p.usure === null ? '' : `<div class="usure"><div class="jauge"><i class="${p.niveau}" style="width:${Math.min(100, p.usure * 100)}%"></i></div><p><b class="${p.niveau}">${NIVEAUX[p.niveau]}</b><span>${nb(Math.min(999, p.usure * 100))} % du repère</span></p></div>`}${C.fini ? '' : `<p class="note">${echeance(p)}</p>`}
      ${p.dernierSoin ? `<p class="note">Dernier entretien ${C.mesure ? `il y a ${nb(Math.max(0, C.km - C.compteur(p.dernierSoin.le)))} km` : 'le ' + jour(p.dernierSoin.le)} : ${esc(p.dernierSoin.texte.toLowerCase())}.</p>` : ''}
      ${ecrire() ? forme || `<div class="actions"><button class="fort" data-saisie="pose">${poser}</button><button data-saisie="soin">Entretien fait</button></div><button class="discret" data-saisie="repere">${p.usure === null ? 'Préciser le modèle' : 'Ajuster le repère ou le modèle'}</button>` : ''}
      <div class="journal">${p.faits.map(e => fait(e)).join('')}${p.ajout || C.nu ? '' : `<div class="etape"><strong>${p.origine ? 'Montée d’origine' : 'Pièce d’origine'}</strong><small>${arrivee()}</small>${p.origine || rang || C.velo.vierge || !PIECES[p.k].modele ? '' : `<p>${PIECES[p.k].modele}</p>`}</div>`}</div></article>`;
  }
  const dessiner = () => choisie ? fiche() : accueil();

  /* ---- Étiquettes : réparties au-dessus et au-dessous du vélo, reliées à leur pièce ----
     À l'ouverture, le vélo est seul, avec un point sur les pièces à prévoir. Ouvrir une famille montre les siennes ; le bouton « Étiquettes », toutes. */
  const boite = $('#etiquettes'), traits = $('#traits'), etiq = {}, lignes = {};
  function creerEtiquettes() {
    boite.innerHTML = ''; traits.innerHTML = ''; for (const k in etiq) { delete etiq[k]; delete lignes[k]; }
    for (const p of C.liste) {
      const b = document.createElement('button'); b.className = 'etiquette ' + p.niveau; b.dataset.piece = p.k; const sous = C.fini ? p.modele || (C.nu ? '' : 'D’origine') : p.age.texte; b.innerHTML = `<b>${p.court}</b><span>${esc(sous)}</span>${p.usure === null ? '' : `<i style="--u:${Math.min(100, p.usure * 100)}%"></i>`}`; b.setAttribute('aria-label', p.nom + (sous && ', ' + sous));
      b.onmouseenter = () => S?.survoler(p.k); b.onmouseleave = () => S?.survoler(null); b.onclick = () => ouvrir(p.k); boite.append(b); etiq[p.k] = b;
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'g'); l.innerHTML = '<path/><circle r="4"/>'; l.setAttribute('class', p.niveau); traits.append(l); lignes[p.k] = l;
    }
  }
  function ranger(calme) {
    document.body.classList.toggle('bouge', !calme); if (!calme) return;
    const [L, H] = S.taille(), { gauche: g, bas: dessous } = Panneau.place(), W = L - g, bas = large.matches ? $('#vues').getBoundingClientRect().top - 12 : H - dessous - 62, haut = large.matches ? 80 : 64, lw = large.matches ? 134 : 116, lh = 47;
    for (const k of CLES) { etiq[k].hidden = true; etiq[k].classList.remove('info'); lignes[k].style.display = 'none'; } const parRangee = Math.max(1, Math.floor((W - 16) / (lw + 8)));
    let vus = choisie ? [choisie] : CLES.filter(k => modes.etiquettes || PIECES[k].famille === famille); const place = parRangee * (large.matches || !modes.etiquettes && bas - haut > 290 ? 4 : 2); if (vus.length > place) { const tous = vus; vus = [...C.urgence.map(p => p.k), ...tous].filter((k, i, l) => l.indexOf(k) === i && tous.includes(k)).slice(0, place); } // sur un petit écran : les plus pressées
    const pts = vus.map(k => ({ k, p: S.ecran(k) })).sort((a, b) => a.p[1] - b.p[1]), moitie = !pts.length ? 0 : choisie ? (pts[0].p[1] > (bas + haut) / 2 ? 0 : 1) : Math.ceil(pts.length / 2);
    for (const [l, y0, sens] of [[pts.slice(0, moitie), haut, 1], [pts.slice(moitie), bas - lh, -1]]) {
      l.sort((a, b) => a.p[0] - b.p[0]); const n = Math.ceil(l.length / parRangee);
      for (let r = 0; r < n; r++) {
        const rang = l.filter((_, i) => i % n === r); let x = g + 8;
        const xs = rang.map(o => { const v = Math.max(x, o.p[0] - lw / 2); x = v + lw + 8; return v; }); let m = L - 8; for (let i = xs.length - 1; i >= 0; i--) { xs[i] = Math.min(xs[i], m - lw); m = xs[i] - 8; }
        rang.forEach((o, i) => { const y = y0 + sens * r * (lh + 12), e = etiq[o.k], t = lignes[o.k], cx = xs[i] + lw / 2, cy = sens > 0 ? y + lh : y; e.hidden = false; e.style.cssText = `left:${xs[i]}px;top:${y}px;width:${lw}px`; t.style.display = ''; t.firstChild.setAttribute('d', `M${cx} ${cy}V${cy + sens * 10}L${o.p[0]} ${o.p[1]}`); t.lastChild.setAttribute('cx', o.p[0]); t.lastChild.setAttribute('cy', o.p[1]); });
      }
    }
    if (choisie) return; const point = (k, trait) => { const [x, y] = S.ecran(k), t = lignes[k]; t.style.display = ''; t.firstChild.setAttribute('d', trait || 'M0 0'); t.lastChild.setAttribute('cx', x); t.lastChild.setAttribute('cy', y); return [x, y]; };
    for (const p of C.urgence) if (etiq[p.k].hidden) point(p.k);
    if (survolee && etiq[survolee]?.hidden) { // la pièce sous la souris se présente, juste à côté d'elle
      const [x, y] = point(survolee), sous = y - lh - 18 < haut, e = etiq[survolee]; e.hidden = false; e.classList.add('info'); e.style.cssText = `left:${Math.min(L - lw - 8, Math.max(g + 8, x - lw / 2))}px;top:${sous ? y + 18 : y - lh - 18}px;width:${lw}px`; point(survolee, `M${x} ${y}V${sous ? y + 18 : y - 18}`);
    }
  }
  const auRepere = (x, y, r) => CLES.filter(k => lignes[k].style.display !== 'none').map(k => { const [a, b] = S.ecran(k); return [Math.hypot(a - x, b - y), k]; }).filter(d => d[0] < r).sort((a, b) => a[0] - b[0])[0]?.[1];
  const survoler = k => { if (k === survolee) return; survolee = k; if (S?.calme && !choisie) ranger(true); };
  const deplier = f => { famille = f === famille ? null : f; if (famille && modes.etiquettes) $('[data-mode=etiquettes]').click(); accueil(); const b = pages.querySelector(`[data-famille=${f}]`); if (famille) b.parentNode.scrollIntoView({ block: 'nearest' }); b.focus({ preventScroll: true }); if (S) ranger(S.calme); };
  const modes = { etiquettes: false, eclate: false, usure: false, tourne: false }, couleurs = () => Object.fromEntries(C.liste.map(p => [p.k, COULEURS[p.niveau]]));
  $('#modes').onclick = e => { const b = e.target.closest('button'); if (!b || !S) return; const m = b.dataset.mode; modes[m] = !modes[m]; b.setAttribute('aria-pressed', modes[m]); if (m === 'etiquettes') choisie ? fermer() : ranger(S.calme); if (m === 'eclate') S.eclater(modes[m]); if (m === 'usure') S.usure(modes[m] ? couleurs() : null); if (m === 'tourne') S.pedaler(modes[m]); };

  /* ---- Changer de vélo : les autres dans l'ordre de la liste, puis le principal ; on s'arrête aux deux bouts ---- */
  const voisin = sens => { const n = flotte().length, i = (rang || n) + sens; return i < 1 || i > n ? null : i % n; };
  function garer() { document.body.classList.toggle('ancien', C.fini); document.querySelectorAll('.fleche').forEach(b => { const r = voisin(+b.dataset.velo), v = flotte()[r]; b.hidden = !v; if (v) b.title = v.nom, b.setAttribute('aria-label', 'Voir ' + v.nom); }); }
  function changer(sens) {
    const r = voisin(sens); if (r === null) return; if (choisie) fermer(); rang = r; amener(sens);
  }
  function basculer(q) { if (choisie) fermer(); qui = q; velo = q === 'moi' ? mien : amis.find(a => a.id === q).velo; rang = 0; amener(1); }
  function amener(sens) {
    onglet = 'pieces'; saisie = null; compter(); if (!C.liste.some(p => p.famille === famille)) famille = null; survolee = null; creerEtiquettes(); garer(); accueil(); pages.scrollTop = 0; if (!S) return;
    if (C.fini && modes.usure) $('[data-mode=usure]').click(); S.changer(actuel().modele3d, sens, actuel().sans); if (modes.usure) S.usure(couleurs()); ranger(S.still);
  }
  document.querySelectorAll('.fleche').forEach(b => { b.onclick = () => changer(+b.dataset.velo); });

  /* ---- Navigation ---- */
  function ouvrir(k) { if (!C.pieces[k]) return; Panneau.ouvrir(); document.body.classList.add('zoom'); if (!choisie) defile = pages.scrollTop; choisie = k; saisie = null; $('#carnet').classList.remove('grand'); history.replaceState(null, '', '#' + k); fiche(); pages.scrollTop = 0; S?.cadrer(k); if (S?.calme) ranger(true); }
  function fermer() { choisie = saisie = null; document.body.classList.remove('zoom'); history.replaceState(null, '', location.pathname + location.search); accueil(); pages.scrollTop = defile; S?.cadrer(null); if (S?.calme) ranger(true); }
  addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return; /* Alt + ← reste « page précédente » */ if (e.key === 'Escape' && choisie) fermer(); const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s && !choisie) changer(s); });
  let sur = [0, '']; pages.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
    if (q.onglet) { onglet = q.onglet; saisie = null; accueil(); pages.scrollTop = 0; pages.querySelector(`[data-onglet=${onglet}]`).focus({ preventScroll: true }); }
    else if (q.qui) { if (q.qui !== qui) basculer(q.qui); pages.querySelector(`[data-qui="${CSS.escape(qui)}"]`)?.focus({ preventScroll: true }); }
    else if (q.famille) deplier(q.famille); else if (q.piece) ouvrir(q.piece); else if (q.voisine) ouvrir(CLES[(CLES.indexOf(choisie) + +q.voisine + CLES.length) % CLES.length]);
    else if (q.saisie) { saisie = q.saisie; dessiner(); pages.querySelector('.saisie, .carte-question').scrollIntoView({ block: 'nearest' }); }
    else if (q.retirer) { if (Date.now() - sur[0] > 4000 || sur[1] !== q.retirer) { sur = [Date.now(), q.retirer]; return dire('Touche encore une fois pour retirer cette ligne'); } noter({ retirer: q.retirer }, 'Ligne retirée'); }
    else if (q.action === 'retour') fermer(); else if (q.action === 'annuler') { saisie = null; dessiner(); }
  };

  /* Passer sur une ligne du panneau montre où est la pièce */
  const montrer = k => { S?.survoler(k); survoler(k); };
  pages.onpointerover = e => { if (e.pointerType === 'mouse') montrer(!choisie && e.target.closest('.piece')?.dataset.piece || null); }; pages.onpointerleave = () => montrer(null);

  /* ---- Noter ---- */
  const api = async (verbe, chemin, corps) => { const r = await fetch('api/' + chemin, { method: verbe, body: corps, headers: { 'X-Atelier': '1' } }), j = await r.json(); if (!r.ok) throw new Error(j.erreur === 'Demande inconnue' ? 'Le serveur tourne encore dans son ancienne version. Arrête-le puis relance « python3 atelier.py »' : j.erreur); return j; };
  async function noter(m, mot) {
    const avant = actuel().modele3d; try { mien = velo = perso ? await Carnets.noterVelo(m, Entretien.vierge(), rang) : await api('POST', rang ? 'velo/' + rang : 'velo', JSON.stringify(m)); } catch (e) { return dire(esc(e.message), 7000); }
    compter(); saisie = null; dessiner(); creerEtiquettes(); if (S) { if (actuel().modele3d !== avant) S.changer(actuel().modele3d, 1, actuel().sans); if (modes.usure) S.usure(couleurs()); ranger(S.calme); } dire(mot, 1800);
  }
  pages.onsubmit = e => {
    e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), le = v.le === aujourdhui() ? local() : v.le, k = choisie, quoi = f.dataset.form; // aujourd'hui : l'heure compte, la sortie du matin ne s'ajoute pas à la pièce du soir
    if (quoi === 'depuis') noter({ depuis: $('#depuis').value, ...(perso && { nom: v.nom, modele3d: v.modele3d }) }, 'C’est noté');
    if (quoi === 'note') noter({ ajouter: { le, type: 'note', texte: v.texte } }, 'C’est noté');
    if (quoi === 'compteur') { // un relevé par jour : le nouveau remplace l'ancien. Un jour passé, il vaut pour toute la journée
      const km = +v.km, quand = v.le === aujourdhui() ? le : v.le + 'T23:59', autres = C.releves.filter(r => r.le.slice(0, 10) !== v.le), avant = autres.filter(r => r.le < quand).pop(), apres = autres.find(r => r.le > quand), base = avant?.km || 0, sorties = C.traces(avant?.le || C.depuis, quand);
      if (km < base) return dire(`Le ${jour(avant.le)}, le compteur était déjà à ${nb(base, 1)} km`, 6000); if (apres && km > apres.km) return dire(`Le ${jour(apres.le)}, le compteur n’était qu’à ${nb(apres.km, 1)} km`, 6000);
      if (km - base < sorties * .9) return dire(`Avec tes sorties, le vélo a déjà ${nb(base + sorties)} km à cette date`, 6000);
      noter({ ajouter: { le: quand, type: 'compteur', km }, retirer: C.journal.find(e => e.type === 'compteur' && e.le.slice(0, 10) === v.le)?.id }, 'Compteur à jour');
    }
    if (quoi === 'soin') noter({ ajouter: { le, type: 'soin', piece: k, texte: v.texte } }, 'Entretien noté');
    if (quoi === 'pose') { // le modèle est écrit dans la ligne du carnet, pour ne pas le perdre au changement suivant ; une pose plus ancienne que l'actuelle complète l'histoire sans toucher à la pièce montée
      const p = C.pieces[k], actuelle = p.origine || le >= p.le, texte = [v.modele, v.texte].map(t => t.trim()).filter(Boolean).join(', ');
      noter({ ajouter: { le, type: 'pose', piece: k, texte }, ...(actuelle && { modeles: { [k]: v.modele } }) }, actuelle ? C.mesure ? 'Pièce neuve, compteur à zéro' : 'Pièce neuve' : 'Ajouté à l’histoire de la pièce');
    }
    if (quoi === 'repere') noter({ modeles: { [k]: v.modele }, ...(v.km || v.mois ? { reperes: { [k]: { ...(v.km && { km: +v.km }), ...(v.mois && { mois: +v.mois }) } } } : {}) }, 'C’est noté');
  };

  /* ---- Ouvrir un fichier : le même que sur la carte ---- */
  async function recevoir(f, aqui) {
    const r = await Carnets.recevoir(f, perso, Carnets.demander($('#partage')), aqui); if (!r) return; if (r.propre) return dire('C’est ton propre fichier');
    if (r.moi) { [miennes, mien, amis] = [await Carnets.miennes(), await Carnets.velo() || Entretien.vierge(), await Carnets.amis()]; basculer('moi'); return dire(`<span><b>${esc(velo.nom)}</b>${nb(C.km)} km</span>`); }
    amis = r.amis; if (r.carte.velo) basculer(r.ami); else { dessiner(); dire(`Pas de vélo dans la carte de ${esc(r.carte.nom)}`); }
  }
  const deposer = (l, aqui) => { for (const f of l) recevoir(f, aqui).catch(e => dire(esc(e.message), 6500)); };
  document.addEventListener('change', e => { if (e.target.type === 'file' && e.target.files.length) { deposer(e.target.files, e.target.dataset.aqui); e.target.value = ''; } });
  for (const ev of ['dragover', 'drop']) addEventListener(ev, e => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); if (ev === 'drop') deposer(e.dataTransfer.files); });

  /* ---- Démarrage ---- */
  function installer() { compter(); creerEtiquettes(); garer(); if (C.pieces[location.hash.slice(1)]) { choisie = location.hash.slice(1); Panneau.ouvrir(); document.body.classList.add('zoom'); } dessiner(); }
  if (publie) installer(); const serveur = location.protocol.startsWith('http') && ['localhost', '127.0.0.1'].includes(location.hostname) ? api('GET', 'atelier').then(r => r.atelier, () => false) : Promise.resolve(false);
  const debut = Promise.all([serveur, Carnets.amis().catch(() => []), publie ? 0 : Carnets.miennes().catch(() => []), publie ? 0 : Carnets.velo().catch(() => null)]).then(([v, a, m, w]) => {
    atelier = v; amis = a; perso = !v && !publie; if (perso) { miennes = m; mien = velo = w || Entretien.vierge(); } publie ? dessiner() : installer();
  });
  const marges = () => { const { gauche, bas } = Panneau.place(); return large.matches ? { gauche, haut: 130, bas: 150 } : { gauche, haut: 40, bas }; };
  const demarrer = () => { try { S = window.scene3d = Scene.creer($('#scene'), actuel().modele3d, actuel().sans); S.marges(marges()); S.touche(ouvrir); S.reperes(auRepere); S.quandSurvol(survoler); S.quandCalme(ranger); if (choisie) S.cadrer(choisie); addEventListener('resize', () => { S.marges(marges()); ranger(S.calme); }); Panneau.quand(() => S.marges(marges(), true)); } catch (e) { console.warn('Pas de 3D', e); document.body.classList.add('sans-3d'); } };
  (document.fonts?.load ? Promise.race([Promise.all([document.fonts.load('700 100px Caveat'), document.fonts.load('800 60px Nunito')]), new Promise(r => setTimeout(r, 4000))]) : Promise.resolve()).catch(() => { }).then(() => debut).then(demarrer); // l'enseigne et les logos sont dessinés avec ces polices
})();
