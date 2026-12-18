import React, { useEffect, useRef, useState } from 'react';
import { api, neuesteGewinnt } from './api.js';
import Icon from './Icon.jsx';
import { MonatsChallenges, NeuVerdient } from './Errungenschaften.jsx';
import { LOGBUCH_EREIGNIS, meldeLogbuch } from './Einbuchen.jsx';
import { kalenderwoche } from '../../shared/logbuch.js';

const TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
const STATUS = { buero: 'Büro', entsendung: 'Entsendung', homeoffice: 'Homeoffice', feiertag: 'Feiertag', frei: 'offen' };
const dm = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.`;
const dmy = (iso) => `${dm(iso)}${iso.slice(0, 4)}`;
// Nächster bzw. voriger Arbeitstag (Wochenenden werden übersprungen)
const werktag = (iso, schritt) => {
  const d = new Date(`${iso}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + schritt); while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
};

export function Urteil({ w }) {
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

const plus7 = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 7 * n); return d.toISOString().slice(0, 10); };

// § 14b: Raster Mitglieder × Arbeitstage einer Woche
function TageRaster({ r, beschaeftigt, onTag, onWoche }) {
  const istAktuell = r.montag === r.aktuell;
  const { kw } = kalenderwoche(r.montag);
  return (
    <div className="raster-block">
      <div className="tag-wahl">
        <button className="knopf zweit" aria-label="Frühere Woche im Raster" onClick={() => onWoche(plus7(r.montag, -1))} disabled={beschaeftigt}><Icon name="chevron-left" /></button>
        <strong className="raster-titel">KW {kw} · {dm(r.tage[0])} – {dmy(r.tage[4])}</strong>
        <button className="knopf zweit" aria-label="Spätere Woche im Raster" onClick={() => onWoche(plus7(r.montag, 1))} disabled={istAktuell || beschaeftigt}><Icon name="chevron-right" /></button>
        {!istAktuell && <button className="knopf zweit" onClick={() => onWoche(r.aktuell)}>Diese Woche</button>}
        {r.frueherOffen && <button className="knopf zweit" onClick={() => onWoche(r.frueherOffen)}>Frühere offene Tage</button>}
      </div>
      {r.mitglieder.length === 0 && <p className="hinweis">In dieser Woche war niemand sonst im Büro oder auf Entsendung eingetragen.</p>}
      {(r.mitglieder.length > 0 || r.ich?.tage.some((t) => t.art)) && (
          <div className="raster-rahmen">
            <table className="tage-raster" aria-label={`Zu bestätigende Tage ${dmy(r.tage[0])} bis ${dmy(r.tage[4])}`}>
              <thead><tr><th scope="col">Mitglied</th>{r.tage.map((d, i) => <th key={d} scope="col" className={d === r.heute ? 'heute' : ''}>{KURZ[i]}<small>{dm(d)}</small></th>)}</tr></thead>
              <tbody>
                {r.ich && (
                  <tr className="ich-zeile">
                    <th scope="row">Du</th>
                    {r.ich.tage.map((t, i) => {
                      const wann = `Du ${KURZ[i]} ${dm(t.datum)}`;
                      if (t.datum > r.heute) return <td key={t.datum} className="zukunft" />;
                      if (!t.art) return <td key={t.datum} className="leer"><span aria-label={`${wann}: kein Eintrag`}>–</span></td>;
                      if (!t.bestaetigtVon) return (
                        <td key={t.datum}><span className={`raster-feld wartet art-${t.art}`} role="img" aria-label={`${wann}: noch nicht bestätigt`}
                          title="Noch nicht bestätigt"><Icon name={t.art === 'buero' ? 'office-building' : 'bag-suitcase'} /></span></td>
                      );
                      return (
                        <td key={t.datum}><span className="raster-feld bestaetigt" role="img" aria-label={`${wann}: bestätigt von ${t.bestaetigtVon}`}
                          title={`Bestätigt von ${t.bestaetigtVon}`}><span className="siegel"><Icon name="check" /></span></span>
                          <small className="raster-von">{t.bestaetigtVon.split(' ')[0]}</small></td>
                      );
                    })}
                  </tr>
                )}
                {r.mitglieder.map((m) => (
                  <tr key={m.benutzer}>
                    <th scope="row">{m.name}</th>
                    {m.tage.map((t, i) => {
                      const k = { ...t, benutzer: m.benutzer, name: m.name };
                      const wann = `${m.name} ${KURZ[i]} ${dm(t.datum)}`;
                      if (t.datum > r.heute) return <td key={t.datum} className="zukunft" />;
                      if (!t.art) return <td key={t.datum} className="leer"><span aria-label={`${wann}: kein Eintrag`}>–</span></td>;
                      const symbol = <Icon name={t.art === 'buero' ? 'office-building' : 'bag-suitcase'} />;
                      if (!t.bestaetigtVon) return (
                        <td key={t.datum}><button className={`raster-feld offen art-${t.art}`} disabled={beschaeftigt} onClick={() => onTag(k)}
                          aria-label={`${wann} bestätigen`} title={`${t.art === 'buero' ? 'Büro' : 'Entsendung'} – bestätigen`}>{symbol}</button></td>
                      );
                      if (t.vonMir) return (
                        <td key={t.datum}><button className="raster-feld bestaetigt mir" disabled={beschaeftigt} onClick={() => onTag(k, false)}
                          aria-label={`${wann}: von dir bestätigt – zurücknehmen`} title="Von dir bestätigt – Tipp nimmt zurück"><span className="siegel"><Icon name="check" /></span></button></td>
                      );
                      return (
                        <td key={t.datum}><span className="raster-feld bestaetigt" role="img" aria-label={`${wann}: bestätigt von ${t.bestaetigtVon}`}
                          title={`Bestätigt von ${t.bestaetigtVon}`}><span className="siegel"><Icon name="check" /></span></span></td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <div className="legende raster-legende">
        <span className="leg"><span className="raster-feld offen klein"><Icon name="office-building" /></span>offen – Tipp bestätigt</span>
        <span className="leg"><span className="siegel klein"><Icon name="check" /></span>bestätigt</span>
        <span className="leg"><span className="raster-feld wartet klein"><Icon name="office-building" /></span>eigener Tag, noch offen</span>
        <span className="leg">– kein Eintrag</span>
      </div>
    </div>
  );
}

const ZEIGE_ZUERST = 8; // so viele offene Beglaubigungen stehen sofort da

export default function Logbuch({ zuKonto }) {
  const [z, setZ] = useState(null); // Zustand vom Server
  const [fehler, setFehler] = useState(null);
  const [ohneServer, setOhneServer] = useState(false);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [index, setIndex] = useState(null); // gezeigte Woche; null = aktuelle
  const [neu, setNeu] = useState([]); // gerade verdiente Erfolge und Errungenschaften
  const [alleZeigen, setAlleZeigen] = useState(false); // lange Beglaubigungsliste aufklappen
  const [tag, setTag] = useState(null); // § 14b: gewählter Tag für „Im Büro“; null = heute
  const [anwesend, setAnwesend] = useState(null); // { datum, liste } für frühere Tage
  const [rasterMontag, setRasterMontag] = useState(null); // § 14b: Woche im Raster; null = aktuelle
  const [raster, setRaster] = useState(null);
  // Bei Live-Aktualisierungen starten Anfragen dicht hintereinander: die neueste Antwort zählt
  const [holeAnwesend] = useState(neuesteGewinnt);
  const [holeRaster] = useState(neuesteGewinnt);
  const tagRef = useRef(tag); tagRef.current = tag;
  const rasterMontagRef = useRef(rasterMontag); rasterMontagRef.current = rasterMontag;

  useEffect(() => {
    api('/api/logbuch').then(setZ).catch((e) => { if (e.ohneServer) setOhneServer(true); else setFehler(e.message); });
    // Einbuchen über den schwebenden Knopf: Logbuch zieht nach
    const vonAussen = (e) => setZ(e.detail);
    addEventListener(LOGBUCH_EREIGNIS, vonAussen);
    return () => removeEventListener(LOGBUCH_EREIGNIS, vonAussen);
  }, []);

  const sende = async (pfad, daten) => {
    setBeschaeftigt(true); setFehler(null);
    try { const d = await api(pfad, daten); setZ(d); meldeLogbuch(d); if (d.neu?.length) setNeu(d.neu); } catch (e) { setFehler(e.message); } finally { setBeschaeftigt(false); }
  };
  const trageEin = (datum, art) => sende('/api/logbuch', { datum, art });
  const kuendigeAn = (an) => sende('/api/logbuch/ankuendigen', { an });
  const bestaetige = (b) => sende('/api/logbuch/bestaetigen', { benutzer: b.benutzer, montag: b.montag });
  // Frühere Tage: Liste vom Server holen, nach jeder Änderung (neues z) frisch
  useEffect(() => {
    if (!z?.heute || !tag || tag === z.heute) return;
    // Die Liste trägt ihr Datum; angezeigt wird sie nur zum gewählten Tag
    holeAnwesend(api(`/api/logbuch/anwesend?datum=${tag}`), setAnwesend).catch((e) => { if (tagRef.current === tag) setFehler(e.message); });
  }, [tag, z]);
  // Raster der zu bestätigenden Tage, ebenfalls nach jeder Änderung frisch
  useEffect(() => {
    if (!z?.angemeldet || z.stammdatenFehlen) return;
    const montag = rasterMontag;
    holeRaster(api(`/api/logbuch/raster${montag ? `?montag=${montag}` : ''}`), (d) => { if (rasterMontagRef.current === montag) setRaster(d); })
      .catch((e) => { if (rasterMontagRef.current === montag) setFehler(e.message); });
  }, [rasterMontag, z]);
  const bestaetigeTag = (k, an = true) => sende('/api/logbuch/tag-bestaetigen', { benutzer: k.benutzer, datum: k.datum, an });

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
  const teilBestaetigt = w.tage.filter((t) => t.bestaetigtVon).length; // § 14b: einzeln bestätigte Tage
  const tagDatum = tag ?? z.heute;
  const istHeute = tagDatum === z.heute;
  const tagListe = istHeute ? z.heuteImBuero : anwesend?.datum === tagDatum ? anwesend.liste : null;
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
                  <span className="haken-gross"><Icon name="check" /></span>
                  <div><strong>Eingecheckt: {STATUS[h.art]}</strong><div className="hinweis">Heute zählt für die Perfekte Woche.</div></div>
                  <button className="knopf zweit" onClick={() => trageEin(h.datum, null)} disabled={beschaeftigt}>Rückgängig</button>
                </div>
              ) : (
                <div className="check-knoepfe">
                  <button className="knopf gross" onClick={() => trageEin(h.datum, 'buero')} disabled={beschaeftigt}><Icon name="office-building" /> Im Büro einchecken</button>
                  <button className="knopf zweit gross" onClick={() => trageEin(h.datum, 'entsendung')} disabled={beschaeftigt}><Icon name="bag-suitcase" /> Auf Entsendung</button>
                </div>
              )}
        {h.angekuendigt ? (
          <div className="ankuendigung an">
            <Icon name="bullhorn" className="ankuendigung-icon" />
            <div><strong>Perfekte Woche angekündigt</strong><div className="hinweis">Jetzt gilt’s. Wer ankündigt und scheitert, trägt den Spott mit Würde (§ 15).</div></div>
            {h.ankuendigen.moeglich && <button className="knopf zweit" onClick={() => kuendigeAn(false)} disabled={beschaeftigt}>Zurückziehen</button>}
          </div>
        ) : h.ankuendigen.moeglich && (
          <div className="ankuendigung">
            <button className="knopf zweit" onClick={() => kuendigeAn(true)} disabled={beschaeftigt}><Icon name="bullhorn" /> Perfekte Woche ankündigen</button>
            <span className="hinweis">Freiwillig und nur am Montag (§ 15).</span>
          </div>
        )}
      </div>

      {z.ankuendigungenDieseWoche.length > 0 && (
        <p className="hinweis angekuendigt-liste"><Icon name="bullhorn" /> Diese Woche angekündigt: {z.ankuendigungenDieseWoche.map((a) => (a.ich ? `${a.name} (du)` : a.name)).join(', ')}</p>
      )}

      <div className="kennzahlen">
        <div><span>{s.gesamt}</span>Perfekte Wochen</div>
        <div><span>{s.aktuelleSerie}</span>Aktuelle Serie</div>
        <div><span>{s.besteSerie}</span>Bestmarke</div>
        <div><span>{s.wpGesamt}</span>Wertpunkte</div>
      </div>

      <MonatsChallenges ergebnis={z.errungenschaften} />

      <div className="wochen-kopf">
        <button className="knopf zweit" aria-label="Vorige Woche" onClick={() => setIndex(wIndex - 1)} disabled={wIndex === 0}><Icon name="chevron-left" /></button>
        <h3>KW {w.kw} · {dm(w.tage[0].datum)} – {dm(w.tage[4].datum)}</h3>
        <button className="knopf zweit" aria-label="Nächste Woche" onClick={() => setIndex(wIndex + 1)} disabled={wIndex === z.wochen.length - 1}><Icon name="chevron-right" /></button>
      </div>
      <div className="woche-tage">
        {w.tage.map((t, i) => (
          <div key={t.datum} className={`akte-tag tag-${t.status}${t.bestaetigtVon ? ' bestaetigt' : ''}`}>
            {t.bestaetigtVon && <span className="siegel klein tag-ecke" aria-hidden="true"><Icon name="check" /></span>}
            <b>{KURZ[i]} {dm(t.datum)}</b>
            {t.aenderbar ? (
              <select aria-label={`${KURZ[i]} ${dm(t.datum)}`} value={t.status === 'buero' || t.status === 'entsendung' ? t.status : ''}
                onChange={(e) => trageEin(t.datum, e.target.value || null)} disabled={beschaeftigt}>
                <option value="">{t.datum === z.heute ? 'offen' : 'Homeoffice'}</option>
                <option value="buero">Büro</option>
                <option value="entsendung">Entsendung</option>
              </select>
            ) : <span>{t.feiertag || STATUS[t.status]}</span>}
            {t.bestaetigtVon && <span className="tag-bestaetigt" title={`Bestätigt von ${t.bestaetigtVon} (§ 14b)`}><Icon name="check" /> {t.bestaetigtVon}</span>}
          </div>
        ))}
      </div>
      <Urteil w={w} />
      {(w.angekuendigt || w.bestaetigtVon || teilBestaetigt > 0) && (
        <p className="wochen-marken">
          {w.angekuendigt && <span className="wochen-marke"><Icon name="bullhorn" /> Angekündigt</span>}
          {w.bestaetigtVon && <span className="wochen-marke beglaubigt-marke"><Icon name="check-decagram" /> Beglaubigt von {w.bestaetigtVon}</span>}
          {!w.bestaetigtVon && teilBestaetigt > 0 && <span className="wochen-marke beglaubigt-marke"><Icon name="check" /> {teilBestaetigt} von 5 Tagen bestätigt</span>}
        </p>
      )}
      <p className="hinweis">Nachtragen geht {z.nachtragenTage} Tage rückwirkend, also ab {dmy(z.nachtragenAb)}. Nicht erfasste Tage gelten als Homeoffice.</p>

      <h3>Im Büro <span className="ref">§ 14b</span></h3>
      <p className="hinweis">Wen hast du gesehen? Ein Tipp bestätigt den Tag – auch rückwirkend: einfach zu einem früheren Tag blättern. Jeder bestätigte Tag zählt für sich; sind alle fünf Tage einer Perfekten Woche bestätigt, ist die ganze Woche beglaubigt.</p>
      <div className="tag-wahl">
        <button className="knopf zweit" aria-label="Voriger Arbeitstag" onClick={() => setTag(werktag(tagDatum, -1))} disabled={beschaeftigt}><Icon name="chevron-left" /></button>
        <label>
          <span>{istHeute ? 'Heute' : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(`${tagDatum}T12:00:00Z`).getUTCDay()]}</span>
          <input type="date" value={tagDatum} max={z.heute} aria-label="Tag wählen" onChange={(e) => e.target.value && setTag(e.target.value > z.heute ? z.heute : e.target.value)} />
        </label>
        <button className="knopf zweit" aria-label="Nächster Arbeitstag" onClick={() => setTag(werktag(tagDatum, 1) > z.heute ? null : werktag(tagDatum, 1))} disabled={istHeute || beschaeftigt}><Icon name="chevron-right" /></button>
        {!istHeute && <button className="knopf zweit" onClick={() => setTag(null)}>Zu heute</button>}
      </div>
      {!tagListe && <div className="laden">Wird nachgeschlagen …</div>}
      {tagListe && (tagListe.length
        ? (
          <ul className="heute-liste" aria-label={istHeute ? 'Heute im Büro' : `Im Büro am ${dmy(tagDatum)}`}>
            {tagListe.map((k) => (
              <li key={k.benutzer}>
                <Icon name={k.art === 'buero' ? 'office-building' : 'bag-suitcase'} />
                <div><strong>{k.name}</strong><div className="hinweis">{k.art === 'buero' ? 'Im Büro' : 'Auf Entsendung'}{k.bestaetigtVon ? ` · bestätigt von ${k.vonMir ? 'dir' : k.bestaetigtVon}` : ''}</div></div>
                {!k.bestaetigtVon && <button className="knopf" onClick={() => bestaetigeTag(k)} disabled={beschaeftigt} aria-label={istHeute ? `${k.name} heute bestätigen` : `${k.name} am ${dm(k.datum)} bestätigen`}>Bestätigen</button>}
                {k.vonMir && <button className="knopf zweit" onClick={() => bestaetigeTag(k, false)} disabled={beschaeftigt} aria-label={`Bestätigung für ${k.name} zurücknehmen`}>Zurücknehmen</button>}
                {k.bestaetigtVon && !k.vonMir && <span className="siegel"><Icon name="check" /></span>}
              </li>
            ))}
          </ul>
        )
        : <p className="hinweis">{istHeute ? 'Heute hat noch niemand sonst eingecheckt.' : `Am ${dmy(tagDatum)} war niemand sonst im Büro oder auf Entsendung eingetragen.`}</p>)}

      <h3>Zu bestätigende Tage <span className="ref">§ 14b</span>{raster?.offen > 0 && <span className="offen-zahl" aria-label={`${raster.offen} offen`}>{raster.offen}</span>}</h3>
      <p className="hinweis">Alle Büro- und Entsendungstage deiner Kolleginnen und Kollegen in einer Woche. Ein Tipp auf ein offenes Feld bestätigt den Tag; deine eigene Bestätigung nimmst du mit einem Tipp aufs Siegel zurück. In der Zeile „Du“ siehst du, wer deine Tage bestätigt hat.</p>
      {raster && <TageRaster r={raster} beschaeftigt={beschaeftigt} onTag={bestaetigeTag}
        onWoche={(m) => setRasterMontag(m >= raster.aktuell ? null : m)} />}

      <h3>Zu beglaubigen <span className="ref">§ 14a</span></h3>
      <p className="hinweis">Perfekte Wochen von Kolleginnen und Kollegen bestätigen. Eine Bestätigung genügt – die Woche erhält dann das Siegel. Unbeglaubigte Wochen zählen trotzdem voll. Beglaubigen geht jederzeit rückwirkend.</p>
      {z.zuBeglaubigen.length === 0
        ? <p className="hinweis">Gerade gibt es nichts zu beglaubigen.</p>
        : (
          <ul className="beglaubigen-liste">
            {(alleZeigen ? z.zuBeglaubigen : z.zuBeglaubigen.slice(0, ZEIGE_ZUERST)).map((b) => (
              <li key={`${b.benutzer}-${b.montag}`}>
                <span className="siegel gross"><Icon name="check" /></span>
                <div><strong>{b.name} · KW {b.kw}</strong><div className="hinweis">{dmy(b.montag)} · {b.buerotage} Bürotage · Klasse&nbsp;{b.klasse} · {b.wp}&nbsp;WP</div></div>
                <button className="knopf" onClick={() => bestaetige(b)} disabled={beschaeftigt} aria-label={`${b.name} KW ${b.kw} bestätigen`}>Bestätigen</button>
              </li>
            ))}
          </ul>
        )}
      {z.zuBeglaubigen.length > ZEIGE_ZUERST && (
        <button className="knopf zweit" onClick={() => setAlleZeigen(!alleZeigen)}>
          {alleZeigen ? 'Weniger anzeigen' : `Alle ${z.zuBeglaubigen.length} anzeigen`}
        </button>
      )}
      {neu.length > 0 && <NeuVerdient liste={neu} onDone={() => setNeu([])} />}
    </section>
  );
}
