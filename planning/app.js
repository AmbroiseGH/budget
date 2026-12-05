/* =========================================================
   Planning — la semaine en blocs.
   Données : localStorage « planning.v1 »
   { version: 1,
     evenements: [{ id, titre, date "AAAA-MM-JJ", debut (minutes depuis minuit), duree (minutes),
                    couleur, note, urgent, rec: null | { jours: [1..7] (1 = lundi), fin: "AAAA-MM-JJ" | null },
                    exceptions: ["AAAA-MM-JJ"…] (jours retirés d'une série), cree, modifie }],
     reglages: { vue: "semaine" | "jour", astuce } }
   Un évènement répété commence à « date » et revient chaque semaine les jours de « rec.jours ».
   Les champs inconnus sont gardés tels quels.
   ========================================================= */
"use strict";

const CLE = "planning.v1";
const PAS = 15;                       // on aimante les heures au quart d'heure
const JOUR_MIN = 24 * 60;
const DELAI_APPUI = 330;              // maintenir pour saisir un bloc ou en dessiner un
const BOUGE = 8;

const COULEURS = [
  { id: "ardoise", c: "#64748b" },
  { id: "bleu", c: "#4f74c8" },
  { id: "lavande", c: "#8170c9" },
  { id: "rose", c: "#c0648a" },
  { id: "terracotta", c: "#c8714f" },
  { id: "ocre", c: "#bf9433" },
  { id: "sauge", c: "#5e9a73" },
  { id: "sarcelle", c: "#33929a" },
];
const COULEUR = Object.fromEntries(COULEURS.map((x) => [x.id, x.c]));
const couleurDe = (id) => COULEUR[id] || COULEUR.bleu;

// Idées proposées sous le titre (en plus de ce que tu as déjà écrit).
const IDEES = [
  { titre: "Salle", couleur: "terracotta", duree: 90 },
  { titre: "Cardio", couleur: "rose", duree: 45 },
  { titre: "Examen", couleur: "ocre", duree: 120 },
  { titre: "Cours", couleur: "bleu", duree: 120 },
  { titre: "Travail", couleur: "ardoise", duree: 240 },
  { titre: "Révisions", couleur: "lavande", duree: 90 },
  { titre: "Rendez-vous", couleur: "sarcelle", duree: 60 },
];

const $ = (id) => document.getElementById(id);

/* =========================================================
   Dates (toujours en heure locale, clés « AAAA-MM-JJ »)
   ========================================================= */
