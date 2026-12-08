// Errungenschaften – zusätzlich zu den 50 amtlichen Erfolgen (§ 13) und den Mini-Erfolgen.
// Nach dem Vorbild von Apple Fitness: Monats-Challenges, limitierte Auszeichnungen und
// dauerhafte Auszeichnungen mit Stufen. Jede kann mehrfach verdient werden (je Monat bzw. Stufe).
//
// ─── Neue Errungenschaft hinzufügen ──────────────────────────────────────────────────────────
// Unten in KATALOG einen Eintrag mit einem der drei Bausteine ergänzen:
//
//   monatsChallenge({ id, name, icon, farbe, zaehlt, ziel, text })
//       Jeden Kalendermonat neu. ziel: Zahl oder Funktion ({ vorher }) => Zahl,
//       vorher = erreichter Wert im Vormonat (null im ersten Monat) – so passt sich das Ziel an.
//   limitiert({ id, name, icon, farbe, zaehlt, ziel, von, bis, text })
//       Nur zwischen von und bis (ISO-Datum, jeweils einschließlich) zu verdienen.
//   dauerhaft({ id, name, icon, farbe, zaehlt, stufen, text })
//       Ohne Zeitraum; jede Stufe (z. B. [25, 50, 100]) ist eine eigene Verleihung.
//
// zaehlt: was gezählt wird – ein Eintrag aus ZAEHLT (unten) oder eine eigene Funktion
//   (basis) => ['2026-12-01', …], die für jedes zählende Ereignis ein Datum liefert.
// icon:  Name eines Material Design Icons (pictogrammers.com/library/mdi), danach `npm run icons`.
// farbe: Farbe des Fortschrittsrings.
// text:  (ziel, zeitraum) => Beschreibung, z. B. (z) => `${z} Bürotage im Monat`.
// ──────────────────────────────────────────────────────────────────────────────────────────────
import { plusTage, wochenSeitBeginn } from './logbuch.js';

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const dm = (iso) => `${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}.`;

// Was gezählt werden kann. Jede Funktion liefert die Daten der zählenden Ereignisse.
// basis: { tage: [{ datum, art }], wochen: [Kalenderwochen mit tage, status, klasse, bestaetigtVon], ctx }
export const ZAEHLT = {
  bueroTage: (b) => b.tage.filter((t) => t.art === 'buero').map((t) => t.datum),
  entsendungsTage: (b) => b.tage.filter((t) => t.art === 'entsendung').map((t) => t.datum),
  praesenzTage: (b) => b.tage.map((t) => t.datum), // Büro oder Entsendung
  // Eine Woche zählt an ihrem Freitag
  perfekteWochen: (b) => b.wochen.filter((w) => w.status === 'perfekt').map((w) => w.tage[4]),
  reineWochen: (b) => b.wochen.filter((w) => w.status === 'perfekt' && w.klasse === 'A').map((w) => w.tage[4]),
  beglaubigteWochen: (b) => b.wochen.filter((w) => w.bestaetigtVon).map((w) => w.tage[4]),
  angekuendigtGeschafft: (b) => b.wochen.filter((w) => w.status === 'perfekt' && b.ctx.angekuendigt?.has(w.tage[0])).map((w) => w.tage[4]),
  // Bestätigungen, die man anderen gegeben hat (§ 14a), am Freitag der bestätigten Woche
  gegebeneBestaetigungen: (b) => (b.ctx.gegeben || []).map((montag) => plusTage(montag, 4)),
  // Bürotage an einem bestimmten Wochentag (1 = Montag … 5 = Freitag)
  bueroAm: (wochentag) => (b) => b.tage.filter((t) => t.art === 'buero' && new Date(Date.parse(t.datum)).getUTCDay() === wochentag).map((t) => t.datum),
};

// ─── Bausteine ────────────────────────────────────────────────────────────────────────────────
const zaehler = (z) => (typeof z === 'function' ? z : ZAEHLT[z]);

export function monatsChallenge({ zaehlt, ziel, ...rest }) {
  return { ...rest, art: 'monat', ereignisse: zaehler(zaehlt), ziel };
}
export function limitiert({ zaehlt, ziel = 1, von, bis, ...rest }) {
  return { ...rest, art: 'limitiert', ereignisse: zaehler(zaehlt), ziel, von, bis };
}
export function dauerhaft({ zaehlt, stufen, ...rest }) {
  return { ...rest, art: 'dauerhaft', ereignisse: zaehler(zaehlt), stufen };
}

