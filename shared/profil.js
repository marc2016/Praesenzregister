// Mitgliedsprofil: Erfolge, Mini-Erfolge (mit Zähler, § 13c), Kennzahlen und Titel.
// Solange das Logbuch nicht freigeschaltet ist, aus den Beispieldaten berechnet.
import { demoKalender, DEMO_PERSONEN } from './kalender.js';
import { berechneStatistik } from './statistik.js';
import { erfolge, miniErfolge } from './erfolge.js';
import { quote, titel } from './regelwerk.js';
import { zaehleMinis } from './minis.js';
import { bewerteErrungenschaften } from './errungenschaften.js';

const STICHTAG = '2026-12-11';

export { zaehleMinis } from './minis.js';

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
  // Errungenschaften aus denselben Beispielwochen
  const namen = Object.fromEntries(DEMO_PERSONEN.map((x) => [x.id, x.name]));
  for (const p of profile) {
    const person = DEMO_PERSONEN.find((x) => x.id === p.id);
    const tage = {}, beglaubigt = {};
    for (const w of p._wochen) {
      w.tage.forEach((d, i) => { if (['buero', 'entsendung'].includes(w.tagesstatus[i])) tage[d] = w.tagesstatus[i]; });
      if (w.bestaetigtVon) beglaubigt[w.tage[0]] = namen[w.bestaetigtVon];
    }
    const gegeben = profile.flatMap((x) => x._wochen).filter((w) => w.bestaetigtVon === p.id).map((w) => w.tage[0]);
    p.errungenschaften = bewerteErrungenschaften({ tage, beglaubigt, gegeben, eintritt: person.eintritt, bundesland: person.bundesland, heute: STICHTAG });
  }
  for (const p of profile) delete p._wochen;
  return vergebeTitel(profile);
}

// § 12, § 12a: Die beste Quote trägt den Titel; bei Gleichstand Klasse-A-Wochen, Beglaubigungen, Wertpunkte.
// nurMitPunkten: ohne eine einzige Wertung im Jahr gibt es keinen Präsenzmeister.
// jahr: abgeschlossenes Jahr – der Titel ist nach § 12c festgeschrieben („Präsenzmeister 2026“).
export function vergebeTitel(profile, { nurMitPunkten = false, jahr = null } = {}) {
  const kandidaten = profile.filter((p) => !nurMitPunkten || p.quote > 0);
  const spitze = [...kandidaten].sort((a, b) => b.quote - a.quote || b.statistik.klasseA - a.statistik.klasseA || b.beglaubigt - a.beglaubigt || b.statistik.wpGesamt - a.statistik.wpGesamt)[0];
  for (const p of profile) {
    p.titel = p !== spitze ? 'Mitglied' : jahr ? `${titel('jahresmeister', p.geschlecht)} ${jahr}` : titel('praesenzmeister', p.geschlecht);
    p.istMeister = p === spitze;
  }
  return profile;
}
