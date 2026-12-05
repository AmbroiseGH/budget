"use strict";

/* =========================================================
   Score du mois
   Une simple addition de points, jour après jour :
     1 pt  par habitude cochée (Habitudes)
     2 pts par exercice coché (Maxilla)
     2 pts par tâche terminée (Tâches)
     3 pts par humeur notée (Journal)
     10 pts par séance terminée (Salle)
   Rien n'est enregistré : tout est recalculé à partir des données des applis,
   ce qui donne aussi les mois passés (novembre 2026 compris) sans rien changer.
   Chargé avant app.js : les fonctions d'ici utilisent ses outils (el, APPLI, cleDe…)
   au moment où elles sont appelées.
   ========================================================= */

const POINTS_MOIS = { habitudes: 1, maxilla: 2, todo: 2, journal: 3, salle: 10 };
const ORDRE_MOIS = ["habitudes", "salle", "maxilla", "todo", "journal"];
const UNITES_MOIS = {
  habitudes: ["habitude cochée", "habitudes cochées"],
  maxilla: ["exercice", "exercices"],
  todo: ["tâche terminée", "tâches terminées"],
  journal: ["humeur notée", "humeurs notées"],
  salle: ["séance", "séances"],
};
const fmtMois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const fmtMoisCourt = new Intl.DateTimeFormat("fr-FR", { month: "long" });
const fmtNombre = new Intl.NumberFormat("fr-FR");
const nomMois = (m) => majuscule(fmtMois.format(dateDe(m + "-01")));
const nomMoisCourt = (m) => fmtMoisCourt.format(dateDe(m + "-01"));
const joursDansMois = (m) => { const [a, n] = m.split("-").map(Number); return new Date(a, n, 0).getDate(); };
const moisAvant = (m) => { const [a, n] = m.split("-").map(Number); const d = new Date(a, n - 2, 1); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}`; };
const moisApres = (m) => { const [a, n] = m.split("-").map(Number); const d = new Date(a, n, 1); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}`; };
const ptsTexte = (n) => `${fmtNombre.format(n)} pt${n > 1 ? "s" : ""}`;
const estJour = (k) => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k);

/* Ce qui a été fait, jour par jour : Map "AAAA-MM-JJ" → { appli: nombre }. Lecture seule. */
function actionsParJour() {
  const auj = cleDe(new Date());
  const jours = new Map();
  const ajoute = (k, id, n = 1) => {
    if (!estJour(k) || k > auj || !(n > 0)) return;
    let j = jours.get(k);
    if (!j) { j = {}; jours.set(k, j); }
    j[id] = (j[id] || 0) + n;
  };
  const LECTEURS = {
    habitudes(d) { for (const [k, v] of Object.entries(d.jours)) if (Array.isArray(v)) ajoute(k, "habitudes", new Set(v.filter(Boolean)).size); },
    maxilla(d) { for (const [k, v] of Object.entries(d.jours)) if (v && Array.isArray(v.ex)) ajoute(k, "maxilla", new Set(v.ex.filter(Boolean)).size); },
    // Une tâche compte le jour où elle a été cochée (sinon, le jour où elle était prévue).
    todo(d) {
      for (const t of d.taches) {
        if (!t || !t.fait) continue;
        const quand = Number(t.faitA) > 0 ? cleDe(new Date(Number(t.faitA))) : t.jour;
        ajoute(quand, "todo");
      }
    },
    journal(d) { for (const [k, v] of Object.entries(d.jours)) if (v && typeof v === "object") ajoute(k, "journal"); },
    salle(d) { for (const s of d.seances) if (s && s.fin && s.debut) ajoute(jourDeIso(s.debut), "salle"); },
  };
  for (const id of ORDRE_MOIS) {
    const a = APPLI[id];
    if (!a) continue;
    const l = lireAppli(a);
    if (!l.valide) continue;
    try { LECTEURS[id](l.donnees); } catch (e) { /* une appli illisible ne bloque pas les autres */ }
  }
  return jours;
}

