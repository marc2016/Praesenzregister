// Verwaltung (Admin): Admin-Status aus ADMIN_EMAILS, Admin-API, Nachtragen für andere, Protokoll, Oberfläche.
// Der Testserver läuft mit HEUTE=2026-12-09, NACHTRAGEN_TAGE=14 und
// ADMIN_EMAILS='admin@beispiel.de, Chefin@Beispiel.de ,octo-admin@beispiel.de'.
import crypto from 'node:crypto';
import { test, expect, stammdaten, neuesKonto, oeffneReiter, reiterKnopf, KW49 } from './hilfen.js';

const PASSWORT = 'admin-passwort-123';

// Admin-Konten haben feste E-Mails und werden von parallelen Tests geteilt:
// registrieren, und wenn es das Konto schon gibt, anmelden.
async function alsAdmin(page, email = 'admin@beispiel.de') {
  const d = stammdaten({ email, passwort: PASSWORT, name: 'Amtsleitung', eintritt: '2020-01-01' });
  let r = await page.request.post('/api/konto/registrieren', { data: d });
  if (r.status() === 409) r = await page.request.post('/api/konto/anmelden', { data: { email, passwort: PASSWORT } });
  expect(r.ok(), await r.text()).toBeTruthy();
  return r.json();
}

// GitHub-Anmeldung über die Attrappe: neues Konto ohne Stammdaten
async function githubKonto(page, ueber = {}) {
  const n = `${Date.now()}${Math.floor(Math.random() * 1e9)}`;
  const gh = { id: n, login: `octo-${n}`, name: `Octo ${n.slice(-5)}`, email: `octo-${n}@beispiel.de`, ...ueber };
  await page.goto('/api/konto/github');
  await expect(page.getByRole('heading', { name: 'Bei GitHub anmelden' })).toBeVisible();
  await page.getByLabel('ID').fill(gh.id);
  await page.getByLabel('Login').fill(gh.login);
  await page.getByLabel('Name').fill(gh.name);
  await page.getByLabel('E-Mail').fill(gh.email);
  await page.getByRole('button', { name: 'Authorize' }).click();
  await expect(page.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
  return { ...gh, konto: await (await page.request.get('/api/konto')).json() };
}

const tagSetzen = (page, benutzer, datum, art) => page.request.post('/api/admin/tag', { data: { benutzer, datum, art } });
const tagAus = (z, datum) => z.wochen.flatMap((w) => w.tage).find((t) => t.datum === datum);

test.describe('Admin-API', () => {
  test.skip(({ isMobile }) => isMobile, 'API-Tests nur einmal (Desktop)');

  test('Admin-Flag in /api/konto aus ADMIN_EMAILS, Groß- und Kleinschreibung egal', async ({ browser, baseURL }) => {
    const admin = await browser.newPage({ baseURL });
    expect((await alsAdmin(admin)).admin).toBe(true);
    expect((await (await admin.request.get('/api/konto')).json()).admin).toBe(true);

    const chefin = await browser.newPage({ baseURL });
    const k = await alsAdmin(chefin, 'CHEFIN@beispiel.DE');
    expect(k.email).toBe('chefin@beispiel.de');
    expect(k.admin).toBe(true);

    const normal = await browser.newPage({ baseURL });
    const n = await neuesKonto(normal);
    expect(n.admin).toBe(false);
    expect((await (await normal.request.get('/api/konto')).json()).admin).toBe(false);
    await Promise.all([admin.close(), chefin.close(), normal.close()]);
  });

  test('ohne Anmeldung 401, ohne Admin-Recht 403', async ({ page, request }) => {
    const aufrufe = (r) => [
      r.get('/api/admin/konten'),
      r.get('/api/admin/wochen?benutzer=x'),
      r.get('/api/admin/protokoll'),
      r.post('/api/admin/tag', { data: { benutzer: 'x', datum: '2026-12-01', art: 'buero' } }),
      r.put('/api/admin/stammdaten', { data: { benutzer: 'x', name: 'Neu' } }),
      r.post('/api/admin/passwort', { data: { benutzer: 'x' } }),
    ];
    for (const r of await Promise.all(aufrufe(request))) expect(r.status(), r.url()).toBe(401);
    await neuesKonto(page);
    for (const r of await Promise.all(aufrufe(page.request))) {
      expect(r.status(), r.url()).toBe(403);
      expect((await r.json()).fehler).toBe('Nur für die Verwaltung (Admin).');
    }
  });

  test('Admin trägt weit außerhalb der 14 Tage nach, der Benutzer sieht es', async ({ browser, baseURL }) => {
    const nutzer = await browser.newPage({ baseURL });
    const n = await neuesKonto(nutzer); // NW, Eintritt 2025-03-01
    const admin = await browser.newPage({ baseURL });
    const a = await alsAdmin(admin);

    // Selbst darf der Benutzer das nicht mehr
    expect((await nutzer.request.post('/api/logbuch', { data: { datum: '2026-03-10', art: 'buero' } })).status()).toBe(400);

    const r = await tagSetzen(admin, n.id, '2026-03-10', 'buero');
    expect(r.ok(), await r.text()).toBeTruthy();
    const z = await r.json();
    expect(z.montag).toBe('2026-03-09');
    expect(z.benutzer).toMatchObject({ id: n.id, name: n.name, eintritt: '2025-03-01' });
    expect(tagAus(z, '2026-03-10')).toMatchObject({ status: 'buero', aenderbar: true });
    expect(tagAus(z, '2026-03-09')).toMatchObject({ status: 'homeoffice', aenderbar: true });
    expect(z.wochen[0].status).toBe('verfehlt');

    // Jahresübersicht des Benutzers
    const kal = await (await nutzer.request.get('/api/kalender?person=selbst&jahr=2026')).json();
    const woche = kal.wochen.find((w) => w.tage.includes('2026-03-10'));
    expect(woche.tagesstatus[woche.tage.indexOf('2026-03-10')]).toBe('buero');

    // Protokoll: wer, wann, für wen, vorher/nachher
    await tagSetzen(admin, n.id, '2026-03-10', 'entsendung');
    const p = await (await admin.request.get(`/api/admin/protokoll?benutzer=${n.id}`)).json();
    expect(p.protokoll).toHaveLength(2);
    expect(p.protokoll[0]).toMatchObject({ admin: a.id, adminName: 'Amtsleitung', benutzerId: n.id, benutzerName: n.name, datum: '2026-03-10', art: 'entsendung', vorher: 'buero' });
    expect(p.protokoll[1]).toMatchObject({ datum: '2026-03-10', art: 'buero', vorher: null });
    expect(Date.parse(p.protokoll[0].zeit)).toBeGreaterThan(Date.now() - 60e3);
    // Unverändert gesetzt: kein neuer Protokolleintrag; entfernen schon
    const gleich = await (await tagSetzen(admin, n.id, '2026-03-10', 'entsendung')).json();
    expect(gleich.protokoll).toHaveLength(2);
    const weg = await (await tagSetzen(admin, n.id, '2026-03-10', null)).json();
    expect(tagAus(weg, '2026-03-10').status).toBe('homeoffice');
    expect(weg.protokoll[0]).toMatchObject({ art: null, vorher: 'entsendung' });
    // Gesamtprotokoll enthält den Eintrag ebenfalls
    const alle = await (await admin.request.get('/api/admin/protokoll')).json();
    expect(alle.protokoll.some((x) => x.benutzerId === n.id && x.datum === '2026-03-10')).toBe(true);
    await Promise.all([nutzer.close(), admin.close()]);
  });

  test('Zukunft, Wochenende, Feiertag und vor dem Eintritt werden abgelehnt', async ({ browser, baseURL }) => {
    const nutzer = await browser.newPage({ baseURL });
    const n = await neuesKonto(nutzer, { eintritt: '2025-03-03' });
    const admin = await browser.newPage({ baseURL });
    await alsAdmin(admin);
    const faelle = [
      ['2026-12-10', 'buero', 'Einchecken geht nicht im Voraus.'],
      ['2026-12-05', 'buero', 'Am Wochenende wird nicht gewertet.'],
      ['2026-05-01', 'buero', 'An Feiertagen wird nicht eingecheckt (§ 6).'],
      ['2025-02-28', 'buero', 'Vor dem Eintritt ins Unternehmen wird nicht gewertet.'],
      ['2026-12-08', 'homeoffice', 'Eingetragen werden nur Büro- und Entsendungstage (§ 14).'],
      ['2026-02-30', 'buero', 'Ungültiges Datum.'],
    ];
    for (const [datum, art, text] of faelle) {
      const r = await tagSetzen(admin, n.id, datum, art);
      expect(r.status(), datum).toBe(400);
      expect((await r.json()).fehler).toBe(text);
    }
    expect((await tagSetzen(admin, n.id, '2025-03-03', 'buero')).status()).toBe(200); // Tag des Eintritts geht
    expect((await tagSetzen(admin, 'gibt-es-nicht', '2026-12-08', 'buero')).status()).toBe(404);
    expect((await admin.request.get('/api/admin/wochen?benutzer=gibt-es-nicht')).status()).toBe(404);
    const p = await (await admin.request.get(`/api/admin/protokoll?benutzer=${n.id}`)).json();
    expect(p.protokoll).toHaveLength(1);
    await Promise.all([nutzer.close(), admin.close()]);
  });

  test('Wochen lesen: blättern bis zum Eintritt, nicht in die Zukunft', async ({ browser, baseURL }) => {
    const nutzer = await browser.newPage({ baseURL });
    const n = await neuesKonto(nutzer, { eintritt: '2024-07-03' });
    const admin = await browser.newPage({ baseURL });
    await alsAdmin(admin);
    const lies = async (q) => (await admin.request.get(`/api/admin/wochen?benutzer=${n.id}${q}`)).json();
    let z = await lies('');
    expect(z).toMatchObject({ montag: '2026-12-07', naechste: null, vorige: '2026-11-30', heute: '2026-12-09', fruehester: '2024-07-01' });
    expect(tagAus(z, '2026-12-10')).toMatchObject({ status: 'frei', aenderbar: false });
    z = await lies('&montag=2024-07-04');
    expect(z).toMatchObject({ montag: '2024-07-01', vorige: null, naechste: '2024-07-08' });
    expect(tagAus(z, '2024-07-02')).toMatchObject({ status: 'frei', aenderbar: false }); // vor Eintritt
    expect(tagAus(z, '2024-07-03')).toMatchObject({ status: 'homeoffice', aenderbar: true });
    z = await lies('&montag=2020-01-01'); // vor dem Eintritt: erste Woche
    expect(z.montag).toBe('2024-07-01');
    z = await lies('&montag=2027-03-01'); // Zukunft: diese Woche
    expect(z.montag).toBe('2026-12-07');
    z = await lies('&montag=2026-12-07&wochen=3');
    expect(z.wochen.map((w) => w.montag)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    await Promise.all([nutzer.close(), admin.close()]);
  });

  test('Änderung durch die Verwaltung lässt die Beglaubigung verfallen', async ({ browser, baseURL }) => {
    const nutzer = await browser.newPage({ baseURL });
    const n = await neuesKonto(nutzer);
    for (const datum of KW49) expect((await nutzer.request.post('/api/logbuch', { data: { datum, art: 'buero' } })).ok()).toBeTruthy();
    const kollege = await browser.newPage({ baseURL });
    await neuesKonto(kollege);
    expect((await kollege.request.post('/api/logbuch/bestaetigen', { data: { benutzer: n.id.slice(0, 8), montag: '2026-11-30' } })).ok()).toBeTruthy();
    const admin = await browser.newPage({ baseURL });
    await alsAdmin(admin);
    let z = await (await admin.request.get(`/api/admin/wochen?benutzer=${n.id}&montag=2026-11-30`)).json();
    expect(z.wochen[0]).toMatchObject({ status: 'perfekt', klasse: 'A' });
    expect(z.wochen[0].bestaetigtVon).toBeTruthy();
    z = await (await tagSetzen(admin, n.id, '2026-12-02', 'entsendung')).json();
    expect(z.wochen[0]).toMatchObject({ status: 'perfekt', klasse: 'B', bestaetigtVon: null });
    await Promise.all([nutzer.close(), kollege.close(), admin.close()]);
  });

  test('Konten auflisten und Stammdaten eines GitHub-Kontos ergänzen', async ({ browser, baseURL }) => {
    const gh = await browser.newPage({ baseURL });
    const g = await githubKonto(gh);
    expect(g.konto.stammdatenFehlen).toBe(true);
    const admin = await browser.newPage({ baseURL });
    await alsAdmin(admin);

    const { konten } = await (await admin.request.get('/api/admin/konten')).json();
    const eintrag = konten.find((k) => k.id === g.konto.id);
    expect(eintrag).toMatchObject({ kurzId: g.konto.id.slice(0, 8), name: g.name, email: g.email, stammdatenVollstaendig: false, eintritt: null, bundesland: null, github: g.login, admin: false });
    expect(eintrag.passwort).toBeUndefined();
    expect(konten.find((k) => k.email === 'admin@beispiel.de')).toMatchObject({ admin: true, stammdatenVollstaendig: true });
    // Ohne Stammdaten keine Wochen
    expect((await admin.request.get(`/api/admin/wochen?benutzer=${g.konto.id}`)).status()).toBe(400);
    expect((await tagSetzen(admin, g.konto.id, '2026-12-08', 'buero')).status()).toBe(400);

    const stamm = { benutzer: g.konto.id, name: 'Octo Ergänzt', geschlecht: 'd', bundesland: 'HH', eintritt: '2026-01-05' };
    let r = await admin.request.put('/api/admin/stammdaten', { data: { ...stamm, bundesland: 'XX' } });
    expect(r.status()).toBe(400);
    expect((await r.json()).fehler).toBe('Bitte ein Bundesland wählen.');
    r = await admin.request.put('/api/admin/stammdaten', { data: { ...stamm, benutzer: 'gibt-es-nicht' } });
    expect(r.status()).toBe(404);
    r = await admin.request.put('/api/admin/stammdaten', { data: { ...stamm, email: 'anders@beispiel.de' } });
    expect(r.ok(), await r.text()).toBeTruthy();
    expect(await r.json()).toMatchObject({ name: 'Octo Ergänzt', email: g.email, bundesland: 'HH', eintritt: '2026-01-05', stammdatenVollstaendig: true });

    // Der Benutzer ist jetzt im Register
    const k = await (await gh.request.get('/api/konto')).json();
    expect(k).toMatchObject({ stammdatenFehlen: false, name: 'Octo Ergänzt', geschlecht: 'd', email: g.email });
    const profile = await (await gh.request.get('/api/profile')).json();
    expect(profile.ich).toBe(g.konto.id.slice(0, 8));
    expect((await tagSetzen(admin, g.konto.id, '2026-02-03', 'buero')).ok()).toBeTruthy();
    await Promise.all([gh.close(), admin.close()]);
  });

  test('Passwort zurücksetzen: neues gilt, altes und bestehende Sitzungen nicht mehr', async ({ browser, baseURL, request }) => {
    const nutzer = await browser.newPage({ baseURL });
    const n = await neuesKonto(nutzer);
    const unbeteiligt = await browser.newPage({ baseURL });
    await neuesKonto(unbeteiligt);
    const admin = await browser.newPage({ baseURL });
    await alsAdmin(admin);
    const anmelden = (passwort) => request.post('/api/konto/anmelden', { data: { email: n.email, passwort } });
    // Nach fünf Fehlversuchen ist die Anmeldung gesperrt; das Zurücksetzen hebt die Sperre auf
    for (let i = 0; i < 5; i++) expect((await anmelden('falsch-geraten')).status()).toBe(401);
    expect((await anmelden(n.passwort)).status()).toBe(429);

    const r = await admin.request.post('/api/admin/passwort', { data: { benutzer: n.id } });
    expect(r.ok(), await r.text()).toBeTruthy();
    expect(r.headers()['set-cookie']).toBeUndefined();
    const { passwort } = await r.json();
    expect(passwort).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);

    expect((await nutzer.request.get('/api/konto')).status()).toBe(401);
    expect((await unbeteiligt.request.get('/api/konto')).status()).toBe(200);
    expect((await admin.request.get('/api/konto')).status()).toBe(200);
    expect((await anmelden(n.passwort)).status()).toBe(401);
    expect((await anmelden(passwort)).status()).toBe(200);
    expect((await request.get('/api/konto')).status()).toBe(200);

    // Jedes Mal ein anderes; unbekanntes Konto 404
    const zweites = await (await admin.request.post('/api/admin/passwort', { data: { benutzer: n.id } })).json();
    expect(zweites.passwort).not.toBe(passwort);
    expect((await admin.request.post('/api/admin/passwort', { data: { benutzer: 'gibt-es-nicht' } })).status()).toBe(404);
    await Promise.all([nutzer.close(), unbeteiligt.close(), admin.close()]);
  });

  test('Passwort eines reinen GitHub-Kontos setzen', async ({ browser, baseURL, request }) => {
    const gh = await browser.newPage({ baseURL });
    const g = await githubKonto(gh);
    const admin = await browser.newPage({ baseURL });
    await alsAdmin(admin);
    const { passwort } = await (await admin.request.post('/api/admin/passwort', { data: { benutzer: g.konto.id } })).json();
    const r = await request.post('/api/konto/anmelden', { data: { email: g.email, passwort } });
    expect(await r.json()).toMatchObject({ id: g.konto.id, hatPasswort: true, github: { login: g.login } });
    await Promise.all([gh.close(), admin.close()]);
  });
});

test('GitHub-Anmeldung mit Admin-E-Mail ist Admin', async ({ page }) => {
  const g = await githubKonto(page, { email: 'Octo-Admin@Beispiel.de' });
  expect(g.konto).toMatchObject({ email: 'octo-admin@beispiel.de', admin: true });
  await expect(reiterKnopf(page, 'Verwaltung')).toHaveCount(1);
});

test.describe('Verwaltung in der Oberfläche', () => {
  test('Passwort zurücksetzen und damit anmelden', async ({ page, browser, baseURL }) => {
    const nutzer = await browser.newPage({ baseURL });
    const n = await neuesKonto(nutzer);
    await alsAdmin(page);
    await page.goto('/#verwaltung');
    const auswahl = page.getByRole('combobox', { name: 'Benutzer' });
    await auswahl.selectOption(n.id);
    await page.getByRole('button', { name: 'Passwort zurücksetzen' }).click();
    const bereich = page.getByRole('region', { name: 'Passwort zurücksetzen' });
    await expect(bereich).toContainText(n.name);
    // Abbrechen ändert nichts
    await bereich.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(bereich).toHaveCount(0);
    expect((await nutzer.request.get('/api/konto')).status()).toBe(200);

    await page.getByRole('button', { name: 'Passwort zurücksetzen' }).click();
    await bereich.getByRole('button', { name: 'Neues Passwort erzeugen' }).click();
    const passwort = await bereich.locator('code').innerText();
    await bereich.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByText(passwort)).toHaveCount(0);

    await nutzer.goto('/#konto');
    const form = nutzer.locator('form.kontoform');
    await form.getByLabel('E-Mail').fill(n.email);
    await form.getByLabel('Passwort').fill(passwort);
    await form.getByRole('button', { name: 'Anmelden' }).click();
    await expect(nutzer.getByRole('heading', { name: 'Mein Konto' })).toBeVisible();
    await nutzer.close();
  });

  test('Reiter nur für Admins sichtbar', async ({ page, browser, baseURL }) => {
    await neuesKonto(page);
    await page.goto('/#logbuch');
    await expect(reiterKnopf(page, 'Logbuch')).toHaveCount(1);
    await expect(reiterKnopf(page, 'Verwaltung')).toHaveCount(0);
    await page.goto('/#verwaltung');
    await expect(page.getByRole('heading', { name: /^Verwaltung/ })).toHaveCount(0);

    const admin = await browser.newPage({ baseURL });
    await alsAdmin(admin);
    await admin.goto('/#logbuch');
    await expect(reiterKnopf(admin, 'Verwaltung')).toHaveCount(1);
    // über das Menü (Handy) bzw. die Reiterleiste erreichbar
    await oeffneReiter(admin, 'Verwaltung');
    await expect(admin.getByRole('heading', { name: /^Verwaltung/ })).toBeVisible();
    await admin.close();
  });

  test('Durchlauf: Benutzer wählen, alte Woche nachtragen, Protokoll, Stammdaten ergänzen', async ({ page, browser, baseURL }) => {
    const nutzer = await browser.newPage({ baseURL });
    const name = `Nora ${crypto.randomUUID().slice(0, 6)}`;
    const n = await neuesKonto(nutzer, { name, eintritt: '2025-03-01' });
    const gh = await browser.newPage({ baseURL });
    const g = await githubKonto(gh);
    await gh.close();

    await alsAdmin(page);
    await page.goto('/#logbuch');
    await oeffneReiter(page, 'Verwaltung');
    await expect(page.getByRole('heading', { name: /^Verwaltung/ })).toBeVisible();
    const auswahl = page.getByRole('combobox', { name: 'Benutzer' });
    await expect(auswahl.locator(`option[value="${g.konto.id}"]`)).toHaveText(`[Stammdaten fehlen] ${g.name} · ${g.email}`);
    await expect(page.locator('.verwaltung-warnung')).toContainText('ohne Stammdaten');

    await auswahl.selectOption(n.id);
    await expect(page.locator('.verwaltung-karte')).toContainText(name);
    await expect(page.locator('.verwaltung-karte')).toContainText('Nordrhein-Westfalen · Eintritt 01.03.2025');
    await expect(page.locator('.wochen-kopf h3')).toHaveText('KW 50 · 07.12. – 11.12.2026');
    await expect(page.getByRole('button', { name: 'Nächste Woche' })).toBeDisabled();
    await page.getByRole('button', { name: 'Vorige Woche' }).click();
    await expect(page.locator('.wochen-kopf h3')).toHaveText('KW 49 · 30.11. – 04.12.2026');

    // Weit zurück springen: März 2026
    await page.getByLabel('Woche mit Datum').fill('2026-03-11');
    await expect(page.locator('.wochen-kopf h3')).toHaveText('KW 11 · 09.03. – 13.03.2026');
    const tag = (label) => page.getByRole('combobox', { name: label });
    await expect(page.locator('.wochen-urteil')).toHaveText('Keine Perfekte Woche – 0 von 5 Tagen erfasst');
    for (const label of ['Mo 09.03.', 'Di 10.03.', 'Mi 11.03.', 'Do 12.03.', 'Fr 13.03.']) {
      await tag(label).selectOption('buero');
      await expect(tag(label)).toHaveValue('buero');
    }
    await expect(page.locator('.wochen-urteil')).toHaveText('Perfekte Woche · Klasse A · 100 WP');
    await expect(page.locator('.kennzahlen > div').filter({ hasText: 'Perfekte Wochen' }).locator('span')).toHaveText('1');
    const protokoll = page.getByRole('list', { name: 'Protokoll' });
    await expect(protokoll.locator('li')).toHaveCount(5);
    await expect(protokoll.locator('li').first()).toContainText('13.03.2026: Homeoffice → Büro');
    await expect(protokoll.locator('li').first()).toContainText('Amtsleitung');
    await tag('Mi 11.03.').selectOption('entsendung');
    await expect(page.locator('.wochen-urteil')).toHaveText('Perfekte Woche · Klasse B · 92 WP');
    await expect(protokoll.locator('li').first()).toContainText('11.03.2026: Büro → Entsendung');

    // Bis zum Eintritt zurück, dann nicht weiter
    await page.getByLabel('Woche mit Datum').fill('2025-03-01');
    await expect(page.locator('.wochen-kopf h3')).toHaveText('KW 9 · 24.02. – 28.02.2025');
    await expect(page.getByRole('button', { name: 'Vorige Woche' })).toBeDisabled();
    await expect(page.locator('.woche-tage .akte-tag').first()).toContainText('offen');
    await page.getByRole('button', { name: 'Diese Woche' }).click();
    await expect(page.locator('.wochen-kopf h3')).toHaveText('KW 50 · 07.12. – 11.12.2026');

    // Der Benutzer sieht die Woche in seiner Jahresübersicht
    await nutzer.goto('/#uebersicht');
    await expect(nutzer.locator('.zelle[title^="KW 11 · Mi 11.03."]')).toHaveClass(/tag-entsendung/);
    await expect(nutzer.locator('.zelle[title^="KW 11 · Mo 09.03."]')).toHaveClass(/tag-buero/);
    await nutzer.close();

    // GitHub-Konto ohne Stammdaten ergänzen
    await auswahl.selectOption(g.konto.id);
    await expect(page.locator('.verwaltung-fehlt')).toHaveText('Stammdaten fehlen');
    const form = page.getByRole('form', { name: 'Stammdaten ergänzen' });
    await expect(form.getByLabel('Name')).toHaveValue(g.name);
    await form.getByLabel('Geschlecht').selectOption('m');
    await form.getByLabel('Bundesland').selectOption('BE');
    await form.getByLabel('Eintritt ins Unternehmen').fill('2026-11-02');
    await form.getByRole('button', { name: 'Stammdaten speichern' }).click();
    await expect(form).toHaveCount(0);
    await expect(page.locator('.verwaltung-karte')).toContainText('männlich · Berlin · Eintritt 02.11.2026');
    await expect(auswahl.locator(`option[value="${g.konto.id}"]`)).toHaveText(`${g.name} · ${g.email}`);
    await expect(page.locator('.wochen-kopf h3')).toHaveText('KW 50 · 07.12. – 11.12.2026');
    await expect(page.getByRole('list', { name: 'Protokoll' })).toHaveCount(0);
    await expect(page.getByText('Noch keine Einträge durch die Verwaltung.')).toBeVisible();

    // Stammdaten bearbeiten
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    const aendern = page.getByRole('form', { name: 'Stammdaten ändern' });
    await aendern.getByLabel('Name').fill('Octo Umbenannt');
    await aendern.getByRole('button', { name: 'Stammdaten speichern' }).click();
    await expect(aendern).toHaveCount(0);
    await expect(page.locator('.verwaltung-karte')).toContainText('Octo Umbenannt');

    // Kein seitliches Scrollen (auch auf dem Handy)
    const breite = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(breite[0]).toBeLessThanOrEqual(breite[1]);
  });

  test('Fehler beim Eintragen werden angezeigt', async ({ page, browser, baseURL }) => {
    const nutzer = await browser.newPage({ baseURL });
    const n = await neuesKonto(nutzer);
    await nutzer.close();
    await alsAdmin(page);
    await page.goto('/#verwaltung');
    await page.getByRole('combobox', { name: 'Benutzer' }).selectOption(n.id);
    await expect(page.locator('.wochen-kopf h3')).toBeVisible();
    await page.route('**/api/admin/tag', (r) => r.fulfill({ status: 400, json: { fehler: 'Testfehler der Verwaltung.' } }));
    await page.getByRole('combobox', { name: 'Mo 07.12.' }).selectOption('buero');
    await expect(page.locator('.meldung.fehler')).toHaveText('Testfehler der Verwaltung.');
  });
});
