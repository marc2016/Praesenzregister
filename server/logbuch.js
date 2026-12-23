// Logbuch (§ 14): Einchecken für Büro- und Entsendungstage, Nachtragen, Ankündigung (§ 15),
// Beglaubigung (§ 14a), Kalender und Profile aus echten Einträgen.
// Speicherung in data/logbuch.json:
//   { tage: [{ benutzerId, datum, art, erstellt }],
//     ankuendigungen: [{ benutzerId, montag, erstellt }],
//     beglaubigungen: [{ benutzerId, montag, von, erstellt }],
//     tagesbestaetigungen: [{ benutzerId, datum, von, erstellt }],   (§ 14b, einzelne Tage)
//     adminProtokoll: [{ admin, benutzerId, datum, art, vorher, zeit }] }
// Trägt ein Admin einen Tag ein, steht seine Konto-ID im Tag als eingetragenVon.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ARTEN, plusTage, wochentag, montagVon, gueltigesDatum, tagesstatus, wocheAb, kalenderJahr, statistikAus, profilAus } from '../shared/logbuch.js';
import { feiertage } from '../shared/feiertage.js';
import { erfolge } from '../shared/erfolge.js';
import { vergebeTitel } from '../shared/profil.js';
import { quote } from '../shared/regelwerk.js';
import { KATALOG, bewerteErrungenschaften, verdienteSchluessel } from '../shared/errungenschaften.js';

// Kurz-ID für Abzeichen-URLs und Beglaubigungen: ersten 8 Zeichen der Konto-ID
export const kurzId = (id) => id.slice(0, 8);
const PROTOKOLL_ANZEIGE = 50; // so viele Protokolleinträge liefert die Verwaltung höchstens