/* Tous les mois, du premier jour noté jusqu'au mois en cours. */
function bilansMois() {
  const jours = actionsParJour();
  const courant = cleDe(new Date()).slice(0, 7);
  const parMois = new Map();
  const bilan = (m) => {
    let b = parMois.get(m);
    if (!b) {
      b = { mois: m, total: 0, apps: {}, jours: Array.from({ length: joursDansMois(m) }, () => ({ total: 0, apps: {} })) };
      parMois.set(m, b);
    }
    return b;
  };
  for (const [k, actions] of jours) {
    const b = bilan(k.slice(0, 7));
    const jour = b.jours[Number(k.slice(8)) - 1];
    for (const [id, n] of Object.entries(actions)) {
      const pts = n * POINTS_MOIS[id];
      b.total += pts; jour.total += pts;
      jour.apps[id] = (jour.apps[id] || 0) + n;
      const x = b.apps[id] || (b.apps[id] = { n: 0, pts: 0 });
      x.n += n; x.pts += pts;
    }
  }
  bilan(courant);
  // Les mois sans rien entre deux mois notés restent dans l'historique (à 0).
  const tous = [...parMois.keys()].sort();
  for (let m = tous[0]; m < courant; m = moisApres(m)) bilan(m);
  const liste = [...parMois.values()].sort((a, b) => (a.mois < b.mois ? -1 : 1));
  for (const b of liste) {
    let cumul = 0;
    b.cumul = b.jours.map((j) => (cumul += j.total));
  }
  return { liste, parMois, courant };
}

/* Points du mois jusqu'au jour n (inclus). */
const cumulAu = (b, n) => (b && b.cumul.length ? b.cumul[Math.min(n, b.cumul.length) - 1] : 0);

/* =========================================================
   Sur l'accueil : le score du mois, à côté du score journée
   ========================================================= */
function rendreScoreMois(B) {
  const b = B.parMois.get(B.courant);
  const jour = new Date().getDate();
  const avant = B.parMois.get(moisAvant(B.courant));
  $("mois-nombre").textContent = fmtNombre.format(b.total);
  $("mois-etiquette").textContent = `pts en ${nomMoisCourt(B.courant)}`;
  const ecart = avant ? b.total - cumulAu(avant, jour) : null;
  const e = $("mois-ecart");
  e.hidden = ecart === null;
  if (ecart !== null) {
    e.textContent = ecart ? `${ecart > 0 ? "▲ +" : "▼ −"}${fmtNombre.format(Math.abs(ecart))} vs ${nomMoisCourt(avant.mois)}` : `= ${nomMoisCourt(avant.mois)}`;
    e.className = "mois-ecart " + (ecart > 0 ? "plus" : ecart < 0 ? "moins" : "");
  }
  $("score-mois").setAttribute("aria-label", `Score du mois : ${ptsTexte(b.total)} en ${nomMoisCourt(B.courant)}` +
    (ecart !== null ? `, ${ecart >= 0 ? "+" : ""}${ecart} par rapport à ${nomMoisCourt(avant.mois)} au même jour` : "") + ". Voir la progression");
}

/* =========================================================
   L'onglet « Mois » : progression et historique
   ========================================================= */
let moisChoisi = null; // "AAAA-MM" ; null = le mois en cours
let derniersBilans = null;
let jourChoisi = null; // le jour touché dans le graphique « Jour par jour »

function rendreVueMois() {
  const B = bilansMois();
  derniersBilans = B;
  if (!moisChoisi || !B.parMois.has(moisChoisi)) moisChoisi = B.courant;
  const m = moisChoisi, b = B.parMois.get(m), enCours = m === B.courant;
  const avant = B.parMois.get(moisAvant(m)) || null;
  const premier = B.liste[0].mois;

  // Choix du mois
  $("mois-nom").textContent = nomMois(m);
  $("mois-prec").disabled = m <= premier;
  $("mois-suiv").disabled = m >= B.courant;

  // Le chiffre du mois
  const nbJours = enCours ? new Date().getDate() : b.jours.length;
  const record = Math.max(...B.liste.map((x) => x.total));
  const meilleur = b.total > 0 && b.total === record && B.liste.filter((x) => x.total > 0).length > 1;
  const comparaison = !avant ? "" : enCours
    ? ecartTexte(b.total - cumulAu(avant, nbJours), `le ${nbJours === 1 ? "1er" : nbJours} ${nomMoisCourt(avant.mois)}`, true)
    : ecartTexte(b.total - avant.total, nomMoisCourt(avant.mois));
  $("mois-hero").replaceChildren(
    el("div", { class: "hero-ligne" },
      el("b", { class: "hero-nombre" }, fmtNombre.format(b.total)),
      el("span", { class: "hero-unite" }, b.total > 1 ? "points" : "point"),
      meilleur ? el("span", { class: "badge-record" }, "🏆 Meilleur mois") : null),
    el("p", { class: "hero-sous" }, [
      enCours ? `${ptsTexte(Math.round(b.total / Math.max(1, nbJours)))} par jour en moyenne` : `${ptsTexte(Math.round(b.total / nbJours))} par jour en moyenne`,
      comparaison,
    ].filter(Boolean).join(" · ")));

  rendreCourbe(b, avant, enCours ? nbJours : b.jours.length);
  if (jourChoisi && (jourChoisi.m !== m)) jourChoisi = null;
  rendreBarres(b, enCours ? nbJours : b.jours.length);
  rendreParAppli(b);
  rendreHistorique(B);
}
function ecartTexte(ecart, quoi, auJour = false) {
  if (ecart === 0) return auJour ? `autant que ${quoi}` : `autant qu'en ${quoi}`;
  return `${ecart > 0 ? "+" : "−"}${ptsTexte(Math.abs(ecart))} vs ${quoi}`;
}

