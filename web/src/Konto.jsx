import React, { useEffect, useState } from 'react';
import { BUNDESLAENDER } from '../../shared/feiertage.js';
import { GESCHLECHTER } from '../../shared/regelwerk.js';
import { api } from './api.js';
import Icon from './Icon.jsx';

const b64 = {
  zuPuffer: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)),
  vonPuffer: (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
};

const passkeyMoeglich = () => typeof window !== 'undefined' && !!window.PublicKeyCredential;

function geraetename() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Passkey';
}

export function Stammdatenfelder({ werte, setze }) {
  const f = (k) => (e) => setze({ ...werte, [k]: e.target.value });
  return (
    <>
      <label>Name<input required value={werte.name} onChange={f('name')} autoComplete="name" /></label>
      <label>Geschlecht
        <select required value={werte.geschlecht} onChange={f('geschlecht')}>
          <option value="">Bitte wählen</option>
          {Object.entries(GESCHLECHTER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Bundesland
        <select required value={werte.bundesland} onChange={f('bundesland')}>
          <option value="">Bitte wählen</option>
          {Object.entries(BUNDESLAENDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Eintritt ins Unternehmen<input required type="date" value={werte.eintritt} onChange={f('eintritt')} /></label>
    </>
  );
}

// Eigenes Passwort ändern oder, bei Konten ohne Passwort, eines festlegen
function PasswortAendern({ konto, ausfuehren, beschaeftigt }) {
  const [offen, setOffen] = useState(false);
  const [werte, setWerte] = useState({ alt: '', neu: '' });
  const schliessen = () => { setOffen(false); setWerte({ alt: '', neu: '' }); };
  const titel = konto.hatPasswort ? 'Passwort ändern' : 'Passwort festlegen';
  const speichern = (e) => {
    e.preventDefault();
    ausfuehren(async () => { const k = await api('/api/konto/passwort', werte, 'PUT'); schliessen(); return k; }, 'Passwort gespeichert. Auf allen anderen Geräten bist du abgemeldet.');
  };
  if (!offen) return <button className="knopf zweit" onClick={() => setOffen(true)}>{titel}</button>;
  return (
    <form className="kontoform" onSubmit={speichern} aria-label={titel}>
      <input hidden type="text" autoComplete="username" value={konto.email} readOnly />
      {konto.hatPasswort && <label>Bisheriges Passwort<input required type="password" autoComplete="current-password" value={werte.alt} onChange={(e) => setWerte({ ...werte, alt: e.target.value })} /></label>}
      <label>Neues Passwort <span className="hinweis">(mindestens 10 Zeichen)</span><input required minLength={10} type="password" autoComplete="new-password" value={werte.neu} onChange={(e) => setWerte({ ...werte, neu: e.target.value })} /></label>
      <button className="knopf" disabled={beschaeftigt}>Passwort speichern</button>
      <button type="button" className="textknopf" onClick={schliessen}>Abbrechen</button>
    </form>
  );
}

// onKonto: meldet der App jede An- und Abmeldung (Konto oder null)
// passwortToken: aus dem Link „Passwort zurücksetzen“; onTokenErledigt, sobald er benutzt oder verworfen ist
export default function Konto({ onKonto, anmeldeseite = false, passwortToken = null, onTokenErledigt }) {
  const [zustand, setZustand] = useState('laden'); // laden | ohneServer | gast | angemeldet
  const [konto, setKonto] = useState(null);
  const [modus, setModus] = useState('anmelden'); // anmelden | registrieren | vergessen
  const [meldung, setMeldung] = useState(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [form, setForm] = useState({ email: '', passwort: '', name: '', geschlecht: '', bundesland: '', eintritt: '' });
  const [anbieter, setAnbieter] = useState({ github: false, passwortVergessen: false });
  const [neuesPasswort, setNeuesPasswort] = useState('');
  const [stamm, setStamm] = useState(null);

  useEffect(() => {
    // Rückkehr von der GitHub-Anmeldung: Meldung zeigen, Parameter aus der Adresse entfernen
    const p = new URLSearchParams(location.search);
    if (p.get('github') === 'fehler') setMeldung({ art: 'fehler', text: p.get('grund') || 'Anmeldung mit GitHub fehlgeschlagen.' });
    if (p.has('github')) history.replaceState(null, '', location.pathname + location.hash);
    api('/api/konto')
      .then((k) => { setKonto(k); setZustand('angemeldet'); })
      .catch((e) => setZustand(e.ohneServer ? 'ohneServer' : 'gast'));
    api('/api/konto/anbieter').then(setAnbieter).catch(() => {});
  }, []);

  useEffect(() => {
    if (zustand === 'angemeldet') onKonto?.(konto);
    else if (zustand === 'gast') onKonto?.(null);
  }, [zustand, konto]);

  useEffect(() => {
    if (konto?.stammdatenFehlen) setStamm({ name: konto.name || '', geschlecht: konto.geschlecht || '', bundesland: konto.bundesland || '', eintritt: konto.eintritt || '' });
    else setStamm(null);
  }, [konto]);

  const ausfuehren = async (fn, erfolg) => {
    setBeschaeftigt(true); setMeldung(null);
    try { const k = await fn(); if (k) { setKonto(k); setZustand('angemeldet'); } if (erfolg) setMeldung({ art: 'ok', text: erfolg }); }
    catch (e) {
      if (e.name === 'NotAllowedError') setMeldung({ art: 'fehler', text: 'Vorgang abgebrochen.' });
      else setMeldung({ art: 'fehler', text: e.ohneServer ? 'Konten brauchen den Server – in der Vorschau nicht verfügbar.' : e.message });
    } finally { setBeschaeftigt(false); }
  };

  const registrieren = (e) => { e.preventDefault(); ausfuehren(() => api('/api/konto/registrieren', form), 'Willkommen im Präsenzregister! Jetzt noch einen Passkey hinterlegen?'); };
  const anmelden = (e) => { e.preventDefault(); ausfuehren(() => api('/api/konto/anmelden', { email: form.email, passwort: form.passwort })); };
  const linkAnfordern = (e) => { e.preventDefault(); ausfuehren(async () => { await api('/api/konto/passwort-vergessen', { email: form.email }); }, 'Falls es ein Konto mit dieser Adresse gibt, ist ein Link unterwegs. Er gilt 60 Minuten. Schau auch im Spam-Ordner nach.'); };
  const passwortSetzen = (e) => {
    e.preventDefault();
    ausfuehren(async () => {
      const k = await api('/api/konto/passwort-neu', { token: passwortToken, passwort: neuesPasswort });
      setNeuesPasswort(''); onTokenErledigt?.();
      return k;
    }, 'Neues Passwort gespeichert. Du bist angemeldet.');
  };
  const neuerLink = () => { setMeldung(null); setNeuesPasswort(''); setModus('vergessen'); onTokenErledigt?.(); };
  const abmelden = () => ausfuehren(async () => { await api('/api/konto/abmelden', {}); setKonto(null); setZustand('gast'); setModus('anmelden'); setForm({ ...form, passwort: '' }); });

  const passkeyAnmelden = () => ausfuehren(async () => {
    const o = await api('/api/konto/passkey/optionen-anmelden', {});
    const cred = await navigator.credentials.get({ publicKey: { ...o, challenge: b64.zuPuffer(o.challenge) } });
    return api('/api/konto/passkey/anmelden', {
      id: cred.id,
      response: {
        clientDataJSON: b64.vonPuffer(cred.response.clientDataJSON),
        authenticatorData: b64.vonPuffer(cred.response.authenticatorData),
        signature: b64.vonPuffer(cred.response.signature),
        userHandle: cred.response.userHandle ? b64.vonPuffer(cred.response.userHandle) : null,
      },
    });
  });

  const passkeyHinzufuegen = () => ausfuehren(async () => {
    const o = await api('/api/konto/passkey/optionen-registrieren', {});
    const cred = await navigator.credentials.create({ publicKey: {
      ...o,
      challenge: b64.zuPuffer(o.challenge),
      user: { ...o.user, id: b64.zuPuffer(o.user.id) },
      excludeCredentials: o.excludeCredentials.map((c) => ({ ...c, id: b64.zuPuffer(c.id) })),
    } });
    return api('/api/konto/passkey/registrieren', {
      id: cred.id, name: geraetename(),
      response: { clientDataJSON: b64.vonPuffer(cred.response.clientDataJSON), attestationObject: b64.vonPuffer(cred.response.attestationObject) },
    });
  }, 'Passkey hinterlegt. Ab jetzt geht die Anmeldung ohne Passwort.');

  const stammdatenSpeichern = (e) => { e.preventDefault(); ausfuehren(() => api('/api/konto/stammdaten', stamm, 'PUT'), 'Stammdaten gespeichert. Willkommen im Präsenzregister!'); };

  const passkeyEntfernen = (id) => ausfuehren(() => api('/api/konto/passkey/entfernen', { id }), 'Passkey entfernt.');

  if (zustand === 'laden') return <section className="blatt"><div className="laden">Konto wird geladen …</div></section>;

  if (zustand === 'ohneServer') return (
    <section className="blatt">
      <h2>Konto <span className="ref">§ 2a</span></h2>
      <div className="stempel">Nur mit Server</div>
      <p>Registrierung und Anmeldung brauchen den Server des Präsenzregisters. In dieser Vorschau läuft keiner. Sobald ihr das Docker-Image startet, kann man sich hier mit E-Mail und Passwort registrieren und einen Passkey hinterlegen.</p>
    </section>
  );

  if (passwortToken) return (
    <section className="blatt schmal">
      <h2>Neues Passwort festlegen</h2>
      {meldung && <p className={`meldung ${meldung.art}`}>{meldung.text}</p>}
      <form className="kontoform" onSubmit={passwortSetzen}>
        <label>Neues Passwort <span className="hinweis">(mindestens 10 Zeichen)</span><input required minLength={10} type="password" autoComplete="new-password" value={neuesPasswort} onChange={(e) => setNeuesPasswort(e.target.value)} /></label>
        <button className="knopf" disabled={beschaeftigt}>Passwort speichern</button>
        <p className="hinweis">Danach bist du auf allen anderen Geräten abgemeldet.</p>
      </form>
      <button className="textknopf" onClick={zustand === 'angemeldet' ? () => { setMeldung(null); onTokenErledigt?.(); } : neuerLink}>{zustand === 'angemeldet' ? 'Abbrechen' : 'Neuen Link anfordern'}</button>
    </section>
  );

  if (zustand === 'angemeldet' && konto) return (
    <section className="blatt">
      <div className="zeile">
        <h2>Mein Konto</h2>
        <button className="knopf zweit" onClick={abmelden} disabled={beschaeftigt}>Abmelden</button>
      </div>
      {meldung && <p className={`meldung ${meldung.art}`}>{meldung.text}</p>}
      <div className="kontokarte">
        <div className="konto-avatar">{konto.name.slice(0, 1).toUpperCase()}</div>
        <div>
          <div className="titel-traeger dunkel">{konto.name}</div>
          <div className="hinweis">{konto.email}</div>
          {!konto.stammdatenFehlen && <div className="stammdaten">Stammdaten § 2a · {GESCHLECHTER[konto.geschlecht]} · {BUNDESLAENDER[konto.bundesland]} · Eintritt {konto.eintritt.split('-').reverse().join('.')}</div>}
        </div>
      </div>

      {stamm && (
        <form className="kontoform stammdaten-ergaenzen" onSubmit={stammdatenSpeichern} aria-label="Stammdaten ergänzen">
          <h3>Stammdaten ergänzen <span className="ref">§ 2a</span></h3>
          <p className="hinweis">Für Titel, Feiertage und Quote braucht das Register noch ein paar Angaben.</p>
          <Stammdatenfelder werte={stamm} setze={setStamm} />
          <button className="knopf" disabled={beschaeftigt}>Stammdaten speichern</button>
        </form>
      )}

      {(anbieter.github || konto.github) && (
        <>
          <h3>GitHub</h3>
          {konto.github
            ? <p className="hinweis github-verknuepft">Verknüpft mit GitHub-Konto <strong>@{konto.github.login}</strong>. Anmeldung mit GitHub ist möglich.</p>
            : <a className="knopf zweit github-knopf" href="/api/konto/github">Mit GitHub verknüpfen</a>}
        </>
      )}

      <h3>Passwort</h3>
      <PasswortAendern key={konto.id} konto={konto} ausfuehren={ausfuehren} beschaeftigt={beschaeftigt} />

      <h3>Passkeys</h3>
      <p className="hinweis">Mit einem Passkey meldest du dich per Face ID, Touch ID, Windows Hello oder Sicherheitsschlüssel an – ganz ohne Passwort.</p>
      {konto.passkeys.length === 0 && <p className="hinweis">Noch kein Passkey hinterlegt.</p>}
      <ul className="passkey-liste">
        {konto.passkeys.map((p) => (
          <li key={p.id}>
            <span className="passkey-icon"><Icon name="key-variant" /></span>
            <div><strong>{p.name}</strong><div className="hinweis">hinzugefügt am {new Date(p.erstellt).toLocaleDateString('de-DE')}</div></div>
            <button className="knopf zweit" onClick={() => passkeyEntfernen(p.id)} disabled={beschaeftigt}>Entfernen</button>
          </li>
        ))}
      </ul>
      {passkeyMoeglich()
        ? <button className="knopf" onClick={passkeyHinzufuegen} disabled={beschaeftigt}>Passkey hinzufügen</button>
        : <p className="hinweis">Dieser Browser unterstützt keine Passkeys.</p>}
    </section>
  );

  return (
    <section className="blatt schmal">
      {anmeldeseite && (
        <>
          <h2>Willkommen im Präsenzregister</h2>
          <p className="hinweis">Das Register führt nur angemeldete Mitglieder. Bitte melde dich an oder registriere dich.</p>
        </>
      )}
      <div className="umschalter">
        <button className={modus === 'anmelden' ? 'aktiv' : ''} onClick={() => { setModus('anmelden'); setMeldung(null); }}>Anmelden</button>
        <button className={modus === 'registrieren' ? 'aktiv' : ''} onClick={() => { setModus('registrieren'); setMeldung(null); }}>Registrieren</button>
      </div>
      {meldung && <p className={`meldung ${meldung.art}`}>{meldung.text}</p>}

      {anbieter.github && modus !== 'vergessen' && (
        <>
          <a className="knopf github-knopf" href="/api/konto/github">
            <Icon name="github" groesse="20px" />
            Mit GitHub {modus === 'anmelden' ? 'anmelden' : 'registrieren'}
          </a>
          <div className="trenner"><span>oder</span></div>
        </>
      )}

      {modus === 'vergessen' ? (
        <form className="kontoform" onSubmit={linkAnfordern}>
          <h3>Passwort vergessen</h3>
          <p className="hinweis">Wir schicken dir einen Link, über den du ein neues Passwort festlegst.</p>
          <label>E-Mail<input required type="email" autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <button className="knopf" disabled={beschaeftigt}>Link anfordern</button>
          <button type="button" className="textknopf" onClick={() => { setModus('anmelden'); setMeldung(null); }}>Zurück zur Anmeldung</button>
        </form>
      ) : modus === 'anmelden' ? (
        <>
          {passkeyMoeglich() && (
            <>
              <button className="knopf passkey-knopf" onClick={passkeyAnmelden} disabled={beschaeftigt}><Icon name="key-variant" /> Mit Passkey anmelden</button>
              <div className="trenner"><span>oder mit Passwort</span></div>
            </>
          )}
          <form className="kontoform" onSubmit={anmelden}>
            <label>E-Mail<input required type="email" autoComplete="username webauthn" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label>Passwort<input required type="password" autoComplete="current-password" value={form.passwort} onChange={(e) => setForm({ ...form, passwort: e.target.value })} /></label>
            <button className="knopf" disabled={beschaeftigt}>Anmelden</button>
          </form>
          {anbieter.passwortVergessen
            ? <button className="textknopf" onClick={() => { setModus('vergessen'); setMeldung(null); }}>Passwort vergessen?</button>
            : <p className="hinweis passwort-hilfe">Passwort vergessen? Die Verwaltung kann es zurücksetzen.</p>}
        </>
      ) : (
        <form className="kontoform" onSubmit={registrieren}>
          <label>E-Mail<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Passwort <span className="hinweis">(mindestens 10 Zeichen)</span><input required minLength={10} type="password" autoComplete="new-password" value={form.passwort} onChange={(e) => setForm({ ...form, passwort: e.target.value })} /></label>
          <Stammdatenfelder werte={form} setze={setForm} />
          <button className="knopf" disabled={beschaeftigt}>Registrieren</button>
          <p className="hinweis">Mit der Registrierung erkennst du die Satzung an. Danach kannst du einen Passkey hinterlegen.</p>
        </form>
      )}
    </section>
  );
}
