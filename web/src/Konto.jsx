import React, { useEffect, useState } from 'react';
import { BUNDESLAENDER } from '../../shared/feiertage.js';
import { GESCHLECHTER } from '../../shared/regelwerk.js';

const b64 = {
  zuPuffer: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)),
  vonPuffer: (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
};

async function api(pfad, daten, methode = daten === undefined ? 'GET' : 'POST') {
  const r = await fetch(pfad, {
    method: methode, credentials: 'same-origin',
    headers: daten === undefined ? {} : { 'Content-Type': 'application/json' },
    body: daten === undefined ? undefined : JSON.stringify(daten),
  });
  const typ = r.headers.get('content-type') || '';
  if (!typ.includes('json')) throw Object.assign(new Error('Kein Server erreichbar.'), { ohneServer: true });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.fehler || 'Unbekannter Fehler'), { status: r.status });
  return j;
}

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

function Stammdatenfelder({ werte, setze }) {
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

export default function Konto() {
  const [zustand, setZustand] = useState('laden'); // laden | ohneServer | gast | angemeldet
  const [konto, setKonto] = useState(null);
  const [modus, setModus] = useState('anmelden');
  const [meldung, setMeldung] = useState(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [form, setForm] = useState({ email: '', passwort: '', name: '', geschlecht: '', bundesland: '', eintritt: '' });

  useEffect(() => {
    api('/api/konto')
      .then((k) => { setKonto(k); setZustand('angemeldet'); })
      .catch((e) => setZustand(e.ohneServer ? 'ohneServer' : 'gast'));
  }, []);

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

  const passkeyEntfernen = (id) => ausfuehren(() => api('/api/konto/passkey/entfernen', { id }), 'Passkey entfernt.');

  if (zustand === 'laden') return <section className="blatt"><div className="laden">Konto wird geladen …</div></section>;

  if (zustand === 'ohneServer') return (
    <section className="blatt">
      <h2>Konto <span className="ref">§ 2a</span></h2>
      <div className="stempel">Nur mit Server</div>
      <p>Registrierung und Anmeldung brauchen den Server des Präsenzregisters. In dieser Vorschau läuft keiner. Sobald ihr das Docker-Image startet, kann man sich hier mit E-Mail und Passwort registrieren und einen Passkey hinterlegen.</p>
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
          <div className="stammdaten">Stammdaten § 2a · {GESCHLECHTER[konto.geschlecht]} · {BUNDESLAENDER[konto.bundesland]} · Eintritt {konto.eintritt.split('-').reverse().join('.')}</div>
        </div>
      </div>

      <h3>Passkeys</h3>
      <p className="hinweis">Mit einem Passkey meldest du dich per Face ID, Touch ID, Windows Hello oder Sicherheitsschlüssel an – ganz ohne Passwort.</p>
      {konto.passkeys.length === 0 && <p className="hinweis">Noch kein Passkey hinterlegt.</p>}
      <ul className="passkey-liste">
        {konto.passkeys.map((p) => (
          <li key={p.id}>
            <span className="passkey-icon">🔑</span>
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
      <div className="umschalter">
        <button className={modus === 'anmelden' ? 'aktiv' : ''} onClick={() => { setModus('anmelden'); setMeldung(null); }}>Anmelden</button>
        <button className={modus === 'registrieren' ? 'aktiv' : ''} onClick={() => { setModus('registrieren'); setMeldung(null); }}>Registrieren</button>
      </div>
      {meldung && <p className={`meldung ${meldung.art}`}>{meldung.text}</p>}

      {modus === 'anmelden' ? (
        <>
          {passkeyMoeglich() && (
            <>
              <button className="knopf passkey-knopf" onClick={passkeyAnmelden} disabled={beschaeftigt}>🔑 Mit Passkey anmelden</button>
              <div className="trenner"><span>oder mit Passwort</span></div>
            </>
          )}
          <form className="kontoform" onSubmit={anmelden}>
            <label>E-Mail<input required type="email" autoComplete="username webauthn" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label>Passwort<input required type="password" autoComplete="current-password" value={form.passwort} onChange={(e) => setForm({ ...form, passwort: e.target.value })} /></label>
            <button className="knopf" disabled={beschaeftigt}>Anmelden</button>
          </form>
        </>
      ) : (
        <form className="kontoform" onSubmit={registrieren}>
          <label>E-Mail<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Passwort <span className="hinweis">(mindestens 10 Zeichen)</span><input required minLength={10} type="password" autoComplete="new-password" value={form.passwort} onChange={(e) => setForm({ ...form, passwort: e.target.value })} /></label>
          <Stammdatenfelder werte={form} setze={setForm} />
          <button className="knopf" disabled={beschaeftigt}>Registrieren</button>
          <p className="hinweis">Mit der Registrierung erkennst du die Spielordnung an. Danach kannst du einen Passkey hinterlegen.</p>
        </form>
      )}
    </section>
  );
}
