// Statistik und Serien (§ 13a) aus Logbuch-Einträgen.
// Ein Eintrag: { jahr, kw, monat, buerotage, entsendungstage, homeoffice, urlaub, feiertage, krank,
//               angekuendigt, ziel }
// Vorbereitet für das spätere Tracking; wird bereits vom Server genutzt.
import { bewerteWoche } from './regelwerk.js';
import { erfolge } from './erfolge.js';

// Fortlaufende Wochennummer; mit Montagsdatum auch über Jahre mit 52 Wochen hinweg lückenlos
const wochenIndex = (e) => (e.montag ? Math.round(Date.parse(e.montag) / 6048e5) : e.jahr * 53 + e.kw);

export function berechneStatistik(eintraege = []) {
  const wochen = [...eintraege]
    .sort((a, b) => wochenIndex(a) - wochenIndex(b))
    .map((e) => ({ ...e, ...bewerteWoche(e) }));

  const s = {
    // leer: Woche ohne eigenen Eintrag (nur aus dem Kalender ergänzt)
    eintraege: wochen.filter((w) => !w.leer).length, gesamt: 0, klasseA: 0, klasseB: 0, wpGesamt: 0,
    maxImJahr: 0, maxWpImJahr: 0, maxEntsendung: 0, genauEinEntsendungstag: false,
    aktuelleSerie: 0, besteSerie: 0, besteSerieA: 0, serienAb3: 0, bestmarkeGebrochen: false,
    angekuendigtGeschafft: 0, angekuendigtGescheitert: 0, monate: [], ziele: [],
  };
  const proJahr = {};
  let serie = 0, serieA = 0, letzteWoche = null;

  for (const w of wochen) {
    // Lücken im Logbuch gelten als nicht gemeldet und beenden die Serie.
    if (letzteWoche !== null && wochenIndex(w) - letzteWoche > 1) { if (serie >= 3) s.serienAb3++; serie = 0; serieA = 0; }
    letzteWoche = wochenIndex(w);

    if (w.status === 'neutral') continue; // § 13a: neutral, Serie pausiert
    if (w.status === 'verfehlt') {
      if (serie >= 3) s.serienAb3++;
      serie = 0; serieA = 0;
      if (w.angekuendigt) s.angekuendigtGescheitert++;
      continue;
    }
    s.gesamt++; s.wpGesamt += w.wp;
    w.klasse === 'A' ? s.klasseA++ : s.klasseB++;
    s.maxEntsendung = Math.max(s.maxEntsendung, w.entsendungstage || 0);
    if (w.entsendungstage === 1) s.genauEinEntsendungstag = true;
    if (w.angekuendigt) s.angekuendigtGeschafft++;
    if (w.monat && !s.monate.includes(w.monat)) s.monate.push(w.monat);
    if (w.ziel) s.ziele.push(String(w.ziel).toLowerCase());
    const j = (proJahr[w.jahr] ??= { anzahl: 0, wp: 0 });
    j.anzahl++; j.wp += w.wp;

    serie++; serieA = w.klasse === 'A' ? serieA + 1 : 0;
    if (s.besteSerie >= 1 && serie > s.besteSerie && serie - 1 === s.besteSerie && s.serienAb3 > 0) s.bestmarkeGebrochen = true;
    s.besteSerie = Math.max(s.besteSerie, serie);
    s.besteSerieA = Math.max(s.besteSerieA, serieA);
  }
  if (serie >= 3) s.serienAb3++;
  s.aktuelleSerie = serie;
  for (const j of Object.values(proJahr)) {
    s.maxImJahr = Math.max(s.maxImJahr, j.anzahl);
    s.maxWpImJahr = Math.max(s.maxWpImJahr, j.wp);
  }
  s.freigeschaltet = erfolge.filter((e) => e.pruefe && e.pruefe(s)).map((e) => e.id);
  return s;
}
