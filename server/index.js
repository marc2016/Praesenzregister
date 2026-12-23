// Kleiner Node.js-Server für die Perfekte Woche – ohne Abhängigkeiten.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { regelwerk, wertigkeitstafel } from '../shared/regelwerk.js';
import { erfolge, miniErfolge, KATEGORIEN } from '../shared/erfolge.js';
import { demoKalender, DEMO_PERSONEN } from '../shared/kalender.js';
import { feiertage } from '../shared/feiertage.js';
import { alleProfile } from '../shared/profil.js';
import { abzeichenSvg } from '../shared/abzeichen.js';
import { erstelleKonten } from './konten.js';
import { erstelleLogbuch } from './logbuch.js';
import { rechteAbgeben } from './rechte.js';
import { erstelleEreignisse } from './ereignisse.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(root, '..', 'web', 'dist');
const DATEN_ORDNER = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(root, '..', 'data');
const PORT = Number(process.env.PORT) || 3000;
rechteAbgeben(DATEN_ORDNER); // als root gestartet (Docker): Datenordner an node übergeben, dann als node weiter
const konten = erstelleKonten(DATEN_ORDNER);
const ereignisse = erstelleEreignisse();
const logbuch = erstelleLogbuch(DATEN_ORDNER, konten, () => ereignisse.melde('logbuch'));
// Beispielmitglieder und Beispielkalender nur auf Wunsch (Demo, Tests). Sonst gibt es nur echte Daten,
// und die App verlangt eine Anmeldung.
const BEISPIELDATEN = process.env.BEISPIELDATEN === '1';
const anmeldungNoetig = [401, { fehler: 'Bitte anmelden.' }];
async function angemeldet(req) { try { await konten.aktuellerBenutzer(req); return true; } catch { return false; } }
// Fehler mit Statuscode (401, 404 …) als Antwort [code, { fehler }] statt als 500
async function mitFehlercode(fn) {
  try { return await fn(); } catch (e) { if (typeof e.code === 'number') return [e.code, { fehler: e.message }]; throw e; }
}
const KURZ_ID = /^[0-9a-f]{8}$/;
// ?jahr=: fehlt → undefined (Standard), ungültig → null
function jahrAus(url) {
  const roh = url.searchParams.get('jahr');
  if (!roh) return undefined;
  const j = Number(roh);
  return Number.isInteger(j) && j >= 2000 && j <= 2100 ? j : null;
}
const ungueltigesJahr = [400, { fehler: 'Ungültiges Jahr.' }];

const ohnePruefung = (liste) => liste.map(({ pruefe, ...rest }) => ({ ...rest, automatisch: Boolean(pruefe) }));

const routen = {
  'GET /api/regelwerk': async () => ({ ...regelwerk, wertigkeitstafel }),
  'GET /api/erfolge': async () => ({ kategorien: KATEGORIEN, erfolge: ohnePruefung(erfolge), miniErfolge: ohnePruefung(miniErfolge) }),
  'GET /api/konfig': async () => ({ beispieldaten: BEISPIELDATEN }),
  // Angemeldet: alle echten Mitglieder mit vollständigen Stammdaten; mit BEISPIELDATEN=1 dahinter die Beispielmitglieder.
  // Gäste im Betrieb: leere Liste (Status 200, der Healthcheck im Dockerfile nutzt diese URL).
  'GET /api/personen': async (req) => {
    let echte = [];
    try { echte = await logbuch.personen(req); } catch (e) { if (typeof e.code !== 'number') throw e; }
    const beispiele = BEISPIELDATEN ? DEMO_PERSONEN.map(({ id, name, geschlecht, bundesland, eintritt }) => ({ id, name, geschlecht, bundesland, eintritt })) : [];
    return { beispieldaten: BEISPIELDATEN, personen: [...echte, ...beispiele] };
  },
  // person = selbst | Kurz-ID eines echten Mitglieds (nur angemeldet) | Beispielmitglieder (nur mit BEISPIELDATEN=1)
  'GET /api/kalender': async (req, url) => {
    const jahr = jahrAus(url);
    if (jahr === null) return ungueltigesJahr;
    const person = url.searchParams.get('person') || 'selbst';
    if (person === 'selbst' || KURZ_ID.test(person) || !BEISPIELDATEN) return mitFehlercode(() => logbuch.kalender(req, jahr, person));
    const beispiel = DEMO_PERSONEN.find((p) => p.id === person) || DEMO_PERSONEN[0];
    const j = jahr ?? 2026;
    return { beispieldaten: true, jahr: j, jahre: [j], feiertage: feiertage(j, beispiel.bundesland), wochen: demoKalender(beispiel.id, j) };
  },
  // Übersicht aller Teilnehmer (Grid), nur angemeldet
  'GET /api/teilnehmer': async (req, url) => {
    const jahr = jahrAus(url);
    if (jahr === null) return ungueltigesJahr;
    return mitFehlercode(() => logbuch.teilnehmer(req, jahr));
  },
  // Ruhmeshalle: Präsenzmeister und Podest je Jahr (§ 12c), nur angemeldet
  'GET /api/ruhmeshalle': (req) => mitFehlercode(() => logbuch.ruhmeshalle(req)),
  // Echte Mitglieder aus dem Logbuch zuerst, danach die Beispielmitglieder
  'GET /api/profile': async (req) => {
    if (!BEISPIELDATEN && !(await angemeldet(req))) return anmeldungNoetig;
    const { ich, profile } = await logbuch.profile(req);
    const beispiele = BEISPIELDATEN ? alleProfile().map((p) => ({ ...p, beispiel: true })) : [];
    return { ich, profile: [...profile, ...beispiele].map(({ erfolge, ...p }) => ({ ...p, erfolge: erfolge.map((e) => e.id) })) };
  },
};

