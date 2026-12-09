import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { regelwerk, wertigkeitstafel, bewerteWoche, quote, EHRENTAFEL, titel } from '../../shared/regelwerk.js';
import { erfolge, miniErfolge, KATEGORIEN, erfolgFortschritt } from '../../shared/erfolge.js';
import { Errungenschaften } from './Errungenschaften.jsx';
import Jahresuebersicht from './Jahresuebersicht.jsx';
import Konto from './Konto.jsx';
import Logbuch from './Logbuch.jsx';
import Verwaltung from './Verwaltung.jsx';
import Teilnehmer from './Teilnehmer.jsx';
import { alleProfile } from '../../shared/profil.js';
import { abzeichenSvg } from '../../shared/abzeichen.js';
import './app.css';
import './mobil.css';
import './animationen.css';
import './icons.css';
import Icon from './Icon.jsx';
import { api } from './api.js';
import Einbuchen from './Einbuchen.jsx';

const REITER = [
  ['uebersicht', 'Jahresübersicht'],
  ['teilnehmer', 'Teilnehmer'],
  ['satzung', 'Satzung'],
  ['nachschlagewerk', 'Nachschlagewerk'],
  ['erfolge', 'Erfolge'],
  ['abzeichen', 'Abzeichen'],
  ['logbuch', 'Logbuch'],
  ['konto', 'Konto'],
];
// Nur für Admins (ADMIN_EMAILS) sichtbar
const ADMIN_REITER = [['verwaltung', 'Verwaltung']];


function Kopf({ reiter, setReiter, admin = false }) {
  const alle = admin ? [...REITER, ...ADMIN_REITER] : REITER;
  // Auf dem Handy stecken die Reiter in einem Menü: Der Knopf zeigt den aktiven Bereich und klappt die Liste auf.
  // Auf breiten Bildschirmen ist der Knopf ausgeblendet und die Liste die gewohnte Reiterleiste.
  const [offen, setOffen] = useState(false);
  useEffect(() => { setOffen(false); }, [reiter]);
  useEffect(() => {
    if (!offen) return;
    const taste = (e) => { if (e.key === 'Escape') setOffen(false); };
    addEventListener('keydown', taste);
    return () => removeEventListener('keydown', taste);
  }, [offen]);
  const aktiv = alle.find(([id]) => id === reiter)?.[1] ?? '';
  return (
    <header className="kopf">
      <div className="kopf-innen">
        <img src="/logo.svg" alt="" className="logo" />
        <div className="marke">
          <div className="aktenzeichen">Az. PW-5/5 · Fassung {regelwerk.fassung}</div>
          <h1>{regelwerk.app}</h1>
          <div className="untertitel">Amtliches Register der Perfekten Woche</div>
        </div>
      </div>
      {reiter && offen && <div className="menue-schleier" onClick={() => setOffen(false)} aria-hidden="true" />}
      {reiter && <nav className={`reiter ${offen ? 'offen' : ''}`} aria-label="Bereiche">
        <button className="menue-knopf" aria-expanded={offen} aria-controls="reiter-liste" aria-label={`Menü, aktueller Bereich: ${aktiv}`} onClick={() => setOffen(!offen)}>
          <Icon name="menu" className="menue-icon" /><span className="menue-aktiv">{aktiv}</span><Icon name="chevron-down" className="menue-pfeil" />
        </button>
        <div className="reiter-liste" id="reiter-liste">
          {alle.map(([id, label]) => (
            <button key={id} className={reiter === id ? 'aktiv' : ''} aria-current={reiter === id ? 'page' : undefined}
              onClick={() => { setReiter(id); setOffen(false); }}>{label}</button>
          ))}
        </div>
      </nav>}
    </header>
  );
}

