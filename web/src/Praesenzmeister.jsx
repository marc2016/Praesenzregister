import React, { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { api } from './api.js';
import { EHRENTAFEL, titel } from '../../shared/regelwerk.js';
import './praesenzmeister.css';

// § 12c: Präsenzmeister des Jahres – je Kalenderjahr der Titelträger mit Podest.
// Abgeschlossene Jahre sind festgeschrieben, das laufende Jahr ist vorläufig.
const zahl = (x, n = 2) => x.toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n });
const datum = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const PLATZ = { 1: 'crown', 2: 'medal', 3: 'medal' };

function Jahr({ j, heute }) {
  const [erster, ...rest] = j.podest;
  return (
    <li className={`pm-jahr ${j.abgeschlossen ? 'fest' : 'laufend'}`} aria-label={`Präsenzmeister ${j.jahr}`}>
      <div className="pm-kopf">
        <span className="pm-jahreszahl">{j.jahr}</span>
        <span className={`pm-status ${j.abgeschlossen ? 'fest' : ''}`}>
          {j.abgeschlossen ? <><Icon name="stamper" /> Festgeschrieben</> : <>Läuft noch · Stand {datum(heute)}</>}
        </span>
      </div>
      {!erster
        ? <p className="hinweis pm-leer">{j.abgeschlossen ? 'In diesem Jahr wurde kein Präsenzmeister gekürt: Es gab keine Perfekte Woche.' : 'Noch nicht vergeben – die erste Perfekte Woche entscheidet.'}</p>
        : (
          <>
            <div className={`pm-sieger${erster.ich ? ' ich' : ''}`}>
              <div className="titel-medaille"><Icon name={j.abgeschlossen ? 'trophy' : 'crown'} /></div>
              <div>
                <div className="pm-titel">{j.abgeschlossen ? erster.titel : `${erster.titel} (vorläufig)`}</div>
                <div className="pm-name">{erster.name}{erster.ich ? ' (du)' : ''}</div>
                <Werte t={erster} />
              </div>
            </div>
            {rest.length > 0 && (
              <ol className="pm-podest" start={2}>
                {rest.map((t) => (
                  <li key={t.id} className={t.ich ? 'ich' : ''}>
                    <span className={`pm-platz p${t.platz}`}><Icon name={PLATZ[t.platz]} /> {t.platz}.</span>
                    <span className="pm-podest-name">{t.name}{t.ich ? ' (du)' : ''}</span>
                    <Werte t={t} />
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
    </li>
  );
}

function Werte({ t }) {
  return (
    <div className="pm-werte">
      <span title="Quote nach § 11 (WP je Beschäftigungswoche)">Quote {zahl(t.quote)}</span>
      <span>{t.perfekt} Perfekte {t.perfekt === 1 ? 'Woche' : 'Wochen'}</span>
      <span>{t.klasseA}× Klasse A</span>
      <span>{t.wp} WP</span>
    </div>
  );
}

export default function Praesenzmeister({ konto, zuKonto }) {
  const [daten, setDaten] = useState(null);
  const [fehler, setFehler] = useState('');
  useEffect(() => {
    if (!konto) return;
    api('/api/ehrentafel').then(setDaten).catch((e) => setFehler(e.message));
  }, [konto]);

  if (!konto) return (
    <section className="blatt">
      <h2>Präsenzmeister</h2>
      <p className="hinweis">Die Präsenzmeister der Jahre gibt es nach der Anmeldung.</p>
      <button className="knopf" onClick={zuKonto}>Zum Konto</button>
    </section>
  );

  return (
    <section className="blatt praesenzmeister">
      <h2>Präsenzmeister der Jahre</h2>
      <p className="hinweis">
        Am 31. Dezember wird der Titel für das abgelaufene Jahr festgeschrieben (§ 12c), mit den Plätzen zwei und drei.
        Ab dem 1. Januar beginnt die Wertung bei null (§ 4). Maßgeblich ist die Quote nach § 11, bei Gleichstand § 12.
      </p>
      {fehler && <p className="meldung fehler">{fehler}</p>}
      {!daten && !fehler && <div className="laden">Register wird aufgeschlagen …</div>}
      {daten && <ol className="pm-jahre">{daten.jahre.map((j) => <Jahr key={j.jahr} j={j} heute={daten.heute} />)}</ol>}
      <h3>Auf Lebenszeit <span className="ref">§ 12b</span></h3>
      <ul className="pm-ewig">
        {EHRENTAFEL.gruendungsGrossmeister.map((g) => <li key={g.name}><Icon name="shield-crown" /> <strong>{g.name}</strong> · {titel('grossmeister', g.geschlecht)}</li>)}
      </ul>
    </section>
  );
}
