// Mailserver in der Verwaltung eintragen: Oberfläche und API. Jeder Test startet einen eigenen Server mit
// leerem Datenordner, weil die Einstellung für den ganzen Server gilt.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test as basis, expect, stammdaten, neuesKonto } from './hilfen.js';
import { smtpAttrappe } from './smtp-attrappe.js';

const test = basis.extend({
  umgebung: [{}, { option: true }],
  register: async ({ umgebung }, use, info) => {
    const url = `http://localhost:${(Number(process.env.TEST_PORT) || 3100) + 10 + info.parallelIndex}`;
    const daten = mkdtempSync(path.join(os.tmpdir(), 'register-'));
    let prozess;
    const starte = async () => {
      prozess = spawn(process.execPath, ['server/index.js'], { stdio: 'ignore', env: { PATH: process.env.PATH, PORT: new URL(url).port, DATA_DIR: daten, ADMIN_EMAILS: 'admin@beispiel.de', ...umgebung } });
      await expect.poll(() => fetch(`${url}/api/konfig`).then((r) => r.ok, () => false)).toBe(true);
    };
    const stoppe = () => new Promise((ok) => { prozess.once('exit', ok); prozess.kill(); });
    await starte();
    await use({ url, daten, neustart: async () => { await stoppe(); await starte(); } });
    await stoppe();
    rmSync(daten, { recursive: true, force: true });
  },
  baseURL: async ({ register }, use) => use(register.url),
  smtp: async ({}, use) => {
    const { server, mails } = smtpAttrappe({ zugang: { user: 'reg', passwort: 'geheim-smtp' } });
    await new Promise((ok) => server.listen(0, ok));
    await use({ port: server.address().port, mails });
    server.close();
  },
});
const alsAdmin = (page) => neuesKonto(page, { email: 'admin@beispiel.de' });

test('Durchlauf: eintragen, Test-E-Mail, Mitglied setzt Passwort zurück, entfernen', async ({ page, request, smtp, baseURL }) => {
  const d = stammdaten();
  await request.post('/api/konto/registrieren', { data: d });
  await alsAdmin(page);
  await page.goto('/#verwaltung');
  const bereich = page.getByRole('region', { name: 'E-Mail-Versand' });
  await expect(bereich).toContainText('Nicht eingerichtet');
  await bereich.getByRole('button', { name: 'Mailserver eintragen' }).click();
  await expect(bereich.getByLabel(/Adresse des Präsenzregisters/)).toHaveValue(baseURL);
  await bereich.getByRole('textbox', { name: 'Mailserver' }).fill('localhost');
  await bereich.getByLabel(/^Port/).fill(String(smtp.port));
  await bereich.getByLabel(/^Benutzername/).fill('reg');
  await bereich.getByLabel(/^Passwort/).fill('falsch');
  await bereich.getByLabel('Absender').fill('Register <register@beispiel.de>');
  await bereich.getByLabel(/Ohne Verschlüsselung/).check();
  await bereich.getByRole('button', { name: 'Mailserver speichern' }).click();
  await expect(bereich.locator('.meldung.ok')).toContainText('Mailserver gespeichert');

  // Falsches Passwort: der Grund steht da; danach berichtigen
  await bereich.getByRole('button', { name: 'Test-E-Mail an mich' }).click();
  await expect(bereich.locator('.meldung.fehler')).toContainText('SMTP-Server lehnt Anmeldung ab (535)');
  await bereich.getByRole('button', { name: 'Mailserver ändern' }).click();
  await expect(bereich.getByLabel(/^Passwort/)).toHaveValue('');
  await bereich.getByLabel(/^Passwort/).fill('geheim-smtp');
  await bereich.getByRole('button', { name: 'Mailserver speichern' }).click();
  await bereich.getByRole('button', { name: 'Test-E-Mail an mich' }).click();
  await expect(bereich.locator('.meldung.ok')).toContainText('Test-E-Mail verschickt');
  expect(smtp.mails.map((m) => m.an)).toEqual(['admin@beispiel.de']);

  await request.post('/api/konto/passwort-vergessen', { data: { email: d.email } });
  await expect.poll(() => smtp.mails.length).toBe(2);
  expect(smtp.mails[1]).toMatchObject({ an: d.email, von: 'register@beispiel.de' });
  expect(smtp.mails[1].text).toContain(`${baseURL}/#passwort=`);

  await bereich.getByRole('button', { name: 'Entfernen' }).click();
  await expect(bereich).toContainText('Nicht eingerichtet');
  expect(await (await request.get('/api/konto/anbieter')).json()).toMatchObject({ passwortVergessen: false });
});