// ─── Katalog ─────────────────────────────────────────────────────────────────────────────────
export const KATALOG = [
  // Monats-Challenges
  monatsChallenge({
    id: 'monatsziel', name: 'Monatsziel', icon: 'calendar-star', farbe: '#e0ae3e', zaehlt: 'praesenzTage',
    // Persönlich: zwei Tage mehr als im Vormonat, mindestens 8, höchstens 18
    ziel: ({ vorher }) => Math.min(18, Math.max(8, (vorher ?? 0) + 2)),
    text: (ziel, z) => `${ziel} Tage im Büro oder auf Entsendung im ${z.label}`,
  }),
  monatsChallenge({
    id: 'perfekter-monat', name: 'Perfekter Monat', icon: 'star-circle', farbe: '#1f6f5c', zaehlt: 'perfekteWochen', ziel: 2,
    text: (ziel, z) => `${ziel} Perfekte Wochen im ${z.label}`,
  }),

  // Limitierte Auszeichnungen
  limitiert({
    id: 'sommer-2026', name: 'Sommerpräsenz 2026', icon: 'sun-thermometer', farbe: '#f08c2e', zaehlt: 'praesenzTage', ziel: 20,
    von: '2026-07-01', bis: '2026-08-31', text: (ziel) => `${ziel} Präsenztage im Juli und August 2026`,
  }),
  limitiert({
    id: 'adventsendspurt-2026', name: 'Adventsendspurt 2026', icon: 'gift', farbe: '#c0392b', zaehlt: 'perfekteWochen',
    von: '2026-12-14', bis: '2026-12-18', text: () => 'Perfekte Woche vom 14. bis 18. Dezember 2026',
  }),
  limitiert({
    id: 'guter-vorsatz-2027', name: 'Guter Vorsatz 2027', icon: 'calendar-start', farbe: '#2f6fd1', zaehlt: 'praesenzTage', ziel: 3,
    von: '2027-01-04', bis: '2027-01-08', text: (ziel) => `${ziel} Präsenztage in der ersten Arbeitswoche 2027`,
  }),
  limitiert({
    id: 'weiberfastnacht-2027', name: 'Jeck im Dienst', icon: 'party-popper', farbe: '#c2185b', zaehlt: 'bueroTage',
    von: '2027-02-04', bis: '2027-02-04', text: () => 'An Weiberfastnacht 2027 im Büro',
  }),

  // Dauerhaft mit Stufen
  dauerhaft({
    id: 'bueroveteran', name: 'Büroveteran', icon: 'office-building-marker', farbe: '#14213d', zaehlt: 'bueroTage',
    stufen: [25, 50, 100, 250, 500], text: (ziel) => `${ziel} Bürotage`,
  }),
  dauerhaft({
    id: 'vielreisender', name: 'Vielreisender', icon: 'airplane-takeoff', farbe: '#2f6fd1', zaehlt: 'entsendungsTage',
    stufen: [10, 25, 50, 100], text: (ziel) => `${ziel} Entsendungstage`,
  }),
  dauerhaft({
    id: 'notar', name: 'Notar der Kaffeeküche', icon: 'stamper', farbe: '#8e44ad', zaehlt: 'gegebeneBestaetigungen',
    stufen: [1, 5, 10, 25], text: (ziel) => (ziel === 1 ? 'Eine Perfekte Woche eines Kollegen beglaubigt' : `${ziel} Perfekte Wochen von Kollegen beglaubigt`),
  }),
];

const ids = KATALOG.map((e) => e.id);
if (new Set(ids).size !== ids.length) throw new Error('Errungenschaften: doppelte id');

// ─── Auswertung ──────────────────────────────────────────────────────────────────────────────
// ctx wie in shared/logbuch.js: { tage, eintritt, bundesland, heute, angekuendigt?, beglaubigt?, gegeben? }
export function basisAus(ctx) {
  return {
    ctx,
    tage: Object.entries(ctx.tage).map(([datum, art]) => ({ datum, art })).sort((a, b) => a.datum.localeCompare(b.datum)),
    wochen: wochenSeitBeginn(ctx),
  };
}

