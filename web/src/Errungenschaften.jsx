// Errungenschaften als Plaketten (Monats-Challenges, limitierte Auszeichnungen, Stufen) und der „Neu verdient“-Moment
import React, { useId, useMemo, useState } from 'react';
import { KATALOG, zuletztVerdient } from '../../shared/errungenschaften.js';
import { plaketteSvg, bandText, metallFuer } from '../../shared/plakette.js';
import { erfolge } from '../../shared/erfolge.js';
import Icon from './Icon.jsx';

const dmy = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const nachId = Object.fromEntries(KATALOG.map((e) => [e.id, e]));
const GRUPPEN = [
  ['monat', 'Monats-Challenges', 'Jeden Monat eine neue Plakette. Das Monatsziel wächst mit dir: zwei Tage mehr als im Vormonat.'],
  ['limitiert', 'Limitierte Auszeichnungen', 'Nur in ihrem Zeitraum zu verdienen. Wer sie verpasst, verpasst sie.'],
  ['dauerhaft', 'Auszeichnungen mit Stufen', 'Von Bronze über Silber und Gold bis Platin – jede Stufe wird einzeln verliehen.'],
];

// Eine Plakette; schluessel = Monat (YYYY-MM), Beginn der limitierten Auszeichnung oder Zielzahl der Stufe
export function Plakette({ e, schluessel, verdient = true, groesse = 88, titel, className = '' }) {
  const uid = useId();
  const html = useMemo(
    () => plaketteSvg({ e, band: bandText(e, String(schluessel)), verdient, metall: metallFuer(e, schluessel), id: `${e.id}${uid}` }),
    [e, schluessel, verdient, uid],
  );
  return (
    <span className={`plakette ${verdient ? 'verdient' : 'gesperrt'} ${className}`} style={{ width: groesse, height: groesse }}
      role={titel ? 'img' : undefined} aria-label={titel} aria-hidden={titel ? undefined : true}
      dangerouslySetInnerHTML={{ __html: html }} />
  );
}

// Was eine Karte zeigt: laufender Monat, die limitierte Auszeichnung, höchste erreichte (oder nächste) Stufe
function ansicht(e, r) {
  const a = r.aktuell;
  if (e.art === 'monat') return { schluessel: a ? a.von.slice(0, 7) : r.verliehen.at(-1)?.schluessel, verdient: a ? a.wert >= a.ziel : r.anzahl > 0 };
  if (e.art === 'limitiert') return { schluessel: e.von, verdient: r.anzahl > 0 };
  const beste = r.verliehen.at(-1);
  return { schluessel: beste ? beste.ziel : a.ziel, verdient: Boolean(beste) };
}

function Fortschritt({ a, farbe, name }) {
  return (
    <div className="fortschritt" role="progressbar" aria-label={`Fortschritt ${name}`} aria-valuemin={0} aria-valuemax={a.ziel} aria-valuenow={a.wert}>
      <div className="fortschritt-balken"><span style={{ width: `${(100 * a.wert) / a.ziel}%`, background: farbe }} /></div>
      <span className="fortschritt-text">{a.wert} / {a.ziel}</span>
    </div>
  );
}

function Karte({ e, r, onOpen }) {
  const a = r.aktuell;
  const v = ansicht(e, r);
  return (
    <button className={`errungenschaft ${v.verdient ? 'frei' : 'gesperrt'} status-${r.status}`} onClick={() => onOpen(e)} data-id={e.id}>
      <Plakette e={e} schluessel={v.schluessel} verdient={v.verdient} />
      <div className="erfolg-name">{e.name}</div>
      <div className="erfolg-bed">{a ? a.text : e.art === 'limitiert' ? e.text(e.ziel) : r.verliehen.at(-1)?.label}</div>
      {r.status === 'demnaechst' && <span className="zaehlmarke">ab {dmy(a.von).slice(0, 6)}</span>}
      {r.status !== 'demnaechst' && a && a.wert < a.ziel && <Fortschritt a={a} farbe={e.farbe} name={e.name} />}
      {r.status !== 'demnaechst' && a && a.wert >= a.ziel && <span className="fortschritt-text">geschafft</span>}
      {!a && e.art === 'limitiert' && <span className="fortschritt-text">verliehen am {dmy(r.verliehen[0].am)}</span>}
      {!a && e.art === 'dauerhaft' && <span className="fortschritt-text">höchste Stufe</span>}
      {r.anzahl > 0 && <span className="zaehlmarke an plakette-zaehler" title={`${r.anzahl}× verliehen`}>×{r.anzahl}</span>}
    </button>
  );
}

