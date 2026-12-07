// Kalenderdaten für die Jahresübersicht.
// Tagesstatus: buero | entsendung | homeoffice | feiertag | frei (vor Eintritt / Zukunft)
// Erfasst werden nur Büro- und Entsendungstage; jeder andere Arbeitstag gilt als Homeoffice (§ 14).
// Feiertage kommen automatisch aus dem Bundesland der Stammdaten (§ 6).
import { bewerteWoche } from './regelwerk.js';
import { feiertage } from './feiertage.js';


const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Montag der ISO-KW 1
function ersterMontag(jahr) {
  const j4 = new Date(jahr, 0, 4);
  const tag = (j4.getDay() + 6) % 7;
  return new Date(jahr, 0, 4 - tag);
}

export function wochenDesJahres(jahr) {
  const wochen = [];
  let m = ersterMontag(jahr);
  for (let kw = 1; kw <= 53; kw++) {
    const tage = [0, 1, 2, 3, 4].map((i) => new Date(m.getFullYear(), m.getMonth(), m.getDate() + i));
    if (kw === 53 && tage[3].getFullYear() !== jahr) break;
    wochen.push({ kw, tage: tage.map(iso), monat: tage[3].getMonth() + 1 });
    m = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 7);
  }
  return wochen;
}

// Fasst Tagesstatus einer Woche zusammen und bewertet sie nach § 10a.
export function bewerteKalenderwoche(status) {
  const n = (s) => status.filter((x) => x === s).length;
  if (status.includes('frei')) return { status: 'offen', wp: 0, klasse: null };
  return bewerteWoche({ buerotage: n('buero'), entsendungstage: n('entsendung'), homeoffice: n('homeoffice'), feiertage: n('feiertag') });
}

// Beispieldaten, solange das Logbuch nicht freigeschaltet ist.
function zufall(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export const DEMO_PERSONEN = [
  { id: 'ich', name: 'Ich', geschlecht: 'm', bundesland: 'NW', eintritt: '2026-04-01', seed: 7, fleiss: 0.55 },
  { id: 'kollege', name: 'Kollege', geschlecht: 'm', bundesland: 'NW', eintritt: '2025-01-01', seed: 42, fleiss: 0.5 },
  { id: 'reisende', name: 'Kollegin (Vertrieb)', geschlecht: 'w', bundesland: 'BY', eintritt: '2024-06-01', seed: 99, fleiss: 0.45, reisen: 0.35 },
];

export function demoKalender(personId, jahr = 2026, stichtag = '2026-12-11') {
  const p = DEMO_PERSONEN.find((x) => x.id === personId) || DEMO_PERSONEN[0];
  const r = zufall(p.seed);
  const ft = feiertage(jahr, p.bundesland);
  const urlaubsWochen = new Set([14 + Math.floor(r() * 4), 30 + Math.floor(r() * 3), 31 + Math.floor(r() * 3), 43]);
  return wochenDesJahres(jahr).map((w) => {
    const modus = r();
    const perfektVersuch = modus < 0.14;
    const reiseWoche = r() < (p.reisen || 0.08);
    const status = w.tage.map((tag, i) => {
      if (tag < p.eintritt || tag > stichtag) return 'frei';
      if (ft[tag]) return 'feiertag';
      if (urlaubsWochen.has(w.kw)) return 'homeoffice'; // Urlaub wird nicht erfasst
      if (reiseWoche && i >= 1 && i <= 3 && r() < 0.8) return 'entsendung';
      if (perfektVersuch) return 'buero';
      // Dienstag ist der Easy-Tag, Mittwoch gibt es Waffeln.
      const lust = [0.45, 0.9, 0.85, 0.5, 0.25][i] * (p.fleiss / 0.5);
      return r() < lust ? 'buero' : 'homeoffice';
    });
    const wertung = bewerteKalenderwoche(status);
    // § 14a: optionale Beglaubigung durch genau einen anderen Spieler
    const andere = DEMO_PERSONEN.filter((x) => x.id !== p.id);
    const bestaetigtVon = wertung.status === 'perfekt' && r() < 0.6 ? andere[Math.floor(r() * andere.length)].id : null;
    return { kw: w.kw, monat: w.monat, tage: w.tage, tagesstatus: status, ...wertung, bestaetigtVon };
  });
}
