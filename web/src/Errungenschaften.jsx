// Errungenschaften (Monats-Challenges, limitierte und dauerhafte Auszeichnungen) und der „Neu verdient“-Moment
import React, { useState } from 'react';
import { KATALOG, zuletztVerdient } from '../../shared/errungenschaften.js';
import { erfolge } from '../../shared/erfolge.js';
import Icon from './Icon.jsx';

const dmy = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const nachId = Object.fromEntries(KATALOG.map((e) => [e.id, e]));
const GRUPPEN = [
  ['monat', 'Monats-Challenges', 'Jeden Monat neu – das Monatsziel wächst mit dir: zwei Tage mehr als im Vormonat.'],
  ['limitiert', 'Limitierte Auszeichnungen', 'Nur in ihrem Zeitraum zu verdienen. Wer sie verpasst, verpasst sie.'],
  ['dauerhaft', 'Auszeichnungen mit Stufen', 'Jede Stufe wird einzeln verliehen.'],
];

// Fortschrittsring wie in Apple Fitness; voll = Ziel erreicht
export function Ring({ wert = 0, ziel = 1, farbe, icon, groesse = 76, verdient, label }) {
  const anteil = Math.max(0, Math.min(1, ziel ? wert / ziel : 0));
  const r = 42, u = 2 * Math.PI * r;
  return (
    <div className={`ring ${verdient ? 'verdient' : ''}`} style={{ '--ring': farbe, width: groesse, height: groesse }}
      role="img" aria-label={label ?? `${wert} von ${ziel}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="ring-spur" />
        {anteil > 0 && <circle cx="50" cy="50" r={r} className="ring-bogen" strokeDasharray={`${anteil * u} ${u}`} transform="rotate(-90 50 50)" />}
      </svg>
      <span className="ring-icon" style={{ fontSize: Math.round(groesse * 0.42) }}><Icon name={icon} /></span>
    </div>
  );
}

function Karte({ e, r, onOpen }) {
  const a = r.aktuell;
  const fertig = a ? a.wert >= a.ziel : r.anzahl > 0;
  return (
    <button className={`errungenschaft ${r.anzahl ? 'frei' : 'gesperrt'} status-${r.status}`} onClick={() => onOpen(e)} data-id={e.id}>
      <Ring wert={a ? a.wert : 1} ziel={a ? a.ziel : 1} farbe={e.farbe} icon={e.icon} verdient={fertig} />
      <div className="erfolg-name">{e.name}</div>
      {a && <div className="erfolg-bed">{a.text}</div>}
      {!a && <div className="erfolg-bed">{e.art === 'limitiert' ? e.text(e.ziel) : r.verliehen.at(-1)?.label}</div>}
      <div className="errungenschaft-fuss">
        {r.status === 'demnaechst' ? <span className="zaehlmarke">ab {dmy(a.von).slice(0, 6)}</span>
          : a ? <span className="fortschritt-text">{a.wert} / {a.ziel}</span>
            : <span className="fortschritt-text">{e.art === 'limitiert' ? `verliehen ${dmy(r.verliehen[0].am).slice(0, 6)}` : 'alle Stufen'}</span>}
        {r.anzahl > 0 && <span className="zaehlmarke an">×{r.anzahl}</span>}
      </div>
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
                <Ring wert={1} ziel={1} farbe={nachId[v.id].farbe} icon={nachId[v.id].icon} groesse={40} verdient label={nachId[v.id].name} />
                <div><strong>{nachId[v.id].name}</strong><div className="hinweis">{v.label} · {dmy(v.am)}</div></div>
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
  return (
    <div className="schleier" onClick={onClose}>
      <div className="urkunde" role="dialog" aria-label={e.name} onClick={(ev) => ev.stopPropagation()}>
        <div className="urkunde-kopf">{{ monat: 'Monats-Challenge', limitiert: 'Limitierte Auszeichnung', dauerhaft: 'Auszeichnung mit Stufen' }[e.art]}</div>
        <Ring wert={a ? a.wert : 1} ziel={a ? a.ziel : 1} farbe={e.farbe} icon={e.icon} groesse={140} verdient={a ? a.wert >= a.ziel : true} />
        <h3>{e.name}</h3>
        {a && <p>{a.text}</p>}
        {a && <p className="klein">{r.status === 'demnaechst' ? `Startet am ${dmy(a.von)}.` : `${a.label}: ${a.wert} von ${a.ziel}${a.tageUebrig != null ? ` · noch ${a.tageUebrig} ${a.tageUebrig === 1 ? 'Tag' : 'Tage'}` : ''}`}</p>}
        {r.verliehen.length > 0 ? (
          <>
            <p><strong>{r.anzahl}× verliehen</strong></p>
            <ul className="verleihungen">
              {[...r.verliehen].reverse().map((v) => <li key={v.schluessel}><span>{v.label}</span><span>{dmy(v.am)}</span></li>)}
            </ul>
          </>
        ) : <p className="klein">Noch nicht verliehen.</p>}
        <button className="knopf" onClick={onClose}>Schließen</button>
      </div>
    </div>
  );
}

// Laufende Monats-Challenges als kleine Ringe, z. B. im Logbuch
export function MonatsRinge({ ergebnis }) {
  if (!ergebnis) return null;
  const laufend = KATALOG.filter((e) => e.art === 'monat' && ergebnis[e.id]?.aktuell);
  if (!laufend.length) return null;
  return (
    <div className="monats-ringe" aria-label="Monats-Challenges">
      {laufend.map((e) => {
        const a = ergebnis[e.id].aktuell;
        return (
          <div key={e.id} className="monats-ring">
            <Ring wert={a.wert} ziel={a.ziel} farbe={e.farbe} icon={e.icon} groesse={56} verdient={a.wert >= a.ziel} label={`${e.name}: ${a.wert} von ${a.ziel}`} />
            <div><strong>{e.name}</strong> <span className="fortschritt-text">{a.wert} / {a.ziel}</span><div className="hinweis">{a.text}</div></div>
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
  return (
    <div className="schleier neu-schleier">
      <div className="urkunde neu-verdient" role="dialog" aria-label={`Neu verdient: ${v.name}`} key={i}>
        <div className="urkunde-kopf">Neu verdient{liste.length > 1 ? ` · ${i + 1} von ${liste.length}` : ''}</div>
        <div className="strahlen" aria-hidden="true" />
        {v.art === 'erfolg'
          ? <div className={`medaille gross spielt anim-${erfolge.find((e) => e.id === v.id)?.anim ?? 'glanz'}`}><span className="icon"><Icon name={v.icon} /></span></div>
          : <Ring wert={1} ziel={1} farbe={v.farbe} icon={v.icon} groesse={140} verdient />}
        <h3>{v.name}</h3>
        <p>{v.text}</p>
        <p className="klein">{v.art === 'erfolg' ? 'Erfolg gemäß § 13 – im Erfolgskatalog eingetragen.' : v.anzahl > 1 ? `Zum ${v.anzahl}. Mal verliehen.` : 'Errungenschaft – im Erfolgskatalog eingetragen.'}</p>
        <button className="knopf" onClick={weiter} autoFocus>{letzte ? 'Schließen' : 'Weiter'}</button>
      </div>
    </div>
  );
}
