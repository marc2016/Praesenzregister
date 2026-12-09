// Screenshots für README und Produktseite (docs/screenshots/).
// Startet einen eigenen Server mit leerem Datenordner, legt erfundene Mitglieder an, füllt das Jahr 2026
// über die Verwaltung (Admin) und fotografiert die Bereiche auf Desktop und Handy.
//
//   node scripts/screenshots.mjs
import { spawn } from 'node:child_process';
import { rmSync, mkdirSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const PORT = 3190;
const BASIS = `http://localhost:${PORT}`;
const DATEN = 'test-results/.screenshots-daten';
const ZIEL = 'docs/screenshots';
const HEUTE = '2026-12-09'; // Mittwoch
const ADMIN = 'tobias@beispiel.de';
const PASSWORT = 'screenshot-passwort-123';

// Erfundene Mitglieder; quote = Wahrscheinlichkeit einer Perfekten Woche
const MITGLIEDER = [
  { name: 'Anna Becker', email: 'anna@beispiel.de', geschlecht: 'w', bundesland: 'NW', eintritt: '2021-04-01', quote: 0.62 },
  { name: 'Jonas Weber', email: 'jonas@beispiel.de', geschlecht: 'm', bundesland: 'NW', eintritt: '2019-09-01', quote: 0.5 },
  { name: 'Leonie Schulz', email: 'leonie@beispiel.de', geschlecht: 'w', bundesland: 'NW', eintritt: '2022-01-01', quote: 0.44 },
  { name: 'Mehmet Yılmaz', email: 'mehmet@beispiel.de', geschlecht: 'm', bundesland: 'NW', eintritt: '2026-04-01', quote: 0.55 },
  { name: 'Kim Richter', email: 'kim@beispiel.de', geschlecht: 'd', bundesland: 'NW', eintritt: '2020-06-15', quote: 0.3 },
  { name: 'Sophie Hoffmann', email: 'sophie@beispiel.de', geschlecht: 'w', bundesland: 'NW', eintritt: '2023-02-01', quote: 0.36 },
  { name: 'Tobias Krüger', email: ADMIN, geschlecht: 'm', bundesland: 'NW', eintritt: '2018-01-01', quote: 0.24 },
];

// Reproduzierbarer Zufall
let saat = 20261209;
const zufall = () => ((saat = (saat * 1103515245 + 12345) % 2147483648) / 2147483648);

const iso = (d) => d.toISOString().slice(0, 10);
const plusTage = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

async function warteAufServer() {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASIS}/api/personen`)).ok) return; } catch { /* startet noch */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server startet nicht');
}

rmSync(DATEN, { recursive: true, force: true });
mkdirSync(ZIEL, { recursive: true });
const server = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATEN, SESSION_SECRET: 'screenshots', HEUTE, ADMIN_EMAILS: ADMIN, ALS_ROOT: '1' },
  stdio: ['ignore', 'ignore', 'inherit'],
});

const browser = await chromium.launch();
try {
  await warteAufServer();

  // Konten anlegen, jedes in eigenem Kontext (eigenes Cookie)
  const konten = [];
  for (const m of MITGLIEDER) {
    const ctx = await browser.newContext({ baseURL: BASIS, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    const r = await ctx.request.post('/api/konto/registrieren', { data: { ...m, passwort: PASSWORT } });
    if (!r.ok()) throw new Error(await r.text());
    konten.push({ ...m, ctx, id: (await r.json()).id });
  }
  const admin = konten.find((k) => k.email === ADMIN);

  // Jahr 2026 füllen: Perfekte Wochen nach Quote, sonst ein paar einzelne Bürotage
  const perfekt = new Map(konten.map((k) => [k.email, []]));
  for (let montag = '2026-01-05'; montag <= '2026-12-07'; montag = plusTage(montag, 7)) {
    for (const k of konten) {
      if (montag < k.eintritt) continue;
      const aktuell = montag === '2026-12-07';
      const voll = !aktuell && zufall() < k.quote;
      const tage = [0, 1, 2, 3, 4].filter((t) => (aktuell ? t < (k.email === 'anna@beispiel.de' ? 2 : 3) : voll || zufall() < 0.45)); // Anna hat heute noch nicht eingecheckt
      for (const t of tage) {
        const art = zufall() < 0.06 ? 'entsendung' : 'buero';
        await admin.ctx.request.post('/api/admin/tag', { data: { benutzer: k.id, datum: plusTage(montag, t), art } }); // Feiertage lehnt der Server ab
      }
      if (voll) perfekt.get(k.email).push(montag);
    }
  }
  // Kolleginnen und Kollegen beglaubigen gut zwei Drittel der Perfekten Wochen
  const kurz = (k) => k.id.slice(0, 8);
  for (const k of konten) {
    for (const montag of perfekt.get(k.email)) {
      if (zufall() > 0.7) continue;
      const andere = konten.filter((x) => x !== k);
      const zeuge = andere[Math.floor(zufall() * andere.length)];
      await zeuge.ctx.request.post('/api/logbuch/bestaetigen', { data: { benutzer: kurz(k), montag } });
    }
  }
  // § 14b: ein paar Tage dieser Woche sind schon bestätigt
  const nach = (name) => konten.find((k) => k.name.startsWith(name));
  for (const [zeuge, wer, datum] of [['Leonie', 'Jonas', HEUTE], ['Jonas', 'Anna', '2026-12-07'], ['Kim', 'Anna', '2026-12-08']]) {
    await nach(zeuge).ctx.request.post('/api/logbuch/tag-bestaetigen', { data: { benutzer: kurz(nach(wer)), datum } });
  }
  for (const k of konten) await k.ctx.close();

  // Fotos aus Sicht von Anna
  async function seite(geraet) {
    const ctx = await browser.newContext({ ...geraet, baseURL: BASIS, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    const r = await ctx.request.post('/api/konto/anmelden', { data: { email: 'anna@beispiel.de', passwort: PASSWORT } });
    if (!r.ok()) throw new Error(await r.text());
    const page = await ctx.newPage();
    await page.addStyleTag({ content: '' }).catch(() => {});
    return { ctx, page };
  }
  async function foto(page, reiter, datei, vorher) {
    await page.goto(`/#${reiter}`);
    await page.waitForLoadState('networkidle');
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });
    if (vorher) await vorher(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${ZIEL}/${datei}.png` });
    console.log(`${ZIEL}/${datei}.png`);
  }

  const desktop = await seite({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  await foto(desktop.page, 'logbuch', 'logbuch');
  await foto(desktop.page, 'logbuch', 'logbuch-heute', (p) => p.getByRole('heading', { name: /^Im Büro/ }).evaluate((h) => {
    window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - document.querySelector('.kopf').offsetHeight - 24);
  }));
  await foto(desktop.page, 'logbuch', 'logbuch-raster', (p) => p.getByRole('heading', { name: /^Zu bestätigende Tage/ }).evaluate((h) => {
    window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - document.querySelector('.kopf').offsetHeight - 24);
  }));
  await foto(desktop.page, 'uebersicht', 'jahresuebersicht');
  // Erfolge: ab „Zuletzt verdient“ (Plaketten), knapp unter dem festen Kopf
  await foto(desktop.page, 'erfolge', 'erfolge', (p) => p.getByRole('heading', { name: 'Zuletzt verdient' }).evaluate((h) => {
    window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - document.querySelector('.kopf').offsetHeight - 24);
  }));
  await foto(desktop.page, 'abzeichen', 'abzeichen-seite');
  await desktop.page.locator('.abzeichen-buehne img').screenshot({ path: `${ZIEL}/abzeichen.png`, omitBackground: true });
  await foto(desktop.page, 'satzung', 'satzung');
  await desktop.ctx.close();

  const breit = await seite({ viewport: { width: 1560, height: 760 }, deviceScaleFactor: 2 });
  await foto(breit.page, 'teilnehmer', 'teilnehmer', async (p) => {
    await p.locator('.tn-grid').scrollIntoViewIfNeeded();
    await p.evaluate(() => window.scrollBy(0, -90));
  });
  await breit.ctx.close();

  const handy = await seite(devices['Pixel 7']);
  await foto(handy.page, 'logbuch', 'handy-logbuch');
  await foto(handy.page, 'logbuch', 'handy-raster', (p) => p.getByRole('heading', { name: /^Zu bestätigende Tage/ }).evaluate((h) => {
    window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - document.querySelector('.kopf').offsetHeight - 12);
  }));
  await foto(handy.page, 'uebersicht', 'handy-jahresuebersicht');
  await handy.ctx.close();
} finally {
  await browser.close();
  server.kill();
  rmSync(DATEN, { recursive: true, force: true });
}
