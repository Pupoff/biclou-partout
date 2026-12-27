/* Le panneau se replie, sur la carte comme dans l'atelier : le choix est retenu et vaut pour les deux pages.
   Sur téléphone, toucher la poignée le replie ou le rouvre, la glisser vers le haut l'agrandit. */
const Panneau = (() => {
  const $ = s => document.querySelector(s), carnet = $('#carnet'), pages = $('#pages'), bouton = $('#replier'), poignee = $('#poignee'), large = matchMedia('(min-width:761px)'), abonnes = [];
  let replie = false; try { replie = localStorage.getItem('panneau') === 'replie'; } catch {}
  function dessiner() {
    document.body.classList.toggle('replie', replie); if (replie) { carnet.classList.remove('grand'); pages.scrollTop = 0; } pages.inert = replie;
    for (const b of [bouton, poignee]) { b.setAttribute('aria-expanded', !replie); b.setAttribute('aria-label', replie ? 'Ouvrir le panneau' : 'Replier le panneau'); }
  }
  function replier(v, retenir) { if (v === replie) return; replie = v; if (retenir) try { localStorage.setItem('panneau', v ? 'replie' : 'ouvert'); } catch {} dessiner(); abonnes.forEach(f => f()); }
  bouton.onclick = () => replier(!replie, true);
  let depart = 0, glisse = false;
  poignee.onpointerdown = e => { depart = e.clientY; glisse = false; poignee.setPointerCapture(e.pointerId); };
  poignee.onpointerup = e => { const d = e.clientY - depart; if (Math.abs(d) < 20) return; glisse = true; if (d < 0) replie ? replier(false, true) : carnet.classList.add('grand'); else carnet.classList.contains('grand') ? carnet.classList.remove('grand') : replier(true, true); };
  poignee.onclick = e => { e.stopPropagation(); if (!glisse) carnet.classList.contains('grand') ? carnet.classList.remove('grand') : replier(!replie, true); };
  carnet.addEventListener('click', () => { if (replie) replier(false, true); }); // sur téléphone, le titre reste visible : le toucher rouvre
  dessiner(); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('pret'))); // pas de glissement à l'arrivée sur la page
  return {
    ouvrir: () => replier(false), quand: f => abonnes.push(f),
    /* La place qu'il prend : à gauche sur grand écran, en bas sur téléphone */
    place: () => large.matches ? { gauche: replie ? 0 : 396, bas: 0 } : { gauche: 0, bas: replie ? 72 : innerHeight * .44 }
  };
})();
