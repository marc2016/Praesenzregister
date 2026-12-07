// Kleiner Node.js-Server für die Perfekte Woche – ohne Abhängigkeiten.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { regelwerk, wertigkeitstafel } from '../shared/regelwerk.js';
import { erfolge, miniErfolge, KATEGORIEN } from '../shared/erfolge.js';
import { berechneStatistik } from '../shared/statistik.js';
import { demoKalender, DEMO_PERSONEN } from '../shared/kalender.js';
import { feiertage } from '../shared/feiertage.js';
import { alleProfile } from '../shared/profil.js';
import { abzeichenSvg } from '../shared/abzeichen.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(root, '..', 'web', 'dist');
const DATEN = path.join(root, '..', 'data', 'logbuch.json');
const PORT = Number(process.env.PORT) || 3000;

// Tracking ist vorgesehen, aber noch nicht freigeschaltet.
const TRACKING_AKTIV = process.env.TRACKING === '1';

const ohnePruefung = (liste) => liste.map(({ pruefe, ...rest }) => ({ ...rest, automatisch: Boolean(pruefe) }));

async function ladeLogbuch() {
  if (!existsSync(DATEN)) return [];
  return JSON.parse(await readFile(DATEN, 'utf8'));
}

const routen = {
  'GET /api/regelwerk': async () => ({ ...regelwerk, wertigkeitstafel }),
  'GET /api/erfolge': async () => ({ kategorien: KATEGORIEN, erfolge: ohnePruefung(erfolge), miniErfolge: ohnePruefung(miniErfolge) }),
  'GET /api/personen': async () => ({ beispieldaten: !TRACKING_AKTIV, personen: DEMO_PERSONEN.map(({ id, name, geschlecht, bundesland, eintritt }) => ({ id, name, geschlecht, bundesland, eintritt })) }),
  'GET /api/kalender': async (req, url) => {
    const jahr = Number(url.searchParams.get('jahr')) || 2026;
    const person = DEMO_PERSONEN.find((p) => p.id === url.searchParams.get('person')) || DEMO_PERSONEN[0];
    return { beispieldaten: !TRACKING_AKTIV, feiertage: feiertage(jahr, person.bundesland), wochen: demoKalender(person.id, jahr) };
  },
  'GET /api/profile': async () => ({ beispieldaten: !TRACKING_AKTIV, profile: alleProfile().map(({ erfolge, ...p }) => ({ ...p, erfolge: erfolge.map((e) => e.id) })) }),
  'GET /api/logbuch': async () => {
    const eintraege = await ladeLogbuch();
    return { trackingAktiv: TRACKING_AKTIV, eintraege, statistik: berechneStatistik(eintraege) };
  },
  // § 14a: Beglaubigung durch genau einen anderen Spieler – vorgesehen
  'POST /api/logbuch/bestaetigen': async () => [501, { fehler: 'Beglaubigung ist vorgesehen (§ 14a) und kommt mit dem Logbuch.' }],
  'POST /api/logbuch': async () => {
    if (!TRACKING_AKTIV) return [501, { fehler: 'Das Logbuch ist vorgesehen, aber noch nicht freigeschaltet (§ 14).' }];
    return [501, { fehler: 'Speichern folgt in der nächsten Ausbaustufe.' }];
  },
};

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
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
      const profil = alleProfile().find((p) => p.id === kurz[1]);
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

server.listen(PORT, () => console.log(`Perfekte Woche läuft auf http://localhost:${PORT}`));
