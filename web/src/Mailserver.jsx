// Verwaltung: Mailserver für „Passwort vergessen?“ eintragen, testen und wieder entfernen
import React, { useEffect, useState } from 'react';
import { api } from './api.js';

const formularAus = (s) => ({ host: s.host, port: String(s.port), benutzer: s.benutzer, passwort: '', absender: s.absender, unverschluesselt: s.unverschluesselt, adresse: s.adresse || location.origin });

export default function Mailserver() {
  const [stand, setStand] = useState(null); // gespeicherte Einstellungen, ohne Passwort
  const [form, setForm] = useState(null); // null = Formular zu
  const [meldung, setMeldung] = useState(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  useEffect(() => { api('/api/admin/mailserver').then(setStand).catch((e) => setMeldung({ art: 'fehler', text: e.message })); }, []);

  const ausfuehren = async (fn, erfolg) => {
    setBeschaeftigt(true); setMeldung(null);
    try { await fn(); setMeldung({ art: 'ok', text: erfolg }); } catch (e) { setMeldung({ art: 'fehler', text: e.message }); } finally { setBeschaeftigt(false); }
  };
  const speichern = (e) => { e.preventDefault(); ausfuehren(async () => { setStand(await api('/api/admin/mailserver', { ...form, port: Number(form.port) }, 'PUT')); setForm(null); }, 'Mailserver gespeichert. Schick dir am besten gleich eine Test-E-Mail.'); };
  const entfernen = () => ausfuehren(async () => setStand(await api('/api/admin/mailserver', {}, 'DELETE')), 'Eingetragener Mailserver entfernt.');
  const testen = () => ausfuehren(() => api('/api/admin/mailserver/test', {}), 'Test-E-Mail verschickt. Sie sollte gleich in deinem Postfach sein.');
  const feld = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <section className="verwaltung-mail" aria-label="E-Mail-Versand">
      <h3>E-Mail-Versand</h3>
      {meldung && <p className={`meldung ${meldung.art}`}>{meldung.text}</p>}
      {stand && !form && (
        <>
          <p className="hinweis">
            {stand.aktiv
              ? <>Aktiv über <strong>{stand.host}</strong>, Absender {stand.absender}. Mitglieder können ihr Passwort über „Passwort vergessen?“ selbst zurücksetzen.</>
              : 'Nicht eingerichtet. Mit einem Mailserver können Mitglieder ihr Passwort über „Passwort vergessen?“ selbst zurücksetzen.'}
            {stand.quelle === 'umgebung' && ' Die Angaben stammen aus der .env. Was du hier einträgst, hat Vorrang.'}
          </p>
          <div className="verwaltung-passwort-zeile">
            <button className="knopf zweit" onClick={() => { setMeldung(null); setForm(formularAus(stand)); }} disabled={beschaeftigt}>{stand.quelle ? 'Mailserver ändern' : 'Mailserver eintragen'}</button>
            {stand.aktiv && <button className="knopf zweit" onClick={testen} disabled={beschaeftigt}>Test-E-Mail an mich</button>}
            {stand.quelle === 'verwaltung' && <button className="knopf zweit" onClick={entfernen} disabled={beschaeftigt}>Entfernen</button>}
          </div>
        </>
      )}
      {form && (
        <form className="kontoform" onSubmit={speichern} aria-label="Mailserver" autoComplete="off">
          <label>Mailserver<input required placeholder="smtp.firma.de" {...feld('host')} /></label>
          <label>Port <span className="hinweis">(587 mit STARTTLS oder 465 mit TLS)</span><input required type="number" min="1" max="65535" {...feld('port')} /></label>
          <label>Benutzername <span className="hinweis">(leer, wenn keine Anmeldung nötig ist)</span><input autoComplete="off" {...feld('benutzer')} /></label>
          <label>Passwort {stand.passwortGesetzt && <span className="hinweis">(leer lassen, um das gespeicherte zu behalten)</span>}<input type="password" autoComplete="new-password" {...feld('passwort')} /></label>
          <label>Absender<input required placeholder="Präsenzregister <register@firma.de>" {...feld('absender')} /></label>
          <label>Adresse des Präsenzregisters <span className="hinweis">(für den Link in der E-Mail)</span><input required type="url" {...feld('adresse')} /></label>
          <label className="verwaltung-haken"><input type="checkbox" checked={form.unverschluesselt} onChange={(e) => setForm({ ...form, unverschluesselt: e.target.checked })} />Ohne Verschlüsselung senden (nur im eigenen Netz)</label>
          <button className="knopf" disabled={beschaeftigt}>Mailserver speichern</button>
          <button type="button" className="textknopf" onClick={() => { setForm(null); setMeldung(null); }}>Abbrechen</button>
        </form>
      )}
    </section>
  );
}
