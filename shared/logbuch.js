// Logbuch (§ 14): aus eingetragenen Büro- und Entsendungstagen Wochen, Kalender und Statistik bilden.
// Eingetragen werden nur Büro- und Entsendungstage; jeder vergangene Arbeitstag ohne Eintrag gilt als Homeoffice.
// Datumswerte sind ISO-Zeichenketten (YYYY-MM-DD); gerechnet wird in UTC, damit Zeitzonen keine Rolle spielen.
import { wochenDesJahres, bewerteKalenderwoche } from './kalender.js';
import { feiertage } from './feiertage.js';
import { berechneStatistik } from './statistik.js';

export const ARTEN = ['buero', 'entsendung'];
export const plusTage = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export const wochentag = (iso) => (new Date(Date.parse(iso)).getUTCDay() + 6) % 7; // 0 = Montag … 6 = Sonntag
export const montagVon = (iso) => plusTage(iso, -wochentag(iso));
export const gueltigesDatum = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && new Date(Date.parse(s)).toISOString().slice(0, 10) === s;

export function kalenderwoche(montag) {
  const donnerstag = plusTage(montag, 3);
  const jahr = Number(donnerstag.slice(0, 4));
  const tagImJahr = (Date.parse(donnerstag) - Date.parse(`${jahr}-01-01`)) / 864e5;
  return { jahr, kw: Math.floor(tagImJahr / 7) + 1 };
}

// Kontext eines Spielers: { tage: { datum: art }, eintritt, bundesland, heute }
function feiertagVon(ctx, datum) {
  ctx.ftCache ??= {};
  const jahr = datum.slice(0, 4);
  ctx.ftCache[jahr] ??= feiertage(Number(jahr), ctx.bundesland);
  return ctx.ftCache[jahr][datum] || null;
}

export function tagesstatus(ctx, datum) {
  if (datum < ctx.eintritt) return 'frei';
  if (feiertagVon(ctx, datum)) return 'feiertag';
  if (ctx.tage[datum]) return ctx.tage[datum];
  return datum < ctx.heute ? 'homeoffice' : 'frei'; // heute ohne Eintrag ist noch offen
}

export function wocheAb(ctx, montag, aenderbar = () => false) {
  const daten = [0, 1, 2, 3, 4].map((i) => plusTage(montag, i));
  const status = daten.map((d) => tagesstatus(ctx, d));
  return {
    ...kalenderwoche(montag), montag,
    tage: daten.map((datum, i) => ({ datum, status: status[i], feiertag: feiertagVon(ctx, datum), aenderbar: aenderbar(datum) })),
    ...bewerteKalenderwoche(status),
  };
}

// Jahreskalender im Format der Jahresübersicht
export function kalenderJahr(ctx, jahr) {
  return wochenDesJahres(jahr).map((w) => {
    const status = w.tage.map((d) => tagesstatus(ctx, d));
    return { kw: w.kw, monat: w.monat, tage: w.tage, tagesstatus: status, ...bewerteKalenderwoche(status), bestaetigtVon: null };
  });
}

// Statistik über alle Jahre seit dem ersten Eintrag
export function statistikAus(ctx) {
  const daten = Object.keys(ctx.tage).sort();
  if (!daten.length) return berechneStatistik([]);
  const eintraege = [];
  for (let jahr = Number(daten[0].slice(0, 4)); jahr <= Number(ctx.heute.slice(0, 4)); jahr++) {
    for (const w of kalenderJahr(ctx, jahr)) {
      if (w.status === 'offen') continue;
      const n = (s) => w.tagesstatus.filter((x) => x === s).length;
      eintraege.push({ jahr, kw: w.kw, monat: w.monat, montag: w.tage[0], buerotage: n('buero'), entsendungstage: n('entsendung'), homeoffice: n('homeoffice'), feiertage: n('feiertag'), leer: !n('buero') && !n('entsendung') });
    }
  }
  return berechneStatistik(eintraege);
}