// Konto-Routen: Antwort { cookie?, daten }, Fehler mit .code
const kontoRouten = {
  'POST /api/konto/registrieren': (req, d) => konten.registrieren(req, d),
  'POST /api/konto/anmelden': (req, d) => konten.anmelden(req, d),
  'POST /api/konto/abmelden': () => konten.abmelden(),
  'POST /api/konto/passwort-vergessen': (req, d) => konten.passwortVergessen(d),
  'POST /api/konto/passwort-neu': (req, d) => konten.passwortNeu(req, d),
  'GET /api/konto': (req) => konten.ich(req),
  'GET /api/konto/anbieter': () => konten.anbieter(),
  'PUT /api/konto/passwort': (req, d) => konten.passwortAendern(req, d),
  'PUT /api/konto/stammdaten': (req, d) => konten.stammdatenAendern(req, d),
  'POST /api/konto/passkey/optionen-registrieren': (req) => konten.passkeyOptionenRegistrieren(req),
  'POST /api/konto/passkey/registrieren': (req, d) => konten.passkeyRegistrieren(req, d),
  'POST /api/konto/passkey/entfernen': (req, d) => konten.passkeyEntfernen(req, d),
  'POST /api/konto/passkey/optionen-anmelden': (req) => konten.passkeyOptionenAnmelden(req),
  'POST /api/konto/passkey/anmelden': (req, d) => konten.passkeyAnmelden(req, d),
  'GET /api/logbuch': (req) => logbuch.lesen(req),
  'POST /api/logbuch': (req, d) => logbuch.eintragen(req, d),
  'POST /api/logbuch/ankuendigen': (req, d) => logbuch.ankuendigen(req, d),
  'POST /api/logbuch/bestaetigen': (req, d) => logbuch.bestaetigen(req, d),
  'POST /api/logbuch/tag-bestaetigen': (req, d) => logbuch.tagBestaetigen(req, d),
  'GET /api/logbuch/anwesend': (req, d, url) => logbuch.anwesend(req, url),
  'GET /api/logbuch/raster': (req, d, url) => logbuch.raster(req, url),
  // Verwaltung (nur Admins aus ADMIN_EMAILS): 401 ohne Anmeldung, 403 ohne Admin-Recht
  'GET /api/admin/konten': (req) => konten.adminKonten(req),
  'PUT /api/admin/stammdaten': (req, d) => konten.adminStammdaten(req, d),
  'POST /api/admin/passwort': (req, d) => konten.adminPasswort(req, d),
  'GET /api/admin/mailserver': (req) => konten.mailserverLesen(req),
  'PUT /api/admin/mailserver': (req, d) => konten.mailserverSpeichern(req, d),
  'DELETE /api/admin/mailserver': (req) => konten.mailserverEntfernen(req),
  'POST /api/admin/mailserver/test': (req) => konten.mailserverTesten(req),
  'GET /api/admin/wochen': (req, d, url) => logbuch.adminWochen(req, url),
  'POST /api/admin/tag': (req, d) => logbuch.adminTag(req, d),
  'GET /api/admin/protokoll': (req, d, url) => logbuch.adminProtokoll(req, url),
};

