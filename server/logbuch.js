// Logbuch (§ 14): Einchecken für Büro- und Entsendungstage, Nachtragen, Kalender aus echten Einträgen.
// Speicherung in data/logbuch.json: { tage: [{ benutzerId, datum, art, erstellt }] }
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ARTEN, plusTage, wochentag, montagVon, gueltigesDatum, tagesstatus, wocheAb, kalenderJahr, statistikAus } from '../shared/logbuch.js';
import { feiertage } from '../shared/feiertage.js';

export function erstelleLogbuch(datenOrdner, konten) {
  const DATEI = path.join(datenOrdner, 'logbuch.json');
  // Leer oder ungültig (z. B. leere Variable in docker compose): Standard 14 Tage
  const gesetzt = Number.parseInt(process.env.NACHTRAGEN_TAGE ?? '', 10);
  const NACHTRAGEN_TAGE = Number.isFinite(gesetzt) && gesetzt >= 0 ? gesetzt : 14;
  const ZEITZONE = process.env.ZEITZONE || 'Europe/Berlin';
  // HEUTE nur für Tests: legt das heutige Datum fest
  const heute = () => process.env.HEUTE || new Intl.DateTimeFormat('sv-SE', { timeZone: ZEITZONE }).format(new Date());
  const fehler = (code, text) => Object.assign(new Error(text), { code });

  async function lade() {
    if (!existsSync(DATEI)) return { tage: [] };
    const d = JSON.parse(await readFile(DATEI, 'utf8'));
    return Array.isArray(d) ? { tage: [] } : d; // alte, leere Vorlage
  }
  let kette = Promise.resolve();
  function aendere(fn) {
    const lauf = kette.then(async () => {
      const daten = await lade();
      const ergebnis = await fn(daten);
      await mkdir(datenOrdner, { recursive: true });
      await writeFile(`${DATEI}.tmp`, JSON.stringify(daten, null, 1));
      await rename(`${DATEI}.tmp`, DATEI);
      return ergebnis;
    });
    kette = lauf.catch(() => {});
    return lauf;
  }

  const fehlenStammdaten = (b) => !b.geschlecht || !b.bundesland || !b.eintritt;
  function kontext(b, daten) {
    const tage = Object.fromEntries(daten.tage.filter((t) => t.benutzerId === b.id).map((t) => [t.datum, t.art]));
    return { tage, eintritt: b.eintritt, bundesland: b.bundesland, heute: heute() };
  }
  const nachtragenAb = (ctx) => [ctx.eintritt, plusTage(ctx.heute, -NACHTRAGEN_TAGE)].sort().at(-1);
  const aenderbar = (ctx) => (datum) => datum >= nachtragenAb(ctx) && datum <= ctx.heute && wochentag(datum) < 5 && tagesstatus(ctx, datum) !== 'feiertag';

  function zustand(b, daten) {
    const h = heute();
    if (fehlenStammdaten(b)) return { angemeldet: true, stammdatenFehlen: true, heute: h };
    const ctx = kontext(b, daten);
    const ab = nachtragenAb(ctx);
    const wochen = [];
    for (let m = montagVon(ab); m <= montagVon(h); m = plusTage(m, 7)) wochen.push(wocheAb(ctx, m, aenderbar(ctx)));
    return {
      angemeldet: true, stammdatenFehlen: false, heute: h, nachtragenAb: ab, nachtragenTage: NACHTRAGEN_TAGE,
      heuteInfo: { datum: h, wochentag: wochentag(h), feiertag: feiertage(Number(h.slice(0, 4)), b.bundesland)[h] || null, art: ctx.tage[h] || null, vorEintritt: h < b.eintritt },
      wochen, statistik: statistikAus(ctx),
    };
  }

  return {
    async lesen(req) {
      let b;
      try { b = await konten.aktuellerBenutzer(req); } catch { return { daten: { angemeldet: false } }; }
      return { daten: zustand(b, await lade()) };
    },

    // { datum, art: 'buero' | 'entsendung' | null } – null entfernt den Eintrag (Homeoffice)
    async eintragen(req, d) {
      const b = await konten.aktuellerBenutzer(req);
      if (fehlenStammdaten(b)) throw fehler(400, 'Bitte zuerst die Stammdaten im Konto ergänzen.');
      const datum = d.datum;
      const art = d.art ?? null;
      if (!gueltigesDatum(datum)) throw fehler(400, 'Ungültiges Datum.');
      if (art !== null && !ARTEN.includes(art)) throw fehler(400, 'Eingetragen werden nur Büro- und Entsendungstage (§ 14).');
      const ctx = { tage: {}, eintritt: b.eintritt, bundesland: b.bundesland, heute: heute() };
      if (wochentag(datum) > 4) throw fehler(400, 'Am Wochenende wird nicht gewertet.');
      if (datum > ctx.heute) throw fehler(400, 'Einchecken geht nicht im Voraus.');
      if (tagesstatus(ctx, datum) === 'feiertag') throw fehler(400, 'An Feiertagen wird nicht eingecheckt (§ 6).');
      if (datum < b.eintritt) throw fehler(400, 'Vor dem Eintritt ins Unternehmen wird nicht gewertet.');
      if (datum < nachtragenAb(ctx)) throw fehler(400, `Nachtragen geht nur ${NACHTRAGEN_TAGE} Tage rückwirkend.`);
      const daten = await aendere((daten) => {
        daten.tage = daten.tage.filter((t) => !(t.benutzerId === b.id && t.datum === datum));
        if (art) daten.tage.push({ benutzerId: b.id, datum, art, erstellt: new Date().toISOString() });
        return daten;
      });
      return { daten: zustand(b, daten) };
    },

    // Jahresübersicht des angemeldeten Spielers
    async kalender(req, jahr) {
      const b = await konten.aktuellerBenutzer(req);
      if (fehlenStammdaten(b)) throw fehler(400, 'Bitte zuerst die Stammdaten im Konto ergänzen.');
      const ctx = kontext(b, await lade());
      return { beispieldaten: false, feiertage: feiertage(jahr, b.bundesland), wochen: kalenderJahr(ctx, jahr) };
    },
  };
}