const deux = (n) => String(n).padStart(2, "0");
const cleDe = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
const dateDe = (k) => { const [a, m, j] = k.split("-").map(Number); return new Date(a, m - 1, j); };
const decaler = (k, n) => { const d = dateDe(k); d.setDate(d.getDate() + n); return cleDe(d); };
const jourSem = (k) => ((dateDe(k).getDay() + 6) % 7) + 1; // 1 = lundi … 7 = dimanche
const lundiDe = (k) => decaler(k, 1 - jourSem(k));
const ecart = (a, b) => Math.round((dateDe(b) - dateDe(a)) / 864e5);
const auj = () => cleDe(new Date());
const minutesMaintenant = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const hm = (m) => `${deux(Math.floor(m / 60))}:${deux(m % 60)}`;
const versMin = (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + m; };
const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const aimanter = (m, f = Math.round) => f(m / PAS) * PAS;
function fmtDuree(m) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${deux(r)}` : `${h} h`;
}
const fmtJourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const fmtJourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const fmtJourMoyen = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const fmtMois = new Intl.DateTimeFormat("fr-FR", { month: "long" });
const fmtMoisCourt = new Intl.DateTimeFormat("fr-FR", { month: "short" });
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const NOMS_JOURS = ["L", "M", "M", "J", "V", "S", "D"];
function numSemaine(k) {
  const d = dateDe(k);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const j4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - j4) / 864e5 - 3 + ((j4.getDay() + 6) % 7)) / 7);
}
const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* =========================================================
   Stockage
   ========================================================= */
let etat = null;
let brutConnu = null;

const vide = () => ({ version: 1, evenements: [], reglages: { vue: "semaine" } });
const estObjet = (o) => !!o && typeof o === "object" && !Array.isArray(o);
const estCle = (k) => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k);

function normaliser(d) {
  if (!estObjet(d.reglages)) d.reglages = {};
  if (d.reglages.vue !== "jour") d.reglages.vue = "semaine";
  d.evenements = d.evenements.filter((e) => estObjet(e) && estCle(e.date));
  for (const e of d.evenements) {
    if (!e.id) e.id = nouvelId();
    if (typeof e.titre !== "string") e.titre = "";
    e.debut = borne(Math.round(Number(e.debut)) || 0, 0, JOUR_MIN - PAS);
    e.duree = borne(Math.round(Number(e.duree)) || 60, PAS, JOUR_MIN - e.debut);
    if (!COULEUR[e.couleur]) e.couleur = "bleu";
    if (typeof e.note !== "string") e.note = "";
    e.urgent = !!e.urgent;
    if (e.rec) {
      if (!estObjet(e.rec) || !Array.isArray(e.rec.jours)) e.rec = null;
      else {
        e.rec.jours = [...new Set(e.rec.jours.map(Number).filter((j) => j >= 1 && j <= 7))].sort();
        if (!estCle(e.rec.fin)) e.rec.fin = null;
        if (!e.rec.jours.length) e.rec = null;
      }
    } else e.rec = null;
    if (!Array.isArray(e.exceptions)) e.exceptions = [];
  }
  return d;
}

function lire() {
  let brut = null;
  try { brut = localStorage.getItem(CLE); } catch (e) {}
  brutConnu = brut;
  if (brut === null) return vide();
  try {
    const d = JSON.parse(brut);
    if (estObjet(d) && Array.isArray(d.evenements)) return normaliser(d);
  } catch (e) {}
  // Illisible : on le met de côté, rien n'est perdu.
  try { localStorage.setItem(CLE + ".illisible", brut); } catch (e) {}
  return vide();
}

// Écrit l'état. Si les données ont changé ailleurs entre-temps (autre onglet, restauration
// depuis Apps), on ne les écrase jamais : on recharge à la place.
function sauver() {
  let actuel = null;
  try { actuel = localStorage.getItem(CLE); } catch (e) {}
  if (actuel !== brutConnu) {
    etat = lire();
    rendre();
    toast("Ton planning a changé ailleurs : il vient d'être rechargé");
    return false;
  }
  const brut = JSON.stringify(etat);
  try {
    localStorage.setItem(CLE, brut);
    brutConnu = brut;
    return true;
  } catch (e) {
    toast("Impossible d'enregistrer sur cet appareil");
    return false;
  }
}

function rechargerSiBesoin() {
  let actuel = null;
  try { actuel = localStorage.getItem(CLE); } catch (e) {}
  if (actuel !== brutConnu) { etat = lire(); rendre(); }
}

// Pour « Annuler » : une photo des évènements avant le changement.
let photo = null;
const prendrePhoto = () => { photo = JSON.stringify(etat.evenements); };
function annulerDernier() {
  if (!photo) return;
  etat.evenements = JSON.parse(photo);
  photo = null;
  if (sauver()) rendre();
}

/* =========================================================
   Occurrences
   ========================================================= */
function tombeLe(e, k) {
  if (!e.rec) return e.date === k;
  if (k < e.date || (e.rec.fin && k > e.rec.fin)) return false;
  return e.rec.jours.includes(jourSem(k)) && !e.exceptions.includes(k);
}

function occurrences(k) {
  return etat.evenements
    .filter((e) => tombeLe(e, k))
    .map((e) => ({ e, date: k, debut: e.debut, duree: e.duree }))
    .sort((a, b) => a.debut - b.debut || b.duree - a.duree);
}

// Les blocs qui se chevauchent se partagent la largeur de la colonne.
function disposer(occs) {
  const MINI = 25; // un bloc très court prend quand même un peu de place à l'écran
  let groupe = [], fin = -1;
  const finir = () => {
    const cols = [];
    for (const o of groupe) {
      let i = cols.findIndex((f) => f <= o.debut);
      if (i < 0) { i = cols.length; cols.push(0); }
      cols[i] = o.debut + Math.max(o.duree, MINI);
      o.col = i;
    }
    for (const o of groupe) o.ncol = cols.length;
  };
  for (const o of occs) {
    if (groupe.length && o.debut >= fin) { finir(); groupe = []; fin = -1; }
    groupe.push(o);
    fin = Math.max(fin, o.debut + Math.max(o.duree, MINI));
  }
  if (groupe.length) finir();
  return occs;
}

/* =========================================================
   Petits outils DOM
   ========================================================= */
function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || (v === false && !k.startsWith("aria-"))) continue;
    if (k.startsWith("aria-")) { e.setAttribute(k, String(v)); continue; }
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "html") e.innerHTML = v;
    else if (k === "style" && typeof v === "object") Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...enfants.flat().filter((x) => x != null && x !== false));
  return e;
}

const ICO = {
  calendrier: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  horloge: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  repeter: '<svg viewBox="0 0 24 24"><path d="M17 2.5l3 3-3 3"/><path d="M4 11.5v-1a5 5 0 0 1 5-5h11"/><path d="M7 21.5l-3-3 3-3"/><path d="M20 12.5v1a5 5 0 0 1-5 5H4"/></svg>',
  alerte: '<svg viewBox="0 0 24 24"><path d="M12 8v5M12 16.5h.01"/><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>',
  poubelle: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12a2 2 0 0 0 2 1.8h7a2 2 0 0 0 2-1.8l1-12M9 7V4.5h6V7"/></svg>',
  rep: '<svg viewBox="0 0 24 24"><path d="M17 2.5l3 3-3 3"/><path d="M4 11.5v-1a5 5 0 0 1 5-5h11"/><path d="M7 21.5l-3-3 3-3"/><path d="M20 12.5v1a5 5 0 0 1-5 5H4"/></svg>',
};

let minuteurToast = 0;
function toast(texte, action) {
  const t = $("toast");
  t.replaceChildren(el("span", {}, texte));
  if (action) t.append(el("button", { onclick: () => { cacherToast(); action.faire(); } }, action.texte));
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add("visible"));
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(cacherToast, action ? 5000 : 2600);
}
function cacherToast() {
  const t = $("toast");
  t.classList.remove("visible");
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => { t.hidden = true; }, 300);
}
const vibrer = () => { try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} };

/* =========================================================
   Vue
   ========================================================= */
const vue = {
  mode: "semaine",   // ou "jour"
  debut: null,       // le premier jour affiché (lundi en semaine)
  brouillon: null,   // le bloc en cours de création (pendant que la feuille est ouverte)
};
let H = 52; // hauteur d'une heure (lue dans le CSS)
const nbCols = () => (vue.mode === "semaine" ? 7 : 1);
const joursAffiches = () => Array.from({ length: nbCols() }, (_, i) => decaler(vue.debut, i));
const pxDe = (min) => (min * H) / 60;

function lireH() {
  H = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--H")) || 52;
}

function rendre() {
  const t = auj();
  const jours = joursAffiches();
  const lundi = lundiDe(vue.debut);

  // En-tête
  const semaine = Array.from({ length: 7 }, (_, i) => decaler(lundi, i));
  if (vue.mode === "semaine") {
    const m1 = dateDe(semaine[0]), m7 = dateDe(semaine[6]);
    $("sous-titre").textContent = `Semaine ${numSemaine(lundi)} · ${dateDe(decaler(lundi, 3)).getFullYear()}`;
    $("mois").textContent = m1.getMonth() === m7.getMonth()
      ? majuscule(fmtMois.format(m1))
      : `${majuscule(fmtMoisCourt.format(m1).replace(".", ""))} – ${fmtMoisCourt.format(m7).replace(".", "")}`;
  } else {
    $("sous-titre").textContent = majuscule(fmtJourLong.format(dateDe(vue.debut)));
    $("mois").textContent = majuscule(fmtMois.format(dateDe(vue.debut)));
  }
  $("btn-aujourdhui").hidden = jours.includes(t);
  $("vue-semaine").setAttribute("aria-selected", vue.mode === "semaine");
  $("vue-jour").setAttribute("aria-selected", vue.mode === "jour");

  // Bande des jours (toujours la semaine entière ; en vue jour, le jour choisi est marqué)
  $("jours").replaceChildren(...semaine.map((k, i) => {
    const occs = vue.mode === "jour" ? occurrences(k) : [];
    const classes = ["jour", k === t && "auj", k < t && "passe", vue.mode === "jour" && k === vue.debut && "choisi"].filter(Boolean).join(" ");
    return el("button", { class: classes, role: "tab", "aria-selected": vue.mode === "jour" && k === vue.debut, "aria-label": fmtJourLong.format(dateDe(k)), onclick: () => choisirJour(k) },
      el("span", { class: "nom" }, fmtJourCourt.format(dateDe(k)).replace(".", "")),
      el("span", { class: "num" }, String(dateDe(k).getDate())),
      el("span", { class: "points" }, occs.slice(0, 3).map((o) => el("i", { style: `--c:${couleurDe(o.e.couleur)}` }))));
  }));

  // Heures
  const now = minutesMaintenant();
  const voitAuj = jours.includes(t);
  const heures = [];
  for (let h = 1; h < 24; h++) {
    const cache = voitAuj && Math.abs(now - h * 60) < 14;
    heures.push(el("span", { class: cache ? "cache" : null, style: `top:${pxDe(h * 60)}px` }, `${deux(h)}:00`));
  }
  if (voitAuj) heures.push(el("span", { class: "heure-maintenant", style: `top:${pxDe(now)}px` }, hm(now)));
  $("heures").replaceChildren(...heures);

  // Colonnes et blocs
  const c = $("colonnes");
  c.style.setProperty("--n", nbCols());
  c.classList.toggle("jour-seul", vue.mode === "jour");
  c.replaceChildren(...jours.map((k) => {
    const col = el("div", { class: ["col", k === t && "auj", k < t && "passe"].filter(Boolean).join(" "), "data-date": k });
    const occs = occurrences(k);
    if (vue.brouillon && vue.brouillon.date === k) occs.push({ brouillon: true, e: vue.brouillon, date: k, debut: vue.brouillon.debut, duree: vue.brouillon.duree });
    occs.sort((a, b) => a.debut - b.debut || b.duree - a.duree);
    col.append(...disposer(occs).map(blocDe));
    if (k === t) col.append(el("div", { class: "maintenant", style: `top:${pxDe(now) - 1}px` }));
    return col;
  }));

  $("astuce").hidden = etat.reglages.astuce === "vu" || etat.evenements.length >= 3;
}

function blocDe(o) {
  const e = o.e;
  const haut = Math.max(pxDe(o.duree) - 2, 17);
  const seul = vue.mode === "jour";
  const court = haut < (seul ? 40 : 30);
  const b = el("div", {
    class: ["bloc", court && "court", o.brouillon && "brouillon"].filter(Boolean).join(" "),
    role: o.brouillon ? null : "button",
    "aria-label": o.brouillon ? null : `${e.titre || "Sans titre"}, ${hm(o.debut)} à ${hm(o.debut + o.duree)}`,
    "data-id": o.brouillon ? null : e.id,
    "data-date": o.date,
    style: `--c:${couleurDe(e.couleur)};top:${pxDe(o.debut)}px;height:${haut}px;` +
      `left:${(o.col / o.ncol) * 100}%;width:calc(${100 / o.ncol}% - 3px)`,
  });
  remplirBloc(b, e, o.debut, o.duree, haut);
  return b;
}

function remplirBloc(b, e, debut, duree, haut) {
  const seul = vue.mode === "jour";
  const titre = el("span", { class: "t" },
    e.urgent ? el("i", { class: "urg", "aria-label": "Urgent" }) : null,
    e.titre || (b.classList.contains("brouillon") ? "Nouveau" : "Sans titre"),
    e.rec ? el("span", { class: "rep", html: ICO.rep, "aria-label": "Chaque semaine" }) : null);
  const plage = seul ? `${hm(debut)} – ${hm(debut + duree)}` : hm(debut);
  const montrerHeure = seul ? true : haut >= 44;
  b.replaceChildren(...[
    titre,
    montrerHeure ? el("span", { class: "h" }, plage) : null,
    seul && e.note && haut >= 64 ? el("span", { class: "n" }, e.note) : null,
    el("i", { class: "poignee", "aria-hidden": "true" })].filter(Boolean));
}

// Faire défiler la grille pour que l'heure voulue soit bien visible (en haut, sous l'en-tête).
function montrer(min, { doux = true, marge = 0.42 } = {}) {
  const d = $("defile");
  const y = pxDe(min);
  const haut = d.scrollTop, visible = d.clientHeight * marge;
  if (y >= haut + 20 && y <= haut + visible) return;
  d.scrollTo({ top: Math.max(0, y - 40), behavior: doux ? "smooth" : "auto" });
}
function defilerAuDepart() {
  const voitAuj = joursAffiches().includes(auj());
  const premier = joursAffiches().flatMap(occurrences).reduce((m, o) => Math.min(m, o.debut), JOUR_MIN);
  const cible = voitAuj ? Math.max(0, minutesMaintenant() - 90) : Math.min(7 * 60, premier);
  $("defile").scrollTop = Math.max(0, pxDe(cible) - 10);
}

/* ---------- Navigation ---------- */
function allerA(mode, debut) {
  vue.mode = mode;
  vue.debut = mode === "semaine" ? lundiDe(debut) : debut;
  if (etat.reglages.vue !== mode) { etat.reglages.vue = mode; sauver(); }
  rendre();
}
function choisirJour(k) {
  if (vue.mode === "jour" && vue.debut === k) return;
  const sens = Math.sign(ecart(vue.debut, k));
  if (vue.mode === "jour") glisser(sens, () => allerA("jour", k));
  else allerA("jour", k);
}
function avancer(sens) {
  glisser(sens, () => allerA(vue.mode, decaler(vue.debut, sens * nbCols())));
}
function glisser(sens, changer, depuis = 0) {
  const c = $("colonnes");
  if (!sens) { changer(); return; }
  c.classList.add("anime");
  c.style.transform = `translateX(${-sens * 35 + depuis}%)`;
  c.style.opacity = "0";
  setTimeout(() => {
    changer();
    c.classList.remove("anime");
    c.style.transform = `translateX(${sens * 35}%)`;
    void c.offsetWidth;
    c.classList.add("anime");
    c.style.transform = "";
    c.style.opacity = "";
    setTimeout(() => c.classList.remove("anime"), 300);
  }, 170);
}

/* =========================================================
   Gestes sur la grille
   - toucher un créneau vide : nouveau bloc d'une heure
   - toucher un bloc : le modifier
   - maintenir puis glisser : dessiner un bloc (sur le vide), déplacer un bloc,
     ou l'allonger / le raccourcir (par son bas)
   - glisser à gauche / à droite : semaine (ou jour) suivante / précédente
   ========================================================= */
let g = null;

function pointDe(x, y) {
  const r = $("colonnes").getBoundingClientRect();
  const n = nbCols();
  const i = borne(Math.floor(((x - r.left) / r.width) * n), 0, n - 1);
  return { i, k: decaler(vue.debut, i), min: borne(((y - r.top) / H) * 60, 0, JOUR_MIN) };
}
function occDe(bloc) {
  const e = etat.evenements.find((x) => x.id === bloc.dataset.id);
  return e ? { e, date: bloc.dataset.date, debut: e.debut, duree: e.duree } : null;
}

function appui(x, y, cible, souris) {
  abandonner();
  if (!$("feuille").hidden) return;
  const bloc = cible.closest(".bloc:not(.brouillon)");
  g = { x0: x, y0: y, x, y, t0: Date.now(), souris, mode: "attente", bloc, occ: bloc ? occDe(bloc) : null, p0: pointDe(x, y) };
  if (!souris) g.minuteur = setTimeout(saisir, DELAI_APPUI);
}

function saisir() {
  if (!g || g.mode !== "attente") return;
  vibrer();
  if (g.occ) {
    const r = g.bloc.getBoundingClientRect();
    g.mode = g.y0 > r.bottom - 16 && r.height > 28 ? "etirer" : "deplacer";
    g.decalage = g.p0.min - g.occ.debut;
    g.nouveau = { date: g.occ.date, debut: g.occ.debut, duree: g.occ.duree };
    // Le bloc se soulève ; un fantôme reste à sa place d'origine.
    const fantome = g.bloc.cloneNode(true);
    fantome.classList.add("fantome");
    fantome.removeAttribute("data-id");
    g.bloc.before(fantome);
    g.fantome = fantome;
    g.bloc.classList.add("souleve");
    g.bloc.style.left = "0"; g.bloc.style.width = "calc(100% - 3px)";
  } else {
    g.mode = "dessiner";
    const debut = borne(aimanter(g.p0.min, Math.floor), 0, JOUR_MIN - 60);
    g.ancre = debut;
    g.nouveau = { date: g.p0.k, debut, duree: 60 };
    g.bloc = el("div", { class: "bloc souleve brouillon", style: `--c:${couleurDe("bleu")};left:0;width:calc(100% - 3px)` });
    $("colonnes").children[g.p0.i].append(g.bloc);
  }
  g.bulle = el("div", { class: "bulle-heure" });
  g.bloc.append(g.bulle);
  placer();
  defilementAuto();
}

function bouge(x, y) {
  if (!g) return false;
  g.x = x; g.y = y;
  const dx = x - g.x0, dy = y - g.y0;
  if (g.mode === "attente") {
    if (Math.hypot(dx, dy) < BOUGE) return false;
    clearTimeout(g.minuteur);
    if (g.souris) { saisir(); return true; }
    if (Math.abs(dx) > Math.abs(dy) * 1.2) g.mode = "balayage";
    else { g = null; return false; } // la page défile normalement
  }
  if (g.mode === "balayage") {
    $("colonnes").style.transform = `translateX(${dx * 0.9}px)`;
    return true;
  }
  placer();
  return true;
}

// Met à jour le bloc saisi selon la position du doigt.
function placer() {
  const p = pointDe(g.x, g.y);
  const n = g.nouveau;
  if (g.mode === "deplacer") {
    n.debut = borne(aimanter(p.min - g.decalage), 0, JOUR_MIN - n.duree);
    if (p.k !== n.date) { n.date = p.k; $("colonnes").children[p.i].append(g.bloc); }
  } else if (g.mode === "etirer") {
    n.duree = borne(aimanter(p.min) - n.debut, PAS, JOUR_MIN - n.debut);
  } else if (g.mode === "dessiner") {
    if (Math.abs(g.y - g.y0) >= BOUGE) {
      const ici = p.min;
      const a = Math.min(g.ancre, aimanter(ici, Math.floor));
      const b = Math.max(g.ancre + PAS, aimanter(ici, Math.ceil));
      n.debut = borne(a, 0, JOUR_MIN - PAS);
      n.duree = borne(b - n.debut, PAS, JOUR_MIN - n.debut);
    }
  }
  const haut = Math.max(pxDe(n.duree) - 2, 17);
  g.bloc.style.top = `${pxDe(n.debut)}px`;
  g.bloc.style.height = `${haut}px`;
  g.bloc.classList.toggle("court", haut < (vue.mode === "jour" ? 40 : 30));
  const e = g.occ ? g.occ.e : { titre: "", couleur: "bleu" };
  const bulle = g.bulle;
  remplirBloc(g.bloc, e, n.debut, n.duree, haut);
  bulle.textContent = `${hm(n.debut)} – ${hm(n.debut + n.duree)}`;
  g.bloc.append(bulle);
  const cle = `${n.date}|${n.debut}|${n.duree}`;
  if (g.derniere && g.derniere !== cle) vibrer();
  g.derniere = cle;
}

// Près du haut ou du bas de la grille, elle défile toute seule pendant un glissé.
function defilementAuto() {
  const d = $("defile");
  const pas = () => {
    if (!g || !["deplacer", "etirer", "dessiner"].includes(g.mode)) return;
    const r = d.getBoundingClientRect();
    let v = 0;
    if (g.y < r.top + 56) v = -Math.ceil((r.top + 56 - g.y) / 6);
    else if (g.y > r.bottom - 56) v = Math.ceil((g.y - (r.bottom - 56)) / 6);
    if (v) { d.scrollTop += borne(v, -14, 14); placer(); }
    requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}

function fin() {
  if (!g) return false;
  clearTimeout(g.minuteur);
  const geste = g;
  g = null;
  const dx = geste.x - geste.x0;
  switch (geste.mode) {
    case "attente":
      if (Date.now() - geste.t0 > 900) return true;
      if (geste.occ) ouvrirEditeur({ occ: geste.occ });
      else {
        const debut = borne(aimanter(geste.p0.min, Math.floor) - (aimanter(geste.p0.min, Math.floor) % 30), 0, JOUR_MIN - 60);
        ouvrirEditeur({ nouveau: { date: geste.p0.k, debut, duree: 60 } });
      }
      return true;
    case "balayage": {
      const c = $("colonnes");
      if (Math.abs(dx) > 56) {
        const sens = dx < 0 ? 1 : -1;
        const largeur = c.getBoundingClientRect().width || 1;
        glisser(sens, () => allerA(vue.mode, decaler(vue.debut, sens * nbCols())), (dx / largeur) * 100);
      } else {
        c.classList.add("anime");
        c.style.transform = "";
        setTimeout(() => c.classList.remove("anime"), 300);
      }
      return true;
    }
    case "dessiner":
      ouvrirEditeur({ nouveau: geste.nouveau });
      return true;
    case "deplacer":
    case "etirer":
      deposer(geste);
      return true;
  }
  return false;
}

function abandonner() {
  if (!g) return;
  clearTimeout(g.minuteur);
  const avait = g.mode !== "attente";
  g = null;
  if (avait) rendre();
}

/* ---------- Déposer un bloc déplacé ou étiré ---------- */
function deposer(geste) {
  const { occ, nouveau: n } = geste;
  if (n.date === occ.date && n.debut === occ.debut && n.duree === occ.duree) { rendre(); return; }
  const e = occ.e;
  const dit = geste.mode === "etirer" ? `${hm(n.debut)} – ${hm(n.debut + n.duree)}` : `${fmtJourMoyen.format(dateDe(n.date))} à ${hm(n.debut)}`;
  if (!e.rec) {
    prendrePhoto();
    Object.assign(e, { date: n.date, debut: n.debut, duree: n.duree, modifie: Date.now() });
    if (sauver()) { rendre(); toast(`${e.titre || "Bloc"} : ${dit}`, { texte: "Annuler", faire: annulerDernier }); }
    return;
  }
  if (geste.fantome) geste.fantome.remove();
  geste.bloc.classList.remove("souleve");
  if (geste.bulle) geste.bulle.remove();
  demander({
    titre: geste.mode === "etirer" ? `Changer la durée de « ${e.titre} »` : `Déplacer « ${e.titre} »`,
    texte: "Cet évènement revient chaque semaine.",
    options: [
      { texte: `Seulement le ${fmtJourMoyen.format(dateDe(occ.date))}`, faire: () => modifierSerie(occ, n, "seul", dit) },
      { texte: "Ce jour et les suivants", principal: false, faire: () => modifierSerie(occ, n, "suivants", dit) },
    ],
    annuler: rendre,
  });
}

/* =========================================================
   Modifier une série (évènement répété)
   ========================================================= */
// Coupe la série au jour k : l'ancienne s'arrête la veille, une nouvelle (renvoyée) prend la suite.
function couper(s, k) {
  if (k <= s.date) return s;
  const n = JSON.parse(JSON.stringify(s));
  n.id = nouvelId();
  n.date = k;
  n.exceptions = s.exceptions.filter((x) => x >= k);
  n.cree = Date.now();
  s.exceptions = s.exceptions.filter((x) => x < k);
  s.rec.fin = decaler(k, -1);
  etat.evenements.push(n);
  // Si l'ancienne série n'a plus aucune occurrence, on la retire.
  if (!aDesOccurrences(s)) etat.evenements = etat.evenements.filter((x) => x !== s);
  return n;
}
function aDesOccurrences(s) {
  if (!s.rec) return true;
  if (!s.rec.fin) return true;
  for (let k = s.date, i = 0; k <= s.rec.fin && i < 8; k = decaler(k, 1), i++) if (tombeLe(s, k)) return true;
  return ecart(s.date, s.rec.fin) >= 7;
}

// Applique des changements à une occurrence d'une série. portee : "seul" ou "suivants".
// n peut contenir date, debut, duree, et d'autres champs (titre, couleur…), plus jours.
function modifierSerie(occ, n, portee, dit) {
  prendrePhoto();
  const s = occ.e;
  const { date = occ.date, jours, ...champs } = n;
  if (portee === "seul") {
    s.exceptions.push(occ.date);
    const copie = JSON.parse(JSON.stringify(s));
    Object.assign(copie, champs, { id: nouvelId(), date, rec: null, exceptions: [], serie: s.id, cree: Date.now(), modifie: Date.now() });
    etat.evenements.push(copie);
  } else {
    const nv = couper(s, occ.date);
    Object.assign(nv, champs, { modifie: Date.now() });
    let js = jours ? [...jours] : [...nv.rec.jours];
    if (date !== occ.date) {
      // Le jour déplacé change de jour de la semaine (ex. lundi → mardi), les autres restent.
      js = js.filter((j) => j !== jourSem(occ.date));
      js.push(jourSem(date));
      if (date < nv.date) {
        // Déplacé avant le début : la série commence ce jour-là, sans doubler les jours d'avant.
        for (let k = date; k < nv.date; k = decaler(k, 1)) if (k !== date) nv.exceptions.push(k);
        nv.date = date;
      }
    }
    nv.rec.jours = [...new Set(js)].sort();
    if (!nv.rec.jours.length) etat.evenements = etat.evenements.filter((x) => x !== nv);
  }
  if (sauver()) {
    rendre();
    if (dit) toast(`${s.titre || "Bloc"} : ${dit}`, { texte: "Annuler", faire: annulerDernier });
  }
}

/* =========================================================
   Feuille du bas
   ========================================================= */
let surFermeture = null;

function ouvrirFeuille(contenu, { quandFerme } = {}) {
  const f = $("feuille");
  $("panneau").replaceChildren(el("div", { class: "languette" }), ...contenu);
  $("panneau").scrollTop = 0;
  surFermeture = quandFerme || null;
  f.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add("ouverte")));
}
function fermerFeuille(annule = false) {
  const f = $("feuille");
  if (f.hidden) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  f.classList.remove("ouverte");
  const cb = surFermeture;
  surFermeture = null;
  setTimeout(() => { if (!f.classList.contains("ouverte")) f.hidden = true; }, 320);
  if (cb) cb(annule);
}

// Une question avec quelques choix (cette fois seulement / ce jour et les suivants…).
function demander({ titre, texte, options, annuler }) {
  let choisi = false;
  ouvrirFeuille([
    el("h2", { class: "choix-titre" }, titre),
    texte ? el("p", { class: "choix-texte" }, texte) : null,
    el("div", { class: "choix" },
      options.map((o) => el("button", { class: `btn ${o.rouge ? "second rouge" : o.principal === false ? "second" : "principal"}`, onclick: () => { choisi = true; fermerFeuille(); o.faire(); } }, o.texte)),
      el("button", { class: "btn second", onclick: () => fermerFeuille(true) }, "Annuler")),
  ], { quandFerme: () => { if (!choisi && annuler) annuler(); } });
}

/* ---------- L'éditeur d'un évènement ---------- */
let F = null; // { f: champs du formulaire, occ: occurrence modifiée ou null }

function ouvrirEditeur({ occ = null, nouveau = null }) {
  const e = occ ? occ.e : null;
  const f = e
    ? { titre: e.titre, date: occ.date, debut: e.debut, duree: e.duree, couleur: e.couleur, note: e.note || "", urgent: !!e.urgent,
        repete: !!e.rec, jours: e.rec ? [...e.rec.jours] : [jourSem(occ.date)] }
    : { titre: "", date: nouveau.date, debut: nouveau.debut, duree: nouveau.duree, couleur: "bleu", note: "", urgent: false,
        repete: false, jours: [jourSem(nouveau.date)] };
  F = { f, occ, nouveau: !occ };
  if (!occ) { vue.brouillon = { ...f, rec: null }; rendre(); }

  const titre = el("input", {
    class: "champ-titre", type: "text", value: f.titre, placeholder: "Nouvel évènement", enterkeyhint: "done",
    autocomplete: "off", autocapitalize: "sentences", "aria-label": "Titre",
    oninput: () => { f.titre = titre.value; majIdees(); majForm(); },
    onkeydown: (ev) => { if (ev.key === "Enter") { ev.preventDefault(); if (f.titre.trim()) enregistrer(); else titre.blur(); } },
  });
  const idees = el("div", { class: "idees" });

  const date = el("input", { class: "saisie-date", type: "date", value: f.date, "aria-label": "Jour",
    onchange: () => { if (date.value) { f.date = date.value; if (!f.repete) f.jours = [jourSem(f.date)]; majForm(); } } });
  const debut = el("input", { class: "saisie-heure", type: "time", step: 900, value: hm(f.debut), "aria-label": "Début",
    onchange: () => { if (!debut.value) return; f.debut = borne(versMin(debut.value), 0, JOUR_MIN - PAS); f.duree = Math.min(f.duree, JOUR_MIN - f.debut); majForm(); } });
  const finH = el("input", { class: "saisie-heure", type: "time", step: 900, value: hm(f.debut + f.duree), "aria-label": "Fin",
    onchange: () => {
      if (!finH.value) return;
      let m = versMin(finH.value);
      if (m === 0) m = JOUR_MIN;
      if (m <= f.debut) { majForm(); return; }
      f.duree = m - f.debut; majForm();
    } });
  const dureeTexte = el("span", { class: "aide", style: "margin:0 0 0 auto" });
  const durees = el("div", { class: "durees" });
  const DUREES = [30, 45, 60, 90, 120, 180, 240];

  const seg = el("div", { class: "seg", role: "tablist" });
  const semaine = el("div", { class: "semaine-choix" });
  const rangDate = el("div", { class: "rang" }, el("span", { class: "ico", html: ICO.calendrier }), el("span", { class: "lib" }, "Jour"), date);

  const couleurs = el("div", { class: "couleurs", role: "radiogroup", "aria-label": "Couleur" });
  const urgent = el("input", { type: "checkbox", "aria-label": "Urgent", onchange: () => { f.urgent = urgent.checked; majForm(); } });
  urgent.checked = f.urgent;
  const note = el("input", { class: "champ-note", type: "text", value: f.note, placeholder: "Lieu, note…", enterkeyhint: "done", "aria-label": "Note",
    oninput: () => { f.note = note.value; },
    onkeydown: (ev) => { if (ev.key === "Enter") { ev.preventDefault(); note.blur(); } } });

  const enregistrerBtn = el("button", { class: "btn principal", onclick: enregistrer }, occ ? "Enregistrer" : "Ajouter");

  function majIdees() {
    const vues = new Set();
    const liste = [];
    const recents = [...etat.evenements].sort((a, b) => (b.modifie || b.cree || 0) - (a.modifie || a.cree || 0));
    for (const x of [...recents, ...IDEES]) {
      const t = (x.titre || "").trim();
      if (!t || vues.has(t.toLowerCase())) continue;
      vues.add(t.toLowerCase());
      liste.push({ titre: t, couleur: x.couleur, duree: x.duree });
    }
    const q = f.titre.trim().toLowerCase();
    const filtre = liste.filter((x) => !q || (x.titre.toLowerCase().startsWith(q) && x.titre.toLowerCase() !== q)).slice(0, 12);
    idees.hidden = !filtre.length || !!(occ && !q);
    idees.replaceChildren(...filtre.map((x) => el("button", {
      class: "idee", style: `--c:${couleurDe(x.couleur)}`,
      onclick: () => {
        f.titre = x.titre; titre.value = x.titre; f.couleur = COULEUR[x.couleur] ? x.couleur : f.couleur;
        if (F.nouveau && x.duree) f.duree = Math.min(x.duree, JOUR_MIN - f.debut);
        majIdees(); majForm();
      },
    }, el("i"), x.titre)));
  }

  function majForm() {
    debut.value = hm(f.debut);
    finH.value = hm((f.debut + f.duree) % JOUR_MIN);
    date.value = f.date;
    dureeTexte.textContent = fmtDuree(f.duree);
    durees.replaceChildren(...DUREES.filter((m) => f.debut + m <= JOUR_MIN).map((m) =>
      el("button", { class: `duree${m === f.duree ? " on" : ""}`, onclick: () => { f.duree = m; majForm(); } }, fmtDuree(m))));
    seg.replaceChildren(
      el("button", { class: f.repete ? "" : "on", role: "tab", onclick: () => { f.repete = false; majForm(); } }, "Une fois"),
      el("button", { class: f.repete ? "on" : "", role: "tab", onclick: () => { f.repete = true; if (!f.jours.length) f.jours = [jourSem(f.date)]; majForm(); } }, "Chaque semaine"));
    semaine.hidden = !f.repete;
    rangDate.hidden = f.repete;
    semaine.style.setProperty("--c", couleurDe(f.couleur));
    semaine.replaceChildren(...NOMS_JOURS.map((nom, i) => {
      const j = i + 1;
      return el("button", { class: f.jours.includes(j) ? "on" : "", "aria-pressed": f.jours.includes(j), "aria-label": fmtJourCourt.format(dateDe(decaler("2024-01-01", i))),
        onclick: () => {
          f.jours = f.jours.includes(j) ? f.jours.filter((x) => x !== j) : [...f.jours, j].sort();
          majForm();
        } }, nom);
    }));
    couleurs.replaceChildren(...COULEURS.map((x) => el("button", {
      class: x.id === f.couleur ? "on" : "", role: "radio", "aria-checked": x.id === f.couleur, "aria-label": x.id, style: `--c:${x.c}`,
      onclick: () => { f.couleur = x.id; majForm(); },
    })));
    enregistrerBtn.disabled = !f.titre.trim() || (f.repete && !f.jours.length);
    if (F && F.nouveau) {
      vue.brouillon = { ...f, date: f.date, rec: f.repete ? { jours: f.jours } : null };
      rendre();
    }
  }

  ouvrirFeuille([
    titre,
    idees,
    el("div", { class: "carte" },
      rangDate,
      el("div", { class: "rang" }, el("span", { class: "ico", html: ICO.horloge }),
        el("div", { class: "heures-saisie" }, debut, el("span", { class: "tiret" }, "–"), finH), dureeTexte),
      durees),
    el("div", { class: "carte" },
      el("div", { class: "rang" }, el("span", { class: "ico", html: ICO.repeter }), seg),
      semaine),
    el("div", { class: "carte" }, couleurs),
    el("div", { class: "carte" },
      el("label", { class: "rang" }, el("span", { class: "ico", html: ICO.alerte }),
        el("span", { class: "lib" }, "Urgent", el("span", { class: "aide" }, "Une pastille dans System le jour même")),
        el("span", { class: "interrupteur" }, urgent, el("i"))),
      el("div", { class: "rang" }, el("span", { class: "ico", html: ICO.note }), note)),
    el("div", { class: "boutons" },
      occ ? el("button", { class: "btn danger", "aria-label": "Supprimer", html: ICO.poubelle, onclick: () => supprimer(occ) }) : null,
      enregistrerBtn),
  ], {
    quandFerme: () => { F = null; if (vue.brouillon) { vue.brouillon = null; rendre(); } },
  });
  majIdees();
  majForm();
  montrer(f.debut);
  if (!occ) titre.focus({ preventScroll: true });
}

function enregistrer() {
  if (!F) return;
  const { f, occ } = F;
  if (!f.titre.trim() || (f.repete && !f.jours.length)) return;
  const champs = { titre: f.titre.trim(), debut: f.debut, duree: f.duree, couleur: f.couleur, note: f.note.trim(), urgent: f.urgent };
  const maintenant = Date.now();

  if (!occ) {
    prendrePhoto();
    // Une série commence dès le lundi de cette semaine-là, sans remplir les jours déjà passés.
    const lundi = lundiDe(f.date), t = auj();
    const depart = f.repete ? (f.date < t ? f.date : (lundi > t ? lundi : t)) : f.date;
    const e = { id: nouvelId(), ...champs, date: depart,
      rec: f.repete ? { jours: [...f.jours].sort(), fin: null } : null, exceptions: [], cree: maintenant, modifie: maintenant };
    etat.evenements.push(e);
    fermerFeuille();
    if (sauver()) {
      rendre();
      toast(e.rec ? `${e.titre} : chaque ${joursEnMots(e.rec.jours)}` : `${e.titre} ajouté`);
    }
    return;
  }

  const e = occ.e;
  if (!e.rec) {
    prendrePhoto();
    Object.assign(e, champs, { modifie: maintenant });
    if (f.repete) { e.rec = { jours: [...f.jours].sort(), fin: null }; e.exceptions = []; }
    else e.date = f.date;
    fermerFeuille();
    if (sauver()) rendre();
    return;
  }

  // Un évènement répété.
  if (!f.repete) {
    fermerFeuille();
    demander({
      titre: `Ne plus répéter « ${champs.titre} » ?`,
      texte: `Il reste le ${fmtJourMoyen.format(dateDe(occ.date))}. Les semaines suivantes disparaissent, les précédentes restent.`,
      options: [{ texte: "Ne plus répéter", faire: () => {
        prendrePhoto();
        const seul = { ...JSON.parse(JSON.stringify(e)), ...champs, id: nouvelId(), date: occ.date, rec: null, exceptions: [], cree: maintenant, modifie: maintenant };
        arreterSerie(e, occ.date);
        etat.evenements.push(seul);
        if (sauver()) { rendre(); toast("Ce n'est plus répété", { texte: "Annuler", faire: annulerDernier }); }
      } }],
    });
    return;
  }
  const joursChanges = [...e.rec.jours].sort().join() !== [...f.jours].sort().join();
  const champsChanges = Object.keys(champs).some((c) => champs[c] !== (c === "note" ? e.note || "" : e[c]));
  fermerFeuille();
  if (!joursChanges && !champsChanges) return;
  if (joursChanges) { modifierSerie(occ, { ...champs, jours: f.jours }, "suivants"); return; }
  demander({
    titre: `Modifier « ${champs.titre} »`,
    texte: "Cet évènement revient chaque semaine.",
    options: [
      { texte: `Seulement le ${fmtJourMoyen.format(dateDe(occ.date))}`, faire: () => modifierSerie(occ, champs, "seul") },
      { texte: "Ce jour et les suivants", principal: false, faire: () => modifierSerie(occ, champs, "suivants") },
    ],
  });
}

function arreterSerie(s, k) {
  if (k <= s.date) etat.evenements = etat.evenements.filter((x) => x !== s);
  else {
    s.rec.fin = decaler(k, -1);
    s.exceptions = s.exceptions.filter((x) => x < k);
    if (!aDesOccurrences(s)) etat.evenements = etat.evenements.filter((x) => x !== s);
  }
}

function supprimer(occ) {
  const e = occ.e;
  const nom = e.titre || "ce bloc";
  const fait = () => { if (sauver()) { rendre(); toast(`${e.titre || "Bloc"} supprimé`, { texte: "Annuler", faire: annulerDernier }); } };
  fermerFeuille();
  if (!e.rec) {
    prendrePhoto();
    etat.evenements = etat.evenements.filter((x) => x !== e);
    fait();
    return;
  }
  demander({
    titre: `Supprimer « ${nom} »`,
    texte: "Cet évènement revient chaque semaine.",
    options: [
      { texte: `Seulement le ${fmtJourMoyen.format(dateDe(occ.date))}`, principal: false, faire: () => { prendrePhoto(); e.exceptions.push(occ.date); if (!aDesOccurrences(e)) etat.evenements = etat.evenements.filter((x) => x !== e); fait(); } },
      { texte: "Ce jour et les suivants", principal: false, faire: () => { prendrePhoto(); arreterSerie(e, occ.date); fait(); } },
      { texte: "Toutes les semaines", rouge: true, faire: () => { prendrePhoto(); etat.evenements = etat.evenements.filter((x) => x !== e); fait(); } },
    ],
  });
}

function joursEnMots(jours) {
  const noms = jours.map((j) => fmtJourCourt.format(dateDe(decaler("2024-01-01", j - 1))).replace(".", ""));
  if (jours.length === 7) return "jour";
  return noms.length > 1 ? `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}` : noms[0];
}

/* ---------- Bouton + ---------- */
function ajouterMaintenant() {
  const t = auj();
  const jours = joursAffiches();
  const k = jours.includes(t) ? t : jours[0];
  let debut = 9 * 60;
  if (k === t) debut = Math.min(Math.ceil((minutesMaintenant() + 1) / 60) * 60, JOUR_MIN - 60);
  ouvrirEditeur({ nouveau: { date: k, debut, duree: 60 } });
}

/* =========================================================
   Démarrage
   ========================================================= */
function brancher() {
  const d = $("defile");

  // Doigt (touch) : on gère tout nous-mêmes pour pouvoir bloquer le défilement pendant un glissé.
  // Les mouvements arrivent toujours à l'élément touché au départ, même s'il est redessiné
  // ou retiré de la page : on les écoute donc sur lui.
  const surBouge = (e) => {
    if (!g) return;
    if (e.touches.length !== 1) { abandonner(); return; }
    const t = e.touches[0];
    if (bouge(t.clientX, t.clientY) && e.cancelable) e.preventDefault();
  };
  const surFin = (e) => { lacher(e.currentTarget); if (fin() && e.cancelable) e.preventDefault(); };
  const surAnnule = (e) => { lacher(e.currentTarget); abandonner(); };
  const lacher = (c) => {
    c.removeEventListener("touchmove", surBouge);
    c.removeEventListener("touchend", surFin);
    c.removeEventListener("touchcancel", surAnnule);
  };
  // Écouteur permanent (non passif) : le navigateur sait dès le départ qu'il doit attendre
  // avant de faire défiler, sinon la grille bougerait sous le doigt pendant un glissé.
  d.addEventListener("touchmove", (e) => { if (g && g.mode !== "attente" && e.cancelable) e.preventDefault(); }, { passive: false });
  d.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) { abandonner(); return; }
    const t = e.touches[0];
    const c = e.target;
    c.addEventListener("touchmove", surBouge, { passive: false });
    c.addEventListener("touchend", surFin, { passive: false });
    c.addEventListener("touchcancel", surAnnule);
    appui(t.clientX, t.clientY, c, false);
  }, { passive: true });
  d.addEventListener("scroll", () => { if (g && g.mode === "attente") { clearTimeout(g.minuteur); g = null; } }, { passive: true });
  d.addEventListener("contextmenu", (e) => e.preventDefault());

  // Souris (ordinateur) : cliquer-glisser fait la même chose, sans attendre.
  d.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 0) { appui(e.clientX, e.clientY, e.target, true); e.preventDefault(); } });
  document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && g) bouge(e.clientX, e.clientY); });
  document.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") fin(); });

  $("prec").addEventListener("click", () => avancer(-1));
  $("suiv").addEventListener("click", () => avancer(1));
  $("btn-aujourdhui").addEventListener("click", () => {
    const t = auj();
    const sens = Math.sign(ecart(vue.debut, t));
    glisser(sens, () => { allerA(vue.mode, t); defilerAuDepart(); });
  });
  $("vue-semaine").addEventListener("click", () => { if (vue.mode !== "semaine") allerA("semaine", vue.debut); });
  $("vue-jour").addEventListener("click", () => {
    if (vue.mode === "jour") return;
    const jours = joursAffiches();
    allerA("jour", jours.includes(auj()) ? auj() : jours[0]);
  });
  $("ajouter").addEventListener("click", ajouterMaintenant);
  $("astuce-ok").addEventListener("click", () => { etat.reglages.astuce = "vu"; sauver(); rendre(); });
  $("feuille").addEventListener("click", (e) => { if (e.target.closest("[data-fermer]")) fermerFeuille(true); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("feuille").hidden) fermerFeuille(true);
    if ($("feuille").hidden && !e.target.closest("input, textarea")) {
      if (e.key === "ArrowLeft") avancer(-1);
      if (e.key === "ArrowRight") avancer(1);
    }
  });

  // Glisser la feuille vers le bas pour la fermer.
  (() => {
    const p = $("panneau");
    let y0 = null, dy = 0;
    p.addEventListener("touchstart", (e) => { y0 = p.scrollTop <= 0 && !e.target.closest("input, .idees, .durees") ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    p.addEventListener("touchmove", (e) => {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0;
      if (dy > 0) { p.style.transition = "none"; p.style.transform = `translateY(${dy}px)`; if (e.cancelable) e.preventDefault(); }
    }, { passive: false });
    p.addEventListener("touchend", () => {
      if (y0 === null) return;
      p.style.transition = ""; p.style.transform = "";
      if (dy > 90) fermerFeuille(true);
      y0 = null;
    });
  })();

  // Clavier de l'iPhone : la feuille reste au-dessus.
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const maj = () => {
      const k = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      $("panneau").style.setProperty("--clavier", `${k > 60 ? k : 0}px`);
    };
    vv.addEventListener("resize", maj);
    vv.addEventListener("scroll", maj);
  }

  window.addEventListener("storage", (e) => { if (e.key === CLE) rechargerSiBesoin(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { rechargerSiBesoin(); if (!g) rendre(); } });
  window.addEventListener("resize", () => { const avant = H; lireH(); if (H !== avant) rendre(); });
  // L'heure qui avance (et minuit qui passe).
  setInterval(() => { if (!g && document.visibilityState === "visible") rendre(); }, 30000);
}

function demarrer() {
  etat = lire();
  lireH();
  vue.mode = etat.reglages.vue === "jour" ? "jour" : "semaine";
  vue.debut = vue.mode === "semaine" ? lundiDe(auj()) : auj();
  brancher();
  rendre();
  defilerAuDepart();
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

demarrer();