function leseJson(req) {
  return new Promise((ok, nein) => {
    let roh = '';
    req.on('data', (c) => { roh += c; if (roh.length > 100_000) { nein(Object.assign(new Error('Anfrage zu groß'), { code: 413 })); req.destroy(); } });
    req.on('end', () => { try { ok(roh ? JSON.parse(roh) : {}); } catch { nein(Object.assign(new Error('Ungültiges JSON'), { code: 400 })); } });
    req.on('error', nein);
  });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    const kontoRoute = kontoRouten[`${req.method} ${url.pathname}`];
    if (kontoRoute) {
      // Schutz vor Cross-Site-Anfragen: schreibende Konto-Aufrufe nur vom eigenen Ursprung
      const herkunft = req.headers.origin;
      if (req.method !== 'GET' && herkunft && new URL(herkunft).host !== req.headers.host && new URL(herkunft).host !== req.headers['x-forwarded-host']) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ fehler: 'Fremder Ursprung.' }));
      }
      try {
        const daten = req.method === 'GET' ? {} : await leseJson(req);
        const { cookie, daten: antwort } = await kontoRoute(req, daten, url);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {}) });
        return res.end(JSON.stringify(antwort));
      } catch (e) {
        if (!e.code || typeof e.code !== 'number') throw e;
        res.writeHead(e.code, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ fehler: e.message }));
      }
    }
    // Live-Aktualisierung (Server-Sent Events): angemeldete Seiten erfahren sofort von neuen Einträgen
    if (req.method === 'GET' && url.pathname === '/api/ereignisse') {
      try { await konten.aktuellerBenutzer(req); } catch (e) {
        if (typeof e.code !== 'number') throw e;
        res.writeHead(e.code, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ fehler: e.message }));
      }
      return ereignisse.abonniere(req, res);
    }
    // GitHub-Anmeldung: Weiterleitungen statt JSON
    if (req.method === 'GET' && (url.pathname === '/api/konto/github' || url.pathname === '/api/konto/github/callback')) {
      try {
        const { weiterleitung, cookies } = url.pathname.endsWith('/callback') ? await konten.githubRueckkehr(req, url) : konten.githubStart(req);
        res.writeHead(302, { Location: weiterleitung, 'Set-Cookie': cookies, 'Cache-Control': 'no-store' });
        return res.end();
      } catch (e) {
        if (typeof e.code !== 'number') throw e;
        res.writeHead(e.code, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ fehler: e.message }));
      }
    }
    const route = routen[`${req.method} ${url.pathname}`];
    if (route) {
      let ergebnis = await route(req, url);
      let code = 200;
      if (Array.isArray(ergebnis)) [code, ergebnis] = ergebnis;
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(ergebnis));
    }
    // Kurz-URL für das einbettbare Abzeichen: /b/<person> oder /b/<person>.svg
    const kurz = url.pathname.match(/^\/b\/([a-z0-9-]+)(\.svg)?$/i);
    if (kurz) {
      const profil = (await logbuch.profile(req)).profile.find((p) => p.id === kurz[1]) || (BEISPIELDATEN ? alleProfile().find((p) => p.id === kurz[1]) : null);
      if (!profil) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' });
      return res.end(abzeichenSvg(profil));
    }
    if (url.pathname.startsWith('/api/')) { res.writeHead(404); return res.end('{}'); }

    let datei = path.normalize(path.join(WEB, url.pathname));
    if (!datei.startsWith(WEB)) { res.writeHead(403); return res.end(); }
    if (!existsSync(datei) || (await stat(datei)).isDirectory()) datei = path.join(WEB, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(datei)] || 'application/octet-stream' });
    res.end(await readFile(datei));
  } catch (err) {
    console.error(err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ fehler: 'Interner Fehler – der Ältestenrat ist informiert.' }));
  }
});

// Ruhende Verbindungen länger offen halten als üblich (Node: 5 s). Sonst schließt der Server sie womöglich genau
// dann, wenn ein Reverse Proxy die nächste Anfrage darüber schickt, und die scheitert (ECONNRESET, 502).
server.keepAliveTimeout = 75_000;
server.headersTimeout = 80_000;
server.listen(PORT, () => console.log(`Perfekte Woche läuft auf http://localhost:${PORT}`));
