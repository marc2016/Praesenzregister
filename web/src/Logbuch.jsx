import React, { useEffect, useState } from 'react';
import { api } from './api.js';

const TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
const STATUS = { buero: 'Büro', entsendung: 'Entsendung', homeoffice: 'Homeoffice', feiertag: 'Feiertag', frei: 'offen' };
const dm = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.`;
const dmy = (iso) => `${dm(iso)}${iso.slice(0, 4)}`;

function Urteil({ w }) {
  const erfasst = w.tage.filter((t) => t.status === 'buero' || t.status === 'entsendung').length;
  if (w.status === 'perfekt') return <p className="wochen-urteil perfekt">Perfekte Woche · Klasse {w.klasse} · {w.wp} WP</p>;
  if (w.status === 'neutral') return <p className="wochen-urteil neutral">Feiertagswoche – zählt nicht, die Serie pausiert (§ 13a)</p>;
  if (w.status === 'verfehlt') return <p className="wochen-urteil verfehlt">Keine Perfekte Woche – {erfasst} von 5 Tagen erfasst</p>;
  const moeglich = !w.tage.some((t) => t.status === 'homeoffice' || t.status === 'feiertag');
  return (
    <p className="wochen-urteil offen">
      Läuft: {erfasst} von 5 Tagen im Büro oder auf Entsendung
      {moeglich ? ` – noch ${5 - erfasst} bis zur Perfekten Woche` : ' – diese Woche wird keine Perfekte Woche mehr'}
    </p>
  );
}

export default function Logbuch({ zuKonto }) {
  const [z, setZ] = useState(null); // Zustand vom Server
  const [fehler, setFehler] = useState(null);
  const [ohneServer, setOhneServer] = useState(false);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [index, setIndex] = useState(null); // gezeigte Woche; null = aktuelle

  useEffect(() => {
    api('/api/logbuch').then(setZ).catch((e) => { if (e.ohneServer) setOhneServer(true); else setFehler(e.message); });
  }, []);

  const trageEin = async (datum, art) => {
    setBeschaeftigt(true); setFehler(null);
    try { setZ(await api('/api/logbuch', { datum, art })); } catch (e) { setFehler(e.message); } finally { setBeschaeftigt(false); }
  };

  const kopf = (
    <h2>Logbuch <span className="ref">§ 14</span></h2>
  );

  if (ohneServer) return (
    <section className="blatt">{kopf}<div className="stempel">Nur mit Server</div>
      <p>Das Logbuch braucht den Server des Präsenzregisters. In dieser Vorschau läuft keiner.</p></section>
  );
  if (!z) return <section className="blatt">{kopf}{fehler ? <p className="meldung fehler">{fehler}</p> : <div className="laden">Logbuch wird aufgeschlagen …</div>}</section>;

  if (!z.angemeldet) return (
    <section className="blatt">{kopf}
      <div className="stempel">Anmeldung nötig</div>
      <p>Im Logbuch checkst du für deine Büro- und Entsendungstage ein. Alles andere gilt automatisch als Homeoffice, Feiertage kommen aus deinem Bundesland.</p>
      <button className="knopf" onClick={zuKonto}>Anmelden oder registrieren</button>
    </section>
  );

  if (z.stammdatenFehlen) return (
    <section className="blatt">{kopf}
      <p className="meldung fehler">Bitte zuerst im Konto Geschlecht, Bundesland und Eintritt ergänzen – ohne Bundesland kennt das Register deine Feiertage nicht.</p>
      <button className="knopf" onClick={zuKonto}>Zum Konto</button>
    </section>
  );

  const h = z.heuteInfo;
  const wIndex = index ?? z.wochen.length - 1;
  const w = z.wochen[wIndex];
  const s = z.statistik;

  return (
    <section className="blatt">
      {kopf}
      {fehler && <p className="meldung fehler">{fehler}</p>}

      <div className="einchecken" aria-label="Heute">
        <div className="einchecken-datum">Heute · {TAGE[h.wochentag]}, {dmy(h.datum)}</div>
        {h.vorEintritt ? <p>Vor deinem Eintritt wird noch nicht gewertet.</p>
          : h.wochentag > 4 ? <p>Wochenende – das Sofa ist heute rechtlich und sportlich unbedenklich.</p>
            : h.feiertag ? <p>Heute ist Feiertag ({h.feiertag}). Nach § 6 zählt diese Woche nicht.</p>
              : h.art ? (
                <div className="eingecheckt">
                  <span className="haken-gross" aria-hidden="true">✓</span>
                  <div><strong>Eingecheckt: {STATUS[h.art]}</strong><div className="hinweis">Heute zählt für die Perfekte Woche.</div></div>
                  <button className="knopf zweit" onClick={() => trageEin(h.datum, null)} disabled={beschaeftigt}>Rückgängig</button>
                </div>
              ) : (
                <div className="check-knoepfe">
                  <button className="knopf gross" onClick={() => trageEin(h.datum, 'buero')} disabled={beschaeftigt}>🏢 Im Büro einchecken</button>
                  <button className="knopf zweit gross" onClick={() => trageEin(h.datum, 'entsendung')} disabled={beschaeftigt}>🧳 Auf Entsendung</button>
                </div>
              )}
      </div>

      <div className="kennzahlen">
        <div><span>{s.gesamt}</span>Perfekte Wochen</div>
        <div><span>{s.aktuelleSerie}</span>Aktuelle Serie</div>
        <div><span>{s.besteSerie}</span>Bestmarke</div>
        <div><span>{s.wpGesamt}</span>Wertpunkte</div>
      </div>

      <div className="wochen-kopf">
        <button className="knopf zweit" aria-label="Vorige Woche" onClick={() => setIndex(wIndex - 1)} disabled={wIndex === 0}>‹</button>
        <h3>KW {w.kw} · {dm(w.tage[0].datum)} – {dm(w.tage[4].datum)}</h3>
        <button className="knopf zweit" aria-label="Nächste Woche" onClick={() => setIndex(wIndex + 1)} disabled={wIndex === z.wochen.length - 1}>›</button>
      </div>
      <div className="woche-tage">
        {w.tage.map((t, i) => (
          <div key={t.datum} className={`akte-tag tag-${t.status}`}>
            <b>{KURZ[i]} {dm(t.datum)}</b>
            {t.aenderbar ? (
              <select aria-label={`${KURZ[i]} ${dm(t.datum)}`} value={t.status === 'buero' || t.status === 'entsendung' ? t.status : ''}
                onChange={(e) => trageEin(t.datum, e.target.value || null)} disabled={beschaeftigt}>
                <option value="">{t.datum === z.heute ? 'offen' : 'Homeoffice'}</option>
                <option value="buero">Büro</option>
                <option value="entsendung">Entsendung</option>
              </select>
            ) : <span>{t.feiertag || STATUS[t.status]}</span>}
          </div>
        ))}
      </div>
      <Urteil w={w} />
      <p className="hinweis">Nachtragen geht {z.nachtragenTage} Tage rückwirkend, also ab {dmy(z.nachtragenAb)}. Nicht erfasste Tage gelten als Homeoffice.</p>

      <h3>Zu beglaubigen <span className="ref">§ 14a</span></h3>
      <p className="hinweis">Demnächst: Perfekte Wochen von Kolleginnen und Kollegen bestätigen. Eine Bestätigung genügt – die Woche erhält dann das Siegel.</p>
    </section>
  );
}
