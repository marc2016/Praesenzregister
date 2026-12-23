// Verwaltung (nur Admins aus ADMIN_EMAILS): Konten ansehen, fehlende Stammdaten ergänzen,
// Passwörter zurücksetzen, Tage für andere Mitglieder eintragen – ohne Nachtrag-Grenze, jeder Tag landet im Protokoll.
import React, { useEffect, useState } from 'react';
import { BUNDESLAENDER } from '../../shared/feiertage.js';
import { GESCHLECHTER } from '../../shared/regelwerk.js';
import { api } from './api.js';
import Icon from './Icon.jsx';
import Mailserver from './Mailserver.jsx';
import { Stammdatenfelder } from './Konto.jsx';
import { Urteil } from './Logbuch.jsx';
import './verwaltung.css';

const KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
const STATUS = { buero: 'Büro', entsendung: 'Entsendung', homeoffice: 'Homeoffice', feiertag: 'Feiertag', frei: 'offen' };
const ART = { buero: 'Büro', entsendung: 'Entsendung', null: 'Homeoffice' };
const dm = (iso) => `${iso.slice(8)}.${iso.slice(5, 7)}.`;
const dmy = (iso) => `${dm(iso)}${iso.slice(0, 4)}`;
const zeitpunkt = (iso) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
const leer = { name: '', geschlecht: '', bundesland: '', eintritt: '' };