// beiAenderung: wird nach jeder gespeicherten Änderung aufgerufen (Live-Aktualisierung der offenen Seiten)
export function erstelleLogbuch(datenOrdner, konten, beiAenderung = () => {}) {
  const DATEI = path.join(datenOrdner, 'logbuch.json');
  // Leer oder ungültig (z. B. leere Variable in docker compose): Standard 14 Tage
  const gesetzt = Number.parseInt(process.env.NACHTRAGEN_TAGE ?? '', 10);
  const NACHTRAGEN_TAGE = Number.isFinite(gesetzt) && gesetzt >= 0 ? gesetzt : 14;
  const ZEITZONE = process.env.ZEITZONE || 'Europe/Berlin';
  // HEUTE nur für Tests: legt das heutige Datum fest
  const heute = () => process.env.HEUTE || new Intl.DateTimeFormat('sv-SE', { timeZone: ZEITZONE }).format(new Date());
  const fehler = (code, text) => Object.assign(new Error(text), { code });

  async function lade() {
    const d = existsSync(DATEI) ? JSON.parse(await readFile(DATEI, 'utf8')) : {};
    const o = Array.isArray(d) ? {} : d; // alte, leere Vorlage
    return { tage: o.tage || [], ankuendigungen: o.ankuendigungen || [], beglaubigungen: o.beglaubigungen || [], tagesbestaetigungen: o.tagesbestaetigungen || [], adminProtokoll: o.adminProtokoll || [] };
  }
  let kette = Promise.resolve();
  function aendere(fn) {
    const lauf = kette.then(async () => {
      const daten = await lade();
      const ergebnis = await fn(daten);
      await mkdir(datenOrdner, { recursive: true });
      await writeFile(`${DATEI}.tmp`, JSON.stringify(daten, null, 1));
      await rename(`${DATEI}.tmp`, DATEI);
      try { beiAenderung(); } catch (e) { console.error(e); }
      return ergebnis;
    });
    kette = lauf.catch(() => {});
    return lauf;
  }

  const fehlenStammdaten = (b) => !b.geschlecht || !b.bundesland || !b.eintritt;
  async function spieler() { return (await konten.alleBenutzer()).filter((b) => !fehlenStammdaten(b)); }

  function kontext(b, daten, namen = {}) {
    const tage = Object.fromEntries(daten.tage.filter((t) => t.benutzerId === b.id).map((t) => [t.datum, t.art]));
    const angekuendigt = new Set(daten.ankuendigungen.filter((a) => a.benutzerId === b.id).map((a) => a.montag));
    const beglaubigt = Object.fromEntries(daten.beglaubigungen.filter((x) => x.benutzerId === b.id).map((x) => [x.montag, namen[x.von] ?? 'Kollege']));
    const gegeben = daten.beglaubigungen.filter((x) => x.von === b.id).map((x) => x.montag);
    // § 14b: einzeln bestätigte Tage; sind alle fünf Tage einer Woche bestätigt, gilt sie als beglaubigt
    const tagBestaetigt = Object.fromEntries(daten.tagesbestaetigungen.filter((x) => x.benutzerId === b.id).map((x) => [x.datum, namen[x.von] ?? 'Kollege']));
    const proWoche = {};
    for (const [datum, name] of Object.entries(tagBestaetigt)) (proWoche[montagVon(datum)] ??= []).push([datum, name]);
    for (const [montag, liste] of Object.entries(proWoche)) {
      if (liste.length === 5 && !beglaubigt[montag]) beglaubigt[montag] = [...new Set(liste.sort().map(([, n]) => n))].join(', ');
    }
    return { tage, angekuendigt, beglaubigt, gegeben, tagBestaetigt, eintritt: b.eintritt, bundesland: b.bundesland, heute: heute() };
  }

  // Alles Verdiente (Erfolge und Errungenschaften) – vorher/nachher verglichen ergibt den „Neu verdient“-Moment
  function auszeichnungen(ctx) {
    return { freigeschaltet: statistikAus(ctx).freigeschaltet, errungenschaften: bewerteErrungenschaften(ctx) };
  }
  function neuVerdient(vorher, nachher) {
    const alt = verdienteSchluessel(vorher);
    const neu = [];
    for (const e of erfolge) {
      if (nachher.freigeschaltet.includes(e.id) && !alt.has(`erfolg:${e.id}`)) neu.push({ art: 'erfolg', id: e.id, name: e.name, icon: e.icon, text: e.bedingung });
    }
    for (const e of KATALOG) {
      for (const v of nachher.errungenschaften[e.id].verliehen) {
        if (!alt.has(`errungenschaft:${e.id}:${v.schluessel}`)) neu.push({ art: 'errungenschaft', id: e.id, name: e.name, icon: e.icon, farbe: e.farbe, text: v.label, schluessel: v.schluessel, anzahl: nachher.errungenschaften[e.id].anzahl });
      }
    }
    return neu;
  }
  const nachtragenAb = (ctx) => [ctx.eintritt, plusTage(ctx.heute, -NACHTRAGEN_TAGE)].sort().at(-1);
  const aenderbar = (ctx) => (datum) => datum >= nachtragenAb(ctx) && datum <= ctx.heute && wochentag(datum) < 5 && tagesstatus(ctx, datum) !== 'feiertag';
  // Wählbare Jahre: vom Eintritt bzw. ersten Eintrag bis heute
  function jahreVon(ctx) {
    const bis = Number(ctx.heute.slice(0, 4));
    const von = Math.min(bis, Number(ctx.eintritt.slice(0, 4)), ...Object.keys(ctx.tage).map((d) => Number(d.slice(0, 4))));
    return Array.from({ length: bis - von + 1 }, (_, i) => von + i);
  }

  // § 15: angekündigt wird am Montag selbst, für die laufende Woche
  function ankuendigung(ctx) {
    const h = ctx.heute;
    if (wochentag(h) !== 0) return { moeglich: false, grund: 'Angekündigt wird am Montag (§ 15).' };
    if (h < ctx.eintritt) return { moeglich: false, grund: 'Vor dem Eintritt wird nicht gewertet.' };
    if (wocheAb(ctx, h).tage.some((t) => t.feiertag)) return { moeglich: false, grund: 'In einer Feiertagswoche gibt es keine Perfekte Woche (§ 6).' };
    return { moeglich: true };
  }

  async function zustand(b, daten) {
    const h = heute();
    if (fehlenStammdaten(b)) return { angemeldet: true, stammdatenFehlen: true, heute: h };
    const alle = await spieler();
    const namen = Object.fromEntries(alle.map((x) => [x.id, x.name]));
    const ctx = kontext(b, daten, namen);
    const ab = nachtragenAb(ctx);
    const wochen = [];
    for (let m = montagVon(ab); m <= montagVon(h); m = plusTage(m, 7)) wochen.push(wocheAb(ctx, m, aenderbar(ctx)));
    const diesenMontag = montagVon(h);

    // Perfekte Wochen der Kollegen, die noch niemand beglaubigt hat – rückwirkend bis zum Eintritt
    const zuBeglaubigen = [];
    for (const k of alle) {
      if (k.id === b.id) continue;
      const kctx = kontext(k, daten, namen);
      for (let m = montagVon(k.eintritt); m <= diesenMontag; m = plusTage(m, 7)) {
        const w = wocheAb(kctx, m);
        if (w.status === 'perfekt' && !w.bestaetigtVon) zuBeglaubigen.push({ benutzer: kurzId(k.id), name: k.name, montag: m, kw: w.kw, klasse: w.klasse, wp: w.wp, buerotage: w.tage.filter((t) => t.status === 'buero').length });
      }
    }
    zuBeglaubigen.sort((x, y) => y.montag.localeCompare(x.montag) || x.name.localeCompare(y.name));

    // § 14b: Wer ist heute im Büro oder auf Entsendung? Zum schnellen Bestätigen des Tages
    const heuteImBuero = anwesendAm(daten, alle, b, h);

    return {
      angemeldet: true, stammdatenFehlen: false, heute: h, nachtragenAb: ab, nachtragenTage: NACHTRAGEN_TAGE,
      heuteInfo: {
        datum: h, wochentag: wochentag(h), feiertag: feiertage(Number(h.slice(0, 4)), b.bundesland)[h] || null, art: ctx.tage[h] || null, vorEintritt: h < b.eintritt,
        angekuendigt: ctx.angekuendigt.has(diesenMontag), ankuendigen: ankuendigung(ctx),
      },
      // Wer hat diese Woche angekündigt (§ 15)?
      ankuendigungenDieseWoche: daten.ankuendigungen.filter((a) => a.montag === diesenMontag && namen[a.benutzerId]).map((a) => ({ name: namen[a.benutzerId], ich: a.benutzerId === b.id })),
      zuBeglaubigen,
      heuteImBuero,
      wochen, statistik: statistikAus(ctx),
      errungenschaften: bewerteErrungenschaften(ctx),
    };
  }

  // § 14b: alle anderen Mitglieder mit Eintrag an `datum`, samt Bestätigung des Tages
  function anwesendAm(daten, alle, b, datum, namen = Object.fromEntries(alle.map((x) => [x.id, x.name]))) {
    return alle.filter((k) => k.id !== b.id).flatMap((k) => {
      const art = daten.tage.find((t) => t.benutzerId === k.id && t.datum === datum)?.art;
      if (!art) return [];
      const best = daten.tagesbestaetigungen.find((x) => x.benutzerId === k.id && x.datum === datum);
      return [{ benutzer: kurzId(k.id), name: k.name, datum, art, bestaetigtVon: best ? namen[best.von] ?? 'Kollege' : null, vonMir: best?.von === b.id }];
    }).sort((x, y) => x.name.localeCompare(y.name, 'de'));
  }

  // § 14b: Raster Mitglieder × Arbeitstage einer Woche; nur Mitglieder mit mindestens einem Eintrag.
  // frueherOffen: Montag der letzten früheren Woche mit noch unbestätigten Tagen (zum Springen)
  function rasterWoche(daten, alle, b, montag) {
    const h = heute();
    const tage = [0, 1, 2, 3, 4].map((i) => plusTage(montag, i));
    const andere = new Set(alle.filter((k) => k.id !== b.id).map((k) => k.id));
    const bestaetigt = new Set(daten.tagesbestaetigungen.map((x) => `${x.benutzerId}|${x.datum}`));
    const proTag = Object.fromEntries(tage.map((d) => [d, Object.fromEntries(anwesendAm(daten, alle, b, d).map((x) => [x.benutzer, x]))]));
    const mitglieder = alle.filter((k) => andere.has(k.id)).map((k) => ({
      benutzer: kurzId(k.id), name: k.name,
      tage: tage.map((d) => proTag[d][kurzId(k.id)] ?? { datum: d, art: null }),
    })).filter((m) => m.tage.some((t) => t.art)).sort((x, y) => x.name.localeCompare(y.name, 'de'));
    const offen = mitglieder.reduce((n, m) => n + m.tage.filter((t) => t.art && !t.bestaetigtVon).length, 0);
    const frueher = daten.tage.filter((t) => andere.has(t.benutzerId) && t.datum < montag && !bestaetigt.has(`${t.benutzerId}|${t.datum}`))
      .map((t) => t.datum).sort().at(-1);
    // Eigene Zeile: wer hat meine Tage bestätigt? (nur zum Ansehen)
    const meine = tage.map((d) => anwesendAm(daten, alle.filter((k) => k.id === b.id), { id: null }, d, Object.fromEntries(alle.map((x) => [x.id, x.name])))[0] ?? { datum: d, art: null });
    const ich = { benutzer: kurzId(b.id), name: b.name, tage: meine.map(({ vonMir, ...t }) => t) };
    return { montag, tage, heute: h, aktuell: montagVon(h), ich, mitglieder, offen, frueherOffen: frueher ? montagVon(frueher) : null };
  }

  // Eintrag ändern: eine bestehende Beglaubigung der Woche verfällt, weil die Woche nicht mehr die bestätigte ist.
  // eingetragenVon: Konto-ID des Admins, wenn die Verwaltung für jemand anderen einträgt. Liefert den alten Wert.
  function setzeTag(daten, b, datum, art, eingetragenVon = null) {
    const vorher = daten.tage.find((t) => t.benutzerId === b.id && t.datum === datum)?.art ?? null;
    if (vorher === art) return vorher;
    daten.tage = daten.tage.filter((t) => !(t.benutzerId === b.id && t.datum === datum));
    if (art) daten.tage.push({ benutzerId: b.id, datum, art, erstellt: new Date().toISOString(), ...(eingetragenVon ? { eingetragenVon } : {}) });
    const montag = montagVon(datum);
    daten.beglaubigungen = daten.beglaubigungen.filter((x) => !(x.benutzerId === b.id && x.montag === montag));
    daten.tagesbestaetigungen = daten.tagesbestaetigungen.filter((x) => !(x.benutzerId === b.id && x.datum === datum));
    return vorher;
  }

  // Gemeinsame Prüfung für Logbuch und Verwaltung; die Verwaltung ist nicht an NACHTRAGEN_TAGE gebunden
  function pruefeTag(b, datum, art, { nachtragenGrenze = true } = {}) {
    if (!gueltigesDatum(datum)) throw fehler(400, 'Ungültiges Datum.');
    if (art !== null && !ARTEN.includes(art)) throw fehler(400, 'Eingetragen werden nur Büro- und Entsendungstage (§ 14).');
    const ctx = { tage: {}, eintritt: b.eintritt, bundesland: b.bundesland, heute: heute() };
    if (wochentag(datum) > 4) throw fehler(400, 'Am Wochenende wird nicht gewertet.');
    if (datum > ctx.heute) throw fehler(400, 'Einchecken geht nicht im Voraus.');
    if (tagesstatus(ctx, datum) === 'feiertag') throw fehler(400, 'An Feiertagen wird nicht eingecheckt (§ 6).');
    if (datum < b.eintritt) throw fehler(400, 'Vor dem Eintritt ins Unternehmen wird nicht gewertet.');
    if (nachtragenGrenze && datum < nachtragenAb(ctx)) throw fehler(400, `Nachtragen geht nur ${NACHTRAGEN_TAGE} Tage rückwirkend.`);
  }

  // Verwaltung: Zielkonto mit vollständigen Stammdaten (ohne Bundesland und Eintritt keine Wertung)
  async function zielSpieler(id) {
    const ziel = (await konten.alleBenutzer()).find((x) => x.id === id);
    if (!ziel) throw fehler(404, 'Konto nicht gefunden.');
    if (fehlenStammdaten(ziel)) throw fehler(400, 'Für dieses Konto fehlen die Stammdaten. Bitte zuerst ergänzen.');
    return ziel;
  }
  const adminAenderbar = (ctx) => (datum) => datum >= ctx.eintritt && datum <= ctx.heute && wochentag(datum) < 5 && tagesstatus(ctx, datum) !== 'feiertag';

  // Protokoll mit Namen, neueste zuerst
  function protokoll(daten, alle, benutzerId = null) {
    const namen = Object.fromEntries(alle.map((x) => [x.id, x.name]));
    return daten.adminProtokoll.filter((p) => !benutzerId || p.benutzerId === benutzerId).slice(-PROTOKOLL_ANZEIGE).reverse()
      .map((p) => ({ ...p, adminName: namen[p.admin] ?? 'Unbekannt', benutzerName: namen[p.benutzerId] ?? 'Unbekannt' }));
  }

  // Verwaltung: Wochen eines Mitglieds, die letzte beginnt am Montag von `montag` (Standard: diese Woche)
  async function adminZustand(ziel, daten, montag, anzahl = 1) {
    const alle = await konten.alleBenutzer();
    const namen = Object.fromEntries(alle.filter((x) => !fehlenStammdaten(x)).map((x) => [x.id, x.name]));
    const ctx = kontext(ziel, daten, namen);
    const spaetester = montagVon(ctx.heute);
    const fruehester = [montagVon(ziel.eintritt), spaetester].sort()[0];
    let m = gueltigesDatum(montag) ? montagVon(montag) : spaetester;
    m = m < fruehester ? fruehester : m > spaetester ? spaetester : m;
    const wochen = [];
    for (let i = Math.max(1, Math.min(53, Number(anzahl) || 1)) - 1; i >= 0; i--) {
      const w = plusTage(m, -7 * i);
      if (w >= fruehester) wochen.push(wocheAb(ctx, w, adminAenderbar(ctx)));
    }
    return {
      benutzer: { id: ziel.id, kurzId: kurzId(ziel.id), name: ziel.name, email: ziel.email, bundesland: ziel.bundesland, eintritt: ziel.eintritt, geschlecht: ziel.geschlecht },
      heute: ctx.heute, montag: m, fruehester, spaetester,
      vorige: m > fruehester ? plusTage(m, -7) : null, naechste: m < spaetester ? plusTage(m, 7) : null,
      wochen, statistik: statistikAus(ctx), protokoll: protokoll(daten, alle, ziel.id),
    };
  }

  async function angemeldeterSpieler(req) {
    const b = await konten.aktuellerBenutzer(req);
    if (fehlenStammdaten(b)) throw fehler(400, 'Bitte zuerst die Stammdaten im Konto ergänzen.');
    return b;
  }

  // Wertung eines Kalenderjahres (§ 10c–§ 12a) für alle Mitglieder mit Stammdaten, nach Rangfolge sortiert.
  // Für abgeschlossene Jahre wird der Titel nach § 12c als „Präsenzmeister <Jahr>“ festgeschrieben.
  // jahre: alle Jahre, in denen irgendein Mitglied gewertet werden kann (für die Jahres-Auswahl)
  function jahreswertung(daten, alleKonten, j, h, ichId) {
    const heuteJahr = Number(h.slice(0, 4));
    const alle = alleKonten.filter((b) => !fehlenStammdaten(b));
    const namen = Object.fromEntries(alle.map((x) => [x.id, x.name]));
    const jahre = new Set([heuteJahr]);
    const liste = [];
    for (const b of alle) {
      const ctx = kontext(b, daten, namen);
      jahreVon(ctx).forEach((x) => jahre.add(x));
      if (b.eintritt > `${j}-12-31`) continue; // im gewählten Jahr noch nicht dabei
      const wochen = kalenderJahr(ctx, j).map((w) => ({ ...w, jahr: j }));
      const imJahr = statistikAus(ctx, wochen);
      const perfekt = wochen.filter((w) => w.status === 'perfekt');
      const wp = perfekt.reduce((n, w) => n + w.wp, 0);
      const q = j > heuteJahr ? 0 : quote({ wertpunkte: wp, eintritt: b.eintritt, stichtag: j < heuteJahr ? `${j}-12-31` : h }).quote;
      const beglaubigt = perfekt.filter((w) => w.bestaetigtVon).length;
      liste.push({
        id: kurzId(b.id), name: b.name, geschlecht: b.geschlecht, ich: b.id === ichId,
        // Felder für vergebeTitel (§ 12, § 12a)
        quote: q, beglaubigt, statistik: { klasseA: imJahr.klasseA, wpGesamt: wp },
        kennzahlen: {
          perfekt: perfekt.length, klasseA: imJahr.klasseA, wp, quote: q, beglaubigt,
          // laufende Serie über den Jahreswechsel hinweg; für vergangene Jahre die Serie am Jahresende
          serie: j === heuteJahr ? statistikAus(ctx).aktuelleSerie : imJahr.aktuelleSerie,
          besteSerie: imJahr.besteSerie,
        },
        wochen: wochen.map((w) => ({
          kw: w.kw, monat: w.monat, montag: w.tage[0], tage: w.tage, tagesstatus: w.tagesstatus,
          status: w.status, klasse: w.klasse, wp: w.wp, angekuendigt: ctx.angekuendigt.has(w.tage[0]), beglaubigt: w.bestaetigtVon,
          tagesbestaetigt: w.tage.map((d) => ctx.tagBestaetigt[d] ?? null),
        })),
      });
    }
    vergebeTitel(liste, { nurMitPunkten: true, jahr: j < heuteJahr ? j : null });
    liste.sort((a, b) => b.quote - a.quote || b.statistik.klasseA - a.statistik.klasseA || b.beglaubigt - a.beglaubigt
      || b.statistik.wpGesamt - a.statistik.wpGesamt || a.name.localeCompare(b.name, 'de'));
    return { liste, jahre: [...jahre].sort((a, b) => a - b) };
  }

  return {
    async lesen(req) {
      let b;
      try { b = await konten.aktuellerBenutzer(req); } catch { return { daten: { angemeldet: false } }; }
      return { daten: await zustand(b, await lade()) };
    },

    // § 14b: Raster der Woche ?montag=YYYY-MM-DD (ohne: aktuelle Woche) mit allen zu bestätigenden Tagen
    async raster(req, url) {
      const ich = await konten.aktuellerBenutzer(req);
      const angefragt = url.searchParams.get('montag') || heute();
      if (!gueltigesDatum(angefragt)) throw fehler(400, 'Ungültiges Datum.');
      const montag = montagVon(angefragt);
      if (montag > montagVon(heute())) throw fehler(400, 'Künftige Wochen können noch nicht bestätigt werden.');
      return { daten: rasterWoche(await lade(), await spieler(), ich, montag) };
    },

    // § 14b: Wer war am ?datum=YYYY-MM-DD im Büro oder auf Entsendung? Zum rückwirkenden Bestätigen
    async anwesend(req, url) {
      const ich = await konten.aktuellerBenutzer(req);
      const datum = url.searchParams.get('datum') || heute();
      if (!gueltigesDatum(datum)) throw fehler(400, 'Ungültiges Datum.');
      if (datum > heute()) throw fehler(400, 'Künftige Tage können noch nicht bestätigt werden.');
      return { daten: { datum, heute: heute(), liste: anwesendAm(await lade(), await spieler(), ich, datum) } };
    },

    // { datum, art: 'buero' | 'entsendung' | null } – null entfernt den Eintrag (Homeoffice)
    async eintragen(req, d) {
      const b = await angemeldeterSpieler(req);
      const datum = d.datum;
      const art = d.art ?? null;
      pruefeTag(b, datum, art);
      let vorher;
      const daten = await aendere((daten) => { vorher = auszeichnungen(kontext(b, daten)); setzeTag(daten, b, datum, art); return daten; });
      return { daten: { ...await zustand(b, daten), neu: neuVerdient(vorher, auszeichnungen(kontext(b, daten))) } };
    },

    // § 15: { an: true | false } – am Montag ankündigen oder am selben Tag zurückziehen
    async ankuendigen(req, d) {
      const b = await angemeldeterSpieler(req);
      const ctx = { tage: {}, eintritt: b.eintritt, bundesland: b.bundesland, heute: heute() };
      const { moeglich, grund } = ankuendigung(ctx);
      if (!moeglich) throw fehler(400, grund);
      const montag = ctx.heute;
      const daten = await aendere((daten) => {
        daten.ankuendigungen = daten.ankuendigungen.filter((a) => !(a.benutzerId === b.id && a.montag === montag));
        if (d.an !== false) daten.ankuendigungen.push({ benutzerId: b.id, montag, erstellt: new Date().toISOString() });
        return daten;
      });
      return { daten: await zustand(b, daten) };
    },

    // § 14a: { benutzer: Kurz-ID, montag } – Perfekte Woche eines anderen Mitglieds bestätigen
    async bestaetigen(req, d) {
      const ich = await konten.aktuellerBenutzer(req);
      const montag = d.montag;
      if (!gueltigesDatum(montag) || wochentag(montag) !== 0) throw fehler(400, 'Ungültige Woche.');
      const h = heute();
      if (montag > montagVon(h)) throw fehler(400, 'Künftige Wochen können noch nicht beglaubigt werden.');
      const alle = await spieler();
      const ziel = alle.find((x) => kurzId(x.id) === d.benutzer);
      if (!ziel) throw fehler(404, 'Mitglied nicht gefunden.');
      if (ziel.id === ich.id) throw fehler(400, 'Selbstbestätigung ist ausgeschlossen (§ 14a).');
      let vorher;
      const daten = await aendere((daten) => {
        if (!fehlenStammdaten(ich)) vorher = auszeichnungen(kontext(ich, daten));
        if (wocheAb(kontext(ziel, daten), montag).status !== 'perfekt') throw fehler(400, 'Nur Perfekte Wochen können beglaubigt werden.');
        if (wocheAb(kontext(ziel, daten), montag).bestaetigtVon) throw fehler(409, 'Diese Woche ist bereits beglaubigt – eine Bestätigung genügt (§ 14a).');
        daten.beglaubigungen.push({ benutzerId: ziel.id, montag, von: ich.id, erstellt: new Date().toISOString() });
        return daten;
      });
      if (fehlenStammdaten(ich)) return { daten: await zustand(ich, daten) };
      return { daten: { ...await zustand(ich, daten), neu: neuVerdient(vorher, auszeichnungen(kontext(ich, daten))) } };
    },

    // § 14b: { benutzer: Kurz-ID, datum, an? } – einzelnen Büro- oder Entsendungstag eines anderen Mitglieds bestätigen;
    // an: false nimmt die eigene Bestätigung zurück
    async tagBestaetigen(req, d) {
      const ich = await konten.aktuellerBenutzer(req);
      const datum = d.datum;
      if (!gueltigesDatum(datum)) throw fehler(400, 'Ungültiges Datum.');
      if (datum > heute()) throw fehler(400, 'Künftige Tage können noch nicht bestätigt werden.');
      const ziel = (await spieler()).find((x) => kurzId(x.id) === d.benutzer);
      if (!ziel) throw fehler(404, 'Mitglied nicht gefunden.');
      if (ziel.id === ich.id) throw fehler(400, 'Selbstbestätigung ist ausgeschlossen (§ 14b).');
      const daten = await aendere((daten) => {
        const vorhanden = daten.tagesbestaetigungen.find((x) => x.benutzerId === ziel.id && x.datum === datum);
        if (d.an === false) {
          if (vorhanden?.von !== ich.id) throw fehler(400, 'Nur die eigene Bestätigung kann zurückgenommen werden.');
          daten.tagesbestaetigungen = daten.tagesbestaetigungen.filter((x) => x !== vorhanden);
          return daten;
        }
        if (!daten.tage.some((t) => t.benutzerId === ziel.id && t.datum === datum)) throw fehler(400, 'Bestätigt werden nur eingetragene Büro- und Entsendungstage.');
        if (vorhanden) throw fehler(409, 'Dieser Tag ist bereits bestätigt – eine Bestätigung genügt (§ 14b).');
        daten.tagesbestaetigungen.push({ benutzerId: ziel.id, datum, von: ich.id, erstellt: new Date().toISOString() });
        return daten;
      });
      return { daten: await zustand(ich, daten) };
    },

    // Verwaltung: Wochen eines beliebigen Mitglieds lesen. ?benutzer=<Konto-ID>&montag=YYYY-MM-DD&wochen=1
    async adminWochen(req, url) {
      await konten.adminBenutzer(req);
      const ziel = await zielSpieler(url.searchParams.get('benutzer'));
      return { daten: await adminZustand(ziel, await lade(), url.searchParams.get('montag'), url.searchParams.get('wochen')) };
    },

    // Verwaltung: { benutzer, datum, art } – ohne Nachtrag-Grenze, mit Eintrag im Protokoll
    async adminTag(req, d) {
      const ich = await konten.adminBenutzer(req);
      const ziel = await zielSpieler(d.benutzer);
      const art = d.art ?? null;
      pruefeTag(ziel, d.datum, art, { nachtragenGrenze: false });
      const daten = await aendere((daten) => {
        const vorher = setzeTag(daten, ziel, d.datum, art, ich.id);
        if (vorher !== art) daten.adminProtokoll.push({ admin: ich.id, benutzerId: ziel.id, datum: d.datum, art, vorher, zeit: new Date().toISOString() });
        return daten;
      });
      return { daten: await adminZustand(ziel, daten, d.datum) };
    },

    // Verwaltung: letzte Einträge im Protokoll, optional nur für ?benutzer=<Konto-ID>
    async adminProtokoll(req, url) {
      await konten.adminBenutzer(req);
      return { daten: { protokoll: protokoll(await lade(), await konten.alleBenutzer(), url.searchParams.get('benutzer')) } };
    },

    // Jahresübersicht: person = 'selbst' (eigenes Jahr, Stammdaten nötig) oder Kurz-ID eines anderen Mitglieds.
    // Angemeldete dürfen den vollständigen Kalender der anderen sehen; jahr fehlt = laufendes Jahr.
    async kalender(req, jahr, person = 'selbst') {
      let b;
      if (person === 'selbst') b = await angemeldeterSpieler(req);
      else {
        await konten.aktuellerBenutzer(req);
        b = (await spieler()).find((x) => kurzId(x.id) === person);
        if (!b) throw fehler(404, 'Mitglied nicht gefunden.');
      }
      const namen = Object.fromEntries((await spieler()).map((x) => [x.id, x.name]));
      const ctx = kontext(b, await lade(), namen);
      const j = jahr ?? Number(ctx.heute.slice(0, 4));
      return { beispieldaten: false, jahr: j, jahre: jahreVon(ctx), feiertage: feiertage(j, b.bundesland), wochen: kalenderJahr(ctx, j) };
    },

    // Echte Mitglieder (vollständige Stammdaten) für die Personen-Auswahl; nur für Angemeldete
    async personen(req) {
      await konten.aktuellerBenutzer(req);
      return (await spieler())
        .map((b) => ({ id: kurzId(b.id), name: b.name, geschlecht: b.geschlecht, bundesland: b.bundesland, eintritt: b.eintritt }))
        .sort((x, y) => x.name.localeCompare(y.name, 'de'));
    },

    // Übersicht aller Teilnehmer eines Jahres: Kennzahlen und Wertung je Kalenderwoche.
    // Konten ohne Stammdaten können nicht gewertet werden (Feiertage hängen am Bundesland) und
    // erscheinen nur mit Namen in „unvollstaendig“.
    async teilnehmer(req, jahr) {
      const ich = await konten.aktuellerBenutzer(req);
      const h = heute();
      const j = jahr ?? Number(h.slice(0, 4));
      const daten = await lade();
      const alleKonten = await konten.alleBenutzer();
      const { liste, jahre } = jahreswertung(daten, alleKonten, j, h, ich.id);
      return {
        jahr: j, heute: h, aktuell: montagVon(h), jahre,
        teilnehmer: liste.map(({ quote: _q, beglaubigt: _b, statistik: _s, geschlecht: _g, ...t }) => t),
        unvollstaendig: alleKonten.filter(fehlenStammdaten).map((b) => ({ name: b.name, ich: b.id === ich.id })).sort((x, y) => x.name.localeCompare(y.name, 'de')),
      };
    },

    // § 12c: Ruhmeshalle – Präsenzmeister und Podest je Kalenderjahr, neuestes Jahr zuerst.
    // Abgeschlossene Jahre sind festgeschrieben, das laufende Jahr ist vorläufig.
    async ruhmeshalle(req) {
      const ich = await konten.aktuellerBenutzer(req);
      const h = heute();
      const heuteJahr = Number(h.slice(0, 4));
      const daten = await lade();
      const alleKonten = await konten.alleBenutzer();
      const { jahre } = jahreswertung(daten, alleKonten, heuteJahr, h, ich.id);
      const ergebnis = [];
      for (const j of [...jahre].reverse()) {
        if (j > heuteJahr) continue;
        const { liste } = jahreswertung(daten, alleKonten, j, h, ich.id);
        const podest = liste.filter((t) => t.quote > 0).slice(0, 3).map((t, i) => ({
          platz: i + 1, id: t.id, name: t.name, ich: t.ich, titel: i === 0 ? t.titel : null,
          quote: t.kennzahlen.quote, perfekt: t.kennzahlen.perfekt, klasseA: t.kennzahlen.klasseA, wp: t.kennzahlen.wp, beglaubigt: t.kennzahlen.beglaubigt,
        }));
        ergebnis.push({ jahr: j, abgeschlossen: j < heuteJahr, teilnehmer: liste.length, podest });
      }
      // Jahre vor dem ersten gekürten Präsenzmeister (z. B. ab einem frühen Eintritt) bleiben weg
      while (ergebnis.length > 1 && !ergebnis.at(-1).podest.length) ergebnis.pop();
      return { heute: h, jahre: ergebnis };
    },

    // Profile aller echten Mitglieder für Erfolge und Abzeichen; ich = Kurz-ID des Angemeldeten
    async profile(req) {
      const daten = await lade();
      const alle = await spieler();
      const namen = Object.fromEntries(alle.map((x) => [x.id, x.name]));
      const profile = alle.map((b) => {
        const ctx = kontext(b, daten, namen);
        const p = profilAus(ctx, { bestaetigungenGegeben: daten.beglaubigungen.filter((x) => x.von === b.id && namen[x.benutzerId]).length });
        return {
          id: kurzId(b.id), name: b.name, geschlecht: b.geschlecht, eintritt: b.eintritt, ...p, errungenschaften: bewerteErrungenschaften(ctx),
          erfolge: erfolge.filter((e) => p.statistik.freigeschaltet.includes(e.id)), beispiel: false,
        };
      });
      vergebeTitel(profile, { nurMitPunkten: true });
      let ich = null;
      try { ich = kurzId((await konten.aktuellerBenutzer(req)).id); } catch { /* Gast */ }
      return { ich: profile.some((p) => p.id === ich) ? ich : null, profile };
    },
  };
}
