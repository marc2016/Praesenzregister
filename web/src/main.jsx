import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { regelwerk, EHRENTAFEL, titel } from '../../shared/regelwerk.js';
import { erfolge, miniErfolge, KATEGORIEN, erfolgFortschritt } from '../../shared/erfolge.js';
import { Errungenschaften } from './Errungenschaften.jsx';
import Jahresuebersicht from './Jahresuebersicht.jsx';
import Konto from './Konto.jsx';
import Logbuch from './Logbuch.jsx';
import Verwaltung from './Verwaltung.jsx';
import Teilnehmer from './Teilnehmer.jsx';
import Ruhmeshalle from './Ruhmeshalle.jsx';
import { alleProfile } from '../../shared/profil.js';
import { abzeichenSvg } from '../../shared/abzeichen.js';
import './app.css';
import './mobil.css';
import './animationen.css';
import './icons.css';
import Icon from './Icon.jsx';
import { api } from './api.js';
import Einbuchen, { LOGBUCH_EREIGNIS, useLiveAktualisierung } from './Einbuchen.jsx';

const REITER = [
  ['uebersicht', 'Jahresübersicht'],
  ['teilnehmer', 'Teilnehmer'],
  ['ruhmeshalle', 'Ruhmeshalle'],
  ['satzung', 'Satzung'],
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
  const ausHash = () => { const h = location.hash.slice(1) || 'uebersicht'; if (h.startsWith('passwort=')) return 'konto'; return h === 'spielordnung' || h === 'nachschlagewerk' ? 'satzung' : h; };
  // Link aus der E-Mail „Passwort zurücksetzen“ (#passwort=<token>): führt zum Konto, das Token verschwindet aus der Adresse
  const tokenAusHash = () => location.hash.match(/^#passwort=([\w-]+)$/)?.[1] ?? null;
  const [passwortToken, setPasswortToken] = useState(tokenAusHash);
  const [reiter, setReiter] = useState(ausHash);
  useEffect(() => { history.replaceState(null, '', `#${reiter}`); window.scrollTo(0, 0); }, [reiter]);
  useEffect(() => { const h = () => { const t = tokenAusHash(); setReiter(ausHash()); if (t) { setPasswortToken(t); history.replaceState(null, '', '#konto'); } }; addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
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
  // Neuer Logbuch-Stand (eigenes Einbuchen oder live vom Server): Profile und Ehrentafel neu holen
  const [stand, setStand] = useState(0);
  useEffect(() => { const h = () => setStand((x) => x + 1); addEventListener(LOGBUCH_EREIGNIS, h); return () => removeEventListener(LOGBUCH_EREIGNIS, h); }, []);
  useLiveAktualisierung(modus !== null && Boolean(konto));
  const brauchtProfile = ['erfolge', 'abzeichen'].includes(reiter) || (!demo && ['uebersicht', 'satzung'].includes(reiter));
  useEffect(() => {
    if (!modus || !brauchtProfile || (modus === 'echt' && !konto)) return;
    fetch('/api/profile').then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      setProfile(d.profile.map((p) => ({ ...p, erfolge: erfolge.filter((e) => p.erfolge.includes(e.id)) })));
      if (d.ich && !selbstGewaehlt.current) setPerson(d.ich);
      else if (!d.profile.some((p) => p.id === person) && d.profile[0]) setPerson(d.profile[0].id);
    }).catch(() => {});
  }, [reiter, modus, konto, stand]);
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
      <main><Konto onKonto={kontoGeaendert} anmeldeseite passwortToken={passwortToken} onTokenErledigt={() => setPasswortToken(null)} /></main>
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
        {reiter === 'ruhmeshalle' && <Ruhmeshalle konto={konto} zuKonto={zuKonto} />}
        {reiter === 'satzung' && <Satzung />}
        {reiter === 'erfolge' && (profile.length ? <Erfolge profile={profile} person={person} setPerson={waehle} /> : <KeineProfile titel="Amtlicher Erfolgskatalog" zuKonto={zuKonto} />)}
        {reiter === 'abzeichen' && (profile.length ? <Abzeichen profile={profile} person={person} setPerson={waehle} /> : <KeineProfile titel="Abzeichen" zuKonto={zuKonto} />)}
        {reiter === 'logbuch' && <Logbuch zuKonto={zuKonto} />}
        {reiter === 'konto' && <Konto onKonto={kontoGeaendert} passwortToken={passwortToken} onTokenErledigt={() => setPasswortToken(null)} />}
        {reiter === 'verwaltung' && konto?.admin && <Verwaltung />}
      </main>
      {konto && <Einbuchen konto={konto} zuLogbuch={() => setReiter('logbuch')} />}
      <footer>Präsenzregister · Änderungen beschließt der Ältestenrat (§ 18)</footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