// Ehrentafel: im Demo-Modus die Beispiel-Ehrentafel, sonst der echte Präsenzmeister aus den Profilen
function Ehrentafel({ demo, profile }) {
  const m = demo ? null : profile.find((p) => p.istMeister);
  const kopf = demo ? titel('praesenzmeister', EHRENTAFEL.amtierenderPraesenzmeister.geschlecht) : m ? m.titel : 'Präsenzmeister:in';
  const name = demo ? EHRENTAFEL.amtierenderPraesenzmeister.name : m ? m.name : 'Noch nicht vergeben';
  const info = demo ? `Stand ${EHRENTAFEL.amtierenderPraesenzmeister.stand} · wandert nach Quote · § 12a` : m ? 'Beste Quote im laufenden Jahr · wandert nach Quote · § 12a' : 'Die erste Perfekte Woche entscheidet · § 12a';
  return (
    <section className="ehrentafel" aria-label="Ehrentafel">
      <div className="titel-karte">
        <div className="titel-medaille"><Icon name="star" /></div>
        <div><div className="titel-name">{kopf}</div><div className="titel-traeger">{name}</div><div className="titel-info">{info}</div></div>
      </div>
    </section>
  );
}

function Satzung() {
  return (
    <article className="blatt">
      <h2>{regelwerk.titel}</h2>
      <section className="praeambel">
        <h3>Präambel</h3>
        {regelwerk.praeambel.map((p, i) => <p key={i}>{p}</p>)}
      </section>
      {regelwerk.teile.map((teil) => (
        <section key={teil.titel}>
          <h3>{teil.titel}</h3>
          {teil.paragraphen.map(([nr, titel, text]) => (
            <div className="paragraph" key={nr}>
              <div className="nr">{nr}</div>
              <div><strong>{titel}.</strong> {text}</div>
            </div>
          ))}
        </section>
      ))}
    </article>
  );
}

