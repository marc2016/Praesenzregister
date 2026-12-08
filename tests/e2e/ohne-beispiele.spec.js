// Betrieb wie im Docker-Image: keine Beispielspieler, ohne Anmeldung nur die Anmeldeseite.
// Läuft gegen den Montags-Testserver, der ohne BEISPIELDATEN startet.
import { test, expect, neuesKonto, perfekteWoche, oeffneReiter } from './hilfen.js';

const SERVER = `http://localhost:${(Number(process.env.TEST_PORT) || 3100) + 2}`;
test.use({ baseURL: SERVER });
const MONTAGSWOCHE = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];

test('ohne Anmeldung nur die Anmeldeseite', async ({ page }) => {
  await page.goto('/#erfolge');
  await expect(page.getByRole('heading', { name: 'Willkommen im Präsenzregister' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toHaveCount(0);
  await expect(page.getByText('(Beispiel)')).toHaveCount(0);
  await expect(page.getByText('Kollege')).toHaveCount(0);
});

test('API ohne Beispieldaten und ohne Anmeldung', async ({ request }) => {
  expect(await (await request.get('/api/konfig')).json()).toEqual({ beispieldaten: false });
  expect((await (await request.get('/api/personen')).json()).personen).toEqual([]);
  expect((await request.get('/api/profile')).status()).toBe(401);
  expect((await request.get('/api/kalender?person=kollege&jahr=2026')).status()).toBe(401);
  expect((await request.get('/b/ich.svg')).status()).toBe(404);
});

test('nach der Anmeldung: nur echte Spieler, eigenes Jahr, echter Präsenzmeister', async ({ page }) => {
  // Anmelden über die Anmeldeseite
  await page.goto('/');
  const ich = await neuesKonto(page);
  await perfekteWoche(page, MONTAGSWOCHE);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible();

  // Ehrentafel und Jahresübersicht ohne Beispiele
  await expect(page.getByLabel('Ehrentafel')).not.toContainText('Kollege');
  const person = page.getByRole('combobox', { name: 'Person' });
  await expect(person).toHaveValue('selbst');
  // Dahinter nur echte Spieler (andere Tests legen gleichzeitig Konten an), keine Beispiele
  await expect(person.locator('option').first()).toHaveText(`${ich.name} (Logbuch)`);
  await expect(person.locator('option', { hasText: 'Kollege' })).toHaveCount(0);
  await expect(page.getByText('Beispieldaten')).toHaveCount(0);

  await oeffneReiter(page, 'Erfolge');
  const wahl = page.getByRole('combobox', { name: 'Mitglied' });
  await expect(wahl).toHaveValue(ich.id.slice(0, 8));
  await expect(wahl.locator('option', { hasText: '(Beispiel)' })).toHaveCount(0);
  await expect(page.locator('.hinweis').first()).toContainText('(aus dem Logbuch)');

  // Abmelden führt zurück zur Anmeldeseite
  await oeffneReiter(page, 'Konto');
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page.getByRole('heading', { name: 'Willkommen im Präsenzregister' })).toBeVisible();
});

test('Anmeldung über das Formular öffnet die App', async ({ page }) => {
  const konto = await neuesKonto(page);
  await page.request.post('/api/konto/abmelden', { data: {} });
  await page.goto('/#logbuch');
  await page.getByLabel('E-Mail').fill(konto.email);
  await page.getByLabel('Passwort').fill(konto.passwort);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: /Logbuch/ })).toBeVisible();
});
