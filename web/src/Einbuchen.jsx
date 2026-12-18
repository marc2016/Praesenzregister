import React, { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { api } from './api.js';
import { NeuVerdient } from './Errungenschaften.jsx';

// Schwebender Knopf rechts unten auf allen Seiten: heute mit einem Tipp ins Büro einbuchen.
// Ist der Tag schon eingetragen, zeigt er das an und führt zum Logbuch.
// Logbuch und Knopf halten sich über das Ereignis LOGBUCH_EREIGNIS gegenseitig auf Stand.
export const LOGBUCH_EREIGNIS = 'logbuch-zustand';
export const meldeLogbuch = (zustand) => window.dispatchEvent(new CustomEvent(LOGBUCH_EREIGNIS, { detail: zustand }));

// Live-Aktualisierung: Der Server meldet über /api/ereignisse jede Änderung im Logbuch (auch die anderer
// Mitglieder). Dann wird der eigene Stand neu geholt und als LOGBUCH_EREIGNIS verteilt – Logbuch,
// Jahresübersicht, Teilnehmer und Ehrentafel ziehen darüber nach, ohne die Seite neu zu laden.
export function useLiveAktualisierung(aktiv) {
  useEffect(() => {
    if (!aktiv || typeof EventSource === 'undefined') return undefined;
    const quelle = new EventSource('/api/ereignisse');
    let verbunden = 0;
    let wartet = null;
    // Mehrere Änderungen kurz nacheinander (z. B. eine ganze Woche nachgetragen) lösen nur ein Nachladen aus.
    // Versteckte Tabs laden beim Zurückkehren ohnehin neu.
    const neuLaden = () => {
      if (wartet) return;
      wartet = setTimeout(() => {
        wartet = null;
        if (document.visibilityState === 'visible') api('/api/logbuch').then(meldeLogbuch).catch(() => {});
      }, 300);
    };
    // Nach einer Unterbrechung könnte etwas verpasst worden sein
    quelle.onopen = () => { if (verbunden++ > 0) neuLaden(); };
    quelle.addEventListener('logbuch', neuLaden);
    return () => { quelle.close(); clearTimeout(wartet); };
  }, [aktiv]);
}

const ART_TEXT = { buero: 'Im Büro', entsendung: 'Auf Entsendung' };

export default function Einbuchen({ konto, zuLogbuch }) {
  const [z, setZ] = useState(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');
  const [neu, setNeu] = useState([]);
  const aktiv = Boolean(konto) && !konto.stammdatenFehlen;

  useEffect(() => {
    if (!aktiv) { setZ(null); return undefined; }
    const laden = () => api('/api/logbuch').then(setZ).catch(() => {});
    const vonAussen = (e) => setZ(e.detail);
    // Beim Zurückkehren in den Tab neu laden – über Nacht wird aus „eingebucht“ wieder „offen“
    // und das Logbuch gleich mitziehen, damit neue Bestätigungen von Kollegen erscheinen (§ 14b)
    const sichtbar = () => { if (document.visibilityState === 'visible') api('/api/logbuch').then(meldeLogbuch).catch(() => {}); };
    laden();
    addEventListener(LOGBUCH_EREIGNIS, vonAussen);
    document.addEventListener('visibilitychange', sichtbar);
    return () => { removeEventListener(LOGBUCH_EREIGNIS, vonAussen); document.removeEventListener('visibilitychange', sichtbar); };
  }, [aktiv, konto?.id]);

  useEffect(() => { if (!fehler) return undefined; const t = setTimeout(() => setFehler(''), 5000); return () => clearTimeout(t); }, [fehler]);

  const h = z?.angemeldet && !z.stammdatenFehlen ? z.heuteInfo : null;
  // Am Wochenende, an Feiertagen und vor dem Eintritt gibt es nichts einzubuchen
  if (!h || h.wochentag > 4 || h.feiertag || h.vorEintritt) return neu.length ? <NeuVerdient liste={neu} onDone={() => setNeu([])} /> : null;

  // § 14b: Hat schon jemand den heutigen Tag bestätigt?
  const bestaetigt = z.wochen?.flatMap((w) => w.tage).find((t) => t.datum === h.datum)?.bestaetigtVon ?? null;
  const einbuchen = async () => {
    setLaeuft(true); setFehler('');
    try {
      const d = await api('/api/logbuch', { datum: h.datum, art: 'buero' });
      setZ(d); meldeLogbuch(d);
      if (d.neu?.length) setNeu(d.neu);
    } catch (e) { setFehler(e.message); } finally { setLaeuft(false); }
  };

  return (
    <>
      <div className="einbuchen" role="region" aria-label="Schnell einbuchen">
        {fehler && <div className="einbuchen-fehler" role="alert">{fehler}</div>}
        {h.art ? (
          <button type="button" className={`einbuchen-knopf eingebucht ${h.art}`} onClick={zuLogbuch}
            aria-label={`Heute eingebucht: ${ART_TEXT[h.art]}${bestaetigt ? `, bestätigt von ${bestaetigt}` : ''}. Zum Logbuch`} title="Zum Logbuch">
            <span className="einbuchen-symbol"><Icon name="check" /></span>
            <span className="einbuchen-text"><small>{bestaetigt ? `Bestätigt von ${bestaetigt}` : 'Eingebucht'}</small>{ART_TEXT[h.art]}</span>
          </button>
        ) : (
          <button type="button" className="einbuchen-knopf" onClick={einbuchen} disabled={laeuft} aria-label="Heute im Büro einbuchen">
            <span className="einbuchen-symbol"><Icon name="office-building" /></span>
            <span className="einbuchen-text">{laeuft ? '…' : <><span className="lang">Ins Büro einbuchen</span><span className="kurz">Einbuchen</span></>}</span>
          </button>
        )}
      </div>
      {neu.length > 0 && <NeuVerdient liste={neu} onDone={() => setNeu([])} />}
    </>
  );
}
