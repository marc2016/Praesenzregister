import React, { useEffect, useMemo, useRef, useState } from 'react';
import { demoKalender, DEMO_PERSONEN } from '../../shared/kalender.js';
import { feiertage, BUNDESLAENDER } from '../../shared/feiertage.js';
import { GESCHLECHTER } from '../../shared/regelwerk.js';
import Icon from './Icon.jsx';
import { LOGBUCH_EREIGNIS } from './Einbuchen.jsx';
import { neuesteGewinnt } from './api.js';

// Holt Daten vom Server; ohne Server (statische Vorschau) greifen die Beispieldaten.
const holeJson = (url, ersatz) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject())).catch(ersatz);

const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr'];
const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const LEGENDE = [
  ['buero', 'Büro'], ['entsendung', 'Entsendung'], ['homeoffice', 'Homeoffice'],
  ['feiertag', 'Feiertag'], ['frei', 'Nicht beschäftigt / Zukunft'],
];
const STATUS_TEXT = Object.fromEntries(LEGENDE);

function zaehle(wochen) {
  let buero = 0, entsendung = 0, perfekt = 0, a = 0, wp = 0, serie = 0, beste = 0;
  for (const w of wochen) {
    buero += w.status_tage.filter((s) => s === 'buero').length;
    entsendung += w.status_tage.filter((s) => s === 'entsendung').length;
    if (w.status === 'perfekt') { perfekt++; wp += w.wp; if (w.klasse === 'A') a++; serie++; beste = Math.max(beste, serie); }
    else if (w.status === 'verfehlt') serie = 0;
  }
  return { buero, entsendung, perfekt, a, wp, serie, beste };
}

function Zaehler({ wert, label }) {
  const [anzeige, setAnzeige] = useState(wert);
  const vorher = useRef(wert);
  useEffect(() => {
    const start = vorher.current, ziel = wert, t0 = performance.now();
    let id;
    const schritt = (t) => {
      const p = Math.min(1, (t - t0) / 400);
      setAnzeige(Math.round(start + (ziel - start) * p));
      if (p < 1) id = requestAnimationFrame(schritt); else vorher.current = ziel;
    };
    id = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(id);
  }, [wert]);
  return <div className="zaehler"><span>{anzeige}</span>{label}</div>;
}

