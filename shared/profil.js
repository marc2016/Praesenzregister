// Spielerprofil: Erfolge, Mini-Erfolge (mit Zähler, § 13c), Kennzahlen und Titel.
// Solange das Logbuch nicht freigeschaltet ist, aus den Beispieldaten berechnet.
import { demoKalender, DEMO_PERSONEN } from './kalender.js';
import { berechneStatistik } from './statistik.js';
import { erfolge, miniErfolge } from './erfolge.js';
import { quote, titel } from './regelwerk.js';

const STICHTAG = '2026-12-11';

// Zählt Mini-Erfolge je Woche. Gezählt werden nur echte Bürotage.
export function zaehleMinis(wochen) {
  const z = Object.fromEntries(miniErfolge.map((m) => [m.id, 0]));
  for (const w of wochen) {
    const b = w.tagesstatus.map((s) => s === 'buero');
    let lauf = 0, maxLauf = 0;
    for (const x of b) { lauf = x ? lauf + 1 : 0; maxLauf = Math.max(maxLauf, lauf); }
    if (b.some(Boolean)) z.schritt++;
    if (maxLauf >= 2) z.doppeltag++;
    if (maxLauf >= 3) z.dreisprung++;
    if (maxLauf >= 4) z.zielgerade++;
    if (b[0] && b[1] && b[2]) z.bergfest++;
    if (b[0]) z.montagsstart++;
    if (b[1]) z.easytag++;
    if (b[2]) z.waffeltag++;
    if (b[4]) z.freitagsmut++;
  }
  return z;
}

function eintraegeAus(wochen) {
  return wochen.filter((w) => w.status !== 'offen').map((w) => {
    const n = (s) => w.tagesstatus.filter((x) => x === s).length;
    return { jahr: 2026, kw: w.kw, monat: w.monat, buerotage: n('buero'), entsendungstage: n('entsendung'), homeoffice: n('homeoffice'), urlaub: n('urlaub'), feiertage: n('feiertag'), krank: n('krank') };
  });
}

export function profilFuer(personId) {
  const person = DEMO_PERSONEN.find((p) => p.id === personId) || DEMO_PERSONEN[0];
  const wochen = demoKalender(person.id, 2026, STICHTAG);
  const statistik = berechneStatistik(eintraegeAus(wochen));
  const q = quote({ wertpunkte: statistik.wpGesamt, eintritt: person.eintritt, stichtag: STICHTAG });
  return {
    id: person.id, name: person.name, geschlecht: person.geschlecht, eintritt: person.eintritt,
    statistik, quote: q.quote,
    erfolge: erfolge.filter((e) => statistik.freigeschaltet.includes(e.id)),
    beglaubigt: wochen.filter((w) => w.bestaetigtVon).length,
    _wochen: wochen,
    minis: zaehleMinis(wochen),
  };
}

// Alle Profile samt Titel: Die beste Quote trägt den Titel nach § 12a.
export function alleProfile() {
  const profile = DEMO_PERSONEN.map((p) => profilFuer(p.id));
  // Mini-Erfolg Kaffeeküchenzeuge: Bestätigungen, die man anderen gegeben hat
  for (const p of profile) p.minis.kaffeezeuge = profile.flatMap((x) => x._wochen).filter((w) => w.bestaetigtVon === p.id).length;
  for (const p of profile) delete p._wochen;
  return vergebeTitel(profile);
}

// § 12, § 12a: Die beste Quote trägt den Titel; bei Gleichstand Klasse-A-Wochen, Beglaubigungen, Wertpunkte.
// nurMitPunkten: ohne eine einzige Wertung im Jahr gibt es keinen Präsenzmeister.
export function vergebeTitel(profile, { nurMitPunkten = false } = {}) {
  const kandidaten = profile.filter((p) => !nurMitPunkten || p.quote > 0);
  const spitze = [...kandidaten].sort((a, b) => b.quote - a.quote || b.statistik.klasseA - a.statistik.klasseA || b.beglaubigt - a.beglaubigt || b.statistik.wpGesamt - a.statistik.wpGesamt)[0];
  for (const p of profile) {
    p.titel = p === spitze ? titel('praesenzmeister', p.geschlecht) : ({ m: 'Spieler', w: 'Spielerin', d: 'Spieler:in' }[p.geschlecht] ?? 'Spieler:in');
    p.istMeister = p === spitze;
  }
  return profile;
}