function monatsZeitraeume(basis) {
  const { ctx } = basis;
  const erster = [basis.tage[0]?.datum ?? ctx.heute, ctx.heute].sort()[0];
  const start = [erster, ctx.eintritt].sort().at(-1).slice(0, 7);
  const liste = [];
  for (let m = start; m <= ctx.heute.slice(0, 7);) {
    const [j, mo] = m.split('-').map(Number);
    const naechster = mo === 12 ? `${j + 1}-01` : `${j}-${String(mo + 1).padStart(2, '0')}`;
    liste.push({ schluessel: m, label: `${MONATE[mo - 1]} ${j}`, von: `${m}-01`, bis: plusTage(`${naechster}-01`, -1) });
    m = naechster;
  }
  return liste;
}

// Ergebnis je Errungenschaft:
//   verliehen: [{ schluessel, label, ziel, am }]  – jede Verleihung mit Datum
//   aktuell:   { label, von, bis, wert, ziel, text, tageUebrig } | null  – laufender Zeitraum / nächste Stufe
//   status:    'aktiv' | 'demnaechst' | 'abgelaufen'
export function bewerte(e, basis) {
  const heute = basis.ctx.heute;
  const ereignisse = e.ereignisse(basis).filter((d) => d <= heute).sort();
  const im = (von, bis) => ereignisse.filter((d) => d >= von && d <= bis);
  const verliehen = [];
  let aktuell = null;
  let status = 'aktiv';

  if (e.art === 'monat') {
    let vorher = null;
    for (const z of monatsZeitraeume(basis)) {
      const treffer = im(z.von, z.bis);
      const ziel = typeof e.ziel === 'function' ? e.ziel({ vorher, ...z }) : e.ziel;
      if (treffer.length >= ziel) verliehen.push({ schluessel: z.schluessel, label: z.label, ziel, am: treffer[ziel - 1] });
      if (z.von <= heute && heute <= z.bis) {
        aktuell = { label: z.label, von: z.von, bis: z.bis, wert: Math.min(treffer.length, ziel), ziel, text: e.text(ziel, z), tageUebrig: (Date.parse(z.bis) - Date.parse(heute)) / 864e5 };
      }
      vorher = treffer.length;
    }
  } else if (e.art === 'limitiert') {
    const treffer = im(e.von, e.bis);
    status = heute < e.von ? 'demnaechst' : heute > e.bis ? 'abgelaufen' : 'aktiv';
    if (treffer.length >= e.ziel) verliehen.push({ schluessel: e.von, label: e.name, ziel: e.ziel, am: treffer[e.ziel - 1] });
    if (status !== 'abgelaufen') {
      aktuell = { label: e.von === e.bis ? `${dm(e.von)}${e.von.slice(0, 4)}` : `${dm(e.von)}–${dm(e.bis)}${e.bis.slice(0, 4)}`, von: e.von, bis: e.bis, wert: Math.min(treffer.length, e.ziel), ziel: e.ziel, text: e.text(e.ziel), tageUebrig: (Date.parse(e.bis) - Date.parse(heute)) / 864e5 };
    }
  } else {
    for (const ziel of e.stufen) {
      if (ereignisse.length >= ziel) verliehen.push({ schluessel: String(ziel), label: e.text(ziel), ziel, am: ereignisse[ziel - 1] });
    }
    const naechste = e.stufen.find((z) => ereignisse.length < z);
    if (naechste) aktuell = { label: `Stufe ${e.stufen.indexOf(naechste) + 1}`, wert: ereignisse.length, ziel: naechste, text: e.text(naechste), tageUebrig: null };
  }
  return { verliehen, anzahl: verliehen.length, aktuell, status };
}

export function bewerteErrungenschaften(ctx, katalog = KATALOG) {
  const basis = basisAus(ctx);
  return Object.fromEntries(katalog.map((e) => [e.id, bewerte(e, basis)]));
}

// Alle Verleihungen als flache Liste, neueste zuerst (für „Zuletzt verdient“)
export function zuletztVerdient(ergebnis, anzahl = 6) {
  return Object.entries(ergebnis)
    .flatMap(([id, r]) => r.verliehen.map((v) => ({ id, ...v })))
    .sort((a, b) => b.am.localeCompare(a.am) || a.id.localeCompare(b.id))
    .slice(0, anzahl);
}

// Schlüssel aller verdienten Auszeichnungen eines Profils – zum Erkennen, was gerade neu dazukam
export function verdienteSchluessel({ freigeschaltet = [], errungenschaften = {} }) {
  return new Set([
    ...freigeschaltet.map((id) => `erfolg:${id}`),
    ...Object.entries(errungenschaften).flatMap(([id, r]) => r.verliehen.map((v) => `errungenschaft:${id}:${v.schluessel}`)),
  ]);
}