// demo: Beispielmitglieder zeigen (statische Vorschau oder BEISPIELDATEN=1).
// Angemeldet: das eigene Jahr zuerst, dahinter alle anderen echten Mitglieder.
export default function Jahresuebersicht({ demo = true }) {
  const [personen, setPersonen] = useState([]);
  const [person, setPerson] = useState(demo ? 'ich' : null);
  const [ohneStammdaten, setOhneStammdaten] = useState(false);
  const [jahr, setJahr] = useState(null); // null = Standard des Servers (laufendes Jahr)
  const [jahre, setJahre] = useState([]); // wählbare Jahre der gewählten Person
  const [daten, setDaten] = useState(null);
  const [filter, setFilter] = useState(null);
  const [auswahl, setAuswahl] = useState(null);
  const [kopf, setKopf] = useState(null); // Abspielposition; null = alles sichtbar
  const [lauf, setLauf] = useState(0); // erzwingt neue Einblend-Animation

  useEffect(() => {
    // Angemeldet mit Stammdaten: das eigene Jahr aus dem Logbuch steht vorne und ist vorausgewählt
    Promise.all([
      holeJson('/api/personen', () => ({ personen: demo ? DEMO_PERSONEN : [] })),
      holeJson('/api/konto', () => null),
    ]).then(([d, konto]) => {
      const selbst = konto && !konto.stammdatenFehlen
        ? [{ id: 'selbst', name: `${konto.name} (Logbuch)`, geschlecht: konto.geschlecht, bundesland: konto.bundesland, eintritt: konto.eintritt }] : [];
      // Der eigene Eintrag steht schon als „selbst“ vorne
      const andere = d.personen.filter((p) => p.id !== konto?.id?.slice(0, 8));
      setPersonen([...selbst, ...andere]);
      setOhneStammdaten(Boolean(konto?.stammdatenFehlen));
      if (selbst.length) setPerson('selbst');
      else if (!demo && andere[0]) setPerson(andere[0].id);
    });
  }, []);
  useEffect(() => {
    setDaten(null); setAuswahl(null); setKopf(null);
    if (!person) return;
    let aktuell = true; // verspätete Antworten einer vorher gewählten Person verwerfen
    const hole = neuesteGewinnt(); // erstes Laden und Nachladen: die neueste Antwort zählt
    hole(holeJson(`/api/kalender?person=${person}${jahr ? `&jahr=${jahr}` : ''}`, () => (!demo ? null : { beispieldaten: true, jahr: 2026, jahre: [2026], feiertage: feiertage(2026, (DEMO_PERSONEN.find((p) => p.id === person) || DEMO_PERSONEN[0]).bundesland), wochen: demoKalender(person, 2026) })), (d) => {
      if (!aktuell || !d) return;
      setDaten({ ...d, wochen: d.wochen.map((w) => ({ ...w, status_tage: w.tagesstatus })) });
      setJahre(d.jahre ?? []);
      setLauf((x) => x + 1);
    });
    // Neuer Logbuch-Stand (eigenes Einbuchen oder live vom Server): Kalender still nachladen,
    // ohne Auswahl und Abspielen zurückzusetzen
    const nachziehen = () => {
      if (demo && !/^(selbst|[0-9a-f]{8})$/.test(person)) return; // Beispielmitglieder ändern sich nicht
      hole(holeJson(`/api/kalender?person=${person}${jahr ? `&jahr=${jahr}` : ''}`, () => null), (d) => {
        if (!aktuell || !d?.wochen) return;
        const wochen = d.wochen.map((w) => ({ ...w, status_tage: w.tagesstatus }));
        setDaten({ ...d, wochen });
        setAuswahl((a) => (a ? wochen.find((w) => w.kw === a.kw) ?? null : a));
        setJahre(d.jahre ?? []);
      });
    };
    addEventListener(LOGBUCH_EREIGNIS, nachziehen);
    return () => { aktuell = false; removeEventListener(LOGBUCH_EREIGNIS, nachziehen); };
  }, [person, jahr]);
  const personWaehlen = (id) => { setJahr(null); setPerson(id); };

  useEffect(() => {
    if (kopf === null || !daten) return;
    if (kopf >= daten.wochen.length) { const t = setTimeout(() => setKopf(null), 900); return () => clearTimeout(t); }
    const t = setTimeout(() => setKopf(kopf + 1), 140);
    return () => clearTimeout(t);
  }, [kopf, daten]);

  const sichtbar = useMemo(() => (daten ? daten.wochen.slice(0, kopf ?? daten.wochen.length) : []), [daten, kopf]);
  const z = useMemo(() => zaehle(sichtbar), [sichtbar]);
  const spieler = personen.find((p) => p.id === person);
  const name = spieler?.name ?? '';
  // Handy: zweiter Halbjahresblock beginnt mit der ersten Woche ab Juli
  const haelfte = useMemo(() => {
    if (!daten) return 0;
    const k = daten.wochen.findIndex((w, i) => i > 0 && w.monat === 7);
    return k > 0 ? k : Math.ceil(daten.wochen.length / 2);
  }, [daten]);
  // Die Wochenakte steht unter dem Kalender – auf dem Handy liegt sie oft außerhalb des Bildes
  const akte = useRef(null);
  useEffect(() => {
    if (auswahl) akte.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [auswahl]);
  const lage = (i) => ({ '--w': i, '--h': i < haelfte ? 0 : 1, '--z': i < haelfte ? i : i - haelfte });

  return (
    <section className="blatt breit">
      <div className="zeile">
        <h2>Jahresübersicht {daten?.jahr ?? jahr ?? ''}</h2>
        <div className="steuerung">
          <select value={person ?? ''} onChange={(e) => personWaehlen(e.target.value)} aria-label="Person">
            {personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {jahre.length > 1 && (
            <select value={jahr ?? daten?.jahr ?? jahre.at(-1)} onChange={(e) => setJahr(Number(e.target.value))} aria-label="Jahr">
              {[...jahre].reverse().map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
          )}
          <button className="knopf" onClick={() => { setAuswahl(null); setKopf(0); }} disabled={!daten}><Icon name="play" /> Jahr abspielen</button>
        </div>
      </div>
      {spieler && (
        <p className="stammdaten">Stammdaten § 2a · Eintritt {spieler.eintritt.split('-').reverse().join('.')} · {GESCHLECHTER[spieler.geschlecht] ?? 'nicht angegeben'} · {BUNDESLAENDER[spieler.bundesland] ?? '–'}</p>
      )}
      {!demo && ohneStammdaten && <p className="hinweis">Dein Jahr erscheint hier, sobald im Konto Geschlecht, Bundesland und Eintritt ergänzt sind.</p>}
      {daten?.beispieldaten && <p className="hinweis">Beispieldaten – sobald das Logbuch freigeschaltet ist, erscheinen hier die echten Einträge.</p>}

      <div className="zaehlerleiste">
        <Zaehler wert={z.perfekt} label="Perfekte Wochen" />
        <Zaehler wert={z.a} label="davon Klasse A" />
        <Zaehler wert={z.buero} label="Bürotage" />
        <Zaehler wert={z.entsendung} label="Entsendungstage" />
        <Zaehler wert={z.wp} label="Wertpunkte" />
        <Zaehler wert={kopf === null ? z.beste : z.serie} label={kopf === null ? 'Beste Serie' : 'Laufende Serie'} />
      </div>

      <div className="legende">
        {LEGENDE.map(([k, l]) => (
          <button key={k} className={`leg ${filter === k ? 'an' : ''}`} onClick={() => setFilter(filter === k ? null : k)}>
            <i className={`tag-${k}`} />{l}
          </button>
        ))}
        <span className="leg-info"><i className="rahmen-A" />Klasse A <i className="rahmen-B" />Klasse B <span className="siegel klein" style={{ marginLeft: 6 }}><Icon name="check" /></span> Beglaubigt</span>
      </div>

      <div className="kalender-huelle">
        {daten ? (
          <div className={`kalender ${filter ? 'gefiltert' : ''}`} key={lauf} style={{ '--wochen': daten.wochen.length }}>
            {/* Lage jeder Woche als CSS-Variablen: --w = Spalte auf breiten Bildschirmen; auf dem Handy
                stehen die Wochen als Zeilen in zwei Halbjahresblöcken (--h = Block, --z = Zeile im Block), siehe mobil.css */}
            <div className="k-ecke k-ecke-oben" />
            {daten.wochen.map((w, i) => (
              <div key={w.kw} className="k-monat" style={lage(i)}>{i === 0 || daten.wochen[i - 1].monat !== w.monat ? MONATE[w.monat - 1] : ''}</div>
            ))}
            {TAGE.map((t, d) => (
              <React.Fragment key={t}>
                <div className="k-tag" style={{ '--d': d }}>{t}</div>
                <div className="k-tag-2" style={{ '--d': d }} aria-hidden="true">{t}</div>
                {daten.wochen.map((w, i) => {
                  const s = w.status_tage[d];
                  const verborgen = kopf !== null && i >= kopf;
                  return (
                    <div
                      key={w.kw}
                      className={`zelle tag-${s} ${filter && filter !== s ? 'gedimmt' : ''} ${verborgen ? 'verborgen' : ''} ${auswahl?.kw === w.kw ? 'gewaehlt' : ''}`}
                      style={{ ...lage(i), '--d': d, '--verz': `${i * 18 + d * 40}ms` }}
                      title={`KW ${w.kw} · ${TAGE[d]} ${w.tage[d].slice(8)}.${w.tage[d].slice(5, 7)}. · ${STATUS_TEXT[s]}${daten.feiertage[w.tage[d]] ? ` (${daten.feiertage[w.tage[d]]})` : ''}`}
                      onClick={() => setAuswahl(w)}
                    />
                  );
                })}
              </React.Fragment>
            ))}
            {daten.wochen.map((w, i) => w.status === 'perfekt' && (
              <div
                key={`r${w.kw}`}
                className={`wochen-rahmen klasse-${w.klasse} ${kopf !== null && i >= kopf ? 'verborgen' : ''} ${filter ? 'gedimmt' : ''}`}
                style={{ ...lage(i), '--verz': `${i * 18 + 300}ms` }}
                aria-hidden="true"
              />
            ))}
            <div className="k-ecke k-ecke-unten" />
            {daten.wochen.map((w, i) => (
              <div key={w.kw} style={lage(i)} className={`k-kw ${kopf === i + 1 ? 'kopf' : ''}`}>{w.bestaetigtVon && (kopf === null || i < kopf) ? <span className="siegel klein" title={`KW ${w.kw} beglaubigt (§ 14a)`}><Icon name="check" /></span> : (w.kw % 4 === 1 ? w.kw : '')}</div>
            ))}
          </div>
        ) : <div className="laden">Register wird aufgeschlagen …</div>}
      </div>

      {auswahl && (
        <div className={`wochenakte ${auswahl.status}`} ref={akte}>
          <div className="akte-kopf">
            <strong>{name} · KW {auswahl.kw}</strong>
            <span>{auswahl.tage[0].slice(8)}.{auswahl.tage[0].slice(5, 7)}. – {auswahl.tage[4].slice(8)}.{auswahl.tage[4].slice(5, 7)}.</span>
            <button className="schliessen" onClick={() => setAuswahl(null)} aria-label="Schließen"><Icon name="close" /></button>
          </div>
          <div className="akte-tage">
            {auswahl.status_tage.map((s, d) => (
              <div key={d} className={`akte-tag tag-${s}`} style={{ '--verz': `${d * 70}ms` }}>
                <b>{TAGE[d]}</b>{STATUS_TEXT[s]}
              </div>
            ))}
          </div>
          <div className="akte-urteil">
            {auswahl.status === 'perfekt' && <>Perfekte Woche · Klasse {auswahl.klasse} · {auswahl.wp} WP</>}
            {auswahl.status === 'perfekt' && (auswahl.bestaetigtVon
              ? <div className="beglaubigt"><span className="siegel"><Icon name="check" /></span>Beglaubigt durch {personen.find((p) => p.id === auswahl.bestaetigtVon)?.name ?? auswahl.bestaetigtVon} · § 14a</div>
              : <div className="unbeglaubigt">Noch nicht beglaubigt – zählt trotzdem voll</div>)}
            {auswahl.status === 'neutral' && <>Feiertagswoche – annulliert nach § 6, Serie pausiert (§ 13a)</>}
            {auswahl.status === 'verfehlt' && <>Keine Perfekte Woche – nicht erfasste Tage gelten als Homeoffice und beenden die Serie</>}
            {auswahl.status === 'offen' && <>Nicht gewertet</>}
          </div>
        </div>
      )}
    </section>
  );
}
