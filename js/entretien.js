/* Le carnet d'entretien : l'âge et l'usure de chaque pièce, calculés à partir des sorties et de ce qui a été noté.
   Rien d'autre n'est enregistré que des faits : data/velo.js contient la date d'arrivée du vélo et la liste des interventions. */
const Entretien = (() => {
  /* modele : la pièce montée d'origine sur le BMC. km, mois : au bout de combien on change en moyenne. Ce sont des repères, modifiables pièce par pièce dans l'atelier. */
  const FAMILLES = { transmission: 'Transmission', freins: 'Freins', roues: 'Roues', poste: 'Poste de pilotage', cadre: 'Cadre', accessoires: 'Accessoires' };
  const PIECES = {
    chaine: { nom: 'Chaîne', famille: 'transmission', modele: 'Shimano HG601, 11 vitesses', km: 3000, soin: 'Nettoyée et graissée' },
    cassette: { nom: 'Cassette', famille: 'transmission', modele: 'Shimano SLX, 11-42', km: 9000, soin: 'Nettoyée' },
    plateau: { nom: 'Plateau', famille: 'transmission', modele: 'Shimano GRX, 40 dents', km: 15000, soin: 'Resserré' },
    derailleur: { nom: 'Dérailleur', famille: 'transmission', modele: 'Shimano GRX 800', km: 15000, soin: 'Réglé' },
    cable: { nom: 'Câble et gaine', famille: 'transmission', modele: 'Câble de dérailleur', km: 5000, mois: 24, soin: 'Tension réglée' },
    boitier: { nom: 'Boîtier', famille: 'transmission', modele: 'Pressfit PF86', km: 10000, soin: 'Graissé' },
    pedales: { nom: 'Pédales', famille: 'transmission', modele: '', soin: 'Graissées' },
    plaq_av: { nom: 'Plaquettes avant', court: 'Plaquettes AV', famille: 'freins', modele: 'Shimano GRX', km: 3000, soin: 'Nettoyées' },
    plaq_ar: { nom: 'Plaquettes arrière', court: 'Plaquettes AR', famille: 'freins', modele: 'Shimano GRX', km: 3000, soin: 'Nettoyées' },
    disques: { nom: 'Disques', famille: 'freins', modele: 'Shimano SM-RT64, 160 mm', km: 12000, soin: 'Nettoyés' },
    liquide: { nom: 'Liquide de frein', famille: 'freins', modele: 'Huile minérale Shimano', mois: 24, change: 'Purge faite', soin: 'Vérifié' },
    pneu_av: { nom: 'Pneu avant', famille: 'roues', modele: 'WTB Riddler, 700 × 45', km: 6000, soin: 'Préventif remis' },
    pneu_ar: { nom: 'Pneu arrière', famille: 'roues', modele: 'WTB Riddler, 700 × 45', km: 4000, soin: 'Préventif remis' },
    roue_av: { nom: 'Roue avant', famille: 'roues', modele: 'PRD23, moyeu CL-712', km: 20000, soin: 'Dévoilée' },
    roue_ar: { nom: 'Roue arrière', famille: 'roues', modele: 'PRD23, moyeu RXC-1425', km: 20000, soin: 'Dévoilée' },
    guidoline: { nom: 'Guidoline', famille: 'poste', modele: '', km: 8000, mois: 24, soin: 'Nettoyée' },
    leviers: { nom: 'Leviers', famille: 'poste', modele: 'Shimano GRX 800', soin: 'Réglés' },
    cintre: { nom: 'Cintre et potence', court: 'Cintre', famille: 'poste', modele: 'BMC RAB et MSM02, 70 mm', soin: 'Couple vérifié' },
    selle: { nom: 'Selle', famille: 'poste', modele: 'Selle Italia', soin: 'Réglée' },
    tige: { nom: 'Tige de selle', famille: 'poste', modele: 'BMC RSP03, 27,2 mm', soin: 'Graissée' },
    direction: { nom: 'Jeu de direction', court: 'Direction', famille: 'cadre', modele: '', km: 10000, mois: 36, soin: 'Graissé' },
    cadre: { nom: 'Cadre', famille: 'cadre', modele: 'URS AL, aluminium', soin: 'Inspecté' },
    fourche: { nom: 'Fourche', famille: 'cadre', modele: 'URS, carbone', soin: 'Inspectée' },
    varia: { nom: 'Garmin Varia', famille: 'accessoires', modele: 'RTL515', change: 'Radar remplacé', ajout: true, soin: 'Batterie rechargée' }
  };
  /* Les vélos qui existent en 3D : ce que chacun n'a pas, et ce qui y porte un autre nom */
  const PATINS = { plaq_av: { nom: 'Patins avant', court: 'Patins AV', soin: 'Nettoyés' }, plaq_ar: { nom: 'Patins arrière', court: 'Patins AR', soin: 'Nettoyés' } };
  const MODELES = {
    urs: { nom: 'BMC URS' }, triban: { nom: 'Triban GRVL' }, bianchi: { nom: 'Bianchi Mega Pro L', sans: ['disques', 'liquide', 'varia'], pieces: PATINS },
    rockrider: { nom: 'Rockrider 5.1', sans: ['disques', 'liquide', 'varia'], pieces: { ...PATINS, guidoline: { nom: 'Poignées' } } }, sunn: { nom: 'Sunn Maxe', sans: ['varia'] },
    peugeot: { nom: 'Peugeot Performance 5000', sans: ['disques', 'liquide', 'varia'], pieces: PATINS }
  };
  const JOUR = 864e5, MOIS = 30.44, date = d => new Date(d.length < 11 ? d + 'T00:00' : d);
  const pl = (n, mot) => `${n} ${mot}${n > 1 && !mot.endsWith('s') ? 's' : ''}`;

  /* velo : contenu de data/velo.js, ou un de ses autres vélos (avec une date de fin : ses compteurs s'arrêtent ce jour-là) ; sorties : [{date, km}]
     depuis et fin peuvent n'être qu'une année. second : un vélo gardé à côté du principal. Les sorties ne disent pas lequel roulait : ses kilomètres restent inconnus, seul l'âge compte */
  function creer(velo, sorties, maintenant = new Date()) {
    velo = { depuis: null, journal: [], modeles: {}, reperes: {}, ...velo }; const propre = MODELES[velo.modele3d] || {}, absent = [...(velo.sans || []), ...(propre.sans || [])]; const fini = !!velo.fin; if (fini) { if (velo.fin.length === 4) velo.fin += '-12-31'; maintenant = date(velo.fin); sorties = sorties.filter(s => s.date.slice(0, 10) <= velo.fin); } sorties = [...sorties].sort((a, b) => a.date < b.date ? -1 : 1);
    const annee = /^\d{4}$/.test(velo.depuis) ? velo.depuis : null; if (annee) velo.depuis = annee + '-01-01';
    const depuis = velo.depuis || sorties[0]?.date.slice(0, 10) || maintenant.toISOString().slice(0, 10), journal = [...velo.journal].sort((a, b) => a.le < b.le ? 1 : a.le > b.le ? -1 : 0);
    const traces = (a, b = '9') => sorties.reduce((t, s) => s.date >= a && s.date < b ? t + s.km : t, 0);
    /* Les relevés du compteur : entre deux relevés, ce que les sorties n'expliquent pas (trajets sans GPS) est réparti jour par jour, et chaque pièce en prend sa part.
       Après le dernier, on ajoute les sorties. Un relevé est un total, pas un ajout : une sortie importée en retard ne compte donc jamais deux fois. */
    const releves = [], tranches = []; let vu = { le: depuis, km: 0 };
    for (const r of journal.filter(e => e.type === 'compteur' && e.km > 0).reverse()) {
      if (r.le <= vu.le || r.km < vu.km) continue; const a = vu.le, km = r.km - vu.km, connu = traces(a, r.le), plus = Math.max(0, km - connu), ta = +date(a), tb = +date(r.le);
      tranches.push({ a, b: r.le, ta, tb, taux: plus / (tb - ta), part: connu > km ? km / connu : 1 }); releves.push({ ...r, plus }); vu = r;
    }
    const pese = sorties.map(s => ({ date: s.date, km: s.km * (tranches.find(t => s.date >= t.a && s.date < t.b)?.part ?? 1) }));
    const kmEntre = (a, b = '9') => {
      const ta = +date(a), tb = b === '9' ? Infinity : +date(b);
      return pese.reduce((t, s) => s.date >= a && s.date < b ? t + s.km : t, 0) + tranches.reduce((t, x) => t + x.taux * Math.max(0, Math.min(tb, x.tb) - Math.max(ta, x.ta)), 0);
    };
    const duree = (a, b = maintenant) => {
      const x = date(a), j = Math.max(0, Math.floor((b - x) / JOUR)); let m = (b.getFullYear() - x.getFullYear()) * 12 + b.getMonth() - x.getMonth() - (b.getDate() < x.getDate() ? 1 : 0); m = Math.max(0, m);
      return { jours: j, mois: m, texte: j < 1 ? 'neuf' : j < 45 && m < 2 ? pl(j, 'jour') : m < 12 ? pl(m, 'mois') : pl(Math.floor(m / 12), 'an') + (m % 12 ? ' ' + pl(m % 12, 'mois') : '') };
    };
    const ans = annee && maintenant.getFullYear() - annee, ageDe = le => annee && le === depuis ? { ...duree(le), texte: ans ? pl(ans, 'an') : 'moins d’un an' } : duree(le), mesure = !velo.second;
    /* Rythme récent, en km par jour : les 120 derniers jours, sinon toute la vie du vélo */
    const il_y_a = n => new Date(maintenant - n * JOUR).toISOString().slice(0, 10), recent = kmEntre(il_y_a(120)) / 120, rythme = recent || kmEntre(depuis) / Math.max(1, duree(depuis).jours);

    function etat(k) {
      const p = { ...PIECES[k], ...propre.pieces?.[k] }, faits = journal.filter(e => e.piece === k), pose = faits.find(e => e.type === 'pose'), le = pose?.le || depuis, km = Math.round(kmEntre(le)), age = ageDe(le), r = { km: p.km, mois: p.mois, ...velo.reperes[k] };
      const uk = !fini && r.km && mesure ? km / r.km : null, um = !fini && r.mois ? age.jours / MOIS / r.mois : null, usure = uk === null && um === null ? null : Math.max(uk ?? 0, um ?? 0), niveau = usure === null ? 'libre' : usure >= 1 ? 'changer' : usure >= .75 ? 'surveiller' : 'bon';
      const jours = usure === null || usure >= 1 ? null : Math.min(uk !== null && rythme > 0 ? (r.km - km) / rythme : Infinity, um !== null ? r.mois * MOIS - age.jours : Infinity);
      return { k, ...p, nom: p.nom, court: p.court || p.nom, modele: velo.modeles[k] ?? p.modele, le, entre: pose?.entre, origine: !pose, age, kmPose: km, repere: r, usure, niveau, reste: uk === null ? null : Math.max(0, r.km - km), quand: jours !== null && isFinite(jours) ? new Date(+maintenant + jours * JOUR) : null, faits, dernierSoin: faits.find(e => e.type === 'soin' && e.le >= le) };
    }
    const pieces = Object.fromEntries(Object.keys(PIECES).filter(k => !absent.includes(k)).map(k => [k, etat(k)])), liste = Object.values(pieces), urgence = liste.filter(p => p.usure >= .75).sort((a, b) => b.usure - a.usure);
    /* Si les premières sorties enregistrées arrivent bien après le vélo, il manque des kilomètres */
    const debut = sorties.find(s => s.date >= depuis)?.date.slice(0, 10), manque = !releves.length && debut && date(debut) - date(depuis) > 45 * JOUR ? debut : null;
    return { velo, depuis, annee, mesure, fini, manque, releves, traces, confirme: !!velo.depuis, journal, pieces, liste, urgence, age: ageDe(depuis), km: kmEntre(depuis), compteur: le => Math.round(kmEntre(depuis, le)) /* sans heure, la journée compte pour la pièce neuve */, aChanger: urgence.filter(p => p.niveau === 'changer'), aSurveiller: urgence.filter(p => p.niveau === 'surveiller') };
  }
  /* Les sorties de la carte, plus celles qui n'ont pas de trace GPS : elles usent le vélo autant que les autres */
  const toutes = (velo, sorties) => [...sorties, ...(velo?.sans_trace || [])];
  /* Les kilomètres roulés sans trace GPS : sorties notées à la main et trajets déduits des relevés du compteur */
  const sansTrace = (velo, sorties) => !velo ? 0 : (velo.sans_trace || []).reduce((t, s) => t + s.km, 0) + creer(velo, toutes(velo, sorties)).releves.reduce((t, r) => t + r.plus, 0);
  /* Le vélo de quelqu'un qui commence son carnet : aucune pièce n'est supposée */
  const vierge = () => ({ nom: 'Mon vélo', modele3d: 'urs', vierge: true, sans: ['varia'], journal: [], reperes: {}, modeles: Object.fromEntries(Object.keys(PIECES).map(k => [k, ''])) });
  const NIVEAUX = { bon: 'En forme', surveiller: 'À surveiller', changer: 'À changer', libre: 'Sans échéance' };
  return { PIECES, FAMILLES, NIVEAUX, MODELES, creer, toutes, sansTrace, vierge };
})();