function Wertigkeitstafel() {
  const [entsendung, setEntsendung] = useState(0);
  const w = bewerteWoche({ buerotage: 5 - entsendung, entsendungstage: entsendung });
  return (
    <section className="blatt">
      <h2>Wertigkeitstafel <span className="ref">§ 10a</span></h2>
      <p className="hinweis">Im Fall der Fälle verbindlich nachzuschlagen. Bürotag 20 WP, Entsendungstag 12 WP. Ein Feiertag oder ein Tag ohne Eintrag (Homeoffice, Urlaub, Krankheit) annulliert die Woche.</p>
      <div className="rechner">
        <label>Entsendungstage in der Woche
          <input type="range" min="0" max="5" value={entsendung} onChange={(e) => setEntsendung(Number(e.target.value))} />
        </label>
        <div className={`urteil klasse-${w.klasse}`}>
          <div className="wp">{w.wp} WP</div>
          <div>Klasse {w.klasse} · {w.klasse === 'A' ? 'Reine Perfekte Woche' : 'Perfekte Woche unter Entsendung'}</div>
        </div>
      </div>
      <div className="tafel-huelle"><table className="tafel">
        <thead><tr><th>Entsendungstage</th><th>Bürotage</th><th>Wertpunkte</th><th>Klasse</th></tr></thead>
        <tbody>
          {wertigkeitstafel.map((z) => (
            <tr key={z.entsendungstage} className={z.entsendungstage === entsendung ? 'markiert' : ''}>
              <td>{z.entsendungstage}</td><td>{z.buerotage}</td><td>{z.wp} WP</td><td>{z.klasse}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}

function Spieler({ titel, wert, setWert }) {
  const f = (k) => (e) => setWert({ ...wert, [k]: k === 'eintritt' ? e.target.value : Number(e.target.value) });
  return (
    <fieldset className="spieler">
      <legend>{titel}</legend>
      <label>Eintritt ins Unternehmen<input type="date" value={wert.eintritt} onChange={f('eintritt')} /></label>
      <label>Reine Perfekte Wochen (Klasse A)<input type="number" min="0" value={wert.a} onChange={f('a')} /></label>
      <label>Perfekte Wochen unter Entsendung (Klasse B)<input type="number" min="0" value={wert.b} onChange={f('b')} /></label>
      <label>Entsendungstage gesamt in Klasse-B-Wochen<input type="number" min="0" value={wert.bTage} onChange={f('bTage')} /></label>
    </fieldset>
  );
}

const de = (x, n = 1) => x.toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n });
const wpVon = (s) => s.a * 100 + s.b * 100 - s.bTage * 8;

function Quotenrechner() {
  const heute = new Date().toISOString().slice(0, 10);
  const [stichtag, setStichtag] = useState(heute);
  const [ich, setIch] = useState({ eintritt: '2026-04-01', a: 1, b: 0, bTage: 0 });
  const [kollege, setKollege] = useState({ eintritt: '2025-01-01', a: 2, b: 0, bTage: 0 });
  const q1 = quote({ wertpunkte: wpVon(ich), eintritt: ich.eintritt, stichtag });
  const q2 = quote({ wertpunkte: wpVon(kollege), eintritt: kollege.eintritt, stichtag });
  const fehlend = Math.max(0, q2.quote * q1.wochen - wpVon(ich));
  return (
    <section className="blatt">
      <h2>Quotenrechner <span className="ref">§ 11</span></h2>
      <p className="hinweis">Wer nicht das ganze Jahr im Unternehmen ist, wird anteilig gewertet: Wertpunkte je Beschäftigungswoche im Kalenderjahr.</p>
      <label className="stichtag">Stichtag<input type="date" value={stichtag} onChange={(e) => setStichtag(e.target.value)} /></label>
      <div className="duell">
        <Spieler titel="Ich" wert={ich} setWert={setIch} />
        <Spieler titel="Kollege" wert={kollege} setWert={setKollege} />
      </div>
      <div className="tafel-huelle"><table className="tafel">
        <thead><tr><th></th><th>Beschäftigungs&shy;wochen</th><th>Wertpunkte</th><th>Quote <span className="nowrap">(WP/<wbr />Woche)</span></th></tr></thead>
        <tbody>
          <tr><td>Ich</td><td>{de(q1.wochen)}</td><td>{wpVon(ich)}</td><td>{de(q1.quote, 2)}</td></tr>
          <tr><td>Kollege</td><td>{de(q2.wochen)}</td><td>{wpVon(kollege)}</td><td>{de(q2.quote, 2)}</td></tr>
        </tbody>
      </table></div>
      <p className="verdikt">
        {q1.quote >= q2.quote
          ? 'Gleichgezogen. Der Erfolg „Gleichzieher“ ist beim Ältestenrat zu beantragen.'
          : `Zum Gleichziehen fehlen ${Math.ceil(fehlend)} WP – das entspricht ${de(fehlend / 100)} Reinen Perfekten Wochen.`}
      </p>
    </section>
  );
}

function Medaille({ e, gross, spielt }) {
  return (
    <div className={`medaille anim-${e.anim} ${spielt ? 'spielt' : ''} ${gross ? 'gross' : ''}`}>
      <span className="icon"><Icon name={e.icon} /></span>
    </div>
  );
}

function ErfolgKarte({ e, frei, alleSpielen, onOpen, mini, anzahl = 0, fortschritt }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className={`erfolg ${frei ? 'frei' : 'gesperrt'} ${mini ? 'mini' : ''}`}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)} onBlur={() => setHover(false)}
      onClick={() => onOpen(e)}
    >
      <Medaille e={e} spielt={hover || alleSpielen} />
      <div className="erfolg-name">{e.name}</div>
      {mini && <div className={`zaehlmarke ${anzahl ? 'an' : ''}`}>×{anzahl}</div>}
      {!mini && <div className="erfolg-bed">{e.bedingung}</div>}
      {!frei && fortschritt && fortschritt[0] > 0 && (
        <div className="fortschritt" role="progressbar" aria-label={`Fortschritt ${e.name}`} aria-valuemin={0} aria-valuemax={fortschritt[1]} aria-valuenow={fortschritt[0]}>
          <div className="fortschritt-balken"><span style={{ width: `${(100 * fortschritt[0]) / fortschritt[1]}%` }} /></div>
          <span className="fortschritt-text">{fortschritt[0]} / {fortschritt[1]}</span>
        </div>
      )}
    </button>
  );
}

