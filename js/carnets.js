/* Les carnets gardés dans ce navigateur : le mien quand le site tourne sans atelier.py, et ceux des amis.
   Rien n'est envoyé : une carte se partage par un fichier, qui sert aussi de sauvegarde. */
const Carnets = (() => {
  const memoire = new Map(); let bdd = null, durable = true;
  /* Une seule boîte clé-valeur. Si le navigateur refuse de garder (navigation privée), on continue en mémoire. */
  const ouvrir = () => bdd ??= new Promise((ok, non) => { const r = indexedDB.open('carnets', 1); r.onupgradeneeded = () => r.result.createObjectStore('boite'); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
  async function boite(mode, f) {
    let b = null, v; try { b = await ouvrir(); } catch (e) { if (durable) console.warn('Rien ne sera gardé', e); durable = false; }
    if (b) return new Promise((ok, non) => { const t = b.transaction('boite', mode); f(t.objectStore('boite'), x => v = x); t.oncomplete = () => ok(v); t.onabort = () => non(new Error('Ce navigateur n’a plus de place')); });
    f({ get: k => { const r = { result: memoire.get(k) }; queueMicrotask(() => r.onsuccess()); return r; }, put: (x, k) => memoire.set(k, x), delete: k => memoire.delete(k) }, x => v = x); await 0; return v;
  }
  const lire = k => boite('readonly', (b, rend) => { const r = b.get(k); r.onsuccess = () => rend(r.result); });
  /* Lit, transforme et range d'un seul tenant : deux onglets ne peuvent pas s'écraser */
  const changer = (k, f) => boite('readwrite', (b, rend) => { const r = b.get(k); r.onsuccess = () => { const v = f(r.result); rend(v); v === undefined ? b.delete(k) : b.put(v, k); }; });

  const alea = () => [...crypto.getRandomValues(new Uint8Array(9))].map(o => o.toString(36).padStart(2, '0')).join('').slice(0, 16);
  /* id : reconnaît ma carte chez les amis quand je la renvoie */
  const reglages = async m => { const v = await changer('reglages', r => ({ id: alea(), nom: '', ...r, ...m })); return v; };

  /* ---- Mes sorties ---- */
  const minutes = s => Date.parse(s.date + 'Z') / 6e4, pareilles = (a, b) => a.id === b.id || Math.abs(minutes(a) - minutes(b)) < 3 && Math.abs(a.km - b.km) < Math.max(1, a.km * .1);
  const tri = l => l.sort((a, b) => a.date < b.date ? 1 : -1);
  const miennes = async () => (await lire('miennes')) || [];
  async function ajouter(nouvelles) {
    let n = 0; await changer('miennes', l => { l ||= []; n = 0; for (const s of nouvelles) if (!l.some(a => pareilles(a, s))) { l.push(s); n++; } return tri(l); });
    navigator.storage?.persist?.().catch(() => {}); return n; // demande au navigateur de ne pas faire le ménage ici
  }
  const modifier = async (id, m) => { let s; await changer('miennes', l => { s = l.find(s => s.id === id); if ('nom' in m) s.nom = String(m.nom).trim().slice(0, 80); if ('note' in m) s.note = String(m.note).trim().slice(0, 4000); s.maj = new Date().toISOString(); return l; }); return s; };
  /* Rouvrir sa carte : les noms et les notes changés depuis arrivent aussi, le plus récent l'emporte */
  async function actualiser(recues) {
    let n = 0; await changer('miennes', l => { l ||= []; n = 0; for (const s of recues) {
      const a = l.find(a => a.id === s.id) || l.find(a => pareilles(a, s)); if (!a || (s.maj || '') < (a.maj || '')) continue; const remarque = s.note || (s.maj ? '' : a.note || '');
      if (a.nom !== s.nom || (a.note || '') !== remarque) { a.nom = s.nom; a.note = remarque; n++; } if (s.maj) a.maj = s.maj;
    } return l; }); return n;
  }
  const retirer = id => changer('miennes', l => l.filter(s => s.id !== id));

  /* ---- Mon vélo : mêmes règles que noter_velo dans atelier.py ---- */
  const velo = () => lire('velo');
  /* rang : 0 pour le vélo principal, sinon sa place dans « autres », à partir de 1 */
  const noterVelo = (m, vierge, rang = 0) => changer('velo', tout => {
    tout ||= vierge; let v = { journal: [], modeles: {}, reperes: {}, ...(rang ? tout.autres[rang - 1] : tout) }; const mot = (t, n) => String(t ?? '').trim().slice(0, n);
    if (m.depuis) v.depuis = m.depuis; if ('nom' in m) v.nom = mot(m.nom, 40) || 'Mon vélo'; if (m.modele3d) v.modele3d = m.modele3d;
    if (m.ajouter) v.journal = [...v.journal, { ...m.ajouter, id: alea().slice(0, 10), texte: mot(m.ajouter.texte, 500) }]; if (m.retirer) v.journal = v.journal.filter(e => e.id !== m.retirer);
    for (const k in m.modeles) v.modeles = { ...v.modeles, [k]: mot(m.modeles[k], 80) }; for (const k in m.reperes) v.reperes = { ...v.reperes, [k]: { ...v.reperes[k], ...m.reperes[k] } };
    v.journal.sort((a, b) => a.le < b.le ? 1 : -1); if (rang) v = { ...tout, autres: tout.autres.map((a, i) => i === rang - 1 ? v : a) }; v.maj = new Date().toISOString(); return v;
  });

  /* ---- Les amis ---- */
  const amis = async () => ((await lire('amis')) || []);
  const poserAmi = c => changer('amis', l => { l ||= []; const a = l.find(a => a.id === c.id); if (a) Object.assign(a, c); else { let rang = 1; while (l.some(a => a.rang === rang)) rang++; l.push({ ...c, rang }); } return l; });
  const retirerAmi = id => changer('amis', l => l.filter(a => a.id !== id));

  /* ---- Le fichier ---- */
  async function fichier(sorties, monVelo) {
    const { id, nom } = await reglages(), v = { carteVelo: 1, id, nom: nom || 'moi', le: new Date().toISOString().slice(0, 10), ...(monVelo && { velo: monVelo }), sorties: sorties.map(s => ({ ...s, photos: [] })) };
    const f = v.nom.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'velo';
    return new File([JSON.stringify(v)], `carte-${f}.json`, { type: 'application/json' });
  }
  /* Un fichier reçu n'est jamais cru sur parole : on ne garde que ce qu'on attend, au bon format */
  const estJour = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/.test(d) && !isNaN(Date.parse(d)), estPiece = k => /^[a-z_]{2,20}$/.test(k), arrivee = d => estJour(d) ? d.slice(0, 10) : /^(19|20)\d\d$/.test(d) ? d : null; // une arrivée ou une fin peut n'être qu'une année
  function verifierVelo(v, ancien) {
    if (!v || typeof v !== 'object') return null; const mot = (t, n) => String(t ?? '').trim().slice(0, n), liste = l => Array.isArray(l) ? l.slice(0, 5000) : [], nb = x => Number.isFinite(+x) && +x > 0 ? Math.min(2e5, +x) : 0, objet = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => estPiece(k)).map(([k, x]) => [k, f(x)]));
    return {
      nom: mot(v.nom, 40) || 'Mon vélo', usage: mot(v.usage, 20), millesime: mot(v.millesime, 10), modele3d: Object.keys(Entretien.MODELES).includes(v.modele3d) ? v.modele3d : 'urs', depuis: arrivee(v.depuis), sans: liste(v.sans).filter(estPiece), modeles: objet(v.modeles, t => mot(t, 80)),
      reperes: objet(v.reperes, r => ({ ...(nb(r?.km) && { km: nb(r.km) }), ...(nb(r?.mois) && { mois: nb(r.mois) }) })), ...(v.vierge && { vierge: true }),
      journal: liste(v.journal).filter(e => e && estJour(e.le) && ['pose', 'soin', 'note', 'compteur'].includes(e.type) && (e.type === 'compteur' ? nb(e.km) : e.piece ? estPiece(e.piece) : e.type === 'note')).map(e => ({ id: mot(e.id, 40).replace(/[^\w-]/g, ''), le: e.le, type: e.type, ...(e.type === 'compteur' ? { km: nb(e.km) } : e.piece && { piece: e.piece }), texte: mot(e.texte, 500), ...(liste(e.entre).length === 2 && e.entre.every(estJour) && { entre: e.entre }) })),
      sans_trace: liste(v.sans_trace).filter(s => s && estJour(s.date)).map(s => ({ date: s.date, km: nb(s.km) })), maj: mot(v.maj, 30),
      ...(ancien ? { ...(arrivee(v.fin) && { fin: arrivee(v.fin) }), raison: mot(v.raison, 40), modifie: mot(v.modifie, 20), ...(v.usure === false && { usure: false }) } : { autres: liste(v.autres).slice(0, 8).filter(a => a && (arrivee(a.depuis) || a.nom)).map(a => verifierVelo(a, true)) })
    };
  }
  function verifier(texte) {
    let v; try { v = JSON.parse(texte); } catch {} if (v?.carteVelo !== 1 || !Array.isArray(v.sorties) || typeof v.id !== 'string') throw new Error('Ce fichier n’est pas une carte');
    const mot = (t, n) => String(t ?? '').trim().slice(0, n), nb = x => Number.isFinite(+x) ? Math.max(0, +x) : 0, code = t => typeof t === 'string' && /^[?-~]+$/.test(t);
    const sorties = v.sorties.flatMap(s => {
      if (!s || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s.date) || isNaN(Date.parse(s.date)) || !/^[\w-]{1,40}$/.test(s.id) || !code(s.lat) || !code(s.lon)) return [];
      const o = { id: s.id, nom: mot(s.nom, 80) || 'Sortie', date: s.date, km: nb(s.km), dplus: nb(s.dplus), duree: nb(s.duree), photos: [], lat: s.lat, lon: s.lon, ...(s.note && { note: mot(s.note, 4000) }), ...(s.maj && { maj: mot(s.maj, 30) }), ...(code(s.alt) && { alt: s.alt }) }, p = Geo.preparer(o);
      return p.c.length > 1 && p.boite[0] >= -180 && p.boite[2] <= 180 && p.boite[1] >= -85 && p.boite[3] <= 85 && p.c.every(q => Number.isFinite(q[0] + q[1])) && (!p.alt || p.alt.length === p.c.length) ? [o] : [];
    });
    if (!sorties.length) throw new Error('Cette carte est vide');
    return { id: v.id.replace(/[^\w-]/g, '').slice(0, 40).replace(/^(moi|tous)?$/, 'ami'), nom: mot(v.nom, 24) || 'Ami', le: /^\d{4}-\d\d-\d\d$/.test(v.le) ? v.le : '', velo: verifierVelo(v.velo), sorties: tri(sorties) };
  }
  /* Ouvre un fichier, depuis la carte ou l'atelier. Rend { moi, ajoutees }, { ami } ou null si on renonce.
     aqui : 'moi' ou 'ami', dit par le bouton. Un fichier glissé ne le dit pas : on demande si mon carnet est vide.
     Mon carnet : les sorties s'ajoutent, celles que j'ai renommées suivent, et le vélo noté le plus récemment l'emporte. */
  async function recevoir(f, perso, demander, aqui) {
    const c = verifier(await f.text()), r = await reglages(), la = await amis(), mienne = c.id === r.id || perso && (aqui ? aqui === 'moi' : !(await miennes()).length && !la.some(a => a.id === c.id) && await demander(c));
    if (mienne === null) return null; if (mienne && !perso) return { propre: true };
    if (!mienne) return { ami: c.id, carte: c, amis: await poserAmi(c) };
    if (la.some(a => a.id === c.id)) await retirerAmi(c.id); // rangée par erreur chez les amis
    await reglages({ id: c.id, nom: c.nom }); if (c.velo) await changer('velo', v => v && (v.maj || '') > c.velo.maj ? v : c.velo); return { moi: true, changees: await actualiser(c.sorties), ajoutees: await ajouter(c.sorties) };
  }
  /* « C'est la mienne » ou « celle d'un ami » */
  const demander = dialogue => c => new Promise(ok => {
    const nom = document.createElement('i'); nom.textContent = c.nom; let v = null;
    dialogue.innerHTML = `<div class="barre"><h2>Carte : ${nom.innerHTML}</h2></div><p class="aide">${c.sorties.length} sortie${c.sorties.length > 1 ? 's' : ''}${c.le ? ', le ' + new Date(c.le + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</p><button class="fort large" data-reponse="1">C’est la mienne</button><button class="large" data-reponse="0">C’est celle d’un ami</button>`;
    dialogue.querySelectorAll('[data-reponse]').forEach(b => b.onclick = () => { v = b.dataset.reponse === '1'; dialogue.close(); }); dialogue.addEventListener('close', () => ok(v), { once: true }); dialogue.showModal();
  });
  return { velo, noterVelo, recevoir, demander, reglages, miennes, ajouter, modifier, retirer, amis, poserAmi, retirerAmi, fichier, verifier, get durable() { return durable; } };
})();
