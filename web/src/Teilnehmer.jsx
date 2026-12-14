// Übersicht aller Teilnehmer: Wertung je Kalenderwoche und Kennzahlen je Mitglied.
// Breite Bildschirme: Grid (Zeilen = Teilnehmer, Spalten = Kalenderwochen).
// Schmale Bildschirme: je Teilnehmer eine Karte mit einer Wochenleiste, die nach Quartalen umbricht –
// so muss auf dem Handy nichts seitlich gescrollt werden.
import React, { useEffect, useState } from 'react';
import { LOGBUCH_EREIGNIS } from './Einbuchen.jsx';
import Icon from './Icon.jsx';
import { api, neuesteGewinnt } from './api.js';
import './teilnehmer.css';

const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
const TAG_TEXT = { buero: 'Büro', entsendung: 'Entsendung', homeoffice: 'Homeoffice', feiertag: 'Feiertag', frei: 'Nicht beschäftigt / Zukunft' };
const LEGENDE = [['a', 'Klasse A'], ['b', 'Klasse B'], ['verfehlt', 'Verfehlt'], ['feiertag', 'Feiertagswoche'], ['offen', 'Offen / Zukunft']];

// Wertung einer Woche als CSS-Kürzel: a | b | verfehlt | feiertag | offen
const wertung = (w) => (w.status === 'perfekt' ? (w.klasse === 'A' ? 'a' : 'b') : w.status === 'neutral' ? 'feiertag' : w.status);
const WERTUNG_TEXT = { a: 'Perfekte Woche · Klasse A', b: 'Perfekte Woche · Klasse B', verfehlt: 'Verfehlt', feiertag: 'Feiertagswoche', offen: 'Offen' };
const wertungText = (w) => `${WERTUNG_TEXT[wertung(w)]}${w.status === 'perfekt' ? ` · ${w.wp} WP` : ''}`;
const datum = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.`;
const zahl = (x, n = 2) => x.toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n });
// Quartale für die Wochenleiste: KW 1–13, 14–26, 27–39, 40–53
const quartale = (wochen) => [0, 1, 2, 3].map((q) => wochen.filter((w) => Math.min(3, Math.floor((w.kw - 1) / 13)) === q));

const KENNZAHLEN = [
  ['quote', 'Quote', 'Quote nach § 11 (WP je Beschäftigungswoche)', (k) => zahl(k.quote)],
  ['wp', 'WP', 'Wertpunkte im Jahr', (k) => k.wp],
  ['perfekt', 'PW', 'Perfekte Wochen', (k) => k.perfekt],
  ['klasseA', 'A', 'davon Klasse A', (k) => k.klasseA],
  ['serie', 'Serie', 'Laufende Serie (§ 13a)', (k) => k.serie],
  ['besteSerie', 'Beste', 'Beste Serie im Jahr', (k) => k.besteSerie],
  ['beglaubigt', 'Siegel', 'Beglaubigte Perfekte Wochen (§ 14a)', (k) => k.beglaubigt],
];

function Zelle({ t, w, aktuell, gewaehlt, onWahl }) {
  const tage = w.tagesbestaetigt?.filter(Boolean).length ?? 0; // § 14b: einzeln bestätigte Tage
  const text = `${t.name} · KW ${w.kw} · ${wertungText(w)}${w.beglaubigt ? ' · beglaubigt' : tage ? ` · ${tage} von 5 Tagen bestätigt` : ''}${w.angekuendigt ? ' · angekündigt' : ''}`;
  return (
    <button type="button" className={`tn-zelle w-${wertung(w)}${aktuell ? ' aktuell' : ''}${gewaehlt ? ' gewaehlt' : ''}`}
      data-kw={w.kw} title={text} aria-label={text} aria-pressed={gewaehlt} onClick={() => onWahl(gewaehlt ? null : { id: t.id, kw: w.kw })}>
      {w.beglaubigt && <span className="tn-siegel" aria-hidden="true" />}
      {!w.beglaubigt && tage > 0 && <span className="tn-teil" aria-hidden="true" />}
      {w.angekuendigt && <span className="tn-angekuendigt" aria-hidden="true" />}
    </button>
  );
}

function Titel({ t }) {
  return <span className={`tn-titel${t.istMeister ? ' meister' : ''}`}>{t.istMeister && <Icon name="crown" />}{t.titel}</span>;
}

// Details der gewählten Woche, im Stil der Wochenakte der Jahresübersicht
function Wochenakte({ t, w, onSchliessen, onBestaetigen, onTagBestaetigen }) {
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState('');
  const ausfuehren = async (fn) => {
    setLaeuft(true); setMeldung('');
    try { await fn(); } catch (e) { setMeldung(e.message); } finally { setLaeuft(false); }
  };
  const bestaetige = () => ausfuehren(() => onBestaetigen(t, w));
  return (
    <div className={`wochenakte tn-akte ${w.status}`} role="region" aria-label={`Woche ${w.kw} von ${t.name}`}>
      <div className="akte-kopf">
        <strong>{t.name} · KW {w.kw}</strong>
        <span>{datum(w.tage[0])} – {datum(w.tage[4])}</span>
        <button className="schliessen" onClick={onSchliessen} aria-label="Schließen"><Icon name="close" /></button>
      </div>
      <div className="akte-tage">
        {w.tagesstatus.map((s, d) => {
          const von = w.tagesbestaetigt?.[d];
          const bestaetigbar = !t.ich && onTagBestaetigen && !von && (s === 'buero' || s === 'entsendung');
          return (
            <div key={d} className={`akte-tag tag-${s}${von ? ' bestaetigt' : ''}`}>
              {von && <span className="siegel klein tag-ecke" aria-hidden="true"><Icon name="check" /></span>}
              <b>{TAGE[d]}</b>{TAG_TEXT[s]}
              {von && <span className="tag-bestaetigt" title={`Bestätigt von ${von} (§ 14b)`}><Icon name="check" /> {von}</span>}
              {bestaetigbar && (
                <button className="knopf zweit tag-knopf" disabled={laeuft} onClick={() => ausfuehren(() => onTagBestaetigen(t, w.tage[d]))}
                  aria-label={`${t.name} ${TAGE[d]} ${datum(w.tage[d])} bestätigen`}>Bestätigen</button>
              )}
            </div>
          );
        })}
      </div>
      <div className="akte-urteil">
        {w.status === 'perfekt' && <>Perfekte Woche · Klasse {w.klasse} · {w.wp} WP</>}
        {w.status === 'neutral' && <>Feiertagswoche – annulliert nach § 6, Serie pausiert (§ 13a)</>}
        {w.status === 'verfehlt' && <>Keine Perfekte Woche</>}
        {w.status === 'offen' && <>Nicht gewertet (noch offen oder nicht beschäftigt)</>}
        {w.angekuendigt && <div className="tn-hinweis-zeile"><Icon name="bullhorn" /> Am Montag angekündigt (§ 15)</div>}
        {!w.beglaubigt && w.tagesbestaetigt?.some(Boolean) && <div className="tn-hinweis-zeile"><Icon name="check" /> {w.tagesbestaetigt.filter(Boolean).length} von 5 Tagen einzeln bestätigt (§ 14b)</div>}
        {w.status === 'perfekt' && (w.beglaubigt
          ? <div className="beglaubigt"><span className="siegel"><Icon name="check" /></span>Beglaubigt durch {w.beglaubigt} · § 14a</div>
          : <div className="unbeglaubigt">Noch nicht beglaubigt – zählt trotzdem voll
            {!t.ich && onBestaetigen && (
              <button className="knopf tn-bestaetigen" onClick={bestaetige} disabled={laeuft} aria-label={`${t.name} KW ${w.kw} bestätigen`}>
                <Icon name="check-decagram" /> Bestätigen
              </button>
            )}
            {meldung && <div className="meldung fehler">{meldung}</div>}
          </div>)}
      </div>
    </div>
  );
}

function Grid({ daten, wahl, setWahl, onBestaetigen, onTagBestaetigen }) {
  const wochen = daten.teilnehmer[0].wochen;
  const gewaehlt = wahl && daten.teilnehmer.find((t) => t.id === wahl.id);
  return (
    <div className="tn-grid-ansicht">
      <div className="tn-grid" role="table" aria-label={`Teilnehmer ${daten.jahr}`} style={{ '--wochen': wochen.length, '--kennzahlen': KENNZAHLEN.length }}>
        <div className="tn-zeile tn-kopfzeile" role="row">
          <div className="tn-name" role="columnheader">Teilnehmer</div>
          {wochen.map((w, i) => (
            <div key={w.kw} role="columnheader" className={`tn-kw${w.montag === daten.aktuell ? ' aktuell' : ''}`} title={`KW ${w.kw} · ab ${datum(w.montag)}`}>
              {i === 0 || wochen[i - 1].monat !== w.monat ? <span className="tn-monat">{MONATE[w.monat - 1]}</span> : null}
              <span className="tn-kw-nr">{w.kw % 4 === 1 || w.montag === daten.aktuell ? w.kw : ''}</span>
            </div>
          ))}
          {KENNZAHLEN.map(([k, kurz, lang]) => <div key={k} role="columnheader" className="tn-kz" title={lang}>{kurz}</div>)}
        </div>
        {daten.teilnehmer.map((t, rang) => (
          <div key={t.id} role="row" aria-label={t.name} className={`tn-zeile${t.ich ? ' ich' : ''}`}>
            <div className="tn-name" role="rowheader"><span className="tn-rang">{rang + 1}</span><span className="tn-name-text"><strong>{t.name}</strong><Titel t={t} /></span></div>
            {t.wochen.map((w) => (
              <div key={w.kw} role="cell" className="tn-zelle-huelle">
                <Zelle t={t} w={w} aktuell={w.montag === daten.aktuell} gewaehlt={wahl?.id === t.id && wahl.kw === w.kw} onWahl={setWahl} />
              </div>
            ))}
            {KENNZAHLEN.map(([k, , lang, wert]) => (
              <div key={k} role="cell" className={`tn-kz kz-${k}`} title={lang}>
                {k === 'beglaubigt' && t.kennzahlen.beglaubigt > 0 && <span className="siegel klein"><Icon name="check" /></span>}
                {wert(t.kennzahlen)}
              </div>
            ))}
          </div>
        ))}
      </div>
      {gewaehlt && <Wochenakte t={gewaehlt} w={gewaehlt.wochen.find((w) => w.kw === wahl.kw)} onSchliessen={() => setWahl(null)} onBestaetigen={onBestaetigen} onTagBestaetigen={onTagBestaetigen} />}
    </div>
  );
}

function Karten({ daten, wahl, setWahl, onBestaetigen, onTagBestaetigen }) {
  return (
    <ol className="tn-karten" aria-label={`Teilnehmer ${daten.jahr}`}>
      {daten.teilnehmer.map((t, rang) => (
        <li key={t.id} className={`tn-karte${t.ich ? ' ich' : ''}`} aria-label={t.name}>
          <div className="tn-karte-kopf">
            <span className="tn-rang">{rang + 1}</span>
            <span className="tn-name-text"><strong>{t.name}</strong><Titel t={t} /></span>
          </div>
          <dl className="tn-kennzahlen">
            {KENNZAHLEN.filter(([k]) => k !== 'klasseA').map(([k, kurz, lang, wert]) => (
              <div key={k} title={lang}>
                <dt>{k === 'perfekt' ? 'PW (A)' : kurz}</dt>
                <dd>{wert(t.kennzahlen)}{k === 'perfekt' ? ` (${t.kennzahlen.klasseA})` : ''}</dd>
              </div>
            ))}
          </dl>
          <div className="tn-leiste">
            {quartale(t.wochen).map((q, i) => (
              <React.Fragment key={i}>
                <span className="tn-q">Q{i + 1}</span>
                {q.map((w) => <Zelle key={w.kw} t={t} w={w} aktuell={w.montag === daten.aktuell} gewaehlt={wahl?.id === t.id && wahl.kw === w.kw} onWahl={setWahl} />)}
              </React.Fragment>
            ))}
          </div>
          {wahl?.id === t.id && <Wochenakte t={t} w={t.wochen.find((w) => w.kw === wahl.kw)} onSchliessen={() => setWahl(null)} onBestaetigen={onBestaetigen} onTagBestaetigen={onTagBestaetigen} />}
        </li>
      ))}
    </ol>
  );
}

// konto: angemeldetes Konto oder null (Gäste sehen im Beispielmodus nur einen Hinweis)
export default function Teilnehmer({ konto, zuKonto }) {
  const [jahr, setJahr] = useState(null); // null = laufendes Jahr laut Server
  const [daten, setDaten] = useState(null);
  const [fehler, setFehler] = useState('');
  const [wahl, setWahl] = useState(null); // { id, kw }

  // § 14a: Perfekte Woche eines anderen Mitglieds beglaubigen, danach Übersicht neu laden (Auswahl bleibt)
  const neuLaden = async () => setDaten(await api(`/api/teilnehmer${jahr ? `?jahr=${jahr}` : ''}`));
  const bestaetige = async (t, w) => { await api('/api/logbuch/bestaetigen', { benutzer: t.id, montag: w.montag }); await neuLaden(); };
  // § 14b: einzelnen Tag bestätigen
  const bestaetigeTag = async (t, datum) => { await api('/api/logbuch/tag-bestaetigen', { benutzer: t.id, datum }); await neuLaden(); };

  useEffect(() => {
    if (!konto) return;
    let aktuell = true;
    setWahl(null);
    const hole = neuesteGewinnt();
    const laden = () => hole(api(`/api/teilnehmer${jahr ? `?jahr=${jahr}` : ''}`), (d) => { if (aktuell) { setDaten(d); setFehler(''); } });
    laden().catch((e) => { if (aktuell) setFehler(e.message); });
    // Neuer Logbuch-Stand (eigenes Einbuchen oder live vom Server): still nachladen, Auswahl bleibt
    const nachziehen = () => laden().catch(() => {});
    addEventListener(LOGBUCH_EREIGNIS, nachziehen);
    return () => { aktuell = false; removeEventListener(LOGBUCH_EREIGNIS, nachziehen); };
  }, [konto, jahr]);

  if (!konto) return (
    <section className="blatt">
      <h2>Teilnehmer</h2>
      <p className="hinweis">Die Übersicht aller Teilnehmer gibt es nach der Anmeldung.</p>
      <button className="knopf" onClick={zuKonto}>Zum Konto</button>
    </section>
  );

  return (
    <section className="blatt breit teilnehmer">
      <div className="zeile">
        <h2>Teilnehmer {daten?.jahr ?? ''}</h2>
        {daten?.jahre.length > 1 && (
          <div className="steuerung">
            <select value={daten.jahr} onChange={(e) => setJahr(Number(e.target.value))} aria-label="Jahr">
              {[...daten.jahre].reverse().map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
          </div>
        )}
      </div>
      <p className="hinweis">Alle Mitglieder mit vollständigen Stammdaten, sortiert nach Quote (§ 11, bei Gleichstand § 12). Eine Woche antippen für die Einzelheiten.</p>
      {fehler && <p className="meldung fehler">{fehler}</p>}
      {!daten && !fehler && <div className="laden">Register wird aufgeschlagen …</div>}
      {daten && (
        <>
          <div className="legende tn-legende">
            {LEGENDE.map(([k, l]) => <span key={k} className="leg"><i className={`w-${k}`} />{l}</span>)}
            <span className="leg"><i className="tn-leg-siegel" />Beglaubigt</span>
            <span className="leg"><i className="tn-leg-teil" />Tage bestätigt</span>
            <span className="leg"><i className="tn-leg-angekuendigt" />Angekündigt</span>
            <span className="leg"><i className="tn-leg-aktuell" />Aktuelle Woche</span>
          </div>
          {daten.teilnehmer.length > 0
            ? <><Grid daten={daten} wahl={wahl} setWahl={setWahl} onBestaetigen={bestaetige} onTagBestaetigen={bestaetigeTag} /><Karten daten={daten} wahl={wahl} setWahl={setWahl} onBestaetigen={bestaetige} onTagBestaetigen={bestaetigeTag} /></>
            : <p className="hinweis">Noch keine Teilnehmer in diesem Jahr.</p>}
          {daten.unvollstaendig.length > 0 && (
            <div className="tn-unvollstaendig" role="region" aria-label="Stammdaten fehlen">
              <h3><Icon name="account-alert-outline" /> Stammdaten fehlen <span className="ref">{daten.unvollstaendig.length}</span></h3>
              <p className="hinweis">Diese Konten werden noch nicht gewertet: Ohne Geschlecht, Bundesland und Eintritt lassen sich weder Feiertage (§ 6) noch die Quote (§ 11) bestimmen.</p>
              <ul>
                {daten.unvollstaendig.map((u, i) => <li key={i} className={u.ich ? 'ich' : ''}>{u.name}{u.ich ? ' (du)' : ''}</li>)}
              </ul>
              {daten.unvollstaendig.some((u) => u.ich) && <button className="knopf" onClick={zuKonto}>Stammdaten im Konto ergänzen</button>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
