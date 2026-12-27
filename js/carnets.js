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
  const modifier = async (id, m) => { let s; await changer('miennes', l => { s = l.find(s => s.id === id); if ('nom' in m) s.nom = String(m.nom).trim().slice(0, 80); if ('note' in m) s.note = String(m.note).trim().slice(0, 4000); return l; }); return s; };
  const retirer = id => changer('miennes', l => l.filter(s => s.id !== id));

  /* ---- Les amis ---- */
  const amis = async () => ((await lire('amis')) || []);
  const poserAmi = c => changer('amis', l => { l ||= []; const a = l.find(a => a.id === c.id); if (a) Object.assign(a, c); else { let rang = 1; while (l.some(a => a.rang === rang)) rang++; l.push({ ...c, rang }); } return l; });
  const retirerAmi = id => changer('amis', l => l.filter(a => a.id !== id));

  /* ---- Le fichier ---- */
  async function fichier(sorties) {
    const { id, nom } = await reglages(), v = { carteVelo: 1, id, nom: nom || 'moi', le: new Date().toISOString().slice(0, 10), sorties: sorties.map(s => ({ ...s, photos: [] })) };
    const f = v.nom.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'velo';
    return new File([JSON.stringify(v)], `carte-${f}.json`, { type: 'application/json' });
  }
  /* Un fichier reçu n'est jamais cru sur parole : on ne garde que ce qu'on attend, au bon format */
  function verifier(texte) {
    let v; try { v = JSON.parse(texte); } catch {} if (v?.carteVelo !== 1 || !Array.isArray(v.sorties) || typeof v.id !== 'string') throw new Error('Ce fichier n’est pas une carte');
    const mot = (t, n) => String(t ?? '').trim().slice(0, n), nb = x => Number.isFinite(+x) ? Math.max(0, +x) : 0, code = t => typeof t === 'string' && /^[?-~]+$/.test(t);
    const sorties = v.sorties.flatMap(s => {
      if (!s || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s.date) || isNaN(Date.parse(s.date)) || !/^[\w-]{1,40}$/.test(s.id) || !code(s.lat) || !code(s.lon)) return [];
      const o = { id: s.id, nom: mot(s.nom, 80) || 'Sortie', date: s.date, km: nb(s.km), dplus: nb(s.dplus), duree: nb(s.duree), photos: [], lat: s.lat, lon: s.lon, ...(s.note && { note: mot(s.note, 4000) }), ...(code(s.alt) && { alt: s.alt }) }, p = Geo.preparer(o);
      return p.c.length > 1 && p.boite[0] >= -180 && p.boite[2] <= 180 && p.boite[1] >= -85 && p.boite[3] <= 85 && p.c.every(q => Number.isFinite(q[0] + q[1])) && (!p.alt || p.alt.length === p.c.length) ? [o] : [];
    });
    if (!sorties.length) throw new Error('Cette carte est vide');
    return { id: v.id.replace(/[^\w-]/g, '').slice(0, 40).replace(/^(moi|tous)?$/, 'ami'), nom: mot(v.nom, 24) || 'Ami', le: /^\d{4}-\d\d-\d\d$/.test(v.le) ? v.le : '', sorties: tri(sorties) };
  }
  return { reglages, miennes, ajouter, modifier, retirer, amis, poserAmi, retirerAmi, fichier, verifier, get durable() { return durable; } };
})();