test.describe('API', () => {
  test.skip(({ isMobile }) => isMobile, 'API-Tests nur einmal (Desktop)');
  const gueltig = { host: 'smtp.firma.de', port: 587, benutzer: 'reg', passwort: 'geheim-smtp', absender: 'Register <register@firma.de>', unverschluesselt: false, adresse: 'https://register.firma.de/pfad' };
  const setze = (page, ueber = {}) => page.request.put('/api/admin/mailserver', { data: { ...gueltig, ...ueber } });

  test('nur für Admins', async ({ page, request }) => {
    const aufrufe = (r) => [r.get('/api/admin/mailserver'), r.put('/api/admin/mailserver', { data: gueltig }), r.delete('/api/admin/mailserver'), r.post('/api/admin/mailserver/test')];
    for (const r of await Promise.all(aufrufe(request))) expect(r.status()).toBe(401);
    await neuesKonto(page);
    for (const r of await Promise.all(aufrufe(page.request))) expect(r.status()).toBe(403);
  });

  test('Passwort wird nie ausgegeben, Einstellung überlebt Neustart', async ({ page, register }) => {
    await alsAdmin(page);
    const r = await setze(page);
    expect(r.ok(), await r.text()).toBeTruthy();
    expect(await r.text()).not.toContain('geheim-smtp');
    expect(statSync(path.join(register.daten, 'mailserver.json')).mode & 0o777).toBe(0o600);
    await register.neustart();
    const s = await (await page.request.get('/api/admin/mailserver')).json();
    expect(s).toEqual({ host: 'smtp.firma.de', port: 587, benutzer: 'reg', absender: gueltig.absender, unverschluesselt: false, adresse: 'https://register.firma.de', passwortGesetzt: true, aktiv: true, quelle: 'verwaltung' });
  });

  test('gespeichertes Passwort gilt nur für denselben Zugang', async ({ page }) => {
    await alsAdmin(page);
    expect((await setze(page, { passwort: '' })).status()).toBe(400);
    expect((await setze(page)).status()).toBe(200);
    expect((await setze(page, { passwort: '', absender: 'neu@firma.de' })).status()).toBe(200);
    for (const ueber of [{ host: 'boese.example' }, { port: 2525 }, { benutzer: 'anders' }, { unverschluesselt: true }]) {
      const r = await setze(page, { passwort: '', ...ueber });
      expect([r.status(), (await r.json()).fehler]).toEqual([400, 'Bitte das Passwort für den Mailserver eingeben.']);
    }
  });

  test('ungültige Angaben werden abgelehnt', async ({ page }) => {
    await alsAdmin(page);
    for (const ueber of [{ host: '' }, { host: 'a b' }, { port: 0 }, { port: 'x' }, { absender: 'niemand' }, { absender: 'A <a@b.de' }, { absender: 'a@b.de>' }, { absender: 'A\r\nBcc: x <a@b.de>' }, { adresse: 'register' }, { adresse: 'javascript:alert(1)' }]) {
      expect((await setze(page, ueber)).status(), JSON.stringify(ueber)).toBe(400);
    }
  });

  test.describe('mit .env', () => {
    test.use({ umgebung: { SMTP_HOST: 'smtp.env.de', SMTP_FROM: 'env@firma.de', ORIGIN: 'https://env.firma.de' } });
    test('Eintrag in der Verwaltung hat Vorrang, nach dem Entfernen gilt wieder die .env', async ({ page }) => {
      await alsAdmin(page);
      const lies = async () => (await page.request.get('/api/admin/mailserver')).json();
      expect(await lies()).toMatchObject({ host: 'smtp.env.de', adresse: 'https://env.firma.de', aktiv: true, quelle: 'umgebung' });
      await setze(page);
      expect(await lies()).toMatchObject({ host: 'smtp.firma.de', quelle: 'verwaltung' });
      expect(await (await page.request.delete('/api/admin/mailserver')).json()).toMatchObject({ host: 'smtp.env.de', quelle: 'umgebung' });
    });
  });
});