function StammdatenFormular({ konto, onGespeichert, titel }) {
  // Startwerte gleich beim ersten Rendern; für ein anderes Konto wird das Formular neu aufgebaut (key)
  const [werte, setWerte] = useState(() => Object.fromEntries(Object.keys(leer).map((k) => [k, konto[k] || ''])));
  const [meldung, setMeldung] = useState(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const speichern = async (e) => {
    e.preventDefault();
    setBeschaeftigt(true); setMeldung(null);
    try {
      const k = await api('/api/admin/stammdaten', { benutzer: konto.id, ...werte }, 'PUT');
      setMeldung({ art: 'ok', text: 'Stammdaten gespeichert.' });
      onGespeichert(k);
    } catch (err) { setMeldung({ art: 'fehler', text: err.message }); } finally { setBeschaeftigt(false); }
  };
  return (
    <form className="kontoform verwaltung-stamm" onSubmit={speichern} aria-label={titel}>
      <h3>{titel} <span className="ref">§ 2a</span></h3>
      <Stammdatenfelder werte={werte} setze={setWerte} />
      {meldung && <p className={`meldung ${meldung.art}`}>{meldung.text}</p>}
      <button className="knopf" disabled={beschaeftigt}>Stammdaten speichern</button>
    </form>
  );
}

// Passwort zurücksetzen: erst bestätigen, dann das neue Passwort einmalig anzeigen
function PasswortZuruecksetzen({ konto }) {
  const [offen, setOffen] = useState(false);
  const [passwort, setPasswort] = useState(null);
  const [fehler, setFehler] = useState(null);
  const [kopiert, setKopiert] = useState(false);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const schliessen = () => { setOffen(false); setPasswort(null); setFehler(null); setKopiert(false); };
  const zuruecksetzen = async () => {
    setBeschaeftigt(true); setFehler(null);
    try { setPasswort((await api('/api/admin/passwort', { benutzer: konto.id })).passwort); } catch (e) { setFehler(e.message); } finally { setBeschaeftigt(false); }
  };
  const kopieren = () => navigator.clipboard.writeText(passwort).then(() => setKopiert(true)).catch(() => setFehler('Kopieren nicht möglich. Bitte das Passwort von Hand übernehmen.'));

  if (!offen) return <button className="knopf zweit verwaltung-passwort-knopf" onClick={() => setOffen(true)}><Icon name="key-variant" /> Passwort zurücksetzen</button>;
  return (
    <section className="verwaltung-passwort" aria-label="Passwort zurücksetzen">
      <h3>Passwort zurücksetzen</h3>
      {fehler && <p className="meldung fehler">{fehler}</p>}
      {passwort ? (
        <>
          <p className="hinweis">Neues Passwort für {konto.name}. Es wird nur jetzt angezeigt, bitte gib es selbst weiter. Unter „Konto“ kann {konto.name} es danach ändern.</p>
          <div className="verwaltung-passwort-zeile">
            <code>{passwort}</code>
            {navigator.clipboard && <button className="knopf zweit" onClick={kopieren}>{kopiert ? 'Kopiert' : 'Kopieren'}</button>}
          </div>
          <button className="knopf" onClick={schliessen}>Fertig</button>
        </>
      ) : (
        <>
          <p className="hinweis">{konto.name} bekommt ein zufälliges Passwort. Das bisherige gilt dann nicht mehr, und das Konto wird auf allen Geräten abgemeldet. Passkeys und GitHub bleiben.</p>
          <div className="verwaltung-passwort-zeile">
            <button className="knopf" onClick={zuruecksetzen} disabled={beschaeftigt}>Neues Passwort erzeugen</button>
            <button className="knopf zweit" onClick={schliessen} disabled={beschaeftigt}>Abbrechen</button>
          </div>
        </>
      )}
    </section>
  );
}

function Protokoll({ eintraege }) {
  if (!eintraege.length) return <p className="hinweis">Noch keine Einträge durch die Verwaltung.</p>;
  return (
    <ul className="verwaltung-protokoll" aria-label="Protokoll">
      {eintraege.slice(0, 10).map((p) => (
        <li key={`${p.zeit}-${p.datum}`}>
          <Icon name="history" className="verwaltung-protokoll-icon" />
          <div>
            <strong>{dmy(p.datum)}: {ART[p.vorher]} → {ART[p.art]}</strong>
            <div className="hinweis">{p.adminName} · {zeitpunkt(p.zeit)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function Verwaltung() {
  const [konten, setKonten] = useState(null);
  const [gewaehlt, setGewaehlt] = useState('');
  const [z, setZ] = useState(null); // Wochen des gewählten Kontos
  const [montag, setMontag] = useState(null); // null = aktuelle Woche
  const [fehler, setFehler] = useState(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [bearbeiten, setBearbeiten] = useState(false);

  const ladeKonten = () => api('/api/admin/konten').then((d) => setKonten(d.konten)).catch((e) => setFehler(e.message));
  useEffect(() => { ladeKonten(); }, []);

  const konto = konten?.find((k) => k.id === gewaehlt) || null;
  const vollstaendig = konto?.stammdatenVollstaendig;

  useEffect(() => {
    setZ(null); setFehler(null);
    if (!konto || !vollstaendig) return;
    const q = new URLSearchParams({ benutzer: konto.id, ...(montag ? { montag } : {}) });
    api(`/api/admin/wochen?${q}`).then(setZ).catch((e) => setFehler(e.message));
  }, [gewaehlt, vollstaendig, montag, konto?.eintritt, konto?.bundesland]);

  const waehle = (id) => { setGewaehlt(id); setMontag(null); setBearbeiten(false); };
  const trageEin = async (datum, art) => {
    setBeschaeftigt(true); setFehler(null);
    try { setZ(await api('/api/admin/tag', { benutzer: konto.id, datum, art })); } catch (e) { setFehler(e.message); } finally { setBeschaeftigt(false); }
  };
  const gespeichert = (k) => { setKonten((liste) => liste.map((x) => (x.id === k.id ? k : x))); setBearbeiten(false); };

  const kopf = <h2>Verwaltung <span className="ref">Admin</span></h2>;
  if (!konten) return <section className="blatt">{kopf}{fehler ? <p className="meldung fehler">{fehler}</p> : <div className="laden">Konten werden geladen …</div>}</section>;

  const ohneStamm = konten.filter((k) => !k.stammdatenVollstaendig).length;
  const w = z?.wochen.at(-1);
  const s = z?.statistik;

  return (
    <section className="blatt verwaltung">
      {kopf}
      <p className="hinweis">Tage für andere eintragen, auch weiter zurück als die Nachtrag-Frist. Jeder geänderte Tag wird mit deinem Namen protokolliert.</p>

      <label className="verwaltung-auswahl">Benutzer
        <select value={gewaehlt} onChange={(e) => waehle(e.target.value)}>
          <option value="">Bitte wählen ({konten.length} Konten)</option>
          {konten.map((k) => (
            <option key={k.id} value={k.id}>{k.stammdatenVollstaendig ? '' : '[Stammdaten fehlen] '}{k.name} · {k.email}</option>
          ))}
        </select>
      </label>
      {ohneStamm > 0 && <p className="hinweis verwaltung-warnung"><Icon name="account-alert" /> {ohneStamm} {ohneStamm === 1 ? 'Konto ohne' : 'Konten ohne'} Stammdaten – sie fehlen im Register, bis die Stammdaten ergänzt sind.</p>}
      {fehler && <p className="meldung fehler">{fehler}</p>}

      {konto && (
        <div className="verwaltung-konto">
          <div className="verwaltung-karte">
            <Icon name={konto.admin ? 'shield-crown' : 'account'} className="verwaltung-karte-icon" />
            <div className="verwaltung-karte-text">
              <strong>{konto.name}</strong>
              <div className="hinweis">{konto.email}{konto.github ? ` · GitHub @${konto.github}` : ''} · ID {konto.kurzId}</div>
              {vollstaendig
                ? <div className="hinweis verwaltung-stammzeile">{GESCHLECHTER[konto.geschlecht]} · {BUNDESLAENDER[konto.bundesland]} · Eintritt {dmy(konto.eintritt)}</div>
                : <div className="verwaltung-fehlt">Stammdaten fehlen</div>}
            </div>
            {vollstaendig && !bearbeiten && <button className="knopf zweit" onClick={() => setBearbeiten(true)}>Bearbeiten</button>}
          </div>

          <PasswortZuruecksetzen key={konto.id} konto={konto} />

          {(!vollstaendig || bearbeiten) && (
            <StammdatenFormular key={`${konto.id}-${vollstaendig}`} konto={konto} onGespeichert={gespeichert} titel={vollstaendig ? 'Stammdaten ändern' : 'Stammdaten ergänzen'} />
          )}

          {vollstaendig && !z && !fehler && <div className="laden">Wochen werden geladen …</div>}
          {vollstaendig && z && w && (
            <>
              <div className="kennzahlen">
                <div><span>{s.gesamt}</span>Perfekte Wochen</div>
                <div><span>{s.aktuelleSerie}</span>Aktuelle Serie</div>
                <div><span>{s.besteSerie}</span>Bestmarke</div>
                <div><span>{s.wpGesamt}</span>Wertpunkte</div>
              </div>

              <div className="wochen-kopf">
                <button className="knopf zweit" aria-label="Vorige Woche" onClick={() => setMontag(z.vorige)} disabled={!z.vorige || beschaeftigt}><Icon name="chevron-left" /></button>
                <h3>KW {w.kw} · {dm(w.tage[0].datum)} – {dmy(w.tage[4].datum)}</h3>
                <button className="knopf zweit" aria-label="Nächste Woche" onClick={() => setMontag(z.naechste)} disabled={!z.naechste || beschaeftigt}><Icon name="chevron-right" /></button>
              </div>
              <div className="verwaltung-springen">
                <label>Woche mit Datum
                  <input type="date" min={z.benutzer.eintritt} max={z.heute} value={w.montag}
                    onChange={(e) => e.target.value && setMontag(e.target.value)} />
                </label>
                <button className="knopf zweit" onClick={() => setMontag(null)} disabled={!z.naechste}>Diese Woche</button>
              </div>
              <div className="woche-tage">
                {w.tage.map((t, i) => (
                  <div key={t.datum} className={`akte-tag tag-${t.status}${t.bestaetigtVon ? ' bestaetigt' : ''}`}>
                    {t.bestaetigtVon && <span className="siegel klein tag-ecke" aria-hidden="true"><Icon name="check" /></span>}
                    <b>{KURZ[i]} {dm(t.datum)}</b>
                    {t.aenderbar ? (
                      <select aria-label={`${KURZ[i]} ${dm(t.datum)}`} value={t.status === 'buero' || t.status === 'entsendung' ? t.status : ''}
                        onChange={(e) => trageEin(t.datum, e.target.value || null)} disabled={beschaeftigt}>
                        <option value="">{t.datum === z.heute ? 'offen' : 'Homeoffice'}</option>
                        <option value="buero">Büro</option>
                        <option value="entsendung">Entsendung</option>
                      </select>
                    ) : <span>{t.feiertag || STATUS[t.status]}</span>}
                    {t.bestaetigtVon && <span className="tag-bestaetigt" title={`Bestätigt von ${t.bestaetigtVon} (§ 14b)`}><Icon name="check" /> {t.bestaetigtVon}</span>}
                  </div>
                ))}
              </div>
              <Urteil w={w} />
              {w.bestaetigtVon && <p className="wochen-marken"><span className="wochen-marke beglaubigt-marke"><Icon name="check-decagram" /> Beglaubigt von {w.bestaetigtVon}</span></p>}
              <p className="hinweis">Eintragbar ab Eintritt ({dmy(z.benutzer.eintritt)}) bis heute, ohne Wochenenden und Feiertage. Ändert sich eine beglaubigte Woche, verfällt das Siegel.</p>

              <h3>Protokoll</h3>
              <Protokoll eintraege={z.protokoll} />
            </>
          )}
        </div>
      )}

      <Mailserver />
    </section>
  );
}