/* ---------- La courbe : points cumulés du mois, et le mois d'avant en pointillés ---------- */
function rendreCourbe(b, avant, jusquA) {
  const boite = $("mois-courbe");
  const W = Math.max(260, boite.clientWidth || 320), H = 168;
  const g = { l: 6, r: 44, t: 14, b: 24 };
  const n = b.jours.length;
  const serieA = b.cumul.slice(0, jusquA);
  const serieB = avant ? avant.cumul.slice(0, n) : [];
  const max = Math.max(10, ...serieA, ...serieB);
  const x = (i) => g.l + (i / Math.max(1, n - 1)) * (W - g.l - g.r);
  const y = (v) => H - g.b - (v / max) * (H - g.t - g.b);
  const chemin = (s) => s.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const graduations = [0, Math.round(max / 2), max].map((v) =>
    `<line class="grille-l" x1="${g.l}" x2="${W - g.r}" y1="${y(v)}" y2="${y(v)}"/><text class="axe" x="${W - g.r + 6}" y="${y(v) + 4}">${fmtNombre.format(v)}</text>`).join("");
  const reperes = [1, 10, 20, n].map((j) => `<text class="axe" x="${x(j - 1)}" y="${H - 6}" text-anchor="${j === 1 ? "start" : j === n ? "end" : "middle"}">${j}</text>`).join("");
  const fin = serieA.length - 1;
  boite.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Points cumulés en ${nomMoisCourt(b.mois)}${avant ? `, comparés à ${nomMoisCourt(avant.mois)}` : ""}">
    ${graduations}${reperes}
    ${serieB.length ? `<path class="ligne-avant" d="${chemin(serieB)}"/>` : ""}
    ${serieA.length ? `<path class="ligne-mois" d="${chemin(serieA)}"/><circle class="point-mois" cx="${x(fin)}" cy="${y(serieA[fin])}" r="4.5"/>` : ""}
    <line id="courbe-repere" class="repere" y1="${g.t}" y2="${H - g.b}" visibility="hidden"/>
  </svg><div id="courbe-bulle" class="bulle" hidden></div>`;
  $("mois-legende").replaceChildren(
    el("span", { class: "leg" }, el("i", { class: "leg-mois" }), nomMois(b.mois)),
    avant ? el("span", { class: "leg" }, el("i", { class: "leg-avant" }), majuscule(nomMoisCourt(avant.mois))) : null);
  // Survol / doigt : le cumul du jour, et celui du mois d'avant au même jour.
  const svg = boite.querySelector("svg"), rep = $("courbe-repere"), bulle = $("courbe-bulle");
  const montrer = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - g.l) / (W - g.l - g.r)) * (n - 1))));
    rep.setAttribute("x1", x(i)); rep.setAttribute("x2", x(i)); rep.setAttribute("visibility", "visible");
    const a = i < serieA.length ? ptsTexte(serieA[i]) : "à venir";
    bulle.replaceChildren(el("b", {}, `${i + 1} ${nomMoisCourt(b.mois)}`), el("span", {}, a),
      serieB.length > i ? el("small", {}, `${majuscule(nomMoisCourt(avant.mois))} : ${ptsTexte(serieB[i])}`) : null);
    bulle.hidden = false;
    const bx = (x(i) / W) * r.width;
    bulle.style.left = `${Math.max(4, Math.min(r.width - bulle.offsetWidth - 4, bx - bulle.offsetWidth / 2))}px`;
  };
  const cacher = () => { rep.setAttribute("visibility", "hidden"); bulle.hidden = true; };
  svg.addEventListener("pointerdown", montrer);
  svg.addEventListener("pointermove", montrer);
  svg.addEventListener("pointerleave", cacher);
  svg.addEventListener("pointerup", (ev) => { if (ev.pointerType !== "mouse") setTimeout(cacher, 1600); });
}

/* ---------- Jour par jour : une barre par jour, touche-la pour le détail ---------- */
function rendreBarres(b, jusquA) {
  const boite = $("mois-barres");
  const n = b.jours.length;
  const max = Math.max(10, ...b.jours.map((j) => j.total));
  const aujourdHui = derniersBilans && b.mois === derniersBilans.courant ? new Date().getDate() : 0;
  boite.style.setProperty("--n", n);
  boite.replaceChildren(...b.jours.map((j, i) => el("button", {
    type: "button",
    class: "barre" + (i + 1 > jusquA ? " futur" : "") + (i + 1 === aujourdHui ? " auj" : "") + (jourChoisi && jourChoisi.m === b.mois && jourChoisi.i === i ? " choisi" : ""),
    "aria-label": `${i + 1} ${nomMoisCourt(b.mois)} : ${ptsTexte(j.total)}`,
    onclick: () => { jourChoisi = jourChoisi && jourChoisi.i === i && jourChoisi.m === b.mois ? null : { m: b.mois, i }; rendreBarres(b, jusquA); },
  }, el("i", { style: `height:${j.total ? Math.max(4, (j.total / max) * 100) : 0}%` }))));
  const det = $("mois-jour");
  if (!jourChoisi || jourChoisi.m !== b.mois) {
    const meilleur = b.jours.reduce((best, j, i) => (j.total > (best ? b.jours[best.i].total : 0) ? { i } : best), null);
    det.replaceChildren(meilleur
      ? el("span", {}, "Meilleur jour : ", el("b", {}, `${meilleur.i + 1} ${nomMoisCourt(b.mois)}`), ` · ${ptsTexte(b.jours[meilleur.i].total)}`)
      : el("span", {}, "Pas encore de points ce mois-ci."));
    return;
  }
  const j = b.jours[jourChoisi.i];
  const libelle = majuscule(fmtLong.format(dateDe(`${b.mois}-${deux(jourChoisi.i + 1)}`)));
  det.replaceChildren(
    el("span", {}, el("b", {}, libelle), ` · ${ptsTexte(j.total)}`),
    el("span", { class: "jour-apps" }, ORDRE_MOIS.filter((id) => j.apps[id]).map((id) =>
      el("span", { class: "jour-app" }, el("img", { src: iconeDe(APPLI[id]), alt: "", width: "16", height: "16" }),
        `${pl(j.apps[id], ...UNITES_MOIS[id])} · ${ptsTexte(j.apps[id] * POINTS_MOIS[id])}`))));
}

/* ---------- Par appli ---------- */
function rendreParAppli(b) {
  const max = Math.max(1, ...ORDRE_MOIS.map((id) => (b.apps[id] ? b.apps[id].pts : 0)));
  $("mois-apps").replaceChildren(...ORDRE_MOIS.map((id) => {
    const a = APPLI[id], x = b.apps[id] || { n: 0, pts: 0 };
    return el("div", { class: "mois-appli", style: `--c:${a.couleur}` },
      el("img", { src: iconeDe(a), alt: "", width: "30", height: "30" }),
      el("div", { class: "txt" },
        el("div", { class: "ligne" }, el("b", {}, a.nom), el("span", { class: "pts" }, ptsTexte(x.pts))),
        el("small", {}, `${pl(x.n, ...UNITES_MOIS[id])} · ${POINTS_MOIS[id]} pt${POINTS_MOIS[id] > 1 ? "s" : ""} chacune`.replace("chacune", id === "salle" || id === "maxilla" ? "chacun" : "chacune")),
        el("span", { class: "part-barre", "aria-hidden": "true" }, el("i", { style: `width:${(x.pts / max) * 100}%` }))));
  }));
}

/* ---------- Historique : tous les mois, du plus récent au plus ancien ---------- */
function rendreHistorique(B) {
  const record = Math.max(1, ...B.liste.map((x) => x.total));
  $("mois-historique").replaceChildren(...[...B.liste].reverse().map((b) => {
    const avant = B.parMois.get(moisAvant(b.mois));
    const evol = avant && b.mois !== B.courant && avant.total ? Math.round(((b.total - avant.total) / avant.total) * 100) : null;
    return el("button", { type: "button", class: "histo" + (b.mois === moisChoisi ? " choisi" : ""),
      onclick: () => { moisChoisi = b.mois; jourChoisi = null; rendreVueMois(); $("vue-mois").scrollIntoView({ behavior: reduit ? "auto" : "smooth" }); } },
      el("div", { class: "ligne" },
        el("b", {}, nomMois(b.mois)),
        b.mois === B.courant ? el("span", { class: "en-cours" }, "en cours") : null,
        b.total === record && b.total > 0 ? el("span", { class: "couronne", "aria-label": "meilleur mois" }, "🏆") : null,
        el("span", { class: "pts" }, ptsTexte(b.total))),
      el("span", { class: "histo-barre", "aria-hidden": "true" }, el("i", { style: `width:${(b.total / record) * 100}%` })),
      evol !== null ? el("small", { class: evol >= 0 ? "plus" : "moins" }, `${evol >= 0 ? "+" : ""}${evol} % vs ${nomMoisCourt(avant.mois)}`) : null);
  }));
}