export function Errungenschaften({ ergebnis }) {
  const [offen, setOffen] = useState(null);
  if (!ergebnis) return null;
  const zuletzt = zuletztVerdient(ergebnis);
  // Abgelaufene limitierte Auszeichnungen ohne Verleihung verschwinden
  const sichtbar = KATALOG.filter((e) => ergebnis[e.id] && !(ergebnis[e.id].status === 'abgelaufen' && !ergebnis[e.id].anzahl));
  return (
    <div className="errungenschaften">
      {zuletzt.length > 0 && (
        <>
          <h3>Zuletzt verdient</h3>
          <ul className="zuletzt-liste">
            {zuletzt.map((v) => (
              <li key={`${v.id}-${v.schluessel}`}>
                <Plakette e={nachId[v.id]} schluessel={v.schluessel} groesse={64} titel={`${nachId[v.id].name}: ${v.label}`} />
                <div><strong>{nachId[v.id].name}</strong><div className="hinweis">{v.label}</div><div className="hinweis">{dmy(v.am)}</div></div>
              </li>
            ))}
          </ul>
        </>
      )}
      {GRUPPEN.map(([art, titel, text]) => {
        const liste = sichtbar.filter((e) => e.art === art);
        if (!liste.length) return null;
        return (
          <div key={art}>
            <h3>{titel} <span className="ref">{liste.length}</span></h3>
            <p className="hinweis">{text}</p>
            <div className="raster">{liste.map((e) => <Karte key={e.id} e={e} r={ergebnis[e.id]} onOpen={setOffen} />)}</div>
          </div>
        );
      })}
      {offen && <ErrungenschaftUrkunde e={offen} r={ergebnis[offen.id]} onClose={() => setOffen(null)} />}
    </div>
  );
}

function ErrungenschaftUrkunde({ e, r, onClose }) {
  const a = r.aktuell;
  const v = ansicht(e, r);
  return (
    <div className="schleier" onClick={onClose}>
      <div className="urkunde" role="dialog" aria-label={e.name} onClick={(ev) => ev.stopPropagation()}>
        <div className="urkunde-kopf">{{ monat: 'Monats-Challenge', limitiert: 'Limitierte Auszeichnung', dauerhaft: 'Auszeichnung mit Stufen' }[e.art]}</div>
        <Plakette e={e} schluessel={v.schluessel} verdient={v.verdient} groesse={150} className="gross" />
        <h3>{e.name}</h3>
        {a && <p>{a.text}</p>}
        {a && <p className="klein">{r.status === 'demnaechst' ? `Startet am ${dmy(a.von)}.` : `${a.label}: ${a.wert} von ${a.ziel}${a.tageUebrig != null ? ` · noch ${a.tageUebrig} ${a.tageUebrig === 1 ? 'Tag' : 'Tage'}` : ''}`}</p>}
        {r.verliehen.length > 0 ? (
          <>
            <p><strong>{r.anzahl}× verliehen</strong></p>
            <ul className="verleihungen">
              {[...r.verliehen].reverse().map((x) => (
                <li key={x.schluessel}>
                  <Plakette e={e} schluessel={x.schluessel} groesse={36} />
                  <span>{x.label}</span><span>{dmy(x.am)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : <p className="klein">Noch nicht verliehen.</p>}
        <button className="knopf" onClick={onClose}>Schließen</button>
      </div>
    </div>
  );
}

// Laufende Monats-Challenges mit Plakette und Fortschritt, z. B. im Logbuch
export function MonatsChallenges({ ergebnis }) {
  if (!ergebnis) return null;
  const laufend = KATALOG.filter((e) => e.art === 'monat' && ergebnis[e.id]?.aktuell);
  if (!laufend.length) return null;
  return (
    <div className="monats-ringe" aria-label="Monats-Challenges">
      {laufend.map((e) => {
        const a = ergebnis[e.id].aktuell;
        return (
          <div key={e.id} className="monats-ring">
            <Plakette e={e} schluessel={a.von.slice(0, 7)} verdient={a.wert >= a.ziel} groesse={60} titel={`${e.name}: ${a.wert} von ${a.ziel}`} />
            <div className="monats-ring-text">
              <strong>{e.name}</strong>
              <div className="hinweis">{a.text}</div>
              <Fortschritt a={a} farbe={e.farbe} name={e.name} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// „Neu verdient“: eine Urkunde nach der anderen
export function NeuVerdient({ liste, onDone }) {
  const [i, setI] = useState(0);
  const v = liste[i];
  if (!v) return null;
  const letzte = i === liste.length - 1;
  const weiter = () => (letzte ? onDone() : setI(i + 1));
  const e = nachId[v.id];
  return (
    <div className="schleier neu-schleier">
      <div className="urkunde neu-verdient" role="dialog" aria-label={`Neu verdient: ${v.name}`} key={i}>
        <div className="urkunde-kopf">Neu verdient{liste.length > 1 ? ` · ${i + 1} von ${liste.length}` : ''}</div>
        <div className="strahlen" aria-hidden="true" />
        {v.art === 'erfolg' || !e
          ? <div className={`medaille gross spielt anim-${erfolge.find((x) => x.id === v.id)?.anim ?? 'glanz'}`}><span className="icon"><Icon name={v.icon} /></span></div>
          : <Plakette e={e} schluessel={v.schluessel} groesse={160} className="gross" />}
        <h3>{v.name}</h3>
        <p>{v.text}</p>
        <p className="klein">{v.art === 'erfolg' ? 'Erfolg gemäß § 13 – im Erfolgskatalog eingetragen.' : v.anzahl > 1 ? `Zum ${v.anzahl}. Mal verliehen.` : 'Neue Plakette – im Erfolgskatalog eingetragen.'}</p>
        <button className="knopf" onClick={weiter} autoFocus>{letzte ? 'Schließen' : 'Weiter'}</button>
      </div>
    </div>
  );
}