function SpielerWahl({ profile, person, setPerson }) {
  return (
    <select value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Mitglied">
      {profile.map((p) => <option key={p.id} value={p.id}>{p.name}{p.beispiel ? ' (Beispiel)' : ''}</option>)}
    </select>
  );
}

function KeineProfile({ titel, zuKonto }) {
  return (
    <section className="blatt">
      <h2>{titel}</h2>
      <p className="hinweis">Noch keine Mitglieder im Register. Sobald deine Stammdaten vollständig sind, erscheint hier dein Profil.</p>
      <button className="knopf" onClick={zuKonto}>Zum Konto</button>
    </section>
  );
}

function Erfolge({ profile, person, setPerson }) {
  const profil = profile.find((p) => p.id === person) ?? profile[0];
  const freigeschaltet = profil.erfolge.map((e) => e.id);
  const [alleSpielen, setAlleSpielen] = useState(false);
  const [offen, setOffen] = useState(null);
  const gruppen = useMemo(() => Object.entries(KATEGORIEN).map(([k, label]) => [label, erfolge.filter((e) => e.kategorie === k)]), []);
  return (
    <section className="blatt breit">
      <div className="zeile">
        <h2>Amtlicher Erfolgskatalog <span className="ref">§ 13</span></h2>
        <div className="steuerung">
          <SpielerWahl profile={profile} person={person} setPerson={setPerson} />
          <button className="knopf" onClick={() => setAlleSpielen(!alleSpielen)}>{alleSpielen ? 'Vitrine anhalten' : 'Vitrine abspielen'}</button>
        </div>
      </div>
      <p className="hinweis">{profil.name}: {freigeschaltet.length} von {erfolge.length} Erfolgen verliehen{profil.beispiel ? ' (Beispieldaten)' : ' (aus dem Logbuch)'}. Jeder Erfolg wird nur einmal verliehen, Mini-Erfolge mehrfach mit Zähler (§ 13c). Über einen Erfolg fahren oder ihn antippen, um seine Animation zu sehen.</p>

      <Errungenschaften ergebnis={profil.errungenschaften} key={profil.id} />

      <h3>Mini-Erfolge <span className="ref">außer Konkurrenz</span></h3>
      <p className="hinweis">Kleine Etappen innerhalb der Woche, um die Crew bei Laune zu halten. Sie zählen nicht zu den 50 großen Erfolgen und können beliebig oft errungen werden.</p>
      <div className="raster mini-raster">
        {miniErfolge.map((e) => <ErfolgKarte key={e.id} e={e} mini frei={(profil.minis[e.id] || 0) > 0} anzahl={profil.minis[e.id] || 0} alleSpielen={alleSpielen} onOpen={setOffen} />)}
      </div>

      {gruppen.map(([label, liste]) => (
        <div key={label}>
          <h3>{label} <span className="ref">{liste.length}</span></h3>
          <div className="raster">
            {liste.map((e) => <ErfolgKarte key={e.id} e={e} frei={freigeschaltet.includes(e.id)} fortschritt={erfolgFortschritt(e, profil.statistik)} alleSpielen={alleSpielen} onOpen={setOffen} />)}
          </div>
        </div>
      ))}

      {offen && (
        <div className="schleier" onClick={() => setOffen(null)}>
          <div className="urkunde" role="dialog" aria-label={offen.name} onClick={(ev) => ev.stopPropagation()}>
            <div className="urkunde-kopf">{offen.kategorie === 'mini' ? 'Mini-Erfolg' : 'Erfolg gemäß § 13'}</div>
            <Medaille e={offen} gross spielt />
            <h3>{offen.name}</h3>
            <p>{offen.bedingung}</p>
            {!freigeschaltet.includes(offen.id) && erfolgFortschritt(offen, profil.statistik) && <p className="klein">Fortschritt: {erfolgFortschritt(offen, profil.statistik).join(' von ')}</p>}
            <p className="klein">{offen.pruefe ? 'Wird automatisch aus dem Logbuch verliehen.' : 'Wird auf Antrag durch den Ältestenrat verliehen.'}</p>
            <button className="knopf" onClick={() => setOffen(null)}>Schließen</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Abzeichen({ profile, person, setPerson }) {
  const profil = profile.find((p) => p.id === person) ?? profile[0];
  const svg = useMemo(() => abzeichenSvg(profil), [profil]);
  const bild = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const basis = /^https?:/.test(location.origin) && !location.hostname.endsWith('claude.ai') && !location.hostname.endsWith('claudeusercontent.com') ? location.origin : 'https://dein-server';
  const kurz = `${basis}/b/${profil.id}`;
  const code = `<a href="${basis}/"><img src="${kurz}.svg" alt="${profil.name} – ${profil.titel} im Präsenzregister" width="520" height="200"></a>`;
  const [kopiert, setKopiert] = useState('');
  const kopiere = (text, was) => { try { navigator.clipboard.writeText(text).then(() => setKopiert(was)); } catch { setKopiert(''); } };
  const herunterladen = () => { const a = document.createElement('a'); a.href = bild; a.download = `praesenzregister-${profil.id}.svg`; a.click(); };
  return (
    <section className="blatt">
      <div className="zeile">
        <h2>Abzeichen <span className="ref">§ 13d</span></h2>
        <SpielerWahl profile={profile} person={person} setPerson={setPerson} />
      </div>
      <p className="hinweis">Name, aktueller Titel, Erfolge und Mini-Erfolge auf einen Blick – zum Einbetten auf jeder Webseite. Die Kurz-URL liefert immer den aktuellen Stand.</p>
      <div className="abzeichen-buehne"><img src={bild} alt={`Abzeichen von ${profil.name}`} /></div>
      <div className="code-feld" role="group" aria-label="Kurz-URL"><span>Kurz-URL</span>
        <div className="code-zeile"><code>{kurz}</code><button className="knopf" onClick={() => kopiere(kurz, 'url')}>{kopiert === 'url' ? 'Kopiert' : 'Kopieren'}</button></div>
      </div>
      <div className="code-feld" role="group" aria-label="Einbettcode (HTML)"><span>Einbettcode (HTML)</span>
        <div className="code-zeile"><code>{code}</code><button className="knopf" onClick={() => kopiere(code, 'code')}>{kopiert === 'code' ? 'Kopiert' : 'Kopieren'}</button></div>
      </div>
      {basis !== 'https://dein-server' && <button className="knopf zweit" onClick={herunterladen}>Abzeichen als SVG herunterladen</button>}
      {basis === 'https://dein-server' && <p className="hinweis">In der Vorschau gibt es noch keinen Server. Sobald das Präsenzregister auf eurem Server läuft, steht hier dessen Adresse.</p>}
    </section>
  );
}

function App() {
  // alte Lesezeichen (#spielordnung) landen bei der Satzung
  const ausHash = () => { const h = location.hash.slice(1) || 'uebersicht'; return h === 'spielordnung' ? 'satzung' : h; };
  const [reiter, setReiter] = useState(ausHash);
  useEffect(() => { history.replaceState(null, '', `#${reiter}`); window.scrollTo(0, 0); }, [reiter]);
  useEffect(() => { const h = () => setReiter(ausHash()); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  // Modus: 'echt' = nur echte Daten, Anmeldung nötig; 'demo' = Beispielmitglieder, nur für die Tests (BEISPIELDATEN=1)
  const [modus, setModus] = useState(null);
  const [konto, setKonto] = useState(undefined); // undefined = unbekannt, null = Gast
  useEffect(() => {
    fetch('/api/konfig').then((r) => (r.ok ? r.json() : Promise.reject())).then((k) => setModus(k.beispieldaten ? 'demo' : 'echt')).catch(() => setModus('echt'));
    api('/api/konto').then(setKonto).catch(() => setKonto(null));
  }, []);
  const demo = modus === 'demo';
  // Profile vom Server (echte Mitglieder, im Demo-Modus samt Beispielen); ohne Server die Beispiele aus dem Browser
  const [profile, setProfile] = useState([]);
  useEffect(() => { if (demo) setProfile((p) => (p.length ? p : alleProfile().map((x) => ({ ...x, beispiel: true })))); }, [demo]);
  const [person, setPerson] = useState('ich');
  const selbstGewaehlt = useRef(false);
  const waehle = (id) => { selbstGewaehlt.current = true; setPerson(id); };
  const brauchtProfile = ['erfolge', 'abzeichen'].includes(reiter) || (!demo && ['uebersicht', 'satzung'].includes(reiter));
  useEffect(() => {
    if (!modus || !brauchtProfile || (modus === 'echt' && !konto)) return;
    fetch('/api/profile').then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      setProfile(d.profile.map((p) => ({ ...p, erfolge: erfolge.filter((e) => p.erfolge.includes(e.id)) })));
      if (d.ich && !selbstGewaehlt.current) setPerson(d.ich);
      else if (!d.profile.some((p) => p.id === person) && d.profile[0]) setPerson(d.profile[0].id);
    }).catch(() => {});
  }, [reiter, modus, konto]);
  // Anmeldung, Abmeldung und GitHub-Rückkehr ohne Stammdaten
  const kontoRef = useRef(konto);
  kontoRef.current = konto;
  const kontoGeaendert = (k) => {
    const alt = kontoRef.current;
    if (!alt && k?.stammdatenFehlen) setReiter('konto');
    if (alt && !k && !demo) { setProfile([]); selbstGewaehlt.current = false; }
    setKonto(k);
  };

  if (!modus || konto === undefined) return <><Kopf /><main><div className="laden">Register wird aufgeschlagen …</div></main></>;
  if (modus === 'echt' && !konto) return (
    <>
      <Kopf />
      <main><Konto onKonto={kontoGeaendert} anmeldeseite /></main>
      <footer>Präsenzregister · Änderungen beschließt der Ältestenrat (§ 18)</footer>
    </>
  );
  const zuKonto = () => setReiter('konto');
  return (
    <>
      <Kopf reiter={reiter} setReiter={setReiter} admin={Boolean(konto?.admin)} />
      <main>
        {(reiter === 'uebersicht' || reiter === 'satzung') && <Ehrentafel demo={demo} profile={profile} />}
        {reiter === 'uebersicht' && <Jahresuebersicht demo={demo} />}
        {reiter === 'teilnehmer' && <Teilnehmer konto={konto} zuKonto={zuKonto} />}
        {reiter === 'satzung' && <Satzung />}
        {reiter === 'nachschlagewerk' && <><Wertigkeitstafel /><Quotenrechner /></>}
        {reiter === 'erfolge' && (profile.length ? <Erfolge profile={profile} person={person} setPerson={waehle} /> : <KeineProfile titel="Amtlicher Erfolgskatalog" zuKonto={zuKonto} />)}
        {reiter === 'abzeichen' && (profile.length ? <Abzeichen profile={profile} person={person} setPerson={waehle} /> : <KeineProfile titel="Abzeichen" zuKonto={zuKonto} />)}
        {reiter === 'logbuch' && <Logbuch zuKonto={zuKonto} />}
        {reiter === 'konto' && <Konto onKonto={kontoGeaendert} />}
        {reiter === 'verwaltung' && konto?.admin && <Verwaltung />}
      </main>
      {konto && <Einbuchen konto={konto} zuLogbuch={() => setReiter('logbuch')} />}
      <footer>Präsenzregister · Änderungen beschließt der Ältestenrat (§ 18)</footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
