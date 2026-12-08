// Logbuch (§ 14): aus eingetragenen Büro- und Entsendungstagen Wochen, Kalender und Statistik bilden.
// Eingetragen werden nur Büro- und Entsendungstage; jeder vergangene Arbeitstag ohne Eintrag gilt als Homeoffice.
// Datumswerte sind ISO-Zeichenketten (YYYY-MM-DD); gerechnet wird in UTC, damit Zeitzonen keine Rolle spielen.
import { wochenDesJahres, bewerteKalenderwoche } from './kalender.js';
import { feiertage } from './feiertage.js';
import { berechneStatistik } from './statistik.js';
import { quote } from './regelwerk.js';
import { zaehleMinis } from './minis.js';

export const ARTEN = ['buero', 'entsendung'];
export const plusTage = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export const wochentag = (iso) => (new Date(Date.parse(iso)).getUTCDay() + 6) % 7; // 0 = Montag … 6 = Sonntag
export const montagVon = (iso) => plusTage(iso, -wochentag(iso));
// Unmögliche Daten wie 2026-13-01 ergeben NaN und damit false (statt einer Ausnahme)
export const gueltigesDatum = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s)) && new Date(Date.parse(s)).toISOString().slice(0, 10) === s;

export function kalenderwoche(montag) {
  const donnerstag = plusTage(montag, 3);
  const jahr = Number(donnerstag.slice(0, 4));
  const tagImJahr = (Date.parse(donnerstag) - Date.parse(`${jahr}-01-01`)) / 864e5;
  return { jahr, kw: Math.floor(tagImJahr / 7) + 1 };
}

// Kontext eines Mitglieds: { tage: { datum: art }, eintritt, bundesland, heute,
//   angekuendigt?: Set<montag>, beglaubigt?: { montag: name } }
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
    tage: daten.map((datum, i) => ({ datum, status: status[i], feiertag: feiertagVon(ctx, datum), aenderbar: aenderbar(datum), bestaetigtVon: ctx.tagBestaetigt?.[datum] ?? null })),
    ...bewerteKalenderwoche(status),
    angekuendigt: Boolean(ctx.angekuendigt?.has(montag)),
    bestaetigtVon: ctx.beglaubigt?.[montag] ?? null,
  };
}

// Jahreskalender im Format der Jahresübersicht
export function kalenderJahr(ctx, jahr) {
  return wochenDesJahres(jahr).map((w) => {
    const status = w.tage.map((d) => tagesstatus(ctx, d));
    const wertung = bewerteKalenderwoche(status);
    return { kw: w.kw, monat: w.monat, tage: w.tage, tagesstatus: status, ...wertung, bestaetigtVon: wertung.status === 'perfekt' ? ctx.beglaubigt?.[w.tage[0]] ?? null : null };
  });
}

// Alle Wochen seit dem Jahr des ersten Eintrags bis heute
export function wochenSeitBeginn(ctx) {
  const daten = Object.keys(ctx.tage).sort();
  if (!daten.length) return [];
  const wochen = [];
  for (let jahr = Number(daten[0].slice(0, 4)); jahr <= Number(ctx.heute.slice(0, 4)); jahr++) {
    for (const w of kalenderJahr(ctx, jahr)) wochen.push({ ...w, jahr });
  }
  return wochen;
}

// Statistik über alle Jahre seit dem ersten Eintrag; Ankündigungen (§ 15) fließen ein
export function statistikAus(ctx, wochen = wochenSeitBeginn(ctx)) {
  const eintraege = wochen.filter((w) => w.status !== 'offen').map((w) => {
    const n = (s) => w.tagesstatus.filter((x) => x === s).length;
    return {
      jahr: w.jahr, kw: w.kw, monat: w.monat, montag: w.tage[0], buerotage: n('buero'), entsendungstage: n('entsendung'),
      homeoffice: n('homeoffice'), feiertage: n('feiertag'), leer: !n('buero') && !n('entsendung'), angekuendigt: Boolean(ctx.angekuendigt?.has(w.tage[0])),
    };
  });
  return berechneStatistik(eintraege);
}

// Profil eines echten Mitglieds: Statistik, Quote im laufenden Jahr (§ 11), Mini-Erfolge, Beglaubigungen
export function profilAus(ctx, { bestaetigungenGegeben = 0 } = {}) {
  const wochen = wochenSeitBeginn(ctx);
  const statistik = statistikAus(ctx, wochen);
  const jahr = ctx.heute.slice(0, 4);
  const wpJahr = wochen.filter((w) => String(w.jahr) === jahr && w.status === 'perfekt').reduce((n, w) => n + w.wp, 0);
  const minis = zaehleMinis(wochen);
  minis.kaffeezeuge = bestaetigungenGegeben;
  return {
    statistik, wpJahr, minis,
    quote: quote({ wertpunkte: wpJahr, eintritt: ctx.eintritt, stichtag: ctx.heute }).quote,
    beglaubigt: wochen.filter((w) => w.bestaetigtVon).length,
  };
}
